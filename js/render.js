/* ============================================================
   Presenter Pro — shared stage renderer
   Used by the live preview (index) and the projector (output).
   ============================================================ */

import { getVideoUrl } from './videos.js?v=6';

export const FONT_OPTIONS = [
  { id: 'Poppins', label: 'Poppins · Clean Sans', stack: '"Poppins", system-ui, sans-serif' },
  { id: 'Playfair Display', label: 'Playfair Display · Serif', stack: '"Playfair Display", Georgia, serif' },
  { id: 'Cinzel', label: 'Cinzel · Cinematic', stack: '"Cinzel", Georgia, serif' },
  { id: 'Montserrat', label: 'Montserrat · Modern', stack: '"Montserrat", sans-serif' },
  { id: 'Lora', label: 'Lora · Classic', stack: '"Lora", Georgia, serif' },
  { id: 'Bebas Neue', label: 'Bebas Neue · Bold Caps', stack: '"Bebas Neue", Impact, sans-serif' },
  { id: 'Inter', label: 'Inter · Neutral', stack: '"Inter", system-ui, sans-serif' }
];

export function fontStack(name) {
  return (FONT_OPTIONS.find((f) => f.id === name) || FONT_OPTIONS[0]).stack;
}

export const DEFAULT_THEME = {
  id: 'theme-midnight-gold',
  name: 'Midnight Gold',
  bg: { type: 'gradient', from: '#0B0D12', to: '#1B2230', angle: 150, image: null },
  text: {
    color: '#F8F5EC',
    font: 'Poppins',
    weight: 500,
    size: 6.4,
    align: 'center',
    uppercase: false,
    tracking: 0,
    shadow: 'soft',
    lineHeight: 1.2
  },
  accent: '#C9A227',
  layout: 'center',
  showLabel: true,
  showBrand: true
};

export const SEED_THEMES = [
  DEFAULT_THEME,
  {
    id: 'theme-ivory',
    name: 'Ivory Serif',
    bg: { type: 'solid', from: '#F5F0E6', to: '#EDE5D5', angle: 180, image: null },
    text: {
      color: '#1A1A1A',
      font: 'Playfair Display',
      weight: 600,
      size: 6,
      align: 'center',
      uppercase: false,
      tracking: 0,
      shadow: 'none',
      lineHeight: 1.24
    },
    accent: '#A9861D',
    layout: 'center',
    showLabel: true,
    showBrand: false
  },
  {
    id: 'theme-cinematic',
    name: 'Cinematic Nocturne',
    bg: { type: 'gradient', from: '#05060A', to: '#141826', angle: 200, image: null },
    text: {
      color: '#FFFFFF',
      font: 'Cinzel',
      weight: 500,
      size: 6.8,
      align: 'center',
      uppercase: true,
      tracking: 0.08,
      shadow: 'strong',
      lineHeight: 1.28
    },
    accent: '#D9B457',
    layout: 'center',
    showLabel: true,
    showBrand: true
  },
  {
    id: 'theme-ocean',
    name: 'Deep Ocean',
    bg: { type: 'gradient', from: '#0A2438', to: '#061420', angle: 135, image: null },
    text: {
      color: '#EAF6FF',
      font: 'Montserrat',
      weight: 500,
      size: 6,
      align: 'center',
      uppercase: false,
      tracking: 0.01,
      shadow: 'soft',
      lineHeight: 1.3
    },
    accent: '#6FB6D9',
    layout: 'center',
    showLabel: true,
    showBrand: true
  },
  {
    id: 'theme-lower-third',
    name: 'Broadcast Lower Third',
    bg: { type: 'gradient', from: '#111318', to: '#1C212C', angle: 90, image: null },
    text: {
      color: '#F8F5EC',
      font: 'Montserrat',
      weight: 500,
      size: 5,
      align: 'left',
      uppercase: false,
      tracking: 0,
      shadow: 'soft',
      lineHeight: 1.3
    },
    accent: '#E5CB7D',
    layout: 'lower-third',
    showLabel: true,
    showBrand: false
  },
  {
    id: 'theme-sanctuary',
    name: 'Sanctuary Rose',
    bg: { type: 'gradient', from: '#2A1420', to: '#0E0710', angle: 160, image: null },
    text: {
      color: '#FBEDEA',
      font: 'Lora',
      weight: 500,
      size: 6.2,
      align: 'center',
      uppercase: false,
      tracking: 0,
      shadow: 'soft',
      lineHeight: 1.26
    },
    accent: '#E0A38F',
    layout: 'center',
    showLabel: true,
    showBrand: true
  }
];

