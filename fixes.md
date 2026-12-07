# Pena Extension — Technical Fixes & Overhaul Reference

This document records the root causes, architectural fixes, and verification criteria for the overhauls applied to **Full-Page & Region Screenshots**, **Tab Recording & Videos Side Panel**, and the **World Clock & Meeting Timeline**.

---

## 1. Full-Page & Region Screenshots (`modules/screenshotManager.js`, `background.js`, `popup.html`, `popup.js`)

### Bugs & Root Causes
1. **Clamped Final Scroll Slice Superimposition (`captureFullPageWithChromeAPI`)**:
   - Previously, the scroll loop stepped `for (let y = 0; y < totalHeight; y += viewportHeight)` and drew each captured viewport from `srcY = 0` onto `destY = y * dpr`.
   - On the final slice (`y + viewportHeight > totalHeight`), the browser clamps `window.scrollY` to `totalHeight - viewportHeight`, meaning `actualY < y`. Drawing from `srcY = 0` copied already-captured mid-page content (`[actualY .. y]`) into the bottom of the canvas and dropped the true bottom rows.
2. **Repeated `position: fixed` and `position: sticky` Elements**:
   - Sticky headers, fixed navbars, cookie bars, and Pena's own injected UI (`#exl-hl-banner`, `#pena-floating-corner-host`, `#pena-highlighter-overlay-host`, `#pena-recording-pill`, `[data-tm-prompt-host]`) remained visible on every slice `y > 0`, stamping repeatedly over underlying content.
3. **`scroll-behavior: smooth`, Rate Limits & Per-Slice `tabCapture` Overhead**:
   - Pages with `html { scroll-behavior: smooth }` were captured mid-scroll before reaching `y`, creating ghosted overlaps.
   - `background.js` (`CAPTURE_VISIBLE_TAB`) attempted `chrome.tabCapture.capture` + `ImageCapture.grabFrame()` per slice before falling back to `chrome.tabs.captureVisibleTab`, and did not pace consecutive calls against Chrome's `MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND` (2 calls/sec) quota.
   - `captureScreenshot(bounds)` (Region Capture) unnecessarily scrolled the entire page instead of cropping a single visible frame.
4. **`html2canvas` Fallback Offset Bug**:
   - When triggered from in-page UI without `activeTab` invocation, `html2canvas` used the current scroll offset, stamping `position: fixed` headers into the middle of the cloned document.

### Technical Fixes Applied
- **Exact Clamped-Slice Math (`modules/screenshotManager.js`)**:
  - Measures real image-to-CSS scale (`scaleX = img.width / window.innerWidth`, `scaleY = img.height / window.innerHeight`) to remain accurate under arbitrary browser zoom and DPR.
  - Reads `actualY = target.getY()` after scrolling and computes `offsetInViewport = drawStart - actualY`, cropping only `srcY = (clip.top + offsetInViewport) * scaleY` so every document pixel row is drawn once with zero overlap.
  - Enforces safe Chromium canvas caps (`MAX_CANVAS_SIDE = 32000`, `MAX_CANVAS_AREA = 250000000`, `MAX_FULLPAGE_SLICES = 60`).
- **Pinned-Element & Animation Isolation (`prepareDocumentForCapture`, `collectPinnedElements`, `detectScrollTarget`)**:
  - Hides all Pena UI chrome (`PENA_UI_SELECTOR`) on every slice and injects `#pena-capture-freeze` (`scroll-behavior: auto !important`, `transition: none !important`, `animation-play-state: paused !important`).
  - Temporarily sets `position: static !important` on `sticky` elements so they appear once at their natural document position.
  - Shows top-anchored `fixed` headers only on slice `0` and bottom-anchored `fixed` footers only on the final slice, hiding them on intermediate slices (`visibility: hidden !important`), and restores all inline styles and scroll coordinates in a `finally` block.
  - Detects inner full-viewport scroll containers when `documentElement.scrollHeight <= window.innerHeight + 5`.
- **Single-Frame Region Capture (`cropViewportCanvas`)**:
  - Region capture now grabs one viewport frame and crops directly to `bounds` using real `viewportCanvas.width / window.innerWidth` ratios — no page scrolling or jumping.
- **Rate-Limited `CAPTURE_VISIBLE_TAB` (`background.js`)**:
  - Removed the per-slice `chrome.tabCapture.capture` path and paced `chrome.tabs.captureVisibleTab` to `>= 520ms` between frames with automatic retry on `MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND`.
- **Hardened `html2canvas` Fallback & Popup Entry Point**:
  - `captureViaHtml2CanvasFallback(..., { fullPage: true })` forces `scrollX: 0, scrollY: 0, windowWidth, windowHeight` and neutralizes `sticky` positioning in `onclone`.
  - `openAnnotationUI()` now clears any active selection and calls `hidePopover()` on open `[popover]` elements inside `#pena-highlighter-overlay-host` so a Top-Layer highlighter bar can never intercept clicks over `#exl-annotation-modal`.
  - Added a 1-click **📄 Full Page** button (`#captureFullPageBtn`) in `popup.html`, granting `activeTab` automatically for pixel-perfect stitching.

---

## 2. Tab Recording & Videos Side Panel (`modules/localDb.js`, `offscreen.html`, `offscreen.js`, `background.js`, `modules/recordingManager.js`, `sidepanel.js`, `popup.html`, `popup.js`)

### Bugs & Root Causes
1. **Site Picker Fallback & Misplaced `preferCurrentTab`**:
   - `chrome.tabCapture.getMediaStreamId` requires `activeTab` invocation (toolbar popup / command). Triggering recording from the in-page Floating Menu without prior popup invocation fell back to `getDisplayMedia()`, where `preferCurrentTab: true` was incorrectly nested inside `video: {}` instead of top-level.
2. **Muted Tab Audio During Offscreen Capture (`offscreen.js`)**:
   - Capturing a tab via `chromeMediaSource: 'tab'` mutes Chrome's speaker output for that tab unless routed back to `AudioContext.destination`.
3. **Trackless Audio Codec Failure & Reload State Loss**:
   - Selecting audio+video MIME codecs (`avc1.42E01E,mp4a.40.2`, `vp9,opus`) when a stream has 0 audio tracks caused `MediaRecorder` failures or 0-byte outputs.
   - Reloading a tab being recorded by `offscreen.js` removed the on-page `#pena-recording-pill` Stop UI while the offscreen recorder kept running.
4. **Blocked `data:video/*` Tab Playback & `chrome.storage.local` Bloat (`sidepanel.js`)**:
   - Clicking `Play` called `chrome.tabs.create({ url: item.dataUrl })`, which Chrome blocks for top-level `data:` video navigation.
   - Storing multi-megabyte base64 videos directly in `chrome.storage.local` bloated `chrome.storage.local.get(null)` calls.

### Technical Fixes Applied
- **Extension-Origin IndexedDB Binary Storage (`modules/localDb.js` v2)**:
  - Upgraded `ExLibrisLocalDB` to `DB_VERSION = 2` with a `recordings` store (`keyPath: 'id'`, index `by_timestamp`), excluded by default from JSON Drive exports (`exportEntities`).
  - Added `saveRecordingBlob`, `getRecordingBlob`, `getAllRecordingBlobs`, and `deleteRecordingBlob`, loaded in `offscreen.html`, `background.js`, and `sidepanel.html`.
  - `offscreen.js` and `background.js` (`SAVE_RECORDING_BLOB`) store the binary `Blob` in IndexedDB and write only lightweight metadata (`hasIdbBlob: true`, `poster`, `durationMs`, `sizeBytes`, `url`, `mimeType`) to `chrome.storage.local` (`exl_recordings_v1_*`).
- **Audio Passthrough & Track-Aware MIME Selection (`offscreen.js`, `modules/recordingManager.js`)**:
  - Routed captured audio through `AudioContext.createMediaStreamSource(captureStream).connect(audioCtx.destination)` (cleaned up in `clearRecorder()`).
  - Checked `captureStream.getAudioTracks().length > 0` before choosing audio+video vs. video-only MIME types (`video/webm;codecs=vp9`, `vp8`, `video/webm`).
