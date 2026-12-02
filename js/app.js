/* ============================================================
   Presenter Pro — application shell
   ============================================================ */

import {
  state,
  subscribe,
  initStore,
  saveItem,
  deleteItem,
  savePrefs,
  DEFAULT_PREFS,
  themeById,
  songById,
  serviceById,
  uid,
  resetLocalData,
  signInAccount,
  signUpAccount,
  signOutAccount,
  resetAccountPassword,
  enableOfflineMode,
  disableOfflineMode,
  pendingSyncCount,
  flushPendingOps
} from './store.js?v=16';
import { renderSlide, fontStack, FONT_OPTIONS, backgroundCss, DEFAULT_THEME } from './render.js?v=16';
import {
  live,
  onLive,
  isActive,
  flatten,
  setDeck,
  stop as stopLive,
  goTo,
  next as nextSlide,
  prev as prevSlide,
  toggleBlack,
  toggleClear,
  toggleLowerThird,
  setThemeOverride,
  updateCurrentSlide,
  toggleAutoAdvance,
  setAutoAdvanceInterval,
  stopAutoAdvance,
  setAlert,
  clearAlert,
  startTimer,
  pauseTimer,
  resumeTimer,
  resetTimer,
  stopTimer,
  adjustTimer,
  renderPreview as renderLivePreview,
  openOutput as openOutputWindow,
  openStageDisplay as openStageWindow,
  stageIsOpen,
  sendCommand,
  outputIsOpen,
  sync as syncLive
} from './live.js?v=16';
import {
  parseSongLyrics,
  exportLibraryJson,
  importLibraryJson,
  printServiceRunSheet,
  metronome
} from './tools.js?v=2';
import { FIRESTORE_RULES } from './cloud.js?v=13';
import {
  cloudListenRemoteCommand,
  cloudSendRemoteCommand,
  cloudListenLiveState,
  cloudSaveAudioChunks,
  cloudLoadAudioBlob,
  cloudDeleteAudioChunks,
  cloudSaveVideoChunks,
  cloudLoadVideoBlob,
  cloudDeleteVideoChunks
} from './cloud.js?v=13';
import { saveVideo, getVideo, deleteVideo, getVideoUrl } from './videos.js?v=6';
import { saveAudio, deleteAudio, getAudioUrl } from './audio.js?v=1';
import { BIBLE_BOOKS, bookByName, bookOptions, chapterOptions, bookUsfm } from './bible.js?v=7';
import {
  cacheChapterVerses,
  lookupOfflinePassage,
  downloadOfflineBible,
  getOfflineBibleStatus
} from './bible-offline.js?v=1';

/* ------------------------------------------------------------
   Utilities
   ------------------------------------------------------------ */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const escAttr = (value) => String(value ?? '').replace(/"/g, '&quot;');
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const icon = (name, cls = '') => `<i data-lucide="${name}" class="${cls}"></i>`;

const TRANSLATIONS = [
  { id: 'kjv', label: 'KJV' },
  { id: 'niv', label: 'NIV' },
  { id: 'asv', label: 'ASV' },
  { id: 'web', label: 'WEB' },
  { id: 'darby', label: 'Darby' },
  { id: 'ylt', label: 'YLT' }
];

/* NIV is copyrighted, so it comes from API.Bible rather than bible-api.com. */
const NIV_BIBLE_ID = '78a9f6124f344018-01';
const NIV_KEY_STORAGE = 'presenter-pro:api-bible-key';
const NIV_COPYRIGHT =
  'NIV® Copyright © 1973, 1978, 1984, 2011 by Biblica, Inc.™ Used by permission. All rights reserved worldwide.';
const getNivKey = () => {
  try {
    return localStorage.getItem(NIV_KEY_STORAGE) || '';
  } catch {
    return '';
  }
};
const hasNivKey = () => !!getNivKey();
const POPULAR = ['John 3:16', 'Psalm 23', 'Philippians 4:13', 'Isaiah 40:31', 'Romans 8:28', 'Proverbs 3:5-6'];
const translationOptions = (selected) =>
  TRANSLATIONS.map(
    (t) => `<option value="${t.id}" ${String(selected || 'kjv').toLowerCase() === t.id ? 'selected' : ''}>${t.label}</option>`
  ).join('');
const SAMPLE_THEME_SLIDE = { label: 'Verse 1', text: 'Holy, holy, holy\nLord God Almighty' };

const VIEW_STORAGE_KEY = 'presenter_pro_active_view';
function getSavedView() {
  try {
    const saved = localStorage.getItem(VIEW_STORAGE_KEY);
    if (saved && (saved in VIEW_META || saved === 'service-detail')) return saved;
  } catch {}
  return 'songs';
}
function setSavedView(view) {
  try {
    localStorage.setItem(VIEW_STORAGE_KEY, view);
  } catch {}
}

const ui = {
  view: getSavedView(),
  search: '',
  serviceId: null,
  draft: null,
  pendingAdd: null,
  songDraftBackup: null,
  textPanelOpen: false,
  sidebarHidden: (() => {
    try {
      return localStorage.getItem('presenter-pro:sidebar-hidden') === '1';
    } catch {
      return false;
    }
  })(),
  picker: { q: '' },
  auth: { mode: 'signin', email: '', error: '', notice: '', busy: false },
  scripture: {
    reference: 'John 3:16',
    translation: 'kjv',
    book: 'John',
    chapter: 3,
    from: '',
    to: '',
    loading: false,
    slides: null,
    result: null,
    error: null,
    offline: false,
    nivSetup: false,
    bibleDownloading: false,
    bibleProgress: 0
  }
};

/* ------------------------------------------------------------
   Chrome (header / nav / live panel)
   ------------------------------------------------------------ */
const VIEW_META = {
  songs: { title: 'Songs', subtitle: 'Your worship library', search: 'Search songs…' },
  scripture: { title: 'Scripture', subtitle: 'Look up and project passages', search: null },
  media: { title: 'Media', subtitle: 'Backgrounds and visuals', search: 'Search media…' },
  mp3: { title: 'MP3', subtitle: 'Music and audio tracks for speaker output', search: 'Search MP3 tracks…' },
  themes: { title: 'Themes', subtitle: 'Typography, colour and layout presets', search: null },
  services: { title: 'Services', subtitle: 'Plan and run your gatherings', search: 'Search services…' },
  'service-detail': { title: 'Service Builder', subtitle: 'Order of service', search: null },
  output: { title: 'Output', subtitle: 'Projector and display control', search: null },
  settings: { title: 'Settings', subtitle: 'Account sync, presentation defaults and backup', search: null }
};

function refreshIcons() {
  if (window.lucide?.createIcons) window.lucide.createIcons();
}

function toast() {}

function openModal({ title, subtitle = '', body, footer = '', size = 'max-w-2xl' }) {
  const root = $('#modal-root');
  root.innerHTML = `
    <div class="modal-backdrop" data-backdrop>
      <div class="modal-card ${size}" role="dialog" aria-modal="true" aria-label="${escAttr(title)}">
        <div class="modal-header">
          <div>
            <h2 class="font-display text-xl leading-tight text-slate-50">${esc(title)}</h2>
            ${subtitle ? `<p class="mt-1 text-[11px] text-slate-500">${esc(subtitle)}</p>` : ''}
          </div>
          <button type="button" class="btn-icon !h-8 !w-8" data-act="close-modal" aria-label="Close">${icon('x')}</button>
        </div>
        <div class="modal-body scroll-slim">${body}</div>
        ${footer ? `<div class="modal-footer">${footer}</div>` : ''}
      </div>
    </div>`;
  document.body.style.overflow = 'hidden';
  refreshIcons();
  const firstInput = root.querySelector('input:not([type="checkbox"]):not([type="range"]):not([type="color"]), textarea');
  if (firstInput) setTimeout(() => firstInput.focus(), 60);
}

function closeModal() {
  finishSlideDrag(false);
  const root = $('#modal-root');
  if (root) root.innerHTML = '';
  document.body.style.overflow = '';
  ui.draft = null;
  ui.pendingAdd = null;
  ui.songDraftBackup = null;
}

function sectionHeader({ eyebrow, title, meta, actions = '', back = '' }) {
  return `
    ${back}
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div class="min-w-0">
        <p class="micro-label">${esc(eyebrow)}</p>
        <h2 class="mt-1.5 font-display text-[26px] leading-tight text-slate-50">${esc(title)}</h2>
        <p class="mt-1 text-[11px] text-slate-500">${esc(meta)}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">${actions}</div>
    </div>`;
}

function emptyState({ iconName, title, message, action = '' }) {
  return `
    <div class="flex flex-col items-center justify-center py-16 text-center">
      <div class="empty-ornament">${icon(iconName)}</div>
      <h3 class="mt-4 font-display text-lg text-slate-200">${esc(title)}</h3>
      <p class="mt-1.5 max-w-sm text-[11px] leading-relaxed text-slate-500">${esc(message)}</p>
      ${action ? `<div class="mt-5">${action}</div>` : ''}
    </div>`;
}

function renderHeader() {
  const meta = VIEW_META[ui.view] || VIEW_META.songs;
  let title = meta.title;
  if (ui.view === 'service-detail') {
    const svc = serviceById(ui.serviceId);
    if (svc) title = svc.name;
  }
  $('#page-title').textContent = title;
  $('#page-subtitle').textContent = meta.subtitle;

  const searchInput = $('#global-search');
  const wrapper = searchInput?.parentElement;
  if (wrapper) wrapper.style.display = meta.search ? '' : 'none';
  if (searchInput && meta.search) searchInput.placeholder = meta.search;
}

function renderNavState() {
  $$('[data-nav]').forEach((btn) => {
    const nav = btn.dataset.nav;
    const active = nav === ui.view || (nav === 'services' && ui.view === 'service-detail');
    btn.classList.toggle('is-active', active);
  });
}

function renderCloudBadge() {
  const c = state.cloud;
  const signedIn = c.enabled && !!c.uid && !c.offlineMode;
  const logoutBtn = $('#sidebar-logout-btn');
  if (logoutBtn) logoutBtn.classList.toggle('hidden', !signedIn);

  const pill = $('#offline-status-pill');
  const pillText = $('#offline-status-text');
  if (pill && pillText) {
    const isOffline = !!c.offlineMode || c.online === false;
    pill.classList.toggle('hidden', !isOffline);
    pill.classList.toggle('inline-flex', isOffline);
    if (isOffline) {
      const pending = pendingSyncCount();
      pillText.textContent = pending > 0 ? `Offline · ${pending} pending` : 'Offline Mode';
    }
  }
}

function renderAuthGate() {
  const root = $('#auth-root');
  const appShell = $('#app-shell');
  if (!root) return;
  const c = state.cloud;
  if (c.offlineMode) {
    if (root.innerHTML) root.innerHTML = '';
    root.dataset.key = '';
    if (appShell) appShell.classList.remove('hidden');
    return;
  }
  // If cloud is enabled, require auth: user must be logged in (uid) and done loading
  // If cloud is pending (initializing), require auth screen/loader as well so nothing flashes
  const required = (c.enabled || c.pending) ? (!c.uid || c.loading) : false;

  if (!required) {
    if (root.innerHTML) root.innerHTML = '';
    root.dataset.key = '';
    if (appShell) appShell.classList.remove('hidden');
    return;
  }

  // App shell must remain hidden while unauthenticated or loading
  if (appShell) appShell.classList.add('hidden');

  const pending = c.pending;
  const loading = !!c.uid && c.loading;

  if (pending) {
    const key = 'pending';
    if (root.dataset.key === key) return;
    root.dataset.key = key;
    root.innerHTML = `
      <div class="fixed inset-0 z-[70] flex items-center justify-center bg-ink-950 px-4 py-8 backdrop-blur-xl">
        <div class="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_70%_at_20%_0%,rgba(201,162,39,0.14),transparent_60%),radial-gradient(70%_60%_at_100%_100%,rgba(139,123,216,0.12),transparent_65%)]"></div>
        <div class="panel relative w-full max-w-sm p-7 text-center">
          <div class="mx-auto grid h-12 w-12 place-items-center rounded-full border border-gold-500/20 bg-gold-500/10 text-gold-300">${icon('loader-2', 'h-5 w-5 animate-spin')}</div>
          <h2 class="mt-4 font-display text-xl text-slate-50">Presenter Pro</h2>
          <p class="mt-2 text-[10px] leading-relaxed text-slate-500">Connecting to cloud library…</p>
        </div>
      </div>`;
    refreshIcons();
    return;
  }

  const a = ui.auth;
  const key = [loading ? 'loading' : 'form', a.mode, a.error, a.notice, a.busy ? '1' : '0', c.email || ''].join('|');
  if (root.dataset.key === key) return;
  root.dataset.key = key;

  if (loading) {
    root.innerHTML = `
      <div class="fixed inset-0 z-[70] flex items-center justify-center bg-ink-950 px-4 py-8 backdrop-blur-xl">
        <div class="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_70%_at_20%_0%,rgba(201,162,39,0.14),transparent_60%),radial-gradient(70%_60%_at_100%_100%,rgba(139,123,216,0.12),transparent_65%)]"></div>
        <div class="panel relative w-full max-w-sm p-7 text-center">
          <div class="mx-auto grid h-12 w-12 place-items-center rounded-full border border-gold-500/20 bg-gold-500/10 text-gold-300">${icon('loader-2', 'h-5 w-5 animate-spin')}</div>
          <h2 class="mt-4 font-display text-xl text-slate-50">Loading your library</h2>
          <p class="mt-1.5 truncate text-[11px] text-slate-500" title="${escAttr(c.email || '')}">${esc(c.email || 'Signed in')}</p>
          <p class="mt-4 text-[10px] leading-relaxed text-slate-600">Fetching your songs, services, themes and saved passages.</p>
        </div>
      </div>`;
    refreshIcons();
    return;
  }

  const signup = a.mode === 'signup';
  root.innerHTML = `
    <div class="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-ink-950 px-4 py-8 backdrop-blur-xl">
      <div class="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_70%_at_20%_0%,rgba(201,162,39,0.14),transparent_60%),radial-gradient(70%_60%_at_100%_100%,rgba(139,123,216,0.12),transparent_65%)]"></div>
      <div class="panel relative w-full max-w-md p-6 sm:p-8">
        <div class="flex items-center gap-3">
          <div class="relative grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-gold-200 via-gold-400 to-gold-600 shadow-gold">
            <span class="font-display text-[22px] font-semibold leading-none text-ink-950">P</span>
            <span class="absolute inset-0 rounded-xl ring-1 ring-inset ring-white/30"></span>
          </div>
          <div>
            <p class="font-display text-lg leading-tight text-gold-50">Presenter Pro</p>
            <p class="text-[10px] uppercase tracking-[0.2em] text-slate-600">Account library</p>
          </div>
        </div>

        <h2 class="mt-6 font-display text-2xl leading-tight text-slate-50">${signup ? 'Create your account' : 'Welcome back'}</h2>
        <p class="mt-1.5 text-[11px] leading-relaxed text-slate-500">${signup ? 'Create an account to keep your songs, services, themes, passages and media synced across all your devices.' : 'Sign in to access your saved songs, services, and presentation library.'}</p>

        <form data-form="auth" class="mt-6 space-y-3.5">
          <div>
            <label class="field-label" for="auth-email">Email</label>
            <input id="auth-email" name="email" type="email" class="input" value="${escAttr(a.email)}" autocomplete="email" placeholder="you@church.org" required ${a.busy ? 'disabled' : ''} />
          </div>
          <div>
            <label class="field-label" for="auth-password">Password</label>
            <input id="auth-password" name="password" type="password" class="input" autocomplete="${signup ? 'new-password' : 'current-password'}" placeholder="${signup ? 'At least 6 characters' : 'Your password'}" minlength="6" required ${a.busy ? 'disabled' : ''} />
          </div>
          ${signup ? `<div>
            <label class="field-label" for="auth-confirm">Confirm password</label>
            <input id="auth-confirm" name="confirm" type="password" class="input" autocomplete="new-password" placeholder="Repeat your password" minlength="6" required ${a.busy ? 'disabled' : ''} />
          </div>` : ''}

          ${a.error ? `<p class="flex gap-2 rounded-lg border border-red-400/20 bg-red-400/5 p-2.5 text-[10px] leading-relaxed text-red-200">${icon('circle-alert', 'mt-px h-3.5 w-3.5 shrink-0')}<span>${esc(a.error)}</span></p>` : ''}
          ${a.notice ? `<p class="flex gap-2 rounded-lg border border-sage/20 bg-sage/5 p-2.5 text-[10px] leading-relaxed text-sage">${icon('mail-check', 'mt-px h-3.5 w-3.5 shrink-0')}<span>${esc(a.notice)}</span></p>` : ''}

          <button type="submit" class="btn-gold w-full !justify-center ${a.busy ? 'cursor-wait opacity-70' : ''}" ${a.busy ? 'disabled' : ''}>
            ${icon(a.busy ? 'loader-2' : signup ? 'user-plus' : 'log-in', a.busy ? 'animate-spin' : '')}
            <span>${a.busy ? (signup ? 'Creating account…' : 'Signing in…') : signup ? 'Create account' : 'Sign in'}</span>
          </button>
        </form>

        <div class="mt-5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <button type="button" class="text-slate-400 transition hover:text-white" data-act="toggle-auth-mode">${signup ? 'I already have an account' : 'Create an account'}</button>
          ${signup ? '' : `<button type="button" class="text-slate-500 transition hover:text-gold-200" data-act="auth-reset">Forgot password?</button>`}
        </div>

        <div class="mt-4 pt-4 border-t border-white/5 flex items-center justify-between gap-3">
          <span class="text-[10px] text-slate-500">No internet connection?</span>
          <button type="button" class="btn-outline !py-1.5 !px-3 !text-[11px]" data-act="enter-offline">
            ${icon('wifi-off', 'h-3.5 w-3.5')} Continue Offline
          </button>
        </div>

        <p class="mt-6 border-t border-white/5 pt-4 text-[10px] leading-relaxed text-slate-600">Your worship library is synced across devices under your account so your songs, services, themes, passages and media are always ready.</p>
      </div>
    </div>`;
  refreshIcons();
  if (!a.busy) {
    const email = root.querySelector('input[name="email"]');
    setTimeout(() => {
      if (!email || document.activeElement?.tagName === 'INPUT') return;
      email.focus();
    }, 60);
  }
}

/* ------------------------------------------------------------
   View dispatch
   ------------------------------------------------------------ */
function applyRightSidebarWidth(width) {
  const aside = $('#right-sidebar');
  if (!aside) return;
  const clamped = Math.max(300, Math.min(620, Math.round(Number(width) || 372)));
  aside.style.width = `${clamped}px`;
}

function initRightSidebarResizer() {
  const aside = $('#right-sidebar');
  const handle = $('#right-sidebar-resizer');
  if (!aside || !handle) return;

  try {
    const saved = Number(localStorage.getItem('presenter-pro:right-sidebar-width'));
    if (saved) applyRightSidebarWidth(saved);
  } catch {}

  let dragging = false;
  let startX = 0;
  let startW = 372;

  handle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragging = true;
    startX = e.clientX;
    startW = aside.getBoundingClientRect().width || 372;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';
    handle.setPointerCapture?.(e.pointerId);
  });

  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const nextW = startW + (startX - e.clientX);
    applyRightSidebarWidth(nextW);
  });

  const stopDrag = () => {
    if (!dragging) return;
    dragging = false;
    document.body.style.userSelect = '';
    document.body.style.cursor = '';
    const finalW = Math.round(aside.getBoundingClientRect().width);
    try {
      localStorage.setItem('presenter-pro:right-sidebar-width', String(finalW));
    } catch {}
  };

  window.addEventListener('pointerup', stopDrag);
  window.addEventListener('pointercancel', stopDrag);

  handle.addEventListener('dblclick', () => {
    applyRightSidebarWidth(372);
    try {
      localStorage.setItem('presenter-pro:right-sidebar-width', '372');
    } catch {}
  });
}

function applySidebarState() {
  const aside = $('#desktop-sidebar');
  const btn = $('#btn-toggle-sidebar');
  if (aside) {
    aside.classList.add('lg:flex');
    aside.classList.remove('lg:hidden');
    aside.classList.toggle('is-collapsed', !!ui.sidebarHidden);
  }
  if (btn) {
    btn.title = ui.sidebarHidden ? 'Show sidebar (Ctrl+B)' : 'Hide sidebar (Ctrl+B)';
    btn.classList.toggle('is-active', ui.sidebarHidden);
  }
}

function renderAll() {
  if (!state.hydrated) return;
  applySidebarState();
  renderNavState();
  renderHeader();
  renderCloudBadge();
  renderAuthGate();
  renderView();
  renderPreviewPanel();
  renderQueue();
  renderFloatingMp3Bar();
}

function renderView() {
  const root = $('#view-root');
  if (!root) return;
  let html = '';
  switch (ui.view) {
    case 'songs':
      html = songsView();
      break;
    case 'scripture':
      html = scriptureView();
      break;
    case 'media':
      html = mediaView();
      break;
    case 'mp3':
      html = mp3View();
      break;
    case 'themes':
      html = themesView();
      break;
    case 'services':
      html = servicesView();
      break;
    case 'service-detail':
      html = serviceDetailView();
      break;
    case 'output':
      html = outputView();
      break;
    case 'settings':
      html = settingsView();
      break;
    default:
      html = songsView();
  }
  root.innerHTML = `<div class="view-enter">${html}</div>`;
  refreshIcons();
  hydrateThemePreviews();
  hydrateLiveStages();
  hydrateMediaVideos();
  if (ui.view === 'scripture') refreshOfflineBibleStatus();
}

