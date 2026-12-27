// Regression tests for data loss, page freezes, ignored settings and the popup bar's copy button.
// Run: node tests/data-safety.mjs [name filter]
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const USER_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'pena-data-safety-'));
const nameFilter = (process.argv[2] || '').toLowerCase();

const results = [];
async function test(name, fn) {
  if (nameFilter && !name.toLowerCase().includes(nameFilter)) return;
  try {
    const detail = await fn();
    results.push(true);
    console.log(`[PASS] ${name}${detail ? ` — ${detail}` : ''}`);
  } catch (err) {
    results.push(false);
    console.log(`[FAIL] ${name} — ${err.message.split('\n').slice(0, 3).join(' | ')}`);
  }
}

// ---------- Fixtures ----------
const WORDS = 'river stone garden window market silver engine letter forest bridge candle planet orange harbor signal pocket mirror summer thunder velvet'.split(' ');
const passage = (n, salt = 0) => Array.from({ length: n }, (_, i) => WORDS[(i * 7 + salt) % WORDS.length] + ((i + 1) * 37 + salt * 5003).toString(36)).join(' ');
const rewrite = (text) => text.split(' ').map((w, i) => (i % 2 ? `x${w}q` : w.split('').reverse().join(''))).join(' ');
const lightEdit = (text) => text.split(' ').map((w, i) => (i % 25 === 12 ? 'edited' : w)).join(' ');

let longPassageState = 'original';
const html = (body) => `<!doctype html><html><head><meta charset="utf-8"><title>Fixture</title><style>body{font:16px/1.5 sans-serif;margin:20px}</style></head><body>${body}</body></html>`;
const threeParagraphs = () => html('<article><p id="a">First unique sentence alpha here.</p><p id="b">Second unique sentence bravo here.</p><p id="c">Third unique sentence charlie here.</p></article>');
const longPage = () => {
  const original = passage(200);
  const shown = { original, rewritten: rewrite(original), edited: lightEdit(original) }[longPassageState];
  return html(`<article><p>${passage(120, 3)}</p><p id="long">${shown}</p><p>${passage(400, 9)}</p></article>`);
};
const readerArticle = () => html(`<main><article><h1>Reader article</h1>${
  ['alpha', 'bravo', 'charlie', 'delta', 'echo'].map((w) => `<p id="p-${w}">Paragraph ${w} holds one unique sentence ${w} here, followed by enough ordinary prose about archives, libraries and long term preservation to count as a genuine article body for extraction.</p>`).join('')
}</article></main>`);
const inputsPage = () => html('<p id="a">First unique sentence alpha here.</p><textarea id="ta" rows="3" cols="40">hello world</textarea>');

