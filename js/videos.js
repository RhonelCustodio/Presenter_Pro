/* ============================================================
   Presenter Pro — local video background store
   MP4s live in IndexedDB: Firestore documents cap at 1 MiB, so a
   theme stores only the video id, name and a small poster frame.
   Each window (preview and projector) resolves its own blob URL.
   ============================================================ */

const DB_NAME = 'presenter-pro:media';
const STORE = 'videos';
const URLS = new Map();
let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) {
      reject(new Error('This browser has no IndexedDB support.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open video storage.'));
  });
  return dbPromise;
}

function withStore(mode, fn) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const store = tx.objectStore(STORE);
        let request;
        try {
          request = fn(store);
        } catch (err) {
          reject(err);
          return;
        }
        tx.oncomplete = () => resolve(request?.result ?? null);
        tx.onerror = () => reject(tx.error || new Error('Video storage failed.'));
        tx.onabort = () => reject(tx.error || new Error('Video storage was cancelled.'));
      })
  );
}

export async function saveVideo(file, meta = {}) {
  const id =
    meta.id || `video-${globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2, 8)}`;
  const mime = file.type || 'video/mp4';
  const blob = file instanceof Blob ? file : new Blob([file], { type: mime });
  const record = {
    id,
    name: meta.name || file.name || 'Background video',
    type: mime,
    size: file.size || blob.size || 0,
    duration: meta.duration || 0,
    width: meta.width || 0,
    height: meta.height || 0,
    poster: meta.poster || '',
    createdAt: Date.now(),
    blob
  };
  await withStore('readwrite', (store) => store.put(record));
  return record;
}

export async function getVideo(id) {
  if (!id) return null;
  try {
    return await withStore('readonly', (store) => store.get(id));
  } catch (err) {
    console.warn('[Presenter Pro] video lookup failed', err);
    return null;
  }
}

export async function deleteVideo(id) {
  const url = URLS.get(id);
  if (url) {
    URL.revokeObjectURL(url);
    URLS.delete(id);
  }
  try {
    await withStore('readwrite', (store) => store.delete(id));
  } catch (err) {
    console.warn('[Presenter Pro] video delete failed', err);
  }
}

/** Resolve a stable object URL for a stored video, or null when it is not on this device. */
export async function getVideoUrl(id) {
  if (!id) return null;
  if (URLS.has(id)) return URLS.get(id);
  const record = await getVideo(id);
  if (!record?.blob) return null;
  const blob = record.blob.type ? record.blob : new Blob([record.blob], { type: record.type || 'video/mp4' });
  const url = URL.createObjectURL(blob);
  URLS.set(id, url);
  return url;
}
