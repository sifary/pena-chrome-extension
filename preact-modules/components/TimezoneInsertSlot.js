import { html, useState, useMemo, useRef, useEffect } from '../preact-setup.js';
import { searchCitiesAndTimezones } from '../lib/cities-data.js';
import { formatInTimeZone, getTimezoneOffset } from '../lib/timezone-utils.js';

const PlusIcon = () => html`
  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <line x1="12" y1="5" x2="12" y2="19"></line>
    <line x1="5" y1="12" x2="19" y2="12"></line>
  </svg>
`;

const CloseIcon = () => html`
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <line x1="18" y1="6" x2="6" y2="18"></line>
    <line x1="6" y1="6" x2="18" y2="18"></line>
  </svg>
`;

export function TimezoneInsertSlot({
  insertIndex,
  existingZones = [],
  referenceTime,
  use24Hour = true,
  isOpen = false,
  onToggleOpen,
  onInsert
}) {
  const [query, setQuery] = useState('');
  const slotRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleOutside = (e) => {
      if (slotRef.current && !slotRef.current.contains(e.target)) {
        onToggleOpen && onToggleOpen(null);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onToggleOpen && onToggleOpen(null);
      }
    };
    document.addEventListener('pointerdown', handleOutside, true);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handleOutside, true);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onToggleOpen]);

  const results = useMemo(
    () => (isOpen ? searchCitiesAndTimezones(query, existingZones, 8) : []),
    [isOpen, query, existingZones]
  );

  const timeRef = referenceTime instanceof Date ? referenceTime : new Date();
  const timePattern = use24Hour ? 'HH:mm' : 'h:mm a';

  const handleSelect = (tz) => {
    if (typeof onInsert === 'function') {
      onInsert(tz, insertIndex);
    }
    setQuery('');
    if (typeof onToggleOpen === 'function') {
      onToggleOpen(null);
    }
  };

  return html`
    <div
      ref=${slotRef}
      class="wc-insert-slot ${isOpen ? 'is-open' : ''}"
      data-insert-index=${insertIndex}
    >
      <div class="wc-insert-line" aria-hidden="true"></div>
      <button
        type="button"
        class="wc-insert-trigger"
        data-action="open-insert-slot"
        data-insert-index=${insertIndex}
        onClick=${(e) => {
          e.stopPropagation();
          onToggleOpen && onToggleOpen(isOpen ? null : insertIndex);
        }}
        title="Insert a timezone at this position"
      >
        <${PlusIcon} />
        <span>Add timezone</span>
      </button>

      ${isOpen && html`
        <div class="wc-insert-popover" role="dialog" aria-label="Insert timezone">
          <div class="wc-insert-popover-head">
            <input
              ref=${inputRef}
              type="text"
              class="wc-insert-search"
              placeholder="Search city, country, or timezone..."
              value=${query}
              onInput=${(e) => setQuery(e.target.value)}
            />
            <button
              type="button"
              class="wc-insert-close"
              onClick=${() => onToggleOpen && onToggleOpen(null)}
              title="Close"
              aria-label="Close timezone picker"
            >
              <${CloseIcon} />
            </button>
          </div>
          <div class="wc-insert-results" role="listbox">
            ${results.length === 0
              ? html`<div class="wc-insert-empty">No matching timezones left to add.</div>`
              : results.map((item) => html`
                  <button
                    type="button"
                    key=${item.timezone}
                    class="wc-search-item"
                    data-insert-tz=${item.timezone}
                    onMouseDown=${(e) => { e.preventDefault(); handleSelect(item.timezone); }}
                    onClick=${(e) => { e.preventDefault(); handleSelect(item.timezone); }}
                  >
                    <span class="wc-search-item-main">
                      <span class="wc-search-item-city">+ ${item.city}${item.country ? `, ${item.country}` : ''}</span>
                      <span class="wc-search-item-tz">${item.timezone}</span>
                    </span>
                    <span class="wc-search-item-meta">
                      <span>${formatInTimeZone(timeRef, item.timezone, timePattern)}</span>
                      <span>${getTimezoneOffset(timeRef, item.timezone)}</span>
                    </span>
                  </button>
                `)
            }
          </div>
        </div>
      `}
    </div>
  `;
}
