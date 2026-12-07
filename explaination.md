# Codebase Documentation: Pena — Highlighter, Notes & Web Capture (`v1.1.0`)

This document provides a systematic architectural and technical overview of **Pena** (*"Pen"* in Malay), a 100% local-first, zero-build Chrome Extension (Manifest V3) for web highlighting and redaction, pinned rich-text sticky notes, screenshot capture & annotation, direct tab recording with local MP4/GIF export, whole-page Light/Dark theming, universal Unicode text formatting, and timezone meeting planning.

---

## 1. Project Purpose & Feature Suite

Pena runs on standard web pages (`http://*/*` and `https://*/*`) with zero remote backend servers, zero cloud-storage dependencies, and zero post-DOM-load layout shift on host pages:

1. **Resilient Multi-Strategy Web Highlighter, #Tags, Blur/Solid/Match-BG Censor & Multi-Layer Workspaces**:
   - Highlight text across complex nested inline tags (`<strong>`, `<a>`, `<code>`, `<li>`) via `modules/anchorEngine.js` (`wrapRangeSafely()` + 4-tier restoration: DOM XPath/CSS → 64-char `TextQuoteSelector` + position proximity → fuzzy trigram/word `>= 0.72` `changed` detection retaining `originalText` → `orphaned` after settle window).
   - **Popup Bar v2** (Shadow DOM + Top Layer `popover="manual"` across 4 styles: **Morphing Pill**, **Radial Wheel**, **Margin Rail**, and **Quick-Stamp**), 6 customizable semantic **Color Meanings** (`Amber` Key Idea, `Emerald` Evidence, `Sky` Definition, `Violet` Reference, `Rose` Question, `Slate` Action), inline `#tag` chips, drift diff pill, and 1-click **Inline Note ↔ Pinned Sticky Note** conversion.
   - **Blur / Solid / Match-BG Redaction**: Mask sensitive text in place with hover-to-peek and a global **Screenshot-Safe Lock Blurs** toggle (`hl_censor_lock`).
   - **Multi-Layer Workspaces**: Separate highlights and sticky notes into named per-page layers with non-blocking inline dark-glass rename/create/delete + 6.5s Undo toast, automatic cross-layer switching, and orphan-free layer deletion.
   - Per-site Highlighter disable (`exl_hl_disabled_domains`) keeps Capture, Sticky Notes, and the Side Panel active even on pages where text highlighting is turned off.
2. **Offline & Live Reader View, Local Page Snapshots & Word-Level Diffs**:
   - Auto-saves sanitized local snapshots (`page_versions` in extension-origin `LocalDb` v3 with `unlimitedStorage`) on highlight via `modules/articleExtractor.js`, deduplicating identical `contentHash` captures and protecting user privacy with `modules/sensitivePageGuard.js` (auto-skips banking, webmail, medical portals, login/checkout URLs, password/CC forms, and user-excluded domains).
   - Non-destructively detects live page changes on revisit (`pendingLiveSnapshot`) and provides word-level LCS diffs (`modules/passageDiff.js`) in the Side Panel Diff Drawer & Reader View with **Keep Original**, **Update Saved Version**, or **Keep Both (`v2`)** actions.
   - **Pena Reader (`reader.html` / `reader.css` / `reader.js`)**: Opens archived snapshots 100% offline or extracts live tabs with Dark / Light / Sepia themes, width/font/line-height controls, live highlighting synced back to `chrome.storage.local` + `LocalDb`, Page Summary Note editor, and Per-Page Markdown / Archival HTML exports.
3. **Unified Pena Indigo Design System, Pena Moments & Capability Collections**:
   - Canonical `--pena-*` tokens (`#0b0f19` canvas, `#131724` surface, `#4f46e5`/`#6366f1`/`#818cf8` Pena Indigo), monochrome SVGs, `:focus-visible`, `@media (prefers-reduced-motion: reduce)`, and compositor-only motion across every extension surface.
   - `shared/reward-{styles,catalogue,controller}.js` delivers tasteful micro-celebrations (**Ink Sweep**, **Safe Seal**, **Note Unfold**, **Capture to Shots**, **Recording Resolve**, **Workspace Secured**, **Pena Constellation**) plus private local **Capability Collections** (`Discover`, `Master`, `Organise`).
