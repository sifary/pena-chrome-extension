#!/usr/bin/env node
/**
 * Chrome Web Store Showcase Asset Generator for Pena v1.2.0
 *
 * Captures real live UI surfaces from the loaded MV3 extension and composes them
 * into publication-grade Chrome Web Store marketing slides inspired by store-assets/bestExamples:
 *   - 5 x 1280x800 PNG screenshots
 *   - 1 x 440x280 PNG Small Promo Tile
 *   - 1 x 1400x560 PNG Marquee Promo Tile
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const requireFromTests = createRequire(new URL('../tests/package.json', import.meta.url));
const { chromium } = requireFromTests('playwright');

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const OUT_DIR = path.join(ROOT_DIR, 'store-assets');
const USER_DATA_DIR = path.join(ROOT_DIR, 'tests', '.pw-store-assets');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json'
};

// Clean, realistic light-mode documentation demo page for live Pena extension captures
const DEMO_DOCS_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Horizon Cloud — API Gateway &amp; Architecture Guide</title>
  <style>
    * { box-sizing: border-box; }
    html, body { scrollbar-width: none; }
    html::-webkit-scrollbar, body::-webkit-scrollbar { display: none; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, sans-serif;
      background: #ffffff;
      color: #0f172a;
      line-height: 1.64;
    }
    .docs-topbar {
      background: linear-gradient(90deg, #1e1b4b 0%, #312e81 55%, #4338ca 100%);
      color: #ffffff;
      height: 52px;
      padding: 0 22px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 13.5px;
    }
    .docs-brand {
      display: flex;
      align-items: center;
      gap: 10px;
      font-weight: 700;
      letter-spacing: -0.01em;
    }
    .docs-badge {
      background: rgba(255, 255, 255, 0.16);
      border: 1px solid rgba(255, 255, 255, 0.22);
      padding: 2px 9px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      color: #e0e7ff;
    }
    .docs-search {
      background: rgba(15, 23, 42, 0.38);
      border: 1px solid rgba(255, 255, 255, 0.22);
      border-radius: 8px;
      padding: 6px 14px;
      font-size: 12px;
      color: #cbd5e1;
      width: 240px;
    }
    .docs-layout {
      display: grid;
      grid-template-columns: 196px 1fr;
      min-height: 760px;
      background: #ffffff;
    }
    .docs-nav {
      border-right: 1px solid #e2e8f0;
      padding: 22px 14px;
      background: #f8fafc;
      font-size: 12.5px;
    }
    .docs-nav-title {
      font-size: 10.5px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #64748b;
      margin: 0 0 10px 8px;
    }
    .docs-nav-item {
      padding: 7px 10px;
      border-radius: 7px;
      color: #334155;
      margin-bottom: 3px;
      font-weight: 500;
    }
    .docs-nav-item.active {
      background: #eef2ff;
      color: #4338ca;
      font-weight: 700;
    }
    .docs-main {
      padding: 24px 30px 44px;
      max-width: 740px;
    }
    .docs-crumb {
      font-size: 12px;
      color: #64748b;
      margin-bottom: 6px;
    }
    .docs-h1 {
      font-size: 24px;
      font-weight: 800;
      letter-spacing: -0.025em;
      color: #0f172a;
      margin: 0 0 10px;
    }
    .docs-meta {
      display: flex;
      gap: 10px;
      align-items: center;
      font-size: 11.5px;
      color: #64748b;
      margin-bottom: 18px;
    }
    .docs-meta span {
      background: #f1f5f9;
      padding: 3px 9px;
      border-radius: 999px;
      font-weight: 600;
    }
    .docs-h2 {
      font-size: 15.5px;
      font-weight: 700;
      color: #1e293b;
      margin: 18px 0 6px;
    }
    .docs-p {
      font-size: 13.5px;
      color: #334155;
      margin: 0 0 13px;
    }
    .docs-code {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 12px 15px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12.5px;
      color: #1e293b;
      margin: 12px 0 16px;
      line-height: 1.75;
    }
    .docs-callout {
      background: #fffbeb;
      border: 1px solid #fde68a;
      border-left: 4px solid #f59e0b;
      border-radius: 8px;
      padding: 10px 14px;
      font-size: 12.5px;
      color: #78350f;
      margin-top: 14px;
    }
  </style>
</head>
<body>
  <header class="docs-topbar">
    <div class="docs-brand">
      <span>Horizon Cloud Docs</span>
      <span class="docs-badge">Platform Architecture</span>
    </div>
    <div class="docs-search">Search guides, SDKs &amp; endpoints...</div>
  </header>
  <div class="docs-layout">
    <aside class="docs-nav">
      <div class="docs-nav-title">Core Platform</div>
      <div class="docs-nav-item">Authentication &amp; OAuth</div>
      <div class="docs-nav-item active">API Gateway Setup</div>
      <div class="docs-nav-item">Webhook Signatures</div>
      <div class="docs-nav-item">Edge Cache Rules</div>
      <div class="docs-nav-item">Rate Limit Quotas</div>
      <div class="docs-nav-item">Release Checklist</div>
    </aside>
    <main class="docs-main" id="docs-article">
      <div class="docs-crumb">Docs &rsaquo; Core Platform &rsaquo; API Gateway Setup</div>
      <h1 class="docs-h1">API Gateway — Edge Routing &amp; Key Rotation</h1>
      <div class="docs-meta">
        <span>Updated Dec 2026</span>
        <span>v2.4 Spec</span>
        <span>Security &amp; Edge</span>
      </div>

      <h2 class="docs-h2">1. Mutual TLS &amp; Token Validation</h2>
      <p class="docs-p" id="doc-p1">
        Before deploying regional gateways, verify that every edge node validates short-lived bearer tokens and enforces strict relay-state binding across partner callbacks. Keep local review highlights organized by layer before publishing release notes.
      </p>

      <h2 class="docs-h2">2. Regional Signing Credentials</h2>
      <p class="docs-p" id="doc-p2">
        Always rotate staging signing secrets prior to external demos and enforce TLS 1.3 cipher suites on outbound webhook listeners. Redact credentials on-screen before capturing or sharing architecture screenshots.
      </p>

      <div class="docs-code" id="doc-code">
        <div>gateway.endpoint = "https://api-edge.horizoncloud.dev/v2/dispatch"</div>
        <div>gateway.apiKey&nbsp;&nbsp; = "sk_live_horizon_9941_alpha_secret"</div>
        <div>gateway.region&nbsp;&nbsp; = "ap-southeast-1"</div>
      </div>

      <h2 class="docs-h2">3. Cache Invalidation &amp; Rollout Verification</h2>
      <p class="docs-p" id="doc-p3">
        After updating upstream route policies, run the global edge cache purge job so distributed nodes pick up the revised gateway configuration within sixty seconds.
      </p>

      <div class="docs-callout">
        <strong>Release Tip:</strong> Attach an annotated full-page screenshot and a short tab recording clip so reviewers can verify routing checks asynchronously.
      </div>
    </main>
  </div>
</body>
</html>`;

function startLocalServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || '/').split('?')[0];
      if (reqPath === '/demo-docs.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(DEMO_DOCS_HTML);
        return;
      }
      const rel = reqPath === '/' ? 'walkthrough.html' : reqPath.replace(/^\/+/, '');
      const full = path.join(ROOT_DIR, rel);
      if (!full.startsWith(ROOT_DIR) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function selectPhrase(page, selector, phrase) {
  return page.evaluate(({ selector, phrase }) => {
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
        return true;
      }
    }
    return false;
  }, { selector, phrase });
}

async function sanitizeLocalUrls(page) {
  await page.evaluate(() => {
    const pill = document.getElementById('current-site-pill');
    if (pill) pill.textContent = 'docs.horizoncloud.dev';
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.textContent && node.textContent.includes('127.0.0.1')) {
        node.textContent = node.textContent
          .replace(/http:\/\/127\.0\.0\.1:\d+\/demo-docs\.html/g, 'docs.horizoncloud.dev/guides/api-gateway')
          .replace(/127\.0\.0\.1:\d+/g, 'docs.horizoncloud.dev')
          .replace(/127\.0\.0\.1/g, 'docs.horizoncloud.dev');
      }
    }
  });
}

async function hideScrollbars(page) {
  await page.addStyleTag({
    content: `* { scrollbar-width: none !important; } *::-webkit-scrollbar { display: none !important; }`
  });
}

function resolveChromiumExecutable() {
  const defaultExec = chromium.executablePath();
  if (fs.existsSync(defaultExec)) return defaultExec;
  const localAppData = process.env.LOCALAPPDATA || '';
  const pwDir = path.join(localAppData, 'ms-playwright');
  if (fs.existsSync(pwDir)) {
    const dirs = fs.readdirSync(pwDir).filter((d) => d.startsWith('chromium-')).sort().reverse();
    for (const d of dirs) {
      const candidate = path.join(pwDir, d, 'chrome-win64', 'chrome.exe');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return undefined;
}

// Shared high-craft dark space canvas + typography + macOS window chrome CSS matching bestExamples
function sharedCanvasCSS() {
  return `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 1280px;
      height: 800px;
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, sans-serif;
      color: #f8fafc;
      background-color: #070a15;
      background-image:
        radial-gradient(circle at 12% 10%, rgba(245, 146, 39, 0.22), transparent 38%),
        radial-gradient(circle at 52% 6%, rgba(221, 66, 143, 0.20), transparent 40%),
        radial-gradient(circle at 90% 88%, rgba(99, 102, 241, 0.28), transparent 44%),
        radial-gradient(circle at 18% 92%, rgba(147, 83, 211, 0.20), transparent 42%),
        radial-gradient(rgba(255, 255, 255, 0.065) 1px, transparent 1px);
      background-size: 100% 100%, 100% 100%, 100% 100%, 100% 100%, 24px 24px;
      padding: 20px 28px 22px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .hero-head {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 16px;
      flex-shrink: 0;
    }
    .hero-left {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .eyebrow {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      width: fit-content;
      padding: 4px 11px 4px 7px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.72);
      border: 1px solid rgba(255, 255, 255, 0.14);
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #e2e8f0;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
    }
    .eyebrow img {
      width: 16px;
      height: 16px;
      border-radius: 4px;
      display: block;
    }
    .hero-title {
      font-size: 33px;
      font-weight: 800;
      letter-spacing: -0.03em;
      line-height: 1.08;
      color: #ffffff;
    }
    .grad-pena {
      background: linear-gradient(90deg, #fbbf24 0%, #fb7185 40%, #e879f9 72%, #818cf8 100%);
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
    }
    .grad-cool {
      background: linear-gradient(90deg, #f472b6 0%, #c084fc 48%, #38bdf8 100%);
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
    }
    .hero-sub {
      font-size: 13.5px;
      color: #94a3b8;
      line-height: 1.35;
    }
    .hero-pills {
      display: flex;
      align-items: center;
      flex-wrap: nowrap;
      justify-content: flex-end;
      gap: 8px;
      padding-bottom: 4px;
      flex-shrink: 0;
    }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.78);
      border: 1px solid rgba(255, 255, 255, 0.14);
      font-size: 11.5px;
      font-weight: 600;
      color: #e2e8f0;
      box-shadow: 0 6px 16px rgba(0, 0, 0, 0.35);
      white-space: nowrap;
    }
    .dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      flex-shrink: 0;
    }
    .dot-amber { background: #fbbf24; box-shadow: 0 0 8px rgba(251,191,36,0.7); }
    .dot-pink { background: #f472b6; box-shadow: 0 0 8px rgba(244,114,182,0.7); }
    .dot-indigo { background: #818cf8; box-shadow: 0 0 8px rgba(129,140,248,0.7); }
    .dot-cyan { background: #38bdf8; box-shadow: 0 0 8px rgba(56,189,248,0.7); }
    .dot-emerald { background: #34d399; box-shadow: 0 0 8px rgba(52,211,153,0.7); }
    .dot-violet { background: #c084fc; box-shadow: 0 0 8px rgba(192,132,252,0.7); }

    .win-frame {
      background: #0d1221;
      border: 1px solid rgba(255, 255, 255, 0.15);
      border-radius: 14px;
      overflow: hidden;
      box-shadow: 0 26px 60px rgba(0, 0, 0, 0.62), 0 0 0 1px rgba(255, 255, 255, 0.04) inset;
      display: flex;
      flex-direction: column;
      min-height: 0;
    }
    .win-bar {
      height: 32px;
      background: linear-gradient(180deg, #1b2236 0%, #141a2b 100%);
      border-bottom: 1px solid rgba(255, 255, 255, 0.1);
      padding: 0 12px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-shrink: 0;
    }
    .win-dots {
      display: flex;
      gap: 6px;
      align-items: center;
      width: 56px;
    }
    .win-dots i {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      display: block;
    }
    .win-dots .d-r { background: #ff5f57; }
    .win-dots .d-y { background: #febc2e; }
    .win-dots .d-g { background: #28c840; }
    .win-url {
      background: rgba(7, 10, 21, 0.72);
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 7px;
      padding: 3px 14px;
      font-size: 11px;
      color: #cbd5e1;
      font-weight: 500;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      max-width: 74%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .win-icon {
      width: 56px;
      display: flex;
      justify-content: flex-end;
    }
    .win-icon img {
      width: 18px;
      height: 18px;
      border-radius: 4px;
    }
    .win-body {
      flex: 1;
      min-height: 0;
      position: relative;
      overflow: hidden;
      background: #0b0f1b;
    }
    .panel-card {
      background: rgba(15, 21, 37, 0.92);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 14px;
      overflow: hidden;
      box-shadow: 0 22px 50px rgba(0, 0, 0, 0.55);
      display: flex;
      flex-direction: column;
      min-height: 0;
    }
    .panel-head {
      height: 36px;
      padding: 0 14px;
      background: linear-gradient(180deg, #172036 0%, #111829 100%);
      border-bottom: 1px solid rgba(255, 255, 255, 0.1);
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 12px;
      font-weight: 700;
      color: #f1f5f9;
      flex-shrink: 0;
    }
    .panel-tag {
      font-size: 10.5px;
      font-weight: 700;
      padding: 2px 9px;
      border-radius: 999px;
      background: rgba(99, 102, 241, 0.2);
      border: 1px solid rgba(129, 140, 248, 0.42);
      color: #c7d2fe;
      white-space: nowrap;
    }
  `;
}

function headerHTML({ icon64, eyebrow, titleHTML, subtitle, pills }) {
  const pillsHTML = pills
    .map((p) => `<span class="pill"><span class="dot ${p.dot}"></span>${p.label}</span>`)
    .join('');
  return `
    <header class="hero-head">
      <div class="hero-left">
        <div class="eyebrow"><img src="data:image/png;base64,${icon64}" alt="" /><span>${eyebrow}</span></div>
        <h1 class="hero-title">${titleHTML}</h1>
        <p class="hero-sub">${subtitle}</p>
      </div>
      <div class="hero-pills">${pillsHTML}</div>
    </header>
  `;
}

async function renderComposite(context, html, outPath, width = 1280, height = 800) {
  const p = await context.newPage();
  await p.setViewportSize({ width, height });
  await p.setContent(html, { waitUntil: 'load' });
  await p.waitForTimeout(180);
  await p.screenshot({ path: outPath });
  await p.close();
  console.log('[OK] Saved', path.relative(ROOT_DIR, outPath));
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.rmSync(USER_DATA_DIR, { recursive: true, force: true });

  const icon128Base64 = fs.readFileSync(path.join(ROOT_DIR, 'icons', 'icon-128.png')).toString('base64');
  const icon48Base64 = fs.readFileSync(path.join(ROOT_DIR, 'icons', 'icon-48.png')).toString('base64');

  const { server, baseUrl } = await startLocalServer();
  const demoUrl = `${baseUrl}/demo-docs.html`;
  let context;

  try {
    const executablePath = resolveChromiumExecutable();
    context = await chromium.launchPersistentContext(USER_DATA_DIR, {
      headless: false,
      ...(executablePath ? { executablePath } : {}),
      viewport: { width: 1280, height: 800 },
      args: [
        '--headless=new',
        '--disable-gpu',
        `--disable-extensions-except=${ROOT_DIR}`,
        `--load-extension=${ROOT_DIR}`,
        '--no-sandbox'
      ]
    });

    let [sw] = context.serviceWorkers();
    if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 15000 });
    const extId = new URL(sw.url()).host;

    // Pre-configure top banner pinned on 127.0.0.1 + 5 global World Clock cities + clean defaults
    await sw.evaluate(async () => {
      await chrome.storage.local.set({
        exl_hl_banner_whitelist: { domains: ['127.0.0.1'], urls: [] },
        exl_backup_meta: {
          lastBackupAt: Date.now(),
          itemCountAtLastBackup: 100,
          frequencyDays: 14,
          snoozedUntil: 0
        },
        pena_worldclock: {
          zones: [
            'Asia/Kuala_Lumpur',
            'Europe/London',
            'America/New_York',
            'Australia/Sydney',
            'Asia/Tokyo'
          ],
          homeZone: 'Asia/Kuala_Lumpur',
          localZone: 'Asia/Kuala_Lumpur',
          targetZone: 'Europe/London',
          favorites: ['America/New_York', 'Australia/Sydney', 'Asia/Tokyo'],
          copyFormat: 'simple',
          use24Hour: true
        }
      });
      await chrome.storage.sync.set({
        hl_popup_mode: 'pill',
        exl_daily_recap_enabled: false,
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

    // =========================================================================
    // LIVE CAPTURE A: Docs Webpage (1020x742 so full Top Banner fits with zero clipping!)
    // =========================================================================
    const docsPage = await context.newPage();
    await docsPage.setViewportSize({ width: 1020, height: 742 });
    await docsPage.goto(demoUrl, { waitUntil: 'networkidle' });
    await docsPage.waitForSelector('#exl-hl-banner', { state: 'visible', timeout: 10000 });
    await hideScrollbars(docsPage);
    await docsPage.waitForTimeout(300);

    // Create a second layer "Architecture Review" via non-blocking inline composer so Multi-Layer dropdown & badges are real
    await docsPage.locator('#exl-hl-banner .exl-hl-layer-btn').click();
    await docsPage.waitForTimeout(150);
    await docsPage.locator('.exl-hl-layer-dropdown .exl-hl-new-layer').click();
    const newLayerInp = docsPage.locator('.exl-hl-layer-dropdown input[data-role="new-layer-input"]');
    await newLayerInp.waitFor({ state: 'visible', timeout: 3000 });
    await newLayerInp.fill('Architecture Review');
    await newLayerInp.press('Enter');
    await docsPage.waitForTimeout(250);
    await docsPage.locator('.exl-hl-layer-dropdown .exl-hl-layer-item', { hasText: 'Architecture Review' }).click();
    await docsPage.waitForTimeout(250);

    // Highlight 1 (Sky Blue)
    await selectPhrase(docsPage, '#doc-p1', 'enforces strict relay-state binding');
    await docsPage.locator('#exl-hl-banner .exl-hl-color-chip[data-color-id="9"]').click();
    await docsPage.waitForTimeout(220);

    // Highlight 2 (Mint / Emerald)
    await selectPhrase(docsPage, '#doc-p2', 'enforce TLS 1.3 cipher suites');
    await docsPage.locator('#exl-hl-banner .exl-hl-color-chip[data-color-id="6"]').click();
    await docsPage.waitForTimeout(220);

    // Blur-censor the API key in code block
    await selectPhrase(docsPage, '#doc-code', 'sk_live_horizon_9941_alpha_secret');
    await docsPage.locator('#exl-hl-banner .exl-hl-censor-btn').click();
    await docsPage.waitForTimeout(220);

    // Highlight 3 (Warm Yellow)
    await selectPhrase(docsPage, '#doc-p3', 'run the global edge cache purge job');
    await docsPage.locator('#exl-hl-banner .exl-hl-color-chip[data-color-id="4"]').click();
    await docsPage.waitForTimeout(220);

    // Attach real inline highlight notes to Highlight 1 & Highlight 2 via Popup Bar
    const hlOverlay = docsPage.locator('#pena-highlighter-overlay-host');
    await docsPage.locator('#doc-p1 .exl-hl-highlight[data-highlight-id]').first().click();
    await docsPage.waitForTimeout(240);
    await hlOverlay.locator('[data-action="toggle-note"]').first().click();
    await docsPage.waitForTimeout(150);
    await hlOverlay.locator('.note-ta').fill('Confirm SAML & OAuth relay-state parity across all 3 edge clusters.');
    await hlOverlay.locator('.tag-input').fill('architecture');
    await hlOverlay.locator('.tag-input').press('Enter');
    await hlOverlay.locator('[data-action="save-note"]').click();
    await docsPage.waitForTimeout(240);

    await docsPage.locator('#doc-p2 .exl-hl-highlight[data-highlight-id]').first().click();
    await docsPage.waitForTimeout(240);
    await hlOverlay.locator('[data-action="toggle-note"]').first().click();
    await docsPage.waitForTimeout(150);
    await hlOverlay.locator('.note-ta').fill('Audit TLS 1.3 cipher list before v2.4 cutover.');
    await hlOverlay.locator('.tag-input').fill('security');
    await hlOverlay.locator('.tag-input').press('Enter');
    await hlOverlay.locator('[data-action="save-note"]').click();
    await docsPage.waitForTimeout(240);

    await docsPage.locator('#doc-p3 .exl-hl-highlight[data-highlight-id]').first().click();
    await docsPage.waitForTimeout(240);
    await hlOverlay.locator('[data-action="toggle-note"]').first().click();
    await docsPage.waitForTimeout(150);
    await hlOverlay.locator('.note-ta').fill('Confirm edge purge propagates within 60s.');
    await hlOverlay.locator('[data-action="save-note"]').click();
    await docsPage.waitForTimeout(240);

    // Create a clean Stacked Sticky Note on the upper-right of the docs page (zero overlap with bottom-left Popup Bar!)
    await docsPage.locator('#exl-hl-banner .exl-hl-btn', { hasText: 'Add Note' }).click();
    await docsPage.waitForSelector('.exl-hl-note', { state: 'visible', timeout: 5000 });
    const sticky1 = docsPage.locator('.exl-hl-note').last();
    await sticky1.evaluate((el) => {
      el.style.left = '710px';
      el.style.top = '156px';
      const card = el.querySelector('.exl-hl-note-content');
      if (card) {
        card.style.width = '284px';
        card.style.height = '148px';
      }
    });
    await sticky1.locator('.exl-hl-note-title-input').fill('v2.4 Rollout Checklist');
    await sticky1.locator('.exl-hl-note-editor').click();
    await sticky1.locator('.exl-hl-note-editor').type('• Relay-state binding verified\n• API key blurred before capture\n• Trigger global edge cache purge');
    await docsPage.waitForTimeout(200);

    // Click Highlight 3 (bottom-left) so Popup Bar v2 displays completely clear of the top-right Sticky Note,
    // AND hover Sticky Note so BOTH the Popup Bar and the full-opacity Sticky Note Options Dock + Toolbar show cleanly!
    await docsPage.locator('#doc-p3 .exl-hl-highlight[data-highlight-id]').first().click();
    await docsPage.waitForTimeout(260);
    await docsPage.evaluate(() => {
      document.querySelectorAll('.exl-hl-toast').forEach((t) => t.remove());
    });
    await sticky1.locator('.exl-hl-note-content').hover();
    await docsPage.waitForTimeout(240);

    const shot1DocsBase64 = (await docsPage.screenshot()).toString('base64');

    // Clean docs poster frame (used for saved shot thumbnail & saved video poster — zero spinner!)
    const docsCleanPage = await context.newPage();
    await docsCleanPage.setViewportSize({ width: 920, height: 580 });
    await docsCleanPage.goto(demoUrl, { waitUntil: 'networkidle' });
    await docsCleanPage.waitForTimeout(260);
    await docsCleanPage.evaluate(() => {
      document.getElementById('exl-hl-banner')?.remove();
      document.querySelectorAll('.exl-hl-note, .exl-hl-toast').forEach((n) => n.remove());
    });
    const cleanDocsPoster64 = (await docsCleanPage.screenshot()).toString('base64');
    await docsCleanPage.close();

    // Seed real Side Panel items using EXACT storage keys used by sidepanel.js:
    //   exl_screenshots_v1_<id>, exl_recordings_v1_<id>, exl_notes_v2_default_<url>, exl_bookmarks_v1
    await sw.evaluate(async ({ demoUrl, cleanDocsPoster64 }) => {
      const now = Date.now();
      const posterDataUrl = `data:image/png;base64,${cleanDocsPoster64}`;
      await chrome.storage.local.set({
        'exl_notes_v2_default_https://docs.horizoncloud.dev/guides/webhooks': {
          note_remote_webhooks: {
            id: 'note_remote_webhooks',
            title: 'Webhook Retry Backoff',
            content: 'Verify exponential backoff caps at 60s and preserves idempotency header across retries.',
            color: 'blue',
            pinMode: 'element',
            pinAnchor: { isDocument: true, selector: '', offsetX: 120, offsetY: 420 },
            pageUrl: 'https://docs.horizoncloud.dev/guides/webhooks',
            timestamp: now - 3600_000
          }
        },
        exl_screenshots_v1_shot_demo_1: {
          id: 'shot_demo_1',
          title: 'API Gateway — Full Page Audit',
          url: demoUrl,
          captureMode: 'Full Page',
          width: 1280,
          height: 2340,
          thumbnail: posterDataUrl,
          dataUrl: posterDataUrl,
          timestamp: now - 900_000
        },
        exl_recordings_v1_rec_demo_1: {
          id: 'rec_demo_1',
          title: 'API Gateway Walkthrough Clip',
          url: demoUrl,
          durationMs: 12000,
          sizeBytes: 348200,
          mimeType: 'video/webm;codecs=vp9,opus',
          fileExt: 'webm',
          poster: posterDataUrl,
          hasIdbBlob: false,
          timestamp: now - 420_000
        }
      });
    }, { demoUrl, cleanDocsPoster64 });

    // Capture REAL Side Panel (Highlights tab) at 396px wide so Search input + All Layers + All Sites never clip!
    const spPage = await context.newPage();
    await spPage.setViewportSize({ width: 396, height: 640 });
    await spPage.goto(`chrome-extension://${extId}/sidepanel.html`, { waitUntil: 'networkidle' });
    await hideScrollbars(spPage);
    await spPage.locator('#tab-highlights').click();
    await spPage.locator('#highlights-scope').selectOption('all');
    await spPage.waitForTimeout(420);
    await sanitizeLocalUrls(spPage);
    const spHighlights64 = (await spPage.screenshot()).toString('base64');

    // =========================================================================
    // SCREENSHOT 1 (1280x800): Multi-Layer Workspaces, Inline & Sticky Notes,
    // Blur Redaction & Unified Side Panel Archive
    // =========================================================================
    const shot1HTML = `<!DOCTYPE html><html><head><style>
      ${sharedCanvasCSS()}
      .split-browser { flex: 1; min-height: 0; display: flex; }
      .split-browser .win-body { display: flex; flex-direction: row; background: #0d1221; }
      .pane-web {
        width: 828px;
        height: 100%;
        overflow: hidden;
        border-right: 1px solid rgba(255,255,255,0.14);
        position: relative;
        background: #ffffff;
      }
      .pane-web img.web-img {
        width: 828px;
        height: 100%;
        object-fit: cover;
        object-position: left top;
        display: block;
      }
      .pane-sp {
        width: 396px;
        height: 100%;
        overflow: hidden;
        background: #0b0f19;
        box-shadow: -10px 0 28px rgba(0,0,0,0.45);
      }
      .pane-sp img {
        width: 396px;
        height: 100%;
        object-fit: cover;
        object-position: top;
        display: block;
      }
      .fab-badge-demo {
        position: absolute;
        right: 18px;
        bottom: 18px;
        width: 44px;
        height: 44px;
        border-radius: 50%;
        background: linear-gradient(135deg, #f59227, #ee5a6f, #dd428f, #9353d3);
        box-shadow: 0 10px 26px rgba(221, 66, 143, 0.52), 0 0 0 2px rgba(255,255,255,0.28);
        display: flex;
        align-items: center;
        justify-content: center;
        opacity: 0.92;
      }
      .fab-badge-demo img { width: 24px; height: 24px; border-radius: 6px; object-fit: contain; }
    </style></head><body>
      ${headerHTML({
        icon64: icon48Base64,
        eyebrow: 'MULTI-LAYER WORKSPACES & SIDE PANEL ARCHIVE',
        titleHTML: 'Highlight, Redact &amp; <span class="grad-pena">Organize in Layers</span>',
        subtitle: '11-color highlights, Blur/Solid/Match-BG redaction, inline &amp; sticky notes, and a unified Side Panel archive.',
        pills: [
          { dot: 'dot-amber', label: 'Multi-Layer Workspaces' },
          { dot: 'dot-pink', label: 'Inline & Sticky Notes' },
          { dot: 'dot-indigo', label: 'Side Panel Archive' }
        ]
      })}
      <div class="win-frame split-browser">
        <div class="win-bar">
          <div class="win-dots"><i class="d-r"></i><i class="d-y"></i><i class="d-g"></i></div>
          <div class="win-url">🔒 docs.horizoncloud.dev/guides/api-gateway</div>
          <div class="win-icon"><img src="data:image/png;base64,${icon48Base64}" alt="" /></div>
        </div>
        <div class="win-body">
          <div class="pane-web">
            <img class="web-img" src="data:image/png;base64,${shot1DocsBase64}" alt="" />
            <div class="fab-badge-demo"><img src="data:image/png;base64,${icon48Base64}" alt="" /></div>
          </div>
          <div class="pane-sp">
            <img src="data:image/png;base64,${spHighlights64}" alt="" />
          </div>
        </div>
      </div>
    </body></html>`;
    await renderComposite(context, shot1HTML, path.join(OUT_DIR, 'screenshot-1-banner-highlights-sticky.png'));

    // =========================================================================
    // SCREENSHOT 2 (1280x800): Unicode Text Formatter, Inline & Sticky Notes
    // & Unified Side Panel Archive
    // =========================================================================
    await docsPage.bringToFront();
    await sticky1.locator('.exl-hl-note-content').hover();
    await docsPage.waitForTimeout(160);
    await sticky1.locator('.exl-hl-note-pin-btn').click();
    await docsPage.waitForTimeout(220);

    await spPage.bringToFront();
    await spPage.setViewportSize({ width: 472, height: 612 });
    await spPage.locator('#tab-all').click();
    await spPage.waitForTimeout(420);
    await sanitizeLocalUrls(spPage);
    const spSticky64 = (await spPage.screenshot()).toString('base64');

    const shot2HTML = `<!DOCTYPE html><html><head><style>
      ${sharedCanvasCSS()}
      .s2-grid {
        flex: 1;
        min-height: 0;
        display: grid;
        grid-template-columns: 1.38fr 1fr;
        gap: 18px;
      }
      .s2-left-col {
        display: flex;
        flex-direction: column;
        gap: 14px;
        min-height: 0;
      }
      .fmt-canvas {
        background: #ffffff;
        color: #0f172a;
        padding: 18px 20px;
        height: 100%;
        position: relative;
        overflow: hidden;
      }
      .fmt-tabs {
        display: flex;
        gap: 20px;
        border-bottom: 1px solid #e2e8f0;
        padding-bottom: 8px;
        margin-bottom: 12px;
        font-size: 13px;
        font-weight: 600;
        color: #64748b;
      }
      .fmt-tabs .active {
        color: #2563eb;
        border-bottom: 2.5px solid #2563eb;
        padding-bottom: 8px;
        margin-bottom: -9px;
      }
      .fmt-row-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 9px;
      }
      .fmt-row-head h3 { font-size: 14.5px; font-weight: 700; color: #0f172a; }
      .fmt-saved-pill {
        font-size: 11px;
        font-weight: 600;
        color: #047857;
        background: #ecfdf5;
        border: 1px solid #a7f3d0;
        padding: 3px 10px;
        border-radius: 999px;
      }
      .fmt-textarea {
        border: 2px solid #2563eb;
        border-radius: 10px;
        padding: 12px 14px;
        font-size: 13.5px;
        line-height: 1.6;
        color: #0f172a;
        background: #ffffff;
        min-height: 82px;
        box-shadow: 0 0 0 3px rgba(37,99,235,0.1);
      }
      .fmt-sel {
        background: #2563eb;
        color: #ffffff;
        padding: 1px 4px;
        border-radius: 3px;
      }
      .fmt-action-row {
        display: flex;
        justify-content: flex-end;
        margin-top: 9px;
      }
      .fmt-post-btn {
        background: #2563eb;
        color: #ffffff;
        border: none;
        border-radius: 7px;
        padding: 6px 14px;
        font-size: 12px;
        font-weight: 600;
      }
      .ctx-menu {
        position: absolute;
        background: #ffffff;
        border: 1px solid #cbd5e1;
        border-radius: 10px;
        box-shadow: 0 18px 42px rgba(15, 23, 42, 0.24), 0 4px 12px rgba(15, 23, 42, 0.12);
        padding: 5px 0;
        font-size: 12.5px;
        color: #1e293b;
        z-index: 10;
      }
      .ctx-item {
        padding: 6px 13px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        white-space: nowrap;
      }
      .ctx-item.hi { background: #eef2ff; color: #3730a3; font-weight: 600; }
      .ctx-item.active-blue { background: #2563eb; color: #ffffff; font-weight: 600; }
      .ctx-sep { height: 1px; background: #e2e8f0; margin: 4px 0; }
      .ctx-shortcut { color: #94a3b8; font-size: 11px; }
      .ctx-brand { display: inline-flex; align-items: center; gap: 8px; }
      .ctx-brand img { width: 15px; height: 15px; border-radius: 3px; }
      .ctx-muted { color: #64748b; }

      .bridge-card {
        background: rgba(15, 21, 37, 0.94);
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 14px;
        padding: 13px 16px;
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: center;
        gap: 12px;
        box-shadow: 0 16px 36px rgba(0,0,0,0.48);
      }
      .mini-box {
        background: rgba(30, 41, 59, 0.62);
        border: 1px solid rgba(255,255,255,0.1);
        border-radius: 10px;
        padding: 10px 12px;
      }
      .mini-kicker {
        font-size: 10px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: #a5b4fc;
        margin-bottom: 4px;
      }
      .mini-quote {
        font-size: 12px;
        color: #f8fafc;
        font-weight: 600;
        background: rgba(251, 191, 36, 0.18);
        border-left: 3px solid #fbbf24;
        padding: 4px 8px;
        border-radius: 4px;
        margin-bottom: 5px;
      }
      .mini-note-text { font-size: 11.5px; color: #cbd5e1; }
      .mini-sticky {
        background: #fefce8;
        color: #1e293b;
        border-radius: 9px;
        padding: 9px 11px;
        border: 1px solid rgba(234, 179, 8, 0.45);
        box-shadow: 0 8px 20px rgba(0,0,0,0.3);
      }
      .mini-sticky-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 11.5px;
        font-weight: 800;
        color: #0f172a;
        margin-bottom: 4px;
      }
      .mini-pin-tag {
        font-size: 9.5px;
        font-weight: 700;
        background: #e0e7ff;
        color: #3730a3;
        padding: 1px 6px;
        border-radius: 999px;
      }
      .mini-sticky p { font-size: 11px; color: #334155; line-height: 1.45; }
      .bridge-arrow {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 3px;
        font-size: 10px;
        font-weight: 700;
        color: #f472b6;
      }
      .bridge-arrow span.sym {
        font-size: 18px;
        background: rgba(244, 114, 182, 0.16);
        border: 1px solid rgba(244, 114, 182, 0.45);
        width: 34px;
        height: 34px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
      }
    </style></head><body>
      ${headerHTML({
        icon64: icon48Base64,
        eyebrow: 'TEXT FORMATTER, INLINE & STICKY NOTES & ARCHIVE',
        titleHTML: 'Format Text &amp; <span class="grad-pena">Keep Every Note Organized</span>',
        subtitle: 'Style plain text inputs with Unicode Bold/Italic/Code, pin notes to scrollable areas, and browse your Side Panel archive.',
        pills: [
          { dot: 'dot-cyan', label: 'Unicode Text Formatter' },
          { dot: 'dot-amber', label: 'Inline & Sticky Notes' },
          { dot: 'dot-indigo', label: 'Side Panel Archive' }
        ]
      })}
      <div class="s2-grid">
        <div class="s2-left-col">
          <div class="win-frame" style="flex: 1;">
            <div class="win-bar">
              <div class="win-dots"><i class="d-r"></i><i class="d-y"></i><i class="d-g"></i></div>
              <div class="win-url">Unicode Text Formatter — Works in Any Input or Textarea</div>
              <div class="win-icon"><img src="data:image/png;base64,${icon48Base64}" alt="" /></div>
            </div>
            <div class="win-body">
              <div class="fmt-canvas">
                <div class="fmt-tabs">
                  <span class="active">Release Update</span>
                  <span>Review Notes</span>
                  <span>Checklist</span>
                </div>
                <div class="fmt-row-head">
                  <h3>Post Comment / Status Note</h3>
                  <span class="fmt-saved-pill">✓ Unicode — Pastes Anywhere</span>
                </div>
                <div class="fmt-textarea">
                  𝗥𝗼𝗼𝘁 𝗰𝗮𝘂𝘀𝗲: 𝗦𝗦𝗢 𝗰𝗮𝗹𝗹𝗯𝗮𝗰𝗸 mismatch in <span class="fmt-sel">relay-state</span> config — updated 𝙲𝚘𝚍𝚎 gateway endpoint and verified 𝘛𝘓𝘚 1.3 login. ✓
                </div>
                <div class="fmt-action-row">
                  <button class="fmt-post-btn" type="button">Publish Update</button>
                </div>

                <!-- Cascading Context Menus cleanly positioned below Publish Update -->
                <div class="ctx-menu" style="left: 20px; top: 170px; width: 218px;">
                  <div class="ctx-item"><span>Cut</span><span class="ctx-shortcut">Ctrl+X</span></div>
                  <div class="ctx-item"><span>Copy</span><span class="ctx-shortcut">Ctrl+C</span></div>
                  <div class="ctx-item"><span>Paste</span><span class="ctx-shortcut">Ctrl+V</span></div>
                  <div class="ctx-sep"></div>
                  <div class="ctx-item hi">
                    <span class="ctx-brand"><img src="data:image/png;base64,${icon48Base64}" alt="" />Pena Text Formatter</span>
                    <span>▸</span>
                  </div>
                  <div class="ctx-sep"></div>
                  <div class="ctx-item"><span>Inspect</span><span class="ctx-shortcut">Ctrl+Shift+I</span></div>
                </div>

                <div class="ctx-menu" style="left: 236px; top: 236px; width: 144px;">
                  <div class="ctx-item hi"><span>Style</span><span>▸</span></div>
                  <div class="ctx-item"><span>Case</span><span>▸</span></div>
                  <div class="ctx-item"><span>Insert Symbol</span><span>▸</span></div>
                </div>

                <div class="ctx-menu" style="left: 378px; top: 214px; width: 192px;">
                  <div class="ctx-item"><span>Bold (𝗕𝗼𝗹𝗱)</span></div>
                  <div class="ctx-item active-blue"><span>Italic (𝘐𝘵𝘢𝘭𝘪𝘤)</span></div>
                  <div class="ctx-item"><span>Bold Italic (𝙄𝙩𝙖𝙡𝙞𝙘)</span></div>
                  <div class="ctx-item"><span>Bold Serif (𝐒𝐞𝐫𝐢𝐟)</span></div>
                  <div class="ctx-item"><span>Code (𝙲𝚘𝚍𝚎)</span></div>
                  <div class="ctx-sep"></div>
                  <div class="ctx-item ctx-muted"><span>Remove Formatting</span></div>
                </div>
              </div>
            </div>
          </div>

          <div class="bridge-card">
            <div class="mini-box">
              <div class="mini-kicker">Text-Attached Highlight Note</div>
              <div class="mini-quote">"...enforces strict relay-state binding"</div>
              <div class="mini-note-text">📝 Confirm SAML &amp; OAuth parity across 3 edge clusters.</div>
            </div>
            <div class="bridge-arrow">
              <span class="sym">⇄</span>
              <span>1-Click Convert</span>
            </div>
            <div class="mini-sticky">
              <div class="mini-sticky-head">
                <span>📌 Pinned Sticky Note</span>
                <span class="mini-pin-tag">Area-Pinned</span>
              </div>
              <p>Follows scrollable panes, fades cleanly when idle, and hover-peeks when collapsed.</p>
            </div>
          </div>
        </div>

        <div class="win-frame">
          <div class="win-bar">
            <div class="win-dots"><i class="d-r"></i><i class="d-y"></i><i class="d-g"></i></div>
            <div class="win-url">Unified Side Panel Archive · 6 Scoped Tabs</div>
            <div class="win-icon"><img src="data:image/png;base64,${icon48Base64}" alt="" /></div>
          </div>
          <div class="win-body" style="background:#0b0f19;">
            <img src="data:image/png;base64,${spSticky64}" style="width:100%;height:100%;object-fit:cover;object-position:top;display:block;" alt="" />
          </div>
        </div>
      </div>
    </body></html>`;
    await renderComposite(context, shot2HTML, path.join(OUT_DIR, 'screenshot-2-sidepanel-workspace.png'));

    // =========================================================================
    // SCREENSHOT 3 (1280x800): Screenshot Editing Studio + Multi-Mode Web Capture & Export
    // =========================================================================
    await docsPage.bringToFront();
    await docsPage.setViewportSize({ width: 1060, height: 814 });
    await docsPage.evaluate(() => {
      document.querySelectorAll('.exl-hl-note, .exl-hl-toast').forEach((n) => n.remove());
      document.getElementById('exl-hl-banner')?.remove();
      const overlay = document.getElementById('pena-highlighter-overlay-host');
      if (overlay && typeof overlay.hidePopover === 'function') {
        try { overlay.hidePopover(); } catch (_) {}
      }
    });
    await docsPage.waitForTimeout(160);

    const studioTabPromise = context.waitForEvent('page', {
      predicate: (p) => p.url().includes('screenshot-studio.html'),
      timeout: 12000
    });
    await sw.evaluate(async (targetPrefix) => {
      const tabs = await chrome.tabs.query({});
      const t = tabs.find((x) => x.url && x.url.startsWith(targetPrefix));
      if (t?.id) await chrome.tabs.sendMessage(t.id, { action: 'startScreenshotCapture', mode: 'visible' });
    }, baseUrl);
    const studioPage = await studioTabPromise;
    await studioPage.setViewportSize({ width: 1060, height: 814 });
    await studioPage.waitForSelector('#exl-annotation-canvas', { state: 'visible', timeout: 10000 });
    await hideScrollbars(studioPage);
    await studioPage.waitForTimeout(350);

    // Draw vibrant amber Rectangle + Ruler highlight, Solid Redact bar, and crisp Red Arrow!
    const canvasBox = await studioPage.locator('.upper-canvas').boundingBox();
    if (canvasBox) {
      // Set Studio color input to warm highlighter amber/gold (#f59e0b) for authentic highlight look
      await studioPage.locator('#exl-annotation-modal input[type="color"]').first().evaluate((inp) => {
        inp.value = '#f59e0b';
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await studioPage.waitForTimeout(100);

      // 1. Highlight -> Rectangle cleanly over "API Gateway — Edge Routing & Key Rotation" heading
      await studioPage.locator('#exl-annotation-modal button', { hasText: 'Highlight' }).first().click();
      await studioPage.waitForTimeout(130);
      await studioPage.locator('#exl-highlight-subbar [data-hl-mode="rect"]').click();
      await studioPage.waitForTimeout(100);
      await studioPage.mouse.move(canvasBox.x + 220, canvasBox.y + 132);
      await studioPage.mouse.down();
      await studioPage.mouse.move(canvasBox.x + 680, canvasBox.y + 168, { steps: 6 });
      await studioPage.mouse.up();
      await studioPage.waitForTimeout(140);

      // 2. Redact -> Solid dark-slate bar over sensitive staging secrets phrase
      const redactBtn = studioPage.locator('#exl-annotation-modal button', { hasText: /Redact/i }).first();
      if (await redactBtn.count()) {
        await redactBtn.click();
        await studioPage.waitForTimeout(120);
        const solidRedactBtn = studioPage.locator('#exl-redact-subbar [data-redact-style="solid"]');
        if (await solidRedactBtn.count()) {
          await solidRedactBtn.click();
          await studioPage.waitForTimeout(80);
        }
        await studioPage.mouse.move(canvasBox.x + 286, canvasBox.y + 422);
        await studioPage.mouse.down();
        await studioPage.mouse.move(canvasBox.x + 560, canvasBox.y + 444, { steps: 6 });
        await studioPage.mouse.up();
        await studioPage.waitForTimeout(140);
      }

      // 3. Red Arrow pointing directly to the redacted credential clause
      await studioPage.locator('#exl-annotation-modal input[type="color"]').first().evaluate((inp) => {
        inp.value = '#ef4444';
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
      });
      const arrowBtn = studioPage.locator('#exl-annotation-modal button', { hasText: /Arrow/i }).first();
      if (await arrowBtn.count()) {
        await arrowBtn.click();
        await studioPage.waitForTimeout(120);
        await studioPage.mouse.move(canvasBox.x + 710, canvasBox.y + 372);
        await studioPage.mouse.down();
        await studioPage.mouse.move(canvasBox.x + 572, canvasBox.y + 424, { steps: 6 });
        await studioPage.mouse.up();
        await studioPage.waitForTimeout(140);
      }

      // 4. Switch back to amber Highlight -> Ruler & stamp clean Ruler highlight (keeps Ruler readout + sliders active!)
      await studioPage.locator('#exl-annotation-modal input[type="color"]').first().evaluate((inp) => {
        inp.value = '#f59e0b';
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await studioPage.locator('#exl-annotation-modal button', { hasText: 'Highlight' }).first().click();
      await studioPage.waitForTimeout(120);
      await studioPage.locator('#exl-highlight-subbar [data-hl-mode="ruler"]').click();
      await studioPage.waitForTimeout(120);
      await studioPage.mouse.move(canvasBox.x + 345, canvasBox.y + 308);
      await studioPage.mouse.click(canvasBox.x + 345, canvasBox.y + 308);
      await studioPage.waitForTimeout(180);
    }

    const studioShot64 = (await studioPage.screenshot()).toString('base64');
    await studioPage.close().catch(() => {});

    // Capture REAL Side Panel Shots tab (5-mode capture bar + real saved screenshot card!)
    await spPage.setViewportSize({ width: 416, height: 340 });
    await spPage.locator('#tab-captured').click();
    await spPage.waitForTimeout(350);
    await spPage.evaluate(() => {
      // Compact Shots panel slightly so 5-mode buttons + full saved shot card with Edit/PNG/JPEG all appear cleanly
      document.querySelector('.sp-header')?.style.setProperty('display', 'none');
      document.querySelector('.tabs')?.style.setProperty('display', 'none');
      const sec = document.getElementById('content-captured');
      if (sec) sec.style.paddingTop = '8px';
    });
    await sanitizeLocalUrls(spPage);
    await spPage.waitForTimeout(150);
    const spShots64 = (await spPage.screenshot()).toString('base64');

    // Capture REAL Side Panel Videos tab (Record Current Tab + real seeded clip + OPEN MP4/GIF Export Drawer!)
    await spPage.setViewportSize({ width: 416, height: 360 });
    await spPage.evaluate(() => {
      document.getElementById('tab-recorded')?.click();
    });
    await spPage.waitForTimeout(420);
    await sanitizeLocalUrls(spPage);
    const mp4Toggle = spPage.locator('#recorded-list [data-act="toggle-mp4"]').first();
    if (await mp4Toggle.count()) {
      await mp4Toggle.click();
      await spPage.waitForTimeout(260);
    }
    await spPage.evaluate(() => {
      document.querySelector('.sp-header')?.style.setProperty('display', 'none');
      document.querySelector('.tabs')?.style.setProperty('display', 'none');
      const sec = document.getElementById('content-recorded');
      if (sec) sec.style.paddingTop = '8px';
    });
    await spPage.waitForTimeout(150);
    const spVideos64 = (await spPage.screenshot()).toString('base64');

    const shot3HTML = `<!DOCTYPE html><html><head><style>
      ${sharedCanvasCSS()}
      .s3-grid {
        flex: 1;
        min-height: 0;
        display: grid;
        grid-template-columns: 1.94fr 1fr;
        gap: 16px;
      }
      .s3-right-stack {
        display: flex;
        flex-direction: column;
        gap: 12px;
        min-height: 0;
      }
    </style></head><body>
      ${headerHTML({
        icon64: icon48Base64,
        eyebrow: 'SCREENSHOT EDITING STUDIO & MULTI-MODE WEB CAPTURE',
        titleHTML: 'Screenshot Studio &amp; <span class="grad-cool">Multi-Mode Web Capture</span>',
        subtitle: 'Precision Ruler, Handsfree &amp; Rectangle annotation tools paired with 5-mode screenshots and WebM / MP4 / GIF tab recording.',
        pills: [
          { dot: 'dot-amber', label: 'Screenshot Editing Studio' },
          { dot: 'dot-pink', label: 'Multi-Mode Capture & Export' }
        ]
      })}
      <div class="s3-grid">
        <div class="win-frame">
          <div class="win-bar">
            <div class="win-dots"><i class="d-r"></i><i class="d-y"></i><i class="d-g"></i></div>
            <div class="win-url">Screenshot Editing Studio — Pena</div>
            <div class="win-icon"><img src="data:image/png;base64,${icon48Base64}" alt="" /></div>
          </div>
          <div class="win-body" style="background:#0f172a;">
            <img src="data:image/png;base64,${studioShot64}" style="width:100%;height:100%;object-fit:cover;object-position:top center;display:block;" alt="" />
          </div>
        </div>

        <div class="s3-right-stack">
          <div class="panel-card" style="height: 298px;">
            <div class="panel-head">
              <span>📸 5-Mode Web Capture</span>
              <span class="panel-tag">PNG &amp; JPEG</span>
            </div>
            <div class="win-body" style="background:#0b0f19;">
              <img src="data:image/png;base64,${spShots64}" style="width:100%;height:100%;object-fit:cover;object-position:top;display:block;" alt="" />
            </div>
          </div>
          <div class="panel-card" style="flex: 1;">
            <div class="panel-head">
              <span>🎥 Tab Capture &amp; Export</span>
              <span class="panel-tag">WEBM · MP4 · GIF</span>
            </div>
            <div class="win-body" style="background:#0b0f19;">
              <img src="data:image/png;base64,${spVideos64}" style="width:100%;height:100%;object-fit:cover;object-position:top;display:block;" alt="" />
            </div>
          </div>
        </div>
      </div>
    </body></html>`;
    await renderComposite(context, shot3HTML, path.join(OUT_DIR, 'screenshot-3-screenshot-studio.png'));

    // =========================================================================
    // SCREENSHOT 4 (1280x800): Global Meeting Finder, Live Solar Map & Converter
    // (5 seeded global cities, zero scrollbars, zero clipping!)
    // =========================================================================
    const popClock = await context.newPage();
    await popClock.setViewportSize({ width: 760, height: 675 });
    await popClock.goto(`chrome-extension://${extId}/popup.html?tab=clock`, { waitUntil: 'networkidle' });
    await hideScrollbars(popClock);
    await popClock.waitForSelector('.wc-subtab-btn', { state: 'visible', timeout: 6000 });
    await popClock.locator('.wc-subtab-btn', { hasText: 'Meeting' }).click();
    await popClock.waitForTimeout(380);
    await popClock.evaluate(() => {
      document.documentElement.style.maxHeight = 'none';
      document.body.style.overflow = 'hidden';
      const scroller = document.querySelector('.wc-meeting-list');
      if (scroller) scroller.style.maxHeight = 'none';
    });
    const meetSlot = popClock.locator('.wc-meeting-list .wc-insert-slot[data-insert-index="1"]');
    if (await meetSlot.count()) {
      await meetSlot.hover();
      await popClock.waitForTimeout(180);
    }
    const clockMeeting64 = (await popClock.screenshot()).toString('base64');

    // 4B. Right top card: Real Solar World Map SVG cleanly framed (zero horizontal scrollbar!)
    const mapPage = await context.newPage();
    await mapPage.setViewportSize({ width: 760, height: 520 });
    await mapPage.goto(`chrome-extension://${extId}/popup.html?tab=clock`, { waitUntil: 'networkidle' });
    await hideScrollbars(mapPage);
    await mapPage.waitForSelector('.wc-subtab-btn', { state: 'visible', timeout: 6000 });
    await mapPage.locator('.wc-subtab-btn', { hasText: /Map/i }).click();
    await mapPage.waitForTimeout(450);
    const mapSvg = mapPage.locator('#popup-worldclock-root .wc-map-frame svg');
    const clockMap64 = (await mapSvg.screenshot()).toString('base64');
    await mapPage.close();

    // 4C. Right bottom card: Real Live City Converter rows + Copy Format Bar ONLY (hide world map so zero shrinkage!)
    const convPage = await context.newPage();
    await convPage.setViewportSize({ width: 520, height: 420 });
    await convPage.goto(`chrome-extension://${extId}/popup.html?tab=clock`, { waitUntil: 'networkidle' });
    await hideScrollbars(convPage);
    await convPage.waitForSelector('.wc-city-card', { state: 'visible', timeout: 6000 });
    await convPage.evaluate(() => {
      // Override fixed popup width so converter rows reflow cleanly at 500px full-bleed!
      document.documentElement.classList.remove('is-clock-wide');
      document.documentElement.style.width = '520px';
      document.documentElement.style.maxHeight = 'none';
      document.body.style.padding = '8px 10px';
      document.body.style.background = '#0b1020';
      document.body.style.overflow = 'hidden';
      document.querySelectorAll('.header, .tabs, .wc-search-wrap, .wc-subtabs-bar, .wc-toolbar-row').forEach((el) => {
        el.style.display = 'none';
      });
      // Hide only top search bar inside worldclock root, keep Converter cards + CopyActions bar!
      const root = document.getElementById('popup-worldclock-root');
      if (root) {
        const firstInputRow = root.querySelector('input')?.closest('div')?.parentElement;
        if (firstInputRow && !firstInputRow.classList.contains('wc-surface')) {
          firstInputRow.style.display = 'none';
        }
        root.querySelectorAll('.wc-subtab-btn').forEach((b) => {
          if (b.parentElement) b.parentElement.style.display = 'none';
        });
      }
      // Show top 4 crisp cities + Copy bar cleanly without clipping
      const cards = document.querySelectorAll('.wc-city-card');
      cards.forEach((c, idx) => { if (idx >= 4) c.style.display = 'none'; });
    });
    await convPage.waitForTimeout(240);
    const clockConverter64 = (await convPage.locator('#popup-worldclock-root .wc-surface').first().screenshot()).toString('base64');
    await convPage.close();
    await popClock.close();

    const shot4HTML = `<!DOCTYPE html><html><head><style>
      ${sharedCanvasCSS()}
      .s4-grid {
        flex: 1;
        min-height: 0;
        display: grid;
        grid-template-columns: 734px 1fr;
        gap: 16px;
      }
      .s4-right {
        display: flex;
        flex-direction: column;
        gap: 14px;
        min-height: 0;
      }
    </style></head><body>
      ${headerHTML({
        icon64: icon48Base64,
        eyebrow: 'WORLD CLOCK & GLOBAL MEETING FINDER',
        titleHTML: 'Global <span class="grad-cool">Meeting Finder</span> &amp; Invite Copy',
        subtitle: 'Spot overlap across timezones in seconds, drag or hover (+) to add cities, track live day/night zones, and copy invite times.',
        pills: [
          { dot: 'dot-emerald', label: 'Global Meeting Finder' },
          { dot: 'dot-cyan', label: 'Instant Invite Copy' },
          { dot: 'dot-indigo', label: 'Live Solar Map' }
        ]
      })}
      <div class="s4-grid">
        <div class="win-frame">
          <div class="win-bar">
            <div class="win-dots"><i class="d-r"></i><i class="d-y"></i><i class="d-g"></i></div>
            <div class="win-url">Expanded 760px Popup · 24-Hour Meeting Finder &amp; Drag Reorder</div>
            <div class="win-icon"><img src="data:image/png;base64,${icon48Base64}" alt="" /></div>
          </div>
          <div class="win-body" style="background:#0f172a;display:flex;align-items:flex-start;justify-content:center;">
            <img src="data:image/png;base64,${clockMeeting64}" style="width:100%;height:100%;object-fit:cover;object-position:top center;display:block;background:#0f172a;" alt="" />
          </div>
        </div>

        <div class="s4-right">
          <div class="panel-card" style="height: 266px;">
            <div class="panel-head">
              <span>🗺️ Live Solar Day / Night Map</span>
              <span class="panel-tag">5 Global Cities</span>
            </div>
            <div class="win-body" style="background:#0a1526;display:flex;align-items:center;justify-content:center;padding:8px;">
              <img src="data:image/png;base64,${clockMap64}" style="width:100%;height:100%;object-fit:cover;object-position:center;display:block;border-radius:8px;" alt="" />
            </div>
          </div>
          <div class="panel-card" style="flex: 1;">
            <div class="panel-head">
              <span>🕒 City Converter &amp; Invite Formats</span>
              <span class="panel-tag">12h / 24h · ISO</span>
            </div>
            <div class="win-body" style="background:#0b1020;padding:8px;display:flex;align-items:flex-start;justify-content:center;">
              <img src="data:image/png;base64,${clockConverter64}" style="width:100%;height:100%;object-fit:contain;object-position:top center;display:block;border-radius:8px;" alt="" />
            </div>
          </div>
        </div>
      </div>
    </body></html>`;
    await renderComposite(context, shot4HTML, path.join(OUT_DIR, 'screenshot-4-worldclock-planner.png'));

    // =========================================================================
    // SCREENSHOT 5 (1280x800): Adaptive Floating UI & Toolbar Styles + Whole-Page Theme Engine
    // (Captured at 1120px wide so Style Studio renders in crisp 2-column horizontal layout!)
    // =========================================================================
    const styleStudioPage = await context.newPage();
    await styleStudioPage.setViewportSize({ width: 1120, height: 760 });
    await styleStudioPage.goto(`chrome-extension://${extId}/playground.html`, { waitUntil: 'networkidle' });
    await hideScrollbars(styleStudioPage);
    await styleStudioPage.waitForSelector('#btn-theme', { state: 'visible', timeout: 5000 });
    await styleStudioPage.locator('#btn-theme').click(); // Dark theme
    await styleStudioPage.waitForTimeout(220);

    // Compact studio padding slightly so 2-column landscape fits ultra-tight and crisp!
    await styleStudioPage.addStyleTag({
      content: `
        .top-utility, .studio-header, .studio-tabs { display: none !important; }
        .page-shell { padding: 8px 10px !important; max-width: 1100px !important; }
        .workspace-grid { gap: 14px !important; grid-template-columns: 1fr 1.15fr !important; }
        .panel-card { padding: 14px 16px !important; }
        .style-cards { gap: 7px !important; margin-bottom: 10px !important; }
        .style-card { padding: 9px 11px !important; }
        .try-article { padding: 14px 16px !important; }
      `
    });

    // Tab 1: Popup Bar 4-Style picker + Auto-Demo Pill live in 2-column landscape
    await styleStudioPage.locator('#btn-auto-demo').click();
    await styleStudioPage.waitForTimeout(360);
    const studioPopupBar64 = (await styleStudioPage.locator('[data-tab-panel="popup-bar"]').screenshot()).toString('base64');

    // Tab 2: Floating Corner Menu 4-Pattern picker + Live Morphing Card preview in 2-column landscape
    await styleStudioPage.evaluate(() => {
      document.querySelector('[data-tab="floating-button"]')?.click();
    });
    await styleStudioPage.waitForTimeout(450);
    // Keep only the style cards + live preview cleanly visible without excess height
    await styleStudioPage.evaluate(() => {
      const fabPanel = document.querySelector('[data-tab-panel="floating-button"]');
      if (fabPanel) {
        const previewCanvas = fabPanel.querySelector('.floating-preview-stage, .preview-stage');
        if (previewCanvas) previewCanvas.style.minHeight = '320px';
      }
    });
    const studioFab64 = (await styleStudioPage.locator('[data-tab-panel="floating-button"]').screenshot()).toString('base64');
    await styleStudioPage.close();

    // 5B. Capture real Popup Actions tab with active Theme Engine controls visible (clean domain pill, compact spacing!)
    const popActions = await context.newPage();
    await popActions.setViewportSize({ width: 420, height: 610 });
    await popActions.goto(`chrome-extension://${extId}/popup.html`, { waitUntil: 'networkidle' });
    await hideScrollbars(popActions);
    await popActions.waitForTimeout(300);
    await popActions.evaluate(() => {
      document.documentElement.style.maxHeight = 'none';
      document.body.style.overflow = 'hidden';
      document.body.style.padding = '12px 14px';
      document.querySelectorAll('.card').forEach((c) => {
        c.style.padding = '10px 11px';
        c.style.marginBottom = '9px';
      });
      document.querySelectorAll('.btn').forEach((b) => {
        b.style.padding = '7px 10px';
        b.style.marginBottom = '6px';
        b.style.fontSize = '12px';
      });
      // Replace restricted-page notice (since popup was opened as a tab in headless mode) with active demo site badge
      document.querySelectorAll('span, div').forEach((el) => {
        if (el.childNodes.length === 1 && el.childNodes[0].nodeType === 3 && el.textContent.trim() === 'Restricted page') {
          el.textContent = 'docs.horizoncloud.dev';
          el.style.color = '#a5b4fc';
        }
      });
      // Highlight Dark mode segment to showcase Whole-Page Theme Engine clearly
      const darkBtn = document.querySelector('[data-tm-mode="dark"], #tm-mode-dark, button[data-mode="dark"]');
      if (darkBtn) {
        darkBtn.parentElement?.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
        darkBtn.classList.add('active');
      }
    });
    await popActions.waitForTimeout(160);
    const popActions64 = (await popActions.screenshot()).toString('base64');
    await popActions.close();

    const shot5HTML = `<!DOCTYPE html><html><head><style>
      ${sharedCanvasCSS()}
      .s5-grid {
        flex: 1;
        min-height: 0;
        display: grid;
        grid-template-columns: 1.98fr 1fr;
        gap: 16px;
      }
      .s5-left {
        display: flex;
        flex-direction: column;
        gap: 12px;
        min-height: 0;
      }
      .s5-right {
        display: flex;
        flex-direction: column;
        gap: 12px;
        min-height: 0;
      }
      .privacy-strip {
        background: linear-gradient(135deg, rgba(16, 185, 129, 0.14), rgba(99, 102, 241, 0.16));
        border: 1px solid rgba(52, 211, 153, 0.32);
        border-radius: 12px;
        padding: 10px 14px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-shrink: 0;
      }
      .privacy-strip strong { font-size: 12px; color: #ecfdf5; display: block; }
      .privacy-strip span { font-size: 11px; color: #a7f3d0; }
      .privacy-badge {
        font-size: 10.5px;
        font-weight: 800;
        padding: 4px 10px;
        border-radius: 999px;
        background: rgba(16, 185, 129, 0.22);
        border: 1px solid rgba(52, 211, 153, 0.5);
        color: #6ee7b7;
        white-space: nowrap;
      }
    </style></head><body>
      ${headerHTML({
        icon64: icon48Base64,
        eyebrow: 'ADAPTIVE FLOATING UI, TOOLBAR STYLES & PAGE THEMES',
        titleHTML: 'Customizable <span class="grad-pena">Floating UI &amp; Page Themes</span>',
        subtitle: 'Pick from 4 selection popup bars, 4 animated corner launchers with idle fade &amp; side-switch, plus a Whole-Page Theme Engine.',
        pills: [
          { dot: 'dot-amber', label: 'Adaptive Floating UI' },
          { dot: 'dot-pink', label: '4 Popup Bar Styles' },
          { dot: 'dot-violet', label: 'Whole-Page Themes' }
        ]
      })}
      <div class="s5-grid">
        <div class="s5-left">
          <div class="panel-card" style="flex: 1.06;">
            <div class="panel-head">
              <span>✨ Adaptive Floating Corner Menu (4 Patterns · Side Switch · Hide Per Site)</span>
              <span class="panel-tag">Animated Pena Gradient</span>
            </div>
            <div class="win-body" style="background:#0d111d;padding:4px 6px;display:flex;align-items:flex-start;justify-content:center;">
              <img src="data:image/png;base64,${studioFab64}" style="width:100%;height:100%;object-fit:cover;object-position:top center;display:block;border-radius:8px;" alt="" />
            </div>
          </div>
          <div class="panel-card" style="flex: 0.94;">
            <div class="panel-head">
              <span>🎨 Customizable Selection Popup Bar (Morphing Pill · Radial · Margin Rail · Quick-Stamp)</span>
              <span class="panel-tag">Live Cross-Tab Sync</span>
            </div>
            <div class="win-body" style="background:#0d111d;padding:4px 6px;display:flex;align-items:flex-start;justify-content:center;">
              <img src="data:image/png;base64,${studioPopupBar64}" style="width:100%;height:100%;object-fit:cover;object-position:top center;display:block;border-radius:8px;" alt="" />
            </div>
          </div>
        </div>

        <div class="s5-right">
          <div class="win-frame" style="flex: 1;">
            <div class="win-bar">
              <div class="win-dots"><i class="d-r"></i><i class="d-y"></i><i class="d-g"></i></div>
              <div class="win-url">Pena Popup · Theme Engine &amp; Capture</div>
              <div class="win-icon"><img src="data:image/png;base64,${icon48Base64}" alt="" /></div>
            </div>
            <div class="win-body" style="background:#0f172a;display:flex;justify-content:center;">
              <img src="data:image/png;base64,${popActions64}" style="width:100%;height:100%;object-fit:cover;object-position:top center;display:block;" alt="" />
            </div>
          </div>
          <div class="privacy-strip">
            <div>
              <strong>100% Local Storage + Offline Reader &amp; Walkthrough</strong>
              <span>Zero cloud accounts, zero trackers, JSON/MD/CSV/Archival HTML export.</span>
            </div>
            <span class="privacy-badge">v1.2.0 Local</span>
          </div>
        </div>
      </div>
    </body></html>`;
    await renderComposite(context, shot5HTML, path.join(OUT_DIR, 'screenshot-5-style-studio-walkthrough.png'));

    await spPage.close();
    await docsPage.close();

    // =========================================================================
    // SMALL PROMO TILE (440x280) — Modeled directly on bestExamples/promo-small-440x280.png
    // =========================================================================
    const smallPromoHTML = `<!DOCTYPE html><html><head><style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        width: 440px;
        height: 280px;
        overflow: hidden;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, sans-serif;
        color: #ffffff;
        background-color: #080b16;
        background-image:
          radial-gradient(circle at 86% 18%, rgba(221, 66, 143, 0.34), transparent 46%),
          radial-gradient(circle at 12% 16%, rgba(245, 146, 39, 0.26), transparent 44%),
          radial-gradient(circle at 74% 92%, rgba(99, 102, 241, 0.34), transparent 50%),
          radial-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px);
        background-size: 100% 100%, 100% 100%, 100% 100%, 20px 20px;
        padding: 24px 26px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
      }
      .top-row { display: flex; align-items: center; justify-content: space-between; }
      .logo-box {
        width: 56px;
        height: 56px;
        border-radius: 15px;
        padding: 4px;
        background: rgba(255, 255, 255, 0.07);
        border: 1px solid rgba(255, 255, 255, 0.16);
        box-shadow: 0 12px 28px rgba(221, 66, 143, 0.42);
      }
      .logo-box img { width: 100%; height: 100%; border-radius: 11px; display: block; }
      .ver-pill {
        font-size: 11.5px;
        font-weight: 700;
        color: #e2e8f0;
        background: rgba(15, 23, 42, 0.7);
        border: 1px solid rgba(255, 255, 255, 0.16);
        padding: 5px 12px;
        border-radius: 999px;
      }
      .mid { margin-top: 4px; }
      .title { font-size: 32px; font-weight: 800; letter-spacing: -0.03em; line-height: 1.08; }
      .grad {
        background: linear-gradient(90deg, #fbbf24 0%, #fb7185 45%, #c084fc 80%, #38bdf8 100%);
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
      }
      .sub { font-size: 13.5px; color: #cbd5e1; margin-top: 5px; font-weight: 500; }
      .pills { display: flex; gap: 7px; flex-wrap: nowrap; }
      .pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 10px;
        border-radius: 999px;
        background: rgba(15, 23, 42, 0.8);
        border: 1px solid rgba(255, 255, 255, 0.14);
        font-size: 11px;
        font-weight: 700;
        color: #f1f5f9;
        white-space: nowrap;
      }
      .d { width: 6.5px; height: 6.5px; border-radius: 50%; flex-shrink: 0; }
    </style></head><body>
      <div class="top-row">
        <div class="logo-box"><img src="data:image/png;base64,${icon128Base64}" alt="Pena" /></div>
        <div class="ver-pill">v1.2.0 · 100% Local</div>
      </div>
      <div class="mid">
        <div class="title">Pena <span class="grad">Web Studio</span></div>
        <div class="sub">Highlights, Notes, Capture, Formatter &amp; Clock</div>
      </div>
      <div class="pills">
        <span class="pill"><span class="d" style="background:#fbbf24;"></span>Layers &amp; Notes</span>
        <span class="pill"><span class="d" style="background:#f472b6;"></span>Studio &amp; Capture</span>
        <span class="pill"><span class="d" style="background:#38bdf8;"></span>Meeting Finder</span>
      </div>
    </body></html>`;
    await renderComposite(context, smallPromoHTML, path.join(OUT_DIR, 'promo-small-440x280.png'), 440, 280);

    // =========================================================================
    // MARQUEE PROMO TILE (1400x560) — Pure macOS App Window Collage (NO repeated headlines!)
    // Modeled directly on bestExamples/promo-marquee-1400x560.png
    // =========================================================================
    const marqueeHTML = `<!DOCTYPE html><html><head><style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        width: 1400px;
        height: 560px;
        overflow: hidden;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, sans-serif;
        color: #ffffff;
        background-color: #070a15;
        background-image:
          radial-gradient(circle at 14% 20%, rgba(245, 146, 39, 0.26), transparent 36%),
          radial-gradient(circle at 38% 12%, rgba(221, 66, 143, 0.24), transparent 38%),
          radial-gradient(circle at 86% 24%, rgba(56, 189, 248, 0.24), transparent 40%),
          radial-gradient(circle at 72% 88%, rgba(99, 102, 241, 0.30), transparent 45%),
          radial-gradient(rgba(255, 255, 255, 0.065) 1px, transparent 1px);
        background-size: 100% 100%, 100% 100%, 100% 100%, 100% 100%, 24px 24px;
        display: grid;
        grid-template-columns: 585px 1fr;
        align-items: center;
        padding: 36px 46px;
        gap: 24px;
      }
      .m-left { display: flex; flex-direction: column; gap: 16px; z-index: 2; }
      .brand-row { display: flex; align-items: center; gap: 14px; }
      .brand-logo {
        width: 56px;
        height: 56px;
        border-radius: 15px;
        box-shadow: 0 12px 28px rgba(221, 66, 143, 0.45);
      }
      .brand-name { font-size: 16px; font-weight: 800; color: #f8fafc; }
      .brand-pill {
        margin-top: 5px;
        display: inline-block;
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 0.07em;
        color: #cbd5e1;
        background: rgba(15, 23, 42, 0.75);
        border: 1px solid rgba(255, 255, 255, 0.16);
        padding: 3px 10px;
        border-radius: 999px;
      }
      .m-title { font-size: 46px; font-weight: 800; letter-spacing: -0.035em; line-height: 1.07; }
      .m-grad {
        background: linear-gradient(90deg, #fbbf24 0%, #fb7185 40%, #e879f9 72%, #38bdf8 100%);
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
      }
      .m-desc { font-size: 15px; line-height: 1.5; color: #cbd5e1; max-width: 540px; }
      .m-pills { display: flex; flex-wrap: wrap; gap: 9px; margin-top: 2px; }
      .m-pill {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 7px 13px;
        border-radius: 999px;
        background: rgba(15, 23, 42, 0.82);
        border: 1px solid rgba(255, 255, 255, 0.14);
        font-size: 12px;
        font-weight: 700;
        color: #f1f5f9;
        box-shadow: 0 8px 20px rgba(0, 0, 0, 0.35);
      }
      .mdot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }

      .m-collage { position: relative; width: 100%; height: 492px; }
      .m-win {
        position: absolute;
        border-radius: 12px;
        overflow: hidden;
        border: 1px solid rgba(255, 255, 255, 0.2);
        box-shadow: 0 26px 56px rgba(0, 0, 0, 0.68);
        background: #0d1221;
        display: flex;
        flex-direction: column;
      }
      .m-bar {
        height: 24px;
        background: linear-gradient(180deg, #1b2236 0%, #141a2b 100%);
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        padding: 0 10px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-shrink: 0;
      }
      .m-dots { display: flex; gap: 5px; }
      .m-dots i { width: 8px; height: 8px; border-radius: 50%; display: block; }
      .m-url {
        font-size: 9.5px;
        color: #94a3b8;
        background: rgba(7, 10, 21, 0.72);
        border: 1px solid rgba(255, 255, 255, 0.08);
        padding: 1px 10px;
        border-radius: 5px;
      }
      .m-body { flex: 1; min-height: 0; position: relative; overflow: hidden; display: flex; }
      .m-tag {
        position: absolute;
        top: 8px;
        right: 8px;
        padding: 4px 10px;
        border-radius: 999px;
        background: rgba(7, 10, 21, 0.88);
        border: 1px solid rgba(255, 255, 255, 0.22);
        font-size: 11px;
        font-weight: 700;
        color: #ffffff;
        box-shadow: 0 6px 16px rgba(0, 0, 0, 0.55);
        backdrop-filter: blur(8px);
        z-index: 5;
      }
    </style></head><body>
      <div class="m-left">
        <div class="brand-row">
          <img class="brand-logo" src="data:image/png;base64,${icon128Base64}" alt="Pena" />
          <div>
            <div class="brand-name">Pena — Highlighter, Notes &amp; Web Capture</div>
            <div class="brand-pill">CHROME EXTENSION · V1.2.0 · 100% LOCAL STORAGE</div>
          </div>
        </div>
        <h1 class="m-title">Annotate, Capture &amp;<br/><span class="m-grad">Organize Any Page</span></h1>
        <p class="m-desc">
          Multi-layer web highlights, inline &amp; sticky notes, Unicode text formatting, 5-mode web capture &amp; editing studio, unified Side Panel archive, adaptive floating UI, and a global meeting finder — completely local on your device.
        </p>
        <div class="m-pills">
          <span class="m-pill"><span class="mdot" style="background:#fbbf24;"></span>Multi-Layer Workspaces</span>
          <span class="m-pill"><span class="mdot" style="background:#f472b6;"></span>Inline &amp; Sticky Notes</span>
          <span class="m-pill"><span class="mdot" style="background:#818cf8;"></span>Screenshot Editing Studio</span>
          <span class="m-pill"><span class="mdot" style="background:#34d399;"></span>Multi-Mode Capture &amp; Export</span>
          <span class="m-pill"><span class="mdot" style="background:#38bdf8;"></span>Global Meeting Finder</span>
          <span class="m-pill"><span class="mdot" style="background:#c084fc;"></span>Text Formatter &amp; Adaptive UI</span>
        </div>
      </div>

      <div class="m-collage">
        <!-- Back-top right: Pure Screenshot Editing Studio window -->
        <div class="m-win" style="right: 0; top: 6px; width: 472px; height: 274px; z-index: 1;">
          <div class="m-bar">
            <div class="m-dots"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i></div>
            <div class="m-url">Screenshot Editing Studio — Pena</div>
            <div style="width:36px;"></div>
          </div>
          <div class="m-body">
            <img src="data:image/png;base64,${studioShot64}" style="width:100%;height:100%;object-fit:cover;object-position:top center;" alt="" />
            <span class="m-tag">Screenshot Editing Studio</span>
          </div>
        </div>

        <!-- Center-left: Pure Annotated Docs + Side Panel window -->
        <div class="m-win" style="left: 4px; top: 108px; width: 516px; height: 292px; z-index: 2;">
          <div class="m-bar">
            <div class="m-dots"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i></div>
            <div class="m-url">docs.horizoncloud.dev/guides/api-gateway</div>
            <div style="width:36px;"></div>
          </div>
          <div class="m-body">
            <img src="data:image/png;base64,${shot1DocsBase64}" style="width:67%;height:100%;object-fit:cover;object-position:left top;border-right:1px solid rgba(255,255,255,0.14);" alt="" />
            <img src="data:image/png;base64,${spHighlights64}" style="width:33%;height:100%;object-fit:cover;object-position:top;" alt="" />
            <span class="m-tag">Layers + Side Panel</span>
          </div>
        </div>

        <!-- Front-bottom right: Pure 760px Global Meeting Finder window -->
        <div class="m-win" style="right: 6px; bottom: 2px; width: 382px; height: 244px; z-index: 3;">
          <div class="m-bar">
            <div class="m-dots"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i></div>
            <div class="m-url">Global Meeting Finder · 760px</div>
            <div style="width:36px;"></div>
          </div>
          <div class="m-body">
            <img src="data:image/png;base64,${clockMeeting64}" style="width:100%;height:100%;object-fit:cover;object-position:top center;" alt="" />
            <span class="m-tag">Global Meeting Finder</span>
          </div>
        </div>
      </div>
    </body></html>`;
    await renderComposite(context, marqueeHTML, path.join(OUT_DIR, 'promo-marquee-1400x560.png'), 1400, 560);
  } finally {
    if (context) await context.close().catch(() => {});
    server.close();
    fs.rmSync(USER_DATA_DIR, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('Store asset generation failed:', err);
  process.exit(1);
});