function navigate(view) {
  if (view === 'service-detail') return;
  ui.view = view;
  setSavedView(view);
  ui.serviceId = null;
  ui.search = '';
  const search = $('#global-search');
  if (search) search.value = '';
  renderAll();
  closeMobileNav();
  $('#view-scroll')?.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ------------------------------------------------------------
   SONG METADATA
   ------------------------------------------------------------ */
function songMetaLine(song, fallback = '') {
  return [song.author, song.key ? `Key ${song.key}` : '', song.bpm ? `${song.bpm} BPM` : ''].filter(Boolean).join(' · ') || fallback;
}

function librarySearchBar(placeholder) {
  return `
    <div class="relative mt-5 max-w-md">
      <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">${icon('search', 'h-3.5 w-3.5')}</span>
      <input id="global-search" type="search" value="${escAttr(ui.search)}" placeholder="${escAttr(placeholder)}" class="input !pl-9 !py-2 !text-xs" autocomplete="off" />
    </div>`;
}

/* ------------------------------------------------------------
   SONGS
   ------------------------------------------------------------ */
function songsGridHtml() {
  const q = ui.search.trim().toLowerCase();
  const songs = state.songs.filter((song) => {
    if (!q) return true;
    const haystack = [song.title, song.author || '', ...(song.slides || []).map((slide) => slide.text || '')].join(' ').toLowerCase();
    return haystack.includes(q);
  });
  return songs.length
    ? `<div class="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">${songs.map(songCard).join('')}</div>`
    : `<div class="panel mt-5">${emptyState({
        iconName: 'music-4',
        title: q ? 'No songs match' : 'Build your song library',
        message: q
          ? 'Try a different title or a phrase from the lyrics.'
          : 'Add a song with its lyrics. Every stanza becomes a slide you can project.',
        action: ''
      })}</div>`;
}

function songsView() {
  const slideTotal = state.songs.reduce((n, s) => n + (s.slides?.length || 0), 0);

  const actions = `
    <button class="btn-outline" data-act="smart-import-song">${icon('file-text')} Smart Import</button>
    <button class="btn-gold" data-act="new-song">${icon('plus')} New song</button>`;

  return `
    ${sectionHeader({
      eyebrow: 'Worship library',
      title: 'Songs',
      meta: `${plural(state.songs.length, 'song')} · ${plural(slideTotal, 'lyric slide')}`,
      actions
    })}
    ${librarySearchBar('Search songs by title or lyrics… (/ )')}
    <div id="library-results">${songsGridHtml()}</div>`;
}

function songCard(song) {
  const theme = themeById(song.themeId);
  const first = song.slides?.[0] || { label: '', text: '' };
  const gradient = backgroundCss(theme);
  const firstLine = (first.text || '').split('\n').slice(0, 2).join(' · ');
  const meta = songMetaLine(song);

  return `
    <article class="panel panel-hover group overflow-hidden p-2.5">
      <div class="song-thumb" style="${escAttr(gradient)}">
        <div class="absolute inset-0 z-10 flex flex-col justify-center px-4">
          <p class="text-[8px] uppercase tracking-[0.24em]" style="color:${escAttr(theme.accent)}">${esc(first.label || 'Song')}</p>
          <p class="mt-1.5 line-clamp-2 text-[12px] leading-snug" style="font-family:${escAttr(fontStack(theme.text.font))};color:${escAttr(theme.text.color)}">${esc(firstLine || 'No lyrics yet')}</p>
        </div>
        <div class="absolute inset-0 z-20 bg-ink-950/50 opacity-0 transition duration-200 group-hover:opacity-100"></div>
        <button type="button" class="absolute inset-0 z-30 grid place-items-center opacity-0 transition duration-200 group-hover:opacity-100" data-act="present-song" data-id="${song.id}">
          <span class="btn-gold pointer-events-none">${icon('play')} Present</span>
        </button>
      </div>
      <div class="px-1.5 pb-1 pt-3">
        <h3 class="truncate text-[13px] font-medium text-slate-100">${esc(song.title)}</h3>
        ${meta ? `<p class="mt-1 truncate text-[10px] text-slate-600">${esc(meta)}</p>` : ''}
        <div class="mt-2 flex items-center justify-between gap-2">
          <span class="truncate text-[10px] text-slate-600">${plural(song.slides?.length || 0, 'slide')}</span>
          <div class="flex items-center gap-1 opacity-0 transition duration-200 group-hover:opacity-100">
            <button type="button" class="btn-icon !h-7 !w-7" data-act="add-song-to-service" data-id="${song.id}" title="Add to service">${icon('list-plus')}</button>
            <button type="button" class="btn-icon !h-7 !w-7" data-act="edit-song" data-id="${song.id}" title="Edit song">${icon('pencil')}</button>
            <button type="button" class="btn-icon !h-7 !w-7 hover:!border-red-400/40 hover:!text-red-300" data-act="delete-song" data-id="${song.id}" title="Delete song">${icon('trash-2')}</button>
          </div>
        </div>
      </div>
    </article>`;
}

function openSongEditor(id) {
  const existing = id ? songById(id) : null;
  ui.draft = existing
    ? JSON.parse(JSON.stringify(existing))
    : {
        title: '',
        themeId: state.prefs.defaultThemeId,
        slides: [{ label: 'Verse 1', text: '' }]
      };
  renderSongModal();
}

function hydrateSongThemePreview() {
  const el = document.getElementById('song-theme-preview');
  if (!el || !ui.draft) return;
  const theme = themeById(ui.draft.themeId);
  const sampleSlide = ui.draft.slides?.[0] || SAMPLE_THEME_SLIDE;
  renderSlide(el, {
    slide: sampleSlide,
    theme
  });
}

function renderSongModal() {
  const d = ui.draft;
  if (!d) return;
  const previousList = document.querySelector('[data-slide-list]');
  const previousScroll = previousList ? previousList.scrollTop : 0;
  const currentTheme = themeById(d.themeId);

  const slides = (d.slides || [])
    .map(
      (slide, i) => `
      <div class="slide-row rounded-xl border border-white/5 bg-white/[0.02] p-2.5" data-slide-row="${i}">
        <div class="flex items-center gap-1.5">
          <span class="slide-drag" data-slide-drag="${i}" title="Drag to reorder" aria-label="Drag slide ${i + 1} to reorder">${icon('grip-vertical', 'h-3.5 w-3.5')}</span>
          <input data-slide-index="${i}" data-slide-field="label" value="${escAttr(slide.label)}" placeholder="Label" list="slide-labels" class="input min-w-0 flex-1 !py-1 !text-[11px]" />
          <span class="shrink-0 font-mono text-[10px] text-slate-600">#${i + 1}</span>
          <button type="button" class="btn-icon !h-6 !w-6" data-act="move-slide" data-index="${i}" data-dir="-1" title="Move up" ${i === 0 ? 'disabled' : ''}>${icon('arrow-up', 'h-3.5 w-3.5')}</button>
          <button type="button" class="btn-icon !h-6 !w-6" data-act="move-slide" data-index="${i}" data-dir="1" title="Move down" ${i === d.slides.length - 1 ? 'disabled' : ''}>${icon('arrow-down', 'h-3.5 w-3.5')}</button>
          <button type="button" class="btn-icon !h-6 !w-6 !text-slate-500 hover:!text-red-300" data-act="remove-slide" data-index="${i}" ${d.slides.length === 1 ? 'disabled' : ''} title="Remove slide">${icon('x', 'h-3.5 w-3.5')}</button>
        </div>
        <textarea data-slide-index="${i}" data-slide-field="text" rows="3" class="textarea mt-2 !text-xs" placeholder="Lyrics for this screen…">${esc(slide.text)}</textarea>
        <input data-slide-index="${i}" data-slide-field="notes" value="${escAttr(slide.notes || '')}" class="input mt-1.5 !py-1 !text-[10px]" placeholder="Presenter cue — private to the live panel" />
      </div>`
    )
    .join('');

  openModal({
    title: d.id ? 'Edit song' : 'New song',
    subtitle: 'Each block becomes one projected slide. Keep lines short for readability.',
    size: 'max-w-4xl',
    body: `
      <datalist id="slide-labels">
        ${['Intro', 'Verse 1', 'Verse 2', 'Verse 3', 'Verse 4', 'Pre-Chorus', 'Chorus', 'Bridge', 'Tag', 'Instrumental', 'Outro']
          .map((l) => `<option value="${l}"></option>`)
          .join('')}
      </datalist>
      <input id="song-theme-upload" type="file" accept="image/*,video/mp4" class="hidden" />
      <div class="grid gap-5 md:grid-cols-[1fr_1.15fr]">
        <div class="space-y-3">
          <div>
            <label class="field-label">Title</label>
            <input data-song-field="title" value="${escAttr(d.title)}" class="input" placeholder="Amazing Grace" />
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="field-label">Author</label>
              <input data-song-field="author" value="${escAttr(d.author || '')}" class="input !py-1.5 !text-[11px]" placeholder="John Newton" />
            </div>
            <div>
              <label class="field-label">Key</label>
              <input data-song-field="key" value="${escAttr(d.key || '')}" class="input !py-1.5 !text-[11px]" placeholder="G" />
            </div>
            <div>
              <label class="field-label">Tempo (BPM)</label>
              <input type="number" min="20" max="300" data-song-field="bpm" value="${escAttr(d.bpm || '')}" class="input !py-1.5 !text-[11px]" placeholder="72" />
            </div>
            <div>
              <label class="field-label">CCLI / License</label>
              <input data-song-field="ccli" value="${escAttr(d.ccli || '')}" class="input !py-1.5 !text-[11px]" placeholder="Public Domain" />
            </div>
          </div>
          <div>
            <label class="field-label">Tags</label>
            <input data-song-field="tags" value="${escAttr(Array.isArray(d.tags) ? d.tags.join(', ') : d.tags || '')}" class="input !py-1.5 !text-[11px]" placeholder="Grace, Opening, Communion" />
          </div>
          <div class="rounded-xl border border-white/5 bg-white/[0.02] p-3 space-y-2.5">
            <div class="flex items-center justify-between">
              <span class="micro-label">Theme &amp; Background Preview</span>
              <span class="text-[10px] text-slate-400 truncate max-w-[130px] text-right font-medium">${esc(currentTheme.name)}</span>
            </div>
            <div class="aspect-video w-full overflow-hidden rounded-lg border border-white/10 bg-black">
              <div id="song-theme-preview" class="h-full w-full"></div>
            </div>
            <div class="flex items-center gap-2 pt-0.5">
              <button type="button" class="btn-outline flex-1 !py-1.5 !text-[11px]" data-act="upload-song-theme" title="Upload a JPG/PNG image or an MP4 video as this song's background">
                ${icon('upload')} Upload background
              </button>
              <button type="button" class="btn-outline flex-1 !py-1.5 !text-[11px]" data-act="create-custom-theme" title="Open the full theme designer to customize font, layout and backgrounds">
                ${icon('palette')} Custom designer
              </button>
            </div>
          </div>

          <p class="flex gap-1.5 text-[10px] leading-relaxed text-slate-600">
            ${icon('info', 'mt-px h-3 w-3 shrink-0')}
            <span>Upload a custom image or MP4 video background, or open the designer to customize the type and layout.</span>
          </p>
        </div>
        <div>
          <div class="flex items-center justify-between gap-2 pb-2">
            <div class="flex min-w-0 items-baseline gap-2">
              <span class="field-label !mb-0 shrink-0">Slides · ${d.slides.length}</span>
              <span class="hidden truncate text-[10px] text-slate-600 sm:inline">drag a slide to reorder</span>
            </div>
            <div class="flex items-center gap-1.5">
              <button type="button" class="btn-outline !px-2 !py-1 !text-[10px]" data-act="smart-import-song">${icon('file-text')} Smart Paste</button>
              <button type="button" class="btn-outline !px-2 !py-1 !text-[10px]" data-act="add-slide">${icon('plus')} Add slide</button>
            </div>
          </div>
          <div class="scroll-slim max-h-[46vh] space-y-2 overflow-y-auto pr-1" data-slide-list>${slides}</div>
        </div>
      </div>`,
    footer: `
      <button type="button" class="btn-ghost" data-act="close-modal">Cancel</button>
      <button type="button" class="btn-gold" data-act="save-song">${icon('check')} Save song</button>`
  });
  hydrateSongThemePreview();
  const list = document.querySelector('[data-slide-list]');
  if (list) list.scrollTop = previousScroll;
}

async function saveSongFromModal() {
  const d = ui.draft;
  if (!d) return;
  if (!d.title.trim()) return toast('Add a song title first.', 'error');
  const slides = (d.slides || []).filter((s) => (s.text || '').trim() || (s.label || '').trim());
  if (!slides.length) return toast('Add at least one lyric slide.', 'error');
  const tags = Array.isArray(d.tags) ? d.tags : String(d.tags || '').split(',').map((t) => t.trim()).filter(Boolean);
  const bpm = d.bpm === '' || d.bpm == null ? null : Number(d.bpm);
  await saveItem('songs', {
    ...d,
    title: d.title.trim(),
    author: String(d.author || '').trim(),
    key: String(d.key || '').trim(),
    ccli: String(d.ccli || '').trim(),
    bpm: Number.isFinite(bpm) && bpm > 0 ? bpm : null,
    tags,
    slides
  });
  closeModal();
  toast('Song saved.');
}

/* ------------------------------------------------------------
   SCRIPTURE
   ------------------------------------------------------------ */
function scriptureView() {
  const saved = state.verses;
  const savedCards = saved.length
    ? saved
        .map(
          (v) => `
        <div class="group rounded-xl border border-white/5 bg-white/[0.02] p-3 transition hover:border-gold-500/25">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <p class="truncate text-xs font-medium text-slate-200">${esc(v.reference)}</p>
              <p class="text-[10px] text-slate-600">${(v.slides || []).length} slide${(v.slides || []).length === 1 ? '' : 's'}</p>
            </div>
            <span class="badge-type">${esc(v.translation || 'KJV')}</span>
          </div>
          <p class="mt-2 line-clamp-2 text-[11px] leading-relaxed text-slate-500">${esc((v.slides?.[0]?.text || '').slice(0, 160))}</p>
          ${v.copyright ? `<p class="mt-1.5 line-clamp-2 text-[9px] leading-relaxed text-slate-600">${esc(v.copyright)}</p>` : ''}
          <div class="mt-2.5 flex items-center gap-1">
            <button type="button" class="btn-outline !px-2 !py-1 !text-[10px]" data-act="present-verse" data-id="${v.id}">${icon('play')} Present</button>
            <button type="button" class="btn-icon !h-7 !w-7" data-act="add-verse-to-service" data-id="${v.id}" title="Add to service">${icon('list-plus')}</button>
            <button type="button" class="btn-icon !h-7 !w-7 ml-auto hover:!border-red-400/40 hover:!text-red-300" data-act="delete-verse" data-id="${v.id}" title="Remove">${icon('trash-2')}</button>
          </div>
        </div>`
        )
        .join('')
    : `<p class="mt-3 rounded-xl border border-dashed border-white/10 p-4 text-center text-[11px] leading-relaxed text-slate-600">Saved passages appear here for quick recall mid-service.</p>`;

  const browseBook = bookByName(ui.scripture.book) || bookByName('John') || BIBLE_BOOKS[0];

  return `
    ${sectionHeader({
      eyebrow: 'The Word',
      title: 'Scripture',
      meta: `${saved.length} saved passage${saved.length === 1 ? '' : 's'} · 66 books · Scripture library`,
      actions: `<button class="btn-outline" data-act="new-verse">${icon('plus')} Manual passage</button>`
    })}

    <div class="mt-6 grid gap-5 lg:grid-cols-[1.55fr_1fr]">
      <div class="space-y-5">
        <div class="panel p-4 flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.03] text-gold-300">${icon('database', 'h-4 w-4')}</span>
            <div class="min-w-0">
              <p class="text-xs font-medium text-slate-200">Offline Bible (KJV)</p>
              <p id="offline-bible-status" class="text-[10px] text-slate-500 truncate">Checking offline Bible storage…</p>
            </div>
          </div>
          <button type="button" class="btn-outline !py-1.5 !text-[11px]" data-act="download-offline-bible" ${ui.scripture.bibleDownloading ? 'disabled' : ''}>
            ${icon(ui.scripture.bibleDownloading ? 'loader-2' : 'download', ui.scripture.bibleDownloading ? 'animate-spin' : '')}
            <span>${ui.scripture.bibleDownloading ? `Downloading (${ui.scripture.bibleProgress}%)…` : 'Download Full KJV'}</span>
          </button>
        </div>

        <div class="panel p-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="micro-label">Browse the whole Bible</p>
            <span class="text-[10px] text-slate-600">66 books · Genesis → Revelation</span>
          </div>
          <form data-form="browse" class="mt-3 space-y-2">
            <div class="grid grid-cols-2 gap-2 sm:grid-cols-[1.45fr_.75fr_.65fr_.65fr]">
              <select name="book" data-browse-book class="select min-w-0">${bookOptions(browseBook.name)}</select>
              <select name="chapter" class="select min-w-0">${chapterOptions(browseBook, ui.scripture.chapter)}</select>
              <input name="from" value="${escAttr(ui.scripture.from)}" inputmode="numeric" pattern="[0-9]*" class="input min-w-0" placeholder="From v." aria-label="First verse (optional)" />
              <input name="to" value="${escAttr(ui.scripture.to)}" inputmode="numeric" pattern="[0-9]*" class="input min-w-0" placeholder="To v." aria-label="Last verse (optional)" />
            </div>
            <div class="flex flex-col gap-2 sm:flex-row">
              <select name="translation" class="select sm:w-32" aria-label="Translation">${translationOptions(ui.scripture.translation)}</select>
              <button type="submit" class="btn-gold flex-1">${icon('book-open')} Read chapter</button>
            </div>
            <p class="flex gap-1.5 text-[10px] leading-relaxed text-slate-600">
              ${icon('info', 'mt-px h-3 w-3 shrink-0')}
              <span>Reads the complete chapter by default — every verse becomes one slide. Add verse numbers to narrow the range.</span>
            </p>
          </form>
        </div>
        <div class="panel p-5">
          <form data-form="scripture" class="flex flex-col gap-2 sm:flex-row">
            <div class="relative flex-1">
              <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">${icon('search', 'h-3.5 w-3.5')}</span>
              <input name="reference" value="${escAttr(ui.scripture.reference)}" placeholder="John 3:16 · Psalm 23:1-6" class="input !pl-9" autocomplete="off" />
            </div>
            <select name="translation" class="select sm:w-28">
              ${translationOptions(ui.scripture.translation)}
            </select>
            <button type="submit" class="btn-gold">${icon('book-open')} Look up</button>
          </form>
          <div class="mt-3 flex flex-wrap items-center gap-1.5">
            <span class="mr-1 py-1 text-[10px] uppercase tracking-wider text-slate-600">Popular</span>
            ${POPULAR.map(
              (ref) => `<button type="button" class="chip hover:border-gold-500/30 hover:text-gold-200" data-act="lookup-popular" data-ref="${escAttr(ref)}">${ref}</button>`
            ).join('')}
          </div>
        </div>
        ${scriptureResult()}
      </div>

      <div class="panel h-fit p-5">
        <div class="flex items-center justify-between">
          <p class="micro-label">Saved passages</p>
          <span class="text-[10px] text-slate-600">${saved.length}</span>
        </div>
        <div class="scroll-slim mt-3 max-h-[62vh] space-y-2 overflow-y-auto pr-1">${savedCards}</div>
      </div>
    </div>`;
}

function nivSetupCard(s) {
  return `<div class="panel p-5">
    <div class="flex items-start gap-3">
      <span class="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-gold-500/20 bg-gold-500/5 text-gold-300">${icon('lock', 'h-4 w-4')}</span>
      <div class="min-w-0 flex-1">
        <p class="text-[12px] text-slate-200">NIV needs your API.Bible key</p>
        <p class="mt-1 text-[11px] leading-relaxed text-slate-500">NIV is copyrighted, so it is not on the free Bible API. Create a free API.Bible key, add NIV to your plan, then paste the key here. It stays in this browser only.</p>
        ${s.error ? `<p class="mt-2 text-[10px] leading-relaxed text-amber-200/80">${esc(s.error)}</p>` : ''}
        <form data-form="niv-key" class="mt-3 flex flex-col gap-2 sm:flex-row">
          <input type="password" name="key" class="input min-w-0 flex-1" placeholder="Paste API.Bible key" autocomplete="off" spellcheck="false" />
          <button type="submit" class="btn-gold">${icon('key', 'h-3.5 w-3.5')} Save &amp; read</button>
        </form>
        <div class="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px]">
          <a href="https://api.bible/" target="_blank" rel="noopener" class="text-gold-300 underline decoration-gold-500/30 underline-offset-2 hover:text-gold-200">Create a free API.Bible key</a>
          <span class="text-slate-600">Free for non-commercial use · NIV access required</span>
        </div>
      </div>
    </div>
  </div>`;
}

function scriptureResult() {
  const s = ui.scripture;
  if (s.loading) {
    return `<div class="panel p-6">
      <div class="h-3 w-32 rounded bg-white/5 animate-pulse"></div>
      <div class="mt-4 space-y-2">
        <div class="h-2.5 w-full rounded bg-white/[0.04] animate-pulse"></div>
        <div class="h-2.5 w-11/12 rounded bg-white/[0.04] animate-pulse"></div>
        <div class="h-2.5 w-3/4 rounded bg-white/[0.04] animate-pulse"></div>
      </div>
    </div>`;
  }
  if (s.nivSetup) return nivSetupCard(s);
  if (s.error) {
    return `<div class="panel p-5">
      <div class="flex items-start gap-3">
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-amber-400/20 bg-amber-400/5 text-amber-300">${icon('circle-alert', 'h-4 w-4')}</span>
        <div class="min-w-0">
          <p class="text-[12px] text-slate-200">Lookup unavailable</p>
          <p class="mt-1 text-[11px] leading-relaxed text-slate-500">${esc(s.error)} You can add a passage manually, or save popular verses to your library while online.</p>
          <button type="button" class="btn-outline mt-3 !py-1.5 !text-[11px]" data-act="new-verse">${icon('plus')} Add passage manually</button>
        </div>
      </div>
    </div>`;
  }
  if (!s.slides || !s.slides.length) {
    return `<div class="panel">${emptyState({
      iconName: 'book-open',
      title: 'Look up any passage',
      message: 'Type a reference above, browse a whole book, or tap a popular verse. Passages are split one verse per slide, ready to project.',
      action: `<button class="btn-outline" data-act="lookup-popular" data-ref="Psalm 23">${icon('sparkles')} Try Psalm 23</button>`
    })}</div>`;
  }

  const saved = state.verses.some(
    (v) => v.reference.toLowerCase() === String(s.result?.reference || '').toLowerCase() && (v.translation || '').toLowerCase() === String(s.result?.translation || '').toLowerCase()
  );
  const navBook = bookByName(s.result?.book || s.book || '');
  const navChapter = Number(s.result?.chapter || s.chapter || 0);

  return `
    <div class="panel overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 px-5 py-4">
        <div>
          <h3 class="font-display text-lg leading-tight text-slate-100">${esc(s.result?.reference || 'Passage')}</h3>
          <p class="mt-0.5 text-[10px] uppercase tracking-[0.16em] text-slate-500">${esc(s.result?.translation || 'KJV')} · ${s.slides.length} slide${s.slides.length === 1 ? '' : 's'}${s.offline ? ' · saved copy' : ''}</p>
        </div>
        <div class="flex flex-wrap gap-1.5">
          ${navBook && navChapter ? `<div class="flex overflow-hidden rounded-lg border border-white/10">
            <button type="button" class="grid h-8 w-8 place-items-center text-slate-400 transition hover:bg-white/5 hover:text-gold-200 disabled:pointer-events-none disabled:opacity-30" data-act="browse-chapter" data-book="${escAttr(navBook.name)}" data-chapter="${navChapter - 1}" title="Previous chapter" ${navChapter <= 1 ? 'disabled' : ''}>${icon('chevron-left', 'h-3.5 w-3.5')}</button>
            <button type="button" class="grid h-8 w-8 place-items-center border-l border-white/10 text-slate-400 transition hover:bg-white/5 hover:text-gold-200 disabled:pointer-events-none disabled:opacity-30" data-act="browse-chapter" data-book="${escAttr(navBook.name)}" data-chapter="${navChapter + 1}" title="Next chapter" ${navChapter >= navBook.chapters ? 'disabled' : ''}>${icon('chevron-right', 'h-3.5 w-3.5')}</button>
          </div>` : ''}
          <button type="button" class="btn-outline !py-1.5 !text-[11px]" data-act="present-lookup">${icon('play')} Present</button>
          <button type="button" class="btn-icon !h-8 !w-8" data-act="add-lookup-to-service" title="Add to service">${icon('list-plus')}</button>
          <button type="button" class="btn-icon !h-8 !w-8" data-act="save-lookup" title="Save passage" ${saved ? 'disabled' : ''}>${icon(saved ? 'check' : 'bookmark-plus')}</button>
        </div>
      </div>
      <div class="divide-y divide-white/5">
        ${s.slides
          .map(
            (slide, i) => `
          <div class="px-5 py-4 cursor-pointer transition hover:bg-white/[0.04] group flex items-start justify-between gap-3" data-act="select-lookup-verse" data-index="${i}">
            <div class="min-w-0 flex-1">
              <p class="text-[13px] font-semibold uppercase tracking-[0.16em] text-gold-400 group-hover:text-gold-300">${esc(slide.label)}</p>
              <p class="mt-2 font-display text-[15px] leading-relaxed text-slate-200">${esc(slide.text)}</p>
            </div>
            <button type="button" class="btn-icon !h-8 !w-8 shrink-0 opacity-0 group-hover:opacity-100 transition" title="Present this verse">${icon('play', 'h-3.5 w-3.5')}</button>
          </div>`
          )
          .join('')}
      </div>
      ${s.result?.copyright ? `<p class="border-t border-white/5 px-5 py-3 text-[9px] leading-relaxed text-slate-600">${esc(s.result.copyright)}</p>` : ''}
    </div>`;
}

let fumsRequested = false;
function trackFums(token) {
  if (!token) return;
  window.fumsData = window.fumsData || [];
  window.fums = window.fums || function () {
    window.fumsData.push(arguments);
  };
  if (!fumsRequested) {
    fumsRequested = true;
    const script = document.createElement('script');
    script.src = 'https://pkg.api.bible/fumsV3.min.js';
    script.async = true;
    script.dataset.ppFums = 'true';
    document.head.appendChild(script);
  }
  try {
    window.fums('trackView', token);
  } catch {
    /* FUMS is best-effort */
  }
}

function parseScriptureReference(reference) {
  const raw = String(reference || '').trim().replace(/\s+/g, ' ');
  const match = raw.match(/^(.+?)\s+(\d+)(?:\s*[:.]\s*(\d+)(?:\s*-\s*(\d+))?)?$/);
  if (!match) return null;
  const book = bookByName(match[1]);
  if (!book) return null;
  const chapter = Number(match[2]);
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > book.chapters) return null;
  const from = match[3] ? Number(match[3]) : null;
  const to = match[4] ? Number(match[4]) : from;
  if (from !== null && (!Number.isInteger(from) || from < 1)) return null;
  if (to !== null && (!Number.isInteger(to) || to < from)) return null;
  return {
    book,
    chapter,
    from,
    to,
    reference: `${book.name} ${chapter}${from !== null ? `:${from}${to > from ? `-${to}` : ''}` : ''}`
  };
}

function parseNivContent(content, parsed) {
  const doc = new DOMParser().parseFromString(String(content || ''), 'text/html');
  const candidates = Array.from(doc.querySelectorAll('[data-verse-id], [data-sid], span.v'));
  const verses = [];
  const seen = new Set();
  for (const node of candidates) {
    if (node.querySelector('[data-verse-id], [data-sid], span.v')) continue;
    const reference = node.getAttribute('data-verse-id') || node.getAttribute('data-sid') || '';
    const numberText = node.getAttribute('data-number') || '';
    const match = reference.match(/[.:](\d+)(?:-\d+)?\s*$/) || numberText.match(/\d+/);
    const number = Number(match?.[1] || match?.[0]);
    if (!Number.isInteger(number) || number < 1) continue;
    const text = (node.textContent || '').replace(/\s+/g, ' ').trim().replace(new RegExp(`^${number}\\s*`), '').trim();
    if (!text || seen.has(number)) continue;
    seen.add(number);
    verses.push({ number, text });
  }
  if (!verses.length) {
    const fallback = (doc.body?.textContent || '').replace(/\s+/g, ' ').trim();
    if (fallback) verses.push({ number: parsed.from || 1, text: fallback });
  }
  return verses.sort((a, b) => a.number - b.number);
}