2. **Floating Corner Menu v2 & Optional Dark-Glass Top Banner**:
   - Default non-intrusive **Floating Corner Menu v2** (`#pena-floating-corner-host`) in Shadow DOM with 4 visual patterns (**Morphing Card**, **Speed Dial Stack**, **Radial Arc**, **Expanding Pill**), idle translucency (`opacity: 0.38`) with an animated Pena gradient, hover/click trigger modes, hide-on-scroll, and a 2×2 `.fc-footer-utils` bar (`Pin Banner`, `Disable HL`, per-site `Move Left/Right`, and per-site `Hide Here` with Undo).
   - Optional **Top Banner** (`#exl-hl-banner`) is created lazily only when explicitly pinned for a site/URL and exposes Highlight, Censor, 11 circular swatches, dark-glass Layers dropdown, Add Note, Bookmark, 5-mode Capture split dropdown, Record/Stop, Page Theme cycler, and Side Panel.
3. **Rich-Text Sticky Notes v2**:
   - Stacked dark-glass Options Dock + Content Card (`min-width: 180px`), idle semi-transparency (`0.42`), fading options dock with hover bridge, collapsed hover-peek (`height: fit-content`), expandable color swatches, rich-text formatting toolbar (expanded state only), image paste, cross-tab `BroadcastChannel` sync, **Scrollable Area Pinning** (`data-pin-mode="element"` with live scroll tracking & clipping), and bidirectional Highlight linking.
4. **Screenshot Capture & Dark-Glass Annotation Studio**:
   - 5 capture modes: **Area (Region)**, **Visible Screen**, **Scrollable Area**, **Full Page** (stitched via paced `captureVisibleTab` with clamped final-slice offset, sticky→static normalization, top-fixed-header slice-0 preservation, and bottom-chatbox suppression), and **Force Full Page** (auto-scroll lazy-load hydration), with `html2canvas` fallback.
   - Dark-glass **Fabric.js Annotation Studio** (`#exl-annotation-modal`) featuring full parity between **Highlight** and **Redact** (**Pixelate**, **Gaussian Blur**, **Solid** across **Rectangle**, **Scroll-to-Twist Ruler**, and **Handsfree** shapes), drag-to-draw **Box**, **Circle/Ellipse**, **Arrow**, **Text**, **Numbered Callout**, **Draw**, and **Select** with live sliders, precision steppers, explicit parameter readouts, and keyboard/wheel shortcuts.
5. **Direct Tab Recording & Local Export (`WEBM` / `MP4` / `GIF`)**:
   - Captures the active tab via `chrome.tabCapture.getMediaStreamId` + `offscreen.html`/`offscreen.js` (with `AudioContext.destination` passthrough so tab audio is never muted and `#pena-recording-pill` synced across reloads via `GET_TAB_RECORDING_STATUS`).
   - Stores binary video `Blob`s in extension-origin IndexedDB (`LocalDb` `DB_VERSION = 2`, `recordings` store) with lightweight `chrome.storage.local` metadata, inline `<video controls>` playback, fullscreen `video-player.html` tab, and 100% local `MP4` / `GIF` (20s cap, pure-JS `GIF89a`) export.
6. **Whole-Page 3-Tier Light ↔ Dark Theme Engine & Smart Mismatch Prompt**:
   - `modules/theme-engine.js` loads at `document_start` using the decoupled `tm_*` namespace (`tm_global_mode`, `tm_site_overrides`) and applies a 3-tier pipeline (**Tier 1** Native `prefers-color-scheme`, **Tier 2** Perceptual OKLCH variables & elements with WCAG contrast checks, **Tier 3** Fast Filter fallback with media/Shadow-DOM double-invert protection) while remaining a strict no-op in `auto` mode.
   - `modules/theme-mismatch-prompt.js` surfaces a Shadow DOM ambient toast only when non-censor highlights clash with a page's current polarity.
