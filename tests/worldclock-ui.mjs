/**
 * World Clock behaviour on the popup's Clock tab and worldclock.html.
 * Called by validate-extension.mjs with its browser context, extension id and service worker.
 */
import assert from 'node:assert/strict';
import { computeWorldClockLogic, assertWorldClockLogic } from './worldclock-logic.mjs';

const KEY = 'pena_worldclock';
const CAPABILITIES = 'exl_capability_collections_v1';
const NOW = '2026-12-28T04:00:00Z'; // Mon 28 Dec, 12:00 in Kuala Lumpur
const CITIES = ['Asia/Kuala_Lumpur', 'America/New_York', 'Europe/London', 'Asia/Kolkata'];
const EIGHT = [...CITIES, 'Asia/Tokyo', 'Asia/Kathmandu', 'Australia/Sydney', 'America/Los_Angeles'];
const FORMATS = ['list', 'line', 'iso', 'strict_date_time', 'basic_date_time', 'basic_date_time_no_millis'];

async function openClock({ context, extId, sw }, path, saved = {}) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewportSize({ width: 760, height: 600 });
  await page.clock.setFixedTime(NOW);
  // Records what is copied instead of replacing the real clipboard of whoever runs the tests.
  await page.addInitScript(() => {
    window.__copied = [];
    navigator.clipboard.writeText = async (text) => {
      if (window.__blockCopy) throw new Error('blocked');
      window.__copied.push(text);
    };
  });
  await sw.evaluate(([key, value]) => chrome.storage.local.set({ [key]: value }), [
    KEY, { zones: CITIES, homeZone: CITIES[0], copyFormat: 'simple', use24Hour: true, ...saved }
  ]);
  await page.goto(`chrome-extension://${extId}/${path}`);
  await page.waitForFunction((home) => document.querySelector('.wc-city-card')?.dataset.tz === home, (saved.zones || CITIES)[0]);
  return { page, errors };
}

const view = (page, name) => page.locator('.wc-subtab-btn', { hasText: name }).click();
const preview = (page) => page.locator('.wc-copy-text').evaluate((el) => el.textContent);
const rowTimes = (page, tz) => page.locator(`[data-meeting-tz="${tz}"] .wc-range-time`).innerText();
const order = (page) => page.locator('.wc-city-card').evaluateAll((els) => els.map((e) => e.dataset.tz));
const shownTexts = (page) => page.evaluate(() => {
  const root = document.querySelector('.wc-embed-root');
  const attrs = [...root.querySelectorAll('*')].flatMap((el) =>
    ['title', 'aria-label', 'placeholder'].map((name) => el.getAttribute(name)).filter(Boolean));
  return [root.textContent, ...attrs, document.querySelector('.wc-header')?.textContent || ''].join('\n');
});

async function checkLogic(env) {
  const { page } = await openClock(env, 'worldclock.html');
  const core = await page.evaluateHandle(() => import('/preact-modules/lib/schedule-core.js'));
  assertWorldClockLogic(await page.evaluate(computeWorldClockLogic, core), assert);
  await page.close();
}

async function checkCopy(env) {
  const { page, errors } = await openClock(env, 'popup.html?tab=clock');
  await page.evaluate((key) => chrome.storage.local.remove(key), CAPABILITIES);
  const select = page.locator('#wc-copy-format');
  const copyButton = page.locator('.wc-copy-btn');
  assert.equal(await select.inputValue(), 'list', 'The old "simple" format should become the list');

  for (const [name, button] of [['Convert', 'Copy times'], ['Plan a meeting', 'Copy invite']]) {
    await view(page, name);
    assert.equal((await copyButton.innerText()).trim(), button);
    for (const format of FORMATS) {
      await select.selectOption(format);
      await page.waitForFunction((f) => document.querySelector('#wc-copy-format').value === f, format);
      await copyButton.click();
      await page.locator('.wc-copy-btn', { hasText: 'copied' }).waitFor();
      const copied = await page.evaluate(() => window.__copied.pop());
      assert.equal(copied, await preview(page), `${name}, ${format}: the preview must be exactly what is copied`);
      for (const city of ['Kuala Lumpur', 'New York', 'London']) assert.ok(copied.includes(city), `${format} must name ${city}`);
    }
  }

  await select.selectOption('list');
  assert.equal(await preview(page), [
    'Meeting, 1 hour',
    'Kuala Lumpur: Mon 28 Dec, 09:00 – 10:00 (UTC+8)',
    'New York: Sun 27 Dec, 20:00 – 21:00 (EST, UTC-5)',
    'London: Mon 28 Dec, 01:00 – 02:00 (GMT, UTC+0)',
    'Mumbai: Mon 28 Dec, 06:30 – 07:30 (UTC+5:30)'
  ].join('\n'), 'Every invite line needs its own date, time and offset');

  // Changing the meeting makes "Invite copied" untrue, so the button must go back.
  await copyButton.click();
  await page.locator('.wc-copy-btn', { hasText: 'Invite copied' }).waitFor();
  await page.locator('.wc-meeting-block').press('ArrowRight');
  await page.locator('.wc-copy-btn', { hasText: 'Copy invite' }).waitFor({ timeout: 1000 });

  const capabilities = await page.evaluate(async (key) => (await chrome.storage.local.get(key))[key], CAPABILITIES);
  assert.ok(capabilities?.['schedule-copied'], 'Copying an invite should fill the Timezone Planner collection');

  await page.evaluate(() => { window.__blockCopy = true; });
  await copyButton.click();
  await page.locator('.wc-copy-error', { hasText: 'copy it with your keyboard' }).waitFor();
  assert.equal(await page.evaluate(() => getSelection().toString().replace(/\r/g, '')), await preview(page), 'A blocked copy should select the text');
  assert.deepEqual(errors, []);
  await page.close();
}

