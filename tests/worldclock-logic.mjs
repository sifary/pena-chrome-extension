/**
 * World Clock time and copy rules.
 * computeWorldClockLogic runs against preact-modules/lib/schedule-core.js inside an extension page
 * (it must stay self-contained); assertWorldClockLogic checks the plain values it returns.
 */
export function computeWorldClockLogic(core) {
  const KL = 'Asia/Kuala_Lumpur';
  const NY = 'America/New_York';
  const LDN = 'Europe/London';
  const TYO = 'Asia/Tokyo';
  const DEL = 'Asia/Kolkata';
  const KTM = 'Asia/Kathmandu';
  const at = (iso) => Date.parse(iso);
  const label = (tz) => ({ [KL]: 'Kuala Lumpur', [NY]: 'New York', [LDN]: 'London', [TYO]: 'Tokyo' }[tz] || tz);
  const zones = (...ids) => ids.map((timezone) => ({ timezone, label: label(timezone) }));
  const now = at('2026-12-28T04:00:00Z');
  const start = at('2026-12-28T01:00:00Z');
  const hour = 3600000;
  const copy = (over) => core.buildCopyText({
    zones: zones(KL, NY), start, end: start + hour, format: 'list', use24Hour: true, homeZone: KL, now, ...over
  });
  const day = core.homeDay(now, KL);
  const round = (n) => Math.round(n * 10000) / 10000;
  const band = (d, tz) => core.buildBand(d, tz).map((s) => [s.kind, round(s.x), round(s.w)]);
  const best = (ids, minutes, home = KL) => core
    .rankBestTimes({ day: core.homeDay(now, home), zones: zones(...ids), homeZone: home, durationMs: minutes * 60000 })
    .map((b) => [core.clockText(b.start, home, true), core.bestTimeReason(b)]);
  const mar = core.homeDay(at('2026-03-08T17:00:00Z'), NY);
  const nov = core.homeDay(at('2026-11-01T17:00:00Z'), NY);
  return {
    list24: copy(),
    list12: copy({ use24Hour: false }),
    list12Noon: copy({ zones: zones(KL), start: at('2026-12-28T03:30:00Z'), end: at('2026-12-28T04:30:00Z'), use24Hour: false }),
    listEndsNextDay: copy({ zones: zones(KL), start: at('2026-12-28T15:00:00Z'), end: at('2026-12-28T16:00:00Z') }),
    list12AcrossDay: copy({ zones: zones(KL), start: at('2026-12-28T04:00:00Z'), end: at('2026-12-29T04:00:00Z'), use24Hour: false }),
    listNextYear: copy({ start: at('2027-01-01T01:00:00Z'), end: at('2027-01-01T02:30:00Z') }),
    listMoment: copy({ end: null }),
    lineMeeting: copy({ format: 'line' }),
    lineMoment: copy({ format: 'line', end: null }),
    iso: copy({ format: 'iso' }),
    isoMoment: copy({ format: 'iso', end: null }),
    strict: copy({ format: 'strict_date_time', zones: zones(KL) }),
    basic: copy({ format: 'basic_date_time', zones: zones(KL) }),
    basicNoMillis: copy({ format: 'basic_date_time_no_millis', zones: zones(KL) }),
    tags: [KL, NY, LDN, DEL, KTM, 'UTC'].map((tz) => core.zoneTag(now, tz)),
    offsets: [KL, NY, LDN, TYO, DEL, KTM, 'Asia/Singapore'].map((tz) => core.offsetFromHome(now, tz, KL)),
    dayLabels: [KL, NY].map((tz) => core.dayLabel(start, tz, KL)),
    dayAfter: core.dayLabel(at('2026-12-28T15:30:00Z'), TYO, KL),
    formats: ['simple', 'simple_12h', 'human', undefined, 'nonsense', 'line', 'iso'].map(core.normalizeCopyFormat),
    formatIds: core.COPY_FORMAT_GROUPS.map((g) => [g.label, g.formats.map((f) => f.id)]),
    bandHome: band(day, KL),
    bandIndia: band(day, DEL),
    dayHours: [day, mar, nov].map((d) => (d.end - d.start) / hour),
    marWorking: band(mar, NY).find((s) => s[0] === 'working'),
    novWorking: band(nov, NY).find((s) => s[0] === 'working'),
    best4: best([KL, NY, LDN, TYO], 60),
    bestLong: best([KL, NY, LDN, TYO], 180),
    bestPair: best([KL, TYO], 60),
    wholeMeeting: [
      core.worstState(at('2026-12-28T08:30:00Z'), at('2026-12-28T09:00:00Z'), KL),
      core.worstState(at('2026-12-28T08:30:00Z'), at('2026-12-28T09:30:00Z'), KL),
      core.worstState(at('2026-12-28T15:00:00Z'), at('2026-12-28T16:00:00Z'), KL),
      core.worstState(at('2026-12-28T15:00:00Z'), at('2026-12-28T16:10:00Z'), KL)
    ],
    answers: [
      core.meetingAnswer(zones(KL, NY, LDN, TYO), at('2026-12-28T14:00:00Z'), at('2026-12-28T15:00:00Z')),
      core.meetingAnswer(zones(KL, NY, LDN, TYO), at('2026-12-28T01:00:00Z'), at('2026-12-28T02:00:00Z')),
      core.meetingAnswer(zones(KL, TYO), at('2026-12-28T02:00:00Z'), at('2026-12-28T03:00:00Z'))
    ].map((a) => [a.headline, a.detail]),
    lengths: [30, 60, 90, 40, 120, 1440].map((m) => [core.lengthText(m), core.lengthLabel(m)]),
    roundTrip: core.zonedToInstant({ y: 2026, m: 12, d: 27, h: 20, min: 0 }, NY) === start,
    typedEnd: [
      core.resolveTypedEnd(at('2026-12-28T14:00:00Z'), '23:30', KL) - at('2026-12-28T14:00:00Z'),
      core.resolveTypedEnd(at('2026-12-28T14:00:00Z'), '01:00', KL) - at('2026-12-28T14:00:00Z')
    ].map((ms) => ms / 60000),
    midnightGap: new Date(core.homeDay(at('2026-09-06T15:00:00Z'), 'America/Santiago').start).toISOString()
  };
}

