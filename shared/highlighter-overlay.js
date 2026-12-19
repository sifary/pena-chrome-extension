/**
 * Pena v2 Highlighter Overlay (Shadow DOM + Top Layer, 4 Manifestations)
 * Zero-build MV3 classic script (attaches to window/self.PenaV2)
 */
(function (root) {
  'use strict';

  const PenaV2 = root.PenaV2 || (root.PenaV2 = {});

  const COLORS = PenaV2.V2_COLORS || [
    { key: 'amber',   colorId: 4,  label: 'Amber',   swatch: '#fbbf24', glow: 'rgba(251, 191, 36, 0.55)',  fallbackLight: 'rgba(251, 191, 36, 0.38)', fallbackDark: 'rgba(245, 158, 11, 0.34)' },
    { key: 'emerald', colorId: 3,  label: 'Emerald', swatch: '#34d399', glow: 'rgba(52, 211, 153, 0.55)',  fallbackLight: 'rgba(52, 211, 153, 0.34)', fallbackDark: 'rgba(16, 185, 129, 0.32)' },
    { key: 'sky',     colorId: 1,  label: 'Sky',     swatch: '#38bdf8', glow: 'rgba(56, 189, 248, 0.55)',  fallbackLight: 'rgba(56, 189, 248, 0.34)', fallbackDark: 'rgba(14, 165, 233, 0.34)' },
    { key: 'violet',  colorId: 9,  label: 'Violet',  swatch: '#a78bfa', glow: 'rgba(167, 139, 250, 0.55)', fallbackLight: 'rgba(167, 139, 250, 0.34)', fallbackDark: 'rgba(139, 92, 246, 0.36)' },
    { key: 'rose',    colorId: 8,  label: 'Rose',    swatch: '#fb7185', glow: 'rgba(251, 113, 133, 0.55)', fallbackLight: 'rgba(251, 113, 133, 0.34)', fallbackDark: 'rgba(244, 63, 94, 0.34)' },
    { key: 'slate',   colorId: 11, label: 'Slate',   swatch: '#94a3b8', glow: 'rgba(148, 163, 184, 0.55)', fallbackLight: 'rgba(148, 163, 184, 0.36)', fallbackDark: 'rgba(148, 163, 184, 0.30)' }
  ];
  const COLOR_MAP = PenaV2.V2_COLOR_MAP || Object.fromEntries(COLORS.map((c) => [c.key, c]));

  const ICONS = {
    note: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
    copy: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>',
    check: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
    trash: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>',
    undo: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>',
    censor: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>',
    sticky: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z"/><path d="M15 3v6h6"/></svg>',
    flip: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/></svg>'
  };

  const BLOCKED_SELECTOR = [
    'input',
    'textarea',
    'select',
    'button',
    '[contenteditable]',
    '[role="textbox"]',
    '.CodeMirror',
    '.monaco-editor'
  ].join(',');

  function clamp(val, min, max) {
    return Math.min(Math.max(val, min), max);
  }

  function getMeaningfulRects(range) {
    if (!range) return [];
    try {
      return Array.from(range.getClientRects()).filter((r) => r.width > 0.5 && r.height > 0.5);
    } catch (_) {
      return [];
    }
  }

  function getReadingContainerRight(range) {
    try {
      const node = range.commonAncestorContainer;
      const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
      const container = el?.closest('article, main, [role="main"], .post-content, .article-body') || el?.parentElement;
      const rect = container?.getBoundingClientRect();
      const bounds = range.getBoundingClientRect();
      return rect && rect.width < window.innerWidth * 0.9 ? rect.right : bounds.right;
    } catch (_) {
      return window.innerWidth * 0.72;
    }
  }

  function isSelectionAllowed(sel, scopeEl) {
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return false;
    if (!sel.toString().trim()) return false;
    try {
      const range = sel.getRangeAt(0);
      const node = range.commonAncestorContainer;
      const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
      if (!el) return false;
      if (scopeEl && !scopeEl.contains(el)) return false;
      if (el.closest(BLOCKED_SELECTOR)) return false;
      if (el.closest('[data-ui-chrome="true"], #exl-hl-banner, #pena-highlighter-overlay-host, #pena-floating-corner-host')) {
        return false;
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function copyTextSafe(text) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).catch(() => {});
        return true;
      }
    } catch (_) {
      // Fallback below
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;pointer-events:none;';
      document.body.appendChild(ta);
      const sel = window.getSelection();
      const saved = [];
      for (let i = 0; i < sel.rangeCount; i++) saved.push(sel.getRangeAt(i).cloneRange());
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      sel.removeAllRanges();
      saved.forEach((r) => {
        try { sel.addRange(r); } catch (_) {}
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  const OVERLAY_SHADOW_CSS = `
    :host {
      all: initial !important;
      position: fixed !important;
      inset: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      border: 0 !important;
      overflow: visible !important;
      background: transparent !important;
      pointer-events: none !important;
      z-index: 2147483647 !important;
      display: block !important;
      font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
      font-size: 13px !important;
      line-height: 1.4 !important;
      color: #f4f4f5 !important;
    }
    *, *::before, *::after { box-sizing: border-box; }
    .ext-sandbox {
      all: initial;
      font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 13px;
      line-height: 1.4;
      color: #f4f4f5;
      -webkit-font-smoothing: antialiased;
    }
    .fallback-layer { position: fixed; inset: 0; pointer-events: none; z-index: 5; }
    .fallback-hl-rect { position: fixed; top: 0; left: 0; border-radius: 3px; pointer-events: none; }
    .fallback-hl-rect.has-note { border-bottom: 1.5px dotted rgba(120,113,108,0.7); }

    .ext-popover {
      position: fixed;
      inset: auto;
      top: 0; left: 0;
      margin: 0; padding: 0;
      border: none;
      background: transparent;
      overflow: visible;
      width: auto; height: auto;
      max-width: none; max-height: none;
      pointer-events: none;
      z-index: 2147483647;
    }
    .ext-popover:not(:popover-open).uses-popover,
    .ext-popover.is-hidden-fallback { display: none; }

    .glass-surface {
      background: rgba(18, 22, 34, 0.92);
      backdrop-filter: blur(16px) saturate(140%);
      -webkit-backdrop-filter: blur(16px) saturate(140%);
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow: 0 18px 42px -10px rgba(0,0,0,0.52), 0 4px 12px -2px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.08);
      color: #f8fafc;
      pointer-events: auto;
    }

    .swatch-btn {
      appearance: none;
      border: none;
      padding: 0;
      width: 22px; height: 22px;
      border-radius: 50%;
      cursor: pointer;
      background: var(--swatch);
      transition: transform 150ms cubic-bezier(0.16, 1, 0.3, 1);
      box-shadow: inset 0 1px 1px rgba(255,255,255,0.35), 0 1px 3px rgba(0,0,0,0.35);
      flex-shrink: 0;
    }
    .swatch-btn:hover {
      transform: scale(1.2);
      box-shadow: 0 0 0 2.5px rgba(255,255,255,0.22), 0 0 12px var(--glow);
    }
    .swatch-btn.is-active {
      transform: scale(1.12);
      box-shadow: 0 0 0 2px #131724, 0 0 0 3.6px #ffffff;
    }
    .swatch-btn:focus-visible,
    .radial-swatch:focus-visible,
    .icon-btn:focus-visible,
    .censor-chip:focus-visible,
    .n-btn:focus-visible,
    .stamp-btn:focus-visible,
    .diff-pill-btn:focus-visible,
    .tag-chip-rm:focus-visible {
      outline: 2px solid #818cf8;
      outline-offset: 2px;
    }

    .icon-btn {
      appearance: none;
      border: none;
      background: transparent;
      color: #d4d4d8;
      width: 30px; height: 30px;
      border-radius: 9px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      position: relative;
      padding: 0;
      flex-shrink: 0;
      transition: background-color 120ms ease, color 120ms ease, transform 120ms ease;
    }
    .icon-btn:hover { background: rgba(255,255,255,0.12); color: #ffffff; }
    .icon-btn:active { transform: scale(0.92); }
    .icon-btn.is-active { background: rgba(255,255,255,0.18); color: #ffffff; }
    .icon-btn.is-active-mode { background: rgba(129,140,248,0.28); color: #e0e7ff; }
    .icon-btn.is-success { color: #34d399; background: rgba(52,211,153,0.16); }
    .icon-btn.is-danger:hover { background: rgba(244,63,94,0.18); color: #fb7185; }
    .censor-bar {
      margin-top: 7px; padding-top: 7px; border-top: 1px solid rgba(255,255,255,0.1);
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      font-size: 11px; color: #a1a1aa;
    }
    .censor-chips { display: flex; align-items: center; gap: 4px; }
    .censor-chip {
      appearance: none; border: 1px solid rgba(255,255,255,0.14);
      background: rgba(255,255,255,0.06); color: #d4d4d8;
      border-radius: 999px; padding: 3px 9px; font-size: 11px; font-weight: 600; cursor: pointer;
    }
    .censor-chip:hover { background: rgba(255,255,255,0.14); color: #ffffff; }
    .censor-chip.is-active { background: #6366f1; border-color: #818cf8; color: #ffffff; }

    .note-dot {
      position: absolute;
      top: 5px; right: 5px;
      width: 5.5px; height: 5.5px;
      border-radius: 50%;
      background: #fbbf24;
      box-shadow: 0 0 0 1.5px rgba(18,18,22,0.95);
    }
    .v-div { width: 1px; height: 18px; background: rgba(255,255,255,0.12); margin: 0 3px; flex-shrink: 0; }
    .h-div { height: 1px; width: 20px; background: rgba(255,255,255,0.12); margin: 3px 0; flex-shrink: 0; }

    /* Shared Note Composer */
    .note-composer { display: flex; flex-direction: column; gap: 8px; }
    .note-head { display: flex; align-items: center; justify-content: space-between; font-size: 11.5px; font-weight: 600; color: #a1a1aa; }
    .note-head-l { display: inline-flex; align-items: center; gap: 6px; color: #e4e4e7; }
    .note-color-dot { width: 8px; height: 8px; border-radius: 50%; }
    .note-ta {
      width: 100%; min-height: 70px; max-height: 150px; resize: vertical;
      border-radius: 10px;
      border: 1px solid rgba(255,255,255,0.14);
      background: rgba(255,255,255,0.06);
      color: #ffffff; font-family: inherit; font-size: 12.5px; line-height: 1.48;
      padding: 8px 10px; outline: none;
    }
    .note-ta::placeholder { color: #71717a; }
    .note-ta:focus { border-color: #818cf8; background: rgba(255,255,255,0.09); }
    .note-ta:focus-visible,
    .tag-input:focus-visible { outline: 2px solid #818cf8; outline-offset: 1px; }
    .note-tags-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      padding: 4px 6px;
      border-radius: 8px;
      border: 1px solid rgba(255,255,255,0.12);
      background: rgba(255,255,255,0.04);
    }
    .tag-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(99, 102, 241, 0.24);
      color: #c7d2fe;
      font-size: 10.5px;
      font-weight: 600;
    }
    .tag-chip-rm {
      appearance: none;
      border: none;
      background: transparent;
      color: #c7d2fe;
      cursor: pointer;
      padding: 0;
      font-size: 11px;
      line-height: 1;
    }
    .tag-input {
      flex: 1;
      min-width: 72px;
      border: none;
      background: transparent;
      color: #f8fafc;
      font-family: inherit;
      font-size: 11.5px;
      padding: 2px 4px;
      outline: none;
    }
    .tag-input::placeholder { color: #94a3b8; }
    .diff-drift-pill {
      margin-top: 7px;
      padding: 5px 8px;
      border-radius: 9px;
      background: rgba(251, 191, 36, 0.14);
      border: 1px solid rgba(251, 191, 36, 0.32);
      color: #fde68a;
      font-size: 11px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .diff-pill-btn {
      appearance: none;
      border: 1px solid rgba(251, 191, 36, 0.45);
      background: rgba(251, 191, 36, 0.22);
      color: #fef3c7;
      border-radius: 6px;
      padding: 2px 7px;
      font-size: 10.5px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
    }
    .diff-pill-btn:hover { background: rgba(251, 191, 36, 0.34); }
    .note-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .note-hint { font-size: 10.5px; color: #94a3b8; }
    .note-btns { display: inline-flex; gap: 6px; }
    .n-btn {
      appearance: none; border: none; font-family: inherit;
      font-size: 11.5px; font-weight: 600; padding: 5px 10px; border-radius: 8px; cursor: pointer;
    }
    .n-btn.sec { background: rgba(255,255,255,0.08); color: #cbd5e1; }
    .n-btn.sec:hover { background: rgba(255,255,255,0.15); color: #fff; }
    .n-btn.pri { background: #6366f1; color: #ffffff; }
    .n-btn.pri:hover { background: #4f46e5; }

    /* 1. Morphing Pill */
    .pill-shell {
      position: relative;
      border-radius: 999px;
      padding: 6px 8px;
      opacity: 0;
      transform: translate3d(0, 5px, 0) scale(0.94);
      transition: opacity 90ms ease, transform 90ms ease;
    }
    .pill-shell.is-visible {
      opacity: 1;
      transform: translate3d(0, 0, 0) scale(1);
      transition: opacity 145ms cubic-bezier(0.16, 1, 0.3, 1), transform 145ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .pill-shell.is-tall { border-radius: 16px; padding: 8px 11px; }
    .pill-shell.is-expanded { border-radius: 16px; padding: 10px 12px; width: 288px; }
    .pill-row { display: flex; align-items: center; gap: 6px; }
    .pill-swatches { display: flex; align-items: center; gap: 7px; padding: 0 3px; }
    .pill-note-wrap {
      display: none;
      opacity: 0;
      transform: translate3d(0, -4px, 0);
      transition: opacity 160ms cubic-bezier(0.16, 1, 0.3, 1), transform 160ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .pill-shell.is-expanded .pill-note-wrap {
      display: block;
      opacity: 1;
      transform: translate3d(0, 0, 0);
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px solid rgba(255,255,255,0.1);
    }
    .pill-note-preview {
      margin-top: 6px; padding: 6px 9px; border-radius: 9px;
      background: rgba(255,255,255,0.06); font-size: 11.5px; color: #d4d4d8;
      max-width: 262px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer;
    }
    .pill-caret {
      position: absolute; width: 10px; height: 10px;
      background: rgba(18,18,22,0.95);
      border-right: 1px solid rgba(255,255,255,0.14);
      border-bottom: 1px solid rgba(255,255,255,0.14);
      transform: translateX(-50%) rotate(45deg);
      bottom: -5.5px; left: var(--caret-x, 50%); pointer-events: none;
    }
    .pill-shell.is-below .pill-caret { bottom: auto; top: -5.5px; transform: translateX(-50%) rotate(225deg); }

    /* 2. Radial Wheel */
    .radial-stage {
      position: relative; width: 152px; height: 152px; pointer-events: none;
      opacity: 0; transform: scale(0.86); transition: opacity 90ms ease, transform 90ms ease;
    }
    .radial-stage.is-visible {
      opacity: 1; transform: scale(1);
      transition: opacity 140ms cubic-bezier(0.16, 1, 0.3, 1), transform 150ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .radial-ring {
      position: absolute; left: 50%; top: 50%; width: 100px; height: 100px;
      border-radius: 50%; border: 1px dashed rgba(255,255,255,0.16);
      transform: translate(-50%,-50%) scale(0.75); opacity: 0;
      transition: transform 220ms cubic-bezier(0.16, 1, 0.3, 1), opacity 180ms ease;
    }
    .radial-stage.is-visible .radial-ring { transform: translate(-50%,-50%) scale(1); opacity: 1; }
    .radial-hub {
      position: absolute; left: 50%; top: 50%; width: 50px; height: 50px;
      border-radius: 50%; transform: translate(-50%,-50%);
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 0 0 2px var(--hub-ring, rgba(255,255,255,0.18)), 0 12px 28px rgba(0,0,0,0.45);
      pointer-events: auto; user-select: none;
    }
    .radial-hub-label { font-size: 9.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; }
    .radial-swatch {
      position: absolute; left: 50%; top: 50%; width: 28px; height: 28px;
      border-radius: 50%; border: 2px solid rgba(18,18,22,0.92);
      background: var(--swatch); cursor: pointer; pointer-events: auto; padding: 0;
      opacity: 0; transform: translate3d(-50%,-50%,0) scale(0.25);
      box-shadow: 0 6px 16px rgba(0,0,0,0.38), inset 0 1px 1px rgba(255,255,255,0.4);
      transition: transform 210ms cubic-bezier(0.16, 1, 0.3, 1) var(--delay, 0ms), opacity 150ms ease var(--delay, 0ms);
    }
    .radial-stage.is-visible .radial-swatch {
      opacity: 1;
      transform: translate3d(calc(-50% + var(--tx)), calc(-50% + var(--ty)), 0) scale(1);
    }
    .radial-stage.is-visible .radial-swatch:hover {
      transform: translate3d(calc(-50% + var(--tx)), calc(-50% + var(--ty)), 0) scale(1.24);
      box-shadow: 0 0 0 3px rgba(255,255,255,0.28), 0 0 16px var(--glow);
      transition-delay: 0ms; z-index: 2;
    }
    .radial-stage.is-visible .radial-swatch.is-active {
      box-shadow: 0 0 0 2px #121216, 0 0 0 4px #ffffff;
    }
    .radial-dock {
      position: absolute; left: 50%; top: 152px;
      transform: translate3d(-50%, -6px, 0) scale(0.92);
      border-radius: 999px; padding: 4px 7px;
      display: inline-flex; align-items: center; gap: 3px; opacity: 0;
      transition: opacity 160ms ease 55ms, transform 180ms cubic-bezier(0.16, 1, 0.3, 1) 55ms;
    }
    .radial-dock.is-censor { border-radius: 14px; padding: 6px 10px; }
    .radial-stage.is-visible .radial-dock { opacity: 1; transform: translate3d(-50%, 0, 0) scale(1); }
    .radial-note-drawer {
      position: absolute; left: 50%; top: 196px; width: 266px;
      transform: translate3d(-50%, -6px, 0) scale(0.95);
      border-radius: 15px; padding: 11px 12px; opacity: 0; pointer-events: none;
      transition: opacity 150ms ease, transform 180ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .radial-stage.is-censor .radial-note-drawer { top: 238px; }
    .radial-note-drawer.is-open { opacity: 1; pointer-events: auto; transform: translate3d(-50%, 0, 0) scale(1); }

    /* 3. Margin Rail */
    .ext-popover.is-rail-gliding { transition: transform 230ms cubic-bezier(0.16, 1, 0.3, 1); }
    .rail-wrap {
      position: relative; display: flex; align-items: center;
      opacity: 0; transform: translate3d(8px, 0, 0) scale(0.95);
      transition: opacity 90ms ease, transform 90ms ease;
    }
    .rail-wrap.is-visible {
      opacity: 1; transform: translate3d(0, 0, 0) scale(1);
      transition: opacity 150ms cubic-bezier(0.16, 1, 0.3, 1), transform 160ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .rail-pill { border-radius: 999px; padding: 9px 6px; display: flex; flex-direction: column; align-items: center; gap: 7px; }
    .rail-connector {
      position: fixed; top: 0; left: 0; height: 2px; pointer-events: none; border-radius: 99px; opacity: 0;
      transition: opacity 160ms ease, transform 220ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .rail-connector.is-visible { opacity: 1; }
    .rail-connector-dot {
      position: absolute; left: -3px; top: -2.5px; width: 7px; height: 7px;
      border-radius: 50%; background: inherit; box-shadow: 0 0 10px var(--conn-glow, rgba(251,191,36,0.75));
    }
    .rail-censor-card,
    .rail-note-card {
      position: absolute; top: 50%; width: 262px; border-radius: 15px; padding: 11px 12px;
      opacity: 0; pointer-events: none;
      transition: opacity 150ms ease, transform 180ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .rail-censor-card.side-left,
    .rail-note-card.side-left { right: calc(100% + 10px); transform: translate3d(6px, -50%, 0) scale(0.95); }
    .rail-censor-card.side-right,
    .rail-note-card.side-right { left: calc(100% + 10px); transform: translate3d(-6px, -50%, 0) scale(0.95); }
    .rail-censor-card.is-open,
    .rail-note-card.is-open { opacity: 1; pointer-events: auto; transform: translate3d(0, -50%, 0) scale(1); }

    /* 4. Quick-Stamp Toast */
    .stamp-toast {
      position: relative; border-radius: 13px; padding: 6px 9px; overflow: visible;
      opacity: 0; transform: translate3d(0, 4px, 0) scale(0.95);
      transition: opacity 90ms ease, transform 90ms ease;
    }
    .stamp-toast.is-visible {
      opacity: 1; transform: translate3d(0, 0, 0) scale(1);
      transition: opacity 140ms cubic-bezier(0.16, 1, 0.3, 1), transform 140ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .stamp-row { display: flex; align-items: center; gap: 6px; }
    .stamp-swatches { display: inline-flex; align-items: center; gap: 5px; }
    .stamp-swatches .swatch-btn { width: 17px; height: 17px; }
    .stamp-btn {
      appearance: none; border: none; background: transparent; color: #e4e4e7;
      font-family: inherit; font-size: 11.5px; font-weight: 600;
      padding: 4px 7px; border-radius: 7px; cursor: pointer;
      display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;
    }
    .stamp-btn:hover { background: rgba(255,255,255,0.12); color: #fff; }
    .stamp-btn.is-undo:hover { color: #fb7185; background: rgba(244,63,94,0.16); }
    .stamp-progress-track {
      position: absolute; left: 0; right: 0; bottom: 0; height: 2px;
      border-radius: 0 0 13px 13px; overflow: hidden; pointer-events: none;
    }
    .stamp-progress {
      position: absolute; left: 0; bottom: 0; height: 2px; width: 100%;
      background: var(--stamp-accent, #fbbf24);
      transform-origin: left center; transform: scaleX(1); opacity: 0.88;
    }
    .stamp-progress.is-running { transition: transform 3800ms linear; transform: scaleX(0); }
    .stamp-caret {
      position: absolute; width: 10px; height: 10px;
      background: rgba(18, 22, 34, 0.94);
      border-right: 1px solid rgba(255,255,255,0.14);
      border-bottom: 1px solid rgba(255,255,255,0.14);
      transform: translateX(-50%) rotate(45deg);
      bottom: -5.5px; left: var(--caret-x, 50%); pointer-events: none;
    }
    .stamp-toast.is-below .stamp-caret { bottom: auto; top: -5.5px; transform: translateX(-50%) rotate(225deg); }
    .stamp-note-panel { width: 266px; margin-top: 8px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.1); }

    /* Hover Note Preview */
    .hover-popover {
      position: fixed; inset: auto; top: 0; left: 0; margin: 0; padding: 0;
      border: none; background: transparent; overflow: visible; pointer-events: none; z-index: 2147483646;
    }
    .hover-popover:not(:popover-open).uses-popover,
    .hover-popover.is-hidden-fallback { display: none; }
    .hover-card {
      max-width: 256px; padding: 8px 11px; border-radius: 11px;
      font-size: 12px; line-height: 1.45; color: #f4f4f5;
      opacity: 0; transform: translate3d(0, 4px, 0) scale(0.96);
      transition: opacity 120ms ease, transform 130ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .hover-card.is-visible { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
    .hover-meta {
      display: flex; align-items: center; gap: 6px;
      font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em;
      color: #a1a1aa; margin-bottom: 3px;
    }

    @media (prefers-reduced-motion: reduce) {
      .swatch-btn, .icon-btn, .pill-shell, .pill-note-wrap, .radial-stage, .radial-ring,
      .radial-swatch, .radial-dock, .radial-note-drawer, .ext-popover.is-rail-gliding,
      .rail-wrap, .rail-connector, .rail-censor-card, .rail-note-card, .stamp-toast, .hover-card {
        transition: opacity 120ms ease !important;
      }
      .pill-shell, .radial-stage, .rail-wrap, .stamp-toast, .hover-card {
        transform: none !important;
      }
    }
  `;

  class HighlighterOverlay {
    constructor({ engine, articleEl = null, onUserHighlight = null, onToast = null, onStampColorSync = null, onConvertToSticky = null, onCompareChanges = null }) {
      this.engine = engine;
      this.articleEl = articleEl;
      this.onUserHighlight = onUserHighlight;
      this.onToast = onToast;
      this.onStampColorSync = onStampColorSync;
      this.onConvertToSticky = onConvertToSticky;
      this.onCompareChanges = onCompareChanges;

      this.mode = 'pill';
      this.activeStampColor = 'amber';
      this.colorMeanings = { ...(PenaV2.DEFAULT_COLOR_MEANINGS || {}) };
      this.sitePlacement = 'auto'; // 'auto' | 'below' | 'above'
      this.lastPlacedBelow = false;
      this.draftTags = [];
      this.isOpen = false;
      this.isNoteOpen = false;
      this.session = null;
      this.hideTimer = null;
      this.autoFadeTimer = null;
      this.autoFadePaused = false;
      this.hoveredRecordId = null;
      this.settleTimers = [];
      this.selectionSettleTimer = null;
      this._onStorageChangeBound = null;
      this._onSelectionChangeBound = null;

      this._mountShadow();
      this._bindEvents();
      this._loadColorMeanings();
      this._loadSitePlacement();
    }

    async _loadColorMeanings() {
      try {
        if (typeof PenaV2.getColorMeanings === 'function') {
          this.colorMeanings = await PenaV2.getColorMeanings();
        }
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
          this._onStorageChangeBound = (changes, area) => {
            if (area !== 'sync') return;
            if (changes[PenaV2.COLOR_MEANINGS_KEY || 'exl_color_meanings']) {
              this.colorMeanings = PenaV2.sanitizeColorMeanings
                ? PenaV2.sanitizeColorMeanings(changes[PenaV2.COLOR_MEANINGS_KEY || 'exl_color_meanings'].newValue)
                : { ...(PenaV2.DEFAULT_COLOR_MEANINGS || {}) };
              if (this.isOpen) {
                this._render();
                this.popoverEl.firstElementChild?.classList.add('is-visible');
              }
            }
            const placementKey = PenaV2.POPUP_SITE_PLACEMENT_KEY || 'exl_popup_site_placement';
            if (changes[placementKey]) {
              const host = PenaV2.normalizePlacementHostname
                ? PenaV2.normalizePlacementHostname(window.location.hostname)
                : (window.location.hostname || 'local-file').toLowerCase().replace(/^www\./, '');
              const map = PenaV2.sanitizePopupSitePlacementMap
                ? PenaV2.sanitizePopupSitePlacementMap(changes[placementKey].newValue)
                : (changes[placementKey].newValue || {});
              this.sitePlacement = map[host] || 'auto';
              if (this.isOpen && (this.mode === 'pill' || this.mode === 'stamp')) {
                this._syncFlipButtonState();
                this.reposition();
              }
            }
          };
          chrome.storage.onChanged.addListener(this._onStorageChangeBound);
        }
      } catch (_) {}
    }

    async _loadSitePlacement() {
      try {
        if (typeof PenaV2.getPopupSitePlacement === 'function') {
          this.sitePlacement = await PenaV2.getPopupSitePlacement(window.location.hostname);
        }
      } catch (_) {
        this.sitePlacement = 'auto';
      }
    }

    _placementButtonTitle() {
      if (this.sitePlacement === 'below') {
        return 'Pinned below selection on this site (Click to move above · Shift+Click for Auto)';
      }
      if (this.sitePlacement === 'above') {
        return 'Pinned above selection on this site (Click to move below · Shift+Click for Auto)';
      }
      return this.lastPlacedBelow
        ? 'Placement: Auto (flipped below to avoid site popup · Click to pin above)'
        : 'Placement: Auto (Click to flip below selection on this site)';
    }

    _syncFlipButtonState() {
      const btn = this.popoverEl?.querySelector('[data-action="flip-placement"]');
      if (!btn) return;
      btn.classList.toggle('is-active-mode', this.sitePlacement !== 'auto');
      btn.title = this._placementButtonTitle();
      btn.setAttribute('aria-pressed', String(this.sitePlacement !== 'auto'));
    }

    async _flipPlacement(shiftReset = false) {
      if (!this.isOpen) return;
      let nextPref;
      if (shiftReset) {
        nextPref = 'auto';
      } else {
        nextPref = this.lastPlacedBelow ? 'above' : 'below';
      }
      this.sitePlacement = nextPref;
      try {
        if (typeof PenaV2.savePopupSitePlacement === 'function') {
          await PenaV2.savePopupSitePlacement(window.location.hostname, nextPref);
        }
      } catch (_) {}
      this._syncFlipButtonState();
      this.reposition();
      if (this.onToast) {
        const msg = nextPref === 'auto'
          ? 'Selection bar: Auto-avoid site popups'
          : (nextPref === 'below' ? 'Selection bar pinned below text on this site' : 'Selection bar pinned above text on this site');
        this.onToast(msg);
      }
    }

    setColorMeanings(map) {
      this.colorMeanings = PenaV2.sanitizeColorMeanings
        ? PenaV2.sanitizeColorMeanings(map)
        : { ...(PenaV2.DEFAULT_COLOR_MEANINGS || {}), ...(map || {}) };
    }

    _colorTitle(color) {
      if (typeof PenaV2.getColorTooltip === 'function') {
        return PenaV2.getColorTooltip(color.key, this.colorMeanings);
      }
      return color.label;
    }

    _mountShadow() {
      const existing = document.getElementById('pena-highlighter-overlay-host');
      if (existing) existing.remove();

      this.host = document.createElement('div');
      this.host.id = 'pena-highlighter-overlay-host';
      this.host.setAttribute('data-ui-chrome', 'true');
      this.host.style.cssText = 'all:initial !important;position:fixed !important;inset:0 !important;margin:0 !important;padding:0 !important;border:0 !important;overflow:visible !important;background:transparent !important;z-index:2147483647 !important;pointer-events:none !important;';
      (document.documentElement || document.body).appendChild(this.host);

      this.shadow = this.host.attachShadow({ mode: 'open' });
      const probe = document.createElement('div');
      this.supportsTopLayer = typeof probe.showPopover === 'function';

      const style = document.createElement('style');
      style.textContent = OVERLAY_SHADOW_CSS;
      this.shadow.appendChild(style);

      this.sandbox = document.createElement('div');
      this.sandbox.className = 'ext-sandbox';
      this.shadow.appendChild(this.sandbox);

      this.fallbackLayer = document.createElement('div');
      this.fallbackLayer.className = 'fallback-layer';
      this.sandbox.appendChild(this.fallbackLayer);
      if (this.engine && typeof this.engine.attachFallbackLayer === 'function') {
        this.engine.attachFallbackLayer(this.fallbackLayer);
      }

      this.railConnector = document.createElement('div');
      this.railConnector.className = 'rail-connector';
      this.railConnector.innerHTML = '<span class="rail-connector-dot"></span>';
      this.sandbox.appendChild(this.railConnector);

      this.popoverEl = document.createElement('div');
      this.popoverEl.className = 'ext-popover' + (this.supportsTopLayer ? ' uses-popover' : ' is-hidden-fallback');
      if (this.supportsTopLayer) this.popoverEl.setAttribute('popover', 'manual');
      this.sandbox.appendChild(this.popoverEl);

      this.hoverPopoverEl = document.createElement('div');
      this.hoverPopoverEl.className = 'hover-popover' + (this.supportsTopLayer ? ' uses-popover' : ' is-hidden-fallback');
      if (this.supportsTopLayer) this.hoverPopoverEl.setAttribute('popover', 'manual');
      this.hoverCardEl = document.createElement('div');
      this.hoverCardEl.className = 'hover-card glass-surface';
      this.hoverPopoverEl.appendChild(this.hoverCardEl);
      this.sandbox.appendChild(this.hoverPopoverEl);
    }

    ensureMounted() {
      if (this.host && !this.host.isConnected) {
        (document.documentElement || document.body).appendChild(this.host);
      }
    }

    _bindEvents() {
      this.popoverEl.addEventListener('pointerdown', (e) => {
        if (e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT')) return;
        e.preventDefault();
      });

      this.popoverEl.addEventListener('pointerenter', () => {
        if (this.mode === 'stamp') {
          this.autoFadePaused = true;
          clearTimeout(this.autoFadeTimer);
          const bar = this.popoverEl.querySelector('.stamp-progress');
          if (bar) {
            bar.classList.remove('is-running');
            bar.style.transform = 'scaleX(1)';
          }
        }
      });

      this.popoverEl.addEventListener('pointerleave', () => {
        if (this.mode === 'stamp' && this.isOpen && !this.isNoteOpen) {
          this.autoFadePaused = false;
          this._startStampFade();
        }
      });

      this.popoverEl.addEventListener('pointerover', (e) => {
        const sw = e.target.closest('.radial-swatch');
        if (!sw) return;
        const c = COLOR_MAP[sw.dataset.color];
        const hub = this.popoverEl.querySelector('.radial-hub');
        const lbl = this.popoverEl.querySelector('.radial-hub-label');
        if (hub && c) hub.style.setProperty('--hub-ring', c.swatch);
        if (lbl && c) {
          lbl.textContent = c.label;
          lbl.style.color = c.swatch;
        }
      });

      this.popoverEl.addEventListener('pointerout', (e) => {
        if (!e.target.closest('.radial-swatch')) return;
        const rec = this.session?.recordId ? this.engine.getById(this.session.recordId) : null;
        const c = rec ? COLOR_MAP[rec.colorKey] : null;
        const hub = this.popoverEl.querySelector('.radial-hub');
        const lbl = this.popoverEl.querySelector('.radial-hub-label');
        if (hub) hub.style.setProperty('--hub-ring', c ? c.swatch : 'rgba(255,255,255,0.18)');
        if (lbl) {
          lbl.textContent = c ? c.label : 'Pick';
          lbl.style.color = c ? c.swatch : '#e4e4e7';
        }
      });

      this.popoverEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-action]');
        if (!btn || !this.session) return;
        const act = btn.dataset.action;
        if (act === 'color') this._pickColor(btn.dataset.color);
        else if (act === 'censor') this._toggleCensor();
        else if (act === 'censor-mode') this._setCensorMode(btn.dataset.censorMode);
        else if (act === 'toggle-note') this._toggleNote();
        else if (act === 'save-note') this._saveNote();
        else if (act === 'to-sticky') this._convertNoteToSticky();
        else if (act === 'cancel-note') this._closeNote();
        else if (act === 'copy') this._copy(btn);
        else if (act === 'delete' || act === 'undo') this._delete();
        else if (act === 'remove-tag') this._removeDraftTag(btn.dataset.tag);
        else if (act === 'compare-diff') this._compareChanges();
        else if (act === 'flip-placement') this._flipPlacement(Boolean(e.shiftKey));
      });

      this._onSelectionChangeBound = () => {
        if (!this.isOpen || this.isNoteOpen || (this.mode !== 'pill' && this.mode !== 'stamp')) return;
        clearTimeout(this.selectionSettleTimer);
        this.selectionSettleTimer = setTimeout(() => {
          if (!this.isOpen || this.isNoteOpen) return;
          this.reposition();
          this._repromoteTopLayerIfNeeded();
        }, 90);
      };
      document.addEventListener('selectionchange', this._onSelectionChangeBound);

      this.popoverEl.addEventListener('keydown', (e) => {
        if (e.target.classList.contains('tag-input')) {
          e.stopPropagation();
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            this._commitDraftTagInput(e.target);
          } else if (e.key === 'Backspace' && !e.target.value && this.draftTags.length > 0) {
            this.draftTags.pop();
            this._syncTagChipsDOM();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            this._closeNote();
          }
          return;
        }
        if (!e.target.classList.contains('note-ta')) return;
        e.stopPropagation();
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault();
          this._saveNote();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          this._closeNote();
        }
      });
    }

    setMode(mode) {
      if (!mode) return;
      this.mode = mode;
      this.hide(true);
    }

    setStampColor(colorKey) {
      if (COLOR_MAP[colorKey]) {
        this.activeStampColor = colorKey;
      }
    }

    async open({ range, text, recordId = null, pointer = null }) {
      this.ensureMounted();
      clearTimeout(this.hideTimer);
      clearTimeout(this.autoFadeTimer);
      this.hideHoverNote();

      const wasOpenInRail = this.isOpen && this.mode === 'rail';
      this.session = { range: range.cloneRange(), text: String(text || '').trim(), recordId, pointer };

      if (this.mode === 'stamp' && !recordId) {
        const created = await Promise.resolve(
          this.engine.create({
            range: this.session.range,
            text: this.session.text,
            colorKey: this.activeStampColor
          })
        );
        if (!this.session || !created) return;
        this.session.recordId = created.id;
        if (created.range) this.session.range = created.range;
        try { window.getSelection().removeAllRanges(); } catch (_) {}
        if (this.onUserHighlight) this.onUserHighlight();
      }

      this.isNoteOpen = false;
      this.isOpen = true;
      this._render();
      this._showLayer(this.popoverEl);
      this.popoverEl.classList.toggle('is-rail-gliding', wasOpenInRail);
      this.reposition();
      this._scheduleSettledChecks();

      requestAnimationFrame(() => {
        const rootEl = this.popoverEl.firstElementChild;
        if (rootEl) rootEl.classList.add('is-visible');
        if (this.mode === 'rail') this.railConnector.classList.add('is-visible');
        if (this.mode === 'stamp') this._startStampFade();
      });
    }

    _clearSettledChecks() {
      if (Array.isArray(this.settleTimers)) {
        this.settleTimers.forEach((t) => clearTimeout(t));
        this.settleTimers = [];
      }
      clearTimeout(this.selectionSettleTimer);
      this.selectionSettleTimer = null;
    }

    _scheduleSettledChecks() {
      this._clearSettledChecks();
      if (this.mode !== 'pill' && this.mode !== 'stamp') return;
      [90, 220].forEach((delay) => {
        const t = setTimeout(() => {
          if (!this.isOpen || !this.session || this.isNoteOpen) return;
          this.reposition();
          this._repromoteTopLayerIfNeeded();
        }, delay);
        this.settleTimers.push(t);
      });
    }

    hide(immediate = false) {
      clearTimeout(this.autoFadeTimer);
      clearTimeout(this.hideTimer);
      this._clearSettledChecks();
      if (!this.isOpen && !immediate) return;

      this.isOpen = false;
      this.isNoteOpen = false;
      this.session = null;
      this.railConnector.classList.remove('is-visible');

      const rootEl = this.popoverEl.firstElementChild;
      if (rootEl && !immediate) {
        rootEl.classList.remove('is-visible');
        this.hideTimer = setTimeout(() => {
          this._hideLayer(this.popoverEl);
          this.popoverEl.replaceChildren();
        }, 105);
      } else {
        this._hideLayer(this.popoverEl);
        this.popoverEl.replaceChildren();
      }
    }

    destroy() {
      this.hide(true);
      this.hideHoverNote();
      if (this._onSelectionChangeBound) {
        document.removeEventListener('selectionchange', this._onSelectionChangeBound);
        this._onSelectionChangeBound = null;
      }
      if (this._onStorageChangeBound && typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
        try { chrome.storage.onChanged.removeListener(this._onStorageChangeBound); } catch (_) {}
        this._onStorageChangeBound = null;
      }
      if (this.host && this.host.isConnected) {
        this.host.remove();
      }
    }

    _showLayer(el) {
      if (this.supportsTopLayer) {
        try {
          if (!el.matches(':popover-open')) el.showPopover();
        } catch (_) {
          el.classList.remove('is-hidden-fallback');
        }
      } else {
        el.classList.remove('is-hidden-fallback');
      }
    }

    _hideLayer(el) {
      if (this.supportsTopLayer) {
        try {
          if (el.matches(':popover-open')) el.hidePopover();
        } catch (_) {
          el.classList.add('is-hidden-fallback');
        }
      } else {
        el.classList.add('is-hidden-fallback');
      }
    }

    _repromoteTopLayerIfNeeded() {
      if (!this.supportsTopLayer || !this.isOpen || !this.popoverEl) return;
      try {
        if (!this.popoverEl.matches(':popover-open')) return;
        const activeInShadow = this.shadow?.activeElement;
        if (activeInShadow && (activeInShadow.tagName === 'TEXTAREA' || activeInShadow.tagName === 'INPUT')) {
          return;
        }
        const hostTopLayers = document.querySelectorAll(':popover-open, dialog[open]');
        let hasExternalTopLayer = false;
        for (let i = 0; i < hostTopLayers.length; i++) {
          if (!this._isPenaElement(hostTopLayers[i])) {
            hasExternalTopLayer = true;
            break;
          }
        }
        if (hasExternalTopLayer) {
          this.popoverEl.hidePopover();
          this.popoverEl.showPopover();
        }
      } catch (_) {}
    }

    _isPenaElement(el) {
      if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
      const id = el.id || '';
      if (
        id === 'pena-highlighter-overlay-host' ||
        id === 'pena-floating-corner-host' ||
        id === 'exl-hl-banner' ||
        id === 'exl-annotation-modal' ||
        id.startsWith('pena-')
      ) {
        return true;
      }
      if (el.dataset?.uiChrome === 'true') return true;
      return Boolean(el.closest?.('#pena-highlighter-overlay-host, #pena-floating-corner-host, #exl-hl-banner, #exl-annotation-modal, [data-ui-chrome="true"]'));
    }

    _rectsIntersect(a, b, pad = 6) {
      return (
        a.left < b.right + pad &&
        a.right > b.left - pad &&
        a.top < b.bottom + pad &&
        a.bottom > b.top - pad
      );
    }

    _findFloatingObstacle(el, rangeAncestor, vw) {
      let cur = el;
      let depth = 0;
      while (cur && cur !== document.body && cur !== document.documentElement && depth < 14) {
        depth += 1;
        if (this._isPenaElement(cur)) return null;
        if (rangeAncestor && (cur === rangeAncestor || cur.contains(rangeAncestor))) {
          return null;
        }
        let cs;
        try {
          cs = window.getComputedStyle(cur);
        } catch (_) {
          cur = cur.parentElement;
          continue;
        }
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') < 0.05) {
          cur = cur.parentElement;
          continue;
        }
        const pos = cs.position;
        let isTopLayer = false;
        try {
          isTopLayer = Boolean(cur.matches?.(':popover-open, dialog[open]'));
        } catch (_) {}

        if (isTopLayer || pos === 'fixed' || pos === 'absolute' || pos === 'sticky' || pos === '-webkit-sticky') {
          const r = cur.getBoundingClientRect();
          if (r.width >= 24 && r.height >= 18) {
            if (r.width <= Math.min(620, vw * 0.88) && r.height <= 160) {
              return { el: cur, rect: r, kind: 'popup' };
            }
            if ((pos === 'fixed' || pos === 'sticky' || pos === '-webkit-sticky') && r.top <= 16 && r.height <= 130 && r.width >= vw * 0.5) {
              return { el: cur, rect: r, kind: 'header' };
            }
          }
        }
        cur = cur.parentElement;
      }
      return null;
    }

    _detectSelectionCollision(candidateRect, range) {
      try {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const rangeNode = range?.commonAncestorContainer;
        const rangeAncestor = rangeNode
          ? (rangeNode.nodeType === Node.ELEMENT_NODE ? rangeNode : rangeNode.parentElement)
          : null;
        const hits = new Map();

        const consider = (obs) => {
          if (!obs || !obs.el || !obs.rect) return;
          if (!this._rectsIntersect(candidateRect, obs.rect, 6)) return;
          if (!hits.has(obs.el)) hits.set(obs.el, obs);
        };

        // Pass 1: Sample points across candidate popover box via elementsFromPoint
        if (typeof document.elementsFromPoint === 'function') {
          const xs = [
            candidateRect.left + 12,
            candidateRect.left + candidateRect.width * 0.25,
            candidateRect.left + candidateRect.width * 0.5,
            candidateRect.left + candidateRect.width * 0.75,
            candidateRect.right - 12
          ];
          const ys = [
            candidateRect.top + candidateRect.height * 0.45,
            candidateRect.bottom - 5
          ];
          for (let yi = 0; yi < ys.length; yi++) {
            const py = clamp(ys[yi], 1, Math.max(1, vh - 2));
            for (let xi = 0; xi < xs.length; xi++) {
              const px = clamp(xs[xi], 1, Math.max(1, vw - 2));
              const stack = document.elementsFromPoint(px, py) || [];
              for (let si = 0; si < Math.min(stack.length, 6); si++) {
                const node = stack[si];
                if (this._isPenaElement(node)) continue;
                const obs = this._findFloatingObstacle(node, rangeAncestor, vw);
                if (obs) {
                  consider(obs);
                  break;
                }
              }
            }
          }
        }

        // Pass 2: Explicit Top-Layer & semantic selection toolbar scan (handles pointer-events:none wrappers)
        const selector = ':popover-open, dialog[open], [role="toolbar"], [role="menu"], [data-testid*="popover" i], [data-testid*="toolbar" i], [class*="highlightMenu" i], [class*="selection-popover" i]';
        const specialNodes = document.querySelectorAll(selector);
        for (let i = 0; i < specialNodes.length; i++) {
          const el = specialNodes[i];
          if (this._isPenaElement(el)) continue;
          const obs = this._findFloatingObstacle(el, rangeAncestor, vw);
          if (obs) consider(obs);
        }

        if (hits.size === 0) return null;
        let best = null;
        for (const obs of hits.values()) {
          if (!best || (obs.kind === 'popup' && best.kind !== 'popup')) {
            best = obs;
          }
        }
        return best;
      } catch (_) {
        return null;
      }
    }

    _esc(str) {
      return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    _censorBarHTML(censorMode) {
      return `
        <div class="censor-bar">
          <span>Censor</span>
          <div class="censor-chips">
            <button type="button" class="censor-chip ${censorMode === 'blur' ? 'is-active' : ''}" data-action="censor-mode" data-censor-mode="blur">Blur</button>
            <button type="button" class="censor-chip ${censorMode === 'solid' ? 'is-active' : ''}" data-action="censor-mode" data-censor-mode="solid">Solid</button>
            <button type="button" class="censor-chip ${censorMode === 'bg-match' ? 'is-active' : ''}" data-action="censor-mode" data-censor-mode="bg-match" title="Solid color matching page background">Match BG</button>
          </div>
        </div>
      `;
    }

    _driftPillHTML(rec) {
      if (!rec || rec.anchorStatus !== 'changed') return '';
      const dateStr = rec.timestamp ? new Date(rec.timestamp).toLocaleDateString() : 'capture';
      return `
        <div class="diff-drift-pill">
          <span>Passage changed since ${this._esc(dateStr)}</span>
          <button type="button" class="diff-pill-btn" data-action="compare-diff">Compare</button>
        </div>
      `;
    }

    _renderTagChipsMarkup(tags) {
      return (tags || []).map((t) =>
        `<span class="tag-chip">#${this._esc(t)}<button type="button" class="tag-chip-rm" data-action="remove-tag" data-tag="${this._esc(t)}" aria-label="Remove tag ${this._esc(t)}">×</button></span>`
      ).join('');
    }

    _noteHTML(activeColorKey, noteText, isEdit = false, tags = []) {
      const c = COLOR_MAP[activeColorKey || this.activeStampColor] || COLORS[0];
      const meaning = typeof PenaV2.getColorMeaningLabel === 'function'
        ? PenaV2.getColorMeaningLabel(c.key, this.colorMeanings)
        : c.label;
      return `
        <div class="note-composer">
          <div class="note-head">
            <span class="note-head-l">
              <span class="note-color-dot" style="background:${c.swatch};"></span>
              <span>${noteText ? 'Edit Note' : 'Add Note'} · ${this._esc(meaning)}</span>
            </span>
            <span class="note-hint">⌘/Ctrl + Enter</span>
          </div>
          <textarea class="note-ta" placeholder="Jot down a quick thought...">${this._esc(noteText || '')}</textarea>
          <div class="note-tags-row" data-role="tag-row">
            ${this._renderTagChipsMarkup(tags)}
            <input type="text" class="tag-input" placeholder="+ #tag (Enter)" aria-label="Add highlight tag">
          </div>
          <div class="note-foot">
            <span class="note-hint">Esc to cancel</span>
            <div class="note-btns">
              ${(noteText || isEdit) ? `<button type="button" class="n-btn sec" data-action="to-sticky" style="display:inline-flex;align-items:center;gap:4px;" title="Create a Sticky Note from this highlight note">${ICONS.sticky}<span>Sticky</span></button>` : ''}
              <button type="button" class="n-btn sec" data-action="cancel-note">Cancel</button>
              <button type="button" class="n-btn pri" data-action="save-note">Save</button>
            </div>
          </div>
        </div>
      `;
    }

    _syncTagChipsDOM() {
      const row = this.popoverEl.querySelector('[data-role="tag-row"]');
      if (!row) return;
      const input = row.querySelector('.tag-input');
      const val = input ? input.value : '';
      row.innerHTML = `${this._renderTagChipsMarkup(this.draftTags)}<input type="text" class="tag-input" placeholder="+ #tag (Enter)" aria-label="Add highlight tag">`;
      const newInput = row.querySelector('.tag-input');
      if (newInput) {
        newInput.value = val;
        newInput.focus();
      }
    }

    _commitDraftTagInput(inputEl) {
      if (!inputEl) return;
      const added = PenaV2.normalizeTags ? PenaV2.normalizeTags(inputEl.value) : [];
      if (added.length) {
        this.draftTags = PenaV2.normalizeTags([...this.draftTags, ...added]);
        inputEl.value = '';
        this._syncTagChipsDOM();
      }
    }

    _removeDraftTag(tag) {
      this.draftTags = (this.draftTags || []).filter((t) => t !== tag);
      this._syncTagChipsDOM();
    }

    _compareChanges() {
      if (!this.session?.recordId) return;
      const rec = this.engine.getById ? this.engine.getById(this.session.recordId) : null;
      if (!rec) return;
      if (typeof this.onCompareChanges === 'function') {
        this.onCompareChanges(rec);
        this.hide(true);
        return;
      }
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({
          type: 'OPEN_SIDEPANEL',
          tab: 'highlights',
          payload: { compareHighlightId: rec.id }
        }).catch(() => {});
        this.hide(true);
      }
    }

    _render() {
      if (!this.session) return;
      const rec = this.session.recordId ? this.engine.getById(this.session.recordId) : null;
      const activeColorKey = rec ? rec.colorKey : null;
      const hasNote = Boolean(rec && rec.note);
      const isEdit = Boolean(rec);
      const isCensor = Boolean(rec && rec.intent === 'censor');
      const censorMode = (rec && rec.censorMode) || 'blur';
      const noteText = rec ? rec.note : '';
      const recTags = Array.isArray(rec?.tags) ? rec.tags : [];
      if (!this.isNoteOpen) {
        this.draftTags = [...recTags];
      }
      const driftHtml = this._driftPillHTML(rec);

      if (this.mode === 'pill') {
        const dots = COLORS.map((c) => `<button type="button" class="swatch-btn ${!isCensor && activeColorKey === c.key ? 'is-active' : ''}" data-action="color" data-color="${c.key}" title="${this._esc(this._colorTitle(c))}" style="--swatch:${c.swatch};--glow:${c.glow};"></button>`).join('');
        this.popoverEl.innerHTML = `
          <div class="pill-shell glass-surface ${this.isNoteOpen ? 'is-expanded' : (isCensor || hasNote || driftHtml ? 'is-tall' : '')}">
            <div class="pill-row">
              <div class="pill-swatches">${dots}</div>
              <span class="v-div"></span>
              <button type="button" class="icon-btn ${isCensor ? 'is-active-mode' : ''}" data-action="censor" title="Blur / Solid Censor Text">${ICONS.censor}</button>
              <button type="button" class="icon-btn ${this.isNoteOpen ? 'is-active' : ''}" data-action="toggle-note" title="Add/Edit Note & Tags">${ICONS.note}${(hasNote || recTags.length) ? '<span class="note-dot"></span>' : ''}</button>
              ${hasNote ? `<button type="button" class="icon-btn" data-action="to-sticky" title="Create Sticky Note from this highlight note">${ICONS.sticky}</button>` : ''}
              <button type="button" class="icon-btn" data-action="copy" title="Copy">${ICONS.copy}</button>
              <button type="button" class="icon-btn ${this.sitePlacement !== 'auto' ? 'is-active-mode' : ''}" data-action="flip-placement" aria-label="Flip selection bar above or below text" aria-pressed="${this.sitePlacement !== 'auto'}" title="${this._esc(this._placementButtonTitle())}">${ICONS.flip}</button>
              ${isEdit ? `<button type="button" class="icon-btn is-danger" data-action="delete" title="Delete">${ICONS.trash}</button>` : ''}
            </div>
            ${isCensor ? this._censorBarHTML(censorMode) : ''}
            ${driftHtml}
            ${hasNote && !this.isNoteOpen ? `<div class="pill-note-preview" style="display:flex;align-items:center;justify-content:space-between;gap:6px;"><span data-action="toggle-note" style="flex:1;cursor:pointer;">“${this._esc(noteText)}”</span><button type="button" class="icon-btn" data-action="to-sticky" style="width:24px;height:24px;flex-shrink:0;" title="Create Sticky Note from this highlight note">${ICONS.sticky}</button></div>` : ''}
            <div class="pill-note-wrap">${this._noteHTML(activeColorKey, noteText, isEdit, this.draftTags)}</div>
            <div class="pill-caret"></div>
          </div>
        `;
      } else if (this.mode === 'radial') {
        const radius = 48;
        const ac = activeColorKey ? COLOR_MAP[activeColorKey] : null;
        const dots = COLORS.map((c, i) => {
          const rad = ((-90 + i * 60) * Math.PI) / 180;
          return `<button type="button" class="radial-swatch ${!isCensor && activeColorKey === c.key ? 'is-active' : ''}" data-action="color" data-color="${c.key}" title="${this._esc(this._colorTitle(c))}" style="--swatch:${c.swatch};--glow:${c.glow};--tx:${(Math.cos(rad) * radius).toFixed(1)}px;--ty:${(Math.sin(rad) * radius).toFixed(1)}px;--delay:${i * 22}ms;"></button>`;
        }).join('');
        this.popoverEl.innerHTML = `
          <div class="radial-stage ${isCensor ? 'is-censor' : ''}">
            <div class="radial-ring"></div>
            <div class="radial-hub glass-surface" style="--hub-ring:${isCensor ? '#818cf8' : (ac ? ac.swatch : 'rgba(255,255,255,0.18)')};">
              <span class="radial-hub-label" style="color:${isCensor ? '#c7d2fe' : (ac ? ac.swatch : '#e4e4e7')};">${isCensor ? 'Censor' : (ac ? ac.label : 'Pick')}</span>
            </div>
            ${dots}
            <div class="radial-dock glass-surface ${isCensor ? 'is-censor' : ''}" style="flex-direction:column;gap:4px;">
              <div style="display:flex;align-items:center;gap:4px;">
                <button type="button" class="icon-btn ${isCensor ? 'is-active-mode' : ''}" data-action="censor" title="Blur / Solid Censor Text">${ICONS.censor}</button>
                <button type="button" class="icon-btn ${this.isNoteOpen ? 'is-active' : ''}" data-action="toggle-note" title="Add/Edit Note & Tags">${ICONS.note}${(hasNote || recTags.length) ? '<span class="note-dot"></span>' : ''}</button>
                ${hasNote ? `<button type="button" class="icon-btn" data-action="to-sticky" title="Create Sticky Note from this highlight note">${ICONS.sticky}</button>` : ''}
                <button type="button" class="icon-btn" data-action="copy" title="Copy">${ICONS.copy}</button>
                ${isEdit ? `<button type="button" class="icon-btn is-danger" data-action="delete" title="Delete">${ICONS.trash}</button>` : ''}
              </div>
              ${isCensor ? this._censorBarHTML(censorMode) : ''}
              ${driftHtml}
            </div>
            <div class="radial-note-drawer glass-surface ${this.isNoteOpen ? 'is-open' : ''}">${this._noteHTML(activeColorKey, noteText, isEdit, this.draftTags)}</div>
          </div>
        `;
      } else if (this.mode === 'rail') {
        const dots = COLORS.map((c) => `<button type="button" class="swatch-btn ${!isCensor && activeColorKey === c.key ? 'is-active' : ''}" data-action="color" data-color="${c.key}" title="${this._esc(this._colorTitle(c))}" style="--swatch:${c.swatch};--glow:${c.glow};"></button>`).join('');
        this.popoverEl.innerHTML = `
          <div class="rail-wrap">
            <div class="rail-pill glass-surface">
              ${dots}
              <span class="h-div"></span>
              <button type="button" class="icon-btn ${isCensor ? 'is-active-mode' : ''}" data-action="censor" title="Blur / Solid Censor Text">${ICONS.censor}</button>
              <button type="button" class="icon-btn ${this.isNoteOpen ? 'is-active' : ''}" data-action="toggle-note" title="Add/Edit Note & Tags">${ICONS.note}${(hasNote || recTags.length) ? '<span class="note-dot"></span>' : ''}</button>
              ${hasNote ? `<button type="button" class="icon-btn" data-action="to-sticky" title="Create Sticky Note from this highlight note">${ICONS.sticky}</button>` : ''}
              <button type="button" class="icon-btn" data-action="copy" title="Copy">${ICONS.copy}</button>
              ${isEdit ? `<button type="button" class="icon-btn is-danger" data-action="delete" title="Delete">${ICONS.trash}</button>` : ''}
            </div>
            ${isCensor && !this.isNoteOpen ? `<div class="rail-censor-card glass-surface side-left is-open" style="width:auto;padding:7px 10px;">${this._censorBarHTML(censorMode)}</div>` : ''}
            <div class="rail-note-card glass-surface side-left ${this.isNoteOpen ? 'is-open' : ''}">${isCensor ? this._censorBarHTML(censorMode) : ''}${driftHtml}${this._noteHTML(activeColorKey, noteText, isEdit, this.draftTags)}</div>
          </div>
        `;
      } else if (this.mode === 'stamp') {
        const ac = COLOR_MAP[activeColorKey || this.activeStampColor] || COLORS[0];
        const dots = COLORS.map((c) => `<button type="button" class="swatch-btn ${!isCensor && (activeColorKey || this.activeStampColor) === c.key ? 'is-active' : ''}" data-action="color" data-color="${c.key}" title="${this._esc(this._colorTitle(c))}" style="--swatch:${c.swatch};--glow:${c.glow};"></button>`).join('');
        this.popoverEl.innerHTML = `
          <div class="stamp-toast glass-surface" style="--stamp-accent:${ac.swatch};">
            <div class="stamp-row">
              <div class="stamp-swatches">${dots}</div>
              <span class="v-div"></span>
              <button type="button" class="icon-btn ${isCensor ? 'is-active-mode' : ''}" data-action="censor" title="Blur / Solid Censor Text">${ICONS.censor}</button>
              <button type="button" class="stamp-btn" data-action="toggle-note">${ICONS.note}<span>${hasNote ? 'Note' : '+ Note'}</span></button>
              ${hasNote ? `<button type="button" class="icon-btn" data-action="to-sticky" title="Create Sticky Note from this highlight note">${ICONS.sticky}</button>` : ''}
              <button type="button" class="stamp-btn is-undo" data-action="undo">${ICONS.undo}<span>Undo</span></button>
              <button type="button" class="icon-btn ${this.sitePlacement !== 'auto' ? 'is-active-mode' : ''}" data-action="flip-placement" aria-label="Flip selection bar above or below text" aria-pressed="${this.sitePlacement !== 'auto'}" title="${this._esc(this._placementButtonTitle())}">${ICONS.flip}</button>
            </div>
            ${isCensor ? this._censorBarHTML(censorMode) : ''}
            ${driftHtml}
            ${this.isNoteOpen ? `<div class="stamp-note-panel">${this._noteHTML(activeColorKey, noteText, isEdit, this.draftTags)}</div>` : ''}
            <div class="stamp-progress-track"><div class="stamp-progress"></div></div>
            <div class="stamp-caret"></div>
          </div>
        `;
      }
    }

    reposition() {
      if (!this.isOpen || !this.session) return;
      const rects = getMeaningfulRects(this.session.range);
      if (!rects.length) {
        this.hide(true);
        return;
      }

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const first = rects[0];
      const last = rects[rects.length - 1];
      const bounds = this.session.range.getBoundingClientRect();

      if (!this.isNoteOpen && (bounds.bottom < 10 || bounds.top > vh - 10)) {
        this.hide(false);
        return;
      }

      const rootEl = this.popoverEl.firstElementChild;
      if (!rootEl) return;
      const pw = rootEl.offsetWidth || 240;
      const ph = rootEl.offsetHeight || 46;
      const pad = 12;

      if (this.mode === 'pill' || this.mode === 'stamp') {
        const aboveGap = 11;
        const belowGap = 12;
        const aboveX = clamp(first.left + first.width / 2 - pw / 2, pad, Math.max(pad, vw - pw - pad));
        const aboveY = first.top - ph - aboveGap;
        const belowX = clamp(last.left + last.width / 2 - pw / 2, pad, Math.max(pad, vw - pw - pad));
        const belowY = last.bottom + belowGap;

        const fitsAbove = aboveY >= 14;
        const fitsBelow = belowY + ph <= vh - 14;
        const aboveRect = { left: aboveX, top: aboveY, right: aboveX + pw, bottom: aboveY + ph, width: pw, height: ph };
        const belowRect = { left: belowX, top: belowY, right: belowX + pw, bottom: belowY + ph, width: pw, height: ph };

        const aboveObstacle = this._detectSelectionCollision(aboveRect, this.session.range);
        const belowObstacle = this._detectSelectionCollision(belowRect, this.session.range);

        let below = !fitsAbove;
        let x = below ? belowX : aboveX;
        let y = below ? belowY : aboveY;

        if (this.sitePlacement === 'below') {
          below = fitsBelow || !fitsAbove;
          x = below ? belowX : aboveX;
          y = below ? belowY : aboveY;
        } else if (this.sitePlacement === 'above') {
          below = !fitsAbove && fitsBelow;
          x = below ? belowX : aboveX;
          y = below ? belowY : aboveY;
        } else {
          // Auto Smart Coexistence: flip below whenever a native selection toolbar or sticky header occupies above
          if (!below && aboveObstacle) {
            if (fitsBelow && (!belowObstacle || aboveObstacle.kind === 'popup')) {
              below = true;
              x = belowX;
              y = belowY;
            } else {
              // Cannot fit cleanly below: lift clear above the colliding native popup
              y = Math.max(pad, aboveObstacle.rect.top - ph - 10);
            }
          }
          // If placed below and another obstacle sits directly underneath, shift cleanly past it
          if (below && belowObstacle) {
            if (fitsAbove && !aboveObstacle) {
              below = false;
              x = aboveX;
              y = aboveY;
            } else if (belowObstacle.rect.bottom + 10 + ph <= vh - 14) {
              y = belowObstacle.rect.bottom + 10;
            }
          }
        }

        const anchor = below ? last : first;
        y = clamp(y, pad, Math.max(pad, vh - ph - 14));
        this.lastPlacedBelow = below;
        this.popoverEl.dataset.placement = below ? 'below' : 'above';
        this.popoverEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;

        rootEl.classList.toggle('is-below', below);
        const caretPx = clamp(anchor.left + anchor.width / 2 - x, 18, pw - 18);
        rootEl.style.setProperty('--caret-x', `${caretPx.toFixed(1)}px`);
        this._syncFlipButtonState();
      } else if (this.mode === 'radial') {
        const cx = this.session.pointer ? this.session.pointer.x : (last.left + last.width / 2);
        const cy = this.session.pointer ? this.session.pointer.y : (last.top + last.height / 2);
        const bottomPad = this.isNoteOpen ? 236 : 98;
        const x = clamp(cx - 76, 16, Math.max(16, vw - 168));
        const y = clamp(cy - 76, 16, Math.max(16, vh - 152 - bottomPad));
        this.popoverEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      } else if (this.mode === 'rail') {
        const rightEdge = this.articleEl
          ? this.articleEl.getBoundingClientRect().right
          : getReadingContainerRight(this.session.range);
        const rw = rootEl.offsetWidth || 44;
        const rh = rootEl.offsetHeight || 268;
        const x = clamp(rightEdge + 16, pad, Math.max(pad, vw - rw - 14));
        const y = clamp(bounds.top + bounds.height / 2 - rh / 2, 18, Math.max(18, vh - rh - 24));
        this.popoverEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;

        const railCards = rootEl.querySelectorAll('.rail-note-card, .rail-censor-card');
        if (railCards.length) {
          const useRight = (vw - (x + rw)) >= 286;
          railCards.forEach((card) => {
            card.classList.toggle('side-right', useRight);
            card.classList.toggle('side-left', !useRight);
          });
        }

        const midRect = rects[Math.floor(rects.length / 2)] || first;
        const lineY = clamp(midRect.top + midRect.height / 2, y + 14, y + rh - 14);
        const startX = Math.min(midRect.right + 8, x - 10);
        const connW = Math.max(0, x - startX - 6);
        const rec = this.session.recordId ? this.engine.getById(this.session.recordId) : null;
        const ac = rec ? COLOR_MAP[rec.colorKey] : null;
        const lc = ac ? ac.swatch : 'rgba(255,255,255,0.4)';

        if (connW > 6) {
          this.railConnector.style.width = `${connW.toFixed(1)}px`;
          this.railConnector.style.transform = `translate3d(${startX.toFixed(1)}px, ${lineY.toFixed(1)}px, 0)`;
          this.railConnector.style.background = `linear-gradient(90deg, ${lc}, rgba(255,255,255,0.12))`;
          this.railConnector.style.setProperty('--conn-glow', ac ? ac.glow : lc);
          this.railConnector.style.display = 'block';
        } else {
          this.railConnector.style.display = 'none';
        }
      }
    }

    async _pickColor(colorKey) {
      if (!this.session) return;
      const isRecolor = Boolean(this.session.recordId);
      if (isRecolor) {
        const updated = await Promise.resolve(this.engine.update(this.session.recordId, { colorKey, intent: 'highlight' }));
        if (updated?.range) this.session.range = updated.range;
      } else {
        const rec = await Promise.resolve(
          this.engine.create({ range: this.session.range, text: this.session.text, colorKey, intent: 'highlight' })
        );
        if (!rec) return;
        this.session.recordId = rec.id;
        if (rec.range) this.session.range = rec.range;
        try { window.getSelection().removeAllRanges(); } catch (_) {}
      }
      if (this.onUserHighlight) this.onUserHighlight();

      if (this.mode === 'stamp') {
        this.activeStampColor = colorKey;
        if (this.onStampColorSync) this.onStampColorSync(colorKey);
      }

      if (!this.isOpen || !this.session) return;
      this._render();
      const rootEl = this.popoverEl.firstElementChild;
      if (rootEl) rootEl.classList.add('is-visible');
      this.reposition();
      if (typeof PenaV2.reward === 'function') {
        const swatchEl = this.popoverEl.querySelector(`[data-action="color"][data-color="${colorKey}"]`);
        PenaV2.reward({
          type: isRecolor ? 'highlight-recolored' : 'highlight-applied',
          entityId: this.session.recordId,
          swatchEl,
          shadowRoot: this.shadow
        });
      }
      if (this.mode === 'stamp' && !this.isNoteOpen && !this.autoFadePaused) this._startStampFade();
    }

    async _toggleCensor() {
      if (!this.session) return;
      if (this.session.recordId) {
        const cur = this.engine.getById(this.session.recordId);
        const nextIntent = cur?.intent === 'censor' ? 'highlight' : 'censor';
        const updated = await Promise.resolve(
          this.engine.update(this.session.recordId, { intent: nextIntent, censorMode: cur?.censorMode || 'blur' })
        );
        if (updated?.range) this.session.range = updated.range;
      } else {
        const rec = await Promise.resolve(
          this.engine.create({
            range: this.session.range,
            text: this.session.text,
            colorKey: this.activeStampColor || 'slate',
            intent: 'censor',
            censorMode: 'blur'
          })
        );
        if (!rec) return;
        this.session.recordId = rec.id;
        if (rec.range) this.session.range = rec.range;
        try { window.getSelection().removeAllRanges(); } catch (_) {}
      }
      if (!this.isOpen || !this.session) return;
      this._render();
      this.popoverEl.firstElementChild?.classList.add('is-visible');
      this.reposition();
      if (this.mode === 'stamp' && !this.isNoteOpen && !this.autoFadePaused) this._startStampFade();
    }

    async _setCensorMode(censorMode) {
      if (!this.session?.recordId) return;
      const mode = censorMode === 'solid' ? 'solid' : (censorMode === 'bg-match' ? 'bg-match' : 'blur');
      const updated = await Promise.resolve(
        this.engine.update(this.session.recordId, { intent: 'censor', censorMode: mode })
      );
      if (updated?.range) this.session.range = updated.range;
      if (!this.isOpen || !this.session) return;
      this._render();
      this.popoverEl.firstElementChild?.classList.add('is-visible');
      this.reposition();
    }

    async _convertNoteToSticky() {
      if (!this.session?.recordId) return;
      const rec = this.engine.getById ? this.engine.getById(this.session.recordId) : null;
      const ta = this.popoverEl.querySelector('.note-ta');
      const noteText = (ta && ta.value.trim()) || (rec?.note || '').trim();
      if (!noteText) return;
      const triggerBtn = this.popoverEl.querySelector('[data-action="to-sticky"]');
      const btnBox = triggerBtn ? triggerBtn.getBoundingClientRect() : null;
      const sourceRect = btnBox && (btnBox.width > 0 || btnBox.height > 0)
        ? { left: btnBox.left, top: btnBox.top, width: btnBox.width, height: btnBox.height }
        : null;
      if (ta && ta.value.trim() && ta.value.trim() !== (rec?.note || '').trim()) {
        await Promise.resolve(this.engine.update(this.session.recordId, { note: noteText }));
      }
      const rect = this.session.range?.getBoundingClientRect?.();
      if (typeof this.onConvertToSticky === 'function') {
        this.onConvertToSticky({
          highlightId: this.session.recordId,
          text: rec?.text || this.session.text || '',
          note: noteText,
          colorKey: rec?.colorKey || 'amber',
          anchorRect: rect ? { left: rect.left, top: rect.bottom } : null,
          sourceRect
        });
        this.hide(true);
        return;
      }
      if (typeof StickyNotes !== 'undefined' && typeof StickyNotes.createNoteFromHighlight === 'function') {
        const penaColorId = rec?.colorKey && typeof PenaV2 !== 'undefined' && PenaV2.colorKeyToPenaId
          ? PenaV2.colorKeyToPenaId(rec.colorKey)
          : undefined;
        StickyNotes.createNoteFromHighlight({
          highlightId: this.session.recordId,
          text: rec?.text || this.session.text || '',
          note: noteText,
          colorId: penaColorId,
          anchorRect: rect ? { left: rect.left, top: rect.bottom } : null,
          sourceRect
        });
        this.hide(true);
      }
    }

    async _toggleNote() {
      if (!this.session) return;
      let createdNewRecord = false;
      if (!this.session.recordId) {
        const rec = await Promise.resolve(
          this.engine.create({
            range: this.session.range,
            text: this.session.text,
            colorKey: this.activeStampColor || 'amber'
          })
        );
        if (!rec) return;
        this.session.recordId = rec.id;
        if (rec.range) this.session.range = rec.range;
        createdNewRecord = true;
        try { window.getSelection().removeAllRanges(); } catch (_) {}
        if (this.onUserHighlight) this.onUserHighlight();
      }
      this.isNoteOpen = !this.isNoteOpen;
      clearTimeout(this.autoFadeTimer);

      if (!createdNewRecord && this.mode === 'pill') {
        const shell = this.popoverEl.querySelector('.pill-shell');
        const prev = this.popoverEl.querySelector('.pill-note-preview');
        const btn = this.popoverEl.querySelector('[data-action="toggle-note"]');
        if (shell) {
          shell.classList.toggle('is-expanded', this.isNoteOpen);
          if (prev) prev.style.display = this.isNoteOpen ? 'none' : 'flex';
          if (btn) btn.classList.toggle('is-active', this.isNoteOpen);
          requestAnimationFrame(() => this.reposition());
          setTimeout(() => this.reposition(), 230);
        }
      } else if (!createdNewRecord && this.mode === 'radial') {
        this.popoverEl.querySelector('.radial-note-drawer')?.classList.toggle('is-open', this.isNoteOpen);
        this.popoverEl.querySelector('[data-action="toggle-note"]')?.classList.toggle('is-active', this.isNoteOpen);
        this.reposition();
      } else {
        this._render();
        this.popoverEl.firstElementChild?.classList.add('is-visible');
        this.reposition();
      }

      if (this.isNoteOpen) {
        const ta = this.popoverEl.querySelector('.note-ta');
        if (ta) {
          setTimeout(() => {
            const active = this.shadow?.activeElement;
            if (!active || active === ta) {
              ta.focus();
              ta.setSelectionRange(ta.value.length, ta.value.length);
            }
          }, 60);
        }
      }
    }

    _closeNote() {
      this.isNoteOpen = false;
      this._render();
      this.popoverEl.firstElementChild?.classList.add('is-visible');
      this.reposition();
      if (this.mode === 'stamp') this._startStampFade();
    }

    async _saveNote() {
      if (!this.session?.recordId) return;
      const ta = this.popoverEl.querySelector('.note-ta');
      const tagIn = this.popoverEl.querySelector('.tag-input');
      if (tagIn && tagIn.value.trim()) {
        this._commitDraftTagInput(tagIn);
      }
      const val = ta ? ta.value.trim() : '';
      const cleanTags = PenaV2.normalizeTags ? PenaV2.normalizeTags(this.draftTags) : [...this.draftTags];
      await Promise.resolve(this.engine.update(this.session.recordId, { note: val, tags: cleanTags }));
      this.isNoteOpen = false;
      this._render();
      this.popoverEl.firstElementChild?.classList.add('is-visible');
      this.reposition();
      if (this.onToast) this.onToast(val || cleanTags.length ? 'Note & tags saved' : 'Note cleared');
      if (this.mode === 'stamp') this._startStampFade();
    }

    _copy(btn) {
      if (!this.session) return;
      copyTextSafe(this.session.text);
      btn.classList.add('is-success');
      btn.innerHTML = ICONS.check;
      setTimeout(() => {
        if (btn.isConnected) {
          btn.classList.remove('is-success');
          btn.innerHTML = ICONS.copy;
        }
      }, 1300);
      if (this.onToast) this.onToast('Copied quote to clipboard');
    }

    async _delete() {
      if (!this.session?.recordId) return;
      await Promise.resolve(this.engine.delete(this.session.recordId));
      this.hide(false);
      if (this.onToast) this.onToast(this.mode === 'stamp' ? 'Highlight undone' : 'Highlight removed');
    }

    _startStampFade() {
      clearTimeout(this.autoFadeTimer);
      if (this.isNoteOpen || this.autoFadePaused) return;
      const bar = this.popoverEl.querySelector('.stamp-progress');
      if (bar) {
        bar.classList.remove('is-running');
        void bar.offsetWidth;
        bar.classList.add('is-running');
      }
      this.autoFadeTimer = setTimeout(() => {
        if (this.mode === 'stamp' && !this.isNoteOpen && !this.autoFadePaused) this.hide(false);
      }, 3800);
    }

    showHoverNote(rec) {
      if (this.isOpen || !rec || (!rec.note && rec.anchorStatus !== 'changed' && !(Array.isArray(rec.tags) && rec.tags.length))) {
        this.hideHoverNote();
        return;
      }
      if (this.hoveredRecordId === rec.id) return;
      this.hoveredRecordId = rec.id;

      const rects = getMeaningfulRects(rec.range);
      if (!rects.length) return;
      const c = COLOR_MAP[rec.colorKey] || COLORS[0];
      const meaning = typeof PenaV2.getColorMeaningLabel === 'function'
        ? PenaV2.getColorMeaningLabel(c.key, this.colorMeanings)
        : c.label;
      const tagsMarkup = Array.isArray(rec.tags) && rec.tags.length
        ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:5px;">${rec.tags.map((t) => `<span class="tag-chip">#${this._esc(t)}</span>`).join('')}</div>`
        : '';
      const driftNotice = rec.anchorStatus === 'changed'
        ? `<div style="margin-top:5px;color:#fde68a;font-size:11px;font-weight:600;">Passage changed since capture — click to compare</div>`
        : '';
      this.hoverCardEl.innerHTML = `
        <div class="hover-meta">
          <span class="note-color-dot" style="background:${c.swatch};"></span>
          <span>${this._esc(meaning)} · Click to edit</span>
        </div>
        ${rec.note ? `<div>${this._esc(rec.note)}</div>` : ''}
        ${tagsMarkup}
        ${driftNotice}
      `;
      this._showLayer(this.hoverPopoverEl);
      const r = rects[0];
      const cw = this.hoverCardEl.offsetWidth || 220;
      const ch = this.hoverCardEl.offsetHeight || 56;
      const x = clamp(r.left + r.width / 2 - cw / 2, 12, window.innerWidth - cw - 12);
      const y = r.top - ch - 10 < 16 ? r.bottom + 10 : r.top - ch - 10;
      this.hoverPopoverEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      requestAnimationFrame(() => this.hoverCardEl.classList.add('is-visible'));
    }

    hideHoverNote() {
      if (!this.hoveredRecordId) return;
      this.hoveredRecordId = null;
      this.hoverCardEl.classList.remove('is-visible');
      this._hideLayer(this.hoverPopoverEl);
    }
  }

  PenaV2.BLOCKED_SELECTOR = BLOCKED_SELECTOR;
  PenaV2.getMeaningfulRects = getMeaningfulRects;
  PenaV2.getReadingContainerRight = getReadingContainerRight;
  PenaV2.isSelectionAllowed = isSelectionAllowed;
  PenaV2.copyTextSafe = copyTextSafe;
  PenaV2.HighlighterOverlay = HighlighterOverlay;
})(typeof window !== 'undefined' ? window : self);