async function fetchNiv(reference) {
  const parsed = parseScriptureReference(reference);
  if (!parsed) throw new Error('Use a reference like John 3:16, Psalm 23, or John 3:16-17.');
  const key = getNivKey();
  if (!key) {
    const err = new Error('NIV needs a free API.Bible key.');
    err.code = 'niv-key';
    throw err;
  }
  const usfm = bookUsfm(parsed.book);
  if (!usfm) throw new Error('That book is not available in the NIV.');

  const chapterId = `${usfm}.${parsed.chapter}`;
  const params = new URLSearchParams({
    'content-type': 'html',
    'include-notes': 'false',
    'include-titles': 'false',
    'include-chapter-numbers': 'false',
    'include-verse-numbers': 'true',
    'include-verse-spans': 'true'
  });
  let path = 'chapters';
  let passageId = chapterId;
  if (parsed.from !== null) {
    if (parsed.to > parsed.from) {
      path = 'passages';
      passageId = `${chapterId}.${parsed.from}-${chapterId}.${parsed.to}`;
    } else {
      path = 'verses';
      passageId = `${chapterId}.${parsed.from}`;
    }
  }

  let res;
  try {
    res = await fetch(
      `https://rest.api.bible/v1/bibles/${NIV_BIBLE_ID}/${path}/${encodeURIComponent(passageId)}?${params}`,
      { headers: { 'api-key': key } }
    );
  } catch {
    throw new Error('Could not reach API.Bible. Check your internet connection.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.message || data?.error || `API.Bible returned ${res.status}.`);
    if (res.status === 401 || res.status === 403) err.code = 'niv-key';
    if (res.status === 429) err.message = 'API.Bible rate limit reached. Try again later.';
    throw err;
  }
  const payload = data?.data;
  if (!payload?.content) throw new Error('API.Bible returned no NIV text for that reference.');
  const verses = parseNivContent(payload.content, parsed);
  if (!verses.length) throw new Error('NIV returned no verse text for that reference.');
  const copyright = payload.copyright || NIV_COPYRIGHT;
  const slides = verses.map((verse) => ({
    label: `${parsed.book.name} ${parsed.chapter}:${verse.number}`,
    text: verse.text,
    copyright
  }));
  trackFums(data?.meta?.fumsToken);
  return {
    reference: parsed.reference,
    translation: 'NIV',
    book: parsed.book.name,
    chapter: parsed.chapter,
    slides,
    copyright
  };
}

async function refreshOfflineBibleStatus() {
  const el = $('#offline-bible-status');
  if (!el) return;
  const st = await getOfflineBibleStatus();
  if (!document.contains(el)) return;
  if (st.kjvFull) {
    el.textContent = 'Full KJV downloaded (66 books · 1,189 chapters) — ready offline';
    el.className = 'text-[10px] text-sage truncate';
  } else if (st.cachedChapters > 0) {
    el.textContent = `${st.cachedChapters} chapter${st.cachedChapters === 1 ? '' : 's'} cached offline · Download full KJV for all 66 books`;
  } else {
    el.textContent = 'Auto-caches passages you read · Download full KJV for 100% offline use';
  }
}

async function lookupScripture(reference, translation) {
  const ref = (reference || '').trim();
  if (!ref) return toast('Enter a passage reference.', 'info');
  const trans = String(translation || 'kjv').toLowerCase();
  const parsed = parseScriptureReference(ref);
  ui.scripture = {
    ...ui.scripture,
    reference: ref,
    translation: trans,
    loading: true,
    error: null,
    slides: null,
    result: null,
    offline: false,
    nivSetup: false
  };
  renderView();
  try {
    if (state.cloud.offlineMode || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      throw new Error('Offline mode active.');
    }
    if (trans === 'niv') {
      const result = await fetchNiv(ref);
      const nivVerses = result.slides.map((s) => {
        const m = String(s.label || '').match(/:(\d+)$/);
        return { number: Number(m?.[1] || 1), text: s.text };
      });
      await cacheChapterVerses('niv', result.book, result.chapter, nivVerses, parsed?.from === null);
      ui.scripture = {
        ...ui.scripture,
        ...result,
        loading: false,
        error: null,
        offline: false,
        nivSetup: false,
        slides: result.slides,
        result
      };
    } else {
      const res = await fetch(`https://bible-api.com/${encodeURIComponent(ref)}?translation=${trans}`);
      if (!res.ok) {
        const detail = await res.json().catch(() => null);
        throw new Error(detail?.error || 'Passage not found.');
      }
      const data = await res.json();
      const verses = (data.verses || []).filter((v) => (v.text || '').trim());
      if (!verses.length) throw new Error('No verses returned.');
      const first = verses[0];
      const canonicalBook = bookByName(first.book_name) || bookByName(ui.scripture.book);
      const chapter = Number(first.chapter) || Number(ui.scripture.chapter) || 1;
      const bookName = canonicalBook?.name || first.book_name || ui.scripture.book;
      const slides = verses.map((v) => ({
        label: `${v.book_name} ${v.chapter}:${v.verse}`,
        text: v.text.replace(/\s+/g, ' ').trim()
      }));
      await cacheChapterVerses(trans, bookName, chapter, verses, parsed?.from === null);
      ui.scripture = {
        ...ui.scripture,
        reference: data.reference || ref,
        translation: trans.toUpperCase(),
        book: bookName,
        chapter,
        loading: false,
        error: null,
        offline: false,
        nivSetup: false,
        slides,
        result: {
          reference: data.reference || ref,
          translation: trans.toUpperCase(),
          book: bookName,
          chapter,
          slides
        }
      };
    }
  } catch (err) {
    const offlineHit = parsed ? await lookupOfflinePassage(parsed, trans) : null;
    const fallback =
      offlineHit ||
      state.verses.find(
        (v) =>
          v.reference.toLowerCase() === ref.toLowerCase() &&
          String(v.translation || '').toLowerCase() === trans
      ) ||
      state.verses.find((v) => v.reference.toLowerCase() === ref.toLowerCase());

    if (fallback) {
      ui.scripture = {
        ...ui.scripture,
        reference: fallback.reference || ref,
        translation: (fallback.translation || trans).toLowerCase(),
        book: fallback.book || parsed?.book?.name || ui.scripture.book,
        chapter: fallback.chapter || parsed?.chapter || ui.scripture.chapter,
        loading: false,
        error: null,
        offline: true,
        nivSetup: false,
        slides: fallback.slides,
        result: {
          reference: fallback.reference,
          translation: fallback.translation || trans.toUpperCase(),
          book: fallback.book || parsed?.book?.name,
          chapter: fallback.chapter || parsed?.chapter,
          slides: fallback.slides,
          copyright: fallback.copyright || null
        }
      };
    } else {
      ui.scripture = {
        ...ui.scripture,
        loading: false,
        error: err.message || 'Could not reach the scripture service.',
        nivSetup: err.code === 'niv-key',
        slides: null,
        result: null
      };
    }
  }
  renderView();
}

function presentLookup(startIndex = 0) {
  const s = ui.scripture;
  if (!s.slides?.length) return;
  setDeck({
    title: s.result?.reference || 'Scripture',
    themeId: state.prefs.defaultThemeId,
    items: [
      {
        type: 'scripture',
        title: s.result?.reference || 'Scripture',
        subtitle: s.result?.translation || 'KJV',
        themeId: state.prefs.defaultThemeId,
        slides: s.slides
      }
    ]
  }, startIndex);
  toast(`Live: ${s.result?.reference || 'passage'}`);
}

async function saveLookup() {
  const s = ui.scripture;
  if (!s.slides?.length) return;
  const exists = state.verses.some(
    (v) => v.reference.toLowerCase() === s.result.reference.toLowerCase() && (v.translation || '').toLowerCase() === s.result.translation.toLowerCase()
  );
  if (exists) return toast('That passage is already saved.', 'info');
  await saveItem('verses', {
    id: uid(),
    reference: s.result.reference,
    translation: s.result.translation,
    slides: s.slides,
    copyright: s.result.copyright || null
  });
  toast('Passage saved to your library.');
}

function openManualVerse() {
  ui.draft = { reference: '', translation: 'KJV', text: '' };
  openModal({
    title: 'Add passage manually',
    subtitle: 'Useful offline, or when the lookup service is unavailable.',
    size: 'max-w-lg',
    body: `
      <div class="space-y-3">
        <div class="grid grid-cols-[1fr_100px] gap-3">
          <div>
            <label class="field-label">Reference</label>
            <input data-verse-field="reference" class="input" placeholder="Psalm 46:10" />
          </div>
          <div>
            <label class="field-label">Translation</label>
            <input data-verse-field="translation" class="input" value="KJV" />
          </div>
        </div>
        <div>
          <label class="field-label">Verse text</label>
          <textarea data-verse-field="text" rows="6" class="textarea" placeholder="Be still, and know that I am God…"></textarea>
        </div>
        <p class="text-[10px] text-slate-600">Lines starting with a blank line split slides. Each non-empty paragraph becomes one slide.</p>
      </div>`,
    footer: `
      <button type="button" class="btn-ghost" data-act="close-modal">Cancel</button>
      <button type="button" class="btn-gold" data-act="save-manual-verse">${icon('check')} Save passage</button>`
  });
}

async function saveManualVerse() {
  const d = ui.draft;
  if (!d?.reference?.trim()) return toast('Add a reference.', 'error');
  if (!d?.text?.trim()) return toast('Add the verse text.', 'error');
  const paragraphs = d.text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const slides = paragraphs.map((p, i) => ({
    label: paragraphs.length > 1 ? `${d.reference.trim()} (${i + 1})` : d.reference.trim(),
    text: p
  }));
  await saveItem('verses', {
    id: uid(),
    reference: d.reference.trim(),
    translation: d.translation.trim() || 'KJV',
    slides
  });
  closeModal();
  toast('Passage saved.');
}

/* ------------------------------------------------------------
   MEDIA
   ------------------------------------------------------------ */
function bytesLabel(bytes) {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function durationLabel(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

const CLOUD_MEDIA_MAX_BYTES = 25 * 1024 * 1024;
const _videoUploads = new Set();
const _videoDownloads = new Map();

function canSyncCloudMedia() {
  return !!(state.cloud.uid && !state.cloud.offlineMode && navigator.onLine !== false);
}

function syncVideoToCloud(mediaItem, blob) {
  const videoId = mediaItem?.videoId;
  if (!videoId || !blob || !canSyncCloudMedia()) return;
  if ((blob.size || mediaItem.bytes || 0) > CLOUD_MEDIA_MAX_BYTES) return;
  if (_videoUploads.has(videoId)) return;
  _videoUploads.add(videoId);
  cloudSaveVideoChunks(videoId, blob)
    .then((chunkCount) => {
      if (chunkCount > 0) return saveItem('media', { ...mediaItem, chunkCount });
    })
    .catch((err) => {
      console.warn('[Presenter Pro] Cloud video sync skipped, kept locally:', err);
    })
    .finally(() => {
      _videoUploads.delete(videoId);
    });
}

async function ensureMediaVideoUrl(media) {
  const videoId = media?.videoId;
  if (!videoId) return null;

  const localUrl = await getVideoUrl(videoId);
  if (localUrl) {
    if (!media.chunkCount && (media.bytes || 0) <= CLOUD_MEDIA_MAX_BYTES && canSyncCloudMedia()) {
      getVideo(videoId)
        .then((rec) => rec?.blob && syncVideoToCloud(media, rec.blob))
        .catch(() => {});
    }
    return localUrl;
  }

  if (!media.chunkCount || !canSyncCloudMedia()) return null;

  if (_videoDownloads.has(videoId)) {
    return _videoDownloads.get(videoId);
  }

  const job = (async () => {
    try {
      const blob = await cloudLoadVideoBlob(videoId, media.chunkCount, media.mime || 'video/mp4');
      if (!blob) return null;
      await saveVideo(blob, {
        id: videoId,
        name: media.name,
        duration: media.duration || 0,
        width: media.width || 0,
        height: media.height || 0,
        poster: media.poster || ''
      });
      return await getVideoUrl(videoId);
    } catch (err) {
      console.warn('[Presenter Pro] cloud video load failed:', err);
      return null;
    } finally {
      _videoDownloads.delete(videoId);
    }
  })();

  _videoDownloads.set(videoId, job);
  return job;
}

function isVideoMedia(media) {
  return media?.type === 'video' || !!media?.videoId;
}

function mediaThumb(media) {
  if (!isVideoMedia(media)) {
    return `<img src="${escAttr(media.dataUrl)}" alt="${escAttr(media.name)}" loading="lazy" />`;
  }
  const posterAttr = media.poster ? `poster="${escAttr(media.poster)}"` : '';
  return `<video data-media-video="${escAttr(media.videoId || '')}" data-media-id="${escAttr(media.id || '')}" ${posterAttr} muted loop autoplay playsinline preload="auto" class="h-full w-full object-cover"></video>`;
}

function hydrateMediaVideos() {
  $$('video[data-media-video]').forEach((video) => {
    const id = video.dataset.mediaVideo;
    if (!id || video.dataset.loaded === '1') return;
    video.dataset.loaded = '1';
    const mediaId = video.dataset.mediaId;
    const media = state.media.find((m) => (mediaId && m.id === mediaId) || m.videoId === id);
    (media ? ensureMediaVideoUrl(media) : getVideoUrl(id))
      .then((url) => {
        if (!url) {
          video.dataset.loaded = '';
          return;
        }
        if (!document.contains(video)) return;
        video.src = url;
        video.muted = true;
        const play = () => {
          video.muted = true;
          video.play?.().catch(() => {});
        };
        video.addEventListener('loadeddata', play, { once: true });
        video.addEventListener('canplay', play, { once: true });
        play();
      })
      .catch(() => {
        video.dataset.loaded = '';
      });
  });
}

function mediaGridHtml() {
  const q = ui.search.trim().toLowerCase();
  const media = state.media.filter((m) => !q || (m.name || '').toLowerCase().includes(q));
  return media.length
    ? `<div class="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">${media
        .map((m) => {
          const video = isVideoMedia(m);
          return `
      <div class="panel group overflow-hidden">
        <div class="media-tile">
          ${mediaThumb(m)}
          <span class="absolute left-2 top-2 inline-flex items-center gap-1 rounded-md border border-white/10 bg-ink-950/70 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-slate-300 backdrop-blur">${icon(video ? 'film' : 'image', 'h-3 w-3')} ${video ? 'MP4' : 'Image'}</span>
          <div class="absolute inset-x-2 bottom-2 flex gap-1.5 opacity-0 transition duration-200 group-hover:opacity-100">
            <button type="button" class="btn-gold !px-2.5 !py-1.5 !text-[10px]" data-act="present-media" data-id="${m.id}">${icon('play')} Present</button>
            <button type="button" class="btn-icon !ml-auto !h-8 !w-8" data-act="delete-media" data-id="${m.id}" title="Delete">${icon('trash-2')}</button>
          </div>
        </div>
        <div class="flex items-center gap-2 p-3">
          <div class="min-w-0">
            <p class="truncate text-[11px] text-slate-300">${esc(m.name)}</p>
            <p class="text-[10px] text-slate-600">${m.width}×${m.height} · ${bytesLabel(m.bytes)}${video ? ` · ${durationLabel(m.duration)}` : ''}</p>
          </div>
        </div>
      </div>`;
        })
        .join('')}</div>`
    : `<div class="panel mt-6">${emptyState({
        iconName: 'images',
        title: q ? 'No media matches' : 'No backgrounds yet',
        message: q ? 'Try a different file name.' : 'Upload photos of your church, abstract textures or nature scenes, or add an MP4 loop using the Upload media button above.',
        action: ''
      })}</div>`;
}

function mediaView() {
  const totalBytes = state.media.reduce((n, m) => n + (m.bytes || 0), 0);

  return `
    ${sectionHeader({
      eyebrow: 'Visuals',
      title: 'Media',
      meta: `${plural(state.media.length, 'item')} · ${bytesLabel(totalBytes)} · images & MP4s up to 25 MB sync across devices`,
      actions: `<button class="btn-gold" data-act="upload-media">${icon('upload')} Upload media</button>`
    })}

    <input id="media-upload" type="file" accept="image/*,video/mp4" multiple class="hidden" />
    <div class="dropzone mt-6 p-6 text-center cursor-pointer" data-dropzone data-act="upload-media">
      <div class="mx-auto grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-gold-300">${icon('film', 'h-5 w-5')}</div>
      <p class="mt-3 text-[12px] text-slate-300">Drop background images or MP4 loops here</p>
      <p class="mt-1 text-[10px] text-slate-500">JPG, PNG, WebP or MP4 · images and videos up to 25 MB sync across devices</p>
    </div>
    ${librarySearchBar('Search media… (/ )')}
    <div id="library-results">${mediaGridHtml()}</div>`;
}

async function readVideoFile(file) {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;
  video.playsInline = true;
  video.src = url;
  try {
    await new Promise((resolve, reject) => {
      const fail = (err) => reject(err || new Error('Could not read this MP4.'));
      video.onloadeddata = resolve;
      video.onerror = () => fail(new Error('This browser could not decode that MP4.'));
      setTimeout(() => fail(new Error('Reading the video timed out.')), 20000);
    });
    if (!video.videoWidth || !video.videoHeight) throw new Error('That MP4 has no video track.');
    const duration = video.duration || 0;
    await new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      video.onseeked = finish;
      setTimeout(finish, 1200);
      try {
        if (duration > 0.2) video.currentTime = Math.min(0.25, duration / 3);
        else finish();
      } catch {
        finish();
      }
    });
    const width = Math.min(video.videoWidth, 1280);
    const height = Math.round(width * (video.videoHeight / video.videoWidth));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(video, 0, 0, width, height);
    return {
      poster: canvas.toDataURL('image/jpeg', 0.66),
      width: video.videoWidth,
      height: video.videoHeight,
      duration
    };
  } finally {
    URL.revokeObjectURL(url);
    video.removeAttribute('src');
    video.load();
  }
}

async function applyVideoTheme(file) {
  if (!/\.mp4$/i.test(file.name) && file.type !== 'video/mp4') {
    return toast('Choose an MP4 video file.', 'error');
  }
  if (file.size > 120 * 1024 * 1024) {
    return toast('Choose an MP4 smaller than 120 MB.', 'error');
  }
  toast('Preparing video background…', 'info');
  try {
    const meta = await readVideoFile(file);
    const stored = await saveVideo(file, { name: file.name, ...meta });
    const songTitle = ui.draft.title?.trim() || 'Song';
    const baseTheme = themeById(ui.draft.themeId);
    const newTheme = await saveItem('themes', {
      ...JSON.parse(JSON.stringify(baseTheme)),
      id: uid(),
      name: `${songTitle} Video Theme`,
      bg: {
        ...baseTheme.bg,
        type: 'video',
        videoId: stored.id,
        videoName: file.name,
        poster: meta.poster,
        image: null
      }
    });
    syncSongDraftFromDom();
    ui.draft.themeId = newTheme.id;
    renderSongModal();
    toast(`Video background applied — ${file.name}.`);
  } catch (err) {
    console.warn(err);
    toast(err.message || 'Could not use that MP4.', 'error');
  }
}

function loadImageFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read ' + file.name));
    };
    img.src = url;
  });
}

function compressImage(img, maxDim = 1600, quality = 0.78) {
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  let q = quality;
  while (dataUrl.length > 780000 && q > 0.42) {
    q -= 0.08;
    dataUrl = canvas.toDataURL('image/jpeg', q);
  }
  return { dataUrl, width: canvas.width, height: canvas.height, bytes: Math.round((dataUrl.length * 3) / 4) };
}

async function importFiles(fileList) {
  const files = Array.from(fileList || []).filter(
    (f) => f.type.startsWith('image/') || f.type === 'video/mp4' || /\.mp4$/i.test(f.name)
  );
  if (!files.length) return toast('Choose images (JPG, PNG, WebP) or MP4 videos.', 'error');
  let added = 0;
  for (const file of files.slice(0, 12)) {
    const isVideo = file.type === 'video/mp4' || /\.mp4$/i.test(file.name);
    try {
      if (isVideo) {
        if (file.size > 120 * 1024 * 1024) {
          toast(`${file.name} is larger than 120 MB.`, 'error');
          continue;
        }
        toast(`Preparing ${file.name}…`, 'info');
        const meta = await readVideoFile(file);
        const stored = await saveVideo(file, { name: file.name, ...meta });
        const mediaItem = await saveItem('media', {
          id: uid(),
          name: file.name.replace(/\.[^.]+$/, ''),
          type: 'video',
          videoId: stored.id,
          poster: meta.poster,
          width: meta.width,
          height: meta.height,
          duration: meta.duration,
          bytes: file.size,
          mime: file.type || 'video/mp4',
          chunkCount: 0,
          createdAt: Date.now()
        });
        syncVideoToCloud(mediaItem, file);
      } else {
        const img = await loadImageFile(file);
        const { dataUrl, width, height, bytes } = compressImage(img);
        if (dataUrl.length > 990000) {
          toast(`${file.name} is too large to upload even after compression.`, 'error');
          continue;
        }
        await saveItem('media', {
          id: uid(),
          name: file.name.replace(/\.[^.]+$/, ''),
          type: 'image',
          dataUrl,
          width,
          height,
          bytes,
          createdAt: Date.now()
        });
      }
      added++;
    } catch (err) {
      console.warn(err);
      toast(`Could not process ${file.name}.`, 'error');
    }
  }
  if (added) toast(`${added} file${added === 1 ? '' : 's'} added to media.`);
}

/* ------------------------------------------------------------
   MP3 / AUDIO SPEAKER PLAYER
   ------------------------------------------------------------ */
const speakerAudio = new Audio();
speakerAudio.preload = 'auto';

const player = {
  currentId: null,
  playing: false,
  loop: false,
  volume: 0.9,
  muted: false,
  currentTime: 0,
  duration: 0,
  sinkId: '',
  sinks: []
};
speakerAudio.volume = player.volume;

function formatAudioTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function updatePlayerProgressDom() {
  const seek = $('#mp3-seek');
  const curEl = $('#mp3-time-cur');
  const durEl = $('#mp3-time-dur');
  const dur = speakerAudio.duration || player.duration || 0;
  const cur = speakerAudio.currentTime || 0;
  if (curEl) curEl.textContent = formatAudioTime(cur);
  if (durEl) durEl.textContent = formatAudioTime(dur);
  if (seek && dur > 0) {
    seek.max = String(Math.round(dur));
    seek.value = String(Math.round(cur));
  }
  const floatTime = $('#floating-mp3-time');
  if (floatTime) floatTime.textContent = `${formatAudioTime(cur)} / ${formatAudioTime(dur)}`;
}

function renderFloatingMp3Bar() {
  const bar = $('#floating-mp3-bar');
  if (!bar) return;
  const track = (state.audio || []).find((t) => t.id === player.currentId);
  const show = !!track && ui.view !== 'mp3' && !state.cloud.pending && (state.cloud.offlineMode || !!state.cloud.uid || !state.cloud.enabled);
  bar.classList.toggle('hidden', !show);
  if (!show) {
    bar.innerHTML = '';
    return;
  }
  const cur = speakerAudio.currentTime || 0;
  const dur = speakerAudio.duration || track.duration || 0;
  bar.innerHTML = `
    <div class="flex items-center gap-2.5 rounded-2xl border border-gold-500/30 bg-ink-900/95 px-3.5 py-2 shadow-panel backdrop-blur-xl max-w-[92vw]">
      <button type="button" data-nav="mp3" class="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-gold-500/15 text-gold-300 hover:bg-gold-500/25 transition" title="Open MP3 tab">
        ${icon(player.playing ? 'volume-2' : 'headphones', 'h-4 w-4')}
      </button>
      <button type="button" data-nav="mp3" class="min-w-0 max-w-[180px] text-left">
        <p class="truncate text-xs font-medium text-slate-100">${esc(track.name)}</p>
        <p id="floating-mp3-time" class="font-mono text-[10px] text-slate-400">${formatAudioTime(cur)} / ${formatAudioTime(dur)}</p>
      </button>
      <div class="flex items-center gap-1 pl-1 border-l border-white/10">
        <button type="button" class="btn-icon !h-7 !w-7" data-act="mp3-prev" title="Previous track">${icon('skip-back', 'h-3.5 w-3.5')}</button>
        <button type="button" class="btn-gold !h-7 !w-7 !p-0 !rounded-lg" data-act="mp3-toggle" title="${player.playing ? 'Pause' : 'Play'}">
          ${icon(player.playing ? 'pause' : 'play', 'h-3.5 w-3.5')}
        </button>
        <button type="button" class="btn-icon !h-7 !w-7" data-act="mp3-next" title="Next track">${icon('skip-forward', 'h-3.5 w-3.5')}</button>
        <button type="button" class="btn-icon !h-7 !w-7 hover:!border-red-400/40 hover:!text-red-300" data-act="mp3-stop" title="Stop music">${icon('x', 'h-3.5 w-3.5')}</button>
      </div>
    </div>`;
  refreshIcons();
}

async function refreshAudioOutputDevices() {
  if (typeof speakerAudio.setSinkId !== 'function' || !navigator.mediaDevices?.enumerateDevices) return;
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    player.sinks = devices.filter((d) => d.kind === 'audiooutput');
    const sel = $('#mp3-sink-select');
    if (sel && player.sinks.length) {
      sel.innerHTML = [
        `<option value="">Default Speaker Output</option>`,
        ...player.sinks.map(
          (d, idx) =>
            `<option value="${escAttr(d.deviceId)}" ${player.sinkId === d.deviceId ? 'selected' : ''}>${esc(d.label || `Speaker Output ${idx + 1}`)}</option>`
        )
      ].join('');
    }
  } catch {
    /* enumerateDevices unavailable without permission */
  }
}

let _audioLoadSeq = 0;
let _switchingTrack = false;

function filteredAudioTracks() {
  const q = ui.search.trim().toLowerCase();
  const all = state.audio || [];
  if (!q) return all;
  const matched = all.filter((t) => (t.name || '').toLowerCase().includes(q));
  return matched.length ? matched : all;
}

async function playAudioTrack(id, { forcePlay = false } = {}) {
  const list = state.audio || [];
  const track = list.find((t) => t.id === id) || list[0];
  if (!track) return toast('Upload an MP3 file first.', 'info');

  if (player.currentId === track.id && speakerAudio.src) {
    if (forcePlay) {
      speakerAudio.currentTime = 0;
      await speakerAudio.play().catch((err) => toast(err.message || 'Could not play audio.', 'error'));
      return;
    }
    if (speakerAudio.paused) {
      await speakerAudio.play().catch((err) => toast(err.message || 'Could not play audio.', 'error'));
    } else {
      speakerAudio.pause();
    }
    return;
  }

  const seq = ++_audioLoadSeq;
  let url = await getAudioUrl(track.audioId);
  if (seq !== _audioLoadSeq) return;
  if (!url && track.chunkCount > 0 && state.cloud.uid && !state.cloud.offlineMode && navigator.onLine !== false) {
    toast(`Downloading “${track.name}” from cloud…`, 'info');
    try {
      const blob = await cloudLoadAudioBlob(track.audioId, track.chunkCount, track.mime || 'audio/mpeg');
      if (seq !== _audioLoadSeq) return;
      if (blob) {
        await saveAudio(blob, { id: track.audioId, name: track.name, duration: track.duration || 0 });
        url = await getAudioUrl(track.audioId);
      }
    } catch (err) {
      console.warn('[Presenter Pro] cloud audio load failed:', err);
    }
  }
  if (seq !== _audioLoadSeq) return;
  if (!url) return toast('Audio file is not available offline on this device.', 'error');

  _switchingTrack = true;
  player.currentId = track.id;
  player.currentTime = 0;
  player.duration = track.duration || 0;
  speakerAudio.pause();
  speakerAudio.src = url;
  speakerAudio.currentTime = 0;
  speakerAudio.loop = player.loop;
  speakerAudio.muted = player.muted;
  speakerAudio.volume = player.volume;
  speakerAudio.load();
  if (player.sinkId && typeof speakerAudio.setSinkId === 'function') {
    await speakerAudio.setSinkId(player.sinkId).catch(() => {});
    if (seq !== _audioLoadSeq) return;
  }
  try {
    await speakerAudio.play();
    _switchingTrack = false;
    player.playing = true;
    toast(`Playing on speaker · ${track.name}`);
  } catch (err) {
    _switchingTrack = false;
    player.playing = false;
    toast(err.message || 'Could not start audio playback.', 'error');
  }
  if (ui.view === 'mp3') renderView();
  else renderFloatingMp3Bar();
}

function stepAudioTrack(dir) {
  const list = filteredAudioTracks();
  if (!list.length) return;
  const idx = list.findIndex((t) => t.id === player.currentId);
  const nextIdx =
    idx < 0
      ? dir < 0
        ? list.length - 1
        : 0
      : (idx + dir + list.length) % list.length;
  playAudioTrack(list[nextIdx].id, { forcePlay: true });
}

function stopAudioPlayer() {
  _audioLoadSeq++;
  _switchingTrack = false;
  speakerAudio.pause();
  speakerAudio.removeAttribute('src');
  speakerAudio.load();
  player.currentId = null;
  player.playing = false;
  player.currentTime = 0;
  player.duration = 0;
  if (ui.view === 'mp3') renderView();
  else renderFloatingMp3Bar();
}

speakerAudio.addEventListener('play', () => {
  _switchingTrack = false;
  player.playing = true;
  if (ui.view === 'mp3') renderView();
  else renderFloatingMp3Bar();
});
speakerAudio.addEventListener('pause', () => {
  if (_switchingTrack) return;
  player.playing = false;
  if (ui.view === 'mp3') renderView();
  else renderFloatingMp3Bar();
});
speakerAudio.addEventListener('loadedmetadata', () => {
  player.duration = speakerAudio.duration || player.duration || 0;
  updatePlayerProgressDom();
});
speakerAudio.addEventListener('timeupdate', () => {
  player.currentTime = speakerAudio.currentTime || 0;
  updatePlayerProgressDom();
});
speakerAudio.addEventListener('ended', () => {
  if (player.loop) return;
  const list = state.audio || [];
  const idx = list.findIndex((t) => t.id === player.currentId);
  if (idx >= 0 && idx + 1 < list.length) {
    playAudioTrack(list[idx + 1].id);
  } else {
    player.playing = false;
    if (ui.view === 'mp3') renderView();
  }
});

async function readAudioMeta(file) {
  const url = URL.createObjectURL(file);
  const audio = new Audio();
  audio.preload = 'metadata';
  audio.src = url;
  try {
    const duration = await new Promise((resolve) => {
      const done = () => resolve(Number.isFinite(audio.duration) ? audio.duration : 0);
      audio.onloadedmetadata = done;
      audio.onerror = () => resolve(0);
      setTimeout(done, 4000);
    });
    return { duration };
  } finally {
    URL.revokeObjectURL(url);
    audio.removeAttribute('src');
  }
}

async function importAudioFiles(fileList) {
  const files = Array.from(fileList || []).filter(
    (f) => f.type.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|aac)$/i.test(f.name)
  );
  if (!files.length) return toast('Choose MP3 or audio files (MP3, WAV, M4A, OGG).', 'error');
  let added = 0;
  for (const file of files.slice(0, 20)) {
    try {
      if (file.size > 120 * 1024 * 1024) {
        toast(`${file.name} is larger than 120 MB.`, 'error');
        continue;
      }
      const meta = await readAudioMeta(file);
      const stored = await saveAudio(file, { name: file.name, ...meta });
      const trackItem = await saveItem('audio', {
        id: uid(),
        name: file.name.replace(/\.[^.]+$/, ''),
        audioId: stored.id,
        duration: meta.duration || 0,
        bytes: file.size,
        mime: file.type || 'audio/mpeg',
        chunkCount: 0,
        createdAt: Date.now()
      });
      added++;
      if (state.cloud.uid && !state.cloud.offlineMode && navigator.onLine !== false && file.size <= 25 * 1024 * 1024) {
        cloudSaveAudioChunks(stored.id, file)
          .then((chunkCount) => {
            if (chunkCount > 0) return saveItem('audio', { ...trackItem, chunkCount });
          })
          .catch((cloudErr) => {
            console.warn('[Presenter Pro] Cloud MP3 sync skipped, kept locally:', cloudErr);
          });
      }
    } catch (err) {
      console.warn(err);
      toast(`Could not import ${file.name}.`, 'error');
    }
  }
  if (added) toast(`${added} audio track${added === 1 ? '' : 's'} added.`);
}

function mp3ListHtml() {
  const q = ui.search.trim().toLowerCase();
  const tracks = (state.audio || []).filter((t) => !q || (t.name || '').toLowerCase().includes(q));
  if (!tracks.length) {
    return `<div class="panel mt-5">${emptyState({
      iconName: 'headphones',
      title: q ? 'No MP3 tracks match' : 'No MP3 tracks yet',
      message: q ? 'Try a different track name.' : 'Drop audio files above or click Upload MP3 to play tracks on your speaker output.',
      action: ''
    })}</div>`;
  }

  return `
    <div class="panel mt-5 divide-y divide-white/5 overflow-hidden">
      ${tracks
        .map((t, i) => {
          const isCurrent = player.currentId === t.id;
          const isPlaying = isCurrent && player.playing;
          return `
        <div class="flex items-center gap-3 px-4 py-3 transition ${isCurrent ? 'bg-gold-500/[0.06]' : 'hover:bg-white/[0.02]'}">
          <button type="button"
            class="btn-icon !h-9 !w-9 ${isPlaying ? '!bg-gold-500 !text-ink-950 !border-gold-400' : isCurrent ? '!border-gold-500/40 !text-gold-300' : ''}"
            data-act="play-mp3" data-id="${t.id}" title="${isPlaying ? 'Pause' : 'Play on speaker'}">
            ${icon(isPlaying ? 'pause' : 'play', 'h-4 w-4')}
          </button>
          <span class="w-6 shrink-0 text-center font-mono text-[10px] text-slate-600">${String(i + 1).padStart(2, '0')}</span>
          <div class="min-w-0 flex-1">
            <p class="truncate text-[13px] font-medium ${isCurrent ? 'text-gold-200' : 'text-slate-200'}">${esc(t.name)}</p>
            <p class="text-[10px] text-slate-500">${t.duration ? formatAudioTime(t.duration) : 'Audio'} · ${bytesLabel(t.bytes)}</p>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" class="btn-icon !h-8 !w-8" data-act="rename-mp3" data-id="${t.id}" title="Rename track">
              ${icon('pencil')}
            </button>
            <button type="button" class="btn-icon !h-8 !w-8 hover:!border-red-400/40 hover:!text-red-300" data-act="delete-mp3" data-id="${t.id}" title="Delete track">
              ${icon('trash-2')}
            </button>
          </div>
        </div>`;
        })
        .join('')}
    </div>`;
}

function mp3View() {
  const tracks = state.audio || [];
  const totalBytes = tracks.reduce((n, t) => n + (t.bytes || 0), 0);
  const currentTrack = tracks.find((t) => t.id === player.currentId) || null;
  const curTime = speakerAudio.currentTime || 0;
  const durTime = speakerAudio.duration || currentTrack?.duration || 0;
  const canSelectSink = typeof speakerAudio.setSinkId === 'function';

  setTimeout(refreshAudioOutputDevices, 0);

  return `
    ${sectionHeader({
      eyebrow: 'Audio',
      title: 'MP3 & Speaker Output',
      meta: `${plural(tracks.length, 'track')} · ${bytesLabel(totalBytes)} · stored locally for instant speaker playback`,
      actions: `<button class="btn-gold" data-act="upload-mp3">${icon('upload')} Upload MP3</button>`
    })}

    <!-- Speaker Output Player -->
    <div class="panel mt-6 p-5 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div class="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-gold-500/30 bg-gold-500/10 text-gold-300">
            ${icon(player.playing ? 'volume-2' : 'headphones', 'h-5 w-5')}
          </div>
          <div class="min-w-0">
            <p class="micro-label">${player.playing ? 'Playing on Speaker Out' : currentTrack ? 'Paused' : 'Speaker Output Ready'}</p>
            <p class="mt-0.5 truncate text-sm font-medium text-slate-100">${esc(currentTrack ? currentTrack.name : 'Select an MP3 track below to play')}</p>
          </div>
        </div>
        ${canSelectSink ? `
        <div class="w-full sm:w-64">
          <select id="mp3-sink-select" class="select !py-1.5 !text-[11px]" title="Choose Speaker Output Device">
            <option value="">Default Speaker Output</option>
          </select>
        </div>` : ''}
      </div>

      <div class="flex items-center gap-3">
        <span id="mp3-time-cur" class="w-10 text-right font-mono text-[10px] text-slate-400">${formatAudioTime(curTime)}</span>
        <input id="mp3-seek" type="range" min="0" max="${Math.max(1, Math.round(durTime))}" value="${Math.round(curTime)}" class="flex-1 accent-gold-500 cursor-pointer" ${currentTrack ? '' : 'disabled'} />
        <span id="mp3-time-dur" class="w-10 font-mono text-[10px] text-slate-400">${formatAudioTime(durTime)}</span>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-1.5">
          <button type="button" class="btn-icon !h-9 !w-9" data-act="mp3-prev" title="Previous track" ${tracks.length ? '' : 'disabled'}>${icon('skip-back')}</button>
          <button type="button" class="btn-gold !px-4 !py-2" data-act="mp3-toggle" ${tracks.length ? '' : 'disabled'}>
            ${icon(player.playing ? 'pause' : 'play')} <span>${player.playing ? 'Pause' : 'Play'}</span>
          </button>
          <button type="button" class="btn-icon !h-9 !w-9" data-act="mp3-next" title="Next track" ${tracks.length ? '' : 'disabled'}>${icon('skip-forward')}</button>
          <button type="button" class="btn-icon !h-9 !w-9" data-act="mp3-stop" title="Stop" ${currentTrack ? '' : 'disabled'}>${icon('square')}</button>
          <button type="button" class="btn-icon !h-9 !w-9 ${player.loop ? 'is-active' : ''}" data-act="mp3-loop" title="Loop current track">${icon('repeat')}</button>
        </div>

        <div class="flex items-center gap-2 min-w-[160px]">
          <button type="button" class="btn-icon !h-8 !w-8" data-act="mp3-mute" title="${player.muted ? 'Unmute' : 'Mute'}">
            ${icon(player.muted || player.volume === 0 ? 'volume-x' : 'volume-2', 'h-4 w-4')}
          </button>
          <input id="mp3-volume" type="range" min="0" max="1" step="0.02" value="${player.muted ? 0 : player.volume}" class="w-28 accent-gold-500 cursor-pointer" title="Speaker Volume" />
        </div>
      </div>
    </div>

    <input id="mp3-upload" type="file" accept="audio/*,.mp3" multiple class="hidden" />
    <div class="dropzone mt-5 p-5 text-center cursor-pointer" data-dropzone-audio data-act="upload-mp3">
      <p class="text-[12px] text-slate-300">Drop MP3 or audio tracks here</p>
      <p class="mt-1 text-[10px] text-slate-500">MP3, WAV, M4A, OGG · plays through your computer / PA speaker output</p>
    </div>

    ${librarySearchBar('Search MP3 tracks… (/ )')}
    <div id="library-results">${mp3ListHtml()}</div>`;
}

/* ------------------------------------------------------------
   THEMES
   ------------------------------------------------------------ */
