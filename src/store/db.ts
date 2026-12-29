// The drawer itself: recipes, photos and a few notes to self, in IndexedDB.

import type { Photo, Recipe } from '../core/types.ts';

const NAME = 'recipe-drawer';
type StoreName = 'recipes' | 'photos' | 'thumbs' | 'meta';

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('recipes', { keyPath: 'id' });
      db.createObjectStore('photos', { keyPath: 'id' });
      db.createObjectStore('thumbs', { keyPath: 'id' });
      db.createObjectStore('meta');
    };
    request.onsuccess = () => {
      request.result.onclose = () => (opening = null);
      resolve(request.result);
    };
    request.onerror = () => reject(request.error ?? new Error('no database'));
    request.onblocked = () => reject(new Error('blocked'));
  });
  opening.catch(() => (opening = null));
  return opening;
}

/** Runs one transaction. Resolves only once it is safely written. */
async function run<T>(stores: StoreName[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => IDBRequest<T> | void): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const request = work(tx);
    tx.oncomplete = () => resolve((request ? request.result : undefined) as T);
    tx.onerror = () => reject(tx.error ?? new Error('not saved'));
    tx.onabort = () => reject(tx.error ?? new Error('not saved'));
  });
}

export const allRecipes = () => run<Recipe[]>(['recipes'], 'readonly', (tx) => tx.objectStore('recipes').getAll() as IDBRequest<Recipe[]>);
export const getPhoto = (id: string) => run<Photo | undefined>(['photos'], 'readonly', (tx) => tx.objectStore('photos').get(id) as IDBRequest<Photo | undefined>);
export const getThumb = (id: string) => run<{ id: string; blob: Blob } | undefined>(['thumbs'], 'readonly', (tx) => tx.objectStore('thumbs').get(id) as IDBRequest<{ id: string; blob: Blob } | undefined>);
export const photoIds = () => run<string[]>(['photos'], 'readonly', (tx) => tx.objectStore('photos').getAllKeys() as IDBRequest<string[]>);
export const getMeta = <T>(key: string) => run<T | undefined>(['meta'], 'readonly', (tx) => tx.objectStore('meta').get(key) as IDBRequest<T | undefined>);
export const setMeta = (key: string, value: unknown) =>
  run<void>(['meta'], 'readwrite', (tx) => {
    if (value === undefined) tx.objectStore('meta').delete(key);
    else tx.objectStore('meta').put(value, key);
  });

export interface NewPhoto {
  photo: Photo;
  thumb: Blob;
}

/** Recipes and their photos go in together or not at all. */
export const write = (recipes: Recipe[], photos: NewPhoto[] = [], meta: Record<string, unknown> = {}) =>
  run<void>(['recipes', 'photos', 'thumbs', 'meta'], 'readwrite', (tx) => {
    for (const { photo, thumb } of photos) {
      tx.objectStore('photos').put(photo);
      tx.objectStore('thumbs').put({ id: photo.id, blob: thumb });
    }
    for (const r of recipes) tx.objectStore('recipes').put(r);
    for (const [k, v] of Object.entries(meta)) {
      if (v === undefined) tx.objectStore('meta').delete(k);
      else tx.objectStore('meta').put(v, k);
    }
  });

export const removeRecipe = (id: string) =>
  run<void>(['recipes'], 'readwrite', (tx) => {
    tx.objectStore('recipes').delete(id);
  });

export const removePhotos = (ids: string[]) =>
  run<void>(['photos', 'thumbs'], 'readwrite', (tx) => {
    for (const id of ids) {
      tx.objectStore('photos').delete(id);
      tx.objectStore('thumbs').delete(id);
    }
  });
