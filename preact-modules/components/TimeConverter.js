import { html, useState, useMemo } from '../preact-setup.js';
import { DateField, DayBand, RowActions, STATE_WORDS, StatusMark, TimeField, useRowReorder } from './ClockParts.js';
import { TimezoneInsertSlot } from './TimezoneInsertSlot.js';
import { clockParts, dayLabel, homeDay, offsetFromHome, stateAt, withLocalDate, withLocalTime, zoneTag } from '../lib/schedule-core.js';

/** Convert: one moment, shown in every city. */
export function TimeConverter({ zones, zoneIds, homeZone, activeTime, use24Hour, onTimeChange, onRemoveZone, onMakeHome, onMoveZone, onInsertZoneAt }) {
  const [editing, setEditing] = useState(null);
  const [openSlot, setOpenSlot] = useState(null);
  const reorder = useRowReorder(zones, onMoveZone);
  const home = homeDay(activeTime, homeZone);
  const day = useMemo(() => home, [home.start, home.end]);
  const nowLeft = `${(((activeTime - day.start) / (day.end - day.start)) * 100).toFixed(3)}%`;
  const commit = (ts) => ts !== null && onTimeChange(ts);

  return html`
    <div class="wc-city-list" role="list" aria-label="Cities">
      ${zones.map((zone, idx) => {
        const { timezone: tz, label } = zone;
        const state = stateAt(activeTime, tz);
        const date = dayLabel(activeTime, tz, homeZone);
        const relation = zone.isHome ? 'Home' : offsetFromHome(activeTime, tz, homeZone);
        return html`
          <div key=${tz} class="wc-row-wrapper" role="listitem">
            <div
              class=${`wc-city-card ${reorder.rowClass(idx)}`}
              data-tz=${tz}
              draggable=${editing !== tz}
              ...${reorder.rowProps(idx)}
            >
              ${reorder.renderHandle(idx)}
              <div class="wc-city">
                <div class="wc-city-name">${label}</div>
                <div class="wc-city-sub">${relation[0].toUpperCase()}${relation.slice(1)}, ${zoneTag(activeTime, tz)}</div>
                <${RowActions} zone=${zone} canRemove=${zones.length > 1} onMakeHome=${onMakeHome} onRemove=${onRemoveZone} />
              </div>
              <div class="wc-band is-thin">
                <${DayBand} day=${day} timezone=${tz} />
                <span class="wc-now-line" style=${{ left: nowLeft }} aria-hidden="true"></span>
              </div>
              <div class="wc-state"><${StatusMark} state=${state} />${STATE_WORDS[state]}</div>
              <div class="wc-city-time">
                <${TimeField}
                  ts=${activeTime}
                  timezone=${tz}
                  parts=${clockParts(activeTime, tz, use24Hour)}
                  use24Hour=${use24Hour}
                  className="time-display"
                  label=${`Set the time in ${label}`}
                  onCommit=${(value) => commit(withLocalTime(activeTime, value, tz))}
                  onEditingChange=${(on) => setEditing((prev) => (on ? tz : prev === tz ? null : prev))}
                />
                <${DateField}
                  ts=${activeTime}
                  timezone=${tz}
                  text=${date.text}
                  className=${date.shifted ? 'is-shifted' : ''}
                  label=${`Set the date in ${label}`}
                  onPick=${(value) => commit(withLocalDate(activeTime, value, tz))}
                />
              </div>
            </div>
            <${TimezoneInsertSlot}
              insertIndex=${idx + 1}
              existingZones=${zoneIds}
              referenceTime=${activeTime}
              use24Hour=${use24Hour}
              isOpen=${openSlot === idx + 1}
              onToggleOpen=${setOpenSlot}
              onInsert=${onInsertZoneAt}
            />
          </div>
        `;
      })}
    </div>
  `;
}
