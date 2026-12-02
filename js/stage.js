/* ============================================================
   Presenter Pro — Stage Display (Confidence Monitor) Engine
   Provides a high-contrast, low-latency display for worship teams,
   singers, and speakers with current lyrics, up next lyrics,
   real-time clock, countdown speaker timer, and private stage alerts.
   ============================================================ */

const STORAGE_KEY = 'presenter-pro:live';

const wallClockEl = document.getElementById('wall-clock');
const stageTimerEl = document.getElementById('stage-timer');
const stageTimerLabelEl = document.getElementById('stage-timer-label');
const stageTimerWrapEl = document.getElementById('stage-timer-wrap');
const slideBadgeEl = document.getElementById('slide-badge');
const deckTitleEl = document.getElementById('deck-title');
const badgeBlackoutEl = document.getElementById('badge-blackout');
const badgeClearEl = document.getElementById('badge-clear');

const currentLabelEl = document.getElementById('current-label');
const currentTextEl = document.getElementById('current-text');
const nextLabelEl = document.getElementById('next-label');
const nextTextEl = document.getElementById('next-text');

const stageAlertEl = document.getElementById('stage-alert');
const stageAlertTextEl = document.getElementById('stage-alert-text');
const btnFullscreen = document.getElementById('btn-fullscreen');

let channel = null;
try {
  channel = new BroadcastChannel('presenter-pro:live');
} catch (err) {
  console.warn('[Presenter Pro] BroadcastChannel unavailable, using storage events.', err);
}

let current = readSnapshot();

function readSnapshot() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------
   Wall Clock & Timer Tick
   ------------------------------------------------------------ */
function updateClock() {
  const now = new Date();
  let hours = now.getHours();
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  if (wallClockEl) {
    wallClockEl.textContent = `${hours}:${minutes}:${seconds} ${ampm}`;
  }
}
setInterval(updateClock, 1000);
updateClock();

function formatTime(totalSec) {
  const isNegative = totalSec < 0;
  const absSec = Math.abs(totalSec);
  const m = Math.floor(absSec / 60);
  const s = absSec % 60;
  const str = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return isNegative ? `-${str}` : str;
}

function updateTimer(timer) {
  if (!stageTimerEl || !stageTimerWrapEl) return;
  if (!timer || timer.mode === 'none') {
    stageTimerEl.textContent = '--:--';
    stageTimerEl.className = 'font-mono text-2xl font-black text-slate-500 tracking-tight';
    stageTimerLabelEl.textContent = 'Timer Idle';
    stageTimerWrapEl.classList.remove('glow-red', 'glow-amber');
    return;
  }

  const remaining = timer.remainingSec ?? 0;
  stageTimerLabelEl.textContent = timer.label || (timer.mode === 'elapsed' ? 'Elapsed' : 'Countdown');
  stageTimerEl.textContent = formatTime(remaining);

  if (timer.mode === 'countdown') {
    if (remaining < 0) {
      // Overtime!
      stageTimerEl.className = 'font-mono text-2xl font-black text-red-500 tracking-tight glow-red';
    } else if (remaining <= 120) {
      // Less than 2 minutes warning
      stageTimerEl.className = 'font-mono text-2xl font-black text-amber-400 tracking-tight glow-amber';
    } else {
      // Normal
      stageTimerEl.className = 'font-mono text-2xl font-black text-emerald-400 tracking-tight';
    }
  } else {
    stageTimerEl.className = 'font-mono text-2xl font-black text-cyan-400 tracking-tight';
  }
}

/* ------------------------------------------------------------
   Render Stage State
   ------------------------------------------------------------ */
function paint() {
  const p = current;

  // Deck title & slide badge
  if (deckTitleEl) {
    deckTitleEl.textContent = p?.title || 'Presenter Pro';
  }
  if (slideBadgeEl) {
    if (p?.total) {
      slideBadgeEl.textContent = `Slide ${p.index + 1} / ${p.total}`;
    } else {
      slideBadgeEl.textContent = 'Slide -- / --';
    }
  }

  // Blackout / Clear badges
  if (badgeBlackoutEl) badgeBlackoutEl.classList.toggle('hidden', !p?.blackout);
  if (badgeClearEl) badgeClearEl.classList.toggle('hidden', !p?.clear);

  // Timer
  updateTimer(p?.timer);

  // Private Stage Alerts
  if (stageAlertEl && stageAlertTextEl) {
    const alert = p?.alert;
    if (alert && alert.active && (alert.target === 'all' || alert.target === 'stage')) {
      stageAlertTextEl.textContent = alert.text;
      stageAlertEl.classList.remove('hidden');
    } else {
      stageAlertEl.classList.add('hidden');
      stageAlertTextEl.textContent = '';
    }
  }

  // Current Slide
  if (currentTextEl && currentLabelEl) {
    if (p?.blackout) {
      currentLabelEl.textContent = 'BLACKOUT';
      currentTextEl.textContent = '— BLACKOUT ACTIVE —';
      currentTextEl.className = 'lyrics-current text-red-400/80 italic';
    } else if (p?.clear) {
      currentLabelEl.textContent = 'CLEAR';
      currentTextEl.textContent = '— TEXT CLEARED —';
      currentTextEl.className = 'lyrics-current text-amber-400/80 italic';
    } else if (p?.slide?.text) {
      currentLabelEl.textContent = p.slide.label || 'LYRICS';
      currentTextEl.textContent = p.slide.text;
      currentTextEl.className = 'lyrics-current text-slate-100';
    } else {
      currentLabelEl.textContent = '--';
      currentTextEl.textContent = 'Waiting for live content...';
      currentTextEl.className = 'lyrics-current text-slate-600 font-normal';
    }
  }

  // Up Next Slide
  if (nextTextEl && nextLabelEl) {
    if (p?.nextSlide?.text) {
      nextLabelEl.textContent = p.nextSlide.label || 'NEXT';
      nextTextEl.textContent = p.nextSlide.text;
      nextTextEl.className = 'lyrics-next text-slate-300';
    } else if (p?.slide) {
      nextLabelEl.textContent = 'END';
      nextTextEl.textContent = '— End of presentation —';
      nextTextEl.className = 'lyrics-next text-slate-600 italic';
    } else {
      nextLabelEl.textContent = '--';
      nextTextEl.textContent = 'Nothing queued';
      nextTextEl.className = 'lyrics-next text-slate-600';
    }
  }
}

function applyPayload(payload) {
  if (!payload) return;
  current = payload;
  paint();
}

channel?.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'state' && data.payload) applyPayload(data.payload);
});

window.addEventListener('storage', (event) => {
  if (event.key === STORAGE_KEY) {
    current = readSnapshot();
    paint();
  }
});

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
    console.warn('[Presenter Pro] Fullscreen error', err);
  }
}

btnFullscreen?.addEventListener('click', toggleFullscreen);

document.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'f') {
    event.preventDefault();
    toggleFullscreen();
  } else if (event.key === 'ArrowRight' || event.key === ' ' || event.key === 'PageDown') {
    event.preventDefault();
    send('next');
  } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
    event.preventDefault();
    send('prev');
  }
});

// Cursor auto-hide
let cursorTimer = null;
document.addEventListener('mousemove', () => {
  document.body.classList.add('show-cursor');
  clearTimeout(cursorTimer);
  cursorTimer = setTimeout(() => document.body.classList.remove('show-cursor'), 2000);
});

// Announce readiness
setTimeout(() => channel?.postMessage({ type: 'stage:ready' }), 100);

paint();