function themesView() {
  const cards = state.themes
    .map((theme) => {
      const isDefault = state.prefs.defaultThemeId === theme.id;
      const layoutLabel = { center: 'Centered', top: 'Upper', bottom: 'Lower', 'lower-third': 'Lower third' }[theme.layout] || 'Centered';
      return `
      <article class="panel panel-hover overflow-hidden">
        <div class="theme-swatch" data-theme-preview="${theme.id}"></div>
        <div class="p-3.5">
          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0">
              <p class="truncate text-[12px] font-medium text-slate-100">${esc(theme.name)}</p>
              <p class="truncate text-[10px] text-slate-600">${layoutLabel} · ${esc(theme.text.font)}</p>
            </div>
            ${isDefault ? '<span class="chip chip-live"><span class="chip-dot"></span>Default</span>' : ''}
          </div>
          <div class="mt-3 flex items-center gap-1">
            <button type="button" class="btn-outline !px-2 !py-1 !text-[10px]" data-act="edit-theme" data-id="${theme.id}">Edit</button>
            <button type="button" class="btn-outline !px-2 !py-1 !text-[10px]" data-act="set-default-theme" data-id="${theme.id}" ${isDefault ? 'disabled' : ''}>${isDefault ? 'Default' : 'Use'}</button>
            <button type="button" class="btn-icon !h-7 !w-7" data-act="duplicate-theme" data-id="${theme.id}" title="Duplicate">${icon('copy')}</button>
            <button type="button" class="btn-icon !h-7 !w-7 ml-auto hover:!border-red-400/40 hover:!text-red-300" data-act="delete-theme" data-id="${theme.id}" title="Delete" ${state.themes.length <= 1 ? 'disabled' : ''}>${icon('trash-2')}</button>
          </div>
        </div>
      </article>`;
    })
    .join('');

  return `
    ${sectionHeader({
      eyebrow: 'Design',
      title: 'Themes',
      meta: `${plural(state.themes.length, 'preset')} · typography, colour and safe-area layout`,
      actions: `<button class="btn-gold" data-act="new-theme">${icon('plus')} New theme</button>`
    })}
    <div class="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">${cards}</div>
    <div class="panel mt-6 flex items-start gap-3 p-5">
      <span class="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.03] text-gold-300">${icon('sparkles', 'h-4 w-4')}</span>
      <div>
        <p class="text-[12px] text-slate-200">Design once, reuse everywhere</p>
        <p class="mt-1 text-[11px] leading-relaxed text-slate-500">Themes control background, typeface, size, tracking, shadow, alignment and the lower-third layout. Songs and passages can each carry their own theme.</p>
      </div>
    </div>`;
}

function hydrateThemePreviews() {
  $$('[data-theme-preview]').forEach((el) => {
    const theme = themeById(el.dataset.themePreview);
    // still frame for grid swatches — avoids decoding several videos at once
    const still = theme.bg?.type === 'video'
      ? { ...theme, bg: { ...theme.bg, type: theme.bg.poster ? 'image' : 'gradient', image: theme.bg.poster || null } }
      : theme;
    renderSlide(el, { slide: SAMPLE_THEME_SLIDE, theme: still });
  });
}

function openThemeEditor(theme) {
  ui.draft = theme
    ? JSON.parse(JSON.stringify(theme))
    : {
        ...JSON.parse(JSON.stringify(DEFAULT_THEME)),
        id: null,
        name: 'Untitled Theme',
        bg: { ...DEFAULT_THEME.bg },
        text: { ...DEFAULT_THEME.text }
      };
  renderThemeModal();
}

