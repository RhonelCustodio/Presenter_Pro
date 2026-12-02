/* ============================================================
   Presenter Pro — live presentation controller
   Owns the deck, current slide, blackout/clear, alerts,
   timers, and the broadcast bridge to output and stage windows.
   ============================================================ */

import { state, themeById } from './store.js?v=16';
import { renderSlide } from './render.js?v=16';
import { cloudPushLiveState, cloudClearLiveState } from './cloud.js?v=13';

const CHANNEL_NAME = 'presenter-pro:live';
const STORAGE_KEY = 'presenter-pro:live';

const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;

export const live = {
  deck: null, // { title, themeId, items: [{ type, title, subtitle, themeId, slides }] }
  index: 0,
  blackout: false,
  clear: false,
  lowerThird: false,
  themeOverrideId: null,
  autoAdvance: {
    enabled: false,
    intervalSec: 8,
    loop: true
  },
  alert: null, // { id, text, target: 'all'|'output'|'stage', active, autoDismissSec, createdAt }
  timer: {
    mode: 'none', // 'none' | 'countdown' | 'elapsed'
    label: 'Countdown',
    durationSec: 300,
    remainingSec: 300,
    running: false,
    startedAt: 0
  }
};

const listeners = new Set();
let outputWin = null;
let stageWin = null;
let alertTimerId = null;
let countdownInterval = null;
let autoAdvanceTimer = null;

export function onLive(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  listeners.forEach((fn) => {
    try {
      fn(live);
    } catch (err) {
      console.error(err);
    }
  });
}

export function flatten(deck = live.deck) {
  if (!deck) return [];
  const slides = [];
  deck.items.forEach((item, itemIndex) => {
    const itemSlides = item.slides?.length ? item.slides : [{ label: '', text: '' }];
    itemSlides.forEach((slide, slideIndex) => {
      slides.push({
        ...slide,
        itemType: item.type,
        itemTitle: item.title,
        itemSubtitle: item.subtitle,
        themeId: slide.themeId || item.themeId || deck.themeId,
        itemIndex,
        slideIndex
      });
    });
  });
  return slides;
}

export function isActive() {
  return !!live.deck && flatten().length > 0;
}

export function currentThemeId() {
  if (live.themeOverrideId) return live.themeOverrideId;
  const slides = flatten();
  const slide = slides[live.index];
  return slide?.themeId || state.prefs.defaultThemeId;
}

export function payload() {
  const slides = flatten();
  const slide = slides[live.index] || null;
  const next = slides[live.index + 1] || null;
  const p = state.prefs || {};
  const baseTheme = themeById(currentThemeId());
  const resolvedLayout = live.lowerThird ? 'lower-third' : (p.outputTextPosition || baseTheme.layout || 'center');
  const theme = {
    ...baseTheme,
    layout: resolvedLayout,
    textScale: Number(p.outputTextScale) || 1,
    maxWidth: Number(p.outputMaxWidth) || (resolvedLayout === 'lower-third' ? 86 : 92),
    textOffsetY: Number(p.outputTextOffsetY) || 0,
    text: {
      ...(baseTheme.text || {}),
      ...(p.outputFont ? { font: p.outputFont } : {}),
      ...(p.outputTextAlign ? { align: p.outputTextAlign } : {}),
      ...(Number(p.outputLineHeight) > 0 ? { lineHeight: Number(p.outputLineHeight) } : {})
    },
    scriptureLabelSize: p.scriptureLabelSize || 3.8
  };

  return {
    slide: slide
      ? {
          text: slide.text,
          label: slide.label,
          itemType: slide.itemType || null,
          itemTitle: slide.itemTitle || null,
          bgImage: slide.bgImage || null,
          bgVideoId: slide.bgVideoId || null,
          bgPoster: slide.bgPoster || null,
          copyright: slide.copyright || null
        }
      : null,
    nextSlide: next
      ? {
          text: next.text,
          label: next.label,
          bgImage: next.bgImage || null,
          bgPoster: next.bgPoster || null
        }
      : null,
    theme,
    blackout: live.blackout,
    clear: live.clear,
    lowerThird: live.lowerThird,
    alert: live.alert && live.alert.active ? live.alert : null,
    timer: { ...live.timer },
    index: live.index,
    total: slides.length,
    transition: state.prefs.transition || 'slide',
    title: live.deck?.title || '',
    updatedAt: Date.now()
  };
}