7. **Unified Side Panel (`sidepanel.html`), Bookmarks & Full-Workspace Backup**:
   - 6 primary tabs (**Notes**, **Sticky Notes**, **Highlights**, **Bookmarks**, **Shots**, **Videos**) plus header shortcuts for **Settings** (gear toggle), **World Clock**, and the live **Walkthrough**.
   - Canonical Bookmarks (`exl_bookmarks_v1` / `exl_bookmark_collections_v1`) with auto-ensured `General` collection, scope/collection filters, inline edit, and orphan-free delete.
   - Unified `pena-workspace-v2` **Export / Import** (`JSON`, `MD`, `TXT`, `XML`) shared by Popup Backup and Side Panel Settings, plus optional Chrome Built-in AI (`utils/ai.js`).
8. **Universal Unicode Text Formatter**:
   - Formats selected text into Unicode styles (𝗕𝗼𝗹𝗱, 𝘐𝘵𝘢𝘭𝘪𝘤, 𝐒𝐞𝐫𝐢𝐟, 𝙲𝚘𝚍𝚎, etc.), case conversions, and symbols via right-click context menu or opt-in keyboard shortcuts using O(1) lookup tables (`modules/textFormatter.js`).
   - Safe for managed rich editors (LinkedIn/Quill `.ql-editor`, Lexical, ProseMirror, Draft.js) via `contextmenu` cloned `Range` snapshotting + `document.execCommand('insertText')` (preserving native `Ctrl+Z` undo) → `ClipboardEvent('paste')` → `Range` + `InputEvent`, and native prototype `.value` setters for `<input>`/`<textarea>`.
9. **Embedded & Standalone World Clock & Meeting Planner**:
   - Dynamic `popup.html` (`420px` default width expanding to `760px` on the `Clock` tab via `worldclock-embed.js`) plus standalone `worldclock.html`.
   - Zero-build Preact + HTM + D3 Mercator solar day/night map, 24h draggable Meeting Timeline, unified drag-to-reorder timezone list, hover-between `(+)` Add Timezone inserter, persistent 12h/24h toggle, and live copy-format preview chips.
10. **Style Studio, Interactive Walkthrough & GitHub Pages**:
    - First-install/update Style Studio (`updated.html?reason=install|update` and `playground.html`, powered by `pages/studio.js`) with live Blur/Solid/Match-BG censoring, Lock Blurs, hover-note tooltips, Sticky Note preview, and 4-pattern Floating Corner sandbox.
    - CSP-clean 8-station Interactive Walkthrough (`walkthrough.html`/`walkthrough.js`) synced to GitHub Pages (`docs/`, live at `https://sifary.github.io/pena-chrome-extension/`).

---

## 2. Directory & File Structure

Pena is a **zero-build** Chrome Extension (no Webpack/Vite/Tailwind build step) authored in classic MV3 content/service-worker scripts (`IIFE`/`window.PenaV2`), native ES Modules for extension pages (`preact-modules/`), HTML5, CSS3, and vendored local libraries.

