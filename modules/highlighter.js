/**
 * Highlighter Module
 * Handles text selection, highlight rendering, and highlight persistence
 * @module highlighter
 */

const Highlighter = (function() {
  'use strict';

  const STORAGE_PREFIX = 'exl_highlights_';
  const HIGHLIGHT_CLASS_PREFIX = 'exl-hl-highlight';
  const STORAGE_VERSION = 1;
  const VERSION_KEY = 'exl_highlighter_storage_version';
  const SELECTION_PREF_KEY = 'exl_selection_toolbar_pref';
  const SelectionPalettePreference = {
    PALETTE: 'palette',
    DISABLED: 'disabled',
    FLOATING: 'floating'
  };
  
  // 11 custom highlight colors
  const COLORS = [
    { id: 1, name: 'Sky Blue', rgb: 'rgb(191, 229, 255)', hex: '#BFE5FF' },
    { id: 2, name: 'Light Blue', rgb: 'rgb(166, 217, 255)', hex: '#A6D9FF' },
    { id: 3, name: 'Mint Green', rgb: 'rgb(168, 224, 165)', hex: '#A8E0A5' },
    { id: 4, name: 'Light Yellow', rgb: 'rgb(255, 238, 163)', hex: '#FFEEA3' },
    { id: 5, name: 'Soft Yellow', rgb: 'rgb(255, 228, 168)', hex: '#FFE4A8' },
    { id: 6, name: 'Peach', rgb: 'rgb(255, 212, 168)', hex: '#FFD4A8' },
    { id: 7, name: 'Coral', rgb: 'rgb(255, 199, 194)', hex: '#FFC7C2' },
    { id: 8, name: 'Pink', rgb: 'rgb(255, 199, 216)', hex: '#FFC7D8' },
    { id: 9, name: 'Lavender', rgb: 'rgb(238, 199, 255)', hex: '#EEC7FF' },
    { id: 10, name: 'Periwinkle', rgb: 'rgb(212, 207, 255)', hex: '#D4CFFF' },
    { id: 11, name: 'Light Gray', rgb: 'rgb(204, 207, 216)', hex: '#CCCFD8' }
  ];

  let currentColor = COLORS[3]; // Default: Light Yellow (Amber id: 4)
  let highlights = {};
  let isInitialized = false;
  let selectionToolbar = null;
  let selectionToolbarPref = SelectionPalettePreference.PALETTE;
  let selectionDecisionPending = false;
  let selectionDecisionChoice = null;
  let selectionPaletteLocked = false;
  let savedRange = null; // Store the selected range for toolbar highlighting
  let contentObserver = null; // Watch for dynamic content loading
  let pendingHighlights = new Set(); // Track highlights that failed to render
  let orphanSettleTimer = null;
  let pageVersionAutoSavedUrl = null;
  let v2Overlay = null;
  let v2Enabled = true;
  let isSiteDisabled = false;
  let v2SyncListener = null;
  let v2LocalListener = null;
  let contextMenuHandler = null;
  let v2PointerDownHandler = null;
  let v2PointerUpHandler = null;
  let v2KeyUpHandler = null;
  let v2PointerMoveHandler = null;
  let v2ScrollResizeHandler = null;
  let v2PointerMoveAttached = false;
  let v2ScrollResizeAttached = false;
  let contentObserverActive = false;
  let contentObserverCapTimer = null;
  let hitTestEfpCalls = 0;
  const CONTENT_OBSERVER_MAX_MS = 15000;
  let floatingButtonElement = null;
  let floatingButtonPosition = { x: null, y: null };
  let radialMenuState = {
    isExpanded: false,
    menuElement: null,
    items: [],
    radius: 70,
    innerRadius: 30,
    animationDelay: 20,
    keyboardHandler: null
  };
  let resizeHandler = null;
  let proximityHandler = null;
  let activePolarity = 'light';
  let palettePolarityOverride = 'auto';
  let globalCensorLock = false;
  let mismatchPrompt = null;
  let tmPolarityListener = null;
  let tmSurfacesListener = null;
  let hostThemeObserver = null;
  let hostThemeRefreshTimer = null;

  const LIGHT_INK_RGB = { r: 248, g: 250, b: 252, a: 1 };
  const DARK_INK_RGB = { r: 15, g: 23, b: 42, a: 1 };
  const DARK_FALLBACK_BG = { r: 18, g: 21, b: 30, a: 1 };

  function isFilterThemeActive() {
    return typeof document !== 'undefined' && Boolean(document.documentElement?.hasAttribute('data-tm-filter'));
  }

  function sampleLocalSurface(contextEl = null) {
    const ignoreFilterRoot = isFilterThemeActive();
    if (typeof window !== 'undefined' && window.PageThemeEngine) {
      if (typeof window.PageThemeEngine.sampleSurface === 'function') {
        return window.PageThemeEngine.sampleSurface(contextEl, { ignoreFilterRoot });
      }
      if (typeof window.PageThemeEngine.detectPagePolarity === 'function') {
        const pol = window.PageThemeEngine.detectPagePolarity(contextEl);
        return { polarity: pol, bg: null, fg: null, bgLum: pol === 'dark' ? 0.02 : 1, fgLum: null };
      }
    }
    return { polarity: 'light', bg: null, fg: null, bgLum: 1, fgLum: null };
  }

  function detectPolarityNow(contextEl = null) {
    if (palettePolarityOverride === 'dark' || palettePolarityOverride === 'light') {
      return palettePolarityOverride;
    }
    return sampleLocalSurface(contextEl).polarity;
  }

  function resolveEffectiveBackgroundColor(el) {
    if (el && typeof window !== 'undefined' && window.PageThemeEngine?.sampleSurface && window.PageThemeEngine?.ColorMath) {
      try {
        const sampled = window.PageThemeEngine.sampleSurface(el, { ignoreFilterRoot: isFilterThemeActive() });
        if (sampled?.bg) {
          return window.PageThemeEngine.ColorMath.toCss(sampled.bg);
        }
      } catch (_) {}
    }
    let cur = el;
    while (cur && cur.nodeType === 1) {
      try {
        const bg = window.getComputedStyle(cur).backgroundColor;
        if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') {
          return bg;
        }
      } catch (_) {}
      cur = cur.parentElement;
    }
    return detectPolarityNow(el) === 'dark' ? '#0f172a' : '#ffffff';
  }

  function applySpanAppearance(span, hl, contextEl = null) {
    if (!span || !hl) return;
    const surfaceHost = (contextEl && contextEl.nodeType === Node.ELEMENT_NODE)
      ? contextEl
      : (contextEl && contextEl.nodeType === Node.TEXT_NODE ? contextEl.parentElement : span.parentElement);
    const isCensor = hl.intent === 'censor';
    const noteCls = hl.note ? ' exl-hl-has-note' : '';
    const changedCls = hl.anchorStatus === 'changed' ? ' exl-hl-changed' : '';
    if (hl.note) {
      span.dataset.note = hl.note;
    } else {
      delete span.dataset.note;
    }
    if (hl.anchorStatus) {
      span.dataset.anchorStatus = hl.anchorStatus;
    } else {
      delete span.dataset.anchorStatus;
    }
    if (isCensor) {
      const mode = hl.censorMode === 'solid'
        ? 'solid'
        : (hl.censorMode === 'bg-match' ? 'bg-match' : 'blur');
      span.className = `${HIGHLIGHT_CLASS_PREFIX} exl-hl-censor${noteCls}${changedCls}`;
      span.dataset.censorMode = mode;
      span.dataset.intent = 'censor';
      delete span.dataset.hlPolarity;
      if (mode === 'bg-match') {
        const bg = hl.censorBgColor || resolveEffectiveBackgroundColor(surfaceHost);
        hl.censorBgColor = bg;
        span.dataset.censorBg = bg;
        span.style.setProperty('background-color', bg, 'important');
        span.style.setProperty('color', bg, 'important');
      } else {
        delete span.dataset.censorBg;
        span.style.removeProperty('background-color');
        span.style.removeProperty('color');
      }
      span.style.removeProperty('text-decoration');
    } else {
      span.className = `${HIGHLIGHT_CLASS_PREFIX} exl-hl-color-${hl.colorId}${noteCls}${changedCls}`;
      span.dataset.colorId = String(hl.colorId);
      span.dataset.intent = 'highlight';
      delete span.dataset.censorMode;

      const surface = sampleLocalSurface(surfaceHost);
      const spanPolarity = (palettePolarityOverride === 'dark' || palettePolarityOverride === 'light')
        ? palettePolarityOverride
        : surface.polarity;
      span.dataset.hlPolarity = spanPolarity;

      const c = COLORS.find((item) => item.id === Number(hl.colorId));
      const colorMath = typeof window !== 'undefined' ? window.PageThemeEngine?.ColorMath : null;

      if (spanPolarity === 'dark') {
        if (c) {
          const alpha = (typeof surface.bgLum === 'number' && surface.bgLum > 0.04) ? 0.30 : 0.34;
          span.style.setProperty('background-color', c.rgb.replace('rgb(', 'rgba(').replace(')', `, ${alpha})`), 'important');
          span.style.setProperty('text-decoration', `underline 2px ${c.hex}`, 'important');

          if (colorMath && typeof colorMath.alphaBlend === 'function') {
            const hlBase = colorMath.parse(c.rgb);
            const hlRgba = hlBase ? { ...hlBase, a: alpha } : null;
            const blendedBg = hlRgba
              ? colorMath.alphaBlend(hlRgba, surface.bg || DARK_FALLBACK_BG)
              : (surface.bg || DARK_FALLBACK_BG);
            const inheritedRatio = surface.fg ? colorMath.contrastRatio(surface.fg, blendedBg) : 0;
            if (surface.fg && inheritedRatio >= 4.5) {
              span.style.removeProperty('color');
            } else {
              const lightRatio = colorMath.contrastRatio(LIGHT_INK_RGB, blendedBg);
              const darkRatio = colorMath.contrastRatio(DARK_INK_RGB, blendedBg);
              span.style.setProperty('color', lightRatio >= darkRatio ? '#F8FAFC' : '#0F172A', 'important');
            }
          } else {
            span.style.setProperty('color', '#F8FAFC', 'important');
          }
        }
      } else {
        span.style.removeProperty('background-color');
        span.style.removeProperty('text-decoration');
        if (c && surface.fg && colorMath && typeof colorMath.contrastRatio === 'function') {
          const pastelBg = colorMath.parse(c.rgb);
          const inheritedRatio = pastelBg ? colorMath.contrastRatio(surface.fg, pastelBg) : 10;
          if (inheritedRatio < 3.5) {
            span.style.setProperty('color', '#0F172A', 'important');
          } else {
            span.style.removeProperty('color');
          }
        } else {
          span.style.removeProperty('color');
        }
      }
    }
  }

  function refreshAllHighlightPolarities() {
    activePolarity = detectPolarityNow();
    Object.values(highlights).forEach((hl) => {
      document.querySelectorAll(`[data-highlight-id="${hl.id}"]`).forEach((span) => {
        applySpanAppearance(span, hl, span.parentElement);
      });
    });
  }

  function scheduleHostThemeRefresh() {
    if (Object.keys(highlights).length === 0) return;
    clearTimeout(hostThemeRefreshTimer);
    hostThemeRefreshTimer = setTimeout(() => {
      if (Object.keys(highlights).length > 0) {
        refreshAllHighlightPolarities();
      }
    }, 250);
  }

  function syncCensorLockState(locked) {
    globalCensorLock = Boolean(locked);
    if (typeof document !== 'undefined' && document.documentElement) {
      if (globalCensorLock) {
        document.documentElement.setAttribute('data-hl-censor-lock', 'true');
      } else {
        document.documentElement.removeAttribute('data-hl-censor-lock');
      }
    }
  }

  function recordSiteThemeHistory(colorKey, intent, contextEl = null) {
    if (intent === 'censor') return;
    try {
      if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
      const host = window.location.hostname || 'local-file';
      const polarity = detectPolarityNow(contextEl);
      chrome.storage.local.get({ hl_site_theme_history: {} }, (res) => {
        const all = res?.hl_site_theme_history || {};
        const prev = all[host] || { swatchIdsUsed: [] };
        const used = Array.isArray(prev.swatchIdsUsed) ? [...prev.swatchIdsUsed] : [];
        if (colorKey && !used.includes(colorKey)) used.unshift(colorKey);
        all[host] = {
          lastPagePolarity: polarity,
          paletteMood: (colorKey === 'amber' || colorKey === 'rose') ? 'warm' : 'cool',
          swatchIdsUsed: used.slice(0, 4),
          updatedAt: Date.now(),
          promptDismissedForPolarity: prev.promptDismissedForPolarity || null
        };
        chrome.storage.local.set({ hl_site_theme_history: all });
      });
    } catch (_) {}
  }

  function setPalettePolarity(polarity = 'auto', persistForSite = false) {
    palettePolarityOverride = polarity;
    refreshAllHighlightPolarities();
    if (persistForSite && typeof chrome !== 'undefined' && chrome.storage?.sync) {
      try {
        const host = window.location.hostname || 'local-file';
        chrome.storage.sync.get({ hl_palette_polarity_overrides: {} }, (res) => {
          const map = { ...(res?.hl_palette_polarity_overrides || {}), [host]: polarity };
          chrome.storage.sync.set({ hl_palette_polarity_overrides: map });
        });
      } catch (_) {}
    }
  }

  function getHighlightRecordsList() {
    return Object.values(highlights).map((hl) => ({
      id: hl.id,
      text: hl.text,
      intent: hl.intent || 'highlight',
      censorMode: hl.censorMode || 'blur',
      colorId: hl.colorId
    }));
  }

  function getPersistenceContext() {
    const layerId = typeof LayerManager !== 'undefined' ? LayerManager.getActiveLayerId() : 'default';
    return {
      layerId,
      pageUrl: window.location.href
    };
  }

  /**
   * Initialize highlighter
   */
  async function init() {
    if (isInitialized) return;
    
    console.log('[Highlighter] Initializing...');
    
    // Wait for DOM to be ready before loading and rendering
    const domReady = await waitForDOMReady();
    if (!domReady) {
      console.warn('[Highlighter] DOM not ready after timeout, proceeding anyway');
    }
    
    try {
      const syncRes = await new Promise((resolve) => {
        chrome.storage.sync.get({ hl_censor_lock: false, hl_palette_polarity_overrides: {} }, (res) => resolve(res || {}));
      });
      syncCensorLockState(syncRes.hl_censor_lock);
      const host = window.location.hostname || 'local-file';
      if (syncRes.hl_palette_polarity_overrides?.[host]) {
        palettePolarityOverride = syncRes.hl_palette_polarity_overrides[host];
      }
    } catch (_) {}

    activePolarity = detectPolarityNow();
    if (!tmPolarityListener) {
      tmPolarityListener = () => {
        refreshAllHighlightPolarities();
      };
      document.addEventListener('tm:polarity-changed', tmPolarityListener);
    }
    if (!tmSurfacesListener) {
      tmSurfacesListener = () => {
        if (Object.keys(highlights).length > 0) {
          refreshAllHighlightPolarities();
        }
      };
      document.addEventListener('tm:surfaces-updated', tmSurfacesListener);
    }

    // Listen before loading so a change saved during start-up is not missed
    chrome.storage.onChanged.addListener(onStoredHighlightsChanged);
    await loadHighlights();
    await renderHighlights(); // Wait for initial render
    setupContextMenu();
    await loadSelectionToolbarPreference();
    setupSelectionToolbar();
    handleSelectionPreferenceChange(selectionToolbarPref);
    setupContentObserver(); // Creates lazy observer; only attaches while pendingHighlights.size > 0
    syncV2InteractionListeners();

    if (typeof window !== 'undefined' && window.ThemeMismatchPrompt && !mismatchPrompt) {
      mismatchPrompt = window.ThemeMismatchPrompt.create({
        highlighterEngine: {
          getAllHighlights: getHighlightRecordsList,
          getHighlightRecordsList,
          setPalettePolarity
        }
      });
    }
    
    isInitialized = true;
    console.log('[Highlighter] Initialized with', Object.keys(highlights).length, 'highlights');
  }

  async function loadSelectionToolbarPreference() {
    return new Promise((resolve) => {
      try {
        chrome.storage.sync.get([SELECTION_PREF_KEY], (result) => {
          if (chrome.runtime.lastError) {
            console.warn('[Highlighter] Failed to load selection toolbar preference:', chrome.runtime.lastError);
            selectionToolbarPref = SelectionPalettePreference.PALETTE;
            resolve(selectionToolbarPref);
            return;
          }
          const stored = result[SELECTION_PREF_KEY];
          if (stored && Object.values(SelectionPalettePreference).includes(stored)) {
            selectionToolbarPref = stored;
          } else {
            selectionToolbarPref = SelectionPalettePreference.PALETTE;
          }
          resolve(selectionToolbarPref);
        });
      } catch (error) {
        console.warn('[Highlighter] Error loading selection toolbar preference:', error);
        selectionToolbarPref = SelectionPalettePreference.PALETTE;
        resolve(selectionToolbarPref);
      }
    });
  }

  async function saveSelectionToolbarPreference(pref) {
    selectionToolbarPref = pref;
    return new Promise((resolve) => {
      try {
        chrome.storage.sync.set({ [SELECTION_PREF_KEY]: pref }, () => {
          if (chrome.runtime.lastError) {
            console.warn('[Highlighter] Failed to save selection toolbar preference:', chrome.runtime.lastError);
          }
          resolve();
        });
      } catch (error) {
        console.warn('[Highlighter] Error saving selection toolbar preference:', error);
        resolve();
      }
    });
  }

  async function setSelectionToolbarPreference(pref) {
    return saveSelectionToolbarPreference(pref);
  }

  function getSelectionToolbarPreference() {
    return selectionToolbarPref;
  }

  function handleSelectionPreferenceChange(pref) {
    hideSelectionToolbar();
    hideRadialMenu();
    removeFloatingButton();
  }

  function ensureRadialStyles() {
    const STYLE_ID = 'exl-hl-radial-styles';
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .exl-hl-floating-btn {
        position: fixed;
        right: 20px;
        top: 50%;
        transform: translateY(-50%);
        width: 48px;
        height: 48px;
        background: linear-gradient(160deg, rgba(70, 52, 150, 0.82) 0%, rgba(48, 122, 255, 0.88) 80%),
          linear-gradient(var(--exl-glow-angle, 135deg), rgba(152, 121, 255, 0.45), rgba(82, 188, 255, 0.12));
        color: #ffffff;
        border: 1px solid rgba(255, 255, 255, 0.45);
        border-radius: 50%;
        cursor: grab;
        font-size: 24px;
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 999997;
        box-shadow: 0 6px 18px rgba(38, 58, 136, 0.45), 0 0 0 1px rgba(255, 255, 255, 0.12);
        transition: opacity 0.25s ease, box-shadow 0.25s ease, border-color 0.25s ease, background 0.25s ease;
        opacity: 0.82;
        padding: 0;
        line-height: 1;
        -webkit-user-select: none;
        user-select: none;
        touch-action: none;
        position: relative;
        overflow: visible;
        backdrop-filter: blur(12px);
        --exl-glow-angle: 135deg;
      }

      .exl-hl-floating-btn::before {
        content: '';
        position: absolute;
        inset: -8px;
        border-radius: 50%;
        background: linear-gradient(var(--exl-glow-angle, 135deg), rgba(120, 167, 255, 0.32), rgba(132, 104, 255, 0.12));
        filter: blur(10px);
        opacity: 0;
        transition: opacity 150ms ease, transform 150ms ease;
        pointer-events: none;
      }

      .exl-hl-floating-btn::after {
        content: '';
        position: absolute;
        inset: 4px;
        border-radius: 50%;
        background: radial-gradient(circle at 35% 25%, rgba(255, 255, 255, 0.45), rgba(255, 255, 255, 0));
        opacity: 0.9;
        pointer-events: none;
        mix-blend-mode: screen;
      }

      .exl-hl-floating-btn:hover {
        opacity: 1;
        box-shadow: 0 10px 26px rgba(47, 86, 180, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.22);
        border-color: rgba(255, 255, 255, 0.6);
      }

      .exl-hl-floating-btn.dragging {
        cursor: grabbing;
        opacity: 0.8;
        transition: none;
      }

      .exl-hl-floating-btn.expanded {
        opacity: 1;
        border-color: rgba(255, 255, 255, 0.65);
        background: linear-gradient(170deg, #0d1026 0%, #111734 65%, #162043 100%);
        box-shadow: 0 14px 32px rgba(9, 12, 32, 0.65), inset 0 0 0 1px rgba(255, 255, 255, 0.25);
        animation: exl-hl-button-pulse 1.5s ease-in-out infinite;
      }

      .exl-hl-floating-btn.proximity {
        box-shadow: 0 12px 30px rgba(76, 119, 255, 0.55), 0 0 0 10px rgba(126, 110, 255, 0.18);
      }

      .exl-hl-floating-btn.proximity::before {
        opacity: 1;
        transform: scale(1.05);
      }

      @keyframes exl-hl-button-pulse {
        0%, 100% { box-shadow: 0 0 20px rgba(0,112,210,0.4); }
        50% { box-shadow: 0 0 28px rgba(0,112,210,0.6); }
      }

      .exl-hl-radial-overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 999996;
        background: transparent;
      }

      .exl-hl-radial-menu {
        position: fixed;
        z-index: 999998;
        pointer-events: none;
        transform: translate(-50%, -50%);
        width: 1px;
        height: 1px;
      }

      .exl-hl-radial-menu.collapsing .exl-hl-radial-item,
      .exl-hl-radial-menu.collapsing .exl-hl-radial-color-chip {
        animation: exl-hl-radial-collapse 150ms ease-in forwards;
      }

      .exl-hl-radial-item {
        position: absolute;
        width: 44px;
        height: 44px;
        border-radius: 50%;
        background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
        border: 2px solid rgba(255, 255, 255, 0.3);
        color: #ffffff;
        font-size: 20px;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        pointer-events: auto;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
        transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%) scale(0);
        animation: exl-hl-radial-expand 200ms ease-out forwards;
        animation-delay: var(--animation-delay, 0ms);
      }

      .exl-hl-radial-item:hover {
        transform: translate(calc(-50% + var(--final-x)), calc(-50% + var(--final-y))) scale(1.15);
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.5);
        border-color: #0070d2;
        z-index: 10;
      }

      .exl-hl-radial-item:focus {
        outline: none;
        border-color: #0070d2;
        box-shadow: 0 0 0 3px rgba(0, 112, 210, 0.4);
      }

      .exl-hl-radial-item:active {
        transform: translate(calc(-50% + var(--final-x)), calc(-50% + var(--final-y))) scale(0.95);
      }

      .exl-hl-radial-color-chip {
        position: absolute;
        width: 28px;
        height: 28px;
        border-radius: 50%;
        border: 2px solid rgba(255, 255, 255, 0.5);
        cursor: pointer;
        pointer-events: auto;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
        transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%) scale(0);
        animation: exl-hl-radial-expand 200ms ease-out forwards;
        animation-delay: var(--animation-delay, 0ms);
      }

      .exl-hl-radial-color-chip:hover {
        transform: translate(calc(-50% + var(--final-x)), calc(-50% + var(--final-y))) scale(1.3);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
        z-index: 10;
      }

      .exl-hl-radial-color-chip:focus {
        outline: none;
        box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.6);
      }

      .exl-hl-radial-color-chip.selected {
        border-color: #ffffff;
        box-shadow: 0 0 0 3px rgba(0, 112, 210, 0.8), 0 4px 12px rgba(0, 0, 0, 0.4);
        transform: translate(calc(-50% + var(--final-x)), calc(-50% + var(--final-y))) scale(1.1);
      }

      .exl-hl-radial-color-chip.selected::after {
        content: '✓';
        position: absolute;
        font-size: 14px;
        color: #1a1a2e;
        font-weight: bold;
        text-shadow: 0 0 2px rgba(255, 255, 255, 0.8);
      }

      .exl-hl-radial-item::before {
        content: attr(title);
        position: absolute;
        bottom: calc(100% + 8px);
        left: 50%;
        transform: translateX(-50%);
        padding: 4px 8px;
        background: rgba(0, 0, 0, 0.9);
        color: #ffffff;
        font-size: 11px;
        font-family: Arial, sans-serif;
        white-space: nowrap;
        border-radius: 4px;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.2s ease;
      }

      .exl-hl-radial-item:hover::before {
        opacity: 1;
      }

      @keyframes exl-hl-radial-expand {
        0% { transform: translate(-50%, -50%) scale(0); opacity: 0; }
        50% { opacity: 1; }
        100% { transform: translate(calc(-50% + var(--final-x)), calc(-50% + var(--final-y))) scale(1); opacity: 1; }
      }

      @keyframes exl-hl-radial-collapse {
        0% { transform: translate(calc(-50% + var(--final-x)), calc(-50% + var(--final-y))) scale(1); opacity: 1; }
        100% { transform: translate(-50%, -50%) scale(0); opacity: 0; }
      }
    `;

    (document.head || document.documentElement || document.body)?.appendChild(style);
  }

  async function loadFloatingButtonPosition() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get(['exl_hl_floating_btn_pos'], (result) => {
          const pos = result.exl_hl_floating_btn_pos;
          if (pos && typeof pos.x === 'number' && typeof pos.y === 'number') {
            floatingButtonPosition = { x: pos.x, y: pos.y };
          }
          resolve();
        });
      } catch (error) {
        console.warn('[Highlighter] Failed to load floating position:', error);
        resolve();
      }
    });
  }

  function saveFloatingButtonPosition(x, y) {
    floatingButtonPosition = { x, y };
    try {
      chrome.storage.local.set({ exl_hl_floating_btn_pos: { x, y } });
    } catch (error) {
      console.warn('[Highlighter] Failed to save floating position:', error);
    }
  }

  function applyFloatingButtonPosition() {
    if (!floatingButtonElement) return;
    const { x, y } = floatingButtonPosition;
    if (x === null || y === null) return;
    floatingButtonElement.style.left = `${x}px`;
    floatingButtonElement.style.top = `${y}px`;
    floatingButtonElement.style.right = 'auto';
    floatingButtonElement.style.bottom = 'auto';
    floatingButtonElement.style.transform = 'none';
  }

  function clampFloatingButtonToViewport() {
    if (!floatingButtonElement) return;
    const rect = floatingButtonElement.getBoundingClientRect();
    const padding = 8;
    const width = rect.width || 48;
    const height = rect.height || 48;
    const clampedX = Math.min(Math.max(rect.left, padding), Math.max(padding, window.innerWidth - width - padding));
    const clampedY = Math.min(Math.max(rect.top, padding), Math.max(padding, window.innerHeight - height - padding));
    floatingButtonElement.style.left = `${clampedX}px`;
    floatingButtonElement.style.top = `${clampedY}px`;
    floatingButtonElement.style.right = 'auto';
    floatingButtonElement.style.bottom = 'auto';
    saveFloatingButtonPosition(clampedX, clampedY);

    if (radialMenuState.isExpanded && radialMenuState.menuElement) {
      const centerX = clampedX + (width / 2);
      const centerY = clampedY + (height / 2);
      radialMenuState.menuElement.style.left = `${centerX}px`;
      radialMenuState.menuElement.style.top = `${centerY}px`;
    }
  }

  function setupResizeHandler() {
    if (resizeHandler) return;
    const debounced = (() => {
      let timer = null;
      return () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          clampFloatingButtonToViewport();
          if (radialMenuState.isExpanded) {
            hideRadialMenu();
            showRadialMenu();
          }
        }, 120);
      };
    })();

    resizeHandler = debounced;
    window.addEventListener('resize', resizeHandler);
  }

  function setupFloatingButtonProximity() {
    if (!floatingButtonElement) return;
    if (proximityHandler) return;

    const button = floatingButtonElement;
    const handler = (evt) => {
      if (!button || button.style.display === 'none') return;
      const rect = button.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const dx = evt.clientX - centerX;
      const dy = evt.clientY - centerY;
      const distance = Math.hypot(dx, dy);
      const radius = rect.width / 2;
      const proximityThreshold = radius + 30;

      if (distance <= proximityThreshold) {
        const angleDeg = Math.atan2(dy, dx) * 180 / Math.PI;
        button.style.setProperty('--exl-glow-angle', `${angleDeg}deg`);
        button.classList.add('proximity');
      } else {
        button.classList.remove('proximity');
      }
    };

    proximityHandler = handler;
    window.addEventListener('mousemove', handler);
  }

  function makeFloatingButtonDraggable(button) {
    if (!button) return;

    loadFloatingButtonPosition().then(() => applyFloatingButtonPosition());

    let isDragging = false;
    let startX = 0;
    let startY = 0;
    let originX = 0;
    let originY = 0;
    const DRAG_THRESHOLD = 5;

    const clamp = (val, min, max) => Math.min(Math.max(val, min), max);

    const onMouseMove = (e) => {
      if (!isDragging) return;
      const deltaX = e.clientX - startX;
      const deltaY = e.clientY - startY;
      const newX = clamp(originX + deltaX, 8, window.innerWidth - 56);
      const newY = clamp(originY + deltaY, 8, window.innerHeight - 56);
      button.style.left = `${newX}px`;
      button.style.top = `${newY}px`;
      button.style.right = 'auto';
      button.style.bottom = 'auto';

      if (radialMenuState.isExpanded && radialMenuState.menuElement) {
        const centerX = newX + button.offsetWidth / 2;
        const centerY = newY + button.offsetHeight / 2;
        radialMenuState.menuElement.style.left = `${centerX}px`;
        radialMenuState.menuElement.style.top = `${centerY}px`;
      }
    };

    const onMouseUp = (e) => {
      if (isDragging) {
        const moved = Math.abs(e.clientX - startX) > DRAG_THRESHOLD || Math.abs(e.clientY - startY) > DRAG_THRESHOLD;
        const rect = button.getBoundingClientRect();
        saveFloatingButtonPosition(rect.left, rect.top);
        button.classList.remove('dragging');
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        isDragging = false;
        if (!moved) {
          toggleRadialMenu(e);
        }
      }
    };

    button.addEventListener('mousedown', (e) => {
      startX = e.clientX;
      startY = e.clientY;
      const rect = button.getBoundingClientRect();
      originX = rect.left;
      originY = rect.top;
      isDragging = true;
      button.classList.add('dragging');
      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    });

    button.addEventListener('contextmenu', (e) => {
      if (isDragging) {
        e.preventDefault();
      }
    });
  }

  function showFloatingButton() {
    if (selectionToolbarPref !== SelectionPalettePreference.FLOATING) return;

    if (!document.body) {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => showFloatingButton());
      } else {
        setTimeout(() => showFloatingButton(), 100);
      }
      return;
    }

    if (floatingButtonElement) {
      floatingButtonElement.style.display = 'block';
      applyFloatingButtonPosition();
      setupFloatingButtonProximity();
      return;
    }

    ensureRadialStyles();

    const floatingBtn = document.createElement('button');
    floatingBtn.className = 'exl-hl-floating-btn';
    floatingBtn.innerHTML = '✨';
    floatingBtn.title = 'Highlighter quick actions';
    floatingBtn.setAttribute('aria-label', 'Highlighter quick actions');

    makeFloatingButtonDraggable(floatingBtn);

    document.body.appendChild(floatingBtn);
    floatingButtonElement = floatingBtn;
    setupResizeHandler();
    setupFloatingButtonProximity();
  }

  function hideFloatingButton() {
    if (floatingButtonElement) {
      floatingButtonElement.style.display = 'none';
    }
  }

  function removeFloatingButton() {
    hideRadialMenu();
    if (floatingButtonElement) {
      floatingButtonElement.remove();
      floatingButtonElement = null;
    }
    if (resizeHandler) {
      window.removeEventListener('resize', resizeHandler);
      resizeHandler = null;
    }
    if (proximityHandler) {
      window.removeEventListener('mousemove', proximityHandler);
      proximityHandler = null;
    }
  }

  function toggleRadialMenu(event) {
    if (radialMenuState.isExpanded) {
      hideRadialMenu();
    } else {
      showRadialMenu(event);
    }
  }

  function showRadialMenu(event) {
    if (radialMenuState.isExpanded || !floatingButtonElement) return;

    ensureRadialStyles();
    hideRadialMenu();

    const buttonRect = floatingButtonElement.getBoundingClientRect();
    const centerX = buttonRect.left + buttonRect.width / 2;
    const centerY = buttonRect.top + buttonRect.height / 2;

    const menu = document.createElement('div');
    menu.className = 'exl-hl-radial-menu';
    menu.id = 'exl-hl-radial-menu';
    menu.style.left = `${centerX}px`;
    menu.style.top = `${centerY}px`;

    const overlay = document.createElement('div');
    overlay.className = 'exl-hl-radial-overlay';
    overlay.addEventListener('click', () => hideRadialMenu());
    document.body.appendChild(overlay);

    const items = getRadialMenuItems();
    const colors = getColors();
    const currentColor = getCurrentColor();

    const mouseX = event ? event.clientX : centerX;
    const mouseY = event ? event.clientY : centerY;
    const deltaX = mouseX - centerX;
    const deltaY = mouseY - centerY;
    const entryAngle = Math.atan2(deltaY, deltaX);

    const radius = radialMenuState.radius;
    const colorRadius = Math.max(40, Math.min(radialMenuState.innerRadius || 55, radius - 20));
    const angleRangeDeg = 180;
    const angleRangeRad = angleRangeDeg * Math.PI / 180;

    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const itemSize = 44;
    const colorSize = 28;
    const padding = 20;

    const baseStartAngle = entryAngle - (angleRangeRad / 2);
    let startAngleRad = baseStartAngle;

    const edgeThreshold = 120;
    const nearLeft = centerX < edgeThreshold;
    const nearRight = centerX > viewportWidth - edgeThreshold;
    const nearTop = centerY < edgeThreshold;
    const nearBottom = centerY > viewportHeight - edgeThreshold;

    const angleStep = items.length > 1 ? angleRangeRad / (items.length - 1) : 0;

    let bestAngle = startAngleRad;
    let minOverflow = Infinity;
    let minItemsOutside = Infinity;
    const testAngles = [];

    if (nearLeft) {
      testAngles.push(Math.PI / 2 - (angleRangeRad / 2));
      testAngles.push(Math.PI / 4 - (angleRangeRad / 2));
      testAngles.push(0 - (angleRangeRad / 2));
    }
    if (nearRight) {
      testAngles.push(-Math.PI / 2 - (angleRangeRad / 2));
      testAngles.push(-Math.PI / 4 - (angleRangeRad / 2));
      testAngles.push(Math.PI - (angleRangeRad / 2));
    }
    if (nearTop) {
      testAngles.push(0 - (angleRangeRad / 2));
      testAngles.push(Math.PI / 4 - (angleRangeRad / 2));
      testAngles.push(-Math.PI / 4 - (angleRangeRad / 2));
    }
    if (nearBottom) {
      testAngles.push(Math.PI - (angleRangeRad / 2));
      testAngles.push(3 * Math.PI / 4 - (angleRangeRad / 2));
      testAngles.push(-3 * Math.PI / 4 - (angleRangeRad / 2));
    }

    if ((nearLeft && nearTop) || (nearRight && nearBottom)) {
      testAngles.push(Math.PI / 4 - (angleRangeRad / 2));
      testAngles.push(Math.PI / 2 - (angleRangeRad / 2));
    }
    if ((nearLeft && nearBottom) || (nearRight && nearTop)) {
      testAngles.push(-Math.PI / 4 - (angleRangeRad / 2));
      testAngles.push(-Math.PI / 2 - (angleRangeRad / 2));
    }

    testAngles.push(startAngleRad);

    const normalizeAngle = (angle) => {
      const twoPi = Math.PI * 2;
      let a = angle % twoPi;
      if (a > Math.PI) a -= twoPi;
      if (a < -Math.PI) a += twoPi;
      return a;
    };

    const uniqueAngles = [...new Set([baseStartAngle, ...testAngles])];

    for (const testAngle of uniqueAngles) {
      let overflow = 0;
      let itemsOutside = 0;

      for (let i = 0; i < items.length; i++) {
        const angle = testAngle + (i * angleStep);
        const testX = centerX + Math.cos(angle) * radius;
        const testY = centerY + Math.sin(angle) * radius;

        const leftEdge = testX - itemSize / 2;
        const rightEdge = testX + itemSize / 2;
        const topEdge = testY - itemSize / 2;
        const bottomEdge = testY + itemSize / 2;

        if (leftEdge < padding) {
          overflow += (padding - leftEdge) * 2;
          itemsOutside++;
        }
        if (rightEdge > viewportWidth - padding) {
          overflow += (rightEdge - (viewportWidth - padding)) * 2;
          itemsOutside++;
        }
        if (topEdge < padding) {
          overflow += (padding - topEdge) * 2;
          itemsOutside++;
        }
        if (bottomEdge > viewportHeight - padding) {
          overflow += (bottomEdge - (viewportHeight - padding)) * 2;
          itemsOutside++;
        }
      }

      const colorAngleStep = colors.length > 1 ? angleRangeRad / (colors.length - 1) : 0;
      for (let i = 0; i < colors.length; i++) {
        const angle = testAngle + (i * colorAngleStep);
        const testX = centerX + Math.cos(angle) * colorRadius;
        const testY = centerY + Math.sin(angle) * colorRadius;

        const leftEdge = testX - colorSize / 2;
        const rightEdge = testX + colorSize / 2;
        const topEdge = testY - colorSize / 2;
        const bottomEdge = testY + colorSize / 2;

        if (leftEdge < padding) {
          overflow += (padding - leftEdge);
          itemsOutside++;
        }
        if (rightEdge > viewportWidth - padding) {
          overflow += (rightEdge - (viewportWidth - padding));
          itemsOutside++;
        }
        if (topEdge < padding) {
          overflow += (padding - topEdge);
          itemsOutside++;
        }
        if (bottomEdge > viewportHeight - padding) {
          overflow += (bottomEdge - (viewportHeight - padding));
          itemsOutside++;
        }
      }

      const deviationPenalty = Math.abs(normalizeAngle(testAngle - baseStartAngle)) * 50;
      const score = (itemsOutside * 200) + overflow + deviationPenalty;

      if (itemsOutside === 0 && overflow === 0 && deviationPenalty === 0) {
        bestAngle = testAngle;
        break;
      }

      if (itemsOutside < minItemsOutside || (itemsOutside === minItemsOutside && score < minOverflow)) {
        minItemsOutside = itemsOutside;
        minOverflow = score;
        bestAngle = testAngle;
      }
    }

    startAngleRad = bestAngle;
    const angleStepDeg = items.length > 1 ? angleRangeRad / (items.length - 1) : 0;

    items.forEach((item, index) => {
      const angle = startAngleRad + (index * angleStepDeg);
      let x = Math.cos(angle) * radius;
      let y = Math.sin(angle) * radius;

      const finalX = centerX + x;
      const finalY = centerY + y;

      if (finalX - itemSize / 2 < padding) {
        x = padding + itemSize / 2 - centerX;
      } else if (finalX + itemSize / 2 > viewportWidth - padding) {
        x = viewportWidth - padding - itemSize / 2 - centerX;
      }

      if (finalY - itemSize / 2 < padding) {
        y = padding + itemSize / 2 - centerY;
      } else if (finalY + itemSize / 2 > viewportHeight - padding) {
        y = viewportHeight - padding - itemSize / 2 - centerY;
      }

      const itemEl = document.createElement('button');
      itemEl.className = 'exl-hl-radial-item';
      itemEl.innerHTML = item.icon;
      itemEl.title = item.label;
      itemEl.setAttribute('aria-label', item.label);
      itemEl.setAttribute('tabindex', '0');
      itemEl.style.setProperty('--final-x', `${x}px`);
      itemEl.style.setProperty('--final-y', `${y}px`);
      itemEl.style.setProperty('--animation-delay', `${index * radialMenuState.animationDelay}ms`);

      itemEl.addEventListener('click', (e) => {
        e.stopPropagation();
        if (item.action) {
          item.action();
        }
        if (item.closeOnAction !== false) {
          hideRadialMenu();
        }
      });

      menu.appendChild(itemEl);
      radialMenuState.items.push(itemEl);
    });

    const colorAngleStep = colors.length > 1 ? angleRangeRad / (colors.length - 1) : 0;

    colors.forEach((color, index) => {
      const angle = startAngleRad + (index * colorAngleStep);
      let x = Math.cos(angle) * colorRadius;
      let y = Math.sin(angle) * colorRadius;

      const finalX = centerX + x;
      const finalY = centerY + y;

      if (finalX - colorSize / 2 < padding) {
        x = padding + colorSize / 2 - centerX;
      } else if (finalX + colorSize / 2 > viewportWidth - padding) {
        x = viewportWidth - padding - colorSize / 2 - centerX;
      }

      if (finalY - colorSize / 2 < padding) {
        y = padding + colorSize / 2 - centerY;
      } else if (finalY + colorSize / 2 > viewportHeight - padding) {
        y = viewportHeight - padding - colorSize / 2 - centerY;
      }

      const chip = document.createElement('button');
      chip.className = 'exl-hl-radial-color-chip';
      chip.style.backgroundColor = color.rgb;
      chip.title = color.name;
      chip.setAttribute('aria-label', `Color: ${color.name}`);
      chip.dataset.colorId = color.id;
      chip.style.setProperty('--final-x', `${x}px`);
      chip.style.setProperty('--final-y', `${y}px`);
      chip.style.setProperty('--animation-delay', `${(items.length + index) * radialMenuState.animationDelay}ms`);

      if (currentColor && currentColor.id === color.id) {
        chip.classList.add('selected');
      }

      chip.addEventListener('click', (e) => {
        e.stopPropagation();
        selectRadialColor(color.id, chip);
      });

      menu.appendChild(chip);
      radialMenuState.items.push(chip);
    });

    document.body.appendChild(menu);
    radialMenuState.menuElement = menu;
    radialMenuState.isExpanded = true;

    floatingButtonElement.classList.add('expanded');
    floatingButtonElement.setAttribute('aria-expanded', 'true');

    setupRadialMenuKeyboard(menu);
  }

  function getRadialMenuItems() {
    const items = [
      {
        icon: '🖍️',
        label: 'Highlight selection',
        closeOnAction: false,
        action: () => createHighlight()
      }
    ];

    if (selectionToolbarPref !== SelectionPalettePreference.PALETTE) {
      items.push({
        icon: '🚦',
        label: 'Restore selection palette',
        action: async () => {
          await setSelectionToolbarPreference(SelectionPalettePreference.PALETTE);
          handleSelectionPreferenceChange(SelectionPalettePreference.PALETTE);
        }
      });
    }

    return items;
  }

  function selectRadialColor(colorId, element) {
    setColor(colorId);
    const allColorChips = document.querySelectorAll('.exl-hl-radial-color-chip');
    allColorChips.forEach(chip => chip.classList.remove('selected'));
    if (element) {
      element.classList.add('selected');
    }
  }

  function setupRadialMenuKeyboard(menu) {
    const handleKeydown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        hideRadialMenu();
      } else if (e.key === 'Tab') {
        const focusable = menu.querySelectorAll('button');
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeydown);
    radialMenuState.keyboardHandler = handleKeydown;

    const firstItem = menu.querySelector('button');
    if (firstItem) {
      setTimeout(() => firstItem.focus(), 100);
    }
  }

  function hideRadialMenu() {
    if (!radialMenuState.isExpanded) return;

    const menu = radialMenuState.menuElement;
    const overlay = document.querySelector('.exl-hl-radial-overlay');

    if (menu) {
      menu.classList.add('collapsing');
      setTimeout(() => menu.remove(), 200);
    }
    if (overlay) overlay.remove();

    if (radialMenuState.keyboardHandler) {
      document.removeEventListener('keydown', radialMenuState.keyboardHandler);
      radialMenuState.keyboardHandler = null;
    }

    if (floatingButtonElement) {
      floatingButtonElement.classList.remove('expanded');
      floatingButtonElement.setAttribute('aria-expanded', 'false');
      floatingButtonElement.focus();
    }

    radialMenuState.menuElement = null;
    radialMenuState.items = [];
    radialMenuState.isExpanded = false;
  }

  /**
   * Wait for DOM to be ready before rendering highlights
   * Checks for key content elements and waits up to maxWait milliseconds
   * @param {number} maxWait - Maximum time to wait in milliseconds (default: 5000)
   * @returns {Promise<boolean>} - True if DOM is ready, false if timeout
   */
  async function waitForDOMReady(maxWait = 1500) {
    if (document.readyState !== 'loading' && document.body &&
        (document.body.children.length > 0 || (document.body.textContent || '').trim().length > 0)) {
      return true;
    }

    const startTime = Date.now();
    while (Date.now() - startTime < maxWait) {
      if (document.body && (document.body.children.length > 0 || (document.body.textContent || '').trim().length > 0)) {
        return true;
      }
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    return Boolean(document.body);
  }

  /**
   * Lazily attach/detach high-frequency pointermove, scroll/resize, and host-theme
   * observers so pages with 0 highlights and closed overlay incur zero idle CPU/layout cost.
   */
  function syncV2InteractionListeners() {
    const hasHighlights = Object.keys(highlights).length > 0;
    const isOverlayOpen = Boolean(v2Overlay?.isOpen);

    if (v2PointerMoveHandler) {
      if (hasHighlights && !v2PointerMoveAttached) {
        document.addEventListener('pointermove', v2PointerMoveHandler, { passive: true });
        v2PointerMoveAttached = true;
      } else if (!hasHighlights && v2PointerMoveAttached) {
        document.removeEventListener('pointermove', v2PointerMoveHandler);
        v2PointerMoveAttached = false;
      }
    }

    if (v2ScrollResizeHandler) {
      const needScroll = isOverlayOpen;
      if (needScroll && !v2ScrollResizeAttached) {
        window.addEventListener('scroll', v2ScrollResizeHandler, { passive: true });
        window.addEventListener('resize', v2ScrollResizeHandler, { passive: true });
        v2ScrollResizeAttached = true;
      } else if (!needScroll && v2ScrollResizeAttached) {
        window.removeEventListener('scroll', v2ScrollResizeHandler);
        window.removeEventListener('resize', v2ScrollResizeHandler);
        v2ScrollResizeAttached = false;
      }
    }

    if (typeof MutationObserver !== 'undefined') {
      if (hasHighlights && !hostThemeObserver) {
        hostThemeObserver = new MutationObserver(() => {
          scheduleHostThemeRefresh();
        });
        const rootAttrOpts = { attributes: true, attributeFilter: ['class', 'data-theme', 'data-color-mode', 'style'] };
        if (document.documentElement) hostThemeObserver.observe(document.documentElement, rootAttrOpts);
        if (document.body) hostThemeObserver.observe(document.body, rootAttrOpts);
      } else if (!hasHighlights && hostThemeObserver) {
        hostThemeObserver.disconnect();
        hostThemeObserver = null;
        clearTimeout(hostThemeRefreshTimer);
        hostThemeRefreshTimer = null;
      }
    }
  }

  function stopContentObserver() {
    if (contentObserver) {
      clearTimeout(contentObserver.timer);
      if (contentObserverActive) {
        contentObserver.disconnect();
        contentObserverActive = false;
      }
    }
    if (contentObserverCapTimer) {
      clearTimeout(contentObserverCapTimer);
      contentObserverCapTimer = null;
    }
  }

  function syncContentObserver() {
    if (pendingHighlights.size === 0) {
      stopContentObserver();
      return;
    }
    if (!document.body || typeof MutationObserver === 'undefined') return;
    if (!contentObserver) {
      contentObserver = new MutationObserver((mutations) => {
        if (pendingHighlights.size === 0) {
          stopContentObserver();
          return;
        }

        const hasContentChange = mutations.some((m) => {
          const el = m.target?.nodeType === 1 ? m.target : m.target?.parentElement;
          if (!el) return false;
          return !el.closest('[contenteditable], [role="textbox"], textarea, input, #pena-formatter-toast, #exl-hl-banner');
        });
        if (!hasContentChange) return;

        clearTimeout(contentObserver.timer);
        contentObserver.timer = setTimeout(() => {
          retryPendingHighlights();
        }, 500);
      });
    }
    if (!contentObserverActive) {
      contentObserver.observe(document.body, {
        childList: true,
        subtree: true
      });
      contentObserverActive = true;
      clearTimeout(contentObserverCapTimer);
      contentObserverCapTimer = setTimeout(() => {
        stopContentObserver();
      }, CONTENT_OBSERVER_MAX_MS);
    }
  }

  /**
   * Setup lazy MutationObserver (only observes while pendingHighlights.size > 0)
   */
  function setupContentObserver() {
    syncContentObserver();
  }

  /**
   * Get current storage version from storage
   * @returns {Promise<number>} Current storage version
   */
  async function getCurrentStorageVersion() {
    return new Promise((resolve) => {
      chrome.storage.local.get([VERSION_KEY], (result) => {
        resolve(result[VERSION_KEY] || STORAGE_VERSION);
      });
    });
  }

  /**
   * Set storage version in storage
   * @param {number} version - Version to set
   * @returns {Promise<void>}
   */
  async function setStorageVersion(version) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [VERSION_KEY]: version }, () => {
        resolve();
      });
    });
  }

  /**
   * Get storage key for current URL and active layer
   */
  function getStorageKey() {
    const layerId = typeof LayerManager !== 'undefined' ? LayerManager.getActiveLayerId() : 'default';
    return `${STORAGE_PREFIX}v${STORAGE_VERSION}_${layerId}_${window.location.href}`;
  }

  /**
   * Get old-format storage key (for backward compatibility)
   */
  function getOldStorageKey() {
    const layerId = typeof LayerManager !== 'undefined' ? LayerManager.getActiveLayerId() : 'default';
    return STORAGE_PREFIX + layerId + '_' + window.location.href;
  }

  function getV2FallbackStorageKey() {
    const layerId = typeof LayerManager !== 'undefined' ? LayerManager.getActiveLayerId() : 'default';
    return `${STORAGE_PREFIX}v2_${layerId}_${window.location.href}`;
  }

  async function maybeAutoSavePageVersion() {
    try {
      if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
      if (typeof PenaV2 === 'undefined' || !PenaV2.ArticleExtractor) return;
      const pageUrl = window.location.href;
      if (pageVersionAutoSavedUrl === pageUrl) return;

      const archiveSettings = PenaV2.getArchiveSettings
        ? await PenaV2.getArchiveSettings()
        : { autoSaveOnHighlight: true, excludedDomains: [] };
      if (archiveSettings.autoSaveOnHighlight === false) return;

      if (PenaV2.SensitivePageGuard) {
        const guard = PenaV2.SensitivePageGuard.evaluatePage(pageUrl, document, archiveSettings.excludedDomains || []);
        if (guard.sensitive) {
          console.log('[Highlighter] Skipping auto-archive on sensitive page:', guard.reason);
          return;
        }
      }

      const extracted = await PenaV2.ArticleExtractor.extractPage(document, pageUrl);
      if (!extracted || !extracted.plainText) return;
      pageVersionAutoSavedUrl = pageUrl;
      chrome.runtime.sendMessage({
        type: 'SAVE_PAGE_VERSION',
        snapshot: extracted,
        trigger: 'first-highlight'
      }).catch(() => {});
    } catch (err) {
      console.warn('[Highlighter] Auto-save page version skipped:', err?.message);
    }
  }

  async function checkPageVersionOnRevisit() {
    try {
      if (Object.keys(highlights).length === 0) return;
      if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
      if (typeof PenaV2 === 'undefined' || !PenaV2.ArticleExtractor) return;
      const pageUrl = window.location.href;
      if (PenaV2.SensitivePageGuard) {
        const archiveSettings = PenaV2.getArchiveSettings ? await PenaV2.getArchiveSettings() : { excludedDomains: [] };
        if (PenaV2.SensitivePageGuard.evaluatePage(pageUrl, document, archiveSettings.excludedDomains || []).sensitive) {
          return;
        }
      }
      const extracted = await PenaV2.ArticleExtractor.extractPage(document, pageUrl);
      if (!extracted || !extracted.contentHash) return;
      chrome.runtime.sendMessage({
        type: 'CHECK_PAGE_VERSION',
        pageUrl,
        snapshot: extracted
      }).catch(() => {});
    } catch (_) {}
  }

  function toHighlightMap(value) {
    const map = {};
    for (const [key, record] of Object.entries(value && typeof value === 'object' ? value : {})) {
      if (record && typeof record === 'object') map[record.id || key] = record;
    }
    return map;
  }

  function getHighlightStorageKeys() {
    // Oldest first, so the canonical v1 key wins when the same highlight is in more than one
    return [getOldStorageKey(), getV2FallbackStorageKey(), getStorageKey()];
  }

  async function readStoredHighlights() {
    const keys = getHighlightStorageKeys();
    const stored = await chrome.storage.local.get(keys);
    return Object.assign({}, ...keys.map((key) => toHighlightMap(stored[key])));
  }

  /**
   * Load highlights from storage (with backward compatibility for v1, v2, and legacy keys)
   */
  async function loadHighlights() {
    try {
      highlights = await readStoredHighlights();
      console.log('[Highlighter] Loaded', Object.keys(highlights).length, 'highlights');
    } catch (error) {
      console.error('[Highlighter] Error loading highlights:', error);
      highlights = {};
    }
  }

  /**
   * Save only what this tab changed. The service worker applies changes one at a time,
   * so tabs on the same page never overwrite each other's highlights.
   */
  async function saveHighlightChanges({ upsertIds = [], deleteIds = [], clear = false }) {
    const upserts = upsertIds.map((id) => highlights[id]).filter(Boolean);
    if (!clear && !upserts.length && !deleteIds.length) return true;
    const change = {
      type: 'APPLY_HIGHLIGHT_CHANGES',
      ...getPersistenceContext(),
      upserts: JSON.parse(JSON.stringify(upserts)),
      deletes: deleteIds,
      clear
    };

    let failure = '';
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await chrome.runtime.sendMessage(change);
        if (response?.success) return true;
        failure = response?.error || 'No response';
      } catch (error) {
        failure = error?.message || String(error);
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    console.error('[Highlighter] Error saving highlights:', failure);
    showToast('Highlight change was not saved. Reload the page and try again.');
    return false;
  }

  /**
   * Follow highlight changes saved elsewhere: another tab, the Side Panel or Reader View
   */
  async function onStoredHighlightsChanged(changes, areaName) {
    if (areaName !== 'local') return;
    for (const key of getHighlightStorageKeys()) {
      if (!changes[key]) continue;
      const before = toHighlightMap(changes[key].oldValue);
      const after = toHighlightMap(changes[key].newValue);

      const removedIds = Object.keys(before).filter((id) => !after[id] && highlights[id]);
      if (removedIds.length) {
        // The same highlight can still be stored under another key (for example during a migration)
        const stored = await readStoredHighlights();
        removedIds.filter((id) => !stored[id]).forEach(dropHighlight);
      }

      for (const [id, record] of Object.entries(after)) {
        const mine = highlights[id];
        if (mine ? (mine.updatedAt || 0) >= (record.updatedAt || 0) : Boolean(before[id])) continue;
        await showStoredHighlight(record);
      }
    }
    syncV2InteractionListeners();
    syncContentObserver();
  }

  async function showStoredHighlight(record) {
    highlights[record.id] = record;
    const spans = document.querySelectorAll(`[data-highlight-id="${record.id}"]`);
    if (spans.length) {
      spans.forEach((span) => applySpanAppearance(span, record, span.parentElement));
      return;
    }
    const res = await renderSingleHighlight(record);
    if (res?.rendered) {
      pendingHighlights.delete(record.id);
    } else {
      pendingHighlights.add(record.id);
      scheduleOrphanSettleCheck();
    }
  }

  /**
   * Create a new highlight from current selection or saved range
   */
  async function createHighlight(useRange = null, options = {}) {
    let range;
    let selectedText;

    if (useRange) {
      // Use provided range (from toolbar)
      range = useRange;
      selectedText = range.toString().trim();
    } else {
      // Use current selection
      const selection = window.getSelection();
      
      if (!selection || selection.rangeCount === 0 || selection.toString().trim() === '') {
        showToast('Please select some text to highlight');
        return null;
      }

      range = selection.getRangeAt(0);
      selectedText = selection.toString();
    }

    if (!selectedText || selectedText.trim() === '') {
      showToast('Please select some text to highlight');
      return null;
    }

    const highlightId = 'hl_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    const { layerId, pageUrl } = getPersistenceContext();
    const intent = options.intent === 'censor' ? 'censor' : 'highlight';
    const censorMode = options.censorMode === 'solid'
      ? 'solid'
      : (options.censorMode === 'bg-match' ? 'bg-match' : 'blur');
    
    const containerElement = range.commonAncestorContainer.nodeType === Node.TEXT_NODE 
      ? range.commonAncestorContainer.parentElement 
      : range.commonAncestorContainer;
    const anchorEngine = typeof PenaV2 !== 'undefined' ? PenaV2.AnchorEngine : null;
    const anchor = anchorEngine
      ? anchorEngine.captureAnchor(range, document.body)
      : null;
    const xpath = anchor?.dom?.xpath || getXPath(containerElement);
    const canonicalEl = document.querySelector('link[rel="canonical"]');
    const canonicalUrl = canonicalEl?.href || pageUrl;
    const context = typeof PenaV2 !== 'undefined' && PenaV2.ArticleExtractor?.extractHighlightContext
      ? PenaV2.ArticleExtractor.extractHighlightContext(range)
      : null;
    const now = Date.now();

    const record = {
      id: highlightId,
      text: selectedText,
      originalText: selectedText,
      liveText: selectedText,
      colorId: currentColor.id,
      intent,
      censorMode,
      tags: Array.isArray(options.tags) && PenaV2?.normalizeTags ? PenaV2.normalizeTags(options.tags) : [],
      timestamp: now,
      updatedAt: now,
      lastRevisitedAt: now,
      lastReviewedAt: null,
      layerId,
      pageUrl,
      canonicalUrl,
      pageTitle: (document.title || window.location.hostname || '').trim(),
      domain: (window.location.hostname || '').replace(/^www\./, '').toLowerCase(),
      xpath: xpath,
      containerTag: containerElement?.tagName ? containerElement.tagName.toLowerCase() : 'div',
      startOffset: range.startOffset,
      endOffset: range.endOffset,
      anchor,
      anchorStatus: 'live',
      context
    };
    
    // Wrap selection safely across multi-tag DOM boundaries (TreeWalker segment splitter)
    let createdSpans = [];
    if (anchorEngine && typeof anchorEngine.wrapRangeSafely === 'function') {
      createdSpans = anchorEngine.wrapRangeSafely(range, (_segText, _segIdx, parentEl) => {
        const span = document.createElement('span');
        span.dataset.highlightId = highlightId;
        applySpanAppearance(span, record, parentEl || containerElement);
        return span;
      }, highlightId);
    }

    if (createdSpans.length === 0) {
      const span = document.createElement('span');
      span.dataset.highlightId = highlightId;
      applySpanAppearance(span, record, containerElement);
      try {
        range.surroundContents(span);
        createdSpans = [span];
        applySpanAppearance(span, record, span.parentElement || containerElement);
      } catch (e) {
        console.error('[Highlighter] Error wrapping selection:', e);
        showToast('Cannot highlight this selection');
        return null;
      }
    }

    // Store highlight data with composite anchor and metadata
    highlights[highlightId] = record;

    if (typeof LayerManager !== 'undefined' && typeof LayerManager.ensurePersisted === 'function') {
      await LayerManager.ensurePersisted();
    }
    await saveHighlightChanges({ upsertIds: [highlightId] });
    syncV2InteractionListeners();
    const colorKey = typeof PenaV2 !== 'undefined' && PenaV2.normalizeColorIdToKey
      ? PenaV2.normalizeColorIdToKey(currentColor.id)
      : 'amber';
    recordSiteThemeHistory(colorKey, intent, createdSpans[0]?.parentElement || containerElement);

    // Pena Moments Tier 1 reward & Capability tracking (strictly post-persistence)
    if (typeof PenaV2 !== 'undefined') {
      if (intent === 'censor') {
        PenaV2.recordCapability?.('private-by-design');
        PenaV2.reward?.({ type: 'redaction-applied', entityId: highlightId, spans: createdSpans });
      } else {
        PenaV2.recordCapability?.('first-mark');
        PenaV2.reward?.({ type: 'highlight-applied', entityId: highlightId, spans: createdSpans });
      }
    }

    // Phase 2: auto-capture deduplicated Saved Page Version on first highlight (respects SensitivePageGuard)
    maybeAutoSavePageVersion();
    
    // Clear selection
    const selection = window.getSelection();
    if (selection) {
      selection.removeAllRanges();
    }
    
    console.log('[Highlighter] Created highlight:', highlightId);
    return highlightId;
  }

  /**
   * Take a highlight off the page and out of memory, without touching storage
   */
  function dropHighlight(highlightId) {
    document.querySelectorAll(`[data-highlight-id="${highlightId}"]`).forEach((span) => {
      const parent = span.parentNode;
      if (!parent) return;
      while (span.firstChild) {
        parent.insertBefore(span.firstChild, span);
      }
      parent.removeChild(span);
      parent.normalize(); // Merge adjacent text nodes
    });

    delete highlights[highlightId];
    pendingHighlights.delete(highlightId);
  }

  /**
   * Remove a highlight by ID
   */
  async function removeHighlight(highlightId) {
    dropHighlight(highlightId);
    await saveHighlightChanges({ deleteIds: [highlightId] });
    syncV2InteractionListeners();
    syncContentObserver();
    
    console.log('[Highlighter] Removed highlight:', highlightId);
  }

  /**
   * Update an existing highlight's color
   */
  async function updateHighlightColor(highlightId, colorId) {
    const hl = highlights[highlightId];
    if (!hl) return false;
    const numId = parseInt(colorId, 10);
    const color = COLORS.find((c) => c.id === numId);
    if (!color) return false;

    hl.colorId = color.id;
    hl.intent = 'highlight';
    let firstParent = null;
    document.querySelectorAll(`[data-highlight-id="${highlightId}"]`).forEach((span) => {
      if (!firstParent && span.parentElement) firstParent = span.parentElement;
      applySpanAppearance(span, hl, span.parentElement);
    });
    hl.updatedAt = Date.now();
    await saveHighlightChanges({ upsertIds: [highlightId] });
    const colorKey = typeof PenaV2 !== 'undefined' && PenaV2.normalizeColorIdToKey
      ? PenaV2.normalizeColorIdToKey(color.id)
      : 'amber';
    recordSiteThemeHistory(colorKey, 'highlight', firstParent);
    return true;
  }

  async function updateHighlightIntent(highlightId, intent, censorMode = 'blur') {
    const hl = highlights[highlightId];
    if (!hl) return false;
    hl.intent = intent === 'censor' ? 'censor' : 'highlight';
    hl.censorMode = censorMode === 'solid'
      ? 'solid'
      : (censorMode === 'bg-match' ? 'bg-match' : 'blur');
    if (hl.censorMode === 'bg-match') {
      const firstSpan = document.querySelector(`[data-highlight-id="${highlightId}"]`);
      hl.censorBgColor = resolveEffectiveBackgroundColor(firstSpan?.parentElement);
    } else {
      delete hl.censorBgColor;
    }
    document.querySelectorAll(`[data-highlight-id="${highlightId}"]`).forEach((span) => {
      applySpanAppearance(span, hl, span.parentElement);
    });
    hl.updatedAt = Date.now();
    await saveHighlightChanges({ upsertIds: [highlightId] });
    return true;
  }

  /**
   * Update an existing highlight's note
   */
  async function updateHighlightNote(highlightId, noteText) {
    const hl = highlights[highlightId];
    if (!hl) return false;
    const trimmed = String(noteText || '').trim();
    if (trimmed) {
      hl.note = trimmed;
    } else {
      delete hl.note;
    }
    document.querySelectorAll(`[data-highlight-id="${highlightId}"]`).forEach((span) => {
      if (trimmed) {
        span.dataset.note = trimmed;
        span.classList.add('exl-hl-has-note');
      } else {
        delete span.dataset.note;
        span.classList.remove('exl-hl-has-note');
      }
    });
    hl.updatedAt = Date.now();
    await saveHighlightChanges({ upsertIds: [highlightId] });
    return true;
  }

  async function updateHighlightTags(highlightId, rawTags) {
    const hl = highlights[highlightId];
    if (!hl) return false;
    const clean = typeof PenaV2 !== 'undefined' && PenaV2.normalizeTags
      ? PenaV2.normalizeTags(rawTags)
      : (Array.isArray(rawTags) ? rawTags : []);
    hl.tags = clean;
    hl.updatedAt = Date.now();
    await saveHighlightChanges({ upsertIds: [highlightId] });
    return true;
  }

  function scheduleOrphanSettleCheck() {
    clearTimeout(orphanSettleTimer);
    if (pendingHighlights.size === 0) {
      stopContentObserver();
      return;
    }
    orphanSettleTimer = setTimeout(async () => {
      if (pendingHighlights.size === 0) {
        stopContentObserver();
        return;
      }
      const changedIds = [];
      for (const id of Array.from(pendingHighlights)) {
        const hl = highlights[id];
        if (!hl) {
          pendingHighlights.delete(id);
          continue;
        }
        if (document.querySelector(`[data-highlight-id="${id}"]`)) {
          pendingHighlights.delete(id);
          continue;
        }
        if (hl.anchorStatus !== 'orphaned') {
          hl.anchorStatus = 'orphaned';
          hl.updatedAt = Date.now();
          changedIds.push(id);
        }
      }
      await saveHighlightChanges({ upsertIds: changedIds });
      syncContentObserver();
    }, 3500);
  }

  /**
   * Clear all highlights on the current page
   */
  async function clearCurrentPageHighlights() {
    document.querySelectorAll(`.${HIGHLIGHT_CLASS_PREFIX}`).forEach((span) => {
      const parent = span.parentNode;
      if (!parent) return;
      while (span.firstChild) {
        parent.insertBefore(span.firstChild, span);
      }
      parent.removeChild(span);
      parent.normalize();
    });

    highlights = {};
    pendingHighlights.clear();
    await saveHighlightChanges({ clear: true });
    syncV2InteractionListeners();
    stopContentObserver();
    return true;
  }

  /**
   * Render all highlights on page (async to allow for batch processing)
   */
  async function renderHighlights() {
    const highlightList = Object.values(highlights);
    const changedIds = [];
    const now = Date.now();
    
    for (let i = 0; i < highlightList.length; i++) {
      const highlight = highlightList[i];
      if (!highlights[highlight.id]) continue; // Removed elsewhere while this loop was yielding
      const res = await renderSingleHighlight(highlight);
      if (!res || !res.rendered) {
        pendingHighlights.add(highlight.id);
      } else {
        pendingHighlights.delete(highlight.id);
        highlight.lastRevisitedAt = now;
        if (res.metadataChanged) changedIds.push(highlight.id);
      }
      
      // Yield to browser every 10 highlights to avoid blocking
      if (i > 0 && i % 10 === 0) {
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }

    await saveHighlightChanges({ upsertIds: changedIds });

    if (pendingHighlights.size > 0) {
      syncContentObserver();
      scheduleOrphanSettleCheck();
    } else {
      stopContentObserver();
    }
    syncV2InteractionListeners();

    // Check saved page version drift non-blockingly on revisit
    if (highlightList.length > 0) {
      setTimeout(() => checkPageVersionOnRevisit(), 650);
    }
  }

  /**
   * Retry rendering highlights that failed initially
   */
  async function retryPendingHighlights() {
    const toRetry = Array.from(pendingHighlights);
    const changedIds = [];
    
    for (const highlightId of toRetry) {
      const highlight = highlights[highlightId];
      if (highlight) {
        const res = await renderSingleHighlight(highlight);
        if (res && res.rendered) {
          pendingHighlights.delete(highlightId);
          highlight.lastRevisitedAt = Date.now();
          if (res.metadataChanged) changedIds.push(highlightId);
        }
      } else {
        pendingHighlights.delete(highlightId);
      }
      
      if (typeof scheduler !== 'undefined' && typeof scheduler.yield === 'function') {
        await scheduler.yield();
      } else {
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }

    await saveHighlightChanges({ upsertIds: changedIds });

    if (pendingHighlights.size === 0) {
      clearTimeout(orphanSettleTimer);
      stopContentObserver();
    } else {
      scheduleOrphanSettleCheck();
    }
    syncV2InteractionListeners();
  }

  /**
   * Render a single highlight using 4-Tier Multi-Strategy AnchorEngine (falls back to legacy single-node)
   */
  async function renderSingleHighlight(highlight) {
    try {
      if (document.querySelector(`[data-highlight-id="${highlight.id}"]`)) {
        return { rendered: true, metadataChanged: false };
      }

      const anchorEngine = typeof PenaV2 !== 'undefined' ? PenaV2.AnchorEngine : null;
      if (anchorEngine && typeof anchorEngine.resolveAnchor === 'function') {
        const resolved = anchorEngine.resolveAnchor(highlight, document.body);
        if (resolved && resolved.range && resolved.status !== 'pending' && resolved.status !== 'orphaned') {
          let metadataChanged = false;
          const prevStatus = highlight.anchorStatus;
          highlight.anchorStatus = resolved.status;
          if (!highlight.originalText) highlight.originalText = highlight.text;
          if (resolved.status === 'changed') {
            highlight.liveText = resolved.liveText || highlight.text;
            metadataChanged = true;
          } else {
            highlight.liveText = highlight.originalText || highlight.text;
            if (resolved.refreshedAnchor) {
              highlight.anchor = resolved.refreshedAnchor;
              highlight.xpath = resolved.refreshedAnchor.dom?.xpath || highlight.xpath;
              metadataChanged = true;
            }
            if (prevStatus && prevStatus !== resolved.status) {
              metadataChanged = true;
            }
          }

          const spans = anchorEngine.wrapRangeSafely(resolved.range, (_segText, _segIdx, parentEl) => {
            const span = document.createElement('span');
            span.dataset.highlightId = highlight.id;
            applySpanAppearance(span, highlight, parentEl);
            return span;
          }, highlight.id);

          if (spans.length > 0) {
            return { rendered: true, metadataChanged };
          }
        }
        return { rendered: false, metadataChanged: false };
      }

      // Legacy fallback if AnchorEngine unavailable
      let containerElement = getElementByXPath(highlight.xpath);
      if (!containerElement) {
        containerElement = findContainerByText(highlight.text, highlight.containerTag);
      }
      if (!containerElement) {
        return { rendered: false, metadataChanged: false };
      }

      const textNodes = getTextNodesIn(containerElement);
      for (const textNode of textNodes) {
        const text = textNode.textContent;
        const index = text.indexOf(highlight.text);
        if (index !== -1) {
          const range = document.createRange();
          range.setStart(textNode, index);
          range.setEnd(textNode, index + highlight.text.length);
          const span = document.createElement('span');
          span.dataset.highlightId = highlight.id;
          applySpanAppearance(span, highlight, textNode.parentElement || containerElement);
          try {
            range.surroundContents(span);
            applySpanAppearance(span, highlight, span.parentElement || containerElement);
            return { rendered: true, metadataChanged: false };
          } catch (e) {
            console.warn('[Highlighter] Could not wrap text for highlight:', highlight.id, e);
            return { rendered: false, metadataChanged: false };
          }
        }
      }

      return { rendered: false, metadataChanged: false };
    } catch (e) {
      console.warn('[Highlighter] Error rendering highlight:', highlight.id, e);
      return { rendered: false, metadataChanged: false };
    }
  }

  /**
   * Find container element by searching for text content (fallback strategy)
   */
  function findContainerByText(text, tagName = null) {
    // Search in article/main content areas first
    const contentAreas = [
      'article',
      '.article-column',
      '.content',
      'main',
      '[role="main"]',
      '.slds-rich-text-editor__output',
      '.uiOutputRichText',
      '.forceOutputRichText'
    ];

    for (const selector of contentAreas) {
      const containers = document.querySelectorAll(selector);
      for (const container of containers) {
        if (container.textContent.includes(text)) {
          // If we have a tag name preference, try to find it within this container
          if (tagName) {
            const specificElement = Array.from(container.querySelectorAll(tagName))
              .find(el => el.textContent.includes(text));
            if (specificElement) return specificElement;
          }
          return container;
        }
      }
    }

    // Last resort: search entire body
    return document.body;
  }

  /**
   * Get all text nodes within an element
   */
  function getTextNodesIn(element) {
    const textNodes = [];
    const walk = document.createTreeWalker(
      element,
      NodeFilter.SHOW_TEXT,
      null,
      false
    );

    let node;
    while (node = walk.nextNode()) {
      // Skip empty text nodes
      if (node.textContent.trim().length > 0) {
        textNodes.push(node);
      }
    }

    return textNodes;
  }

  /**
   * Setup context menu for removing highlights
   */
  function setupContextMenu() {
    if (contextMenuHandler) {
      document.removeEventListener('contextmenu', contextMenuHandler);
    }
    contextMenuHandler = (e) => {
      const target = e.target.closest(`.${HIGHLIGHT_CLASS_PREFIX}`);
      if (target && target.dataset.highlightId) {
        e.preventDefault();
        showRemoveContextMenu(e.pageX, e.pageY, target.dataset.highlightId);
      }
    };
    document.addEventListener('contextmenu', contextMenuHandler);
  }

  /**
   * Show context menu for removing highlight
   */
  function showRemoveContextMenu(x, y, highlightId) {
    // Remove existing menu
    const existingMenu = document.querySelector('.exl-hl-context-menu');
    if (existingMenu) {
      existingMenu.remove();
    }

    const menu = document.createElement('div');
    menu.className = 'exl-hl-context-menu';
    menu.style.cssText = `
      position: fixed;
      left: ${x}px;
      top: ${y}px;
      background: white;
      border: 1px solid #ddd;
      border-radius: 4px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.15);
      padding: 0.5rem 0;
      z-index: 1000000;
      font-family: Inter, sans-serif;
      font-size: 14px;
    `;

    const removeBtn = document.createElement('div');
    removeBtn.textContent = '🗑️ Remove Highlight';
    removeBtn.style.cssText = `
      padding: 0.5rem 1rem;
      cursor: pointer;
      white-space: nowrap;
    `;
    removeBtn.addEventListener('mouseenter', () => {
      removeBtn.style.background = '#f5f5f5';
    });
    removeBtn.addEventListener('mouseleave', () => {
      removeBtn.style.background = 'transparent';
    });
    removeBtn.addEventListener('click', () => {
      removeHighlight(highlightId);
      menu.remove();
    });

    menu.appendChild(removeBtn);
    document.body.appendChild(menu);

    // Close menu on click outside
    const closeMenu = (e) => {
      if (!menu.contains(e.target)) {
        menu.remove();
        document.removeEventListener('click', closeMenu);
      }
    };
    setTimeout(() => {
      document.addEventListener('click', closeMenu);
    }, 100);
  }

  function buildSpanRange(highlightId) {
    const spans = Array.from(document.querySelectorAll(`[data-highlight-id="${highlightId}"]`));
    if (!spans.length) return null;
    try {
      const range = document.createRange();
      range.setStartBefore(spans[0]);
      range.setEndAfter(spans[spans.length - 1]);
      return range;
    } catch (_) {
      return null;
    }
  }

  function getHighlightRecordById(highlightId) {
    const hl = highlights[highlightId];
    if (!hl) return null;
    const range = buildSpanRange(highlightId);
    if (!range) return null;
    const colorKey = typeof PenaV2 !== 'undefined' && PenaV2.normalizeColorIdToKey
      ? PenaV2.normalizeColorIdToKey(hl.colorId)
      : 'amber';
    return {
      id: hl.id,
      range,
      text: hl.text || range.toString(),
      originalText: hl.originalText || hl.text || '',
      liveText: hl.liveText || range.toString(),
      colorKey,
      note: hl.note || '',
      tags: Array.isArray(hl.tags) ? hl.tags : [],
      intent: hl.intent || 'highlight',
      censorMode: hl.censorMode || 'blur',
      anchorStatus: hl.anchorStatus || 'live',
      timestamp: hl.timestamp || Date.now()
    };
  }

  function refreshDisabledDomainState() {
    return new Promise((resolve) => {
      try {
        const host = window.location.hostname.replace(/^www\./, '').toLowerCase();
        chrome.storage.local.get(['exl_hl_disabled_domains'], (res) => {
          const list = Array.isArray(res?.exl_hl_disabled_domains) ? res.exl_hl_disabled_domains : [];
          isSiteDisabled = list.includes(host);
          resolve(isSiteDisabled);
        });
      } catch (_) {
        isSiteDisabled = false;
        resolve(false);
      }
    });
  }

  const highlightEngineAdapter = {
    async create({ range, text, colorKey, note = '', intent = 'highlight', censorMode = 'blur' }) {
      const penaColorId = typeof PenaV2 !== 'undefined' && PenaV2.colorKeyToPenaId
        ? PenaV2.colorKeyToPenaId(colorKey)
        : 4;
      setColor(penaColorId);
      const id = await createHighlight(range, { intent, censorMode });
      if (!id) return null;
      if (note && note.trim()) {
        await updateHighlightNote(id, note);
      }
      return getHighlightRecordById(id) || {
        id,
        range,
        text: String(text || '').trim(),
        colorKey: colorKey || 'amber',
        note: String(note || '').trim(),
        intent,
        censorMode
      };
    },
    async update(id, patch) {
      if (!highlights[id]) return null;
      if (patch.intent !== undefined || patch.censorMode !== undefined) {
        await updateHighlightIntent(id, patch.intent || highlights[id].intent || 'highlight', patch.censorMode || highlights[id].censorMode || 'blur');
      }
      if (patch.colorKey !== undefined && patch.intent !== 'censor') {
        const penaColorId = typeof PenaV2 !== 'undefined' && PenaV2.colorKeyToPenaId
          ? PenaV2.colorKeyToPenaId(patch.colorKey)
          : 4;
        await updateHighlightColor(id, penaColorId);
      }
      if (patch.note !== undefined) {
        await updateHighlightNote(id, patch.note);
      }
      if (patch.tags !== undefined) {
        await updateHighlightTags(id, patch.tags);
      }
      return getHighlightRecordById(id);
    },
    async delete(id) {
      await removeHighlight(id);
      return true;
    },
    getById(id) {
      return getHighlightRecordById(id);
    },
    hitTest(clientX, clientY, clickTarget = null) {
      if (Object.keys(highlights).length === 0) return null;
      const targetEl = clickTarget && clickTarget.nodeType === Node.ELEMENT_NODE
        ? clickTarget
        : (clickTarget && clickTarget.parentElement ? clickTarget.parentElement : null);
      let span = targetEl?.closest?.(`.${HIGHLIGHT_CLASS_PREFIX}[data-highlight-id]`);
      // Only invoke document.elementFromPoint (which forces layout) when no DOM event target was supplied
      if (!span && !clickTarget && typeof document.elementFromPoint === 'function') {
        hitTestEfpCalls += 1;
        const ptEl = document.elementFromPoint(clientX, clientY);
        span = ptEl?.closest?.(`.${HIGHLIGHT_CLASS_PREFIX}[data-highlight-id]`);
      }
      if (!span || !span.dataset.highlightId) return null;
      return getHighlightRecordById(span.dataset.highlightId);
    }
  };

  /**
   * Setup Popup Bar v2 Shadow DOM Overlay & Selection Listeners
   */
  async function setupSelectionToolbar() {
    if (typeof PenaV2 === 'undefined' || typeof PenaV2.HighlighterOverlay !== 'function') {
      console.warn('[Highlighter] PenaV2.HighlighterOverlay not loaded');
      return;
    }

    if (v2Overlay) {
      v2Overlay.destroy();
      v2Overlay = null;
    }

    v2Overlay = new PenaV2.HighlighterOverlay({
      engine: highlightEngineAdapter,
      articleEl: null,
      onToast: showToast,
      onStampColorSync: (colorKey) => {
        try {
          chrome.storage.sync.set({ highlighterStampColor: colorKey });
        } catch (_) {}
      }
    });

    await refreshDisabledDomainState();
    const prefs = await PenaV2.getPopupBarPrefs();
    v2Enabled = prefs.highlighterEnabled !== false;
    v2Overlay.setMode(prefs.highlighterStyle || 'pill');
    v2Overlay.setStampColor(prefs.highlighterStampColor || 'amber');

    if (v2SyncListener) {
      chrome.storage.onChanged.removeListener(v2SyncListener);
    }
    v2SyncListener = (changes, areaName) => {
      if (!v2Overlay) return;
      if (areaName === 'sync') {
        if (changes.highlighterStyle?.newValue) {
          v2Overlay.setMode(changes.highlighterStyle.newValue);
        }
        if (changes.highlighterStampColor?.newValue) {
          v2Overlay.setStampColor(changes.highlighterStampColor.newValue);
        }
        if (changes.highlighterEnabled !== undefined) {
          v2Enabled = changes.highlighterEnabled.newValue !== false;
          if (!v2Enabled) v2Overlay.hide(true);
        }
        if (changes.hl_censor_lock !== undefined) {
          syncCensorLockState(changes.hl_censor_lock.newValue);
        }
        if (changes.hl_palette_polarity_overrides?.newValue) {
          const host = window.location.hostname || 'local-file';
          const nextPol = changes.hl_palette_polarity_overrides.newValue[host];
          if (nextPol) {
            palettePolarityOverride = nextPol;
            refreshAllHighlightPolarities();
          }
        }
      } else if (areaName === 'local' && changes.exl_hl_disabled_domains) {
        const host = window.location.hostname.replace(/^www\./, '').toLowerCase();
        const list = Array.isArray(changes.exl_hl_disabled_domains.newValue)
          ? changes.exl_hl_disabled_domains.newValue
          : [];
        isSiteDisabled = list.includes(host);
        if (isSiteDisabled) v2Overlay.hide(true);
      }
    };
    chrome.storage.onChanged.addListener(v2SyncListener);

    let pointerDownPos = null;
    let keyTimer = null;
    let hoverPending = false;
    let scrollRaf = null;

    const isInsideOverlay = (e) => (
      v2Overlay?.host &&
      typeof e.composedPath === 'function' &&
      e.composedPath().includes(v2Overlay.host)
    );

    v2PointerDownHandler = (e) => {
      if (isInsideOverlay(e)) return;
      pointerDownPos = { x: e.clientX, y: e.clientY };
      if (v2Overlay?.isOpen) v2Overlay.hide(false);
      v2Overlay?.hideHoverNote();
    };

    v2PointerUpHandler = (e) => {
      if (!v2Overlay || !v2Enabled || isSiteDisabled) return;
      if (isInsideOverlay(e)) return;
      if (e.target && e.target.closest && e.target.closest('[data-ui-chrome="true"], .exl-hl-banner, #pena-floating-corner-host')) {
        return;
      }

      const upPos = { x: e.clientX, y: e.clientY };
      const dist = pointerDownPos ? Math.hypot(upPos.x - pointerDownPos.x, upPos.y - pointerDownPos.y) : 0;
      pointerDownPos = null;

      requestAnimationFrame(() => {
        if (!v2Overlay || !v2Enabled || isSiteDisabled) return;
        const sel = window.getSelection();
        if (PenaV2.isSelectionAllowed(sel)) {
          v2Overlay.open({
            range: sel.getRangeAt(0),
            text: sel.toString(),
            recordId: null,
            pointer: upPos
          });
          return;
        }
        if (dist < 6) {
          const hit = highlightEngineAdapter.hitTest(upPos.x, upPos.y, e.target);
          if (hit) {
            v2Overlay.open({
              range: hit.range,
              text: hit.text,
              recordId: hit.id,
              pointer: upPos
            });
          }
        }
      });
    };

    v2KeyUpHandler = (e) => {
      if (!v2Overlay || !v2Enabled || isSiteDisabled) return;
      if (!e.shiftKey && e.key !== 'Shift') return;
      clearTimeout(keyTimer);
      keyTimer = setTimeout(() => {
        if (!v2Overlay || !v2Enabled || isSiteDisabled) return;
        const sel = window.getSelection();
        if (PenaV2.isSelectionAllowed(sel)) {
          v2Overlay.open({
            range: sel.getRangeAt(0),
            text: sel.toString(),
            recordId: null,
            pointer: null
          });
        }
      }, 140);
    };

    v2PointerMoveHandler = (e) => {
      if (!v2Overlay || hoverPending || v2Overlay.isOpen || pointerDownPos || isSiteDisabled) return;
      if (Object.keys(highlights).length === 0) return;
      hoverPending = true;
      requestAnimationFrame(() => {
        hoverPending = false;
        if (!v2Overlay || v2Overlay.isOpen || Object.keys(highlights).length === 0) return;
        const hit = highlightEngineAdapter.hitTest(e.clientX, e.clientY, e.target);
        if (hit && hit.note) v2Overlay.showHoverNote(hit);
        else v2Overlay.hideHoverNote();
      });
    };

    v2ScrollResizeHandler = () => {
      if (!v2Overlay?.isOpen || scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => {
        scrollRaf = null;
        if (v2Overlay?.isOpen) v2Overlay.reposition();
      });
    };

    // Keep high-frequency scroll/resize listener dynamically synced with overlay open state
    const origOpen = v2Overlay.open.bind(v2Overlay);
    v2Overlay.open = (...args) => {
      const res = origOpen(...args);
      syncV2InteractionListeners();
      return res;
    };
    const origHide = v2Overlay.hide.bind(v2Overlay);
    v2Overlay.hide = (...args) => {
      const res = origHide(...args);
      syncV2InteractionListeners();
      return res;
    };

    document.addEventListener('pointerdown', v2PointerDownHandler);
    document.addEventListener('pointerup', v2PointerUpHandler);
    document.addEventListener('keyup', v2KeyUpHandler);
    syncV2InteractionListeners();
  }

  /**
   * Hide selection toolbar / v2 overlay
   */
  function hideSelectionToolbar() {
    selectionDecisionPending = false;
    selectionDecisionChoice = null;
    selectionPaletteLocked = false;
    if (selectionToolbar) {
      selectionToolbar.remove();
      selectionToolbar = null;
    }
    savedRange = null;
    if (v2Overlay) {
      v2Overlay.hide(true);
    }
  }

  /**
   * Set current highlight color
   */
  function setColor(colorId) {
    const color = COLORS.find(c => c.id === colorId);
    if (color) {
      currentColor = color;
      console.log('[Highlighter] Color set to:', color.name);
    }
  }

  /**
   * Get current highlight color
   */
  function getCurrentColor() {
    return currentColor;
  }

  /**
   * Get all available colors
   */
  function getColors() {
    return COLORS;
  }

  /**
   * Get XPath for an element (ignoring dynamic Aura attributes)
   */
  function getXPath(element) {
    if (element.id && !element.id.includes(':') && !element.id.match(/^\d/)) {
      // Use ID if it's stable (not Aura-generated IDs with colons or starting with numbers)
      return `//*[@id="${element.id}"]`;
    }
    
    if (element === document.body) {
      return '/html/body';
    }

    // Build path using stable attributes (classes, not data-aura-* attributes)
    let index = 0;
    const siblings = element.parentNode.childNodes;
    
    for (let i = 0; i < siblings.length; i++) {
      const sibling = siblings[i];
      if (sibling === element) {
        // Try to use stable class names if available
        const stableClasses = getStableClasses(element);
        if (stableClasses.length > 0) {
          const classSelector = stableClasses.map(c => `contains(@class, "${c}")`).join(' and ');
          return getXPath(element.parentNode) + '/' + element.tagName.toLowerCase() + 
                 '[' + classSelector + '][' + (index + 1) + ']';
        }
        return getXPath(element.parentNode) + '/' + element.tagName.toLowerCase() + '[' + (index + 1) + ']';
      }
      if (sibling.nodeType === 1 && sibling.tagName === element.tagName) {
        // Only count siblings with matching stable classes
        const siblingClasses = getStableClasses(sibling);
        const elementClasses = getStableClasses(element);
        if (siblingClasses.length === 0 || elementClasses.length === 0 || 
            arraysOverlap(siblingClasses, elementClasses)) {
          index++;
        }
      }
    }
  }

  /**
   * Get stable class names (exclude Aura/LWC dynamic classes)
   */
  function getStableClasses(element) {
    if (!element.className || typeof element.className !== 'string') return [];
    
    const classes = element.className.split(/\s+/).filter(c => {
      // Exclude dynamic/generated classes
      return c && 
             !c.startsWith('lwc-') && 
             !c.match(/^data-/) &&
             !c.match(/^\d/) &&
             !c.includes(':');
    });
    
    return classes.slice(0, 2); // Use first 2 stable classes for specificity
  }

  /**
   * Check if two arrays have any common elements
   */
  function arraysOverlap(arr1, arr2) {
    return arr1.some(item => arr2.includes(item));
  }

  /**
   * Get element by XPath
   */
  function getElementByXPath(xpath) {
    return document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
  }

  /**
   * Show toast notification
   */
  function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'exl-hl-toast';
    toast.textContent = message;
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, 3000);
  }

  /**
   * Get all highlights data (for export)
   */
  function getAllHighlights() {
    return { [getStorageKey()]: highlights };
  }

  /**
   * Import highlights data
   */
  async function importHighlights(data) {
    const key = getStorageKey();
    if (data[key]) {
      highlights = { ...highlights, ...toHighlightMap(data[key]) };
      await saveHighlightChanges({ upsertIds: Object.keys(highlights) });
      await renderHighlights();
      console.log('[Highlighter] Imported', Object.keys(highlights).length, 'highlights');
    }
  }

  /**
   * Switch to a different layer (clear current highlights and load new layer)
   */
  async function switchLayer() {
    console.log('[Highlighter] Switching layer...');
    
    // Clear all current highlight spans from DOM
    document.querySelectorAll(`.${HIGHLIGHT_CLASS_PREFIX}`).forEach(span => {
      const parent = span.parentNode;
      if (parent) {
        while (span.firstChild) {
          parent.insertBefore(span.firstChild, span);
        }
        parent.removeChild(span);
        parent.normalize();
      }
    });
    
    // Clear pending highlights for previous layer
    pendingHighlights.clear();
    
    // Load highlights for new active layer
    await loadHighlights();
    await renderHighlights();
    
    console.log('[Highlighter] Switched layer, loaded', Object.keys(highlights).length, 'highlights');
  }

  /**
   * Reload highlights for new URL (called when URL changes in SPA)
   * Clears existing highlights from DOM and loads highlights for new URL
   */
  async function reloadForNewUrl() {
    console.log('[Highlighter] Reloading highlights for new URL:', window.location.href);
    
    // Clear all current highlight spans from DOM
    document.querySelectorAll(`.${HIGHLIGHT_CLASS_PREFIX}`).forEach(span => {
      const parent = span.parentNode;
      if (parent) {
        while (span.firstChild) {
          parent.insertBefore(span.firstChild, span);
        }
        parent.removeChild(span);
        parent.normalize();
      }
    });
    
    // Clear pending highlights
    pendingHighlights.clear();
    
    // Clear current highlights object
    highlights = {};
    
    // Wait for DOM to be ready before loading and rendering
    const domReady = await waitForDOMReady();
    if (!domReady) {
      console.warn('[Highlighter] DOM not ready after timeout, proceeding anyway');
    }
    
    // Load highlights for new URL
    await loadHighlights();
    
    // Render highlights
    await renderHighlights();
    
    console.log('[Highlighter] Reloaded', Object.keys(highlights).length, 'highlights for new URL');
  }

  /**
   * Cleanup
   */
  function cleanup() {
    try { chrome.storage.onChanged.removeListener(onStoredHighlightsChanged); } catch (_) {}

    // Disconnect content observer
    stopContentObserver();
    contentObserver = null;

    // Remove all highlight spans
    document.querySelectorAll(`.${HIGHLIGHT_CLASS_PREFIX}`).forEach(span => {
      const parent = span.parentNode;
      if (!parent) return;
      while (span.firstChild) {
        parent.insertBefore(span.firstChild, span);
      }
      parent.removeChild(span);
    });

    // Remove context menus and toolbars
    document.querySelectorAll('.exl-hl-context-menu').forEach(menu => menu.remove());
    hideSelectionToolbar();

    if (v2Overlay) {
      v2Overlay.destroy();
      v2Overlay = null;
    }

    if (v2SyncListener) {
      try { chrome.storage.onChanged.removeListener(v2SyncListener); } catch (_) {}
      v2SyncListener = null;
    }

    // Remove event listeners
    if (contextMenuHandler) {
      document.removeEventListener('contextmenu', contextMenuHandler);
      contextMenuHandler = null;
    }
    if (v2PointerDownHandler) {
      document.removeEventListener('pointerdown', v2PointerDownHandler);
      v2PointerDownHandler = null;
    }
    if (v2PointerUpHandler) {
      document.removeEventListener('pointerup', v2PointerUpHandler);
      v2PointerUpHandler = null;
    }
    if (v2KeyUpHandler) {
      document.removeEventListener('keyup', v2KeyUpHandler);
      v2KeyUpHandler = null;
    }
    if (v2PointerMoveHandler) {
      if (v2PointerMoveAttached) {
        document.removeEventListener('pointermove', v2PointerMoveHandler);
        v2PointerMoveAttached = false;
      }
      v2PointerMoveHandler = null;
    }
    if (v2ScrollResizeHandler) {
      if (v2ScrollResizeAttached) {
        window.removeEventListener('scroll', v2ScrollResizeHandler);
        window.removeEventListener('resize', v2ScrollResizeHandler);
        v2ScrollResizeAttached = false;
      }
      v2ScrollResizeHandler = null;
    }

    if (tmPolarityListener) {
      document.removeEventListener('tm:polarity-changed', tmPolarityListener);
      tmPolarityListener = null;
    }
    if (tmSurfacesListener) {
      document.removeEventListener('tm:surfaces-updated', tmSurfacesListener);
      tmSurfacesListener = null;
    }
    if (hostThemeObserver) {
      hostThemeObserver.disconnect();
      hostThemeObserver = null;
    }
    clearTimeout(hostThemeRefreshTimer);
    hostThemeRefreshTimer = null;

    clearTimeout(orphanSettleTimer);
    orphanSettleTimer = null;
    highlights = {};
    pendingHighlights.clear();
    isInitialized = false;
    console.log('[Highlighter] Cleaned up');
  }

  return {
    init,
    createHighlight,
    removeHighlight,
    updateHighlightColor,
    updateHighlightNote,
    updateHighlightTags,
    getHighlightById: (id) => (highlights[id] ? { ...highlights[id] } : null),
    clearCurrentPageHighlights,
    setColor,
    getCurrentColor,
    getColors,
    getSelectionToolbarPreference,
    setSelectionToolbarPreference,
    getAllHighlights,
    importHighlights,
    switchLayer,
    reloadForNewUrl,
    hideSelectionToolbar,
    setPalettePolarity,
    getHighlightRecordsList,
    getPerfStats: () => ({
      v2PointerMoveAttached,
      v2ScrollResizeAttached,
      contentObserverActive,
      hostThemeObserverActive: Boolean(hostThemeObserver),
      hitTestEfpCalls,
      highlightCount: Object.keys(highlights).length,
      pendingCount: pendingHighlights.size
    }),
    cleanup
  };
})();

if (typeof window !== 'undefined') {
  window.Highlighter = Highlighter;
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = Highlighter;
}
