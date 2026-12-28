import { render, html } from './preact-modules/preact-setup.js';
import { WorldClockApp } from './preact-modules/components/WorldClockApp.js';

function rewardCopiedInvite() {
  const pena = window.PenaV2;
  pena?.recordCapability?.('schedule-copied');
  pena?.reward?.({ type: 'schedule-copied' });
}

const mountEl = document.getElementById('popup-worldclock-root');
if (mountEl) {
  mountEl.innerHTML = '';
  render(html`<${WorldClockApp} layout="popup" onInviteCopied=${rewardCopiedInvite} />`, mountEl);
}
