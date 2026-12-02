/* ============================================================
   Presenter Pro — local MP3 / audio store (IndexedDB)
   Audio files live in IndexedDB so large music tracks play with
   zero latency both online and offline without Firestore 1 MiB limits.
   ============================================================ */

const DB_NAME = 'presenter-pro:audio';
const STORE = 'tracks';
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
    request.onerror = () => reject(request.error || new Error('Could not open audio storage.'));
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
        tx.onerror = () => reject(tx.error || new Error('Audio storage failed.'));
        tx.onabort = () => reject(tx.error || new Error('Audio storage was cancelled.'));
      })
  );
}

export async function saveAudio(file, meta = {}) {
  const id =
    meta.id || `audio-${globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2, 8)}`;
  const mime = file.type || 'audio/mpeg';
  let blob;
  if (typeof file.arrayBuffer === 'function') {
    const buf = await file.arrayBuffer();
    blob = new Blob([buf], { type: mime });
  } else {
    blob = file instanceof Blob ? file : new Blob([file], { type: mime });
  }
  const record = {
    id,
    name: meta.name || file.name || 'Audio track',
    type: mime,
    size: file.size || blob.size || 0,
    duration: meta.duration || 0,
    createdAt: Date.now(),
    blob
  };
  await withStore('readwrite', (store) => store.put(record));
  return record;
}

export async function getAudio(id) {
  if (!id) return null;
  try {
    return await withStore('readonly', (store) => store.get(id));
  } catch (err) {
    console.warn('[Presenter Pro] audio lookup failed', err);
    return null;
  }
}

export async function deleteAudio(id) {
  const url = URLS.get(id);
  if (url) {
    URL.revokeObjectURL(url);
    URLS.delete(id);
  }
  try {
    await withStore('readwrite', (store) => store.delete(id));
  } catch (err) {
    console.warn('[Presenter Pro] audio delete failed', err);
  }
}

export async function getAudioUrl(id) {
  if (!id) return null;
  if (URLS.has(id)) return URLS.get(id);
  const record = await getAudio(id);
  if (!record?.blob) return null;
  const blob = record.blob.type ? record.blob : new Blob([record.blob], { type: record.type || 'audio/mpeg' });
  const url = URL.createObjectURL(blob);
  URLS.set(id, url);
  return url;
}
