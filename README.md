# Presenter Pro

A premium worship presentation suite — a polished take on ProPresenter and EasyWorship. Built with **HTML, Tailwind CSS, vanilla JavaScript and Firebase Firestore**.

Songs, scripture, media backgrounds, themes and an ordered service queue, with a live preview panel, a separate projector output window, and a dedicated stage confidence monitor. Sign in with an email/password account to keep the whole library in Firestore and load it on another device.

---

## Run it

The app is fully static. Serve the folder over HTTP (ES modules and BroadcastChannel need an origin):

```bash
python -m http.server 5173
# open http://localhost:5173
```

Or use any static server (`npx serve .`, VS Code Live Server, etc.).

---

## Pro Features & Upgrades

### 1. Stage Display & Confidence Monitor (`stage.html`)
- Dedicated confidence display designed for pastors, worship teams, and musicians on stage.
- **Real-Time Wall Clock**: Prominent digital clock (HH:MM:SS AM/PM) at the top of the stage screen.
- **Speaker & Service Countdown Timer**: Visual countdown with color-coded warning cues (Green > Amber when < 2 mins > Flashing Red when overtime).
- **Current Slide Lyrics**: Extra-large, high-contrast, ultra-legible typography for stage viewing.
- **"Up Next" Preview Box**: Shows upcoming lyric slide so worship leaders never hesitate before a transition.
- **Private Stage Alerts**: Direct text messages from the sound booth to the stage (e.g. *"Pastor: 2 mins left"*, *"Band: Repeat Chorus"*).
- Instant multi-window sync via `BroadcastChannel` and `localStorage`.

### 2. Congregation & Nursery Alert System
- Broadcast nursery calls (e.g., *"Child #204 - Nursery"*) and church announcements (e.g., *"Vehicle lights left on"*).
- Target routing: Projector Screen (Congregation), Stage Display (Private), or Both.
- Animated non-intrusive alert pill on output with custom auto-dismiss timers (15s, 30s, 60s, or manual clear).

### 3. Integrated Service & Countdown Timers
- Live countdown clock and elapsed stopwatch engine.
- 1-click presets: 5-minute pre-service countdown, 10-minute pre-roll, 30-minute sermon timer, elapsed service stopwatch.
- Live ticking indicator on operator dashboard, stage display, and output screen.

### 4. Spotlight Command Palette (`Ctrl+K` / `⌘+K`)
- Production-grade floating search & action launcher.
- Lightning-fast fuzzy search across songs, scripture, services, and live cue commands.
- Trigger blackout, clear text, lower-third mode, timers, and alerts without touching the mouse.

### 5. Smart Lyrics & Stanza Importer
- Paste raw lyrics from CCLI, SongSelect, or websites.
- Intelligent parser auto-detects Title, Author, CCLI info, and separates stanzas into slides (`[Verse 1]`, `Chorus:`, `Bridge:`, etc.).
- Live preview before importing into the song editor with 1 click.

### 6. Full Library Backup & Restore (JSON Archive)
- Export complete presentation suite data (songs, scripture bookmarks, themes, services, and preferences) into a single downloadable `.json` file.
- Restore or migrate between church computers with 1 click.

### 7. Printable Service Run-Sheets & Cue Orders
- Generates clean, printer-friendly service schedules with song titles, slide counts, scripture readings, and AV notes for pastors and tech crew.

### 8. Worship Metronome & Tap Tempo
- Built-in zero-latency Web Audio API metronome (40 - 240 BPM).
- Tap Tempo button to lock in song BPM during rehearsal.
- Accent clicks on beat 1 with 4-beat visual flasher.

### 9. AI Songwriter (free Google Gemini)
- Drafts an original worship song — title, key, tempo and slide-by-slide lyrics — from a theme and an optional scripture reference.
- Open it from **Songs → AI Draft**, review the draft preview, then refine it in the normal song editor before saving.
- Setup: create a free key at [Google AI Studio](https://aistudio.google.com/apikey) and paste it into **Settings → AI Songwriter**. The key stays in this browser and requests go straight to Google; there is no backend in between.
- Runs on the Gemini free tier (`gemini-2.5-flash`), so Google's per-project rate limits apply. Lyrics are AI-generated — always review them before projecting.

### 10. Livestream Lower-Third Broadcast Mode
- One-click toggle in the live panel forces lower-third subtitle layout with transparent/chroma background for OBS, vMix, and ATEM switchers.

---

## Core Features

**Account library**
- Email/password sign-in and sign-out, with the session securely remembered by Firebase Authentication.
- Songs, services, themes, saved passages and media metadata are stored per account and reloaded from Firestore when you sign in on another device.
- Local-first cache with offline reliability.

**Library**
- Songs with title, per-song background/theme, and slide-by-slide lyrics.
- Slide labels (Verse 1, Chorus, Bridge…) with drag-and-drop reordering.
- Per-song image or MP4 video backgrounds.

**Scripture**
- Live passage lookup through the free [bible-api.com](https://bible-api.com) service (KJV, ASV, WEB, Darby, YLT).
- **NIV** through [API.Bible](https://api.bible/).
- Browse all 66 books, Genesis through Revelation with chapter navigation and verse range selection.

**Themes**
- Six premium presets (Midnight Gold, Ivory Serif, Cinematic Nocturne, Deep Ocean, Broadcast Lower Third, Sanctuary Rose).
- Full custom designer: gradient / solid / image / video backgrounds, font stacks, layout alignments, accents, and shadows.

**Live Output**
- Dual & Triple display support: Operator Dashboard, Projector Window (`output.html`), and Confidence Monitor (`stage.html`).
- Smooth transitions, fade-to-black, clear-text, and look-ahead "Up Next" preview.

---

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `→` / `Space` / `PageDown` | Next slide |
| `←` / `PageUp` | Previous slide |
| `B` | Blackout live output |
| `C` | Clear text (background loop stays active) |
| `F` | Fullscreen projector output |
| `Ctrl+K` / `⌘+K` | Spotlight command palette & quick search |
| `/` | Focus global library search |
| `?` | Keyboard shortcuts cheatsheet |
| `Esc` | Close dialogs, drawers or command palette |

---

## Windows & Displays Setup

1. Connect your projector and/or stage monitor to your PC/Mac.
2. In Windows Display Settings, choose **Extend these displays** (not Duplicate).
3. Click **Output** in Presenter Pro and drag `output.html` to the projector screen; press `F` for fullscreen.
4. Click **Stage Display** and drag `stage.html` to the confidence TV/monitor on stage; press `F` for fullscreen.
5. Control slides, timers, and alerts seamlessly from the main operator window.
