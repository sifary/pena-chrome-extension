/**
 * Pena v2 Floating Corner Menu Shadow DOM Styles
 * Zero-build MV3 classic script (attaches to window/self.PenaV2)
 */
(function (root) {
  'use strict';

  const PenaV2 = root.PenaV2 || (root.PenaV2 = {});

  const FLOATING_MENU_CSS = `
    .fc-root {
      position: fixed;
      bottom: 22px;
      right: 22px;
      z-index: 2147483647;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, "Helvetica Neue", Arial, sans-serif;
      --fc-ease: cubic-bezier(0.34, 1.56, 0.64, 1);
      --fc-dur: 320ms;
      --fc-stagger: 35ms;
      --fc-surface: #ffffff;
      --fc-surface-hover: #f1f5f9;
      --fc-border: rgba(15, 23, 42, 0.1);
      --fc-text: #0f172a;
      --fc-muted: #64748b;
      --fc-shadow: 0 14px 34px -6px rgba(15, 23, 42, 0.22), 0 4px 12px -2px rgba(15, 23, 42, 0.1);
      transition: opacity 0.22s ease, transform 0.22s ease;
    }

    .fc-root.in-sandbox {
      position: absolute;
      z-index: 30;
    }

    .fc-root.pin-real-corner {
      position: fixed;
      z-index: 2147483647;
    }

    .fc-root.corner-left {
      right: auto;
      left: 22px;
    }

    .fc-root.is-scroll-hidden:not(.is-open) {
      opacity: 0;
      pointer-events: none;
      transform: translate3d(0, 18px, 0) scale(0.92);
    }

    @media (prefers-color-scheme: dark) {
      .fc-root:not(.fc-light-override) {
        --fc-surface: #131724;
        --fc-surface-hover: #1b2234;
        --fc-border: rgba(255, 255, 255, 0.12);
        --fc-text: #f8fafc;
        --fc-muted: #94a3b8;
        --fc-shadow: 0 18px 38px -6px rgba(0, 0, 0, 0.55);
      }
    }

    .fc-root.fc-dark-override {
      --fc-surface: #131724;
      --fc-surface-hover: #1b2234;
      --fc-border: rgba(255, 255, 255, 0.12);
      --fc-text: #f8fafc;
      --fc-muted: #94a3b8;
      --fc-shadow: 0 18px 38px -6px rgba(0, 0, 0, 0.55);
    }

    .fc-root.feel-spring {
      --fc-ease: cubic-bezier(0.34, 1.56, 0.64, 1);
      --fc-dur: 340ms;
      --fc-stagger: 35ms;
    }

    .fc-root.feel-snappy {
      --fc-ease: cubic-bezier(0.2, 0.9, 0.2, 1);
      --fc-dur: 200ms;
      --fc-stagger: 18ms;
    }

    .fc-root.feel-calm {
      --fc-ease: ease-out;
      --fc-dur: 150ms;
      --fc-stagger: 0ms;
    }

    @media (prefers-reduced-motion: reduce) {
      .fc-root {
        --fc-ease: ease-out !important;
        --fc-dur: 120ms !important;
        --fc-stagger: 0ms !important;
      }
      .fc-trigger {
        animation: none !important;
        background-position: 50% 50% !important;
      }
      .fc-row-item,
      .fc-speed-item,
      .fc-speed-pill,
      .fc-radial-orb,
      .fc-morph-card,
      .fc-pill-sheet,
      .fc-speed-utils,
      .fc-radial-utils {
        transform: none !important;
        transition: opacity 120ms ease !important;
      }
      .fc-radial-node {
        transition: opacity 120ms ease !important;
      }
    }

    @keyframes fc-pena-gradient-flow {
      0% {
        background-position: 0% 20%;
      }
      35% {
        background-position: 95% 55%;
      }
      70% {
        background-position: 45% 100%;
      }
      100% {
        background-position: 0% 20%;
      }
    }

    /* Shared primary FAB button — animated soothing Pena icon gradient (amber → coral → magenta → violet) */
    .fc-trigger {
      position: relative;
      z-index: 5;
      border: none;
      cursor: pointer;
      color: #ffffff;
      background: linear-gradient(135deg, #f59227 0%, #ee5a6f 30%, #dd428f 58%, #9353d3 85%, #f59227 100%);
      background-size: 260% 260%;
      background-position: 0% 20%;
      animation: fc-pena-gradient-flow 10s ease-in-out infinite;
      box-shadow: 0 10px 24px -4px rgba(221, 66, 143, 0.46), 0 4px 12px -2px rgba(147, 83, 211, 0.34), 0 0 0 1px rgba(255, 255, 255, 0.22) inset;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      font-family: inherit;
      font-weight: 700;
      padding: 0;
      transition: transform var(--fc-dur) var(--fc-ease), opacity 0.22s ease;
    }

    .fc-root.feel-calm .fc-trigger {
      animation-duration: 14s;
    }

    /* Semi-transparent & gradient paused when closed and idle (zero GPU repaint while idle) */
    .fc-root:not(.is-open):not(:hover):not(:focus-within) .fc-trigger {
      opacity: 0.38;
      animation-play-state: paused;
    }

    .fc-root:hover .fc-trigger,
    .fc-root:focus-within .fc-trigger,
    .fc-root.is-open .fc-trigger {
      opacity: 1;
      animation-play-state: running;
    }

    .fc-trigger:hover {
      transform: scale(1.06);
      box-shadow: 0 14px 28px -4px rgba(221, 66, 143, 0.58), 0 6px 14px -2px rgba(245, 146, 39, 0.36), 0 0 0 1px rgba(255, 255, 255, 0.28) inset;
    }

    .fc-trigger:focus-visible,
    .fc-card-close:focus-visible,
    .fc-row-item:focus-visible,
    .fc-util-btn:focus-visible,
    .fc-speed-item:focus-visible,
    .fc-radial-node:focus-visible {
      outline: 2px solid #818cf8;
      outline-offset: 2px;
    }

    .fc-fab-circle {
      width: 54px;
      height: 54px;
      border-radius: 50%;
    }

    .fc-trigger-icon {
      display: inline-flex;
      transition: transform var(--fc-dur) var(--fc-ease);
    }

    .fc-root.is-open .fc-rotate-open .fc-trigger-icon {
      transform: rotate(45deg);
    }

    .fc-root.is-open .fc-trigger.fc-close-tint {
      animation: none;
      background: linear-gradient(135deg, #1e293b 0%, #334155 100%);
      background-size: 100% 100%;
      box-shadow: 0 10px 22px -4px rgba(15, 23, 42, 0.4);
    }

    /* -------------------------------------------------------------------
       PATTERN 1: MORPHING SURFACE CARD
    ------------------------------------------------------------------- */
    .fc-morph-card {
      position: absolute;
      bottom: 0;
      right: 0;
      width: 262px;
      background: var(--fc-surface);
      border: 1px solid var(--fc-border);
      border-radius: 18px;
      box-shadow: var(--fc-shadow);
      padding: 8px;
      transform-origin: bottom right;
      opacity: 0;
      pointer-events: none;
      transform: scale(0.24) translate3d(0, 12px, 0);
      transition: transform var(--fc-dur) var(--fc-ease), opacity calc(var(--fc-dur) * 0.7) ease;
    }

    .fc-root.corner-left .fc-morph-card {
      right: auto;
      left: 0;
      transform-origin: bottom left;
    }

    .fc-root.feel-calm .fc-morph-card {
      transform: scale(0.96);
    }

    .fc-root.is-open .fc-morph-card {
      opacity: 1;
      pointer-events: auto;
      transform: scale(1) translate3d(0, 0, 0);
    }

    .fc-root.style-morph-card.is-open .fc-trigger {
      opacity: 0;
      pointer-events: none;
      transform: scale(0.6);
    }

    .fc-card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 8px 8px;
      border-bottom: 1px solid var(--fc-border);
      margin-bottom: 6px;
    }

    .fc-card-title {
      font-size: 12px;
      font-weight: 700;
      color: var(--fc-muted);
      letter-spacing: 0.03em;
      text-transform: uppercase;
    }

    .fc-card-close {
      border: none;
      background: transparent;
      color: var(--fc-muted);
      width: 26px;
      height: 26px;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }

    .fc-card-close:hover {
      background: var(--fc-surface-hover);
      color: var(--fc-text);
    }

    .fc-row-item {
      width: 100%;
      border: none;
      background: transparent;
      color: var(--fc-text);
      padding: 8px 10px;
      border-radius: 11px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      cursor: pointer;
      font-family: inherit;
      font-size: 13px;
      font-weight: 600;
      text-align: left;
      opacity: 0;
      transform: translate3d(0, 8px, 0);
      transition: background 0.14s ease, opacity 0.22s ease, transform var(--fc-dur) var(--fc-ease);
    }

    .fc-root.feel-calm .fc-row-item {
      transform: none;
    }

    .fc-root.is-open .fc-row-item {
      opacity: 1;
      transform: translate3d(0, 0, 0);
      transition-delay: calc(var(--item-idx) * var(--fc-stagger));
    }

    .fc-row-item:hover {
      background: var(--fc-surface-hover);
    }

    .fc-row-left {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }

    .fc-icon-badge {
      width: 27px;
      height: 27px;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: #ffffff;
      flex-shrink: 0;
    }

    .fc-kbd {
      font-size: 10.5px;
      font-weight: 600;
      color: var(--fc-muted);
      background: var(--fc-surface-hover);
      border: 1px solid var(--fc-border);
      padding: 2px 6px;
      border-radius: 6px;
      flex-shrink: 0;
    }

    /* Footer utility grid (Pin Banner, Disable HL, Switch Side, Hide Here) */
    .fc-footer-utils {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 5px;
      margin-top: 6px;
      padding-top: 6px;
      border-top: 1px solid var(--fc-border);
    }

    .fc-util-btn {
      min-width: 0;
      border: 1px solid var(--fc-border);
      background: var(--fc-surface-hover);
      color: var(--fc-muted);
      border-radius: 8px;
      padding: 5px 7px;
      font-family: inherit;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
    }

    .fc-util-btn:hover {
      color: var(--fc-text);
      border-color: rgba(99, 102, 241, 0.45);
    }

    .fc-util-btn.is-active {
      background: rgba(79, 70, 229, 0.12);
      color: #4f46e5;
      border-color: rgba(79, 70, 229, 0.35);
    }

    /* -------------------------------------------------------------------
       PATTERN 2: LABELED SPEED DIAL STACK
    ------------------------------------------------------------------- */
    .fc-speed-stack {
      position: absolute;
      bottom: 66px;
      right: 5px;
      display: flex;
      flex-direction: column-reverse;
      align-items: flex-end;
      gap: 9px;
      pointer-events: none;
    }

    .fc-root.corner-left .fc-speed-stack {
      right: auto;
      left: 5px;
      align-items: flex-start;
    }

    .fc-speed-item {
      display: flex;
      align-items: center;
      gap: 10px;
      border: none;
      background: transparent;
      cursor: pointer;
      padding: 0;
      opacity: 0;
      transform: translate3d(0, 18px, 0) scale(0.76);
      pointer-events: none;
      transition: transform var(--fc-dur) var(--fc-ease), opacity 0.2s ease;
    }

    .fc-root.corner-left .fc-speed-item {
      flex-direction: row-reverse;
    }

    .fc-root.feel-calm .fc-speed-item {
      transform: scale(0.96);
    }

    .fc-root.is-open .fc-speed-item {
      opacity: 1;
      pointer-events: auto;
      transform: translate3d(0, 0, 0) scale(1);
      transition-delay: calc(var(--item-idx) * var(--fc-stagger));
    }

    .fc-speed-pill {
      background: var(--fc-surface);
      color: var(--fc-text);
      border: 1px solid var(--fc-border);
      box-shadow: 0 6px 16px rgba(15, 23, 42, 0.14);
      padding: 6px 12px;
      border-radius: 999px;
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 600;
      white-space: nowrap;
      transition: transform 0.15s ease, background 0.15s ease;
    }

    .fc-speed-orb {
      width: 42px;
      height: 42px;
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: #ffffff;
      box-shadow: 0 8px 18px rgba(15, 23, 42, 0.22);
      transition: transform 0.16s ease;
    }

    .fc-speed-item:hover .fc-speed-orb {
      transform: scale(1.1);
    }

    .fc-speed-item:hover .fc-speed-pill {
      background: var(--fc-surface-hover);
      transform: translateX(-3px);
    }

    .fc-root.corner-left .fc-speed-item:hover .fc-speed-pill {
      transform: translateX(3px);
    }

    .fc-speed-utils {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      max-width: 240px;
      gap: 5px;
      opacity: 0;
      pointer-events: none;
      transform: translate3d(0, 12px, 0);
      transition: transform var(--fc-dur) var(--fc-ease), opacity 0.2s ease;
    }

    .fc-root.corner-left .fc-speed-utils {
      justify-content: flex-start;
    }

    .fc-root.is-open .fc-speed-utils {
      opacity: 1;
      pointer-events: auto;
      transform: translate3d(0, 0, 0);
    }

    .fc-speed-utils .fc-util-btn {
      background: var(--fc-surface);
      box-shadow: 0 6px 16px rgba(15, 23, 42, 0.14);
      border-radius: 999px;
      padding: 5px 10px;
    }

    /* -------------------------------------------------------------------
       PATTERN 3: RADIAL QUARTER-ARC
    ------------------------------------------------------------------- */
    .fc-radial-layer {
      position: absolute;
      bottom: 27px;
      right: 27px;
      width: 0;
      height: 0;
      pointer-events: none;
    }

    .fc-root.corner-left .fc-radial-layer {
      right: auto;
      left: 27px;
    }

    .fc-radial-node {
      position: absolute;
      left: -21px;
      top: -21px;
      width: 42px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      border: none;
      background: transparent;
      cursor: pointer;
      padding: 0;
      opacity: 0;
      pointer-events: none;
      transform: translate3d(0, 0, 0) scale(0.35);
      transition: transform var(--fc-dur) var(--fc-ease), opacity 0.22s ease;
    }

    .fc-root.feel-calm .fc-radial-node {
      transform: translate3d(var(--rx), var(--ry), 0) scale(0.92);
    }

    .fc-root.is-open .fc-radial-node {
      opacity: 1;
      pointer-events: auto;
      transform: translate3d(var(--rx), var(--ry), 0) scale(1);
      transition-delay: calc(var(--item-idx) * var(--fc-stagger));
    }

    .fc-radial-orb {
      width: 42px;
      height: 42px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #ffffff;
      box-shadow: 0 10px 22px rgba(15, 23, 42, 0.24);
      transition: transform 0.16s ease;
    }

    .fc-radial-node:hover .fc-radial-orb {
      transform: scale(1.13);
    }

    .fc-radial-label {
      background: var(--fc-surface);
      color: var(--fc-text);
      border: 1px solid var(--fc-border);
      font-family: inherit;
      font-size: 10.5px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 999px;
      white-space: nowrap;
      box-shadow: 0 4px 10px rgba(15, 23, 42, 0.14);
    }

    .fc-radial-utils {
      position: absolute;
      bottom: 5px;
      right: 64px;
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      max-width: 240px;
      gap: 5px;
      opacity: 0;
      pointer-events: none;
      transform: translate3d(10px, 0, 0) scale(0.9);
      transition: transform var(--fc-dur) var(--fc-ease), opacity 0.2s ease;
    }

    .fc-root.corner-left .fc-radial-utils {
      right: auto;
      left: 64px;
      justify-content: flex-start;
      transform: translate3d(-10px, 0, 0) scale(0.9);
    }

    .fc-root.is-open .fc-radial-utils {
      opacity: 1;
      pointer-events: auto;
      transform: translate3d(0, 0, 0) scale(1);
    }

    .fc-radial-utils .fc-util-btn {
      background: var(--fc-surface);
      box-shadow: 0 6px 16px rgba(15, 23, 42, 0.14);
      border-radius: 999px;
      padding: 5px 10px;
    }

    /* -------------------------------------------------------------------
       PATTERN 4: EXPANDING CORNER PILL
    ------------------------------------------------------------------- */
    .fc-pill-trigger {
      height: 46px;
      padding: 0 17px 0 14px;
      border-radius: 999px;
      font-size: 13.5px;
    }

    .fc-pill-sheet {
      position: absolute;
      bottom: 56px;
      right: 0;
      width: 248px;
      background: var(--fc-surface);
      border: 1px solid var(--fc-border);
      border-radius: 16px;
      box-shadow: var(--fc-shadow);
      padding: 7px;
      transform-origin: bottom right;
      opacity: 0;
      pointer-events: none;
      transform: translate3d(0, 12px, 0) scale(0.92);
      transition: transform var(--fc-dur) var(--fc-ease), opacity 0.2s ease;
    }

    .fc-root.corner-left .fc-pill-sheet {
      right: auto;
      left: 0;
      transform-origin: bottom left;
    }

    .fc-root.feel-calm .fc-pill-sheet {
      transform: none;
    }

    .fc-root.is-open .fc-pill-sheet {
      opacity: 1;
      pointer-events: auto;
      transform: translate3d(0, 0, 0) scale(1);
    }
  `;

  PenaV2.FLOATING_MENU_CSS = FLOATING_MENU_CSS;
})(typeof window !== 'undefined' ? window : self);
