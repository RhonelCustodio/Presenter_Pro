/* ============================================================
   Presenter Pro — projector output
   Renders whatever the operator sends from the main window.
   Supports full slide projection, transitions, video/image
   backgrounds, and congregation/nursery alert banners.
   ============================================================ */

import { renderSlide } from './render.js?v=16';

const STORAGE_KEY = 'presenter-pro:live';
const stage = document.getElementById('stage');
const idle = document.getElementById('idle');
const hint = document.getElementById('hint');
const alertBanner = document.getElementById('alert-banner');
const alertText = document.getElementById('alert-text');

let channel = null;
try {
  channel = new BroadcastChannel('presenter-pro:live');
} catch (err) {
  console.warn('[Presenter Pro] BroadcastChannel unavailable, using storage events.', err);
}

let current = readSnapshot();
let lastPaintKey = '';

function readSnapshot() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  } catch {
    return null;
  }
}

function updateAlert(p) {
  if (!alertBanner || !alertText) return;
  const alert = p?.alert;
  if (alert && alert.active && (alert.target === 'all' || alert.target === 'output')) {
    alertText.textContent = alert.text;
    alertBanner.classList.remove('hidden');
  } else {
    alertBanner.classList.add('hidden');
    alertText.textContent = '';
  }
}

function paint() {
  const p = current;
  updateAlert(p);

  const hasSlide = !!p?.slide;

  if (!hasSlide) {
    idle.classList.remove('hidden');
    idle.style.display = '';
    stage.innerHTML = '';
    document.title = 'Presenter Pro — Output';
    return;
  }

  idle.classList.add('hidden');
  idle.style.display = 'none';
  document.title = `${p.title || 'Live'} — Presenter Pro`;

  const key = JSON.stringify({
    t: p.slide.text,
    l: p.slide.label,
    b: p.slide.bgImage,
    v: p.slide.bgVideoId,
    po: p.slide.bgPoster,
    th: p.theme,
    bl: p.blackout,
    cl: p.clear,
    lt: p.lowerThird,
    tr: p.transition
  });
  if (key === lastPaintKey) return;
  lastPaintKey = key;

  renderSlide(stage, {
    slide: p.slide,
    theme: p.theme,
    blackout: !!p.blackout,
    clear: !!p.clear,
    transition: p.transition
  });
}

function applyPayload(payload) {
  if (!payload) return;
  current = payload;
  paint();
  hideHintSoon();
}

channel?.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'state' && data.payload) applyPayload(data.payload);
  if (data.type === 'command') handleCommand(data.command);
});

window.addEventListener('storage', (event) => {
  if (event.key === STORAGE_KEY) {
    current = readSnapshot();
    paint();
  }
});

function handleCommand(command) {
  if (command === 'fullscreen') toggleFullscreen();
}

function send(command) {
  channel?.postMessage({ type: 'command', command });
}

async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch (err) {
    console.warn('[Presenter Pro] Fullscreen request error', err);
  }
}

document.querySelector('.output-controls')?.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-cmd]');
  if (!btn) return;
  const cmd = btn.dataset.cmd;
  if (cmd === 'fullscreen') toggleFullscreen();
  else if (cmd === 'close') window.close();
  else send(cmd);
});

document.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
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

  if (key === 'f') {
    event.preventDefault();
    toggleFullscreen();
  } else if (key === 'b' || event.key === 'MediaStop') {
    send('black');
  } else if (key === 'c' || event.key === 'MediaPlayPause') {
    send('clear');
  } else if (isNext) {
    event.preventDefault();
    send('next');
  } else if (isPrev) {
    event.preventDefault();
    send('prev');
  } else if (event.key === 'Escape' && document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
});

function hideHintSoon() {
  setTimeout(() => {
    if (hint) hint.style.opacity = '0';
  }, 3200);
}

// cursor auto-hide
let cursorTimer = null;
document.addEventListener('mousemove', () => {
  document.body.classList.add('show-cursor');
  clearTimeout(cursorTimer);
  cursorTimer = setTimeout(() => document.body.classList.remove('show-cursor'), 2200);
});

// Announce readiness to main window
setTimeout(() => channel?.postMessage({ type: 'output:ready' }), 100);

paint();
if (current?.slide) hideHintSoon();
if (window.lucide?.createIcons) window.lucide.createIcons();