function renderThemeModal() {
  const d = ui.draft;
  if (!d) return;
  const mediaOptions = state.media
    .filter((m) => !isVideoMedia(m))
    .map((m) => `<option value="${escAttr(m.dataUrl)}" ${d.bg.image === m.dataUrl ? 'selected' : ''}>${esc(m.name)}</option>`)
    .join('');
  const bgType = d.bg.type;
  const alignOptions = [
    ['center', 'Centered'],
    ['top', 'Upper third'],
    ['bottom', 'Lower third (text)'],
    ['lower-third', 'Broadcast lower third']
  ]
    .map(([v, l]) => `<option value="${v}" ${d.layout === v ? 'selected' : ''}>${l}</option>`)
    .join('');
  const fontOptions = FONT_OPTIONS.map((f) => `<option value="${f.id}" ${d.text.font === f.id ? 'selected' : ''}>${f.label}</option>`).join('');
  const weightOptions = [300, 400, 500, 600, 700].map((w) => `<option value="${w}" ${Number(d.text.weight) === w ? 'selected' : ''}>${w}</option>`).join('');
  const shadowOptions = [
    ['none', 'None'],
    ['soft', 'Soft'],
    ['strong', 'Cinematic']
  ].map(([v, l]) => `<option value="${v}" ${d.text.shadow === v ? 'selected' : ''}>${l}</option>`).join('');

  openModal({
    title: d.id ? 'Edit theme' : 'New theme',
    subtitle: 'Adjust the style — the preview updates as you type.',
    size: 'max-w-5xl',
    body: `
      <div class="grid gap-5 md:grid-cols-[1.05fr_1fr]">
        <div class="md:sticky md:top-0 md:self-start">
          <div class="aspect-video overflow-hidden rounded-xl border border-white/10 bg-black">
            <div id="theme-preview" class="h-full w-full"></div>
          </div>
          <div class="mt-3 grid grid-cols-3 gap-2">
            <div class="rounded-lg border border-white/5 bg-white/[0.02] p-2 text-center">
              <p class="text-[9px] uppercase tracking-wider text-slate-600">Layout</p>
              <p class="mt-0.5 text-[11px] text-slate-300">${esc({ center: 'Centered', top: 'Upper', bottom: 'Lower', 'lower-third': 'Lower third' }[d.layout] || 'Centered')}</p>
            </div>
            <div class="rounded-lg border border-white/5 bg-white/[0.02] p-2 text-center">
              <p class="text-[9px] uppercase tracking-wider text-slate-600">Type</p>
              <p class="mt-0.5 truncate text-[11px] text-slate-300">${esc(d.text.font)}</p>
            </div>
            <div class="rounded-lg border border-white/5 bg-white/[0.02] p-2 text-center">
              <p class="text-[9px] uppercase tracking-wider text-slate-600">Size</p>
              <p class="mt-0.5 text-[11px] text-slate-300">${Number(d.text.size).toFixed(1)}%</p>
            </div>
          </div>
        </div>

        <div class="space-y-4">
          <div>
            <label class="field-label">Theme name</label>
            <input data-theme-field="name" value="${escAttr(d.name)}" class="input" />
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="field-label">Background</label>
              <select data-theme-field="bg.type" class="select">
                ${[
                  ['gradient', 'Gradient'],
                  ['solid', 'Solid'],
                  ['image', 'Image'],
                  ['video', 'Video (MP4)']
                ].map(([t, l]) => `<option value="${t}" ${bgType === t ? 'selected' : ''}>${l}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="field-label">Accent</label>
              <input type="color" data-theme-field="accent" value="${escAttr(d.accent)}" />
            </div>
          </div>

          ${
            bgType === 'video'
              ? `<div class="rounded-xl border border-white/5 bg-white/[0.02] p-3 space-y-2.5">
                  ${
                    d.bg.videoId
                      ? `<div class="flex items-center gap-3">
                          ${d.bg.poster ? `<img src="${escAttr(d.bg.poster)}" alt="" class="h-12 w-20 shrink-0 rounded-md object-cover" />` : ''}
                          <div class="min-w-0 flex-1">
                            <p class="truncate text-[11px] text-slate-200">${esc(d.bg.videoName || 'Background video')}</p>
                            <p class="mt-0.5 text-[10px] text-slate-600">MP4 · plays behind the lyrics</p>
                          </div>
                          <button type="button" class="btn-outline !px-2 !py-1 !text-[10px] shrink-0" data-act="upload-theme-bg" data-bg-type="video">
                            ${icon('refresh-cw', 'h-3 w-3')} Replace
                          </button>
                        </div>`
                      : `<div class="flex flex-col items-center gap-3 py-3 text-center">
                          <div class="grid h-10 w-10 place-items-center rounded-full border border-white/10 bg-white/[0.03] text-slate-500">${icon('film', 'h-5 w-5')}</div>
                          <p class="text-[11px] leading-relaxed text-slate-500">Upload an MP4 video as the background for this theme.</p>
                          <button type="button" class="btn-outline !px-3 !py-1.5 !text-[11px]" data-act="upload-theme-bg" data-bg-type="video">
                            ${icon('upload', 'h-3.5 w-3.5')} Upload MP4
                          </button>
                        </div>`
                  }
                  <p class="text-[10px] leading-relaxed text-slate-600">Video files are stored on this device for smooth playback; the poster frame syncs with your theme.</p>
                </div>`
              : ''
          }
          ${
            bgType === 'image'
              ? `<div class="space-y-2">
                  <label class="field-label">Background image</label>
                  <div class="flex gap-2">
                    <select data-theme-field="bg.image" class="select flex-1">
                      <option value="">Choose from media library…</option>
                      ${mediaOptions}
                    </select>
                    <button type="button" class="btn-outline !px-2.5 !py-1 !text-[10px] shrink-0" data-act="upload-theme-bg" data-bg-type="image" title="Upload a new image file">
                      ${icon('upload', 'h-3.5 w-3.5')} Upload
                    </button>
                  </div>
                  <p class="text-[10px] text-slate-600">${state.media.length ? 'Choose from your media library or upload a new image.' : 'Upload an image file (JPG, PNG, WebP) to use as the background.'}</p>
                </div>`
              : `<div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="field-label">${bgType === 'solid' ? 'Colour' : 'From'}</label>
                    <input type="color" data-theme-field="bg.from" value="${escAttr(d.bg.from || '#0B0D12')}" />
                  </div>
                  <div ${bgType === 'solid' ? 'class="opacity-40 pointer-events-none"' : ''}>
                    <label class="field-label">To</label>
                    <input type="color" data-theme-field="bg.to" value="${escAttr(d.bg.to || '#1B2230')}" />
                  </div>
                </div>
                ${
                  bgType === 'gradient'
                    ? `<div>
                        <label class="field-label">Gradient angle · ${Number(d.bg.angle) || 150}°</label>
                        <input type="range" min="0" max="360" step="5" data-theme-field="bg.angle" value="${Number(d.bg.angle) || 150}" />
                      </div>`
                    : ''
                }`
          }

          <div class="divider my-1"></div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="field-label">Text colour</label>
              <input type="color" data-theme-field="text.color" value="${escAttr(d.text.color)}" />
            </div>
            <div>
              <label class="field-label">Typeface</label>
              <select data-theme-field="text.font" class="select">${fontOptions}</select>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="field-label">Weight</label>
              <select data-theme-field="text.weight" class="select">${weightOptions}</select>
            </div>
            <div>
              <label class="field-label">Layout</label>
              <select data-theme-field="layout" class="select">${alignOptions}</select>
            </div>
          </div>

          <div>
            <label class="field-label">Text size · ${Number(d.text.size).toFixed(1)}% of frame height</label>
            <input type="range" min="3" max="11" step="0.2" data-theme-field="text.size" value="${Number(d.text.size)}" />
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="field-label">Letter spacing · ${Number(d.text.tracking).toFixed(2)}em</label>
              <input type="range" min="-0.02" max="0.24" step="0.01" data-theme-field="text.tracking" value="${Number(d.text.tracking)}" />
            </div>
            <div>
              <label class="field-label">Shadow</label>
              <select data-theme-field="text.shadow" class="select">${shadowOptions}</select>
            </div>
          </div>

          <div class="flex flex-wrap gap-4 pt-1">
            <label class="flex cursor-pointer items-center gap-2 text-[11px] text-slate-400">
              <input type="checkbox" data-theme-field="text.uppercase" ${d.text.uppercase ? 'checked' : ''} class="h-3.5 w-3.5 accent-gold-500" />
              Uppercase lyrics
            </label>
            <label class="flex cursor-pointer items-center gap-2 text-[11px] text-slate-400">
              <input type="checkbox" data-theme-field="showLabel" ${d.showLabel ? 'checked' : ''} class="h-3.5 w-3.5 accent-gold-500" />
              Section label
            </label>
          </div>
        </div>
      </div>`,
    footer: `
      <button type="button" class="btn-ghost" data-act="${ui.songDraftBackup ? 'cancel-theme-designer' : 'close-modal'}">${ui.songDraftBackup ? 'Back to song' : 'Cancel'}</button>
      <button type="button" class="btn-gold" data-act="save-theme">${icon('check')} ${ui.songDraftBackup ? 'Apply &amp; save theme' : 'Save theme'}</button>`
  });
  hydrateThemePreview();
}

function hydrateThemePreview() {
  const el = document.getElementById('theme-preview');
  if (!el || !ui.draft) return;
  renderSlide(el, {
    slide: SAMPLE_THEME_SLIDE,
    theme: ui.draft
  });
}

async function saveTheme() {
  const d = ui.draft;
  if (!d?.name?.trim()) return toast('Give the theme a name.', 'error');
  const saved = await saveItem('themes', { ...d, name: d.name.trim() });
  if (ui.songDraftBackup) {
    ui.draft = ui.songDraftBackup;
    ui.draft.themeId = saved.id;
    ui.songDraftBackup = null;
    renderSongModal();
    toast(`Theme "${saved.name}" applied to song.`);
  } else {
    closeModal();
    toast('Theme saved.');
  }
}

/* ------------------------------------------------------------
   SERVICES
   ------------------------------------------------------------ */
function servicesGridHtml() {
  const q = ui.search.trim().toLowerCase();
  const services = state.services.filter((s) => !q || (s.name || '').toLowerCase().includes(q));

  const cards = services
    .map((service) => {
      const items = service.items || [];
      const slides = items.reduce((n, i) => n + (i.slides?.length || 0), 0);
      const date = service.date ? new Date(service.date + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'No date';
      const typeSet = Array.from(new Set(items.map((i) => i.type)));
      return `
      <article class="panel panel-hover p-5">
        <div class="flex items-center justify-between">
          <span class="badge-type">Order of service</span>
          <span class="text-[10px] text-slate-600">${esc(date)}</span>
        </div>
        <h3 class="mt-3 font-display text-lg leading-tight text-slate-100">${esc(service.name)}</h3>
        <p class="mt-1 text-[11px] text-slate-500">${items.length} item${items.length === 1 ? '' : 's'} · ${slides} slide${slides === 1 ? '' : 's'}</p>
        <div class="mt-2 flex flex-wrap gap-1">
          ${typeSet.map((t) => `<span class="chip">${esc(t)}</span>`).join('')}
        </div>
        ${service.notes ? `<p class="mt-3 line-clamp-2 text-[11px] leading-relaxed text-slate-600">${esc(service.notes)}</p>` : ''}
        <div class="mt-4 flex items-center gap-2">
          <button type="button" class="btn-gold !py-1.5 !text-[11px]" data-act="present-service" data-id="${service.id}" ${items.length ? '' : 'disabled'}>${icon('play')} Present</button>
          <button type="button" class="btn-outline !py-1.5 !text-[11px]" data-act="open-service" data-id="${service.id}">${icon('folder-open')} Open</button>
          <button type="button" class="btn-icon !ml-auto !h-8 !w-8 hover:!border-red-400/40 hover:!text-red-300" data-act="delete-service" data-id="${service.id}" title="Delete service">${icon('trash-2')}</button>
        </div>
      </article>`;
    })
    .join('');

  return services.length
    ? `<div class="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">${cards}</div>`
    : `<div class="panel mt-6">${emptyState({
        iconName: 'list-checks',
        title: q ? 'No services match' : 'Plan your first service',
        message: q ? 'Try another service name.' : 'A service is an ordered set of songs, scripture and media. Build it once, then run the whole gathering from one queue.',
        action: `<button class="btn-gold" data-act="new-service">${icon('plus')} New service</button>`
      })}</div>`;
}

function servicesView() {
  return `
    ${sectionHeader({
      eyebrow: 'Production',
      title: 'Services',
      meta: `${plural(state.services.length, 'service plan')} · songs, passages and media in order`,
      actions: `<button class="btn-gold" data-act="new-service">${icon('plus')} New service</button>`
    })}
    ${librarySearchBar('Search services… (/ )')}
    <div id="library-results">${servicesGridHtml()}</div>`;
}

function serviceDetailView() {
  const service = serviceById(ui.serviceId);
  if (!service) {
    return `<div class="panel">${emptyState({
      iconName: 'circle-alert',
      title: 'Service not found',
      message: 'It may have been deleted on another device.',
      action: `<button class="btn-outline" data-act="back-services">Back to services</button>`
    })}</div>`;
  }
  const items = service.items || [];
  const slideTotal = items.reduce((n, i) => n + (i.slides?.length || 0), 0);

  const rows = items.length
    ? items
        .map((item, i) => {
          const cfg = { song: ['music-4', 'Song'], scripture: ['book-open', 'Scripture'], media: ['image', 'Media'] }[item.type] || ['type', 'Text'];
          return `
        <div class="flex items-center gap-3 px-3.5 py-3">
          <span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/5 bg-white/[0.03] text-gold-300">${icon(cfg[0], 'h-3.5 w-3.5')}</span>
          <span class="w-6 shrink-0 text-center font-mono text-[10px] text-slate-600">${String(i + 1).padStart(2, '0')}</span>
          <div class="min-w-0 flex-1">
            <p class="truncate text-[12px] text-slate-200">${esc(item.title)}</p>
            <p class="truncate text-[10px] text-slate-600">${esc(item.subtitle || cfg[1])} · ${item.slides?.length || 0} slides</p>
          </div>
          <div class="flex shrink-0 items-center gap-1">
            <button type="button" class="btn-icon !h-7 !w-7" data-act="present-item" data-service="${service.id}" data-item="${item.id}" title="Present item">${icon('play')}</button>
            <button type="button" class="btn-icon !h-7 !w-7" data-act="move-item" data-service="${service.id}" data-item="${item.id}" data-dir="-1" title="Move up" ${i === 0 ? 'disabled' : ''}>${icon('arrow-up')}</button>
            <button type="button" class="btn-icon !h-7 !w-7" data-act="move-item" data-service="${service.id}" data-item="${item.id}" data-dir="1" title="Move down" ${i === items.length - 1 ? 'disabled' : ''}>${icon('arrow-down')}</button>
            <button type="button" class="btn-icon !h-7 !w-7 hover:!border-red-400/40 hover:!text-red-300" data-act="remove-item" data-service="${service.id}" data-item="${item.id}" title="Remove">${icon('trash-2')}</button>
          </div>
        </div>`;
        })
        .join('')
    : `<div class="px-4">${emptyState({
        iconName: 'list-plus',
        title: 'This service is empty',
        message: 'Add songs, passages or media backgrounds to build the order of service.',
        action: `<button class="btn-gold" data-act="add-service-item">${icon('plus')} Add content</button>`
      })}</div>`;

  return `
    <button type="button" class="btn-link flex items-center gap-1" data-act="back-services">${icon('chevron-left', 'h-3 w-3')} All services</button>
    <div class="mt-4 flex flex-wrap items-end justify-between gap-4">
      <div class="min-w-0 flex-1">
        <p class="micro-label">Service builder</p>
        <input data-service-name value="${escAttr(service.name)}" class="mt-1 w-full max-w-xl border-b border-transparent bg-transparent font-display text-[26px] leading-tight text-slate-50 outline-none transition focus:border-gold-500/50" />
        <p class="mt-1 text-[11px] text-slate-500">${items.length} items · ${slideTotal} slides · ${esc(service.date || 'no date')}</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn-outline" data-act="print-service-runsheet" data-id="${service.id}">${icon('printer')} Print Run Sheet</button>
        <button type="button" class="btn-outline" data-act="add-service-item">${icon('plus')} Add content</button>
        <button type="button" class="btn-gold" data-act="present-service" data-id="${service.id}" ${items.length ? '' : 'disabled'}>${icon('play')} Present service</button>
      </div>
    </div>
    <div class="mt-6 grid gap-5 lg:grid-cols-[1.5fr_1fr]">
      <div class="panel divide-y divide-white/5">${rows}</div>
      <div class="h-fit space-y-4">
        <div class="panel p-5">
          <p class="micro-label">Service notes</p>
          <textarea data-service-notes placeholder="Notes for the team…" rows="5" class="textarea mt-3 !text-xs">${esc(service.notes || '')}</textarea>
        </div>
        <div class="panel p-5">
          <p class="micro-label">At a glance</p>
          <div class="mt-3 space-y-2 text-[11px]">
            <div class="flex justify-between"><span class="text-slate-500">Items</span><span class="text-slate-300">${items.length}</span></div>
            <div class="flex justify-between"><span class="text-slate-500">Slides</span><span class="text-slate-300">${slideTotal}</span></div>
            <div class="flex justify-between"><span class="text-slate-500">Estimated length</span><span class="text-slate-300">${Math.max(1, Math.round(slideTotal * 0.6))} min</span></div>
            <div class="flex justify-between"><span class="text-slate-500">Theme</span><span class="truncate text-slate-300">${esc(themeById(items[0]?.themeId).name)}</span></div>
          </div>
          <p class="mt-3 border-t border-white/5 pt-3 text-[10px] leading-relaxed text-slate-600">Presenting a service snapshots it into the live queue. You can jump to any slide from the queue on the right.</p>
        </div>
      </div>
    </div>`;
}

function openNewService() {
  ui.draft = { name: '', date: new Date().toISOString().slice(0, 10), notes: '' };
  openModal({
    title: 'New service',
    subtitle: 'Name the gathering and set a date.',
    size: 'max-w-md',
    body: `
      <div class="space-y-3">
        <div>
          <label class="field-label">Service name</label>
          <input data-service-field="name" class="input" placeholder="Sunday Morning Service" />
        </div>
        <div>
          <label class="field-label">Date</label>
          <input type="date" data-service-field="date" class="input" value="${new Date().toISOString().slice(0, 10)}" />
        </div>
        <div>
          <label class="field-label">Notes (optional)</label>
          <textarea data-service-field="notes" rows="3" class="textarea" placeholder="Call time, run-through notes…"></textarea>
        </div>
      </div>`,
    footer: `
      <button type="button" class="btn-ghost" data-act="close-modal">Cancel</button>
      <button type="button" class="btn-gold" data-act="save-service">${icon('check')} Create service</button>`
  });
}

async function saveNewService() {
  const d = ui.draft;
  if (!d?.name?.trim()) return toast('Name the service first.', 'error');
  const service = await saveItem('services', { id: uid(), name: d.name.trim(), date: d.date, notes: d.notes || '', items: [] });
  closeModal();
  ui.view = 'service-detail';
  ui.serviceId = service.id;
  renderAll();
  toast('Service created.');
}

function openContentPicker() {
  ui.picker = { q: '' };
  openModal({
    title: 'Add content',
    subtitle: 'Songs, saved passages, media backgrounds, or custom slides.',
    size: 'max-w-2xl',
    body: `
      <input id="picker-search" class="input" placeholder="Search songs and passages…" data-picker-search value="" autocomplete="off" />
      <div id="picker-list" class="scroll-slim mt-3 max-h-[52vh] space-y-1 overflow-y-auto"></div>`,
    footer: `
      <button type="button" class="btn-outline !mr-auto" data-act="add-custom-slide">${icon('type')} Custom Slide / Sermon Point</button>
      <button type="button" class="btn-ghost" data-act="close-modal">Done</button>`
  });
  renderPickerList();
}

function renderPickerList() {
  const el = document.getElementById('picker-list');
  if (!el) return;
  const q = (ui.picker.q || '').toLowerCase();
  const songs = state.songs.filter((s) => !q || [s.title, ...(s.slides || []).map((x) => x.text || '')].join(' ').toLowerCase().includes(q)).slice(0, 20);
  const verses = state.verses.filter((v) => !q || v.reference.toLowerCase().includes(q)).slice(0, 12);
  const media = state.media.filter((m) => !q || m.name.toLowerCase().includes(q)).slice(0, 12);

  const row = (kind, id, title, sub, iconName) => `
    <button type="button" class="queue-item" data-act="add-picked" data-kind="${kind}" data-id="${id}">
      <span class="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/5 bg-white/[0.03] text-gold-300">${icon(iconName, 'h-3.5 w-3.5')}</span>
      <span class="min-w-0 flex-1">
        <span class="block truncate text-[11px] text-slate-200">${esc(title)}</span>
        <span class="block truncate text-[10px] text-slate-600">${esc(sub)}</span>
      </span>
      <span class="text-gold-300">${icon('plus', 'h-3.5 w-3.5')}</span>
    </button>`;

  const sections = [];
  if (songs.length) sections.push(`<p class="px-1 pt-1 text-[9px] uppercase tracking-[0.18em] text-slate-600">Songs</p>` + songs.map((s) => row('songs', s.id, s.title, `${s.slides?.length || 0} slides`, 'music-4')).join(''));
  if (verses.length) sections.push(`<p class="px-1 pt-3 text-[9px] uppercase tracking-[0.18em] text-slate-600">Saved passages</p>` + verses.map((v) => row('verses', v.id, v.reference, `${v.translation} · ${v.slides?.length || 0} slides`, 'book-open')).join(''));
  if (media.length) sections.push(`<p class="px-1 pt-3 text-[9px] uppercase tracking-[0.18em] text-slate-600">Media</p>` + media.map((m) => row('media', m.id, m.name, `${m.width}×${m.height}`, 'image')).join(''));

  el.innerHTML = sections.length ? sections.join('') : `<p class="py-8 text-center text-[11px] text-slate-600">Nothing matches that search.</p>`;
  refreshIcons();
}

function itemFromSong(song) {
  return {
    id: uid(),
    type: 'song',
    refId: song.id,
    title: song.title,
    subtitle: songMetaLine(song, 'Song'),
    themeId: song.themeId || state.prefs.defaultThemeId,
    slides: JSON.parse(JSON.stringify(song.slides || []))
  };
}

function itemFromVerse(verse) {
  return {
    id: uid(),
    type: 'scripture',
    refId: verse.id,
    title: verse.reference,
    subtitle: verse.translation || 'KJV',
    themeId: state.prefs.defaultThemeId,
    slides: JSON.parse(JSON.stringify(verse.slides || []))
  };
}

function itemFromMedia(media) {
  const video = isVideoMedia(media);
  return {
    id: uid(),
    type: 'media',
    refId: media.id,
    title: media.name,
    subtitle: video ? 'MP4 background' : 'Background image',
    themeId: state.prefs.defaultThemeId,
    slides: [
      video
        ? { label: '', text: '', bgVideoId: media.videoId, bgPoster: media.poster || '' }
        : { label: '', text: '', bgImage: media.dataUrl }
    ]
  };
}

async function addPicked(kind, id) {
  const service = serviceById(ui.serviceId);
  if (!service) return;
  let item = null;
  if (kind === 'songs') {
    const song = songById(id);
    if (song) item = itemFromSong(song);
  } else if (kind === 'verses') {
    const verse = state.verses.find((v) => v.id === id);
    if (verse) item = itemFromVerse(verse);
  } else if (kind === 'media') {
    const m = state.media.find((x) => x.id === id);
    if (m) item = itemFromMedia(m);
  }
  if (!item) return;
  await saveItem('services', { ...service, items: [...(service.items || []), item] });
  toast(`Added “${item.title}”.`);
}

async function updateServiceItems(serviceId, mutator) {
  const service = serviceById(serviceId);
  if (!service) return;
  const items = mutator([...(service.items || [])]);
  await saveItem('services', { ...service, items });
}

function openServicePicker(item) {
  ui.pendingAdd = item;
  const services = state.services;
  openModal({
    title: 'Add to service',
    subtitle: `“${item.title}” will be appended to the queue.`,
    size: 'max-w-md',
    body: services.length
      ? `<div class="space-y-1">${services
          .map(
            (svc) => `
          <button type="button" class="queue-item" data-act="pick-service" data-id="${svc.id}">
            <span class="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/5 bg-white/[0.03] text-gold-300">${icon('list-checks', 'h-3.5 w-3.5')}</span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-[11px] text-slate-200">${esc(svc.name)}</span>
              <span class="block text-[10px] text-slate-600">${(svc.items || []).length} items</span>
            </span>
            ${icon('plus', 'h-3.5 w-3.5 text-gold-300')}
          </button>`
          )
          .join('')}</div>`
      : `<p class="rounded-xl border border-dashed border-white/10 p-5 text-center text-[11px] leading-relaxed text-slate-500">No services yet. Create one and this item will be the first entry.</p>`,
    footer: `
      <button type="button" class="btn-ghost" data-act="close-modal">Cancel</button>
      <button type="button" class="btn-gold" data-act="create-service-with-item">${icon('plus')} New service</button>`
  });
}

async function createServiceWithItem() {
  const item = ui.pendingAdd;
  if (!item) return;
  const service = await saveItem('services', {
    id: uid(),
    name: 'Sunday Service',
    date: new Date().toISOString().slice(0, 10),
    notes: '',
    items: [{ ...item, id: uid() }]
  });
  closeModal();
  toast(`Created “${service.name}”.`);
}

/* ------------------------------------------------------------
   OUTPUT TEXT ADJUSTER (shared across Live Panel, Output, Settings)
   ------------------------------------------------------------ */
function outputTextControlsHtml(compact = false) {
  const p = state.prefs;
  const scalePct = Math.round((Number(p.outputTextScale) || 1) * 100);
  const align = p.outputTextAlign || '';
  const pos = p.outputTextPosition || '';
  const lh = Number(p.outputLineHeight) || 0;
  const maxW = Number(p.outputMaxWidth) || 92;
  const offsetY = Number(p.outputTextOffsetY) || 0;
  const font = p.outputFont || '';
  const refSize = Number(p.scriptureLabelSize || 3.8);

  const segBtn = (prefKey, val, label, activeVal) => `
    <button type="button"
      class="flex-1 rounded-md px-1.5 py-1 text-[10px] font-medium transition border ${activeVal === val ? 'border-gold-500/50 bg-gold-500/20 text-gold-200' : 'border-white/5 bg-white/[0.02] text-slate-400 hover:text-slate-200'}"
      data-act="set-output-pref" data-pref-key="${prefKey}" data-pref-val="${escAttr(val)}">${label}</button>`;

  const fontOpts = [
    `<option value="" ${!font ? 'selected' : ''}>Theme Default</option>`,
    ...FONT_OPTIONS.map((f) => `<option value="${escAttr(f.id)}" ${font === f.id ? 'selected' : ''}>${esc(f.label)}</option>`)
  ].join('');

  const liveThemeOpts = [
    `<option value="" ${!live.themeOverrideId ? 'selected' : ''}>Item / Default Theme</option>`,
    ...state.themes.map((t) => `<option value="${t.id}" ${live.themeOverrideId === t.id ? 'selected' : ''}>${esc(t.name)}</option>`)
  ].join('');

  return `
    <div class="space-y-3">
      <div>
        <div class="flex items-center justify-between mb-1">
          <span class="text-[10px] uppercase tracking-wider text-slate-400">Text Size</span>
          <span data-pref-readout="outputTextScale" class="font-mono text-[10px] text-gold-300 font-semibold">${scalePct}%</span>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" class="btn-ghost !py-0.5 !px-2 !text-[10px]" data-act="text-scale-step" data-delta="-0.1">A-</button>
          <input type="range" min="0.5" max="1.8" step="0.05" data-pref="outputTextScale" value="${Number(p.outputTextScale) || 1}" class="flex-1 accent-gold-500 cursor-pointer" />
          <button type="button" class="btn-ghost !py-0.5 !px-2 !text-[10px]" data-act="text-scale-step" data-delta="0.1">A+</button>
        </div>
      </div>

      <div class="grid ${compact ? 'grid-cols-1 gap-2' : 'grid-cols-2 gap-3'}">
        <div>
          <span class="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">Align</span>
          <div class="flex gap-1">
            ${segBtn('outputTextAlign', '', 'Auto', align)}
            ${segBtn('outputTextAlign', 'left', 'Left', align)}
            ${segBtn('outputTextAlign', 'center', 'Center', align)}
            ${segBtn('outputTextAlign', 'right', 'Right', align)}
          </div>
        </div>
        <div>
          <span class="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">Position</span>
          <div class="flex gap-1">
            ${segBtn('outputTextPosition', '', 'Auto', pos)}
            ${segBtn('outputTextPosition', 'top', 'Top', pos)}
            ${segBtn('outputTextPosition', 'center', 'Mid', pos)}
            ${segBtn('outputTextPosition', 'bottom', 'Bot', pos)}
          </div>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-2.5">
        <div>
          <div class="flex items-center justify-between mb-1">
            <span class="text-[10px] uppercase tracking-wider text-slate-400">Line Height</span>
            <span data-pref-readout="outputLineHeight" class="font-mono text-[10px] text-gold-300">${lh ? lh.toFixed(2) : 'Auto'}</span>
          </div>
          <input type="range" min="0.95" max="1.75" step="0.05" data-pref="outputLineHeight" value="${lh || 1.2}" class="w-full accent-gold-500 cursor-pointer" />
        </div>
        <div>
          <div class="flex items-center justify-between mb-1">
            <span class="text-[10px] uppercase tracking-wider text-slate-400">Text Width</span>
            <span data-pref-readout="outputMaxWidth" class="font-mono text-[10px] text-gold-300">${maxW}%</span>
          </div>
          <input type="range" min="50" max="100" step="2" data-pref="outputMaxWidth" value="${maxW}" class="w-full accent-gold-500 cursor-pointer" />
        </div>
      </div>

      <div class="grid grid-cols-2 gap-2.5">
        <div>
          <div class="flex items-center justify-between mb-1">
            <span class="text-[10px] uppercase tracking-wider text-slate-400">Vertical Offset</span>
            <span data-pref-readout="outputTextOffsetY" class="font-mono text-[10px] text-gold-300">${offsetY > 0 ? `+${offsetY}` : offsetY}%</span>
          </div>
          <input type="range" min="-25" max="25" step="1" data-pref="outputTextOffsetY" value="${offsetY}" class="w-full accent-gold-500 cursor-pointer" />
        </div>
        <div>
          <div class="flex items-center justify-between mb-1">
            <span class="text-[10px] uppercase tracking-wider text-slate-400">Scripture Ref</span>
            <span data-pref-readout="scriptureLabelSize" class="font-mono text-[10px] text-gold-300">${refSize.toFixed(1)}cqh</span>
          </div>
          <input type="range" min="1.8" max="7.0" step="0.2" data-pref="scriptureLabelSize" value="${refSize}" class="w-full accent-gold-500 cursor-pointer" />
        </div>
      </div>

      <div class="grid ${compact ? 'grid-cols-1 gap-2' : 'grid-cols-2 gap-3'}">
        <div>
          <span class="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">Font Override</span>
          <select data-pref="outputFont" class="select !py-1.5 !text-[11px]">${fontOpts}</select>
        </div>
        ${isActive() ? `
        <div>
          <span class="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">Live Theme</span>
          <select data-live-theme class="select !py-1.5 !text-[11px]">${liveThemeOpts}</select>
        </div>` : ''}
      </div>

      ${compact && live.autoAdvance.enabled ? `
      <div class="flex items-center justify-between gap-2 pt-1 border-t border-white/5">
        <span class="text-[10px] uppercase tracking-wider text-gold-300">Auto-Loop Interval</span>
        <select data-auto-interval class="select !w-24 !py-1 !text-[10px]">
          ${[5, 8, 12, 20, 30].map((s) => `<option value="${s}" ${live.autoAdvance.intervalSec === s ? 'selected' : ''}>${s}s</option>`).join('')}
        </select>
      </div>` : ''}

      <div class="flex justify-end pt-1">
        <button type="button" class="btn-ghost !py-1 !px-2.5 !text-[10px] text-slate-400 hover:text-gold-200" data-act="reset-output-text">
          ${icon('rotate-ccw', 'h-3 w-3')} Reset text adjustments
        </button>
      </div>
    </div>`;
}

/* ------------------------------------------------------------
   OUTPUT
   ------------------------------------------------------------ */
function outputView() {
  const active = isActive();
  const total = active ? flatten().length : 0;
  const open = outputIsOpen();
  const stageOpen = stageIsOpen();
  return `
    ${sectionHeader({
      eyebrow: 'Production Displays',
      title: 'Output & Stage',
      meta: active ? `Live · ${live.deck?.title} · slide ${live.index + 1} of ${total}` : 'No program loaded',
      actions: ''
    })}
    <div class="mt-6 grid gap-5 lg:grid-cols-[1.35fr_1fr]">
      <div class="space-y-5">
        <div class="panel p-5">
          <div class="flex items-center justify-between">
            <p class="micro-label">Program preview</p>
            <div class="flex items-center gap-2">
              ${live.lowerThird ? `<span class="chip chip-live"><span class="chip-dot"></span>Lower-3rd</span>` : ''}
              <span class="chip ${live.blackout ? 'chip-warn' : active ? 'chip-live' : 'chip-idle'}"><span class="chip-dot"></span>${live.blackout ? 'Blackout' : active ? 'Live' : 'Idle'}</span>
            </div>
          </div>
          <div class="mt-3 aspect-video overflow-hidden rounded-xl border border-white/10 bg-black">
            <div data-live-stage class="h-full w-full"></div>
          </div>
          <div class="mt-3 flex items-center justify-between text-[11px] text-slate-500">
            <span class="truncate">${active ? esc(live.deck?.title || '') : 'Nothing live yet'}</span>
            <span class="shrink-0 font-mono text-[10px]">${active ? `${live.index + 1} / ${total}` : '—'}</span>
          </div>
          <div class="mt-4 flex flex-wrap gap-2">
            <button type="button" class="btn-gold" data-act="open-output">${icon('external-link')} Open Projector</button>
            <button type="button" class="btn-outline" data-act="open-stage">${icon('tv-2')} Stage Display</button>
            <button type="button" class="btn-outline" data-act="fullscreen-output">${icon('maximize')} Fullscreen</button>
            <button type="button" class="btn-outline" data-act="toggle-black">${icon('power')} Blackout</button>
            <button type="button" class="btn-outline" data-act="toggle-clear" ${isPlayingMp4Media() ? 'disabled' : ''}>${icon('eraser')} Clear</button>
            <button type="button" class="btn-ghost" data-act="stop-live">${icon('square')} Stop</button>
          </div>
          <div class="mt-4 grid grid-cols-2 gap-2">
            <div class="flex items-center gap-2 rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2">
              <span class="h-1.5 w-1.5 rounded-full ${open ? 'bg-sage' : 'bg-slate-600'}"></span>
              <p class="text-[10px] text-slate-500">${open ? 'Projector connected.' : 'Projector not open.'}</p>
            </div>
            <div class="flex items-center gap-2 rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2">
              <span class="h-1.5 w-1.5 rounded-full ${stageOpen ? 'bg-sage' : 'bg-slate-600'}"></span>
              <p class="text-[10px] text-slate-500">${stageOpen ? 'Stage Display connected.' : 'Stage Display idle.'}</p>
            </div>
          </div>
        </div>

        <div class="panel p-5">
          <div class="flex items-center justify-between mb-3">
            <div>
              <p class="micro-label">Live Typography</p>
              <h3 class="mt-1 font-display text-lg text-slate-100">Output Text Adjustments</h3>
            </div>
            <span class="chip chip-live"><span class="chip-dot"></span>Live Sync</span>
          </div>
          ${outputTextControlsHtml(false)}
        </div>
      </div>

      <div class="space-y-4">
        <div class="panel p-5">
          <div class="flex items-center justify-between">
            <p class="micro-label">Live Streaming &amp; NDI / OBS Overlay</p>
            <span class="chip chip-live"><span class="chip-dot"></span>Alpha Transparent</span>
          </div>
          <p class="mt-2 text-[11px] leading-relaxed text-slate-400">
            Feed transparent worship lyrics &amp; scripture directly into OBS Studio, vMix, or NDI tools via Browser Source.
          </p>
          <div class="mt-3 flex flex-wrap gap-2">
            <button type="button" class="btn-outline !py-1.5 !text-[11px]" data-act="open-stream">${icon('external-link')} Open Overlay</button>
            <button type="button" class="btn-outline !py-1.5 !text-[11px]" data-act="copy-stream-url">${icon('copy')} Copy OBS URL</button>
            <button type="button" class="btn-outline !py-1.5 !text-[11px]" data-act="toggle-lower-third">${icon('layout-template')} Lower-3rd</button>
          </div>
        </div>

        <div class="panel p-5">
          <div class="flex items-center justify-between">
            <p class="micro-label">Mobile &amp; Bluetooth Remote</p>
            <span class="chip chip-live"><span class="chip-dot"></span>Web &amp; HID</span>
          </div>
          <p class="mt-2 text-[11px] leading-relaxed text-slate-400">
            Control live slides from any smartphone browser or Bluetooth presentation remote.
          </p>
          <div class="mt-3 flex flex-wrap gap-2">
            <button type="button" class="btn-gold !py-1.5 !text-[11px]" data-act="open-remote">${icon('smartphone')} Launch Remote</button>
            <button type="button" class="btn-outline !py-1.5 !text-[11px]" data-act="copy-remote-url">${icon('copy')} Copy Link</button>
          </div>
        </div>

        <div class="panel p-5">
          <p class="micro-label">Projector setup</p>
          <ol class="mt-3 space-y-2 text-[11px] leading-relaxed text-slate-400">
            <li class="flex gap-2"><span class="font-mono text-gold-500">01</span><span>Set Windows display mode to <span class="text-slate-200">Extend</span>.</span></li>
            <li class="flex gap-2"><span class="font-mono text-gold-500">02</span><span>Click <span class="text-slate-200">Open Projector</span> and drag it to the projector screen.</span></li>
            <li class="flex gap-2"><span class="font-mono text-gold-500">03</span><span>Press <kbd class="kbd">F</kbd> for fullscreen or <kbd class="kbd">Ctrl+K</kbd> for Spotlight.</span></li>
          </ol>
        </div>
      </div>
    </div>`;
}

function hydrateLiveStages() {
  $$('[data-live-stage]').forEach((el) => {
    if (isActive()) renderLivePreview(el);
    else renderSlide(el, { slide: null, theme: themeById(state.prefs.defaultThemeId) });
  });
}

function fullscreenOutput() {
  const win = openOutputWindow();
  if (!win) return toast('Pop-up blocked — allow pop-ups for this page, then try again.', 'error');
  setTimeout(() => sendCommand('fullscreen'), 650);
}

function presentSong(id) {
  const song = songById(id);
  if (!song) return;
  setDeck(
    {
      title: song.title,
      themeId: song.themeId || state.prefs.defaultThemeId,
      items: [
        {
          type: 'song',
          refId: song.id,
          title: song.title,
          subtitle: songMetaLine(song, 'Song'),
          themeId: song.themeId || state.prefs.defaultThemeId,
          slides: JSON.parse(JSON.stringify(song.slides || []))
        }
      ]
    },
    0
  );
  toast(`Live · ${song.title}`);
}

function presentVerse(id) {
  const verse = state.verses.find((v) => v.id === id);
  if (!verse) return;
  setDeck({
    title: verse.reference,
    themeId: state.prefs.defaultThemeId,
    items: [
      {
        type: 'scripture',
        refId: verse.id,
        title: verse.reference,
        subtitle: verse.translation || 'KJV',
        themeId: state.prefs.defaultThemeId,
        slides: JSON.parse(JSON.stringify(verse.slides || []))
      }
    ]
  });
  toast(`Live · ${verse.reference}`);
}

async function presentMedia(id) {
  const m = state.media.find((x) => x.id === id);
  if (!m) return;
  if (isVideoMedia(m) && m.videoId) {
    const existing = await getVideoUrl(m.videoId);
    if (!existing && m.chunkCount > 0 && canSyncCloudMedia()) {
      toast(`Downloading “${m.name}” from cloud…`, 'info');
      await ensureMediaVideoUrl(m);
    }
  }
  setDeck({
    title: m.name,
    themeId: state.prefs.defaultThemeId,
    items: [itemFromMedia(m)]
  });
  toast(`Live · ${m.name}`);
}

function presentService(id) {
  const service = serviceById(id);
  if (!service) return;
  if (!service.items?.length) return toast('Add content to this service first.', 'info');
  setDeck({
    title: service.name,
    themeId: service.items[0]?.themeId || state.prefs.defaultThemeId,
    items: JSON.parse(JSON.stringify(service.items))
  });
  toast(`Live · ${service.name}`);
}

function presentServiceItem(serviceId, itemId) {
  const service = serviceById(serviceId);
  const item = service?.items?.find((i) => i.id === itemId);
  if (!service || !item) return;
  setDeck({
    title: service.name,
    themeId: item.themeId || state.prefs.defaultThemeId,
    items: [JSON.parse(JSON.stringify(item))]
  });
  toast(`Live · ${item.title}`);
}

/* ------------------------------------------------------------
   LIVE PANEL
   ------------------------------------------------------------ */
function renderUpNext() {
  const stage = $('#next-stage');
  if (!stage) return;
  const label = $('#next-label');
  const text = $('#next-text');
  const count = $('#next-count');
  const number = $('#next-number');
  const slides = flatten();
  const next = slides[live.index + 1];

  if (!next) {
    stage.style.cssText = 'background: linear-gradient(135deg, #0b0d12, #1b2230)';
    if (number) number.textContent = '';
    if (label) label.textContent = isActive() ? 'End of queue' : 'Nothing queued';
    if (text) text.textContent = isActive() ? 'Last slide is live' : 'Present a song or service';
    if (count) count.textContent = '';
    return;
  }

  const theme = themeById(next.themeId || state.prefs.defaultThemeId);
  const nextPoster = next.bgPoster || (theme.bg?.type === 'video' ? theme.bg.poster : '');
  stage.style.cssText = '';
  if (nextPoster) {
    stage.style.backgroundImage = `linear-gradient(180deg, rgba(0,0,0,0.25), rgba(0,0,0,0.55)), url("${nextPoster}")`;
  } else {
    stage.style.cssText = backgroundCss(theme, next);
  }
  stage.style.backgroundSize = 'cover';
  stage.style.backgroundPosition = 'center';
  if (number) number.textContent = String(live.index + 2).padStart(2, '0');
  if (label) label.textContent = next.label || next.itemTitle || 'Next slide';
  if (text) {
    const snippet = (next.text || '').replace(/\s+/g, ' ').trim();
    text.textContent = snippet.slice(0, 72) || (next.bgVideoId ? 'Background video' : next.bgImage ? 'Background image' : '');
  }
  if (count) count.textContent = `${live.index + 2} / ${slides.length}`;
}

function renderPresenterCue() {
  const card = $('#cue-card');
  if (!card) return;
  const slides = flatten();
  const current = slides[live.index] || null;
  const next = slides[live.index + 1] || null;
  const note = String(current?.notes || '').trim();
  const nextNote = String(next?.notes || '').trim();
  if (!note && !nextNote) {
    card.classList.add('hidden');
    return;
  }
  card.classList.remove('hidden');
  const eyebrow = $('#cue-eyebrow');
  const text = $('#cue-text');
  const nextEl = $('#cue-next');
  if (eyebrow) eyebrow.textContent = note ? 'Presenter cue' : 'Next cue';
  if (text) text.textContent = note || nextNote;
  if (nextEl) {
    nextEl.textContent = note && nextNote ? `Next: ${nextNote}` : '';
    nextEl.classList.toggle('hidden', !(note && nextNote));
  }
}

function renderLiveTextPanel() {
  const panel = $('#live-text-panel');
  const scaleBadge = $('#live-text-scale-val');
  if (scaleBadge) scaleBadge.textContent = `${Math.round((Number(state.prefs.outputTextScale) || 1) * 100)}%`;
  const toggleBtn = $('#btn-toggle-text-panel');
  if (toggleBtn) {
    toggleBtn.classList.toggle('!bg-gold-500/20', ui.textPanelOpen);
    toggleBtn.classList.toggle('!text-gold-200', ui.textPanelOpen);
  }
  if (!panel) return;
  panel.classList.toggle('hidden', !ui.textPanelOpen);
  if (ui.textPanelOpen) {
    const activePref = document.activeElement?.closest('#live-text-panel')?.dataset?.pref;
    if (!activePref) {
      panel.innerHTML = outputTextControlsHtml(true);
      refreshIcons();
    }
  }
}

function renderSectionJumpBar() {
  const bar = $('#section-jump-bar');
  if (!bar) return;
  const slides = flatten();
  if (!slides.length) {
    bar.classList.add('hidden');
    bar.innerHTML = '';
    return;
  }
  const shortTag = (label, idx) => {
    const l = String(label || '').trim();
    if (!l) return `${idx + 1}`;
    if (/^verse\s*(\d+)/i.test(l)) return 'V' + l.match(/\d+/)[0];
    if (/^chorus\s*(\d*)/i.test(l)) return 'C' + (l.match(/\d+/)?.[0] || '');
    if (/^pre-chorus/i.test(l)) return 'PC';
    if (/^bridge\s*(\d*)/i.test(l)) return 'B' + (l.match(/\d+/)?.[0] || '');
    if (/^intro/i.test(l)) return 'In';
    if (/^outro/i.test(l)) return 'Out';
    if (/^tag/i.test(l)) return 'Tag';
    return l.length > 6 ? l.slice(0, 6) : l;
  };
  bar.classList.remove('hidden');
  bar.innerHTML = slides
    .slice(0, 14)
    .map(
      (s, i) => `
      <button type="button"
        class="px-2 py-0.5 rounded-md text-[10px] font-mono border transition ${i === live.index ? 'border-gold-500/50 bg-gold-500/20 text-gold-200 font-semibold' : 'border-white/5 bg-white/[0.02] text-slate-400 hover:text-slate-200 hover:border-white/15'}"
        data-act="jump-slide" data-index="${i}" title="${escAttr(s.label || `Slide ${i + 1}`)}">
        ${esc(shortTag(s.label, i))}
      </button>`
    )
    .join('');
}

function isPlayingMp4Media() {
  if (!isActive()) return false;
  const slide = flatten()[live.index];
  return slide?.itemType === 'media' && !!slide?.bgVideoId;
}

let _lastPreviewKey = '';

function renderPreviewPanel() {
  const stage = $('#preview-stage');
  if (!stage) return;
  const active = isActive();
  const idle = $('#preview-idle');
  const chip = $('#live-status');
  const label = $('#live-status-text');

  const previewSlides = active ? flatten() : [];
  const previewSlide = previewSlides[live.index] || null;
  const previewKey = active
    ? JSON.stringify({
        idx: live.index,
        t: previewSlide?.text,
        l: previewSlide?.label,
        b: previewSlide?.bgImage,
        v: previewSlide?.bgVideoId,
        th: live.themeOverrideId || previewSlide?.themeId || state.prefs.defaultThemeId,
        bl: live.blackout,
        cl: live.clear,
        lt: live.lowerThird,
        tr: state.prefs.transition,
        sc: state.prefs.outputTextScale,
        al: state.prefs.outputTextAlign,
        po: state.prefs.outputTextPosition,
        lh: state.prefs.outputLineHeight,
        mw: state.prefs.outputMaxWidth,
        oy: state.prefs.outputTextOffsetY,
        fo: state.prefs.outputFont,
        sl: state.prefs.scriptureLabelSize
      })
    : `idle:${state.prefs.defaultThemeId}`;

  if (active) {
    idle?.classList.add('hidden');
    if (previewKey !== _lastPreviewKey) {
      _lastPreviewKey = previewKey;
      renderLivePreview(stage);
    }
  } else {
    idle?.classList.remove('hidden');
    if (previewKey !== _lastPreviewKey) {
      _lastPreviewKey = previewKey;
      renderSlide(stage, { slide: null, theme: themeById(state.prefs.defaultThemeId) });
    }
  }

  if (chip && label) {
    if (live.blackout) {
      chip.className = 'chip chip-warn';
      label.textContent = 'Blackout';
    } else if (active) {
      chip.className = 'chip chip-live';
      label.textContent = live.clear ? 'Clear' : 'Live';
    } else {
      chip.className = 'chip chip-idle';
      label.textContent = 'Idle';
    }
  }

  $('#slide-counter').textContent = active ? `${live.index + 1} / ${flatten().length}` : '0 / 0';
  $('#btn-quick-edit-slide')?.classList.toggle('hidden', !active);
  $('#btn-black')?.classList.toggle('is-active', live.blackout);
  const mp4Media = isPlayingMp4Media();
  const clearBtn = $('#btn-clear');
  if (clearBtn) {
    clearBtn.disabled = mp4Media;
    clearBtn.classList.toggle('is-active', !mp4Media && live.clear);
  }
  $('#btn-lower-third')?.classList.toggle('!bg-gold-500/20', !!live.lowerThird);
  $('#btn-lower-third')?.classList.toggle('!text-gold-200', !!live.lowerThird);
  $('#btn-auto-advance')?.classList.toggle('!bg-gold-500/20', !!live.autoAdvance?.enabled);
  $('#btn-auto-advance')?.classList.toggle('!text-gold-200', !!live.autoAdvance?.enabled);
  $('#btn-quick-alert')?.classList.toggle('!text-amber-400', !!live.alert?.active);
  $('#btn-quick-timer')?.classList.toggle('!text-emerald-400', !!live.timer?.running);
  renderLiveTextPanel();
  renderSectionJumpBar();
  hydrateLiveStages();
  renderUpNext();
  renderPresenterCue();
  renderMobileRemoteBar();
}

// ── Mobile bottom remote bar (small screens) ──────────────────────────────────
function renderMobileRemoteBar() {
  const bar = $('#mobile-remote-bar');
  if (!bar) return;

  const active = isActive();

  if (!active) {
    // If not locally active, do not force-hide if cloud session is being shown
    return;
  }
  bar.classList.remove('bar-hidden');

  // status dot
  const dot   = $('#mob-live-dot');
  const title = $('#mob-live-title');
  const ctr   = $('#mob-live-counter');

  const slides = flatten();
  if (ctr) ctr.textContent = `${live.index + 1} / ${slides.length}`;
  if (title) title.textContent = live.deck?.title || live.set?.title || 'Live';

  if (dot) {
    if (live.blackout)      dot.className = 'h-2 w-2 rounded-full bg-amber-400 transition-colors duration-300';
    else if (live.clear)    dot.className = 'h-2 w-2 rounded-full bg-indigo-400 transition-colors duration-300';
    else                    dot.className = 'h-2 w-2 rounded-full bg-emerald-400 transition-colors duration-300';
  }

  // active state highlights on black / clear buttons
  const mp4Media = isPlayingMp4Media();
  bar.querySelector('.mob-btn-black')?.classList.toggle('is-active', !!live.blackout);
  const mobClear = bar.querySelector('.mob-btn-clear');
  if (mobClear) {
    mobClear.disabled = mp4Media;
    mobClear.classList.toggle('is-active', !mp4Media && !!live.clear);
    mobClear.classList.toggle('opacity-45', mp4Media);
    mobClear.classList.toggle('pointer-events-none', mp4Media);
  }

  refreshIcons();
}

function renderQueue() {
  const list = $('#queue-list');
  if (!list) return;
  const slides = flatten();
  $('#queue-count').textContent = `${slides.length} slide${slides.length === 1 ? '' : 's'}`;

  if (!slides.length) {
    list.innerHTML = `
      <div class="px-3 py-8 text-center">
        <p class="text-[11px] text-slate-500">Queue is empty</p>
        <p class="mt-1 text-[10px] leading-relaxed text-slate-600">Present a song, passage or service to load the queue.</p>
      </div>`;
    return;
  }

  list.innerHTML = slides
    .map(
      (slide, i) => `
    <button type="button" class="queue-item ${i === live.index ? 'is-current' : ''}" data-act="jump-slide" data-index="${i}">
      <span class="queue-num">${String(i + 1).padStart(2, '0')}</span>
      <span class="min-w-0 flex-1">
        <span class="block truncate text-[11px] ${i === live.index ? 'text-gold-100' : 'text-slate-300'}">${esc(slide.label || slide.itemTitle || 'Slide')}</span>
        <span class="block truncate text-[10px] text-slate-600">${esc(
          (slide.text || '').replace(/\s+/g, ' ').slice(0, 50) ||
            (slide.bgVideoId ? 'Background video' : slide.bgImage ? 'Background image' : '')
        )}</span>
      </span>
    </button>`
    )
    .join('');

  const current = list.querySelector('.is-current');
  if (current) current.scrollIntoView({ block: 'nearest' });
}

/* ------------------------------------------------------------
   SETTINGS
   ------------------------------------------------------------ */
function settingsView() {
  const themeOptions = state.themes
    .map((t) => `<option value="${t.id}" ${state.prefs.defaultThemeId === t.id ? 'selected' : ''}>${esc(t.name)}</option>`)
    .join('');

  return `
    ${sectionHeader({
      eyebrow: 'Configuration',
      title: 'Settings',
      meta: 'Presentation defaults, output text and backup',
      actions: ''
    })}

    <div class="mt-6 grid gap-5 lg:grid-cols-[1.15fr_1fr]">
      <div class="space-y-5">
        <div class="panel p-5">
          <p class="micro-label">Presentation defaults</p>
          <div class="mt-4 space-y-4">
            <div>
              <label class="field-label">Default theme</label>
              <select data-pref="defaultThemeId" class="select">${themeOptions}</select>
            </div>
            <div>
              <label class="field-label">Slide transition style</label>
              <select data-pref="transition" class="select">
                <option value="slide" ${state.prefs.transition === 'slide' ? 'selected' : ''}>Rise &amp; Fade (Smooth)</option>
                <option value="fade" ${state.prefs.transition === 'fade' ? 'selected' : ''}>Gentle Fade</option>
                <option value="crossfade" ${state.prefs.transition === 'crossfade' ? 'selected' : ''}>Cinema Crossfade (Scale &amp; Dissolve)</option>
                <option value="zoom" ${state.prefs.transition === 'zoom' ? 'selected' : ''}>Zoom In Fade</option>
                <option value="cut" ${state.prefs.transition === 'cut' ? 'selected' : ''}>Instant Cut (Zero Delay)</option>
              </select>
            </div>
            <div class="divider my-2"></div>
            <p class="micro-label">Output Text Adjustments</p>
            ${outputTextControlsHtml(false)}
          </div>
        </div>
      </div>

      <div class="space-y-5">
        <div class="panel p-5">
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="micro-label">Backup &amp; Restore</p>
              <h3 class="mt-1.5 font-display text-lg text-slate-100">Library Backup</h3>
            </div>
            <span class="chip chip-live"><span class="chip-dot"></span>JSON Archive</span>
          </div>
          <p class="mt-2 text-[11px] leading-relaxed text-slate-400">
            Export a complete snapshot of all songs, scripture, themes, services, and presentation settings. Restore anytime to keep your church library safe.
          </p>
          <input type="file" id="import-backup-file" accept=".json,application/json" class="hidden" />
          <div class="mt-4 flex flex-wrap gap-2">
            <button type="button" class="btn-gold !py-1.5 !text-[11px]" data-act="export-library">${icon('download')} Export Backup (.json)</button>
            <button type="button" class="btn-outline !py-1.5 !text-[11px]" data-act="trigger-import-library">${icon('upload')} Restore from file</button>
          </div>
        </div>

        <div class="panel p-5">
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="micro-label">Scripture</p>
              <h3 class="mt-1.5 font-display text-lg text-slate-100">NIV via API.Bible</h3>
            </div>
            <span class="chip ${hasNivKey() ? 'chip-live' : 'chip-warn'}"><span class="chip-dot"></span>${hasNivKey() ? 'Key saved' : 'Key needed'}</span>
          </div>
          <p class="mt-2 text-[10px] leading-relaxed text-slate-500">NIV is copyrighted, so it is read through API.Bible instead of the free Bible API. Use a free non-commercial API.Bible key with NIV access.</p>
          <form data-form="niv-key" class="mt-3 space-y-2">
            <input type="password" name="key" class="input" placeholder="${hasNivKey() ? 'Saved — paste a new key to replace' : 'Paste API.Bible key'}" autocomplete="off" spellcheck="false" />
            <div class="flex flex-wrap gap-2">
              <button type="submit" class="btn-outline !py-1.5 !text-[11px]">${icon('key')} Save key</button>
              ${hasNivKey() ? `<button type="button" class="btn-ghost !py-1.5 !text-[11px]" data-act="clear-niv-key">Remove</button>` : ''}
              <a href="https://api.bible/" target="_blank" rel="noopener" class="btn-ghost !py-1.5 !text-[11px]">Get a free key</a>
            </div>
          </form>
        </div>

        <div class="panel p-5">
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="micro-label">Offline Mode</p>
              <h3 class="mt-1.5 font-display text-lg text-slate-100">Local &amp; Offline Operation</h3>
            </div>
            <span class="chip ${state.cloud.offlineMode || state.cloud.online === false ? 'chip-warn' : 'chip-live'}"><span class="chip-dot"></span>${state.cloud.offlineMode ? 'Offline Active' : state.cloud.online === false ? 'No Internet' : 'Online'}</span>
          </div>
          <p class="mt-2 text-[11px] leading-relaxed text-slate-400">
            Run Presenter Pro completely offline using your cached library and local MP4 videos. Any edits made offline sync automatically when you go back online.
          </p>
          ${pendingSyncCount() > 0 ? `<p class="mt-2 text-[10px] text-amber-300">${pendingSyncCount()} local change${pendingSyncCount() === 1 ? '' : 's'} waiting to sync.</p>` : ''}
          <div class="mt-4 flex flex-wrap gap-2">
            <button type="button" class="btn-outline !py-1.5 !text-[11px]" data-act="toggle-offline-mode">
              ${icon(state.cloud.offlineMode ? 'wifi' : 'wifi-off')} ${state.cloud.offlineMode ? 'Go Online &amp; Sync' : 'Work Offline'}
            </button>
          </div>
        </div>

        <div class="panel p-5">
          <p class="micro-label">Keyboard Shortcuts</p>
          <div class="mt-3 space-y-2 text-[11px]">
            ${[
              ['Next slide', '→ / Space'],
              ['Previous slide', '←'],
              ['Jump to slide 1–9', '1–9'],
              ['Output text size', '[ / ]'],
              ['Quick edit live slide', 'E'],
              ['Blackout', 'B'],
              ['Clear text', 'C'],
              ['Fullscreen output', 'F'],
              ['Command palette', 'Ctrl+K'],
              ['Search library', '/']
            ]
              .map(
                ([label, key]) => `<div class="flex items-center justify-between gap-3"><span class="text-slate-500">${label}</span><span class="flex gap-1">${key
                  .split(' / ')
                  .map((k) => `<kbd class="kbd">${k}</kbd>`)
                  .join('')}</span></div>`
              )
              .join('')}
          </div>
        </div>
      </div>
    </div>`;
}

/* ------------------------------------------------------------
   Actions
   ------------------------------------------------------------ */
async function handleAction(action, el) {
  const id = el.dataset.id;
  const ds = el.dataset;

  switch (action) {
    case 'browse-chapter': {
      const book = bookByName(ds.book);
      const chapter = Number(ds.chapter);
      if (!book || !chapter || chapter < 1 || chapter > book.chapters) return;
      ui.scripture.book = book.name;
      ui.scripture.chapter = chapter;
      ui.scripture.from = '';
      ui.scripture.to = '';
      ui.scripture.reference = `${book.name} ${chapter}`;
      await lookupScripture(ui.scripture.reference, ui.scripture.translation || 'kjv');
      return;
    }
    case 'clear-niv-key': {
      try {
        localStorage.removeItem(NIV_KEY_STORAGE);
      } catch {
        /* storage unavailable */
      }
      toast('API.Bible key removed from this browser.', 'info');
      if (ui.view === 'settings') renderView();
      else {
        ui.scripture = {
          ...ui.scripture,
          loading: false,
          nivSetup: true,
          error: 'NIV needs a free API.Bible key.',
          slides: null,
          result: null
        };
        renderView();
      }
      return;
    }
    case 'toggle-auth-mode':
      ui.auth.mode = ui.auth.mode === 'signup' ? 'signin' : 'signup';
      ui.auth.error = '';
      ui.auth.notice = '';
      renderAuthGate();
      return;
    case 'auth-reset': {
      const email = (ui.auth.email || $('#auth-email')?.value || '').trim();
      if (!email) {
        ui.auth.error = 'Enter your email address first.';
        ui.auth.notice = '';
        renderAuthGate();
        return;
      }
      try {
        await resetAccountPassword(email);
        ui.auth.error = '';
        ui.auth.notice = `Password reset email sent to ${email}.`;
      } catch (err) {
        ui.auth.notice = '';
        ui.auth.error = err.message || 'Could not send the reset email.';
      }
      renderAuthGate();
      return;
    }
    case 'enter-offline':
      enableOfflineMode();
      renderAll();
      toast('Offline Mode active — your library is cached locally.', 'info');
      return;
    case 'toggle-offline-mode':
      if (state.cloud.offlineMode) {
        if (navigator.onLine === false) {
          return toast('No internet connection detected.', 'error');
        }
        await disableOfflineMode();
        toast('Online mode restored.', 'info');
      } else {
        enableOfflineMode();
        toast('Switched to Offline Mode.', 'info');
      }
      renderAll();
      return;
    case 'logout':
      openLogoutModal();
      return;
    case 'confirm-logout':
      try {
        showLogoutLoadingModal();
        stopLive();
        ui.auth.mode = 'signin';
        ui.auth.error = '';
        ui.auth.notice = '';
        // Brief graceful pause to ensure UI updates cleanly before tearing down auth
        await new Promise((r) => setTimeout(r, 450));
        await signOutAccount();
        closeModal();
        toast('Signed out. Your library stays safely saved.', 'info');
      } catch (err) {
        closeModal();
        toast(err.message || 'Could not sign out.', 'error');
      }
      return;
    case 'toggle-sidebar':
      ui.sidebarHidden = !ui.sidebarHidden;
      try {
        localStorage.setItem('presenter-pro:sidebar-hidden', ui.sidebarHidden ? '1' : '0');
      } catch {}
      applySidebarState();
      return;
    case 'toggle-mobile-nav':
      if ($('#mobile-nav')) closeMobileNav();
      else openMobileNav();
      return;
    case 'close-mobile-nav':
      closeMobileNav();
      return;
    case 'close-modal':
      closeModal();
      return;
    case 'go-home':
      navigate('songs');
      return;

    case 'new-song':
      openSongEditor();
      return;
    case 'edit-song':
      openSongEditor(id);
      return;
    case 'save-song':
      await saveSongFromModal();
      return;
    case 'delete-song': {
      const song = songById(id);
      if (!song) return;
      confirmDelete({
        title: 'Delete song?',
        message: `“${song.title}” will be removed from your library. Services that already include it keep their copy.`,
        confirmLabel: 'Delete song',
        onConfirm: async () => {
          await deleteItem('songs', id);
          toast('Song deleted.');
        }
      });
      return;
    }
    case 'present-song':
      presentSong(id);
      return;
    case 'add-song-to-service': {
      const song = songById(id);
      if (song) openServicePicker(itemFromSong(song));
      return;
    }
    case 'upload-song-theme':
      document.getElementById('song-theme-upload')?.click();
      return;
    case 'create-custom-theme':
      if (ui.draft) {
        syncSongDraftFromDom();
        ui.songDraftBackup = JSON.parse(JSON.stringify(ui.draft));
        const baseTheme = themeById(ui.draft.themeId);
        openThemeEditor({
          ...JSON.parse(JSON.stringify(baseTheme)),
          id: null,
          name: `${ui.draft.title ? ui.draft.title.trim() + ' Theme' : 'Custom Song Theme'}`
        });
      }
      return;
    case 'cancel-theme-designer':
      if (ui.songDraftBackup) {
        ui.draft = ui.songDraftBackup;
        ui.songDraftBackup = null;
        renderSongModal();
      } else {
        closeModal();
      }
      return;
    case 'add-slide':
      if (ui.draft) {
        syncSongDraftFromDom();
        ui.draft.slides.push({ label: defaultSlideLabel(ui.draft.slides), text: '' });
        renderSongModal();
      }
      return;
    case 'remove-slide':
      if (ui.draft) {
        syncSongDraftFromDom();
        ui.draft.slides.splice(Number(ds.index), 1);
        if (!ui.draft.slides.length) ui.draft.slides.push({ label: 'Verse 1', text: '' });
        renderSongModal();
      }
      return;
    case 'move-slide': {
      if (ui.draft) {
        syncSongDraftFromDom();
        const slides = ui.draft.slides;
        const i = Number(ds.index);
        const j = i + Number(ds.dir);
        if (i >= 0 && j >= 0 && j < slides.length) {
          [slides[i], slides[j]] = [slides[j], slides[i]];
          renderSongModal();
        }
      }
      return;
    }

    case 'lookup-popular':
      ui.scripture.reference = ds.ref;
      lookupScripture(ds.ref, ui.scripture.translation);
      return;
    case 'download-offline-bible':
      if (ui.scripture.bibleDownloading) return;
      ui.scripture.bibleDownloading = true;
      ui.scripture.bibleProgress = 0;
      renderView();
      try {
        await downloadOfflineBible((pct) => {
          ui.scripture.bibleProgress = pct;
          const btnSpan = $('[data-act="download-offline-bible"] span');
          if (btnSpan) btnSpan.textContent = `Downloading (${pct}%)…`;
        });
        toast('Full KJV Bible downloaded for offline use!');
      } catch (err) {
        toast(err.message || 'Offline Bible download failed.', 'error');
      } finally {
        ui.scripture.bibleDownloading = false;
        ui.scripture.bibleProgress = 0;
        renderView();
      }
      return;
    case 'present-lookup':
      presentLookup();
      return;
    case 'select-lookup-verse': {
      const idx = Number(ds.index) || 0;
      presentLookup(idx);
      return;
    }
    case 'save-lookup':
      await saveLookup();
      return;
    case 'add-lookup-to-service': {
      const s = ui.scripture;
      if (!s.slides?.length) return;
      openServicePicker({
        id: uid(),
        type: 'scripture',
        title: s.result?.reference || 'Scripture',
        subtitle: s.result?.translation || 'KJV',
        themeId: state.prefs.defaultThemeId,
        slides: JSON.parse(JSON.stringify(s.slides))
      });
      return;
    }
    case 'new-verse':
      openManualVerse();
      return;
    case 'save-manual-verse':
      await saveManualVerse();
      return;
    case 'present-verse':
      presentVerse(id);
      return;
    case 'add-verse-to-service': {
      const verse = state.verses.find((v) => v.id === id);
      if (verse) openServicePicker(itemFromVerse(verse));
      return;
    }
    case 'delete-verse': {
      const verse = state.verses.find((v) => v.id === id);
      if (!verse) return;
      confirmDelete({
        title: 'Remove passage?',
        message: `“${verse.reference}” will be removed from your saved passages.`,
        confirmLabel: 'Remove',
        onConfirm: async () => {
          await deleteItem('verses', id);
          renderView();
          toast('Passage removed.');
        }
      });
      return;
    }

    case 'upload-mp3':
      document.getElementById('mp3-upload')?.click();
      return;
    case 'play-mp3':
      await playAudioTrack(id);
      return;
    case 'mp3-toggle':
      if (player.currentId) await playAudioTrack(player.currentId);
      else if ((state.audio || []).length) await playAudioTrack(state.audio[0].id);
      return;
    case 'mp3-prev':
      stepAudioTrack(-1);
      return;
    case 'mp3-next':
      stepAudioTrack(1);
      return;
    case 'mp3-stop':
      stopAudioPlayer();
      return;
    case 'mp3-loop':
      player.loop = !player.loop;
      speakerAudio.loop = player.loop;
      if (ui.view === 'mp3') renderView();
      return;
    case 'mp3-mute':
      player.muted = !player.muted;
      speakerAudio.muted = player.muted;
      if (ui.view === 'mp3') renderView();
      return;
    case 'rename-mp3':
      openRenameMp3Modal(id);
      return;
    case 'delete-mp3': {
      const track = (state.audio || []).find((x) => x.id === id);
      if (!track) return;
      confirmDelete({
        title: 'Delete MP3 track?',
        message: `“${track.name}” will be removed from your MP3 library and local audio storage.`,
        confirmLabel: 'Delete MP3',
        onConfirm: async () => {
          if (player.currentId === id) {
            stopAudioPlayer();
            player.currentId = null;
          }
          if (track.audioId) await deleteAudio(track.audioId);
          if (track.audioId && track.chunkCount > 0) await cloudDeleteAudioChunks(track.audioId, track.chunkCount);
          await deleteItem('audio', id);
          toast('MP3 deleted.');
        }
      });
      return;
    }

    case 'upload-media':
      document.getElementById('media-upload')?.click();
      return;
    case 'present-media':
      presentMedia(id);
      return;
    case 'delete-media': {
      const m = state.media.find((x) => x.id === id);
      if (!m) return;
      const video = isVideoMedia(m);
      confirmDelete({
        title: video ? 'Delete video?' : 'Delete image?',
        message: video
          ? `“${m.name}” will be removed from your media library and from this browser's local video storage.`
          : `“${m.name}” will be removed from your media library.`,
        confirmLabel: video ? 'Delete video' : 'Delete image',
        onConfirm: async () => {
          if (video && m.videoId) {
            await deleteVideo(m.videoId);
            if (m.chunkCount > 0) await cloudDeleteVideoChunks(m.videoId, m.chunkCount);
          }
          await deleteItem('media', id);
          toast(video ? 'Video deleted.' : 'Image deleted.');
        }
      });
      return;
    }

    case 'upload-theme-bg': {
      const fileInput = document.getElementById('theme-bg-upload');
      if (!fileInput) return;
      const bgType = el.dataset.bgType || el.closest('[data-bg-type]')?.dataset.bgType;
      if (bgType === 'video') {
        fileInput.accept = 'video/mp4';
      } else if (bgType === 'image') {
        fileInput.accept = 'image/*';
      } else {
        fileInput.accept = 'image/*,video/mp4';
      }
      fileInput.click();
      return;
    }

    case 'new-theme':
      openThemeEditor();
      return;
    case 'edit-theme':
      openThemeEditor(themeById(id));
      return;
    case 'duplicate-theme': {
      const theme = themeById(id);
      const copy = { ...JSON.parse(JSON.stringify(theme)), id: uid(), name: `${theme.name} Copy` };
      await saveItem('themes', copy);
      toast('Theme duplicated.');
      return;
    }
    case 'set-default-theme':
      await savePrefs({ defaultThemeId: id });
      toast('Default theme updated.');
      return;
    case 'delete-theme': {
      if (state.themes.length <= 1) return toast('Keep at least one theme.', 'info');
      const theme = themeById(id);
      confirmDelete({
        title: 'Delete theme?',
        message: `“${theme.name}” will be removed. Songs using it fall back to your default theme.`,
        confirmLabel: 'Delete theme',
        onConfirm: async () => {
          await deleteItem('themes', id);
          if (state.prefs.defaultThemeId === id) {
            await savePrefs({ defaultThemeId: state.themes[0]?.id || DEFAULT_THEME.id });
          }
          toast('Theme deleted.');
        }
      });
      return;
    }
    case 'save-theme':
      await saveTheme();
      return;

    case 'new-service':
      openNewService();
      return;
    case 'save-service':
      await saveNewService();
      return;
    case 'open-service':
      ui.view = 'service-detail';
      ui.serviceId = id;
      renderAll();
      return;
    case 'back-services':
      ui.view = 'services';
      ui.serviceId = null;
      renderAll();
      return;
    case 'present-service':
      presentService(id);
      return;
    case 'add-service-item':
      if (!ui.serviceId) return;
      openContentPicker();
      return;
    case 'delete-service': {
      const service = serviceById(id);
      if (!service) return;
      confirmDelete({
        title: 'Delete service?',
        message: `“${service.name}” and its order of service will be removed. Your songs and media stay in the library.`,
        confirmLabel: 'Delete service',
        onConfirm: async () => {
          await deleteItem('services', id);
          if (ui.serviceId === id) {
            ui.view = 'services';
            ui.serviceId = null;
          }
          renderAll();
          toast('Service deleted.');
        }
      });
      return;
    }
    case 'present-item':
      presentServiceItem(ds.service, ds.item);
      return;
    case 'move-item': {
      const dir = Number(ds.dir);
      await updateServiceItems(ds.service, (items) => {
        const i = items.findIndex((x) => x.id === ds.item);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= items.length) return items;
        [items[i], items[j]] = [items[j], items[i]];
        return items;
      });
      return;
    }
    case 'remove-item':
      await updateServiceItems(ds.service, (items) => items.filter((x) => x.id !== ds.item));
      toast('Removed from service.');
      return;
    case 'add-picked':
      await addPicked(ds.kind, ds.id);
      return;
    case 'pick-service': {
      const service = serviceById(id);
      if (!service || !ui.pendingAdd) return;
      await saveItem('services', { ...service, items: [...(service.items || []), { ...ui.pendingAdd, id: uid() }] });
      closeModal();
      toast(`Added to “${service.name}”.`);
      return;
    }
    case 'create-service-with-item':
      await createServiceWithItem();
      return;

    case 'open-output':
      if (!openOutputWindow()) toast('Pop-up blocked — allow pop-ups for this page.', 'error');
      return;
    case 'fullscreen-output':
      fullscreenOutput();
      return;
    case 'next-slide':
      if (isActive()) { nextSlide(); }
      else { cloudSendRemoteCommand('next'); }
      return;
    case 'prev-slide':
      if (isActive()) { prevSlide(); }
      else { cloudSendRemoteCommand('prev'); }
      return;
    case 'toggle-black':
      if (isActive()) { toggleBlack(); }
      else { cloudSendRemoteCommand('toggle-black'); }
      return;
    case 'toggle-clear':
      if (isPlayingMp4Media()) return;
      if (isActive()) { toggleClear(); }
      else { cloudSendRemoteCommand('toggle-clear'); }
      return;
    case 'stop-live':
      stopLive();
      toast('Live output stopped.', 'info');
      return;
    case 'jump-slide':
      goTo(Number(ds.index));
      return;
    case 'present-queue':
      if (isActive()) {
        fullscreenOutput();
      } else if (state.services.length) {
        presentService(state.services[0].id);
      } else if (state.songs.length) {
        presentSong(state.songs[0].id);
      } else {
        toast('Add a song or service to go live.', 'info');
      }
      return;

    case 'copy-rules':
      try {
        await navigator.clipboard.writeText(FIRESTORE_RULES);
        toast('Firestore rules copied.');
      } catch {
        toast('Copy failed — select the rules manually.', 'error');
      }
      return;
    case 'open-remote':
      window.open('./remote.html', 'presenter-pro-remote', 'popup=yes,width=440,height=760');
      return;
    case 'copy-remote-url': {
      const url = new URL('./remote.html', window.location.href).href;
      try {
        await navigator.clipboard.writeText(url);
        toast('Remote link copied to clipboard.');
      } catch {
        toast(url, 'info');
      }
      return;
    }
    case 'open-stream':
      window.open('./stream.html', 'presenter-pro-stream', 'popup=yes,width=1280,height=720');
      return;
    case 'copy-stream-url': {
      const url = new URL('./stream.html', window.location.href).href;
      try {
        await navigator.clipboard.writeText(url);
        toast('Stream overlay URL copied for OBS Browser Source.');
      } catch {
        toast(url, 'info');
      }
      return;
    }
    case 'open-stage':
      if (!openStageWindow()) toast('Pop-up blocked — allow pop-ups for stage display.', 'error');
      return;
    case 'toggle-lower-third':
      toggleLowerThird();
      toast(live.lowerThird ? 'Lower-third broadcast mode ON' : 'Lower-third broadcast mode OFF');
      renderPreviewPanel();
      return;
    case 'toggle-text-panel':
      ui.textPanelOpen = !ui.textPanelOpen;
      renderLiveTextPanel();
      return;
    case 'text-scale-step': {
      const delta = Number(ds.delta) || 0;
      const cur = Number(state.prefs.outputTextScale) || 1;
      const next = Math.max(0.5, Math.min(1.8, Math.round((cur + delta) * 20) / 20));
      await savePrefs({ outputTextScale: next });
      if (isActive()) syncLive();
      renderPreviewPanel();
      return;
    }
    case 'set-output-pref': {
      const key = ds.prefKey;
      const val = ds.prefVal ?? '';
      if (!key) return;
      await savePrefs({ [key]: val });
      if (isActive()) syncLive();
      renderPreviewPanel();
      if (ui.view === 'output' || ui.view === 'settings') renderView();
      return;
    }
    case 'reset-output-text':
      await savePrefs({
        outputTextScale: DEFAULT_PREFS.outputTextScale,
        outputTextAlign: DEFAULT_PREFS.outputTextAlign,
        outputTextPosition: DEFAULT_PREFS.outputTextPosition,
        outputLineHeight: DEFAULT_PREFS.outputLineHeight,
        outputMaxWidth: DEFAULT_PREFS.outputMaxWidth,
        outputTextOffsetY: DEFAULT_PREFS.outputTextOffsetY,
        outputFont: DEFAULT_PREFS.outputFont,
        scriptureLabelSize: DEFAULT_PREFS.scriptureLabelSize
      });
      setThemeOverride(null);
      toast('Output text reset to theme defaults.');
      renderPreviewPanel();
      if (ui.view === 'output' || ui.view === 'settings') renderView();
      return;
    case 'quick-edit-slide':
      openQuickEditSlideModal();
      return;
    case 'toggle-auto-advance': {
      if (!isActive()) return toast('Present a song, passage, or service first.', 'info');
      const on = toggleAutoAdvance();
      toast(on ? `Auto-loop ON (every ${live.autoAdvance.intervalSec}s)` : 'Auto-loop OFF', 'info');
      renderPreviewPanel();
      return;
    }
    case 'add-custom-slide':
      openCustomSlideModal();
      return;
    case 'open-alert-modal':
      openAlertModal();
      return;
    case 'open-timer-modal':
      openTimerModal();
      return;
    case 'open-metro-modal':
      openMetronomeModal();
      return;
    case 'open-palette':
      openCommandPalette();
      return;
    case 'smart-import-song':
      openSmartImportModal();
      return;
    case 'export-library':
      exportLibraryJson(state);
      toast('Library backup downloaded.');
      return;
    case 'trigger-import-library':
      $('#import-backup-file')?.click();
      return;
    case 'print-service-runsheet': {
      const svc = serviceById(ds.id || ui.serviceId) || state.services[0];
      if (!svc) return toast('No service selected.', 'info');
      printServiceRunSheet(svc, state);
      return;
    }
    case 'shortcuts-help':
      openShortcutsHelpModal();
      return;
    case 'reconnect-firebase':
      location.reload();
      return;
    case 'reset-data':
      confirmDelete({
        title: 'Reset local data?',
        message: 'This clears this browser’s local cache, preferences and live state, then reloads the seeded starter content. Your cloud library is not deleted.',
        confirmLabel: 'Reset local data',
        onConfirm: async () => {
          resetLocalData();
          location.reload();
        }
      });
      return;
    default:
      return;
  }
}