- **1-Click Popup Recording, Reload Pill Recovery & Tab-Close Auto-Stop (`background.js`, `popup.html`, `popup.js`, `modules/recordingManager.js`)**:
  - Added **🎥 Record Current Tab / ⏹ Stop Tab Recording** (`#recordTabBtn`) in `popup.html` (grants `activeTab` for instant zero-picker `tabCapture`).
  - Persisted active recording metadata in `chrome.storage.session` (`penaActiveRecording`), added `GET_TAB_RECORDING_STATUS` + `OFFSCREEN_GET_STATUS` so `RecordingManager.syncStatus()` re-mounts `#pena-recording-pill` after page reloads, and added `chrome.tabs.onRemoved` auto-stop.
  - Fixed in-page `getDisplayMedia` fallback to place `preferCurrentTab: true`, `selfBrowserSurface: 'include'`, and `surfaceSwitching: 'exclude'` at top level.
- **Inline `<video controls>` Side Panel Player (`sidepanel.js`)**:
  - Replaced `chrome.tabs.create({ url: dataUrl })` with an inline `<video controls playsinline>` element backed by `URL.createObjectURL(blob)` resolved from `LocalDb.getRecordingBlob(item.id)` (backwards-compatible with legacy `dataUrl` items), with proper `URL.revokeObjectURL` cleanup on delete.

---

## 3. World Clock, Meeting Timeline & Dynamic Popup Resizing (`popup.html`, `popup.js`, `worldclock-embed.js`, `preact-modules/`)

### Bugs & Root Causes
1. **Collapsed / Invisible Meeting Timeline Bar (`worldclock-tailwind.css`, `MeetingScheduler.js`)**:
   - `worldclock-tailwind.css` was missing `top-0`, `bottom-0`, `left-0`, `right-0`, `h-full`, `bg-primary/80`, `border-2`, `cursor-move`, and `cursor-ew-resize`. Consequently, the 24-hour bar container and draggable meeting overlay collapsed to `0px` height with transparent backgrounds.
2. **Cramped `420px` Popup & Stark White Card**:
   - `popup.html` fixed `html { width: 420px; }`, squeezing the `960×400` `WorldMap` SVG to ~360px wide, while `.wc-surface` rendered a bright white container inside the dark popup.
3. **Limited City Switching UX (`worldclock-embed.js`, `TimeConverter.js`)**:
   - Only 16 raw IANA dropdown options existed, with no city search, no `+ Add City` UI (removing a favorite city was irreversible), no `Set Home` or `Swap`, and `TimeConverter` ignored `currentTime` updates.

### Technical Fixes Applied
- **Dynamic Popup Resizing (`popup.html`, `popup.js`)**:
  - Added `html.is-clock-wide { width: 760px; max-height: 600px; }` toggled automatically when switching to/from the `Clock` tab (returning to `420px` on all other tabs).
- **Searchable 100+ City & IANA Directory (`preact-modules/lib/cities-data.js`)**:
  - Created a zero-CDN curated catalog of 100+ major global cities (`city`, `country`, `timezone`, `lat`, `lng`, `aliases`) merged with `Intl.supportedValuesOf('timeZone')` and shared with `WorldMap.js` for accurate pin coordinates.
- **Overhauled Dark UI & Interactive Controls (`worldclock-embed.js`, `TimeConverter.js`, `MeetingScheduler.js`, `WorldMap.js`, `worldclock-tailwind.css`)**:
  - Added a searchable `#popup-wc-search` omnibox showing live local time and UTC offset with 1-click `+ Add City`, plus **⇄ Swap**, **🏠 Set Home**, and **✕ Remove** actions.
  - Added a unified Live / Scrubbed Time Bar (`● LIVE` / `CUSTOM`, `-1h`, `-15m`, `Now`, `+15m`, `+1h`, 24-hour range slider) synced with `TimeConverter` and `WorldMap`.
  - Restored full utility CSS for the 24-hour Meeting Timeline (non-zero-height business/awake/sleep bands and draggable meeting block) and added clickable **Best Overlap** hour chips.
  - Updated `WorldMap.js` to render full-width (`preserveAspectRatio="xMidYMid meet"`) with live local-time labels on city pins.

---

## 4. Google Drive Removal, `LanguageModel` Output Language & Enhanced Sticky/Absolute Suppression

### A. Google Drive Sync / Backup Removal (`utils/google-drive.js`, `manifest.json`, `background.js`, `popup.*`, `sidepanel.*`)
- **Root Cause**: `utils/google-drive.js:129 (getAuthToken)` logged OAuth2 errors on startup in `sidepanel.html` / `popup.html` (especially for unpacked builds) and required `identity`, `alarms`, and `oauth2` manifest permissions.
- **Fix**:
  - Deleted `utils/google-drive.js`.
  - Removed `"identity"`, `"alarms"`, and `"oauth2"` from `manifest.json`.
  - Removed `importScripts('utils/google-drive.js')`, `ALARM_NAME`, `SET_ALARM`, and `chrome.alarms` listeners from `background.js`.
  - Removed Google Drive Sync / Backup / Share UI and listeners from `popup.html`, `popup.js`, `sidepanel.html`, and `sidepanel.js` (preserving local IndexedDB JSON/Markdown/Text/XML export & import).
  - Updated `privacy-policy.html` and `CHROMEWEBSTORE.md` to reflect local-only data storage.

### B. Chrome Built-in AI `LanguageModel` API Error & Recording Lifecycle (`utils/ai.js`, `offscreen.js`, `background.js`, `modules/recordingManager.js`)
- **Root Cause**:
  - Opening the Side Panel triggered `AI.init()` (`utils/ai.js`), calling `LanguageModel.availability()` and `LanguageModel.create()` without an output language specification, causing Chrome 138+ to emit: `"No output language was specified in a LanguageModel API request..."`.
  - Stopping a recording via Chrome's native "Stop sharing" UI did not trigger `MediaRecorder.stop()` because `videoTrack.onended` was not wired.
  - Leaving the MV3 offscreen document open after terminal recording states (`saved` / `discarded` / `error`) could retain stale media/audio handles.
- **Fix**:
  - Passed `{ expectedOutputs: [{ type: 'text', languages: ['en'] }] }` to both `LanguageModel.availability(...)` and `LanguageModel.create(...)` in `utils/ai.js`.
  - Wired `videoTrack.addEventListener('ended', ...)` in both `offscreen.js` and `modules/recordingManager.js`, flushed final data via `mediaRecorder.requestData()`, and guarded against 0-byte recordings.
  - Closed the offscreen document cleanly (`chrome.offscreen.closeDocument()`) in `background.js` after terminal `RECORDING_STATE_CHANGED` events.

### C. Repeated Chat Textboxes, Bottom-Sticky Bars & Footer Gradients in Full-Page Screenshots (`modules/screenshotManager.js`)
- **Root Cause**:
  - Modern chat/SPA layouts (e.g., ChatGPT, Gemini, Claude) place the chat composer and its bottom fade gradient as a `position: absolute; bottom: 0` sibling overlaid on top of an inner `overflow-y: auto` scroll container, or inside an open Shadow DOM, or as a `position: sticky; bottom: 0` bar / ancestor `::after` pseudo-element. Because `collectPinnedElements` previously checked only light-DOM `fixed` and `sticky` elements, those overlays repeated on every scrolled slice.
- **Fix**:
  - Added Shadow-DOM-aware `collectAllElements()` traversal.
  - When `detectScrollTarget()` selects an inner scroll container (`target.el`), `collectPinnedElements()` now detects visible sibling `position: absolute` elements whose bounding rect overlaps `target.el`'s clip rect and hides them on intermediate slices (top-anchored shown only on slice `0`, bottom-anchored chatboxes/footer gradients shown only on the final slice `isLast`).
  - Bottom-anchored `position: sticky` elements (`bottom !== 'auto'`) are now also hidden on slices `0 .. N-2` in addition to `position: static !important`.
  - Added `.pena-capture-hide-pseudo` to suppress positioned `::before`/`::after` fade gradients on scroll-container ancestors during slices `0 .. N-2` (restored in `finally`).
  - Hardened `captureViaHtml2CanvasFallback` `onclone` to hide bottom-anchored `fixed` bars as well.

