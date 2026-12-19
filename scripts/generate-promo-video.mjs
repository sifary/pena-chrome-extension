#!/usr/bin/env node
/**
 * Pena v1.2.0 — Deterministic 30fps Promotional Walkthrough Video Generator
 *
 * Uses frame-exact Playwright JPEG piping into ffmpeg (ZERO VFR screencast drift, ZERO dropped frames)
 * to capture real live Pena v1.2.0 interactions in Chromium and composite two silent, caption-driven,
 * social-ready CFR H.264 MP4 deliverables:
 *   1. promo-assets/pena-promo-vertical-9x16.mp4   (1080x1920 — TikTok, IG Reels, FB Reels, Threads, LinkedIn Mobile)
 *   2. promo-assets/pena-promo-landscape-16x9.mp4  (1920x1080 — LinkedIn Desktop, Facebook Desktop, Web/README)
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const requireFromTests = createRequire(new URL('../tests/package.json', import.meta.url));
const { chromium } = requireFromTests('playwright');

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const OUT_DIR = path.join(ROOT_DIR, 'promo-assets');
const workdirArg = process.argv.find((a) => a.startsWith('--workdir='))?.slice('--workdir='.length);
const WORK_DIR = workdirArg || process.env.PENA_PROMO_WORKDIR || fs.mkdtempSync(path.join(os.tmpdir(), 'pena-promo-'));
const RAW_DIR = path.join(WORK_DIR, 'raw');
const OVERLAY_DIR = path.join(WORK_DIR, 'overlays');
const SEG_DIR = path.join(WORK_DIR, 'segments');
const QA_DIR = path.join(WORK_DIR, 'qa');
const USER_DATA_DIR = path.join(WORK_DIR, 'pw-profile');

const CAPTURE_W = 960;
const CAPTURE_H = 720;
const FPS = 30;
const XFADE_SEC = 0.30;

// Clean, relatable everyday article fixture (layman-friendly, large legible text for mobile screens)
const DEMO_ARTICLE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>2026 Smart Work Playbook — WorkSmart Journal</title>
  <style>
    * { box-sizing: border-box; }
    html, body { scrollbar-width: none; margin: 0; padding: 0; }
    html::-webkit-scrollbar, body::-webkit-scrollbar { display: none; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, sans-serif;
      background: #ffffff;
      color: #0f172a;
      line-height: 1.62;
    }
    .nav {
      height: 54px;
      padding: 0 28px;
      background: #0f172a;
      color: #f8fafc;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid rgba(255,255,255,0.08);
    }
    .nav-brand {
      display: flex;
      align-items: center;
      gap: 10px;
      font-weight: 800;
      font-size: 16px;
      letter-spacing: -0.02em;
    }
    .nav-dot {
      width: 11px;
      height: 11px;
      border-radius: 50%;
      background: linear-gradient(135deg, #818cf8, #38bdf8);
    }
    .nav-links {
      display: flex;
      gap: 20px;
      font-size: 13px;
      color: #cbd5e1;
      font-weight: 600;
    }
    .article {
      max-width: 780px;
      margin: 0 auto;
      padding: 26px 34px 64px;
    }
    .kicker {
      display: inline-block;
      background: #eef2ff;
      color: #4338ca;
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      padding: 4px 11px;
      border-radius: 999px;
      margin-bottom: 10px;
    }
    h1 {
      font-size: 30px;
      line-height: 1.2;
      font-weight: 850;
      letter-spacing: -0.03em;
      margin: 0 0 10px;
      color: #0f172a;
    }
    .byline {
      font-size: 13.5px;
      color: #64748b;
      margin-bottom: 20px;
      display: flex;
      gap: 12px;
      align-items: center;
    }
    p {
      font-size: 17.5px;
      color: #1e293b;
      margin: 0 0 18px;
    }
    h2 {
      font-size: 20px;
      font-weight: 800;
      color: #0f172a;
      margin: 22px 0 10px;
      letter-spacing: -0.02em;
    }
    .client-card {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-left: 4px solid #4f46e5;
      border-radius: 12px;
      padding: 16px 20px;
      margin: 18px 0 22px;
    }
    .client-card-title {
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #4f46e5;
      margin-bottom: 6px;
    }
    .client-card-line {
      font-size: 16.5px;
      font-weight: 600;
      color: #0f172a;
      margin: 0;
    }
    .tip-box {
      background: #fffbeb;
      border: 1px solid #fde68a;
      border-radius: 12px;
      padding: 14px 18px;
      font-size: 15.5px;
      color: #78350f;
      margin-top: 16px;
    }
  </style>
</head>
<body>
  <header class="nav">
    <div class="nav-brand"><span class="nav-dot"></span><span>WorkSmart Journal</span></div>
    <div class="nav-links"><span>Playbooks</span><span>Research</span><span>Guides</span></div>
  </header>
  <main class="article">
    <div class="kicker">Productivity Report · 2026</div>
    <h1>How Top Remote Teams Save 5 Hours Every Week</h1>
    <div class="byline"><span>Maya Lin</span><span>·</span><span>4 min read</span><span>·</span><span>Updated Dec 2026</span></div>

    <p id="p-lead">
      Most people read dozens of articles, reports, and client pages every week — then lose the exact quote they needed ten minutes later. Teams that capture key takeaways right where they read save over five hours every week and cut follow-up confusion in half.
    </p>

    <h2>Keep Sensitive Client Info Private</h2>
    <div class="client-card">
      <div class="client-card-title">Client Proposal Summary</div>
      <p class="client-card-line" id="p-sensitive">
        Contact: sarah.chen@acme-demo.com · Invoice #4829-9910 · Budget: $84,500
      </p>
    </div>

    <p id="p-body2">
      When walking teammates through a live dashboard or sharing a quick screenshot, hiding private emails and pricing details shouldn't require opening a separate photo editor.
    </p>

    <div class="tip-box" id="p-tip">
      <strong>Quick Tip:</strong> Keep your notes, screenshots, and saved copies right alongside the pages you read so your best ideas never disappear when a tab closes.
    </div>
  </main>
</body>
</html>`;

// Deterministic synthetic cursor + click ring (updated explicitly per frame — zero lag/teleport!)
const CURSOR_INIT_SCRIPT = `
(() => {
  if (window.__penaDemoCursorReady) return;
  window.__penaDemoCursorReady = true;

  const install = () => {
    if (!document.documentElement || document.getElementById('__pena_demo_cursor')) return;
    const style = document.createElement('style');
    style.id = '__pena_demo_cursor_css';
    style.textContent = \`
      * { scrollbar-width: none !important; }
      *::-webkit-scrollbar { display: none !important; }
      #__pena_demo_cursor {
        position: fixed;
        top: 0;
        left: 0;
        width: 28px;
        height: 28px;
        pointer-events: none;
        z-index: 2147483647;
        transform: translate3d(-100px, -100px, 0);
        filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.45));
      }
      #__pena_demo_ring {
        position: fixed;
        top: 0;
        left: 0;
        width: 34px;
        height: 34px;
        margin-left: -17px;
        margin-top: -17px;
        border-radius: 50%;
        border: 3px solid #6366f1;
        background: rgba(99, 102, 241, 0.24);
        pointer-events: none;
        z-index: 2147483646;
        opacity: 0;
        transform: translate3d(-100px, -100px, 0) scale(0.4);
      }
    \`;
    document.documentElement.appendChild(style);

    const ring = document.createElement('div');
    ring.id = '__pena_demo_ring';
    document.documentElement.appendChild(ring);

    const cur = document.createElement('div');
    cur.id = '__pena_demo_cursor';
    cur.innerHTML = '<svg viewBox="0 0 28 28" width="28" height="28" xmlns="http://www.w3.org/2000/svg"><path d="M4 2.5 L4 22.5 L9.6 17.6 L13.8 25.2 L17.1 23.4 L13 15.8 L20.4 15.4 Z" fill="#111827" stroke="#ffffff" stroke-width="2.2" stroke-linejoin="round"/></svg>';
    document.documentElement.appendChild(cur);

    window.__penaSetCursor = (x, y, ringProgress = -1) => {
      cur.style.display = 'block';
      cur.style.transform = 'translate3d(' + Math.round(x - 3) + 'px,' + Math.round(y - 2) + 'px,0)';
      if (ringProgress >= 0 && ringProgress <= 1) {
        const sc = 0.45 + ringProgress * 1.25;
        const op = Math.max(0, 0.95 * (1 - ringProgress));
        ring.style.opacity = String(op.toFixed(3));
        ring.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0) scale(' + sc.toFixed(3) + ')';
      } else {
        ring.style.opacity = '0';
      }
    };
    window.__penaHideCursor = () => {
      cur.style.display = 'none';
      ring.style.opacity = '0';
    };
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', install, { once: true });
  } else {
    install();
  }
})();
`;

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

function runFfmpeg(args, label = '') {
  try {
    execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args], { stdio: 'inherit' });
  } catch (err) {
    throw new Error(`ffmpeg failed (${label}): ${err.message}`);
  }
}

function getMediaDuration(filePath) {
  const out = execFileSync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1',
    filePath
  ], { encoding: 'utf8' }).trim();
  const val = parseFloat(out);
  return Number.isFinite(val) ? val : 0;
}

function startLocalServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(DEMO_ARTICLE_HTML);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/playbook` });
    });
  });
}

/**
 * Deterministic 30fps CFR FrameRecorder:
 * Captures exact JPEG frames directly from Playwright and pipes them straight into ffmpeg stdin.
 * Zero VFR screencast stutter, zero dropped frames, zero timestamp drift!
 */