export function sync() {
  const p = payload();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch (err) {
    console.warn('[Presenter Pro] live snapshot skipped', err);
  }
  channel?.postMessage({ type: 'state', payload: p });
  // Push to cloud so other logged-in devices (phone remote) can follow along
  cloudPushLiveState({ ...p, active: true });
  emit();
}

export function setDeck(deck, index = 0) {
  stopAutoAdvance(false);
  live.deck = deck;
  live.blackout = false;
  live.clear = false;
  live.themeOverrideId = null;
  live.index = Math.max(0, Math.min(index, Math.max(0, flatten(deck).length - 1)));
  sync();
}

export function stop() {
  stopAutoAdvance(false);
  live.deck = null;
  live.index = 0;
  live.blackout = false;
  live.clear = false;
  live.themeOverrideId = null;
  sync();
  cloudClearLiveState(); // mark session ended on cloud
}

export function setThemeOverride(themeId) {
  live.themeOverrideId = themeId || null;
  sync();
}

export function updateCurrentSlide({ label, text } = {}) {
  const slides = flatten();
  const current = slides[live.index];
  if (!current || !live.deck) return null;
  const item = live.deck.items?.[current.itemIndex];
  const targetSlide = item?.slides?.[current.slideIndex];
  if (!targetSlide) return null;
  if (typeof label === 'string') targetSlide.label = label;
  if (typeof text === 'string') targetSlide.text = text;
  sync();
  return { item, slideIndex: current.slideIndex, slide: targetSlide };
}

function scheduleAutoAdvance() {
  if (autoAdvanceTimer) {
    clearInterval(autoAdvanceTimer);
    autoAdvanceTimer = null;
  }
  if (!live.autoAdvance.enabled) return;
  const ms = Math.max(2000, (Number(live.autoAdvance.intervalSec) || 8) * 1000);
  autoAdvanceTimer = setInterval(() => {
    const total = flatten().length;
    if (!total || live.blackout) {
      stopAutoAdvance();
      return;
    }
    if (live.index < total - 1) {
      live.index += 1;
      live.clear = false;
      sync();
    } else if (live.autoAdvance.loop) {
      live.index = 0;
      live.clear = false;
      sync();
    } else {
      stopAutoAdvance();
    }
  }, ms);
}

export function stopAutoAdvance(shouldEmit = true) {
  if (autoAdvanceTimer) {
    clearInterval(autoAdvanceTimer);
    autoAdvanceTimer = null;
  }
  if (live.autoAdvance.enabled) {
    live.autoAdvance.enabled = false;
    if (shouldEmit) emit();
  }
}

export function toggleAutoAdvance() {
  if (!isActive()) return false;
  live.autoAdvance.enabled = !live.autoAdvance.enabled;
  if (live.autoAdvance.enabled) scheduleAutoAdvance();
  else stopAutoAdvance(false);
  emit();
  return live.autoAdvance.enabled;
}

export function setAutoAdvanceInterval(sec) {
  live.autoAdvance.intervalSec = Math.max(2, Math.min(120, Number(sec) || 8));
  if (live.autoAdvance.enabled) scheduleAutoAdvance();
  emit();
}

export function goTo(index) {
  const total = flatten().length;
  if (!total) return;
  live.index = Math.max(0, Math.min(index, total - 1));
  live.clear = false;
  sync();
}

export function next() {
  const total = flatten().length;
  if (!total) return;
  if (live.index >= total - 1) return;
  live.index += 1;
  live.clear = false;
  sync();
}

export function prev() {
  if (!flatten().length) return;
  live.index = Math.max(0, live.index - 1);
  live.clear = false;
  sync();
}

export function toggleBlack() {
  live.blackout = !live.blackout;
  if (live.blackout) stopAutoAdvance(false);
  sync();
}

export function toggleClear() {
  const slide = flatten()[live.index];
  if (slide?.itemType === 'media' && slide?.bgVideoId) return;
  live.clear = !live.clear;
  sync();
}

export function toggleLowerThird() {
  live.lowerThird = !live.lowerThird;
  sync();
}

/* ------------------------------------------------------------
   Alerts / Nursery Calls
   ------------------------------------------------------------ */