async function checkMeeting(env) {
  const { page, errors } = await openClock(env, 'popup.html?tab=clock');
  await view(page, 'Plan a meeting');
  const block = page.locator('.wc-meeting-block');
  const home = CITIES[0];
  const expectTimes = async (text, why) => assert.equal((await rowTimes(page, home)).replace(/\s+/g, ''), text, why);

  await expectTimes('09:00–10:00', 'A meeting starts at 09:00 at home');
  await block.press('ArrowRight');
  await expectTimes('09:10–10:10', 'Arrow keys move the meeting');
  await block.press('Shift+ArrowRight');
  await expectTimes('09:10–10:20', 'Shift and arrow keys change its length');

  const box = await block.boundingBox();
  const layer = await page.locator('.wc-meeting-layer').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + layer.width / 24 * 4, box.y + 60, { steps: 6 });
  await page.mouse.up();
  await expectTimes('13:10–14:20', 'Dragging the block four hours along moves the meeting four hours');

  // An end time before the start means the next day.
  await page.locator(`[data-meeting-tz="${home}"] .wc-time-btn`).nth(0).click();
  await page.locator('.wc-time-input').fill('23:00');
  await page.keyboard.press('Enter');
  await page.locator(`[data-meeting-tz="${home}"] .wc-time-btn`).nth(1).click();
  await page.locator('.wc-time-input').fill('00:30');
  await page.keyboard.press('Enter');
  await expectTimes('23:00–00:30');
  const homeRow = page.locator(`[data-meeting-tz="${home}"]`);
  assert.equal((await homeRow.locator('.wc-range-date').innerText()).trim(), 'Mon 28 Dec, ends Tue');
  assert.match(await preview(page), /^Meeting, 1 hour 30 minutes\nKuala Lumpur: Mon 28 Dec, 23:00 – 00:30 Tue \(UTC\+8\)/);

  // The best times are real buttons, and choosing one moves the meeting there.
  const best = page.locator('.wc-best-btn').first();
  const bestStart = (await best.innerText()).trim().slice(0, 5);
  await best.click();
  assert.equal(await best.getAttribute('aria-pressed'), 'true');
  assert.ok((await rowTimes(page, home)).startsWith(bestStart), `Expected the meeting to start at ${bestStart}`);

  // The date button opens the browser's picker, and a new date moves every row.
  await page.evaluate(() => { HTMLInputElement.prototype.showPicker = function () { window.__picker = this.type; }; });
  await page.locator('.wc-lead .wc-date-btn').click();
  assert.equal(await page.evaluate(() => window.__picker), 'date', 'The date button should open the date picker');
  await page.locator('.wc-lead .wc-date-native').fill('2027-01-04');
  await page.locator('.wc-lead .wc-date-btn', { hasText: 'Mon 4 Jan 2027' }).waitFor();
  assert.match(await preview(page), /Kuala Lumpur: Mon 4 Jan 2027,/);
  assert.deepEqual(errors, []);
  await page.close();
}

async function checkRows(env) {
  const { page, errors } = await openClock(env, 'popup.html?tab=clock');
  const [home, second, third] = CITIES;
  await page.locator(`[data-tz="${home}"] .wc-drag-handle`).press('ArrowDown');
  assert.deepEqual((await order(page)).slice(0, 3), [second, home, third], 'The arrow keys should move a row');
  await page.waitForFunction((tz) => document.activeElement?.closest('[data-tz]')?.dataset.tz === tz, home, { timeout: 2000 });
  await page.keyboard.press('ArrowDown');
  assert.deepEqual((await order(page)).slice(0, 3), [second, third, home], 'Focus should stay on the moved row');
  assert.equal(await page.getByText('Swap').count(), 0);

  await page.locator('.wc-search-input').fill('paris');
  await page.locator('[data-add-tz="Europe/Paris"]').waitFor();
  await page.keyboard.press('Enter');
  await page.locator('[data-tz="Europe/Paris"]').waitFor();
  const saved = await page.evaluate(async (key) => (await chrome.storage.local.get(key))[key], KEY);
  assert.deepEqual(saved.zones, await order(page), 'The new order and city should be saved');
  assert.equal(saved.homeZone, home, 'Reordering must not change the home city');
  assert.equal(saved.copyFormat, 'list');

  const kolkata = page.locator('[data-tz="Asia/Kolkata"]');
  assert.match(await kolkata.innerText(), /2h 30m behind, UTC\+5:30/);
  assert.match(await page.locator('[data-tz="America/New_York"]').innerText(), /Sun 27 Dec, day before/);
  assert.deepEqual(errors, []);
  await page.close();
}

