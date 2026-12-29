// The page's side of the reader: fetches it once, then hands it photos.

import engineUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import characters from './models/characters.json';
import findUrl from './models/find-lines.onnx?url';
import readUrl from './models/read-line.onnx?url';
import type { Reading } from './read.ts';

const FILES = [engineUrl, findUrl, readUrl];
/** What the three files weigh, for the progress bar and for asking first. */
export const MEGABYTES = 26;
const BYTES = 26_000_000;

/** Whether the reader is on this device already. */
export async function isHere(): Promise<boolean> {
  if (worker) return true;
  if (!('caches' in window)) return false;
  try {
    const found = await Promise.all(FILES.map((f) => caches.match(f, { ignoreVary: true })));
    return found.every(Boolean);
  } catch {
    return false;
  }
}

async function fetchAll(progress: (done: number) => void): Promise<ArrayBuffer[]> {
  let got = 0;
  return Promise.all(
    FILES.map(async (file) => {
      const response = await fetch(file);
      if (!response.ok || !response.body) throw new Error('offline');
      const parts: Uint8Array[] = [];
      const stream = response.body.getReader();
      for (;;) {
        const { done, value } = await stream.read();
        if (done) break;
        parts.push(value);
        got += value.length;
        progress(Math.min(0.99, got / BYTES));
      }
      return new Blob(parts as BlobPart[]).arrayBuffer();
    })
  );
}

let worker: Promise<Worker> | null = null;

export function prepare(progress: (done: number) => void = () => {}): Promise<Worker> {
  worker ??= (async () => {
    const [engine, find, read] = (await fetchAll(progress)) as [ArrayBuffer, ArrayBuffer, ArrayBuffer];
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    await new Promise<void>((resolve, reject) => {
      w.onmessage = (e) => (e.data.type === 'ready' ? resolve() : reject(new Error(e.data.reason)));
      w.onerror = () => reject(new Error('the reader did not start'));
      w.postMessage({ type: 'load', engine, find, read, characters }, [engine, find, read]);
    });
    return w;
  })();
  worker.catch(() => (worker = null));
  return worker;
}

let jobs = 0;

export async function read(canvas: HTMLCanvasElement, progress: (done: number) => void): Promise<Reading> {
  const w = await prepare();
  const { data, width, height } = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height);
  const job = ++jobs;
  return new Promise((resolve, reject) => {
    const hear = (e: MessageEvent) => {
      if (e.data.job !== job) return;
      if (e.data.type === 'progress') return progress(e.data.done);
      w.removeEventListener('message', hear);
      if (e.data.type === 'done') resolve(e.data.reading);
      else reject(new Error(e.data.reason));
    };
    w.addEventListener('message', hear);
    w.postMessage({ type: 'read', job, picture: { data, width, height } }, [data.buffer]);
  });
}

/** Lets go of the reader's memory once the photos are read. */
export function rest(): void {
  void worker?.then((w) => w.terminate()).catch(() => undefined);
  worker = null;
}
