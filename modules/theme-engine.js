/**
 * PageThemeEngine — Standalone MV3 Whole-Page Light <-> Dark Theme Engine
 *
 * Namespace: `tm_*` (strictly isolated from `hl_*` highlighter keys)
 * Storage:
 *   chrome.storage.sync:
 *     - tm_global_mode: 'auto' | 'light' | 'dark'
 *     - tm_site_overrides: { [hostname]: { mode, engine, brightness, contrast, warmth, fixMedia } }
 *
 * 3-Tier Transform Pipeline:
 *   Tier 1: Native color-scheme + CSSMediaRule (`prefers-color-scheme`) activation
 *   Tier 2: Perceptual OKLCH CSS Custom Properties + gradient + computed-style pass (WCAG contrast guard)
 *   Tier 3: Fast Filter fallback (`invert` + `hue-rotate`) with media double-invert & Shadow DOM isolation
 *
 * Media & Logo Classifier:
 *   - Monochrome inline <svg> luminance flip (preserves multi-color brand art)
 *   - Transparent logos: contour `drop-shadow()` + optional frosted backplate
 *   - White-box diagrams (same-origin 16x16 corner luminance scan): invert + `mix-blend-mode: lighten/multiply`
 *   - Large photos/videos: anti-glare night dimming (restores on hover)
 *   - Compact CSS `background-image` sprite icons: subtle contrast boost
 *
 * 100% MV3 CSP compliant. Safe to load at `run_at: "document_start"`.
 */