---

---

## 5. Recording Reliability, 3 Full-Page Screenshot Modes & Bidirectional Highlight/Sticky-Note Sync

### A. Screen Recording Root-Cause Fix & Side Panel `Videos` Controls
- **Root Causes**:
  - `chrome.tabCapture.getMediaStreamId()` tokens are single-use; retrying `getUserMedia({ audio: false })` with an already-consumed `streamId` always failed.
  - Preferring quoted `video/mp4;codecs="avc1.42E01E,mp4a.40.2"` caused silent `MediaRecorder` failures on some Chromium builds, and Floating Corner Menu clicks never displayed an error toast.
- **Fixes**:
  - `background.js` now mints a fresh `streamId` via `getFreshStreamId()` whenever `offscreen.js` returns `{ retryVideoOnly: true }` and waits briefly after `createDocument()`.
  - `offscreen.js` and `modules/recordingManager.js` prefer reliable WebM codecs (`video/webm;codecs=vp9,opus`, `vp8,opus`, `vp9`, `vp8`, `video/webm`) and surface explicit toast notifications on errors/saves/discards.
  - Added `#btn-sp-record-tab` + `#sp-rec-status`, `#recorded-scope` (`Current Page` / `Current Site` / `All Sites`), `#search-recorded`, and inline-renameable cards in `sidepanel.html` / `sidepanel.js`.

### B. 3 Full-Page Screenshot Modes, Popup Labeling & Side Panel `Shots` Overhaul
- Implemented `captureScrollableArea()` (`Scrollable Area` with tooltip), `captureFullPage()` (`Full Page` as currently loaded), and `captureForceFullPage()` (`Force Full Page` auto-scrolling up to `25 screens / 25,000px` with `#pena-force-scroll-pill` `Stop & Capture Now`).
- Grouped all 5 screenshot buttons under an explicit `📸 Screenshot` section in `popup.html`, and added all 5 capture buttons + `#captured-scope` (`Current Page` / `Current Site` / `All Sites`) + `#search-captured` + inline rename + `✏️ Edit` (`openSavedScreenshotForEdit` with overwrite `💾 Update` and `📋 Save as Copy`) in the Side Panel `Shots` tab.

### C. Highlighter Real-Time Sync, Vibrant Swatches, `Match BG` Censor & Bidirectional Sticky Notes
- Added `removeHighlightFromPage` and `updateHighlightNoteOnPage` real-time syncing from `sidepanel.js` to matching tabs without page reload, vibrant `HIGHLIGHT_VIBRANT_MAP` left borders + `.hl-swatch-dot`, and inline highlight note display/editing in `#highlights-list`.
- Added adaptive `bg-match` (`Match BG`) solid censor mode in `modules/highlighter.js`, `modules/styles/highlighter.css`, and `shared/highlighter-overlay.js` matching the computed ancestor background color.
- Added `📌 To Sticky` in `shared/highlighter-overlay.js` → `StickyNotes.createNoteFromHighlight()` with a one-time quick-stamp prompt asking to delete the original highlight note, and `🖍️` (`startHighlightPickerForNote()`) in sticky note headers entering a faintly dimmed, interactable highlight picker state that appends the sticky note to the clicked highlight and offers a one-time quick-stamp prompt to delete the source sticky note.

---

## 6. Post-Overhaul Repairs: Offscreen Recording Storage, Full-Page Outer Chrome, All-Mode Censor/Sticky Controls & Unified Side Panel Dark-Glass UI

### A. Screen Recording `chrome.storage.local` Offscreen Crash (`offscreen.js`, `background.js`)
- **Root Cause**: MV3 offscreen documents (`offscreen.html`/`offscreen.js`) do not expose the `chrome.storage` API. Calling `chrome.storage.local.set(...)` inside `finalizeRecording()` threw `Recording failed: Cannot read properties of undefined (reading 'local')`.
- **Fix**:
  - `offscreen.js` saves the binary `Blob` into extension-origin IndexedDB (`LocalDb.saveRecordingBlob`), then delegates metadata persistence to `background.js` via `OFFSCREEN_SAVE_RECORDING_META`.
  - `background.js` handles `OFFSCREEN_SAVE_RECORDING_META`, writes the lightweight metadata to `chrome.storage.local`, clears `penaActiveRecording` in `chrome.storage.session`, notifies the source tab (`TAB_RECORDING_STATUS: 'saved'`), and closes the offscreen document cleanly after `250ms`.

### B. Full Page & Force Full Page Capture Completeness (`manifest.json`, `modules/screenshotManager.js`)
- **Root Cause**:
  - Without `"host_permissions": ["<all_urls>"]`, `chrome.tabs.captureVisibleTab` failed when triggered from the Side Panel `Shots` tab or Floating Corner Menu, falling back to lossy `html2canvas` which drops modern CSS, canvas, shadow DOM, and cross-origin elements.
  - `captureFullPageWithChromeAPI` cropped inner-scroll SPAs (`target.el !== null`) to `target.getClipRect()` even in `full` / `force_full` modes (`preferInner: false`), dropping outer page navigation, sidebars, headers, and footers.
  - Measuring `totalHeight` before converting `position: sticky` elements to `static` could under-report the final stitched height, and `force_full` did not wait for lazy-loaded `<img>` decoding.
- **Fix**:
  - Added `"host_permissions": ["<all_urls>"]` to `manifest.json` so `chrome.tabs.captureVisibleTab` succeeds from every entry point.
  - Preserved full viewport width and outer top/bottom page chrome (`includeOuterChrome = !preferInner && target.el !== null`) for `Full Page` and `Force Full Page`, while keeping `Scrollable Area` (`preferInner: true`) cropped strictly to the scrollable region.
  - Re-measured `totalHeight` after converting `sticky` elements to `static` (`waitForFrame()`), added `document.body.scrollTop` fallback in `detectScrollTarget`, and added per-step lazy `<img>` decode wait (`<= 600ms`) in `preScrollForLazyContent`.

### C. All-4-Mode Popup Bar Censor Styles (`Blur | Solid | Match BG`) & `📌 To Sticky` (`shared/highlighter-overlay.js`, `content_script_highlighter.js`, `sidepanel.js`)
- **Root Cause**: Only `pill` mode rendered `.censor-bar` (`Blur`, `Solid`, `Match BG`) and the quick `📌 Sticky` action; `radial`, `rail`, and `stamp` modes lacked them, and Side Panel `Highlights` cards had no direct `📌 Sticky` button.
- **Fix**:
  - Extracted shared `_censorBarHTML(censorMode)` (`Blur`, `Solid`, `Match BG`) and rendered it across all 4 modes (`pill`, `radial`, `rail`, `stamp`) whenever `isCensor` is active, with clean container geometry (`.pill-shell.is-tall`, `.radial-dock.is-censor`, `.rail-censor-card`).
  - Exposed `📌` (`data-action="to-sticky"`) directly in the toolbar across all 4 modes whenever a highlight has a saved note, kept `📌 To Sticky` inside `_noteHTML`, added `createStickyFromHighlightNote` messaging in `content_script_highlighter.js`, and added `.btn-hl-to-sticky` (`📌 Sticky`) to Side Panel highlight cards with saved notes.

### D. Unified Dark-Glass Side Panel UI, Extension Logo, High Contrast & Stacked Shots/Videos Cards (`sidepanel.html`, `styles.css`, `sidepanel.js`)
- **Root Cause**:
  - `styles.css` referenced an undefined CSS variable `var(--bg-surface, #ffffff)` on `.sp-cap-btn` and `.hl-note-editor textarea`, producing white backgrounds with dark-mode white text (`--text-primary: #f8fafc`).
  - `.screenshot-card` used a 3-column horizontal flex row, causing `.screenshot-actions` buttons to superimpose over `.screenshot-meta` in narrow Side Panel widths.
  - The header used a plain `✒️` emoji instead of the extension logo and used a mismatched legacy stylesheet.