```text
extension758/
├── manifest.json                   # MV3 manifest (v1.1.0, min Chrome 116, unlimitedStorage, strict CSP, scoped http/https, dynamic WAR)
├── background.js                   # Service worker (context menus w/ frameId, tabCapture+offscreen, LocalDb v3 snapshots/diffs/storage, Reader/SidePanel routing)
├── content_script_highlighter.js   # Main content-script orchestrator (Floating Corner v2 + Reader action, lazy Top Banner, inline layer/bookmark composers, SPA sync)
├── popup.html / popup.js           # Extension popup (420px Actions/Sites/Features/Backup + Reader/Recap/Backup Reminder <-> 760px embedded World Clock)
├── sidepanel.html / sidepanel.js   # Unified Side Panel (Searchable Library, Diff Drawer, Storage Manager, Daily Recap, Color Meanings, Capability Collections)
├── reader.html / .css / .js        # Offline & Live Reader View (Dark/Light/Sepia, typography prefs, live highlight sync, version diffs, archival export)
├── styles.css                      # Side Panel dark-glass stylesheet (--pena-* tokens, compositor-only motion)
├── offscreen.html / offscreen.js   # MV3 offscreen document for active-tab MediaRecorder + AudioContext passthrough + LocalDb blob writes
├── video-player.html / .js         # Extension fullscreen video player & local WEBM/MP4/GIF exporter
├── worldclock.html / .js           # Standalone World Clock & Meeting Planner (Preact + HTM + D3)
├── worldclock-embed.js             # Embedded popup World Clock controller (dynamic 760px width)
├── updated.html / playground.html  # Welcome / Release Notes & Style Studio (shared pages/studio.js + pages/studio.css)
├── walkthrough.html / .js          # CSP-clean 8-station interactive walkthrough (source synced to docs/)
├── privacy-policy.html             # Local-first privacy policy (source synced to docs/)
├── AGENTS.md                       # Workspace engineering rules & invariants
├── CHROMEWEBSTORE.md               # CWS listing copy, permission justifications & Enhanced Safe Browsing checklist
├── README.md                       # GitHub repo overview & GitHub Pages (/docs) activation guide
├── BACKLOG.md / fixes.md           # Backlog tracker & historical engineering fix log
├── explaination.md                 # This architectural documentation
│
├── modules/                        # Classic IIFE feature modules loaded by content scripts & service worker
│   ├── theme-engine.js             # document_start 3-tier Light/Dark Theme Engine (tm_* namespace)
│   ├── theme-mismatch-prompt.js    # Shadow DOM smart highlight-polarity mismatch prompt
│   ├── highlighter.js              # Text selection, Popup Bar v2 wiring, Blur/Solid/Match-BG censor & persistence
│   ├── stickyNotes.js              # Stacked Sticky Notes v2, scrollable-area pinning, BroadcastChannel sync
│   ├── bookmarkManager.js          # Canonical exl_bookmarks_v1 / exl_bookmark_collections_v1 manager
│   ├── layerManager.js             # Per-URL annotation layers & orphan-free layer deletion
│   ├── noteKeyboardBlocker.js      # Shields sticky note typing from host-page hotkeys
│   ├── screenshotManager.js        # 5-mode capture, stitched full-page, Fabric.js dark-glass Studio
│   ├── recordingManager.js         # Tab recording coordinator, #pena-recording-pill reload sync, fallback getDisplayMedia
│   ├── textFormatter.js            # O(1) Unicode style lookup tables, case conversion & symbol maps
│   ├── contextMenuHandler.js       # Safe Quill/LinkedIn/Lexical contenteditable & input/textarea formatter
│   ├── keyboardShortcuts.js        # Opt-in formatting shortcuts (delegates replacement to ContextMenuHandler)
│   ├── localDb.js                  # IndexedDB v2 wrapper (ExLibrisLocalDB: highlights, notes, bookmarks, collections, settings, recordings)
│   ├── storageQuotaManager.js      # chrome.storage.local quota monitor & breakdown
│   ├── dataMigration.js            # Storage schema migrations
│   ├── settingsManager.js          # chrome.storage.sync preferences manager
│   ├── siteActivationManager.js    # Per-domain banner activation helper
│   ├── highlightsSidepanel.js      # Legacy in-page fallback drawer (used only if native Side Panel unavailable)
│   ├── debounceUtils.js / logger.js
│   └── styles/highlighter.css      # Content-script styles (zero host html/body layout overrides, exl-hl-* prefixed keyframes)
│
├── shared/                         # Shared MV3 v2 UI primitives (window/self.PenaV2)
│   ├── v2-constants.js             # Shared color tokens, Popup Bar defaults & storage keys
│   ├── highlighter-overlay.js      # Shadow DOM + Top Layer Popup Bar v2 (4 manifestations + hover notes + censor controls)
│   ├── floating-config.js          # Floating Corner v2 config schema & per-site corner/disable helpers
│   ├── floating-menu-styles.js     # Shadow DOM CSS for all 4 Floating Corner patterns + animated Pena gradient
│   └── floating-menu-renderer.js   # Framework-agnostic renderer for Floating Corner v2 (used in live pages & Studio)
│
├── pages/                          # Style Studio scripts & styles (updated.html / playground.html)
│   ├── studio.js                   # StudioHighlightEngine (.studio-censor spans, Lock Blurs, Hover Notes, To Sticky, FAB preview)
│   └── studio.css                  # Style Studio dark/light stylesheet
│
├── preact-modules/                 # Zero-build native ES Module World Clock UI (extension pages only)
│   ├── preact-setup.js / hooks.js / icons.js / lib-utils.js / toast.js
│   ├── WorldMap.js                 # D3 Mercator solar day/night world map
│   ├── worldclock-tailwind.css     # Explicit zero-build utility CSS for Preact World Clock components
│   ├── components/                 # TimeConverter, MeetingScheduler, CopyActions, TimezoneInsertSlot, GlobalSyncModal, StatusDot
│   ├── ui/                         # Native dark-glass primitives (select, button, dialog, popover, tabs, toast, etc.)
│   └── lib/                        # Vendored ESM libs (preact, htm, d3, topojson-client, countries-110m.json, date-fns, date-fns-tz, cities-data)
│
├── utils/                          # Extension-page & service-worker utilities
│   ├── storage.js                  # chrome.storage.local page-notes wrapper (notes_map)
│   ├── export-import.js            # Unified pena-workspace-v2 full-workspace JSON/MD/TXT/XML backup & restore
│   ├── gif-encoder.js              # Pure-JS local GIF89a encoder (median-cut quantization, 20s cap)
│   ├── video-converter.js          # Local WebM -> MP4/GIF conversion helpers
│   └── ai.js                       # Optional Chrome Built-in AI wrapper (on-device)
│
├── lib/                            # Vendored UMD content-script libraries
│   ├── DOMPurify.min.js            # Rich-text sticky note HTML sanitizer
│   ├── fabric.min.js               # Interactive Screenshot Studio canvas engine
│   └── html2canvas.min.js          # Fallback DOM capture renderer
│
├── icons/                          # Brand icons (icon-16.png, icon-48.png, icon-128.png, icon-256.png, Logo.svg)
├── scripts/                        # Developer automation scripts (Node.js)
│   ├── package-cws.mjs             # 18-check Chrome Web Store pre-flight auditor & POSIX ZIP builder -> dist/
│   ├── sync-pages.mjs              # Syncs walkthrough, privacy-policy, icons & screenshots into docs/
│   └── generate-store-assets.mjs   # Live Playwright Chrome Web Store screenshot & promo tile generator -> store-assets/
├── tests/                          # Automated Playwright end-to-end validation suite
│   ├── validate-extension.mjs      # 27-test headless-new Chromium E2E test suite
│   ├── test-page.html              # Self-contained HTML fixture (centered body, Quill composer, capture targets)
│   └── package.json / package-lock.json
├── docs/                           # GitHub Pages static site (served from main:/docs)
│   ├── .nojekyll / index.html / walkthrough.html / walkthrough.js / privacy-policy.html
│   ├── icons/                      # Synced PNG brand icons
│   └── assets/                     # Synced store screenshots
└── store-assets/                   # Generated CWS screenshots (5x 1280x800) & promos (440x280, 1400x560)
```

