/**
 * Calendar Component - Zero-CDN Native Date Input
 */
import { html } from '../preact-setup.js';
import { cn } from '../lib-utils.js';

function toIsoDate(d) {
  if (!(d instanceof Date) || isNaN(d.getTime())) {
    d = new Date();
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function Calendar({
  mode = 'single',
  selected,
  onSelect,
  className,
  disabled,
  ...props
}) {
  const valueStr = selected instanceof Date
    ? toIsoDate(selected)
    : (Array.isArray(selected) && selected[0] instanceof Date ? toIsoDate(selected[0]) : toIsoDate(new Date()));

  const handleChange = (e) => {
    const val = e.target.value;
    if (!val || !onSelect) return;
    const [y, m, d] = val.split('-').map(Number);
    if (!y || !m || !d) return;
    const nextDate = new Date(y, m - 1, d, 12, 0, 0, 0);
    if (mode === 'range') {
      onSelect([nextDate]);
    } else {
      onSelect(nextDate);
    }
  };

  return html`
    <div class=${cn('p-2 rounded-md border bg-card', className)}>
      <input
        type="date"
        value=${valueStr}
        onChange=${handleChange}
        disabled=${Boolean(disabled)}
        class="w-full px-2 py-1.5 rounded border text-sm bg-background text-foreground"
        ...${props}
      />
    </div>
  `;
}

export function NativeCalendar({ selected, onSelect, className }) {
  return html`<${Calendar} selected=${selected} onSelect=${onSelect} className=${className} />`;
}
