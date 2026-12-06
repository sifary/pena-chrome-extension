/**
 * Zero-CDN date-fns-tz replacement using Intl.DateTimeFormat
 */
import { formatTokens } from './date-fns.js';

function unwrapUtcDate(date) {
  if (date && typeof date._utcMs === 'number') {
    return new Date(date._utcMs);
  }
  return date instanceof Date ? date : new Date(date);
}

function extractZonedParts(date, timeZone) {
  const d = unwrapUtcDate(date);
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      timeZoneName: 'short'
    });
    const parts = fmt.formatToParts(d);
    const getVal = (type) => parts.find((p) => p.type === type)?.value || '';
    let hour = Number(getVal('hour'));
    if (hour === 24) hour = 0;
    const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const dayOfWeek = weekdayMap[getVal('weekday')] ?? d.getDay();

    let tzOffset = '+00:00';
    try {
      const offParts = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' }).formatToParts(d);
      const rawOff = offParts.find((p) => p.type === 'timeZoneName')?.value || 'GMT';
      tzOffset = rawOff === 'GMT' ? '+00:00' : rawOff.replace('GMT', '').replace('\u2212', '-');
    } catch (_) {}

    const tzOffsetCompact = tzOffset.replace(':', '');

    return {
      year: Number(getVal('year')),
      month: Number(getVal('month')),
      day: Number(getVal('day')),
      hour,
      minute: Number(getVal('minute')),
      second: Number(getVal('second')),
      ms: d.getMilliseconds(),
      dayOfWeek,
      tzAbbr: getVal('timeZoneName'),
      tzOffset,
      tzOffsetCompact
    };
  } catch (_) {
    return {
      year: d.getFullYear(),
      month: d.getMonth() + 1,
      day: d.getDate(),
      hour: d.getHours(),
      minute: d.getMinutes(),
      second: d.getSeconds(),
      ms: d.getMilliseconds(),
      dayOfWeek: d.getDay(),
      tzAbbr: '',
      tzOffset: '+00:00',
      tzOffsetCompact: '+0000'
    };
  }
}

export function formatInTimeZone(date, timeZone, formatStr) {
  return formatTokens(extractZonedParts(date, timeZone), formatStr);
}

export function toZonedTime(date, timeZone) {
  const d = unwrapUtcDate(date);
  const p = extractZonedParts(d, timeZone);
  return new Date(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, d.getMilliseconds());
}

export function fromZonedTime(zonedDate, timeZone) {
  const z = zonedDate instanceof Date ? zonedDate : new Date(zonedDate);
  const targetUtcWall = Date.UTC(z.getFullYear(), z.getMonth(), z.getDate(), z.getHours(), z.getMinutes(), z.getSeconds(), z.getMilliseconds());
  // Iterative 2-pass offset resolution for DST accuracy
  let guess = new Date(targetUtcWall);
  for (let i = 0; i < 2; i++) {
    const p = extractZonedParts(guess, timeZone);
    const guessWall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, guess.getMilliseconds());
    const diff = targetUtcWall - guessWall;
    guess = new Date(guess.getTime() + diff);
  }
  return guess;
}
