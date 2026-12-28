/**
 * World Clock time, availability and copy rules. Pure functions, no UI.
 * Instants are epoch milliseconds. "Home day" is the calendar day in the home city, which every row shares as its axis.
 */
import {
  DEFAULT_AWAKE_START,
  DEFAULT_BUSINESS_START,
  DEFAULT_BUSINESS_END,
  formatInTimeZone,
  getTimezoneAbbreviation
} from './timezone-utils.js';

export const MINUTE = 60000;
export const HOUR = 60 * MINUTE;
const STEP = 15 * MINUTE;
const DAY = 24 * HOUR;
const DUSK_HOUR = 23;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const RANK = { asleep: 0, awake: 1, working: 2 };
const pad = (n) => String(n).padStart(2, '0');

// ---------- Local time ----------

const formatters = new Map();

function formatterFor(tz) {
  let fmt = formatters.get(tz);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23',
      year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric'
    });
    formatters.set(tz, fmt);
  }
  return fmt;
}

export function isValidTimeZone(tz) {
  if (typeof tz !== 'string' || !tz) return false;
  try {
    formatterFor(tz);
    return true;
  } catch (_) {
    return false;
  }
}

export function offsetMs(ts, tz) {
  const v = {};
  for (const part of formatterFor(tz).formatToParts(ts)) v[part.type] = Number(part.value);
  return Date.UTC(v.year, v.month - 1, v.day, v.hour, v.minute, v.second) - Math.floor(ts / 1000) * 1000;
}

export function localParts(ts, tz) {
  const d = new Date(ts + offsetMs(ts, tz));
  return {
    y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(),
    h: d.getUTCHours(), min: d.getUTCMinutes(), dow: d.getUTCDay(),
    dayNumber: Math.floor(d.getTime() / DAY)
  };
}

export function zonedToInstant({ y, m, d, h = 0, min = 0 }, tz) {
  const wall = Date.UTC(y, m - 1, d, h, min);
  const guess = wall - offsetMs(wall, tz);
  return wall - offsetMs(guess, tz);
}

function firstInstantOfDay(y, m, d, tz) {
  const target = Math.floor(Date.UTC(y, m - 1, d) / DAY);
  let ts = zonedToInstant({ y, m, d }, tz);
  // Some zones change their clocks at midnight, so 00:00 can be missing or happen twice.
  while (localParts(ts, tz).dayNumber < target) ts += STEP;
  while (localParts(ts - STEP, tz).dayNumber === target) ts -= STEP;
  return ts;
}

export function homeDay(ts, homeZone) {
  const p = localParts(ts, homeZone);
  const next = new Date(Date.UTC(p.y, p.m - 1, p.d + 1));
  return {
    start: firstInstantOfDay(p.y, p.m, p.d, homeZone),
    end: firstInstantOfDay(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), homeZone)
  };
}

export function defaultMeeting(ts, homeZone) {
  const p = localParts(ts, homeZone);
  const start = zonedToInstant({ y: p.y, m: p.m, d: p.d, h: DEFAULT_BUSINESS_START }, homeZone);
  return { start, end: start + HOUR };
}

/** The same local clock time on another date ("YYYY-MM-DD"), or null if the date is incomplete. */
export function withLocalDate(ts, isoDate, tz) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate || '');
  if (!match) return null;
  const p = localParts(ts, tz);
  return zonedToInstant({ y: +match[1], m: +match[2], d: +match[3], h: p.h, min: p.min }, tz);
}

/** The same local date at another clock time ("HH:mm"), or null if the time is incomplete. */
export function withLocalTime(ts, hhmm, tz) {
  const match = /^(\d{1,2}):(\d{2})/.exec(hhmm || '');
  if (!match) return null;
  const p = localParts(ts, tz);
  return zonedToInstant({ y: p.y, m: p.m, d: p.d, h: +match[1], min: +match[2] }, tz);
}

/** An end time typed for a meeting. Earlier than the start means it ends the next day. */
export function resolveTypedEnd(start, hhmm, tz) {
  const sameDay = withLocalTime(start, hhmm, tz);
  if (sameDay === null || sameDay > start) return sameDay;
  const p = localParts(start, tz);
  const [h, min] = hhmm.split(':').map(Number);
  return zonedToInstant({ y: p.y, m: p.m, d: p.d + 1, h, min }, tz);
}

export function localDateValue(ts, tz) {
  const p = localParts(ts, tz);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
}

export function localTimeValue(ts, tz) {
  const p = localParts(ts, tz);
  return `${pad(p.h)}:${pad(p.min)}`;
}

// ---------- Labels ----------

export function utcLabel(ts, tz) {
  const minutes = Math.round(offsetMs(ts, tz) / MINUTE);
  const abs = Math.abs(minutes);
  const rest = abs % 60;
  return `UTC${minutes < 0 ? '-' : '+'}${Math.floor(abs / 60)}${rest ? `:${pad(rest)}` : ''}`;
}