export function backgroundCss(theme, slide) {
  const bg = (theme && theme.bg) || DEFAULT_THEME.bg;
  const image = slide && slide.bgImage ? slide.bgImage : bg.image;
  if (image) {
    return `background-image: linear-gradient(180deg, rgba(0,0,0,0.35), rgba(0,0,0,0.45)), url("${image}")`;
  }
  if (bg.type === 'solid') return `background-color: ${bg.from || '#0B0D12'}`;
  if (bg.type === 'transparent') return 'background-color: transparent';
  return `background-image: linear-gradient(${bg.angle || 150}deg, ${bg.from || '#0B0D12'}, ${bg.to || '#1B2230'})`;
}

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Render a slide into a stage element.
 * @param {HTMLElement} el container (will be cleared)
 * @param {object} opts { slide, theme, blackout, clear }
 */
export function renderSlide(el, { slide, theme, blackout = false, clear = false, transition = 'slide' } = {}) {
  if (!el) return;
  if (el._ppObserver) {
    el._ppObserver.disconnect();
    el._ppObserver = null;
  }
  const t = normalizeTheme(theme);
  const previousStage = el.querySelector('.pp-stage');
  const fadeClear = clear && !!previousStage?.querySelector('.pp-inner');
  const slideVideo =
    !slide?.bgImage && slide?.bgVideoId
      ? { videoId: slide.bgVideoId, poster: slide.bgPoster || '', videoUrl: slide.bgVideoUrl || null }
      : null;
  const themeVideo = !slide?.bgImage && t.bg.type === 'video' && (t.bg.videoId || t.bg.videoUrl) ? t.bg : null;
  const videoCfg = slideVideo || themeVideo;
  const previousVideo = el.querySelector('video[data-pp-video]');
  const resumeAt =
    videoCfg && previousVideo && previousVideo.dataset.ppVideo === String(videoCfg.videoId || videoCfg.videoUrl || '')
      ? previousVideo.currentTime || 0
      : 0;
  const stage = document.createElement('div');
  stage.className = 'pp-stage';
  stage.style.setProperty('--pp-accent', t.accent);
  stage.style.setProperty('--pp-color', t.text.color);
  stage.style.setProperty('--pp-font', fontStack(t.text.font));
  stage.style.setProperty('--pp-weight', t.text.weight);
  stage.style.setProperty('--pp-size', t.text.size || 6.4);
  stage.style.setProperty('--pp-tracking', `${t.text.tracking}em`);

  if (blackout) {
    stage.innerHTML = '<div class="pp-bg" style="background-color:#000"></div>';
    el.replaceChildren(stage);
    return;
  }

  const bg = document.createElement('div');
  bg.className = 'pp-bg' + (videoCfg ? ' is-video' : slide?.bgImage || t.bg.image ? ' is-image' : '');
  bg.setAttribute(
    'style',
    videoCfg
      ? `background-image: linear-gradient(${t.bg.angle || 150}deg, ${t.bg.from || '#0B0D12'}, ${t.bg.to || '#1B2230'})`
      : backgroundCss(t, slide || {})
  );
  stage.appendChild(bg);

  const vignette = document.createElement('div');
  vignette.className = 'pp-vignette';
  stage.appendChild(vignette);

  const grain = document.createElement('div');
  grain.className = 'pp-grain-layer pp-grain';
  stage.appendChild(grain);

  if (!clear && slide) {
    const inner = document.createElement('div');
    const layout = t.layout || 'center';
    inner.className = `pp-inner align-${layout}`;
    const textAlign = t.text.align || (layout === 'lower-third' ? 'left' : 'center');
    inner.style.textAlign = textAlign;
    if (layout !== 'lower-third') {
      inner.style.alignItems = textAlign === 'left' ? 'flex-start' : textAlign === 'right' ? 'flex-end' : 'center';
    }
    const offsetY = Number(t.textOffsetY) || 0;
    if (offsetY) {
      inner.style.transform = `translateY(${offsetY}%)`;
    }

    const wrap = document.createElement('div');
    const transClass =
      transition === 'fade'
        ? ' is-fade'
        : transition === 'crossfade'
        ? ' is-crossfade'
        : transition === 'zoom'
        ? ' is-zoom'
        : transition === 'cut'
        ? ' is-cut'
        : '';
    wrap.className = 'pp-slide-in' + transClass;
    const maxW = Number(t.maxWidth);
    wrap.style.maxWidth = maxW ? `${maxW}%` : layout === 'lower-third' ? '86%' : '92%';
    wrap.style.width = layout === 'lower-third' ? 'auto' : '100%';
    wrap.style.textAlign = textAlign;

    if (layout === 'lower-third') {
      const lt = document.createElement('div');
      lt.className = 'pp-lower-third';
      lt.appendChild(buildLabel(t, slide));
      lt.appendChild(buildText(t, slide));
      wrap.appendChild(lt);
    } else {
      if (t.showLabel) wrap.appendChild(buildLabel(t, slide));
      wrap.appendChild(buildText(t, slide));
    }
    inner.appendChild(wrap);
    stage.appendChild(inner);
  }

  if (slide?.copyright) {
    const credit = document.createElement('div');
    credit.className = 'pp-copyright';
    credit.textContent = slide.copyright;
    stage.appendChild(credit);
  }

  el.replaceChildren(stage);
  if (videoCfg) attachVideo(bg, videoCfg, resumeAt);
  if (fadeClear && previousStage) {
    previousStage.classList.add('pp-stage-leaving');
    previousStage.setAttribute('aria-hidden', 'true');
    el.appendChild(previousStage);
    setTimeout(() => previousStage.remove(), 520);
  }

  // fit type immediately (rAF can be paused in hidden tabs) and re-fit on resize
  if (!clear && slide) {
    const textEl = stage.querySelector('.pp-text');
    fitText(stage, textEl, t);
    requestAnimationFrame(() => fitText(stage, textEl, t));
    // fallback for layouts that settle after fonts load or in hidden tabs
    setTimeout(() => fitText(stage, textEl, t), 120);
    if (typeof ResizeObserver !== 'undefined' && textEl) {
      const ro = new ResizeObserver(() => fitText(stage, textEl, t));
      ro.observe(stage);
      el._ppObserver = ro;
    }
  }
}

