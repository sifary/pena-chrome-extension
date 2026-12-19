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

  const COLOR_MEANINGS_KEY = 'exl_color_meanings';
  const DEFAULT_COLOR_MEANINGS = {
    amber: 'Key Idea',
    emerald: 'Evidence',
    sky: 'Definition',
    violet: 'Reference',
    rose: 'Question',
    slate: 'Action'
  };

  const ARCHIVE_SETTINGS_KEY = 'exl_archive_settings';
  const DEFAULT_ARCHIVE_SETTINGS = {
    autoSaveOnHighlight: true,
    includeThumbnail: false,
    retentionDays: 0, // 0 = Keep Forever, 90, 30
    excludedDomains: []
  };

  const READER_PREFS_KEY = 'exl_reader_prefs';
  const DEFAULT_READER_PREFS = {
    theme: 'dark',     // 'light' | 'dark' | 'sepia'
    width: 'medium',   // 'narrow' | 'medium' | 'wide'
    fontSize: 17,
    lineHeight: 1.72
  };

  const POPUP_SITE_PLACEMENT_KEY = 'exl_popup_site_placement';
  const VIDEO_STUDIO_PREFS_KEY = 'exl_video_studio_prefs';
  const DEFAULT_VIDEO_STUDIO_PREFS = {
    autoOpenOnStop: false
  };

  function normalizeTags(raw) {
    let list = [];
    if (Array.isArray(raw)) {
      list = raw;
    } else if (typeof raw === 'string') {
      list = raw.split(/[,\s]+/);
    }
    const seen = new Set();
    const out = [];
    for (const item of list) {
      const cleaned = String(item || '')
        .trim()
        .toLowerCase()
        .replace(/^#+/, '')
        .replace(/[^a-z0-9_-]/g, '')
        .slice(0, 24);
      if (cleaned && !seen.has(cleaned)) {
        seen.add(cleaned);
        out.push(cleaned);
        if (out.length >= 8) break;
      }
    }
    return out;
  }

  function sanitizeColorMeanings(raw) {
    const merged = { ...DEFAULT_COLOR_MEANINGS };
    if (raw && typeof raw === 'object') {
      for (const c of V2_COLORS) {
        if (typeof raw[c.key] === 'string') {
          const v = raw[c.key].trim().slice(0, 28);
          if (v) merged[c.key] = v;
        }
      }
    }
    return merged;
  }

  function getColorMeanings() {
    return new Promise((resolve) => {
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
          chrome.storage.sync.get([COLOR_MEANINGS_KEY], (res) => {
            if (chrome.runtime && chrome.runtime.lastError) {
              resolve({ ...DEFAULT_COLOR_MEANINGS });
              return;
            }
            resolve(sanitizeColorMeanings(res?.[COLOR_MEANINGS_KEY]));
          });
          return;
        }
      } catch (_) {}
      resolve({ ...DEFAULT_COLOR_MEANINGS });
    });
  }

  function saveColorMeanings(map) {
    const clean = sanitizeColorMeanings(map);
    return new Promise((resolve) => {
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
          chrome.storage.sync.set({ [COLOR_MEANINGS_KEY]: clean }, () => {
            resolve(!chrome.runtime?.lastError);
          });
          return;
        }
      } catch (_) {}
      resolve(false);
    });
  }

  function getColorMeaningLabel(colorKeyOrId, meaningsMap) {
    const key = normalizeColorIdToKey(colorKeyOrId);
    const map = meaningsMap || DEFAULT_COLOR_MEANINGS;
    return (map && map[key]) || DEFAULT_COLOR_MEANINGS[key] || V2_COLOR_MAP[key]?.label || 'Highlight';
  }

  function getColorTooltip(colorKeyOrId, meaningsMap) {
    const key = normalizeColorIdToKey(colorKeyOrId);
    const base = V2_COLOR_MAP[key]?.label || key;
    const meaning = getColorMeaningLabel(key, meaningsMap);
    return meaning && meaning.toLowerCase() !== base.toLowerCase() ? `${base} — ${meaning}` : base;
  }

  function getArchiveSettings() {
    return new Promise((resolve) => {
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
          chrome.storage.sync.get([ARCHIVE_SETTINGS_KEY, 'exl_archive_excluded_domains'], (res) => {
            if (chrome.runtime && chrome.runtime.lastError) {
              resolve({ ...DEFAULT_ARCHIVE_SETTINGS });
              return;
            }
            const stored = (res && res[ARCHIVE_SETTINGS_KEY]) || {};
            const extraExcluded = Array.isArray(res?.exl_archive_excluded_domains)
              ? res.exl_archive_excluded_domains
              : [];
            const mergedExcluded = Array.from(new Set([
              ...(Array.isArray(stored.excludedDomains) ? stored.excludedDomains : []),
              ...extraExcluded
            ].map((d) => String(d || '').trim().toLowerCase()).filter(Boolean)));
            resolve({
              ...DEFAULT_ARCHIVE_SETTINGS,
              ...stored,
              excludedDomains: mergedExcluded
            });
          });
          return;
        }
      } catch (_) {}
      resolve({ ...DEFAULT_ARCHIVE_SETTINGS });
    });
  }

  function saveArchiveSettings(patch) {
    return getArchiveSettings().then((curr) => {
      const next = { ...curr, ...(patch || {}) };
      next.excludedDomains = Array.from(new Set(
        (Array.isArray(next.excludedDomains) ? next.excludedDomains : [])
          .map((d) => String(d || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, ''))
          .filter(Boolean)
      ));
      return new Promise((resolve) => {
        try {
          if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
            chrome.storage.sync.set({
              [ARCHIVE_SETTINGS_KEY]: next,
              exl_archive_excluded_domains: next.excludedDomains
            }, () => resolve(!chrome.runtime?.lastError));
            return;
          }
        } catch (_) {}
        resolve(false);
      });
    });
  }

  function getReaderPrefs() {
    return new Promise((resolve) => {
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
          chrome.storage.sync.get([READER_PREFS_KEY], (res) => {
            if (chrome.runtime && chrome.runtime.lastError) {
              resolve({ ...DEFAULT_READER_PREFS });
              return;
            }
            resolve({ ...DEFAULT_READER_PREFS, ...(res?.[READER_PREFS_KEY] || {}) });
          });
          return;
        }
      } catch (_) {}
      resolve({ ...DEFAULT_READER_PREFS });
    });
  }

  function saveReaderPrefs(patch) {
    return getReaderPrefs().then((curr) => {
      const next = { ...curr, ...(patch || {}) };
      return new Promise((resolve) => {
        try {
          if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
            chrome.storage.sync.set({ [READER_PREFS_KEY]: next }, () => resolve(!chrome.runtime?.lastError));
            return;
          }
        } catch (_) {}
        resolve(false);
      });
    });
  }

  function normalizePlacementHostname(hostname) {
    const raw = String(hostname || (typeof window !== 'undefined' ? window.location?.hostname : '') || '')
      .trim()
      .toLowerCase()
      .replace(/^www\./, '');
    return raw || 'local-file';
  }

  function sanitizePopupSitePlacementMap(raw) {
    const out = {};
    if (raw && typeof raw === 'object') {
      for (const [host, mode] of Object.entries(raw)) {
        const cleanHost = normalizePlacementHostname(host);
        if (mode === 'below' || mode === 'above') {
          out[cleanHost] = mode;
        }
      }
    }
    return out;
  }

  function getPopupSitePlacementMap() {
    return new Promise((resolve) => {
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
          chrome.storage.sync.get([POPUP_SITE_PLACEMENT_KEY], (res) => {
            if (chrome.runtime && chrome.runtime.lastError) {
              resolve({});
              return;
            }
            resolve(sanitizePopupSitePlacementMap(res?.[POPUP_SITE_PLACEMENT_KEY]));
          });
          return;
        }
      } catch (_) {}
      resolve({});
    });
  }

  function getPopupSitePlacement(hostname) {
    const host = normalizePlacementHostname(hostname);
    return getPopupSitePlacementMap().then((map) => map[host] || 'auto');
  }

  function savePopupSitePlacement(hostname, placement) {
    const host = normalizePlacementHostname(hostname);
    const cleanMode = placement === 'below' || placement === 'above' ? placement : 'auto';
    return getPopupSitePlacementMap().then((curr) => {
      const next = { ...curr };
      if (cleanMode === 'auto') {
        delete next[host];
      } else {
        next[host] = cleanMode;
      }
      return new Promise((resolve) => {
        try {
          if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
            chrome.storage.sync.set({ [POPUP_SITE_PLACEMENT_KEY]: next }, () => resolve(!chrome.runtime?.lastError));
            return;
          }
        } catch (_) {}
        resolve(false);
      });
    });
  }

  function getVideoStudioPrefs() {
    return new Promise((resolve) => {
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
          chrome.storage.sync.get([VIDEO_STUDIO_PREFS_KEY], (res) => {
            if (chrome.runtime && chrome.runtime.lastError) {
              resolve({ ...DEFAULT_VIDEO_STUDIO_PREFS });
              return;
            }
            resolve({ ...DEFAULT_VIDEO_STUDIO_PREFS, ...(res?.[VIDEO_STUDIO_PREFS_KEY] || {}) });
          });
          return;
        }
      } catch (_) {}
      resolve({ ...DEFAULT_VIDEO_STUDIO_PREFS });
    });
  }

  function saveVideoStudioPrefs(patch) {
    return getVideoStudioPrefs().then((curr) => {
      const next = { ...curr, ...(patch || {}) };
      return new Promise((resolve) => {
        try {
          if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
            chrome.storage.sync.set({ [VIDEO_STUDIO_PREFS_KEY]: next }, () => resolve(!chrome.runtime?.lastError));
            return;
          }
        } catch (_) {}
        resolve(false);
      });
    });
  }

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

  function dataUrlToBlob(dataUrl, allowedMimeRegex) {
    if (typeof dataUrl !== 'string') {
      throw new Error('Invalid data URL');
    }
    const trimmed = dataUrl.trim();
    const lower = trimmed.toLowerCase();
    if (!lower.startsWith('data:')) {
      throw new Error('Malformed or non-data URL');
    }
    const b64Idx = lower.indexOf(';base64,');
    let header = '';
    let payload = '';
    let isBase64 = false;
    if (b64Idx !== -1 && b64Idx < 256) {
      header = trimmed.slice(5, b64Idx);
      payload = trimmed.slice(b64Idx + 8);
      isBase64 = true;
    } else {
      const commaIdx = trimmed.indexOf(',');
      if (commaIdx === -1) {
        throw new Error('Malformed or non-data URL');
      }
      header = trimmed.slice(5, commaIdx);
      payload = trimmed.slice(commaIdx + 1);
    }
    const mime = (header.split(';')[0] || '').trim().toLowerCase();
    if (!/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(mime)) {
      throw new Error('Malformed data URL MIME type');
    }
    if (allowedMimeRegex && !allowedMimeRegex.test(mime)) {
      throw new Error(`Disallowed data URL MIME type: ${mime}`);
    }
    if (isBase64) {
      const binary = atob(payload.replace(/\s+/g, ''));
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new Blob([bytes], { type: mime });
    }
    return new Blob([decodeURIComponent(payload)], { type: mime });
  }

  function isSafeHttpOrExtUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return false;
    const trimmed = rawUrl.trim();
    if (!trimmed) return false;
    try {
      const parsed = new URL(trimmed);
      const extBase = (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function')
        ? chrome.runtime.getURL('')
        : '';
      if (extBase) {
        if ('Origin' in globalThis) {
          try {
            if (Origin.from(parsed).isSameOrigin(Origin.from(extBase))) {
              return true;
            }
          } catch (_) {}
        } else {
          const extParsed = new URL(extBase);
          if (parsed.origin !== 'null' && parsed.origin === extParsed.origin) {
            return true;
          }
        }
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return false;
      }
      if ('Origin' in globalThis) {
        try {
          if (Origin.from(parsed).opaque) return false;
        } catch (_) {
          return false;
        }
      }
      return parsed.origin !== 'null';
    } catch (_) {
      return false;
    }
  }

  function isSafeCssColor(rawColor, fallback = '#fde047') {
    if (typeof rawColor !== 'string') return fallback;
    const trimmed = rawColor.trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed) || /^(?:rgba?|hsla?|oklch)\(\s*[\d.\s,%\/+-]+\s*\)$/i.test(trimmed)) {
      return trimmed;
    }
    return fallback;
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
  PenaV2.COLOR_MEANINGS_KEY = COLOR_MEANINGS_KEY;
  PenaV2.DEFAULT_COLOR_MEANINGS = DEFAULT_COLOR_MEANINGS;
  PenaV2.normalizeTags = normalizeTags;
  PenaV2.sanitizeColorMeanings = sanitizeColorMeanings;
  PenaV2.getColorMeanings = getColorMeanings;
  PenaV2.saveColorMeanings = saveColorMeanings;
  PenaV2.getColorMeaningLabel = getColorMeaningLabel;
  PenaV2.getColorTooltip = getColorTooltip;
  PenaV2.ARCHIVE_SETTINGS_KEY = ARCHIVE_SETTINGS_KEY;
  PenaV2.DEFAULT_ARCHIVE_SETTINGS = DEFAULT_ARCHIVE_SETTINGS;
  PenaV2.getArchiveSettings = getArchiveSettings;
  PenaV2.saveArchiveSettings = saveArchiveSettings;
  PenaV2.READER_PREFS_KEY = READER_PREFS_KEY;
  PenaV2.DEFAULT_READER_PREFS = DEFAULT_READER_PREFS;
  PenaV2.getReaderPrefs = getReaderPrefs;
  PenaV2.saveReaderPrefs = saveReaderPrefs;
  PenaV2.POPUP_SITE_PLACEMENT_KEY = POPUP_SITE_PLACEMENT_KEY;
  PenaV2.normalizePlacementHostname = normalizePlacementHostname;
  PenaV2.sanitizePopupSitePlacementMap = sanitizePopupSitePlacementMap;
  PenaV2.getPopupSitePlacementMap = getPopupSitePlacementMap;
  PenaV2.getPopupSitePlacement = getPopupSitePlacement;
  PenaV2.savePopupSitePlacement = savePopupSitePlacement;
  PenaV2.VIDEO_STUDIO_PREFS_KEY = VIDEO_STUDIO_PREFS_KEY;
  PenaV2.DEFAULT_VIDEO_STUDIO_PREFS = DEFAULT_VIDEO_STUDIO_PREFS;
  PenaV2.getVideoStudioPrefs = getVideoStudioPrefs;
  PenaV2.saveVideoStudioPrefs = saveVideoStudioPrefs;
  PenaV2.dataUrlToBlob = dataUrlToBlob;
  PenaV2.isSafeHttpOrExtUrl = isSafeHttpOrExtUrl;
  PenaV2.isSafeCssColor = isSafeCssColor;
})(typeof window !== 'undefined' ? window : self);