function defaultSlideLabel(slides) {
  const verses = slides.filter((s) => /^verse/i.test(s.label || '')).length;
  return `Verse ${Math.min(verses + 1, 9)}`;
}

function syncSongDraftFromDom() {
  const modal = $('#modal-root');
  if (!modal || !ui.draft) return;
  modal.querySelectorAll('[data-song-field]').forEach((input) => {
    ui.draft[input.dataset.songField] = input.value;
  });
  modal.querySelectorAll('[data-slide-field]').forEach((input) => {
    const i = Number(input.dataset.slideIndex);
    if (ui.draft.slides[i]) ui.draft.slides[i][input.dataset.slideField] = input.value;
  });
}

function syncThemeDraftFromDom() {
  const modal = $('#modal-root');
  if (!modal || !ui.draft) return;
  modal.querySelectorAll('[data-theme-field]').forEach((input) => {
    setThemeField(input.dataset.themeField, input.type === 'checkbox' ? input.checked : input.value, input);
  });
}

function openLogoutModal() {
  const email = state.cloud.email || 'your account';
  openModal({
    title: 'Log out of Presenter Pro?',
    size: 'max-w-md',
    body: `
      <div class="flex gap-3.5 items-start">
        <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-gold-500/20 bg-gold-500/10 text-gold-300">
          ${icon('log-out', 'h-5 w-5')}
        </span>
        <div class="text-[12px] leading-relaxed text-slate-300">
          <p>You are signed in as <span class="font-medium text-white">${esc(email)}</span>.</p>
          <p class="mt-1 text-[11px] text-slate-500">Your songs, services, themes and media stay safely synced to your account. You can sign back in anytime from this or any other device.</p>
        </div>
      </div>`,
    footer: `
      <button type="button" class="btn-ghost" data-act="close-modal">Cancel</button>
      <button type="button" class="btn-gold !bg-red-500/80 hover:!bg-red-500 !text-white !border-red-400/30" data-act="confirm-logout">
        ${icon('log-out', 'h-3.5 w-3.5')} Log out
      </button>`
  });
}

function showLogoutLoadingModal() {
  const root = $('#modal-root');
  if (!root) return;
  root.innerHTML = `
    <div class="modal-backdrop pointer-events-auto" data-backdrop>
      <div class="panel relative w-full max-w-sm p-7 text-center m-auto shadow-panel animate-fadeUp">
        <div class="mx-auto grid h-12 w-12 place-items-center rounded-full border border-gold-500/20 bg-gold-500/10 text-gold-300">
          ${icon('loader-2', 'h-6 w-6 animate-spin')}
        </div>
        <h2 class="mt-4 font-display text-xl text-slate-50">Logging out…</h2>
        <p class="mt-1.5 text-[11px] text-slate-400">Saving session and clearing presentation workspace</p>
      </div>
    </div>`;
  document.body.style.overflow = 'hidden';
  refreshIcons();
}

function confirmDelete({ title, message, confirmLabel, onConfirm }) {
  openModal({
    title,
    size: 'max-w-md',
    body: `
      <div class="flex gap-3">
        <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-red-400/20 bg-red-400/5 text-red-300">${icon('trash-2', 'h-4 w-4')}</span>
        <p class="pt-1 text-[12px] leading-relaxed text-slate-400">${esc(message)}</p>
      </div>`,
    footer: `
      <button type="button" class="btn-ghost" data-act="close-modal">Cancel</button>
      <button type="button" class="btn-danger" data-act="confirm-delete">${esc(confirmLabel)}</button>`
  });
  ui.confirmAction = onConfirm;
}

/* ------------------------------------------------------------
   Mobile nav
   ------------------------------------------------------------ */
function openMobileNav() {
  closeMobileNav();
  const items = [
    ['songs', 'music-4', 'Songs'],
    ['scripture', 'book-open', 'Scripture'],
    ['media', 'images', 'Media'],
    ['mp3', 'headphones', 'MP3'],
    ['themes', 'palette', 'Themes'],
    ['services', 'list-checks', 'Services'],
    ['output', 'monitor-play', 'Output'],
    ['settings', 'settings-2', 'Settings']
  ];
  const signedIn = state.cloud.enabled && !!state.cloud.uid;
  const nav = document.createElement('div');
  nav.id = 'mobile-nav';
  nav.className = 'is-open';
  nav.innerHTML = `
    <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" data-act="close-mobile-nav"></div>
    <div class="panel-card flex flex-col">
      <div class="flex items-center justify-between px-2 py-1">
        <p class="font-display text-lg text-gold-100">Presenter Pro</p>
        <button class="btn-icon !h-8 !w-8" data-act="close-mobile-nav">${icon('x')}</button>
      </div>
      <div class="mt-3 space-y-1 flex-1 overflow-y-auto">
        ${items
          .map(
            ([view, iconName, label]) =>
              `<button class="nav-item ${ui.view === view ? 'is-active' : ''}" data-nav="${view}">${icon(iconName)}<span>${label}</span></button>`
          )
          .join('')}
      </div>
      ${signedIn ? `
        <div class="pt-3 mt-3 border-t border-white/5">
          <button type="button" class="btn-outline w-full !justify-center !py-2 !text-xs text-slate-300 hover:!border-red-400/40 hover:!text-red-300" data-act="logout">
            ${icon('log-out')} <span>Log out</span>
          </button>
        </div>` : ''}
    </div>`;
  document.body.appendChild(nav);
  refreshIcons();
}

function closeMobileNav() {
  document.getElementById('mobile-nav')?.remove();
}

let slideDragIndex = null;
let slideDrag = null;

function clearSlideDragState() {
  document.querySelectorAll('[data-slide-row]').forEach((row) => {
    row.classList.remove('is-dragging', 'is-drop-before', 'is-drop-after');
  });
  document.body.classList.remove('is-slide-dragging');
  slideDragIndex = null;
  slideDrag = null;
}

function slideRowAtPoint(x, y) {
  return [...document.querySelectorAll('[data-slide-row]')].find((row) => {
    const rect = row.getBoundingClientRect();
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  }) || null;
}

function finishSlideDrag(commit) {
  const drag = slideDrag;
  if (!drag) return;
  const { active, index: from, target, before, pointerId, row } = drag;
  if (row.hasPointerCapture?.(pointerId)) {
    try { row.releasePointerCapture(pointerId); } catch { /* pointer already gone */ }
  }
  clearSlideDragState();
  if (!commit || !active || target == null || !ui.draft) return;
  syncSongDraftFromDom();
  let insert = target + (before ? 0 : 1);
  if (from < insert) insert -= 1;
  const slides = ui.draft.slides;
  if (!slides || insert === from) return;
  const [moved] = slides.splice(from, 1);
  slides.splice(insert, 0, moved);
  renderSongModal();
}