function attachVideo(bg, cfg, resumeAt = 0) {
  const video = document.createElement('video');
  video.className = 'pp-video';
  video.muted = true;
  video.loop = true;
  video.autoplay = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.setAttribute('muted', '');
  video.setAttribute('loop', '');
  video.setAttribute('autoplay', '');
  video.setAttribute('playsinline', '');
  video.dataset.ppVideo = String(cfg.videoId || cfg.videoUrl || '');
  if (cfg.poster) video.poster = cfg.poster;
  bg.appendChild(video);

  const shade = document.createElement('div');
  shade.className = 'pp-video-shade';
  bg.appendChild(shade);

  const fallback = () => {
    video.remove();
    if (cfg.poster) {
      bg.classList.add('is-image');
      bg.style.backgroundImage = `linear-gradient(180deg, rgba(0,0,0,0.35), rgba(0,0,0,0.45)), url("${cfg.poster}")`;
    }
  };

  video.addEventListener('error', fallback, { once: true });

  const source = cfg.videoUrl ? Promise.resolve(cfg.videoUrl) : getVideoUrl(cfg.videoId).catch(() => null);
  source
    .then((url) => {
      if (!url) {
        fallback();
        return;
      }
      if (resumeAt > 0) {
        video.addEventListener(
          'loadedmetadata',
          () => {
            try {
              video.currentTime = resumeAt;
            } catch {
              /* seeking not available yet */
            }
          },
          { once: true }
        );
      }
      video.src = url;
      const play = () => {
        video.muted = true;
        const attempt = video.play?.();
        if (attempt?.catch) attempt.catch(() => {});
      };
      video.addEventListener('loadeddata', play, { once: true });
      video.addEventListener('canplay', play, { once: true });
      play();
    })
    .catch(fallback);
}