async function checkFullPageTimeHolds(env) {
  const { page, errors } = await openClock(env, 'worldclock.html');
  const homeTime = page.locator(`[data-tz="${CITIES[0]}"] .time-display`);
  assert.equal((await homeTime.innerText()).trim(), '12:00');
  assert.equal(await page.locator('.wc-timebar .wc-answer').innerText(), 'Right now');
  await homeTime.click();
  await page.locator('.wc-time-input').fill('03:15');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(3000);
  assert.equal((await homeTime.innerText()).trim(), '03:15', 'A time set by hand must not snap back to now');
  assert.equal(await page.locator('.wc-timebar .wc-answer').innerText(), 'At 03:15 at home');
  await page.getByRole('button', { name: 'Back to now' }).click();
  assert.equal((await homeTime.innerText()).trim(), '12:00');
  assert.equal(await page.getByText('Loading World Clock').count(), 0);
  assert.deepEqual(errors, []);
  await page.close();
}

async function checkLook(env) {
  for (const path of ['popup.html?tab=clock', 'worldclock.html']) {
    for (const use24Hour of [true, false]) {
      const { page, errors } = await openClock(env, path, { zones: EIGHT, use24Hour });
      const views = await page.locator('.wc-subtab-btn').allInnerTexts();
      assert.equal(views.length, path.startsWith('popup') ? 3 : 2);
      for (const name of views) {
        await view(page, name.trim());
        const where = `${path}, ${name.trim()}, ${use24Hour ? '24h' : '12h'}`;
        const emoji = (await shownTexts(page)).match(/\p{Extended_Pictographic}/gu);
        assert.equal(emoji, null, `${where}: emoji found: ${emoji}`);
        const small = await page.evaluate(() => [...document.querySelectorAll('.wc-embed-root *')]
          .filter((el) => !el.closest('svg') && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
          .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 11)
          .map((el) => el.textContent.trim()));
        assert.deepEqual(small, [], `${where}: text smaller than 11px`);
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
  }
}

// The recap and backup banners sit above the tabs and take height away from the clock.
async function checkPopupFits(env) {
  for (const zones of [CITIES, EIGHT]) {
    const { page, errors } = await openClock(env, 'popup.html?tab=clock', { zones });
    for (const banners of [[], ['#popup-recap-banner'], ['#popup-recap-banner', '#popup-backup-reminder']]) {
      await page.evaluate((shown) => document.querySelectorAll('.popup-banner').forEach((el) => {
        el.classList.toggle('hidden', !shown.includes(`#${el.id}`));
      }), banners);
      for (const name of ['Convert', 'Plan a meeting', 'Map']) {
        await view(page, name);
        const where = `${name}, ${zones.length} cities, ${banners.length} banners`;
        const size = await page.evaluate(() => {
          const list = document.querySelector('.wc-city-list, .wc-meeting-list');
          return {
            height: document.body.scrollHeight,
            width: document.documentElement.scrollWidth,
            listHidden: list ? list.scrollHeight - list.clientHeight : 0
          };
        });
        assert.ok(size.height <= 600 && size.width <= 760, `${where}: the popup must not scroll, got ${JSON.stringify(size)}`);
        if (zones.length === 4 && banners.length < 2) assert.equal(size.listHidden, 0, `${where}: all rows should be visible`);
      }
    }
    if (zones === EIGHT) {
      await view(page, 'Convert');
      await page.locator('.wc-search-input').fill('nairobi');
      await page.locator('[data-add-tz="Africa/Nairobi"]').waitFor();
      await page.keyboard.press('Enter');
      const row = page.locator('[data-tz="Africa/Nairobi"]');
      await row.waitFor();
      await page.waitForFunction(() => {
        const [a, b] = ['[data-tz="Africa/Nairobi"]', '.wc-city-list'].map((s) => document.querySelector(s).getBoundingClientRect());
        return a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
      }, null, { timeout: 2000 });
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
}

export const WORLD_CLOCK_CHECKS = [
  ['34A. World Clock time, availability and copy rules', checkLogic],
  ['34B. World Clock preview equals the copied text in every format, with dates on every line', checkCopy],
  ['34C. World Clock meeting: keys, drag, crossing midnight, best times, date picker', checkMeeting],
  ['34D. World Clock rows: keyboard reorder, search and add, saved order, half-hour offsets', checkRows],
  ['34E. World Clock full page keeps a time set by hand', checkFullPageTimeHolds],
  ['34F. World Clock has no emoji or tiny text', checkLook],
  ['34G. World Clock fits the popup with 4 and 8 cities, with or without banners, and shows a newly added city', checkPopupFits]
];
