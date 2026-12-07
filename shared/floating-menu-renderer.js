/**
 * Pena v2 Floating Corner Menu Renderer
 * Framework-agnostic renderer for all 4 patterns (morph-card, speed-dial, radial-arc, expanding-pill)
 * Zero-build MV3 classic script (attaches to window/self.PenaV2)
 */
(function (root) {
  'use strict';

  const PenaV2 = root.PenaV2 || (root.PenaV2 = {});

  const PLUS_ICON = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
  const SPARKLE_ICON = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>';
  const CLOSE_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

  const PENA_ACTION_ICONS = {
    highlight: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/></svg>',
    note: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    screenshot: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>',
    record: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/></svg>',
    sidepanel: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/></svg>',
    bookmark: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>',
    reader: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>'
  };

  const PENA_UTIL_ICONS = {
    pin: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>',
    ban: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>',
    check: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
    swap: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="17 2 21 6 17 10"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 22 3 18 7 14"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
    eyeOff: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>',
    reader: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>'
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderUtilitiesHTML(utilities, extraClass) {
    if (!Array.isArray(utilities) || utilities.length === 0) return '';
    return `
      <div class="${extraClass}">
        ${utilities.map((u) => `
          <button type="button" class="fc-util-btn ${u.active ? 'is-active' : ''}" data-util-id="${escapeHtml(u.id)}" title="${escapeHtml(u.title || u.label)}">
            ${u.icon ? `<span>${u.icon}</span>` : ''}
            <span>${escapeHtml(u.label)}</span>
          </button>
        `).join('')}
      </div>
    `;
  }

  function renderFloatingCornerHTML(rootEl, options) {
    if (!rootEl) return;
    const {
      style = 'morph-card',
      feel = 'spring',
      corner = 'bottom-right',
      isOpen = false,
      pinRealCorner = false,
      inSandbox = false,
      darkOverride = false,
      lightOverride = false,
      isScrollHidden = false,
      title = 'Pena Actions',
      items = [],
      utilities = []
    } = options || {};

    const isLeft = corner === 'bottom-left';
    const rootClasses = [
      'fc-root',
      `style-${style}`,
      `feel-${feel}`,
      isLeft ? 'corner-left' : 'corner-right',
      isOpen ? 'is-open' : '',
      pinRealCorner ? 'pin-real-corner' : '',
      inSandbox ? 'in-sandbox' : '',
      darkOverride ? 'fc-dark-override' : '',
      lightOverride ? 'fc-light-override' : '',
      isScrollHidden ? 'is-scroll-hidden' : ''
    ].filter(Boolean);

    rootEl.className = rootClasses.join(' ');

    if (style === 'morph-card') {
      rootEl.innerHTML = `
        <div class="fc-morph-card" role="menu" aria-label="${escapeHtml(title)}">
          <div class="fc-card-header">
            <span class="fc-card-title">${escapeHtml(title)}</span>
            <button type="button" class="fc-card-close" data-action="close" aria-label="Close menu">${CLOSE_ICON}</button>
          </div>
          ${items.map((item, i) => `
            <button type="button" class="fc-row-item" role="menuitem" data-item-id="${escapeHtml(item.id)}" style="--item-idx:${i}">
              <span class="fc-row-left">
                <span class="fc-icon-badge" style="background:${escapeHtml(item.color)}">${item.icon}</span>
                <span>${escapeHtml(item.label)}</span>
              </span>
              ${item.shortcut ? `<span class="fc-kbd">${escapeHtml(item.shortcut)}</span>` : ''}
            </button>
          `).join('')}
          ${renderUtilitiesHTML(utilities, 'fc-footer-utils')}
        </div>
        <button type="button" class="fc-trigger fc-fab-circle" data-action="toggle" aria-expanded="${Boolean(isOpen)}" aria-label="Open Pena actions">
          <span class="fc-trigger-icon">${PLUS_ICON}</span>
        </button>
      `;
    } else if (style === 'speed-dial') {
      rootEl.innerHTML = `
        <div class="fc-speed-stack" role="menu" aria-label="${escapeHtml(title)}">
          ${renderUtilitiesHTML(utilities, 'fc-speed-utils')}
          ${items.map((item, i) => `
            <button type="button" class="fc-speed-item" role="menuitem" data-item-id="${escapeHtml(item.id)}" style="--item-idx:${i}">
              <span class="fc-speed-pill">${escapeHtml(item.label)}</span>
              <span class="fc-speed-orb" style="background:${escapeHtml(item.color)}">${item.icon}</span>
            </button>
          `).join('')}
        </div>
        <button type="button" class="fc-trigger fc-fab-circle fc-rotate-open fc-close-tint" data-action="toggle" aria-expanded="${Boolean(isOpen)}" aria-label="Toggle Pena actions">
          <span class="fc-trigger-icon">${PLUS_ICON}</span>
        </button>
      `;
    } else if (style === 'radial-arc') {
      const count = items.length;
      const radius = count > 4 ? 164 : 128;
      const xDir = isLeft ? 1 : -1;
      const angles = count <= 1
        ? [45]
        : items.map((_, idx) => 4 + (idx * 84) / (count - 1));

      rootEl.innerHTML = `
        <div class="fc-radial-layer" role="menu" aria-label="${escapeHtml(title)}">
          ${items.map((item, i) => {
            const rad = (angles[i] * Math.PI) / 180;
            const rx = Math.round(xDir * radius * Math.cos(rad));
            const ry = Math.round(-radius * Math.sin(rad));
            return `
              <button type="button" class="fc-radial-node" role="menuitem" data-item-id="${escapeHtml(item.id)}" style="--item-idx:${i}; --rx:${rx}px; --ry:${ry}px;">
                <span class="fc-radial-orb" style="background:${escapeHtml(item.color)}">${item.icon}</span>
                <span class="fc-radial-label">${escapeHtml(item.shortLabel || item.label)}</span>
              </button>
            `;
          }).join('')}
        </div>
        ${renderUtilitiesHTML(utilities, 'fc-radial-utils')}
        <button type="button" class="fc-trigger fc-fab-circle fc-rotate-open fc-close-tint" data-action="toggle" aria-expanded="${Boolean(isOpen)}" aria-label="Toggle Pena actions">
          <span class="fc-trigger-icon">${PLUS_ICON}</span>
        </button>
      `;
    } else if (style === 'expanding-pill') {
      rootEl.innerHTML = `
        <div class="fc-pill-sheet" role="menu" aria-label="${escapeHtml(title)}">
          ${items.map((item, i) => `
            <button type="button" class="fc-row-item" role="menuitem" data-item-id="${escapeHtml(item.id)}" style="--item-idx:${i}">
              <span class="fc-row-left">
                <span class="fc-icon-badge" style="background:${escapeHtml(item.color)}">${item.icon}</span>
                <span>${escapeHtml(item.label)}</span>
              </span>
              ${item.shortcut ? `<span class="fc-kbd">${escapeHtml(item.shortcut)}</span>` : ''}
            </button>
          `).join('')}
          ${renderUtilitiesHTML(utilities, 'fc-footer-utils')}
        </div>
        <button type="button" class="fc-trigger fc-pill-trigger fc-close-tint" data-action="toggle" aria-expanded="${Boolean(isOpen)}" aria-label="Toggle Pena actions">
          <span class="fc-trigger-icon">${isOpen ? CLOSE_ICON : SPARKLE_ICON}</span>
          <span>${isOpen ? 'Close' : 'Pena'}</span>
        </button>
      `;
    }
  }

  function updateExpandingPillTrigger(rootEl, isOpen) {
    if (!rootEl) return;
    const trigger = rootEl.querySelector('.fc-pill-trigger');
    if (!trigger) return;
    trigger.innerHTML = `
      <span class="fc-trigger-icon">${isOpen ? CLOSE_ICON : SPARKLE_ICON}</span>
      <span>${isOpen ? 'Close' : 'Pena'}</span>
    `;
  }

  PenaV2.FLOATING_ICONS = {
    PLUS_ICON,
    SPARKLE_ICON,
    CLOSE_ICON,
    PENA_ACTION_ICONS,
    PENA_UTIL_ICONS
  };
  PenaV2.renderFloatingCornerHTML = renderFloatingCornerHTML;
  PenaV2.updateExpandingPillTrigger = updateExpandingPillTrigger;
})(typeof window !== 'undefined' ? window : self);
