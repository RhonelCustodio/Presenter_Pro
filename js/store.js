/* ============================================================
   Presenter Pro — application store
   Firestore-first persistence for all application data.
   All user library items (songs, services, themes, media, verses,
   and prefs) are loaded from and stored directly in Firestore under
   users/{uid}.
   ============================================================ */

import { SEED_THEMES, DEFAULT_THEME } from './render.js?v=16';
import { seedSongs, seedVerses, seedServices } from './data.js';
import * as cloud from './cloud.js?v=13';

export const KINDS = ['songs', 'services', 'themes', 'media', 'verses', 'audio'];
const OFFLINE_CACHE_KEY = 'presenter-pro:offline-cache';
const PENDING_OPS_KEY = 'presenter-pro:pending-ops';
const OFFLINE_PREF_KEY = 'presenter-pro:offline-mode';

export const DEFAULT_PREFS = {
  defaultThemeId: DEFAULT_THEME.id,
  showBrand: true,
  transition: 'slide',
  scriptureLabelSize: 3.8,
  outputTextScale: 1,
  outputTextAlign: '',
  outputTextPosition: '',
  outputLineHeight: 0,
  outputMaxWidth: 92,
  outputTextOffsetY: 0,
  outputFont: ''
};

export const state = {
  songs: [],
  services: [],
  themes: [],
  media: [],
  verses: [],
  audio: [],
  prefs: { ...DEFAULT_PREFS },
  cloud: {
    pending: true,
    enabled: false,
    ready: false,
    authenticated: false,
    offlineMode: false,
    online: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
    uid: null,
    email: null,
    loading: false,
    error: null,
    projectId: null
  },
  hydrated: false
};

const listeners = new Set();
let accountUid = null;
let accountLoaded = false;
let accountSequence = 0;

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notify() {
  listeners.forEach((fn) => {
    try {
      fn(state);
    } catch (err) {
      console.error(err);
    }
  });
}

export function uid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
}

const clone = (v) => JSON.parse(JSON.stringify(v));

function writeOfflineCache() {
  try {
    localStorage.setItem(
      OFFLINE_CACHE_KEY,
      JSON.stringify({
        songs: state.songs,
        services: state.services,
        themes: state.themes,
        media: state.media,
        verses: state.verses,
        audio: state.audio,
        prefs: state.prefs,
        savedAt: Date.now()
      })
    );
  } catch {
    /* storage quota or unavailable */
  }
}

