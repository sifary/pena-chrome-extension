import { render, html, useState, useEffect, useMemo, useRef } from './preact-modules/preact-setup.js';
import { WorldMap } from './preact-modules/WorldMap.js';
import { TimeConverter } from './preact-modules/components/TimeConverter.js';
import { MeetingScheduler } from './preact-modules/components/MeetingScheduler.js';
import { CopyActions } from './preact-modules/components/CopyActions.js';
import { convertTime, formatInTimeZone, getTimezoneOffset } from './preact-modules/lib/timezone-utils.js';
import { searchCitiesAndTimezones, getCityLabel } from './preact-modules/lib/cities-data.js';

function normalizeStoredClock(saved, detectedLocal) {
  const defaultZones = Array.from(new Set([detectedLocal, 'America/New_York', 'Europe/London', 'Asia/Tokyo']));
  let zones = defaultZones;
  if (Array.isArray(saved?.zones) && saved.zones.length > 0) {
    zones = Array.from(new Set(saved.zones.filter(Boolean)));
  } else if (saved?.localZone || saved?.targetZone || Array.isArray(saved?.favorites)) {
    zones = Array.from(new Set([
      saved.localZone || detectedLocal,
      saved.targetZone || 'America/New_York',
      ...(Array.isArray(saved.favorites) ? saved.favorites : [])
    ].filter(Boolean)));
  }
  const homeZone = (saved?.homeZone && zones.includes(saved.homeZone))
    ? saved.homeZone
    : (saved?.localZone && zones.includes(saved.localZone) ? saved.localZone : zones[0]);
  return {
    zones,
    homeZone,
    copyFormat: saved?.copyFormat || 'simple',
    use24Hour: saved?.use24Hour !== false
  };
}

