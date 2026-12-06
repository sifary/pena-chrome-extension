# Codebase Documentation: Pena — Highlighter, Notes & Web Capture (`v7.5.9`)

This document provides a systematic architectural and technical overview of **Pena** (*"Pen"* in Malay), a general-purpose Chrome Extension (Manifest V3) for web highlighting, rich-text sticky notes, screenshot capture & annotation, tab video recording, universal Unicode text formatting, and timezone planning.

---

## 1. Project Purpose & Typical Usage

Pena is an everyday web productivity suite that runs across `<all_urls>`:

1. **Web Highlighter & Layered Annotations**: Highlight text on any webpage in 11 colors, organize highlights into layers, and restore them automatically on revisit. Includes per-site Highlighter disable controls (`exl_hl_disabled_domains`) for social feeds (e.g., `facebook.com`) while keeping Capture, Notes, and Side Panel active.
2. **Rich-Text Sticky Notes**: Pin draggable, resizable `contenteditable` sticky notes onto any page (with image paste, cross-tab `BroadcastChannel` sync, and hide/unhide support).
3. **Post-Capture Studio (Screenshots & Tab Recording)**:
   - Capture **Region Select**, **Visible Screen**, or **Full Page** screenshots (`chrome.tabCapture` / `captureVisibleTab` + `html2canvas`).
   - Annotate in a Fabric.js studio featuring **Select**, drag-to-draw **Arrow**, **Box**, **Circle**, **Text**, **Draw**, **Highlight** (with **Handsfree** and **Scroll-to-Twist Ruler** sub-options), **Numbered Callouts**, **Drag-to-Pixelate Redact**, **Color/Width**, **Undo/Redo**, **Copy PNG**, **Download PNG**, and **Save**.
   - Record active browser tabs (`MediaRecorder` MP4/H.264 or WebM, 150 MB cap).
4. **Unified Side Panel (`sidepanel.html`)**: Single workspace for **Page Notes** (including `LocalDb` sticky notes with `Hidden` badge & `Show on Page`), **All Notes**, **Highlights**, **Bookmarks**, **Screenshots**, **Recordings**, and **Settings** (Google Drive backup, Export/Import in JSON/MD/TXT/XML, and Chrome Built-in AI `window.ai` tools).
5. **Universal Unicode Text Formatter**: Format text into 𝗕𝗼𝗹𝗱, 𝘐𝘵𝘢𝘭𝘪𝘤, 𝐒𝐞𝐫𝐢𝐟, 𝙲𝚘𝚍𝚎, case styles, or symbols in any `<textarea>`, `<input>`, or `contenteditable` field via right-click context menu or keyboard shortcuts.
6. **Standalone World Clock & Timezone Planner (`worldclock.html`)**: Interactive D3 Mercator world map with real-time day/night terminator, live converter, and meeting scheduler.

---

## 2. Directory & File Structure

Pena is a **zero-build** Chrome Extension written in **Vanilla JavaScript (ES6+)** and **Preact + HTM (native ES Modules)**, with **HTML5**, **CSS3**, and vendored libraries. There is no `package.json` or bundler.