- **Fix**:
  - Replaced `✒️` with `<img src="icons/icon-48.png" class="sp-logo-img" alt="Pena logo">` in `sidepanel.html`.
  - Redesigned `styles.css` around a unified dark-glass palette (`--bg: #0b0f19`, `--surface: #131724`, `--surface-elevated: #1b2234`, `--accent: #6366f1`, `--text-primary: #f8fafc`) matching Popup Bar v2 and Floating Corner Menu v2, and removed legacy light-mode inline styles from `sidepanel.js`.
  - Refactored `.screenshot-card` (both Shots and Videos) into a stacked vertical card (`.screenshot-card-top` thumbnail + metadata row above a full-width wrapping `.screenshot-actions` footer bar) so buttons never overlap metadata or thumbnails.

---

## 7. UI Consistency, Scrollable-Area Sticky Notes, MP4/GIF Video Exporters & Annotation Studio Highlighter Overhaul

### A. Popup Bar SVG Sticky Icon & Side Panel Tab/Icon Streamlining (`shared/highlighter-overlay.js`, `sidepanel.html`, `sidepanel.js`, `styles.css`)
- Replaced `📌` emoji buttons in all 4 Popup Bar v2 modes (`pill`, `radial`, `rail`, `stamp`) and note drawers with a monochrome Lucide-style SVG (`ICONS.sticky`) matching the existing icon buttons.
- Split Side Panel notes cleanly into **`📝 Notes`** (`#tab-current`, regular side-panel notes with `#notes-scope` + search) and **`📌 Sticky Notes`** (`#tab-all`, sticky notes only with `#sticky-scope` + search + pin/hidden badges).
- Converted card action buttons across Notes, Sticky Notes, Highlights, Bookmarks, Shots, and Videos to monochrome Popup-Bar-style SVG `.sp-icon-action` buttons with descriptive tooltips, added Paste-from-clipboard icon buttons inside the Note Editor (`#btn-paste-note`) and Highlight Note editor (`.btn-hl-note-paste`), and styled all Download buttons as `.sp-dl-btn` combining a download SVG icon with explicit format text (`PNG`, `JPEG`, `WebM`, `MP4`, `GIF`).

### B. Redesigned Stacked Sticky Notes & Scrollable-Area Pinning (`modules/stickyNotes.js`, `modules/styles/highlighter.css`, `content_script_highlighter.js`, `sidepanel.js`)
- Separated Sticky Notes into two stacked panels anchored at the **top-left of `.exl-hl-note-content`** (`min-width: 180px`, `min-height: 120px`):
  - **`.exl-hl-note-options`**: Detached dark-glass dock matching Popup Bar v2 with drag grip, inline expandable swatch palette (`.exl-hl-swatch-trigger` → `.exl-hl-note-colors`), SVG action buttons (`Pin to Area`, `Link to Highlight`, `Collapse`, `Hide`, `Delete`), and a hover/focus-expanding SVG formatting toolbar (`Bold`, `Italic`, `Underline`, `Bullet List`, `Link`, `Remove Format`). `positionOptionsDock()` automatically flips the dock below the note near the viewport top and shifts horizontally inward near left/right edges so it always renders in full.
  - **`.exl-hl-note-content`**: Clean themed card containing only Title, ContentEditable body, and bottom-right resize handle.
- Added 2-mode pinning (**Floating** vs. **Pin to Area**): pinning inspects `document.elementsFromPoint` beneath the content's top-left anchor, locks to the nearest scrollable ancestor container (or document body) via a resilient CSS selector + scroll-relative `(offsetX, offsetY)`, tracks container & window scroll via a capture-phase scroll listener (`rAF`-throttled), and automatically re-pins when dropped onto a different scrollable area.
- Wired **`Scroll to view`** (`scrollToStickyNote` scrolling both outer window and inner scrollable container + attention pulse) for pinned notes on the active page, and combined **`Open page and scroll to view`** (`penaPendingStickyScroll` handoff on page load) for notes on other pages.

### C. Screen Recording MP4 / GIF Export & Fullscreen Video Player Tab (`utils/gif-encoder.js`, `utils/video-converter.js`, `video-player.html`, `video-player.js`, `sidepanel.html`, `sidepanel.js`)
- Labeled the native recording download button with its actual source format (`WEBM` / `MP4`).
- Built zero-dependency local **`MP4`** (`MediaRecorder` native `video/mp4` re-encoder preserving audio via `AudioContext`) and **`GIF`** (`utils/gif-encoder.js` pure-JS GIF89a LZW encoder) exporters with an inline expandable `.video-export-drawer` featuring `Low Res`, `Normal`, and `High Res` presets, live estimated file sizes, conversion progress bar, and a **20-second** max duration limit for GIF eligibility.
- Replaced the inline `<video>` native fullscreen control (`controlsList="nofullscreen"`) with a custom overlay Fullscreen button that opens a dedicated extension player tab (`video-player.html?id=...`) loading the `Blob` directly from `LocalDb`.

### D. Screenshot Annotation Studio Highlighter Upgrades (`modules/screenshotManager.js`)
- Added an explicit **`#exl-studio-shortcuts`** header bar and live `#exl-hl-readout` indicator stating all highlighter wheel shortcuts.
- Fixed Ruler UI vs. canvas highlight alignment by scaling `#exl-ruler-guide` 1:1 from canvas coordinates (`canvasRect.width / fabricCanvas.width`) and replacing the loose `fabric.Line` with a rotated `fabric.Rect` strictly clamped to `[-rulerWidth/2, +rulerWidth/2]` × `rulerHeight` (hybrid: single-click stamps the exact Ruler UI rectangle, click-and-drag freezes the ruler and highlights strictly inside its slot).
- Wired **`Alt + Scroll`** (Ruler angle), **`Ctrl + Scroll`** (Ruler length/width up to screenshot width, preventing browser zoom), **`Shift + Scroll`** (Ruler height & Handsfree brush height up to screenshot height), and added a draggable **`▭ Rectangle`** highlight mode with **`Alt + Scroll`** live corner radius (`rx`/`ry`) adjustment.

---

## 8. Side Panel Header Settings, Redesigned Pena Top Banner, Layers Integration & Interactive Walkthrough

### A. Side Panel Settings Relocated to Header Actions (`sidepanel.html`, `sidepanel.js`, `styles.css`)
- Removed `#tab-settings` from the `.tabs` navigation strip so the tab bar focuses strictly on content views (`Notes`, `Sticky Notes`, `Highlights`, `Bookmarks`, `Shots`, `Videos`).
- Added a monochrome gear SVG icon button (`#btn-open-settings`) in `.sp-header-actions` alongside the World Clock globe button (`#btn-open-worldclock`) and the new Walkthrough button (`#btn-open-walkthrough`). Clicking `#btn-open-settings` toggles `#content-settings` on/off and restores the user's previous tab (`lastNonSettingsTab`) when closed.

### B. Redesigned Dark-Glass Pena Top Banner & Revamped Tools (`content_script_highlighter.js`, `modules/styles/highlighter.css`, `modules/highlighter.js`)
- Replaced legacy Salesforce/StartNote banner branding (`✨StartNote` + typewriter animation) with the extension logo (`icons/icon-48.png`) and **Pena** wordmark in the unified Side Panel dark-glass theme (`rgba(19, 23, 36, 0.95)`, `#6366f1` indigo accents, monochrome SVG icons, circular Popup-Bar-style swatches).
- Moved the `.exl-banner-label` (`Tools`) out of the brand section and into `#exl-hl-banner > .exl-banner-container > .exl-banner-section.exl-banner-actions`.
- Reorganized the banner into 4 focused sections reflecting current extension capabilities:
  1. **Brand**: Pena logo + title.
  2. **Highlight**: `Highlight` + `Censor` (blur-redact active text selection directly) + 11 circular color swatches.
  3. **Layers**: Dark-glass layer switcher dropdown (replacing the legacy white dropdown) with inline right-click dark-glass rename/delete context menu.
  4. **Tools**: `Add Note`, `Bookmark`, split `Capture ▾` (Area main click + 5-mode dark-glass dropdown: `Area`, `Screen`, `Scrollable Area`, `Full Page`, `Force Full Page`), `Record` / `Stop Rec`, Whole-Page `Theme` cycler (`Auto → Dark → Light` synced with `PageThemeEngine` / `tm_site_overrides`), and `Sidepanel` (retiring the duplicate legacy `Collections` banner button).