/** "EST, UTC-5" where the zone has a real abbreviation, otherwise just "UTC+8". */
export function zoneTag(ts, tz) {
  const abbr = getTimezoneAbbreviation(new Date(ts), tz);
  const utc = utcLabel(ts, tz);
  return /^[A-Z]{2,5}$/.test(abbr) && abbr !== 'UTC' ? `${abbr}, ${utc}` : utc;
}

/** "13h behind", "2h 30m ahead", "same time", or "" for home itself. */
export function offsetFromHome(ts, tz, homeZone) {
  if (tz === homeZone) return '';
  const minutes = Math.round((offsetMs(ts, tz) - offsetMs(ts, homeZone)) / MINUTE);
  if (!minutes) return 'same time';
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `${[h && `${h}h`, m && `${m}m`].filter(Boolean).join(' ')} ${minutes < 0 ? 'behind' : 'ahead'}`;
}

/** "Mon 28 Dec", with the year added when it is not currentYear. */
export function dateText(ts, tz, currentYear) {
  const p = localParts(ts, tz);
  const year = currentYear && p.y !== currentYear ? ` ${p.y}` : '';
  return `${WEEKDAYS[p.dow]} ${p.d} ${MONTHS[p.m - 1]}${year}`;
}

export function dayLabel(ts, tz, homeZone) {
  const diff = localParts(ts, tz).dayNumber - localParts(ts, homeZone).dayNumber;
  const count = Math.abs(diff) > 1 ? `${Math.abs(diff)} days` : 'day';
  return {
    text: dateText(ts, tz) + (diff ? `, ${count} ${diff < 0 ? 'before' : 'after'}` : ''),
    shifted: diff !== 0
  };
}

/** The weekday a meeting ends on, when that is not the day it starts. Ending at midnight does not count. */
export function endsOnText(start, end, tz) {
  const last = localParts(end - MINUTE, tz);
  return last.dayNumber === localParts(start, tz).dayNumber ? '' : WEEKDAYS[last.dow];
}

export function clockParts(ts, tz, use24Hour) {
  const { h, min } = localParts(ts, tz);
  return use24Hour
    ? { time: `${pad(h)}:${pad(min)}`, meridiem: '' }
    : { time: `${h % 12 || 12}:${pad(min)}`, meridiem: h < 12 ? 'AM' : 'PM' };
}

export function clockText(ts, tz, use24Hour) {
  const { time, meridiem } = clockParts(ts, tz, use24Hour);
  return meridiem ? `${time} ${meridiem}` : time;
}

/** Both ends of a range. The first AM/PM is dropped when it would only repeat the second. */
export function rangeParts(start, end, tz, use24Hour) {
  const a = clockParts(start, tz, use24Hour);
  const b = clockParts(end, tz, use24Hour);
  const sameDay = localParts(start, tz).dayNumber === localParts(end, tz).dayNumber;
  return { a: sameDay && a.meridiem === b.meridiem ? { ...a, meridiem: '' } : a, b, sameDay };
}

export function rangeText(start, end, tz, use24Hour) {
  const { a, b, sameDay } = rangeParts(start, end, tz, use24Hour);
  const join = (p) => (p.meridiem ? `${p.time} ${p.meridiem}` : p.time);
  return `${join(a)} – ${join(b)}${sameDay ? '' : ` ${WEEKDAYS[localParts(end, tz).dow]}`}`;
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "1 hour 30 minutes", for copied text. */
export function lengthText(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && plural(h, 'hour'), m && plural(m, 'minute')].filter(Boolean).join(' ');
}

/** "1 h 30 min", for the length control. */
export function lengthLabel(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!m) return plural(h, 'hour');
  return h ? `${h} h ${m} min` : `${m} min`;
}

// ---------- Availability ----------

export function stateAt(ts, tz) {
  const { h } = localParts(ts, tz);
  if (h >= DEFAULT_BUSINESS_START && h < DEFAULT_BUSINESS_END) return 'working';
  return h >= DEFAULT_AWAKE_START ? 'awake' : 'asleep';
}

/** The least available state at any point between start and end. */
export function worstState(start, end, tz) {
  let worst = stateAt(start, tz);
  for (let t = (Math.floor(start / STEP) + 1) * STEP; t < end; t += STEP) {
    const state = stateAt(t, tz);
    if (RANK[state] < RANK[worst]) worst = state;
  }
  return worst;
}

/** Segments of a city's day on the home axis. x and w are fractions of the home day. */
export function buildBand(day, tz) {
  const span = day.end - day.start;
  const states = [];
  const edges = [];
  let lastEdge = null;
  for (let t = day.start; t < day.end; t += STEP) {
    const { h, min } = localParts(t, tz);
    const kind = stateAt(t, tz);
    const last = states[states.length - 1];
    if (last && last.kind === kind) last.to = t + STEP;
    else states.push({ kind, from: t, to: t + STEP });
    if (h === DEFAULT_AWAKE_START || h === DUSK_HOUR) {
      // Drawn at full width from the start of the hour, so an hour cut by the axis keeps its colours in place.
      const from = t - min * MINUTE;
      if (from !== lastEdge) edges.push({ kind: h === DUSK_HOUR ? 'dusk' : 'dawn', from, to: from + HOUR });
      lastEdge = from;
    }
  }
  return [...states, ...edges].map(({ kind, from, to }) => ({
    kind, x: (from - day.start) / span, w: (to - from) / span
  }));
}