function readOfflineCache() {
  try {
    const raw = localStorage.getItem(OFFLINE_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readPendingOps() {
  try {
    const raw = localStorage.getItem(PENDING_OPS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writePendingOps(ops) {
  try {
    localStorage.setItem(PENDING_OPS_KEY, JSON.stringify(ops));
  } catch {
    /* storage unavailable */
  }
}

function queuePendingOp(op) {
  const ops = readPendingOps();
  ops.push({ ...op, queuedAt: Date.now() });
  writePendingOps(ops);
}

export function pendingSyncCount() {
  return readPendingOps().length;
}

export async function flushPendingOps() {
  if (!state.cloud.uid || (typeof navigator !== 'undefined' && navigator.onLine === false)) return 0;
  const ops = readPendingOps();
  if (!ops.length) return 0;
  const remaining = [];
  let synced = 0;
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    try {
      if (op.type === 'save') await cloud.cloudSave(op.kind, op.item);
      else if (op.type === 'delete') await cloud.cloudDelete(op.kind, op.id);
      else if (op.type === 'prefs') await cloud.cloudSavePrefs(op.prefs);
      synced++;
    } catch {
      remaining.push(...ops.slice(i));
      break;
    }
  }
  writePendingOps(remaining);
  return synced;
}

export function enableOfflineMode() {
  try {
    localStorage.setItem(OFFLINE_PREF_KEY, '1');
  } catch {}
  const cached = readOfflineCache();
  if (cached && (cached.songs?.length || cached.services?.length || cached.verses?.length || cached.media?.length)) {
    applyLibrary(cached);
    applyPrefs(cached.prefs);
  } else if (!state.songs.length && !state.services.length) {
    seedLibrary();
    writeOfflineCache();
  }
  state.cloud = {
    ...state.cloud,
    offlineMode: true,
    pending: false,
    loading: false
  };
  notify();
}

export async function disableOfflineMode() {
  try {
    localStorage.removeItem(OFFLINE_PREF_KEY);
  } catch {}
  state.cloud = { ...state.cloud, offlineMode: false };
  if (state.cloud.uid && navigator.onLine !== false) {
    await flushPendingOps();
    accountLoaded = false;
    await applyAuthStatus(cloud.cloudStatus());
  } else {
    notify();
  }
}

function applyLibrary(data) {
  state.songs = Array.isArray(data?.songs) ? data.songs : [];
  state.services = Array.isArray(data?.services) ? data.services : [];
  state.media = Array.isArray(data?.media) ? data.media : [];
  state.verses = Array.isArray(data?.verses) ? data.verses : [];
  state.audio = Array.isArray(data?.audio) ? data.audio : [];
  state.themes = data?.themes?.length ? data.themes : clone(SEED_THEMES);
}

function applyPrefs(prefs) {
  state.prefs = prefs ? { ...DEFAULT_PREFS, ...prefs } : { ...DEFAULT_PREFS };
}

function seedLibrary() {
  state.songs = seedSongs();
  state.services = seedServices();
  state.themes = clone(SEED_THEMES);
  state.media = [];
  state.verses = seedVerses();
  applyPrefs(null);
}

/** Clear account data from the screen when signed out or switching accounts. */
function clearAccountView() {
  state.songs = [];
  state.services = [];
  state.media = [];
  state.verses = [];
  state.audio = [];
  state.themes = clone(SEED_THEMES);
  applyPrefs(null);
}

export function themeById(id) {
  return state.themes.find((t) => t.id === id) || state.themes.find((t) => t.id === state.prefs.defaultThemeId) || state.themes[0] || DEFAULT_THEME;
}

export function songById(id) {
  return state.songs.find((s) => s.id === id) || null;
}

export function serviceById(id) {
  return state.services.find((s) => s.id === id) || null;
}

export function mediaById(id) {
  return state.media.find((m) => m.id === id) || null;
}

export function allSlidesCount() {
  return state.songs.reduce((n, s) => n + (s.slides?.length || 0), 0);
}

async function applyAuthStatus(st) {
  // ── Cross-tab guard ──────────────────────────────────────────────────────
  // Firebase Auth uses shared localStorage, so another tab (e.g. remote.html)
  // initializing Firebase can re-fire onAuthStateChanged here.
  // If we already have a fully loaded account for this uid, skip the reload
  // entirely — just notify subscribers with the unchanged state.
  if (accountLoaded && accountUid && st.uid === accountUid) {
    // Keep existing cloud meta but don't re-trigger loading or clear the view.
    state.cloud = { ...state.cloud, loading: false };
    notify();
    return;
  }

  state.cloud = { ...st };

  if (!st.enabled) {
    notify();
    return;
  }

  if (!st.uid) {
    accountUid = null;
    accountLoaded = false;
    accountSequence += 1;
    clearAccountView();
    notify();
    return;
  }

  if (st.uid === accountUid && accountLoaded) {
    notify();
    return;
  }

  accountUid = st.uid;
  accountLoaded = false;
  const sequence = ++accountSequence;
  clearAccountView();
  state.cloud = { ...st, loading: true };
  notify();

  try {
    const [songs, services, themes, media, verses, audio, prefs] = await Promise.all([
      cloud.cloudLoad('songs'),
      cloud.cloudLoad('services'),
      cloud.cloudLoad('themes'),
      cloud.cloudLoad('media'),
      cloud.cloudLoad('verses'),
      cloud.cloudLoad('audio'),
      cloud.cloudLoadPrefs()
    ]);

    if (sequence !== accountSequence || accountUid !== st.uid) return;

    const isEmpty = !songs.length && !services.length && !themes.length && !media.length && !verses.length && !audio.length;
    if (isEmpty) {
      // First sign-in for this Firestore account: seed default items directly into Firestore.
      seedLibrary();
      await cloud.cloudMigrate({
        songs: state.songs,
        services: state.services,
        themes: state.themes,
        media: state.media,
        verses: state.verses,
        audio: state.audio
      });
      await cloud.cloudSavePrefs(state.prefs);
    } else {
      state.songs = songs;
      state.services = services;
      state.media = media;
      state.verses = verses;
      state.audio = audio;
      state.themes = themes.length ? themes : clone(SEED_THEMES);
      if (prefs) {
        const { updatedAt, ...rest } = prefs;
        state.prefs = { ...DEFAULT_PREFS, ...rest };
      }
    }

    accountLoaded = true;
    state.cloud = { ...state.cloud, loading: false, error: null };
    writeOfflineCache();
    await flushPendingOps();
    notify();
  } catch (err) {
    accountLoaded = true;
    const cached = readOfflineCache();
    if (cached) {
      applyLibrary(cached);
      applyPrefs(cached.prefs);
    }
    state.cloud = { ...state.cloud, loading: false, error: err.message || 'Sync failed.' };
    notify();
  }
}

export async function initStore() {
  clearAccountView();
  state.hydrated = true;

  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  let savedOfflinePref = false;
  try {
    savedOfflinePref = localStorage.getItem(OFFLINE_PREF_KEY) === '1';
  } catch {}

  if (typeof window !== 'undefined') {
    window.addEventListener('online', async () => {
      state.cloud.online = true;
      if (state.cloud.uid) {
        const synced = await flushPendingOps();
        if (synced > 0) writeOfflineCache();
      }
      notify();
    });
    window.addEventListener('offline', () => {
      state.cloud.online = false;
      notify();
    });
  }

  if (isOffline || savedOfflinePref) {
    enableOfflineMode();
    if (isOffline) return;
  } else {
    notify();
    state.cloud = { ...cloud.cloudStatus(), online: !isOffline };
    notify();
  }

  const st = await Promise.race([
    cloud.initCloud(),
    new Promise((resolve) => setTimeout(() => resolve({ ...cloud.cloudStatus(), pending: false, enabled: false, error: 'Connection timed out — offline mode available.' }), 6500))
  ]);
  state.cloud = { ...state.cloud, ...st, loading: st.enabled && !!st.uid && !state.cloud.offlineMode };
  notify();
  if (!st.enabled) {
    if (!state.songs.length) enableOfflineMode();
    return;
  }

  cloud.subscribeAuth((next) => {
    applyAuthStatus(next).catch((err) => {
      state.cloud = { ...state.cloud, loading: false, error: err.message || 'Sync failed.' };
      notify();
    });
  });
  if (!state.cloud.offlineMode) {
    await applyAuthStatus(st);
  }
}

export async function signInAccount(email, password) {
  return cloud.signIn(email, password);
}

export async function signUpAccount(email, password) {
  return cloud.signUp(email, password);
}

export async function signOutAccount() {
  accountLoaded = false;
  accountUid = null;
  clearAccountView();
  await cloud.signOut();
}

export async function resetAccountPassword(email) {
  return cloud.sendPasswordReset(email);
}

async function push(kind, item) {
  if (!state.cloud.uid) return;
  try {
    await cloud.cloudSave(kind, item);
    if (state.cloud.error) {
      state.cloud.error = null;
      notify();
    }
  } catch (err) {
    state.cloud.error = err.message || 'Could not sync to cloud.';
    notify();
  }
}

export async function saveItem(kind, item) {
  if (!KINDS.includes(kind)) throw new Error('Unknown collection: ' + kind);
  const draft = { ...clone(item) };
  if (!draft.id) draft.id = uid();
  draft.updatedAt = Date.now();

  const list = state[kind];
  const idx = list.findIndex((x) => x.id === draft.id);
  if (idx >= 0) list[idx] = draft;
  else list.unshift(draft);

  writeOfflineCache();
  notify();

  if (!state.cloud.uid || state.cloud.offlineMode || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    queuePendingOp({ type: 'save', kind, item: draft });
    return draft;
  }

  try {
    await cloud.cloudSave(kind, draft);
    if (state.cloud.error) {
      state.cloud.error = null;
      notify();
    }
  } catch (err) {
    queuePendingOp({ type: 'save', kind, item: draft });
    state.cloud.error = err.message || 'Saved offline — will sync when online.';
    notify();
  }
  return draft;
}

export async function deleteItem(kind, id) {
  if (!KINDS.includes(kind)) return;
  const idx = state[kind].findIndex((x) => x.id === id);
  if (idx >= 0) state[kind].splice(idx, 1);
  writeOfflineCache();
  notify();

  if (!state.cloud.uid || state.cloud.offlineMode || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    queuePendingOp({ type: 'delete', kind, id });
    return;
  }

  try {
    await cloud.cloudDelete(kind, id);
  } catch (err) {
    queuePendingOp({ type: 'delete', kind, id });
    state.cloud.error = err.message;
    notify();
  }
}

export async function savePrefs(patch) {
  state.prefs = { ...state.prefs, ...patch };
  writeOfflineCache();
  notify();

  if (!state.cloud.uid || state.cloud.offlineMode || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    queuePendingOp({ type: 'prefs', prefs: state.prefs });
    return;
  }

  try {
    await cloud.cloudSavePrefs(state.prefs);
  } catch (err) {
    queuePendingOp({ type: 'prefs', prefs: state.prefs });
    state.cloud.error = err.message;
    notify();
  }
}

export function resetLocalData() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (
        key.startsWith('presenter-pro:v1:') ||
        key === 'presenter-pro:v1:data' ||
        key === 'presenter-pro:v1:prefs' ||
        key === 'presenter-pro:v1:legacy-owner' ||
        key === 'presenter-pro:live'
      ) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    /* storage unavailable */
  }
}