function openQuickEditSlideModal() {
  const slides = flatten();
  const current = slides[live.index];
  if (!current) return toast('No slide is currently live.', 'info');
  const isLibrarySong = current.itemType === 'song' && current.itemIndex != null && live.deck?.items?.[current.itemIndex]?.refId;

  openModal({
    title: 'Quick Edit Live Slide',
    subtitle: 'Fix typos or update text on the projector immediately without restarting the deck.',
    size: 'max-w-lg',
    body: `
      <div class="space-y-3">
        <div>
          <label class="field-label">Section Label</label>
          <input id="quick-slide-label" class="input" value="${escAttr(current.label || '')}" placeholder="Verse 1, Chorus, Point 1…" />
        </div>
        <div>
          <label class="field-label">Slide Text</label>
          <textarea id="quick-slide-text" rows="5" class="textarea font-sans" placeholder="Slide text…">${esc(current.text || '')}</textarea>
        </div>
      </div>`,
    footer: `
      <button type="button" class="btn-ghost" data-act="close-modal">Cancel</button>
      ${isLibrarySong ? `<button type="button" class="btn-outline" id="btn-quick-edit-save-song">${icon('save')} Apply &amp; Save to Song</button>` : ''}
      <button type="button" class="btn-gold" id="btn-quick-edit-apply">${icon('check')} Apply Live</button>`
  });

  const modal = $('#modal-root');
  const apply = async (saveToSong = false) => {
    const label = $('#quick-slide-label', modal)?.value ?? '';
    const text = $('#quick-slide-text', modal)?.value ?? '';
    const updated = updateCurrentSlide({ label, text });
    if (saveToSong && updated?.item?.refId) {
      const song = songById(updated.item.refId);
      if (song && Array.isArray(song.slides) && song.slides[updated.slideIndex]) {
        const nextSlides = JSON.parse(JSON.stringify(song.slides));
        nextSlides[updated.slideIndex] = { ...nextSlides[updated.slideIndex], label, text };
        await saveItem('songs', { ...song, slides: nextSlides });
      }
    }
    closeModal();
    toast(saveToSong ? 'Slide updated live & saved to song.' : 'Live slide updated.');
  };

  $('#btn-quick-edit-apply', modal)?.addEventListener('click', () => apply(false));
  $('#btn-quick-edit-save-song', modal)?.addEventListener('click', () => apply(true));
}

function openCustomSlideModal() {
  const service = serviceById(ui.serviceId);
  if (!service) return;
  openModal({
    title: 'Add Custom Slide / Sermon Point',
    subtitle: `Adds an announcement, welcome slide, or sermon outline directly to “${service.name}”.`,
    size: 'max-w-lg',
    body: `
      <div class="space-y-3">
        <div>
          <label class="field-label">Item Title</label>
          <input id="custom-slide-title" class="input" placeholder="Sunday Announcements / Sermon Notes" />
        </div>
        <div>
          <label class="field-label">Slide Label</label>
          <input id="custom-slide-label" class="input" value="Announcement" placeholder="Point 1, Welcome, Offering…" />
        </div>
        <div>
          <label class="field-label">Slide Content (separate multiple slides with a blank line)</label>
          <textarea id="custom-slide-text" rows="6" class="textarea" placeholder="Welcome to Sunday Worship!&#10;&#10;Point 1: Faith Comes by Hearing (Romans 10:17)"></textarea>
        </div>
      </div>`,
    footer: `
      <button type="button" class="btn-ghost" data-act="close-modal">Cancel</button>
      <button type="button" class="btn-gold" id="btn-save-custom-slide">${icon('plus')} Add to Service</button>`
  });

  const modal = $('#modal-root');
  $('#btn-save-custom-slide', modal)?.addEventListener('click', async () => {
    const title = ($('#custom-slide-title', modal)?.value || '').trim() || 'Custom Slide';
    const label = ($('#custom-slide-label', modal)?.value || '').trim();
    const rawText = ($('#custom-slide-text', modal)?.value || '').trim();
    if (!rawText) return toast('Enter text for the slide.', 'error');
    const blocks = rawText.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
    const slides = blocks.map((text, idx) => ({
      label: blocks.length > 1 ? `${label || title} (${idx + 1})` : label || title,
      text
    }));
    const item = {
      id: uid(),
      type: 'custom',
      title,
      subtitle: `${slides.length} custom slide${slides.length === 1 ? '' : 's'}`,
      themeId: state.prefs.defaultThemeId,
      slides
    };
    await saveItem('services', { ...service, items: [...(service.items || []), item] });
    closeModal();
    toast(`Added “${title}” to service.`);
  });
}

function openRenameMp3Modal(id) {
  const track = (state.audio || []).find((x) => x.id === id);
  if (!track) return;
  openModal({
    title: 'Rename MP3 track',
    size: 'max-w-md',
    body: `
      <form id="rename-mp3-form" class="space-y-3">
        <div>
          <label class="field-label" for="rename-mp3-input">Track name</label>
          <input id="rename-mp3-input" class="input" value="${escAttr(track.name || '')}" placeholder="Enter track name" required />
        </div>
      </form>`,
    footer: `
      <button type="button" class="btn-ghost" data-act="close-modal">Cancel</button>
      <button type="submit" form="rename-mp3-form" class="btn-gold">${icon('check')} Save name</button>`
  });
  const modal = $('#modal-root');
  const form = $('#rename-mp3-form', modal);
  const input = $('#rename-mp3-input', modal);
  setTimeout(() => input?.select(), 65);
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nextName = (input?.value || '').trim();
    if (!nextName) return toast('Enter a track name.', 'error');
    await saveItem('audio', { ...track, name: nextName });
    closeModal();
    toast('Track renamed.');
  });
}

/* ------------------------------------------------------------
   Pro Live Features & Modals
   ------------------------------------------------------------ */

function openAlertModal() {
  const activeAlert = live.alert;
  const presets = [
    'Child #101 to Nursery',
    'Child #204 to Nursery',
    'Child #315 to Nursery',
    'Vehicle headlights left on in parking lot',
    'Youth meet in Room 201',
    'Pastor: 2 minutes remaining',
    'Band: Repeat Chorus'
  ];

  openModal({
    title: 'Congregation & Stage Alerts',
    subtitle: 'Broadcast a nursery call, announcement banner, or private stage prompt.',
    size: 'max-w-xl',
    body: `
      ${activeAlert && activeAlert.active ? `
        <div class="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 flex items-center justify-between gap-3">
          <div>
            <span class="micro-label !text-amber-400">Active Alert on ${(activeAlert.target || 'all').toUpperCase()}</span>
            <p class="mt-1 text-sm font-semibold text-slate-100">“${esc(activeAlert.text)}”</p>
          </div>
          <button type="button" class="btn-outline !py-1 !text-xs hover:!border-red-400 hover:!text-red-300" id="btn-clear-active-alert">${icon('x')} Dismiss Alert</button>
        </div>
      ` : ''}

      <div class="space-y-4">
        <div>
          <label class="field-label">Alert Message / Nursery Call Number</label>
          <input id="alert-input-text" class="input !text-sm" placeholder="e.g. Child #204 or Vehicle ABC-1234 lights on" value="${activeAlert?.text || ''}" />
        </div>

        <div>
          <label class="field-label">Quick Presets</label>
          <div class="flex flex-wrap gap-1.5">
            ${presets.map((p) => `<button type="button" class="px-2.5 py-1 rounded-lg border border-white/5 bg-white/[0.03] hover:border-gold-500/40 hover:bg-gold-500/10 text-[11px] text-slate-300 transition" data-alert-preset="${escAttr(p)}">${esc(p)}</button>`).join('')}
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="field-label">Display Target</label>
            <select id="alert-target-select" class="select">
              <option value="all">All Screens (Projector &amp; Stage)</option>
              <option value="output">Projector Screen Only (Congregation)</option>
              <option value="stage">Stage Display Only (Private to Speaker)</option>
            </select>
          </div>
          <div>
            <label class="field-label">Auto-Dismiss Timer</label>
            <select id="alert-duration-select" class="select">
              <option value="15">15 seconds</option>
              <option value="30" selected>30 seconds</option>
              <option value="60">1 minute</option>
              <option value="0">Until manually cleared</option>
            </select>
          </div>
        </div>
      </div>
    `,
    footer: `
      <button type="button" class="btn-ghost" data-act="close-modal">Cancel</button>
      ${activeAlert?.active ? `<button type="button" class="btn-outline" id="btn-dismiss-alert">${icon('eraser')} Clear Alert</button>` : ''}
      <button type="button" class="btn-gold" id="btn-send-alert">${icon('send')} Send Live Alert</button>
    `
  });

  const modal = $('#modal-root');
  if (!modal) return;

  modal.querySelectorAll('[data-alert-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = $('#alert-input-text', modal);
      if (input) input.value = btn.dataset.alertPreset;
    });
  });

  $('#btn-clear-active-alert', modal)?.addEventListener('click', () => {
    clearAlert();
    closeModal();
    toast('Alert cleared.');
  });
  $('#btn-dismiss-alert', modal)?.addEventListener('click', () => {
    clearAlert();
    closeModal();
    toast('Alert cleared.');
  });

  $('#btn-send-alert', modal)?.addEventListener('click', () => {
    const text = $('#alert-input-text', modal)?.value;
    if (!text || !text.trim()) return toast('Please enter an alert message.', 'info');
    const target = $('#alert-target-select', modal)?.value || 'all';
    const autoDismissSec = Number($('#alert-duration-select', modal)?.value || 30);
    setAlert({ text, target, autoDismissSec });
    closeModal();
    toast(`Alert broadcast to ${target}.`);
  });
}

function openTimerModal() {
  const t = live.timer;
  const isRunning = t.running;
  const presets = [
    { label: '5 Min Pre-Service Countdown', sec: 300, mode: 'countdown' },
    { label: '10 Min Pre-Roll Countdown', sec: 600, mode: 'countdown' },
    { label: '15 Min Message Countdown', sec: 900, mode: 'countdown' },
    { label: '30 Min Sermon Timer', sec: 1800, mode: 'countdown' },
    { label: '45 Min Service Timer', sec: 2700, mode: 'countdown' },
    { label: 'Elapsed Service Stopwatch', sec: 0, mode: 'elapsed' }
  ];

  const formatMinSec = (sec) => {
    const isNeg = sec < 0;
    const abs = Math.abs(sec);
    const m = Math.floor(abs / 60);
    const s = abs % 60;
    return `${isNeg ? '-' : ''}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  openModal({
    title: 'Service & Speaker Timers',
    subtitle: 'Controls the live countdown displayed on Stage Monitors and Confidence Displays.',
    size: 'max-w-xl',
    body: `
      <div class="space-y-4">
        <!-- Live Timer Display Card -->
        <div class="rounded-xl border border-white/10 bg-black/60 p-5 text-center shadow-panel">
          <p class="micro-label">${esc(t.label || 'Timer')}</p>
          <div id="modal-timer-digits" class="mt-2 font-mono text-4xl md:text-5xl font-black ${isRunning ? (t.remainingSec < 0 ? 'text-red-400' : 'text-emerald-400') : 'text-slate-400'} tracking-tight">
            ${formatMinSec(t.remainingSec || 0)}
          </div>
          <div class="mt-4 flex items-center justify-center gap-2">
            ${isRunning
              ? `<button type="button" class="btn-outline !py-1.5" id="btn-timer-pause">${icon('pause')} Pause</button>`
              : `<button type="button" class="btn-gold !py-1.5" id="btn-timer-resume">${icon('play')} ${t.mode === 'none' ? 'Start' : 'Resume'}</button>`
            }
            <button type="button" class="btn-outline !py-1.5" id="btn-timer-reset" title="Reset to start">${icon('rotate-ccw')} Reset</button>
            <button type="button" class="btn-outline !py-1.5" id="btn-timer-add-min" title="Add 1 minute">+1 min</button>
            <button type="button" class="btn-outline !py-1.5 hover:!border-red-400 hover:!text-red-300" id="btn-timer-stop" title="Stop & clear">${icon('square')} Stop</button>
          </div>
        </div>

        <div>
          <label class="field-label">Quick Presets</label>
          <div class="grid grid-cols-2 gap-2">
            ${presets.map((p) => `
              <button type="button" class="flex flex-col text-left p-2.5 rounded-xl border border-white/5 bg-white/[0.02] hover:border-gold-500/40 hover:bg-gold-500/10 transition" data-timer-preset-sec="${p.sec}" data-timer-preset-mode="${p.mode}" data-timer-preset-label="${escAttr(p.label)}">
                <span class="text-xs font-medium text-slate-200">${esc(p.label)}</span>
                <span class="text-[10px] text-slate-500">${p.mode === 'elapsed' ? 'Count upwards' : `${Math.round(p.sec / 60)} minutes`}</span>
              </button>
            `).join('')}
          </div>
        </div>

        <div class="rounded-xl border border-white/5 bg-white/[0.02] p-3 space-y-2">
          <label class="field-label">Custom Countdown (Minutes)</label>
          <div class="flex items-center gap-2">
            <input id="custom-timer-mins" type="number" min="1" max="180" value="20" class="input w-24 text-center font-mono !text-sm" />
            <input id="custom-timer-label" type="text" placeholder="Timer label (e.g. Sermon, Worship)" value="Speaker Countdown" class="input flex-1 !text-sm" />
            <button type="button" class="btn-gold" id="btn-start-custom-timer">${icon('play')} Start</button>
          </div>
        </div>
      </div>
    `,
    footer: `
      <button type="button" class="btn-ghost" data-act="close-modal">Close</button>
    `
  });

  const modal = $('#modal-root');
  if (!modal) return;

  const interval = setInterval(() => {
    if (!document.contains(modal)) {
      clearInterval(interval);
      return;
    }
    const digits = $('#modal-timer-digits', modal);
    if (digits) {
      digits.textContent = formatMinSec(live.timer.remainingSec || 0);
      digits.className = `mt-2 font-mono text-4xl md:text-5xl font-black ${live.timer.running ? (live.timer.remainingSec < 0 ? 'text-red-400' : 'text-emerald-400') : 'text-slate-400'} tracking-tight`;
    }
  }, 1000);

  modal.querySelectorAll('[data-timer-preset-sec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sec = Number(btn.dataset.timerPresetSec);
      const mode = btn.dataset.timerPresetMode;
      const label = btn.dataset.timerPresetLabel;
      startTimer({ durationSec: sec, label, mode });
      toast(`Started ${label}.`);
      openTimerModal();
    });
  });

  $('#btn-timer-pause', modal)?.addEventListener('click', () => {
    pauseTimer();
    openTimerModal();
  });
  $('#btn-timer-resume', modal)?.addEventListener('click', () => {
    resumeTimer();
    openTimerModal();
  });
  $('#btn-timer-reset', modal)?.addEventListener('click', () => {
    resetTimer();
    openTimerModal();
  });
  $('#btn-timer-add-min', modal)?.addEventListener('click', () => {
    adjustTimer(60);
    openTimerModal();
  });
  $('#btn-timer-stop', modal)?.addEventListener('click', () => {
    stopTimer();
    openTimerModal();
  });
  $('#btn-start-custom-timer', modal)?.addEventListener('click', () => {
    const mins = Math.max(1, Number($('#custom-timer-mins', modal)?.value || 5));
    const label = $('#custom-timer-label', modal)?.value || 'Countdown';
    startTimer({ durationSec: mins * 60, label, mode: 'countdown' });
    toast(`Started ${mins} min countdown.`);
    openTimerModal();
  });
}

function openMetronomeModal() {
  const bpm = metronome.bpm;
  const isPlaying = metronome.isPlaying;

  const tempoName = (b) => {
    if (b < 60) return 'Largo (Broad)';
    if (b < 76) return 'Adagio (Slow)';
    if (b < 108) return 'Andante (Walking)';
    if (b < 120) return 'Moderato (Moderate)';
    if (b < 156) return 'Allegro (Fast)';
    if (b < 176) return 'Vivace (Lively)';
    return 'Presto (Very Fast)';
  };

  openModal({
    title: 'Worship Metronome & Tap Tempo',
    subtitle: 'Set worship band tempo, rehearse song BPM, and lock the rhythm before going live.',
    size: 'max-w-md',
    body: `
      <div class="space-y-5 text-center">
        <!-- Visual BPM Display -->
        <div class="rounded-xl border border-white/10 bg-black/60 p-5 shadow-panel">
          <p id="metro-tempo-desc" class="micro-label !text-gold-400 font-semibold">${tempoName(bpm)}</p>
          <div class="mt-2 flex items-baseline justify-center gap-2">
            <span id="metro-bpm-val" class="font-mono text-5xl font-black text-slate-100">${bpm}</span>
            <span class="text-xs uppercase font-bold text-slate-500">BPM</span>
          </div>

          <!-- 4-Beat Visual Flashers -->
          <div class="mt-4 flex items-center justify-center gap-3">
            <div id="metro-beat-0" class="h-3.5 w-3.5 rounded-full bg-white/10 border border-white/20 transition-all"></div>
            <div id="metro-beat-1" class="h-3.5 w-3.5 rounded-full bg-white/10 border border-white/20 transition-all"></div>
            <div id="metro-beat-2" class="h-3.5 w-3.5 rounded-full bg-white/10 border border-white/20 transition-all"></div>
            <div id="metro-beat-3" class="h-3.5 w-3.5 rounded-full bg-white/10 border border-white/20 transition-all"></div>
          </div>
        </div>

        <!-- Slider & Nudge Buttons -->
        <div class="flex items-center gap-3 px-2">
          <button type="button" class="btn-outline !h-8 !w-8 !p-0 font-mono text-sm" id="btn-bpm-minus">-1</button>
          <input type="range" id="metro-bpm-slider" min="40" max="220" value="${bpm}" class="flex-1 accent-gold-500" />
          <button type="button" class="btn-outline !h-8 !w-8 !p-0 font-mono text-sm" id="btn-bpm-plus">+1</button>
        </div>

        <!-- Tap Tempo & Play Controls -->
        <div class="flex items-center gap-3 justify-center">
          <button type="button" class="btn-gold !py-2.5 !px-6 !text-sm" id="btn-metro-toggle">
            ${icon(isPlaying ? 'square' : 'play')} <span>${isPlaying ? 'Stop' : 'Start Metronome'}</span>
          </button>
          <button type="button" class="btn-outline !py-2.5 !px-5 !text-sm hover:!border-gold-400 active:!bg-gold-500/20" id="btn-metro-tap">
            ${icon('activity')} <span>Tap Tempo</span>
          </button>
        </div>
      </div>
    `,
    footer: `
      <button type="button" class="btn-ghost" data-act="close-modal">Close</button>
    `
  });

  const modal = $('#modal-root');
  if (!modal) return;

  const slider = $('#metro-bpm-slider', modal);
  const valDisplay = $('#metro-bpm-val', modal);
  const descDisplay = $('#metro-tempo-desc', modal);
  const toggleBtn = $('#btn-metro-toggle', modal);
  const tapBtn = $('#btn-metro-tap', modal);

  const updateBpm = (newBpm) => {
    metronome.setBpm(newBpm);
    if (slider) slider.value = metronome.bpm;
    if (valDisplay) valDisplay.textContent = metronome.bpm;
    if (descDisplay) descDisplay.textContent = tempoName(metronome.bpm);
  };

  slider?.addEventListener('input', (e) => updateBpm(Number(e.target.value)));
  $('#btn-bpm-minus', modal)?.addEventListener('click', () => updateBpm(metronome.bpm - 1));
  $('#btn-bpm-plus', modal)?.addEventListener('click', () => updateBpm(metronome.bpm + 1));

  tapBtn?.addEventListener('click', () => {
    const calc = metronome.tap();
    updateBpm(calc);
    tapBtn.classList.add('metro-flash');
    setTimeout(() => tapBtn.classList.remove('metro-flash'), 150);
  });

  toggleBtn?.addEventListener('click', () => {
    const playing = metronome.toggle();
    if (toggleBtn) {
      toggleBtn.innerHTML = `${icon(playing ? 'square' : 'play')} <span>${playing ? 'Stop' : 'Start Metronome'}</span>`;
      refreshIcons();
    }
  });

  metronome.onBeat((beatIndex, isAccent) => {
    for (let i = 0; i < 4; i++) {
      const dot = $(`#metro-beat-${i}`, modal);
      if (!dot) return;
      if (i === beatIndex) {
        dot.className = `h-3.5 w-3.5 rounded-full ${isAccent ? 'bg-gold-400 shadow-[0_0_12px_rgba(201,162,39,0.9)] scale-125' : 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)] scale-110'} transition-all`;
      } else {
        dot.className = 'h-3.5 w-3.5 rounded-full bg-white/10 border border-white/20 transition-all';
      }
    }
  });
}

function openSmartImportModal() {
  openModal({
    title: 'Smart Lyrics Importer',
    subtitle: 'Paste raw lyrics, song text, or CCLI sheets. Slides and stanzas are split automatically.',
    size: 'max-w-3xl',
    body: `
      <div class="grid gap-5 md:grid-cols-2">
        <div class="space-y-3">
          <label class="field-label">Paste Lyrics / Song Text</label>
          <textarea id="import-lyrics-input" class="textarea !h-[340px] font-mono !text-xs leading-relaxed" placeholder="Title: Amazing Grace&#10;Author: John Newton&#10;&#10;[Verse 1]&#10;Amazing grace, how sweet the sound&#10;That saved a wretch like me&#10;I once was lost, but now am found&#10;Was blind, but now I see&#10;&#10;[Verse 2]&#10;'Twas grace that taught my heart to fear&#10;And grace my fears relieved..."></textarea>
          <p class="text-[10px] text-slate-500">
            Tip: Blank lines or tags like <code class="text-gold-300">[Verse 1]</code>, <code class="text-gold-300">Chorus:</code>, <code class="text-gold-300">Bridge</code> become slide breaks.
          </p>
        </div>

        <div class="flex flex-col">
          <div class="flex items-center justify-between pb-2">
            <span class="micro-label">Slide Preview</span>
            <span id="import-slide-count" class="text-[10px] text-slate-500">0 slides</span>
          </div>
          <div id="import-preview-list" class="scroll-slim flex-1 max-h-[340px] overflow-y-auto space-y-2 rounded-xl border border-white/5 bg-ink-950/60 p-3">
            <p class="text-center text-[11px] text-slate-600 pt-16">Paste lyrics on the left to preview generated slides.</p>
          </div>
        </div>
      </div>
    `,
    footer: `
      <button type="button" class="btn-ghost" data-act="close-modal">Cancel</button>
      <button type="button" class="btn-gold" id="btn-commit-import">${icon('check')} Import to Song Editor</button>
    `
  });

  const modal = $('#modal-root');
  if (!modal) return;
  const input = $('#import-lyrics-input', modal);
  const previewList = $('#import-preview-list', modal);
  const countEl = $('#import-slide-count', modal);

  let parsedData = null;

  const updatePreview = () => {
    const raw = input.value;
    parsedData = parseSongLyrics(raw);
    if (!parsedData.slides.length || (parsedData.slides.length === 1 && !parsedData.slides[0].text)) {
      previewList.innerHTML = `<p class="text-center text-[11px] text-slate-600 pt-16">Paste lyrics on the left to preview generated slides.</p>`;
      countEl.textContent = '0 slides';
      return;
    }

    countEl.textContent = `${parsedData.slides.length} slide${parsedData.slides.length === 1 ? '' : 's'}`;
    previewList.innerHTML = `
      <div class="mb-2 pb-2 border-b border-white/10">
        <p class="text-xs font-semibold text-gold-300 truncate">${esc(parsedData.title)}</p>
        ${parsedData.author ? `<p class="text-[10px] text-slate-500">${esc(parsedData.author)}</p>` : ''}
      </div>
      ${parsedData.slides.map((s, idx) => `
        <div class="rounded-lg border border-white/5 bg-white/[0.02] p-2.5">
          <span class="text-[9px] uppercase tracking-wider font-semibold text-gold-400 font-mono">${esc(s.label || `Slide ${idx + 1}`)}</span>
          <p class="mt-1 text-[11px] text-slate-300 leading-snug whitespace-pre-line">${esc(s.text)}</p>
        </div>
      `).join('')}
    `;
  };

  input?.addEventListener('input', updatePreview);

  $('#btn-commit-import', modal)?.addEventListener('click', () => {
    if (!parsedData || !parsedData.slides.some((s) => s.text.trim())) {
      return toast('Paste lyrics first.', 'info');
    }
    closeModal();
    ui.draft = {
      id: uid(),
      title: parsedData.title,
      author: parsedData.author,
      ccli: parsedData.ccli || 'Public Domain',
      key: 'G',
      tags: ['Worship'],
      themeId: state.prefs.defaultThemeId,
      slides: parsedData.slides
    };
    renderSongModal();
    toast(`Imported “${parsedData.title}” (${parsedData.slides.length} slides).`);
  });
}

function openCommandPalette() {
  const root = $('#palette-root');
  if (!root) return;

  root.innerHTML = `
    <div class="palette-backdrop" id="palette-backdrop">
      <div class="palette-card">
        <div class="palette-search-wrap">
          ${icon('search', 'h-4 w-4 text-gold-400 shrink-0')}
          <input id="palette-input" class="palette-input" placeholder="Type a command, song title, or scripture…" autocomplete="off" spellcheck="false" />
          <kbd class="rounded border border-white/10 px-1.5 py-0.5 text-[9px] text-slate-400 font-mono">Esc</kbd>
        </div>
        <div class="palette-list scroll-slim" id="palette-list"></div>
      </div>
    </div>
  `;
  refreshIcons();

  const input = $('#palette-input', root);
  const list = $('#palette-list', root);
  const backdrop = $('#palette-backdrop', root);
  input?.focus();

  const close = () => {
    root.innerHTML = '';
  };

  backdrop?.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  const getCommands = () => [
    { cat: 'Production Controls', icon: 'power', label: 'Blackout Screen', desc: 'Fade live output to black (B)', act: () => { toggleBlack(); close(); } },
    { cat: 'Production Controls', icon: 'eraser', label: 'Clear Text', desc: 'Fade text out, keep background (C)', act: () => { toggleClear(); close(); } },
    { cat: 'Production Controls', icon: 'chevron-right', label: 'Next Slide', desc: 'Advance live queue (→ / Space)', act: () => { nextSlide(); close(); } },
    { cat: 'Production Controls', icon: 'chevron-left', label: 'Previous Slide', desc: 'Go to previous slide (←)', act: () => { prevSlide(); close(); } },
    { cat: 'Production Controls', icon: 'pencil', label: 'Quick Edit Live Slide', desc: 'Fix a typo on the current live slide (E)', act: () => { close(); openQuickEditSlideModal(); } },
    { cat: 'Production Controls', icon: 'repeat', label: 'Toggle Auto-Advance Loop', desc: 'Automatically cycle slides for announcements', act: () => { close(); handleAction('toggle-auto-advance', document.body); } },
    { cat: 'Production Controls', icon: 'layout-template', label: 'Toggle Lower-Third Mode', desc: 'Switch layout for livestream broadcast', act: () => { toggleLowerThird(); close(); toast(live.lowerThird ? 'Lower-third ON' : 'Lower-third OFF'); renderPreviewPanel(); } },
    { cat: 'Output Text', icon: 'plus', label: 'Increase Output Text Size', desc: 'Make projector text 10% larger (])', act: () => { close(); handleAction('text-scale-step', { dataset: { delta: '0.1' } }); } },
    { cat: 'Output Text', icon: 'minus', label: 'Decrease Output Text Size', desc: 'Make projector text 10% smaller ([)', act: () => { close(); handleAction('text-scale-step', { dataset: { delta: '-0.1' } }); } },
    { cat: 'Output Text', icon: 'rotate-ccw', label: 'Reset Output Text Adjustments', desc: 'Restore theme font, size and alignment', act: () => { close(); handleAction('reset-output-text', { dataset: {} }); } },
    { cat: 'Displays', icon: 'monitor-play', label: 'Open Projector Output Window', desc: 'Launch output.html for projector', act: () => { openOutputWindow(); close(); } },
    { cat: 'Displays', icon: 'tv-2', label: 'Open Stage Confidence Monitor', desc: 'Launch stage.html for musicians & speakers', act: () => { openStageWindow(); close(); } },
    { cat: 'Displays', icon: 'maximize', label: 'Fullscreen Projector Output', desc: 'Toggle projector fullscreen (F)', act: () => { fullscreenOutput(); close(); } },
    { cat: 'Live Tools', icon: 'bell', label: 'Send Nursery / Stage Alert', desc: 'Display alert banner on projector or stage', act: () => { close(); openAlertModal(); } },
    { cat: 'Live Tools', icon: 'timer', label: 'Service Countdown & Speaker Timer', desc: 'Start or adjust stage countdown', act: () => { close(); openTimerModal(); } },
    { cat: 'Live Tools', icon: 'activity', label: 'Worship Metronome & Tap Tempo', desc: 'Audio click and BPM rehearsal tool', act: () => { close(); openMetronomeModal(); } },
    { cat: 'Library Tools', icon: 'file-text', label: 'Smart Lyrics Importer', desc: 'Auto-split raw lyrics into slides', act: () => { close(); openSmartImportModal(); } },
    { cat: 'Library Tools', icon: 'download', label: 'Export Library Backup (.json)', desc: 'Download backup of songs, themes & services', act: () => { exportLibraryJson(state); close(); toast('Backup downloaded.'); } },
    { cat: 'Library Tools', icon: 'printer', label: 'Print Service Run-Sheet', desc: 'Print clean order of service schedule', act: () => { close(); const svc = state.services[0]; if (svc) printServiceRunSheet(svc, state); else toast('No service found.', 'info'); } },
    { cat: 'Library Tools', icon: 'help-circle', label: 'Keyboard Shortcuts Cheatsheet', desc: 'View all keyboard shortcuts (?)', act: () => { close(); openShortcutsHelpModal(); } }
  ];

  let selectedIdx = 0;
  let currentItems = [];

  const renderItems = (q = '') => {
    const query = q.trim().toLowerCase();
    const allCmds = getCommands();
    const parsedRef = parseScriptureReference(q);
    const scriptureInstant = parsedRef
      ? [{
          cat: 'Instant Scripture',
          icon: 'book-open',
          label: `Look up & Go Live: ${parsedRef.reference}`,
          desc: `Project ${parsedRef.reference} (${(ui.scripture.translation || 'kjv').toUpperCase()}) immediately`,
          act: async () => {
            close();
            await lookupScripture(parsedRef.reference, ui.scripture.translation || 'kjv');
            presentLookup(0);
          }
        }]
      : [];

    let matchedCmds = allCmds.filter((c) => !query || c.label.toLowerCase().includes(query) || c.desc.toLowerCase().includes(query));

    const matchedSongs = (state.songs || [])
      .filter((s) => !query || s.title.toLowerCase().includes(query))
      .slice(0, 5)
      .map((s) => ({
        cat: 'Songs Library',
        icon: 'music-4',
        label: s.title,
        desc: `${(s.slides || []).length} slides · Present song`,
        act: () => { presentSong(s.id); close(); }
      }));

    const matchedServices = (state.services || [])
      .filter((s) => !query || s.name.toLowerCase().includes(query))
      .slice(0, 3)
      .map((s) => ({
        cat: 'Services',
        icon: 'list-checks',
        label: s.name,
        desc: `${(s.items || []).length} items · Present service`,
        act: () => { presentService(s.id); close(); }
      }));

    currentItems = [...scriptureInstant, ...matchedCmds, ...matchedSongs, ...matchedServices];
    selectedIdx = Math.max(0, Math.min(selectedIdx, currentItems.length - 1));

    if (!currentItems.length) {
      list.innerHTML = `<p class="p-4 text-center text-xs text-slate-500">No commands or songs found for “${esc(q)}”</p>`;
      return;
    }

    let lastCat = '';
    let html = '';
    currentItems.forEach((item, idx) => {
      if (item.cat !== lastCat) {
        html += `<div class="palette-category">${esc(item.cat)}</div>`;
        lastCat = item.cat;
      }
      html += `
        <button type="button" class="palette-item ${idx === selectedIdx ? 'is-selected' : ''}" data-palette-idx="${idx}">
          ${icon(item.icon, 'shrink-0')}
          <div class="min-w-0 flex-1">
            <p class="truncate text-xs font-medium">${esc(item.label)}</p>
            <p class="truncate text-[10px] text-slate-500">${esc(item.desc)}</p>
          </div>
          <span class="text-[9px] font-mono text-slate-600">↵</span>
        </button>
      `;
    });
    list.innerHTML = html;
    refreshIcons();

    list.querySelectorAll('[data-palette-idx]').forEach((el) => {
      el.addEventListener('click', () => {
        const i = Number(el.dataset.paletteIdx);
        currentItems[i]?.act();
      });
    });
  };

  input?.addEventListener('input', (e) => {
    selectedIdx = 0;
    renderItems(e.target.value);
  });

  input?.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedIdx = (selectedIdx + 1) % currentItems.length;
      renderItems(input.value);
      list.querySelector('.is-selected')?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedIdx = (selectedIdx - 1 + currentItems.length) % currentItems.length;
      renderItems(input.value);
      list.querySelector('.is-selected')?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      currentItems[selectedIdx]?.act();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  });

  renderItems();
}