```text
extension758/
├── manifest.json                   # MV3 manifest (permissions, OAuth2, <all_urls> content script, WAR)
├── background.js                   # Service worker (context menus, alarms, tabCapture lock, sidePanel + fallback)
├── content_script_highlighter.js   # Main content-script orchestrator (floating button, radial menu, banner, capture/notes init)
├── popup.html / popup.js           # Extension popup (Quick Actions, Site Controls, Features/Shortcuts, Pinned/Disabled Sites, Backup)
├── sidepanel.html / sidepanel.js   # Unified Side Panel (Notes, Highlights, Bookmarks, Screenshots, Recordings, Settings)
├── styles.css                      # Side Panel styles
├── worldclock.html / worldclock.js # Standalone World Clock & Meeting Planner (Preact + D3)
├── updated.html                    # General-purpose Welcome & How-To-Use guide (shown on install/update)
├── privacy-policy.html             # Privacy policy page
├── explaination.md                 # This documentation file
│
├── modules/                        # Core feature modules (IIFE / Revealing Module Pattern)
│   ├── highlighter.js              # Text selection highlighting & 11-color palette
│   ├── stickyNotes.js              # Rich-text sticky notes, hide/show/focus, BroadcastChannel sync
│   ├── bookmarkManager.js          # Page bookmarks & collections
│   ├── layerManager.js             # Annotation layers per URL
│   ├── noteKeyboardBlocker.js      # Prevents host-site shortcuts while typing inside notes
│   ├── screenshotManager.js        # Region/Visible/Full-Page capture + Fabric.js Post-Capture Studio
│   ├── recordingManager.js         # Tab MediaRecorder (MP4/WebM, 150MB cap)
│   ├── capturePanel.js             # Legacy in-page capture drawer (superseded by sidepanel.html)
│   ├── highlightsSidepanel.js      # Legacy in-page highlights/notes drawer (superseded by sidepanel.html)
│   ├── textFormatter.js            # Unicode character-map text styling & case conversion
│   ├── contextMenuHandler.js       # Right-click text formatting in textarea/input/contenteditable
│   ├── keyboardShortcuts.js        # Global & formatting keyboard shortcuts
│   ├── localDb.js                  # IndexedDB wrapper (ExLibrisLocalDB: highlights, notes, bookmarks, collections, settings)
│   ├── storageQuotaManager.js      # 10MB chrome.storage.local quota monitor & breakdown
│   ├── dataMigration.js            # Workspace backup/restore & schema migrations
│   ├── hybridStorageManager.js     # Local/cloud sync queue (references OneDrive Graph API)
│   ├── settingsManager.js          # chrome.storage.sync preferences manager
│   ├── siteActivationManager.js    # Per-domain banner activation helper
│   ├── timezoneSyncWidget.js       # In-page timezone modal wrapper (superseded by worldclock.html)
│   ├── timezoneNormalizer.js / timezoneUtils.js
│   ├── debounceUtils.js / logger.js
│   └── styles/highlighter.css      # Content script CSS
│
├── preact-modules/                 # Native ES Module UI layer (Preact + HTM + D3)
│   ├── preact-bridge-loader.js     # Content-script -> Page-context DOM/CustomEvent bridge
│   ├── preact-bridge.js / preact-bridge-lite.js / preact-setup.js
│   ├── WorldMap.js                 # D3 Mercator world map + solar day/night terminator
│   ├── components/                 # GlobalSyncModal, TimeConverter, MeetingScheduler, CopyActions, StatusDot
│   ├── ui/                         # UI primitives (alert, button, calendar, dialog, input, label, popover, select, tabs, toast)
│   └── lib/                        # Vendored ESM libs (preact, htm, d3, topojson-client, date-fns, countries-110m.json)
│
├── utils/                          # Shared utilities (background, popup, sidepanel)
│   ├── storage.js                  # chrome.storage.local notes_map wrapper
│   ├── google-drive.js             # OAuth2 (getAuthToken + launchWebAuthFlow) & Drive AppData/File backup
│   ├── ai.js                       # Chrome Built-in AI (window.ai.languageModel) wrapper
│   └── export-import.js            # JSON, Markdown, TXT, and XML export/import
│
├── lib/                            # Vendored UMD libraries
│   ├── DOMPurify.min.js            # HTML sanitization for notes & highlights
│   ├── html2canvas.min.js          # DOM capture fallback
│   ├── fabric.min.js               # Interactive canvas annotation editor
│   └── timezone-database/timezones.md
│
├── icons/                          # Extension icon (ExtLogoV3.png)
└── img/                            # UI assets (amir-avatar.jpg, popUp_bg.jpg, feature previews)
```

---

## 3. Configuration Files & Significance

