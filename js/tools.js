/* ============================================================
   Presenter Pro — tools & extensions
   Smart lyrics parser, backup/restore, metronome engine,
   and service run-sheet generator.
   ============================================================ */

import { uid } from './store.js';

/* ------------------------------------------------------------
   Smart Lyrics Importer & Stanza Parser
   Parses raw pasted songs (CCLI, SongSelect, ChordPro, or raw lyrics)
   into title, author, and formatted slide cards.
   ------------------------------------------------------------ */
export function parseSongLyrics(raw) {
  if (!raw || !raw.trim()) {
    return { title: 'Untitled Song', author: '', slides: [] };
  }

  const lines = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  let title = '';
  let author = '';
  let ccli = '';
  const remainingLines = [];

  // Extract header metadata if present (e.g. Title: ..., Author: ..., Artist: ...)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (/^title\s*[:=-]/i.test(line)) {
      title = line.replace(/^title\s*[:=-]\s*/i, '').trim();
    } else if (/^(author|artist|by|written by)\s*[:=-]/i.test(line)) {
      author = line.replace(/^(author|artist|by|written by)\s*[:=-]\s*/i, '').trim();
    } else if (/^ccli\s*[:=-]/i.test(line)) {
      ccli = line.replace(/^ccli\s*[:=-]\s*/i, '').trim();
    } else {
      remainingLines.push(lines[i]);
    }
  }

  // If title was not explicitly labeled, check if the first non-empty line looks like a title
  const firstNonEmptyIdx = remainingLines.findIndex((l) => l.trim().length > 0);
  if (!title && firstNonEmptyIdx !== -1) {
    const candidate = remainingLines[firstNonEmptyIdx].trim();
    // If it doesn't look like a stanza tag like [Verse 1]
    if (!candidate.startsWith('[') && !/^(verse|chorus|bridge|pre-chorus|intro|outro|tag|ending)/i.test(candidate)) {
      title = candidate;
      remainingLines.splice(firstNonEmptyIdx, 1);
    }
  }

  // Group into stanzas separated by blank lines or section tags
  const blocks = [];
  let currentLabel = '';
  let currentLyrics = [];

  const flushBlock = () => {
    if (currentLyrics.length > 0) {
      blocks.push({
        label: currentLabel || 'Slide',
        text: currentLyrics.join('\n').trim()
      });
      currentLyrics = [];
    }
  };

  const stanzaPattern = /^(?:\[|\(|)?(verse(?:\s*\d+)?|chorus(?:\s*\d+)?|bridge(?:\s*\d+)?|pre-chorus|intro|outro|tag|hook|interlude|refrain|ending)(?:\]|\)|:)?$/i;

  for (let line of remainingLines) {
    const trimmed = line.trim();

    // Strip ChordPro chord tags e.g. [G], [D/F#], [C2] if present in lyric lines
    const strippedLine = trimmed.replace(/\[([A-G][b#]?(?:m|maj|min|dim|aug|sus)?\d?(?:\/[A-G][b#]?)?)\]/g, '').trim();

    if (!trimmed) {
      flushBlock();
      currentLabel = '';
      continue;
    }

    const match = trimmed.match(stanzaPattern);
    if (match) {
      flushBlock();
      // Capitalize label nicely (e.g. Verse 1, Chorus, Bridge)
      let lbl = match[1].toLowerCase();
      lbl = lbl.replace(/\b\w/g, (c) => c.toUpperCase());
      currentLabel = lbl;
      continue;
    }

    // Normal lyric line
    currentLyrics.push(strippedLine || trimmed);
  }
  flushBlock();

  // If blocks have generic labels, number them smartly
  let verseCounter = 1;
  const slides = blocks.map((b) => {
    let lbl = b.label;
    if (lbl.toLowerCase() === 'verse') {
      lbl = `Verse ${verseCounter++}`;
    } else if (lbl === 'Slide') {
      lbl = `Verse ${verseCounter++}`;
    }
    return { label: lbl, text: b.text };
  });

  return {
    title: title || 'New Worship Song',
    author,
    ccli,
    slides: slides.length > 0 ? slides : [{ label: 'Verse 1', text: '' }]
  };
}

/* ------------------------------------------------------------
   Full Library Backup & Restore (JSON)
   ------------------------------------------------------------ */
export function exportLibraryJson(state) {
  const data = {
    app: 'Presenter Pro',
    version: '2.0',
    exportedAt: new Date().toISOString(),
    songs: state.songs || [],
    verses: state.verses || [],
    themes: state.themes || [],
    services: state.services || [],
    media: (state.media || []).map((m) => ({
      id: m.id,
      name: m.name,
      type: m.type,
      width: m.width,
      height: m.height,
      bytes: m.bytes,
      createdAt: m.createdAt
    })),
    prefs: state.prefs || {}
  };

  const jsonStr = JSON.stringify(data, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `PresenterPro-Backup-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function importLibraryJson(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const json = JSON.parse(e.target.result);
        if (!json || typeof json !== 'object') {
          return reject(new Error('Invalid backup file format.'));
        }
        resolve(json);
      } catch (err) {
        reject(new Error('Failed to parse JSON file: ' + err.message));
      }
    };
    reader.onerror = () => reject(new Error('Error reading backup file.'));
    reader.readAsText(file);
  });
}

/* ------------------------------------------------------------
   Service Run-Sheet / Order of Service Printer
   ------------------------------------------------------------ */
export function printServiceRunSheet(service, state) {
  if (!service) return;
  const win = window.open('', '_blank');
  if (!win) {
    alert('Please allow popups to open the printable service run sheet.');
    return;
  }

  const itemsHtml = (service.items || [])
    .map((item, idx) => {
      const slideCount = item.slides?.length || 0;
      const subtitle = item.subtitle ? ` · <span style="color:#666">${item.subtitle}</span>` : '';
      const notes = item.notes ? `<div style="font-size:12px;color:#555;margin-top:4px;">${item.notes}</div>` : '';
      return `
        <tr style="border-bottom: 1px solid #ddd;">
          <td style="padding: 10px 8px; font-weight: bold; width: 36px; color: #888;">${idx + 1}</td>
          <td style="padding: 10px 8px;">
            <div style="font-size: 15px; font-weight: 600; color: #111;">${item.title}${subtitle}</div>
            ${notes}
          </td>
          <td style="padding: 10px 8px; text-transform: uppercase; font-size: 11px; color: #666;">${item.type || 'Item'}</td>
          <td style="padding: 10px 8px; text-align: right; font-mono; font-size: 13px; color: #333;">${slideCount} slide${slideCount === 1 ? '' : 's'}</td>
        </tr>
      `;
    })
    .join('');

  const doc = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>${service.name} — Service Run Sheet</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 40px; color: #222; }
        .header { border-bottom: 2px solid #222; padding-bottom: 16px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: flex-end; }
        .title { font-size: 26px; font-weight: 800; margin: 0; }
        .date { font-size: 14px; color: #666; margin-top: 4px; }
        table { width: 100%; border-collapse: collapse; text-align: left; }
        th { text-transform: uppercase; font-size: 11px; letter-spacing: 0.1em; color: #777; border-bottom: 1px solid #aaa; padding: 8px; }
        .footer { margin-top: 36px; font-size: 11px; color: #888; text-align: center; border-top: 1px solid #eee; padding-top: 14px; }
        @media print {
          body { margin: 20px; }
          .no-print { display: none; }
        }
      </style>
    </head>
    <body>
      <div class="no-print" style="margin-bottom: 20px; display: flex; gap: 10px;">
        <button onclick="window.print()" style="padding: 8px 18px; background: #c9a227; border: none; font-weight: 600; cursor: pointer; border-radius: 6px;">Print Run Sheet</button>
        <button onclick="window.close()" style="padding: 8px 18px; background: #eee; border: 1px solid #ccc; cursor: pointer; border-radius: 6px;">Close</button>
      </div>

      <div class="header">
        <div>
          <h1 class="title">${service.name}</h1>
          <div class="date">${service.date || 'Worship Service Order'} ${service.notes ? ` · ${service.notes}` : ''}</div>
        </div>
        <div style="text-align: right; font-size: 12px; color: #555;">
          Presenter Pro Worship Suite
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Item &amp; Description</th>
            <th>Type</th>
            <th style="text-align: right;">Slides</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHtml || '<tr><td colspan="4" style="padding:20px;text-align:center;color:#888;">No items in this service yet.</td></tr>'}
        </tbody>
      </table>

      <div class="footer">
        Generated by Presenter Pro · Total service items: ${service.items?.length || 0}
      </div>
    </body>
    </html>
  `;

  win.document.write(doc);
  win.document.close();
}

/* ------------------------------------------------------------
   Web Audio API Metronome Engine & Tap Tempo
   ------------------------------------------------------------ */
class MetronomeEngine {
  constructor() {
    this.audioCtx = null;
    this.bpm = 120;
    this.isPlaying = false;
    this.beatsPerBar = 4;
    this.currentBeat = 0;
    this.timerId = null;
    this.tapTimes = [];
    this.onBeatListeners = new Set();
  }

  initAudio() {
    if (!this.audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.audioCtx = new AudioCtx();
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
  }

  setBpm(newBpm) {
    this.bpm = Math.max(30, Math.min(260, Math.round(newBpm)));
    if (this.isPlaying) {
      this.stop();
      this.start();
    }
  }

  tap() {
    const now = performance.now();
    this.tapTimes.push(now);
    if (this.tapTimes.length > 5) this.tapTimes.shift();

    if (this.tapTimes.length >= 2) {
      // Clear taps if paused for more than 2.5s
      const intervals = [];
      for (let i = 1; i < this.tapTimes.length; i++) {
        const diff = this.tapTimes[i] - this.tapTimes[i - 1];
        if (diff < 2500) intervals.push(diff);
      }
      if (intervals.length > 0) {
        const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
        const calculatedBpm = Math.round(60000 / avgInterval);
        this.setBpm(calculatedBpm);
        return calculatedBpm;
      }
    }
    return this.bpm;
  }

  playClick(isAccent = false) {
    this.initAudio();
    if (!this.audioCtx) return;

    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isAccent ? 1200 : 800, this.audioCtx.currentTime);

    gain.gain.setValueAtTime(1, this.audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.05);

    osc.connect(gain);
    gain.connect(this.audioCtx.destination);

    osc.start();
    osc.stop(this.audioCtx.currentTime + 0.05);
  }

  start() {
    if (this.isPlaying) return;
    this.initAudio();
    this.isPlaying = true;
    this.currentBeat = 0;

    const tick = () => {
      if (!this.isPlaying) return;
      const isAccent = this.currentBeat === 0;
      this.playClick(isAccent);
      this.onBeatListeners.forEach((fn) => fn(this.currentBeat, isAccent));
      this.currentBeat = (this.currentBeat + 1) % this.beatsPerBar;
    };

    tick();
    const intervalMs = (60 / this.bpm) * 1000;
    this.timerId = setInterval(tick, intervalMs);
  }

  stop() {
    this.isPlaying = false;
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  toggle() {
    if (this.isPlaying) this.stop();
    else this.start();
    return this.isPlaying;
  }

  onBeat(fn) {
    this.onBeatListeners.add(fn);
    return () => this.onBeatListeners.delete(fn);
  }
}

export const metronome = new MetronomeEngine();