### C. Layers Compatibility Repair & Cross-Feature Integration (`modules/layerManager.js`, `modules/stickyNotes.js`, `content_script_highlighter.js`, `sidepanel.html`, `sidepanel.js`, `styles.css`)
- **Orphan Purge on Delete**: Added `purgeLayerData(layerId, pageUrl)` in `LayerManager.deleteLayer()` so deleting a layer removes its scoped `exl_highlights_*` and `exl_notes_*` keys from `chrome.storage.local` and matching records from `LocalDb`.
- **SPA Navigation Sync**: Added `LayerManager.reloadForNewUrl()` and invoked it inside `HighlighterController.reloadForNewUrl()` before reloading highlights and sticky notes, updating the banner layer button label automatically.
- **Cross-Layer Side Panel Routing & Filtering**: Added `.layer-badge` chips and dynamic Layer filter dropdowns (`#highlights-layer-filter`, `#sticky-layer-filter`, shown whenever >1 layer exists) in Side Panel `Highlights` and `Sticky Notes`. Acting on an item from an inactive layer (`showStickyNote`, `scrollToStickyNote`, `createStickyFromHighlightNote`, or pending `penaPendingStickyScroll`) automatically switches the page to that layer via `ensureLayerActive()`.

### D. CSP-Clean Interactive Walkthrough (`walkthrough.html`, `walkthrough.js`, `popup.html`, `popup.js`)
- Built a zero-inline-script, zero-CDN interactive walkthrough & QA sandbox covering all 8 Pena capability stations (Highlight/Censor/Layers, Stacked Sticky Notes + Dual Scrollable Panes Pinning, 5-Mode Screenshots + Studio Highlighter shortcuts, Live-Motion Screen Recording + MP4/GIF export, Unicode Text Formatter, World Clock, Popup Bar v2 / Floating Corner / Page Theme Engine, and Redesigned Banner / Header Settings / Local Privacy) with persistent step progress, QA notes/verdicts, local GIF preview loaders, Markdown QA report export, and protocol-aware guidance.
- Wired both Popup (`#openGuideBtn`) and Side Panel header (`#btn-open-walkthrough`) to launch `walkthrough.html`.

---

## 9. World Clock Timing Format Fix, Draggable Timezones, Hover-Between Inserter & Floating Corner UX

### A. World Clock Timing Format UI, Token Formatters & 12h/24h Toggle (`preact-modules/ui/select.js`, `preact-modules/lib/date-fns.js`, `preact-modules/lib/date-fns-tz.js`, `preact-modules/lib/timezone-utils.js`, `preact-modules/components/CopyActions.js`, `preact-modules/components/MeetingScheduler.js`, `preact-modules/worldclock-tailwind.css`)
- **Root Cause**:
  - `preact-modules/ui/select.js` rendered an empty `<select>` containing an invalid `<span>` (`SelectValue`), dumped `<SelectItem>` `<option>` nodes outside `<select>`, and never forwarded `value`/`onValueChange` from `<Select>`.
  - `formatTokens()` in `preact-modules/lib/date-fns.js` left literal `'T'` quotes intact, failed to replace `SSS`/`SSSSSS`, and matched `xx` as two separate `x` tokens (`+08:00+08:00`).
  - `CopyActions.js` passed shifted `TZDate` objects into `formatInTimeZone()` (double-shifting copied times), and `simple` format sliced city names (`NEW`/`KUA`) instead of using real timezone abbreviations.
- **Fix**:
  - Rewrote `<Select>` to collect `<SelectItem>` / `<SelectGroup>` VNodes from `<SelectContent>` into a styled dark-glass native `<select>` with working chevron and zero orphaned `<option>` tags.
  - Fixed `formatTokens()` to unquote `'...'` literals, format `SSS`/`SSSSSS` milliseconds, emit compact `xx` (`+0800`) vs. colon `XXX` (`+08:00`), defensively unwrap `TZDate._utcMs` in `date-fns-tz.js` (and pass `sourceDate` in `convertTime()`), and use `getTimezoneAbbreviation()` in `COPY_FORMATS`.
  - Added a live formatted preview chip in both `CopyActions` and `MeetingScheduler`, plus a shared persistent **12h / 24h** display toggle and synced `copyFormat` preference across Converter, Meeting Timeline, and World Map (`popup.html` & `worldclock.html`).

### B. Unified Drag-to-Reorder, Meeting Row Actions & Hover-Between `(+)` Add Timezone Picker (`preact-modules/components/TimezoneInsertSlot.js`, `TimeConverter.js`, `MeetingScheduler.js`, `worldclock-embed.js`, `worldclock.js`)
- Unified timezone state around an ordered `zones` array + `homeZone` (backward-compatible with legacy `{ localZone, targetZone, favorites }` storage).
- Added 6-dot drag handles and HTML5 drag-to-reorder across both Converter and Meeting Timeline rows (strictly isolated from horizontal meeting-bar dragging in `.wc-timeline-grid`).
- Added inline **Set Home** and **✕ Remove** icon actions directly on every Meeting Timeline and Converter row.
- Built reusable `<TimezoneInsertSlot>` rendered between every pair of list items: hovering fades in a horizontal divider with a centered **(+) Add timezone** pill that opens an inline searchable timezone picker inserting at that exact index.

### C. Floating Corner Animated Pena Gradient, Idle Semi-Transparency & Per-Site Controls in `.fc-footer-utils` (`shared/floating-config.js`, `shared/floating-menu-styles.js`, `content_script_highlighter.js`, `popup.html`, `popup.js`)
- Styled `.fc-trigger` with the Pena brand icon gradient (`#f59227 → #ee5a6f → #dd428f → #9353d3`) driven by a gentle `10s ease-in-out` (`14s` in Calm feel, disabled under `prefers-reduced-motion: reduce`) `@keyframes fc-pena-gradient-flow` drift animation across all 4 floating corner styles.
- Set closed, unhovered, unfocused `.fc-trigger` buttons to `opacity: 0.38` across all 4 floating corner styles (smoothly transitioning to `1.0` on hover, focus, or open) so content behind the button stays readable.
- Extended `floatingButtonConfig` with per-site `disabledDomains` and `siteCorners` helpers (`getEffectiveCorner`, `isFloatingDisabledForHost`).
- Upgraded `.fc-footer-utils` to a 2×2 utility grid containing `Pin Banner`, `Disable HL`, **Switch Side** (`Move Left`/`Move Right` per-site), and **Hide Here** (per-site disable with an interactive **Undo** toast and 1-click re-enable controls in Popup **Site Controls** and **Sites → Hidden Floating Button Sites**).

---

## 10. Sticky Notes Idle Translucency, Hover-Peek & Chrome Web Store `v1.0.0` Shipping Prep

### A. Sticky Notes Idle Translucency, Fading Options Dock, Collapsed Hover-Peek & Expanded-Only Toolbar (`modules/styles/highlighter.css`, `modules/stickyNotes.js`)
- Set idle `.exl-hl-note` cards (both collapsed and expanded) to semi-transparent `opacity: 0.42`, rising smoothly to `1.0` on `:hover`, `:focus-within`, `.exl-hl-dragging`, `.exl-hl-note-pulse`, or while color swatches are open.
- Made the detached `.exl-hl-note-options` dock and `.exl-hl-note-options-row` fade out (`opacity: 0; pointer-events: none; transform: translateY(±4px)`) when idle and fade in cleanly on hover/focus/drag/swatches-open in both collapsed and expanded states, adding an invisible `10px` `::after` hover bridge across the `6px` gap between card and dock.
- Restricted `.exl-hl-note-toolbar` strictly to expanded sticky notes (`:not(.exl-hl-note-collapsed)`) on hover/focus/active so collapsed notes stay clean while hovering.
- Replaced inline `body.style.display` toggles with CSS-driven collapse & hover-peek rules (`.exl-hl-note-collapsed:hover .exl-hl-note-content { height: fit-content !important; max-height: 60vh; }`) so hovering a collapsed sticky note peeks its body at `fit-content` without permanently uncollapsing it; blurred the collapse button on collapse and auto-focused new note editors on creation.

