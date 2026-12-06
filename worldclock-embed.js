import { render, html, useState, useEffect, useMemo, useRef } from './preact-modules/preact-setup.js';
import { WorldMap } from './preact-modules/WorldMap.js';
import { TimeConverter } from './preact-modules/components/TimeConverter.js';
import { MeetingScheduler } from './preact-modules/components/MeetingScheduler.js';
import { CopyActions } from './preact-modules/components/CopyActions.js';
import { convertTime, formatInTimeZone, getTimezoneOffset, toZonedTime, fromZonedTime, format, parse } from './preact-modules/lib/timezone-utils.js';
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

function PopupWorldClockApp() {
  const detectedLocal = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kuala_Lumpur';
  const initial = useMemo(() => normalizeStoredClock(null, detectedLocal), [detectedLocal]);

  const [zones, setZones] = useState(initial.zones);
  const [homeZone, setHomeZone] = useState(initial.homeZone);
  const [copyFormat, setCopyFormat] = useState(initial.copyFormat);
  const [use24Hour, setUse24Hour] = useState(initial.use24Hour);
  const [subView, setSubView] = useState('converter'); // 'converter' | 'meeting' | 'map'
  const [isLive, setIsLive] = useState(true);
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
    if (!isLive) return undefined;
    const timer = setInterval(() => {
      if (subView !== 'meeting') {
        setCurrentTime(new Date());
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [isLive, subView]);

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
      if (tz === homeZone && next.length > 0) {
        setHomeZone(next[0]);
      }
      return next;
    });
  };

  const handleReorderZones = (fromIdx, toIdx) => {
    setZones((prev) => {
      if (fromIdx < 0 || fromIdx >= prev.length || toIdx < 0 || toIdx >= prev.length || fromIdx === toIdx) {
        return prev;
      }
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

  const handleSwapTopTwo = () => {
    if (zones.length < 2) return;
    const [first, second, ...rest] = zones;
    setZones([second, first, ...rest]);
    if (homeZone === first) setHomeZone(second);
    else if (homeZone === second) setHomeZone(first);
  };

  const handleStepMinutes = (deltaMins) => {
    setIsLive(false);
    setCurrentTime((prev) => new Date(prev.getTime() + deltaMins * 60000));
  };

  const handleResetNow = () => {
    setIsLive(true);
    setCurrentTime(new Date());
  };

  const localZoned = toZonedTime(currentTime, homeZone);
  const currentMinuteOfDay = localZoned.getHours() * 60 + localZoned.getMinutes();

  const handleScrubMinute = (minuteVal) => {
    const mins = Number(minuteVal);
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    const dateStr = format(localZoned, 'yyyy-MM-dd');
    const parsed = parse(`${dateStr} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`, 'yyyy-MM-dd HH:mm', new Date());
    const nextDate = fromZonedTime(parsed, homeZone);
    setIsLive(false);
    setCurrentTime(nextDate);
  };

  const mapTime = subView === 'meeting' ? simulationTime : currentTime;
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
      <!-- Searchable City / Timezone Omnibox + 12h/24h Toggle -->
      <div class="wc-omnibox-wrap">
        <div class="wc-omnibox-row">
          <input
            id="popup-wc-search"
            type="text"
            class="wc-search-input"
            placeholder="Search & add city, country, or timezone (e.g. Sydney, London, PST)..."
            value=${searchQuery}
            onInput=${(e) => { setSearchQuery(e.target.value); setSearchFocused(true); }}
            onFocus=${() => setSearchFocused(true)}
            onBlur=${() => setTimeout(() => setSearchFocused(false), 180)}
          />
          <div id="popup-wc-clock-format" class="wc-clock-format-toggle" role="group" aria-label="Clock display format">
            <button
              type="button"
              class=${`wc-fmt-pill ${!use24Hour ? 'is-active' : ''}`}
              data-hour-mode="12h"
              onClick=${() => setUse24Hour(false)}
              title="12-hour clock display"
            >12h</button>
            <button
              type="button"
              class=${`wc-fmt-pill ${use24Hour ? 'is-active' : ''}`}
              data-hour-mode="24h"
              onClick=${() => setUse24Hour(true)}
              title="24-hour clock display"
            >24h</button>
          </div>
          <button
            type="button"
            id="popup-wc-swap"
            class="wc-swap-btn"
            onClick=${handleSwapTopTwo}
            title="Swap top two timezones"
          >
            ⇄ Swap
          </button>
        </div>

        ${searchFocused && searchResults.length > 0 && html`
          <div id="popup-wc-search-results" class="wc-search-dropdown" role="listbox">
            ${searchResults.map((item) => html`
              <button
                type="button"
                key=${item.timezone}
                class="wc-search-item"
                data-add-tz=${item.timezone}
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

      <!-- Unified Live / Scrubbed Time Control Bar -->
      ${subView !== 'meeting' && html`
        <div class="wc-timebar">
          <div class="wc-timebar-left">
            <span class="wc-live-pill ${isLive ? '' : 'is-custom'}">${isLive ? '● LIVE' : 'CUSTOM'}</span>
            <div class="wc-step-group">
              <button type="button" class="wc-step-btn" onClick=${() => handleStepMinutes(-60)}>-1h</button>
              <button type="button" class="wc-step-btn" onClick=${() => handleStepMinutes(-15)}>-15m</button>
              <button type="button" class="wc-step-btn is-now" onClick=${handleResetNow}>Now</button>
              <button type="button" class="wc-step-btn" onClick=${() => handleStepMinutes(15)}>+15m</button>
              <button type="button" class="wc-step-btn" onClick=${() => handleStepMinutes(60)}>+1h</button>
            </div>
          </div>
          <input
            type="range"
            class="wc-scrubber"
            min="0"
            max="1439"
            step="15"
            value=${currentMinuteOfDay}
            onInput=${(e) => handleScrubMinute(e.target.value)}
            aria-label="Scrub time of day in Home timezone"
          />
        </div>
      `}

      <!-- Sub-View Switcher -->
      <div class="wc-subtabs" role="tablist" aria-label="World Clock views">
        <button type="button" class="wc-subtab-btn ${subView === 'converter' ? 'active' : ''}" onClick=${() => setSubView('converter')}>
          🕒 Converter (${zones.length})
        </button>
        <button type="button" class="wc-subtab-btn ${subView === 'meeting' ? 'active' : ''}" onClick=${() => setSubView('meeting')}>
          📅 Meeting Timeline
        </button>
        <button type="button" class="wc-subtab-btn ${subView === 'map' ? 'active' : ''}" onClick=${() => setSubView('map')}>
          🗺️ World Map
        </button>
      </div>

      <div class="wc-surface">
        ${subView === 'converter' && html`
          <${TimeConverter}
            zones=${zones}
            homeZone=${homeZone}
            currentTime=${currentTime}
            use24Hour=${use24Hour}
            onTimeChange=${(d) => { setIsLive(false); setCurrentTime(d); }}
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
        `}
        ${subView === 'meeting' && html`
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
        `}
        ${subView === 'map' && html`
          <div class="wc-map-frame">
            <${WorldMap} currentTime=${mapTime} pins=${mapPins} />
          </div>
        `}
      </div>
    </div>
  `;
}

const mountEl = document.getElementById('popup-worldclock-root');
if (mountEl) {
  mountEl.innerHTML = '';
  render(html`<${PopupWorldClockApp} />`, mountEl);
}
