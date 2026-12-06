import { useState, useCallback, useMemo } from '../preact-setup.js';
import { html } from '../preact-setup.js';
import { Input } from '../ui/input.js';
import { Button } from '../ui/button.js';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover.js';
import { Calendar } from '../ui/calendar.js';
import { StatusDot } from './StatusDot.js';
import { TimezoneInsertSlot } from './TimezoneInsertSlot.js';
import {
  convertTime,
  formatDateForDisplay,
  getTimezoneAbbreviation,
  getTimezoneOffset,
  toZonedTime,
  fromZonedTime,
  formatInTimeZone,
  parse,
  format
} from '../lib/timezone-utils.js';
import { getCityLabel, getCountryLabel } from '../lib/cities-data.js';

const CalendarBlankIcon = ({ size }) => html`
  <svg xmlns="http://www.w3.org/2000/svg" width=${size || 14} height=${size || 14} fill="currentColor" viewBox="0 0 256 256">
    <path d="M216,40H176V24a8,8,0,0,0-16,0V40H96V24a8,8,0,0,0-16,0V40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40Zm0,160H40V56H216V200Z"></path>
  </svg>
`;

const GripIcon = () => html`
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="9" cy="5" r="1.2" fill="currentColor"></circle>
    <circle cx="9" cy="12" r="1.2" fill="currentColor"></circle>
    <circle cx="9" cy="19" r="1.2" fill="currentColor"></circle>
    <circle cx="15" cy="5" r="1.2" fill="currentColor"></circle>
    <circle cx="15" cy="12" r="1.2" fill="currentColor"></circle>
    <circle cx="15" cy="19" r="1.2" fill="currentColor"></circle>
  </svg>
`;

const HomeIcon = () => html`
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
    <polyline points="9 22 9 12 15 12 15 22"></polyline>
  </svg>
`;

const TrashXIcon = () => html`
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <line x1="18" y1="6" x2="6" y2="18"></line>
    <line x1="6" y1="6" x2="18" y2="18"></line>
  </svg>
`;

