/**
 * City and timezone search with keyboard support, shared by the toolbar field and the picker between rows.
 */
import { html, useState, useEffect, useMemo } from '../preact-setup.js';
import { searchCitiesAndTimezones } from '../lib/cities-data.js';
import { clockText, utcLabel } from '../lib/schedule-core.js';

export function useCityPicker({ id, exclude, limit, open, onPick, onClose }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const results = useMemo(
    () => (open ? searchCitiesAndTimezones(query, exclude, limit) : []),
    [open, query, exclude, limit]
  );

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  useEffect(() => {
    setActive(0);
  }, [query, open]);

  useEffect(() => {
    if (open) document.getElementById(`${id}-option-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const pick = (timezone) => {
    onPick(timezone);
    setQuery('');
    onClose();
  };

  return {
    query,
    results,
    active,
    pick,
    inputProps: {
      type: 'text',
      value: query,
      role: 'combobox',
      autocomplete: 'off',
      'aria-autocomplete': 'list',
      'aria-expanded': open,
      'aria-controls': `${id}-results`,
      'aria-activedescendant': open && results.length ? `${id}-option-${active}` : undefined,
      onInput: (e) => setQuery(e.target.value),
      onKeyDown: (e) => {
        if (e.key === 'Escape' && open) {
          // Also stops the browser from closing the whole popup.
          e.preventDefault();
          e.stopPropagation();
          onClose();
        } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && results.length) {
          e.preventDefault();
          setActive((active + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length);
        } else if (e.key === 'Enter' && results[active]) {
          e.preventDefault();
          pick(results[active].timezone);
        }
      }
    }
  };
}

export function CityResults({ id, picker, attribute, referenceTime, use24Hour, className }) {
  const { query, results, active, pick } = picker;
  return html`
    <div
      id=${`${id}-results`}
      class=${className}
      role="listbox"
      aria-label="Cities and timezones"
      onMouseDown=${(e) => e.preventDefault()}
    >
      ${results.length === 0 && html`
        <div class="wc-search-empty">
          Nothing left to add for “${query}”. Try a country, or a timezone such as Europe/Paris.
        </div>
      `}
      ${results.map((item, idx) => {
        const choose = (e) => {
          e.preventDefault();
          pick(item.timezone);
        };
        return html`
          <button
            type="button"
            key=${item.timezone}
            id=${`${id}-option-${idx}`}
            class=${`wc-search-item ${idx === active ? 'is-active' : ''}`}
            role="option"
            aria-selected=${idx === active}
            tabindex="-1"
            ...${{ [attribute]: item.timezone }}
            onMouseDown=${choose}
            onClick=${choose}
          >
            <span class="wc-search-item-main">
              <span class="wc-search-item-city">${item.city}${item.country ? `, ${item.country}` : ''}</span>
              <span class="wc-search-item-tz">${item.timezone}</span>
            </span>
            <span class="wc-search-item-meta">
              <span class="wc-search-item-time">${clockText(referenceTime, item.timezone, use24Hour)}</span>
              <span>${utcLabel(referenceTime, item.timezone)}</span>
            </span>
          </button>
        `;
      })}
    </div>
  `;
}
