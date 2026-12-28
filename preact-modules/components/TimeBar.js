import { html, useMemo } from '../preact-setup.js';
import { MINUTE, homeDay, localParts, clockText, dateText } from '../lib/schedule-core.js';

/** Which moment is shown, and the controls that change it. */
export function TimeBar({ activeTime, now, isLive, homeZone, use24Hour, onTimeChange, onBackToNow }) {
  const day = useMemo(() => homeDay(activeTime, homeZone), [activeTime, homeZone]);
  const time = clockText(activeTime, homeZone, use24Hour);
  const today = localParts(now, homeZone);
  const sameDay = localParts(activeTime, homeZone).dayNumber === today.dayNumber;
  const headline = isLive
    ? 'Right now'
    : `At ${time} at home${sameDay ? '' : `, ${dateText(activeTime, homeZone, today.y)}`}`;

  return html`
    <div class="wc-lead wc-timebar">
      <div class="wc-now">
        <span class=${`wc-now-dot ${isLive ? 'is-live' : ''}`} aria-hidden="true"></span>
        <h2 class="wc-answer">${headline}</h2>
      </div>
      <button type="button" class="wc-btn" onClick=${() => onTimeChange(activeTime - 15 * MINUTE)}>−15 min</button>
      <input
        type="range"
        class="wc-scrubber"
        min="0"
        max=${(day.end - day.start) / MINUTE - 5}
        step="5"
        value=${Math.round((activeTime - day.start) / MINUTE)}
        aria-label="Time of day at home"
        aria-valuetext=${time}
        onInput=${(e) => onTimeChange(day.start + Number(e.target.value) * MINUTE)}
      />
      <button type="button" class="wc-btn" onClick=${() => onTimeChange(activeTime + 15 * MINUTE)}>+15 min</button>
      <button type="button" class="wc-btn is-quiet" disabled=${isLive} onClick=${onBackToNow}>Back to now</button>
    </div>
  `;
}
