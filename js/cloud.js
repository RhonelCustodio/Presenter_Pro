/* ============================================================
   Presenter Pro — Firebase (Auth + Firestore) data layer
   Email/password accounts → per-account subcollections under
   users/{uid}. Graceful fallback to local storage when not
   configured.
   ============================================================ */

const SDK = 'https://www.gstatic.com/firebasejs/11.6.0';

const status = {
  ready: false,
  enabled: false,
  pending: true,
  authenticated: false,
  uid: null,
  email: null,
  displayName: null,
  projectId: null,
  loading: false,
  error: null
};

let fs = null;
let db = null;
let auth = null;
let authMod = null;
const authListeners = new Set();

export function cloudStatus() {
  return { ...status };
}

export function subscribeAuth(fn) {
  authListeners.add(fn);
  return () => authListeners.delete(fn);
}

function emitAuth() {
  const snapshot = cloudStatus();
  authListeners.forEach((fn) => {
    try {
      fn(snapshot);
    } catch (err) {
      console.error(err);
    }
  });
}

const hasConfig = (cfg) =>
  cfg && ['apiKey', 'authDomain', 'projectId', 'appId'].every((k) => typeof cfg[k] === 'string' && cfg[k].trim() && !/^YOUR_/i.test(cfg[k]));

function authError(err) {
  const code = err?.code || '';
  const messages = {
    'auth/invalid-email': 'That email address is not valid.',
    'auth/missing-password': 'Enter your password.',
    'auth/weak-password': 'Use a password with at least 6 characters.',
    'auth/email-already-in-use': 'An account already exists with that email. Sign in instead.',
    'auth/invalid-credential': 'Email or password is incorrect.',
    'auth/invalid-login-credentials': 'Email or password is incorrect.',
    'auth/user-not-found': 'No account exists with that email.',
    'auth/wrong-password': 'Email or password is incorrect.',
    'auth/user-disabled': 'This account has been disabled.',
    'auth/too-many-requests': 'Too many attempts. Wait a moment and try again.',
    'auth/network-request-failed': 'Could not reach server. Check your connection.',
    'auth/operation-not-allowed': 'Email/password sign-in is not enabled. Please check account settings.',
    'auth/unauthorized-domain': 'This domain is not authorized for cloud sign-in.'
  };
  const friendly = messages[code];
  const error = new Error(friendly || err?.message || 'Authentication failed.');
  error.code = code;
  return error;
}

function setUser(user) {
  // Old builds signed every browser in anonymously. Treat those sessions as
  // signed out so a real account gate appears; the local library is kept and
  // adopted by the first account that signs in.
  if (user?.isAnonymous) {
    setUser(null);
    authMod?.signOut(auth).catch((err) => console.warn('[Presenter Pro] Could not clear anonymous session:', err));
    return;
  }
  status.authenticated = !!user;
  status.uid = user?.uid || null;
  status.email = user?.email || null;
  status.displayName = user?.displayName || null;
  if (user) status.error = null;
}

export async function initCloud() {
  const cfg = window.PRESENTER_PRO_FIREBASE_CONFIG || {};
  if (!hasConfig(cfg)) {
    Object.assign(status, {
      pending: false,
      enabled: false,
      ready: false,
      error: 'Firebase keys not set — running in local-first mode.'
    });
    emitAuth();
    return cloudStatus();
  }

  try {
    const [appMod, authModule, firestoreMod] = await Promise.all([
      import(`${SDK}/firebase-app.js`),
      import(`${SDK}/firebase-auth.js`),
      import(`${SDK}/firebase-firestore.js`)
    ]);

    status.projectId = cfg.projectId;
    const app = appMod.initializeApp(cfg);
    auth = authModule.getAuth(app);
    authMod = authModule;
    try {
      db = firestoreMod.initializeFirestore(app, { experimentalForceLongPolling: true });
    } catch {
      db = firestoreMod.getFirestore(app);
    }
    fs = firestoreMod;

    try {
      await authMod.setPersistence(auth, authMod.browserLocalPersistence);
    } catch (err) {
      console.warn('[Presenter Pro] Could not enable persistent sign-in:', err);
    }

    // Resolve once Firebase has restored (or ruled out) a saved session.
    await new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      authMod.onAuthStateChanged(
        auth,
        (user) => {
          setUser(user);
          finish();
          emitAuth();
        },
        (err) => {
          status.error = authError(err).message;
          finish();
          emitAuth();
        }
      );
    });

    status.enabled = true;
    status.ready = true;
    status.pending = false;
    status.error = null;
  } catch (err) {
    status.pending = false;
    status.enabled = false;
    status.ready = false;
    status.error = err.message || 'Could not connect to cloud sync.';
    console.warn('[Presenter Pro] Firebase unavailable:', err);
  }
  emitAuth();
  return cloudStatus();
}

