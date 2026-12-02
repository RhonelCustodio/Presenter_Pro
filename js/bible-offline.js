/* ============================================================
   Presenter Pro — Offline Bible Storage (IndexedDB)
   Auto-caches looked-up chapters & passages, and supports
   1-click full KJV download (66 books, 1,189 chapters) for
   100% offline scripture projection.
   ============================================================ */

import { BIBLE_BOOKS } from './bible.js?v=7';

const DB_NAME = 'presenter-pro:bible';
const STORE = 'chapters';
let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Could not open offline Bible database.'));
  });
  return dbPromise;
}

function withStore(mode, fn) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const store = tx.objectStore(STORE);
        let req;
        try {
          req = fn(store);
        } catch (err) {
          reject(err);
          return;
        }
        tx.oncomplete = () => resolve(req?.result ?? null);
        tx.onerror = () => reject(tx.error || new Error('Offline Bible transaction failed.'));
      })
  );
}

const chapterKey = (trans, book, chapter) =>
  `${String(trans || 'kjv').toLowerCase()}:${String(book).trim()}:${Number(chapter)}`;

export async function cacheChapterVerses(trans, book, chapter, verses = [], isFullChapter = false) {
  if (!book || !chapter || !verses.length) return;
  const t = String(trans || 'kjv').toLowerCase();
  const key = chapterKey(t, book, chapter);
  try {
    const existing = await withStore('readonly', (s) => s.get(key));
    const map = new Map();
    if (!isFullChapter && Array.isArray(existing?.verses)) {
      existing.verses.forEach((v) => map.set(Number(v.number), v.text));
    }
    verses.forEach((v) => {
      const num = Number(v.number ?? v.verse);
      const txt = String(v.text || '').replace(/\s+/g, ' ').trim();
      if (num > 0 && txt) map.set(num, txt);
    });
    const merged = Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([number, text]) => ({ number, text }));
    await withStore('readwrite', (s) =>
      s.put({
        key,
        trans: t,
        book,
        chapter: Number(chapter),
        full: isFullChapter || !!existing?.full,
        verses: merged,
        updatedAt: Date.now()
      })
    );
  } catch (err) {
    console.warn('[Presenter Pro] Could not cache chapter offline:', err);
  }
}

export async function lookupOfflinePassage(parsed, trans = 'kjv') {
  if (!parsed?.book?.name || !parsed?.chapter) return null;
  const reqTrans = String(trans || 'kjv').toLowerCase();
  const tryTranslations = reqTrans === 'kjv' ? ['kjv'] : [reqTrans, 'kjv'];

  for (const t of tryTranslations) {
    const key = chapterKey(t, parsed.book.name, parsed.chapter);
    let record = null;
    try {
      record = await withStore('readonly', (s) => s.get(key));
    } catch {
      record = null;
    }
    if (!record?.verses?.length) continue;

    let selected = record.verses;
    if (parsed.from !== null) {
      const from = parsed.from;
      const to = parsed.to ?? from;
      selected = record.verses.filter((v) => v.number >= from && v.number <= to);
      if (!selected.length) continue;
    } else if (!record.full && record.verses.length < 3) {
      // Only a single cached verse exists, not the whole chapter
      continue;
    }

    const slides = selected.map((v) => ({
      label: `${parsed.book.name} ${parsed.chapter}:${v.number}`,
      text: v.text
    }));

    return {
      reference: parsed.reference,
      translation: t.toUpperCase(),
      book: parsed.book.name,
      chapter: parsed.chapter,
      slides
    };
  }
  return null;
}

export async function getOfflineBibleStatus() {
  try {
    const [meta, count] = await Promise.all([
      withStore('readonly', (s) => s.get('meta:kjv')),
      withStore('readonly', (s) => s.count())
    ]);
    const kjvFull = !!meta?.full;
    const cachedChapters = Math.max(0, (Number(count) || 0) - (kjvFull ? 1 : 0));
    return { kjvFull, cachedChapters };
  } catch {
    return { kjvFull: false, cachedChapters: 0 };
  }
}

export async function downloadOfflineBible(onProgress) {
  const urls = [
    'https://cdn.jsdelivr.net/gh/thiagobodruk/bible@master/json/en_kjv.json',
    'https://raw.githubusercontent.com/thiagobodruk/bible/master/json/en_kjv.json'
  ];

  let booksJson = null;
  let lastErr = null;
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      booksJson = JSON.parse(text.replace(/^\uFEFF/, ''));
      if (Array.isArray(booksJson) && booksJson.length >= 66) break;
    } catch (err) {
      lastErr = err;
    }
  }

  if (!Array.isArray(booksJson) || booksJson.length < 66) {
    throw new Error(lastErr?.message || 'Could not download offline Bible. Check your internet connection.');
  }

  const db = await openDb();
  const totalBooks = BIBLE_BOOKS.length;

  // Write in batches of 11 books so progress updates smoothly
  for (let start = 0; start < totalBooks; start += 11) {
    const end = Math.min(totalBooks, start + 11);
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      for (let b = start; b < end; b++) {
        const canonical = BIBLE_BOOKS[b];
        const rawBook = booksJson[b];
        const chapters = rawBook?.chapters || [];
        for (let c = 0; c < chapters.length; c++) {
          const chNum = c + 1;
          const rawVerses = chapters[c] || [];
          const verses = rawVerses.map((txt, idx) => ({
            number: idx + 1,
            text: String(txt || '').replace(/\s+/g, ' ').trim()
          }));
          store.put({
            key: chapterKey('kjv', canonical.name, chNum),
            trans: 'kjv',
            book: canonical.name,
            chapter: chNum,
            full: true,
            verses,
            updatedAt: Date.now()
          });
        }
      }
      if (end === totalBooks) {
        store.put({
          key: 'meta:kjv',
          full: true,
          books: 66,
          chapters: 1189,
          downloadedAt: Date.now()
        });
      }
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error('Failed saving offline Bible.'));
    });
    if (onProgress) onProgress(Math.round((end / totalBooks) * 100));
  }

  return { books: 66, chapters: 1189 };
}