export function TimeConverter({
  zones: zonesProp,
  homeZone,
  localZone,
  targetZone,
  favorites = [],
  currentTime,
  use24Hour = true,
  onTimeChange,
  onToggleFavorite,
  onRemoveZone,
  onSetHome,
  onReorderZones,
  onInsertZoneAt,
  userPreferences
}) {
  const [internalTime, setInternalTime] = useState(new Date());
  const [editingZone, setEditingZone] = useState(null);
  const [editValue, setEditValue] = useState('');
  const [dragFromIdx, setDragFromIdx] = useState(null);
  const [dragOverIdx, setDragOverIdx] = useState(null);
  const [openInsertSlot, setOpenInsertSlot] = useState(null);

  const activeTime = currentTime instanceof Date ? currentTime : internalTime;
  const resolvedHome = homeZone || localZone;

  const uniqueZones = useMemo(() => {
    if (Array.isArray(zonesProp) && zonesProp.length > 0) {
      return Array.from(new Set(zonesProp.filter(Boolean)));
    }
    return Array.from(new Set([localZone, targetZone, ...favorites].filter(Boolean)));
  }, [zonesProp, localZone, targetZone, favorites]);

  const commitTime = useCallback((nextDate) => {
    if (!nextDate || Number.isNaN(nextDate.getTime())) return;
    setInternalTime(nextDate);
    if (typeof onTimeChange === 'function') {
      onTimeChange(nextDate);
    }
  }, [onTimeChange]);

  const parseTimeInTimezone = useCallback((timeStr, timezone, referenceDate) => {
    try {
      const dateInZone = toZonedTime(referenceDate, timezone);
      const dateStr = format(dateInZone, 'yyyy-MM-dd');
      const fullDateTimeStr = `${dateStr} ${timeStr}`;
      const parsedInZone = parse(fullDateTimeStr, 'yyyy-MM-dd HH:mm', new Date());
      return fromZonedTime(parsedInZone, timezone);
    } catch {
      return referenceDate;
    }
  }, []);

  const handleTimeClick = (timezone) => {
    const timeInZone = formatInTimeZone(activeTime, timezone, 'HH:mm');
    setEditValue(timeInZone);
    setEditingZone(timezone);
  };

  const handleTimeConfirm = (timezone) => {
    const newDate = parseTimeInTimezone(editValue, timezone, activeTime);
    commitTime(newDate);
    setEditingZone(null);
    setEditValue('');
  };

  const handleDateChange = (newDate, timezone) => {
    if (!newDate) return;
    const timeStr = formatInTimeZone(activeTime, timezone, 'HH:mm:ss');
    const dateStr = format(newDate, 'yyyy-MM-dd');
    const parsed = parse(`${dateStr} ${timeStr}`, 'yyyy-MM-dd HH:mm:ss', new Date());
    const updated = fromZonedTime(parsed, timezone);
    commitTime(updated);
  };

  const handleRemove = (tz) => {
    if (typeof onRemoveZone === 'function') {
      onRemoveZone(tz);
    } else if (typeof onToggleFavorite === 'function') {
      onToggleFavorite(tz);
    }
  };

  const handleRowDragStart = (e, idx) => {
    setDragFromIdx(idx);
    setOpenInsertSlot(null);
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(idx));
    }
  };

  const handleRowDragOver = (e, idx) => {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    if (dragOverIdx !== idx) setDragOverIdx(idx);
  };

  const handleRowDrop = (e, toIdx) => {
    e.preventDefault();
    let from = dragFromIdx;
    if (from === null && e.dataTransfer) {
      const parsed = Number(e.dataTransfer.getData('text/plain'));
      if (!Number.isNaN(parsed)) from = parsed;
    }
    if (from !== null && from !== toIdx && typeof onReorderZones === 'function') {
      onReorderZones(from, toIdx);
    }
    setDragFromIdx(null);
    setDragOverIdx(null);
  };

  const handleRowDragEnd = () => {
    setDragFromIdx(null);
    setDragOverIdx(null);
  };

  const zones = uniqueZones.map((tz) => {
    const isHome = tz === resolvedHome;
    return {
      timezone: tz,
      city: getCityLabel(tz),
      country: getCountryLabel(tz),
      isHome,
      canRemove: uniqueZones.length > 1,
      conversion: convertTime(activeTime, tz, { ...(isHome ? userPreferences : {}), use24Hour })
    };
  });

  return html`
    <div class="space-y-2">
      <div class="wc-city-list">
        ${zones.map((zone, idx) => {
          const abbr = getTimezoneAbbreviation(activeTime, zone.timezone);
          const offset = getTimezoneOffset(activeTime, zone.timezone);
          const isEditing = editingZone === zone.timezone;
          const isDraggingThis = dragFromIdx === idx;
          const dropClass = dragFromIdx !== null && dragOverIdx === idx && dragFromIdx !== idx
            ? (dragFromIdx < idx ? 'drop-after' : 'drop-before')
            : '';

          return html`
            <div key=${zone.timezone} class="wc-row-wrapper">
              <div
                class=${`wc-city-card ${zone.isHome ? 'is-home' : ''} ${isDraggingThis ? 'is-dragging' : ''} ${dropClass}`}
                data-tz=${zone.timezone}
                data-row-index=${idx}
                draggable=${!isEditing}
                onDragStart=${(e) => handleRowDragStart(e, idx)}
                onDragOver=${(e) => handleRowDragOver(e, idx)}
                onDrop=${(e) => handleRowDrop(e, idx)}
                onDragEnd=${handleRowDragEnd}
              >
                <div class="flex items-center gap-2 min-w-0 flex-1">
                  <span class="wc-drag-handle" title="Drag to reorder" aria-label=${`Drag ${zone.city} to reorder`}>
                    <${GripIcon} />
                  </span>
                  <div class="shrink-0">
                    <${StatusDot} status=${zone.conversion.status} />
                  </div>
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5">
                      <span class="font-semibold text-sm text-foreground truncate">${zone.city}</span>
                      ${zone.isHome && html`<span class="px-1.5 py-0.5 rounded bg-primary/20 text-primary text-[9px] font-bold">HOME</span>`}
                      <span class="px-1 py-0.5 rounded bg-primary/20 text-primary font-mono text-[10px] shrink-0">${abbr || offset}</span>
                      <span class="font-mono text-[10px] text-muted-foreground shrink-0">${offset}</span>
                    </div>
                    <div class="flex items-center gap-2 text-[11px] text-muted-foreground mt-0.5 truncate">
                      <span class="truncate">${zone.country ? `${zone.country} · ` : ''}${zone.timezone}</span>
                    </div>
                  </div>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                  <div class="wc-row-actions">
                    ${!zone.isHome && typeof onSetHome === 'function' && html`
                      <button
                        type="button"
                        class="wc-row-icon-btn"
                        data-act="set-home"
                        onClick=${() => onSetHome(zone.timezone)}
                        title="Set as Home timezone"
                        aria-label=${`Set ${zone.city} as Home`}
                      >
                        <${HomeIcon} />
                      </button>
                    `}
                    ${zone.canRemove && (typeof onRemoveZone === 'function' || typeof onToggleFavorite === 'function') && html`
                      <button
                        type="button"
                        class="wc-row-icon-btn is-danger"
                        data-act="remove-tz"
                        onClick=${() => handleRemove(zone.timezone)}
                        title="Remove timezone"
                        aria-label=${`Remove ${zone.city}`}
                      >
                        <${TrashXIcon} />
                      </button>
                    `}
                  </div>

                  <div class="text-right shrink-0">
                    ${isEditing ? html`
                      <${Input}
                        type="time"
                        value=${editValue}
                        onChange=${(e) => setEditValue(e.target.value)}
                        onBlur=${() => handleTimeConfirm(zone.timezone)}
                        onKeyDown=${(e) => {
                          if (e.key === 'Enter') handleTimeConfirm(zone.timezone);
                          if (e.key === 'Escape') {
                            setEditingZone(null);
                            setEditValue('');
                          }
                        }}
                        autoFocus
                        className="w-28 h-8 text-base font-mono text-right"
                      />
                    ` : html`
                      <button
                        type="button"
                        onClick=${() => handleTimeClick(zone.timezone)}
                        class="time-display text-2xl font-bold tabular-nums text-foreground hover:text-primary px-1.5 py-0.5 rounded cursor-pointer"
                        title=${`Click to set exact time in ${zone.city}`}
                      >
                        ${zone.conversion.formatted}
                      </button>
                    `}

                    <div>
                      <${Popover}>
                        <${PopoverTrigger} asChild>
                          <${Button}
                            variant="ghost"
                            size="sm"
                            className="h-5 px-1.5 text-[10px] text-muted-foreground hover:text-foreground gap-1"
                          >
                            <${CalendarBlankIcon} size=${11} />
                            ${formatDateForDisplay(activeTime, zone.timezone)}
                          <//>
                        <//>
                        <${PopoverContent} className="w-auto p-0" align="end">
                          <${Calendar}
                            mode="single"
                            selected=${toZonedTime(activeTime, zone.timezone)}
                            onSelect=${(date) => handleDateChange(date, zone.timezone)}
                            initialFocus
                          />
                        <//>
                      <//>
                    </div>
                  </div>
                </div>
              </div>

              ${typeof onInsertZoneAt === 'function' && html`
                <${TimezoneInsertSlot}
                  insertIndex=${idx + 1}
                  existingZones=${uniqueZones}
                  referenceTime=${activeTime}
                  use24Hour=${use24Hour}
                  isOpen=${openInsertSlot === idx + 1}
                  onToggleOpen=${setOpenInsertSlot}
                  onInsert=${onInsertZoneAt}
                />
              `}
            </div>
          `;
        })}
      </div>
    </div>
  `;
}