function startServer() {
  const server = http.createServer((req, res) => {
    const route = req.url.split('?')[0];
    const body = route.startsWith('/long') ? longPage()
      : route.startsWith('/reader') ? readerArticle()
        : route.startsWith('/inputs') ? inputsPage()
          : threeParagraphs();
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(body);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}` }));
  });
}

function resolveChromiumExecutable() {
  const defaultExec = chromium.executablePath();
  if (fs.existsSync(defaultExec)) return defaultExec;
  const pwDir = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  if (!fs.existsSync(pwDir)) return undefined;
  return fs.readdirSync(pwDir)
    .filter((d) => /^chromium-\d+$/.test(d))
    .sort()
    .reverse()
    .map((d) => path.join(pwDir, d, 'chrome-win64', 'chrome.exe'))
    .find((p) => fs.existsSync(p));
}

// Polls until `probe` returns a truthy value; the final value is returned either way so asserts can report it.
async function until(probe, timeoutMs = 6000) {
  const deadline = Date.now() + timeoutMs;
  let value = await probe();
  while (!value && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 80));
    value = await probe();
  }
  return value;
}

function loadAnchorEngine() {
  const sandbox = { self: {}, console };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT_DIR, 'modules/anchorEngine.js'), 'utf8'), sandbox);
  return sandbox.self.PenaV2.AnchorEngine;
}

// The straightforward (slow) search: score every word window. The engine must agree with it.
function exhaustiveBestWindow(engine, exact, text, threshold) {
  const words = [...text.matchAll(/\S+/g)].map((m) => ({ start: m.index, end: m.index + m[0].length }));
  const target = Math.max(2, engine.normalizeText(exact).split(' ').length);
  const minWords = Math.max(2, Math.floor(target * 0.65));
  const maxWords = Math.min(words.length, Math.ceil(target * 1.45));
  let best = null;
  for (let i = 0; i < words.length; i++) {
    for (let len = minWords; len <= maxWords && i + len <= words.length; len++) {
      const start = words[i].start;
      const end = words[i + len - 1].end;
      const similarity = engine.computeSimilarity(exact, text.slice(start, end));
      if (similarity >= threshold && (!best || similarity > best.similarity)) best = { start, end, similarity };
    }
  }
  return best;
}

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

async function main() {
  // ---------- Text matching (no browser) ----------
  await test('Matching: finds the same passage as an exhaustive search', () => {
    const engine = loadAnchorEngine();
    const rand = seededRandom(758);
    const pick = (arr) => arr[Math.floor(rand() * arr.length)];
    const vocab = [...WORDS, 'Ünï', 'İstanbul', 'ΣΟΦΟΣ', 'a', '—', '日本語', 'the', 'The'];
    let found = 0;
    for (let round = 0; round < 300; round++) {
      const exactWords = Array.from({ length: 2 + Math.floor(rand() * 14) }, () => pick(vocab));
      const editRate = pick([0, 0.05, 0.12, 0.3]);
      const live = exactWords.flatMap((w) => (rand() < editRate ? (rand() < 0.5 ? [] : [pick(vocab), w]) : [w]));
      const filler = (n) => Array.from({ length: n }, () => pick(vocab));
      const text = [...filler(Math.floor(rand() * 25)), ...live, ...filler(Math.floor(rand() * 25))]
        .join(pick([' ', '  ', '\n', ' \t']));
      const exact = exactWords.join(' ');
      const expected = exhaustiveBestWindow(engine, exact, text, 0.72);
      const actual = engine.findBestFuzzyWindow(exact, text, 0.72);
      assert.deepEqual(actual && { ...actual }, expected, `round ${round}: "${exact}" in "${text}"`);
      if (expected) found++;
    }
    assert.ok(found > 60 && found < 300, `Fixture must cover both outcomes, matched ${found}/300`);
    return `${found}/300 rounds had a match`;
  });

  await test('Matching: stays fast on a very long passage and page', () => {
    const engine = loadAnchorEngine();
    const rand = seededRandom(9);
    // Like English: common letters dominate, and a few words make up most of the text.
    const letters = 'eeeeeetttttaaaaooooiiiinnnnsssshhhrrrddllluuccmmffwwyyppggbvkjxqz';
    const vocab = Array.from({ length: 6000 }, (_, i) => Array.from(
      { length: 2 + Math.floor(Math.log2(i + 2) / 2 + rand() * 3) },
      () => letters[Math.floor(rand() * letters.length)]
    ).join(''));
    const make = (n) => Array.from({ length: n }, () => vocab[Math.floor(vocab.length ** rand()) - 1] || vocab[0]);
    const exact = make(1500);
    const edited = exact.map((w, i) => (i % 20 === 7 ? 'changed' : w));
    const text = [...make(20000), ...edited, ...make(20000)].join(' ');
    const startedAt = performance.now();
    const hit = engine.findBestFuzzyWindow(exact.join(' '), text, 0.72);
    const miss = engine.findBestFuzzyWindow(make(1500).join(' '), text, 0.72);
    const ms = performance.now() - startedAt;
    const editedAt = text.indexOf(edited.join(' '));
    assert.ok(hit && hit.similarity >= engine.computeSimilarity(exact.join(' '), edited.join(' ')), `Expected the edited passage or better, got ${JSON.stringify(hit)}`);
    assert.ok(Math.abs(hit.start - editedAt) < 300 && Math.abs(hit.end - editedAt - edited.join(' ').length) < 300, 'Expected the match at the edited passage');
    assert.equal(miss, null, 'Expected no match for unrelated text');
    // Rescoring every window here takes hours, so a loose limit still catches it on a busy machine.
    assert.ok(ms < 6000, `Expected under 6 s, took ${Math.round(ms)} ms`);
    return `${Math.round(ms)} ms for both searches`;
  });

  // ---------- Browser ----------
  const { server, baseUrl } = await startServer();
  const executablePath = resolveChromiumExecutable();
  const context = await chromium.launchPersistentContext(USER_DATA_DIR, {
    headless: false,
    ...(executablePath ? { executablePath } : {}),
    viewport: { width: 1280, height: 800 },
    args: ['--headless=new', '--disable-gpu', `--disable-extensions-except=${ROOT_DIR}`, `--load-extension=${ROOT_DIR}`, '--no-sandbox']
  });

  try {
    let [sw] = context.serviceWorkers();
    if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 15000 });
    const extId = new URL(sw.url()).host;
    const extUrl = (p) => `chrome-extension://${extId}/${p}`;
    await until(() => context.pages().some((p) => p.url().includes('updated.html')), 4000);

    const open = async (route) => {
      const page = await context.newPage();
      await page.goto(route.startsWith('http') ? route : baseUrl + route, { waitUntil: 'domcontentloaded' });
      return page;
    };
    const openReady = async (route) => {
      const page = await open(route);
      await page.waitForSelector('#pena-highlighter-overlay-host', { state: 'attached', timeout: 8000 });
      await page.waitForTimeout(250);
      return page;
    };
    // Selects with a real mouse drag, then clicks a colour in the popup bar.
    const highlight = async (page, selector, phrase) => {
      await page.bringToFront();
      const at = await page.evaluate(({ selector, phrase }) => {
        const walker = document.createTreeWalker(document.querySelector(selector), NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          const i = node.textContent.indexOf(phrase);
          if (i < 0) continue;
          const range = document.createRange();
          range.setStart(node, i);
          range.setEnd(node, i + phrase.length);
          const lines = range.getClientRects();
          const first = lines[0];
          const last = lines[lines.length - 1];
          return { x1: first.left + 1, y1: first.top + first.height / 2, x2: last.right - 1, y2: last.top + last.height / 2 };
        }
        return null;
      }, { selector, phrase });
      assert.ok(at, `Fixture is missing "${phrase}"`);
      await page.mouse.move(at.x1, at.y1);
      await page.mouse.down();
      await page.mouse.move(at.x2, at.y2, { steps: 6 });
      await page.mouse.up();
      await page.locator('#pena-highlighter-overlay-host .pill-shell .swatch-btn[data-color="violet"]').click({ timeout: 5000 });
      await page.waitForFunction((p) => [...document.querySelectorAll('.exl-hl-highlight')].some((s) => s.textContent.includes(p)), phrase, { timeout: 5000 });
      await page.keyboard.press('Escape');
      await page.mouse.click(1100, 700);
      await page.waitForTimeout(350);
    };
    const shown = (page) => page.evaluate(() => [...document.querySelectorAll('.exl-hl-highlight')].map((s) => s.textContent).sort());
    const stored = (url) => sw.evaluate(async (u) => {
      const all = await chrome.storage.local.get(null);
      return Object.entries(all)
        .filter(([k]) => k.startsWith('exl_highlights_v') && k.endsWith(`_${u}`))
        .flatMap(([, v]) => Object.values(v).map((h) => h.text))
        .sort();
    }, url);
    const mirrored = (url) => sw.evaluate(async (u) => (await LocalDb.getHighlightsByUrl(u)).map((h) => h.text).sort(), url);
    const openPanel = async () => {
      const panel = await context.newPage();
      await panel.goto(extUrl('sidepanel.html?tab=highlights'));
      await panel.locator('#highlights-scope').selectOption('all');
      return panel;
    };
    const cardFor = (panel, text) => panel.locator('#highlights-list > *', { hasText: text }).filter({ has: panel.locator('.btn-hl-del') });
    // Fixtures share wording, so panel tests start with no saved highlights.
    const clearHighlights = () => sw.evaluate(async () => {
      const keys = Object.keys(await chrome.storage.local.get(null)).filter((k) => k.startsWith('exl_highlights_v'));
      await chrome.storage.local.remove(keys);
      for (const h of await LocalDb.getAllHighlights()) await LocalDb.deleteHighlight(h.id);
    });
    const setLocal = (items) => sw.evaluate((i) => chrome.storage.local.set(i), items);
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const ALPHA = 'unique sentence alpha';
    const BRAVO = 'unique sentence bravo';
    const CHARLIE = 'unique sentence charlie';

    // ---------- 1. Deleting one highlight ----------
    await test('Delete: removing one highlight on a disabled site keeps the others', async () => {
      await clearHighlights();
      const page = await openReady('/delete-one');
      const url = page.url();
      await highlight(page, '#a', ALPHA);
      await highlight(page, '#b', BRAVO);
      await highlight(page, '#c', CHARLIE);
      assert.deepEqual(await until(async () => { const s = await stored(url); return s.length === 3 && s; }), [ALPHA, BRAVO, CHARLIE]);

      await setLocal({ exl_hl_disabled_domains: ['127.0.0.1'] });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(900);
      const panel = await openPanel();
      await cardFor(panel, BRAVO).locator('.btn-hl-del').click();
      await until(async () => !(await stored(url)).includes(BRAVO));
      await page.waitForTimeout(700);

      const kept = [ALPHA, CHARLIE];
      const after = { storage: await stored(url), mirror: await mirrored(url) };
      await setLocal({ exl_hl_disabled_domains: [] });
      assert.deepEqual(after.storage, kept, 'Saved highlights');
      assert.deepEqual(after.mirror, kept, 'IndexedDB copy');
      assert.deepEqual(await until(async () => { const s = await shown(page); return same(s, kept) && s; }) || await shown(page), kept, 'Page after re-enabling');
      await panel.close();
      await page.close();
    });

    // ---------- 2. Two tabs ----------
    await test('Two tabs: both keep their highlights and stay in step', async () => {
      const tab1 = await openReady('/two-tabs');
      const tab2 = await openReady('/two-tabs');
      const url = tab1.url();
      await highlight(tab1, '#a', ALPHA);
      assert.deepEqual(await until(async () => { const s = await shown(tab2); return s.length && s; }) || [], [ALPHA], 'Second tab should show the first tab\'s highlight');
      await highlight(tab2, '#b', BRAVO);
      assert.deepEqual(await until(async () => { const s = await stored(url); return s.length === 2 && s; }) || await stored(url), [ALPHA, BRAVO], 'Saved highlights');
      assert.deepEqual(await until(async () => { const s = await shown(tab1); return s.length === 2 && s; }) || await shown(tab1), [ALPHA, BRAVO], 'First tab');
      assert.deepEqual(await mirrored(url), [ALPHA, BRAVO], 'IndexedDB copy');
      await tab1.close();
      await tab2.close();
    });

    await test('Two tabs: highlights saved at the same moment are all kept', async () => {
      const url = `${baseUrl}/same-moment`;
      const ids = Array.from({ length: 12 }, (_, i) => `hl_same_${String(i).padStart(2, '0')}`);
      const panel = await openPanel();
      await panel.evaluate(async ({ url, ids }) => {
        await Promise.all(ids.map((id) => chrome.runtime.sendMessage({
          type: 'APPLY_HIGHLIGHT_CHANGES',
          pageUrl: url,
          layerId: 'default',
          upserts: [{ id, text: id, pageUrl: url, layerId: 'default', colorId: 4, timestamp: 1, updatedAt: 1 }]
        })));
      }, { url, ids });
      assert.deepEqual(await stored(url), ids);
      assert.deepEqual(await mirrored(url), ids);
      await panel.close();
    });

    await test('Reader View: editing there keeps highlights added on the page', async () => {
      const page = await openReady('/reader-page');
      const url = page.url();
      await highlight(page, '#p-alpha', ALPHA);
      const version = await until(() => sw.evaluate(async (u) => (await LocalDb.getAllPageVersions()).find((v) => v.pageUrl === u)?.versionId, url), 8000);
      assert.ok(version, 'Expected a saved copy after the first highlight');
      const reader = await context.newPage();
      await reader.goto(extUrl(`reader.html?versionId=${encodeURIComponent(version)}`));
      await reader.waitForSelector('.exl-hl-highlight', { timeout: 8000 });

      await highlight(page, '#p-bravo', BRAVO);
      await until(async () => (await stored(url)).length === 2);
      await reader.bringToFront();
      await reader.locator('.exl-hl-highlight', { hasText: ALPHA }).first().click();
      await reader.locator('#pena-highlighter-overlay-host [data-color="emerald"]').first().click({ timeout: 5000 });
      await reader.waitForTimeout(700);
      assert.deepEqual(await stored(url), [ALPHA, BRAVO], 'Saved highlights');
      await reader.close();
      await page.close();
    });

    // ---------- 4. Undo ----------
    await test('Undo: the restored highlight returns to the page and stays', async () => {
      await clearHighlights();
      const page = await openReady('/undo');
      const url = page.url();
      await highlight(page, '#a', ALPHA);
      const panel = await openPanel();
      await cardFor(panel, ALPHA).locator('.btn-hl-del').click();
      assert.ok(await until(async () => (await shown(page)).length === 0), 'Delete should clear the page');
      await panel.getByRole('button', { name: 'Undo' }).click();
      assert.deepEqual(await until(async () => { const s = await shown(page); return s.length && s; }) || [], [ALPHA], 'Open page after Undo');
      await highlight(page, '#b', BRAVO);
      assert.deepEqual(await until(async () => { const s = await stored(url); return s.length === 2 && s; }) || await stored(url), [ALPHA, BRAVO], 'Saved after the next highlight');
      await panel.close();
      await page.close();
    });

    await test('Undo: keeps a highlight made between the delete and the undo', async () => {
      await clearHighlights();
      const page = await openReady('/undo-between');
      const url = page.url();
      await highlight(page, '#a', ALPHA);
      const panel = await openPanel();
      await cardFor(panel, ALPHA).locator('.btn-hl-del').click();
      await until(async () => (await stored(url)).length === 0);
      await highlight(page, '#b', BRAVO);
      await panel.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'Undo').click());
      assert.deepEqual(await until(async () => { const s = await stored(url); return s.length === 2 && s; }) || await stored(url), [ALPHA, BRAVO]);
      await panel.close();
      await page.close();
    });

    // ---------- 3. Recordings ----------
    const recordings = () => sw.evaluate(async () => {
      const all = await chrome.storage.local.get(null);
      const out = [];
      for (const [key, meta] of Object.entries(all)) {
        if (!key.startsWith('exl_recordings_')) continue;
        const row = meta.hasIdbBlob ? await LocalDb.getRecordingBlob(meta.id) : null;
        out.push({ key, sizeBytes: meta.sizeBytes, savedBytes: row?.blob?.size || 0 });
      }
      return out;
    });
    const clearRecordings = () => sw.evaluate(async () => {
      const keys = Object.keys(await chrome.storage.local.get(null)).filter((k) => k.startsWith('exl_recordings_'));
      await chrome.storage.local.remove(keys);
    });
    const setRecordingCap = (on) => sw.evaluate(async (enabled) => {
      const { exlibris = {} } = await chrome.storage.sync.get(['exlibris']);
      await chrome.storage.sync.set({ exlibris: { ...exlibris, features: { ...(exlibris.features || {}), recordingQuotaEnforced: enabled } } });
    }, on);
    // Opens the real offscreen recorder in a tab, fed by a noisy canvas instead of a captured tab.
    const openRecorder = async () => {
      const page = await context.newPage();
      await page.addInitScript(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 1280;
        canvas.height = 720;
        const g = canvas.getContext('2d');
        setInterval(() => {
          for (let i = 0; i < 400; i++) {
            g.fillStyle = `hsl(${Math.random() * 360} 90% 50%)`;
            g.fillRect(Math.random() * 1280, Math.random() * 720, 60, 60);
          }
        }, 33);
        navigator.mediaDevices.getUserMedia = async () => canvas.captureStream(30);
        window.__statuses = [];
        const send = chrome.runtime.sendMessage.bind(chrome.runtime);
        chrome.runtime.sendMessage = (m) => {
          window.__statuses.push({ type: m.type, status: m.status, reason: m.reason, maxBytes: m.maxBytes });
          return send(m);
        };
      });
      await page.goto(extUrl('offscreen.html'));
      return page;
    };

    await test('Recording: reaching the size cap saves the video', async () => {
      await clearRecordings();
      const recorder = await openRecorder();
      await sw.evaluate(() => chrome.runtime.sendMessage({
        type: 'OFFSCREEN_START_RECORDING', streamId: 'x', videoOnly: true, tabId: 1, url: 'http://cap.test/', maxDurationMs: 60000, maxSizeBytes: 1000000
      }));
      const saved = await until(async () => { const r = await recordings(); return r.length && r; }, 25000);
      const statuses = await recorder.evaluate(() => window.__statuses.map((s) => s.status).filter(Boolean));
      assert.ok(saved, `Nothing was saved; statuses: ${statuses.join(', ')}`);
      assert.ok(statuses.includes('stopping') && !statuses.includes('discarded'), `Statuses: ${statuses.join(', ')}`);
      assert.ok(saved[0].savedBytes > 500000 && saved[0].savedBytes === saved[0].sizeBytes, JSON.stringify(saved[0]));
      await recorder.close();
      return `${saved[0].savedBytes} bytes kept`;
    });

    await test('Recording: the popup checkbox turns the size cap off', async () => {
      await clearRecordings();
      const recorder = await openRecorder();
      await sw.evaluate(() => {
        chrome.tabCapture.getMediaStreamId = (_o, cb) => cb('fake-stream');
        chrome.offscreen.hasDocument = async () => true;
        chrome.offscreen.closeDocument = async () => {};
      });
      const page = await openReady('/cap-setting');
      const popup = await context.newPage();
      await popup.goto(extUrl('popup.html'));
      const capFor = async (enabled) => {
        await setRecordingCap(enabled);
        await recorder.evaluate(() => { window.__statuses.length = 0; });
        const started = await popup.evaluate(async (prefix) => {
          const tab = (await chrome.tabs.query({})).find((t) => t.url?.startsWith(prefix));
          return chrome.runtime.sendMessage({ type: 'START_TAB_RECORDING', tabId: tab.id, url: tab.url });
        }, page.url());
        assert.equal(started?.success, true, `Recording did not start: ${JSON.stringify(started)}`);
        const status = await recorder.evaluate(() => window.__statuses.find((s) => s.status === 'recording'));
        await recorder.waitForTimeout(900);
        const before = (await recordings()).length;
        await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'STOP_TAB_RECORDING' }));
        await until(async () => (await recordings()).length > before, 8000);
        return status.maxBytes;
      };
      const capped = await capFor(true);
      const uncapped = await capFor(false);
      await setRecordingCap(true);
      assert.equal(capped, 150 * 1024 * 1024, 'Cap when the checkbox is on');
      assert.equal(uncapped, Infinity, 'Cap when the checkbox is off');
      await popup.close();
      await recorder.close();
      await page.close();
    });

    // The page-side recorder is the fallback when direct tab capture is unavailable.
    const runPageRecorder = async (chunkMb, chunks) => {
      const page = await context.newPage();
      await page.goto(extUrl('offscreen.html'));
      await page.evaluate(async () => {
        const send = chrome.runtime.sendMessage.bind(chrome.runtime);
        chrome.runtime.sendMessage = async (m, ...rest) => (
          m.type === 'START_TAB_RECORDING' ? { success: false, fallbackAllowed: true } : send(m, ...rest)
        );
        for (const src of ['modules/settingsManager.js', 'modules/recordingManager.js']) {
          await new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = chrome.runtime.getURL(src);
            s.onload = resolve;
            s.onerror = reject;
            document.head.appendChild(s);
          });
        }
        await SettingsManager.load();
        const canvas = document.createElement('canvas');
        canvas.getContext('2d').fillRect(0, 0, 10, 10);
        navigator.mediaDevices.getDisplayMedia = async () => canvas.captureStream(5);
      });
      const statuses = await page.evaluate(async ({ chunkMb, chunks }) => {
        // Stands in for the encoder only, so a full-size recording does not take ten real minutes.
        window.MediaRecorder = class {
          static isTypeSupported() { return true; }
          constructor() { this.state = 'inactive'; this.mimeType = 'video/webm'; }
          start() {
            this.state = 'recording';
            let left = chunks;
            const tick = async () => {
              if (this.state !== 'recording') return;
              if (left-- <= 0) { window.__recorderIdle = true; return; }
              const data = new Blob([new Uint8Array(chunkMb * 1024 * 1024)]);
              // Let Chrome store each piece first; a real recorder never produces them this fast
              await data.arrayBuffer();
              this.ondataavailable({ data });
              setTimeout(tick, 5);
            };
            setTimeout(tick, 5);
          }
          requestData() {}
          stop() { this.state = 'inactive'; setTimeout(() => this.onstop(), 0); }
        };
        const seen = [];
        document.addEventListener('exlRecordingStatus', (e) => seen.push({ status: e.detail.status, reason: e.detail.reason }));
        await RecordingManager.startRecording();
        const deadline = Date.now() + 240000;
        const finished = () => seen.some((s) => ['saved', 'discarded', 'error'].includes(s.status));
        while (!finished() && Date.now() < deadline) {
          if (window.__recorderIdle) { window.__recorderIdle = false; RecordingManager.stopRecording(); }
          await new Promise((r) => setTimeout(r, 50));
        }
        return { seen, notice: document.body.innerText };
      }, { chunkMb, chunks });
      await page.close();
      return {
        statuses: statuses.seen,
        list: statuses.seen.map((s) => `${s.status}${s.reason ? `(${s.reason})` : ''}`).join(', '),
        notice: statuses.notice
      };
    };

    await test('Recording: the page-side recorder saves a full-size video at the cap', async () => {
      await clearRecordings();
      await setRecordingCap(true);
      const { statuses, list, notice } = await runPageRecorder(10, 20);
      const saved = await recordings();
      assert.ok(statuses.some((s) => s.status === 'stopping' && s.reason === 'size'), `Statuses: ${list}`);
      assert.ok(statuses.some((s) => s.status === 'saved'), `Statuses: ${list}`);
      assert.equal(saved.length, 1, 'Saved recordings');
      assert.ok(saved[0].savedBytes > 150 * 1024 * 1024 && saved[0].savedBytes === saved[0].sizeBytes, JSON.stringify(saved[0]));
      assert.match(notice, /150 ?MB limit/, 'The user should be told why it stopped');
      await clearRecordings();
      return `${Math.round(saved[0].savedBytes / 1048576)} MB kept`;
    });

    await test('Recording: with the cap off, a page-side video goes past 150 MB and is saved', async () => {
      await clearRecordings();
      await setRecordingCap(false);
      const { statuses, list } = await runPageRecorder(20, 10);
      const saved = await recordings();
      await setRecordingCap(true);
      await clearRecordings();
      assert.ok(statuses.some((s) => s.status === 'saved'), `Statuses: ${list}`);
      assert.equal(saved.length, 1, 'Saved recordings');
      assert.equal(saved[0].savedBytes, 200 * 1024 * 1024, JSON.stringify(saved[0]));
      return `${Math.round(saved[0].sizeBytes / 1048576)} MB video`;
    });

    // ---------- 5. Freeze ----------
    // A blocked page cannot run its timers, so the widest gap between ticks is the longest freeze.
    const longestFreeze = (page) => page.evaluate(() => Math.round(window.__widestGap));
    const watchFreezes = (page) => page.addInitScript(() => {
      window.__widestGap = 0;
      let last = performance.now();
      setInterval(() => {
        const now = performance.now();
        window.__widestGap = Math.max(window.__widestGap, now - last);
        last = now;
      }, 10);
    });

    await test('Freeze: a rewritten 200-word highlight does not block the page', async () => {
      longPassageState = 'original';
      const page = await openReady('/long-rewritten');
      await highlight(page, '#long', passage(200));
      longPassageState = 'rewritten';
      await watchFreezes(page);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#pena-highlighter-overlay-host', { state: 'attached', timeout: 60000 });
      await page.waitForTimeout(1500);
      const onLoad = await longestFreeze(page);
      await page.evaluate(() => {
        window.__widestGap = 0;
        const p = document.createElement('p');
        p.textContent = 'late content';
        document.body.appendChild(p);
      });
      await page.waitForTimeout(2500);
      const onChange = await longestFreeze(page);
      longPassageState = 'original';
      await page.close();
      assert.ok(onLoad < 700, `Longest freeze on load was ${onLoad} ms`);
      assert.ok(onChange < 400, `Longest freeze after a page update was ${onChange} ms`);
      return `load ${onLoad} ms, page update ${onChange} ms`;
    });

    await test('Freeze: a lightly edited 200-word highlight is still found and marked changed', async () => {
      longPassageState = 'original';
      const page = await openReady('/long-edited');
      await highlight(page, '#long', passage(200));
      longPassageState = 'edited';
      await page.reload({ waitUntil: 'domcontentloaded' });
      const text = await until(() => page.evaluate(() => [...document.querySelectorAll('.exl-hl-highlight')].map((s) => s.textContent).join('')), 20000);
      const status = await until(() => sw.evaluate(async (u) => {
        const all = await chrome.storage.local.get(null);
        const rec = Object.entries(all).filter(([k]) => k.startsWith('exl_highlights_v1_') && k.endsWith(u)).flatMap(([, v]) => Object.values(v))[0];
        return rec?.anchorStatus === 'changed' && rec.anchorStatus;
      }, page.url()));
      longPassageState = 'original';
      await page.close();
      assert.equal(text, lightEdit(passage(200)));
      assert.equal(status, 'changed');
    });

    // ---------- 6. Popup settings ----------
    const openFeatures = async () => {
      const popup = await context.newPage();
      await popup.goto(extUrl('popup.html'));
      // Filled in near the end of the popup's start-up, after its Save button is connected
      await popup.waitForSelector('#popupColorMeaningsGrid input', { state: 'attached' });
      await popup.locator('.tab[data-tab="features"]').click();
      return popup;
    };
    const savePreference = async (popup, id, checked) => {
      await popup.bringToFront();
      await popup.locator(`#${id}`).setChecked(checked);
      await popup.locator('#saveFeaturesBtn').click();
      // Check the stored value: the popup's "saved" message disappears after three seconds
      const readSaved = () => sw.evaluate(async (settingId) => {
        const { exlibris } = await chrome.storage.sync.get(['exlibris']);
        return {
          featureHighlighter: exlibris?.features?.highlighterEnabled,
          featureContextMenu: exlibris?.features?.contextMenu,
          shortcutsEnabled: exlibris?.shortcuts?.optedIn
        }[settingId];
      }, id);
      await until(async () => (await readSaved()) === checked, 15000);
      assert.equal(await readSaved(), checked, `Popup did not save ${id}`);
    };
    const hasPenaUi = (page) => page.evaluate(() => Boolean(
      document.getElementById('pena-highlighter-overlay-host') || document.getElementById('pena-floating-corner-host')
    ));

    await test('Settings: "Web Highlighter" off stays off on new pages, and on again without a reload', async () => {
      const popup = await openFeatures();
      await savePreference(popup, 'featureHighlighter', false);
      const page = await open('/setting-off');
      await page.waitForTimeout(1500);
      const uiWhenOff = await hasPenaUi(page);
      const reply = await popup.evaluate(async (url) => {
        const tab = (await chrome.tabs.query({})).find((t) => t.url === url);
        return chrome.tabs.sendMessage(tab.id, { action: 'getPerformanceTelemetry' }).catch((e) => ({ error: e.message }));
      }, page.url());
      await savePreference(popup, 'featureHighlighter', true);
      const uiWhenOn = await until(() => hasPenaUi(page));
      if (uiWhenOn) await highlight(page, '#a', ALPHA);
      const kept = await until(async () => { const s = await stored(page.url()); return s.length && s; });
      await popup.close();
      await page.close();
      assert.equal(uiWhenOff, false, 'Pena UI must not load while the setting is off');
      assert.equal(reply?.success, true, `Popup capture and record buttons need the page to answer: ${JSON.stringify(reply)}`);
      assert.equal(uiWhenOn, true, 'Turning it on should work without a reload');
      assert.deepEqual(kept, [ALPHA]);
    });

    await test('Settings: turning the highlighter off and on does not double page commands', async () => {
      const popup = await openFeatures();
      await savePreference(popup, 'shortcutsEnabled', true);
      const page = await openReady('/inputs-toggle');
      for (const on of [false, true, false, true]) {
        await savePreference(popup, 'featureHighlighter', on);
        await until(async () => (await hasPenaUi(page)) === on);
      }
      await page.waitForTimeout(400);
      await sw.evaluate(() => {
        self.__starts = 0;
        chrome.runtime.onMessage.addListener((m) => { if (m?.type === 'START_TAB_RECORDING') self.__starts++; });
      });
      await page.bringToFront();
      await page.locator('#ta').fill('hello');
      await page.locator('#ta').selectText();
      await page.keyboard.press('Control+Shift+T');
      await page.waitForTimeout(200);
      const toggledCase = await page.locator('#ta').inputValue();
      await popup.evaluate(async (url) => {
        const tab = (await chrome.tabs.query({})).find((t) => t.url === url);
        await chrome.tabs.sendMessage(tab.id, { action: 'toggleRecording' });
      }, page.url());
      await page.waitForTimeout(700);
      const starts = await sw.evaluate(() => self.__starts);
      await popup.close();
      await page.close();
      assert.equal(starts, 1, 'One record request should start one recording');
      assert.equal(toggledCase, 'HELLO', 'One key press should toggle the case once');
    });

    const pressBold = async (page) => {
      await page.bringToFront();
      await page.locator('#ta').fill('hello world');
      await page.locator('#ta').selectText();
      await page.waitForTimeout(100);
      await page.keyboard.press('Control+b');
      await page.waitForTimeout(200);
      return page.locator('#ta').inputValue();
    };
    const BOLD_HELLO = '𝗵𝗲𝗹𝗹𝗼 𝘄𝗼𝗿𝗹𝗱';

    await test('Settings: keyboard shortcuts are off by default and follow the popup checkbox', async () => {
      await sw.evaluate(() => chrome.storage.sync.remove('exlibris'));
      const reload = async (page) => {
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#pena-highlighter-overlay-host', { state: 'attached' });
        await page.waitForTimeout(300);
      };
      const popup = await openFeatures();
      const checkedByDefault = await popup.locator('#shortcutsEnabled').isChecked();
      const page = await openReady('/inputs');
      const byDefault = await pressBold(page);
      await savePreference(popup, 'shortcutsEnabled', true);
      await page.waitForTimeout(300);
      const liveOn = await pressBold(page);
      await reload(page);
      const loadedOn = await pressBold(page);
      await savePreference(popup, 'shortcutsEnabled', false);
      await page.waitForTimeout(300);
      const liveOff = await pressBold(page);
      await reload(page);
      const loadedOff = await pressBold(page);
      await popup.close();
      await page.close();
      assert.equal(checkedByDefault, false, 'Popup default');
      assert.equal(byDefault, 'hello world', 'Off by default on pages');
      assert.equal(liveOn, BOLD_HELLO, 'On, page already open');
      assert.equal(loadedOn, BOLD_HELLO, 'On, page loaded afterwards');
      assert.equal(liveOff, 'hello world', 'Off again, page already open');
      assert.equal(loadedOff, 'hello world', 'Off again, page loaded afterwards');
    });

    await test('Settings: a shortcut setting saved by an older version is reset, and a new choice sticks', async () => {
      // Older popups showed shortcuts as on, so saving any preference stored "on" without the user choosing it
      const oldSettings = {
        features: { highlighterEnabled: true, contextMenu: true, storageQuotaEnforced: true, recordingQuotaEnforced: false },
        shortcuts: { enabled: true, bold: true, italic: true, code: true, closeModal: true }
      };
      const storeOldSettings = () => sw.evaluate((exlibris) => chrome.storage.sync.set({ exlibris }), oldSettings);
      await storeOldSettings();
      const popup = await openFeatures();
      const checkedAfterUpdate = await popup.locator('#shortcutsEnabled').isChecked();
      const capAfterUpdate = await popup.locator('#recordingQuotaEnforced').isChecked();
      const page = await openReady('/inputs-old');
      const afterUpdate = await pressBold(page);

      // Saving something else must not turn the old value into a choice
      await savePreference(popup, 'featureContextMenu', false);
      await page.waitForTimeout(300);
      const afterOtherSave = await pressBold(page);

      await savePreference(popup, 'shortcutsEnabled', true);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#pena-highlighter-overlay-host', { state: 'attached' });
      await page.waitForTimeout(300);
      const afterChoosing = await pressBold(page);

      // Restoring an old backup, or syncing from a computer that has not updated, brings the old value back
      await storeOldSettings();
      await page.waitForTimeout(300);
      const afterOldBackup = await pressBold(page);
      await sw.evaluate(() => chrome.storage.sync.remove('exlibris'));
      await popup.close();
      await page.close();
      assert.equal(checkedAfterUpdate, false, 'Popup after updating');
      assert.equal(capAfterUpdate, false, 'Other saved preferences are kept');
      assert.equal(afterUpdate, 'hello world', 'Page after updating');
      assert.equal(afterOtherSave, 'hello world', 'After saving a different preference');
      assert.equal(afterChoosing, BOLD_HELLO, 'After the user turns shortcuts on');
      assert.equal(afterOldBackup, 'hello world', 'After an old backup is restored');
    });

    await test('Settings: editing a sticky note does not turn shortcuts back on', async () => {
      const popup = await openFeatures();
      await savePreference(popup, 'shortcutsEnabled', true);
      const page = await openReady('/inputs-note');
      await popup.evaluate(async (url) => {
        const tab = (await chrome.tabs.query({})).find((t) => t.url === url);
        await chrome.tabs.sendMessage(tab.id, { action: 'createStickyFromHighlightNote', highlight: { id: 'hl_note', text: 'quoted text', note: 'a note' } });
      }, page.url());
      const editor = page.locator('.exl-hl-note-editor').first();
      const editNote = async () => {
        await page.bringToFront();
        await editor.click();
        assert.equal(await editor.evaluate((el) => document.activeElement === el), true, 'Fixture must put the cursor in the note');
        await page.locator('#ta').click();
        await page.waitForTimeout(100);
      };
      await editNote();
      const stillOn = await pressBold(page);
      await savePreference(popup, 'shortcutsEnabled', false);
      await page.waitForTimeout(300);
      await editNote();
      const stillOff = await pressBold(page);
      await popup.close();
      await page.close();
      assert.equal(stillOn, BOLD_HELLO, 'Shortcuts resume after editing a note when they are on');
      assert.equal(stillOff, 'hello world', 'Shortcuts stay off after editing a note when they are off');
    });

    await test('Settings: shortcuts and the right-click formatter still work with the highlighter off', async () => {
      const popup = await openFeatures();
      await savePreference(popup, 'shortcutsEnabled', true);
      await savePreference(popup, 'featureHighlighter', false);
      const page = await open('/inputs-only');
      await page.waitForTimeout(1200);
      const viaShortcut = await pressBold(page);
      await page.locator('#ta').fill('hello world');
      await page.locator('#ta').selectText();
      await page.locator('#ta').dispatchEvent('contextmenu', { bubbles: true, button: 2 });
      await sw.evaluate(async (url) => {
        const tab = (await chrome.tabs.query({})).find((t) => t.url === url);
        await chrome.tabs.sendMessage(tab.id, { action: 'contextMenuClick', info: { menuItemId: 'exlibris-style-bold', selectionText: 'hello world', editable: true } }).catch(() => {});
      }, page.url());
      await page.waitForTimeout(300);
      const viaMenu = await page.locator('#ta').inputValue();
      // Settings that arrive while the highlighter is off must not bring its interface back
      await setLocal({ exl_hl_disabled_domains: ['127.0.0.1'] });
      await setLocal({ exl_hl_disabled_domains: [] });
      await sw.evaluate(async () => {
        const { floatingCornerConfig } = await chrome.storage.sync.get(null);
        const config = await PenaV2.getFloatingConfig();
        await PenaV2.saveFloatingConfig({ ...config, ...(floatingCornerConfig || {}), corner: 'top-left' });
      });
      await page.waitForTimeout(600);
      const uiShown = await hasPenaUi(page);
      await savePreference(popup, 'featureHighlighter', true);
      await popup.close();
      await page.close();
      assert.equal(viaShortcut, BOLD_HELLO, 'Keyboard shortcut');
      assert.equal(viaMenu, BOLD_HELLO, 'Right-click formatter');
      assert.equal(uiShown, false, 'Highlighter interface must stay off');
    });

    await test('Settings: the right-click formatter menu follows the popup checkbox', async () => {
      const menuExists = () => sw.evaluate(() => new Promise((resolve) => {
        chrome.contextMenus.update('exlibris-text-format', {}, () => resolve(!chrome.runtime.lastError));
      }));
      const popup = await openFeatures();
      assert.equal(await until(menuExists), true, 'Menu exists by default');
      await savePreference(popup, 'featureContextMenu', false);
      assert.equal(await until(async () => !(await menuExists())), true, 'Menu should go when switched off');
      await savePreference(popup, 'featureContextMenu', true);
      assert.equal(await until(menuExists), true, 'Menu should return when switched on');
      await popup.close();
    });

    // ---------- 7. Popup bar: copy and sticky note buttons ----------
    // Selects text on a page and leaves the popup bar open.
    const selectText = async (page, selector) => {
      await page.bringToFront();
      await page.locator(selector).first().evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await page.waitForTimeout(200);
      const box = await page.locator(selector).first().boundingBox();
      await page.mouse.move(box.x + 2, box.y + 10);
      await page.mouse.down();
      await page.mouse.move(box.x + 150, box.y + 10, { steps: 6 });
      await page.mouse.up();
      await page.locator('#pena-highlighter-overlay-host [data-action="copy"], #pena-highlighter-overlay-host .stamp-row').first().waitFor({ state: 'visible', timeout: 5000 });
    };
    const bar = (page, selector) => page.locator(`#pena-highlighter-overlay-host ${selector}`);
    const copyLabel = async (page) => {
      const copy = bar(page, '[data-action="copy"]');
      const [title, name] = [await copy.getAttribute('title'), await copy.getAttribute('aria-label')];
      assert.equal(name, title, 'Screen readers should hear the tooltip wording');
      return title;
    };
    const addNote = async (page, text) => {
      await bar(page, '[data-action="toggle-note"]').first().click();
      await bar(page, '.note-ta').fill(text);
      await bar(page, '[data-action="save-note"]').click();
      await page.waitForTimeout(350);
    };
    const LONG_NOTE = 'A long note that keeps going well past the width of the popup bar, so the button beside it has to stay in view';

    await test('Popup bar: copy says what it copies, and the sticky button sits with the note in words', async () => {
      await clearHighlights();
      const page = await openReady('/bar-pill');
      await selectText(page, '#a');
      const beforeHighlight = await copyLabel(page);
      await bar(page, '[data-color="amber"]').click();
      await page.waitForTimeout(250);
      const afterHighlight = await copyLabel(page);
      const widthBefore = (await bar(page, '.pill-row').boundingBox()).width;
      await addNote(page, LONG_NOTE);
      const besideCopy = await bar(page, '.pill-row [data-action="to-sticky"]').count();
      const sticky = bar(page, '.pill-note-preview [data-action="to-sticky"]');
      const stickyText = (await sticky.innerText()).trim();
      const row = await bar(page, '.pill-note-preview').boundingBox();
      const button = await sticky.boundingBox();
      const widthAfter = (await bar(page, '.pill-row').boundingBox()).width;
      await sticky.click({ timeout: 3000 });
      await page.locator('.exl-hl-note-editor').first().waitFor({ state: 'visible', timeout: 5000 });
      const noteText = await page.locator('.exl-hl-note-editor').first().innerText();
      await page.close();
      assert.equal(beforeHighlight, 'Copy selected text', 'Before highlighting');
      assert.equal(afterHighlight, 'Copy highlighted text', 'After highlighting');
      assert.equal(besideCopy, 0, 'No sticky button beside Copy');
      assert.equal(stickyText, 'Make sticky note', 'Sticky button wording');
      assert.ok(button.x >= row.x && button.x + button.width <= row.x + row.width + 0.5, 'A long note must not push the sticky button out of view');
      assert.ok(Math.abs(widthAfter - widthBefore) < 1, `A long note must not widen the bar (${widthBefore} to ${widthAfter})`);
      assert.equal(noteText.trim(), LONG_NOTE, 'The sticky note holds the whole note');
    });

    for (const [style, where] of [['radial', '.radial-dock'], ['rail', '.rail-note-card'], ['stamp', '.stamp-row']]) {
      await test(`Popup bar: in the ${style} style no sticky button is a bare icon, and it still works`, async () => {
        await clearHighlights();
        await sw.evaluate((s) => chrome.storage.sync.set({ highlighterStyle: s }), style);
        try {
          const page = await openReady(`/bar-${style}`);
          await selectText(page, '#a');
          if (style !== 'stamp') {
            assert.equal(await copyLabel(page), 'Copy selected text');
            await bar(page, '[data-color="amber"]').click();
            await page.waitForTimeout(250);
            assert.equal(await copyLabel(page), 'Copy highlighted text');
          }
          await addNote(page, 'A short note');
          const wording = await bar(page, '[data-action="to-sticky"]').evaluateAll((els) => els.map((el) => el.textContent.trim()));
          assert.ok(wording.length > 0 && wording.every((t) => /sticky/i.test(t)), `Every sticky button needs words, got ${JSON.stringify(wording)}`);
          if (style === 'rail') await bar(page, '[data-action="toggle-note"]').first().click();
          await bar(page, `${where} [data-action="to-sticky"]`).first().click({ timeout: 3000 });
          await page.locator('.exl-hl-note-editor').first().waitFor({ state: 'visible', timeout: 5000 });
          await page.close();
        } finally {
          await sw.evaluate(() => chrome.storage.sync.set({ highlighterStyle: 'pill' }));
        }
      });
    }

    await test('Popup bar: every button stays inside the bar while editing a note', async () => {
      await clearHighlights();
      const page = await openReady('/bar-editing');
      await selectText(page, '#a');
      await bar(page, '[data-color="amber"]').click();
      await bar(page, '[data-action="delete"]').waitFor({ state: 'visible', timeout: 5000 });
      await addNote(page, LONG_NOTE);
      await bar(page, '.pill-row [data-action="toggle-note"]').click();
      await bar(page, '.note-ta').waitFor({ state: 'visible', timeout: 5000 });
      await page.waitForTimeout(400);
      const shell = await bar(page, '.pill-shell').boundingBox();
      const buttons = await bar(page, '.pill-row .icon-btn').all();
      const outside = [];
      for (const button of buttons) {
        const box = await button.boundingBox();
        if (box.x < shell.x || box.x + box.width > shell.x + shell.width) outside.push(await button.getAttribute('data-action'));
      }
      await page.close();
      assert.equal(buttons.length, 5, 'Censor, note, copy, flip and delete');
      assert.deepEqual(outside, [], 'Buttons outside the bar');
    });

    await test('Popup bar: stays open while a slow save finishes', async () => {
      await clearHighlights();
      await sw.evaluate(() => {
        self.realApplyHighlightChanges = self.applyHighlightChanges;
        self.applyHighlightChanges = async (change) => {
          await new Promise((resolve) => setTimeout(resolve, 900));
          return self.realApplyHighlightChanges(change);
        };
      });
      try {
        const page = await openReady('/slow-save');
        await selectText(page, '#a');
        await bar(page, '[data-color="amber"]').click();
        await page.waitForTimeout(500);
        const openAfterColor = await bar(page, '[data-action="copy"]').count();
        await page.waitForTimeout(900);
        const labelAfterColor = openAfterColor ? await copyLabel(page) : 'bar closed';
        await page.keyboard.press('Escape');
        await page.mouse.click(1100, 700);

        await selectText(page, '#b');
        await bar(page, '[data-action="toggle-note"]').click();
        await page.waitForTimeout(1500);
        const noteEditor = await bar(page, '.note-ta').count();
        await page.close();
        assert.equal(labelAfterColor, 'Copy highlighted text', 'After picking a colour');
        assert.equal(noteEditor, 1, 'After choosing to add a note');
      } finally {
        await sw.evaluate(() => { self.applyHighlightChanges = self.realApplyHighlightChanges; });
      }
    });

    await test('Popup bar: the copied message only shows when the text was copied', async () => {
      // The welcome page runs the same bar in its own scripts, so the browser's clipboard can be replaced here.
      const page = await context.newPage();
      await page.goto(extUrl('updated.html'));
      await page.waitForSelector('#pena-highlighter-overlay-host', { state: 'attached' });
      const tryCopy = async (clipboard, fallback) => {
        await page.evaluate(({ clipboard, fallback }) => {
          window.__copied = [];
          Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText: async (t) => { if (!clipboard) throw new Error('blocked'); window.__copied.push(t); } }
          });
          document.execCommand = (cmd) => {
            if (cmd === 'copy' && fallback) window.__copied.push(document.activeElement.value);
            return cmd === 'copy' && fallback;
          };
        }, { clipboard, fallback });
        await page.keyboard.press('Escape');
        await page.evaluate(() => window.getSelection().removeAllRanges());
        await selectText(page, '#try-article p');
        const selected = await page.evaluate(() => window.getSelection().toString().trim());
        await bar(page, '[data-action="copy"]').click();
        await page.waitForTimeout(250);
        return {
          selected,
          copied: await page.evaluate(() => window.__copied),
          tick: await bar(page, '[data-action="copy"].is-success').count(),
          message: await page.evaluate(() => [...document.querySelectorAll('.is-visible')].map((el) => el.textContent.trim()).filter((t) => /cop(y|ied)/i.test(t) && t.length < 90).join('|'))
        };
      };
      const normal = await tryCopy(true, false);
      const viaFallback = await tryCopy(false, true);
      const blocked = await tryCopy(false, false);
      await page.close();
      assert.ok(normal.selected.length > 5, 'Fixture must select some text');
      assert.deepEqual([normal.copied, normal.tick, normal.message], [[normal.selected], 1, 'Selected text copied'], 'Copy works');
      assert.deepEqual([viaFallback.copied, viaFallback.tick, viaFallback.message], [[viaFallback.selected], 1, 'Selected text copied'], 'Second way of copying works');
      assert.deepEqual([blocked.copied, blocked.tick], [[], 0], 'Copy blocked');
      assert.match(blocked.message, /^Couldn't copy/, 'Copy blocked');
    });

    await test('Popup bar: every sentence in the welcome page demo is on the page', async () => {
      const phrases = [...fs.readFileSync(path.join(ROOT_DIR, 'pages/studio.js'), 'utf8').match(/DEMO_PHRASES = \[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
      assert.equal(phrases.length, 3, 'Fixture must find the demo sentences');
      for (const file of ['updated.html', 'playground.html']) {
        const page = await context.newPage();
        await page.goto(extUrl(file));
        const text = await page.locator('#try-article').evaluate((el) => el.textContent);
        await page.close();
        assert.deepEqual(phrases.filter((p) => !text.includes(p)), [], `Missing from ${file}`);
      }
    });

    await test('Popup bar: the Side Panel copy button says it adds the note and link', async () => {
      await clearHighlights();
      const url = `${baseUrl}/panel-copy`;
      await setLocal({ [`exl_highlights_v2_default_${url}`]: {
        hl_plain: { id: 'hl_plain', text: 'plain passage', pageUrl: url, url, layerId: 'default', colorId: 4, timestamp: 1, updatedAt: 1 },
        hl_noted: { id: 'hl_noted', text: 'noted passage', note: 'a note', pageUrl: url, url, layerId: 'default', colorId: 4, timestamp: 2, updatedAt: 2 }
      } });
      const panel = await openPanel();
      const label = async (text) => {
        const button = cardFor(panel, text).locator('.btn-hl-copy');
        assert.equal(await button.getAttribute('aria-label'), await button.getAttribute('title'));
        return button.getAttribute('title');
      };
      const labels = [await label('plain passage'), await label('noted passage')];
      await panel.close();
      await clearHighlights();
      assert.deepEqual(labels, ['Copy with link', 'Copy with note and link']);
    });
  } finally {
    await Promise.race([context.close().catch(() => {}), new Promise((r) => setTimeout(r, 8000))]);
    server.closeAllConnections?.();
    server.close();
    try { fs.rmSync(USER_DATA_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (_) {}
  }

  const failed = results.filter((ok) => !ok).length;
  console.log(`\nSummary: ${results.length - failed}/${results.length} passed.`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