class FrameRecorder {
  constructor(page, outMp4, fps = FPS) {
    this.page = page;
    this.outMp4 = outMp4;
    this.fps = fps;
    this.frameCount = 0;
    this.cursor = { x: 200, y: 180 };
    this.proc = spawn('ffmpeg', [
      '-y', '-hide_banner', '-loglevel', 'error',
      '-f', 'image2pipe',
      '-vcodec', 'mjpeg',
      '-framerate', String(fps),
      '-i', '-',
      '-r', String(fps),
      '-fps_mode', 'cfr',
      '-c:v', 'libx264',
      '-preset', 'fast',
      '-crf', '14',
      '-pix_fmt', 'yuv420p',
      '-an',
      outMp4
    ], { stdio: ['pipe', 'ignore', 'inherit'] });
    this.exitPromise = new Promise((resolve, reject) => {
      this.proc.on('error', reject);
      this.proc.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`FrameRecorder ffmpeg exited with code ${code} for ${outMp4}`));
      });
    });
  }

  async _writeFrame(buf) {
    this.frameCount += 1;
    if (!this.proc.stdin.write(buf)) {
      await new Promise((r) => this.proc.stdin.once('drain', r));
    }
  }

  async setCursor(x, y, ringProgress = -1) {
    this.cursor = { x, y };
    await this.page.mouse.move(x, y);
    await this.page.evaluate(({ x, y, ringProgress }) => {
      window.__penaSetCursor?.(x, y, ringProgress);
    }, { x, y, ringProgress });
  }

  async snap(repeat = 1) {
    const buf = await this.page.screenshot({ type: 'jpeg', quality: 94 });
    for (let i = 0; i < repeat; i++) {
      await this._writeFrame(buf);
    }
  }

  async hold(seconds) {
    const n = Math.max(1, Math.round(seconds * this.fps));
    await this.snap(n);
  }

  // Smooth cubic ease-in-out glide (1 exact captured frame per tick)
  async glide(to, frames = 14) {
    const from = { ...this.cursor };
    for (let i = 1; i <= frames; i++) {
      const t = i / frames;
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const x = from.x + (to.x - from.x) * ease;
      const y = from.y + (to.y - from.y) * ease;
      await this.setCursor(x, y, -1);
      await this.snap(1);
    }
  }

  // Animate a crisp click ripple + perform the real click
  async clickAt(x, y, glideFrames = 14, clickAction = null) {
    await this.glide({ x, y }, glideFrames);
    await this.setCursor(x, y, 0.05);
    await this.snap(2);
    if (typeof clickAction === 'function') {
      await clickAction();
    } else {
      await this.page.mouse.down();
      await this.page.waitForTimeout(30);
      await this.page.mouse.up();
    }
    await this.page.waitForTimeout(90);
    for (const p of [0.35, 0.70, 1.0]) {
      await this.setCursor(x, y, p);
      await this.snap(1);
    }
    await this.setCursor(x, y, -1);
  }

  async clickLocator(locator, glideFrames = 14, useDomClick = false) {
    const box = await locator.boundingBox();
    if (!box) throw new Error('Target locator missing boundingBox');
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await this.clickAt(cx, cy, glideFrames, useDomClick ? () => locator.click() : null);
  }

  // Smoothly sweep text selection character-by-character across a real phrase at 30fps!
  async dragSelectPhrase(selector, phrase, sweepFrames = 16) {
    const info = await this.page.evaluate(({ selector, phrase }) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const idx = node.textContent.indexOf(phrase);
        if (idx !== -1) {
          const rStart = document.createRange();
          rStart.setStart(node, idx);
          rStart.setEnd(node, Math.min(node.textContent.length, idx + 1));
          const b0 = rStart.getBoundingClientRect();
          return {
            startX: b0.left + 2,
            startY: b0.top + b0.height / 2,
            len: phrase.length
          };
        }
      }
      return null;
    }, { selector, phrase });
    if (!info) throw new Error(`Could not locate phrase "${phrase}" in ${selector}`);

    await this.glide({ x: info.startX, y: info.startY }, 12);
    await this.snap(2);

    let lastPt = { x: info.startX, y: info.startY };
    for (let i = 1; i <= sweepFrames; i++) {
      const charCount = Math.max(1, Math.round((i / sweepFrames) * info.len));
      const pt = await this.page.evaluate(({ selector, phrase, charCount }) => {
        const el = document.querySelector(selector);
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          const idx = node.textContent.indexOf(phrase);
          if (idx !== -1) {
            const r = document.createRange();
            r.setStart(node, idx);
            r.setEnd(node, idx + charCount);
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(r);
            const rects = Array.from(r.getClientRects());
            const last = rects[rects.length - 1] || r.getBoundingClientRect();
            return { x: last.right - 2, y: last.top + last.height / 2 };
          }
        }
        return null;
      }, { selector, phrase, charCount });
      if (pt) {
        lastPt = pt;
        await this.setCursor(pt.x, pt.y, -1);
      }
      await this.snap(1);
    }

    // Dispatch pointerup so real Pena Popup Bar v2 opens right above selection!
    await this.page.evaluate(({ x, y }) => {
      document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x, clientY: y }));
    }, lastPt);
    await this.page.waitForTimeout(180);
    await this.snap(4);
    return lastPt;
  }

  // Smooth character-by-character typing (2 chars per frame = brisk & readable!)
  async typeSmooth(locator, text, charsPerFrame = 2) {
    for (let i = 0; i < text.length; i += charsPerFrame) {
      const chunk = text.slice(i, i + charsPerFrame);
      await locator.type(chunk, { delay: 0 });
      await this.snap(1);
    }
  }

  // Smooth mouse drag (e.g. drawing Fabric.js Arrow or Box in Screenshot Studio)
  async dragStroke(from, to, frames = 16) {
    await this.glide(from, 10);
    await this.page.mouse.down();
    await this.snap(1);
    for (let i = 1; i <= frames; i++) {
      const t = i / frames;
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const x = from.x + (to.x - from.x) * ease;
      const y = from.y + (to.y - from.y) * ease;
      await this.setCursor(x, y, -1);
      await this.snap(1);
    }
    await this.page.mouse.up();
    await this.page.waitForTimeout(100);
    await this.snap(4);
  }

  async finish() {
    this.proc.stdin.end();
    await this.exitPromise;
    return this.frameCount / this.fps;
  }
}

async function sanitizeDemoUrls(page) {
  await page.evaluate(() => {
    const pill = document.getElementById('current-site-pill');
    if (pill) pill.textContent = 'worksmart.io';
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.textContent && node.textContent.includes('127.0.0.1')) {
        node.textContent = node.textContent
          .replace(/http:\/\/127\.0\.0\.1:\d+\/playbook/g, 'worksmart.io/playbook')
          .replace(/127\.0\.0\.1:\d+/g, 'worksmart.io')
          .replace(/127\.0\.0\.1/g, 'worksmart.io');
      }
    }
  });
}

