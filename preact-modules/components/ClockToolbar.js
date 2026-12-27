import { html, useState } from '../preact-setup.js';
import { ClockIcon, PlannerIcon, MapIcon, PlusIcon } from '../icons.js';
import { useCityPicker, CityResults } from './CityPicker.js';

const VIEWS = {
  converter: { label: 'Convert', icon: ClockIcon },
  meeting: { label: 'Plan a meeting', icon: PlannerIcon },
  map: { label: 'Map', icon: MapIcon }
};

/** One row: view switcher, add a city, 12h/24h. */
export function ClockToolbar({ idPrefix, views, view, onViewChange, existingZones, referenceTime, use24Hour, onUse24HourChange, onAdd }) {
  const [open, setOpen] = useState(false);
  const picker = useCityPicker({
    id: `${idPrefix}-add`,
    exclude: existingZones,
    limit: 10,
    open,
    onPick: onAdd,
    onClose: () => setOpen(false)
  });
  const { inputProps } = picker;

  return html`
    <div class="wc-toolbar">
      <div class="wc-segmented" role="group" aria-label="World Clock views">
        ${views.map((key) => {
          const { label, icon: Icon } = VIEWS[key];
          return html`
            <button
              type="button"
              key=${key}
              class=${`wc-segment wc-subtab-btn ${view === key ? 'active' : ''}`}
              aria-pressed=${view === key}
              onClick=${() => onViewChange(key)}
            ><${Icon} size=${14} /><span>${label}</span></button>
          `;
        })}
      </div>

      <div class="wc-add">
        <label class="wc-add-field">
          <${PlusIcon} size=${14} />
          <input
            id=${`${idPrefix}-search`}
            class="wc-search-input"
            placeholder="Add a city or timezone"
            aria-label="Add a city or timezone"
            ...${inputProps}
            onInput=${(e) => {
              setOpen(true);
              inputProps.onInput(e);
            }}
            onFocus=${() => setOpen(true)}
            onClick=${() => setOpen(true)}
            onBlur=${() => setOpen(false)}
          />
        </label>
        ${open && html`
          <${CityResults}
            id=${`${idPrefix}-add`}
            picker=${picker}
            attribute="data-add-tz"
            referenceTime=${referenceTime}
            use24Hour=${use24Hour}
            className="wc-search-dropdown"
          />
        `}
      </div>

      <div id=${`${idPrefix}-clock-format`} class="wc-segmented" role="group" aria-label="Clock format">
        ${[['12h', false], ['24h', true]].map(([mode, is24]) => html`
          <button
            type="button"
            key=${mode}
            class=${`wc-segment is-compact ${use24Hour === is24 ? 'active' : ''}`}
            data-hour-mode=${mode}
            aria-pressed=${use24Hour === is24}
            onClick=${() => onUse24HourChange(is24)}
          >${mode}</button>
        `)}
      </div>
    </div>
  `;
}