(function (global) {
  'use strict';

  const TM_KEYS = {
    GLOBAL_MODE: 'tm_global_mode',
    SITE_OVERRIDES: 'tm_site_overrides'
  };

  const DEFAULT_SITE_CFG = {
    mode: 'auto',        // 'auto' | 'light' | 'dark'
    engine: 'smart',     // 'smart' (Tier 1 -> Tier 2 -> Tier 3) | 'filter' (Tier 3 direct)
    brightness: 100,     // 75 - 120
    contrast: 100,       // 85 - 125
    warmth: 0,           // 0 - 45 (sepia %)
    fixMedia: true
  };

  // Storage Bridge (chrome.storage.sync with localStorage fallback for standalone pages)
  const StorageBridge = {
    isExtension() {
      return typeof chrome !== 'undefined' && !!(chrome.storage && chrome.storage.sync);
    },
    async get(defaults) {
      if (this.isExtension()) {
        return new Promise(resolve => chrome.storage.sync.get(defaults, items => resolve(items || defaults)));
      }
      const out = { ...defaults };
      for (const k of Object.keys(defaults)) {
        try {
          const raw = global.localStorage.getItem(k);
          if (raw !== null) out[k] = JSON.parse(raw);
        } catch (_) {}
      }
      return out;
    },
    async set(obj) {
      if (this.isExtension()) {
        return new Promise(resolve => chrome.storage.sync.set(obj, resolve));
      }
      for (const [k, v] of Object.entries(obj)) {
        try {
          global.localStorage.setItem(k, JSON.stringify(v));
        } catch (_) {}
      }
      global.dispatchEvent(new CustomEvent('tm-local-storage-changed', { detail: obj }));
    },
    onChanged(cb) {
      if (this.isExtension() && chrome.storage.onChanged) {
        const listener = (changes, area) => {
          if (area !== 'sync') return;
          const flat = {};
          for (const [k, v] of Object.entries(changes)) flat[k] = v.newValue;
          cb(flat);
        };
        chrome.storage.onChanged.addListener(listener);
        return () => chrome.storage.onChanged.removeListener(listener);
      }
      const listener = e => cb(e.detail || {});
      global.addEventListener('tm-local-storage-changed', listener);
      return () => global.removeEventListener('tm-local-storage-changed', listener);
    }
  };

  // =========================================================================
  // COLOR MATH: CSS Color <-> sRGB <-> OKLCH + WCAG Contrast Ratio
  // =========================================================================
  const ColorMath = {
    parse(str) {
      if (!str || typeof str !== 'string') return null;
      const s = str.trim();
      if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };

      // #RGB, #RGBA, #RRGGBB, #RRGGBBAA
      const hexMatch = s.match(/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
      if (hexMatch) {
        const h = hexMatch[1];
        if (h.length === 3 || h.length === 4) {
          return {
            r: parseInt(h[0] + h[0], 16),
            g: parseInt(h[1] + h[1], 16),
            b: parseInt(h[2] + h[2], 16),
            a: h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1
          };
        }
        return {
          r: parseInt(h.slice(0, 2), 16),
          g: parseInt(h.slice(2, 4), 16),
          b: parseInt(h.slice(4, 6), 16),
          a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1
        };
      }

      // rgb(...) / rgba(...)
      const rgbMatch = s.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i);
      if (rgbMatch) {
        let a = 1;
        if (rgbMatch[4] !== undefined) {
          a = rgbMatch[4].endsWith('%') ? parseFloat(rgbMatch[4]) / 100 : parseFloat(rgbMatch[4]);
        }
        return {
          r: Math.min(255, Math.max(0, Math.round(parseFloat(rgbMatch[1])))),
          g: Math.min(255, Math.max(0, Math.round(parseFloat(rgbMatch[2])))),
          b: Math.min(255, Math.max(0, Math.round(parseFloat(rgbMatch[3])))),
          a: isNaN(a) ? 1 : Math.min(1, Math.max(0, a))
        };
      }

      // hsl(...) / hsla(...)
      const hslMatch = s.match(/^hsla?\(\s*([\d.]+)(?:deg)?[,\s]+([\d.]+)%[,\s]+([\d.]+)%(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i);
      if (hslMatch) {
        const h = ((parseFloat(hslMatch[1]) % 360) + 360) % 360;
        const sat = parseFloat(hslMatch[2]) / 100;
        const lig = parseFloat(hslMatch[3]) / 100;
        let a = 1;
        if (hslMatch[4] !== undefined) {
          a = hslMatch[4].endsWith('%') ? parseFloat(hslMatch[4]) / 100 : parseFloat(hslMatch[4]);
        }
        const c = (1 - Math.abs(2 * lig - 1)) * sat;
        const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
        const m = lig - c / 2;
        let r1 = 0, g1 = 0, b1 = 0;
        if (h < 60) { r1 = c; g1 = x; }
        else if (h < 120) { r1 = x; g1 = c; }
        else if (h < 180) { g1 = c; b1 = x; }
        else if (h < 240) { g1 = x; b1 = c; }
        else if (h < 300) { r1 = x; b1 = c; }
        else { r1 = c; b1 = x; }
        return {
          r: Math.round((r1 + m) * 255),
          g: Math.round((g1 + m) * 255),
          b: Math.round((b1 + m) * 255),
          a: isNaN(a) ? 1 : a
        };
      }
      // color(srgb r g b [/ a])
      const srgbMatch = s.match(/^color\(\s*srgb\s+([\d.]+%?)\s+([\d.]+%?)\s+([\d.]+%?)(?:\s*\/\s*([\d.]+%?))?\s*\)$/i);
      if (srgbMatch) {
        const to255 = (val) => {
          const num = val.endsWith('%') ? parseFloat(val) / 100 : parseFloat(val);
          return Math.min(255, Math.max(0, Math.round((isNaN(num) ? 0 : num) * 255)));
        };
        let a = 1;
        if (srgbMatch[4] !== undefined) {
          a = srgbMatch[4].endsWith('%') ? parseFloat(srgbMatch[4]) / 100 : parseFloat(srgbMatch[4]);
        }
        return {
          r: to255(srgbMatch[1]),
          g: to255(srgbMatch[2]),
          b: to255(srgbMatch[3]),
          a: isNaN(a) ? 1 : Math.min(1, Math.max(0, a))
        };
      }

      // oklch(L C H [/ a])
      const oklchMatch = s.match(/^oklch\(\s*([\d.]+%?)\s+([\d.]+%?)\s+([\d.+-]+|none)(?:deg)?(?:\s*\/\s*([\d.]+%?))?\s*\)$/i);
      if (oklchMatch) {
        const rawL = oklchMatch[1].endsWith('%') ? parseFloat(oklchMatch[1]) / 100 : parseFloat(oklchMatch[1]);
        const rawC = oklchMatch[2].endsWith('%') ? (parseFloat(oklchMatch[2]) / 100) * 0.4 : parseFloat(oklchMatch[2]);
        const rawH = oklchMatch[3].toLowerCase() === 'none' ? 0 : parseFloat(oklchMatch[3]);
        let a = 1;
        if (oklchMatch[4] !== undefined) {
          a = oklchMatch[4].endsWith('%') ? parseFloat(oklchMatch[4]) / 100 : parseFloat(oklchMatch[4]);
        }
        if (!isNaN(rawL) && !isNaN(rawC) && !isNaN(rawH)) {
          return this.oklchToRgb({
            L: Math.min(1, Math.max(0, rawL)),
            C: Math.max(0, rawC),
            H: ((rawH % 360) + 360) % 360,
            a: isNaN(a) ? 1 : Math.min(1, Math.max(0, a))
          });
        }
      }
      return null;
    },

    alphaBlend(src, dst) {
      if (!src || src.a <= 0) return dst ? { r: dst.r, g: dst.g, b: dst.b, a: 1 } : null;
      if (!dst || src.a >= 0.995) return { r: src.r, g: src.g, b: src.b, a: 1 };
      const a = Math.min(1, Math.max(0, src.a));
      return {
        r: Math.round(src.r * a + dst.r * (1 - a)),
        g: Math.round(src.g * a + dst.g * (1 - a)),
        b: Math.round(src.b * a + dst.b * (1 - a)),
        a: 1
      };
    },

    _srgbToLinear(c) {
      const v = c / 255;
      return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    },

    _linearToSrgb(v) {
      const clamped = Math.min(1, Math.max(0, v));
      const s = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
      return Math.round(Math.min(255, Math.max(0, s * 255)));
    },

    relativeLuminance({ r, g, b }) {
      return 0.2126 * this._srgbToLinear(r) + 0.7152 * this._srgbToLinear(g) + 0.0722 * this._srgbToLinear(b);
    },

    contrastRatio(c1, c2) {
      const l1 = this.relativeLuminance(c1);
      const l2 = this.relativeLuminance(c2);
      const bright = Math.max(l1, l2);
      const dark = Math.min(l1, l2);
      return (bright + 0.05) / (dark + 0.05);
    },

    rgbToOklch({ r, g, b, a = 1 }) {
      const lr = this._srgbToLinear(r);
      const lg = this._srgbToLinear(g);
      const lb = this._srgbToLinear(b);

      const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
      const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
      const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);

      const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
      const A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
      const B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;

      const C = Math.sqrt(A * A + B * B);
      let H = (Math.atan2(B, A) * 180) / Math.PI;
      if (H < 0) H += 360;

      return { L, C, H, a };
    },

    oklchToRgb({ L, C, H, a = 1 }) {
      const hRad = (H * Math.PI) / 180;
      const A = C * Math.cos(hRad);
      const B = C * Math.sin(hRad);

      const l_ = L + 0.3963377774 * A + 0.2158037573 * B;
      const m_ = L - 0.1055613458 * A - 0.0638541728 * B;
      const s_ = L - 0.0894841775 * A - 1.2914855480 * B;

      const l = l_ * l_ * l_;
      const m = m_ * m_ * m_;
      const s = s_ * s_ * s_;

      const lr = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
      const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
      const lb = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

      return {
        r: this._linearToSrgb(lr),
        g: this._linearToSrgb(lg),
        b: this._linearToSrgb(lb),
        a
      };
    },

    toCss({ r, g, b, a = 1 }) {
      if (a >= 0.995) return `rgb(${r}, ${g}, ${b})`;
      return `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(3))})`;
    },

    /**
     * Perceptual OKLCH color mapping preserving Hue & brand identity.
     * role: 'bg' | 'text' | 'border' | 'gradient'
     */
    transformColor(rgb, targetMode, role = 'bg', bgRefRgb = null) {
      if (!rgb || rgb.a === 0) return rgb;
      const { L, C, H, a } = this.rgbToOklch(rgb);
      let nextL = L;
      let nextC = C;

      if (targetMode === 'dark') {
        if (role === 'bg' || role === 'gradient') {
          if (L > 0.62) {
            // Map light surfaces (0.62..1.0) into comfortable dark elevation (0.28..0.14)
            nextL = 0.14 + (1 - L) * 0.36;
            nextC = C * 0.82;
          } else if (L > 0.35) {
            // Mid-tone brand banners / gradients: keep recognizable hue, soften glare
            nextL = Math.max(0.24, L * 0.68);
            nextC = C * 0.90;
          }
        } else if (role === 'text') {
          if (L < 0.60) {
            // Lift dark text to crisp readable light ink while keeping tinted hue
            nextL = 0.84 + (0.60 - L) * 0.18;
            nextC = Math.min(C * 0.9, 0.16);
          }
        } else if (role === 'border') {
          nextL = L > 0.55 ? 0.30 : Math.max(0.28, L);
          nextC = C * 0.75;
        }
      } else if (targetMode === 'light') {
        if (role === 'bg' || role === 'gradient') {
          if (L < 0.42) {
            // Map dark surfaces (0..0.42) into clean off-white paper (0.985..0.88)
            nextL = 0.985 - L * 0.24;
            nextC = C * 0.72;
          } else if (L < 0.65) {
            nextL = Math.min(0.84, L * 1.24);
            nextC = C * 0.85;
          }
        } else if (role === 'text') {
          if (L > 0.52) {
            // Drop light text to crisp dark slate
            nextL = Math.max(0.18, 0.44 - (L - 0.52) * 0.52);
            nextC = Math.min(C * 0.95, 0.17);
          }
        } else if (role === 'border') {
          nextL = L < 0.45 ? 0.82 : Math.min(0.84, L);
          nextC = C * 0.75;
        }
      }

      let out = this.oklchToRgb({ L: Math.min(0.99, Math.max(0.08, nextL)), C: nextC, H, a });

      // WCAG Contrast Guard for text against a known background
      if (role === 'text' && bgRefRgb && a > 0.5) {
        let ratio = this.contrastRatio(out, bgRefRgb);
        let guardL = nextL;
        let step = 0;
        while (ratio < 4.5 && step < 12) {
          guardL = targetMode === 'dark' ? Math.min(0.98, guardL + 0.04) : Math.max(0.12, guardL - 0.04);
          out = this.oklchToRgb({ L: guardL, C: nextC * 0.85, H, a });
          ratio = this.contrastRatio(out, bgRefRgb);
          step++;
        }
      }

      return out;
    },

    transformGradientString(value, targetMode) {
      if (!value || value === 'none') return value;
      // Replace hex, rgb/rgba, hsl/hsla color tokens inside gradient definitions
      const tokenRegex = /#[0-9a-f]{3,8}\b|rgba?\([^)]+\)|hsla?\([^)]+\)/gi;
      return value.replace(tokenRegex, match => {
        const parsed = this.parse(match);
        if (!parsed) return match;
        return this.toCss(this.transformColor(parsed, targetMode, 'gradient'));
      });
    }
  };

  // =========================================================================
  // CORE PAGE THEME ENGINE
  // =========================================================================
  class ThemeEngine {
    constructor() {
      this.hostname = this._getHostname();
      this.globalMode = 'auto';
      this.siteOverrides = {};
      this.activeConfig = { ...DEFAULT_SITE_CFG };
      this.activeTier = 'none';
      this.currentPolarity = 'light';
      this._swappedMediaRules = [];
      this._dynamicStyleEl = null;
      this._baseStyleEl = null;
      this._metaColorScheme = null;
      this._observer = null;
      this._scanTimer = null;
      this._uidCounter = 0;
      this._initialized = false;
      this._classifiedMedia = new WeakSet();
      this._mediaBatchGen = 0;
      this._sampleCanvas = null;
      this._sampleCtx = null;
      this._fullscreenHandler = null;
      this._suspendedFilterMode = null;

      // Lazy: do NOT inject <style id="tm-base-engine-css"> in default Auto mode
      this._init();
    }

    _getHostname() {
      try {
        return location.hostname || 'local-file';
      } catch (_) {
        return 'local-file';
      }
    }

    _injectStaticHelperCSS() {
      const mount = () => {
        if (document.getElementById('tm-base-engine-css')) {
          this._baseStyleEl = document.getElementById('tm-base-engine-css');
          return;
        }
        const style = document.createElement('style');
        style.id = 'tm-base-engine-css';
        style.textContent = `
          /* Tier 3 Fast Filter Mode */
          html[data-tm-filter="dark"] {
            filter: invert(0.92) hue-rotate(180deg) brightness(var(--tm-bright, 1)) contrast(var(--tm-contrast, 0.96)) sepia(var(--tm-warmth, 0)) !important;
            background-color: #101218 !important;
            color-scheme: dark !important;
          }
          html[data-tm-filter="light"] {
            filter: invert(0.93) hue-rotate(180deg) brightness(var(--tm-bright, 1)) contrast(var(--tm-contrast, 0.98)) sepia(var(--tm-warmth, 0)) !important;
            background-color: #F8FAFC !important;
            color-scheme: light !important;
          }
          /* Double-invert raster media under Tier 3 */
          html[data-tm-filter] img:not([data-tm-media="diagram"]),
          html[data-tm-filter] video,
          html[data-tm-filter] picture,
          html[data-tm-filter] canvas,
          html[data-tm-filter] iframe {
            filter: invert(1) hue-rotate(180deg) !important;
          }
          /* CRITICAL: Keep Highlighter Shadow DOM & Ambient Toast 100% true-to-color under Tier 3 */
          html[data-tm-filter] [data-hl-extension-host],
          html[data-tm-filter] [data-tm-prompt-host],
          html[data-tm-filter] #pena-highlighter-overlay-host,
          html[data-tm-filter] #pena-floating-corner-host,
          html[data-tm-filter] #pena-recording-pill {
            filter: invert(1) hue-rotate(180deg) !important;
          }

          /* Smart Mode Fine-Tune Filter (brightness/contrast/warmth only, zero inversion) */
          html[data-tm-tune="true"]:not([data-tm-filter]) {
            filter: brightness(var(--tm-bright, 1)) contrast(var(--tm-contrast, 1)) sepia(var(--tm-warmth, 0));
          }

          /* ---------- MEDIA & LOGO ADAPTATIONS ---------- */
          /* 1. Transparent brand logos: contour drop-shadow (hugs alpha channel) */
          [data-tm-media="logo-dark-on-dark"] {
            filter: drop-shadow(0 0 1px rgba(255, 255, 255, 0.92))
                    drop-shadow(0 0 6px rgba(255, 255, 255, 0.30)) !important;
          }
          [data-tm-media="logo-pill-on-dark"] {
            background: rgba(255, 255, 255, 0.88) !important;
            padding: 4px 8px !important;
            border-radius: 7px !important;
            box-shadow: 0 2px 10px rgba(0, 0, 0, 0.35) !important;
          }
          [data-tm-media="logo-light-on-light"] {
            filter: drop-shadow(0 0 1px rgba(15, 23, 42, 0.85))
                    drop-shadow(0 0 5px rgba(15, 23, 42, 0.25)) !important;
          }
          [data-tm-media="logo-pill-on-light"] {
            background: rgba(15, 23, 42, 0.84) !important;
            padding: 4px 8px !important;
            border-radius: 7px !important;
          }

          /* 2. White-box diagrams / equations -> blend invisibly into dark mode */
          [data-tm-media="diagram-to-dark"] {
            filter: invert(0.92) hue-rotate(180deg) contrast(1.06) !important;
            mix-blend-mode: lighten !important;
            border-radius: 6px;
          }
          [data-tm-media="diagram-to-light"] {
            filter: invert(0.94) hue-rotate(180deg) contrast(1.04) !important;
            mix-blend-mode: multiply !important;
            border-radius: 6px;
          }

          /* 3. Photos & hero banners -> comfortable night dimming, full brightness on hover */
          [data-tm-media="photo-dim"] {
            filter: brightness(0.84) contrast(1.05) !important;
            transition: filter 180ms ease !important;
          }
          [data-tm-media="photo-dim"]:hover {
            filter: brightness(1) contrast(1) !important;
          }

          /* 4. Monochrome inline SVGs */
          [data-tm-media="svg-to-light-ink"] {
            color: #F1F5F9 !important;
          }
          [data-tm-media="svg-to-light-ink"] [fill]:not([fill="none"]):not([fill^="url("]) {
            fill: #F1F5F9 !important;
          }
          [data-tm-media="svg-to-light-ink"] [stroke]:not([stroke="none"]) {
            stroke: #F1F5F9 !important;
          }
          [data-tm-media="svg-to-dark-ink"] {
            color: #0F172A !important;
          }
          [data-tm-media="svg-to-dark-ink"] [fill]:not([fill="none"]):not([fill^="url("]) {
            fill: #0F172A !important;
          }
          [data-tm-media="svg-to-dark-ink"] [stroke]:not([stroke="none"]) {
            stroke: #0F172A !important;
          }

          /* 5. Compact CSS background-image sprite icons */
          [data-tm-media="sprite-lift-dark"] {
            filter: brightness(1.35) drop-shadow(0 0 1px rgba(255, 255, 255, 0.35)) !important;
          }
          [data-tm-media="sprite-lift-light"] {
            filter: brightness(0.75) !important;
          }
        `;
        (document.head || document.documentElement).appendChild(style);
        this._baseStyleEl = style;
      };

      if (document.head || document.documentElement) mount();
      else document.addEventListener('DOMContentLoaded', mount, { once: true });
    }

    async _init() {
      const saved = await StorageBridge.get({
        [TM_KEYS.GLOBAL_MODE]: 'auto',
        [TM_KEYS.SITE_OVERRIDES]: {}
      });
      this.globalMode = saved[TM_KEYS.GLOBAL_MODE] || 'auto';
      this.siteOverrides = saved[TM_KEYS.SITE_OVERRIDES] || {};

      const applyWhenReady = () => {
        this._initialized = true;
        this.applyEffectiveConfig();
      };

      if (document.readyState === 'loading') {
        // Pre-apply fast root color-scheme at document_start to reduce white flash
        const eff = this.getEffectiveConfig();
        if (eff.mode === 'dark' || eff.mode === 'light') {
          document.documentElement.style.colorScheme = eff.mode;
        }
        document.addEventListener('DOMContentLoaded', applyWhenReady, { once: true });
      } else {
        applyWhenReady();
      }

      StorageBridge.onChanged(changes => {
        let shouldReapply = false;
        if (TM_KEYS.GLOBAL_MODE in changes) {
          this.globalMode = changes[TM_KEYS.GLOBAL_MODE] || 'auto';
          shouldReapply = true;
        }
        if (TM_KEYS.SITE_OVERRIDES in changes) {
          this.siteOverrides = changes[TM_KEYS.SITE_OVERRIDES] || {};
          shouldReapply = true;
        }
        if (shouldReapply) {
          this.applyEffectiveConfig();
        }
      });
    }

    getEffectiveConfig(hostname = this.hostname) {
      const site = this.siteOverrides[hostname];
      if (site && site.mode && site.mode !== 'auto') {
        return { ...DEFAULT_SITE_CFG, ...site };
      }
      if (this.globalMode === 'dark' || this.globalMode === 'light') {
        return { ...DEFAULT_SITE_CFG, ...(site || {}), mode: this.globalMode };
      }
      return { ...DEFAULT_SITE_CFG, ...(site || {}), mode: 'auto' };
    }

    hasManualOverride(hostname = this.hostname) {
      const site = this.siteOverrides[hostname];
      return !!(site && (site.mode === 'dark' || site.mode === 'light'));
    }

    /**
     * Sample effective composited background & foreground surface around contextEl
     * (or page-wide main/body/html when contextEl is null).
     * Handles translucent layer compositing, background-image shells, CSS Color 4,
     * Tier 3 filter root overrides, and sibling/pseudo-element occluded backdrops.
     */
    sampleSurface(contextEl = null, opts = {}) {
      const ignoreFilterRoot = Boolean(opts && opts.ignoreFilterRoot);
      const LIGHT_CANVAS = { r: 255, g: 255, b: 255, a: 1 };
      const DARK_CANVAS = { r: 18, g: 21, b: 30, a: 1 };

      const resolveCanvasBase = (fallbackFgLum = null) => {
        if (!ignoreFilterRoot && document.documentElement) {
          try {
            const rootCs = getComputedStyle(document.documentElement);
            const csScheme = (rootCs.colorScheme || '').toLowerCase();
            if (csScheme.includes('dark') && !csScheme.includes('light')) {
              return DARK_CANVAS;
            }
          } catch (_) {}
        }
        if (typeof fallbackFgLum === 'number' && fallbackFgLum > 0.55) {
          return DARK_CANVAS;
        }
        return LIGHT_CANVAS;
      };

      // Element-scoped surface sampling (walks exact DOM ancestors of contextEl)
      if (contextEl) {
        let startEl = contextEl.nodeType === Node.TEXT_NODE ? contextEl.parentElement : contextEl;
        while (startEl && startEl.nodeType === Node.ELEMENT_NODE && startEl.classList?.contains('exl-hl-highlight')) {
          startEl = startEl.parentElement;
        }
        if (startEl && startEl.nodeType === Node.ELEMENT_NODE) {
          let fg = null;
          let fgLum = null;
          try {
            fg = ColorMath.parse(getComputedStyle(startEl).color);
            if (fg && fg.a > 0.1) {
              fgLum = ColorMath.relativeLuminance(fg);
            } else {
              fg = null;
            }
          } catch (_) {}

          const translucentLayers = [];
          let opaqueBase = null;
          let hitBgImageBeforeOpaque = false;
          let cur = startEl;
          while (cur && cur.nodeType === Node.ELEMENT_NODE) {
            const isFilteredRoot =
              ignoreFilterRoot &&
              cur === document.documentElement &&
              cur.hasAttribute('data-tm-filter');
            if (!isFilteredRoot) {
              try {
                const cs = getComputedStyle(cur);
                const bg = ColorMath.parse(cs.backgroundColor);
                const hasBgImage = Boolean(cs.backgroundImage && cs.backgroundImage !== 'none');
                if (bg && bg.a >= 0.98) {
                  if (hasBgImage && translucentLayers.length === 0 && cur === startEl) {
                    hitBgImageBeforeOpaque = true;
                  }
                  opaqueBase = { r: bg.r, g: bg.g, b: bg.b, a: 1 };
                  break;
                }
                if (bg && bg.a > 0.02) {
                  translucentLayers.push(bg);
                }
                if (hasBgImage) {
                  hitBgImageBeforeOpaque = true;
                  break;
                }
              } catch (_) {}
            }
            cur = cur.parentElement;
          }

          if (hitBgImageBeforeOpaque && fgLum !== null) {
            const polarity = fgLum > 0.45 ? 'dark' : 'light';
            const fallbackBg = polarity === 'dark' ? DARK_CANVAS : LIGHT_CANVAS;
            return {
              polarity,
              bg: fallbackBg,
              fg,
              bgLum: ColorMath.relativeLuminance(fallbackBg),
              fgLum,
              source: 'fg-over-image'
            };
          }

          let compositedBg = opaqueBase || resolveCanvasBase(fgLum);
          for (let i = translucentLayers.length - 1; i >= 0; i--) {
            compositedBg = ColorMath.alphaBlend(translucentLayers[i], compositedBg);
          }
          const bgLum = ColorMath.relativeLuminance(compositedBg);

          // Occluded-shell sanity guard: if DOM ancestor background has < 2.2:1 contrast with
          // actual readable local text (e.g., sibling/pseudo-element white email sheet over dark body),
          // the text's own luminance is the true indicator of the visual background behind it.
          if (fg && fgLum !== null) {
            const localContrast = ColorMath.contrastRatio(fg, compositedBg);
            if (localContrast < 2.2 && (fgLum < 0.22 || fgLum > 0.55)) {
              const polarity = fgLum > 0.55 ? 'dark' : 'light';
              const inferredBg = polarity === 'dark' ? DARK_CANVAS : LIGHT_CANVAS;
              return {
                polarity,
                bg: inferredBg,
                fg,
                bgLum: ColorMath.relativeLuminance(inferredBg),
                fgLum,
                source: 'fg-occluded-guard'
              };
            }
          }

          let polarity;
          if (bgLum < 0.20) {
            polarity = 'dark';
          } else if (bgLum > 0.32) {
            polarity = 'light';
          } else {
            polarity = (fgLum !== null && fgLum > 0.45) ? 'dark' : 'light';
          }
          return {
            polarity,
            bg: compositedBg,
            fg,
            bgLum,
            fgLum,
            source: opaqueBase ? 'local-bg' : 'canvas-fallback'
          };
        }
      }

      // Page-wide fallback sampling (article/main/[role="main"] -> body -> html)
      const candidates = [];
      const main = document.querySelector('article, main, [role="main"]');
      if (main) candidates.push(main);
      if (document.body) candidates.push(document.body);
      if (document.documentElement) candidates.push(document.documentElement);

      let pageFg = null;
      let pageFgLum = null;
      for (const el of candidates) {
        try {
          const parsedFg = ColorMath.parse(getComputedStyle(el).color);
          if (parsedFg && parsedFg.a > 0.1) {
            pageFg = parsedFg;
            pageFgLum = ColorMath.relativeLuminance(parsedFg);
            break;
          }
        } catch (_) {}
      }

      const layers = [];
      let opaqueBg = null;
      for (const el of candidates) {
        const isFilteredRoot =
          ignoreFilterRoot &&
          el === document.documentElement &&
          el.hasAttribute('data-tm-filter');
        if (isFilteredRoot) continue;
        try {
          const cs = getComputedStyle(el);
          const bg = ColorMath.parse(cs.backgroundColor);
          if (bg && bg.a >= 0.98) {
            opaqueBg = { r: bg.r, g: bg.g, b: bg.b, a: 1 };
            break;
          }
          if (bg && bg.a > 0.02) {
            layers.push(bg);
          }
        } catch (_) {}
      }

      if (opaqueBg || layers.length > 0) {
        let composited = opaqueBg || resolveCanvasBase(pageFgLum);
        for (let i = layers.length - 1; i >= 0; i--) {
          composited = ColorMath.alphaBlend(layers[i], composited);
        }
        const bgLum = ColorMath.relativeLuminance(composited);
        let polarity;
        if (bgLum < 0.22) {
          polarity = 'dark';
        } else if (bgLum > 0.35) {
          polarity = 'light';
        } else {
          polarity = (pageFgLum !== null && pageFgLum > 0.45) ? 'dark' : 'light';
        }
        return {
          polarity,
          bg: composited,
          fg: pageFg,
          bgLum,
          fgLum: pageFgLum,
          source: opaqueBg ? 'page-bg' : 'page-translucent'
        };
      }

      if (pageFgLum !== null) {
        const polarity = pageFgLum > 0.55 ? 'dark' : 'light';
        const fallbackBg = polarity === 'dark' ? DARK_CANVAS : LIGHT_CANVAS;
        return {
          polarity,
          bg: fallbackBg,
          fg: pageFg,
          bgLum: ColorMath.relativeLuminance(fallbackBg),
          fgLum: pageFgLum,
          source: 'page-fg'
        };
      }
      return {
        polarity: 'light',
        bg: LIGHT_CANVAS,
        fg: null,
        bgLum: 1,
        fgLum: null,
        source: 'default'
      };
    }

    /**
     * Sample effective background luminance walking up from contextEl -> article -> body -> html
     */
    detectPagePolarity(contextEl = null) {
      return this.sampleSurface(contextEl).polarity;
    }

    async setSiteConfig(patch, hostname = this.hostname) {
      const nextOverrides = { ...this.siteOverrides };
      const current = nextOverrides[hostname] || { ...DEFAULT_SITE_CFG };
      nextOverrides[hostname] = { ...current, ...patch };
      this.siteOverrides = nextOverrides;
      await StorageBridge.set({ [TM_KEYS.SITE_OVERRIDES]: nextOverrides });
      this.applyEffectiveConfig();
      return nextOverrides[hostname];
    }

    async setSiteMode(mode, hostname = this.hostname) {
      return this.setSiteConfig({ mode }, hostname);
    }

    async setGlobalMode(mode) {
      this.globalMode = mode;
      await StorageBridge.set({ [TM_KEYS.GLOBAL_MODE]: mode });
      this.applyEffectiveConfig();
    }

    _clearAppliedTheme() {
      const root = document.documentElement;
      const wasActive =
        this.activeTier !== 'none' ||
        root.hasAttribute('data-tm-theme') ||
        root.hasAttribute('data-tm-filter') ||
        root.hasAttribute('data-tm-filter-suspended') ||
        root.hasAttribute('data-tm-tier') ||
        root.hasAttribute('data-tm-tune') ||
        Boolean(this._observer) ||
        Boolean(this._dynamicStyleEl) ||
        Boolean(this._fullscreenHandler);

      this._mediaBatchGen += 1;
      clearTimeout(this._scanTimer);
      this._scanTimer = null;

      if (!wasActive) {
        return;
      }

      root.removeAttribute('data-tm-filter');
      root.removeAttribute('data-tm-filter-suspended');
      root.removeAttribute('data-tm-theme');
      root.removeAttribute('data-tm-tier');
      root.removeAttribute('data-tm-tune');
      root.style.removeProperty('--tm-bright');
      root.style.removeProperty('--tm-contrast');
      root.style.removeProperty('--tm-warmth');
      root.style.removeProperty('color-scheme');

      if (this._fullscreenHandler) {
        document.removeEventListener('fullscreenchange', this._fullscreenHandler);
        this._fullscreenHandler = null;
      }
      this._suspendedFilterMode = null;

      if (this._metaColorScheme && this._metaColorScheme.parentNode) {
        this._metaColorScheme.parentNode.removeChild(this._metaColorScheme);
        this._metaColorScheme = null;
      }

      // Restore Tier 1 swapped CSSMediaRules
      for (const item of this._swappedMediaRules) {
        try {
          item.rule.media.mediaText = item.original;
        } catch (_) {}
      }
      this._swappedMediaRules = [];

      // Remove Tier 2 dynamic stylesheet
      if (this._dynamicStyleEl && this._dynamicStyleEl.parentNode) {
        this._dynamicStyleEl.parentNode.removeChild(this._dynamicStyleEl);
        this._dynamicStyleEl = null;
      }

      // Clear media markers
      document.querySelectorAll('[data-tm-media]').forEach(el => el.removeAttribute('data-tm-media'));
      document.querySelectorAll('[data-tm-id]').forEach(el => el.removeAttribute('data-tm-id'));
      this._classifiedMedia = new WeakSet();

      if (this._observer) {
        this._observer.disconnect();
        this._observer = null;
      }
      this.activeTier = 'none';
    }

    applyEffectiveConfig() {
      this._clearAppliedTheme();
      const cfg = this.getEffectiveConfig();
      this.activeConfig = cfg;

      if (cfg.mode !== 'dark' && cfg.mode !== 'light') {
        const naturalPolarity = this.detectPagePolarity();
        this._emitPolarity(naturalPolarity, 'auto', 'none');
        return;
      }

      // Lazily inject static helper CSS only when Dark or Light theme is actually enabled
      this._injectStaticHelperCSS();

      const targetMode = cfg.mode;
      const root = document.documentElement;
      root.setAttribute('data-tm-theme', targetMode);

      // Apply fine-tuning CSS vars
      const bright = (cfg.brightness || 100) / 100;
      const contrast = (cfg.contrast || 100) / 100;
      const warmth = (cfg.warmth || 0) / 100;
      root.style.setProperty('--tm-bright', String(bright));
      root.style.setProperty('--tm-contrast', String(contrast));
      root.style.setProperty('--tm-warmth', String(warmth));
      if (bright !== 1 || contrast !== 1 || warmth !== 0) {
        root.setAttribute('data-tm-tune', 'true');
      }

      // If page is ALREADY in the desired natural polarity, just apply fine-tuning if any
      const initialPolarity = this.detectPagePolarity();
      if (initialPolarity === targetMode) {
        this.activeTier = 'native-match';
        root.setAttribute('data-tm-tier', this.activeTier);
        this._emitPolarity(targetMode, targetMode, this.activeTier);
        return;
      }

      if (cfg.engine === 'filter') {
        this._applyTier3Filter(targetMode);
      } else {
        // Tier 1: Try native prefers-color-scheme activation
        const tier1Worked = this._tryTier1Native(targetMode);
        if (tier1Worked) {
          this.activeTier = 'tier1-native';
        } else {
          // Tier 2: Perceptual OKLCH Dynamic Engine
          const tier2Worked = this._applyTier2Oklch(targetMode);
          if (tier2Worked) {
            this.activeTier = 'tier2-oklch';
          } else {
            // Tier 3: Fast Filter fallback
            this._applyTier3Filter(targetMode);
          }
        }
      }

      root.setAttribute('data-tm-tier', this.activeTier);
      // Skip redundant media classification & mutation watching on Tier-1 native sites
      if (cfg.fixMedia !== false && (this.activeTier === 'tier2-oklch' || this.activeTier === 'tier3-filter')) {
        this._classifyAndAdaptMedia(targetMode, [document.body]);
        this._watchDynamicMutations(targetMode);
      }
      this._emitPolarity(targetMode, targetMode, this.activeTier);
    }

    // ---------- TIER 1: NATIVE CSS THEME ACTIVATION ----------
    _tryTier1Native(targetMode) {
      const opposite = targetMode === 'dark' ? 'light' : 'dark';
      document.documentElement.style.colorScheme = targetMode;

      const meta = document.createElement('meta');
      meta.name = 'color-scheme';
      meta.content = targetMode;
      (document.head || document.documentElement).appendChild(meta);
      this._metaColorScheme = meta;

      let touchedRules = 0;
      for (const sheet of Array.from(document.styleSheets)) {
        let rules;
        try {
          rules = sheet.cssRules;
        } catch (_) {
          continue; // CORS stylesheet
        }
        if (!rules) continue;
        for (const rule of Array.from(rules)) {
          if (rule.type === CSSRule.MEDIA_RULE && rule.media && rule.media.mediaText) {
            const mt = rule.media.mediaText;
            if (mt.includes('prefers-color-scheme')) {
              const original = mt;
              if (mt.includes(`prefers-color-scheme: ${targetMode}`)) {
                rule.media.mediaText = mt.replace(new RegExp(`\\(\\s*prefers-color-scheme\\s*:\\s*${targetMode}\\s*\\)`, 'g'), 'all');
                this._swappedMediaRules.push({ rule, original });
                touchedRules++;
              } else if (mt.includes(`prefers-color-scheme: ${opposite}`)) {
                rule.media.mediaText = 'not all';
                this._swappedMediaRules.push({ rule, original });
                touchedRules++;
              }
            }
          }
        }
      }

      if (touchedRules === 0) return false;
      // Check if page actually flipped to target polarity
      return this.detectPagePolarity() === targetMode;
    }

    // ---------- TIER 2: PERCEPTUAL OKLCH DYNAMIC ENGINE ----------
    _applyTier2Oklch(targetMode) {
      const cssRules = [];
      const rootVars = this._collectAndTransformRootVars(targetMode);
      if (rootVars.length > 0) {
        cssRules.push(`:root {\n  ${rootVars.join('\n  ')}\n}`);
      }

      // Base surface fallback for body/html
      const baseBg = targetMode === 'dark' ? '#12151E' : '#F8FAFC';
      const baseFg = targetMode === 'dark' ? '#E5E9F0' : '#1E293B';
      const baseBorder = targetMode === 'dark' ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.14)';
      cssRules.push(`
        html[data-tm-theme="${targetMode}"],
        html[data-tm-theme="${targetMode}"] body {
          background-color: ${baseBg} !important;
          color: ${baseFg} !important;
          color-scheme: ${targetMode} !important;
        }
        html[data-tm-theme="${targetMode}"] a {
          color: ${targetMode === 'dark' ? '#93C5FD' : '#2563EB'};
        }
        html[data-tm-theme="${targetMode}"] input,
        html[data-tm-theme="${targetMode}"] textarea,
        html[data-tm-theme="${targetMode}"] select {
          background-color: ${targetMode === 'dark' ? '#1A1F2E' : '#FFFFFF'} !important;
          color: ${baseFg} !important;
          border-color: ${baseBorder} !important;
        }
      `);

      const elRules = this._scanAndGenerateElementRules(document.body, targetMode);
      cssRules.push(...elRules);

      const styleEl = document.createElement('style');
      styleEl.id = 'tm-dynamic-oklch-css';
      styleEl.textContent = cssRules.join('\n');
      (document.head || document.documentElement).appendChild(styleEl);
      this._dynamicStyleEl = styleEl;

      return true;
    }

    _collectAndTransformRootVars(targetMode) {
      const transformed = [];
      const seen = new Set();

      for (const sheet of Array.from(document.styleSheets)) {
        let rules;
        try {
          rules = sheet.cssRules;
        } catch (_) {
          continue;
        }
        if (!rules) continue;
        for (const rule of Array.from(rules)) {
          if (rule.type === CSSRule.STYLE_RULE && /^:root\b|^html\b/.test(rule.selectorText || '')) {
            for (const prop of Array.from(rule.style)) {
              if (!prop.startsWith('--') || prop.startsWith('--tm-') || prop.startsWith('--hl-') || seen.has(prop)) continue;
              const rawVal = rule.style.getPropertyValue(prop).trim();
              if (!rawVal) continue;

              if (/gradient\(/i.test(rawVal)) {
                const nextGrad = ColorMath.transformGradientString(rawVal, targetMode);
                if (nextGrad !== rawVal) {
                  seen.add(prop);
                  transformed.push(`${prop}: ${nextGrad} !important;`);
                }
                continue;
              }

              const parsed = ColorMath.parse(rawVal);
              if (!parsed || parsed.a === 0) continue;
              seen.add(prop);

              const role = /text|fg|ink|color|heading|muted/i.test(prop)
                ? 'text'
                : /border|line|divider|stroke/i.test(prop)
                  ? 'border'
                  : 'bg';
              const mapped = ColorMath.transformColor(parsed, targetMode, role);
              transformed.push(`${prop}: ${ColorMath.toCss(mapped)} !important;`);
            }
          }
        }
      }
      return transformed;
    }

    _scanAndGenerateElementRules(rootEl, targetMode) {
      if (!rootEl) return [];
      const rules = [];
      const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_ELEMENT);
      let node;
      let count = 0;
      const MAX_SCAN = 1500; // Performance budget for instant paint

      while ((node = walker.nextNode()) && count < MAX_SCAN) {
        if (
          node.hasAttribute('data-tm-id') ||
          node.hasAttribute('data-hl-extension-host') ||
          node.hasAttribute('data-tm-prompt-host') ||
          node.hasAttribute('data-ui-chrome') ||
          node.id === 'pena-highlighter-overlay-host' ||
          node.id === 'pena-floating-corner-host' ||
          node.id === 'pena-recording-pill' ||
          node.id === 'pena-formatter-toast' ||
          node.classList?.contains('exl-hl-highlight') ||
          node.classList?.contains('exl-hl-note') ||
          node.closest('.exl-hl-note') ||
          node.tagName === 'SCRIPT' ||
          node.tagName === 'STYLE' ||
          node.tagName === 'SVG' ||
          node.closest('svg')
        ) {
          continue;
        }

        count++;
        const cs = getComputedStyle(node);
        const decls = [];
        let effectiveBg = null;

        // 1. Gradients (preserve site gradient structure & hues via OKLCH)
        if (cs.backgroundImage && /gradient\(/i.test(cs.backgroundImage)) {
          const nextGrad = ColorMath.transformGradientString(cs.backgroundImage, targetMode);
          if (nextGrad !== cs.backgroundImage) {
            decls.push(`background-image: ${nextGrad} !important;`);
          }
        }

        // 2. Solid background colors
        const bg = ColorMath.parse(cs.backgroundColor);
        if (bg && bg.a > 0.05) {
          const lum = ColorMath.relativeLuminance(bg);
          const needsFlip = (targetMode === 'dark' && lum > 0.38) || (targetMode === 'light' && lum < 0.22);
          if (needsFlip) {
            effectiveBg = ColorMath.transformColor(bg, targetMode, 'bg');
            decls.push(`background-color: ${ColorMath.toCss(effectiveBg)} !important;`);
          } else {
            effectiveBg = bg;
          }
        }

        // 3. Text colors (with WCAG contrast verification)
        const fg = ColorMath.parse(cs.color);
        if (fg && fg.a > 0.1) {
          const lum = ColorMath.relativeLuminance(fg);
          const needsFlip = (targetMode === 'dark' && lum < 0.35) || (targetMode === 'light' && lum > 0.45);
          if (needsFlip) {
            const refBg = effectiveBg || (targetMode === 'dark' ? { r: 18, g: 21, b: 30 } : { r: 248, g: 250, b: 252 });
            const nextFg = ColorMath.transformColor(fg, targetMode, 'text', refBg);
            decls.push(`color: ${ColorMath.toCss(nextFg)} !important;`);
          }
        }

        // 4. Borders
        if (parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.borderBottomWidth) > 0) {
          const bc = ColorMath.parse(cs.borderTopColor);
          if (bc && bc.a > 0.08) {
            const lum = ColorMath.relativeLuminance(bc);
            if ((targetMode === 'dark' && lum > 0.48) || (targetMode === 'light' && lum < 0.25)) {
              const nextBc = ColorMath.transformColor(bc, targetMode, 'border');
              decls.push(`border-color: ${ColorMath.toCss(nextBc)} !important;`);
            }
          }
        }

        if (decls.length > 0) {
          let tid = node.getAttribute('data-tm-id');
          if (!tid) {
            tid = 'e' + (++this._uidCounter);
            node.setAttribute('data-tm-id', tid);
          }
          rules.push(`[data-tm-id="${tid}"] { ${decls.join(' ')} }`);
        }
      }
      return rules;
    }

    // ---------- TIER 3: FAST FILTER FALLBACK ----------
    _applyTier3Filter(targetMode) {
      this.activeTier = 'tier3-filter';
      document.documentElement.setAttribute('data-tm-filter', targetMode);
      this._attachFullscreenVideoGuard(targetMode);
      this._syncFullscreenVideoFilter(targetMode);
    }

    _syncFullscreenVideoFilter(targetMode = null, overrideFsEl = undefined) {
      if (this.activeTier !== 'tier3-filter') return;
      const mode = targetMode || this._suspendedFilterMode || this.activeConfig?.mode || 'dark';
      const root = document.documentElement;
      const fsEl = overrideFsEl !== undefined
        ? overrideFsEl
        : (document.fullscreenElement || document.webkitFullscreenElement || null);
      const isMediaFullscreen = Boolean(
        fsEl && (
          fsEl.tagName === 'VIDEO' ||
          fsEl.tagName === 'IFRAME' ||
          Boolean(fsEl.querySelector?.('video'))
        )
      );

      if (isMediaFullscreen) {
        if (root.hasAttribute('data-tm-filter')) {
          this._suspendedFilterMode = root.getAttribute('data-tm-filter') || mode;
          root.removeAttribute('data-tm-filter');
          root.setAttribute('data-tm-filter-suspended', this._suspendedFilterMode);
        }
      } else if (root.hasAttribute('data-tm-filter-suspended')) {
        const restoreMode = root.getAttribute('data-tm-filter-suspended') || this._suspendedFilterMode || mode;
        root.removeAttribute('data-tm-filter-suspended');
        root.setAttribute('data-tm-filter', restoreMode);
        this._suspendedFilterMode = null;
      }
    }

    _attachFullscreenVideoGuard(targetMode) {
      if (this._fullscreenHandler) {
        document.removeEventListener('fullscreenchange', this._fullscreenHandler);
      }
      this._fullscreenHandler = () => {
        this._syncFullscreenVideoFilter(targetMode);
      };
      document.addEventListener('fullscreenchange', this._fullscreenHandler);
    }

    // ---------- MEDIA, LOGO & SVG CLASSIFIER (INCREMENTAL, WEAKSET-CACHED, TIME-SLICED) ----------
    _classifySingleSvg(svg, targetMode) {
      if (!svg || !svg.isConnected || this._classifiedMedia.has(svg)) return;
      this._classifiedMedia.add(svg);
      if (svg.closest('[data-hl-extension-host], [data-tm-prompt-host], #pena-highlighter-overlay-host, #pena-floating-corner-host')) return;

      const colors = new Set();
      let hasHighChroma = false;
      let hasExplicitPaint = false;
      let usesCurrentColor = false;

      const inspectPaintAttr = raw => {
        if (!raw) return;
        const val = String(raw).trim();
        if (!val || val === 'none' || val === 'transparent' || val.startsWith('url(')) return;
        if (val.toLowerCase() === 'currentcolor') {
          usesCurrentColor = true;
          return;
        }
        const parsed = ColorMath.parse(val);
        if (!parsed || parsed.a === 0) return;
        hasExplicitPaint = true;
        const { C, L } = ColorMath.rgbToOklch(parsed);
        if (C > 0.06) hasHighChroma = true;
        colors.add(L < 0.45 ? 'dark' : 'light');
      };

      inspectPaintAttr(svg.getAttribute('fill'));
      inspectPaintAttr(svg.getAttribute('stroke'));
      const paintNodes = svg.querySelectorAll('[fill], [stroke]');
      const paintCap = Math.min(paintNodes.length, 40);
      for (let i = 0; i < paintCap; i++) {
        const el = paintNodes[i];
        inspectPaintAttr(el.getAttribute('fill'));
        inspectPaintAttr(el.getAttribute('stroke'));
        if (hasHighChroma) break;
      }

      if (!hasHighChroma && (usesCurrentColor || !hasExplicitPaint)) {
        const cs = getComputedStyle(svg);
        const parsed = ColorMath.parse(cs.color);
        if (parsed && parsed.a > 0) {
          const { C, L } = ColorMath.rgbToOklch(parsed);
          if (C > 0.06) hasHighChroma = true;
          colors.add(L < 0.45 ? 'dark' : 'light');
        }
      }

      if (hasHighChroma) return; // Multi-color illustration: leave untouched
      if (targetMode === 'dark' && colors.has('dark') && !colors.has('light')) {
        svg.setAttribute('data-tm-media', 'svg-to-light-ink');
      } else if (targetMode === 'light' && colors.has('light') && !colors.has('dark')) {
        svg.setAttribute('data-tm-media', 'svg-to-dark-ink');
      }
    }

    _classifySingleImg(img, targetMode) {
      if (!img || !img.isConnected || this._classifiedMedia.has(img)) return;
      this._classifiedMedia.add(img);
      if (img.closest('[data-hl-extension-host], [data-tm-prompt-host], #pena-highlighter-overlay-host, #pena-floating-corner-host')) return;

      const rect = img.getBoundingClientRect();
      const w = rect.width || img.naturalWidth || 0;
      const h = rect.height || img.naturalHeight || 0;
      if (w < 8 || h < 8) return;

      const metaStr = `${img.src || ''} ${img.alt || ''} ${img.className || ''} ${img.id || ''}`;
      const inChromeRegion = !!img.closest('header, nav, footer, .navbar, .logo, [class*="brand"]');
      const isLogoLike = /logo|brand|wordmark|badge|icon/i.test(metaStr) || (inChromeRegion && w <= 280 && h <= 110);

      if (isLogoLike) {
        const stats = (w <= 280 && h <= 280) ? this._sampleImageStats(img) : null;
        if (targetMode === 'dark') {
          if (stats && stats.avgLum < 0.25 && stats.hasAlpha) {
            img.setAttribute('data-tm-media', 'logo-pill-on-dark');
          } else {
            img.setAttribute('data-tm-media', 'logo-dark-on-dark');
          }
        } else {
          if (stats && stats.avgLum > 0.78 && stats.hasAlpha) {
            img.setAttribute('data-tm-media', 'logo-pill-on-light');
          } else {
            img.setAttribute('data-tm-media', 'logo-light-on-light');
          }
        }
        return;
      }

      // Check for white-box / black-box diagrams only on compact same-origin images (skip huge photos / cross-origin CDNs)
      if (w <= 560 && h <= 420) {
        const stats = this._sampleImageStats(img);
        if (stats) {
          if (targetMode === 'dark' && !stats.hasAlpha && stats.cornerWhiteRatio >= 0.85) {
            img.setAttribute('data-tm-media', 'diagram-to-dark');
            return;
          }
          if (targetMode === 'light' && !stats.hasAlpha && stats.cornerDarkRatio >= 0.85) {
            img.setAttribute('data-tm-media', 'diagram-to-light');
            return;
          }
        }
      }

      // Large photos/banners -> anti-glare night dimming (dark mode only)
      if (targetMode === 'dark' && (w >= 180 || h >= 140)) {
        img.setAttribute('data-tm-media', 'photo-dim');
      }
    }

    async _classifyAndAdaptMedia(targetMode, roots = [document.body]) {
      if (!document.body || !Array.isArray(roots) || roots.length === 0) return;

      const MAX_CANDIDATES = 200;
      const BATCH_SIZE = 20;
      const FRAME_BUDGET_MS = 8;
      const gen = this._mediaBatchGen;

      const candidates = [];
      const seen = new Set();
      const pushNode = (node) => {
        if (!node || !node.isConnected || seen.has(node) || this._classifiedMedia.has(node)) return;
        seen.add(node);
        candidates.push(node);
      };

      for (let rIdx = 0; rIdx < roots.length && candidates.length < MAX_CANDIDATES; rIdx++) {
        const root = roots[rIdx];
        if (!root || !root.isConnected || root.nodeType !== 1) continue;
        if (root.matches?.('svg, img')) {
          pushNode(root);
        }
        const nodes = root.querySelectorAll?.('svg, img');
        if (!nodes) continue;
        for (let i = 0; i < nodes.length && candidates.length < MAX_CANDIDATES; i++) {
          pushNode(nodes[i]);
        }
      }

      if (candidates.length === 0) return;

      // Batch DOM reads/writes across rAF + scheduler.yield() to keep main-thread tasks < 16ms
      let cursor = 0;
      while (cursor < candidates.length) {
        if (gen !== this._mediaBatchGen) return;

        await new Promise((resolve) => {
          const runSlice = () => {
            if (gen !== this._mediaBatchGen) {
              resolve();
              return;
            }
            const sliceStart = performance.now();
            let count = 0;
            while (cursor < candidates.length && count < BATCH_SIZE) {
              const el = candidates[cursor++];
              count++;
              if (el.tagName === 'IMG') {
                this._classifySingleImg(el, targetMode);
              } else {
                this._classifySingleSvg(el, targetMode);
              }
              if (performance.now() - sliceStart >= FRAME_BUDGET_MS) break;
            }
            resolve();
          };
          if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(runSlice);
          } else {
            setTimeout(runSlice, 0);
          }
        });

        if (cursor < candidates.length && gen === this._mediaBatchGen) {
          if (typeof scheduler !== 'undefined' && typeof scheduler.yield === 'function') {
            await scheduler.yield();
          } else if (typeof requestIdleCallback === 'function') {
            await new Promise((r) => requestIdleCallback(r, { timeout: 50 }));
          }
        }
      }
    }

    _sampleImageStats(img) {
      if (!img.complete || img.naturalWidth === 0) return null;
      // Skip cross-origin CDN thumbnails before touching canvas to avoid GPU upload + taint exception overhead
      const rawSrc = img.currentSrc || img.src || '';
      if (!rawSrc) return null;
      if (!rawSrc.startsWith('data:') && !rawSrc.startsWith('blob:')) {
        try {
          const parsed = new URL(rawSrc, location.href);
          if (parsed.origin !== location.origin) return null;
        } catch (_) {
          return null;
        }
      }
      try {
        if (!this._sampleCanvas) {
          this._sampleCanvas = document.createElement('canvas');
          this._sampleCanvas.width = 16;
          this._sampleCanvas.height = 16;
          this._sampleCtx = this._sampleCanvas.getContext('2d', { willReadFrequently: true });
        }
        const ctx = this._sampleCtx;
        if (!ctx) return null;
        ctx.clearRect(0, 0, 16, 16);
        ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;

        let alphaCount = 0;
        let lumSum = 0;
        let opaqueCount = 0;
        let cornerWhite = 0;
        let cornerDark = 0;
        const cornerIndices = [
          0, 1, 14, 15,
          16, 17, 30, 31,
          224, 225, 238, 239,
          240, 241, 254, 255
        ];

        for (let i = 0; i < 256; i++) {
          const r = data[i * 4];
          const g = data[i * 4 + 1];
          const b = data[i * 4 + 2];
          const a = data[i * 4 + 3];
          if (a < 230) {
            alphaCount++;
          } else {
            const lum = ColorMath.relativeLuminance({ r, g, b });
            lumSum += lum;
            opaqueCount++;
          }
        }

        for (const idx of cornerIndices) {
          const r = data[idx * 4];
          const g = data[idx * 4 + 1];
          const b = data[idx * 4 + 2];
          const a = data[idx * 4 + 3];
          if (a >= 230) {
            const lum = ColorMath.relativeLuminance({ r, g, b });
            if (lum > 0.88) cornerWhite++;
            if (lum < 0.10) cornerDark++;
          }
        }

        return {
          hasAlpha: alphaCount > 12,
          avgLum: opaqueCount > 0 ? lumSum / opaqueCount : 0.5,
          cornerWhiteRatio: cornerWhite / cornerIndices.length,
          cornerDarkRatio: cornerDark / cornerIndices.length
        };
      } catch (_) {
        // Cross-origin tainted canvas: fail silently
        return null;
      }
    }

    _watchDynamicMutations(targetMode) {
      if (!document.body) return;
      const pendingRoots = new Set();
      const isIgnoredNode = (node) => {
        if (!node) return true;
        const el = node.nodeType === 1 ? node : node.parentElement;
        if (!el) return true;
        if (el.id && (el.id.startsWith('pena-') || el.id.startsWith('exl-'))) return true;
        return Boolean(el.closest('[contenteditable], [role="textbox"], textarea, input, video, canvas, [aria-live], [role="log"], [data-hl-extension-host], [data-tm-prompt-host], #exl-hl-banner'));
      };

      this._observer = new MutationObserver(mutations => {
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          if (isIgnoredNode(m.target)) continue;
          const added = m.addedNodes;
          for (let j = 0; j < added.length; j++) {
            const node = added[j];
            if (node.nodeType === 1 && !isIgnoredNode(node)) {
              pendingRoots.add(node);
              if (pendingRoots.size >= 60) break;
            }
          }
          if (pendingRoots.size >= 60) break;
        }
        if (pendingRoots.size === 0) return;

        clearTimeout(this._scanTimer);
        this._scanTimer = setTimeout(() => {
          const roots = Array.from(pendingRoots);
          pendingRoots.clear();
          if (this.activeTier === 'tier2-oklch' && this._dynamicStyleEl) {
            const extraRules = [];
            for (const r of roots) {
              if (!r.isConnected) continue;
              const rules = this._scanAndGenerateElementRules(r, targetMode);
              if (rules.length > 0) extraRules.push(...rules);
              if (extraRules.length >= 600) break;
            }
            if (extraRules.length > 0) {
              this._dynamicStyleEl.textContent += '\n' + extraRules.join('\n');
              if (document.querySelector('.exl-hl-highlight')) {
                document.dispatchEvent(new CustomEvent('tm:surfaces-updated', {
                  detail: { mode: targetMode, tier: this.activeTier }
                }));
              }
            }
          }
          if (this.activeConfig.fixMedia !== false) {
            const mediaRoots = roots.filter((r) => r.isConnected && (r.matches?.('img, svg') || r.querySelector?.('img, svg')));
            if (mediaRoots.length > 0) {
              this._classifyAndAdaptMedia(targetMode, mediaRoots);
            }
          }
        }, 500);
      });
      this._observer.observe(document.body, { childList: true, subtree: true });
    }

    _emitPolarity(polarity, mode, tier) {
      this.currentPolarity = polarity;
      document.dispatchEvent(new CustomEvent('tm:polarity-changed', {
        detail: {
          polarity,
          mode,
          tier,
          hostname: this.hostname
        }
      }));
    }
  }

  const instance = new ThemeEngine();

  global.PageThemeEngine = {
    TM_KEYS,
    DEFAULT_SITE_CFG,
    ColorMath,
    StorageBridge,
    instance,
    getEffectiveConfig: (host) => instance.getEffectiveConfig(host),
    hasManualOverride: (host) => instance.hasManualOverride(host),
    detectPagePolarity: (el) => instance.detectPagePolarity(el),
    sampleSurface: (el, opts) => instance.sampleSurface(el, opts),
    getCurrentPolarity: () => instance.currentPolarity,
    setSiteConfig: (patch, host) => instance.setSiteConfig(patch, host),
    setSiteMode: (mode, host) => instance.setSiteMode(mode, host),
    setGlobalMode: (mode) => instance.setGlobalMode(mode)
  };
})(window);
