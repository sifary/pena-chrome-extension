/**
 * Pena v2 Shared Constants & Palette Mapping
 * Zero-build MV3 classic script (attaches to window/self.PenaV2)
 */
(function (root) {
  'use strict';

  const PenaV2 = root.PenaV2 || (root.PenaV2 = {});

  const FEATURE_ONBOARDING_VERSION = '2.0.0';

  const POPUP_BAR_STORAGE_KEYS = {
    style: 'highlighterStyle',
    stampColor: 'highlighterStampColor',
    enabled: 'highlighterEnabled',
    onboardedVersion: 'highlighterOnboardedVersion'
  };

  const POPUP_BAR_DEFAULTS = {
    highlighterStyle: 'pill',          // 'pill' | 'radial' | 'rail' | 'stamp'
    highlighterStampColor: 'amber',    // 'amber' | 'emerald' | 'sky' | 'violet' | 'rose' | 'slate'
    highlighterEnabled: true,
    highlighterOnboardedVersion: ''
  };

  // 6 curated v2 swatches mapped to Pena's 11 numeric color IDs
  const V2_COLORS = [
    {
      key: 'amber',
      colorId: 4,
      label: 'Amber',
      swatch: '#fbbf24',
      glow: 'rgba(251, 191, 36, 0.55)',
      fallbackLight: 'rgba(251, 191, 36, 0.38)',
      fallbackDark: 'rgba(245, 158, 11, 0.34)'
    },
    {
      key: 'emerald',
      colorId: 3,
      label: 'Emerald',
      swatch: '#34d399',
      glow: 'rgba(52, 211, 153, 0.55)',
      fallbackLight: 'rgba(52, 211, 153, 0.34)',
      fallbackDark: 'rgba(16, 185, 129, 0.32)'
    },
    {
      key: 'sky',
      colorId: 1,
      label: 'Sky',
      swatch: '#38bdf8',
      glow: 'rgba(56, 189, 248, 0.55)',
      fallbackLight: 'rgba(56, 189, 248, 0.34)',
      fallbackDark: 'rgba(14, 165, 233, 0.34)'
    },
    {
      key: 'violet',
      colorId: 9,
      label: 'Violet',
      swatch: '#a78bfa',
      glow: 'rgba(167, 139, 250, 0.55)',
      fallbackLight: 'rgba(167, 139, 250, 0.34)',
      fallbackDark: 'rgba(139, 92, 246, 0.36)'
    },
    {
      key: 'rose',
      colorId: 8,
      label: 'Rose',
      swatch: '#fb7185',
      glow: 'rgba(251, 113, 133, 0.55)',
      fallbackLight: 'rgba(251, 113, 133, 0.34)',
      fallbackDark: 'rgba(244, 63, 94, 0.34)'
    },
    {
      key: 'slate',
      colorId: 11,
      label: 'Slate',
      swatch: '#94a3b8',
      glow: 'rgba(148, 163, 184, 0.55)',
      fallbackLight: 'rgba(148, 163, 184, 0.36)',
      fallbackDark: 'rgba(148, 163, 184, 0.30)'
    }
  ];

  const V2_COLOR_MAP = Object.fromEntries(V2_COLORS.map((c) => [c.key, c]));

  const V2_MODE_NAMES = {
    pill: 'Morphing Pill',
    radial: 'Radial Wheel',
    rail: 'Margin Rail',
    stamp: 'Quick-Stamp'
  };

  function colorKeyToPenaId(colorKey) {
    const entry = V2_COLOR_MAP[colorKey];
    return entry ? entry.colorId : 4;
  }

  function normalizeColorIdToKey(colorId) {
    if (typeof colorId === 'string' && V2_COLOR_MAP[colorId]) {
      return colorId;
    }
    const numeric = parseInt(String(colorId || '').replace(/^hl-/, ''), 10);
    switch (numeric) {
      case 1:
      case 2:
        return 'sky';
      case 3:
        return 'emerald';
      case 4:
      case 5:
      case 6:
        return 'amber';
      case 7:
      case 8:
        return 'rose';
      case 9:
      case 10:
        return 'violet';
      case 11:
        return 'slate';
      default:
        return 'amber';
    }
  }

  function getPopupBarPrefs() {
    return new Promise((resolve) => {
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
          chrome.storage.sync.get(POPUP_BAR_DEFAULTS, (res) => {
            if (chrome.runtime && chrome.runtime.lastError) {
              resolve({ ...POPUP_BAR_DEFAULTS });
              return;
            }
            resolve({ ...POPUP_BAR_DEFAULTS, ...(res || {}) });
          });
          return;
        }
      } catch (_) {
        // Fallback below
      }
      resolve({ ...POPUP_BAR_DEFAULTS });
    });
  }

  function savePopupBarPrefs(patch) {
    return new Promise((resolve) => {
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
          chrome.storage.sync.set(patch, () => {
            resolve(!chrome.runtime?.lastError);
          });
          return;
        }
      } catch (_) {
        // Fallback below
      }
      resolve(false);
    });
  }

  PenaV2.FEATURE_ONBOARDING_VERSION = FEATURE_ONBOARDING_VERSION;
  PenaV2.POPUP_BAR_STORAGE_KEYS = POPUP_BAR_STORAGE_KEYS;
  PenaV2.POPUP_BAR_DEFAULTS = POPUP_BAR_DEFAULTS;
  PenaV2.V2_COLORS = V2_COLORS;
  PenaV2.V2_COLOR_MAP = V2_COLOR_MAP;
  PenaV2.V2_MODE_NAMES = V2_MODE_NAMES;
  PenaV2.colorKeyToPenaId = colorKeyToPenaId;
  PenaV2.normalizeColorIdToKey = normalizeColorIdToKey;
  PenaV2.getPopupBarPrefs = getPopupBarPrefs;
  PenaV2.savePopupBarPrefs = savePopupBarPrefs;
})(typeof window !== 'undefined' ? window : self);