export function assertWorldClockLogic(r, assert) {
  // Copied text: every line has its own date, and matches the approved wording exactly
  assert.equal(r.list24, [
    'Meeting, 1 hour',
    'Kuala Lumpur: Mon 28 Dec, 09:00 – 10:00 (UTC+8)',
    'New York: Sun 27 Dec, 20:00 – 21:00 (EST, UTC-5)'
  ].join('\n'));
  assert.equal(r.list12, [
    'Meeting, 1 hour',
    'Kuala Lumpur: Mon 28 Dec, 9:00 – 10:00 AM (UTC+8)',
    'New York: Sun 27 Dec, 8:00 – 9:00 PM (EST, UTC-5)'
  ].join('\n'));
  assert.equal(r.list12Noon, 'Meeting, 1 hour\nKuala Lumpur: Mon 28 Dec, 11:30 AM – 12:30 PM (UTC+8)');
  assert.equal(r.listEndsNextDay, 'Meeting, 1 hour\nKuala Lumpur: Mon 28 Dec, 23:00 – 00:00 Tue (UTC+8)');
  assert.equal(r.list12AcrossDay, 'Meeting, 24 hours\nKuala Lumpur: Mon 28 Dec, 12:00 PM – 12:00 PM Tue (UTC+8)');
  assert.equal(r.listNextYear, [
    'Meeting, 1 hour 30 minutes',
    'Kuala Lumpur: Fri 1 Jan 2027, 09:00 – 10:30 (UTC+8)',
    'New York: Thu 31 Dec, 20:00 – 21:30 (EST, UTC-5)'
  ].join('\n'));
  assert.equal(r.listMoment, 'Kuala Lumpur: Mon 28 Dec, 09:00 (UTC+8)\nNew York: Sun 27 Dec, 20:00 (EST, UTC-5)');
  assert.equal(r.lineMeeting, 'Kuala Lumpur Mon 28 Dec 09:00 | New York Sun 27 Dec 20:00 (1 hour)');
  assert.equal(r.lineMoment, 'Kuala Lumpur Mon 28 Dec 09:00 | New York Sun 27 Dec 20:00');
  assert.equal(r.iso, [
    'Meeting, 1 hour',
    'Kuala Lumpur: 2026-12-28T09:00:00+08:00/2026-12-28T10:00:00+08:00',
    'New York: 2026-12-27T20:00:00-05:00/2026-12-27T21:00:00-05:00'
  ].join('\n'));
  assert.equal(r.isoMoment, 'Kuala Lumpur: 2026-12-28T09:00:00+08:00\nNew York: 2026-12-27T20:00:00-05:00');
  assert.equal(r.strict, 'Meeting, 1 hour\nKuala Lumpur: 2026-12-28T09:00:00.000000+0800/2026-12-28T10:00:00.000000+0800');
  assert.equal(r.basic, 'Meeting, 1 hour\nKuala Lumpur: 20261228T090000.000+0800/20261228T100000.000+0800');
  assert.equal(r.basicNoMillis, 'Meeting, 1 hour\nKuala Lumpur: 20261228T090000+0800/20261228T100000+0800');

  // Offsets: one label per city, real abbreviations only, half-hour zones written out
  assert.deepEqual(r.tags, ['UTC+8', 'EST, UTC-5', 'GMT, UTC+0', 'UTC+5:30', 'UTC+5:45', 'UTC+0']);
  assert.deepEqual(r.offsets, ['', '13h behind', '8h behind', '1h ahead', '2h 30m behind', '2h 15m behind', 'same time']);
  assert.deepEqual(r.dayLabels, [{ text: 'Mon 28 Dec', shifted: false }, { text: 'Sun 27 Dec, day before', shifted: true }]);
  assert.deepEqual(r.dayAfter, { text: 'Tue 29 Dec, day after', shifted: true });

  // Saved formats from older versions still resolve
  assert.deepEqual(r.formats, ['list', 'list', 'list', 'list', 'list', 'line', 'iso']);
  assert.deepEqual(r.formatIds, [
    ['For people', ['list', 'line']],
    ['For calendars and code', ['iso', 'strict_date_time', 'basic_date_time', 'basic_date_time_no_millis']]
  ]);

  // Day bands on the home axis, as fractions of the home day
  const f = (h, of = 24) => Math.round((h / of) * 10000) / 10000;
  assert.deepEqual(r.bandHome, [
    ['asleep', 0, f(7)], ['awake', f(7), f(2)], ['working', f(9), f(8)], ['awake', f(17), f(7)],
    ['dawn', f(7), f(1)], ['dusk', f(23), f(1)]
  ]);
  assert.deepEqual(r.bandIndia, [
    ['awake', 0, f(2.5)], ['asleep', f(2.5), f(7)], ['awake', f(9.5), f(2)], ['working', f(11.5), f(8)], ['awake', f(19.5), f(4.5)],
    ['dusk', f(1.5), f(1)], ['dawn', f(9.5), f(1)]
  ]);
  assert.deepEqual(r.dayHours, [24, 23, 25]);
  assert.deepEqual(r.marWorking, ['working', f(8, 23), f(8, 23)]);
  assert.deepEqual(r.novWorking, ['working', f(10, 25), f(8, 25)]);
  assert.equal(r.midnightGap, '2026-09-06T04:00:00.000Z', 'A day whose midnight is skipped starts at its first real minute');

  // Best times: fewest asleep, then most working, then earliest, over the whole meeting
  assert.deepEqual(r.best4, [['22:00', '2 working'], ['20:00', '1 working'], ['21:00', '1 working']]);
  assert.deepEqual(r.bestLong[0], ['20:00', '1 working']);
  assert.ok(r.bestLong.slice(1).every(([, why]) => why === '1 asleep'), JSON.stringify(r.bestLong));
  assert.deepEqual(r.bestPair, [['09:00', '2 working'], ['10:00', '2 working'], ['11:00', '2 working']]);
  assert.deepEqual(r.wholeMeeting, ['working', 'awake', 'awake', 'asleep']);
  assert.deepEqual(r.answers, [
    ['Everyone is awake at this time', 'In working hours: New York and London.'],
    ['London would be asleep', 'In working hours: Kuala Lumpur and Tokyo.'],
    ['Everyone is in working hours', 'That holds for the whole meeting.']
  ]);

  assert.deepEqual(r.lengths, [
    ['30 minutes', '30 min'], ['1 hour', '1 hour'], ['1 hour 30 minutes', '1 h 30 min'],
    ['40 minutes', '40 min'], ['2 hours', '2 hours'], ['24 hours', '24 hours']
  ]);
  assert.equal(r.roundTrip, true);
  assert.deepEqual(r.typedEnd, [90, 180], 'An end time earlier than the start means the next day');
}
