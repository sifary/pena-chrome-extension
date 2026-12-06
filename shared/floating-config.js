/**
 * Pena v2 Floating Corner Button Configuration
 * Zero-build MV3 classic script (attaches to window/self.PenaV2)
 */
(function (root) {
  'use strict';

  const PenaV2 = root.PenaV2 || (root.PenaV2 = {});

  const FLOATING_CONFIG_KEY = 'floatingButtonConfig';

  const DEFAULT_FLOATING_CONFIG = {
    enabled: true,
    style: 'morph-card',       // 'morph-card' | 'speed-dial' | 'radial-arc' | 'expanding-pill'
    feel: 'spring',            // 'spring' | 'snappy' | 'calm'
    corner: 'bottom-right',    // 'bottom-right' | 'bottom-left' (global default)
    triggerMode: 'click',      // 'click' | 'hover'
    hideOnScroll: false,
    disabledDomains: [],       // per-site floating corner hide list
    siteCorners: {},           // { [normalizedDomain]: 'bottom-left' | 'bottom-right' }
    updatedAt: 0
  };

  const FLOATING_STYLE_NAMES = {
    'morph-card': 'Morphing Card',
    'speed-dial': 'Speed Dial Stack',
    'radial-arc': 'Radial Quarter-Arc',
    'expanding-pill': 'Expanding Pill'
  };

  function normalizeDomain(host) {
    return String(host || '').replace(/^www\./i, '').trim().toLowerCase();
  }

  function getEffectiveCorner(cfg, host) {
    const c = cfg || DEFAULT_FLOATING_CONFIG;
    const norm = normalizeDomain(host);
    const override = norm && c.siteCorners && c.siteCorners[norm];
    if (override === 'bottom-left' || override === 'bottom-right') {
      return override;
    }
    return c.corner === 'bottom-left' ? 'bottom-left' : 'bottom-right';
  }

  function isFloatingDisabledForHost(cfg, host) {
    const c = cfg || DEFAULT_FLOATING_CONFIG;
    if (c.enabled === false) return true;
    const norm = normalizeDomain(host);
    if (!norm || !Array.isArray(c.disabledDomains)) return false;
    return c.disabledDomains.includes(norm);
  }

  function getFloatingConfig() {
    return new Promise((resolve) => {
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
          chrome.storage.sync.get([FLOATING_CONFIG_KEY], (result) => {
            if (chrome.runtime && chrome.runtime.lastError) {
              resolve({ ...DEFAULT_FLOATING_CONFIG, disabledDomains: [], siteCorners: {} });
              return;
            }
            const stored = (result && result[FLOATING_CONFIG_KEY]) || {};
            resolve({
              ...DEFAULT_FLOATING_CONFIG,
              ...stored,
              disabledDomains: Array.isArray(stored.disabledDomains) ? [...stored.disabledDomains] : [],
              siteCorners: stored.siteCorners && typeof stored.siteCorners === 'object' ? { ...stored.siteCorners } : {}
            });
          });
          return;
        }
        if (typeof localStorage !== 'undefined') {
          const raw = localStorage.getItem(FLOATING_CONFIG_KEY);
          if (raw) {
            const stored = JSON.parse(raw) || {};
            resolve({
              ...DEFAULT_FLOATING_CONFIG,
              ...stored,
              disabledDomains: Array.isArray(stored.disabledDomains) ? [...stored.disabledDomains] : [],
              siteCorners: stored.siteCorners && typeof stored.siteCorners === 'object' ? { ...stored.siteCorners } : {}
            });
            return;
          }
        }
      } catch (_) {
        // Fallback below
      }
      resolve({ ...DEFAULT_FLOATING_CONFIG, disabledDomains: [], siteCorners: {} });
    });
  }

  async function saveFloatingConfig(partialConfig) {
    const current = await getFloatingConfig();
    const patch = partialConfig || {};
    const next = {
      ...current,
      ...patch,
      disabledDomains: Array.isArray(patch.disabledDomains)
        ? [...patch.disabledDomains]
        : (Array.isArray(current.disabledDomains) ? [...current.disabledDomains] : []),
      siteCorners: patch.siteCorners && typeof patch.siteCorners === 'object'
        ? { ...patch.siteCorners }
        : (current.siteCorners && typeof current.siteCorners === 'object' ? { ...current.siteCorners } : {}),
      updatedAt: Date.now()
    };

    return new Promise((resolve) => {
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
          chrome.storage.sync.set({ [FLOATING_CONFIG_KEY]: next }, () => {
            resolve(next);
          });
          return;
        }
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(FLOATING_CONFIG_KEY, JSON.stringify(next));
        }
      } catch (_) {
        // Ignore storage write errors
      }
      resolve(next);
    });
  }

  PenaV2.FLOATING_CONFIG_KEY = FLOATING_CONFIG_KEY;
  PenaV2.DEFAULT_FLOATING_CONFIG = DEFAULT_FLOATING_CONFIG;
  PenaV2.FLOATING_STYLE_NAMES = FLOATING_STYLE_NAMES;
  PenaV2.normalizeDomain = normalizeDomain;
  PenaV2.getEffectiveCorner = getEffectiveCorner;
  PenaV2.isFloatingDisabledForHost = isFloatingDisabledForHost;
  PenaV2.getFloatingConfig = getFloatingConfig;
  PenaV2.saveFloatingConfig = saveFloatingConfig;
})(typeof window !== 'undefined' ? window : self);
