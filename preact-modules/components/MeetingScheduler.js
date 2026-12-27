import { html, useState, useMemo, useRef } from '../preact-setup.js';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select.js';
import { DateField, DayBand, RowActions, STATE_WORDS, StatusMark, TimeField, useRowReorder } from './ClockParts.js';
import { TimezoneInsertSlot } from './TimezoneInsertSlot.js';
import {
  HOUR,
  MINUTE,
  bestTimeReason,
  clockText,
  dateText,
  dayLabel,
  endsOnText,
  homeDay,
  lengthLabel,
  localParts,
  meetingAnswer,
  offsetFromHome,
  rangeParts,
  rangeText,
  rankBestTimes,
  resolveTypedEnd,
  withLocalDate,
  withLocalTime,
  zonedToInstant
} from '../lib/schedule-core.js';

const SNAP = 10 * MINUTE;
const MAX_LENGTH = 24 * HOUR;
const LENGTHS = [30, 60, 90];
const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const percent = (fraction) => `${(fraction * 100).toFixed(3)}%`;

function axisTicks(day, homeZone, use24Hour) {
  const { y, m, d } = localParts(day.start, homeZone);
  return [0, 6, 12, 18].map((h) => {
    const ts = h === 0 ? day.start : zonedToInstant({ y, m, d, h }, homeZone);
    return {
      x: (ts - day.start) / (day.end - day.start),
      label: use24Hour ? `${String(h).padStart(2, '0')}:00` : `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`
    };
  });
}