export function setAlert({ text, target = 'all', autoDismissSec = 30 }) {
  if (!text || !text.trim()) {
    clearAlert();
    return;
  }
  if (alertTimerId) {
    clearTimeout(alertTimerId);
    alertTimerId = null;
  }
  live.alert = {
    id: `alt-${Date.now()}`,
    text: text.trim(),
    target, // 'all' | 'output' | 'stage'
    active: true,
    autoDismissSec,
    createdAt: Date.now()
  };
  sync();

  if (autoDismissSec > 0) {
    alertTimerId = setTimeout(() => {
      clearAlert();
    }, autoDismissSec * 1000);
  }
}

export function clearAlert() {
  if (alertTimerId) {
    clearTimeout(alertTimerId);
    alertTimerId = null;
  }
  if (live.alert) {
    live.alert = null;
    sync();
  }
}

/* ------------------------------------------------------------
   Service Timers & Countdowns
   ------------------------------------------------------------ */
export function startTimer({ durationSec = 300, label = 'Countdown', mode = 'countdown' } = {}) {
  stopTimerInterval();
  live.timer = {
    mode,
    label,
    durationSec,
    remainingSec: durationSec,
    running: true,
    startedAt: Date.now()
  };
  runTimerInterval();
  sync();
}

export function pauseTimer() {
  if (!live.timer.running) return;
  stopTimerInterval();
  live.timer.running = false;
  sync();
}

export function resumeTimer() {
  if (live.timer.running || live.timer.mode === 'none') return;
  live.timer.running = true;
  runTimerInterval();
  sync();
}

export function resetTimer() {
  stopTimerInterval();
  live.timer.remainingSec = live.timer.durationSec;
  live.timer.running = false;
  sync();
}

export function stopTimer() {
  stopTimerInterval();
  live.timer.mode = 'none';
  live.timer.running = false;
  live.timer.remainingSec = 0;
  sync();
}

export function adjustTimer(seconds) {
  live.timer.remainingSec = Math.max(0, (live.timer.remainingSec || 0) + seconds);
  sync();
}

function stopTimerInterval() {
  if (countdownInterval) {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }
}

function runTimerInterval() {
  stopTimerInterval();
  countdownInterval = setInterval(() => {
    if (!live.timer.running) return;
    if (live.timer.mode === 'countdown') {
      live.timer.remainingSec -= 1;
      // Let it go negative for overtime detection on stage
    } else if (live.timer.mode === 'elapsed') {
      live.timer.remainingSec += 1;
    }
    sync();
  }, 1000);
}

/* ------------------------------------------------------------
   Windows management
   ------------------------------------------------------------ */
export function renderPreview(el) {
  const p = payload();
  renderSlide(el, {
    slide: p.slide,
    theme: p.theme,
    blackout: p.blackout,
    clear: p.clear,
    transition: p.transition
  });
}

export function openOutput() {
  if (outputWin && !outputWin.closed) {
    outputWin.focus();
    sync();
    return outputWin;
  }
  outputWin = window.open('./output.html', 'presenter-pro-output', 'popup=yes,width=1280,height=720');
  if (outputWin) {
    sync();
    setTimeout(sync, 400);
    setTimeout(sync, 1000);
  }
  return outputWin;
}

export function outputIsOpen() {
  return !!outputWin && !outputWin.closed;
}

export function openStageDisplay() {
  if (stageWin && !stageWin.closed) {
    stageWin.focus();
    sync();
    return stageWin;
  }
  stageWin = window.open('./stage.html', 'presenter-pro-stage', 'popup=yes,width=1280,height=720');
  if (stageWin) {
    sync();
    setTimeout(sync, 400);
    setTimeout(sync, 1000);
  }
  return stageWin;
}

export function stageIsOpen() {
  return !!stageWin && !stageWin.closed;
}

export function sendCommand(command) {
  channel?.postMessage({ type: 'command', command });
}

if (channel) {
  channel.addEventListener('message', (event) => {
    const data = event.data || {};
    if (data.type === 'output:ready' || data.type === 'stage:ready') {
      sync();
      return;
    }
    if (data.type !== 'command') return;
    switch (data.command) {
      case 'next':
        next();
        break;
      case 'prev':
        prev();
        break;
      case 'black':
        toggleBlack();
        break;
      case 'clear':
        toggleClear();
        break;
      case 'lower-third':
        toggleLowerThird();
        break;
      case 'timer:start':
        if (data.options) startTimer(data.options);
        else resumeTimer();
        break;
      case 'timer:pause':
        pauseTimer();
        break;
      case 'timer:reset':
        resetTimer();
        break;
      case 'alert:clear':
        clearAlert();
        break;
      default:
        break;
    }
  });
}
