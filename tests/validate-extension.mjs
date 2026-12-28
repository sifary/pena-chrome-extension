import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { WORLD_CLOCK_CHECKS } from './worldclock-ui.mjs';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const TEST_PAGE_PATH = path.join(import.meta.dirname, 'test-page.html');
const USER_DATA_DIR = path.join(import.meta.dirname, '.pw-user-data');

const results = [];
function record(name, passed, detail = '') {
  results.push({ name, passed, detail });
  const icon = passed ? 'PASS' : 'FAIL';
  console.log(`[${icon}] ${name}${detail ? ` — ${detail}` : ''}`);
}

function startStaticServer() {
  return new Promise((resolve) => {
    const html = fs.readFileSync(TEST_PAGE_PATH, 'utf8');
    const privacyHtml = fs.readFileSync(path.join(ROOT_DIR, 'privacy-policy.html'), 'utf8');
    const flexHostHtml = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Flex Host Layout Fixture</title>
    <style>
      html { display: flex; justify-content: center; background: #f8fafc; }
      body { display: flex; flex-direction: column; width: 700px; margin: 24px 0; padding: 60px 24px 40px; background: #ffffff; box-sizing: border-box; }
      h1 { margin: 0 0 12px; }
    </style>
  </head>
  <body>
    <h1 id="flex-heading">Flex Host Page</h1>
    <p>Verifies out-of-flow Shadow DOM hosts never affect flex html/body layouts or >= 48px host padding.</p>
  </body>
</html>`;
    const articleV1Html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="author" content="Dr. Hana Idris" />
    <title>Resilient Web Knowledge Systems</title>
  </head>
  <body>
    <header><nav>Navigation Bar Home Docs About</nav></header>
    <main>
      <article id="main-article">
        <h1>Resilient Web Knowledge Systems</h1>
        <p id="art-p1">Modern research workflows rely on <strong id="art-strong">multi-strategy anchoring</strong> across <a href="#ref" id="art-link">complex nested DOM</a> and <code id="art-code">inline code tokens</code> so annotations survive site redesigns without losing reader context.</p>
        <p id="art-p2">When a publisher updates a paragraph on a living webpage, local archival snapshots preserve the exact original wording alongside a clean offline reading copy stored safely inside browser IndexedDB.</p>
        <p id="art-p3">Researchers can inspect word-level differences between captured versions, organize highlights with semantic color meanings and tags, and export structured Markdown or self-contained archival HTML at any time.</p>
        <p id="art-p4">This removable closing sentence verifies orphan settling behavior when an author deletes a section completely from the live article.</p>
      </article>
    </main>
    <footer>Copyright 2026 Research Archive</footer>
  </body>
</html>`;
    const bankingLoginHtml = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Secure Account Sign In</title>
  </head>
  <body>
    <main>
      <article>
        <h1>Sign in to your account</h1>
        <p id="bank-p1">Enter your confidential banking credentials below to view private account balances and recent wire transfer confirmations.</p>
        <form action="/login" method="post">
          <input type="email" name="email" autocomplete="username" />
          <input type="password" name="password" autocomplete="current-password" />
          <button type="submit">Sign In</button>
        </form>
      </article>
    </main>
  </body>
</html>`;
    const articleV2Html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="author" content="Dr. Hana Idris" />
    <title>Resilient Web Knowledge Systems</title>
  </head>
  <body>
    <header><nav>Navigation Bar Home Docs About</nav></header>
    <main>
      <article id="main-article">
        <h1>Resilient Web Knowledge Systems</h1>
        <section class="redesign-wrapper"><div class="inner-wrap">
          <p id="art-p1">Modern research workflows rely on <strong id="art-strong">multi-strategy anchoring</strong> across <a href="#ref" id="art-link">complex nested DOM</a> and <code id="art-code">inline code tokens</code> so annotations survive site redesigns without losing reader context.</p>
        </div></section>
        <p id="art-p2">When a publisher updates a paragraph on a living webpage, local archival snapshots preserve the updated original wording alongside a clean offline reading copy stored safely inside browser IndexedDB.</p>
        <p id="art-p3">Researchers can inspect word-level differences between captured versions, organize highlights with semantic color meanings and tags, and export structured Markdown or self-contained archival HTML at any time.</p>
      </article>
    </main>
    <footer>Copyright 2026 Research Archive</footer>
  </body>
</html>`;
    const hybridGmailHtml = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Hybrid Gmail Polarity Fixture</title>
    <style>
      body {
        margin: 0;
        padding: 24px;
        background: #202124;
        color: #e8eaed;
        font-family: Arial, sans-serif;
      }
      body.host-light-shell {
        background: #f8fafc;
        color: #1e293b;
      }
      [role="main"] {
        background: #202124;
        color: #e8eaed;
        padding: 20px;
      }
      body.host-light-shell [role="main"] {
        background: #f1f5f9;
        color: #1e293b;
      }
      #gmail-white-card {
        background: #ffffff;
        color: #222222;
        padding: 18px;
        border-radius: 10px;
        margin-bottom: 16px;
      }
      #gmail-white-card a {
        color: #1155cc;
      }
      #dark-code-block {
        background: #1e1e1e;
        color: #d4d4d4;
        padding: 12px;
        border-radius: 8px;
        margin-top: 12px;
      }
      #sibling-stage {
        position: relative;
        padding: 18px;
        margin-bottom: 16px;
      }
      #sibling-white-backdrop {
        position: absolute;
        inset: 0;
        background: #ffffff;
        z-index: 0;
        border-radius: 10px;
      }
      #sibling-email-pane {
        position: relative;
        z-index: 1;
        background: transparent;
        color: #222222;
      }
      #mid-gray-card {
        background: #a0a0a0;
        color: #111111;
        padding: 14px;
        border-radius: 8px;
        margin-bottom: 16px;
      }
      #dynamic-theme-region {
        padding: 14px;
        border-radius: 8px;
        background: transparent;
      }
    </style>
  </head>
  <body>
    <main role="main">
      <section id="gmail-white-card">
        <p id="gmail-email-p">Quarterly budget approved for <a id="gmail-email-link" href="#budget">Finance Operations Portal</a> with updated milestones.</p>
        <pre id="dark-code-block"><code>const deployTarget = "production-cluster-west";</code></pre>
      </section>
      <section id="sibling-stage">
        <div id="sibling-white-backdrop"></div>
        <div id="sibling-email-pane">
          <p id="sibling-email-p">Transparent sibling sheet message body stays crisp dark ink.</p>
        </div>
      </section>
      <section id="mid-gray-card">
        <p id="mid-gray-p">Silver card surface with dark ink must stay light polarity.</p>
      </section>
      <section id="dynamic-theme-region">
        <p id="dynamic-theme-p">Outer shell paragraph follows host dark or light theme toggles.</p>
      </section>
    </main>
  </body>
</html>`;
    const perfFixtureHtml = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Performance & Media Stress Fixture</title>
    <style>
      body { margin: 0; padding: 24px; background: #ffffff; color: #111827; font-family: system-ui, sans-serif; }
      .chip { display: inline-block; padding: 2px 6px; margin: 2px; border: 1px solid #cbd5e1; border-radius: 4px; font-size: 12px; }
      #perf-video { width: 320px; height: 180px; background: #000000; display: block; margin: 12px 0; }
      #perf-scroll-box { height: 220px; overflow-y: auto; border: 1px solid #94a3b8; padding: 12px; }
    </style>
  </head>
  <body>
    <main>
      <h1 id="perf-title">Media & Animation Stress Fixture</h1>
      <p id="perf-para">Zero-footprint performance guarantees smooth video playback and responsive web applications.</p>
      <video id="perf-video" muted playsinline></video>
      <div id="perf-scroll-box">
        <div style="height: 1200px;">Scrollable inner chat/feed container</div>
      </div>
      <div id="perf-span-grid"></div>
      <div id="perf-dynamic-feed"></div>
    </main>
    <script>
      const grid = document.getElementById('perf-span-grid');
      const frag = document.createDocumentFragment();
      for (let i = 0; i < 500; i++) {
        const el = document.createElement(i % 3 === 0 ? 'button' : (i % 3 === 1 ? 'a' : 'span'));
        el.className = 'chip';
        el.textContent = 'item-' + i;
        frag.appendChild(el);
      }
      grid.appendChild(frag);
    </script>
  </body>
</html>`;
    let serveMutatedArticle = false;
    const server = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      if (req.url && req.url.startsWith('/privacy-policy.html')) {
        res.end(privacyHtml);
      } else if (req.url && req.url.startsWith('/flex-host.html')) {
        res.end(flexHostHtml);
      } else if (req.url && req.url.startsWith('/article-v1.html')) {
        res.end(serveMutatedArticle ? articleV2Html : articleV1Html);
      } else if (req.url && req.url.startsWith('/banking-login.html')) {
        res.end(bankingLoginHtml);
      } else if (req.url && req.url.startsWith('/hybrid-gmail.html')) {
        res.end(hybridGmailHtml);
      } else if (req.url && req.url.startsWith('/perf-fixture.html')) {
        res.end(perfFixtureHtml);
      } else {
        res.end(html);
      }
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        server,
        url: `http://127.0.0.1:${addr.port}/test-page.html`,
        baseUrl: `http://127.0.0.1:${addr.port}`,
        setArticleMutated: (v) => { serveMutatedArticle = Boolean(v); }
      });
    });
  });
}

async function selectPhrase(page, selector, phrase) {
  const ok = await page.evaluate(({ selector, phrase }) => {
    const el = document.querySelector(selector);
    if (!el) return false;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const idx = node.textContent.indexOf(phrase);
      if (idx !== -1) {
        const range = document.createRange();
        range.setStart(node, idx);
        range.setEnd(node, idx + phrase.length);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        return sel.toString() === phrase;
      }
    }
    return false;
  }, { selector, phrase });
  assert.ok(ok, `Failed to select "${phrase}" inside ${selector}`);
}

async function ensureBannerVisible(page, sw) {
  // Wait briefly for content script to initialize
  await page.waitForTimeout(800);
  const isBannerVisible = await page.evaluate(() => {
    const b = document.getElementById('exl-hl-banner');
    return Boolean(b && getComputedStyle(b).display !== 'none');
  });
  if (!isBannerVisible) {
    const fcToggle = page.locator('#pena-floating-corner-host [data-action="toggle"]');
    if (await fcToggle.count() && await fcToggle.first().isVisible()) {
      await fcToggle.first().click();
      const pinBtn = page.locator('#pena-floating-corner-host [data-util-id="pin-banner"]');
      if (await pinBtn.count()) {
        await pinBtn.first().click();
      }
    } else if (sw) {
      // Pin 127.0.0.1 in exl_hl_banner_whitelist (same as popup.js #toggleSiteBannerBtn)
      const host = new URL(page.url()).hostname;
      await sw.evaluate(async (h) => {
        await chrome.storage.local.set({ exl_hl_banner_whitelist: { domains: [h], urls: [] } });
      }, host);
      await page.reload({ waitUntil: 'domcontentloaded' });
    }
  }
  await page.waitForSelector('#exl-hl-banner', { state: 'visible', timeout: 10000 });
}

async function triggerSelectionPopup(page, selector, phrase) {
  const coords = await page.evaluate(({ selector, phrase }) => {
    const el = document.querySelector(selector);
    if (!el) return null;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const idx = node.textContent.indexOf(phrase);
      if (idx !== -1) {
        const range = document.createRange();
        range.setStart(node, idx);
        range.setEnd(node, idx + phrase.length);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        const rect = range.getBoundingClientRect();
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      }
    }
    return null;
  }, { selector, phrase });
  assert.ok(coords, `Failed to select "${phrase}" inside ${selector}`);
  await page.evaluate(({ x, y }) => {
    document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: x - 10, clientY: y }));
    document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x, clientY: y }));
  }, coords);
  await page.waitForTimeout(200);
}