function openShortcutsHelpModal() {
  const shortcuts = [
    { key: '→ / Space / PageDown', desc: 'Advance to next slide' },
    { key: '← / PageUp', desc: 'Return to previous slide' },
    { key: '1 – 9', desc: 'Jump directly to slide 1–9' },
    { key: '[ / ]', desc: 'Decrease / increase output text size' },
    { key: 'E', desc: 'Quick edit current live slide' },
    { key: 'B', desc: 'Toggle screen blackout' },
    { key: 'C', desc: 'Clear text (background loop stays active)' },
    { key: 'F', desc: 'Fullscreen projector output window' },
    { key: 'Ctrl + K / ⌘ + K', desc: 'Command palette & instant scripture Go-Live' },
    { key: '/', desc: 'Focus library search' },
    { key: 'Esc', desc: 'Close dialogs, drawers or command palette' },
    { key: '?', desc: 'Open this keyboard shortcuts cheatsheet' }
  ];

  openModal({
    title: 'Keyboard Shortcuts',
    subtitle: 'Run your Sunday service seamlessly without reaching for the mouse.',
    size: 'max-w-md',
    body: `
      <div class="space-y-2.5">
        ${shortcuts.map((s) => `
          <div class="flex items-center justify-between gap-3 p-2 rounded-lg bg-white/[0.02] border border-white/5">
            <span class="text-xs text-slate-300">${esc(s.desc)}</span>
            <span class="flex gap-1 shrink-0">
              ${s.key.split(' / ').map((k) => `<kbd class="kbd font-mono text-[10px] text-gold-300 font-semibold">${esc(k)}</kbd>`).join('<span class="text-slate-600 text-xs">/</span>')}
            </span>
          </div>
        `).join('')}
      </div>
    `,
    footer: `
      <button type="button" class="btn-gold" data-act="close-modal">Got it</button>
    `
  });
}

async function handleImportBackupFile(file) {
  try {
    toast(`Reading backup file ${file.name}…`, 'info');
    const data = await importLibraryJson(file);
    let songsCount = 0;
    if (Array.isArray(data.songs)) {
      for (const s of data.songs) {
        await saveItem('songs', s);
        songsCount++;
      }
    }
    if (Array.isArray(data.verses)) {
      for (const v of data.verses) await saveItem('verses', v);
    }
    if (Array.isArray(data.themes)) {
      for (const t of data.themes) await saveItem('themes', t);
    }
    if (Array.isArray(data.services)) {
      for (const s of data.services) await saveItem('services', s);
    }
    toast(`Backup restored successfully: ${songsCount} songs loaded.`);
    renderAll();
  } catch (err) {
    toast(`Import failed: ${err.message}`, 'error');
  }
}

/* ------------------------------------------------------------
   Events
   ------------------------------------------------------------ */
function bindEvents() {
  document.addEventListener('click', (event) => {
    const actionEl = event.target.closest('[data-act]');
    if (actionEl) {
      const action = actionEl.dataset.act;
      if (action === 'confirm-delete') {
        const fn = ui.confirmAction;
        ui.confirmAction = null;
        closeModal();
        fn?.();
        return;
      }
      handleAction(action, actionEl);
      return;
    }
    const navEl = event.target.closest('[data-nav]');
    if (navEl) {
      navigate(navEl.dataset.nav);
      return;
    }
    if (event.target.classList.contains('modal-backdrop')) closeModal();
  });

  document.addEventListener('input', (event) => {
    const t = event.target;
    if (t.form?.dataset.form === 'auth' && t.name === 'email') {
      ui.auth.email = t.value;
      return;
    }
    if (t.id === 'global-search') {
      ui.search = t.value;
      const box = $('#library-results');
      if (box) {
        if (ui.view === 'songs') box.innerHTML = songsGridHtml();
        else if (ui.view === 'media') {
          box.innerHTML = mediaGridHtml();
          hydrateMediaVideos();
        } else if (ui.view === 'mp3') box.innerHTML = mp3ListHtml();
        else if (ui.view === 'services') box.innerHTML = servicesGridHtml();
        refreshIcons();
      } else if (ui.view === 'songs' || ui.view === 'media' || ui.view === 'mp3' || ui.view === 'services') {
        renderView();
      }
      return;
    }
    if (t.id === 'mp3-seek') {
      const sec = Number(t.value) || 0;
      if (Number.isFinite(speakerAudio.duration) && speakerAudio.duration > 0) {
        speakerAudio.currentTime = Math.min(speakerAudio.duration, Math.max(0, sec));
      }
      return;
    }
    if (t.id === 'mp3-volume') {
      const vol = Math.max(0, Math.min(1, Number(t.value) || 0));
      player.volume = vol;
      player.muted = vol === 0;
      speakerAudio.volume = vol;
      speakerAudio.muted = player.muted;
      return;
    }
    if (t.id === 'picker-search') {
      ui.picker.q = t.value;
      renderPickerList();
      return;
    }
    if (t.dataset.pref) {
      const isNum = t.type === 'range' || t.type === 'number';
      const val = isNum ? Number(t.value) : t.value;
      const prefKey = t.dataset.pref;
      state.prefs[prefKey] = val;
      const formatReadout = {
        outputTextScale: (v) => `${Math.round(Number(v) * 100)}%`,
        outputLineHeight: (v) => `${Number(v).toFixed(2)}`,
        outputMaxWidth: (v) => `${Math.round(Number(v))}%`,
        outputTextOffsetY: (v) => `${Number(v) > 0 ? `+${Math.round(v)}` : Math.round(v)}%`,
        scriptureLabelSize: (v) => `${Number(v).toFixed(1)}cqh`
      }[prefKey];
      if (formatReadout) {
        $$(`[data-pref-readout="${prefKey}"]`).forEach((el) => {
          el.textContent = formatReadout(val);
        });
      }
      if (prefKey === 'outputTextScale') {
        const badge = $('#live-text-scale-val');
        if (badge) badge.textContent = `${Math.round(Number(val) * 100)}%`;
      }
      if (isActive()) syncLive();
      hydrateLiveStages();
      return;
    }
    if (t.dataset.songField && ui.draft) {
      ui.draft[t.dataset.songField] = t.value;
      if (t.dataset.songField === 'themeId') {
        hydrateSongThemePreview();
      }
      return;
    }
    if (t.dataset.slideField && ui.draft) {
      const i = Number(t.dataset.slideIndex);
      if (ui.draft.slides?.[i]) ui.draft.slides[i][t.dataset.slideField] = t.value;
      return;
    }
    if (t.dataset.themeField && ui.draft) {
      setThemeField(t.dataset.themeField, t.type === 'checkbox' ? t.checked : t.value, t);
      hydrateThemePreview();
      return;
    }
    if (t.dataset.verseField && ui.draft) {
      ui.draft[t.dataset.verseField] = t.value;
      return;
    }
    if (t.dataset.serviceField && ui.draft) {
      ui.draft[t.dataset.serviceField] = t.value;
    }
  });

  document.addEventListener('change', async (event) => {
    const t = event.target;
    if (t.matches('[data-browse-book]')) {
      const book = bookByName(t.value);
      if (!book) return;
      const form = t.closest('form');
      ui.scripture.book = book.name;
      ui.scripture.chapter = 1;
      ui.scripture.from = '';
      ui.scripture.to = '';
      const chapterSelect = form?.querySelector('[name="chapter"]');
      if (chapterSelect) {
        chapterSelect.innerHTML = chapterOptions(book, 1);
        chapterSelect.value = '1';
      }
      const fromInput = form?.querySelector('[name="from"]');
      const toInput = form?.querySelector('[name="to"]');
      if (fromInput) fromInput.value = '';
      if (toInput) toInput.value = '';
      return;
    }
    if (t.form?.dataset.form === 'browse') {
      const data = new FormData(t.form);
      const book = bookByName(data.get('book'));
      if (book) ui.scripture.book = book.name;
      const chapter = Number(data.get('chapter'));
      if (chapter) ui.scripture.chapter = chapter;
      ui.scripture.from = String(data.get('from') || '');
      ui.scripture.to = String(data.get('to') || '');
      return;
    }
    if (t.id === 'song-theme-upload') {
      const file = t.files?.[0];
      t.value = '';
      if (!file || !ui.draft) return;
      if (file.type.startsWith('video/') || /\.mp4$/i.test(file.name)) {
        await applyVideoTheme(file);
        return;
      }
      try {
        const img = await loadImageFile(file);
        const { dataUrl, width, height, bytes } = compressImage(img);
        if (dataUrl.length > 990000) {
          return toast('Image is too large to upload even after compression.', 'error');
        }
        const cleanName = file.name.replace(/\.[^.]+$/, '');
        const mediaItem = await saveItem('media', {
          id: uid(),
          name: cleanName,
          dataUrl,
          width,
          height,
          bytes,
          createdAt: Date.now()
        });

        const songTitle = ui.draft.title?.trim() || 'Song';
        const baseTheme = themeById(ui.draft.themeId);
        const newTheme = await saveItem('themes', {
          ...JSON.parse(JSON.stringify(baseTheme)),
          id: uid(),
          name: `${songTitle} Theme`,
          bg: {
            ...baseTheme.bg,
            type: 'image',
            image: mediaItem.dataUrl
          }
        });

        syncSongDraftFromDom();
        ui.draft.themeId = newTheme.id;
        renderSongModal();
        toast(`Custom theme created with "${cleanName}" and applied.`);
      } catch (err) {
        console.warn(err);
        toast('Could not upload theme image.', 'error');
      }
      return;
    }
    if (t.id === 'theme-bg-upload') {
      const file = t.files?.[0];
      t.value = '';
      if (!file || !ui.draft) return;
      syncThemeDraftFromDom();
      if (file.type.startsWith('video/') || /\.mp4$/i.test(file.name)) {
        if (file.size > 120 * 1024 * 1024) {
          return toast('Choose an MP4 smaller than 120 MB.', 'error');
        }
        toast('Preparing video background…', 'info');
        try {
          const meta = await readVideoFile(file);
          const stored = await saveVideo(file, { name: file.name, ...meta });
          ui.draft.bg = {
            ...ui.draft.bg,
            type: 'video',
            videoId: stored.id,
            videoName: file.name,
            poster: meta.poster,
            image: null
          };
          renderThemeModal();
          toast(`Video "${file.name}" set as background.`);
        } catch (err) {
          console.warn(err);
          toast(err.message || 'Could not process video file.', 'error');
        }
        return;
      }
      try {
        const img = await loadImageFile(file);
        const { dataUrl, width, height, bytes } = compressImage(img);
        if (dataUrl.length > 990000) {
          return toast('Image is too large to upload even after compression.', 'error');
        }
        const cleanName = file.name.replace(/\.[^.]+$/, '');
        const mediaItem = await saveItem('media', {
          id: uid(),
          name: cleanName,
          dataUrl,
          width,
          height,
          bytes,
          createdAt: Date.now()
        });
        ui.draft.bg = {
          ...ui.draft.bg,
          type: 'image',
          image: mediaItem.dataUrl
        };
        renderThemeModal();
        toast(`Image "${cleanName}" uploaded and set as background.`);
      } catch (err) {
        console.warn(err);
        toast('Could not upload theme image.', 'error');
      }
      return;
    }
    if (t.dataset.songField && ui.draft) {
      ui.draft[t.dataset.songField] = t.value;
      if (t.dataset.songField === 'themeId') {
        syncSongDraftFromDom();
        renderSongModal();
      }
      return;
    }
    if (t.id === 'media-upload') {
      const files = Array.from(t.files || []);
      t.value = '';
      await importFiles(files);
      return;
    }
    if (t.id === 'mp3-upload') {
      const files = Array.from(t.files || []);
      t.value = '';
      await importAudioFiles(files);
      return;
    }
    if (t.id === 'mp3-sink-select') {
      player.sinkId = t.value || '';
      if (typeof speakerAudio.setSinkId === 'function') {
        try {
          await speakerAudio.setSinkId(player.sinkId);
          toast('Speaker output updated.', 'info');
        } catch (err) {
          toast(err.message || 'Could not switch speaker output.', 'error');
        }
      }
      return;
    }
    if (t.id === 'import-backup-file') {
      const file = t.files?.[0];
      t.value = '';
      if (file) handleImportBackupFile(file);
      return;
    }
    if (t.dataset.themeField && ui.draft) {
      setThemeField(t.dataset.themeField, t.type === 'checkbox' ? t.checked : t.value, t);
      if (t.dataset.themeField === 'bg.type' || t.dataset.themeField === 'bg.image') renderThemeModal();
      else hydrateThemePreview();
      return;
    }
    if (t.matches('[data-live-theme]')) {
      setThemeOverride(t.value || null);
      toast(t.value ? `Live theme: ${themeById(t.value).name}` : 'Live theme reset to item default.');
      return;
    }
    if (t.matches('[data-auto-interval]')) {
      setAutoAdvanceInterval(Number(t.value));
      toast(`Auto-loop interval: ${t.value}s`);
      return;
    }
    if (t.dataset.pref) {
      const isNum = t.type === 'range' || t.type === 'number';
      const value = t.type === 'checkbox' ? t.checked : isNum ? Number(t.value) : t.value;
      await savePrefs({ [t.dataset.pref]: value });
      const liveTextPrefs = ['outputTextScale', 'outputLineHeight', 'outputMaxWidth', 'outputTextOffsetY', 'outputFont', 'outputTextAlign', 'outputTextPosition', 'scriptureLabelSize'];
      if (!liveTextPrefs.includes(t.dataset.pref)) renderAll();
      if (isActive()) syncLive();
      return;
    }
    if (t.matches('[data-service-name]') && ui.serviceId) {
      const service = serviceById(ui.serviceId);
      if (service && service.name !== t.value && t.value.trim()) {
        await saveItem('services', { ...service, name: t.value.trim() });
      }
      return;
    }
    if (t.matches('[data-service-notes]') && ui.serviceId) {
      const service = serviceById(ui.serviceId);
      if (service && service.notes !== t.value) {
        await saveItem('services', { ...service, notes: t.value });
      }
    }
  });

  document.addEventListener('submit', async (event) => {
    const form = event.target;
    if (form.dataset.form === 'auth') {
      event.preventDefault();
      if (ui.auth.busy) return;
      const data = new FormData(form);
      const email = String(data.get('email') || '').trim();
      const password = String(data.get('password') || '');
      const confirm = String(data.get('confirm') || '');
      const signup = ui.auth.mode === 'signup';

      if (!email || !password) {
        ui.auth.error = 'Enter your email and password.';
        ui.auth.notice = '';
        renderAuthGate();
        return;
      }
      if (signup && password !== confirm) {
        ui.auth.error = 'The passwords do not match.';
        ui.auth.notice = '';
        renderAuthGate();
        return;
      }

      ui.auth.email = email;
      ui.auth.error = '';
      ui.auth.notice = '';
      ui.auth.busy = true;
      renderAuthGate();
      try {
        if (signup) await signUpAccount(email, password);
        else await signInAccount(email, password);
        ui.auth.busy = false;
        ui.auth.mode = 'signin';
        ui.auth.email = '';
        toast(signup ? 'Account created. Your library is syncing.' : 'Signed in. Loading your library…');
      } catch (err) {
        ui.auth.busy = false;
        ui.auth.error = err.message || (signup ? 'Could not create the account.' : 'Could not sign in.');
        renderAuthGate();
      }
      return;
    }
    if (form.dataset.form === 'niv-key') {
      event.preventDefault();
      const key = String(new FormData(form).get('key') || '').trim();
      if (!key) return toast('Paste your API.Bible key.', 'error');
      try {
        localStorage.setItem(NIV_KEY_STORAGE, key);
      } catch {
        return toast('Could not save the key in this browser.', 'error');
      }
      toast('API.Bible key saved on this device.');
      if (ui.view === 'settings') {
        renderView();
        return;
      }
      await lookupScripture(ui.scripture.reference || 'John 3:16', 'niv');
      return;
    }
    if (form.dataset.form === 'browse') {
      event.preventDefault();
      const data = new FormData(form);
      const book = bookByName(String(data.get('book'))) || bookByName(ui.scripture.book) || BIBLE_BOOKS[0];
      const chapter = Math.max(1, Math.min(Number(data.get('chapter')) || 1, book.chapters));
      let from = Math.max(0, parseInt(String(data.get('from') || ''), 10) || 0);
      let to = Math.max(0, parseInt(String(data.get('to') || ''), 10) || 0);
      if (from && to && to < from) [from, to] = [to, from];
      const range = from ? `:${from}${to > from ? `-${to}` : ''}` : to > 1 ? `:1-${to}` : '';
      const reference = `${book.name} ${chapter}${range}`;
      ui.scripture = {
        ...ui.scripture,
        reference,
        translation: String(data.get('translation') || 'kjv'),
        book: book.name,
        chapter,
        from: from ? String(from) : '',
        to: to ? String(to) : ''
      };
      await lookupScripture(reference, ui.scripture.translation);
      return;
    }
    if (form.dataset.form === 'scripture') {
      event.preventDefault();
      const data = new FormData(form);
      ui.scripture.reference = String(data.get('reference') || '');
      ui.scripture.translation = String(data.get('translation') || 'kjv');
      ui.scripture.from = '';
      ui.scripture.to = '';
      await lookupScripture(ui.scripture.reference, ui.scripture.translation);
    }
  });

  document.addEventListener('keydown', (event) => {
    const modalOpen = !!$('#modal-root')?.children.length;
    if (event.key === 'Escape') {
      if ($('#palette-root')?.children.length) {
        $('#palette-root').innerHTML = '';
        return;
      }
      if (modalOpen) closeModal();
      else if ($('#mobile-nav')) closeMobileNav();
      return;
    }
    const tag = document.activeElement?.tagName?.toLowerCase();
    const inputType = document.activeElement?.type?.toLowerCase();
    const typing =
      (tag === 'input' && inputType !== 'range') ||
      tag === 'textarea' ||
      tag === 'select' ||
      document.activeElement?.isContentEditable;
    if (typing) return;

    if (event.key === ' ' && !modalOpen && (ui.view === 'mp3' || (!isActive() && (player.currentId || (state.audio || []).length)))) {
      event.preventDefault();
      handleAction('mp3-toggle', document.body);
      return;
    }

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      openCommandPalette();
      return;
    }

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b') {
      event.preventDefault();
      handleAction('toggle-sidebar', document.body);
      return;
    }

    if (event.key === '?' && !modalOpen) {
      event.preventDefault();
      openShortcutsHelpModal();
      return;
    }

    if (event.key === '/') {
      event.preventDefault();
      const search = $('#global-search');
      if (search) search.focus();
      else openCommandPalette();
      return;
    }
    if (modalOpen) return;

    if (event.key === '[' || event.key === ']') {
      event.preventDefault();
      handleAction('text-scale-step', { dataset: { delta: event.key === ']' ? '0.1' : '-0.1' } });
      return;
    }

    if (event.key >= '1' && event.key <= '9' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (isActive()) {
        const targetIndex = Number(event.key) - 1;
        if (targetIndex < flatten().length) {
          event.preventDefault();
          goTo(targetIndex);
        }
      }
      return;
    }

    const isNext =
      event.key === 'ArrowRight' ||
      event.key === ' ' ||
      event.key === 'PageDown' ||
      event.key === 'MediaTrackNext' ||
      event.key === 'VolumeUp';

    const isPrev =
      event.key === 'ArrowLeft' ||
      event.key === 'PageUp' ||
      event.key === 'MediaTrackPrevious' ||
      event.key === 'VolumeDown';

    if (isNext) {
      if (isActive()) {
        event.preventDefault();
        nextSlide();
      }
    } else if (isPrev) {
      if (isActive()) {
        event.preventDefault();
        prevSlide();
      }
    } else if (event.key.toLowerCase() === 'e') {
      if (isActive()) {
        event.preventDefault();
        openQuickEditSlideModal();
      }
    } else if (event.key.toLowerCase() === 'b' || event.key === 'MediaStop') {
      if (isActive()) toggleBlack();
    } else if (event.key.toLowerCase() === 'c' || event.key === 'MediaPlayPause') {
      if (isActive()) toggleClear();
    } else if (event.key.toLowerCase() === 'f') {
      fullscreenOutput();
    }
  });

  // drag & drop uploads
  document.addEventListener('dragover', (event) => {
    const zone = event.target.closest('[data-dropzone], [data-dropzone-audio]');
    if (!zone) return;
    event.preventDefault();
    zone.classList.add('is-drag');
  });
  document.addEventListener('dragleave', (event) => {
    const zone = event.target.closest('[data-dropzone], [data-dropzone-audio]');
    if (zone) zone.classList.remove('is-drag');
  });
  document.addEventListener('drop', async (event) => {
    const audioZone = event.target.closest('[data-dropzone-audio]');
    if (audioZone) {
      event.preventDefault();
      audioZone.classList.remove('is-drag');
      await importAudioFiles(event.dataTransfer?.files);
      return;
    }
    const zone = event.target.closest('[data-dropzone]');
    if (!zone) return;
    event.preventDefault();
    zone.classList.remove('is-drag');
    await importFiles(event.dataTransfer?.files);
  });

  // pointer-drag reordering of lyric slides — grab anywhere on the card
  document.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const row = event.target.closest?.('[data-slide-row]');
    if (!row || !ui.draft) return;
    if (event.target.closest('input, textarea, button, select, a, [contenteditable="true"]')) return;
    const viaGrip = !!event.target.closest('[data-slide-drag]');
    if (event.pointerType !== 'mouse' && !viaGrip) return;
    slideDrag = {
      index: Number(row.dataset.slideRow),
      row,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      target: null,
      before: false
    };
  });

  document.addEventListener('pointermove', (event) => {
    const drag = slideDrag;
    if (!drag || !ui.draft) return;
    if (!drag.active) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6) return;
      drag.active = true;
      slideDragIndex = drag.index;
      drag.row.classList.add('is-dragging');
      document.body.classList.add('is-slide-dragging');
      try { drag.row.setPointerCapture(drag.pointerId); } catch { /* synthetic or stale pointer */ }
    }
    event.preventDefault();
    const target = slideRowAtPoint(event.clientX, event.clientY);
    if (!target || target === drag.row) {
      drag.target = null;
      document.querySelectorAll('[data-slide-row]').forEach((r) => r.classList.remove('is-drop-before', 'is-drop-after'));
      return;
    }
    const rect = target.getBoundingClientRect();
    const before = event.clientY < rect.top + rect.height / 2;
    drag.target = Number(target.dataset.slideRow);
    drag.before = before;
    document.querySelectorAll('[data-slide-row]').forEach((r) => {
      r.classList.toggle('is-drop-before', r === target && before);
      r.classList.toggle('is-drop-after', r === target && !before);
    });
  });

  document.addEventListener('pointerup', () => finishSlideDrag(true));
  document.addEventListener('pointercancel', () => finishSlideDrag(false));
  window.addEventListener('blur', () => finishSlideDrag(false));
}

function setThemeField(path, value, input) {
  if (!ui.draft) return;
  const parts = path.split('.');
  let target = ui.draft;
  for (let i = 0; i < parts.length - 1; i++) {
    target[parts[i]] = target[parts[i]] || {};
    target = target[parts[i]];
  }
  const key = parts[parts.length - 1];
  if (input?.type === 'range' || input?.type === 'number') target[key] = Number(value);
  else target[key] = value;

  // keep default image when switching background type
  if (path === 'bg.type' && value === 'image' && !ui.draft.bg.image && state.media[0]) {
    ui.draft.bg.image = state.media[0].dataUrl;
  }
}

/* ------------------------------------------------------------
   Boot
   ------------------------------------------------------------ */
function wireLive() {
  onLive(() => {
    renderPreviewPanel();
    renderQueue();
  });
}

async function init() {
  bindEvents();
  initRightSidebarResizer();
  wireLive();
  renderAuthGate(); // Immediately render auth gate (or keep pre-rendered auth form active)
  let lastAccountUid = state.cloud.uid;
  let _unsubCloudCmd = null;
  let _unsubCloudLive = null;

  subscribe(() => {
    if (state.cloud.uid !== lastAccountUid) {
      const isInitialConnect = lastAccountUid === null && state.cloud.uid !== null;
      lastAccountUid = state.cloud.uid;
      stopLive();
      closeModal();
      if (!isInitialConnect) {
        // Only reset to songs view if switching/signing out accounts
        ui.view = 'songs';
        setSavedView('songs');
        ui.serviceId = null;
        ui.search = '';
      }

      // Tear down old listeners
      if (_unsubCloudCmd) { _unsubCloudCmd(); _unsubCloudCmd = null; }
      if (_unsubCloudLive) { _unsubCloudLive(); _unsubCloudLive = null; }

      if (state.cloud.uid) {
        // Desktop: listen for remote commands from other devices
        _unsubCloudCmd = cloudListenRemoteCommand((cmd) => {
          switch (cmd) {
            case 'next':
              nextSlide();
              break;
            case 'prev':
              prevSlide();
              break;
            case 'black':
            case 'toggle-black':
              toggleBlack();
              break;
            case 'clear':
            case 'toggle-clear':
              toggleClear();
              break;
            case 'lower-third':
            case 'toggle-lower-third':
              toggleLowerThird();
              break;
          }
        });

        // Mobile bar: listen to live state from desktop (cross-device)
        _unsubCloudLive = cloudListenLiveState((data) => {
          if (!data) return;
          // Only update mobile bar display — don't override local live state if we are the one presenting locally
          if (isActive()) return;
          const bar = $('#mobile-remote-bar');
          if (!bar) return;
          if (data.active === false) { bar.classList.add('bar-hidden'); return; }
          bar.classList.remove('bar-hidden');
          const dot = $('#mob-live-dot');
          const title = $('#mob-live-title');
          const ctr = $('#mob-live-counter');
          if (ctr) ctr.textContent = `${(data.index ?? 0) + 1} / ${data.total ?? 0}`;
          if (title) title.textContent = data.title || 'Live';
          if (dot) {
            if (data.blackout)   dot.className = 'h-2 w-2 rounded-full bg-amber-400 transition-colors duration-300';
            else if (data.clear) dot.className = 'h-2 w-2 rounded-full bg-indigo-400 transition-colors duration-300';
            else                 dot.className = 'h-2 w-2 rounded-full bg-emerald-400 transition-colors duration-300';
          }
          bar.querySelector('.mob-btn-black')?.classList.toggle('is-active', !!data.blackout);
          bar.querySelector('.mob-btn-clear')?.classList.toggle('is-active', !!data.clear);
        });
      }
    }
    renderAll();
    if (isActive()) syncLive();
  });
  await initStore();
  renderAll();
  // clear any stale projector content from a previous session
  syncLive();
}

init();