- **[manifest.json](file:///c:/Users/faaiz/Repository/extension758/manifest.json)**: Declares MV3 (`v7.5.9`), permissions (`storage`, `tabs`, `activeTab`, `contextMenus`, `clipboardWrite`, `sidePanel`, `alarms`, `identity`, `tabCapture`), Google OAuth2 `client_id` & Drive scopes (`drive.appdata`, `drive.file`), `background.js` service worker, `popup.html`, `sidepanel.html`, a single `<all_urls>` `content_scripts` group, and `web_accessible_resources`.

---

## 4. Core Components & Data Flow

### Visual Architecture

```mermaid
flowchart TD
    subgraph BG["Service Worker (background.js)"]
        Menus["Context Menus (Pena Text Formatter)"]
        Alarms["Daily Backup Alarm (Google Drive)"]
        CapLock["CAPTURE_VISIBLE_TAB (session lock + tabCapture)"]
        SP["OPEN_SIDEPANEL (sidePanel.open + popup fallback)"]
    end

    subgraph CS["Content Script (<all_urls> - content_script_highlighter.js)"]
        Fab["Floating Button + Radial Menu (z-index 2147483644)"]
        HL["Highlighter + LayerManager"]
        SN["StickyNotes (BroadcastChannel + LocalDb)"]
        Studio["ScreenshotManager (Region/Visible/Full + Fabric.js Studio)"]
        Rec["RecordingManager (MediaRecorder)"]
        Fmt["ContextMenuHandler + KeyboardShortcuts + TextFormatter"]
    end

    subgraph ExtUI["Extension Pages"]
        Pop["popup.html / popup.js"]
        Side["sidepanel.html / sidepanel.js"]
        WC["worldclock.html / worldclock.js (Preact + D3)"]
    end

    subgraph Persist["Persistence & Cloud"]
        IDB["LocalDb (IndexedDB: ExLibrisLocalDB)"]
        CSLocal["chrome.storage.local & sync"]
        GDrive["Google Drive API"]
    end

    Menus -->|contextMenuClick| Fmt
    Fab --> HL & SN & Studio & Rec
    Fab -->|OPEN_SIDEPANEL| SP
    Pop -->|Actions / Site Controls| CS & Side & WC
    HL & SN --> IDB
    Studio & Rec --> CSLocal
    Side -->|Reads & Live Sync| IDB & CSLocal
    Alarms -->|Scheduled Backup| GDrive
```

### Key Data Flows
1. **Notes & Highlights Persistence**:
   - `StickyNotes` and `Highlighter` write primarily to `LocalDb` (IndexedDB `ExLibrisLocalDB`) and fall back to `chrome.storage.local` (`exl_notes_*`, `exl_highlights_*`).
   - `sidepanel.js` merges both `LocalDb` and `chrome.storage.local`, surfaces hidden sticky notes with a **Hidden** badge, and sends `showStickyNote` to the active tab to unhide/focus a note on the page.
2. **Screenshot Capture & Post-Capture Studio**:
   - `ScreenshotManager` requests `CAPTURE_VISIBLE_TAB` from `background.js` (guarded by `chrome.storage.session` lock `penaCaptureInProgress` to prevent double-start errors).
   - After Region/Visible/Full-Page capture, the Fabric.js studio supports drag-to-draw **Arrow**, drag-to-pixelate **Redact**, **Highlight** (**Handsfree** or **Scroll-to-Twist Ruler**), **Undo/Redo**, **Copy PNG**, **Download PNG**, and **Save** (`chrome.storage.local` with automatic compression fallback).
3. **Cross-Site Highlighter Toggle**:
   - `exl_hl_disabled_domains` in `chrome.storage.local` controls whether `Highlighter` initializes on a given domain, synced live via `chrome.storage.onChanged` between `popup.js` and `content_script_highlighter.js`.

---

## 5. External Dependencies

All runtime dependencies are vendored locally (no npm or CDN calls):
- **`DOMPurify.min.js`** (`lib/`): Sanitizes rich-text sticky note HTML.
- **`html2canvas.min.js`** (`lib/`): Fallback DOM capture.
- **`fabric.min.js`** (`lib/`): Canvas annotation engine in `ScreenshotManager`.
- **`preact.module.js`, `preact-hooks.module.js`, `htm.module.js`** (`preact-modules/lib/`): Zero-build Preact UI for `worldclock.html`.
- **`d3.min.js`, `d3.module.js`, `topojson-client.module.js`, `countries-110m.json`** (`preact-modules/lib/`): Mercator world map & day/night terminator.
- **`date-fns.js`, `date-fns-tz.js`, `tz.js`** (`preact-modules/lib/`): Timezone formatting.
- **Browser / Cloud APIs**: Chrome MV3 APIs, Google Drive OAuth2 (`utils/google-drive.js`), and Chrome Built-in AI (`window.ai.languageModel` in `utils/ai.js`).

---

## 6. Coding Patterns & Critical Logic

- **MV3 CSP Compliance**: All extension HTML pages (`popup.html`, `sidepanel.html`, `worldclock.html`, `updated.html`) use external `<script src="...">` modules and `addEventListener` with zero inline scripts or `eval()`.
- **Host-Site Layout Isolation**: `.exl-hl-floating-btn` uses `position: fixed` (`z-index: 2147483640`) and the radial menu uses `z-index: 2147483644`, avoiding document-flow shifts or `document.body` margin/padding overrides.
- **Service Worker Ephemerality & Locking**: `background.js` uses `chrome.storage.session` (`penaCaptureInProgress`) to prevent concurrent `tabCapture` failures and falls back to a popup `sidepanel.html?tab=...` window if `chrome.sidePanel.open()` is blocked from a content script.
- **Dual OAuth2 Support**: `utils/google-drive.js` tries `chrome.identity.getAuthToken` on Chrome and falls back to `chrome.identity.launchWebAuthFlow` on Edge/other Chromium browsers.

---

## 7. Documentation Gaps, MV3 Store Checklist & Open Questions

### Gaps & Store Readiness Notes
- **Icons**: `manifest.json` currently points `16`, `48`, and `128` to the single `icons/ExtLogoV3.png` file. Before Chrome Web Store submission, generate distinct `16×16`, `48×48`, and `128×128` PNGs.
- **Privacy Policy & Store Listing**: `privacy-policy.html` (line 50) still references legacy copy and should be updated for Pena; `CHROMEWEBSTORE.md` should be created before publishing.
- **Legacy Modules Still on Disk**: `modules/capturePanel.js`, `modules/highlightsSidepanel.js`, `modules/timezoneSyncWidget.js`, and `modules/hybridStorageManager.js` (which references an unbundled `OneDriveAuth`) remain on disk but are superseded by `sidepanel.html` and `worldclock.html`.
- **No Automated Tests**: There is no `package.json` or automated test suite (only static `node --check` validation).

### Questions for Developers to Clarify
1. Can the superseded in-page drawers (`capturePanel.js`, `highlightsSidepanel.js`, `timezoneSyncWidget.js`) and `hybridStorageManager.js` be removed completely now that `sidepanel.html` and `worldclock.html` handle those workflows?
2. Should `utils/ai.js` be updated from the older `window.ai.languageModel` namespace to the newer `LanguageModel` global API for current Chrome versions?
3. Will Pena be published to the Chrome Web Store under the existing OAuth2 `client_id` in `manifest.json`, or a new store listing requiring an updated OAuth2 client ID and `privacy-policy.html`?