export async function signIn(email, password) {
  if (!auth || !authMod) throw new Error('Cloud service is not ready.');
  try {
    const credential = await authMod.signInWithEmailAndPassword(auth, String(email).trim(), password);
    return credential.user;
  } catch (err) {
    throw authError(err);
  }
}

export async function signUp(email, password) {
  if (!auth || !authMod) throw new Error('Cloud service is not ready.');
  try {
    const credential = await authMod.createUserWithEmailAndPassword(auth, String(email).trim(), password);
    return credential.user;
  } catch (err) {
    throw authError(err);
  }
}

export async function signOut() {
  if (!auth || !authMod) return;
  try {
    await authMod.signOut(auth);
  } catch (err) {
    throw authError(err);
  }
}

export async function sendPasswordReset(email) {
  if (!auth || !authMod) throw new Error('Cloud service is not ready.');
  try {
    await authMod.sendPasswordResetEmail(auth, String(email).trim());
  } catch (err) {
    throw authError(err);
  }
}

function requireUser() {
  if (!status.uid) throw new Error('Sign in to access your library.');
}

function userDoc(...segments) {
  requireUser();
  return fs.doc(db, 'users', status.uid, ...segments);
}

function userCollection(kind) {
  requireUser();
  return fs.collection(db, 'users', status.uid, kind);
}

