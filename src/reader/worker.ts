// Runs the two networks away from the page, so the page stays smooth.

import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import type { Picture } from './picture.ts';
import { type Models, readPicture } from './read.ts';

export interface LoadMessage {
  type: 'load';
  engine: ArrayBuffer;
  find: ArrayBuffer;
  read: ArrayBuffer;
  characters: string[];
}
export interface ReadMessage {
  type: 'read';
  job: number;
  picture: Picture;
}

let models: Models | null = null;

async function load(m: LoadMessage): Promise<void> {
  env.logLevel = 'error';
  env.wasm.wasmBinary = m.engine;
  env.wasm.numThreads = 1; // GitHub Pages can't send the headers that threads need.
  env.wasm.proxy = false;
  const options: InferenceSession.SessionOptions = { executionProviders: ['wasm'] };
  const open = async (bytes: ArrayBuffer) => {
    const session = await InferenceSession.create(bytes, options);
    return async (input: { data: Float32Array; dims: number[] }) => {
      const tensor = new Tensor('float32', input.data, input.dims);
      const result = await session.run({ [session.inputNames[0]!]: tensor });
      const out = result[session.outputNames[0]!]!;
      const copy = { data: (out.data as Float32Array).slice(), dims: out.dims };
      out.dispose();
      return copy;
    };
  };
  const find = await open(m.find);
  const read = await open(m.read);
  models = { find, read, characters: m.characters };
}

self.onmessage = async (event: MessageEvent<LoadMessage | ReadMessage>) => {
  const m = event.data;
  try {
    if (m.type === 'load') {
      await load(m);
      self.postMessage({ type: 'ready' });
    } else {
      const reading = await readPicture(m.picture, models!, (done) => self.postMessage({ type: 'progress', job: m.job, done }));
      self.postMessage({ type: 'done', job: m.job, reading });
    }
  } catch (error) {
    self.postMessage({ type: 'failed', job: m.type === 'read' ? m.job : -1, reason: String(error) });
  }
};