/** Plan a meeting: every city on the home day, with one meeting block across all of them. */
export function MeetingScheduler({ zones, zoneIds, homeZone, now, meeting, use24Hour, onMeetingChange, onRemoveZone, onMakeHome, onMoveZone, onInsertZoneAt }) {
  const { start, end } = meeting;
  const length = end - start;
  const [editing, setEditing] = useState(null);
  const [openSlot, setOpenSlot] = useState(null);
  const layerRef = useRef(null);
  const dragRef = useRef(null);
  const reorder = useRowReorder(zones, onMoveZone);

  const home = homeDay(start, homeZone);
  const day = useMemo(() => home, [home.start, home.end]);
  const span = day.end - day.start;
  const best = useMemo(
    () => rankBestTimes({ day, zones, homeZone, durationMs: length }),
    [day, zones, homeZone, length]
  );
  const answer = meetingAnswer(zones, start, end);
  const homeLabel = zones.find((z) => z.isHome)?.label || '';
  const lengthMinutes = Math.round(length / MINUTE);
  const lengthOptions = Array.from(new Set([...LENGTHS, lengthMinutes])).sort((a, b) => a - b);
  const currentYear = localParts(now, homeZone).y;

  // The block is clipped at the edge of the home day; the row text says when it ends.
  const left = (start - day.start) / span;
  const right = Math.min((end - day.start) / span, 1);
  const pillAt = (left + right) / 2;

  const moveTo = (nextStart) => onMeetingChange(nextStart, nextStart + length);
  const resizeTo = (nextEnd) => onMeetingChange(start, clamp(nextEnd, start + SNAP, start + MAX_LENGTH));

  const beginDrag = (e, mode) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { mode, x: e.clientX, start, end, width: layerRef.current.getBoundingClientRect().width };
  };

  const drag = (e) => {
    const from = dragRef.current;
    if (!from) return;
    const delta = Math.round(((e.clientX - from.x) / from.width) * span / SNAP) * SNAP;
    if (from.mode === 'move') {
      const nextStart = clamp(from.start + delta, day.start, day.end - SNAP);
      onMeetingChange(nextStart, nextStart + (from.end - from.start));
    } else if (from.mode === 'start') {
      onMeetingChange(clamp(from.start + delta, Math.max(day.start, from.end - MAX_LENGTH), from.end - SNAP), from.end);
    } else {
      onMeetingChange(from.start, clamp(from.end + delta, from.start + SNAP, from.start + MAX_LENGTH));
    }
  };

  const endDrag = () => { dragRef.current = null; };

  const dragHandlers = (mode) => ({
    onPointerDown: (e) => beginDrag(e, mode),
    onPointerMove: drag,
    onPointerUp: endDrag,
    onPointerCancel: endDrag
  });

  const moveWithKeys = (e) => {
    const direction = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (direction && e.shiftKey) resizeTo(end + direction * SNAP);
    else if (direction) moveTo(start + direction * SNAP);
    else if (e.key === 'PageDown') moveTo(start - HOUR);
    else if (e.key === 'PageUp') moveTo(start + HOUR);
    else if (e.key === 'Home') moveTo(day.start);
    else if (e.key === 'End') moveTo(Math.max(day.start, day.end - length));
    else return;
    e.preventDefault();
  };

  const jumpToHour = (e, tz) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ts = day.start + clamp((e.clientX - rect.left) / rect.width, 0, 0.9999) * span;
    const minutesPastHour = localParts(ts, tz).min;
    const minute = Math.floor(ts / MINUTE) * MINUTE;
    moveTo(Math.max(day.start, minute - minutesPastHour * MINUTE));
  };

  const commitStart = (value, tz) => {
    const next = withLocalTime(start, value, tz);
    if (next !== null) moveTo(next);
  };

  const commitEnd = (value, tz) => {
    const next = resolveTypedEnd(start, value, tz);
    if (next !== null) resizeTo(next);
  };

  return html`
    <div class="wc-lead">
      <div class="wc-lead-text" aria-live="polite">
        <h2 class="wc-answer">${answer.headline}</h2>
        <p class="wc-answer-detail">${answer.detail}</p>
      </div>
      <div class="wc-lead-controls">
        <${DateField}
          ts=${start}
          timezone=${homeZone}
          text=${dateText(start, homeZone, currentYear)}
          label="Change the meeting date"
          className="wc-btn"
          withIcon
          onPick=${(value) => {
            const next = withLocalDate(start, value, homeZone);
            if (next !== null) moveTo(next);
          }}
        />
        <${Select} value=${String(lengthMinutes)} onValueChange=${(value) => resizeTo(start + Number(value) * MINUTE)}>
          <${SelectTrigger} aria-label="Meeting length" className="wc-length"><${SelectValue} /><//>
          <${SelectContent}>
            ${lengthOptions.map((m) => html`<${SelectItem} key=${m} value=${String(m)}>${lengthLabel(m)}<//>`)}
          <//>
        <//>
      </div>
    </div>

    <div class="wc-meeting-list">
      <div class="wc-axis" aria-hidden="true">
        <span class="wc-axis-note">Hours shown in ${homeLabel} time</span>
        <div class="wc-axis-scale">
          ${axisTicks(day, homeZone, use24Hour).map((tick) => Math.abs(tick.x + 0.05 - pillAt) > 0.13 && html`
            <span class="wc-axis-tick" style=${{ left: percent(tick.x) }}>${tick.label}</span>
          `)}
          <span class="wc-axis-pill" style=${{ left: `clamp(30px, ${percent(pillAt)}, calc(100% - 30px))` }}>
            ${clockText(start, homeZone, use24Hour)}
          </span>
        </div>
      </div>

      <div class="wc-meeting-body">
        <div role="list" aria-label="Cities">
          ${zones.map((zone, idx) => {
            const { timezone: tz, label } = zone;
            const state = answer.states[idx];
            const range = rangeParts(start, end, tz, use24Hour);
            const date = dayLabel(start, tz, homeZone);
            const endsOn = endsOnText(start, end, tz);
            const timeField = (type) => html`
              <${TimeField}
                ts=${type === 'start' ? start : end}
                timezone=${tz}
                parts=${type === 'start' ? range.a : range.b}
                use24Hour=${use24Hour}
                label=${`Set the ${type} time in ${label}`}
                onCommit=${(value) => (type === 'start' ? commitStart : commitEnd)(value, tz)}
                onEditingChange=${(on) => setEditing((prev) => (on ? tz : prev === tz ? null : prev))}
              />
            `;
            return html`
              <div key=${tz} class="wc-row-wrapper" role="listitem">
                <div
                  class=${`wc-meeting-card ${reorder.rowClass(idx)}`}
                  data-meeting-tz=${tz}
                  draggable=${editing !== tz}
                  ...${reorder.rowProps(idx)}
                >
                  ${reorder.renderHandle(idx)}
                  <div class="wc-city">
                    <div class="wc-city-name">${label}</div>
                    <div class="wc-city-sub">
                      <${StatusMark} state=${state} />
                      <span>${STATE_WORDS[state]}, ${zone.isHome ? 'home' : offsetFromHome(start, tz, homeZone)}</span>
                    </div>
                    <${RowActions} zone=${zone} canRemove=${zones.length > 1} onMakeHome=${onMakeHome} onRemove=${onRemoveZone} />
                  </div>
                  <div class="wc-range">
                    <div class="wc-range-time">${timeField('start')}<span aria-hidden="true">–</span>${timeField('end')}</div>
                    <div class=${`wc-range-date ${date.shifted || endsOn ? 'is-shifted' : ''}`}>
                      ${date.text}${endsOn && `, ends ${endsOn}`}
                    </div>
                  </div>
                  <div class="wc-band" data-no-row-drag title="Click an hour to move the meeting there" onClick=${(e) => jumpToHour(e, tz)}>
                    <${DayBand} day=${day} timezone=${tz} />
                  </div>
                </div>
                <${TimezoneInsertSlot}
                  insertIndex=${idx + 1}
                  existingZones=${zoneIds}
                  referenceTime=${start}
                  use24Hour=${use24Hour}
                  isOpen=${openSlot === idx + 1}
                  onToggleOpen=${setOpenSlot}
                  onInsert=${onInsertZoneAt}
                />
              </div>
            `;
          })}
        </div>

        <div ref=${layerRef} class="wc-meeting-layer">
          <div
            class="wc-meeting-block"
            style=${{ left: percent(left), width: percent(right - left) }}
            title="Drag to move meeting"
            role="slider"
            tabindex="0"
            aria-label=${`Meeting time in ${homeLabel}`}
            aria-describedby="wc-meeting-keys"
            aria-valuemin="0"
            aria-valuemax=${span / MINUTE}
            aria-valuenow=${Math.round((start - day.start) / MINUTE)}
            aria-valuetext=${`${rangeText(start, end, homeZone, use24Hour)}, ${dateText(start, homeZone, currentYear)}`}
            onKeyDown=${moveWithKeys}
            ...${dragHandlers('move')}
          >
            <span class="wc-meeting-edge is-start" title="Drag to change the start" ...${dragHandlers('start')}></span>
            <span class="wc-meeting-edge is-end" title="Drag to change the end" ...${dragHandlers('end')}></span>
          </div>
          <span id="wc-meeting-keys" class="wc-sr">
            Arrow keys move the meeting by 10 minutes. Shift and arrow keys change its length.
          </span>
        </div>
      </div>
    </div>

    <div class="wc-best">
      <div class="wc-best-times" role="group" aria-labelledby="wc-best-title">
        <span id="wc-best-title" class="wc-best-title">Best times</span>
        ${best.map((option) => html`
          <button
            type="button"
            key=${option.start}
            class=${`wc-best-btn ${option.start === start ? 'active' : ''}`}
            aria-pressed=${option.start === start}
            onClick=${() => moveTo(option.start)}
          >${clockText(option.start, homeZone, use24Hour)}<span>${bestTimeReason(option)}</span></button>
        `)}
      </div>
      <div class="wc-legend">
        ${['working', 'awake', 'asleep'].map((state) => html`
          <span key=${state}><i class=${`wc-swatch is-${state}`} aria-hidden="true"></i>${STATE_WORDS[state]}</span>
        `)}
      </div>
    </div>
  `;
}