### B. Chrome Web Store `v1.0.0` Shipping Suite (`manifest.json`, `CHROMEWEBSTORE.md`, `privacy-policy.html`, `scripts/package-cws.mjs`, `scripts/generate-store-assets.mjs`, `dist/pena-v1.0.0.zip`, `store-assets/`)
- Bumped release version to `1.0.0` across `manifest.json`, UI badges (`popup.html`, `updated.html`, `playground.html`, `walkthrough.html`, `walkthrough.js`, `tests/test-page.html`), and store documentation.
- Cleaned `manifest.json` for CWS review (removed `update_url`, tightened `web_accessible_resources` by removing unused `img/*` and `modules/*.js`) and pruned verified dead legacy files (`modules/hybridStorageManager.js`, `img/`, `preact-modules/timezone-utils.js`, `lib/timezone-database/`).
- Updated `CHROMEWEBSTORE.md` and `privacy-policy.html` to `v1.0.0` with complete permission & `<all_urls>` `host_permissions` justifications, accurate Chrome Sync vs. local-only privacy disclosures, and CWS-compliant store copy (zero internal implementation details).
- Built zero-dependency CWS pre-flight audit + POSIX forward-slash ZIP packager (`scripts/package-cws.mjs` -> `dist/pena-v1.0.0.zip`, 13 automated CWS checks).
- Built live Playwright store-asset generator (`scripts/generate-store-assets.mjs`) producing 5 `1280×800` screenshots and a `440×280` Small Promo Tile in `store-assets/`.

---

## 11. Backlog Round: Full-Workspace Import/Export, Hardened Bookmarks & Upgraded Dark-Glass Screenshot Editing Studio

### A. Full-Workspace Import & Export Repair (`utils/export-import.js`, `popup.html`, `popup.js`, `sidepanel.js`, `content_script_highlighter.js`)
- **Root Cause**: Side Panel `ExportImport.exportJSON()` only exported `Storage.getAllNotes()` (`notes_map`), yielding `{}` whenever the user had highlights/sticky notes/bookmarks/settings without regular page notes; Popup `Backup` exported extension-origin `LocalDb` only (which content scripts never write to).
- **Fix**: Rebuilt `utils/export-import.js` as a unified `pena-workspace-v2` full-workspace exporter/importer shared by both Side Panel Settings and Popup Backup. Exports Page Notes, Highlights + attached notes, Sticky Notes, Multi-Layer definitions, Bookmarks & Collections, Screenshots, Recordings metadata (excluding binary blobs), World Clock, Site Rules, and `chrome.storage.sync` preferences into structured JSON as well as multi-section Markdown, Text, and XML. Added deferred `URL.revokeObjectURL` cleanup, lossless round-trip JSON import (plus legacy `LocalDb` & `notes_map` compatibility), Side Panel full-view refresh, and live `penaWorkspaceImported` reload broadcast to open tabs.

### B. Bookmark Storage Alignment, Auto-Default Collection & Side Panel Parity (`modules/bookmarkManager.js`, `content_script_highlighter.js`, `modules/styles/highlighter.css`, `sidepanel.html`, `sidepanel.js`, `styles.css`)
- **Root Cause**: `BookmarkManager.loadData()` prioritized `exl_bookmarks_v1` while `saveBookmarks()`/`saveCollections()` wrote to unversioned `exl_bookmarks`/`exl_bookmark_collections` (risking silent data loss after reload); first-time bookmarking hit a dead-end alert when zero collections existed; Side Panel Bookmarks lacked scope/collection filters, inline edit, copy URL, description display, quick bookmark/collection creation, and collection `bookmarkIds` orphan cleanup on delete; bookmark modals interpolated unescaped HTML and used light-mode inline styles.
- **Fix**: Unified canonical persistence on `exl_bookmarks_v1` & `exl_bookmark_collections_v1` (migrating legacy keys + live `chrome.storage.onChanged` sync), added `ensureDefaultCollection()` (`General`) and inline `+ New` collection creation inside the dark-glass `.exl-hl-modal`, fixed HTML escaping, and upgraded the Side Panel `Bookmarks` tab with `+ Bookmark Page`, `+ Collection`, Scope & Collection filters, Collection badges, descriptions, inline Edit, Copy URL, and orphan-free Delete.

### C. Screenshot Editing Studio Subtool Overhaul & Dark-Glass UI Redesign (`modules/screenshotManager.js`, `modules/styles/highlighter.css`)
- Upgraded **Redact** to match **Highlight**'s full precision: selectable **Pixelate** (adjustable pixel block size), **Blur** (real Gaussian canvas blur with adjustable strength), and **Solid** (Dark Slate or Active Color) styles across **Rectangle** (corner radius + `Alt+Scroll`), **Ruler** (true rotated background sampling + `Angle °` / `Width px` / `Height px` + `Alt/Ctrl/Shift+Scroll` + `#exl-ruler-guide`), and **Handsfree** (masked freehand pixelate/blur/solid brush + `Shift+Scroll`).
- Upgraded every Studio subtool: drag-to-draw **Box** (corner radius, fill, dashed) and **Circle/Ellipse** (`Shift` circle snap, fill, dashed), **Arrow** (`Shift` 45° snap, dashed, Group recoloring), **Text** (`Font Size` slider, Bold, high-contrast Pill BG), **Callout** (`Badge Radius`, live `Next Badge: #N` + `Reset to #1`, Group recoloring), **Draw** (`Brush Width` slider), and **Select** (`Duplicate Selected`, single-step multi-delete history, universal recoloring, and `Ctrl+Z` / `Ctrl+Y` / `Delete` / `Esc` + tool hotkeys).
- Redesigned `#exl-annotation-modal` into Pena's dark-glass aesthetic (`#exl-studio-toolbar` with 6 quick color swatches + live undo/redo disabled states) with contextual subbars (`#exl-highlight-subbar`, `#exl-redact-subbar`, `#exl-tool-subbar`) featuring direct interactive sliders, `-`/`+` steppers, `0°` resets, explicit unit readouts (`Angle: 0° · Width: 240px · Height: 24px`), and scannable plain-English instructions.

---

## 12. Verification Summary
- Syntax verified (`node --check`) across all modified and newly created `.js` and `.mjs` files.
- CWS pre-flight auditor & packager (`node scripts/package-cws.mjs`) passes all 13 checks and emits clean `dist/pena-v1.0.0.zip`.
- End-to-end Playwright suite (`node tests/validate-extension.mjs`) extended with assertions for:
  - Full-page screenshot stitching geometry (fixed header captured at top, not duplicated across middle slices, bottom marker present).
  - Extension-origin `LocalDb` (`v2`) recording Blob persistence, `OFFSCREEN_SAVE_RECORDING_META` background persistence (no offscreen `chrome.storage` crash), `GET_TAB_RECORDING_STATUS`, inline `<video>` player, `MP4`/`GIF` export drawer + 20s GIF cap + `GIF89a` encoding, and `video-player.html` fullscreen tab.
  - All-4-mode Popup Bar censor style toggles (`Blur`, `Solid`, `Match BG`) and SVG `To Sticky` controls.
  - Redesigned stacked Sticky Notes (`180px` min-width, dark-glass `.exl-hl-note-options`, expandable swatches), scrollable container pinning + scroll tracking, and Side Panel `📌 Sticky Notes` `Scroll to view` / `Open page & scroll to view` + icon buttons with tooltips.
  - Screenshot Studio header shortcuts, Ruler `Alt/Ctrl/Shift + Scroll` with exact 1:1 Ruler UI ↔ Fabric `rect` geometry, Handsfree `Shift + Scroll` height, and Rectangle highlight drag with `Alt + Scroll` corner radius.
  - Side Panel Settings relocated to `#btn-open-settings` header toggle, redesigned dark-glass Pena Top Banner (`Pena` branding, `Tools` label inside `.exl-banner-actions`, Censor, 5-mode Capture dropdown, Theme cycler, dark-glass Layers), Layers create/filter/badge/auto-switch/delete orphan purge, and `walkthrough.html` 8-station CSP-clean interactivity.
  - World Clock `<Select>` zero-orphan dropdown + accurate ISO/Strict/Simple formatters + live preview + 12h/24h toggle, unified drag-to-reorder across Converter & Meeting Timeline, Meeting row Remove, hover-between `(+)` Add Timezone exact-index insertion, and Floating Corner idle `0.38` opacity + animated Pena gradient + `.fc-footer-utils` per-site Switch Side & Hide Here with Undo restore.
  - Sticky Notes idle translucency (`0.42`), fading `.exl-hl-note-options-row`, expanded-only `.exl-hl-note-toolbar`, collapsed hover-peek (`height: fit-content`), and CWS `v1.0.0` manifest, `dist/pena-v1.0.0.zip`, and `store-assets/` PNG dimension checks.
  - Dynamic `popup.html` resizing (`420px` on `Actions`, `760px` on `Clock`), searchable city add (`Sydney`), non-zero-height Meeting Timeline bar, and expanded `WorldMap` SVG (`> 650px` wide).

