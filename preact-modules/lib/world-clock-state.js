/**
 * Shared World Clock state for the popup's Clock tab and the full page.
 */
import { useState, useEffect, useMemo, useRef } from '../preact-setup.js';
import { getCityLabel } from './cities-data.js';
import { MINUTE, defaultMeeting, isValidTimeZone, normalizeCopyFormat } from './schedule-core.js';

const STORAGE_KEY = 'pena_worldclock';
const DEFAULT_ZONES = ['America/New_York', 'Europe/London', 'Asia/Tokyo'];

const uniqueValid = (list) => Array.from(new Set(list.filter(isValidTimeZone)));
const currentMinute = () => Math.floor(Date.now() / MINUTE) * MINUTE;
const storageArea = () => (typeof chrome !== 'undefined' ? chrome.storage?.local : null);

/** Reads every shape this key has been saved in, including the older localZone/targetZone/favorites one. */
export function normalizeStoredClock(saved, detectedLocal) {
  let zones = [];
  if (Array.isArray(saved?.zones)) {
    zones = uniqueValid(saved.zones);
  } else if (saved?.localZone || saved?.targetZone || Array.isArray(saved?.favorites)) {
    zones = uniqueValid([
      saved.localZone || detectedLocal,
      saved.targetZone || 'America/New_York',
      ...(Array.isArray(saved.favorites) ? saved.favorites : [])
    ]);
  }
  if (!zones.length) zones = uniqueValid([detectedLocal, ...DEFAULT_ZONES]);
  const homeZone = [saved?.homeZone, saved?.localZone].find((z) => zones.includes(z)) || zones[0];
  return {
    zones,
    homeZone,
    copyFormat: normalizeCopyFormat(saved?.copyFormat),
    use24Hour: saved?.use24Hour !== false
  };
}

export function useWorldClock() {
  const detectedLocal = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kuala_Lumpur';
  const initial = useMemo(() => normalizeStoredClock(null, detectedLocal), [detectedLocal]);

  const [zoneIds, setZoneIds] = useState(initial.zones);
  const [homeZone, setHomeZone] = useState(initial.homeZone);
  const [copyFormat, setCopyFormat] = useState(initial.copyFormat);
  const [use24Hour, setUse24Hour] = useState(initial.use24Hour);
  const [now, setNow] = useState(currentMinute);
  const [customTime, setCustomTime] = useState(null);
  const [meeting, setMeeting] = useState(() => defaultMeeting(Date.now(), initial.homeZone));
  const loadedRef = useRef(false);

  useEffect(() => {
    const area = storageArea();
    if (!area) {
      loadedRef.current = true;
      return;
    }
    area.get([STORAGE_KEY], (res) => {
      const stored = normalizeStoredClock(res?.[STORAGE_KEY], detectedLocal);
      setZoneIds(stored.zones);
      setHomeZone(stored.homeZone);
      setCopyFormat(stored.copyFormat);
      setUse24Hour(stored.use24Hour);
      setMeeting(defaultMeeting(Date.now(), stored.homeZone));
      loadedRef.current = true;
    });
  }, [detectedLocal]);

  useEffect(() => {
    if (!loadedRef.current) return;
    // localZone, targetZone and favorites keep the saved data readable by older versions.
    const targetZone = zoneIds.find((z) => z !== homeZone) || homeZone;
    storageArea()?.set({
      [STORAGE_KEY]: {
        zones: zoneIds,
        homeZone,
        copyFormat,
        use24Hour,
        localZone: homeZone,
        targetZone,
        favorites: zoneIds.filter((z) => z !== homeZone && z !== targetZone)
      }
    });
  }, [zoneIds, homeZone, copyFormat, use24Hour]);

  // The clock only shows minutes, so nothing re-renders (or loses a text selection) between them.
  useEffect(() => {
    const timer = setInterval(() => setNow(currentMinute()), 1000);
    return () => clearInterval(timer);
  }, []);

  const zones = useMemo(
    () => zoneIds.map((timezone) => ({ timezone, label: getCityLabel(timezone), isHome: timezone === homeZone })),
    [zoneIds, homeZone]
  );

  const insertZoneAt = (tz, index) => {
    if (!isValidTimeZone(tz)) return;
    setZoneIds((prev) => (prev.includes(tz) ? prev : [...prev.slice(0, index), tz, ...prev.slice(index)]));
  };

  return {
    zones,
    zoneIds,
    homeZone,
    use24Hour,
    setUse24Hour,
    copyFormat,
    setCopyFormat,
    now,
    activeTime: customTime ?? now,
    isLive: customTime === null,
    setActiveTime: setCustomTime,
    backToNow: () => {
      setCustomTime(null);
      setNow(currentMinute());
    },
    meeting,
    setMeeting: (start, end) => setMeeting({ start, end }),
    insertZoneAt,
    removeZone: (tz) => {
      if (zoneIds.length <= 1) return;
      const next = zoneIds.filter((z) => z !== tz);
      setZoneIds(next);
      if (tz === homeZone) setHomeZone(next[0]);
    },
    makeHome: (tz) => zoneIds.includes(tz) && setHomeZone(tz),
    moveZone: (from, to) => {
      if (from === to || !zoneIds[from] || !zoneIds[to]) return;
      const next = zoneIds.slice();
      next.splice(to, 0, ...next.splice(from, 1));
      setZoneIds(next);
    }
  };
}