/** Up to three start times: fewest people asleep, then most in working hours, then earliest. */
export function rankBestTimes({ day, zones, homeZone, durationMs }) {
  const seen = new Set();
  const all = [];
  for (let t = day.start; t < day.end; t += STEP) {
    const { h, min } = localParts(t, homeZone);
    if (min !== 0 || seen.has(h)) continue;
    seen.add(h);
    const states = zones.map((z) => worstState(t, t + durationMs, z.timezone));
    all.push({
      start: t,
      asleep: states.filter((s) => s === 'asleep').length,
      working: states.filter((s) => s === 'working').length
    });
  }
  const withinDay = all.filter((c) => c.start + durationMs <= day.end);
  return (withinDay.length ? withinDay : all)
    .sort((p, q) => p.asleep - q.asleep || q.working - p.working || p.start - q.start)
    .slice(0, 3);
}

export function bestTimeReason({ asleep, working }) {
  if (asleep) return `${asleep} asleep`;
  return working ? `${working} working` : 'all awake';
}

function joinNames(names) {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The one-line answer for a meeting, judged over its whole length. */
export function meetingAnswer(zones, start, end) {
  const states = zones.map((z) => worstState(start, end, z.timezone));
  const labels = (state) => zones.filter((_, i) => states[i] === state).map((z) => z.label);
  const asleep = labels('asleep');
  const working = labels('working');
  const everyoneWorks = working.length === zones.length;

  let headline = 'Everyone is awake at this time';
  if (everyoneWorks) headline = 'Everyone is in working hours';
  else if (asleep.length === zones.length) headline = 'Everyone would be asleep';
  else if (asleep.length > 2) headline = `${asleep.length} of ${zones.length} cities would be asleep`;
  else if (asleep.length) headline = `${joinNames(asleep)} would be asleep`;

  let detail = 'Nobody is in working hours.';
  if (everyoneWorks) detail = 'That holds for the whole meeting.';
  else if (working.length > 4) detail = `In working hours: ${working.slice(0, 4).join(', ')} and ${working.length - 4} more.`;
  else if (working.length) detail = `In working hours: ${joinNames(working)}.`;

  return { headline, detail, states };
}

// ---------- Copied text ----------

const STAMP_PATTERNS = {
  iso: "yyyy-MM-dd'T'HH:mm:ssXXX",
  strict_date_time: "yyyy-MM-dd'T'HH:mm:ss.SSSSSSxx",
  basic_date_time: "yyyyMMdd'T'HHmmss.SSSxx",
  basic_date_time_no_millis: "yyyyMMdd'T'HHmmssxx"
};

export const COPY_FORMAT_GROUPS = [
  {
    label: 'For people',
    formats: [
      { id: 'list', label: 'List of cities' },
      { id: 'line', label: 'One line' }
    ]
  },
  {
    label: 'For calendars and code',
    formats: [
      { id: 'iso', label: 'ISO 8601' },
      { id: 'strict_date_time', label: 'Strict DateTime' },
      { id: 'basic_date_time', label: 'Basic DateTime' },
      { id: 'basic_date_time_no_millis', label: 'Basic without milliseconds' }
    ]
  }
];

const KNOWN_FORMATS = new Set(COPY_FORMAT_GROUPS.flatMap((g) => g.formats.map((f) => f.id)));

/** Older versions saved "simple", "simple_12h" and "human", which the list format replaces. */
export function normalizeCopyFormat(id) {
  return KNOWN_FORMATS.has(id) ? id : 'list';
}

/** The exact text for both the preview and the clipboard. Pass end: null for a single moment. */
export function buildCopyText({ zones, start, end = null, format, use24Hour, homeZone, now }) {
  const currentYear = localParts(now, homeZone).y;
  const length = end === null ? '' : lengthText(Math.round((end - start) / MINUTE));
  const pattern = STAMP_PATTERNS[format];

  if (format === 'line') {
    const cities = zones.map(({ timezone: tz, label }) =>
      `${label} ${dateText(start, tz, currentYear)} ${clockText(start, tz, use24Hour)}`);
    return cities.join(' | ') + (length ? ` (${length})` : '');
  }

  const lines = zones.map(({ timezone: tz, label }) => {
    if (pattern) {
      const stamp = (ts) => formatInTimeZone(new Date(ts), tz, pattern);
      return `${label}: ${stamp(start)}${end === null ? '' : `/${stamp(end)}`}`;
    }
    const time = end === null ? clockText(start, tz, use24Hour) : rangeText(start, end, tz, use24Hour);
    return `${label}: ${dateText(start, tz, currentYear)}, ${time} (${zoneTag(start, tz)})`;
  });
  return [length && `Meeting, ${length}`, ...lines].filter(Boolean).join('\n');
}
