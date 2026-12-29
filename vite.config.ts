import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** Writes sw.js, which lists every file of the build for use with no signal. */
function offlineCopy(): Plugin {
  return {
    name: 'offline-copy',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const hash = createHash('sha256');
      const files: string[] = [];
      const reader: string[] = [];
      const add = (name: string, content: string | Uint8Array) => {
        if (/\.(?:onnx|wasm)$/.test(name)) reader.push(name);
        else files.push(name);
        hash.update(name).update(content);
      };
      for (const name of Object.keys(bundle).sort()) {
        const item = bundle[name]!;
        add(name, item.type === 'chunk' ? item.code : item.source);
      }
      for (const name of readdirSync('public').sort()) add(name, readFileSync(`public/${name}`));
      if (!files.includes('index.html')) this.error('index.html is missing from the offline copy');
      if (reader.length !== 3) this.error(`the reader should be 3 files, not ${reader.length}: ${reader.join(', ')}`);
      const worker = readFileSync('src/sw.js', 'utf8');
      hash.update(worker);
      const list = (names: string[]) => JSON.stringify(names.map((f) => `./${f}`));
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: worker
          .replace('__VERSION__', hash.digest('hex').slice(0, 12))
          .replace("['__FILES__']", list(files))
          .replace("['__READER__']", list(reader)),
      });
    },
  };
}

export default defineConfig({
  // Relative addresses, so the built site works from any folder.
  base: './',
  plugins: [react(), offlineCopy()],
  worker: { format: 'es' },
  build: { target: ['es2022', 'safari16.4'], assetsInlineLimit: 0 },
  define: { __VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version) },
});