---

## 3. Configuration, Manifest V3 & Security Architecture

**[manifest.json](file:///c:/Users/faaiz/Repository/extension758/manifest.json)** enforces a minimal, Chrome Web Store–hardened MV3 surface:

- **Metadata**: `"manifest_version": 3`, `"version": "1.0.2"`, `"minimum_chrome_version": "116"`, `"homepage_url": "https://sifary.github.io/pena-chrome-extension/"`, with no `update_url`, no dev `key`, and no `oauth2` block.
- **Explicit Strict CSP**: `"content_security_policy": { "extension_pages": "script-src 'self'; object-src 'self';" }` (zero inline scripts, zero inline event handlers, zero `eval()`/`new Function()`, zero external CDNs).
- **8 Scoped Permissions**: `storage`, `tabs`, `activeTab`, `contextMenus`, `clipboardWrite`, `sidePanel`, `tabCapture`, `offscreen` (legacy `alarms` and `identity` were removed along with Google Drive).
- **Scoped Host Access**: `"host_permissions": ["http://*/*", "https://*/*"]` and matching `"content_scripts"` matches (no `<all_urls>` or `file://` wildcard).
- **Two Content-Script Phases**:
  1. `run_at: "document_start"`: `modules/theme-engine.js` only (avoids white flash when user sets manual Dark/Light mode; strict no-op in default `auto` mode).
  2. `run_at: "document_idle"`: Vendored `lib/`, `modules/`, `shared/`, `content_script_highlighter.js`, and `modules/styles/highlighter.css` (isolated world only; zero Main-World `blob:` `<script>` injection).
- **Minimal Dynamic `web_accessible_resources`**: Exposes only `["icons/icon-48.png"]` to `http://*/*` and `https://*/*` with `"use_dynamic_url": true` (zero `.js`/`.json` files exposed to webpages).
- **Service Worker Message Boundaries (`background.js`)**:
  - Verifies `sender.id === chrome.runtime.id` on `runtime.onMessage`.
  - Validates `OPEN_TAB` URLs via `isAllowedTabUrl()` (strictly `http:`, `https:`, or own `chrome.runtime.getURL('')` origin).
  - Verifies `data:video/`, `data:audio/`, or `data:application/octet-stream` prefixes before `fetch()` in `SAVE_RECORDING_BLOB`.
  - Restricts `OFFSCREEN_SAVE_RECORDING_META` to own extension-origin senders (`!sender.tab` or `sender.url.startsWith(chrome.runtime.getURL(''))`) writing `exl_recordings_v1_*` keys only.
  - Passes `{ frameId: info.frameId }` when forwarding `contextMenus.onClicked` to content scripts.

---

## 4. Core Components & Data Flow

### Visual Architecture

```mermaid
flowchart TD
    subgraph SW["Service Worker (background.js)"]
        Menus["Context Menus (frameId relay)"]
        Cap["CAPTURE_VISIBLE_TAB (paced + session lock)"]
        TabRec["Tab Capture -> Offscreen Lifecycle"]
        SP["OPEN_SIDEPANEL (sync user gesture + session tab)"]
        Guard["Message Boundary Guards (sender.id, isAllowedTabUrl)"]
    end

    subgraph CS["Content Scripts (http/https Isolated World)"]
        TE["theme-engine.js (document_start, tm_* only)"]
        FC["Floating Corner v2 (#pena-floating-corner-host Shadow DOM)"]
        Banner["Lazy Top Banner (#exl-hl-banner, pinned sites only)"]
        HL["Highlighter + Popup Bar v2 (#pena-highlighter-overlay-host Shadow DOM)"]
        SN["StickyNotes v2 (BroadcastChannel + scroll-area pinning)"]
        Studio["ScreenshotManager (5 capture modes + Fabric.js Studio)"]
        Rec["RecordingManager (#pena-recording-pill sync)"]
        Fmt["ContextMenuHandler + TextFormatter (Quill/LinkedIn safe)"]
    end

    subgraph ExtPages["Extension Pages (Strict MV3 CSP)"]
        Pop["popup.html (420px <-> 760px Clock embed)"]
        Side["sidepanel.html (6 tabs + Settings toggle)"]
        Off["offscreen.html / offscreen.js (MediaRecorder + AudioContext)"]
        Vid["video-player.html (WEBM / MP4 / GIF export)"]
        WC["worldclock.html (Preact + D3 WorldMap)"]
        Stu["updated.html / playground.html (pages/studio.js)"]
    end

    subgraph Storage["100% Local Browser Persistence"]
        IDB["Extension-Origin LocalDb v2 (IndexedDB: recordings, etc.)"]
        CSLocal["chrome.storage.local (highlights, notes, layers, bookmarks, shots, rec meta)"]
        CSSync["chrome.storage.sync (UI prefs, FAB config, tm_* themes, censor lock)"]
        CSSess["chrome.storage.session (penaPendingSidepanelTab, penaActiveRecording)"]
    end

    Menus -->|contextMenuClick + frameId| Fmt
    FC & Banner --> HL & SN & Studio & Rec
    FC & Banner & Studio -->|OPEN_SIDEPANEL| SP
    Studio -->|CAPTURE_VISIBLE_TAB| Cap
    Rec --> TabRec --> Off
    Off -->|Binary Blob| IDB
    Off -->|OFFSCREEN_SAVE_RECORDING_META| SW --> CSLocal
    HL & SN & Studio --> CSLocal
    TE & FC & HL & Pop <--> CSSync
    Side & Vid <--> IDB & CSLocal & CSSess
    Pop -->|Actions / Clock / Style Studio| CS & Side & Stu & WC
```

### Key Data Flows

1. **Zero-Layout-Shift Page Initialization**:
   - At `document_start`, `modules/theme-engine.js` exits early in default `auto` mode without touching DOM or styles.
   - At `document_idle`, `content_script_highlighter.js` checks `shouldShowBannerForSite()`. On default sites (Floating Corner mode), it **skips `createBanner()` completely**, leaves `<html>` and `<body>` styles 100% untouched, and mounts `#pena-floating-corner-host` and `#pena-highlighter-overlay-host` onto `document.documentElement` strictly out-of-flow (`position: fixed; inset: 0; pointer-events: none;`).
   - Only when a user explicitly pins the Top Banner does Pena lazy-create `#exl-hl-banner` and apply a strictly reversible additive `padding-top` (`basePaddingTop + 48px`) on `<body>`—preserving `margin: 0 auto`, horizontal paddings, and restoring the exact saved original inline `padding-top` (plus any adjusted fixed headers/skip links) when closed.
2. **Side Panel Tab Routing & Live Sync**:
   - When opening the Side Panel to a specific tab (`captured` / `recorded`), callers persist `penaPendingSidepanelTab` in `chrome.storage.session` and send `OPEN_SIDEPANEL` synchronously within the user gesture.
   - Edits across Highlights, Layers, Sticky Notes, Bookmarks, Shots, and Videos synchronize in real time between open tabs and `sidepanel.js` via `chrome.storage.onChanged` and runtime messages (`removeHighlightFromPage`, `updateHighlightNoteOnPage`, `showStickyNote`, `scrollToStickyNote`, `switchLayer`, `penaWorkspaceImported`).
3. **Direct Tab Recording & Local Export**:
   - `background.js` acquires a `chrome.tabCapture` stream ID, opens `offscreen.html`, records in `offscreen.js` (routing audio back to `AudioContext.destination` so playback is unmuted), writes the binary `Blob` into extension-origin `LocalDb` (`v2`, `recordings` store), and delegates `chrome.storage.local` metadata persistence to `background.js` (`OFFSCREEN_SAVE_RECORDING_META`).
   - `sidepanel.js` and `video-player.html` read `Blob`s from `LocalDb` via `URL.createObjectURL(blob)` and export locally to `WEBM`, `MP4`, or `GIF` (`utils/video-converter.js`, `utils/gif-encoder.js`).
4. **Full-Workspace Backup & Restore (`pena-workspace-v2`)**:
   - `utils/export-import.js` unifies Popup Backup and Side Panel Settings, exporting Page Notes, Highlights + attached notes, Sticky Notes, Layers, Bookmarks & Collections, Screenshots, Recording metadata (excluding binary video blobs), World Clock, Site Rules, and `chrome.storage.sync` preferences into JSON/MD/TXT/XML with lossless JSON round-trip import and live tab reload broadcast.

---

## 5. Local Vendored Dependencies

All runtime dependencies are vendored locally (zero remote CDN calls, zero runtime npm dependencies):

- **`lib/DOMPurify.min.js`**: Sanitizes rich-text sticky note HTML.
- **`lib/fabric.min.js`**: Interactive canvas engine for the Screenshot Annotation Studio.
- **`lib/html2canvas.min.js`**: Fallback DOM capture renderer.
- **`preact-modules/lib/`**: Vendored ES Modules (`preact.module.js`, `preact-hooks.module.js`, `htm.module.js`, `d3.module.js`, `topojson-client.module.js`, `countries-110m.json`, `date-fns.js`, `date-fns-tz.js`, `tz.js`, `cities-data.js`) used inside extension pages (`popup.html`, `worldclock.html`).
- **`utils/gif-encoder.js` & `utils/video-converter.js`**: Pure-JS local media encoding/conversion utilities.
- **Browser APIs**: Chrome MV3 APIs (`storage`, `tabs`, `activeTab`, `contextMenus`, `clipboardWrite`, `sidePanel`, `tabCapture`, `offscreen`) and optional on-device Chrome Built-in AI (`utils/ai.js`).

---

## 6. Coding Patterns & Critical Engineering Invariants

Canonical rules are enforced in [AGENTS.md](file:///c:/Users/faaiz/Repository/extension758/AGENTS.md):

- **Zero-Build MV3 & Strict CSP**: Classic content/service-worker scripts expose globals via IIFE (`window.PenaV2` / `self.PenaV2`) with no top-level ES `import`/`export`; extension pages load local scripts/ESM only with zero inline JS or remote CDNs.
- **Host Layout & Shadow DOM Isolation**: All Shadow DOM hosts (`#pena-floating-corner-host`, `#pena-highlighter-overlay-host`, `[data-tm-prompt-host]`) mount on `document.documentElement` with explicit out-of-flow `position: fixed; inset: 0; pointer-events: none;`. `modules/styles/highlighter.css` contains zero global `html`/`body` layout overrides and prefixes all `@keyframes` with `exl-hl-`.
- **Safe Rich-Editor Formatting & Zero SPA Reflow Storms**: `ContextMenuHandler` snapshots a cloned `Range` on `contextmenu`, focuses the enclosing `[contenteditable]` root, and uses `execCommand('insertText')` → `ClipboardEvent('paste')` → `Range` + `InputEvent` (with native prototype `.value` setters for `<input>`/`<textarea>`). MutationObservers across `content_script_highlighter.js`, `theme-engine.js`, and `highlighter.js` skip `[contenteditable]` editors and Pena UI (`#pena-*`, `#exl-*`) and never run synchronous `querySelectorAll('*')` + `getComputedStyle()` inside callbacks.
- **Decoupled Namespaces**: Theme state (`tm_*`) is strictly decoupled from Highlighter state (`hl_*`), and `intent: 'censor'` highlights never trigger polarity mismatch prompts.
- **Welcome & Sandbox Parity**: `updated.html`, `playground.html`, `pages/studio.js`, `walkthrough.html`, and `docs/` stay synchronized (e.g., real `.studio-censor` spans for Blur/Solid/Match-BG since CSS Custom Highlight API cannot blur text).

---

## 7. Build, Packaging, Testing & Maintenance Workflows

Pena uses zero-config Node.js scripts (plus Playwright in `tests/` for automated browser testing):

- **Syntax check modified JS/MJS files**:
  ```pwsh
  node --check <file.js>
  ```
- **Run full Playwright end-to-end suite** (31 automated tests in real Chromium `--headless=new` with the unpacked extension loaded):
  ```pwsh
  node tests/validate-extension.mjs
  ```
- **Sync GitHub Pages static site (`docs/`)** after updating `walkthrough.html`, `walkthrough.js`, `privacy-policy.html`, `shared/reward-*.js`, icons, or screenshots:
  ```pwsh
  node scripts/sync-pages.mjs
  ```
- **Run Chrome Web Store 18-check pre-flight audit & build clean ZIP** (`dist/pena-v1.1.0.zip`):
  ```pwsh
  node scripts/package-cws.mjs
  ```
- **Regenerate all 7 Chrome Web Store screenshots & promo tiles** (`store-assets/`):
  ```pwsh
  node scripts/generate-store-assets.mjs
  ```

See [CHROMEWEBSTORE.md](file:///c:/Users/faaiz/Repository/extension758/CHROMEWEBSTORE.md) for CWS submission & Enhanced Safe Browsing steps, [README.md](file:///c:/Users/faaiz/Repository/extension758/README.md) for GitHub Pages setup (`Settings → Pages → main → /docs`), and [fixes.md](file:///c:/Users/faaiz/Repository/extension758/fixes.md) for detailed release-by-release root-cause notes.