function resolveChromiumExecutable() {
  const defaultExec = chromium.executablePath();
  if (fs.existsSync(defaultExec)) return defaultExec;
  const localAppData = process.env.LOCALAPPDATA || '';
  const pwDir = path.join(localAppData, 'ms-playwright');
  if (fs.existsSync(pwDir)) {
    const dirs = fs.readdirSync(pwDir).filter(d => d.startsWith('chromium-')).sort().reverse();
    for (const d of dirs) {
      const candidate = path.join(pwDir, d, 'chrome-win64', 'chrome.exe');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return undefined;
}

async function main() {
  fs.rmSync(USER_DATA_DIR, { recursive: true, force: true });
  const { server, url: testUrl, baseUrl, setArticleMutated } = await startStaticServer();
  let context;

  try {
    const executablePath = resolveChromiumExecutable();
    context = await chromium.launchPersistentContext(USER_DATA_DIR, {
      headless: false,
      ...(executablePath ? { executablePath } : {}),
      args: [
        '--headless=new',
        '--disable-gpu',
        `--disable-extensions-except=${ROOT_DIR}`,
        `--load-extension=${ROOT_DIR}`,
        '--no-sandbox'
      ]
    });

    let [sw] = context.serviceWorkers();
    if (!sw) {
      sw = await context.waitForEvent('serviceworker', { timeout: 15000 });
    }
    const extId = new URL(sw.url()).host;
    record('Extension loaded & Service Worker active', Boolean(extId), `extId=${extId}`);

    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const testHost = new URL(testUrl).hostname;
    await sw.evaluate(async (h) => {
      await chrome.storage.local.set({ exl_hl_banner_whitelist: { domains: [h], urls: [] } });
    }, testHost);

    await page.goto(testUrl, { waitUntil: 'domcontentloaded' });
    await ensureBannerVisible(page, sw);

    // 1. Responsive Toolbar Check
    try {
      const widths = [1440, 1024, 768, 480, 375];
      for (const w of widths) {
        await page.setViewportSize({ width: w, height: 800 });
        await page.waitForTimeout(100);
        const metrics = await page.evaluate(() => {
          const banner = document.getElementById('exl-hl-banner');
          const container = banner.querySelector('.exl-banner-container');
          const closeBtn = banner.querySelector('.exl-hl-banner-close-btn');
          const btns = Array.from(banner.querySelectorAll('.exl-hl-btn'));
          const chips = Array.from(banner.querySelectorAll('.exl-hl-palette .exl-hl-color-chip'));
          const bannerRect = banner.getBoundingClientRect();
          const closeRect = closeBtn.getBoundingClientRect();
          const containerStyle = getComputedStyle(container);

          return {
            bannerHeight: bannerRect.height,
            paddingRight: parseFloat(containerStyle.paddingRight),
            closeInsideBanner: closeRect.right <= bannerRect.right + 1 && closeRect.top >= bannerRect.top - 1,
            blankButtons: btns.filter(b => {
              const s = getComputedStyle(b);
              const r = b.getBoundingClientRect();
              return s.fontSize === '0px' || r.width === 0 || r.height === 0 || !b.textContent.trim();
            }).length,
            hiddenLabelsAtNarrow: btns.filter(b => {
              const lbl = b.querySelector('.exl-hl-btn-label');
              return lbl && getComputedStyle(lbl).display === 'none';
            }).length,
            clippedChips: chips.filter(c => {
              const r = c.getBoundingClientRect();
              return r.height === 0 || r.bottom > bannerRect.bottom + 2;
            }).length
          };
        });
        assert.equal(metrics.blankButtons, 0, `Blank buttons at ${w}px`);
        assert.equal(metrics.clippedChips, 0, `Clipped color chips at ${w}px`);
        assert.ok(metrics.paddingRight >= 40, `Insufficient right padding (${metrics.paddingRight}px) at ${w}px`);
        assert.ok(metrics.closeInsideBanner, `Close button outside banner at ${w}px`);
        if (w <= 840) {
          assert.ok(metrics.hiddenLabelsAtNarrow > 0, `Labels should collapse at ${w}px`);
        }
      }
      await page.setViewportSize({ width: 1280, height: 800 });
      record('1. Responsive top toolbar (1440..375px)', true, '0 blank buttons, 0 clipped chips, close-button clearance OK');
    } catch (err) {
      record('1. Responsive top toolbar (1440..375px)', false, err.message);
    }

    // 2A. Toolbar color-on-click highlights active text selection
    try {
      await selectPhrase(page, '#p-highlight-1', 'Alpha Bravo Charlie');
      const chip7 = page.locator('#exl-hl-banner .exl-hl-palette .exl-hl-color-chip[data-color-id="7"]');
      await chip7.click();
      await page.waitForSelector('.exl-hl-highlight', { timeout: 5000 });
      const hlInfo = await page.evaluate(() => {
        const spans = Array.from(document.querySelectorAll('.exl-hl-highlight'));
        const match = spans.find(s => s.textContent.includes('Alpha Bravo Charlie'));
        return match ? { text: match.textContent, bg: getComputedStyle(match).backgroundColor } : null;
      });
      assert.ok(hlInfo, 'Highlight span not created for Alpha Bravo Charlie');
      assert.equal(hlInfo.bg, 'rgb(255, 199, 194)', `Expected Coral rgb(255, 199, 194), got ${hlInfo.bg}`);
      record('2A. Toolbar color chip highlights active selection', true, `bg=${hlInfo.bg}`);
    } catch (err) {
      record('2A. Toolbar color chip highlights active selection', false, err.message);
    }

    // 2B. Popup Bar v2 (Shadow DOM #pena-highlighter-overlay-host: 4 modes, Edit Mode, live sync, textarea exclusion)
    try {
      // Pill mode highlight
      await triggerSelectionPopup(page, '#p-highlight-2', 'Delta Echo Foxtrot');
      const pillSwatch = page.locator('#pena-highlighter-overlay-host .pill-shell .swatch-btn[data-color="violet"]');
      await pillSwatch.waitFor({ state: 'visible', timeout: 5000 });
      await pillSwatch.click();
      await page.waitForTimeout(300);

      const pillHl = await page.evaluate(() => {
        const spans = Array.from(document.querySelectorAll('.exl-hl-highlight'));
        const match = spans.find(s => s.textContent.includes('Delta Echo Foxtrot'));
        return match ? { id: match.dataset.highlightId, bg: getComputedStyle(match).backgroundColor } : null;
      });
      assert.ok(pillHl, 'Highlight span not created from Popup Bar v2 pill');
      assert.equal(pillHl.bg, 'rgb(238, 199, 255)', `Expected Lavender rgb(238, 199, 255), got ${pillHl.bg}`);

      // Click existing highlight to open Edit Mode, add a note, then recolor to emerald and verify exl-hl-has-note persists
      const hlSpan = page.locator(`.exl-hl-highlight[data-highlight-id="${pillHl.id}"]`).first();
      await hlSpan.click();
      await page.locator('#pena-highlighter-overlay-host .pill-shell [data-action="toggle-note"]').waitFor({ state: 'visible', timeout: 3000 });
      await page.locator('#pena-highlighter-overlay-host .pill-shell [data-action="toggle-note"]').click();
      const noteTa = page.locator('#pena-highlighter-overlay-host .note-ta');
      await noteTa.waitFor({ state: 'visible', timeout: 3000 });
      await noteTa.fill('Edit mode note check');
      await page.locator('#pena-highlighter-overlay-host [data-action="save-note"]').click();
      await page.waitForTimeout(200);
      assert.equal(await hlSpan.getAttribute('data-note'), 'Edit mode note check', 'Note not saved on highlight span');

      await page.locator('#pena-highlighter-overlay-host .pill-shell .swatch-btn[data-color="emerald"]').click();
      await page.waitForTimeout(200);
      const recoloredClass = await hlSpan.getAttribute('class');
      assert.ok(recoloredClass.includes('exl-hl-color-3'), `Expected exl-hl-color-3 after recolor, got ${recoloredClass}`);
      assert.ok(recoloredClass.includes('exl-hl-has-note'), `Expected exl-hl-has-note preserved after recolor, got ${recoloredClass}`);

      // Live cross-tab sync: switch to radial, rail, stamp without page reload
      for (const mode of ['radial', 'rail', 'stamp']) {
        await sw.evaluate(async (m) => {
          await chrome.storage.sync.set({ highlighterStyle: m });
        }, mode);
        await page.waitForTimeout(250);
        if (mode === 'radial') {
          await triggerSelectionPopup(page, '#p-highlight-1', 'Alpha Bravo Charlie');
          await page.locator('#pena-highlighter-overlay-host .radial-stage').waitFor({ state: 'visible', timeout: 3000 });
          await page.keyboard.press('Escape').catch(() => {});
        } else if (mode === 'rail') {
          await triggerSelectionPopup(page, '#p-highlight-1', 'Alpha Bravo Charlie');
          await page.locator('#pena-highlighter-overlay-host .rail-wrap').waitFor({ state: 'visible', timeout: 3000 });
        } else if (mode === 'stamp') {
          await triggerSelectionPopup(page, '#p-highlight-3', 'Golf Hotel India');
          await page.locator('#pena-highlighter-overlay-host .stamp-toast').waitFor({ state: 'visible', timeout: 3000 });
          // Undo Quick-Stamp
          await page.locator('#pena-highlighter-overlay-host .stamp-toast [data-action="undo"]').click();
          await page.waitForTimeout(250);
        }
      }

      // Reset to pill
      await sw.evaluate(async () => {
        await chrome.storage.sync.set({ highlighterStyle: 'pill' });
      });
      await page.waitForTimeout(200);

      // Textarea exclusion check
      const ta = page.locator('#test-textarea');
      await ta.click();
      await ta.evaluate((el) => { el.focus(); el.setSelectionRange(0, 6); });
      await page.evaluate(() => {
        document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 50, clientY: 50 }));
      });
      await page.waitForTimeout(200);
      const overlayVisibleOnTextarea = await page.locator('#pena-highlighter-overlay-host .pill-shell').count();
      assert.equal(overlayVisibleOnTextarea, 0, 'Popup Bar v2 should NOT open for textarea selection');

      record('2B. Popup Bar v2 (4 modes, Edit Mode, live sync, textarea exclusion)', true);
    } catch (err) {
      record('2B. Popup Bar v2 (4 modes, Edit Mode, live sync, textarea exclusion)', false, err.message);
    }

    // 2C. Floating Corner Menu v2 (Shadow DOM #pena-floating-corner-host: 4 patterns, 6 actions, per-site disable)
    try {
      await page.locator('#exl-hl-banner .exl-hl-banner-close-btn').click();
      const switchBtn = page.locator('button', { hasText: /Floating|Hide/i }).first();
      if (await switchBtn.count()) {
        await switchBtn.click().catch(() => {});
      }
      await page.waitForSelector('#pena-floating-corner-host [data-action="toggle"]', { state: 'visible', timeout: 5000 });

      for (const fabStyle of ['morph-card', 'speed-dial', 'radial-arc', 'expanding-pill']) {
        await sw.evaluate(async (s) => {
          const res = await chrome.storage.sync.get(['floatingButtonConfig']);
          const cur = res.floatingButtonConfig || {};
          await chrome.storage.sync.set({ floatingButtonConfig: { ...cur, enabled: true, style: s, updatedAt: Date.now() } });
        }, fabStyle);
        await page.waitForTimeout(250);
        await page.locator('#pena-floating-corner-host [data-action="toggle"]').click();
        await page.waitForTimeout(200);
        const itemCount = await page.locator('#pena-floating-corner-host [data-item-id]').count();
        assert.equal(itemCount, 7, `Expected 7 actions for ${fabStyle}, got ${itemCount}`);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(150);
      }

      // Per-site disable hides Highlight Selection
      await page.locator('#pena-floating-corner-host [data-action="toggle"]').click();
      await page.locator('#pena-floating-corner-host [data-util-id="toggle-site-hl"]').click();
      await page.waitForTimeout(300);
      await page.locator('#pena-floating-corner-host [data-action="toggle"]').click();
      await page.waitForTimeout(200);
      const hlActionCountWhenDisabled = await page.locator('#pena-floating-corner-host [data-item-id="highlight"]').count();
      assert.equal(hlActionCountWhenDisabled, 0, 'Highlight Selection should be hidden when disabled on site');

      // Re-enable highlighter on site
      await page.locator('#pena-floating-corner-host [data-util-id="toggle-site-hl"]').click();
      await page.waitForTimeout(300);

      // Test hover triggerMode & hideOnScroll & fullscreenchange auto-hide
      await sw.evaluate(async () => {
        const res = await chrome.storage.sync.get(['floatingButtonConfig']);
        const cur = res.floatingButtonConfig || {};
        await chrome.storage.sync.set({
          floatingButtonConfig: { ...cur, enabled: true, style: 'expanding-pill', triggerMode: 'hover', hideOnScroll: true, updatedAt: Date.now() }
        });
      });
      await page.waitForTimeout(250);
      await page.locator('#pena-floating-corner-host [data-action="toggle"]').hover();
      await page.waitForTimeout(200);
      const hoverOpened = await page.locator('#pena-floating-corner-host .fc-root.is-open').count();
      assert.equal(hoverOpened, 1, 'Expected Floating Corner Menu to open on hover when triggerMode=hover');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(150);

      // Reset to morph-card click mode and re-pin banner for remaining tests
      await sw.evaluate(async () => {
        const res = await chrome.storage.sync.get(['floatingButtonConfig']);
        const cur = res.floatingButtonConfig || {};
        await chrome.storage.sync.set({
          floatingButtonConfig: { ...cur, enabled: true, style: 'morph-card', triggerMode: 'click', hideOnScroll: false, updatedAt: Date.now() }
        });
      });
      await page.evaluate(() => sessionStorage.removeItem('exl_hl_banner_session_dismissals'));
      await page.reload({ waitUntil: 'domcontentloaded' });
      await ensureBannerVisible(page, sw);

      record('2C. Floating Corner Menu v2 (4 patterns, 7 actions, per-site disable)', true);
    } catch (err) {
      record('2C. Floating Corner Menu v2 (4 patterns, 7 actions, per-site disable)', false, err.message);
      await page.evaluate(() => sessionStorage.removeItem('exl_hl_banner_session_dismissals')).catch(() => {});
      await page.reload({ waitUntil: 'domcontentloaded' });
    }

    // 3. Sidepanel deduplication across reloads & delete persistence
    try {
      const spPage = await context.newPage();
      spPage.on('dialog', (d) => d.accept());
      await spPage.goto(`chrome-extension://${extId}/sidepanel.html?tab=highlights`, { waitUntil: 'domcontentloaded' });
      await spPage.selectOption('#highlights-scope', 'all');
      await spPage.waitForTimeout(400);

      // Reload main test page 3 times
      for (let i = 0; i < 3; i++) {
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.waitForSelector('.exl-hl-highlight', { timeout: 8000 });
      }
      await spPage.reload({ waitUntil: 'domcontentloaded' });
      await spPage.selectOption('#highlights-scope', 'all');
      await spPage.waitForTimeout(500);

      const alphaCount = await spPage.locator('#highlights-list .note-item', { hasText: 'Alpha Bravo Charlie' }).count();
      assert.equal(alphaCount, 1, `Expected 1 highlight card for Alpha Bravo Charlie, found ${alphaCount}`);

      // Delete Alpha Bravo Charlie from sidepanel and verify persistence
      const alphaCard = spPage.locator('#highlights-list .note-item', { hasText: 'Alpha Bravo Charlie' }).first();
      await alphaCard.locator('.btn-hl-del').click();
      await spPage.waitForTimeout(500);
      await spPage.reload({ waitUntil: 'domcontentloaded' });
      await spPage.selectOption('#highlights-scope', 'all');
      await spPage.waitForTimeout(500);
      const afterDeleteCount = await spPage.locator('#highlights-list .note-item', { hasText: 'Alpha Bravo Charlie' }).count();
      assert.equal(afterDeleteCount, 0, 'Deleted highlight reappeared after reload');
      await spPage.close();
      record('3. Sidepanel deduplication across 3 reloads & delete persistence', true, 'count=1 before delete, 0 after delete+reload');
    } catch (err) {
      record('3. Sidepanel deduplication across 3 reloads & delete persistence', false, err.message);
    }

    // 4. Sticky Notes (create, hide, sidepanel Hidden badge, unhide, delete persistence)
    try {
      await ensureBannerVisible(page, sw);
      await page.locator('#exl-hl-banner .exl-hl-btn', { hasText: 'Add Note' }).click();
      await page.waitForSelector('.exl-hl-note', { state: 'visible', timeout: 5000 });
      const editor = page.locator('.exl-hl-note-editor').first();
      await editor.click();
      await editor.type('Automated sticky note test');
      await page.waitForTimeout(700);

      // Hide sticky note via its hide button
      const hideBtn = page.locator('.exl-hl-note button[title="Hide note"]').first();
      await hideBtn.waitFor({ state: 'visible', timeout: 3000 });
      await hideBtn.click();
      await page.waitForTimeout(500);
      const isHiddenOnPage = await page.locator('.exl-hl-note').first().isHidden();
      assert.ok(isHiddenOnPage, 'Sticky note should be hidden on page after clicking Hide');

      const spPage = await context.newPage();
      spPage.on('dialog', (d) => d.accept());
      await spPage.goto(`chrome-extension://${extId}/sidepanel.html`, { waitUntil: 'domcontentloaded' });
      await spPage.waitForTimeout(300);
      await spPage.locator('#tab-all').click();
      const noteCard = spPage.locator('#all-notes-list .note-item', { hasText: 'Automated sticky note test' }).first();
      await noteCard.waitFor({ state: 'visible', timeout: 5000 });
      assert.equal(await noteCard.count(), 1, 'Sticky note not found in Sidepanel All Notes');
      const cardText = await noteCard.innerText();
      assert.ok(cardText.includes('Hidden'), 'Hidden badge not shown in Sidepanel for hidden sticky note');

      // Delete sticky note from sidepanel and verify persistence
      await noteCard.locator('.btn-delete-sticky').click();
      await spPage.waitForTimeout(500);
      await spPage.reload({ waitUntil: 'domcontentloaded' });
      await spPage.locator('#tab-all').click();
      await spPage.waitForTimeout(500);
      const afterStickyDelete = await spPage.locator('#all-notes-list .note-item', { hasText: 'Automated sticky note test' }).count();
      assert.equal(afterStickyDelete, 0, 'Deleted sticky note reappeared after reload');
      await spPage.close();
      record('4. Sticky Notes create, hide, Hidden badge & delete persistence', true);
    } catch (err) {
      record('4. Sticky Notes create, hide, Hidden badge & delete persistence', false, err.message);
    }

    // 5. Bookmarks (create collection if needed, create bookmark via dialog & verify in Sidepanel)
    try {
      await page.bringToFront();
      await ensureBannerVisible(page, sw);

      // Ensure at least one collection exists
      const hasCollections = await sw.evaluate(async () => {
        const res = await chrome.storage.local.get(['exl_bookmark_collections_v1']);
        const cols = res.exl_bookmark_collections_v1;
        return Boolean(cols && typeof cols === 'object' && Object.keys(cols).length > 0);
      });
      if (!hasCollections) {
        await sw.evaluate(async () => {
          await chrome.storage.local.set({
            exl_bookmark_collections_v1: {
              col_test_1: { id: 'col_test_1', name: 'Automated Tests', bookmarkIds: [], created: Date.now() }
            }
          });
        });
        await page.reload({ waitUntil: 'domcontentloaded' });
        await ensureBannerVisible(page, sw);
      }

      await page.locator('#exl-hl-banner .exl-hl-btn', { hasText: 'Bookmark' }).click();
      await page.waitForSelector('.exl-hl-modal', { state: 'visible', timeout: 5000 });
      const titleInput = page.locator('.exl-hl-modal .exl-hl-input').first();
      await titleInput.fill('Pena Automated Bookmark');
      await page.locator('.exl-hl-modal-footer button', { hasText: 'Save Bookmark' }).click();
      await page.waitForSelector('.exl-hl-modal', { state: 'detached', timeout: 5000 });

      const spPage = await context.newPage();
      await spPage.goto(`chrome-extension://${extId}/sidepanel.html?tab=bookmarks`, { waitUntil: 'domcontentloaded' });
      const bmLoc = spPage.locator('#bookmarks-list .note-item', { hasText: 'Pena Automated Bookmark' });
      await bmLoc.first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
      const bmCount = await bmLoc.count();
      assert.ok(bmCount >= 1, 'Bookmark not found in Sidepanel Bookmarks tab');
      await spPage.close();
      record('5. Bookmarks create & sidepanel visibility', true);
    } catch (err) {
      record('5. Bookmarks create & sidepanel visibility', false, err.message);
    }

    // 6. Unicode Text Formatting (textarea, input, LinkedIn/Quill contenteditable, shortcuts & perf)
    try {
      await page.bringToFront();
      const ta = page.locator('#test-textarea');
      await ta.click();
      await ta.evaluate((el) => {
        el.focus();
        el.setSelectionRange(0, el.value.length);
      });
      await sw.evaluate(async () => {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.id) {
          await chrome.tabs.sendMessage(tab.id, {
            action: 'contextMenuClick',
            info: { menuItemId: 'exlibris-style-bold', selectionText: 'Format this textarea text' }
          });
        }
      });
      await page.waitForTimeout(250);
      const formattedVal = await ta.inputValue();
      assert.notEqual(formattedVal, 'Format this textarea text', 'Textarea value did not change on Unicode Bold');
      assert.ok(/[\u{1D400}-\u{1D7FF}]/u.test(formattedVal), `Expected Unicode styled characters, got: ${formattedVal}`);

      // Test <input type="text"> Italic conversion
      const inp = page.locator('#test-input');
      await inp.click();
      await inp.evaluate((el) => {
        el.focus();
        el.setSelectionRange(0, el.value.length);
      });
      await sw.evaluate(async () => {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.id) {
          await chrome.tabs.sendMessage(tab.id, {
            action: 'contextMenuClick',
            info: { menuItemId: 'exlibris-style-italic', selectionText: 'Format this input text' }
          });
        }
      });
      await page.waitForTimeout(200);
      const formattedInputVal = await inp.inputValue();
      assert.ok(/[\u{1D400}-\u{1D7FF}]/u.test(formattedInputVal), `Expected <input> Unicode italic characters, got: ${formattedInputVal}`);

      // Test LinkedIn / Quill-style contenteditable composer + focusout snapshot + genuine input event + Undo
      const quillSetup = await page.evaluate(() => {
        const q = document.getElementById('test-quill-editor');
        window.__penaQuillInputCount = 0;
        q.addEventListener('input', () => { window.__penaQuillInputCount += 1; });
        const p = q.querySelector('p');
        const txt = p.firstChild;
        const range = document.createRange();
        const idx = txt.nodeValue.indexOf('Pena');
        range.setStart(txt, idx);
        range.setEnd(txt, idx + 4);
        q.focus();
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        // Simulate right-click contextmenu snapshot + menu blur focusout before click arrives
        p.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
        q.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
        return { pTagCount: q.querySelectorAll('p').length };
      });
      assert.equal(quillSetup.pTagCount, 1, 'Expected initial <p> inside #test-quill-editor');

      await sw.evaluate(async () => {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.id) {
          await chrome.tabs.sendMessage(tab.id, {
            action: 'contextMenuClick',
            info: { menuItemId: 'exlibris-style-bold', selectionText: 'Pena' }
          });
        }
      });
      await page.waitForTimeout(250);
      const quillAfter = await page.evaluate(() => {
        const q = document.getElementById('test-quill-editor');
        const p = q.querySelector('p');
        return {
          pCount: q.querySelectorAll('p').length,
          pText: p ? p.textContent : '',
          inputCount: window.__penaQuillInputCount
        };
      });
      assert.equal(quillAfter.pCount, 1, 'Formatting in Quill composer must preserve enclosing <p>');
      assert.equal(quillAfter.pText, 'Launch 𝗣𝗲𝗻𝗮 on LinkedIn today', `Expected formatted phrase in Quill <p>, got "${quillAfter.pText}"`);
      assert.ok(quillAfter.inputCount >= 1, `Expected genuine input event inside Quill composer, got ${quillAfter.inputCount}`);

      await page.keyboard.press('Control+z');
      await page.waitForTimeout(180);
      const quillAfterUndo = await page.evaluate(() => document.querySelector('#test-quill-editor p')?.textContent || '');
      assert.equal(quillAfterUndo, 'Launch Pena on LinkedIn today', `Expected Ctrl+Z to undo execCommand formatting, got "${quillAfterUndo}"`);

      // Case conversion & case-insensitive boldserif alias via context menu + O(1) perf + SPA burst check
      await ta.evaluate((el) => {
        el.value = 'Hello World';
        el.focus();
        el.setSelectionRange(0, 5);
      });
      await sw.evaluate(async () => {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.id) {
          await chrome.tabs.sendMessage(tab.id, {
            action: 'contextMenuClick',
            info: { menuItemId: 'exlibris-case-upper', selectionText: 'Hello' }
          });
        }
      });
      await page.waitForTimeout(180);
      assert.equal(await ta.inputValue(), 'HELLO World', 'Expected exlibris-case-upper to uppercase selected text');

      await ta.evaluate((el) => {
        el.focus();
        el.setSelectionRange(0, 5);
      });
      await sw.evaluate(async () => {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.id) {
          await chrome.tabs.sendMessage(tab.id, {
            action: 'contextMenuClick',
            info: { menuItemId: 'exlibris-style-boldserif', selectionText: 'HELLO' }
          });
        }
      });
      await page.waitForTimeout(180);
      assert.equal(await ta.inputValue(), '𝐇𝐄𝐋𝐋𝐎 World', 'Expected exlibris-style-boldserif to apply boldSerif cleanly');

      // Rapid DOM bursts (40 added elements in #test-quill-editor) + 2000-char format latency check
      const burstMs = await page.evaluate(() => {
        const t0 = performance.now();
        const q = document.getElementById('test-quill-editor');
        for (let i = 0; i < 40; i++) {
          const p = document.createElement('p');
          p.textContent = `Feed paragraph item ${i}`;
          q.appendChild(p);
        }
        return performance.now() - t0;
      });
      assert.ok(burstMs < 150, `Expected 40-node editable DOM burst < 150ms without reflow freeze, took ${burstMs.toFixed(1)}ms`);

      record('6. Unicode Text Formatting (Bold, Input, Quill/LinkedIn, Case/Serif & Perf)', true, `value="${formattedVal}" burst=${burstMs.toFixed(1)}ms`);
    } catch (err) {
      record('6. Unicode Text Formatting (Bold, Input, Quill/LinkedIn, Case/Serif & Perf)', false, err.message);
    }

    // 7. Screenshot Studio (capture overlay, dedicated extension-tab studio, save & Panel routing)
    let studio7 = null;
    try {
      await page.bringToFront();
      await ensureBannerVisible(page, sw);
      await page.locator('#capture-target').scrollIntoViewIfNeeded();
      await page.locator('#exl-hl-banner .exl-hl-btn', { hasText: 'Capture' }).click();
      await page.waitForSelector('#exl-screenshot-overlay', { state: 'visible', timeout: 5000 });
      const box = await page.locator('#capture-target').boundingBox();
      assert.ok(box, 'Missing #capture-target bounding box');
      const studio7Promise = context.waitForEvent('page', {
        predicate: (p) => p.url().includes('screenshot-studio.html'),
        timeout: 15000
      });
      await page.mouse.move(box.x + 10, box.y + 10);
      await page.mouse.down();
      await page.mouse.move(box.x + Math.min(200, box.width - 10), box.y + Math.min(60, box.height - 10), { steps: 5 });
      await page.mouse.up();
      studio7 = await studio7Promise;
      await studio7.waitForSelector('#exl-annotation-canvas', { state: 'visible', timeout: 10000 });
      await studio7.waitForTimeout(250);
      await studio7.locator('#exl-studio-toolbar button', { hasText: '↗ Panel' }).click();
      await studio7.waitForFunction(() => Boolean(document.body.dataset.penaStudioSavedKey), { timeout: 6000 });
      const shotCheck = await sw.evaluate(async () => {
        const local = await chrome.storage.local.get(null);
        const sess = await chrome.storage.session.get(null);
        const contexts = chrome.runtime.getContexts ? await chrome.runtime.getContexts({ contextTypes: ['SIDE_PANEL'] }) : [];
        return {
          shots: Object.keys(local).filter(k => k.startsWith('exl_screenshots_v1_')).length,
          pendingTab: sess.penaPendingSidepanelTab,
          sidepanelOpen: contexts.length > 0
        };
      });
      assert.ok(shotCheck.shots >= 1, `Expected at least 1 saved screenshot in storage, got ${shotCheck.shots}`);
      assert.ok(
        shotCheck.pendingTab === 'captured' || shotCheck.sidepanelOpen,
        `Expected penaPendingSidepanelTab="captured" or open SIDE_PANEL context, got pendingTab=${shotCheck.pendingTab}, sidepanelOpen=${shotCheck.sidepanelOpen}`
      );
      await studio7.close().catch(() => {});
      studio7 = null;
      await page.bringToFront();
      record('7. Screenshot Studio capture overlay, annotation save & Panel routing', true);
    } catch (err) {
      record('7. Screenshot Studio capture overlay, annotation save & Panel routing', false, err.message);
      if (studio7 && !studio7.isClosed()) await studio7.close().catch(() => {});
      await page.keyboard.press('Escape').catch(() => {});
    }

    // 8. Extension Pages Smoke Checks (popup.html, sidepanel.html, reader.html, worldclock.html, updated.html, playground.html, walkthrough.html)
    try {
      for (const extPagePath of ['popup.html', 'sidepanel.html', 'reader.html', 'worldclock.html', 'updated.html', 'playground.html', 'walkthrough.html']) {
        const p = await context.newPage();
        const errs = [];
        p.on('pageerror', (e) => errs.push(e.message));
        p.on('console', (msg) => {
          if (msg.type() === 'error') {
            if (['popup.html', 'reader.html', 'updated.html', 'playground.html', 'walkthrough.html'].includes(extPagePath)) {
              errs.push(msg.text());
            }
          }
        });
        await p.goto(`chrome-extension://${extId}/${extPagePath}`, { waitUntil: 'domcontentloaded' });
        await p.waitForTimeout(300);
        const bodyLen = await p.evaluate(() => document.body.innerText.trim().length);
        assert.ok(bodyLen > 0, `${extPagePath} rendered empty body`);
        assert.equal(errs.length, 0, `${extPagePath} threw errors: ${errs.join('; ')}`);
        await p.close();
      }
      record('8. Extension pages smoke check (popup, sidepanel, reader, worldclock, updated, playground, walkthrough)', true);
    } catch (err) {
      record('8. Extension pages smoke check (popup, sidepanel, reader, worldclock, updated, playground, walkthrough)', false, err.message);
    }

    // 8B. Interactive Studio (updated.html & playground.html — Blur Censor, Hover Note, To Sticky, 4 FAB utils) & popup.html controls
    let updPage = null;
    let pgPage = null;
    let popPage = null;
    try {
      // updated.html?reason=install: Welcome hero + loaded header logo + real Blur/Solid/Match-BG censor + Lock Blurs + To Sticky + 4 FAB utils
      updPage = await context.newPage();
      await updPage.goto(`chrome-extension://${extId}/updated.html?reason=install`, { waitUntil: 'domcontentloaded' });
      await updPage.waitForSelector('.update-hero', { state: 'visible', timeout: 5000 });
      const updCheck = await updPage.evaluate(() => {
        const heroTitle = document.querySelector('.hero-title')?.innerText || '';
        const logo = document.querySelector('.brand-logo-img');
        const guideHtml = document.querySelector('[data-tab-panel="quick-guide"]')?.innerText || '';
        return {
          heroTitle,
          logoLoaded: !!(logo && logo.complete && logo.naturalWidth > 0),
          hasGoogleDrive: /Google Drive/i.test(guideHtml)
        };
      });
      assert.ok(updCheck.heroTitle.includes('Welcome to Pena'), `Expected first-install welcome hero, got "${updCheck.heroTitle}"`);
      assert.ok(updCheck.logoLoaded, 'Expected updated.html header icons/icon-48.png to load cleanly');
      assert.equal(updCheck.hasGoogleDrive, false, 'Quick Guide must not mention removed Google Drive backup');

      // Test Blur / Solid / Match-BG Censoring inside #try-article (must actually blur, NOT highlight!)
      const apiTokenLoc = updPage.locator('#try-article code', { hasText: 'API_KEY_DEMO_9482' });
      await apiTokenLoc.scrollIntoViewIfNeeded();
      const apiTokenBox = await apiTokenLoc.boundingBox();
      assert.ok(apiTokenBox, 'Expected API_KEY_DEMO_9482 bounding box');
      await updPage.mouse.move(apiTokenBox.x + 2, apiTokenBox.y + apiTokenBox.height / 2);
      await updPage.mouse.down();
      await updPage.mouse.move(apiTokenBox.x + apiTokenBox.width - 2, apiTokenBox.y + apiTokenBox.height / 2, { steps: 6 });
      await updPage.mouse.up();
      await updPage.waitForTimeout(220);
      await updPage.locator('#pena-highlighter-overlay-host [data-action="censor"]').click();
      await updPage.waitForTimeout(180);

      const blurStyle = await updPage.evaluate(() => {
        const span = document.querySelector('#try-article .studio-censor[data-censor-mode="blur"]');
        if (!span) return null;
        const cs = getComputedStyle(span);
        return { mode: span.dataset.censorMode, color: cs.color, textShadow: cs.textShadow, text: span.textContent };
      });
      assert.ok(blurStyle && blurStyle.text.includes('API_KEY_DEMO_9482'), 'Expected .studio-censor[data-censor-mode="blur"] span on updated.html');
      assert.equal(blurStyle.color, 'rgba(0, 0, 0, 0)', `Expected blurred span text color transparent, got ${blurStyle.color}`);
      assert.notEqual(blurStyle.textShadow, 'none', 'Expected blurred span to have text-shadow blur');

      await updPage.locator('#pena-highlighter-overlay-host [data-censor-mode="solid"]').click();
      await updPage.waitForTimeout(120);
      assert.equal(await updPage.locator('#try-article .studio-censor[data-censor-mode="solid"]').count(), 1, 'Expected switch to Solid censor');

      await updPage.locator('#pena-highlighter-overlay-host [data-censor-mode="bg-match"]').click();
      await updPage.waitForTimeout(120);
      assert.equal(await updPage.locator('#try-article .studio-censor[data-censor-mode="bg-match"]').count(), 1, 'Expected switch to Match BG censor');

      await updPage.locator('#btn-toggle-censor-lock').click();
      assert.equal(await updPage.evaluate(() => document.documentElement.getAttribute('data-hl-censor-lock')), 'true', 'Expected Lock Blurs toggle');

      // Re-click censored span and convert back to a regular Amber highlight
      await updPage.locator('#try-article .studio-censor').first().click();
      await updPage.waitForTimeout(140);
      await updPage.locator('#pena-highlighter-overlay-host [data-color="amber"]').click();
      await updPage.waitForTimeout(140);
      assert.equal(await updPage.locator('#try-article .studio-censor').count(), 0, 'Expected censored span to unwrap cleanly back to color highlight');
      await updPage.locator('#btn-reset-highlights').click();
      await updPage.waitForTimeout(140);

      // Test Hover Note tooltip & To Sticky Note preview on seeded highlight
      const seededLoc = updPage.locator('#try-article p').last();
      await seededLoc.scrollIntoViewIfNeeded();
      const seededBox = await seededLoc.boundingBox();
      assert.ok(seededBox, 'Expected seeded paragraph bounding box');
      await updPage.mouse.move(seededBox.x + 28, seededBox.y + 12);
      await updPage.waitForTimeout(220);
      const hoverNoteText = await updPage.locator('#pena-highlighter-overlay-host .hover-card').innerText();
      assert.ok(hoverNoteText.includes('Sticky'), `Expected hover note card to appear on seeded highlight hover, got "${hoverNoteText}"`);

      await updPage.mouse.click(seededBox.x + 28, seededBox.y + 12);
      await updPage.waitForTimeout(180);
      await updPage.locator('#pena-highlighter-overlay-host [data-action="to-sticky"]').first().click();
      await updPage.waitForTimeout(180);
      assert.equal(await updPage.locator('#studio-sticky-stage .studio-sticky-preview').count(), 1, 'Expected To Sticky to spawn live .studio-sticky-preview');

      await updPage.locator('#popup-style-cards .style-card[data-mode="radial"]').click();
      await updPage.locator('#btn-save-popup').click();
      await updPage.waitForTimeout(250);

      const syncAfterPopupSave = await sw.evaluate(() => chrome.storage.sync.get(['highlighterStyle', 'highlighterOnboardedVersion']));
      assert.equal(syncAfterPopupSave.highlighterStyle, 'radial', 'Studio Save did not persist highlighterStyle=radial');
      assert.equal(syncAfterPopupSave.highlighterOnboardedVersion, '2.0.0', 'Studio Save did not persist highlighterOnboardedVersion');

      // Tab 2 Floating Button sandbox: check 4 footer utils & live switch-side + expanding-pill hover check
      await updPage.locator('#studio-tabs [data-tab="floating-button"]').click();
      assert.equal(await updPage.locator('#studio-floating-preview-host .fc-util-btn').count(), 4, 'Expected all 4 .fc-footer-utils buttons in Tab 2 preview');
      await updPage.locator('#studio-floating-preview-host [data-util-id="switch-side"]').click();
      await updPage.waitForTimeout(150);
      assert.ok((await updPage.locator('#fab-preview-style-label').innerText()).includes('bottom-left'), 'Expected switch-side utility to flip preview corner to bottom-left');
      await updPage.locator('#studio-floating-preview-host [data-util-id="switch-side"]').click();
      await updPage.waitForTimeout(120);

      await updPage.locator('#fab-style-cards .style-card[data-fab-style="expanding-pill"]').click();
      await updPage.locator('.segmented[data-control="triggerMode"] [data-val="hover"]').click();
      await updPage.locator('#studio-floating-preview-host .fc-trigger').hover();
      await updPage.waitForTimeout(200);
      const previewTriggerText = await updPage.locator('#studio-floating-preview-host .fc-trigger').innerText();
      assert.ok(previewTriggerText.includes('Close'), `Expected expanding-pill hover preview to show Close, got "${previewTriggerText}"`);
      await updPage.locator('#btn-save-floating').click();
      await updPage.waitForTimeout(250);
      const syncAfterFabSave = await sw.evaluate(() => chrome.storage.sync.get(['floatingButtonConfig']));
      assert.equal(syncAfterFabSave.floatingButtonConfig?.style, 'expanding-pill', 'Studio Save did not persist floatingButtonConfig.style');
      assert.equal(syncAfterFabSave.floatingButtonConfig?.triggerMode, 'hover', 'Studio Save did not persist triggerMode=hover');
      await updPage.close();
      updPage = null;

      // playground.html: hero hidden, clean Studio header visible
      pgPage = await context.newPage();
      await pgPage.goto(`chrome-extension://${extId}/playground.html`, { waitUntil: 'domcontentloaded' });
      await pgPage.waitForSelector('.studio-header', { state: 'visible', timeout: 5000 });
      assert.ok(await pgPage.locator('.update-hero').isHidden(), 'playground.html should hide .update-hero');

      // popup.html: quick-switch Popup Bar style, toggle FAB enabled, Open Style Studio reuses playground.html tab
      popPage = await context.newPage();
      await popPage.goto(`chrome-extension://${extId}/popup.html`, { waitUntil: 'domcontentloaded' });
      await popPage.locator('#popup-style-grid [data-style="pill"]').click();
      await popPage.waitForTimeout(200);
      const syncAfterPopClick = await sw.evaluate(() => chrome.storage.sync.get(['highlighterStyle']));
      assert.equal(syncAfterPopClick.highlighterStyle, 'pill', 'popup.html quick-switcher did not update highlighterStyle');

      await popPage.locator('#toggleFabEnabled').click();
      await popPage.waitForTimeout(200);
      const syncAfterToggleOff = await sw.evaluate(() => chrome.storage.sync.get(['floatingButtonConfig']));
      assert.equal(syncAfterToggleOff.floatingButtonConfig?.enabled, false, 'popup.html toggleFabEnabled did not disable FAB');
      await popPage.locator('#toggleFabEnabled').click();
      await popPage.waitForTimeout(200);

      await popPage.locator('#openPlaygroundBtn').click();
      await pgPage.waitForTimeout(300);
      const pgTabsCount = context.pages().filter((p) => p.url().includes('playground.html')).length;
      assert.equal(pgTabsCount, 1, `Expected Open Style Studio to focus existing playground.html tab, found ${pgTabsCount}`);

      record('8B. Interactive Studio (updated/playground) & popup.html controls', true);
    } catch (err) {
      record('8B. Interactive Studio (updated/playground) & popup.html controls', false, err.message);
    } finally {
      if (updPage) await updPage.close().catch(() => {});
      if (pgPage) await pgPage.close().catch(() => {});
      if (popPage) await popPage.close().catch(() => {});
      await sw.evaluate(async () => {
        await chrome.storage.sync.set({
          highlighterStyle: 'pill',
          floatingButtonConfig: {
            enabled: true,
            style: 'morph-card',
            feel: 'spring',
            corner: 'bottom-right',
            triggerMode: 'click',
            hideOnScroll: false,
            updatedAt: Date.now()
          }
        });
      }).catch(() => {});
    }

    // 9. Test page fields & zero uncaught page errors
    try {
      const inputVal = await page.locator('#test-input').inputValue();
      const taVal = await page.locator('#test-textarea').inputValue();
      assert.ok(inputVal.length > 0 && taVal.length > 0);
      assert.equal(pageErrors.length, 0, `Uncaught page errors: ${pageErrors.join('; ')}`);
      record('9. Test page integrity & zero uncaught page errors', true);
    } catch (err) {
      record('9. Test page integrity & zero uncaught page errors', false, err.message);
    }

    // 10. World Clock embedded in popup.html (dynamic 760px resize, city search/add, visible meeting bar, large map)
    try {
      const popClock = await context.newPage();
      await popClock.setViewportSize({ width: 900, height: 700 });
      const popErrors = [];
      popClock.on('pageerror', (err) => popErrors.push(err.message));
      popClock.on('console', (msg) => {
        if (msg.type() === 'error') popErrors.push(msg.text());
      });
      await popClock.goto(`chrome-extension://${extId}/popup.html`, { waitUntil: 'networkidle' });

      // Default Actions tab width (420px) & new Full Page + Record Tab buttons (and Google Drive removed)
      const defaultWidth = await popClock.evaluate(() => Math.round(document.documentElement.getBoundingClientRect().width));
      assert.ok(defaultWidth >= 400 && defaultWidth <= 440, `Expected default popup width ~420px, got ${defaultWidth}px`);
      assert.equal(await popClock.locator('#captureScrollableBtn').count(), 1, 'Expected #captureScrollableBtn in popup Actions');
      assert.equal(await popClock.locator('#captureFullPageBtn').count(), 1, 'Expected #captureFullPageBtn in popup Actions');
      assert.equal(await popClock.locator('#captureForceFullPageBtn').count(), 1, 'Expected #captureForceFullPageBtn in popup Actions');
      assert.equal(await popClock.locator('#recordTabBtn').count(), 1, 'Expected #recordTabBtn in popup Actions');
      assert.equal(await popClock.locator('#driveAuthBtn').count(), 0, 'Expected Google Drive UI removed from popup.html');

      // Click #openWorldClockBtn -> should switch to Clock tab inside popup & widen to ~760px
      const pagesBefore = context.pages().length;
      await popClock.locator('#openWorldClockBtn').click();
      await popClock.waitForTimeout(300);
      assert.equal(context.pages().length, pagesBefore, 'Expected #openWorldClockBtn to switch tab inside popup, not open a new page');
      const clockTabActive = await popClock.locator('.tab[data-tab="clock"]').evaluate((el) => el.classList.contains('active'));
      assert.ok(clockTabActive, 'Expected Clock tab to be active');
      const wideWidth = await popClock.evaluate(() => Math.round(document.documentElement.getBoundingClientRect().width));
      assert.ok(wideWidth >= 740, `Expected wide Clock popup width >= 740px, got ${wideWidth}px`);

      // Verify Convert sub-view rendered & search/add "Sydney" works
      const clockText = await popClock.locator('#popup-worldclock-root').innerText();
      assert.ok(!clockText.includes('Loading World Clock'), `World Clock stuck in loading: ${clockText}`);
      assert.ok(clockText.includes('Convert') && clockText.includes('Plan a meeting') && clockText.includes('Map'), 'Expected Convert/Plan a meeting/Map sub-views');

      await popClock.locator('#popup-wc-search').click();
      await popClock.locator('#popup-wc-search').fill('Sydney');
      await popClock.waitForTimeout(150);
      const sydneyOption = popClock.locator('[data-add-tz="Australia/Sydney"]');
      assert.ok((await sydneyOption.count()) === 1, 'Expected Sydney option in city search dropdown');
      await sydneyOption.dispatchEvent('mousedown');
      await popClock.waitForTimeout(150);
      assert.equal(await popClock.locator('[data-tz="Australia/Sydney"]').count(), 1, 'Expected Australia/Sydney city card added');

      // Switch to Meeting Timeline and verify draggable meeting bar has non-zero height
      await popClock.locator('.wc-subtab-btn', { hasText: 'Meeting' }).click();
      await popClock.waitForTimeout(200);
      const meetingBar = popClock.locator('[title="Drag to move meeting"], [title="Meeting extends to next day"]').first();
      assert.ok((await meetingBar.count()) === 1, 'Expected meeting timeline bar to render');
      const barBox = await meetingBar.boundingBox();
      assert.ok(barBox && barBox.height >= 16 && barBox.width >= 10, `Expected visible meeting bar (>=16px tall), got ${JSON.stringify(barBox)}`);

      // Switch to World Map and verify expanded SVG width (> 650px)
      await popClock.locator('.wc-subtab-btn', { hasText: 'Map' }).click();
      await popClock.waitForTimeout(300);
      const mapSvgBox = await popClock.locator('.wc-map-frame svg').boundingBox();
      assert.ok(mapSvgBox && mapSvgBox.width > 650, `Expected expanded WorldMap SVG > 650px wide, got ${JSON.stringify(mapSvgBox)}`);

      // Switch back to Actions -> width returns to ~420px
      await popClock.locator('.tab[data-tab="actions"]').click();
      await popClock.waitForTimeout(150);
      const restoredWidth = await popClock.evaluate(() => Math.round(document.documentElement.getBoundingClientRect().width));
      assert.ok(restoredWidth <= 440, `Expected popup width to shrink back to ~420px on Actions, got ${restoredWidth}px`);

      assert.equal(popErrors.length, 0, `Popup/WorldClock console/page errors: ${popErrors.join('; ')}`);
      await popClock.close();
      record('10. World Clock embedded in popup.html (760px resize, city search, visible meeting bar, large map)', true);
    } catch (err) {
      record('10. World Clock embedded in popup.html (760px resize, city search, visible meeting bar, large map)', false, err.message);
    }

    // 11. Whole-Page Theme Engine, Blur Censor + Screenshot Lock, Theme Mismatch Prompt
    const pageHost11 = new URL(page.url()).hostname;
    try {
      await page.bringToFront();
      // Switch page to dark mode via tm_site_overrides (decoupled from hl_enabled)
      await sw.evaluate(async (host) => {
        await chrome.storage.sync.set({
          highlighterStyle: 'pill',
          tm_site_overrides: { [host]: { mode: 'dark', engine: 'smart', brightness: 100, contrast: 100, warmth: 0, fixMedia: true } },
          hl_censor_lock: true
        });
      }, pageHost11);
      await page.waitForTimeout(350);
      await page.locator('#p-highlight-1').scrollIntoViewIfNeeded();

      const themeAttr = await page.evaluate(() => document.documentElement.getAttribute('data-tm-theme'));
      assert.equal(themeAttr, 'dark', `Expected data-tm-theme="dark", got "${themeAttr}"`);
      const lockAttr = await page.evaluate(() => document.documentElement.getAttribute('data-hl-censor-lock'));
      assert.equal(lockAttr, 'true', `Expected data-hl-censor-lock="true", got "${lockAttr}"`);

      // Test Blur & Solid Censor via Popup Bar v2 censor button
      await page.evaluate(() => {
        const p = document.querySelector('#p-highlight-1');
        if (!p || !p.firstChild) throw new Error('Missing #p-highlight-1');
        const range = document.createRange();
        range.setStart(p.firstChild, 0);
        range.setEnd(p.firstChild, 16);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        const rect = range.getBoundingClientRect();
        document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: rect.left + 20, clientY: rect.top + 5 }));
      });
      await page.waitForTimeout(300);
      const censorBtn = page.locator('#pena-highlighter-overlay-host').locator('[data-action="censor"]');
      assert.ok((await censorBtn.count()) > 0, 'Expected [data-action="censor"] button in Popup Bar v2');
      await censorBtn.click();
      await page.waitForTimeout(250);
      const blurCount = await page.locator('.exl-hl-highlight.exl-hl-censor[data-censor-mode="blur"]').count();
      assert.ok(blurCount >= 1, `Expected at least 1 blur censor span, got ${blurCount}`);

      const solidBtn = page.locator('#pena-highlighter-overlay-host').locator('[data-censor-mode="solid"]');
      assert.ok((await solidBtn.count()) > 0, 'Expected [data-censor-mode="solid"] toggle in censor mode');
      await solidBtn.click();
      await page.waitForTimeout(200);
      const solidCount = await page.locator('.exl-hl-highlight.exl-hl-censor[data-censor-mode="solid"]').count();
      assert.ok(solidCount >= 1, `Expected at least 1 solid censor span, got ${solidCount}`);

      const bgMatchBtn = page.locator('#pena-highlighter-overlay-host').locator('[data-censor-mode="bg-match"]');
      assert.ok((await bgMatchBtn.count()) > 0, 'Expected [data-censor-mode="bg-match"] toggle in censor mode');
      await bgMatchBtn.click();
      await page.waitForTimeout(200);
      const bgMatchSpan = page.locator('.exl-hl-highlight.exl-hl-censor[data-censor-mode="bg-match"]').first();
      assert.equal(await bgMatchSpan.count(), 1, 'Expected bg-match censor span');
      const bgAttr = await bgMatchSpan.getAttribute('data-censor-bg');
      assert.ok(bgAttr && bgAttr.length > 0, `Expected computed data-censor-bg color, got "${bgAttr}"`);

      record('11. Whole-Page Theme Engine, Blur Censor & Screenshot Lock', true);
    } catch (err) {
      record('11. Whole-Page Theme Engine, Blur Censor & Screenshot Lock', false, err.message);
    } finally {
      await sw.evaluate(async (host) => {
        await chrome.storage.sync.set({ tm_site_overrides: { [host]: { mode: 'auto' } }, hl_censor_lock: false });
      }, pageHost11).catch(() => {});
      await page.waitForTimeout(200).catch(() => {});
    }

    // 12. Sidepanel pending tab routing for Shots (captured) & Videos (recorded)
    try {
      await sw.evaluate(async () => {
        await chrome.storage.session.set({ penaPendingSidepanelTab: 'captured' });
      });
      const spShots = await context.newPage();
      const spErrors = [];
      spShots.on('pageerror', (err) => spErrors.push(err.message));
      spShots.on('console', (msg) => {
        if (msg.type() === 'error') spErrors.push(msg.text());
      });
      await spShots.goto(`chrome-extension://${extId}/sidepanel.html`, { waitUntil: 'domcontentloaded' });
      await spShots.waitForTimeout(300);
      const shotsActive = await spShots.locator('#tab-captured').evaluate((el) => el.classList.contains('active'));
      assert.ok(shotsActive, 'Expected sidepanel.html to auto-switch to #tab-captured from penaPendingSidepanelTab');
      assert.equal(await spShots.locator('#btn-auth').count(), 0, 'Expected Google Drive #btn-auth removed from sidepanel.html');
      assert.equal(await spShots.locator('#btn-share-drive').count(), 0, 'Expected #btn-share-drive removed from sidepanel.html');
      assert.equal(spErrors.length, 0, `Sidepanel console/page errors: ${spErrors.join('; ')}`);
      await spShots.close();

      await sw.evaluate(async () => {
        await chrome.storage.session.set({ penaPendingSidepanelTab: 'recorded' });
      });
      const spVideos = await context.newPage();
      await spVideos.goto(`chrome-extension://${extId}/sidepanel.html`, { waitUntil: 'domcontentloaded' });
      await spVideos.waitForTimeout(300);
      const videosActive = await spVideos.locator('#tab-recorded').evaluate((el) => el.classList.contains('active'));
      assert.ok(videosActive, 'Expected sidepanel.html to auto-switch to #tab-recorded from penaPendingSidepanelTab');
      await spVideos.close();

      record('12. Sidepanel pending tab routing (Shots & Videos)', true);
    } catch (err) {
      record('12. Sidepanel pending tab routing (Shots & Videos)', false, err.message);
    }

    // 13. Full-page screenshot stitching, fixed/sticky/bottom-chatbox suppression & restoration
    try {
      await page.evaluate(() => {
        const hdr = document.createElement('div');
        hdr.id = 'test-fixed-hdr';
        hdr.style.cssText = 'position:fixed;top:0;left:0;right:0;height:44px;background:#ef4444;color:#fff;z-index:9999;display:flex;align-items:center;padding:0 12px;';
        hdr.textContent = 'FIXED HEADER';
        document.body.appendChild(hdr);
        const chatFooter = document.createElement('div');
        chatFooter.id = 'test-sticky-chatbox';
        chatFooter.style.cssText = 'position:fixed;bottom:0;left:0;right:0;height:64px;background:#ff00ff;color:#fff;z-index:9999;display:flex;align-items:center;padding:0 12px;';
        chatFooter.textContent = 'CHAT COMPOSER FOOTER';
        document.body.appendChild(chatFooter);
        const spacer = document.createElement('div');
        spacer.id = 'test-tall-spacer';
        spacer.style.cssText = 'height:1800px;background:#f8fafc;position:relative;';
        const footer = document.createElement('div');
        footer.style.cssText = 'position:absolute;bottom:0;left:0;right:0;height:50px;background:#2563eb;color:#fff;padding:12px;';
        footer.textContent = 'BOTTOM MARKER';
        spacer.appendChild(footer);
        document.body.appendChild(spacer);
        window.scrollTo(0, 120);
      });
      await page.waitForTimeout(150);

      // Trigger full-page capture via startScreenshotCapture mode:'full' -> opens dedicated screenshot-studio.html tab
      const studio13Promise = context.waitForEvent('page', {
        predicate: (p) => p.url().includes('screenshot-studio.html'),
        timeout: 18000
      });
      await sw.evaluate(async (targetUrl) => {
        const tabs = await chrome.tabs.query({});
        const t = tabs.find((x) => x.url === targetUrl);
        if (!t) throw new Error('Test page tab not found');
        await chrome.tabs.sendMessage(t.id, { action: 'startScreenshotCapture', mode: 'full' });
      }, page.url());

      const studio13 = await studio13Promise;
      await studio13.locator('#exl-annotation-canvas').waitFor({ state: 'visible', timeout: 15000 });
      await studio13.waitForTimeout(300);
      const canvasCheck = await studio13.locator('#exl-annotation-canvas').evaluate((c) => {
        const ctx = c.getContext('2d');
        const midY = Math.floor(c.height * 0.5);
        const px = ctx.getImageData(Math.floor(c.width * 0.5), midY, 1, 1).data;
        const isMagentaRepeated = px[0] > 230 && px[1] < 40 && px[2] > 230;
        return { w: c.width, h: c.height, isMagentaRepeated };
      });
      assert.ok(canvasCheck.w > 200 && canvasCheck.h > 400, `Expected tall stitched full-page canvas, got ${JSON.stringify(canvasCheck)}`);
      assert.equal(canvasCheck.isMagentaRepeated, false, 'Expected bottom chatbox/footer NOT repeated in middle of full-page capture');

      // Verify fixed header & chatbox visibility were cleanly restored after capture
      const hdrVis = await page.locator('#test-fixed-hdr').evaluate((el) => getComputedStyle(el).visibility);
      const chatVis = await page.locator('#test-sticky-chatbox').evaluate((el) => getComputedStyle(el).visibility);
      assert.equal(hdrVis, 'visible', `Expected #test-fixed-hdr visibility restored to visible, got ${hdrVis}`);
      assert.equal(chatVis, 'visible', `Expected #test-sticky-chatbox visibility restored to visible, got ${chatVis}`);

      // Close Screenshot Studio tab & clean up host test elements
      await studio13.close().catch(() => {});
      await page.bringToFront();
      await page.evaluate(() => {
        document.getElementById('test-fixed-hdr')?.remove();
        document.getElementById('test-sticky-chatbox')?.remove();
        document.getElementById('test-tall-spacer')?.remove();
        window.scrollTo(0, 0);
      });
      record('13. Full-page screenshot stitching & fixed/sticky chatbox suppression', true, `canvas=${canvasCheck.w}x${canvasCheck.h}`);
    } catch (err) {
      record('13. Full-page screenshot stitching & fixed/sticky chatbox suppression', false, err.message);
    }

    // 14. Tab recording LocalDb v2 Blob storage, status query & inline <video> player in Sidepanel
    try {
      const recId = `recording_test_${Date.now()}`;
      const spRec = await context.newPage();
      await spRec.goto(`chrome-extension://${extId}/sidepanel.html?tab=recorded`, { waitUntil: 'domcontentloaded' });
      await spRec.waitForTimeout(250);

      // Verify GET_TAB_RECORDING_STATUS responds cleanly
      const recStatus = await spRec.evaluate(() => chrome.runtime.sendMessage({ type: 'GET_TAB_RECORDING_STATUS' }));
      assert.equal(recStatus.isRecording, false, `Expected isRecording=false when idle, got ${JSON.stringify(recStatus)}`);

      // Save a test video blob via SAVE_RECORDING_BLOB -> extension-origin LocalDb v2 + chrome.storage.local metadata
      const saveResp = await spRec.evaluate(async (id) => {
        const tinyDataUrl = 'data:video/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwH/////////FUmpZpkq17GDD0JATYCGQ2hyb21lV0GFlYg=';
        return chrome.runtime.sendMessage({
          type: 'SAVE_RECORDING_BLOB',
          recording: {
            id,
            dataUrl: tinyDataUrl,
            poster: '',
            timestamp: Date.now(),
            url: 'http://127.0.0.1/test-recording',
            durationMs: 4200,
            sizeBytes: 72,
            mimeType: 'video/webm',
            fileExt: 'webm',
            layerId: 'default'
          }
        });
      }, recId);
      assert.ok(saveResp && saveResp.success && saveResp.hasIdbBlob, `Expected SAVE_RECORDING_BLOB to store in LocalDb, got ${JSON.stringify(saveResp)}`);

      await spRec.waitForTimeout(350);
      const card = spRec.locator(`.recording-card[data-recording-id="${recId}"]`);
      assert.equal(await card.count(), 1, 'Expected recording card in #recorded-list');

      // Click Play -> must mount inline <video> with blob: src (never blocked data: tab)
      await card.locator('button[data-act="play"]').click();
      const videoEl = card.locator('video.recording-inline-video');
      await videoEl.waitFor({ state: 'visible', timeout: 4000 });
      assert.equal(await videoEl.count(), 1, 'Expected inline <video> player inside recording card');
      const videoSrc = await videoEl.getAttribute('src');
      assert.ok(videoSrc && videoSrc.startsWith('blob:'), `Expected blob: URL on inline video, got "${videoSrc}"`);

      // Delete recording and confirm removal from both chrome.storage.local and LocalDb
      await card.locator('button[data-act="delete"]').click();
      await spRec.waitForTimeout(250);
      assert.equal(await card.count(), 0, 'Expected recording card removed after delete');
      const idbAfter = await spRec.evaluate((id) => LocalDb.getRecordingBlob(id), recId);
      assert.ok(!idbAfter, 'Expected recording blob deleted from LocalDb');

      await spRec.close();
      record('14. Tab recording LocalDb v2 Blob, status query & inline <video> player', true);
    } catch (err) {
      record('14. Tab recording LocalDb v2 Blob, status query & inline <video> player', false, err.message);
    }

    // 15. Side Panel Highlights swatch/note edit/real-time delete sync, Shots/Videos filters & rename, Bidirectional Sticky <-> Highlight
    try {
      // Create a highlight with a note via real Popup Bar v2 user interaction
      await page.locator('#p-highlight-3').scrollIntoViewIfNeeded();
      await page.evaluate(() => {
        const p = document.querySelector('#p-highlight-3');
        if (!p || !p.firstChild) throw new Error('Missing #p-highlight-3');
        const range = document.createRange();
        range.setStart(p.firstChild, 0);
        range.setEnd(p.firstChild, Math.min(22, p.firstChild.length));
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        const rect = range.getBoundingClientRect();
        document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: rect.left + 20, clientY: rect.top + 5 }));
      });
      await page.waitForTimeout(300);

      // Click amber swatch, open note composer, save note, and click "📌 Sticky" -> Sticky Note + one-time prompt (#8)
      const overlayHost = page.locator('#pena-highlighter-overlay-host');
      await overlayHost.locator('[data-action="color"][data-color="amber"]').first().click();
      await page.waitForTimeout(200);
      const hlSpan = page.locator('#p-highlight-3 .exl-hl-highlight[data-highlight-id]').first();
      assert.equal(await hlSpan.count(), 1, 'Expected highlight created on #p-highlight-3');
      const hlId = await hlSpan.getAttribute('data-highlight-id');

      await overlayHost.locator('[data-action="toggle-note"]').first().click();
      await page.waitForTimeout(150);
      await overlayHost.locator('.note-ta').fill('Initial HL note');
      await overlayHost.locator('[data-action="save-note"]').click();
      await page.waitForTimeout(250);

      // Click 📌 Sticky in the note preview bar -> creates sticky note + one-time quick-stamp prompt
      await overlayHost.locator('[data-action="to-sticky"]').first().click();
      await page.waitForTimeout(300);
      assert.ok((await page.locator('.pena-quick-stamp-prompt').count()) >= 1, 'Expected one-time quick-stamp prompt attached after creating sticky note');
      await page.locator('.pena-quick-stamp-prompt .pena-qsp-keep').click();

      // Test Sticky Note header -> Highlight picker mode & Escape exit (#9)
      // Hover content card first so the idle-faded Options Dock reveals cleanly
      await page.locator('.exl-hl-note .exl-hl-note-content').last().hover();
      await page.waitForTimeout(200);
      const linkBtn = page.locator('.exl-hl-note .exl-hl-note-link-hl').last();
      assert.equal(await linkBtn.count(), 1, 'Expected link-to-highlight button in sticky note options dock');
      await linkBtn.click();
      await page.waitForTimeout(150);
      const pickerActive = await page.evaluate(() => document.body.classList.contains('pena-hl-picker-active'));
      assert.ok(pickerActive, 'Expected body.pena-hl-picker-active during highlight picker mode');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(120);
      const pickerAfterEsc = await page.evaluate(() => document.body.classList.contains('pena-hl-picker-active'));
      assert.equal(pickerAfterEsc, false, 'Expected Escape to exit highlight picker mode');

      // Test Side Panel Highlights swatch dot, inline note edit -> real-time page sync, and real-time delete sync (#4, #5, #7)
      const spSync = await context.newPage();
      await spSync.goto(`chrome-extension://${extId}/sidepanel.html`, { waitUntil: 'domcontentloaded' });
      await spSync.locator('#tab-highlights').click();
      await spSync.locator('#highlights-scope').selectOption('all');

      const hlCard = spSync.locator(`.hl-card[data-highlight-id="${hlId}"]`);
      await hlCard.waitFor({ state: 'visible', timeout: 5000 });
      assert.equal(await hlCard.count(), 1, 'Expected highlight card in sidepanel');
      assert.equal(await hlCard.locator('.hl-swatch-dot').count(), 1, 'Expected swatch-btn dot to the left of highlight text');
      assert.ok((await hlCard.locator('.hl-note-box').innerText()).includes('Initial HL note'), 'Expected highlight note rendered in sidepanel');

      // Edit highlight note inline -> verify real-time sync to live page span without reload
      await hlCard.locator('.btn-hl-edit-note').click();
      await hlCard.locator('.hl-note-input').fill('Updated live from sidepanel');
      await hlCard.locator('.btn-hl-note-save').click();
      await page.waitForTimeout(300);
      const liveNoteAttr = await page.locator(`[data-highlight-id="${hlId}"]`).first().getAttribute('data-note');
      assert.equal(liveNoteAttr, 'Updated live from sidepanel', `Expected live page span data-note updated in real time, got "${liveNoteAttr}"`);

      // Delete highlight in sidepanel -> verify live removal on page without reload
      spSync.once('dialog', (d) => d.accept());
      await spSync.locator(`.hl-card[data-highlight-id="${hlId}"] .btn-hl-del`).click();
      await page.waitForTimeout(300);
      const remainingOnPage = await page.locator(`[data-highlight-id="${hlId}"]`).count();
      assert.equal(remainingOnPage, 0, 'Expected highlight removed from live page immediately without reload');

      // Verify Shots & Videos sidepanel controls (#2, #11, #12, #14)
      await spSync.locator('#tab-captured').click();
      await spSync.waitForTimeout(150);
      assert.equal(await spSync.locator('[data-sp-capture="scrollable"]').count(), 1, 'Expected Scrollable Area button in Shots tab');
      assert.equal(await spSync.locator('[data-sp-capture="force_full"]').count(), 1, 'Expected Force Full Page button in Shots tab');
      assert.equal(await spSync.locator('#captured-scope').count(), 1, 'Expected scope filter in Shots tab');

      await spSync.locator('#tab-recorded').click();
      await spSync.waitForTimeout(150);
      assert.equal(await spSync.locator('#btn-sp-record-tab').count(), 1, 'Expected Record Tab button in Videos tab');
      assert.equal(await spSync.locator('#recorded-scope').count(), 1, 'Expected scope filter in Videos tab');

      await spSync.close();
      record('15. Real-time HL sync, swatch/note edit, bidirectional Sticky<->HL, Shots/Videos UI', true);
    } catch (err) {
      record('15. Real-time HL sync, swatch/note edit, bidirectional Sticky<->HL, Shots/Videos UI', false, err.message);
    }

    // 16. Post-overhaul repairs: Offscreen recording meta, all-mode censor Solid/Match BG & To Sticky, Side Panel logo/contrast/non-overlapping Shots cards
    try {
      // 16A. Offscreen recording metadata persistence via background.js (no chrome.storage.local in offscreen.js)
      const offscreenSrc = fs.readFileSync(path.join(ROOT_DIR, 'offscreen.js'), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      assert.equal(/chrome\.storage\b/.test(offscreenSrc), false, 'offscreen.js must not access chrome.storage directly in MV3');

      const spRepair = await context.newPage();
      await spRepair.setViewportSize({ width: 360, height: 760 });
      await spRepair.goto(`chrome-extension://${extId}/sidepanel.html`, { waitUntil: 'domcontentloaded' });
      await spRepair.waitForTimeout(300);

      const metaKey = `exl_recordings_v1_default_test_${Date.now()}`;
      const metaResp = await spRepair.evaluate(async (storageKey) => {
        return chrome.runtime.sendMessage({
          type: 'OFFSCREEN_SAVE_RECORDING_META',
          storageKey,
          recordingId: 'rec_meta_check',
          durationMs: 1500,
          sizeBytes: 2048,
          url: 'http://127.0.0.1/offscreen-test',
          recordingMeta: {
            id: 'rec_meta_check',
            timestamp: Date.now(),
            url: 'http://127.0.0.1/offscreen-test',
            durationMs: 1500,
            sizeBytes: 2048,
            mimeType: 'video/webm',
            fileExt: 'webm',
            hasIdbBlob: true
          }
        });
      }, metaKey);
      assert.ok(metaResp && metaResp.success, `Expected OFFSCREEN_SAVE_RECORDING_META to succeed, got ${JSON.stringify(metaResp)}`);
      const persistedMeta = await sw.evaluate(async (k) => {
        const res = await chrome.storage.local.get([k]);
        await chrome.storage.local.remove([k]);
        return res[k] || null;
      }, metaKey);
      assert.equal(persistedMeta?.id, 'rec_meta_check', 'Expected OFFSCREEN_SAVE_RECORDING_META to persist metadata in chrome.storage.local');

      // 16B. Side Panel extension logo (#7) & dark-glass high contrast (#5, #6)
      const logoCheck = await spRepair.locator('img.sp-logo-img').evaluate((img) => ({
        src: img.getAttribute('src'),
        complete: img.complete,
        naturalWidth: img.naturalWidth
      }));
      assert.equal(logoCheck.src, 'icons/icon-48.png', `Expected Side Panel logo src="icons/icon-48.png", got "${logoCheck.src}"`);
      assert.ok(logoCheck.complete && logoCheck.naturalWidth > 0, `Expected Side Panel logo to load cleanly, got ${JSON.stringify(logoCheck)}`);

      await spRepair.locator('#tab-captured').click();
      await spRepair.waitForTimeout(250);
      const contrastCheck = await spRepair.evaluate(() => {
        const parseRgb = (s) => (s.match(/\d+/g) || []).map(Number);
        const btn = document.querySelector('.sp-cap-btn');
        const btnStyle = getComputedStyle(btn);
        const bodyStyle = getComputedStyle(document.body);
        return {
          bodyBg: parseRgb(bodyStyle.backgroundColor),
          btnBg: parseRgb(btnStyle.backgroundColor),
          btnColor: parseRgb(btnStyle.color)
        };
      });
      assert.ok(contrastCheck.btnBg[0] < 80 && contrastCheck.btnBg[1] < 80 && contrastCheck.btnBg[2] < 100, `Expected dark surface on .sp-cap-btn (never white), got rgb(${contrastCheck.btnBg.join(',')})`);
      assert.ok(contrastCheck.btnColor[0] > 200 && contrastCheck.btnColor[1] > 200 && contrastCheck.btnColor[2] > 200, `Expected light high-contrast text on .sp-cap-btn, got rgb(${contrastCheck.btnColor.join(',')})`);

      // 16C. Shots card non-overlapping stacked layout at narrow 360px sidepanel width (#4)
      const shotCard = spRepair.locator('#captured-list .screenshot-card').first();
      assert.equal(await shotCard.count(), 1, 'Expected at least 1 saved screenshot card in #captured-list');
      const topBox = await shotCard.locator('.screenshot-card-top').boundingBox();
      const metaBox = await shotCard.locator('.screenshot-meta').boundingBox();
      const actionsBox = await shotCard.locator('.screenshot-actions').boundingBox();
      assert.ok(topBox && metaBox && actionsBox, 'Expected bounding boxes for screenshot card regions');
      assert.ok(
        actionsBox.y >= topBox.y + topBox.height - 1,
        `Expected .screenshot-actions (y=${actionsBox.y}) stacked strictly below .screenshot-card-top (bottom=${topBox.y + topBox.height})`
      );
      assert.ok(
        actionsBox.y >= metaBox.y + metaBox.height - 1,
        `Expected .screenshot-actions (y=${actionsBox.y}) not to overlap .screenshot-meta (bottom=${metaBox.y + metaBox.height})`
      );

      // 16D. Non-pill Popup Bar modes (radial & stamp): censor Solid/Match BG & To Sticky (#3 & #8)
      await page.bringToFront();
      await sw.evaluate(async () => {
        await chrome.storage.sync.set({ highlighterStyle: 'radial' });
      });
      await page.waitForTimeout(250);
      await page.locator('#p-highlight-1').scrollIntoViewIfNeeded();
      await triggerSelectionPopup(page, '#p-highlight-1', 'toolbar color-on-click');
      const host = page.locator('#pena-highlighter-overlay-host');
      await host.locator('.radial-stage [data-action="censor"]').waitFor({ state: 'visible', timeout: 3000 });
      await host.locator('.radial-stage [data-action="censor"]').click();
      await page.waitForTimeout(200);
      await host.locator('.radial-stage [data-censor-mode="solid"]').waitFor({ state: 'visible', timeout: 3000 });
      await host.locator('.radial-stage [data-censor-mode="bg-match"]').waitFor({ state: 'visible', timeout: 3000 });
      await host.locator('.radial-stage [data-censor-mode="solid"]').click();
      await page.waitForTimeout(200);
      assert.ok((await page.locator('.exl-hl-highlight.exl-hl-censor[data-censor-mode="solid"]').count()) >= 1, 'Expected solid censor applied from Radial popup bar');

      // Add a note in Radial mode and verify 📌 To Sticky button in Radial dock + Side Panel .btn-hl-to-sticky
      await host.locator('.radial-stage [data-action="toggle-note"]').click();
      await page.waitForTimeout(150);
      await host.locator('.radial-note-drawer .note-ta').fill('Radial saved highlight note');
      await host.locator('.radial-note-drawer [data-action="save-note"]').click();
      await page.waitForTimeout(250);
      await host.locator('.radial-dock [data-action="to-sticky"]').waitFor({ state: 'visible', timeout: 3000 });

      // Verify Side Panel Highlights also exposes .btn-hl-to-sticky for this saved highlight note
      await spRepair.locator('#tab-highlights').click();
      await spRepair.locator('#highlights-scope').selectOption('all');
      await spRepair.waitForTimeout(350);
      const spStickyBtnCount = await spRepair.locator('#highlights-list .hl-card', { hasText: 'Radial saved highlight note' }).locator('.btn-hl-to-sticky').count();
      assert.equal(spStickyBtnCount, 1, 'Expected .btn-hl-to-sticky on Side Panel highlight card with saved note');

      // Click 📌 in Radial dock -> creates sticky note + one-time quick-stamp prompt
      await host.locator('.radial-dock [data-action="to-sticky"]').click();
      await page.waitForTimeout(250);
      assert.ok((await page.locator('.pena-quick-stamp-prompt').count()) >= 1, 'Expected quick-stamp prompt after creating sticky note from Radial popup bar');
      await page.locator('.pena-quick-stamp-prompt .pena-qsp-keep').last().click();

      // Also verify stamp mode shows censor Solid / Match BG bar
      await sw.evaluate(async () => {
        await chrome.storage.sync.set({ highlighterStyle: 'stamp' });
      });
      await page.waitForTimeout(250);
      await triggerSelectionPopup(page, '#p-highlight-2', 'floating selection palette');
      await host.locator('.stamp-toast [data-action="censor"]').waitFor({ state: 'visible', timeout: 3000 });
      await host.locator('.stamp-toast [data-action="censor"]').click();
      await page.waitForTimeout(200);
      await host.locator('.stamp-toast [data-censor-mode="solid"]').waitFor({ state: 'visible', timeout: 3000 });
      await host.locator('.stamp-toast [data-censor-mode="bg-match"]').waitFor({ state: 'visible', timeout: 3000 });

      // Reset to pill
      await sw.evaluate(async () => {
        await chrome.storage.sync.set({ highlighterStyle: 'pill' });
      });
      await spRepair.close();

      // 16E. Verify manifest.json declares scoped http/https host_permissions (no <all_urls>) for full-page captureVisibleTab
      const manifestJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'manifest.json'), 'utf8'));
      assert.ok(
        Array.isArray(manifestJson.host_permissions) &&
        manifestJson.host_permissions.includes('http://*/*') &&
        manifestJson.host_permissions.includes('https://*/*') &&
        !manifestJson.host_permissions.includes('<all_urls>'),
        'Expected scoped host_permissions ["http://*/*", "https://*/*"] in manifest.json'
      );

      record('16. Post-overhaul repairs (offscreen meta, all-mode censor/sticky, SP logo/contrast/card layout)', true);
    } catch (err) {
      record('16. Post-overhaul repairs (offscreen meta, all-mode censor/sticky, SP logo/contrast/card layout)', false, err.message);
    }

    // 17. UI icons, Sticky Notes stacked dock + scrollable area pinning, MP4/GIF video export + player tab, Studio highlighter Ruler/Handsfree/Rect
    try {
      await page.bringToFront();
      await page.evaluate(() => {
        document.querySelectorAll('.exl-hl-note, .pena-quick-stamp-prompt').forEach((el) => el.remove());
      });
      await page.locator('#p-highlight-2').scrollIntoViewIfNeeded();

      // 17A. Popup Bar sticky button uses monochrome SVG (no emoji)
      await triggerSelectionPopup(page, '#p-highlight-2', 'Delta Echo Foxtrot');
      const hlExisting = page.locator('#p-highlight-2 .exl-hl-highlight').first();
      await hlExisting.scrollIntoViewIfNeeded();
      await hlExisting.click({ force: true });
      await page.waitForTimeout(200);
      const stickyOverlayBtn = page.locator('#pena-highlighter-overlay-host [data-action="to-sticky"]').first();
      await stickyOverlayBtn.waitFor({ state: 'visible', timeout: 3000 });
      const stickyIconCheck = await stickyOverlayBtn.evaluate((el) => ({
        hasSvg: Boolean(el.querySelector('svg')),
        text: el.textContent.trim()
      }));
      assert.ok(stickyIconCheck.hasSvg, 'Expected Popup Bar sticky button to render monochrome SVG');
      assert.equal(stickyIconCheck.text.includes('📌'), false, 'Popup Bar sticky button should not use emoji');
      await page.keyboard.press('Escape').catch(() => {});

      // 17B. Redesigned Stacked Sticky Notes + Scrollable Area Pinning + Scroll-to-View
      await page.evaluate(() => {
        const wrap = document.createElement('div');
        wrap.id = 'test-dual-scroll-wrap';
        wrap.style.cssText = 'display:flex;gap:16px;margin:20px 0;';
        const paneA = document.createElement('div');
        paneA.id = 'test-scroll-pane-a';
        paneA.style.cssText = 'flex:1;height:200px;overflow-y:auto;border:2px solid #0284c7;padding:12px;background:#fff;';
        paneA.innerHTML = '<div style="height:900px;padding-top:20px;">Scrollable Area A Top</div>';
        const paneB = document.createElement('div');
        paneB.id = 'test-scroll-pane-b';
        paneB.style.cssText = 'flex:1;height:200px;overflow-y:auto;border:2px solid #10b981;padding:12px;background:#fff;';
        paneB.innerHTML = '<div style="height:900px;padding-top:20px;">Scrollable Area B Top</div>';
        wrap.append(paneA, paneB);
        document.body.prepend(wrap);
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(200);

      // Create a sticky note via top banner and inspect separated Options Dock + Content Card
      await ensureBannerVisible(page, sw);
      await page.locator('#exl-hl-banner .exl-hl-btn', { hasText: 'Add Note' }).click();
      await page.waitForSelector('.exl-hl-note .exl-hl-note-options', { state: 'visible', timeout: 5000 });
      const stickyEl = page.locator('.exl-hl-note').last();
      const stickyId = await stickyEl.getAttribute('data-note-id');
      assert.ok(stickyId, 'Expected data-note-id on newly created sticky note');

      const stickyStruct = await stickyEl.evaluate((el) => {
        const opts = el.querySelector('.exl-hl-note-options');
        const content = el.querySelector('.exl-hl-note-content');
        const contentStyle = getComputedStyle(content);
        return {
          hasSeparateOptions: Boolean(opts && content && !content.contains(opts)),
          minWidth: parseFloat(contentStyle.minWidth),
          optionSvgCount: opts.querySelectorAll('button svg').length
        };
      });
      assert.ok(stickyStruct.hasSeparateOptions, 'Expected .exl-hl-note-options separated from .exl-hl-note-content');
      assert.equal(stickyStruct.minWidth, 180, `Expected sticky content min-width=180px, got ${stickyStruct.minWidth}`);
      assert.ok(stickyStruct.optionSvgCount >= 10, `Expected SVG icons on Options Dock header & toolbar, got ${stickyStruct.optionSvgCount}`);

      // Expand inline color swatches and switch color
      await stickyEl.locator('.exl-hl-swatch-trigger').click();
      await page.waitForTimeout(120);
      const swatchesOpen = await stickyEl.locator('.exl-hl-note-options').evaluate((el) => el.classList.contains('is-swatches-open'));
      assert.ok(swatchesOpen, 'Expected inline color swatches to expand in Options Dock');
      const bgBefore = await stickyEl.locator('.exl-hl-note-content').evaluate((el) => getComputedStyle(el).backgroundColor);
      await stickyEl.locator('.exl-hl-note-color-chip').nth(2).click();
      await page.waitForTimeout(150);
      const bgAfter = await stickyEl.locator('.exl-hl-note-content').evaluate((el) => getComputedStyle(el).backgroundColor);
      assert.notEqual(bgAfter, bgBefore, 'Expected sticky note content background to update after selecting swatch');

      // Type text, position over Scrollable Pane A, and toggle Pin-to-Area
      await stickyEl.locator('.exl-hl-note-editor').click();
      await stickyEl.locator('.exl-hl-note-editor').type('Pinned pane A note');
      const paneABox = await page.locator('#test-scroll-pane-a').boundingBox();
      assert.ok(paneABox, 'Missing #test-scroll-pane-a bounding box');
      await stickyEl.evaluate((el, { x, y }) => {
        el.style.left = `${Math.round(x)}px`;
        el.style.top = `${Math.round(y)}px`;
      }, { x: paneABox.x + 20, y: paneABox.y + 30 });
      await stickyEl.locator('.exl-hl-note-pin-btn').click();
      await page.waitForTimeout(200);
      assert.equal(await stickyEl.getAttribute('data-pin-mode'), 'element', 'Expected data-pin-mode="element" after toggling Pin');

      const topBeforeScroll = await stickyEl.evaluate((el) => parseFloat(el.style.top));
      await page.locator('#test-scroll-pane-a').evaluate((el) => { el.scrollTop = 90; });
      await page.waitForTimeout(150);
      const topAfterScroll = await stickyEl.evaluate((el) => parseFloat(el.style.top));
      assert.ok(
        Math.abs((topBeforeScroll - topAfterScroll) - 90) <= 4,
        `Expected pinned sticky note to move up by ~90px with pane scroll, moved ${topBeforeScroll - topAfterScroll}px`
      );

      // Scroll pane far down so sticky note clips out of view, then test Side Panel Sticky Notes tab + Scroll to view + Open page & scroll to view
      await page.locator('#test-scroll-pane-a').evaluate((el) => { el.scrollTop = 520; });
      await page.waitForTimeout(150);
      const visOutOfView = await stickyEl.evaluate((el) => el.style.visibility);
      assert.equal(visOutOfView, 'hidden', 'Expected pinned sticky note to hide cleanly when scrolled outside its container');

      // Seed an off-page pinned sticky note to verify "Open page and scroll to view"
      const remoteNoteKey = 'exl_notes_v2_default_https://example.com/other-page';
      await sw.evaluate(async (k) => {
        await chrome.storage.local.set({
          [k]: {
            note_remote_test: {
              id: 'note_remote_test',
              title: 'Remote Pinned Note',
              content: 'On another page',
              pinMode: 'element',
              pinAnchor: { isDocument: true, selector: '', offsetX: 100, offsetY: 600 },
              pageUrl: 'https://example.com/other-page',
              timestamp: Date.now()
            }
          }
        });
      }, remoteNoteKey);

      const sp17 = await context.newPage();
      await sp17.goto(`chrome-extension://${extId}/sidepanel.html`, { waitUntil: 'domcontentloaded' });
      await sp17.waitForTimeout(300);

      // Verify tab renames + Note Editor Paste icon
      assert.ok((await sp17.locator('#tab-current').innerText()).includes('Notes'), 'Expected #tab-current labeled Notes');
      assert.ok((await sp17.locator('#tab-all').innerText()).includes('Sticky Notes'), 'Expected #tab-all renamed to Sticky Notes');
      assert.equal(await sp17.locator('#btn-paste-note svg').count(), 1, 'Expected Paste SVG button in Note Editor');

      // Switch to Sticky Notes tab and verify Scroll to view (current page) & Open page and scroll to view (other page)
      await sp17.locator('#tab-all').click();
      await sp17.waitForTimeout(300);
      const localCard = sp17.locator(`.sticky-note-card[data-sticky-id="${stickyId}"]`);
      assert.equal(await localCard.count(), 1, 'Expected pinned sticky note in Sticky Notes tab');
      assert.equal(await localCard.locator('.btn-scroll-sticky svg').count(), 1, 'Expected SVG Scroll-to-view button for current-page pinned note');
      assert.equal(await localCard.locator('.btn-scroll-sticky').getAttribute('title'), 'Scroll to view');

      const remoteCard = sp17.locator('.sticky-note-card[data-sticky-id="note_remote_test"]');
      assert.equal(await remoteCard.count(), 1, 'Expected remote sticky note in Sticky Notes tab');
      assert.equal(await remoteCard.locator('.btn-open-scroll-sticky').getAttribute('title'), 'Open page and scroll to view');

      // Click Scroll to view on localCard (bring test page active first)
      await page.bringToFront();
      await sp17.evaluate(async (id) => {
        const tabs = await chrome.tabs.query({});
        const target = tabs.find((t) => t.url && t.url.includes('test-page.html'));
        if (target?.id) await chrome.tabs.sendMessage(target.id, { action: 'scrollToStickyNote', noteId: id });
      }, stickyId);
      await page.waitForTimeout(500);
      const paneScrollAfter = await page.locator('#test-scroll-pane-a').evaluate((el) => el.scrollTop);
      assert.ok(paneScrollAfter < 200, `Expected Scroll-to-view to scroll pane A back near top, got scrollTop=${paneScrollAfter}`);
      const visBackInView = await stickyEl.evaluate((el) => el.style.visibility);
      assert.equal(visBackInView, '', 'Expected pinned sticky note visible again after Scroll to view');

      // Clean up test sticky notes & scroll panes
      await sw.evaluate(async (k) => { await chrome.storage.local.remove([k]); }, remoteNoteKey);
      await page.evaluate(() => {
        document.getElementById('test-dual-scroll-wrap')?.remove();
      });
      await stickyEl.evaluate((el) => el.remove());

      // 17C. Side Panel Shots & Videos icon buttons, MP4/GIF export drawer, 20s GIF cap, GIF89a encoder & Fullscreen Video Player tab
      await sp17.locator('#tab-captured').click();
      await sp17.waitForTimeout(200);
      const shotBtnsCheck = await sp17.locator('#captured-list .screenshot-card').first().evaluate((card) => ({
        editHasSvg: Boolean(card.querySelector('[data-act="edit"] svg')),
        copyHasSvg: Boolean(card.querySelector('[data-act="copy"] svg')),
        delHasSvg: Boolean(card.querySelector('[data-act="delete"] svg')),
        pngText: card.querySelector('[data-act="png"]')?.textContent?.trim(),
        pngHasSvg: Boolean(card.querySelector('[data-act="png"] svg')),
        jpgText: card.querySelector('[data-act="jpg"]')?.textContent?.trim()
      }));
      assert.ok(shotBtnsCheck.editHasSvg && shotBtnsCheck.copyHasSvg && shotBtnsCheck.delHasSvg, `Expected SVG icon buttons on Shots card: ${JSON.stringify(shotBtnsCheck)}`);
      assert.ok(shotBtnsCheck.pngHasSvg && shotBtnsCheck.pngText === 'PNG' && shotBtnsCheck.jpgText === 'JPEG', `Expected download SVG + format labels on Shots card: ${JSON.stringify(shotBtnsCheck)}`);

      // Seed 1 short video (4.2s) and 1 long video (25s > 20s GIF cap)
      const shortRecId = `rec_short_${Date.now()}`;
      const longRecId = `rec_long_${Date.now()}`;
      await sp17.evaluate(async ({ shortId, longId }) => {
        const tinyDataUrl = 'data:video/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwH/////////FUmpZpkq17GDD0JATYCGQ2hyb21lV0GFlYg=';
        await chrome.runtime.sendMessage({
          type: 'SAVE_RECORDING_BLOB',
          recording: { id: shortId, dataUrl: tinyDataUrl, timestamp: Date.now(), url: 'http://127.0.0.1/short', durationMs: 4200, sizeBytes: 120000, mimeType: 'video/webm', fileExt: 'webm', layerId: 'default' }
        });
        await chrome.runtime.sendMessage({
          type: 'SAVE_RECORDING_BLOB',
          recording: { id: longId, dataUrl: tinyDataUrl, timestamp: Date.now() - 1000, url: 'http://127.0.0.1/long', durationMs: 25000, sizeBytes: 900000, mimeType: 'video/webm', fileExt: 'webm', layerId: 'default' }
        });
      }, { shortId: shortRecId, longId: longRecId });

      await sp17.locator('#tab-recorded').click();
      await sp17.waitForTimeout(350);

      const shortCard = sp17.locator(`.recording-card[data-recording-id="${shortRecId}"]`);
      const longCard = sp17.locator(`.recording-card[data-recording-id="${longRecId}"]`);
      assert.equal(await shortCard.count(), 1, 'Expected short recording card');
      assert.equal(await longCard.count(), 1, 'Expected long recording card');
      assert.equal(await shortCard.locator('[data-act="download"]').innerText(), 'WEBM', 'Expected native download button labeled WEBM');
      assert.equal(await shortCard.locator('[data-act="toggle-gif"]').isDisabled(), false, 'Short video (4.2s) should allow GIF export');
      assert.equal(await longCard.locator('[data-act="toggle-gif"]').isDisabled(), true, 'Long video (25s > 20s) should disable GIF export');

      // Open MP4 drawer, verify Low/Normal/High presets & dynamic estimated file size
      await shortCard.locator('[data-act="toggle-mp4"]').click();
      await sp17.waitForTimeout(100);
      const estLow = await shortCard.locator('.video-export-preset').selectOption('low').then(() => shortCard.locator('.video-export-est').innerText());
      const estHigh = await shortCard.locator('.video-export-preset').selectOption('high').then(() => shortCard.locator('.video-export-est').innerText());
      assert.notEqual(estLow, estHigh, `Expected estimated MP4 file size to vary between Low (${estLow}) and High (${estHigh})`);

      // Verify GIF drawer + pure-JS GIF89a encoder outputs valid GIF89a magic bytes
      await shortCard.locator('[data-act="toggle-gif"]').click();
      await sp17.waitForTimeout(100);
      const gifOptText = await shortCard.locator('.video-export-preset').innerText();
      assert.ok(gifOptText.includes('360p') && gifOptText.includes('720p'), `Expected GIF resolution presets, got "${gifOptText}"`);
      const gifMagicOk = await sp17.evaluate(async () => {
        const w = new PenaGifEncoder.GifWriter(8, 8);
        const frame = new Uint8Array(8 * 8 * 4);
        frame.fill(200);
        w.addFrame(frame, 100);
        const blob = w.finish();
        const buf = new Uint8Array(await blob.arrayBuffer());
        const hdr = String.fromCharCode(...buf.slice(0, 6));
        return hdr === 'GIF89a' && buf[buf.length - 1] === 0x3b;
      });
      assert.ok(gifMagicOk, 'Expected PenaGifEncoder to produce valid GIF89a binary with trailer 0x3B');

      // Click Play -> click Fullscreen button -> opens dedicated video-player.html tab with blob: <video>
      await shortCard.locator('[data-act="play"]').click();
      await sp17.waitForTimeout(250);
      const fsBtn = shortCard.locator('.recording-fullscreen-btn');
      assert.equal(await fsBtn.count(), 1, 'Expected custom Fullscreen button on inline video player');
      const [playerTab] = await Promise.all([
        context.waitForEvent('page', { timeout: 5000 }),
        fsBtn.click()
      ]);
      await playerTab.waitForLoadState('domcontentloaded');
      await playerTab.waitForSelector('video.vp-video', { state: 'visible', timeout: 5000 });
      const vpSrc = await playerTab.locator('video.vp-video').getAttribute('src');
      assert.ok(playerTab.url().includes('video-player.html') && vpSrc && vpSrc.startsWith('blob:'), `Expected video-player.html with blob: video, got url=${playerTab.url()} src=${vpSrc}`);
      await playerTab.close();

      // Delete test recordings
      await shortCard.locator('[data-act="delete"]').click();
      await longCard.locator('[data-act="delete"]').click();
      await sp17.close();

      // 17D. Screenshot Annotation Studio (Extension Tab): Header shortcuts, Ruler 1:1 Alignment & Alt/Ctrl/Shift+Scroll, Handsfree Shift+Scroll, Highlight Rect + Alt+Scroll
      await page.bringToFront();
      const studio17Promise = context.waitForEvent('page', {
        predicate: (p) => p.url().includes('screenshot-studio.html'),
        timeout: 12000
      });
      await sw.evaluate(async (targetUrl) => {
        const tabs = await chrome.tabs.query({});
        const t = tabs.find((x) => x.url === targetUrl);
        if (!t) throw new Error('Test page tab not found');
        await chrome.tabs.sendMessage(t.id, { action: 'startScreenshotCapture', mode: 'visible' });
      }, page.url());
      const studio17 = await studio17Promise;
      await studio17.waitForSelector('#exl-annotation-canvas', { state: 'visible', timeout: 10000 });
      await studio17.waitForTimeout(250);

      // Assert header shortcuts state all key combinations
      const shortcutsText = await studio17.locator('#exl-studio-shortcuts').innerText();
      assert.ok(
        shortcutsText.includes('Alt+Scroll') && shortcutsText.includes('Ctrl+Scroll') && shortcutsText.includes('Shift+Scroll') && shortcutsText.includes('Rectangle'),
        `Expected all highlighter shortcuts in Studio header, got "${shortcutsText}"`
      );

      // Select Highlighter tool
      await studio17.locator('#exl-annotation-modal button', { hasText: 'Highlight' }).first().click();
      await studio17.waitForTimeout(150);

      // Handsfree Shift+Scroll adjusts height
      const hfBefore = await studio17.locator('#exl-hl-readout').innerText();
      await studio17.locator('#exl-annotation-modal').evaluate((el) => {
        el.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, shiftKey: true, bubbles: true, cancelable: true }));
      });
      const hfAfter = await studio17.locator('#exl-hl-readout').innerText();
      assert.notEqual(hfAfter, hfBefore, `Expected Handsfree Shift+Scroll to change height readout (${hfBefore} -> ${hfAfter})`);

      // Switch to Ruler: Alt+Scroll (angle), Ctrl+Scroll (width), Shift+Scroll (height) & 1:1 Ruler UI match
      await studio17.locator('#exl-highlight-subbar [data-hl-mode="ruler"]').click();
      await studio17.waitForTimeout(120);
      await studio17.locator('#exl-annotation-modal').evaluate((el) => {
        el.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, altKey: true, bubbles: true, cancelable: true }));
        el.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, ctrlKey: true, bubbles: true, cancelable: true }));
        el.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, shiftKey: true, bubbles: true, cancelable: true }));
      });
      const rulerReadout = await studio17.locator('#exl-hl-readout').innerText();
      assert.ok(rulerReadout.includes('5°') && rulerReadout.includes('260px') && rulerReadout.includes('28px'), `Expected Ruler readout 5° / 260px / 28px, got "${rulerReadout}"`);

      // Click on canvas to stamp exact Ruler UI rectangle & verify guide dimensions match
      const upperCanvasBox = await studio17.locator('.upper-canvas').boundingBox();
      assert.ok(upperCanvasBox, 'Missing Fabric .upper-canvas bounding box');
      await studio17.mouse.move(upperCanvasBox.x + 200, upperCanvasBox.y + 150);
      await studio17.mouse.click(upperCanvasBox.x + 200, upperCanvasBox.y + 150);
      await studio17.waitForTimeout(150);
      const rulerGuideSize = await studio17.locator('#exl-ruler-guide').evaluate((el) => ({
        w: parseFloat(el.style.width),
        h: parseFloat(el.style.height),
        transform: el.style.transform
      }));
      assert.ok(rulerGuideSize.transform.includes('rotate(5deg)') && rulerGuideSize.w > 100 && rulerGuideSize.h > 10, `Unexpected #exl-ruler-guide geometry: ${JSON.stringify(rulerGuideSize)}`);

      // Switch to Highlight Rectangle: Alt+Scroll adjusts corner radius, drag draws rounded highlight rect
      await studio17.locator('#exl-highlight-subbar [data-hl-mode="rect"]').click();
      await studio17.waitForTimeout(100);
      await studio17.locator('#exl-annotation-modal').evaluate((el) => {
        el.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, altKey: true, bubbles: true, cancelable: true }));
      });
      const rectReadout = await studio17.locator('#exl-hl-readout').innerText();
      assert.ok(rectReadout.includes('9px'), `Expected Highlight Rectangle corner radius 9px after Alt+Scroll, got "${rectReadout}"`);
      await studio17.mouse.move(upperCanvasBox.x + 80, upperCanvasBox.y + 80);
      await studio17.mouse.down();
      await studio17.mouse.move(upperCanvasBox.x + 220, upperCanvasBox.y + 140, { steps: 4 });
      await studio17.mouse.up();
      await studio17.waitForTimeout(150);

      // Close Studio tab cleanly via Cancel button
      await studio17.locator('#exl-annotation-modal button', { hasText: /Cancel/i }).first().click();
      await studio17.waitForEvent('close', { timeout: 4000 }).catch(async () => {
        if (!studio17.isClosed()) await studio17.close();
      });
      await page.bringToFront();

      record('17. UI SVG icons, Sticky stacked dock + area pinning, MP4/GIF export + player tab, Studio Highlighter', true);
    } catch (err) {
      record('17. UI SVG icons, Sticky stacked dock + area pinning, MP4/GIF export + player tab, Studio Highlighter', false, err.message);
      await page.evaluate(() => {
        document.getElementById('exl-annotation-modal')?.remove();
        document.getElementById('test-dual-scroll-wrap')?.remove();
      }).catch(() => {});
    }

    // 18. Side Panel Header Settings, Redesigned Pena Top Banner, Layers Integration & Interactive Walkthrough
    try {
      // 18A. Side Panel header Settings icon toggle (removed from .tabs) + Walkthrough header icon
      const sp18 = await context.newPage();
      await sp18.goto(`chrome-extension://${extId}/sidepanel.html`, { waitUntil: 'domcontentloaded' });
      await sp18.waitForTimeout(300);

      assert.equal(await sp18.locator('.tabs #tab-settings').count(), 0, 'Settings tab should be removed from .tabs');
      assert.equal(await sp18.locator('.sp-header-actions #btn-open-settings svg').count(), 1, 'Expected gear SVG button #btn-open-settings in .sp-header-actions');
      assert.equal(await sp18.locator('.sp-header-actions #btn-open-walkthrough svg').count(), 1, 'Expected walkthrough SVG button #btn-open-walkthrough in .sp-header-actions');

      await sp18.locator('#btn-open-settings').click();
      await sp18.waitForTimeout(150);
      assert.ok(await sp18.locator('#content-settings').evaluate((el) => el.classList.contains('active')), 'Expected #content-settings active after clicking #btn-open-settings');
      assert.ok(await sp18.locator('#btn-open-settings').evaluate((el) => el.classList.contains('is-active')), 'Expected #btn-open-settings .is-active');

      // Clicking #btn-open-settings again returns to previous tab
      await sp18.locator('#btn-open-settings').click();
      await sp18.waitForTimeout(150);
      assert.equal(await sp18.locator('#content-settings').evaluate((el) => el.classList.contains('active')), false, 'Expected #content-settings closed on second click');
      assert.ok(await sp18.locator('#content-current').evaluate((el) => el.classList.contains('active')), 'Expected return to previous Notes tab');

      // 18B. Redesigned dark-glass Pena Top Banner structure & tools
      await page.bringToFront();
      await ensureBannerVisible(page, sw);

      const bannerAudit = await page.evaluate(() => {
        const banner = document.getElementById('exl-hl-banner');
        const logo = banner.querySelector('.exl-banner-brand img.exl-hl-banner-logo');
        const title = banner.querySelector('.exl-hl-banner-title')?.textContent?.trim();
        const brandLabelCount = banner.querySelectorAll('.exl-banner-brand .exl-banner-label').length;
        const actionsLabel = banner.querySelector('.exl-banner-section.exl-banner-actions > .exl-banner-label')?.textContent?.trim();
        const hasCensor = Boolean(banner.querySelector('.exl-hl-censor-btn'));
        const hasTheme = Boolean(banner.querySelector('.exl-hl-theme-btn'));
        const hasCaptureCaret = Boolean(banner.querySelector('.exl-hl-capture-caret-btn'));
        const legacyCollections = Array.from(banner.querySelectorAll('.exl-hl-btn')).filter((b) => b.textContent.includes('Collections')).length;
        const chipRadius = parseFloat(getComputedStyle(banner.querySelector('.exl-hl-color-chip')).borderRadius);
        return {
          logoLoaded: Boolean(logo && logo.complete && logo.naturalWidth > 0 && logo.src.includes('icons/icon-48.png')),
          title,
          brandLabelCount,
          actionsLabel,
          hasCensor,
          hasTheme,
          hasCaptureCaret,
          legacyCollections,
          chipRadius
        };
      });
      assert.ok(bannerAudit.logoLoaded, `Expected Pena logo loaded in Top Banner: ${JSON.stringify(bannerAudit)}`);
      assert.equal(bannerAudit.title, 'Pena', `Expected banner brand "Pena", got "${bannerAudit.title}"`);
      assert.equal(bannerAudit.brandLabelCount, 0, 'Brand section should not contain legacy "Tool" label');
      assert.equal(bannerAudit.actionsLabel, 'Tools', `Expected "Tools" label inside .exl-banner-actions, got "${bannerAudit.actionsLabel}"`);
      assert.ok(bannerAudit.hasCensor && bannerAudit.hasTheme && bannerAudit.hasCaptureCaret, `Missing revamped banner tools: ${JSON.stringify(bannerAudit)}`);
      assert.equal(bannerAudit.legacyCollections, 0, 'Legacy Collections button should be retired from banner');
      assert.ok(bannerAudit.chipRadius >= 9, `Expected circular swatch chips in banner, got borderRadius=${bannerAudit.chipRadius}`);

      // Verify 5-mode Capture dropdown
      await page.locator('#exl-hl-banner .exl-hl-capture-caret-btn').click();
      await page.waitForTimeout(120);
      const captureModes = await page.locator('.exl-hl-capture-dropdown .exl-hl-capture-option').evaluateAll((els) => els.map((e) => e.dataset.captureMode));
      assert.deepEqual(captureModes, ['region', 'visible', 'scrollable', 'full', 'force_full'], `Unexpected banner capture modes: ${JSON.stringify(captureModes)}`);
      await page.locator('#exl-hl-banner .exl-hl-capture-caret-btn').click();

      // Verify Theme cycler button cycles auto -> dark -> light -> auto
      const themeBtn = page.locator('#exl-hl-banner .exl-hl-theme-btn');
      assert.equal(await themeBtn.getAttribute('data-theme-mode'), 'auto');
      await themeBtn.click();
      await page.waitForTimeout(150);
      assert.equal(await themeBtn.getAttribute('data-theme-mode'), 'dark');
      await themeBtn.click();
      await page.waitForTimeout(150);
      assert.equal(await themeBtn.getAttribute('data-theme-mode'), 'light');
      await themeBtn.click();
      await page.waitForTimeout(150);
      assert.equal(await themeBtn.getAttribute('data-theme-mode'), 'auto');

      // 18C. Layers Integration: Dark-glass dropdown, create Layer 2, highlight, Side Panel layer badge/filter, auto-switch, delete orphan purge
      await page.locator('#exl-hl-banner .exl-hl-layer-btn').click();
      await page.waitForTimeout(150);
      const layerDdBg = await page.locator('.exl-hl-layer-dropdown').evaluate((el) => {
        const rgb = (getComputedStyle(el).backgroundColor.match(/\d+/g) || []).map(Number);
        return rgb;
      });
      assert.ok(layerDdBg[0] < 60 && layerDdBg[1] < 60 && layerDdBg[2] < 80, `Expected dark-glass layer dropdown, got rgb(${layerDdBg.join(',')})`);

      // Create "Review Layer" via non-blocking inline dark-glass composer inside banner dropdown
      await page.locator('.exl-hl-layer-dropdown .exl-hl-new-layer').click();
      const newLayerInput = page.locator('.exl-hl-layer-dropdown input[data-role="new-layer-input"]');
      await newLayerInput.waitFor({ state: 'visible', timeout: 3000 });
      await newLayerInput.fill('Review Layer');
      await newLayerInput.press('Enter');
      await page.waitForTimeout(250);

      // Switch to Review Layer
      const reviewLayerItem = page.locator('.exl-hl-layer-dropdown .exl-hl-layer-item', { hasText: 'Review Layer' });
      const reviewLayerId = await reviewLayerItem.getAttribute('data-layer-id');
      assert.ok(reviewLayerId && reviewLayerId !== 'default', `Expected created Review Layer ID, got "${reviewLayerId}"`);
      await reviewLayerItem.click();
      await page.waitForTimeout(250);
      assert.equal((await page.locator('#exl-hl-banner .exl-hl-layer-btn .exl-hl-btn-label').innerText()).trim(), 'Review Layer');

      // Create a highlight AND a censor in Review Layer using the revamped banner Highlight & Censor buttons
      await selectPhrase(page, '#p-highlight-3', 'Golf Hotel India');
      await page.locator('#exl-hl-banner .exl-hl-primary-btn').click();
      await page.waitForTimeout(250);
      await selectPhrase(page, '#p-highlight-3', 'verify persistence');
      await page.locator('#exl-hl-banner .exl-hl-censor-btn').click();
      await page.waitForTimeout(250);
      assert.ok((await page.locator('#p-highlight-3 .exl-hl-highlight.exl-hl-censor').count()) >= 1, 'Expected banner Censor button to create blur censor span');

      // Verify Side Panel Highlights displays Layer filter + Review Layer badge
      await sp18.locator('#tab-highlights').click();
      await sp18.locator('#highlights-scope').selectOption('all');
      await sp18.waitForTimeout(350);
      const layerFilterHidden = await sp18.locator('#highlights-layer-filter').evaluate((el) => el.classList.contains('hidden'));
      assert.equal(layerFilterHidden, false, 'Expected #highlights-layer-filter visible when >1 layer exists');
      await sp18.locator('#highlights-layer-filter').selectOption(reviewLayerId);
      await sp18.waitForTimeout(200);
      const badgeTexts = await sp18.locator('#highlights-list .hl-card .layer-badge').allInnerTexts();
      assert.ok(badgeTexts.some((t) => t.includes('Review Layer')), `Expected Review Layer badge in filtered highlights, got ${JSON.stringify(badgeTexts)}`);

      // Switch page back to Layer 1, then verify switchLayer auto-switches page to Review Layer and updates banner label
      await page.bringToFront();
      await page.locator('#exl-hl-banner .exl-hl-layer-btn').click();
      await page.waitForTimeout(150);
      await page.locator('.exl-hl-layer-dropdown .exl-hl-layer-item', { hasText: 'Layer 1' }).click();
      await page.waitForTimeout(250);
      assert.equal((await page.locator('#exl-hl-banner .exl-hl-layer-btn .exl-hl-btn-label').innerText()).trim(), 'Layer 1');

      await sp18.evaluate(async (targetLayerId) => {
        const tabs = await chrome.tabs.query({});
        const t = tabs.find((x) => x.url && x.url.includes('test-page.html'));
        if (t?.id) await chrome.tabs.sendMessage(t.id, { action: 'switchLayer', layerId: targetLayerId });
      }, reviewLayerId);
      await page.waitForTimeout(300);
      assert.equal((await page.locator('#exl-hl-banner .exl-hl-layer-btn .exl-hl-btn-label').innerText()).trim(), 'Review Layer', 'Expected cross-layer message to auto-switch banner to Review Layer');

      // Delete Review Layer via right-click context menu (non-blocking Undo toast, zero confirm() dialog) and verify orphan purge
      await page.locator('#exl-hl-banner .exl-hl-layer-btn').click();
      await page.waitForTimeout(150);
      await page.locator(`.exl-hl-layer-dropdown .exl-hl-layer-item[data-layer-id="${reviewLayerId}"]`).click({ button: 'right' });
      await page.waitForTimeout(120);
      await page.locator('.exl-hl-layer-context .exl-hl-layer-delete').click();
      await page.waitForSelector('#pena-layer-deleted-toast', { state: 'visible', timeout: 3000 });
      await page.waitForTimeout(250);

      const remainingOrphans = await sw.evaluate(async (lid) => {
        const all = await chrome.storage.local.get(null);
        return Object.keys(all).filter((k) => (
          k.startsWith(`exl_highlights_v1_${lid}_`) ||
          k.startsWith(`exl_highlights_v2_${lid}_`) ||
          k.startsWith(`exl_notes_v2_${lid}_`)
        ));
      }, reviewLayerId);
      assert.equal(remainingOrphans.length, 0, `Expected deleted layer highlights/notes to be purged, found orphans: ${JSON.stringify(remainingOrphans)}`);
      assert.equal((await page.locator('#exl-hl-banner .exl-hl-layer-btn .exl-hl-btn-label').innerText()).trim(), 'Layer 1');
      await sp18.close();

      // 18D. CSP-Clean Interactive Walkthrough (walkthrough.html)
      const wtPage = await context.newPage();
      const wtErrors = [];
      wtPage.on('pageerror', (e) => wtErrors.push(e.message));
      wtPage.on('console', (m) => { if (m.type() === 'error') wtErrors.push(m.text()); });
      await wtPage.goto(`chrome-extension://${extId}/walkthrough.html`, { waitUntil: 'domcontentloaded' });
      await wtPage.waitForTimeout(300);

      assert.equal(wtErrors.length, 0, `walkthrough.html threw errors: ${wtErrors.join('; ')}`);
      assert.equal(await wtPage.locator('.station').count(), 8, 'Expected 8 stations on walkthrough.html');
      const ctxText = await wtPage.locator('#wt-context-banner').innerText();
      assert.ok(ctxText.includes('Extension Page Mode'), `Expected protocol-aware notice on chrome-extension:// walkthrough, got "${ctxText}"`);

      await wtPage.locator('#s1-1').check();
      await wtPage.waitForTimeout(100);
      const progAfter = await wtPage.locator('#progress-text').innerText();
      assert.ok(progAfter.startsWith('1 / '), `Expected progress text to start with "1 / ", got "${progAfter}"`);

      await wtPage.locator('#btn-theme').click();
      assert.equal(await wtPage.evaluate(() => document.documentElement.getAttribute('data-theme')), 'light', 'Expected walkthrough theme toggle to switch to light');
      await wtPage.close();

      record('18. Side Panel Header Settings, Redesigned Pena Top Banner, Layers Integration & Walkthrough', true);
    } catch (err) {
      record('18. Side Panel Header Settings, Redesigned Pena Top Banner, Layers Integration & Walkthrough', false, err.message);
    }

    // 19. World Clock Format Dropdown/Preview/12h-24h, Draggable Reorder, Hover (+) Inserter & Floating Corner UX
    try {
      // 19A. World Clock timing format UI, token formatters, live preview & 12h/24h toggle
      const pop19 = await context.newPage();
      const pop19Errors = [];
      pop19.on('pageerror', (e) => pop19Errors.push(e.message));
      pop19.on('console', (m) => { if (m.type() === 'error') pop19Errors.push(m.text()); });

      await pop19.goto(`chrome-extension://${extId}/popup.html?tab=clock`, { waitUntil: 'networkidle' });
      await pop19.waitForSelector('#popup-worldclock-root .wc-copy-bar', { state: 'visible', timeout: 5000 });

      const selectAudit = await pop19.evaluate(() => {
        const bar = document.querySelector('#popup-worldclock-root .wc-copy-bar');
        const sel = bar.querySelector('select[data-slot="select-trigger"]');
        const optionsInside = sel ? sel.querySelectorAll('option').length : 0;
        const allOptions = bar.querySelectorAll('option').length;
        return { hasSelect: Boolean(sel), optionsInside, orphanOptions: allOptions - optionsInside };
      });
      assert.ok(selectAudit.hasSelect && selectAudit.optionsInside >= 6, `Expected native <select> with >=6 options: ${JSON.stringify(selectAudit)}`);
      assert.equal(selectAudit.orphanOptions, 0, `Expected 0 orphan <option> nodes outside <select>, found ${selectAudit.orphanOptions}`);

      const fmtSelect = pop19.locator('#popup-worldclock-root .wc-copy-bar select[data-slot="select-trigger"]');
      const previewEl = pop19.locator('[data-testid="wc-format-preview"]');

      await fmtSelect.selectOption('iso');
      await pop19.waitForTimeout(100);
      const isoPreview = (await previewEl.innerText()).trim();
      assert.match(isoPreview, /^([^:\n]+: \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}([+-]\d{2}:\d{2}|Z)(\n|$)){3,}$/, `Invalid ISO preview: "${isoPreview}"`);

      await fmtSelect.selectOption('strict_date_time');
      await pop19.waitForTimeout(100);
      const strictPreview = (await previewEl.innerText()).trim();
      assert.match(strictPreview, /^([^:\n]+: \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}[+-]\d{4}(\n|$)){3,}$/, `Invalid Strict DateTime preview: "${strictPreview}"`);

      await fmtSelect.selectOption('list');
      await pop19.waitForTimeout(100);
      const listPreview = (await previewEl.innerText()).trim();
      assert.ok(!listPreview.includes('KUA') && !listPreview.includes('NEW'), `List format should use real TZ abbr, got "${listPreview}"`);
      assert.match(listPreview, /^([^:\n]+: \w{3} \d{1,2} \w{3}, .+ \(.*UTC[+-]\d{1,2}(:\d{2})?\)(\n|$)){3,}$/, `List format should give each city a date and offset, got "${listPreview}"`);

      // Test 12h / 24h toggle
      await pop19.locator('#popup-wc-clock-format [data-hour-mode="12h"]').click();
      await pop19.waitForTimeout(120);
      const time12h = (await pop19.locator('.wc-city-card .time-display').first().innerText()).trim();
      assert.match(time12h, /(AM|PM)$/, `Expected 12h time display with AM/PM, got "${time12h}"`);

      await pop19.locator('#popup-wc-clock-format [data-hour-mode="24h"]').click();
      await pop19.waitForTimeout(120);
      const time24h = (await pop19.locator('.wc-city-card .time-display').first().innerText()).trim();
      assert.match(time24h, /^\d{2}:\d{2}$/, `Expected 24h time display HH:mm, got "${time24h}"`);

      // 19B. Drag-to-reorder in Converter, synced to Meeting Timeline + Hover (+) Add Timezone + Row Remove
      const orderBefore = await pop19.locator('.wc-city-card').evaluateAll((els) => els.map((e) => e.dataset.tz));
      assert.ok(orderBefore.length >= 3, `Expected >=3 timezones in Converter, got ${orderBefore.length}`);
      await pop19.locator('.wc-city-card').nth(0).dragTo(pop19.locator('.wc-city-card').nth(2));
      await pop19.waitForTimeout(200);
      const orderAfterDrag = await pop19.locator('.wc-city-card').evaluateAll((els) => els.map((e) => e.dataset.tz));
      assert.equal(orderAfterDrag[2], orderBefore[0], `Expected row 0 (${orderBefore[0]}) dragged to index 2, got ${JSON.stringify(orderAfterDrag)}`);

      // Switch to Meeting Timeline and verify synced order + synced format dropdown + preview
      await pop19.locator('.wc-subtab-btn', { hasText: 'Meeting' }).click();
      await pop19.waitForTimeout(200);
      const meetingOrder = await pop19.locator('.wc-meeting-card').evaluateAll((els) => els.map((e) => e.dataset.meetingTz));
      assert.deepEqual(meetingOrder, orderAfterDrag, 'Expected Meeting Timeline order to match dragged Converter order');
      assert.ok((await pop19.locator('[data-testid="wc-meeting-format-preview"]').innerText()).trim().length > 0, 'Expected live Meeting format preview');

      // Hover between index 0 and 1, open inline (+) Add Timezone picker, insert Europe/Berlin at exact index 1
      const slot1 = pop19.locator('.wc-meeting-list .wc-insert-slot[data-insert-index="1"]');
      await slot1.hover();
      await pop19.waitForTimeout(150);
      const triggerOpacity = await slot1.locator('.wc-insert-trigger').evaluate((el) => parseFloat(getComputedStyle(el).opacity));
      assert.ok(triggerOpacity >= 0.8, `Expected (+) Add timezone button to fade in on hover, got opacity=${triggerOpacity}`);

      await slot1.locator('.wc-insert-trigger').click();
      await pop19.waitForTimeout(120);
      await slot1.locator('.wc-insert-search').fill('Berlin');
      await pop19.waitForTimeout(150);
      await slot1.locator('[data-insert-tz="Europe/Berlin"]').click();
      await pop19.waitForTimeout(200);

      const orderAfterInsert = await pop19.locator('.wc-meeting-card').evaluateAll((els) => els.map((e) => e.dataset.meetingTz));
      assert.equal(orderAfterInsert[1], 'Europe/Berlin', `Expected Europe/Berlin inserted at index 1, got ${JSON.stringify(orderAfterInsert)}`);

      // Drag Europe/Berlin from index 1 up to index 0 in Meeting Timeline
      await pop19.locator('.wc-meeting-card').nth(1).dragTo(pop19.locator('.wc-meeting-card').nth(0), {
        sourcePosition: { x: 16, y: 14 },
        targetPosition: { x: 16, y: 14 }
      });
      await pop19.waitForTimeout(200);
      const orderAfterMeetingDrag = await pop19.locator('.wc-meeting-card').evaluateAll((els) => els.map((e) => e.dataset.meetingTz));
      assert.equal(orderAfterMeetingDrag[0], 'Europe/Berlin', `Expected Europe/Berlin dragged to index 0 in Meeting Timeline, got ${JSON.stringify(orderAfterMeetingDrag)}`);

      // Remove Europe/Berlin right from the Meeting Timeline row
      await pop19.locator('.wc-meeting-card[data-meeting-tz="Europe/Berlin"] [data-act="remove-tz"]').click();
      await pop19.waitForTimeout(200);
      const orderAfterRemove = await pop19.locator('.wc-meeting-card').evaluateAll((els) => els.map((e) => e.dataset.meetingTz));
      assert.equal(orderAfterRemove.includes('Europe/Berlin'), false, 'Expected Europe/Berlin removed from Meeting Timeline');
      assert.equal(pop19Errors.length, 0, `World Clock threw errors: ${pop19Errors.join('; ')}`);
      await pop19.close();

      // 19C. Floating Corner idle semi-transparency & .fc-footer-utils Switch Side + Hide Here (per-site with Undo)
      await page.bringToFront();
      await sw.evaluate(async () => {
        await chrome.storage.sync.set({
          floatingButtonConfig: {
            enabled: true,
            style: 'morph-card',
            feel: 'spring',
            corner: 'bottom-right',
            triggerMode: 'click',
            hideOnScroll: false,
            disabledDomains: [],
            siteCorners: {},
            updatedAt: Date.now()
          }
        });
      });
      // Hide banner so Floating Corner mounts cleanly
      const closeBanner19 = page.locator('#exl-hl-banner .exl-hl-banner-close-btn');
      if (await closeBanner19.isVisible().catch(() => false)) {
        await closeBanner19.click();
        await page.waitForTimeout(300);
        const modalSession = page.locator('.exl-hl-dismissal-option[data-choice="session"]');
        if (await modalSession.isVisible().catch(() => false)) {
          await modalSession.click();
        }
      }
      await page.waitForSelector('#pena-floating-corner-host .fc-trigger', { state: 'visible', timeout: 5000 });

      // Move pointer away -> idle semi-transparent (~0.38) & animated Pena icon gradient
      await page.mouse.move(10, 10);
      await page.waitForTimeout(300);
      const triggerStyle = await page.locator('#pena-floating-corner-host .fc-trigger').evaluate((el) => {
        const s = getComputedStyle(el);
        return {
          opacity: parseFloat(s.opacity),
          bgImage: s.backgroundImage,
          animName: s.animationName
        };
      });
      assert.ok(triggerStyle.opacity >= 0.28 && triggerStyle.opacity <= 0.48, `Expected idle semi-transparent trigger (~0.38), got opacity=${triggerStyle.opacity}`);
      assert.ok(triggerStyle.bgImage.includes('linear-gradient') && triggerStyle.animName === 'fc-pena-gradient-flow', `Expected animated Pena gradient on .fc-trigger, got ${JSON.stringify(triggerStyle)}`);

      // Hover trigger -> full opacity (1.0)
      await page.locator('#pena-floating-corner-host .fc-trigger').hover();
      await page.waitForTimeout(260);
      const hoverOpacity = await page.locator('#pena-floating-corner-host .fc-trigger').evaluate((el) => parseFloat(getComputedStyle(el).opacity));
      assert.ok(hoverOpacity >= 0.95, `Expected full opacity on hover (>=0.95), got opacity=${hoverOpacity}`);

      // Open menu -> verify all 4 utilities in .fc-footer-utils
      await page.locator('#pena-floating-corner-host [data-action="toggle"]').click();
      await page.waitForTimeout(200);
      const utilIds = await page.locator('#pena-floating-corner-host .fc-footer-utils [data-util-id]').evaluateAll((els) => els.map((e) => e.dataset.utilId));
      assert.deepEqual(utilIds, ['pin-banner', 'toggle-site-hl', 'switch-side', 'disable-fab-site'], `Unexpected .fc-footer-utils buttons: ${JSON.stringify(utilIds)}`);

      // Switch Side -> bottom-left (per-site persisted)
      await page.locator('#pena-floating-corner-host [data-util-id="switch-side"]').click();
      await page.waitForTimeout(250);
      const isLeftNow = await page.locator('#pena-floating-corner-host .fc-root').evaluate((el) => el.classList.contains('corner-left'));
      assert.ok(isLeftNow, 'Expected Floating Corner to switch to corner-left');
      const siteCornerSaved = await sw.evaluate(async (h) => {
        const res = await chrome.storage.sync.get(['floatingButtonConfig']);
        return res.floatingButtonConfig?.siteCorners?.[h] || null;
      }, testHost);
      assert.equal(siteCornerSaved, 'bottom-left', `Expected per-site corner "bottom-left" persisted for ${testHost}, got ${siteCornerSaved}`);

      // Hide Here -> unmounts floating button, persists disabledDomains, shows Undo toast -> Undo restores it
      await page.locator('#pena-floating-corner-host [data-action="toggle"]').click();
      await page.waitForTimeout(200);
      await page.locator('#pena-floating-corner-host [data-util-id="disable-fab-site"]').click();
      await page.waitForTimeout(250);
      assert.equal(await page.locator('#pena-floating-corner-host').count(), 0, 'Expected floating corner host hidden after Hide Here');
      await page.waitForSelector('#pena-fab-disabled-toast [data-action="undo-hide-fab"]', { state: 'visible', timeout: 3000 });
      await page.locator('#pena-fab-disabled-toast [data-action="undo-hide-fab"]').click();
      await page.waitForTimeout(300);
      assert.equal(await page.locator('#pena-floating-corner-host .fc-trigger').count(), 1, 'Expected Undo toast to restore floating corner button');

      record('19. World Clock format/preview/12h-24h, drag reorder, hover (+) inserter & Floating Corner idle/side/hide UX', true);
    } catch (err) {
      record('19. World Clock format/preview/12h-24h, drag reorder, hover (+) inserter & Floating Corner idle/side/hide UX', false, err.message);
    }

    // 20. Sticky Notes Idle Translucency, Fading Options Dock, Collapsed Hover-Peek, Expanded-Only Toolbar & CWS v1.0.0 Audit
    try {
      await page.bringToFront();
      await ensureBannerVisible(page, sw);

      // Create a fresh sticky note via Top Banner
      await page.locator('#exl-hl-banner .exl-hl-btn', { hasText: 'Add Note' }).click();
      await page.waitForSelector('.exl-hl-note .exl-hl-note-content', { state: 'visible', timeout: 5000 });
      const note20 = page.locator('.exl-hl-note').last();
      const editor20 = note20.locator('.exl-hl-note-editor');
      await editor20.click();
      await editor20.type('Peek line one for hover-fit-content check');
      await page.keyboard.press('Enter');
      await editor20.type('Peek line two validating expanded body height');
      await page.keyboard.press('Enter');
      await editor20.type('Peek line three confirming clean auto-collapse');
      await page.waitForTimeout(200);

      // Move pointer away and blur -> Expanded IDLE state
      await page.evaluate(() => {
        if (document.activeElement && typeof document.activeElement.blur === 'function') {
          document.activeElement.blur();
        }
      });
      await page.mouse.move(10, 10);
      await page.waitForTimeout(320);

      const expandedIdle = await note20.evaluate((el) => {
        const opts = el.querySelector('.exl-hl-note-options');
        const row = el.querySelector('.exl-hl-note-options-row');
        const tb = el.querySelector('.exl-hl-note-toolbar');
        return {
          noteOpacity: parseFloat(getComputedStyle(el).opacity),
          optsOpacity: parseFloat(getComputedStyle(opts).opacity),
          optsPointer: getComputedStyle(opts).pointerEvents,
          rowOpacity: parseFloat(getComputedStyle(row).opacity),
          tbDisplay: getComputedStyle(tb).display
        };
      });
      assert.ok(expandedIdle.noteOpacity >= 0.32 && expandedIdle.noteOpacity <= 0.52, `Expected expanded idle sticky note opacity ~0.42, got ${JSON.stringify(expandedIdle)}`);
      assert.ok(expandedIdle.optsOpacity <= 0.05 && expandedIdle.optsPointer === 'none', `Expected options dock faded & pointer-events none when idle, got ${JSON.stringify(expandedIdle)}`);
      assert.ok(expandedIdle.rowOpacity <= 0.05, `Expected options-row faded when idle, got ${JSON.stringify(expandedIdle)}`);
      assert.equal(expandedIdle.tbDisplay, 'none', `Expected formatting toolbar hidden when idle, got ${JSON.stringify(expandedIdle)}`);

      // Hover content card -> Expanded HOVERED state (full opacity + options row + formatting toolbar)
      await note20.locator('.exl-hl-note-content').hover();
      await page.waitForTimeout(260);
      const expandedHovered = await note20.evaluate((el) => {
        const opts = el.querySelector('.exl-hl-note-options');
        const row = el.querySelector('.exl-hl-note-options-row');
        const tb = el.querySelector('.exl-hl-note-toolbar');
        return {
          noteOpacity: parseFloat(getComputedStyle(el).opacity),
          optsOpacity: parseFloat(getComputedStyle(opts).opacity),
          optsPointer: getComputedStyle(opts).pointerEvents,
          rowOpacity: parseFloat(getComputedStyle(row).opacity),
          tbDisplay: getComputedStyle(tb).display
        };
      });
      assert.ok(expandedHovered.noteOpacity >= 0.95, `Expected full opacity on expanded hover, got ${JSON.stringify(expandedHovered)}`);
      assert.ok(expandedHovered.optsOpacity >= 0.95 && expandedHovered.optsPointer === 'auto', `Expected options dock visible on expanded hover, got ${JSON.stringify(expandedHovered)}`);
      assert.ok(expandedHovered.rowOpacity >= 0.95, `Expected options-row visible on expanded hover, got ${JSON.stringify(expandedHovered)}`);
      assert.equal(expandedHovered.tbDisplay, 'flex', `Expected formatting toolbar visible when expanded & hovered, got ${JSON.stringify(expandedHovered)}`);

      // Collapse sticky note & move pointer away -> Collapsed IDLE state
      await note20.locator('.exl-hl-note-collapse-btn').click();
      await page.mouse.move(10, 10);
      await page.waitForTimeout(320);
      const collapsedIdle = await note20.evaluate((el) => {
        const opts = el.querySelector('.exl-hl-note-options');
        const row = el.querySelector('.exl-hl-note-options-row');
        const tb = el.querySelector('.exl-hl-note-toolbar');
        const body = el.querySelector('.exl-hl-note-body');
        const card = el.querySelector('.exl-hl-note-content');
        return {
          isCollapsed: el.classList.contains('exl-hl-note-collapsed'),
          noteOpacity: parseFloat(getComputedStyle(el).opacity),
          optsOpacity: parseFloat(getComputedStyle(opts).opacity),
          rowOpacity: parseFloat(getComputedStyle(row).opacity),
          bodyDisplay: getComputedStyle(body).display,
          tbDisplay: getComputedStyle(tb).display,
          cardHeight: card.getBoundingClientRect().height
        };
      });
      assert.equal(collapsedIdle.isCollapsed, true, 'Expected .exl-hl-note-collapsed class after clicking collapse');
      assert.ok(collapsedIdle.noteOpacity >= 0.32 && collapsedIdle.noteOpacity <= 0.52, `Expected collapsed idle opacity ~0.42, got ${JSON.stringify(collapsedIdle)}`);
      assert.ok(collapsedIdle.optsOpacity <= 0.05 && collapsedIdle.rowOpacity <= 0.05, `Expected collapsed idle options row faded, got ${JSON.stringify(collapsedIdle)}`);
      assert.equal(collapsedIdle.bodyDisplay, 'none', `Expected collapsed idle body hidden, got ${JSON.stringify(collapsedIdle)}`);
      assert.equal(collapsedIdle.tbDisplay, 'none', `Expected collapsed idle toolbar hidden, got ${JSON.stringify(collapsedIdle)}`);

      // Hover collapsed sticky note -> Collapsed HOVER-PEEK (fit-content body + options row, NO toolbar, still collapsed)
      await note20.locator('.exl-hl-note-content').hover();
      await page.waitForTimeout(260);
      const collapsedHovered = await note20.evaluate((el) => {
        const row = el.querySelector('.exl-hl-note-options-row');
        const tb = el.querySelector('.exl-hl-note-toolbar');
        const body = el.querySelector('.exl-hl-note-body');
        const card = el.querySelector('.exl-hl-note-content');
        return {
          isCollapsed: el.classList.contains('exl-hl-note-collapsed'),
          noteOpacity: parseFloat(getComputedStyle(el).opacity),
          rowOpacity: parseFloat(getComputedStyle(row).opacity),
          bodyDisplay: getComputedStyle(body).display,
          tbDisplay: getComputedStyle(tb).display,
          cardHeight: card.getBoundingClientRect().height
        };
      });
      assert.equal(collapsedHovered.isCollapsed, true, 'Hover-peek should not permanently remove .exl-hl-note-collapsed');
      assert.ok(collapsedHovered.noteOpacity >= 0.95, `Expected full opacity on collapsed hover-peek, got ${JSON.stringify(collapsedHovered)}`);
      assert.ok(collapsedHovered.rowOpacity >= 0.95, `Expected options-row visible on collapsed hover-peek, got ${JSON.stringify(collapsedHovered)}`);
      assert.equal(collapsedHovered.bodyDisplay, 'flex', `Expected body to peek open on collapsed hover, got ${JSON.stringify(collapsedHovered)}`);
      assert.ok(
        collapsedHovered.cardHeight > collapsedIdle.cardHeight + 25,
        `Expected collapsed hover-peek height (${collapsedHovered.cardHeight}px) to expand to fit content beyond collapsed height (${collapsedIdle.cardHeight}px)`
      );
      assert.equal(collapsedHovered.tbDisplay, 'none', `Formatting toolbar must stay hidden in collapsed hover-peek, got ${JSON.stringify(collapsedHovered)}`);

      // Move pointer away again -> collapses back cleanly
      await page.mouse.move(10, 10);
      await page.waitForTimeout(260);
      const bodyAfterUnhover = await note20.locator('.exl-hl-note-body').evaluate((el) => getComputedStyle(el).display);
      assert.equal(bodyAfterUnhover, 'none', 'Expected collapsed sticky note body to hide again after unhover');

      // Clean up test sticky note
      await note20.locator('.exl-hl-note-content').hover();
      await page.waitForTimeout(180);
      page.once('dialog', (d) => d.accept());
      await note20.locator('.exl-hl-note-delete').click();
      await page.waitForTimeout(200);

      // 20B. Chrome Web Store v1.2.0 release package, popup logo/version & store-assets verification
      const manifestData = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'manifest.json'), 'utf8'));
      assert.equal(manifestData.version, '1.2.0', `Expected manifest version 1.2.0, got ${manifestData.version}`);
      assert.equal('update_url' in manifestData, false, 'manifest.json must not include update_url for Chrome Web Store');
      const warResources = (manifestData.web_accessible_resources || []).flatMap((r) => r.resources || []);
      assert.equal(warResources.includes('img/*'), false, 'web_accessible_resources should not include unused img/*');
      assert.equal(warResources.includes('modules/*.js'), false, 'web_accessible_resources should not include unused modules/*.js');

      const popAuditPage = await context.newPage();
      await popAuditPage.goto(`chrome-extension://${extId}/popup.html`, { waitUntil: 'domcontentloaded' });
      await popAuditPage.waitForTimeout(300);
      const popBrand = await popAuditPage.evaluate(() => {
        const img = document.querySelector('.header h1 img.popup-logo-img');
        const ver = document.getElementById('versionValue');
        return {
          hasImg: !!img,
          src: img ? img.getAttribute('src') : '',
          loaded: !!(img && img.complete && img.naturalWidth > 0),
          versionText: ver ? ver.textContent.trim() : ''
        };
      });
      assert.ok(popBrand.hasImg && popBrand.src === 'icons/icon-48.png' && popBrand.loaded, `Expected loaded icons/icon-48.png logo in popup.html header, got ${JSON.stringify(popBrand)}`);
      assert.equal(popBrand.versionText, `v${manifestData.version}`, `Expected popup.html version badge v${manifestData.version}, got ${popBrand.versionText}`);
      await popAuditPage.close();

      const zipPath = path.join(ROOT_DIR, 'dist', `pena-v${manifestData.version}.zip`);
      assert.ok(fs.existsSync(zipPath), `Expected packaged CWS zip at ${zipPath}`);
      const zipStat = fs.statSync(zipPath);
      assert.ok(zipStat.size > 100 * 1024, `Expected pena-v${manifestData.version}.zip > 100KB, got ${zipStat.size} bytes`);

      const expectedAssets = [
        ['screenshot-1-banner-highlights-sticky.png', 1280, 800],
        ['screenshot-2-sidepanel-workspace.png', 1280, 800],
        ['screenshot-3-screenshot-studio.png', 1280, 800],
        ['screenshot-4-worldclock-planner.png', 1280, 800],
        ['screenshot-5-style-studio-walkthrough.png', 1280, 800],
        ['promo-small-440x280.png', 440, 280],
        ['promo-marquee-1400x560.png', 1400, 560]
      ];
      for (const [fname, expW, expH] of expectedAssets) {
        const assetPath = path.join(ROOT_DIR, 'store-assets', fname);
        assert.ok(fs.existsSync(assetPath), `Missing CWS asset ${fname}`);
        const buf = fs.readFileSync(assetPath);
        assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${fname} is not a valid PNG`);
        const w = buf.readUInt32BE(16);
        const h = buf.readUInt32BE(20);
        assert.equal(w, expW, `${fname} width mismatch: expected ${expW}, got ${w}`);
        assert.equal(h, expH, `${fname} height mismatch: expected ${expH}, got ${h}`);
      }

      record('20. Sticky Notes translucency/fade/hover-peek/expanded-only toolbar & CWS v1.1.0 package audit', true);
    } catch (err) {
      record('20. Sticky Notes translucency/fade/hover-peek/expanded-only toolbar & CWS v1.1.0 package audit', false, err.message);
    }

    // 21. Backlog Suite: Full-Workspace JSON Export/Import, Hardened Bookmarks Parity & Upgraded Dark-Glass Studio + Redact
    try {
      // 21A. Full-Workspace Export (never empty {}) & Round-Trip Restore
      await sw.evaluate(async (url) => {
        await chrome.storage.local.set({
          notes_map: {
            [url]: [{ id: 'note_exp_21', title: 'Export Verify Note', content: 'Round-trip content 21', createdAt: Date.now(), updatedAt: Date.now() }]
          },
          [`exl_highlights_v2_default_${url}`]: {
            hl_exp_21: { id: 'hl_exp_21', text: 'Exported highlight 21', note: 'HL note 21', colorId: 4, pageUrl: url, layerId: 'default', timestamp: Date.now() }
          }
        });
      }, testUrl);

      const sp21 = await context.newPage();
      await sp21.goto(`chrome-extension://${extId}/sidepanel.html`, { waitUntil: 'domcontentloaded' });
      await sp21.waitForTimeout(300);

      const exportedPayload = await sp21.evaluate(async () => ExportImport.buildWorkspaceExport());
      assert.equal(exportedPayload.schema, 'pena-workspace-v2', `Unexpected export schema: ${exportedPayload.schema}`);
      assert.ok(Object.keys(exportedPayload).length >= 6, 'Export JSON must not be an empty object');
      assert.ok(exportedPayload.summary.notes >= 1, `Expected >=1 note in export summary, got ${JSON.stringify(exportedPayload.summary)}`);
      assert.ok(exportedPayload.summary.highlights >= 1, `Expected >=1 highlight in export summary, got ${JSON.stringify(exportedPayload.summary)}`);
      assert.ok(Object.keys(exportedPayload.storageLocal || {}).length >= 2, 'Expected non-empty storageLocal snapshot in export');

      // Verify Popup also loads full ExportImport (not empty LocalDb-only export)
      const pop21 = await context.newPage();
      await pop21.goto(`chrome-extension://${extId}/popup.html`, { waitUntil: 'domcontentloaded' });
      const popExportSummary = await pop21.evaluate(async () => (await ExportImport.buildWorkspaceExport()).summary);
      assert.ok(popExportSummary.notes >= 1 && popExportSummary.highlights >= 1, `Expected Popup ExportImport to capture full workspace, got ${JSON.stringify(popExportSummary)}`);
      await pop21.close();

      // Clear seeded records & verify JSON round-trip import restores both Note and Highlight
      await sw.evaluate(async (url) => {
        await chrome.storage.local.remove(['notes_map', `exl_highlights_v2_default_${url}`]);
      }, testUrl);
      const importRes = await sp21.evaluate(async (payload) => ExportImport.importJSONPayload(payload), exportedPayload);
      assert.equal(importRes.success, true, 'Expected importJSONPayload to succeed');

      const restoredCheck = await sw.evaluate(async (url) => {
        const all = await chrome.storage.local.get(['notes_map', `exl_highlights_v2_default_${url}`]);
        const notes = all.notes_map?.[url] || [];
        const hls = all[`exl_highlights_v2_default_${url}`] || {};
        return {
          hasNote: notes.some((n) => n.id === 'note_exp_21'),
          hasHl: Boolean(hls.hl_exp_21 && hls.hl_exp_21.note === 'HL note 21')
        };
      }, testUrl);
      assert.ok(restoredCheck.hasNote && restoredCheck.hasHl, `Round-trip JSON import did not restore data: ${JSON.stringify(restoredCheck)}`);

      // 21B. Hardened Bookmarks: Auto default collection (zero dead-end alert), canonical v1 persistence, inline edit & orphan-free delete
      await sw.evaluate(async () => {
        await chrome.storage.local.remove(['exl_bookmarks', 'exl_bookmarks_v1', 'exl_bookmark_collections', 'exl_bookmark_collections_v1']);
      });
      await page.bringToFront();
      await page.reload({ waitUntil: 'domcontentloaded' });
      await ensureBannerVisible(page, sw);

      let unexpectedAlert = false;
      const alertTrap = (d) => { unexpectedAlert = true; d.dismiss().catch(() => {}); };
      page.on('dialog', alertTrap);
      await page.locator('#exl-hl-banner .exl-hl-btn', { hasText: 'Bookmark' }).click();
      await page.waitForSelector('.exl-hl-modal', { state: 'visible', timeout: 5000 });
      page.off('dialog', alertTrap);
      assert.equal(unexpectedAlert, false, 'Clicking Bookmark with 0 collections should auto-create General instead of alerting');

      const bmTitleInput = page.locator('.exl-hl-modal .exl-hl-input').first();
      await bmTitleInput.fill('Backlog Audit Bookmark');
      await page.locator('.exl-hl-modal .exl-hl-textarea-input').fill('Verified canonical v1 persistence');
      await page.locator('.exl-hl-modal-footer button', { hasText: 'Save Bookmark' }).click();
      await page.waitForSelector('.exl-hl-modal', { state: 'detached', timeout: 5000 });

      // Verify Side Panel Bookmarks tab quickbar, scope/collection filters, badge, description, inline edit & orphan-free delete
      await sp21.bringToFront();
      await sp21.locator('#tab-bookmarks').click();
      await sp21.waitForTimeout(350);
      assert.equal(await sp21.locator('#btn-sp-add-bookmark').count(), 1, 'Expected + Bookmark Page button in Side Panel Bookmarks');
      assert.equal(await sp21.locator('#btn-sp-new-collection').count(), 1, 'Expected + Collection button in Side Panel Bookmarks');
      assert.equal(await sp21.locator('#bookmarks-scope').count(), 1, 'Expected scope filter in Side Panel Bookmarks');
      assert.equal(await sp21.locator('#bookmarks-collection-filter').count(), 1, 'Expected collection filter in Side Panel Bookmarks');

      const bmCard = sp21.locator('#bookmarks-list .bm-card', { hasText: 'Backlog Audit Bookmark' }).first();
      assert.equal(await bmCard.count(), 1, 'Expected created bookmark in Side Panel');
      assert.ok((await bmCard.innerText()).includes('General'), 'Expected auto-created General collection badge on bookmark');
      assert.ok((await bmCard.innerText()).includes('Verified canonical v1 persistence'), 'Expected bookmark description rendered');

      await bmCard.locator('.btn-bm-edit').click();
      await bmCard.locator('.bm-edit-title').fill('Backlog Audit Bookmark Edited');
      await bmCard.locator('.bm-edit-save').click();
      await sp21.waitForTimeout(300);

      const editedCard = sp21.locator('#bookmarks-list .bm-card', { hasText: 'Backlog Audit Bookmark Edited' }).first();
      assert.equal(await editedCard.count(), 1, 'Expected inline-edited bookmark title rendered');

      const bmIdToDelete = await editedCard.getAttribute('data-bookmark-id');
      sp21.once('dialog', (d) => d.accept());
      await editedCard.locator('.btn-bm-del').click();
      await sp21.waitForTimeout(300);

      const bmOrphanCheck = await sw.evaluate(async (id) => {
        const res = await chrome.storage.local.get(['exl_bookmarks_v1', 'exl_bookmark_collections_v1']);
        const bms = res.exl_bookmarks_v1 || {};
        const cols = Object.values(res.exl_bookmark_collections_v1 || {});
        const stillInCols = cols.some((c) => Array.isArray(c.bookmarkIds) && c.bookmarkIds.includes(id));
        return { stillInBms: Boolean(bms[id]), stillInCols };
      }, bmIdToDelete);
      assert.equal(bmOrphanCheck.stillInBms, false, 'Deleted bookmark should be removed from exl_bookmarks_v1');
      assert.equal(bmOrphanCheck.stillInCols, false, 'Deleted bookmark ID should be pruned from collection bookmarkIds');
      await sp21.close();

      // 21C. Upgraded Dark-Glass Screenshot Editing Studio (Extension Tab), Interactive Sliders, Readouts & Pixelate/Blur/Solid x Rect/Ruler/Handsfree Redact
      await page.bringToFront();
      const studio21Promise = context.waitForEvent('page', {
        predicate: (p) => p.url().includes('screenshot-studio.html'),
        timeout: 12000
      });
      await sw.evaluate(async (targetUrl) => {
        const tabs = await chrome.tabs.query({});
        const t = tabs.find((x) => x.url === targetUrl);
        if (t?.id) await chrome.tabs.sendMessage(t.id, { action: 'startScreenshotCapture', mode: 'visible' });
      }, page.url());
      const studio21 = await studio21Promise;
      await studio21.waitForSelector('#exl-studio-toolbar', { state: 'visible', timeout: 10000 });
      await studio21.waitForSelector('#exl-annotation-canvas', { state: 'visible', timeout: 10000 });
      await studio21.waitForTimeout(250);

      const studioThemeAudit = await studio21.evaluate(() => {
        const tb = document.getElementById('exl-studio-toolbar');
        const rgb = (getComputedStyle(tb).backgroundColor.match(/\d+/g) || []).map(Number);
        const swatches = tb.querySelectorAll('.exl-studio-swatch').length;
        return { rgb, swatches };
      });
      assert.ok(studioThemeAudit.rgb[0] < 60 && studioThemeAudit.rgb[1] < 60 && studioThemeAudit.rgb[2] < 80, `Expected dark-glass Studio toolbar, got rgb(${studioThemeAudit.rgb.join(',')})`);
      assert.equal(studioThemeAudit.swatches, 6, `Expected 6 quick color swatches in Studio toolbar, got ${studioThemeAudit.swatches}`);

      // Highlight Ruler interactive stepper & Angle 0° reset
      await studio21.locator('#exl-studio-toolbar [data-studio-tool="highlighter"]').click();
      await studio21.locator('#exl-highlight-subbar [data-hl-mode="ruler"]').click();
      await studio21.waitForTimeout(120);
      await studio21.locator('#exl-highlight-subbar .exl-studio-ctrl-group', { hasText: 'Angle' }).locator('.exl-studio-step-btn', { hasText: '+' }).click();
      const hlAfterStep = await studio21.locator('#exl-hl-readout').innerText();
      assert.ok(hlAfterStep.includes('Angle: 5°') && hlAfterStep.includes('Width:') && hlAfterStep.includes('Height:'), `Expected explicit Angle/Width/Height readout after slider step, got "${hlAfterStep}"`);
      await studio21.locator('#exl-highlight-subbar .exl-studio-ctrl-group', { hasText: 'Angle' }).locator('.exl-studio-step-btn', { hasText: '0°' }).click();
      assert.ok((await studio21.locator('#exl-hl-readout').innerText()).includes('Angle: 0°'), 'Expected 0° reset button to restore Angle: 0°');

      // Upgraded Redact tool: Pixelate / Blur / Solid x Rectangle / Ruler / Handsfree
      await studio21.locator('#exl-studio-toolbar [data-studio-tool="blur"]').click();
      await studio21.waitForSelector('#exl-redact-subbar', { state: 'visible', timeout: 4000 });
      assert.equal(await studio21.locator('#exl-redact-subbar [data-redact-style]').count(), 3, 'Expected 3 Redact styles (Pixelate, Blur, Solid)');
      assert.equal(await studio21.locator('#exl-redact-subbar [data-redact-mode]').count(), 3, 'Expected 3 Redact shapes (Rectangle, Ruler, Handsfree)');

      await studio21.locator('#exl-redact-subbar [data-redact-style="blur"]').click();
      await studio21.locator('#exl-redact-subbar [data-redact-mode="ruler"]').click();
      await studio21.locator('#exl-annotation-modal').evaluate((el) => {
        el.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, altKey: true, bubbles: true, cancelable: true }));
      });
      const redactReadout = await studio21.locator('#exl-redact-readout').innerText();
      assert.ok(redactReadout.includes('Blur') && redactReadout.includes('Angle: 5°'), `Expected Blur + Angle: 5° in Redact readout, got "${redactReadout}"`);

      // Stamp a rotated Blur Ruler redaction & a Solid Rectangle redaction
      const studioBox = await studio21.locator('.upper-canvas').boundingBox();
      assert.ok(studioBox, 'Missing Studio .upper-canvas bounding box');
      await studio21.mouse.click(studioBox.x + 220, studioBox.y + 140);
      await studio21.waitForTimeout(160);

      await studio21.locator('#exl-redact-subbar [data-redact-style="solid"]').click();
      await studio21.locator('#exl-redact-subbar [data-redact-mode="rect"]').click();
      await studio21.mouse.move(studioBox.x + 100, studioBox.y + 200);
      await studio21.mouse.down();
      await studio21.mouse.move(studioBox.x + 240, studioBox.y + 245, { steps: 4 });
      await studio21.mouse.up();
      await studio21.waitForTimeout(140);

      // Callout subbar live Next Badge counter + Reset to #1
      await studio21.locator('#exl-studio-toolbar [data-studio-tool="callout"]').click();
      await studio21.waitForSelector('#exl-tool-subbar', { state: 'visible', timeout: 3000 });
      assert.ok((await studio21.locator('#exl-tool-subbar').innerText()).includes('Next Badge: #1'), 'Expected Callout subbar to show Next Badge: #1');
      await studio21.mouse.click(studioBox.x + 300, studioBox.y + 180);
      await studio21.waitForTimeout(120);
      assert.ok((await studio21.locator('#exl-tool-subbar').innerText()).includes('Next Badge: #2'), 'Expected Callout subbar to increment to Next Badge: #2');
      await studio21.locator('#exl-tool-subbar button', { hasText: 'Reset to #1' }).click();
      assert.ok((await studio21.locator('#exl-tool-subbar').innerText()).includes('Next Badge: #1'), 'Expected Reset to #1 to reset Callout counter');

      // Drag-to-draw Box + Ctrl+Z Undo shortcut
      await studio21.locator('#exl-studio-toolbar [data-studio-tool="rectangle"]').click();
      await studio21.mouse.move(studioBox.x + 60, studioBox.y + 60);
      await studio21.mouse.down();
      await studio21.mouse.move(studioBox.x + 170, studioBox.y + 120, { steps: 4 });
      await studio21.mouse.up();
      await studio21.waitForTimeout(120);
      await studio21.keyboard.press('Control+z');
      await studio21.waitForTimeout(150);

      await studio21.locator('#exl-studio-toolbar button', { hasText: /Cancel/i }).first().click();
      await studio21.waitForEvent('close', { timeout: 4000 }).catch(async () => {
        if (!studio21.isClosed()) await studio21.close();
      });
      await page.bringToFront();

      record('21. Backlog: Full-workspace Export/Import, Hardened Bookmarks & Dark-Glass Studio + Redact', true);
    } catch (err) {
      record('21. Backlog: Full-workspace Export/Import, Hardened Bookmarks & Dark-Glass Studio + Redact', false, err.message);
      await page.evaluate(() => document.getElementById('exl-annotation-modal')?.remove()).catch(() => {});
    }

    // 22. Enhanced Safe Browsing Security Surface, Protocol Validation & GitHub Pages Docs Audit
    try {
      await page.bringToFront();
      await ensureBannerVisible(page, sw);
      const secAudit = await page.evaluate(() => {
        const bridgeCfg = document.getElementById('__preact_bridge_config__');
        const bridgeCmd = document.getElementById('__preact_bridge_commands__');
        const bridgeScript = document.querySelector('script[data-preact-bridge-loader]');
        const bannerLogo = document.querySelector('#exl-hl-banner img');
        return {
          hasBridgeCfg: !!bridgeCfg,
          hasBridgeCmd: !!bridgeCmd,
          hasBridgeScript: !!bridgeScript,
          hasBannerLogo: !!bannerLogo,
          bannerLogoLoaded: !!(bannerLogo && bannerLogo.complete && bannerLogo.naturalWidth > 0)
        };
      });
      assert.equal(secAudit.hasBridgeCfg, false, 'Must not inject #__preact_bridge_config__ into host pages');
      assert.equal(secAudit.hasBridgeCmd, false, 'Must not inject #__preact_bridge_commands__ into host pages');
      assert.equal(secAudit.hasBridgeScript, false, 'Must not inject Main-World bridge <script> into host pages');
      assert.ok(secAudit.hasBannerLogo && secAudit.bannerLogoLoaded, `Expected Top Banner logo to load cleanly under use_dynamic_url: true, got ${JSON.stringify(secAudit)}`);

      // Verify OPEN_TAB rejects unsafe protocols
      const popProtoPage = await context.newPage();
      await popProtoPage.goto(`chrome-extension://${extId}/popup.html`, { waitUntil: 'domcontentloaded' });
      const protoResults = await popProtoPage.evaluate(async () => {
        const r1 = await chrome.runtime.sendMessage({ type: 'OPEN_TAB', url: 'javascript:alert(1)' });
        const r2 = await chrome.runtime.sendMessage({ type: 'OPEN_TAB', url: 'chrome://settings' });
        const r3 = await chrome.runtime.sendMessage({ type: 'OPEN_TAB', url: 'file:///C:/Windows/win.ini' });
        return { r1, r2, r3 };
      });
      await popProtoPage.close();
      assert.equal(protoResults.r1?.success, false, 'OPEN_TAB must block javascript: protocol');
      assert.equal(protoResults.r2?.success, false, 'OPEN_TAB must block chrome:// protocol');
      assert.equal(protoResults.r3?.success, false, 'OPEN_TAB must block file:// protocol');

      // Verify manifest hardening + GitHub Pages docs files
      const m = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'manifest.json'), 'utf8'));
      assert.ok((m.content_security_policy?.extension_pages || '').includes("script-src 'self'"), 'Expected explicit strict MV3 CSP');
      assert.equal(m.homepage_url, 'https://sifary.github.io/pena-chrome-extension/', 'Expected GitHub Pages homepage_url');
      assert.ok((m.web_accessible_resources || []).every((w) => w.use_dynamic_url === true && !(w.resources || []).some((r) => r.endsWith('.js'))), 'Expected use_dynamic_url: true and 0 .js in web_accessible_resources');

      for (const relDoc of ['docs/.nojekyll', 'docs/index.html', 'docs/walkthrough.html', 'docs/walkthrough.js', 'docs/privacy-policy.html', 'README.md', '.gitignore']) {
        assert.ok(fs.existsSync(path.join(ROOT_DIR, relDoc)), `Expected ${relDoc} to exist`);
      }

      record('22. ESB security surface, Top Banner dynamic logo, OPEN_TAB protocol guard & docs/ audit', true);
    } catch (err) {
      record('22. ESB security surface, Top Banner dynamic logo, OPEN_TAB protocol guard & docs/ audit', false, err.message);
    }

    // 23. Zero Host-Page Post-Load Layout Shift (privacy-policy.html centered body, flex html/body, reversible pinned banner)
    let layoutPage = null;
    let flexPage = null;
    try {
      await sw.evaluate(async () => {
        await chrome.storage.local.remove(['exl_hl_banner_whitelist', 'exl_hl_banner_mode', 'exl_hl_banner_dismissals', 'exl_hl_banner_page_dismissals']);
      });

      layoutPage = await context.newPage();
      await layoutPage.setViewportSize({ width: 1280, height: 800 });
      await layoutPage.goto(`${baseUrl}/privacy-policy.html`, { waitUntil: 'domcontentloaded' });
      await layoutPage.waitForSelector('#pena-floating-corner-host [data-action="toggle"]', { state: 'visible', timeout: 8000 });
      await layoutPage.waitForTimeout(350);

      const defaultMetrics = await layoutPage.evaluate(() => {
        const bodyRect = document.body.getBoundingClientRect();
        const h1Rect = document.querySelector('h1').getBoundingClientRect();
        const cs = getComputedStyle(document.body);
        const fcHost = document.getElementById('pena-floating-corner-host');
        const hlHost = document.getElementById('pena-highlighter-overlay-host');
        return {
          hasBannerInDom: Boolean(document.getElementById('exl-hl-banner')),
          hasHiddenAttr: document.body.hasAttribute('data-exl-hl-banner-hidden'),
          bodyLeft: Math.round(bodyRect.left),
          h1Left: Math.round(h1Rect.left),
          paddingTop: parseFloat(cs.paddingTop),
          paddingLeft: parseFloat(cs.paddingLeft),
          paddingRight: parseFloat(cs.paddingRight),
          marginLeft: parseFloat(cs.marginLeft),
          marginRight: parseFloat(cs.marginRight),
          scrollOverflow: document.documentElement.scrollWidth > window.innerWidth,
          fcPos: fcHost ? getComputedStyle(fcHost).position : null,
          fcEvents: fcHost ? getComputedStyle(fcHost).pointerEvents : null,
          hlPos: hlHost ? getComputedStyle(hlHost).position : null,
          hlEvents: hlHost ? getComputedStyle(hlHost).pointerEvents : null
        };
      });

      assert.equal(defaultMetrics.hasBannerInDom, false, 'Top Banner must be lazy-created and absent on default Floating Corner load');
      assert.equal(defaultMetrics.hasHiddenAttr, false, 'Must not set data-exl-hl-banner-hidden on body');
      assert.ok(defaultMetrics.bodyLeft > 150, `Expected privacy-policy.html centered body (left > 150px), shifted left to ${defaultMetrics.bodyLeft}px`);
      assert.ok(Math.abs(defaultMetrics.h1Left - (defaultMetrics.bodyLeft + 20)) <= 1, `Expected h1 aligned with 20px body padding, got ${JSON.stringify(defaultMetrics)}`);
      assert.equal(defaultMetrics.paddingTop, 32, `Expected untouched body paddingTop=32px, got ${defaultMetrics.paddingTop}px`);
      assert.equal(defaultMetrics.paddingLeft, 20, `Expected untouched body paddingLeft=20px, got ${defaultMetrics.paddingLeft}px`);
      assert.equal(defaultMetrics.paddingRight, 20, `Expected untouched body paddingRight=20px, got ${defaultMetrics.paddingRight}px`);
      assert.ok(defaultMetrics.marginLeft > 150 && defaultMetrics.marginRight > 150, `Expected auto-centered margins > 150px, got L=${defaultMetrics.marginLeft} R=${defaultMetrics.marginRight}`);
      assert.equal(defaultMetrics.scrollOverflow, false, 'Extension must not introduce horizontal scrollbar overflow');
      assert.equal(defaultMetrics.fcPos, 'fixed', 'Floating corner host must be position:fixed');
      assert.equal(defaultMetrics.fcEvents, 'none', 'Floating corner host must be pointer-events:none');
      assert.equal(defaultMetrics.hlPos, 'fixed', 'Highlighter overlay host must be position:fixed');
      assert.equal(defaultMetrics.hlEvents, 'none', 'Highlighter overlay host must be pointer-events:none');

      // Pin Top Banner explicitly -> body must stay horizontally centered (Δleft = 0) with additive +48px paddingTop (32 -> 80)
      await layoutPage.locator('#pena-floating-corner-host [data-action="toggle"]').click();
      await layoutPage.locator('#pena-floating-corner-host [data-util-id="pin-banner"]').click();
      await layoutPage.waitForSelector('#exl-hl-banner', { state: 'visible', timeout: 5000 });
      await layoutPage.waitForTimeout(250);

      const pinnedMetrics = await layoutPage.evaluate(() => {
        const bodyRect = document.body.getBoundingClientRect();
        const cs = getComputedStyle(document.body);
        return {
          bodyLeft: Math.round(bodyRect.left),
          paddingTop: parseFloat(cs.paddingTop),
          paddingLeft: parseFloat(cs.paddingLeft),
          paddingRight: parseFloat(cs.paddingRight)
        };
      });
      assert.ok(Math.abs(pinnedMetrics.bodyLeft - defaultMetrics.bodyLeft) <= 1, `Pinned banner shifted body horizontally: ${defaultMetrics.bodyLeft}px -> ${pinnedMetrics.bodyLeft}px`);
      assert.equal(pinnedMetrics.paddingLeft, 20, `Pinned banner clobbered paddingLeft: ${pinnedMetrics.paddingLeft}px`);
      assert.equal(pinnedMetrics.paddingRight, 20, `Pinned banner clobbered paddingRight: ${pinnedMetrics.paddingRight}px`);
      assert.equal(pinnedMetrics.paddingTop, 80, `Expected additive pinned paddingTop=80px (32+48), got ${pinnedMetrics.paddingTop}px`);

      // Close Top Banner -> exact original paddingTop=32px restored (never 0px) and centered body untouched
      await layoutPage.locator('#exl-hl-banner .exl-hl-banner-close-btn').click();
      await layoutPage.waitForTimeout(450);

      const restoredMetrics = await layoutPage.evaluate(() => {
        const bodyRect = document.body.getBoundingClientRect();
        const cs = getComputedStyle(document.body);
        return {
          bodyLeft: Math.round(bodyRect.left),
          paddingTop: parseFloat(cs.paddingTop),
          paddingLeft: parseFloat(cs.paddingLeft),
          paddingRight: parseFloat(cs.paddingRight)
        };
      });
      assert.ok(Math.abs(restoredMetrics.bodyLeft - defaultMetrics.bodyLeft) <= 1, `Closing banner shifted body horizontally: ${defaultMetrics.bodyLeft}px -> ${restoredMetrics.bodyLeft}px`);
      assert.equal(restoredMetrics.paddingTop, 32, `Closing banner must restore original paddingTop=32px (not 0), got ${restoredMetrics.paddingTop}px`);

      // Verify flex html/body host with >= 48px padding-top & margin-top stays untouched
      flexPage = await context.newPage();
      await flexPage.setViewportSize({ width: 1280, height: 800 });
      await flexPage.goto(`${baseUrl}/flex-host.html`, { waitUntil: 'domcontentloaded' });
      await flexPage.waitForSelector('#pena-floating-corner-host [data-action="toggle"]', { state: 'visible', timeout: 8000 });
      await flexPage.waitForTimeout(350);

      const flexMetrics = await flexPage.evaluate(() => {
        const bodyRect = document.body.getBoundingClientRect();
        const cs = getComputedStyle(document.body);
        return {
          bodyLeft: Math.round(bodyRect.left),
          paddingTop: parseFloat(cs.paddingTop),
          marginTop: parseFloat(cs.marginTop),
          scrollOverflow: document.documentElement.scrollWidth > window.innerWidth
        };
      });
      assert.ok(flexMetrics.bodyLeft > 250, `Expected flex-centered 700px body at ~290px, got ${flexMetrics.bodyLeft}px`);
      assert.equal(flexMetrics.paddingTop, 60, `Expected untouched >=48px host paddingTop=60px, got ${flexMetrics.paddingTop}px`);
      assert.equal(flexMetrics.marginTop, 24, `Expected untouched host marginTop=24px, got ${flexMetrics.marginTop}px`);
      assert.equal(flexMetrics.scrollOverflow, false, 'Flex host page must have zero horizontal overflow');

      record('23. Zero host-page post-load layout shift (privacy-policy.html, flex host & reversible banner)', true, `bodyLeft=${defaultMetrics.bodyLeft}px flexLeft=${flexMetrics.bodyLeft}px`);
    } catch (err) {
      record('23. Zero host-page post-load layout shift (privacy-policy.html, flex host & reversible banner)', false, err.message);
    } finally {
      if (layoutPage) await layoutPage.close().catch(() => {});
      if (flexPage) await flexPage.close().catch(() => {});
    }

    // 24. Design System P1–P3, Non-Blocking Chrome, Pena Moments & Capability Collections
    let dsPopup = null;
    let dsClock = null;
    let dsSp = null;
    let dsPage = null;
    try {
      // 24A. Popup & World Clock Pena Indigo accent (zero #0a66c2 LinkedIn blue)
      dsPopup = await context.newPage();
      await dsPopup.goto(`chrome-extension://${extId}/popup.html`, { waitUntil: 'domcontentloaded' });
      await dsPopup.waitForTimeout(300);
      const popupCssCheck = await dsPopup.evaluate(() => {
        const sheets = Array.from(document.styleSheets);
        let hasLegacyBlue = false;
        for (const s of sheets) {
          try {
            for (const r of Array.from(s.cssRules || [])) {
              if (/0a66c2/i.test(r.cssText)) hasLegacyBlue = true;
            }
          } catch (_) {}
        }
        const activeTabEl = document.querySelector('.tab.active');
        const activeTabColor = activeTabEl ? getComputedStyle(activeTabEl).color : '';
        return { hasLegacyBlue, activeTabColor, hasReaderBtn: Boolean(document.getElementById('openReaderViewBtn')) };
      });
      assert.equal(popupCssCheck.hasLegacyBlue, false, 'popup.html must not contain legacy #0a66c2 LinkedIn blue');
      assert.equal(popupCssCheck.hasReaderBtn, true, 'popup.html must expose #openReaderViewBtn');

      dsClock = await context.newPage();
      await dsClock.goto(`chrome-extension://${extId}/worldclock.html`, { waitUntil: 'domcontentloaded' });
      await dsClock.waitForTimeout(300);
      const clockCssCheck = await dsClock.evaluate(() => {
        const sheets = Array.from(document.styleSheets);
        let hasLegacyBlue = false;
        for (const s of sheets) {
          try {
            for (const r of Array.from(s.cssRules || [])) {
              if (/0a66c2/i.test(r.cssText)) hasLegacyBlue = true;
            }
          } catch (_) {}
        }
        const titleText = document.querySelector('h1, header')?.textContent || '';
        return { hasLegacyBlue, hasGlobeEmoji: /🌍/.test(titleText) };
      });
      assert.equal(clockCssCheck.hasLegacyBlue, false, 'worldclock.html must not contain legacy #0a66c2');
      assert.equal(clockCssCheck.hasGlobeEmoji, false, 'worldclock.html header must use Pena logo instead of globe emoji');

      // 24B. Idle FAB gradient paused (zero idle GPU repaint) & running on hover, zero emojis in .fc-footer-utils, dark-glass dismissal modal
      dsPage = await context.newPage();
      await dsPage.goto(`${baseUrl}/privacy-policy.html`, { waitUntil: 'domcontentloaded' });
      await dsPage.waitForSelector('#pena-floating-corner-host .fc-trigger', { state: 'visible', timeout: 8000 });
      await dsPage.mouse.move(10, 10);
      await dsPage.waitForTimeout(250);
      const fabIdlePlayState = await dsPage.locator('#pena-floating-corner-host .fc-trigger').evaluate((el) => getComputedStyle(el).animationPlayState);
      assert.equal(fabIdlePlayState, 'paused', `Expected idle .fc-trigger animationPlayState="paused", got "${fabIdlePlayState}"`);
      await dsPage.locator('#pena-floating-corner-host .fc-trigger').hover();
      await dsPage.waitForTimeout(200);
      const fabHoverPlayState = await dsPage.locator('#pena-floating-corner-host .fc-trigger').evaluate((el) => getComputedStyle(el).animationPlayState);
      assert.equal(fabHoverPlayState, 'running', `Expected hovered .fc-trigger animationPlayState="running", got "${fabHoverPlayState}"`);

      await dsPage.locator('#pena-floating-corner-host [data-action="toggle"]').click();
      await dsPage.waitForTimeout(200);
      const utilInfo = await dsPage.locator('#pena-floating-corner-host .fc-footer-utils').evaluate((el) => {
        const text = el.textContent || '';
        const svgs = el.querySelectorAll('svg').length;
        const hasEmoji = /[\u{1F300}-\u{1FAFF}]/u.test(text);
        return { svgs, hasEmoji };
      });
      assert.ok(utilInfo.svgs >= 4, `Expected >= 4 SVG icons in .fc-footer-utils, got ${utilInfo.svgs}`);
      assert.equal(utilInfo.hasEmoji, false, 'Expected zero emoji glyphs in .fc-footer-utils');

      // Verify Reader View item exists in Floating Corner actions
      const hasReaderAction = await dsPage.locator('#pena-floating-corner-host [data-item-id="reader"]').count();
      assert.equal(hasReaderAction, 1, 'Expected Reader View item in Floating Corner menu');

      // Pin banner, seed 2 prior dismissals so the real 3rd close click opens the dark-glass dismissal modal (no silent skip)
      await dsPage.locator('#pena-floating-corner-host [data-util-id="pin-banner"]').click();
      await dsPage.waitForSelector('#exl-hl-banner', { state: 'visible', timeout: 5000 });
      await sw.evaluate(async () => {
        await chrome.storage.local.set({
          exl_hl_banner_dismissals: {
            '127.0.0.1': { count: 2, dismissed: false, lastDismissed: null, modalShown: false }
          }
        });
      });
      await dsPage.locator('#exl-hl-banner .exl-hl-banner-close-btn').click();
      await dsPage.waitForSelector('.exl-hl-dismissal-modal', { state: 'visible', timeout: 3000 });
      const modalBg = await dsPage.locator('.exl-hl-dismissal-modal').evaluate((el) => (getComputedStyle(el).backgroundColor.match(/\d+/g) || []).map(Number));
      assert.ok(modalBg[0] < 45 && modalBg[1] < 45 && modalBg[2] < 65, `Expected dark-glass dismissal modal, got rgb(${modalBg.join(',')})`);
      await dsPage.locator('.exl-hl-dismissal-option[data-choice="session"]').click();
      await dsPage.waitForTimeout(200);
      await sw.evaluate(async () => {
        await chrome.storage.local.remove(['exl_hl_banner_dismissals']);
      });

      // 24C. Non-blocking inline Bookmark Collection creator in Side Panel + reduced-motion Pena Moments + Capability Collections
      dsSp = await context.newPage();
      let unexpectedDialog = false;
      dsSp.on('dialog', async (d) => { unexpectedDialog = true; await d.dismiss(); });
      await dsSp.goto(`chrome-extension://${extId}/sidepanel.html`, { waitUntil: 'domcontentloaded' });
      await dsSp.waitForTimeout(350);
      await dsSp.locator('#tab-bookmarks').click();
      await dsSp.locator('#btn-sp-new-collection').click();
      await dsSp.waitForSelector('#sp-new-collection-composer:not(.hidden)', { state: 'visible', timeout: 3000 });
      await dsSp.locator('#sp-new-collection-input').fill('Design Research');
      await dsSp.locator('#btn-sp-new-collection-save').click();
      await dsSp.waitForTimeout(250);
      assert.equal(unexpectedDialog, false, 'Creating a bookmark collection must not trigger blocking window.prompt()');
      const colNames = await dsSp.locator('#bookmarks-collection-filter option').allInnerTexts();
      assert.ok(colNames.some((n) => n.includes('Design Research')), `Expected created "Design Research" collection in filter, got ${JSON.stringify(colNames)}`);

      // Reduced motion resolution check
      await dsSp.emulateMedia({ reducedMotion: 'reduce' });
      const reducedRes = await dsSp.evaluate(async () => {
        const recipe = window.PenaV2.REWARD_RECIPES['highlight-applied'];
        const resolved = window.PenaV2.resolveReward(recipe, { rewardMode: 'balanced', particles: true });
        await window.PenaV2.reward({ type: 'workspace-secured', title: 'Workspace Secured', milestoneKey: 'first_workspace_backup' });
        await window.PenaV2.recordCapability('first-highlight');
        await window.PenaV2.recordCapability('offline-reader');
        const caps = await window.PenaV2.getCapabilityState();
        const ms = await chrome.storage.local.get(['exl_reward_milestones_v1']);
        return {
          effect: resolved.effect,
          particleCount: resolved.particleCount,
          reduced: resolved.reduced,
          milestonePersisted: Boolean(ms.exl_reward_milestones_v1?.first_workspace_backup),
          hasFirstHlCap: Boolean(caps['first-highlight']),
          hasReaderCap: Boolean(caps['offline-reader'])
        };
      });
      assert.equal(reducedRes.effect, 'staticReveal', `Expected staticReveal under prefers-reduced-motion: reduce, got ${reducedRes.effect}`);
      assert.equal(reducedRes.particleCount, 0, `Expected 0 particles under reduced motion, got ${reducedRes.particleCount}`);
      assert.equal(reducedRes.milestonePersisted, true, 'Expected Tier 3 once-ever milestone flag persisted in exl_reward_milestones_v1');
      assert.equal(reducedRes.hasFirstHlCap && reducedRes.hasReaderCap, true, 'Expected local Capability Collections state recorded');

      // Assert Tier 3 Milestone Card rendered and dismiss it cleanly before opening Settings
      await dsSp.waitForSelector('#pena-milestone-backdrop .pena-milestone-btn.is-primary', { state: 'visible', timeout: 3000 });
      await dsSp.locator('#pena-milestone-backdrop .pena-milestone-btn.is-primary').click();
      await dsSp.waitForSelector('#pena-milestone-backdrop', { state: 'detached', timeout: 3000 });

      // Open Settings and assert Capability Collections render visibly
      await dsSp.locator('#btn-open-settings').click();
      await dsSp.waitForTimeout(250);
      const capsText = await dsSp.locator('#sp-capability-collections').innerText();
      assert.ok(capsText.includes('Discover') && capsText.includes('Master') && capsText.includes('Organise'), `Expected Capability Collections in Settings, got "${capsText.slice(0, 120)}"`);

      record('24. Design system tokens, paused idle FAB, SVG chrome, inline composers, reduced-motion Pena Moments & Capability Collections', true);
    } catch (err) {
      record('24. Design system tokens, paused idle FAB, SVG chrome, inline composers, reduced-motion Pena Moments & Capability Collections', false, err.message);
    } finally {
      if (dsPopup) await dsPopup.close().catch(() => {});
      if (dsClock) await dsClock.close().catch(() => {});
      if (dsSp) await dsSp.close().catch(() => {});
      if (dsPage) await dsPage.close().catch(() => {});
    }

    // 25. Phase 1: Multi-Strategy Anchoring (Cross-Tag, Tier 2 Re-Anchor, Tier 3 Changed, Tier 4 Orphan), #Tags, Color Meanings, Page Summary & Dual-Note Bugfix
    let p1Page = null;
    let p1Sp = null;
    const articleUrl = `${baseUrl}/article-v1.html`;
    try {
      await sw.evaluate(async () => {
        await chrome.storage.sync.set({
          highlighterStyle: 'pill',
          highlighterEnabled: true,
          exl_archive_settings: { autoSaveOnHighlight: true, includeThumbnail: false, retentionDays: 0, excludedDomains: [] }
        });
      });

      p1Page = await context.newPage();
      await p1Page.goto(articleUrl, { waitUntil: 'domcontentloaded' });
      await p1Page.waitForSelector('#pena-floating-corner-host .fc-trigger', { state: 'visible', timeout: 8000 });
      await p1Page.waitForTimeout(400);

      // 25A. Cross-tag selection spanning <strong> + text + <a> + text + <code>
      const crossSelected = await p1Page.evaluate(() => {
        const strongNode = document.getElementById('art-strong')?.firstChild;
        const codeNode = document.getElementById('art-code')?.firstChild;
        if (!strongNode || !codeNode) return null;
        const range = document.createRange();
        range.setStart(strongNode, 0);
        range.setEnd(codeNode, codeNode.textContent.length);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        const rect = range.getBoundingClientRect();
        return { text: sel.toString(), x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      });
      assert.ok(crossSelected && crossSelected.text.includes('multi-strategy anchoring') && crossSelected.text.includes('inline code tokens'), 'Failed cross-tag range selection');
      await p1Page.evaluate(({ x, y }) => {
        document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: x - 8, clientY: y }));
        document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x, clientY: y }));
      }, crossSelected);
      await p1Page.waitForSelector('#pena-highlighter-overlay-host [data-action="color"][data-color="amber"]', { state: 'visible', timeout: 5000 });
      await p1Page.locator('#pena-highlighter-overlay-host [data-action="color"][data-color="amber"]').click();
      await p1Page.waitForTimeout(450);

      // Attach a note + #tag inside Popup Bar Note Drawer
      await p1Page.locator('#pena-highlighter-overlay-host [data-action="toggle-note"]').click();
      await p1Page.waitForSelector('#pena-highlighter-overlay-host .note-ta', { state: 'visible', timeout: 4000 });
      await p1Page.waitForTimeout(100);
      await p1Page.locator('#pena-highlighter-overlay-host .note-ta').fill('Cross-tag resilience check');
      await p1Page.locator('#pena-highlighter-overlay-host .tag-input').fill('research');
      await p1Page.locator('#pena-highlighter-overlay-host .tag-input').press('Enter');
      await p1Page.waitForSelector('#pena-highlighter-overlay-host .tag-chip', { state: 'visible', timeout: 3000 });
      await p1Page.locator('#pena-highlighter-overlay-host [data-action="save-note"]').click();
      await p1Page.waitForTimeout(450);

      const crossSpanCheck = await p1Page.evaluate(() => {
        const spans = Array.from(document.querySelectorAll('#art-p1 .exl-hl-highlight'));
        const ids = new Set(spans.map((s) => s.dataset.highlightId));
        return { spanCount: spans.length, uniqueIds: ids.size, firstId: spans[0]?.dataset.highlightId || null };
      });
      assert.ok(crossSpanCheck.spanCount >= 3 && crossSpanCheck.uniqueIds === 1, `Expected >= 3 wrapped spans sharing 1 highlight ID across <strong>/<a>/<code>, got ${JSON.stringify(crossSpanCheck)}`);

      // Create a 2nd highlight on #art-p2 (for Tier 3 fuzzy changed test) and 3rd on #art-p4 (for Tier 4 orphan test)
      await triggerSelectionPopup(p1Page, '#art-p2', 'local archival snapshots preserve the exact original wording');
      await p1Page.locator('#pena-highlighter-overlay-host [data-action="color"][data-color="emerald"]').click();
      await p1Page.waitForTimeout(350);

      await triggerSelectionPopup(p1Page, '#art-p4', 'removable closing sentence verifies orphan settling behavior');
      await p1Page.locator('#pena-highlighter-overlay-host [data-action="color"][data-color="sky"]').click();
      await p1Page.waitForTimeout(500);

      // 25B. Reload page with unchanged HTML -> verify cross-tag highlight restores cleanly (Tier 1 live)
      await p1Page.reload({ waitUntil: 'domcontentloaded' });
      await p1Page.waitForSelector('#art-p1 .exl-hl-highlight', { state: 'visible', timeout: 8000 });
      await p1Page.waitForTimeout(300);

      // Flip live server HTML to mutated v2:
      // - #art-p1 wrapped inside <section class="redesign-wrapper"><div class="inner-wrap"> (Tier 2 re-anchor!)
      // - #art-p2 edited ("exact original wording" -> "updated original wording", Tier 3 fuzzy changed + drift!)
      // - #art-p4 removed completely (Tier 4 orphaned after 3.5s settle!)
      setArticleMutated(true);
      await p1Page.reload({ waitUntil: 'domcontentloaded' });
      await p1Page.waitForSelector('#art-p1 .exl-hl-highlight', { state: 'visible', timeout: 8000 });
      await p1Page.waitForSelector('#art-p2 .exl-hl-highlight.exl-hl-changed', { state: 'visible', timeout: 8000 });
      // Wait for Tier 4 3.5s orphan settle timer + storage flush
      await p1Page.waitForTimeout(4200);
      setArticleMutated(false);

      const tierCheck = await sw.evaluate(async (u) => {
        const all = await chrome.storage.local.get(null);
        const stored = [];
        for (const [k, raw] of Object.entries(all || {})) {
          if (k.startsWith('exl_highlights_v') && k.endsWith(`_${u}`) && raw && typeof raw === 'object') {
            const list = Array.isArray(raw) ? raw : Object.values(raw);
            stored.push(...list);
          }
        }
        const p1Hl = stored.find((h) => (h.originalText || h.text || '').includes('multi-strategy anchoring'));
        const p2Hl = stored.find((h) => (h.originalText || h.text || '').includes('exact original wording'));
        const p4Hl = stored.find((h) => (h.originalText || h.text || '').includes('removable closing sentence'));
        return {
          p1Status: p1Hl?.anchorStatus || null,
          p1Note: p1Hl?.note || '',
          p1Tags: p1Hl?.tags || [],
          p2Status: p2Hl?.anchorStatus || null,
          p2OriginalPreserved: Boolean(p2Hl?.originalText?.includes('exact original wording')),
          p2LiveChanged: Boolean(p2Hl?.liveText?.includes('updated original wording')),
          p4Status: p4Hl?.anchorStatus || null
        };
      }, articleUrl);
      assert.ok(['live', 'reanchored'].includes(tierCheck.p1Status), `Expected Tier 2 re-anchoring after wrapper mutation, got ${JSON.stringify(tierCheck)}`);
      assert.equal(tierCheck.p2Status, 'changed', `Expected Tier 3 fuzzy "changed" status on real page reload, got ${JSON.stringify(tierCheck)}`);
      assert.equal(tierCheck.p2OriginalPreserved, true, 'Tier 3 must preserve originalText intact');
      assert.equal(tierCheck.p2LiveChanged, true, 'Tier 3 must detect updated liveText');
      assert.equal(tierCheck.p4Status, 'orphaned', `Expected Tier 4 "orphaned" after 3.5s settle, got ${JSON.stringify(tierCheck)}`);
      assert.ok(tierCheck.p1Tags.includes('research'), `Expected #research tag persisted, got ${JSON.stringify(tierCheck)}`);

      // 25C. Side Panel: 2 distinct Page Notes (utils/storage.js id:null bugfix), Custom Color Meanings, Page Summary Note, Library Filters, Batch-Tag, Group-by-Page, LocalDb.highlights sync
      p1Sp = await context.newPage();
      await p1Sp.goto(`chrome-extension://${extId}/sidepanel.html`, { waitUntil: 'domcontentloaded' });
      await p1Sp.waitForTimeout(350);

      // Save 2 distinct Page Notes on the same URL via Storage.saveNote (direct regression check for id: null bug)
      const notesCount = await p1Sp.evaluate(async (u) => {
        await Storage.saveNote(u, { id: null, title: 'Note Alpha', content: 'First note body' });
        await Storage.saveNote(u, { id: null, title: 'Note Beta', content: 'Second note body' });
        const list = await Storage.getNotes(u);
        return { count: list.length, titles: list.map((n) => n.title), uniqueIds: new Set(list.map((n) => n.id)).size };
      }, articleUrl);
      assert.equal(notesCount.count, 2, `Expected 2 distinct page notes (id: null bugfix), got ${JSON.stringify(notesCount)}`);
      assert.equal(notesCount.uniqueIds, 2, 'Expected 2 distinct UUIDs for notes saved with id: null');

      // Save Page Summary Note
      await p1Sp.evaluate(async (u) => {
        await Storage.savePageSummaryNote(u, 'Key synthesis: 4-tier anchoring preserves highlights across redesigns.');
      }, articleUrl);

      // Customize Color Meaning (amber -> Thesis)
      await p1Sp.locator('#btn-open-settings').click();
      await p1Sp.waitForTimeout(250);
      await p1Sp.locator('#sp-color-meanings-grid input[data-sp-color-key="amber"]').fill('Thesis');
      await p1Sp.locator('#btn-save-sp-meanings').click();
      await p1Sp.waitForTimeout(250);

      // Open Highlights tab in All Sites scope -> verify filter by #research, Status filter, Group-by-Page, Batch Tag
      await p1Sp.locator('#tab-highlights').click();
      await p1Sp.locator('#highlights-scope').selectOption('all');
      await p1Sp.waitForTimeout(350);

      // Filter by #research tag
      await p1Sp.locator('#hl-tag-filter').selectOption('research');
      await p1Sp.waitForTimeout(200);
      const taggedCards = await p1Sp.locator('#highlights-list .hl-card').count();
      assert.ok(taggedCards >= 1, 'Expected >= 1 highlight when filtering by #research tag');
      const cardTextWithMeaning = await p1Sp.locator('#highlights-list .hl-card').first().innerText();
      assert.ok(cardTextWithMeaning.includes('Thesis'), `Expected customized Color Meaning "Thesis" on amber card, got "${cardTextWithMeaning}"`);

      // Reset tag filter -> test Batch Tag on visible changed highlight
      await p1Sp.locator('#hl-tag-filter').selectOption('all');
      await p1Sp.locator('#hl-status-filter').selectOption('changed');
      await p1Sp.waitForTimeout(200);
      assert.ok((await p1Sp.locator('#highlights-list .hl-card').count()) >= 1, 'Expected >= 1 highlight under status="changed" filter');
      await p1Sp.locator('#btn-hl-batch-tag').click();
      await p1Sp.locator('#hl-batch-tag-input').fill('needs-review');
      await p1Sp.locator('#btn-hl-batch-tag-apply').click();
      await p1Sp.waitForTimeout(300);
      const batchTaggedText = await p1Sp.locator('#highlights-list .hl-card').first().innerText();
      assert.ok(batchTaggedText.includes('#needs-review'), `Expected batch-applied #needs-review tag, got "${batchTaggedText}"`);

      // Toggle Group by Page
      await p1Sp.locator('#hl-status-filter').selectOption('all');
      await p1Sp.locator('#btn-hl-group-page').click();
      await p1Sp.waitForTimeout(200);
      assert.ok((await p1Sp.locator('#highlights-list .sp-page-group-header').count()) >= 1, 'Expected grouped page headers when Group by Page is active');

      // Verify LocalDb.highlights received synced records
      const idbHlCount = await p1Sp.evaluate(async (u) => {
        const rows = await LocalDb.getHighlightsByUrl(u);
        return rows.length;
      }, articleUrl);
      assert.ok(idbHlCount >= 1, `Expected >= 1 highlight mirrored to LocalDb.highlights, got ${idbHlCount}`);

      record('25. Phase 1: Cross-tag anchoring, Tier 2/3/4 restoration, #tags, Color Meanings, Page Summary, Dual-Note bugfix & Library', true);
    } catch (err) {
      record('25. Phase 1: Cross-tag anchoring, Tier 2/3/4 restoration, #tags, Color Meanings, Page Summary, Dual-Note bugfix & Library', false, err.message);
    } finally {
      if (p1Page) await p1Page.close().catch(() => {});
      if (p1Sp) await p1Sp.close().catch(() => {});
    }

    // 26. Phase 2: LocalDb v3 Auto-Archive & Hash Dedup, SensitivePageGuard, Word-Level Diff Drawer (Keep Both v2), Storage Manager & Backup Reminder
    let p2BankPage = null;
    let p2Sp = null;
    let savedV1Id = null;
    try {
      // 26A. Verify /article-v1.html auto-saved 1 deduplicated page_version in LocalDb v3
      const v1List = await sw.evaluate(async (u) => {
        return await LocalDb.getPageVersionsByUrl(u);
      }, articleUrl);
      assert.equal(v1List.length, 1, `Expected exactly 1 hash-deduplicated page_version for ${articleUrl}, got ${v1List.length}`);
      assert.ok(v1List[0].wordCount >= 30 && v1List[0].contentHash && v1List[0].sanitizedHtml.includes('Resilient Web Knowledge Systems'), 'Expected clean sanitized snapshot with wordCount & contentHash');
      savedV1Id = v1List[0].versionId;

      // 26B. Verify SensitivePageGuard blocks auto-archiving on /banking-login.html
      const bankUrl = `${baseUrl}/banking-login.html`;
      p2BankPage = await context.newPage();
      await p2BankPage.goto(bankUrl, { waitUntil: 'domcontentloaded' });
      await p2BankPage.waitForSelector('#pena-floating-corner-host .fc-trigger', { state: 'visible', timeout: 8000 });
      await p2BankPage.waitForTimeout(300);
      await triggerSelectionPopup(p2BankPage, '#bank-p1', 'confidential banking credentials');
      await p2BankPage.locator('#pena-highlighter-overlay-host [data-action="color"][data-color="amber"]').click();
      await p2BankPage.waitForTimeout(500);

      const bankVersions = await sw.evaluate(async (u) => LocalDb.getPageVersionsByUrl(u), bankUrl);
      assert.equal(bankVersions.length, 0, `SensitivePageGuard must block auto-archiving on /banking-login.html, found ${bankVersions.length} versions`);

      // 26C. Trigger non-destructive drift via CHECK_PAGE_VERSION -> open Diff Drawer -> Keep Both (Save v2)
      const driftResp = await sw.evaluate(async (u) => {
        const versions = await LocalDb.getPageVersionsByUrl(u);
        const latest = versions[0];
        const modifiedText = 'When a publisher updates a paragraph on a living webpage, local archival snapshots preserve the revised original wording alongside a clean offline reading copy.';
        const flagged = {
          ...latest,
          driftDetectedAt: Date.now(),
          pendingLiveSnapshot: {
            title: latest.title,
            contentHash: 'sha256_drifted_v2_test_hash',
            plainText: modifiedText,
            sanitizedHtml: `<p>${modifiedText}</p>`,
            blocks: [{ tag: 'p', text: modifiedText }],
            wordCount: 24,
            capturedAt: Date.now()
          }
        };
        await LocalDb.putPageVersion(flagged);
        return flagged.versionId;
      }, articleUrl);
      assert.ok(driftResp, 'Failed seeding drifted snapshot');

      // Also seed a synthetic domain version to verify Per-Site Delete Archive without deleting articleUrl v1/v2
      await sw.evaluate(async () => {
        await LocalDb.putPageVersion({
          versionId: 'pv_delete_site_test',
          versionNumber: 1,
          pageUrl: 'https://disposable-archive.example/post',
          domain: 'disposable-archive.example',
          title: 'Disposable Archive Post',
          wordCount: 50,
          contentHash: 'sha256_disposable',
          plainText: 'Disposable archive text.',
          sanitizedHtml: '<p>Disposable archive text.</p>',
          blocks: [{ tag: 'p', text: 'Disposable archive text.' }],
          capturedAt: Date.now()
        });
      });

      // Seed overdue backup metadata (20 days ago) for Periodic Backup Reminder test
      await sw.evaluate(async () => {
        await chrome.storage.local.set({
          exl_backup_meta: {
            lastBackupAt: Date.now() - 20 * 24 * 60 * 60 * 1000,
            itemCountAtLastBackup: 0,
            snoozedUntil: 0,
            frequencyDays: 14
          }
        });
      });

      p2Sp = await context.newPage();
      await p2Sp.goto(`chrome-extension://${extId}/sidepanel.html`, { waitUntil: 'domcontentloaded' });
      await p2Sp.waitForTimeout(450);

      // Assert Periodic Backup Reminder banner is visible, then snooze it and verify hidden
      await p2Sp.waitForSelector('#sp-backup-reminder:not(.hidden)', { state: 'visible', timeout: 4000 });
      await p2Sp.locator('#btn-sp-backup-snooze').click();
      await p2Sp.waitForTimeout(200);
      assert.equal(await p2Sp.locator('#sp-backup-reminder').evaluate((e) => e.classList.contains('hidden')), true, 'Expected Periodic Backup Reminder hidden after Snooze 7d');

      // Open Highlights -> click Compare Changes on changed card -> verify word-level <ins>/<del> -> Keep Both (v2)
      await p2Sp.locator('#tab-highlights').click();
      await p2Sp.locator('#highlights-scope').selectOption('all');
      await p2Sp.locator('#hl-status-filter').selectOption('changed');
      await p2Sp.waitForTimeout(300);
      await p2Sp.locator('#highlights-list .btn-hl-compare').first().click();
      await p2Sp.waitForSelector('#sp-diff-drawer:not(.hidden)', { state: 'visible', timeout: 4000 });
      const diffCheck = await p2Sp.locator('#sp-diff-render').evaluate((el) => ({
        insCount: el.querySelectorAll('ins.pena-diff-ins').length,
        delCount: el.querySelectorAll('del.pena-diff-del').length
      }));
      assert.ok(diffCheck.insCount >= 1 && diffCheck.delCount >= 1, `Expected word-level <ins> and <del> diff tokens, got ${JSON.stringify(diffCheck)}`);

      await p2Sp.locator('#btn-diff-keep-both').click();
      await p2Sp.waitForTimeout(350);
      const vAfterKeepBoth = await sw.evaluate(async (u) => LocalDb.getPageVersionsByUrl(u), articleUrl);
      assert.equal(vAfterKeepBoth.length, 2, `Expected 2 versions (v1 + v2) after Keep Both, got ${vAfterKeepBoth.length}`);

      // Open Settings -> verify Segmented Storage Bar & Per-Site Delete Archive for disposable-archive.example
      await p2Sp.locator('#btn-open-settings').click();
      await p2Sp.waitForTimeout(450);
      const storageSegments = await p2Sp.locator('#sp-storage-bar .sp-storage-seg').count();
      assert.ok(storageSegments >= 1, `Expected segmented storage bar to render segments, got ${storageSegments}`);
      const delSiteBtn = p2Sp.locator('#sp-storage-sites-list .sp-storage-site-row[data-site-domain="disposable-archive.example"] .btn-purge-site');
      await delSiteBtn.waitFor({ state: 'visible', timeout: 4000 });
      await delSiteBtn.click();
      await p2Sp.waitForTimeout(350);
      const remainingDisposable = await sw.evaluate(async () => LocalDb.getPageVersionsByDomain('disposable-archive.example'));
      assert.equal(remainingDisposable.length, 0, `Expected disposable-archive.example snapshots deleted, found ${remainingDisposable.length}`);

      record('26. Phase 2: Auto-archive + hash dedup, SensitivePageGuard, word-level Diff Drawer (Keep Both v2), Storage Manager & Backup Reminder', true);
    } catch (err) {
      record('26. Phase 2: Auto-archive + hash dedup, SensitivePageGuard, word-level Diff Drawer (Keep Both v2), Storage Manager & Backup Reminder', false, err.message);
    } finally {
      if (p2BankPage) await p2BankPage.close().catch(() => {});
      if (p2Sp) await p2Sp.close().catch(() => {});
    }

    // 27. Phase 3: Offline Reader View (Sepia/Width, Version Diff, Live Highlight Sync), Per-Page MD / CSV / Archival HTML & Zero-AI Daily Recap
    let readerPage = null;
    let p3Sp = null;
    try {
      assert.ok(savedV1Id, 'Requires savedV1Id from Test 26');
      readerPage = await context.newPage();
      const readerErrors = [];
      readerPage.on('pageerror', (e) => readerErrors.push(e.message));
      await readerPage.goto(`chrome-extension://${extId}/reader.html?versionId=${encodeURIComponent(savedV1Id)}`, { waitUntil: 'domcontentloaded' });
      await readerPage.waitForSelector('#reader-title', { state: 'visible', timeout: 5000 });
      await readerPage.waitForTimeout(350);

      const readerInit = await readerPage.evaluate(() => ({
        title: document.getElementById('reader-title')?.textContent?.trim() || '',
        hash: document.getElementById('reader-content-hash')?.textContent?.trim() || '',
        articleText: document.getElementById('reader-article')?.textContent || '',
        versionOptions: document.querySelectorAll('#reader-version-select option').length
      }));
      assert.ok(readerInit.title.includes('Resilient Web Knowledge Systems'), `Expected offline title, got "${readerInit.title}"`);
      assert.ok(readerInit.hash.length >= 8, `Expected provenance hash pill, got "${readerInit.hash}"`);
      assert.ok(readerInit.articleText.includes('Researchers can inspect word-level differences'), 'Expected archived article body in Reader View');
      assert.equal(readerInit.versionOptions, 2, `Expected 2 versions in Reader selector (v1 & v2), got ${readerInit.versionOptions}`);

      // Switch to Sepia theme & Wide width -> reload and verify persistence
      await readerPage.locator('[data-reader-theme-btn="sepia"]').click();
      await readerPage.locator('[data-reader-width-btn="wide"]').click();
      await readerPage.waitForTimeout(250);
      await readerPage.reload({ waitUntil: 'domcontentloaded' });
      await readerPage.waitForTimeout(300);
      const persistedPrefs = await readerPage.evaluate(() => ({
        theme: document.documentElement.getAttribute('data-reader-theme'),
        width: document.documentElement.getAttribute('data-reader-width')
      }));
      assert.deepEqual(persistedPrefs, { theme: 'sepia', width: 'wide' }, `Expected persisted sepia/wide Reader prefs, got ${JSON.stringify(persistedPrefs)}`);

      // Compare Versions inline diff in Reader View
      await readerPage.locator('#reader-compare-btn').click();
      await readerPage.waitForSelector('#reader-diff-panel:not(.hidden)', { state: 'visible', timeout: 3000 });
      const readerDiffHtml = await readerPage.locator('#reader-diff-body').innerHTML();
      assert.ok(readerDiffHtml.includes('pena-diff-ins') || readerDiffHtml.includes('pena-diff-del'), 'Expected inline version diff markup in Reader View');
      await readerPage.locator('#reader-diff-close').click();

      // Highlight inside Reader View and verify sync back to chrome.storage.local + LocalDb.highlights
      const readerSel = await readerPage.evaluate(() => {
        const art = document.getElementById('reader-article');
        const phrase = 'export structured Markdown or self-contained archival HTML';
        const walker = document.createTreeWalker(art, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          const idx = node.nodeValue.indexOf(phrase);
          if (idx >= 0) {
            // Scroll target paragraph into viewport center first so overlay does not auto-hide out-of-viewport
            node.parentElement?.scrollIntoView({ behavior: 'instant', block: 'center' });
            const r = document.createRange();
            r.setStart(node, idx);
            r.setEnd(node, idx + phrase.length);
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(r);
            const rect = r.getBoundingClientRect();
            return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
          }
        }
        return null;
      });
      assert.ok(readerSel, 'Failed selecting text inside #reader-article');
      await readerPage.locator('#reader-article').dispatchEvent('mouseup', { clientX: readerSel.x, clientY: readerSel.y });
      await readerPage.waitForSelector('#pena-highlighter-overlay-host [data-action="color"][data-color="violet"]', { state: 'visible', timeout: 4000 });
      await readerPage.waitForTimeout(220);
      await readerPage.locator('#pena-highlighter-overlay-host [data-action="color"][data-color="violet"]').click();
      await readerPage.waitForTimeout(450);

      const syncedFromReader = await sw.evaluate(async (u) => {
        const all = await chrome.storage.local.get(null);
        const localHls = [];
        for (const [k, raw] of Object.entries(all || {})) {
          if (k.startsWith('exl_highlights_v') && k.endsWith(`_${u}`) && raw && typeof raw === 'object') {
            localHls.push(...(Array.isArray(raw) ? raw : Object.values(raw)));
          }
        }
        const idbHls = await LocalDb.getHighlightsByUrl(u);
        return {
          inLocal: localHls.some((h) => (h.text || '').includes('export structured Markdown')),
          inIdb: idbHls.some((h) => (h.text || '').includes('export structured Markdown'))
        };
      }, articleUrl);
      assert.equal(syncedFromReader.inLocal, true, 'Highlight created in Reader View must sync back to chrome.storage.local');
      assert.equal(syncedFromReader.inIdb, true, 'Highlight created in Reader View must sync back to LocalDb.highlights');

      // Verify Per-Page Markdown, Copy Markdown Quotes, RFC-4180 CSV & Self-Contained Archival HTML builders
      const exportChecks = await readerPage.evaluate(async (u) => {
        const versions = await LocalDb.getPageVersionsByUrl(u);
        const all = await chrome.storage.local.get(null);
        const hls = [];
        for (const [k, raw] of Object.entries(all || {})) {
          if (k.startsWith('exl_highlights_v') && k.endsWith(`_${u}`) && raw && typeof raw === 'object') {
            hls.push(...(Array.isArray(raw) ? raw : Object.values(raw)));
          }
        }
        const summary = await Storage.getPageSummaryNote(u);
        const md = await ExportImport.buildPageMarkdown(u, { title: 'Resilient Web Knowledge Systems', highlights: hls, summaryNote: summary?.content || '' });
        const quotes = ExportImport.formatHighlightsAsMarkdownQuotes(hls);
        const csv = await ExportImport.buildHighlightsCSV(hls);
        const html = ExportImport.buildArchivalHTML({ url: u, title: 'Resilient Web Knowledge Systems', versionRecord: versions[0], highlights: hls, summaryNote: summary?.content || '' });
        return {
          mdHasFrontmatter: md.startsWith('---') && md.includes('url:') && md.includes('Key synthesis:'),
          quotesHasBlockquote: quotes.includes('> '),
          csvHasHeader: csv.startsWith('Date,Title,URL,Domain,Layer,Color Meaning'),
          csvRowCount: csv.split('\r\n').length,
          htmlHasHashAndArticle: html.includes('<!DOCTYPE html>') && html.includes(versions[0].contentHash) && html.includes('Resilient Web Knowledge Systems')
        };
      }, articleUrl);
      assert.equal(exportChecks.mdHasFrontmatter, true, `Per-Page Markdown missing YAML frontmatter or summary: ${JSON.stringify(exportChecks)}`);
      assert.equal(exportChecks.quotesHasBlockquote, true, 'Copy Markdown Quotes missing blockquote syntax');
      assert.equal(exportChecks.csvHasHeader && exportChecks.csvRowCount >= 2, true, `RFC-4180 CSV builder invalid: ${JSON.stringify(exportChecks)}`);
      assert.equal(exportChecks.htmlHasHashAndArticle, true, 'Self-Contained Archival HTML missing content hash or article body');
      assert.equal(readerErrors.length, 0, `reader.html threw errors: ${readerErrors.join('; ')}`);

      // Verify Zero-AI Daily Recap in Side Panel (All Sites scope) + Mark Reviewed updates lastReviewedAt
      p3Sp = await context.newPage();
      await p3Sp.goto(`chrome-extension://${extId}/sidepanel.html`, { waitUntil: 'domcontentloaded' });
      await p3Sp.waitForTimeout(350);
      await p3Sp.locator('#tab-highlights').click();
      await p3Sp.locator('#highlights-scope').selectOption('all');
      await p3Sp.waitForSelector('#sp-daily-recap:not(.hidden)', { state: 'visible', timeout: 4000 });
      const recapRow = p3Sp.locator('#sp-daily-recap-list .sp-recap-item').first();
      await recapRow.waitFor({ state: 'visible', timeout: 3000 });
      const reviewedHlId = await recapRow.getAttribute('data-recap-id');
      await recapRow.locator('.btn-recap-reviewed').click();
      await p3Sp.waitForTimeout(300);

      const reviewedPersisted = await sw.evaluate(async (id) => {
        const all = await chrome.storage.local.get(null);
        for (const [k, v] of Object.entries(all)) {
          if (k.startsWith('exl_highlights_') && v && typeof v === 'object') {
            const list = Array.isArray(v) ? v : Object.values(v);
            const hit = list.find((h) => h && h.id === id);
            if (hit && hit.lastReviewedAt) return true;
          }
        }
        return false;
      }, reviewedHlId);
      assert.equal(reviewedPersisted, true, `Expected Mark Reviewed on Daily Recap to persist lastReviewedAt for ${reviewedHlId}`);

      record('27. Phase 3: Offline Reader View (Sepia/Wide, Diff, Live Highlight Sync), MD/CSV/Archival HTML exports & Zero-AI Daily Recap', true);
    } catch (err) {
      record('27. Phase 3: Offline Reader View (Sepia/Wide, Diff, Live Highlight Sync), MD/CSV/Archival HTML exports & Zero-AI Daily Recap', false, err.message);
    } finally {
      if (readerPage) await readerPage.close().catch(() => {});
      if (p3Sp) await p3Sp.close().catch(() => {});
    }

    // 28. Smart Coexistence Selection-Popup Collision Avoidance (Medium-Style Late Native Popover + Quick-Stamp + Per-Site ⇅ Flip Memory)
    let p28 = null;
    try {
      await sw.evaluate(async () => {
        await chrome.storage.sync.set({ highlighterStyle: 'pill', highlighterEnabled: true });
        await chrome.storage.sync.remove(['exl_popup_site_placement']);
      });

      p28 = await context.newPage();
      await p28.setViewportSize({ width: 1280, height: 800 });
      await p28.goto(`${baseUrl}/article-v1.html`, { waitUntil: 'domcontentloaded' });
      await p28.waitForTimeout(700);

      // Install a simulated Medium.com native selection toolbar (mounts 60ms after pointerup above selection using Top-Layer popover)
      await p28.evaluate(() => {
        const pop = document.createElement('div');
        pop.id = 'medium-native-popover';
        pop.setAttribute('role', 'toolbar');
        pop.setAttribute('popover', 'manual');
        pop.textContent = 'Medium Highlight · Respond · Share';
        pop.style.cssText = 'position:fixed;margin:0;padding:8px 14px;border:none;border-radius:8px;background:#242424;color:#ffffff;font:600 13px sans-serif;height:40px;white-space:nowrap;box-shadow:0 8px 24px rgba(0,0,0,0.35);';
        document.body.appendChild(pop);

        window.__mediumPopoverEnabled = true;
        document.addEventListener('pointerup', () => {
          if (!window.__mediumPopoverEnabled) return;
          const sel = window.getSelection();
          if (!sel || sel.isCollapsed || !sel.rangeCount) return;
          const r = sel.getRangeAt(0).getBoundingClientRect();
          setTimeout(() => {
            if (!window.__mediumPopoverEnabled) return;
            pop.style.left = `${Math.max(12, Math.round(r.left + r.width / 2 - 115))}px`;
            pop.style.top = `${Math.max(12, Math.round(r.top - 50))}px`;
            try { pop.showPopover(); } catch (_) { pop.style.display = 'block'; }
          }, 60);
        });
      });

      // 28A. Morphing Pill auto-flips below selection when Medium's late Top-Layer popup appears above
      await p28.locator('#art-p2').scrollIntoViewIfNeeded();
      await triggerSelectionPopup(p28, '#art-p2', 'local archival snapshots preserve');
      await p28.waitForTimeout(360);

      const pillCoexist = await p28.evaluate(() => {
        const sel = window.getSelection();
        const selRect = sel && sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : null;
        const med = document.getElementById('medium-native-popover');
        const medRect = med ? med.getBoundingClientRect() : null;
        const host = document.getElementById('pena-highlighter-overlay-host');
        const popEl = host?.shadowRoot?.querySelector('.ext-popover');
        const shell = host?.shadowRoot?.querySelector('.pill-shell');
        const pillRect = shell ? shell.getBoundingClientRect() : null;
        const overlaps = Boolean(medRect && pillRect &&
          pillRect.left < medRect.right && pillRect.right > medRect.left &&
          pillRect.top < medRect.bottom && pillRect.bottom > medRect.top);
        return {
          placement: popEl?.dataset?.placement || '',
          isBelowClass: Boolean(shell?.classList.contains('is-below')),
          selBottom: selRect?.bottom || 0,
          pillTop: pillRect?.top || 0,
          medBottom: medRect?.bottom || 0,
          overlaps
        };
      });
      assert.equal(pillCoexist.placement, 'below', `Expected Morphing Pill to auto-flip below Medium popover, got ${JSON.stringify(pillCoexist)}`);
      assert.equal(pillCoexist.isBelowClass, true, 'Expected .pill-shell.is-below class for upward caret');
      assert.ok(pillCoexist.pillTop >= pillCoexist.selBottom + 6, `Expected Pill below selection (${pillCoexist.pillTop} >= ${pillCoexist.selBottom + 6})`);
      assert.equal(pillCoexist.overlaps, false, `Pena Pill must not overlap Medium popover: ${JSON.stringify(pillCoexist)}`);

      // 28B. Quick-Stamp also auto-flips below selection with .stamp-caret and zero overlap
      await sw.evaluate(async () => {
        await chrome.storage.sync.set({ highlighterStyle: 'stamp' });
      });
      await p28.waitForTimeout(220);
      await triggerSelectionPopup(p28, '#art-p3', 'word-level differences');
      await p28.waitForTimeout(360);

      const stampCoexist = await p28.evaluate(() => {
        const hl = document.querySelector('#art-p3 .exl-hl-highlight');
        const hlRect = hl ? hl.getBoundingClientRect() : null;
        const med = document.getElementById('medium-native-popover');
        const medRect = med ? med.getBoundingClientRect() : null;
        const host = document.getElementById('pena-highlighter-overlay-host');
        const popEl = host?.shadowRoot?.querySelector('.ext-popover');
        const toast = host?.shadowRoot?.querySelector('.stamp-toast');
        const caret = host?.shadowRoot?.querySelector('.stamp-caret');
        const toastRect = toast ? toast.getBoundingClientRect() : null;
        const overlaps = Boolean(medRect && toastRect &&
          toastRect.left < medRect.right && toastRect.right > medRect.left &&
          toastRect.top < medRect.bottom && toastRect.bottom > medRect.top);
        return {
          placement: popEl?.dataset?.placement || '',
          isBelowClass: Boolean(toast?.classList.contains('is-below')),
          hasCaret: Boolean(caret),
          hlBottom: hlRect?.bottom || 0,
          toastTop: toastRect?.top || 0,
          overlaps
        };
      });
      assert.equal(stampCoexist.placement, 'below', `Expected Quick-Stamp to auto-flip below Medium popover, got ${JSON.stringify(stampCoexist)}`);
      assert.equal(stampCoexist.isBelowClass && stampCoexist.hasCaret, true, `Expected .stamp-toast.is-below with .stamp-caret: ${JSON.stringify(stampCoexist)}`);
      assert.ok(stampCoexist.toastTop >= stampCoexist.hlBottom + 6, `Expected Quick-Stamp below highlight (${stampCoexist.toastTop} >= ${stampCoexist.hlBottom + 6})`);
      assert.equal(stampCoexist.overlaps, false, `Quick-Stamp must not overlap Medium popover: ${JSON.stringify(stampCoexist)}`);

      // Undo the Quick-Stamp highlight
      await p28.locator('#pena-highlighter-overlay-host .stamp-toast [data-action="undo"]').click();
      await p28.waitForTimeout(200);

      // 28C. Per-site ⇅ Flip memory persists across reload even without an obstacle
      await sw.evaluate(async () => {
        await chrome.storage.sync.set({ highlighterStyle: 'pill' });
      });
      await p28.evaluate(() => {
        window.__mediumPopoverEnabled = false;
        const med = document.getElementById('medium-native-popover');
        if (med) {
          try { med.hidePopover(); } catch (_) {}
          med.remove();
        }
      });
      await p28.waitForTimeout(220);

      await triggerSelectionPopup(p28, '#art-p2', 'clean offline reading copy');
      await p28.waitForTimeout(200);
      const beforeFlip = await p28.evaluate(() => document.getElementById('pena-highlighter-overlay-host')?.shadowRoot?.querySelector('.ext-popover')?.dataset?.placement);
      assert.equal(beforeFlip, 'above', `Expected default placement above when clear, got "${beforeFlip}"`);

      await p28.locator('#pena-highlighter-overlay-host [data-action="flip-placement"]').click();
      await p28.waitForTimeout(220);
      const afterFlip = await p28.evaluate(() => document.getElementById('pena-highlighter-overlay-host')?.shadowRoot?.querySelector('.ext-popover')?.dataset?.placement);
      assert.equal(afterFlip, 'below', `Expected immediate flip to below after clicking ⇅, got "${afterFlip}"`);

      const savedSitePref = await sw.evaluate(async () => {
        const res = await chrome.storage.sync.get(['exl_popup_site_placement']);
        return res.exl_popup_site_placement || {};
      });
      assert.equal(savedSitePref['127.0.0.1'], 'below', `Expected per-site placement "below" persisted for 127.0.0.1, got ${JSON.stringify(savedSitePref)}`);

      // Reload page and confirm Pena remembers 'below' from frame 0
      await p28.reload({ waitUntil: 'domcontentloaded' });
      await p28.waitForTimeout(650);
      await triggerSelectionPopup(p28, '#art-p2', 'clean offline reading copy');
      await p28.waitForTimeout(180);
      const afterReloadPlacement = await p28.evaluate(() => document.getElementById('pena-highlighter-overlay-host')?.shadowRoot?.querySelector('.ext-popover')?.dataset?.placement);
      assert.equal(afterReloadPlacement, 'below', `Expected persisted below placement after reload, got "${afterReloadPlacement}"`);

      await sw.evaluate(async () => {
        await chrome.storage.sync.remove(['exl_popup_site_placement']);
      });

      record('28. Smart Coexistence Selection-Popup Collision Avoidance (Medium Popover, Quick-Stamp & Per-Site ⇅ Flip)', true);
    } catch (err) {
      record('28. Smart Coexistence Selection-Popup Collision Avoidance (Medium Popover, Quick-Stamp & Per-Site ⇅ Flip)', false, err.message);
    } finally {
      if (p28) await p28.close().catch(() => {});
    }

    // 29. Video Studio Mode (#cp-v3-studio-modal): Tools, Inline Text, Time Windows, Even Crop, Shots Bridge, GIF89a, Save Copy & Zero Double-Burn Update
    let sp29 = null;
    let studioTab = null;
    try {
      // 29A. Strict MV3 CSP & Non-Blocking UI Static Audit on Video Studio files
      const vpHtmlSrc = fs.readFileSync(path.join(ROOT_DIR, 'video-player.html'), 'utf8');
      const vsJsSrc = fs.readFileSync(path.join(ROOT_DIR, 'modules', 'videoStudio.js'), 'utf8');
      assert.equal(/\son(?:click|input|change|keydown)\s*=/i.test(vpHtmlSrc), false, 'video-player.html must contain 0 inline event handlers');
      assert.equal(/\b(?:window\.)?(?:prompt|confirm)\s*\(/.test(vsJsSrc), false, 'modules/videoStudio.js must not call blocking prompt() or confirm()');

      // 29B. Open Side Panel Videos tab, verify auto-open setting, synthesize a genuine multi-frame WebM Blob into LocalDb
      sp29 = await context.newPage();
      await sp29.goto(`chrome-extension://${extId}/sidepanel.html?tab=recorded`, { waitUntil: 'domcontentloaded' });
      await sp29.waitForTimeout(350);

      const autoToggle = sp29.locator('#toggle-auto-video-studio');
      assert.equal(await autoToggle.count(), 1, 'Expected #toggle-auto-video-studio checkbox in Videos tab');
      await autoToggle.check();
      await sp29.waitForTimeout(200);
      const savedAutoPref = await sw.evaluate(async () => (await chrome.storage.sync.get(['exl_video_studio_prefs'])).exl_video_studio_prefs);
      assert.equal(savedAutoPref?.autoOpenOnStop, true, `Expected exl_video_studio_prefs.autoOpenOnStop=true, got ${JSON.stringify(savedAutoPref)}`);
      await autoToggle.uncheck();
      await sp29.waitForTimeout(150);

      const seededId = `rec_studio_${Date.now()}`;
      const seededKey = await sp29.evaluate(async (recId) => {
        const c = document.createElement('canvas');
        c.width = 320;
        c.height = 180;
        const ctx = c.getContext('2d');
        const stream = c.captureStream(24);
        const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8') ? 'video/webm;codecs=vp8' : 'video/webm';
        const mr = new MediaRecorder(stream, { mimeType: mime });
        const chunks = [];
        mr.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };
        const stopped = new Promise((r) => { mr.onstop = r; });
        mr.start(100);
        let frame = 0;
        const timer = setInterval(() => {
          ctx.fillStyle = frame % 2 === 0 ? '#1e1b4b' : '#312e81';
          ctx.fillRect(0, 0, 320, 180);
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(20 + (frame * 14) % 240, 50, 48, 48);
          frame += 1;
        }, 45);
        await new Promise((r) => setTimeout(r, 950));
        clearInterval(timer);
        mr.stop();
        await stopped;
        stream.getTracks().forEach((t) => t.stop());

        const blob = new Blob(chunks, { type: 'video/webm' });
        const poster = c.toDataURL('image/jpeg', 0.7);
        const url = 'http://127.0.0.1/video-studio-test';
        await LocalDb.saveRecordingBlob({
          id: recId,
          blob,
          poster,
          timestamp: Date.now(),
          url,
          durationMs: 1000,
          sizeBytes: blob.size,
          mimeType: 'video/webm',
          fileExt: 'webm',
          layerId: 'default'
        });
        const storageKey = `exl_recordings_v1_default_http___127_0_0_1_video_studio_test_${recId}`;
        await chrome.storage.local.set({
          [storageKey]: {
            id: recId,
            title: 'Studio E2E Source Clip',
            poster,
            timestamp: Date.now(),
            url,
            durationMs: 1000,
            sizeBytes: blob.size,
            mimeType: 'video/webm',
            fileExt: 'webm',
            layerId: 'default',
            hasIdbBlob: true
          }
        });
        return storageKey;
      }, seededId);

      await sp29.waitForTimeout(400);
      const studioCard = sp29.locator(`.recording-card[data-recording-id="${seededId}"]`);
      await studioCard.waitFor({ state: 'visible', timeout: 5000 });
      const editStudioBtn = studioCard.locator('[data-act="edit-studio"]');
      assert.equal(await editStudioBtn.count(), 1, 'Expected Edit in Video Studio button on Side Panel Videos card');
      assert.equal(await editStudioBtn.locator('svg').count(), 1, 'Expected monochrome SVG icon on Edit in Video Studio button');

      // Launch Video Studio tab via Side Panel card
      const studioErrors = [];
      const [openedTab] = await Promise.all([
        context.waitForEvent('page', { timeout: 6000 }),
        editStudioBtn.click()
      ]);
      studioTab = openedTab;
      studioTab.on('pageerror', (e) => studioErrors.push(e.message));
      studioTab.on('console', (m) => { if (m.type() === 'error') studioErrors.push(m.text()); });
      await studioTab.waitForLoadState('domcontentloaded');
      await studioTab.waitForSelector('#cp-v3-studio-modal.open', { state: 'visible', timeout: 8000 });
      await studioTab.waitForTimeout(450);

      // 29C. Exercise Arrow, Callout, Inline Text (no prompt), Per-Shape Time Range, Blur PII, and Even-Dimension Video Crop
      const canvasBox = await studioTab.locator('#cp-v3-main-canvas').boundingBox();
      assert.ok(canvasBox && canvasBox.width > 100 && canvasBox.height > 60, 'Expected visible #cp-v3-main-canvas');

      // Draw Arrow
      await studioTab.locator('#cp-v3-studio-modal [data-tool="arrow"]').click();
      await studioTab.mouse.move(canvasBox.x + 30, canvasBox.y + 30);
      await studioTab.mouse.down();
      await studioTab.mouse.move(canvasBox.x + 120, canvasBox.y + 70, { steps: 4 });
      await studioTab.mouse.up();

      // Stamp Callout ①
      await studioTab.locator('#cp-v3-studio-modal [data-tool="callout"]').click();
      await studioTab.mouse.click(canvasBox.x + 160, canvasBox.y + 60);

      // Insert Inline Text without blocking prompt()
      let promptTriggered = false;
      studioTab.on('dialog', (d) => { promptTriggered = true; d.dismiss().catch(() => {}); });
      await studioTab.locator('#cp-v3-studio-modal [data-tool="text"]').click();
      await studioTab.mouse.click(canvasBox.x + 80, canvasBox.y + 110);
      await studioTab.waitForSelector('#cp-v3-inline-text-wrap.visible', { state: 'visible', timeout: 3000 });
      await studioTab.locator('#inp-cp-v3-inline-text').fill('Studio Inline Note');
      await studioTab.locator('#inp-cp-v3-inline-text').press('Enter');
      await studioTab.waitForTimeout(150);
      assert.equal(promptTriggered, false, 'Text tool must use inline input instead of window.prompt()');

      // Set Per-Shape Time Range on the selected Text shape
      await studioTab.waitForSelector('#cp-v3-shape-timing.visible', { state: 'visible', timeout: 3000 });
      await studioTab.locator('#btn-cp-v3-shape-range').click();
      await studioTab.locator('#btn-cp-v3-shape-plus3').click();
      await studioTab.waitForTimeout(120);

      // Draw Blur PII box and verify Blur subbar
      await studioTab.locator('#cp-v3-studio-modal [data-tool="blur"]').click();
      await studioTab.waitForSelector('#cp-v3-subbar.visible', { state: 'visible', timeout: 2000 });
      await studioTab.mouse.move(canvasBox.x + 200, canvasBox.y + 80);
      await studioTab.mouse.down();
      await studioTab.mouse.move(canvasBox.x + 270, canvasBox.y + 130, { steps: 4 });
      await studioTab.mouse.up();

      const shapesCheck = await studioTab.evaluate(() => ({
        count: window.PenaVideoStudio.shapes.length,
        hasInlineText: window.PenaVideoStudio.shapes.some((s) => s.tool === 'text' && s.text === 'Studio Inline Note' && s.timeMode === 'range'),
        hasBlur: window.PenaVideoStudio.shapes.some((s) => s.tool === 'blur'),
        hasCallout: window.PenaVideoStudio.shapes.some((s) => s.tool === 'callout' && s.number === 1)
      }));
      assert.equal(shapesCheck.count, 4, `Expected 4 shapes (arrow, callout, text, blur), got ${JSON.stringify(shapesCheck)}`);
      assert.ok(shapesCheck.hasInlineText && shapesCheck.hasBlur && shapesCheck.hasCallout, `Unexpected shapes state: ${JSON.stringify(shapesCheck)}`);

      // Crop Video & verify even pixel dimensions
      await studioTab.locator('#cp-v3-studio-modal [data-tool="crop"]').click();
      await studioTab.mouse.move(canvasBox.x + 20, canvasBox.y + 15);
      await studioTab.mouse.down();
      await studioTab.mouse.move(canvasBox.x + 225, canvasBox.y + 143, { steps: 4 });
      await studioTab.mouse.up();
      await studioTab.waitForSelector('#cp-v3-crop-bar.visible', { state: 'visible', timeout: 3000 });
      await studioTab.locator('#btn-cp-v3-apply-crop').click();
      await studioTab.waitForTimeout(150);

      const cropCheck = await studioTab.evaluate(() => {
        const c = document.getElementById('cp-v3-main-canvas');
        return { w: c.width, h: c.height, evenW: c.width % 2 === 0, evenH: c.height % 2 === 0, hasCrop: Boolean(window.PenaVideoStudio.videoCrop) };
      });
      assert.ok(cropCheck.hasCrop && cropCheck.evenW && cropCheck.evenH && cropCheck.w < 320, `Expected even-aligned cropped canvas < 320px wide, got ${JSON.stringify(cropCheck)}`);

      // 29D. Save Frame to Shots + Save Motion-JPEG Storyboard to Shots + GIF89a + Save as Copy + Update Original (Zero Double-Burn)
      await studioTab.locator('#btn-cp-v3-save-frame-shot').click();
      await studioTab.waitForTimeout(350);

      await studioTab.locator('#cp-v3-format-bar [data-format="jpeg"]').click();
      await studioTab.locator('#btn-cp-v3-save-copy').click();
      await studioTab.waitForSelector('#cp-v3-busy-overlay.visible', { state: 'detached', timeout: 10000 }).catch(() => {});
      await studioTab.waitForTimeout(450);

      const shotsSaved = await sw.evaluate(async () => {
        const all = await chrome.storage.local.get(null);
        const shots = Object.entries(all).filter(([k]) => k.startsWith('exl_screenshots_v1_')).map(([k, v]) => ({ key: k, ...v }));
        return {
          frameShot: shots.find((s) => s.captureMode === 'video-frame') || null,
          stripShot: shots.find((s) => s.captureMode === 'video-storyboard') || null
        };
      });
      assert.ok(shotsSaved.frameShot && shotsSaved.frameShot.dataUrl?.startsWith('data:image/png'), 'Expected Save Frame to Shots to persist video-frame PNG');
      assert.ok(shotsSaved.stripShot && shotsSaved.stripShot.dataUrl?.startsWith('data:image/jpeg'), 'Expected Motion Strip save to persist video-storyboard JPEG');

      // Verify GIF89a export directly from Video Studio
      const studioGifValid = await studioTab.evaluate(async () => {
        const blob = await window.PenaVideoStudio.encodeVideoToGifBlob();
        const buf = new Uint8Array(await blob.arrayBuffer());
        const hdr = String.fromCharCode(...buf.slice(0, 6));
        return hdr === 'GIF89a' && buf[buf.length - 1] === 0x3b && buf.length > 200;
      });
      assert.equal(studioGifValid, true, 'Expected Video Studio GIF export to produce valid GIF89a binary');

      // Save as New Copy (WebM) -> preserves original + creates new LocalDb & storage copy
      await studioTab.bringToFront();
      await studioTab.locator('#cp-v3-format-bar [data-format="webm"]').click();
      await studioTab.locator('#btn-cp-v3-save-copy').click();
      await studioTab.waitForTimeout(80);
      await studioTab.waitForFunction(() => !window.PenaVideoStudio.isEncoding, { timeout: 20000 });
      await studioTab.waitForTimeout(250);
      const copyLastErr = await studioTab.evaluate(() => window.PenaVideoStudio.lastError || null);
      assert.equal(copyLastErr, null, `Save as Copy recorded error: ${copyLastErr}`);

      const copyCheck = await sw.evaluate(async (origId) => {
        const all = await chrome.storage.local.get(null);
        const recs = Object.entries(all).filter(([k]) => k.startsWith('exl_recordings_v1_')).map(([k, v]) => ({ key: k, ...v }));
        const copy = recs.find((r) => r.editedFromId === origId);
        const orig = recs.find((r) => r.id === origId);
        const copyIdb = copy ? await LocalDb.getRecordingBlob(copy.id) : null;
        return {
          hasOrig: Boolean(orig),
          copyKey: copy?.key || null,
          copyId: copy?.id || null,
          copyHasBlob: Boolean(copyIdb && copyIdb.blob instanceof Blob && copyIdb.blob.size > 0),
          copyHasPoster: Boolean(copy?.poster && copy.poster.startsWith('data:image/jpeg'))
        };
      }, seededId);
      assert.ok(copyCheck.hasOrig && copyCheck.copyId && copyCheck.copyHasBlob && copyCheck.copyHasPoster, `Save as Copy check failed: ${JSON.stringify(copyCheck)}`);

      // Update Original (WebM) -> updates original in-place and resets shapes/crop to prevent double-burn
      await studioTab.locator('#btn-cp-v3-overwrite').click();
      await studioTab.waitForTimeout(80);
      await studioTab.waitForFunction(() => !window.PenaVideoStudio.isEncoding, { timeout: 20000 });
      await studioTab.waitForTimeout(250);
      const overwriteLastErr = await studioTab.evaluate(() => window.PenaVideoStudio.lastError || null);
      assert.equal(overwriteLastErr, null, `Update Original recorded error: ${overwriteLastErr}`);

      const overwriteCheck = await studioTab.evaluate(() => ({
        shapesAfterOverwrite: window.PenaVideoStudio.shapes.length,
        cropAfterOverwrite: window.PenaVideoStudio.videoCrop
      }));
      assert.equal(overwriteCheck.shapesAfterOverwrite, 0, 'Update Original must clear shapes after baking to prevent double-burn');
      assert.equal(overwriteCheck.cropAfterOverwrite, null, 'Update Original must clear videoCrop after baking');

      // Verify Side Panel Shots tab live-synced the video-frame & video-storyboard captures
      await sp29.locator('#tab-captured').click();
      await sp29.waitForTimeout(300);
      const spShotText = await sp29.locator('#captured-list').innerText();
      assert.ok(spShotText.includes('video-storyboard') || spShotText.includes('Storyboard'), `Expected live-synced Storyboard card in Side Panel Shots, got "${spShotText.slice(0, 160)}"`);

      assert.equal(studioErrors.length, 0, `Video Studio threw errors: ${studioErrors.join('; ')}`);

      // Clean up test recordings & screenshots
      await sw.evaluate(async ({ origKey, origId, copyKey, copyId, frameKey, stripKey }) => {
        const toRemove = [origKey, copyKey, frameKey, stripKey].filter(Boolean);
        if (toRemove.length) await chrome.storage.local.remove(toRemove);
        if (origId) await LocalDb.deleteRecordingBlob(origId).catch(() => {});
        if (copyId) await LocalDb.deleteRecordingBlob(copyId).catch(() => {});
      }, {
        origKey: seededKey,
        origId: seededId,
        copyKey: copyCheck.copyKey,
        copyId: copyCheck.copyId,
        frameKey: shotsSaved.frameShot?.key || null,
        stripKey: shotsSaved.stripShot?.key || null
      });

      record('29. Video Studio Mode (#cp-v3-studio-modal): Tools, Inline Text, Time Windows, Even Crop, Shots Bridge, GIF89a & Save Copy/Overwrite', true);
    } catch (err) {
      record('29. Video Studio Mode (#cp-v3-studio-modal): Tools, Inline Text, Time Windows, Even Crop, Shots Bridge, GIF89a & Save Copy/Overwrite', false, err.message);
    } finally {
      if (studioTab) await studioTab.close().catch(() => {});
      if (sp29) await sp29.close().catch(() => {});
    }

    // 30. Enhanced Safe Browsing & MV3 Security Hardening (v1.1.1):
    // Strict outbound-blocked CSP, dataUrlToBlob/isSafeHttpOrExtUrl, XSS sink escaping,
    // zero blocking confirm() with Undo restore, hidden .ai-tools, and SW recording state mutex
    let sp30 = null;
    try {
      const m30 = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'manifest.json'), 'utf8'));
      const csp30 = m30.content_security_policy?.extension_pages || '';
      assert.ok(csp30.includes("connect-src 'self' data: blob:"), `Expected strict connect-src in CSP, got "${csp30}"`);
      assert.ok(csp30.includes("object-src 'none'"), `Expected object-src 'none' in CSP, got "${csp30}"`);
      assert.ok(csp30.includes("base-uri 'none'"), `Expected base-uri 'none' in CSP, got "${csp30}"`);
      assert.ok(csp30.includes("form-action 'none'"), `Expected form-action 'none' in CSP, got "${csp30}"`);
      assert.ok(csp30.includes("frame-ancestors 'none'"), `Expected frame-ancestors 'none' in CSP, got "${csp30}"`);

      const xssHlId = `hl_xss_test_${Date.now()}`;
      const xssUrl = 'https://example.com/?q=<img src=x onerror="window.__penaXss=1">';
      const xssKey = `exl_highlights_v2_default_${xssUrl}`;
      await sw.evaluate(async ({ k, id, url }) => {
        await chrome.storage.local.set({
          [k]: [{
            id,
            text: 'Safe highlight quote with <script>window.__penaXss=2</script>',
            colorId: 4,
            colorKey: 'amber',
            url,
            layerId: 'default',
            timestamp: Date.now()
          }]
        });
      }, { k: xssKey, id: xssHlId, url: xssUrl });

      sp30 = await context.newPage();
      let dialogTriggered30 = false;
      sp30.on('dialog', (d) => { dialogTriggered30 = true; d.dismiss().catch(() => {}); });
      await sp30.goto(`chrome-extension://${extId}/sidepanel.html`);
      await sp30.waitForLoadState('domcontentloaded');
      await sp30.waitForTimeout(300);

      // 30a. Verify CSP blocks outbound https:// fetch while permitting 'self' local asset
      const cspProbe = await sp30.evaluate(async () => {
        let externalBlocked = false;
        try {
          await fetch('https://example.com/pena-csp-probe');
        } catch (_) {
          externalBlocked = true;
        }
        const selfRes = await fetch(chrome.runtime.getURL('preact-modules/lib/countries-110m.json'));
        const selfOk = selfRes.ok;

        const pngBlob = PenaV2.dataUrlToBlob('data:image/png;base64,iVBORw0KGgo=', /^image\//i);
        const webmBlob = PenaV2.dataUrlToBlob('data:video/webm;codecs=vp9,opus;base64,GkXfo0Ag', /^video\//i);
        let nonDataRejected = false;
        try {
          PenaV2.dataUrlToBlob('https://evil.example/beacon.png', /^image\//i);
        } catch (_) {
          nonDataRejected = true;
        }
        return {
          externalBlocked,
          selfOk,
          pngBlobOk: pngBlob instanceof Blob && pngBlob.type === 'image/png' && pngBlob.size === 8 && webmBlob instanceof Blob && webmBlob.type === 'video/webm' && webmBlob.size === 6,
          nonDataRejected,
          httpAllowed: PenaV2.isSafeHttpOrExtUrl('https://example.com/article'),
          jsBlocked: !PenaV2.isSafeHttpOrExtUrl('javascript:alert(1)'),
          fileBlocked: !PenaV2.isSafeHttpOrExtUrl('file:///etc/passwd'),
          cssFallback: PenaV2.isSafeCssColor('red; background:url(https://evil.example)') === '#fde047',
          aiHidden: document.querySelector('.ai-tools')?.classList.contains('hidden') === true
        };
      });
      assert.equal(cspProbe.externalBlocked, true, 'CSP connect-src must block outbound https:// fetch from extension pages');
      assert.equal(cspProbe.selfOk, true, 'CSP connect-src must still permit self-origin countries-110m.json');
      assert.equal(cspProbe.pngBlobOk, true, 'PenaV2.dataUrlToBlob must decode valid PNG data URLs');
      assert.equal(cspProbe.nonDataRejected, true, 'PenaV2.dataUrlToBlob must reject non-data URLs');
      assert.equal(cspProbe.httpAllowed && cspProbe.jsBlocked && cspProbe.fileBlocked, true, `URL allowlist check failed: ${JSON.stringify(cspProbe)}`);
      assert.equal(cspProbe.cssFallback, true, 'PenaV2.isSafeCssColor must reject CSS injection values');
      assert.equal(cspProbe.aiHidden, true, '.ai-tools must remain hidden when Chrome Built-in AI is unavailable');

      // 30b. Verify XSS payload renders inertly and Undo delete works with 0 blocking confirm() dialogs
      await sp30.locator('#tab-highlights').click();
      await sp30.locator('#highlights-scope').selectOption('all');
      await sp30.waitForTimeout(300);

      const xssCheck = await sp30.evaluate((id) => {
        const card = document.querySelector(`.hl-card[data-highlight-id="${id}"]`);
        return {
          cardFound: Boolean(card),
          xssRan: Boolean(window.__penaXss),
          injectedImgs: card ? card.querySelectorAll('img').length : -1
        };
      }, xssHlId);
      assert.equal(xssCheck.cardFound, true, 'Seeded XSS test highlight card should render in Side Panel');
      assert.equal(xssCheck.xssRan, false, 'Crafted XSS payload in highlight URL/text must never execute');
      assert.equal(xssCheck.injectedImgs, 0, 'Crafted <img> tag in highlight URL must be escaped as text');

      await sp30.locator(`.hl-card[data-highlight-id="${xssHlId}"] .btn-hl-del`).click();
      await sp30.waitForTimeout(250);
      assert.equal(dialogTriggered30, false, 'Deleting a highlight in Side Panel must not trigger blocking window.confirm()');

      const deletedState = await sw.evaluate(async (k) => {
        const res = await chrome.storage.local.get([k]);
        return Array.isArray(res[k]) ? res[k].length : -1;
      }, xssKey);
      assert.equal(deletedState, 0, 'Highlight should be deleted immediately before Undo');

      await sp30.locator('#sp-status-toast button', { hasText: 'Undo' }).click();
      await sp30.waitForTimeout(250);
      const restoredState = await sw.evaluate(async (k) => {
        const res = await chrome.storage.local.get([k]);
        return Array.isArray(res[k]) ? res[k].length : -1;
      }, xssKey);
      assert.equal(restoredState, 1, 'Clicking Undo on non-blocking delete toast must restore highlight');

      // 30c. Verify SW recording transition mutex rejects concurrent START_TAB_RECORDING
      await sw.evaluate(async () => {
        await chrome.storage.session.set({ penaRecordingState: { state: 'starting', updatedAt: Date.now() } });
      });
      const lockResp = await sp30.evaluate(async () => {
        return await chrome.runtime.sendMessage({ type: 'START_TAB_RECORDING', tabId: 1 });
      });
      assert.equal(lockResp?.success, false, 'Concurrent START_TAB_RECORDING while starting must be rejected');
      assert.equal(lockResp?.fallbackAllowed, false, 'Rejected concurrent START_TAB_RECORDING should not trigger fallback dialog');

      await sw.evaluate(async (k) => {
        await chrome.storage.session.set({ penaRecordingState: { state: 'idle', updatedAt: Date.now() } });
        await chrome.storage.local.remove([k]);
      }, xssKey);

      record('30. Enhanced Safe Browsing & MV3 Security Hardening (v1.1.1): Outbound CSP, Zero-Fetch Blob, XSS Escaping, Undo Delete & SW Lock', true);
    } catch (err) {
      record('30. Enhanced Safe Browsing & MV3 Security Hardening (v1.1.1): Outbound CSP, Zero-Fetch Blob, XSS Escaping, Undo Delete & SW Lock', false, err.message);
    } finally {
      if (sp30) await sp30.close().catch(() => {});
    }

    // 31. Gmail & Hybrid-Surface Per-Highlight Polarity, WCAG Contrast Guard & Dynamic Host Theme Sync
    let hybridPage = null;
    try {
      const hybridUrl = `${baseUrl}/hybrid-gmail.html`;
      await sw.evaluate(async () => {
        await chrome.storage.sync.set({
          highlighterStyle: 'pill',
          tm_global_mode: 'auto',
          tm_site_overrides: {},
          hl_palette_polarity_overrides: {}
        });
      });

      hybridPage = await context.newPage();
      await hybridPage.goto(hybridUrl, { waitUntil: 'domcontentloaded' });
      await hybridPage.waitForTimeout(700);

      const triggerHighlight = async (selector, phrase) => {
        await selectPhrase(hybridPage, selector, phrase);
        await hybridPage.evaluate(() => {
          const sel = window.getSelection();
          const rect = sel.getRangeAt(0).getBoundingClientRect();
          document.dispatchEvent(new PointerEvent('pointerup', {
            bubbles: true,
            clientX: rect.left + 20,
            clientY: rect.top + 6
          }));
        });
        await hybridPage.waitForSelector('#pena-highlighter-overlay-host [data-action="color"][data-color="amber"]', { state: 'visible', timeout: 5000 });
        const swatch = hybridPage.locator('#pena-highlighter-overlay-host [data-action="color"][data-color="amber"]').first();
        await swatch.click();
        await hybridPage.waitForTimeout(220);
      };

      // 31a. Highlight black body text & blue link inside white Gmail card on dark outer #202124 shell
      await triggerHighlight('#gmail-email-p', 'Quarterly budget approved');
      await triggerHighlight('#gmail-email-link', 'Finance Operations Portal');
      // 31b. Highlight inside dark <pre><code> nested inside the white Gmail card
      await triggerHighlight('#dark-code-block', 'production-cluster-west');
      // 31c. Highlight inside transparent email pane over sibling white backdrop (occluded dark body guard)
      await triggerHighlight('#sibling-email-p', 'Transparent sibling sheet');
      // 31d. Highlight inside mid-light silver card (#A0A0A0, lum ~0.35, dark ink)
      await triggerHighlight('#mid-gray-p', 'Silver card surface');
      // 31e. Highlight inside outer dark shell region to verify live host-theme toggle later
      await triggerHighlight('#dynamic-theme-p', 'Outer shell paragraph');

      const inspectSpan = async (containerSel) => {
        return await hybridPage.evaluate((sel) => {
          const span = document.querySelector(`${sel} .exl-hl-highlight`);
          if (!span) return null;
          const cs = getComputedStyle(span);
          const parseRgb = (s) => {
            const m = s.match(/rgba?\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\s*\)/i);
            return m ? { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] !== undefined ? Number(m[4]) : 1 } : null;
          };
          const relLum = ({ r, g, b }) => {
            const lin = (c) => {
              const v = c / 255;
              return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
            };
            return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
          };
          const fg = parseRgb(cs.color);
          const bg = parseRgb(cs.backgroundColor);
          return {
            polarity: span.dataset.hlPolarity || '',
            color: cs.color,
            bg: cs.backgroundColor,
            fgLum: fg ? relLum(fg) : -1,
            bgAlpha: bg ? bg.a : -1,
            inlineColor: span.style.color || ''
          };
        }, containerSel);
      };

      const gmailSpan = await inspectSpan('#gmail-email-p');
      assert.ok(gmailSpan, 'Expected highlight span in #gmail-email-p');
      assert.equal(gmailSpan.polarity, 'light', `Gmail white card must detect light polarity, got ${JSON.stringify(gmailSpan)}`);
      assert.ok(gmailSpan.fgLum < 0.15, `Gmail white card text must stay dark (NOT white #F8FAFC), got ${JSON.stringify(gmailSpan)}`);
      assert.equal(gmailSpan.bgAlpha, 1, `Gmail light highlight must use solid pastel background, got ${JSON.stringify(gmailSpan)}`);

      const linkSpan = await inspectSpan('#gmail-email-link');
      assert.ok(linkSpan, 'Expected highlight span in #gmail-email-link');
      assert.equal(linkSpan.polarity, 'light', `Gmail link must detect light polarity, got ${JSON.stringify(linkSpan)}`);
      assert.equal(linkSpan.color, 'rgb(17, 85, 204)', `Gmail blue link color #1155cc should be preserved, got ${JSON.stringify(linkSpan)}`);

      const codeSpan = await inspectSpan('#dark-code-block');
      assert.ok(codeSpan, 'Expected highlight span in #dark-code-block');
      assert.equal(codeSpan.polarity, 'dark', `Dark <pre> block inside white card must detect dark polarity, got ${JSON.stringify(codeSpan)}`);
      assert.ok(codeSpan.fgLum > 0.60, `Dark <pre> highlight text must stay bright/readable, got ${JSON.stringify(codeSpan)}`);
      assert.ok(codeSpan.bgAlpha < 0.5 && codeSpan.bgAlpha > 0.2, `Dark <pre> highlight should use translucent dark-mode backdrop, got ${JSON.stringify(codeSpan)}`);

      const siblingSpan = await inspectSpan('#sibling-email-p');
      assert.ok(siblingSpan, 'Expected highlight span in #sibling-email-p');
      assert.equal(siblingSpan.polarity, 'light', `Transparent email over sibling white sheet must detect light via occluded-shell guard, got ${JSON.stringify(siblingSpan)}`);
      assert.ok(siblingSpan.fgLum < 0.15, `Sibling white sheet text must remain dark, got ${JSON.stringify(siblingSpan)}`);

      const midGraySpan = await inspectSpan('#mid-gray-p');
      assert.ok(midGraySpan, 'Expected highlight span in #mid-gray-p');
      assert.equal(midGraySpan.polarity, 'light', `Mid-light #A0A0A0 card with dark ink must detect light polarity, got ${JSON.stringify(midGraySpan)}`);
      assert.ok(midGraySpan.fgLum < 0.15, `Mid-light card text must remain dark, got ${JSON.stringify(midGraySpan)}`);

      const outerBefore = await inspectSpan('#dynamic-theme-p');
      assert.ok(outerBefore, 'Expected highlight span in #dynamic-theme-p');
      assert.equal(outerBefore.polarity, 'dark', `Outer dark shell highlight should start dark, got ${JSON.stringify(outerBefore)}`);

      // 31f. Reload page and verify persisted highlights restore with their exact per-container polarities
      await hybridPage.reload({ waitUntil: 'domcontentloaded' });
      await hybridPage.waitForTimeout(800);
      const gmailReloaded = await inspectSpan('#gmail-email-p');
      const codeReloaded = await inspectSpan('#dark-code-block');
      assert.equal(gmailReloaded?.polarity, 'light', `Reloaded Gmail white card highlight must stay light, got ${JSON.stringify(gmailReloaded)}`);
      assert.ok(gmailReloaded && gmailReloaded.fgLum < 0.15, `Reloaded Gmail highlight must keep dark text, got ${JSON.stringify(gmailReloaded)}`);
      assert.equal(codeReloaded?.polarity, 'dark', `Reloaded dark <pre> highlight must stay dark, got ${JSON.stringify(codeReloaded)}`);
      assert.ok(codeReloaded && codeReloaded.fgLum > 0.60, `Reloaded dark <pre> highlight must keep light text, got ${JSON.stringify(codeReloaded)}`);

      // Confirm zero false ThemeMismatchPrompt card appeared on hybrid page
      const falsePromptCount = await hybridPage.evaluate(() => {
        const host = document.querySelector('[data-tm-prompt-host]');
        return host?.shadowRoot?.querySelectorAll('.tm-card').length || 0;
      });
      assert.equal(falsePromptCount, 0, 'Hybrid Gmail page must not trigger false ThemeMismatchPrompt');

      // 31g. Dynamic host theme toggle (body switches dark -> light without reload) re-evaluates mounted spans
      await hybridPage.evaluate(() => document.body.classList.add('host-light-shell'));
      await hybridPage.waitForTimeout(450);
      const outerAfterFlip = await inspectSpan('#dynamic-theme-p');
      assert.equal(outerAfterFlip?.polarity, 'light', `Host theme flip to light must update outer highlight polarity, got ${JSON.stringify(outerAfterFlip)}`);
      assert.ok(outerAfterFlip && outerAfterFlip.fgLum < 0.15, `Flipped outer highlight text must remain dark, got ${JSON.stringify(outerAfterFlip)}`);

      // 31h. Even if a stale per-site override forces dark palette on a white Gmail card, WCAG guard prevents white-on-white
      const hybridHost = new URL(hybridUrl).hostname;
      await sw.evaluate(async (host) => {
        await chrome.storage.sync.set({ hl_palette_polarity_overrides: { [host]: 'dark' } });
      }, hybridHost);
      await hybridPage.waitForTimeout(300);
      const gmailForcedDark = await inspectSpan('#gmail-email-p');
      assert.ok(gmailForcedDark && gmailForcedDark.fgLum < 0.15, `Even under stale dark override on white card, contrast guard must prevent white-on-white text, got ${JSON.stringify(gmailForcedDark)}`);

      // Clean up test storage keys
      await sw.evaluate(async (host) => {
        await chrome.storage.sync.set({ hl_palette_polarity_overrides: {} });
        const all = await chrome.storage.local.get(null);
        const rm = Object.keys(all).filter((k) => k.includes('hybrid-gmail.html'));
        if (rm.length) await chrome.storage.local.remove(rm);
      }, hybridHost);

      record('31. Gmail & Hybrid-Surface Per-Highlight Polarity, WCAG Contrast Guard & Dynamic Host Theme Sync', true);
    } catch (err) {
      record('31. Gmail & Hybrid-Surface Per-Highlight Polarity, WCAG Contrast Guard & Dynamic Host Theme Sync', false, err.message);
    } finally {
      if (hybridPage) await hybridPage.close().catch(() => {});
    }

    // 32. Zero-Footprint Performance, Lazy Storage, Event-Driven SPA Routing & Media Overlay Protection
    let perfPage = null;
    try {
      // 32A. Manifest payload budget (< 1150 KB, down ~500 KB from 1591 KB) & zero heavy/legacy eager scripts
      const manifestJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'manifest.json'), 'utf8'));
      assert.equal(manifestJson.version, '1.2.0', `Expected manifest version 1.2.0, got ${manifestJson.version}`);
      const csFiles = (manifestJson.content_scripts || []).flatMap((c) => [...(c.js || []), ...(c.css || [])]);
      const csTotalBytes = csFiles.reduce((acc, rel) => acc + fs.statSync(path.join(ROOT_DIR, rel)).size, 0);
      assert.ok(csTotalBytes < 1150 * 1024, `Content-script total payload must be < 1150 KB, got ${(csTotalBytes / 1024).toFixed(1)} KB`);
      for (const banned of ['lib/fabric.min.js', 'modules/dataMigration.js', 'modules/storageQuotaManager.js', 'modules/highlightsSidepanel.js', 'modules/passageDiff.js']) {
        assert.equal(csFiles.includes(banned), false, `Forbidden heavy/legacy script found in content_scripts: ${banned}`);
      }

      const queryPerfTelemetry = async (targetUrlPrefix) => sw.evaluate(async (prefix) => {
        const tabs = await chrome.tabs.query({});
        const t = tabs.find((x) => x.url && x.url.startsWith(prefix));
        if (!t) throw new Error('Perf fixture tab not found');
        return chrome.tabs.sendMessage(t.id, { action: 'getPerformanceTelemetry' });
      }, targetUrlPrefix);

      // 32B. Passive page visit writes ZERO exl_layers_* keys, sets migration flag once in SW, injects ZERO ThemeEngine styles in Auto mode
      const perfUrl = `${baseUrl}/perf-fixture.html?passive=1`;
      perfPage = await context.newPage();
      await perfPage.goto(perfUrl, { waitUntil: 'domcontentloaded' });
      await perfPage.waitForTimeout(700);

      const passiveStorageAudit = await sw.evaluate(async (targetUrl) => {
        const all = await chrome.storage.local.get(null);
        return {
          hasLayerKey: Object.prototype.hasOwnProperty.call(all, `exl_layers_${targetUrl}`),
          hasActiveKey: Object.prototype.hasOwnProperty.call(all, `exl_active_layer_${targetUrl}`),
          migrationDone: all.exl_migration_v1_done === true,
          layerPruneDone: all.exl_layer_prune_v1_done === true
        };
      }, perfUrl);
      assert.equal(passiveStorageAudit.hasLayerKey, false, 'Passive page visit must NOT write exl_layers_<url> to storage');
      assert.equal(passiveStorageAudit.hasActiveKey, false, 'Passive page visit must NOT write exl_active_layer_<url> to storage');
      assert.equal(passiveStorageAudit.migrationDone, true, 'Background SW must set exl_migration_v1_done === true once');
      assert.equal(passiveStorageAudit.layerPruneDone, true, 'Background SW must set exl_layer_prune_v1_done === true once');

      // 32C. Genuine isolated-world idle telemetry: 0 ThemeEngine styles, 0 URL polling interval, 0 pointermove/scroll/observer listeners!
      for (let i = 0; i < 60; i++) {
        await perfPage.mouse.move(100 + (i * 5) % 400, 80 + (i * 7) % 300);
      }
      await perfPage.waitForTimeout(200);
      const idleTel = await queryPerfTelemetry(`${baseUrl}/perf-fixture.html`);
      assert.equal(idleTel.themeBaseStyleMounted, false, 'ThemeEngine in default Auto mode must inject 0 <style> elements');
      assert.equal(idleTel.hasUrlCheckInterval, false, 'Content script must not run 500ms setInterval URL polling');
      assert.equal(idleTel.layerPersisted, false, 'LayerManager must stay virtual/unpersisted on passive visit');
      assert.equal(idleTel.highlighter?.v2PointerMoveAttached, false, 'pointermove listener must stay detached when 0 highlights exist');
      assert.equal(idleTel.highlighter?.v2ScrollResizeAttached, false, 'scroll/resize listener must stay detached when overlay is closed');
      assert.equal(idleTel.highlighter?.contentObserverActive, false, 'MutationObserver must stay disconnected when pendingHighlights === 0');
      assert.equal(idleTel.highlighter?.hitTestEfpCalls, 0, 'Expected 0 document.elementFromPoint calls on 60 idle pointermove events');
      assert.equal(idleTel.stickyNotes?.pinnedScrollAttached, false, 'StickyNotes capture-scroll listener must stay detached when 0 notes exist');
      assert.equal(idleTel.stickyNotes?.broadcastActive, false, 'StickyNotes BroadcastChannel must stay closed when 0 notes exist');

      // 32D. Creating a highlight lazily persists LayerManager, activates pointermove cleanly, still keeps 0 elementFromPoint via target.closest fast path, then detaches on delete!
      await selectPhrase(perfPage, '#perf-para', 'smooth video playback');
      const perfBox = await perfPage.locator('#perf-para').boundingBox();
      await perfPage.evaluate(({ x, y }) => {
        const para = document.getElementById('perf-para');
        para.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x, clientY: y }));
      }, { x: perfBox.x + 80, y: perfBox.y + 8 });
      await perfPage.waitForTimeout(300);
      await perfPage.evaluate(() => {
        const host = document.getElementById('pena-highlighter-overlay-host');
        const btn = host?.shadowRoot?.querySelector('[data-action="color"][data-color="amber"], [data-color="amber"]');
        if (btn) btn.click();
      });
      await perfPage.waitForTimeout(450);

      const postCreateAudit = await sw.evaluate(async (targetUrl) => {
        const all = await chrome.storage.local.get([`exl_layers_${targetUrl}`, `exl_active_layer_${targetUrl}`]);
        return {
          hasLayerKey: Boolean(all[`exl_layers_${targetUrl}`]),
          hasActiveKey: Boolean(all[`exl_active_layer_${targetUrl}`])
        };
      }, perfUrl);
      assert.equal(postCreateAudit.hasLayerKey, true, 'Creating a highlight must lazily persist exl_layers_<url>');
      assert.equal(postCreateAudit.hasActiveKey, true, 'Creating a highlight must lazily persist exl_active_layer_<url>');

      const spanCount = await perfPage.locator('.exl-hl-highlight[data-highlight-id]').count();
      assert.equal(spanCount, 1, 'Expected 1 highlight created on perf fixture');

      const hlBox = await perfPage.locator('.exl-hl-highlight').first().boundingBox();
      await perfPage.mouse.move(hlBox.x + 12, hlBox.y + 6);
      await perfPage.waitForTimeout(150);
      const activeTel = await queryPerfTelemetry(`${baseUrl}/perf-fixture.html`);
      assert.equal(activeTel.highlighter?.v2PointerMoveAttached, true, 'pointermove listener must activate when highlights exist');
      assert.equal(activeTel.highlighter?.hitTestEfpCalls, 0, 'Expected 0 elementFromPoint calls using target.closest fast path');

      // Delete highlight via isolated-world message & verify listeners detach back to zero-cost idle!
      await sw.evaluate(async (prefix) => {
        const tabs = await chrome.tabs.query({});
        const t = tabs.find((x) => x.url && x.url.startsWith(prefix));
        if (t) await chrome.tabs.sendMessage(t.id, { action: 'clearPageHighlights' });
      }, `${baseUrl}/perf-fixture.html`);
      await perfPage.waitForTimeout(250);
      const afterClearTel = await queryPerfTelemetry(`${baseUrl}/perf-fixture.html`);
      assert.equal(afterClearTel.highlighter?.highlightCount, 0, 'Expected 0 highlights after clear');
      assert.equal(afterClearTel.highlighter?.v2PointerMoveAttached, false, 'pointermove listener must detach once last highlight is removed');

      // 32E. Event-driven SPA route detection via history.pushState + hashchange (zero polling)
      const spaRoute2 = `${baseUrl}/perf-fixture.html?spa=route2`;
      await perfPage.evaluate((nextUrl) => {
        history.pushState({ step: 2 }, '', nextUrl);
      }, spaRoute2);
      await perfPage.waitForTimeout(450);
      const telRoute2 = await queryPerfTelemetry(`${baseUrl}/perf-fixture.html`);
      assert.equal(telRoute2.currentUrl, spaRoute2, `Event-driven SPA routing failed to detect pushState (${telRoute2.currentUrl} !== ${spaRoute2})`);

      await perfPage.evaluate(() => { window.location.hash = '#section-2'; });
      await perfPage.waitForTimeout(250);
      const telHash = await queryPerfTelemetry(`${baseUrl}/perf-fixture.html`);
      assert.ok(telHash.currentUrl.endsWith('#section-2'), `hashchange failed to update currentUrl, got ${telHash.currentUrl}`);

      // 32F. ThemeEngine Dark Mode incremental mutation budget (< 50ms sync) + zero button/a/span/i layout sweep + fullscreen <video> filter suspension
      const perfHost = new URL(perfUrl).hostname;
      await sw.evaluate(async (host) => {
        const res = await chrome.storage.sync.get({ tm_site_overrides: {} });
        const overrides = { ...(res.tm_site_overrides || {}), [host]: { mode: 'dark', engine: 'smart', fixMedia: true, brightness: 100, contrast: 100, warmth: 0 } };
        await chrome.storage.sync.set({ tm_site_overrides: overrides });
      }, perfHost);
      await perfPage.waitForTimeout(450);

      const tmMutationAudit = await perfPage.evaluate(async () => {
        const feed = document.getElementById('perf-dynamic-feed');
        const t0 = performance.now();
        const frag = document.createDocumentFragment();
        for (let i = 0; i < 150; i++) {
          const card = document.createElement('div');
          card.className = 'dyn-card';
          const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          svg.setAttribute('width', '20');
          svg.setAttribute('height', '20');
          svg.innerHTML = '<path fill="#111827" d="M0 0h20v20H0z"/>';
          const span = document.createElement('span');
          span.textContent = 'dynamic-' + i;
          card.append(svg, span);
          frag.appendChild(card);
        }
        feed.appendChild(frag);
        const syncMs = performance.now() - t0;
        await new Promise((r) => setTimeout(r, 850));
        const touchedSpans = document.querySelectorAll('#perf-span-grid [data-tm-media]').length;
        const classifiedSvgs = document.querySelectorAll('#perf-dynamic-feed svg[data-tm-media="svg-to-light-ink"]').length;
        return { syncMs, touchedSpans, classifiedSvgs, tier: document.documentElement.getAttribute('data-tm-tier') };
      });
      assert.ok(tmMutationAudit.syncMs < 50, `Expected synchronous DOM burst < 50ms, took ${tmMutationAudit.syncMs.toFixed(1)}ms`);
      assert.equal(tmMutationAudit.touchedSpans, 0, `Expected 0 span/button/a elements scanned with data-tm-media, got ${tmMutationAudit.touchedSpans}`);
      assert.ok(tmMutationAudit.classifiedSvgs > 0, `Expected dynamic dark SVGs to still be classified in idle batches, got ${tmMutationAudit.classifiedSvgs}`);

      // Tier-3 Filter fullscreen <video> suspension & restore via isolated-world ThemeEngine
      await sw.evaluate(async (host) => {
        const res = await chrome.storage.sync.get({ tm_site_overrides: {} });
        const overrides = { ...(res.tm_site_overrides || {}), [host]: { mode: 'dark', engine: 'filter', fixMedia: true, brightness: 100, contrast: 100, warmth: 0 } };
        await chrome.storage.sync.set({ tm_site_overrides: overrides });
      }, perfHost);
      await perfPage.waitForTimeout(350);

      const fsBefore = await perfPage.evaluate(() => document.documentElement.getAttribute('data-tm-filter'));
      const fsDuring = await sw.evaluate(async (prefix) => {
        const tabs = await chrome.tabs.query({});
        const t = tabs.find((x) => x.url && x.url.startsWith(prefix));
        return chrome.tabs.sendMessage(t.id, { action: 'testSyncFullscreenVideoFilter', mode: 'dark', selector: '#perf-video' });
      }, `${baseUrl}/perf-fixture.html`);
      const fsAfter = await sw.evaluate(async (prefix) => {
        const tabs = await chrome.tabs.query({});
        const t = tabs.find((x) => x.url && x.url.startsWith(prefix));
        return chrome.tabs.sendMessage(t.id, { action: 'testSyncFullscreenVideoFilter', mode: 'dark', selector: null });
      }, `${baseUrl}/perf-fixture.html`);
      assert.equal(fsBefore, 'dark', `Expected Tier-3 data-tm-filter="dark" before fullscreen, got ${fsBefore}`);
      assert.equal(fsDuring.filter, null, 'Tier-3 data-tm-filter must suspend during fullscreen <video>');
      assert.equal(fsDuring.suspended, 'dark', 'data-tm-filter-suspended must record suspended mode');
      assert.equal(fsAfter.filter, 'dark', 'Tier-3 data-tm-filter must restore after exiting fullscreen');
      assert.equal(fsAfter.suspended, null, 'data-tm-filter-suspended must clear after exiting fullscreen');

      // 32G. Empty-Layer Pruner safety proof: prunes ONLY empty default-only Layer 1 keys, preserves pages with highlights/custom layers
      const pruneAudit = await sw.evaluate(async () => {
        const emptyUrl = 'http://127.0.0.1/prune-empty-test';
        const busyUrl = 'http://127.0.0.1/prune-busy-test';
        const customUrl = 'http://127.0.0.1/prune-custom-test';
        await chrome.storage.local.set({
          [`exl_layers_${emptyUrl}`]: { layer_old_1: { id: 'layer_old_1', name: 'Layer 1', created: 1, modified: 1 } },
          [`exl_active_layer_${emptyUrl}`]: 'layer_old_1',
          [`exl_layers_${busyUrl}`]: { layer_busy_1: { id: 'layer_busy_1', name: 'Layer 1', created: 1, modified: 1 } },
          [`exl_active_layer_${busyUrl}`]: 'layer_busy_1',
          [`exl_highlights_v1_layer_busy_1_${busyUrl}`]: { hl_keep: { id: 'hl_keep', text: 'Keep me', pageUrl: busyUrl, layerId: 'layer_busy_1' } },
          [`exl_layers_${customUrl}`]: {
            default: { id: 'default', name: 'Layer 1', created: 1, modified: 1 },
            custom_2: { id: 'custom_2', name: 'Research Layer', created: 2, modified: 2 }
          },
          [`exl_active_layer_${customUrl}`]: 'custom_2'
        });
        const res = await DataMigration.pruneEmptyDefaultLayers({ force: true });
        const after = await chrome.storage.local.get([
          `exl_layers_${emptyUrl}`,
          `exl_active_layer_${emptyUrl}`,
          `exl_layers_${busyUrl}`,
          `exl_layers_${customUrl}`
        ]);
        // Cleanup busy/custom synthetic keys
        await chrome.storage.local.remove([
          `exl_layers_${busyUrl}`,
          `exl_active_layer_${busyUrl}`,
          `exl_highlights_v1_layer_busy_1_${busyUrl}`,
          `exl_layers_${customUrl}`,
          `exl_active_layer_${customUrl}`
        ]);
        return {
          prunedKeys: res.prunedKeys,
          emptyRemoved: !after[`exl_layers_${emptyUrl}`] && !after[`exl_active_layer_${emptyUrl}`],
          busyPreserved: Boolean(after[`exl_layers_${busyUrl}`]),
          customPreserved: Boolean(after[`exl_layers_${customUrl}`])
        };
      });
      assert.equal(pruneAudit.emptyRemoved, true, 'Pruner must remove empty default-only Layer 1 keys');
      assert.equal(pruneAudit.busyPreserved, true, 'Pruner MUST preserve Layer 1 on URLs with highlights');
      assert.equal(pruneAudit.customPreserved, true, 'Pruner MUST preserve URLs with custom layers');

      // Reset ThemeEngine override & clean up perf keys
      await sw.evaluate(async (host) => {
        const res = await chrome.storage.sync.get({ tm_site_overrides: {} });
        const overrides = { ...(res.tm_site_overrides || {}) };
        delete overrides[host];
        await chrome.storage.sync.set({ tm_site_overrides: overrides });
        const all = await chrome.storage.local.get(null);
        const rm = Object.keys(all).filter((k) => k.includes('perf-fixture.html'));
        if (rm.length) await chrome.storage.local.remove(rm);
      }, perfHost);

      record('32. Zero-Footprint Performance, Lazy Storage, Event-Driven SPA Routing & Media Overlay Protection', true, `payload=${(csTotalBytes / 1024).toFixed(1)}KB syncMs=${tmMutationAudit.syncMs.toFixed(1)}ms`);
    } catch (err) {
      record('32. Zero-Footprint Performance, Lazy Storage, Event-Driven SPA Routing & Media Overlay Protection', false, err.message);
    } finally {
      if (perfPage) await perfPage.close().catch(() => {});
    }

    // 33. Extension-Page Screenshot Studio Full Feature-Parity, Edit-From-Any-Tab & LocalDb v4 Proof
    let sp33 = null;
    let studio33New = null;
    let studio33Edit = null;
    try {
      await page.bringToFront();
      // 33A. Trigger Region capture drag -> launches screenshot-studio.html?draft=...
      const regionStudioPromise = context.waitForEvent('page', {
        predicate: (p) => p.url().includes('screenshot-studio.html'),
        timeout: 15000
      });
      await sw.evaluate(async (targetUrl) => {
        const tabs = await chrome.tabs.query({});
        const t = tabs.find((x) => x.url === targetUrl);
        if (!t) throw new Error('Test page tab not found for region capture');
        await chrome.tabs.sendMessage(t.id, { action: 'startScreenshotCapture', mode: 'region' });
      }, page.url());
      await page.waitForSelector('#exl-screenshot-overlay', { state: 'visible', timeout: 5000 });
      await page.mouse.move(120, 120);
      await page.mouse.down();
      await page.mouse.move(460, 340, { steps: 5 });
      await page.mouse.up();

      studio33New = await regionStudioPromise;
      await studio33New.waitForSelector('#exl-annotation-canvas', { state: 'visible', timeout: 10000 });
      await studio33New.waitForTimeout(300);

      // Draw a Box annotation and click Save -> persists to chrome.storage.local + routes Side Panel to 'captured'
      const box33 = await studio33New.locator('.upper-canvas').boundingBox();
      assert.ok(box33 && box33.width > 100 && box33.height > 80, `Expected cropped region canvas in Studio, got ${JSON.stringify(box33)}`);
      await studio33New.locator('#exl-studio-toolbar [data-studio-tool="rectangle"]').click();
      await studio33New.mouse.move(box33.x + 30, box33.y + 30);
      await studio33New.mouse.down();
      await studio33New.mouse.move(box33.x + 140, box33.y + 100, { steps: 4 });
      await studio33New.mouse.up();
      await studio33New.waitForTimeout(150);

      await studio33New.locator('#exl-studio-toolbar button[data-studio-action="save"]').click();
      await studio33New.waitForFunction(() => Boolean(document.body.dataset.penaStudioSavedKey), { timeout: 6000 });
      const savedKey = await studio33New.evaluate(() => document.body.dataset.penaStudioSavedKey);
      const savedId = await studio33New.evaluate(() => document.body.dataset.penaStudioSavedId);
      assert.ok(savedKey && savedKey.startsWith('exl_screenshots_v1_'), `Expected saved screenshot key, got ${savedKey}`);

      const sessionTabCheck = await sw.evaluate(async () => {
        const s = await chrome.storage.session.get(['penaPendingSidepanelTab']);
        return s.penaPendingSidepanelTab;
      });
      assert.equal(sessionTabCheck, 'captured', `Expected Save to set penaPendingSidepanelTab='captured', got ${sessionTabCheck}`);
      await studio33New.close();
      studio33New = null;

      // 33B. Edit-From-Any-Tab proof: Open Side Panel on extension origin (NO active http tab required), click Edit -> opens screenshot-studio.html?editKey=...
      sp33 = await context.newPage();
      await sp33.goto(`chrome-extension://${extId}/sidepanel.html`, { waitUntil: 'domcontentloaded' });
      await sp33.bringToFront();
      await sp33.locator('#tab-captured').click();
      const shotCard = sp33.locator('#captured-list .screenshot-card').first();
      await shotCard.waitFor({ state: 'visible', timeout: 5000 });

      const editStudioPromise = context.waitForEvent('page', {
        predicate: (p) => p.url().includes('screenshot-studio.html') && p.url().includes('editKey='),
        timeout: 10000
      });
      assert.equal(await shotCard.count(), 1, 'Expected newly saved screenshot card in Side Panel Shots tab');
      await shotCard.locator('[data-act="edit"]').click();

      studio33Edit = await editStudioPromise;
      await studio33Edit.waitForSelector('#exl-annotation-canvas', { state: 'visible', timeout: 10000 });
      await studio33Edit.waitForTimeout(250);

      // Update in place (verify Update button label & zero duplicate storage keys)
      const updateBtnText = await studio33Edit.locator('#exl-studio-toolbar button[data-studio-action="save"]').innerText();
      assert.ok(updateBtnText.includes('Update'), `Expected Edit mode Save button to say Update, got "${updateBtnText}"`);
      const editBox = await studio33Edit.locator('.upper-canvas').boundingBox();
      await studio33Edit.locator('#exl-studio-toolbar [data-studio-tool="callout"]').click();
      await studio33Edit.mouse.click(editBox.x + 80, editBox.y + 80);
      await studio33Edit.waitForTimeout(150);

      const countBeforeUpdate = await sw.evaluate(async () => {
        const all = await chrome.storage.local.get(null);
        return Object.keys(all).filter((k) => k.startsWith('exl_screenshots_v1_')).length;
      });
      await studio33Edit.locator('#exl-studio-toolbar button[data-studio-action="save"]').click();
      await studio33Edit.waitForTimeout(450);

      const updateVerify = await sw.evaluate(async (key) => {
        const all = await chrome.storage.local.get(null);
        const shotKeys = Object.keys(all).filter((k) => k.startsWith('exl_screenshots_v1_'));
        return {
          countAfter: shotKeys.length,
          sameKeyUpdated: Boolean(all[key] && all[key].updatedAt)
        };
      }, savedKey);
      assert.equal(updateVerify.countAfter, countBeforeUpdate, `In-place Update must not create duplicate screenshot keys (${countBeforeUpdate} -> ${updateVerify.countAfter})`);
      assert.equal(updateVerify.sameKeyUpdated, true, 'Updated screenshot key must exist with updatedAt');

      // 33C. LocalDb v4 schema & draft round-trip integrity proof
      const dbAudit = await sw.evaluate(async () => {
        const db = await LocalDb.openDb();
        const storeNames = Array.from(db.objectStoreNames);
        await LocalDb.saveScreenshotDraft({ id: 'draft_test_v4', dataUrl: 'data:image/png;base64,AA==', timestamp: Date.now() });
        const loaded = await LocalDb.getScreenshotDraft('draft_test_v4');
        await LocalDb.deleteScreenshotDraft('draft_test_v4');
        const exported = await LocalDb.exportEntities();
        return {
          version: db.version,
          hasRecordings: storeNames.includes('recordings'),
          hasPageVersions: storeNames.includes('page_versions'),
          hasDrafts: storeNames.includes('screenshot_drafts'),
          draftRoundTrip: loaded?.id === 'draft_test_v4',
          draftExcludedFromExport: !Object.prototype.hasOwnProperty.call(exported.stores || {}, 'screenshot_drafts')
        };
      });
      assert.equal(dbAudit.version, 4, `Expected LocalDb DB_VERSION === 4, got ${dbAudit.version}`);
      assert.equal(dbAudit.hasRecordings, true, 'LocalDb v4 must preserve recordings store');
      assert.equal(dbAudit.hasPageVersions, true, 'LocalDb v4 must preserve page_versions store');
      assert.equal(dbAudit.hasDrafts, true, 'LocalDb v4 must create screenshot_drafts store');
      assert.equal(dbAudit.draftRoundTrip, true, 'LocalDb v4 screenshot_drafts round-trip failed');
      assert.equal(dbAudit.draftExcludedFromExport, true, 'screenshot_drafts must be excluded from workspace JSON exports');

      // Cleanup test screenshot
      await sw.evaluate(async (key) => {
        await chrome.storage.local.remove([key]);
      }, savedKey);

      record('33. Extension-Page Screenshot Studio Full Feature-Parity, Edit-From-Any-Tab & LocalDb v4 Proof', true, `savedId=${savedId}`);
    } catch (err) {
      record('33. Extension-Page Screenshot Studio Full Feature-Parity, Edit-From-Any-Tab & LocalDb v4 Proof', false, err.message);
    } finally {
      if (studio33New && !studio33New.isClosed()) await studio33New.close().catch(() => {});
      if (studio33Edit && !studio33Edit.isClosed()) await studio33Edit.close().catch(() => {});
      if (sp33 && !sp33.isClosed()) await sp33.close().catch(() => {});
    }

    // 34. World Clock redesign (tests/worldclock-ui.mjs, tests/worldclock-logic.mjs)
    for (const [name, check] of WORLD_CLOCK_CHECKS) {
      try {
        await check({ context, extId, sw });
        record(name, true);
      } catch (err) {
        record(name, false, err.message);
      }
    }
  } finally {
    if (context) {
      await Promise.race([
        context.close().catch(() => {}),
        new Promise((r) => setTimeout(r, 8000))
      ]);
    }
    try { server.closeAllConnections?.(); } catch (_) {}
    try { server.close(); } catch (_) {}
    try { fs.rmSync(USER_DATA_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (_) {}
  }

  const failed = results.filter(r => !r.passed);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed.`);
  process.exit(failed.length > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