---

## 13. v1.0.2: Enhanced Safe Browsing Hardening, Welcome/Studio Parity, LinkedIn Formatter Fix & GitHub Pages

### A. Chrome Web Store & Enhanced Safe Browsing Security Hardening (`manifest.json`, `background.js`, `scripts/package-cws.mjs`, `CHROMEWEBSTORE.md`, `privacy-policy.html`, `AGENTS.md`)
- **Root Cause**: Dead Main-World `blob:` `<script type="module">` injection (`preact-modules/preact-bridge*.js`), broad `web_accessible_resources` exposing `preact-modules/*` and `shared/*` JS to all websites, `<all_urls>` host matches including `file://`, missing explicit MV3 `content_security_policy`, and unvalidated service-worker message/URL boundaries increased static review risk; additionally, Chrome's "not trusted by Enhanced Safe Browsing" prompt is an account-level publisher tenure/reputation signal requiring a verified CWS developer profile + live HTTPS privacy policy alongside a clean security surface.
- **Fix**:
  - Removed 7 verified-unused legacy bridge/timezone/capture files and removed them from `manifest.json`.
  - Bumped `manifest.json` to `1.0.2`, added `minimum_chrome_version: "116"`, `homepage_url: "https://sifary.github.io/pena-chrome-extension/"`, explicit strict `"content_security_policy": { "extension_pages": "script-src 'self'; object-src 'self';" }`, scoped matches/host permissions strictly to `["http://*/*", "https://*/*"]`, and narrowed `web_accessible_resources` to `["icons/icon-48.png"]` with `"use_dynamic_url": true`.
  - Hardened `background.js`: added `sender.id === chrome.runtime.id` guard, `isAllowedTabUrl` allowlist (`http:`, `https:`, or own extension origin) for `OPEN_TAB`, `data:video/` / `data:audio/` / `data:application/octet-stream` validation before `fetch()` in `SAVE_RECORDING_BLOB`, own extension-origin + `exl_recordings_v1_` key validation in `OFFSCREEN_SAVE_RECORDING_META`, `{ frameId: info.frameId }` relay on `contextMenus.onClicked`, and `?reason=install|update` routing to `updated.html`.
  - Expanded `scripts/package-cws.mjs` to **18 automated pre-flight checks** (verified **18/18 PASS**, building `dist/pena-v1.0.2.zip`, 102 files, 903.7 KB).

### B. Welcome / Style Studio / Walkthrough Full Parity (`pages/studio.js`, `pages/studio.css`, `shared/highlighter-overlay.js`, `updated.html`, `playground.html`, `walkthrough.html`, `walkthrough.js`, `popup.html`, `popup.js`, `sidepanel.js`)
- **Root Cause**: `StudioHighlightEngine` attempted to render censored text via the CSS Custom Highlight API (`::highlight()`), which cannot apply `text-shadow` blur or background redaction—causing Blur/Solid/Match-BG to paint a translucent slate highlight instead of obscuring text. Hover-note tooltips, interactive `To Sticky` previews, Lock Blurs, and the 4 `.fc-footer-utils` controls were missing/incomplete in the sandbox, while `updated.html`, `playground.html`, and `walkthrough.html` still contained stale `"Google Drive"` copy and old mode labels.
- **Fix**:
  - Upgraded `StudioHighlightEngine` to wrap censored ranges in real `.studio-censor[data-censor-mode="blur|solid|bg-match"]` spans (splitting text nodes safely, updating `bg-match` on theme toggle, and cleanly unwrapping back to color highlights on recolor) plus a live **Lock Blurs** toggle (`#btn-toggle-censor-lock`).
  - Wired `onConvertToSticky` in `shared/highlighter-overlay.js`, rAF hover-note tooltips, interactive `.studio-sticky-preview` cards in `#studio-sticky-stage`, all 4 `.fc-footer-utils` buttons (`Pin Banner`, `Disable HL`, `Move Left/Right`, `Hide Here` with Restore banner), first-install Welcome hero (`?reason=install`), `icons/icon-48.png` headers, and zero `"Google Drive"` copy across all pages.
  - Wired Popup and Side Panel Walkthrough buttons to the live GitHub Pages walkthrough (`https://sifary.github.io/pena-chrome-extension/walkthrough.html`) while keeping local `updated.html?reason=install` + `📖 Live Walkthrough` button for first-install onboarding.

### C. LinkedIn ("Create a post") / Quill Text Formatter & SPA Performance Fix (`modules/textFormatter.js`, `modules/contextMenuHandler.js`, `modules/keyboardShortcuts.js`, `content_script_highlighter.js`, `modules/theme-engine.js`, `modules/highlighter.js`)
- **Root Cause**: `ContextMenuHandler` mutated `contenteditable` ranges directly with `range.deleteContents()` + `range.insertNode()` (which Quill/LinkedIn `.ql-editor`, Lexical, and ProseMirror reject or overwrite on reconciliation), lost selections on `contextmenu` blur, skipped `<input>` elements, and maintained a continuous `selectionchange` live-`Range` listener. Simultaneously, `setupFixedElementObserver()` ran synchronous `node.querySelectorAll('*')` + `window.getComputedStyle()` on every DOM insertion, and `ThemeEngine._watchDynamicMutations()` rescanned the entire `document.body` on every mutation—causing severe forced-reflow stalls on heavy SPAs like LinkedIn.
- **Fix**:
  - Rebuilt `modules/textFormatter.js` with precomputed O(1) lookup tables (`STYLE_ARRAYS` / `REVERSE_MAP`), case-insensitive style aliases (`boldserif` -> `boldSerif`), and `convertCase()`.
  - Rebuilt `modules/contextMenuHandler.js` with Shadow-DOM-aware `resolveEditableRoot`, capture-phase `contextmenu` cloned `Range` snapshotting (removing continuous `selectionchange`), full `<input>`/`<textarea>` support with native prototype `.value` setters, and a 3-tier `contenteditable` replacement cascade (`document.execCommand('insertText')` preserving `Ctrl+Z` undo -> `ClipboardEvent('paste')` -> `Range` + `InputEvent`).
  - Eliminated synchronous `MutationObserver` reflow storms across `content_script_highlighter.js`, `modules/theme-engine.js` (incremental `pendingRoots` + `[data-tm-id]` skip), and `modules/highlighter.js`, skipping mutations inside `[contenteditable]` editors and Pena UI (`#pena-*`, `#exl-*`). Verified 40-node editable DOM burst executes in **`0.4ms`** (Playwright Test 6).

### D. GitHub Repository & GitHub Pages (`docs/`, `scripts/sync-pages.mjs`, `README.md`, `.gitignore`, `store-assets/`)
- Created `docs/` GitHub Pages site (`docs/index.html`, `docs/.nojekyll`, synced `docs/walkthrough.html`, `docs/walkthrough.js`, `docs/privacy-policy.html`, `docs/icons/`, `docs/store-assets/`) automated by `node scripts/sync-pages.mjs`, regenerated all 7 `v1.0.2` store PNGs (`node scripts/generate-store-assets.mjs`), added `.gitignore` and `README.md` with GitHub Pages activation instructions, and verified **26/26** Playwright tests (`node tests/validate-extension.mjs`).

---

## 14. Zero Host-Page Post-Load Layout Shift, Instant Init & `explaination.md` Rewrite (`v1.0.2`)

