# Pena — Highlighter, Notes & Web Capture (`v1.0.2`)

A local-first **Manifest V3** Chrome productivity suite combining multi-layer webpage highlighting, Blur/Solid/Match-BG text redaction, stacked Sticky Notes with scrollable-area pinning, a 5-mode Screenshot Editing Studio, local tab recording (WEBM / MP4 / GIF), a Unicode Text Formatter, Bookmarks & Collections, a Whole-Page OKLCH Light/Dark Theme Engine, and a World Clock & Global Meeting Finder.

- **Live Welcome & Showcase**: [https://sifary.github.io/pena-chrome-extension/](https://sifary.github.io/pena-chrome-extension/)
- **Live Interactive Walkthrough**: [https://sifary.github.io/pena-chrome-extension/walkthrough.html](https://sifary.github.io/pena-chrome-extension/walkthrough.html)
- **Privacy Policy**: [https://sifary.github.io/pena-chrome-extension/privacy-policy.html](https://sifary.github.io/pena-chrome-extension/privacy-policy.html)

---

## Key Features

- **Multi-Layer Highlights & Blur Censor**: Highlight across 11 colors organized into switchable Layers, attach inline notes (with 1-click conversion to Sticky Notes), or mask sensitive data with **Blur**, **Solid**, or adaptive **Match BG** + **Screenshot Lock**.
- **Stacked Sticky Notes**: Detached dark-glass Options Dock with idle translucency, hover-peek on collapsed notes, and 2-mode pinning (**Floating** vs. **Pin to Scrollable Area**) with Side Panel **Scroll to view**.
- **5-Mode Web Capture & Dark-Glass Studio**: Capture **Area**, **Screen**, **Scrollable Area**, **Full Page**, or auto-scroll **Force Full Page**; annotate in the Studio with live `°`/`px` sliders for **Highlight** and **Redact** (`Pixelate · Blur · Solid` × `Rectangle · Ruler · Handsfree`), arrows, drag-to-draw boxes/circles, and numbered callouts.
- **Tab Screen Recording & Local Export**: Record the active tab via `chrome.tabCapture` + Offscreen `MediaRecorder` with inline `<video>` playback, dedicated fullscreen player tab, and local **WEBM / MP4 / GIF** export.
- **Unicode Text Formatter (`Right-Click`)**: Style selected text into 𝗕𝗼𝗹𝗱, 𝘐𝘵𝘢𝘭𝘪𝘤, 𝐒𝐞𝐫𝐢𝐟, 𝙲𝚘𝚍𝚎, change case, or insert symbols inside `<input>`, `<textarea>`, and rich `contenteditable` composers (LinkedIn/Quill, Gmail, X).
- **World Clock & Global Meeting Finder**: Expanded `760px` Popup Clock tab & standalone planner with drag-to-reorder timezones, hover `(+)` timezone inserter, `12h/24h` toggle, live Solar Day/Night map, and timestamp/invite formatters.
- **100% Local Backup & Bookmarks**: Unified `pena-workspace-v2` JSON/Markdown/TXT/XML export & restore across Side Panel and Popup.

---

## Development & Verification

Zero-build Manifest V3 — load the repository root directly in `chrome://extensions` with **Developer mode** enabled.

```pwsh
# Refresh GitHub Pages files inside docs/
node scripts/sync-pages.mjs

# Run strict MV3 / CWS / CSP security pre-flight checks & build dist/pena-v1.0.2.zip
node scripts/package-cws.mjs

# Regenerate Chrome Web Store promotional screenshots (requires tests/node_modules Playwright)
node scripts/generate-store-assets.mjs

# Run full Playwright E2E validation suite
cd tests
npm install
cd ..
node tests/validate-extension.mjs
```

---

## Setting Up GitHub Pages (`docs/`)

To host the live HTTPS **Welcome**, **Interactive Walkthrough** (where Pena content scripts run directly on the page), and **Privacy Policy**:

1. Push the repository to `https://github.com/sifary/pena-chrome-extension` (`main` branch).
2. Open **Settings → Pages**: [https://github.com/sifary/pena-chrome-extension/settings/pages](https://github.com/sifary/pena-chrome-extension/settings/pages)
3. Under **Build and deployment**:
   - **Source**: **Deploy from a branch**
   - **Branch**: **`main`**
   - **Folder**: **`/docs`**
4. Click **Save** and wait ~1–2 minutes for the GitHub Pages deployment action to finish.
5. Verify the live URLs:
   - `https://sifary.github.io/pena-chrome-extension/` (Welcome & Setup Showcase)
   - `https://sifary.github.io/pena-chrome-extension/walkthrough.html` (Live HTTPS Walkthrough)
   - `https://sifary.github.io/pena-chrome-extension/privacy-policy.html` (CWS Privacy Policy URL)

---

## Chrome Web Store & Enhanced Safe Browsing Trust Checklist

Chrome's *"This extension is not trusted by Enhanced Safe Browsing"* prompt appears automatically for newer Chrome Web Store publisher accounts until publisher tenure matures (~a few months of clean compliance). Along with Pena's strict MV3 CSP (`script-src 'self'; object-src 'self';`), minimal `web_accessible_resources` (`use_dynamic_url: true`), zero remote code, and hardened `background.js` protocol checks:

1. Ensure **2-Step Verification (2FA)** is active on the Chrome Web Store Developer Google account.
2. Complete **Identity Verification** and **Trader / Non-Trader** declaration in the Chrome Web Store Developer Dashboard (matching Payments profile details exactly).
3. Verify your **Contact Email** in Account settings and optionally verify `https://sifary.github.io/pena-chrome-extension/` in Google Search Console.
4. Set **Privacy Policy URL** to `https://sifary.github.io/pena-chrome-extension/privacy-policy.html` and **Homepage / Support URL** to `https://sifary.github.io/pena-chrome-extension/`.
5. Upload `dist/pena-v1.0.2.zip` and maintain policy-compliant updates with zero rejections.
