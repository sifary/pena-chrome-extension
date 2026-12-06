# Pena Extension — Next Implementation Backlog

> Recorded on 2026-12-03. All 4 items implemented and verified on 2026-12-03 (see `fixes.md` Section 11 & Test 21).

## 1. [DONE] Fix Import & Export (Empty JSON Export Bug)
- **Issue**: Exporting workspace data to JSON currently produces an empty object (`{}`).
- **Scope**:
  - Audit export collection logic across `popup.js`, `sidepanel.js`, `background.js`, and `shared/local-db.js` / `modules/dataExportImport.js`.
  - Ensure all user data (highlights across all layers, sticky notes, page notes, bookmarks, settings, layers metadata, screenshots metadata/data where appropriate, and exclusion of large binary recording blobs if intended — with clear user messaging) serializes accurately into non-empty JSON, Markdown, Text, and XML exports.
  - Verify round-trip import (`JSON` merge & replace modes) restores all exported entities cleanly and add a dedicated Playwright regression test asserting non-empty JSON structure + round-trip restore.

## 2. [DONE] Audit & Harden Bookmark Implementation & Cross-Feature Compatibility
- **Issue**: Verify that Bookmarks are rock-solid and fully compatible with all other Pena features.
- **Scope**:
  - Review bookmark creation, editing, search, scope filtering (`Current Page`, `Current Site`, `All Sites`), deletion, persistence, and deduplication across Top Banner, Floating Corner Menu, Popup, and Side Panel `Bookmarks` tab.
  - Check compatibility with Layers, SPA URL navigation, Side Panel real-time sync, Export/Import, and dark-glass UI styling/icons.
  - Fix any edge cases or broken wiring and add end-to-end Playwright assertions.

## 3. [DONE] Reassess & Enhance Every Subfeature of Screenshot Editing Studio
- **Issue**: Audit every tool inside Screenshot Editing Studio (`Select`, `Arrow`, `Box`, `Circle`, `Text`, `Draw`, `Highlight`, `Callout`, `Redact/Blur`, `Undo/Redo`, `Copy`, `Download`, `Save`) and bring every subfeature up to the same high standard.
- **Scope**:
  - Upgrade **Redact / Blur** to match the precision and versatility of **Highlight** (e.g., selectable styles like Solid / Pixelate / Blur, shapes/modes such as Rectangle, Ruler/Line, and Freehand/Brush, adjustable sizing/angle/radius).
  - Review and refine `Arrow`, `Box`, `Circle`, `Text`, `Draw`, `Callout`, `Select`/transform, color/stroke controls, and undo/redo history stability so every subtool feels polished and reliable.

## 4. [DONE] Redesign Screenshot Editing Studio UI/UX & Live Parameter Readouts
- **Issue**: Make the Screenshot Editing Studio toolbar, sub-toolbars, and instructions immediately clear, readable, and effortless to use.
- **Scope**:
  - Display clear, explicit live numeric readouts with units for active tools (e.g., `Angle: 0°`, `Width: 260 px`, `Height: 24 px`, `Radius: 8 px`) alongside direct interactive sliders / `-` `+` stepper controls (in addition to mouse-wheel modifiers).
  - Replace terse shortcut hints with comprehensible, scannable instructions (e.g., `Alt + Scroll: Angle (°)`, `Ctrl + Scroll: Width (px)`, `Shift + Scroll: Height (px)` plus clickable controls for trackpad/non-wheel users).
  - Polish layout, spacing, visual hierarchy, contrast, and responsive fit across standard and narrow viewports.
