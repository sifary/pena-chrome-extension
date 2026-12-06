/**
 * Zero-CDN date-fns replacement
 */
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function pad3(n) {
  return String(n).padStart(3, '0');
}

export function formatTokens(parts, formatStr) {
  const {
    year,
    month,
    day,
    hour,
    minute,
    second,
    ms = 0,
    dayOfWeek,
    tzAbbr = '',
    tzOffset = '+00:00',
    tzOffsetCompact
  } = parts;
  const h12 = hour % 12 || 12;
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const compactOff = tzOffsetCompact || String(tzOffset || '+00:00').replace(':', '');
  const msStr = pad3(ms);

  // Preserve single-quoted literals (e.g. 'T') and match longest tokens first
  return String(formatStr).replace(
    /'([^']*)'|yyyy|yy|MMMM|MMM|MM|M|dd|d|EEEE|EEE|HH|H|hh|h|mm|m|ss|s|SSSSSS|SSS|a|zzz|XXX|xxx|XX|xx|x/g,
    (tok, quoted) => {
      if (quoted !== undefined) return quoted === '' ? "'" : quoted;
      switch (tok) {
        case 'yyyy': return String(year);
        case 'yy': return String(year).slice(-2);
        case 'MMMM': return MONTHS_LONG[month - 1] || '';
        case 'MMM': return MONTHS_SHORT[month - 1] || '';
        case 'MM': return pad2(month);
        case 'M': return String(month);
        case 'dd': return pad2(day);
        case 'd': return String(day);
        case 'EEEE': return DAYS_LONG[dayOfWeek] || '';
        case 'EEE': return DAYS_SHORT[dayOfWeek] || '';
        case 'HH': return pad2(hour);
        case 'H': return String(hour);
        case 'hh': return pad2(h12);
        case 'h': return String(h12);
        case 'mm': return pad2(minute);
        case 'm': return String(minute);
        case 'ss': return pad2(second);
        case 's': return String(second);
        case 'SSSSSS': return `${msStr}000`;
        case 'SSS': return msStr;
        case 'a': return ampm;
        case 'zzz': return tzAbbr || tzOffset;
        case 'XXX':
        case 'xxx': return tzOffset;
        case 'XX':
        case 'xx':
        case 'x': return compactOff;
        default: return tok;
      }
    }
  );
}

export function format(date, formatStr) {
  const d = (date && typeof date._utcMs === 'number')
    ? new Date(date._utcMs)
    : (date instanceof Date ? date : new Date(date));
  return formatTokens({
    year: d.getFullYear(),
    month: d.getMonth() + 1,
    day: d.getDate(),
    hour: d.getHours(),
    minute: d.getMinutes(),
    second: d.getSeconds(),
    ms: d.getMilliseconds(),
    dayOfWeek: d.getDay()
  }, formatStr);
}

export function addDays(date, amount) {
  const d = new Date(date instanceof Date ? date.getTime() : date);
  d.setDate(d.getDate() + Number(amount || 0));
  return d;
}

export function differenceInDays(dateLeft, dateRight) {
  const l = new Date(dateLeft);
  const r = new Date(dateRight);
  const lUtc = Date.UTC(l.getFullYear(), l.getMonth(), l.getDate());
  const rUtc = Date.UTC(r.getFullYear(), r.getMonth(), r.getDate());
  return Math.round((lUtc - rUtc) / 86400000);
}

export function isAfter(date, dateToCompare) {
  return new Date(date).getTime() > new Date(dateToCompare).getTime();
}

export function parse(dateStr, formatStr, referenceDate = new Date()) {
  const ref = referenceDate instanceof Date ? new Date(referenceDate.getTime()) : new Date();
  const s = String(dateStr || '').trim();
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/);
  if (m) {
    return new Date(
      Number(m[1]),
      Number(m[2]) - 1,
      Number(m[3]),
      m[4] !== undefined ? Number(m[4]) : 0,
      m[5] !== undefined ? Number(m[5]) : 0,
      m[6] !== undefined ? Number(m[6]) : 0,
      0
    );
  }
  const t = s.match(/^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/);
  if (t) {
    ref.setHours(Number(t[1]), Number(t[2]), t[3] !== undefined ? Number(t[3]) : 0, 0);
    return ref;
  }
  const fallback = new Date(s);
  return isNaN(fallback.getTime()) ? ref : fallback;
}

export function setYear(date, year) {
  const d = new Date(date instanceof Date ? date.getTime() : date);
  d.setFullYear(year);
  return d;
}

export function setMonth(date, month) {
  const d = new Date(date instanceof Date ? date.getTime() : date);
  d.setMonth(month);
  return d;
}

export function setDate(date, dayOfMonth) {
  const d = new Date(date instanceof Date ? date.getTime() : date);
  d.setDate(dayOfMonth);
  return d;
}