function WorldClockApp() {
  const detectedLocal = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kuala_Lumpur';
  const initial = useMemo(() => normalizeStoredClock(null, detectedLocal), [detectedLocal]);

  const [zones, setZones] = useState(initial.zones);
  const [homeZone, setHomeZone] = useState(initial.homeZone);
  const [copyFormat, setCopyFormat] = useState(initial.copyFormat);
  const [use24Hour, setUse24Hour] = useState(initial.use24Hour);
  const [activeTab, setActiveTab] = useState('converter');
  const [currentTime, setCurrentTime] = useState(new Date());
  const [simulationTime, setSimulationTime] = useState(new Date());
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const loadedRef = useRef(false);

  useEffect(() => {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.get(['pena_worldclock'], (res) => {
        const norm = normalizeStoredClock(res?.pena_worldclock, detectedLocal);
        setZones(norm.zones);
        setHomeZone(norm.homeZone);
        setCopyFormat(norm.copyFormat);
        setUse24Hour(norm.use24Hour);
        loadedRef.current = true;
      });
    } else {
      loadedRef.current = true;
    }
  }, [detectedLocal]);

  useEffect(() => {
    if (!loadedRef.current) return;
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const targetZone = zones.find((z) => z !== homeZone) || homeZone;
      const favorites = zones.filter((z) => z !== homeZone && z !== targetZone);
      chrome.storage.local.set({
        pena_worldclock: {
          zones,
          homeZone,
          copyFormat,
          use24Hour,
          localZone: homeZone,
          targetZone,
          favorites
        }
      });
    }
  }, [zones, homeZone, copyFormat, use24Hour]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (activeTab === 'converter') {
        setCurrentTime(new Date());
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [activeTab]);

  const searchResults = useMemo(
    () => searchCitiesAndTimezones(searchQuery, zones, 10),
    [searchQuery, zones]
  );

  const handleAddCity = (tz) => {
    if (!tz || zones.includes(tz)) return;
    setZones((prev) => [...prev, tz]);
    setSearchQuery('');
    setSearchFocused(false);
  };

  const handleInsertZoneAt = (tz, insertIndex) => {
    if (!tz || zones.includes(tz)) return;
    setZones((prev) => {
      const next = [...prev];
      const clamped = Math.max(0, Math.min(insertIndex, next.length));
      next.splice(clamped, 0, tz);
      return next;
    });
  };

  const handleRemoveCity = (tz) => {
    setZones((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((z) => z !== tz);
      if (tz === homeZone && next.length > 0) setHomeZone(next[0]);
      return next;
    });
  };

  const handleReorderZones = (fromIdx, toIdx) => {
    setZones((prev) => {
      if (fromIdx < 0 || fromIdx >= prev.length || toIdx < 0 || toIdx >= prev.length || fromIdx === toIdx) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const handleSetHome = (tz) => {
    if (!tz || !zones.includes(tz)) return;
    setHomeZone(tz);
  };

  const mapTime = activeTab === 'scheduler' ? simulationTime : currentTime;
  const timePattern = use24Hour ? 'HH:mm' : 'h:mm a';
  const conversions = zones.map((tz) => convertTime(mapTime, tz, { use24Hour }));
  const mapPins = zones.map((tz) => ({
    timezone: tz,
    label: getCityLabel(tz),
    timeLabel: formatInTimeZone(mapTime, tz, timePattern),
    isHome: tz === homeZone,
    lat: 0,
    lng: 0
  }));

  return html`
    <div class="wc-embed-root">
      <div class="wc-omnibox-wrap">
        <div class="wc-omnibox-row">
          <input
            type="text"
            class="wc-search-input"
            placeholder="Search & add city, country, or timezone..."
            value=${searchQuery}
            onInput=${(e) => { setSearchQuery(e.target.value); setSearchFocused(true); }}
            onFocus=${() => setSearchFocused(true)}
            onBlur=${() => setTimeout(() => setSearchFocused(false), 180)}
          />
          <div class="wc-clock-format-toggle" role="group" aria-label="Clock display format">
            <button type="button" class=${`wc-fmt-pill ${!use24Hour ? 'is-active' : ''}`} onClick=${() => setUse24Hour(false)}>12h</button>
            <button type="button" class=${`wc-fmt-pill ${use24Hour ? 'is-active' : ''}`} onClick=${() => setUse24Hour(true)}>24h</button>
          </div>
        </div>
        ${searchFocused && searchResults.length > 0 && html`
          <div class="wc-search-dropdown" role="listbox">
            ${searchResults.map((item) => html`
              <button
                type="button"
                key=${item.timezone}
                class="wc-search-item"
                onMouseDown=${(e) => { e.preventDefault(); handleAddCity(item.timezone); }}
              >
                <span class="wc-search-item-main">
                  <span class="wc-search-item-city">+ ${item.city}${item.country ? `, ${item.country}` : ''}</span>
                  <span class="wc-search-item-tz">${item.timezone}</span>
                </span>
                <span class="wc-search-item-meta">
                  <span>${formatInTimeZone(currentTime, item.timezone, timePattern)}</span>
                  <span>${getTimezoneOffset(currentTime, item.timezone)}</span>
                </span>
              </button>
            `)}
          </div>
        `}
      </div>

      <div class="wc-surface">
        <div class="wc-map-frame mb-2">
          <${WorldMap} currentTime=${mapTime} pins=${mapPins} />
        </div>

        <div class="wc-subtabs">
          <button
            type="button"
            class="wc-subtab-btn ${activeTab === 'converter' ? 'active' : ''}"
            onClick=${() => setActiveTab('converter')}
          >🕒 Live Converter (${zones.length})</button>
          <button
            type="button"
            class="wc-subtab-btn ${activeTab === 'scheduler' ? 'active' : ''}"
            onClick=${() => setActiveTab('scheduler')}
          >📅 Meeting Timeline</button>
        </div>

        ${activeTab === 'converter'
          ? html`
              <${TimeConverter}
                zones=${zones}
                homeZone=${homeZone}
                currentTime=${currentTime}
                use24Hour=${use24Hour}
                onTimeChange=${setCurrentTime}
                onRemoveZone=${handleRemoveCity}
                onSetHome=${handleSetHome}
                onReorderZones=${handleReorderZones}
                onInsertZoneAt=${handleInsertZoneAt}
              />
              <div class="mt-2">
                <${CopyActions}
                  conversions=${conversions}
                  selectedFormat=${copyFormat}
                  onFormatChange=${setCopyFormat}
                />
              </div>
            `
          : html`
              <${MeetingScheduler}
                zones=${zones}
                homeZone=${homeZone}
                use24Hour=${use24Hour}
                selectedFormat=${copyFormat}
                onFormatChange=${setCopyFormat}
                onTimeChange=${(d) => d && setSimulationTime(d)}
                onReorderZones=${handleReorderZones}
                onInsertZoneAt=${handleInsertZoneAt}
                onRemoveZone=${handleRemoveCity}
                onSetHome=${handleSetHome}
              />
            `
        }
      </div>
    </div>
  `;
}

render(html`<${WorldClockApp} />`, document.getElementById('worldclock-root'));