// Layman, elevator-pitch storyboard scenes (zero jargon, self-explanatory with zero sound)
const SCENES = [
  {
    id: '00_intro',
    type: 'card',
    duration: 3.0,
    pill: 'FREE CHROME EXTENSION',
    accent: '#818cf8',
    headlineHTML: 'Stop losing the best stuff<br/>you <span class="hl">read online</span>.',
    sub: 'Meet Pena — highlight, blur, take notes & capture on any webpage.'
  },
  {
    id: '01_highlight',
    type: 'clip',
    stepNum: 1,
    totalSteps: 7,
    pill: '01 · HIGHLIGHT & NOTE',
    accent: '#fbbf24',
    urlBar: 'worksmart.io/playbook',
    headlineHTML: 'Highlight anything.<br/><span class="hl-amber">Keep notes right beside it.</span>',
    sub: 'Select text on any site to highlight and save a quick reminder.'
  },
  {
    id: '02_blur',
    type: 'clip',
    stepNum: 2,
    totalSteps: 7,
    pill: '02 · ONE-CLICK PRIVACY BLUR',
    accent: '#f43f5e',
    urlBar: 'worksmart.io/playbook',
    headlineHTML: 'Hide private details<br/><span class="hl-rose">before you share</span>.',
    sub: 'Blur out emails, prices, or account numbers in one click.'
  },
  {
    id: '03_sticky',
    type: 'clip',
    stepNum: 3,
    totalSteps: 7,
    pill: '03 · PAGE STICKY NOTES',
    accent: '#34d399',
    urlBar: 'worksmart.io/playbook',
    headlineHTML: 'Stick reminders directly<br/><span class="hl-green">onto any webpage</span>.',
    sub: 'Color-coded sticky notes wait right where you left them.'
  },
  {
    id: '04_darkmode',
    type: 'clip',
    stepNum: 4,
    totalSteps: 7,
    pill: '04 · INSTANT DARK MODE',
    accent: '#818cf8',
    urlBar: 'worksmart.io/playbook',
    headlineHTML: 'Give tired eyes a break<br/><span class="hl">on any website</span>.',
    sub: 'Flip bright pages to clean dark mode — highlights stay sharp.'
  },
  {
    id: '05_studio',
    type: 'clip',
    stepNum: 5,
    totalSteps: 7,
    pill: '05 · SCREENSHOT STUDIO',
    accent: '#fbbf24',
    urlBar: 'Pena Screenshot Studio',
    headlineHTML: 'Mark up screenshots<br/><span class="hl-amber">in seconds</span>.',
    sub: 'Snap a page, draw arrows, boxes & numbered steps — no extra app.'
  },
  {
    id: '06_sidepanel_offline',
    type: 'clip',
    stepNum: 6,
    totalSteps: 7,
    pill: '06 · ORGANIZED & OFFLINE',
    accent: '#34d399',
    urlBar: 'Pena Side Panel & Offline Reader',
    headlineHTML: 'Everything organized.<br/><span class="hl-green">Even offline.</span>',
    sub: 'Search every highlight, note & shot — and read saved copies anytime.'
  },
  {
    id: '07_worldclock',
    type: 'clip',
    stepNum: 7,
    totalSteps: 7,
    pill: '07 · BONUS: WORLD CLOCK',
    accent: '#38bdf8',
    urlBar: 'Pena World Clock & Meeting Finder',
    headlineHTML: 'Schedule across time zones<br/><span class="hl-sky">effortlessly</span>.',
    sub: 'Spot overlapping team hours and copy meeting times in 1 click.'
  },
  {
    id: '08_outro',
    type: 'outro',
    duration: 4.2,
    pill: 'PENA FOR CHROME · FREE',
    accent: '#818cf8',
    headlineHTML: 'Highlight. Note. Capture.<br/><span class="hl">All inside Chrome.</span>',
    sub: 'Lightweight, zero lag, and built to stay out of your way.'
  }
];

function sharedOverlayStyles() {
  return `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%;
      height: 100%;
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, sans-serif;
      -webkit-font-smoothing: antialiased;
      color: #f8fafc;
    }
    .hl { color: #a5b4fc; }
    .hl-amber { color: #fcd34d; }
    .hl-rose { color: #fda4af; }
    .hl-green { color: #6ee7b7; }
    .hl-sky { color: #7dd3fc; }
    .brand-row {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      padding: 8px 18px 8px 10px;
      border-radius: 999px;
      background: rgba(19, 23, 36, 0.88);
      border: 1px solid rgba(129, 140, 248, 0.32);
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.38);
    }
    .brand-row img { width: 34px; height: 34px; border-radius: 9px; }
    .brand-name { font-size: 20px; font-weight: 800; letter-spacing: -0.02em; color: #ffffff; }
    .step-pill {
      display: inline-flex;
      align-items: center;
      gap: 9px;
      padding: 8px 18px;
      border-radius: 999px;
      background: rgba(99, 102, 241, 0.18);
      border: 1px solid rgba(129, 140, 248, 0.45);
      font-size: 16px;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: #e0e7ff;
      text-transform: uppercase;
    }
    .step-dot { width: 10px; height: 10px; border-radius: 50%; }
    .progress-track { width: 100%; height: 7px; border-radius: 999px; background: rgba(255, 255, 255, 0.12); overflow: hidden; }
    .progress-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #4f46e5, #818cf8, #38bdf8); }
    .trust-strip { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
    .trust-chip {
      display: inline-flex; align-items: center; gap: 8px;
      padding: 8px 15px; border-radius: 999px;
      background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.13);
      font-size: 16px; font-weight: 600; color: #cbd5e1;
    }
    .trust-chip .dot { width: 8px; height: 8px; border-radius: 50%; background: #34d399; }
  `;
}

function getLayoutSpec(orientation) {
  if (orientation === 'vertical') {
    return { W: 1080, H: 1920, vidX: 46, vidY: 576, vidW: 988, vidH: 741, chromeH: 46 };
  }
  return { W: 1920, H: 1080, vidX: 728, vidY: 148, vidW: 1120, vidH: 840, chromeH: 46 };
}

