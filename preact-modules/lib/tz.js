/**
 * Zero-CDN @date-fns/tz replacement using Intl.DateTimeFormat
 */
function getZonedParts(date, timeZone) {
  const d = date instanceof Date ? date : new Date(date);
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
    const parts = fmt.formatToParts(d);
    const get = (type) => Number(parts.find((p) => p.type === type)?.value || 0);
    let hour = get('hour');
    if (hour === 24) hour = 0;
    return {
      year: get('year'),
      month: get('month'),
      day: get('day'),
      hour,
      minute: get('minute'),
      second: get('second')
    };
  } catch (_) {
    return {
      year: d.getFullYear(),
      month: d.getMonth() + 1,
      day: d.getDate(),
      hour: d.getHours(),
      minute: d.getMinutes(),
      second: d.getSeconds()
    };
  }
}

export class TZDate extends Date {
  constructor(value, timeZone) {
    super(value);
    this.timeZone = timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  }

  static tz(timeZone, value = new Date()) {
    const d = value instanceof Date ? value : new Date(value);
    const parts = getZonedParts(d, timeZone);
    const localProxy = new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second, d.getMilliseconds());
    const tzDate = new TZDate(localProxy.getTime(), timeZone);
    tzDate._utcMs = d.getTime();
    return tzDate;
  }
}
