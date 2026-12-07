/**
 * Pena Design System Shared Styles, Monochrome SVG Icons & Pena Moments Reward CSS
 * Zero-build MV3 classic script (attaches to window/self.PenaV2)
 */
(function (root) {
  'use strict';

  const PenaV2 = root.PenaV2 || (root.PenaV2 = {});

  function svg(paths, size = 15, strokeWidth = 2) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  }

  const UI_ICONS = {
    highlight: svg('<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>'),
    note: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/>'),
    sticky: svg('<path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h9l7-7V5a2 2 0 0 0-2-2Z"/><path d="M14 21v-7h7"/>'),
    pin: svg('<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>'),
    bookmark: svg('<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>'),
    camera: svg('<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>'),
    crop: svg('<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>'),
    scroll: svg('<path d="M8 21h12a2 2 0 0 0 2-2v-2H10v2a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v3h4"/><path d="M19 17V5a2 2 0 0 0-2-2H4"/>'),
    fileText: svg('<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>'),
    zap: svg('<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>'),
    record: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/>'),
    stop: svg('<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>'),
    video: svg('<path d="m22 8-6 4 6 4V8Z"/><rect width="14" height="12" x="2" y="6" rx="2" ry="2"/>'),
    sidepanel: svg('<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/>'),
    globe: svg('<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>'),
    bookOpen: svg('<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>'),
    shield: svg('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'),
    shieldCheck: svg('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>'),
    lock: svg('<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'),
    unlock: svg('<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>'),
    check: svg('<polyline points="20 6 9 17 4 12"/>'),
    ban: svg('<circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>'),
    swap: svg('<polyline points="17 2 21 6 17 10"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 22 3 18 7 14"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>'),
    eyeOff: svg('<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/>'),
    trash: svg('<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>'),
    download: svg('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>'),
    upload: svg('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>'),
    database: svg('<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/>'),
    sparkles: svg('<path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/>'),
    layers: svg('<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>'),
    tag: svg('<path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z"/><path d="M7 7h.01"/>'),
    diff: svg('<path d="M12 3v14"/><path d="M5 10h14"/><path d="M5 21h14"/>'),
    sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>'),
    moon: svg('<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>'),
    x: svg('<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>')
  };

  const REWARD_CSS = `
    :root, :host {
      --pena-bg: #0b0f19;
      --pena-surface: #131724;
      --pena-surface-elevated: #1b2234;
      --pena-glass: rgba(18, 22, 34, 0.92);
      --pena-subtle: rgba(255, 255, 255, 0.06);
      --pena-hover: rgba(255, 255, 255, 0.12);
      --pena-border: rgba(255, 255, 255, 0.10);
      --pena-border-strong: rgba(255, 255, 255, 0.18);
      --pena-text: #f8fafc;
      --pena-text-secondary: #cbd5e1;
      --pena-text-muted: #94a3b8;
      --pena-accent: #6366f1;
      --pena-accent-hover: #4f46e5;
      --pena-accent-soft: rgba(99, 102, 241, 0.22);
      --pena-accent-text: #c7d2fe;
      --pena-success: #34d399;
      --pena-warning: #fbbf24;
      --pena-danger: #f87171;
      --pena-brand-gradient: linear-gradient(135deg, #f59227 0%, #ee5a6f 35%, #dd428f 65%, #9353d3 100%);
      --pena-motion-press: 80ms;
      --pena-motion-micro: 180ms;
      --pena-motion-workflow: 560ms;
      --pena-motion-milestone: 1100ms;
      --pena-ease-enter: cubic-bezier(0.16, 1, 0.3, 1);
      --pena-ease-exit: cubic-bezier(0.4, 0, 1, 1);
      --pena-ease-standard: cubic-bezier(0.2, 0, 0, 1);
      --pena-ease-reward: cubic-bezier(0.34, 1.35, 0.64, 1);
      --pena-particle-distance: 18px;
      --pena-reward-z: 2147483000;
    }

    .pena-reward-layer {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 2147483000;
      overflow: hidden;
    }

    .pena-reward-node {
      position: fixed;
      pointer-events: none;
      box-sizing: border-box;
    }

    .pena-reward-spark {
      width: 12px;
      height: 12px;
      color: var(--pena-warning, #fbbf24);
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .pena-reward-particle {
      width: 6px;
      height: 6px;
      border-radius: 999px;
      background: var(--pena-accent, #6366f1);
    }

    .pena-reward-ghost-card {
      width: 24px;
      height: 18px;
      border-radius: 5px;
      border: 1px solid rgba(255, 255, 255, 0.22);
      background: rgba(251, 191, 36, 0.78);
    }

    .pena-reward-capture-thumb {
      width: 72px;
      height: 45px;
      border-radius: 8px;
      overflow: hidden;
      border: 1.5px solid rgba(99, 102, 241, 0.72);
      background: #131724;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #c7d2fe;
    }

    .pena-reward-capture-thumb img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    .pena-reward-status-pill {
      position: fixed;
      right: 16px;
      bottom: 16px;
      z-index: 2147483000;
      pointer-events: none;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 7px 12px;
      border-radius: 999px;
      background: rgba(18, 22, 34, 0.94);
      border: 1px solid rgba(255, 255, 255, 0.14);
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: -0.01em;
    }

    .pena-reward-status-pill svg {
      color: #34d399;
      flex-shrink: 0;
    }

    .pena-milestone-backdrop {
      position: fixed;
      inset: 0;
      z-index: 2147483000;
      background: rgba(11, 15, 25, 0.82);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      box-sizing: border-box;
      pointer-events: auto;
    }

    .pena-milestone-card {
      position: relative;
      width: 100%;
      max-width: 340px;
      background: #131724;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 16px;
      padding: 20px 18px 18px;
      text-align: center;
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      overflow: hidden;
    }

    .pena-milestone-card.is-compact {
      max-width: 320px;
      padding: 16px 14px 14px;
    }

    .pena-milestone-emblem {
      position: relative;
      width: 64px;
      height: 64px;
      margin: 0 auto 12px;
      border-radius: 16px;
      background: linear-gradient(135deg, rgba(245, 146, 39, 0.16), rgba(99, 102, 241, 0.24));
      border: 1px solid rgba(99, 102, 241, 0.45);
      display: flex;
      align-items: center;
      justify-content: center;
      color: #34d399;
    }

    .pena-milestone-card.is-compact .pena-milestone-emblem {
      width: 46px;
      height: 46px;
      margin-bottom: 10px;
      border-radius: 12px;
    }

    .pena-milestone-ring {
      position: absolute;
      inset: -4px;
      border-radius: inherit;
      border: 2px solid rgba(52, 211, 153, 0.55);
      pointer-events: none;
    }

    .pena-milestone-title {
      margin: 0 0 6px;
      font-size: 16px;
      font-weight: 700;
      color: #f8fafc;
    }

    .pena-milestone-body {
      margin: 0 0 14px;
      font-size: 12.5px;
      line-height: 1.5;
      color: #cbd5e1;
    }

    .pena-milestone-actions {
      display: flex;
      gap: 8px;
      justify-content: center;
      flex-wrap: wrap;
    }

    .pena-milestone-btn {
      padding: 7px 14px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(255, 255, 255, 0.08);
      color: #f8fafc;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: background-color 140ms ease, transform 80ms ease;
    }

    .pena-milestone-btn:hover {
      background: rgba(255, 255, 255, 0.14);
    }

    .pena-milestone-btn:active {
      transform: scale(0.96);
    }

    .pena-milestone-btn.is-primary {
      background: #4f46e5;
      border-color: #6366f1;
    }

    .pena-milestone-btn.is-primary:hover {
      background: #6366f1;
    }

    .pena-milestone-btn:focus-visible {
      outline: 2px solid #818cf8;
      outline-offset: 2px;
    }

    .pena-sr-only {
      position: fixed;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }

    @media (prefers-reduced-motion: reduce) {
      .pena-milestone-btn {
        transition: none !important;
      }
    }
  `;

  function ensureRewardStyles(target) {
    try {
      const container = target || (typeof document !== 'undefined' ? document.head : null);
      if (!container) return;
      const existing = container.querySelector
        ? container.querySelector('#pena-reward-styles')
        : null;
      if (existing) return;
      const styleEl = document.createElement('style');
      styleEl.id = 'pena-reward-styles';
      styleEl.textContent = REWARD_CSS;
      container.appendChild(styleEl);
    } catch (_) {}
  }

  PenaV2.UI_ICONS = UI_ICONS;
  PenaV2.REWARD_CSS = REWARD_CSS;
  PenaV2.ensureRewardStyles = ensureRewardStyles;
})(typeof window !== 'undefined' ? window : self);