export async function cloudLoad(kind) {
  if (!status.uid) return [];
  const snap = await fs.getDocs(userCollection(kind));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/** Persist an item; returns the stored item including its Firestore id. */
export async function cloudSave(kind, item) {
  if (!status.uid) return item;
  const { id, ...data } = item;
  const ref = id ? fs.doc(db, 'users', status.uid, kind, id) : fs.doc(userCollection(kind));
  await fs.setDoc(ref, { ...data, updatedAt: Date.now() }, { merge: true });
  return { ...item, id: ref.id };
}

export async function cloudDelete(kind, id) {
  if (!status.uid || !id) return;
  await fs.deleteDoc(fs.doc(db, 'users', status.uid, kind, id));
}

const BLOB_CHUNK_BYTES = 500 * 1024; // 500 KB raw -> ~667 KB base64 (< 1 MiB Firestore doc limit)

function bytesToBase64(bytes) {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

function base64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function saveBlobChunks(collectionName, assetId, blob) {
  if (!status.uid || !db || !fs || !assetId || !blob) return 0;
  const buf = await blob.arrayBuffer();
  const total = Math.max(1, Math.ceil(buf.byteLength / BLOB_CHUNK_BYTES));
  for (let i = 0; i < total; i++) {
    const slice = new Uint8Array(buf, i * BLOB_CHUNK_BYTES, Math.min(BLOB_CHUNK_BYTES, buf.byteLength - i * BLOB_CHUNK_BYTES));
    const ref = fs.doc(db, 'users', status.uid, collectionName, `${assetId}_${i}`);
    await fs.setDoc(ref, { assetId, index: i, data: bytesToBase64(slice), updatedAt: Date.now() });
  }
  return total;
}

async function loadBlobFromChunks(collectionName, assetId, chunkCount, mime) {
  if (!status.uid || !db || !fs || !assetId || !chunkCount) return null;
  const refs = Array.from({ length: chunkCount }, (_, i) =>
    fs.getDoc(fs.doc(db, 'users', status.uid, collectionName, `${assetId}_${i}`))
  );
  const snaps = await Promise.all(refs);
  if (snaps.some((s) => !s.exists())) return null;
  const parts = snaps.map((s) => base64ToBytes(s.data().data || ''));
  return new Blob(parts, { type: mime });
}

async function deleteBlobChunks(collectionName, assetId, chunkCount) {
  if (!status.uid || !db || !fs || !assetId || !chunkCount) return;
  await Promise.all(
    Array.from({ length: chunkCount }, (_, i) =>
      fs.deleteDoc(fs.doc(db, 'users', status.uid, collectionName, `${assetId}_${i}`)).catch(() => {})
    )
  );
}

export function cloudSaveAudioChunks(audioId, blob) {
  return saveBlobChunks('audioChunks', audioId, blob);
}

export function cloudLoadAudioBlob(audioId, chunkCount, mime = 'audio/mpeg') {
  return loadBlobFromChunks('audioChunks', audioId, chunkCount, mime || 'audio/mpeg');
}

export function cloudDeleteAudioChunks(audioId, chunkCount) {
  return deleteBlobChunks('audioChunks', audioId, chunkCount);
}

export function cloudSaveVideoChunks(videoId, blob) {
  return saveBlobChunks('videoChunks', videoId, blob);
}

export function cloudLoadVideoBlob(videoId, chunkCount, mime = 'video/mp4') {
  return loadBlobFromChunks('videoChunks', videoId, chunkCount, mime || 'video/mp4');
}

export function cloudDeleteVideoChunks(videoId, chunkCount) {
  return deleteBlobChunks('videoChunks', videoId, chunkCount);
}

export async function cloudLoadPrefs() {
  if (!status.uid) return null;
  const snap = await fs.getDoc(userDoc('meta', 'prefs'));
  return snap.exists() ? snap.data() : null;
}

export async function cloudSavePrefs(prefs) {
  if (!status.uid) return;
  await fs.setDoc(userDoc('meta', 'prefs'), { ...prefs, updatedAt: Date.now() }, { merge: true });
}

/** Push a whole local dataset up (used once on first cloud connection). */
export async function cloudMigrate(data) {
  if (!status.uid) return;
  for (const kind of Object.keys(data)) {
    const items = data[kind] || [];
    for (const item of items) {
      try {
        await cloudSave(kind, item);
      } catch (err) {
        console.warn('[Presenter Pro] migration skipped', kind, err);
      }
    }
  }
}

// ── Cross-device Live Sync ────────────────────────────────────────────────────
// Desktop pushes live state → users/{uid}/live/session
// Mobile reads it in real-time and sends commands → users/{uid}/live/command
// Desktop listens for commands and executes them locally.

let _liveStatePushTimer = null;

/** Desktop: push current live state to cloud (debounced 300 ms). */
export function cloudPushLiveState(payload) {
  if (!status.uid || !db || !fs) return;
  clearTimeout(_liveStatePushTimer);
  _liveStatePushTimer = setTimeout(async () => {
    try {
      const ref = fs.doc(db, 'users', status.uid, 'live', 'session');
      await fs.setDoc(ref, { ...payload, _pushedAt: Date.now() }, { merge: false });
    } catch (err) {
      console.warn('[Presenter Pro] live-state push failed:', err.message);
    }
  }, 300);
}

/** Desktop: clear live state from cloud when session ends. */
export async function cloudClearLiveState() {
  if (!status.uid || !db || !fs) return;
  try {
    const ref = fs.doc(db, 'users', status.uid, 'live', 'session');
    await fs.setDoc(ref, { active: false, _pushedAt: Date.now() }, { merge: false });
  } catch (err) {
    console.warn('[Presenter Pro] live-state clear failed:', err.message);
  }
}

/** Mobile: listen to live state pushed by desktop. Returns unsubscribe fn. */
export function cloudListenLiveState(callback) {
  if (!status.uid || !db || !fs) return () => {};
  const ref = fs.doc(db, 'users', status.uid, 'live', 'session');
  return fs.onSnapshot(ref, (snap) => {
    if (snap.exists()) callback(snap.data());
    else callback(null);
  }, (err) => console.warn('[Presenter Pro] live-state listen error:', err.message));
}

/** Mobile: send a remote command (next/prev/black/clear). */
export async function cloudSendRemoteCommand(cmd) {
  if (!status.uid || !db || !fs) return;
  try {
    const ref = fs.doc(db, 'users', status.uid, 'live', 'command');
    await fs.setDoc(ref, { cmd, _sentAt: Date.now() }, { merge: false });
  } catch (err) {
    console.warn('[Presenter Pro] remote command send failed:', err.message);
  }
}

/** Desktop: listen for commands sent by mobile. Returns unsubscribe fn. */
export function cloudListenRemoteCommand(callback) {
  if (!status.uid || !db || !fs) return () => {};
  const ref = fs.doc(db, 'users', status.uid, 'live', 'command');
  let lastSentAt = null;
  return fs.onSnapshot(ref, (snap) => {
    if (!snap.exists()) return;
    const data = snap.data();
    // ignore stale commands from before this session started
    if (lastSentAt === null) { lastSentAt = data._sentAt || 0; return; }
    if (data._sentAt <= lastSentAt) return;
    lastSentAt = data._sentAt;
    callback(data.cmd);
  }, (err) => console.warn('[Presenter Pro] remote command listen error:', err.message));
}

export const FIRESTORE_RULES = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null
                         && request.auth.uid == uid;
    }
  }
}`;