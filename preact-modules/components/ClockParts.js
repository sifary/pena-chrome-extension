/**
 * Small pieces shared by the Convert and Plan a meeting views.
 */
import { html, useState, useEffect, useRef, useMemo } from '../preact-setup.js';
import { HomeIcon, XIcon, GripIcon, CalendarIcon } from '../icons.js';
import { buildBand, clockText, localDateValue, localTimeValue } from '../lib/schedule-core.js';

export const STATE_WORDS = { working: 'Working', awake: 'Awake', asleep: 'Asleep' };

const percent = (fraction) => `${(fraction * 100).toFixed(3)}%`;

export function StatusMark({ state }) {
  return html`
    <svg class=${`wc-mark is-${state}`} width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
      <circle cx="5" cy="5" r="4" stroke-width="1.5" />
      ${state === 'awake' && html`<path d="M5 1a4 4 0 0 1 0 8z" />`}
    </svg>
  `;
}

/** A city's working, awake and asleep hours, drawn along the home day. The half pixel hides seams between segments. */
export function DayBand({ day, timezone }) {
  const segments = useMemo(() => buildBand(day, timezone), [day.start, day.end, timezone]);
  return html`
    <div class="wc-band-fill" aria-hidden="true">
      ${segments.map((s) => html`
        <span class=${`wc-seg is-${s.kind}`} style=${{ left: percent(s.x), width: `calc(${percent(s.w)} + 0.5px)` }}></span>
      `)}
    </div>
  `;
}

/** A clock time that turns into a time field when clicked. onCommit gets "HH:mm", and only when it changed. */
export function TimeField({ ts, timezone, parts, use24Hour, label, className = '', onCommit, onEditingChange }) {
  const [draft, setDraft] = useState(null);
  const inputRef = useRef(null);
  const buttonRef = useRef(null);
  const finishedRef = useRef(false);
  const editing = draft !== null;

  useEffect(() => {
    if (editing) inputRef.current?.focus();
    onEditingChange?.(editing);
  }, [editing]);

  const finish = (save, refocus) => {
    // Removing the field also blurs it, so Enter and Escape would otherwise finish twice.
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (save && draft && draft !== localTimeValue(ts, timezone)) onCommit(draft);
    setDraft(null);
    if (refocus) setTimeout(() => buttonRef.current?.focus(), 0);
  };

  if (editing) {
    return html`
      <input
        ref=${inputRef}
        type="time"
        class=${`wc-time-input ${className}`}
        value=${draft}
        aria-label=${label}
        onInput=${(e) => setDraft(e.target.value)}
        onBlur=${() => finish(true, false)}
        onKeyDown=${(e) => {
          if (e.key === 'Enter') finish(true, true);
          if (e.key === 'Escape') {
            e.preventDefault();
            finish(false, true);
          }
        }}
      />
    `;
  }

  return html`
    <button
      ref=${buttonRef}
      type="button"
      class=${`wc-time-btn ${className}`}
      title=${label}
      aria-label=${`${clockText(ts, timezone, use24Hour)}. ${label}`}
      onClick=${() => {
        finishedRef.current = false;
        setDraft(localTimeValue(ts, timezone));
      }}
    >${parts.time}${parts.meridiem && html`<span class="wc-meridiem"> ${parts.meridiem}</span>`}</button>
  `;
}

/** A date button that opens the browser's own date picker. onPick gets "YYYY-MM-DD". */
export function DateField({ ts, timezone, text, label, className = '', withIcon = false, onPick }) {
  const inputRef = useRef(null);
  const open = () => {
    try {
      inputRef.current.showPicker();
    } catch (_) {
      inputRef.current.focus();
    }
  };
  return html`
    <span class="wc-date">
      <button type="button" class=${`wc-date-btn ${className}`} title=${label} aria-label=${`${text}. ${label}`} onClick=${open}>
        ${withIcon && html`<${CalendarIcon} size=${14} />`}
        <span>${text}</span>
      </button>
      <input
        ref=${inputRef}
        type="date"
        class="wc-date-native"
        tabindex="-1"
        aria-label=${label}
        value=${localDateValue(ts, timezone)}
        onChange=${(e) => e.target.value && onPick(e.target.value)}
      />
    </span>
  `;
}

export function RowActions({ zone, canRemove, onMakeHome, onRemove }) {
  return html`
    <div class="wc-row-actions">
      ${!zone.isHome && html`
        <button
          type="button" class="wc-row-icon-btn" data-act="set-home"
          title=${`Make ${zone.label} home`} aria-label=${`Make ${zone.label} home`}
          onClick=${() => onMakeHome(zone.timezone)}
        ><${HomeIcon} size=${14} /></button>
      `}
      ${canRemove && html`
        <button
          type="button" class="wc-row-icon-btn is-danger" data-act="remove-tz"
          title=${`Remove ${zone.label}`} aria-label=${`Remove ${zone.label}`}
          onClick=${() => onRemove(zone.timezone)}
        ><${XIcon} size=${14} /></button>
      `}
    </div>
  `;
}

/**
 * Reordering rows by dragging them, or with the arrow keys on the handle.
 * Dragging never starts from inside an element marked data-no-row-drag.
 */
export function useRowReorder(zones, onMove) {
  const [from, setFrom] = useState(null);
  const [over, setOver] = useState(null);
  const fromRef = useRef(null);
  const blockedRef = useRef(false);
  const refocusRef = useRef(null);

  // Moving a row in the page drops its focus, so put it back on the handle that was used.
  useEffect(() => {
    if (!refocusRef.current) return;
    refocusRef.current.focus();
    refocusRef.current = null;
  }, [zones]);

  const reset = () => {
    fromRef.current = null;
    setFrom(null);
    setOver(null);
  };

  return {
    rowClass: (idx) => {
      if (from === idx) return 'is-dragging';
      if (from === null || over !== idx) return '';
      return from < idx ? 'drop-after' : 'drop-before';
    },
    rowProps: (idx) => ({
      'data-row-index': idx,
      onPointerDown: (e) => { blockedRef.current = Boolean(e.target.closest('[data-no-row-drag]')); },
      onDragStart: (e) => {
        if (blockedRef.current) {
          e.preventDefault();
          return;
        }
        fromRef.current = idx;
        setFrom(idx);
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(idx));
      },
      onDragOver: (e) => {
        if (fromRef.current === null) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (over !== idx) setOver(idx);
      },
      onDrop: (e) => {
        if (fromRef.current === null) return;
        e.preventDefault();
        if (fromRef.current !== idx) onMove(fromRef.current, idx);
        reset();
      },
      onDragEnd: reset
    }),
    renderHandle: (idx) => html`
      <span
        class="wc-drag-handle"
        role="button"
        tabindex="0"
        title="Drag to reorder"
        aria-label=${`Reorder ${zones[idx].label}, ${idx + 1} of ${zones.length}. Use the up and down arrow keys.`}
        onKeyDown=${(e) => {
          const to = idx + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0);
          if (to === idx) return;
          e.preventDefault();
          if (to < 0 || to >= zones.length) return;
          refocusRef.current = e.currentTarget;
          onMove(idx, to);
        }}
      ><${GripIcon} size=${14} /></span>
    `
  };
}