function buildLabel(t, slide) {
  const label = document.createElement('div');
  label.className = 'pp-label';
  const text = (slide.label || '').trim();
  const isGenericTitle = /^title$/i.test(text);
  label.textContent = isGenericTitle ? '' : text;
  label.style.display = text && !isGenericTitle ? '' : 'none';
  // Scripture references look best with an adjustable and prominent label on the projector output
  const isScriptureRef =
    slide.itemType === 'scripture' ||
    /^[1-3]?\s*[A-Za-z]+(?:\s+[A-Za-z]+)?\s+\d+[:.]\d+/i.test(text) ||
    /^[1-3]?\s*[A-Za-z]+(?:\s+[A-Za-z]+)?\s+\d+$/i.test(text);
  if (isScriptureRef) {
    const rawSize = Number(t.scriptureLabelSize ?? t.prefs?.scriptureLabelSize ?? 3.8);
    const size = isNaN(rawSize) || rawSize <= 0 ? 3.8 : rawSize;
    label.classList.add('pp-label-scripture');
    label.style.setProperty('--pp-label-size', `${size}cqh`);
    label.style.fontSize = `${size}cqh`;
    label.style.fontWeight = '700';
    label.style.letterSpacing = '0.14em';
    label.style.marginBottom = '0.85em';
    label.style.opacity = '1';
  } else {
    label.style.setProperty('--pp-label-size', '2.2cqh');
    label.style.fontSize = '2.2cqh';
  }
  return label;
}

function buildText(t, slide) {
  const text = document.createElement('div');
  text.className = 'pp-text';
  if (t.text.uppercase) text.classList.add('is-uppercase');
  if (t.text.shadow === 'none') text.classList.add('shadow-none');
  else if (t.text.shadow === 'strong') text.classList.add('shadow-strong');
  else text.classList.add('shadow-soft');
  text.style.lineHeight = String(t.text.lineHeight || 1.2);
  text.textContent = slide.text || '';
  return text;
}

/** Shrink type until the block fits the safe area, keeping proportions identical at any size. */
function fitText(stage, textEl, theme) {
  if (!stage || !textEl) return;
  const h = stage.clientHeight;
  if (!h) return;
  const isLower = theme.layout === 'lower-third';
  const scale = Math.max(0.4, Math.min(2.2, Number(theme.textScale) || 1));
  const availH = h * (isLower ? 0.56 : 0.88);
  let size = h * ((theme.text.size || 6) / 100);

  const chars = (textEl.textContent || '').length;
  if (chars > 90) {
    const ratio = Math.sqrt(90 / chars);
    size *= Math.max(0.62, Math.min(1, ratio + 0.12));
  }

  size *= scale;
  textEl.style.fontSize = `${size}px`;

  let guard = 0;
  while (textEl.scrollHeight > availH && size > h * 0.016 && guard < 34) {
    size *= 0.94;
    textEl.style.fontSize = `${size}px`;
    guard++;
  }
}

export function normalizeTheme(theme) {
  const base = DEFAULT_THEME;
  return {
    ...base,
    ...theme,
    bg: { ...base.bg, ...(theme?.bg || {}) },
    text: { ...base.text, ...(theme?.text || {}) }
  };
}
