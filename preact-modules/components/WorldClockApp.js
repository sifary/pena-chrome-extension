/**
 * The World Clock, used by the popup's Clock tab ("popup") and worldclock.html ("page").
 */
import { html, useState, useEffect, useMemo, useRef } from '../preact-setup.js';
import { WorldMap } from '../WorldMap.js';
import { ClockToolbar } from './ClockToolbar.js';
import { TimeBar } from './TimeBar.js';
import { TimeConverter } from './TimeConverter.js';
import { MeetingScheduler } from './MeetingScheduler.js';
import { CopyActions } from './CopyActions.js';
import { useWorldClock } from '../lib/world-clock-state.js';
import { buildCopyText, clockText } from '../lib/schedule-core.js';

export function WorldClockApp({ layout, onInviteCopied }) {
  const clock = useWorldClock();
  const { zones, zoneIds, homeZone, use24Hour, activeTime, meeting, now } = clock;
  const [view, setView] = useState('converter');
  const [announcement, setAnnouncement] = useState('');
  const rootRef = useRef(null);
  const addedRef = useRef(null);
  const isPage = layout === 'page';
  const isMeeting = view === 'meeting';

  const mapDate = useMemo(() => new Date(activeTime), [activeTime]);
  const mapPins = useMemo(() => zones.map(({ timezone, label, isHome }) => ({
    timezone,
    label,
    timeLabel: clockText(activeTime, timezone, use24Hour),
    isHome,
    lat: 0,
    lng: 0
  })), [zones, activeTime, use24Hour]);

  const copyText = buildCopyText({
    zones,
    start: isMeeting ? meeting.start : activeTime,
    end: isMeeting ? meeting.end : null,
    format: clock.copyFormat,
    use24Hour,
    homeZone,
    now
  });

  // A new city can land below the visible part of the list, so bring its row into view.
  useEffect(() => {
    const tz = addedRef.current;
    if (!tz) return;
    addedRef.current = null;
    rootRef.current.querySelector(`[data-tz="${tz}"], [data-meeting-tz="${tz}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [zones]);

  const insertZone = (tz, index) => {
    addedRef.current = tz;
    clock.insertZoneAt(tz, index);
  };

  const rowActions = {
    onRemoveZone: clock.removeZone,
    onMakeHome: clock.makeHome,
    onInsertZoneAt: insertZone,
    onMoveZone: (from, to) => {
      clock.moveZone(from, to);
      setAnnouncement(`${zones[from].label} moved to ${to + 1} of ${zones.length}`);
    }
  };

  const map = html`<div class="wc-map-frame"><${WorldMap} currentTime=${mapDate} pins=${mapPins} /></div>`;

  return html`
    <div ref=${rootRef} class=${`wc-embed-root is-${layout}`}>
      ${isPage && html`<div class="wc-surface">${map}</div>`}

      <${ClockToolbar}
        idPrefix=${isPage ? 'page-wc' : 'popup-wc'}
        views=${isPage ? ['converter', 'meeting'] : ['converter', 'meeting', 'map']}
        view=${view}
        onViewChange=${setView}
        existingZones=${zoneIds}
        referenceTime=${isMeeting ? meeting.start : activeTime}
        use24Hour=${use24Hour}
        onUse24HourChange=${clock.setUse24Hour}
        onAdd=${(tz) => insertZone(tz, zoneIds.length)}
      />

      <div class="wc-surface">
        ${!isMeeting && html`
          <${TimeBar}
            activeTime=${activeTime}
            now=${now}
            isLive=${clock.isLive}
            homeZone=${homeZone}
            use24Hour=${use24Hour}
            onTimeChange=${clock.setActiveTime}
            onBackToNow=${clock.backToNow}
          />
        `}
        ${view === 'converter' && html`
          <${TimeConverter}
            zones=${zones}
            zoneIds=${zoneIds}
            homeZone=${homeZone}
            activeTime=${activeTime}
            use24Hour=${use24Hour}
            onTimeChange=${clock.setActiveTime}
            ...${rowActions}
          />
        `}
        ${isMeeting && html`
          <${MeetingScheduler}
            zones=${zones}
            zoneIds=${zoneIds}
            homeZone=${homeZone}
            now=${now}
            meeting=${meeting}
            use24Hour=${use24Hour}
            onMeetingChange=${clock.setMeeting}
            ...${rowActions}
          />
        `}
        ${view === 'map' && map}
        ${view !== 'map' && html`
          <${CopyActions}
            key=${view}
            text=${copyText}
            noun=${isMeeting ? 'invite' : 'times'}
            format=${clock.copyFormat}
            onFormatChange=${clock.setCopyFormat}
            onCopied=${isMeeting ? onInviteCopied : undefined}
            previewTestId=${isMeeting ? 'wc-meeting-format-preview' : 'wc-format-preview'}
          />
        `}
      </div>
      <div class="wc-sr" role="status">${announcement}</div>
    </div>
  `;
}