function buildTitleCardHTML({ orientation, scene, icon128Base64 }) {
  const isVert = orientation === 'vertical';
  const W = isVert ? 1080 : 1920;
  const H = isVert ? 1920 : 1080;
  const isOutro = scene.type === 'outro';

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    ${sharedOverlayStyles()}
    body {
      width: ${W}px; height: ${H}px;
      background:
        radial-gradient(circle at 22% 20%, rgba(99, 102, 241, 0.34), transparent 46%),
        radial-gradient(circle at 80% 72%, rgba(56, 189, 248, 0.22), transparent 48%),
        radial-gradient(circle at 50% 45%, rgba(79, 70, 229, 0.16), transparent 55%),
        #0b0f19;
      display: flex; align-items: center; justify-content: center;
      padding: ${isVert ? '180px 72px 420px' : '80px 140px'};
      text-align: center;
    }
    .wrap { display: flex; flex-direction: column; align-items: center; gap: ${isVert ? '34px' : '28px'}; max-width: ${isVert ? '920px' : '1280px'}; }
    .hero-icon-wrap {
      width: ${isVert ? '148px' : '128px'}; height: ${isVert ? '148px' : '128px'};
      border-radius: 34px; background: rgba(19, 23, 36, 0.92);
      border: 2px solid rgba(129, 140, 248, 0.55);
      box-shadow: 0 24px 70px rgba(79, 70, 229, 0.45), inset 0 1px 0 rgba(255,255,255,0.2);
      display: flex; align-items: center; justify-content: center;
    }
    .hero-icon-wrap img { width: ${isVert ? '106px' : '92px'}; height: ${isVert ? '106px' : '92px'}; border-radius: 22px; }
    h1 { font-size: ${isVert ? '74px' : '82px'}; line-height: 1.09; font-weight: 900; letter-spacing: -0.035em; color: #ffffff; }
    .sub { font-size: ${isVert ? '33px' : '32px'}; line-height: 1.42; font-weight: 500; color: #cbd5e1; max-width: ${isVert ? '840px' : '980px'}; }
    .cta-box {
      margin-top: 8px; padding: ${isVert ? '22px 36px' : '18px 36px'}; border-radius: 20px;
      background: linear-gradient(135deg, #4f46e5, #6366f1); border: 1px solid rgba(199, 210, 254, 0.5);
      box-shadow: 0 18px 46px rgba(79, 70, 229, 0.48); font-size: ${isVert ? '27px' : '26px'}; font-weight: 800; color: #ffffff;
    }
    .cta-url { font-size: ${isVert ? '23px' : '22px'}; font-weight: 600; color: #a5b4fc; margin-top: -10px; }
    .pills { display: flex; gap: 14px; flex-wrap: wrap; justify-content: center; }
    .pills .trust-chip { font-size: ${isVert ? '22px' : '20px'}; padding: 12px 22px; background: rgba(19, 23, 36, 0.85); border-color: rgba(129, 140, 248, 0.35); color: #f1f5f9; }
  </style></head><body>
    <div class="wrap">
      <div class="hero-icon-wrap"><img src="data:image/png;base64,${icon128Base64}" alt="Pena" /></div>
      <div class="step-pill"><span class="step-dot" style="background:${scene.accent};"></span><span>${scene.pill}</span></div>
      <h1>${scene.headlineHTML}</h1>
      <p class="sub">${scene.sub}</p>
      ${isOutro ? `
        <div class="pills">
          <span class="trust-chip"><span class="dot"></span>100% Private on Your Device</span>
          <span class="trust-chip"><span class="dot"></span>No Account Needed</span>
          <span class="trust-chip"><span class="dot"></span>Zero Page Lag</span>
        </div>
        <div class="cta-box">Get Pena Free on Chrome</div>
        <div class="cta-url">sifary.github.io/pena-chrome-extension</div>
      ` : `
        <div class="pills">
          <span class="trust-chip"><span class="dot" style="background:#fbbf24;"></span>Highlight &amp; Note</span>
          <span class="trust-chip"><span class="dot" style="background:#f43f5e;"></span>Blur &amp; Redact</span>
          <span class="trust-chip"><span class="dot" style="background:#34d399;"></span>Screenshots &amp; Offline Reader</span>
        </div>
      `}
    </div>
  </body></html>`;
}

function buildSceneFrameHTML({ orientation, scene, icon48Base64 }) {
  const L = getLayoutSpec(orientation);
  const pct = Math.round(((scene.stepNum || 1) / (scene.totalSteps || 7)) * 100);
  const winTop = L.vidY - L.chromeH;
  const winH = L.vidH + L.chromeH;

  if (orientation === 'vertical') {
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
      ${sharedOverlayStyles()}
      html, body { background: transparent !important; width: ${L.W}px; height: ${L.H}px; position: relative; }
      .bg-svg { position: absolute; inset: 0; width: ${L.W}px; height: ${L.H}px; }
      .top-bar { position: absolute; top: 112px; left: 52px; right: 52px; display: flex; align-items: center; justify-content: space-between; }
      .caption-box { position: absolute; top: 198px; left: 52px; right: 52px; height: 300px; display: flex; flex-direction: column; justify-content: center; gap: 14px; }
      .caption-box h1 { font-size: 55px; line-height: 1.11; font-weight: 900; letter-spacing: -0.03em; color: #ffffff; text-shadow: 0 6px 24px rgba(0, 0, 0, 0.45); }
      .caption-box .sub { font-size: 27px; line-height: 1.38; font-weight: 500; color: #cbd5e1; }
      .win-chrome {
        position: absolute; left: ${L.vidX}px; top: ${winTop}px; width: ${L.vidW}px; height: ${L.chromeH}px;
        background: linear-gradient(180deg, #1b2236 0%, #131827 100%);
        border-top-left-radius: 20px; border-top-right-radius: 20px;
        border: 1.5px solid rgba(129, 140, 248, 0.4); border-bottom: 1px solid rgba(255, 255, 255, 0.08);
        display: flex; align-items: center; padding: 0 18px; gap: 14px;
      }
      .dots { display: flex; gap: 8px; }
      .dots span { width: 12px; height: 12px; border-radius: 50%; }
      .url-pill { flex: 1; height: 28px; border-radius: 8px; background: rgba(11, 15, 25, 0.72); border: 1px solid rgba(255, 255, 255, 0.09); display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 600; color: #94a3b8; margin-right: 48px; }
      .win-border { position: absolute; left: ${L.vidX - 1}px; top: ${winTop - 1}px; width: ${L.vidW + 2}px; height: ${winH + 2}px; border-radius: 21px; border: 2px solid rgba(129, 140, 248, 0.45); box-shadow: 0 28px 80px rgba(0, 0, 0, 0.65); pointer-events: none; }
      .footer-zone { position: absolute; left: 52px; right: 52px; top: 1352px; display: flex; flex-direction: column; gap: 16px; }
      .footer-meta { display: flex; align-items: center; justify-content: space-between; font-size: 18px; font-weight: 600; color: #94a3b8; }
    </style></head><body>
      <svg class="bg-svg" viewBox="0 0 ${L.W} ${L.H}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="g1" cx="20%" cy="15%" r="55%"><stop offset="0%" stop-color="#6366f1" stop-opacity="0.32" /><stop offset="100%" stop-color="#0b0f19" stop-opacity="0" /></radialGradient>
          <radialGradient id="g2" cx="85%" cy="80%" r="50%"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.18" /><stop offset="100%" stop-color="#0b0f19" stop-opacity="0" /></radialGradient>
          <mask id="cutout">
            <rect width="${L.W}" height="${L.H}" fill="white" />
            <rect x="${L.vidX}" y="${L.vidY}" width="${L.vidW}" height="${L.vidH}" fill="black" />
            <path d="M ${L.vidX} ${L.vidY + L.vidH - 20} L ${L.vidX} ${L.vidY + L.vidH} L ${L.vidX + 20} ${L.vidY + L.vidH} A 20 20 0 0 1 ${L.vidX} ${L.vidY + L.vidH - 20} Z" fill="white" />
            <path d="M ${L.vidX + L.vidW} ${L.vidY + L.vidH - 20} L ${L.vidX + L.vidW} ${L.vidY + L.vidH} L ${L.vidX + L.vidW - 20} ${L.vidY + L.vidH} A 20 20 0 0 0 ${L.vidX + L.vidW} ${L.vidY + L.vidH - 20} Z" fill="white" />
          </mask>
        </defs>
        <g mask="url(#cutout)"><rect width="${L.W}" height="${L.H}" fill="#0b0f19" /><rect width="${L.W}" height="${L.H}" fill="url(#g1)" /><rect width="${L.W}" height="${L.H}" fill="url(#g2)" /></g>
      </svg>
      <div class="top-bar">
        <div class="brand-row"><img src="data:image/png;base64,${icon48Base64}" alt="" /><span class="brand-name">Pena</span></div>
        <div class="step-pill"><span class="step-dot" style="background:${scene.accent};"></span><span>${scene.pill}</span></div>
      </div>
      <div class="caption-box"><h1>${scene.headlineHTML}</h1><p class="sub">${scene.sub}</p></div>
      <div class="win-chrome">
        <div class="dots"><span style="background:#ef4444;"></span><span style="background:#f59e0b;"></span><span style="background:#10b981;"></span></div>
        <div class="url-pill">${scene.urlBar}</div>
      </div>
      <div class="win-border"></div>
      <div class="footer-zone">
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%;"></div></div>
        <div class="footer-meta"><span>Free Chrome Extension · 100% Private &amp; Local</span><span style="color:#a5b4fc;">Step ${scene.stepNum} of ${scene.totalSteps}</span></div>
      </div>
    </body></html>`;
  }

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    ${sharedOverlayStyles()}
    html, body { background: transparent !important; width: ${L.W}px; height: ${L.H}px; position: relative; }
    .bg-svg { position: absolute; inset: 0; width: ${L.W}px; height: ${L.H}px; }
    .left-col { position: absolute; left: 72px; top: 96px; bottom: 96px; width: 604px; display: flex; flex-direction: column; justify-content: space-between; }
    .left-top { display: flex; flex-direction: column; align-items: flex-start; gap: 24px; }
    .left-mid { display: flex; flex-direction: column; gap: 20px; }
    .left-mid h1 { font-size: 54px; line-height: 1.1; font-weight: 900; letter-spacing: -0.03em; color: #ffffff; }
    .left-mid .sub { font-size: 26px; line-height: 1.44; font-weight: 500; color: #cbd5e1; }
    .left-bot { display: flex; flex-direction: column; gap: 16px; }
    .bot-meta { display: flex; justify-content: space-between; font-size: 16px; font-weight: 600; color: #94a3b8; }
    .win-chrome {
      position: absolute; left: ${L.vidX}px; top: ${winTop}px; width: ${L.vidW}px; height: ${L.chromeH}px;
      background: linear-gradient(180deg, #1b2236 0%, #131827 100%);
      border-top-left-radius: 20px; border-top-right-radius: 20px;
      border: 1.5px solid rgba(129, 140, 248, 0.4); border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      display: flex; align-items: center; padding: 0 18px; gap: 14px;
    }
    .dots { display: flex; gap: 8px; }
    .dots span { width: 12px; height: 12px; border-radius: 50%; }
    .url-pill { flex: 1; height: 28px; border-radius: 8px; background: rgba(11, 15, 25, 0.72); border: 1px solid rgba(255, 255, 255, 0.09); display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 600; color: #94a3b8; margin-right: 48px; }
    .win-border { position: absolute; left: ${L.vidX - 1}px; top: ${winTop - 1}px; width: ${L.vidW + 2}px; height: ${winH + 2}px; border-radius: 21px; border: 2px solid rgba(129, 140, 248, 0.48); box-shadow: 0 30px 90px rgba(0, 0, 0, 0.65); pointer-events: none; }
  </style></head><body>
    <svg class="bg-svg" viewBox="0 0 ${L.W} ${L.H}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="g1" cx="15%" cy="20%" r="55%"><stop offset="0%" stop-color="#6366f1" stop-opacity="0.34" /><stop offset="100%" stop-color="#0b0f19" stop-opacity="0" /></radialGradient>
        <radialGradient id="g2" cx="80%" cy="85%" r="50%"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.2" /><stop offset="100%" stop-color="#0b0f19" stop-opacity="0" /></radialGradient>
        <mask id="cutout">
          <rect width="${L.W}" height="${L.H}" fill="white" />
          <rect x="${L.vidX}" y="${L.vidY}" width="${L.vidW}" height="${L.vidH}" fill="black" />
          <path d="M ${L.vidX} ${L.vidY + L.vidH - 20} L ${L.vidX} ${L.vidY + L.vidH} L ${L.vidX + 20} ${L.vidY + L.vidH} A 20 20 0 0 1 ${L.vidX} ${L.vidY + L.vidH - 20} Z" fill="white" />
          <path d="M ${L.vidX + L.vidW} ${L.vidY + L.vidH - 20} L ${L.vidX + L.vidW} ${L.vidY + L.vidH} L ${L.vidX + L.vidW - 20} ${L.vidY + L.vidH} A 20 20 0 0 0 ${L.vidX + L.vidW} ${L.vidY + L.vidH - 20} Z" fill="white" />
        </mask>
      </defs>
      <g mask="url(#cutout)"><rect width="${L.W}" height="${L.H}" fill="#0b0f19" /><rect width="${L.W}" height="${L.H}" fill="url(#g1)" /><rect width="${L.W}" height="${L.H}" fill="url(#g2)" /></g>
    </svg>
    <div class="left-col">
      <div class="left-top">
        <div class="brand-row"><img src="data:image/png;base64,${icon48Base64}" alt="" /><span class="brand-name">Pena for Chrome</span></div>
        <div class="step-pill"><span class="step-dot" style="background:${scene.accent};"></span><span>${scene.pill}</span></div>
      </div>
      <div class="left-mid"><h1>${scene.headlineHTML}</h1><p class="sub">${scene.sub}</p></div>
      <div class="left-bot">
        <div class="trust-strip"><span class="trust-chip"><span class="dot"></span>Free</span><span class="trust-chip"><span class="dot"></span>100% Private</span><span class="trust-chip"><span class="dot"></span>No Account</span></div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%;"></div></div>
        <div class="bot-meta"><span>sifary.github.io/pena-chrome-extension</span><span style="color:#a5b4fc;">Step ${scene.stepNum} of ${scene.totalSteps}</span></div>
      </div>
    </div>
    <div class="win-chrome">
      <div class="dots"><span style="background:#ef4444;"></span><span style="background:#f59e0b;"></span><span style="background:#10b981;"></span></div>
      <div class="url-pill">${scene.urlBar}</div>
    </div>
    <div class="win-border"></div>
  </body></html>`;
}

async function renderOverlays(context, icon128Base64, icon48Base64) {
  fs.mkdirSync(OVERLAY_DIR, { recursive: true });
  const map = { vertical: {}, landscape: {} };
  for (const orientation of ['vertical', 'landscape']) {
    const L = getLayoutSpec(orientation);
    const p = await context.newPage();
    await p.setViewportSize({ width: L.W, height: L.H });
    for (const scene of SCENES) {
      const outPng = path.join(OVERLAY_DIR, `${orientation}_${scene.id}.png`);
      if (scene.type === 'card' || scene.type === 'outro') {
        await p.setContent(buildTitleCardHTML({ orientation, scene, icon128Base64 }), { waitUntil: 'load' });
        await p.waitForTimeout(60);
        await p.screenshot({ path: outPng, omitBackground: false });
      } else {
        await p.setContent(buildSceneFrameHTML({ orientation, scene, icon48Base64 }), { waitUntil: 'load' });
        await p.waitForTimeout(60);
        await p.screenshot({ path: outPng, omitBackground: true });
      }
      map[orientation][scene.id] = outPng;
    }
    await p.close();
  }
  console.log('[OK] Rendered crisp vertical & landscape vector overlays');
  return map;
}

function buildOrientationVideo({ orientation, overlayMap, clipSpecs, outMp4 }) {
  const L = getLayoutSpec(orientation);
  const segFiles = [];
  const segDurations = [];

  for (const scene of SCENES) {
    const segOut = path.join(SEG_DIR, `${orientation}_${scene.id}.mp4`);
    const overlayPng = overlayMap[orientation][scene.id];

    if (scene.type === 'card' || scene.type === 'outro') {
      const dur = scene.duration;
      runFfmpeg([
        '-loop', '1', '-framerate', String(FPS), '-i', overlayPng,
        '-t', dur.toFixed(3),
        '-vf', `scale=${L.W}:${L.H}:flags=lanczos,format=yuv420p`,
        '-r', String(FPS), '-fps_mode', 'cfr',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '16',
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
        '-pix_fmt', 'yuv420p', '-an',
        segOut
      ], `${orientation}:${scene.id}`);
      segFiles.push(segOut);
      segDurations.push(dur);
    } else {
      const spec = clipSpecs[scene.id];
      if (!spec || !fs.existsSync(spec.file)) {
        throw new Error(`Missing captured clip for scene ${scene.id}`);
      }
      const clipDur = getMediaDuration(spec.file);
      const fc = [
        `[0:v]fps=${FPS},scale=${L.vidW}:${L.vidH}:flags=lanczos,setpts=PTS-STARTPTS[vid]`,
        `color=c=#0b0f19:s=${L.W}x${L.H}:r=${FPS}:d=${clipDur.toFixed(3)}[bg]`,
        `[bg][vid]overlay=${L.vidX}:${L.vidY}:shortest=1[stage]`,
        `[stage][1:v]overlay=0:0:shortest=1,format=yuv420p[out]`
      ].join(';');

      runFfmpeg([
        '-i', spec.file,
        '-loop', '1', '-framerate', String(FPS), '-i', overlayPng,
        '-filter_complex', fc,
        '-map', '[out]',
        '-t', clipDur.toFixed(3),
        '-r', String(FPS), '-fps_mode', 'cfr',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '16',
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
        '-pix_fmt', 'yuv420p', '-an',
        segOut
      ], `${orientation}:${scene.id}`);

      segFiles.push(segOut);
      segDurations.push(clipDur);
    }
  }

  // Smooth, glitch-free cinema fade cross-dissolves across all 9 scenes
  const inputs = [];
  for (const f of segFiles) inputs.push('-i', f);

  const filterParts = [];
  let prevLabel = '[0:v]';
  let cumulative = segDurations[0];

  for (let i = 1; i < segFiles.length; i++) {
    const offset = Math.max(0.1, cumulative - XFADE_SEC);
    const nextLabel = i === segFiles.length - 1 ? '[vfinal]' : `[xf${i}]`;
    filterParts.push(
      `${prevLabel}[${i}:v]xfade=transition=fade:duration=${XFADE_SEC}:offset=${offset.toFixed(3)}${nextLabel}`
    );
    prevLabel = nextLabel;
    cumulative = offset + segDurations[i];
  }

  runFfmpeg([
    ...inputs,
    '-filter_complex', filterParts.join(';'),
    '-map', '[vfinal]',
    '-r', String(FPS),
    '-fps_mode', 'cfr',
    '-c:v', 'libx264',
    '-profile:v', 'high',
    '-level', '4.1',
    '-preset', 'medium',
    '-crf', '16',
    '-g', '60',
    '-bf', '2',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    '-an',
    outMp4
  ], `${orientation}:final-concat`);

  const finalDur = getMediaDuration(outMp4);
  const sizeMb = (fs.statSync(outMp4).size / (1024 * 1024)).toFixed(2);
  console.log(`[PASS] Rendered ${path.relative(ROOT_DIR, outMp4)} (${L.W}x${L.H}, ${finalDur.toFixed(1)}s, ${sizeMb} MB)`);

  // Extract 2 QA frames per live scene (45% mid-action + 85% completed-hold) so every action is verified!
  let tCursor = 0;
  for (let i = 0; i < SCENES.length; i++) {
    const dur = segDurations[i];
    if (SCENES[i].type === 'clip') {
      for (const [tag, frac] of [['mid', 0.45], ['end', 0.85]]) {
        const sampleT = Math.max(0.1, Math.min(finalDur - 0.15, tCursor + dur * frac));
        const qaPng = path.join(QA_DIR, `${orientation}_${SCENES[i].id}_${tag}.png`);
        runFfmpeg(['-ss', sampleT.toFixed(2), '-i', outMp4, '-frames:v', '1', qaPng], `qa:${orientation}:${SCENES[i].id}:${tag}`);
      }
    } else {
      const sampleT = Math.max(0.1, Math.min(finalDur - 0.15, tCursor + dur * 0.5));
      const qaPng = path.join(QA_DIR, `${orientation}_${SCENES[i].id}.png`);
      runFfmpeg(['-ss', sampleT.toFixed(2), '-i', outMp4, '-frames:v', '1', qaPng], `qa:${orientation}:${SCENES[i].id}`);
    }
    tCursor += dur - XFADE_SEC;
  }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(RAW_DIR, { recursive: true });
  fs.mkdirSync(OVERLAY_DIR, { recursive: true });
  fs.mkdirSync(SEG_DIR, { recursive: true });
  fs.mkdirSync(QA_DIR, { recursive: true });
  try { fs.rmSync(USER_DATA_DIR, { recursive: true, force: true }); } catch (_) {}

  const icon128Base64 = fs.readFileSync(path.join(ROOT_DIR, 'icons', 'icon-128.png')).toString('base64');
  const icon48Base64 = fs.readFileSync(path.join(ROOT_DIR, 'icons', 'icon-48.png')).toString('base64');

  const { server, url: demoUrl } = await startLocalServer();
  const executablePath = resolveChromiumExecutable();
  let context = null;
  let overlayContext = null;

  try {
    // 1. Render crisp vector overlay PNGs
    overlayContext = await chromium.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
      args: ['--disable-gpu', '--no-sandbox']
    });
    const overlayMap = await renderOverlays(overlayContext, icon128Base64, icon48Base64);
    await overlayContext.close();
    overlayContext = null;

    // 2. Launch live Chromium with Pena v1.2.0 (NO glitchy VFR recordVideo!)
    context = await chromium.launchPersistentContext(USER_DATA_DIR, {
      headless: false,
      ...(executablePath ? { executablePath } : {}),
      viewport: { width: CAPTURE_W, height: CAPTURE_H },
      args: [
        '--headless=new',
        '--disable-gpu',
        `--disable-extensions-except=${ROOT_DIR}`,
        `--load-extension=${ROOT_DIR}`,
        '--no-sandbox'
      ]
    });
    await context.addInitScript(CURSOR_INIT_SCRIPT);

    let [sw] = context.serviceWorkers();
    if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 15000 });
    const extId = new URL(sw.url()).host;

    await new Promise((r) => setTimeout(r, 700));
    for (const p of context.pages()) {
      if (p.url().includes('updated.html')) await p.close().catch(() => {});
    }

    await sw.evaluate(async () => {
      await chrome.storage.local.set({
        exl_backup_meta: {
          lastBackupAt: Date.now(),
          itemCountAtLastBackup: 100,
          frequencyDays: 30,
          snoozedUntil: Date.now() + 30 * 86400000
        },
        pena_worldclock: {
          zones: [
            'America/Los_Angeles',
            'America/New_York',
            'Europe/London',
            'Asia/Singapore',
            'Asia/Tokyo'
          ],
          homeZone: 'Asia/Singapore',
          localZone: 'Asia/Singapore',
          targetZone: 'Europe/London',
          favorites: ['America/New_York', 'Europe/London', 'Asia/Tokyo'],
          copyFormat: 'simple',
          use24Hour: false
        }
      });
      await chrome.storage.sync.set({
        highlighterStyle: 'pill',
        highlighterEnabled: true,
        tm_global_mode: 'auto',
        tm_site_overrides: {},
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

    const clipSpecs = {};
    const articlePage = await context.newPage();
    await articlePage.goto(demoUrl, { waitUntil: 'domcontentloaded' });
    await articlePage.bringToFront();
    await articlePage.waitForSelector('#pena-floating-corner-host [data-action="toggle"]', { state: 'visible', timeout: 10000 });
    await articlePage.waitForTimeout(500);

    const overlayHost = articlePage.locator('#pena-highlighter-overlay-host');

    // =========================================================================
    // SCENE 1: Highlight & Attach a Note (100% deterministic 30fps!)
    // =========================================================================
    console.log('[1/7] Capturing Scene 1 (Highlight & Note) at 30fps CFR...');
    const s1File = path.join(RAW_DIR, 'scene1_highlight.mp4');
    const r1 = new FrameRecorder(articlePage, s1File);
    await r1.setCursor(220, 170);
    await r1.hold(0.4);

    const leadPhrase = 'capture key takeaways right where they read save over five hours every week';
    await r1.dragSelectPhrase('#p-lead', leadPhrase, 16);
    const amberBtn = overlayHost.locator('[data-action="color"][data-color="amber"]').first();
    await amberBtn.waitFor({ state: 'visible', timeout: 5000 });
    await r1.hold(0.3);
    await r1.clickLocator(amberBtn, 12);
    await articlePage.waitForTimeout(160);
    await r1.hold(0.35);

    const noteToggle = overlayHost.locator('[data-action="toggle-note"]').first();
    await r1.clickLocator(noteToggle, 10);
    await articlePage.waitForTimeout(150);
    const noteTa = overlayHost.locator('.note-ta').first();
    await noteTa.waitFor({ state: 'visible', timeout: 4000 });
    await r1.clickLocator(noteTa, 8, true);
    await r1.typeSmooth(noteTa, 'Share this stat in Monday’s standup!', 2);
    const tagInp = overlayHost.locator('.tag-input').first();
    if (await tagInp.count()) {
      await tagInp.fill('team');
      await tagInp.press('Enter');
      await r1.snap(3);
    }
    const saveNoteBtn = overlayHost.locator('[data-action="save-note"]').first();
    await r1.clickLocator(saveNoteBtn, 10);
    await articlePage.waitForTimeout(160);
    await r1.hold(0.95);
    const d1 = await r1.finish();
    clipSpecs['01_highlight'] = { file: s1File, duration: d1 };

    // Dismiss popup bar cleanly before Scene 2
    await articlePage.mouse.click(120, 110);
    await articlePage.waitForTimeout(260);
    await articlePage.evaluate(() => document.querySelectorAll('.exl-hl-toast').forEach((n) => n.remove()));

    // =========================================================================
    // SCENE 2: One-Click Privacy Blur + Solid Redaction Toggle
    // =========================================================================
    console.log('[2/7] Capturing Scene 2 (One-Click Blur) at 30fps CFR...');
    const s2File = path.join(RAW_DIR, 'scene2_blur.mp4');
    const r2 = new FrameRecorder(articlePage, s2File);
    await r2.setCursor(180, 340);
    await r2.hold(0.35);

    const sensPhrase = 'sarah.chen@acme-demo.com · Invoice #4829-9910 · Budget: $84,500';
    await r2.dragSelectPhrase('#p-sensitive', sensPhrase, 16);
    const censorBtn = overlayHost.locator('[data-action="censor"]').first();
    await censorBtn.waitFor({ state: 'visible', timeout: 5000 });
    await r2.hold(0.3);
    await r2.clickLocator(censorBtn, 12);
    await articlePage.waitForTimeout(180);
    await r2.hold(0.75);

    const solidChip = overlayHost.locator('[data-censor-mode="solid"]').first();
    if (await solidChip.count()) {
      await r2.clickLocator(solidChip, 10);
      await articlePage.waitForTimeout(140);
      await r2.hold(0.65);
      const blurChip = overlayHost.locator('[data-censor-mode="blur"]').first();
      await r2.clickLocator(blurChip, 10);
      await articlePage.waitForTimeout(140);
      await r2.hold(0.85);
    }
    const d2 = await r2.finish();
    clipSpecs['02_blur'] = { file: s2File, duration: d2 };

    await articlePage.mouse.click(120, 110);
    await articlePage.waitForTimeout(260);
    await articlePage.evaluate(() => document.querySelectorAll('.exl-hl-toast').forEach((n) => n.remove()));

    // =========================================================================
    // SCENE 3: Sticky Notes Right on the Webpage
    // =========================================================================
    console.log('[3/7] Capturing Scene 3 (Sticky Notes) at 30fps CFR...');
    const s3File = path.join(RAW_DIR, 'scene3_sticky.mp4');
    const r3 = new FrameRecorder(articlePage, s3File);
    await r3.setCursor(680, 560);
    await r3.hold(0.35);

    const fcToggle = articlePage.locator('#pena-floating-corner-host [data-action="toggle"]').first();
    await r3.clickLocator(fcToggle, 12);
    await articlePage.waitForTimeout(220);
    await r3.hold(0.25);

    const fcNoteBtn = articlePage.locator('#pena-floating-corner-host [data-item-id="note"]').first();
    await fcNoteBtn.waitFor({ state: 'visible', timeout: 4000 });
    await r3.clickLocator(fcNoteBtn, 10);
    await articlePage.waitForSelector('.exl-hl-note .exl-hl-note-editor', { state: 'visible', timeout: 5000 });

    const stickyEl = articlePage.locator('.exl-hl-note').last();
    await stickyEl.evaluate((el) => {
      el.style.left = '590px';
      el.style.top = '430px';
    });
    await articlePage.waitForTimeout(120);
    await r3.hold(0.25);

    const stickyEditor = stickyEl.locator('.exl-hl-note-editor');
    await r3.clickLocator(stickyEditor, 10, true);
    await r3.typeSmooth(stickyEditor, 'Follow up with Alex before Friday 3pm!', 2);
    await r3.hold(0.35);

    const swatchTrig = stickyEl.locator('.exl-hl-swatch-trigger');
    if (await swatchTrig.count()) {
      await r3.clickLocator(swatchTrig, 10);
      await articlePage.waitForTimeout(140);
      await r3.hold(0.2);
      const chip = stickyEl.locator('.exl-hl-note-color-chip').nth(2);
      if (await chip.count()) {
        await r3.clickLocator(chip, 8);
        await articlePage.waitForTimeout(140);
      }
    }
    await r3.hold(1.0);
    const d3 = await r3.finish();
    clipSpecs['03_sticky'] = { file: s3File, duration: d3 };

    // =========================================================================
    // SCENE 4: Instant Dark Mode (Light -> Dark live flip + hover highlight note!)
    // =========================================================================
    console.log('[4/7] Capturing Scene 4 (Instant Dark Mode) at 30fps CFR...');
    const s4File = path.join(RAW_DIR, 'scene4_darkmode.mp4');
    const r4 = new FrameRecorder(articlePage, s4File);
    await r4.setCursor(740, 260);
    await r4.hold(0.75);

    // Flip real Pena Whole-Page Theme Engine to Dark Mode!
    const host127 = new URL(demoUrl).hostname;
    await sw.evaluate(async (host) => {
      await chrome.storage.sync.set({
        tm_site_overrides: {
          [host]: { mode: 'dark', engine: 'smart', fixMedia: true, brightness: 100, contrast: 100, warmth: 0 }
        }
      });
    }, host127);
    await articlePage.waitForTimeout(420);
    await r4.hold(0.85);

    // Glide smoothly over the amber highlight so viewers see crisp dark-mode contrast + hover note card!
    const hlSpan = articlePage.locator('#p-lead .exl-hl-highlight').first();
    const hlBox = await hlSpan.boundingBox();
    if (hlBox) {
      await r4.glide({ x: hlBox.x + 95, y: hlBox.y + 10 }, 16);
      await articlePage.waitForTimeout(260);
    }
    await r4.hold(1.45);
    const d4 = await r4.finish();
    clipSpecs['04_darkmode'] = { file: s4File, duration: d4 };

    // Take clean dark-mode article screenshot with cursor & toasts explicitly hidden (for Studio & Side Panel backdrop!)
    await articlePage.evaluate(() => {
      window.__penaHideCursor?.();
      document.querySelectorAll('.exl-hl-toast').forEach((n) => n.remove());
    });
    await articlePage.mouse.move(10, 10);
    await articlePage.waitForTimeout(160);
    const darkArticlePngBuf = await articlePage.screenshot({ type: 'png' });
    const darkArticleDataUrl = `data:image/png;base64,${darkArticlePngBuf.toString('base64')}`;
    await articlePage.close();

    // Reset page theme override cleanly
    await sw.evaluate(async () => {
      await chrome.storage.sync.set({ tm_site_overrides: {} });
    });

    // =========================================================================
    // SCENE 5: Full-Tab Screenshot Editing Studio (Arrow + Box + Callout ① + Save!)
    // =========================================================================
    console.log('[5/7] Capturing Scene 5 (Screenshot Studio) at 30fps CFR...');
    const draftId = `promo_draft_${Date.now()}`;
    await sw.evaluate(async ({ draftId, dataUrl, demoUrl }) => {
      await chrome.storage.session.set({
        [`penaScreenshotDraft_${draftId}`]: {
          id: draftId,
          dataUrl,
          bounds: { left: 0, top: 0, width: 960, height: 720 },
          timestamp: Date.now(),
          url: demoUrl,
          devicePixelRatio: 1,
          captureMode: 'visible',
          title: 'WorkSmart Playbook — Annotated',
          layerId: 'default'
        }
      });
    }, { draftId, dataUrl: darkArticleDataUrl, demoUrl });

    const studioPage = await context.newPage();
    await studioPage.goto(`chrome-extension://${extId}/screenshot-studio.html?draft=${draftId}&src=session`, { waitUntil: 'domcontentloaded' });
    await studioPage.bringToFront();
    await studioPage.waitForSelector('#exl-annotation-canvas', { state: 'visible', timeout: 10000 });
    await studioPage.waitForTimeout(450);

    const s5File = path.join(RAW_DIR, 'scene5_studio.mp4');
    const r5 = new FrameRecorder(studioPage, s5File);
    await r5.setCursor(480, 380);
    await r5.hold(0.4);

    const cBox = await studioPage.locator('.upper-canvas').boundingBox();
    // 1. Arrow pointing to highlighted stat
    await r5.clickLocator(studioPage.locator('#exl-studio-toolbar [data-studio-tool="arrow"]'), 10);
    await r5.dragStroke(
      { x: cBox.x + cBox.width * 0.14, y: cBox.y + cBox.height * 0.50 },
      { x: cBox.x + cBox.width * 0.27, y: cBox.y + cBox.height * 0.36 },
      14
    );

    // 2. Box framing the blurred client card
    await r5.clickLocator(studioPage.locator('#exl-studio-toolbar [data-studio-tool="rectangle"]'), 10);
    await r5.dragStroke(
      { x: cBox.x + cBox.width * 0.14, y: cBox.y + cBox.height * 0.57 },
      { x: cBox.x + cBox.width * 0.80, y: cBox.y + cBox.height * 0.72 },
      16
    );

    // 3. Callout ① badge
    await r5.clickLocator(studioPage.locator('#exl-studio-toolbar [data-studio-tool="callout"]'), 10);
    await r5.clickAt(cBox.x + cBox.width * 0.11, cBox.y + cBox.height * 0.36, 10);
    await r5.hold(0.35);

    // 4. Save -> persists annotated screenshot to Side Panel Shots!
    await r5.clickLocator(studioPage.locator('#exl-studio-toolbar button[data-studio-action="save"]'), 12);
    await studioPage.waitForFunction(() => Boolean(document.body.dataset.penaStudioSavedKey), { timeout: 6000 });
    await studioPage.waitForTimeout(200);
    await r5.hold(1.0);
    const d5 = await r5.finish();
    clipSpecs['05_studio'] = { file: s5File, duration: d5 };
    await studioPage.close();

    // =========================================================================
    // SCENE 6: Docked Side Panel (Highlights -> Sticky Notes -> Shots) + Offline Reader View (Dark -> Sepia)
    // =========================================================================
    console.log('[6/7] Capturing Scene 6 (Side Panel + Offline Reader) at 30fps CFR...');
    const spPage = await context.newPage();
    await spPage.goto(`chrome-extension://${extId}/sidepanel.html?tab=highlights`, { waitUntil: 'domcontentloaded' });
    await spPage.bringToFront();

    await spPage.evaluate((bgDataUrl) => {
      document.documentElement.style.cssText = 'width:960px;height:720px;overflow:hidden;background:#0b0f19;';
      document.body.style.cssText = 'margin:0;width:960px;height:720px;display:flex;overflow:hidden;background:#0b0f19;';
      const leftPane = document.createElement('div');
      leftPane.style.cssText = `width:540px;height:720px;flex-shrink:0;background:url("${bgDataUrl}") left top / cover no-repeat;filter:brightness(0.84);border-right:2px solid rgba(129,140,248,0.38);`;
      document.body.insertBefore(leftPane, document.body.firstChild);
      const app = document.getElementById('app');
      if (app) app.style.cssText = 'width:420px;min-width:420px;max-width:420px;height:720px;overflow-y:auto;flex-shrink:0;';
    }, darkArticleDataUrl);

    await spPage.locator('#highlights-scope').selectOption('all');
    await spPage.waitForSelector('.hl-card', { state: 'visible', timeout: 5000 });
    await sanitizeDemoUrls(spPage);
    await spPage.waitForTimeout(200);

    const s6aFile = path.join(RAW_DIR, 'scene6a_sidepanel.mp4');
    const r6a = new FrameRecorder(spPage, s6aFile);
    await r6a.setCursor(740, 220);
    await r6a.hold(1.0);

    await r6a.clickLocator(spPage.locator('#tab-all'), 10);
    await spPage.waitForTimeout(250);
    await sanitizeDemoUrls(spPage);
    await r6a.hold(0.85);

    await r6a.clickLocator(spPage.locator('#tab-captured'), 10);
    await spPage.waitForSelector('#captured-list .screenshot-card', { state: 'visible', timeout: 5000 });
    await sanitizeDemoUrls(spPage);
    await r6a.hold(1.05);
    const d6a = await r6a.finish();

    // Seed clean Offline Reader version
    const savedVersionId = await spPage.evaluate(async ({ demoUrl }) => {
      const vid = 'ver_promo_offline_1';
      await LocalDb.putPageVersion({
        versionId: vid,
        pageUrl: demoUrl,
        canonicalUrl: demoUrl,
        domain: 'worksmart.io',
        title: 'How Top Remote Teams Save 5 Hours Every Week',
        byline: 'Maya Lin · 4 min read',
        siteName: 'WorkSmart Journal',
        capturedAt: Date.now(),
        contentHash: 'promo_hash_v1',
        wordCount: 168,
        sanitizedHtml: `
          <p>Most people read dozens of articles, reports, and client pages every week — then lose the exact quote they needed ten minutes later. Teams that capture key takeaways right where they read save over five hours every week and cut follow-up confusion in half.</p>
          <h2>Keep Sensitive Client Info Private</h2>
          <p>When walking teammates through a live dashboard or sharing a quick screenshot, hiding private emails and pricing details shouldn't require opening a separate photo editor.</p>
          <p><strong>Quick Tip:</strong> Keep your notes, screenshots, and saved copies right alongside the pages you read so your best ideas never disappear when a tab closes.</p>
        `,
        plainText: 'Most people read dozens of articles, reports, and client pages every week — then lose the exact quote they needed ten minutes later. Teams that capture key takeaways right where they read save over five hours every week and cut follow-up confusion in half.'
      });
      return vid;
    }, { demoUrl });
    await spPage.close();

    // Scene 6B: Offline Reader View (Dark -> Sepia live theme switch!)
    const readerPage = await context.newPage();
    await readerPage.goto(`chrome-extension://${extId}/reader.html?versionId=${savedVersionId}`, { waitUntil: 'domcontentloaded' });
    await readerPage.bringToFront();
    await readerPage.waitForSelector('#reader-article', { state: 'visible', timeout: 6000 });
    await sanitizeDemoUrls(readerPage);
    await readerPage.waitForTimeout(260);

    const s6bFile = path.join(RAW_DIR, 'scene6b_reader.mp4');
    const r6b = new FrameRecorder(readerPage, s6bFile);
    await r6b.setCursor(460, 260);
    await r6b.hold(0.85);

    const sepiaBtn = readerPage.locator('[data-reader-theme-btn="sepia"]');
    if (await sepiaBtn.count()) {
      await r6b.clickLocator(sepiaBtn.first(), 12);
      await readerPage.waitForTimeout(200);
    }
    await r6b.hold(1.3);
    const d6b = await r6b.finish();
    await readerPage.close();

    const s6Combined = path.join(RAW_DIR, 'scene6_combined.mp4');
    const s6Offset = Math.max(0.2, d6a - 0.3);
    runFfmpeg([
      '-i', s6aFile, '-i', s6bFile,
      '-filter_complex', `[0:v][1:v]xfade=transition=fade:duration=0.3:offset=${s6Offset.toFixed(3)},format=yuv420p[out]`,
      '-map', '[out]',
      '-r', String(FPS), '-fps_mode', 'cfr',
      '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-pix_fmt', 'yuv420p', '-an',
      s6Combined
    ], 'scene6-combine');
    clipSpecs['06_sidepanel_offline'] = { file: s6Combined, duration: s6Offset + d6b };

    // =========================================================================
    // SCENE 7: Bonus World Clock & Global Meeting Finder
    // =========================================================================
    console.log('[7/7] Capturing Scene 7 (World Clock Meeting Finder) at 30fps CFR...');
    const clockPage = await context.newPage();
    await clockPage.goto(`chrome-extension://${extId}/popup.html?tab=clock`, { waitUntil: 'networkidle' });
    await clockPage.bringToFront();
    await clockPage.locator('.tab[data-tab="clock"]').click();
    await clockPage.waitForTimeout(350);

    await clockPage.addStyleTag({
      content: `
        html, html.is-clock-wide {
          width: 960px !important; min-width: 960px !important; height: 720px !important;
          background: radial-gradient(circle at 25% 20%, rgba(99,102,241,0.22), transparent 55%), #0b0f19 !important;
          display: flex !important; align-items: flex-start !important; justify-content: center !important;
          padding-top: 16px !important; overflow: hidden !important;
        }
        body, html.is-clock-wide body {
          width: 780px !important; min-width: 780px !important; max-height: 688px !important;
          margin: 0 auto !important; border-radius: 16px !important;
          border: 1.5px solid rgba(129, 140, 248, 0.38) !important;
          box-shadow: 0 26px 70px rgba(0, 0, 0, 0.6) !important; overflow: hidden !important;
        }
      `
    });
    await clockPage.waitForTimeout(200);

    const s7File = path.join(RAW_DIR, 'scene7_clock.mp4');
    const r7 = new FrameRecorder(clockPage, s7File);
    await r7.setCursor(320, 150);
    await r7.hold(0.75);

    const meetingSubTab = clockPage.locator('.wc-subtab-btn', { hasText: 'Meeting' });
    if (await meetingSubTab.count()) {
      await r7.clickLocator(meetingSubTab.first(), 10);
      await clockPage.waitForTimeout(220);
      await r7.hold(1.1);
    }

    const copyInvBtn = clockPage.locator('button', { hasText: /Copy/i }).first();
    if (await copyInvBtn.count() && await copyInvBtn.isVisible()) {
      await r7.clickLocator(copyInvBtn, 10);
      await clockPage.waitForTimeout(160);
      await r7.hold(0.65);
    }

    const mapSubTab = clockPage.locator('.wc-subtab-btn', { hasText: 'Map' });
    if (await mapSubTab.count()) {
      await r7.clickLocator(mapSubTab.first(), 10);
      await clockPage.waitForTimeout(280);
      await r7.hold(1.25);
    }
    const d7 = await r7.finish();
    clipSpecs['07_worldclock'] = { file: s7File, duration: d7 };
    await clockPage.close();

    await Promise.race([context.close().catch(() => {}), new Promise((r) => setTimeout(r, 6000))]);
    context = null;

    // =========================================================================
    // FINAL COMPOSITING: Vertical 9:16 (1080x1920) & Landscape 16:9 (1920x1080)
    // =========================================================================
    console.log('[FINAL] Compositing buttery-smooth 30fps CFR H.264 MP4 deliverables...');
    buildOrientationVideo({
      orientation: 'vertical',
      overlayMap,
      clipSpecs,
      outMp4: path.join(OUT_DIR, 'pena-promo-vertical-9x16.mp4')
    });
    buildOrientationVideo({
      orientation: 'landscape',
      overlayMap,
      clipSpecs,
      outMp4: path.join(OUT_DIR, 'pena-promo-landscape-16x9.mp4')
    });

    console.log('\n[DONE] QA frames saved to:', QA_DIR);
  } finally {
    if (overlayContext) await overlayContext.close().catch(() => {});
    if (context) await Promise.race([context.close().catch(() => {}), new Promise((r) => setTimeout(r, 6000))]);
    try { server.closeAllConnections?.(); } catch (_) {}
    try { server.close(); } catch (_) {}
    try { fs.rmSync(USER_DATA_DIR, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 }); } catch (_) {}
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[FAIL] Promo video generation failed:', err);
    process.exit(1);
  });
