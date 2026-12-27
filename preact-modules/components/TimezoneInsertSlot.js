import { html, useRef, useEffect } from '../preact-setup.js';
import { PlusIcon, XIcon } from '../icons.js';
import { useCityPicker, CityResults } from './CityPicker.js';

/** The space between two rows, which opens a picker that adds a city at that position. */
export function TimezoneInsertSlot({ insertIndex, existingZones, referenceTime, use24Hour, isOpen, onToggleOpen, onInsert }) {
  const slotRef = useRef(null);
  const inputRef = useRef(null);
  const triggerRef = useRef(null);
  const id = `wc-insert-${insertIndex}`;
  const close = () => onToggleOpen(null);

  const picker = useCityPicker({
    id,
    exclude: existingZones,
    limit: 8,
    open: isOpen,
    onPick: (tz) => onInsert(tz, insertIndex),
    onClose: () => {
      close();
      triggerRef.current?.focus();
    }
  });

  useEffect(() => {
    if (!isOpen) return undefined;
    const list = slotRef.current.closest('.wc-city-list, .wc-meeting-list');
    const scrollBefore = list.scrollTop;
    let closedFromOutside = false;
    inputRef.current?.focus();
    slotRef.current.scrollIntoView({ block: 'nearest' });
    const closeFromOutside = (e) => {
      if (slotRef.current?.contains(e.target)) return;
      closedFromOutside = true;
      close();
    };
    document.addEventListener('pointerdown', closeFromOutside, true);
    return () => {
      document.removeEventListener('pointerdown', closeFromOutside, true);
      // Opening may have scrolled the list. Put it back, unless a press elsewhere is already under way.
      if (!closedFromOutside) list.scrollTop = scrollBefore;
    };
  }, [isOpen]);

  return html`
    <div ref=${slotRef} class=${`wc-insert-slot ${isOpen ? 'is-open' : ''}`} data-insert-index=${insertIndex}>
      <div class="wc-insert-line" aria-hidden="true"></div>
      <button
        ref=${triggerRef}
        type="button"
        class="wc-insert-trigger"
        data-insert-index=${insertIndex}
        aria-expanded=${isOpen}
        aria-label=${`Add a city at position ${insertIndex + 1}`}
        title="Add a city here"
        onClick=${() => onToggleOpen(isOpen ? null : insertIndex)}
      >
        <${PlusIcon} size=${12} stroke-width="2.6" />
        <span class="wc-insert-label">Add a city here</span>
      </button>

      ${isOpen && html`
        <div class="wc-insert-popover" role="dialog" aria-label="Add a city here">
          <div class="wc-insert-popover-head">
            <input
              ref=${inputRef}
              class="wc-insert-search"
              placeholder="City, country or timezone"
              aria-label="City, country or timezone"
              ...${picker.inputProps}
            />
            <button type="button" class="wc-row-icon-btn" aria-label="Close" title="Close" onClick=${close}>
              <${XIcon} size=${14} />
            </button>
          </div>
          <${CityResults}
            id=${id}
            picker=${picker}
            attribute="data-insert-tz"
            referenceTime=${referenceTime}
            use24Hour=${use24Hour}
            className="wc-insert-results"
          />
        </div>
      `}
    </div>
  `;
}
