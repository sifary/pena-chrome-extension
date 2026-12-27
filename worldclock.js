import { render, html } from './preact-modules/preact-setup.js';
import { WorldClockApp } from './preact-modules/components/WorldClockApp.js';

const mountEl = document.getElementById('worldclock-root');
mountEl.innerHTML = '';
render(html`<${WorldClockApp} layout="page" />`, mountEl);
