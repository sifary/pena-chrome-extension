/**
 * ThemeMismatchPrompt — Smart History-vs-Page Polarity Detector & Ambient Toast
 *
 * Detects when a user returns to a site where they previously highlighted using a palette
 * suited to the opposite page theme (e.g., warm light swatches on a site now rendered in dark mode).
 *
 * Safeguards:
 *  - Strictly ignores `intent === 'censor'` highlights (never prompts for intentional redactions)
 *  - Respects manual per-site theme overrides (`tm_site_overrides`)
 *  - Respects per-polarity dismissal (`promptDismissedForPolarity`)
 *  - Auto-collapses after 10 seconds (pauses on hover) into a tiny unobtrusive corner pill
 *  - Renders inside its own isolated Shadow DOM Top Layer (`popover="manual"`)
 */
(function (global) {
  'use strict';

  const PROMPT_CSS = `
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
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif !important;
      color-scheme: dark;
    }
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    .tm-layer {
      position: fixed;
      inset: 0;
      width: 100vw;
      height: 100vh;
      border: none;
      background: transparent;
      padding: 0;
      margin: 0;
      overflow: visible;
      pointer-events: none;
      z-index: 2147483647;
    }
    .tm-layer:popover-open { display: block; }
    .tm-slot {
      position: fixed;
      right: 20px;
      bottom: 20px;
      pointer-events: none;
      display: flex;
      justify-content: flex-end;
      align-items: flex-end;
    }
    .tm-card {
      pointer-events: auto;
      width: 344px;
      max-width: calc(100vw - 32px);
      background: rgba(16, 19, 28, 0.94);
      backdrop-filter: blur(18px) saturate(160%);
      -webkit-backdrop-filter: blur(18px) saturate(160%);
      border: 1px solid rgba(129, 140, 248, 0.34);
      border-radius: 18px;
      padding: 15px 16px 14px;
      color: #F8FAFC;
      box-shadow:
        0 22px 48px -12px rgba(0, 0, 0, 0.62),
        0 0 0 1px rgba(255, 255, 255, 0.06) inset;
      opacity: 0;
      transform: translate3d(0, 14px, 0) scale(0.96);
      transition:
        opacity 180ms ease,
        transform 220ms cubic-bezier(0.16, 1, 0.3, 1),
        border-radius 180ms ease,
        width 200ms ease,
        padding 180ms ease;
    }
    .tm-card.is-open {
      opacity: 1;
      transform: translate3d(0, 0, 0) scale(1);
    }
    .tm-card.is-collapsed {
      width: auto;
      border-radius: 999px;
      padding: 8px 14px;
      cursor: pointer;
    }
    .tm-top {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 8px;
    }
    .tm-badge-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .tm-swatch-preview {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 3px 6px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.12);
    }
    .tm-dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
    }
    .tm-title {
      font-size: 13.5px;
      font-weight: 700;
      color: #FFFFFF;
      line-height: 1.3;
    }
    .tm-close {
      appearance: none;
      border: none;
      background: transparent;
      color: #94A3B8;
      width: 24px;
      height: 24px;
      border-radius: 999px;
      cursor: pointer;
      font-size: 15px;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .tm-close:hover { background: rgba(255, 255, 255, 0.10); color: #FFFFFF; }
    .tm-body {
      font-size: 12.5px;
      color: #CBD5E1;
      line-height: 1.48;
      margin-bottom: 12px;
    }
    .tm-body strong { color: #F8FAFC; }
    .tm-actions {
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .tm-btn-primary {
      appearance: none;
      border: none;
      border-radius: 10px;
      background: linear-gradient(135deg, #6366F1, #4F46E5);
      color: #FFFFFF;
      font-size: 12.5px;
      font-weight: 600;
      padding: 8px 12px;
      cursor: pointer;
      text-align: center;
      transition: filter 120ms ease, transform 120ms ease;
    }
    .tm-btn-primary:hover { filter: brightness(1.1); }
    .tm-btn-primary:active { transform: scale(0.98); }
    .tm-btn-secondary {
      appearance: none;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.05);
      color: #E2E8F0;
      font-size: 12.5px;
      font-weight: 600;
      padding: 8px 12px;
      cursor: pointer;
      text-align: center;
      transition: background 120ms ease;
    }
    .tm-btn-secondary:hover { background: rgba(255, 255, 255, 0.11); }
    .tm-foot {
      margin-top: 8px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11px;
      color: #94A3B8;
    }
    .tm-link {
      appearance: none;
      border: none;
      background: transparent;
      color: #94A3B8;
      font-size: 11px;
      cursor: pointer;
      text-decoration: underline;
    }
    .tm-link:hover { color: #E2E8F0; }
    .tm-mini-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      font-weight: 600;
      color: #E0E7FF;
    }
    .tm-mini-dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: #818CF8;
      box-shadow: 0 0 8px #818CF8;
    }
  `;

  class MismatchPromptController {
    constructor(options = {}) {
      this.options = Object.assign({
        highlighterEngine: null,
        autoCheckOnLoad: true,
        autoCollapseMs: 10000
      }, options);

      this.collapseTimer = null;
      this.host = null;
      this.shadow = null;
      this.layer = null;
      this.slot = null;
      this.currentContext = null;

      if (this.options.autoCheckOnLoad) {
        const run = () => setTimeout(() => this.checkAndPrompt(), 750);
        if (document.readyState === 'complete') run();
        else window.addEventListener('load', run, { once: true });
      }
    }

    _ensureHost() {
      if (this.host) return;
      this.host = document.createElement('div');
      this.host.setAttribute('data-tm-prompt-host', 'true');
      this.host.setAttribute('data-ui-chrome', 'true');
      this.host.style.cssText = 'all:initial !important;position:fixed !important;inset:0 !important;margin:0 !important;padding:0 !important;border:0 !important;overflow:visible !important;background:transparent !important;z-index:2147483647 !important;pointer-events:none !important;';
      this.shadow = this.host.attachShadow({ mode: 'open' });

      const style = document.createElement('style');
      style.textContent = PROMPT_CSS;
      this.shadow.appendChild(style);

      this.layer = document.createElement('div');
      this.layer.className = 'tm-layer';
      if ('popover' in HTMLElement.prototype) {
        this.layer.setAttribute('popover', 'manual');
      }

      this.slot = document.createElement('div');
      this.slot.className = 'tm-slot';
      this.layer.appendChild(this.slot);
      this.shadow.appendChild(this.layer);
      (document.documentElement || document.body).appendChild(this.host);
    }

    _showTopLayer() {
      try {
        if (typeof this.layer.showPopover === 'function' && !this.layer.matches(':popover-open')) {
          this.layer.showPopover();
        }
      } catch (_) {}
    }

    _getHostname() {
      try {
        return location.hostname || 'local-file';
      } catch (_) {
        return 'local-file';
      }
    }

    async _getHistory() {
      const bridge = global.HighlighterPopup?.StorageBridge;
      if (bridge) {
        const key = global.HighlighterPopup.LOCAL_KEYS.SITE_THEME_HISTORY;
        const res = await bridge.get({ [key]: {} }, 'local');
        return res[key] || {};
      }
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        return new Promise((resolve) => {
          chrome.storage.local.get({ hl_site_theme_history: {} }, (res) => {
            resolve(res?.hl_site_theme_history || {});
          });
        });
      }
      return {};
    }

    async _saveHistory(allHistory) {
      const bridge = global.HighlighterPopup?.StorageBridge;
      if (bridge) {
        const key = global.HighlighterPopup.LOCAL_KEYS.SITE_THEME_HISTORY;
        await bridge.set({ [key]: allHistory }, 'local');
        return;
      }
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        return new Promise((resolve) => {
          chrome.storage.local.set({ hl_site_theme_history: allHistory }, resolve);
        });
      }
    }

    async checkAndPrompt({ force = false, simulatedHistory = null } = {}) {
      const hostname = this._getHostname();
      const themeEngine = global.PageThemeEngine;
      if (!themeEngine) return false;

      // Skip if user already manually forced a page theme on this domain
      if (!force && themeEngine.hasManualOverride(hostname)) return false;

      // On hybrid pages (e.g., dark Gmail shell + solid white email pane + dark code blocks),
      // sample ALL mounted highlight containers. If any mounted highlight already matches the
      // site's recorded polarity (or spans both polarities), there is no site-wide mismatch.
      const mountedHighlights = Array.from(document.querySelectorAll('.exl-hl-highlight[data-intent="highlight"]'));
      const mountedPolarities = new Set();
      for (let i = 0; i < mountedHighlights.length && i < 24; i++) {
        const pol = themeEngine.detectPagePolarity(mountedHighlights[i].parentElement || null);
        if (pol) mountedPolarities.add(pol);
      }
      const currentPolarity = mountedPolarities.size === 1
        ? Array.from(mountedPolarities)[0]
        : themeEngine.detectPagePolarity(mountedHighlights[0]?.parentElement || null);
      const allHistory = await this._getHistory();
      const siteHist = simulatedHistory || allHistory[hostname];

      if (!siteHist || !siteHist.lastPagePolarity) return false;
      if (!force && siteHist.promptDismissedForPolarity === currentPolarity) return false;
      if (!force && mountedPolarities.has(siteHist.lastPagePolarity)) return false;
      if (siteHist.lastPagePolarity === currentPolarity) return false;

      // If highlighter is attached and has highlights, verify it isn't censor-only
      const hlEngine = this.options.highlighterEngine || global.Highlighter;
      if (hlEngine) {
        const list = typeof hlEngine.getHighlightRecordsList === 'function'
          ? hlEngine.getHighlightRecordsList()
          : (typeof hlEngine.getAllHighlights === 'function' ? hlEngine.getAllHighlights() : []);
        if (Array.isArray(list) && list.length > 0 && list.every(h => h.intent === 'censor')) {
          return false; // Intentional censoring -> never nag
        }
      }

      this.showPrompt({
        hostname,
        currentPolarity,
        previousPolarity: siteHist.lastPagePolarity,
        paletteMood: siteHist.paletteMood || 'warm',
        swatchIdsUsed: siteHist.swatchIdsUsed || ['amber', 'rose']
      });
      return true;
    }

    showPrompt(ctx) {
      this._ensureHost();
      this._showTopLayer();
      this.currentContext = ctx;
      clearTimeout(this.collapseTimer);
      this._renderCard(false);
    }

    dismiss() {
      clearTimeout(this.collapseTimer);
      if (this.slot) this.slot.innerHTML = '';
    }

    async _markDismissed(hostname, polarity) {
      const all = await this._getHistory();
      if (all[hostname]) {
        all[hostname].promptDismissedForPolarity = polarity;
        await this._saveHistory(all);
      }
      this.dismiss();
    }

    _renderCard(collapsed) {
      const ctx = this.currentContext;
      if (!ctx || !this.slot) return;
      this.slot.innerHTML = '';

      const card = document.createElement('div');
      card.className = 'tm-card' + (collapsed ? ' is-collapsed' : '');

      if (collapsed) {
        const mini = document.createElement('div');
        mini.className = 'tm-mini-pill';
        mini.innerHTML = '<span class="tm-mini-dot"></span><span>Theme mismatch &bull; Fix</span>';
        card.appendChild(mini);
        card.addEventListener('click', () => this._renderCard(false));
        this.slot.appendChild(card);
        requestAnimationFrame(() => card.classList.add('is-open'));
        return;
      }

      const top = document.createElement('div');
      top.className = 'tm-top';

      const left = document.createElement('div');
      left.className = 'tm-badge-row';

      const swatchStrip = document.createElement('span');
      swatchStrip.className = 'tm-swatch-preview';
      const palette = global.HighlighterPopup?.PALETTE || global.PenaV2?.V2_COLORS || [];
      const previewHexes = (ctx.swatchIdsUsed || [])
        .map(id => {
          const item = palette.find(p => p.id === id || p.key === id);
          return item?.hex || item?.swatch;
        })
        .filter(Boolean)
        .slice(0, 3);
      if (previewHexes.length === 0) previewHexes.push('#FACC15', '#FB7185');
      previewHexes.forEach(hex => {
        const d = document.createElement('span');
        d.className = 'tm-dot';
        d.style.background = hex;
        swatchStrip.appendChild(d);
      });

      const title = document.createElement('div');
      title.className = 'tm-title';
      title.textContent = ctx.currentPolarity === 'dark'
        ? 'This site is now Dark'
        : 'This site is now Light';

      left.appendChild(swatchStrip);
      left.appendChild(title);

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'tm-close';
      closeBtn.title = 'Dismiss';
      closeBtn.textContent = '×';
      closeBtn.addEventListener('click', () => this._markDismissed(ctx.hostname, ctx.currentPolarity));

      top.appendChild(left);
      top.appendChild(closeBtn);
      card.appendChild(top);

      const body = document.createElement('p');
      body.className = 'tm-body';
      body.innerHTML =
        `Your saved highlights here used a <strong>${ctx.paletteMood} ${ctx.previousPolarity} palette</strong>. ` +
        `Adapt your highlight colors, or flip this page back to <strong>${ctx.previousPolarity}</strong>?`;
      card.appendChild(body);

      const actions = document.createElement('div');
      actions.className = 'tm-actions';

      const adaptBtn = document.createElement('button');
      adaptBtn.type = 'button';
      adaptBtn.className = 'tm-btn-primary';
      adaptBtn.textContent = `Adapt Swatches for ${ctx.currentPolarity === 'dark' ? 'Dark' : 'Light'} Mode`;
      adaptBtn.addEventListener('click', async () => {
        const hlEngine = this.options.highlighterEngine || global.Highlighter;
        if (hlEngine && typeof hlEngine.setPalettePolarity === 'function') {
          hlEngine.setPalettePolarity(ctx.currentPolarity, true);
        }
        await this._markDismissed(ctx.hostname, ctx.currentPolarity);
      });

      const flipPageBtn = document.createElement('button');
      flipPageBtn.type = 'button';
      flipPageBtn.className = 'tm-btn-secondary';
      flipPageBtn.textContent = `Switch Page to ${ctx.previousPolarity === 'light' ? 'Light' : 'Dark'} (Keep Original Swatches)`;
      flipPageBtn.addEventListener('click', async () => {
        if (global.PageThemeEngine) {
          await global.PageThemeEngine.setSiteMode(ctx.previousPolarity, ctx.hostname);
        }
        await this._markDismissed(ctx.hostname, ctx.currentPolarity);
      });

      actions.appendChild(adaptBtn);
      actions.appendChild(flipPageBtn);
      card.appendChild(actions);

      const foot = document.createElement('div');
      foot.className = 'tm-foot';
      const note = document.createElement('span');
      note.textContent = 'Censored blurs are untouched';
      const keepLink = document.createElement('button');
      keepLink.type = 'button';
      keepLink.className = 'tm-link';
      keepLink.textContent = 'Keep as-is';
      keepLink.addEventListener('click', () => this._markDismissed(ctx.hostname, ctx.currentPolarity));

      foot.appendChild(note);
      foot.appendChild(keepLink);
      card.appendChild(foot);

      const startCollapseTimer = () => {
        clearTimeout(this.collapseTimer);
        if (this.options.autoCollapseMs > 0) {
          this.collapseTimer = setTimeout(() => this._renderCard(true), this.options.autoCollapseMs);
        }
      };
      card.addEventListener('mouseenter', () => clearTimeout(this.collapseTimer));
      card.addEventListener('mouseleave', startCollapseTimer);
      startCollapseTimer();

      this.slot.appendChild(card);
      requestAnimationFrame(() => card.classList.add('is-open'));
    }
  }

  global.ThemeMismatchPrompt = {
    create(options) {
      return new MismatchPromptController(options);
    }
  };
})(window);