### A. Eliminated Post-DOM-Load Left Shift & Host Style Clobbering (`modules/styles/highlighter.css`, `content_script_highlighter.js`, `shared/highlighter-overlay.js`, `modules/theme-mismatch-prompt.js`)
- **Root Cause**:
  1. `modules/styles/highlighter.css` applied `margin: 0 !important`, `padding-left/right/top: 0 !important`, and `background-attachment: fixed !important` to `body:has(.exl-hl-banner)`, `body[data-exl-hl-banner-hidden]`, `html:has(...)`, and `body > *:first-child` — overriding `body { max-width: 840px; margin: 0 auto; padding: 32px 20px 64px; }` on pages like `privacy-policy.html` and snapping centered content flush left.
  2. `HighlighterController.init()` eagerly created `#exl-hl-banner` even in default Floating Corner mode, mutated host skip links, set `data-exl-hl-banner-hidden="true"`, and called cleanup paths (`adjustPageLayout(false)`, `removeEarlyLayoutAdjustment()`, `handleBannerClose()`, `handleUrlChange()`) that inspected host computed `paddingTop`/`marginTop` and overwrote them with `0 !important`.
  3. `#pena-highlighter-overlay-host` and `[data-tm-prompt-host]` lacked explicit out-of-flow `position: fixed; inset: 0; pointer-events: none;` host styling, and `highlighter.css` declared unprefixed global `@keyframes` (`fadeIn`, `slideUp`, `slideIn`, `slideOut`, `slideInUp`, `slideOutDown`, `loading`).
- **Fix**:
  - Removed all global `html`, `body`, and `body > *:first-child` layout override rules from `modules/styles/highlighter.css` and prefixed every `@keyframes` declaration with `exl-hl-`.
  - Lazy-created `#exl-hl-banner` only when explicitly pinned; replaced destructive cleanup overrides with strictly reversible additive `padding-top` (`basePaddingTop + 48px`) on `<body>` when the banner is visible, saving and restoring the exact original inline `padding-top` (plus original inline `top`/`display` on adjusted fixed headers/skip links) on hide without ever touching horizontal margins or paddings.
  - Locked `#pena-floating-corner-host`, `#pena-highlighter-overlay-host`, and `[data-tm-prompt-host]` strictly out-of-flow on `document.documentElement` (`position: fixed !important; inset: 0 !important; pointer-events: none !important; overflow: visible !important;`).

### B. Eliminated 10-Second Startup Stall on Simple Pages (`modules/highlighter.js`, `modules/stickyNotes.js`)
- **Root Cause**: Both `Highlighter.waitForDOMReady(5000)` and `StickyNotes.waitForDOMReady(5000)` polled sequentially for `<article>`, `<main>`, `[role="main"]`, or `.content` — causing a 10-second delay before the Floating Corner mounted on pages without those landmarks (such as `privacy-policy.html`).
- **Fix**: Updated `waitForDOMReady(1500)` in both modules to resolve immediately when `document.readyState !== 'loading'` and `document.body` has content.

### C. Documentation & Regression Verification (`explaination.md`, `AGENTS.md`, `tests/validate-extension.mjs`)
- Rewrote `explaination.md` from outdated `v7.5.9` to `v1.0.2` (accurate directory tree, MV3 security boundaries, Mermaid architecture diagram, zero-layout-shift isolation, and dev/test scripts) and codified the zero-layout-shift rule in `AGENTS.md`.
- Added Playwright **Test 23** asserting zero layout shift on `privacy-policy.html` (`bodyLeft=193px`, `paddingTop=32px`, `paddingLeft=20px`), zero shift on flex `html`/`body` hosts with `>= 48px` padding (`flexLeft=290px`, `paddingTop=60px`), and lossless additive pin/unpin banner clearance (`32px -> 80px -> 32px`). Verified **27/27 PASS** and **18/18** CWS pre-flight checks (`dist/pena-v1.0.2.zip`).

---

## 15. v1.1.0: Unified Design System, Pena Moments, Resilient Anchoring, Local Archiving & Offline Reader View

### A. Design System Alignment & Pena Moments (`shared/reward-{styles,catalogue,controller}.js`, `popup.*`, `sidepanel.*`, `styles.css`, `worldclock*`, `floating-menu-*`, `highlighter-overlay.js`, `modules/styles/highlighter.css`, `pages/studio.*`, `walkthrough.*`)
- **Tokens & Accessibility**: Replaced legacy `#0a66c2` LinkedIn blue in `popup.html`, `worldclock-tailwind.css`, and `worldclock.html` with Pena Indigo (`#4f46e5`/`#6366f1`/`#818cf8`), aligned dark-glass surfaces to `#0b0f19`/`#131724`/`#1b2234`, added `:focus-visible` outlines and `@media (prefers-reduced-motion: reduce)` across all surfaces, removed `transition: all`/`box-shadow` layout transitions, paused idle FAB gradient (`animation-play-state: paused` until hover/open), replaced emoji chrome with monochrome SVGs, and replaced blocking `prompt()`/`confirm()` dialogs in Layer management, Bookmark Collections, and Walkthrough Reset with inline dark-glass composers and Undo toasts.
- **Pena Moments & Capability Collections**: Built `PenaV2.reward(event)` with `prefers-reduced-motion` static fallback (`particles: 0`), cooldowns, `<= 12` temporary DOM node caps, pre-playback persistence for Tier 3 once-ever milestones (`exl_reward_milestones_v1`), and private local Capability Collections (`Discover`, `Master`, `Organise`).

### B. Phase 1: Resilient Highlighting, Tags, Color Meanings & Searchable Library (`modules/anchorEngine.js`, `modules/highlighter.js`, `utils/storage.js`, `sidepanel.js`)
- Fixed `utils/storage.js` `saveNote()` bug where `{ id: null }` overwrote `crypto.randomUUID()` and prevented multiple notes on the same page; fixed `v1`/`v2` highlight key mismatch and excluded internal `exl_backup_*` keys from workspace exports.
- Built `PenaV2.AnchorEngine` with TreeWalker multi-text-node `wrapRangeSafely()` (supporting selections across `<strong>`/`<a>`/`<code>`), composite DOM + 64-char `TextQuoteSelector` + `TextPositionSelector` + FNV-1a anchors, and 4-tier restoration (`live` → `reanchored` → fuzzy `>= 0.72` `changed` retaining `originalText` → `orphaned` after 3.5s settle).
- Added `#tags`, customizable Color Meanings, Page Summary Notes, batch-tagging, Group-by-Page, multi-filter Side Panel Library, and `LocalDb.highlights` mirroring.

### C. Phase 2: Local Page Snapshots, Sensitive-Page Guard, Word-Level Diffs & Storage Manager (`modules/sensitivePageGuard.js`, `modules/articleExtractor.js`, `modules/passageDiff.js`, `modules/localDb.js`, `background.js`, `utils/export-import.js`, `modules/storageQuotaManager.js`)
- Upgraded `LocalDb` to `DB_VERSION = 3` (`page_versions` store) with `unlimitedStorage`, automatic sanitized article capture on highlight, `contentHash` deduplication, `SensitivePageGuard` auto-skip for banking/webmail/medical/login/checkout/password/CC pages + excluded domains, non-destructive drift detection (`pendingLiveSnapshot`) with word-level LCS Diff Drawer (`Keep Original`, `Update`, `Keep Both`), segmented Storage Manager with per-site archive delete & retention cleanup, and Periodic Backup Reminders.

### D. Phase 3: Offline & Live Reader View, Multi-Format Exports & Zero-AI Daily Recap (`reader.html`, `reader.css`, `reader.js`, `utils/export-import.js`, `sidepanel.js`, `popup.js`)
- Built `reader.html` supporting offline `?versionId=`/`?url=` playback, live `?tabId=` extraction with sensitive-page confirmation, Dark/Light/Sepia themes, typography/width preferences, live highlighting synced back to `chrome.storage.local` + `LocalDb`, version comparison, and Page Summary editing.
- Added Per-Page Markdown (YAML frontmatter), Copy Markdown Quotes, RFC-4180 CSV, Self-Contained Archival HTML exports, and an opt-in zero-AI Daily Recap card (`lastReviewedAt`).
