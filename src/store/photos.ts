// Photos on their way in: made smaller, turned upright, kept as JPEG.

import { useEffect, useState } from 'react';
import type { Photo } from '../core/types.ts';
import { showToast } from '../ui/toast.ts';
import * as db from './db.ts';
import { newId } from './id.ts';

const LONGEST = 2000;
const THUMB = 640;

type Source = ImageBitmap | HTMLImageElement | HTMLCanvasElement;
const sizeOf = (s: Source): [number, number] => ('naturalWidth' in s ? [s.naturalWidth, s.naturalHeight] : [s.width, s.height]);

export class UnreadablePhoto extends Error {}

async function decode(blob: Blob): Promise<Source> {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    // Safari opens iPhone photos (HEIC) in an <img> but not always here.
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } catch {
      throw new UnreadablePhoto();
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
}

export function draw(source: Source, longest: number, quarters = 0): HTMLCanvasElement {
  const [w, h] = sizeOf(source);
  const scale = Math.min(1, longest / Math.max(w, h));
  const sw = Math.max(1, Math.round(w * scale));
  const sh = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement('canvas');
  const sideways = quarters % 2 !== 0;
  canvas.width = sideways ? sh : sw;
  canvas.height = sideways ? sw : sh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff'; // Behind a see-through screenshot.
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((quarters * Math.PI) / 2);
  ctx.drawImage(source, -sw / 2, -sh / 2, sw, sh);
  return canvas;
}

const toJpeg = (canvas: HTMLCanvasElement, quality: number): Promise<Blob> =>
  new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new UnreadablePhoto())), 'image/jpeg', quality));

export async function thumbOf(blob: Blob): Promise<Blob> {
  return toJpeg(draw(await decode(blob), THUMB), 0.8);
}

/** Keeps a photo and gives back its id. */
export async function addPhoto(file: Blob, quarters = 0): Promise<string> {
  const source = await decode(file);
  const canvas = draw(source, LONGEST, quarters);
  const photo: Photo = { id: newId(), blob: await toJpeg(canvas, 0.84), width: canvas.width, height: canvas.height };
  const thumb = await toJpeg(draw(canvas, THUMB), 0.8);
  if ('close' in source) source.close();
  memory.set(photo.id, photo.blob);
  try {
    await db.write([], [{ photo, thumb }]);
  } catch {
    // Shown from memory while the page is open, but nobody should count on it.
    showToast('This photo couldn’t be kept. The device may be out of space.');
  }
  return photo.id;
}

// For a browser that keeps nothing, so that the page still works while it is open.
const memory = new Map<string, Blob>();

export async function blobOf(id: string, small = false): Promise<Blob | null> {
  try {
    const found = small ? ((await db.getThumb(id)) ?? (await db.getPhoto(id))) : await db.getPhoto(id);
    if (found) return found.blob;
  } catch {
    // Falls through to what is in memory.
  }
  return memory.get(id) ?? null;
}

export async function turned(id: string, quarters: number): Promise<string> {
  const blob = await blobOf(id);
  return blob ? addPhoto(blob, quarters) : id;
}

export async function pictureOf(id: string): Promise<HTMLCanvasElement | null> {
  const blob = await blobOf(id);
  return blob ? draw(await decode(blob), 4000) : null;
}

/** An address for showing a photo, let go of when it is no longer shown. */
export function usePhoto(id: string | undefined, small = false): string | null {
  const [shown, setShown] = useState<{ id: string; url: string } | null>(null);
  useEffect(() => {
    if (!id) return;
    let url = '';
    let gone = false;
    void blobOf(id, small).then((blob) => {
      if (!blob || gone) return;
      url = URL.createObjectURL(blob);
      setShown({ id, url });
    });
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, small]);
  return shown && shown.id === id ? shown.url : null;
}
