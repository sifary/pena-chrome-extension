/**
 * Pena Offline & Live Reader View Controller
 * Zero-build MV3 extension page script (strict CSP compliant).
 * Supports:
 *  - ?versionId=... : Opens a specific archived page_version offline from LocalDb v3
 *  - ?url=...       : Opens the latest archived page_version for URL from LocalDb v3
 *  - ?tabId=...     : Extracts live clean article from the tab with one-click Save Snapshot
 *  - No params      : Displays searchable library of all saved offline copies in LocalDb v3
 *  - Live highlighting inside the saved copy synced back to chrome.storage.local & LocalDb
 */
(function () {
  'use strict';

  const LINE_HEIGHT_STEPS = [1.55, 1.72, 1.9];
  const COLOR_HEX_BY_KEY = {
    amber: '#fbbf24',
    emerald: '#34d399',
    sky: '#38bdf8',
    violet: '#a78bfa',
    rose: '#fb7185',
    slate: '#94a3b8'
  };

  let readerPrefs = {
    theme: 'dark',
    width: 'medium',
    fontSize: 17,
    lineHeight: 1.72
  };

  let currentMode = 'library'; // 'library' | 'archive' | 'live'
  let currentSourceUrl = '';
  let currentTitle = '';
  let currentVersion = null;
  let allVersionsForUrl = [];
  let liveExtraction = null;
  let pageHighlights = [];
  let colorMeanings = { ...(window.PenaV2?.DEFAULT_COLOR_MEANINGS || {}) };
  let overlay = null;
  let toastTimer = null;
  let summarySaveTimer = null;
  let allLibraryVersions = [];

  const el = {
    modeBadge: document.getElementById('reader-mode-badge'),
    fontDec: document.getElementById('reader-font-dec'),
    fontInc: document.getElementById('reader-font-inc'),
    fontSizeVal: document.getElementById('reader-font-size-val'),
    lhToggle: document.getElementById('reader-lh-toggle'),
    saveSnapshotBtn: document.getElementById('reader-save-snapshot-btn'),
    exportMdBtn: document.getElementById('reader-export-md-btn'),
    exportHtmlBtn: document.getElementById('reader-export-html-btn'),
    libraryBtn: document.getElementById('reader-library-btn'),
    sensitiveBanner: document.getElementById('reader-sensitive-banner'),
    sensitiveReason: document.getElementById('reader-sensitive-reason'),
    confirmSensitiveSave: document.getElementById('reader-confirm-sensitive-save'),
    dismissSensitiveSave: document.getElementById('reader-dismiss-sensitive-save'),
    libraryView: document.getElementById('reader-library-view'),
    librarySearch: document.getElementById('reader-library-search'),
    libraryList: document.getElementById('reader-library-list'),
    workspace: document.getElementById('reader-workspace'),
    sourceLink: document.getElementById('reader-source-link'),
    capturedAt: document.getElementById('reader-captured-at'),
    contentHash: document.getElementById('reader-content-hash'),
    versionWrap: document.getElementById('reader-version-wrap'),
    versionSelect: document.getElementById('reader-version-select'),
    compareBtn: document.getElementById('reader-compare-btn'),
    diffPanel: document.getElementById('reader-diff-panel'),
    diffStats: document.getElementById('reader-diff-stats'),
    diffFrom: document.getElementById('reader-diff-from'),
    diffTo: document.getElementById('reader-diff-to'),
    diffClose: document.getElementById('reader-diff-close'),
    diffBody: document.getElementById('reader-diff-body'),
    summaryInput: document.getElementById('reader-summary-input'),
    summaryStatus: document.getElementById('reader-summary-status'),
    title: document.getElementById('reader-title'),
    metaSub: document.getElementById('reader-meta-sub'),
    article: document.getElementById('reader-article'),
    hlCount: document.getElementById('reader-hl-count'),
    hlList: document.getElementById('reader-highlights-list'),
    toast: document.getElementById('reader-toast')
  };

  function showToast(msg) {
    if (!el.toast) return;
    clearTimeout(toastTimer);
    el.toast.textContent = String(msg || '');
    el.toast.classList.remove('hidden');
    toastTimer = setTimeout(() => {
      el.toast.classList.add('hidden');
    }, 3200);
  }

  function safeUrlForHref(url) {
    try {
      const u = new URL(String(url || ''));
      if (u.protocol === 'http:' || u.protocol === 'https:') return u.href;
    } catch (_) {}
    return '';
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function sanitizeArticleHtml(rawHtml) {
    const html = String(rawHtml || '');
    if (typeof DOMPurify !== 'undefined' && typeof DOMPurify.sanitize === 'function') {
      return DOMPurify.sanitize(html, {
        USE_PROFILES: { html: true },
        FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'textarea'],
        FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'style']
      });
    }
    return `<p>${escapeHtml(html)}</p>`;
  }

  function applyReaderPrefs(prefs) {
    readerPrefs = { ...readerPrefs, ...(prefs || {}) };
    const theme = ['dark', 'light', 'sepia'].includes(readerPrefs.theme) ? readerPrefs.theme : 'dark';
    const width = ['narrow', 'medium', 'wide'].includes(readerPrefs.width) ? readerPrefs.width : 'medium';
    const fontSize = Math.min(24, Math.max(14, Number(readerPrefs.fontSize) || 17));
    const lineHeight = Math.min(2.1, Math.max(1.4, Number(readerPrefs.lineHeight) || 1.72));

    readerPrefs = { theme, width, fontSize, lineHeight };

    const html = document.documentElement;
    html.setAttribute('data-reader-theme', theme);
    html.setAttribute('data-reader-width', width);
    html.style.setProperty('--reader-font-size', `${fontSize}px`);
    html.style.setProperty('--reader-line-height', String(lineHeight));

    document.querySelectorAll('[data-reader-theme-btn]').forEach((btn) => {
      const active = btn.getAttribute('data-reader-theme-btn') === theme;
      btn.setAttribute('aria-pressed', String(active));
      btn.classList.toggle('is-active', active);
    });

    document.querySelectorAll('[data-reader-width-btn]').forEach((btn) => {
      const active = btn.getAttribute('data-reader-width-btn') === width;
      btn.setAttribute('aria-pressed', String(active));
      btn.classList.toggle('is-active', active);
    });

    if (el.fontSizeVal) el.fontSizeVal.textContent = String(fontSize);
    if (el.lhToggle) el.lhToggle.textContent = `Line ${lineHeight.toFixed(2)}`;
  }

  async function updateReaderPrefs(patch) {
    applyReaderPrefs(patch);
    if (window.PenaV2?.saveReaderPrefs) {
      await window.PenaV2.saveReaderPrefs(readerPrefs);
    }
  }

  async function resolveActiveLayerIdForUrl(url) {
    if (!url) return 'default';
    try {
      const activeKey = `exl_active_layer_${url}`;
      const res = await chrome.storage.local.get([activeKey]);
      if (res && typeof res[activeKey] === 'string' && res[activeKey].trim()) {
        return res[activeKey].trim();
      }
      // Fall back to any existing highlight layer key for this URL
      const allLocal = await chrome.storage.local.get(null);
      for (const k of Object.keys(allLocal || {})) {
        const m = k.match(/^exl_highlights_v\d+_(.+?)_(https?:\/\/.+)$/);
        if (m && m[2] === url && m[1]) {
          return m[1];
        }
      }
    } catch (_) {}
    return 'default';
  }

  function getHighlightStorageKey(url, layerId = 'default') {
    return `exl_highlights_v1_${layerId}_${url}`;
  }

  let currentLayerId = 'default';

  async function loadHighlightsForUrl(url) {
    if (!url) return [];
    try {
      currentLayerId = await resolveActiveLayerIdForUrl(url);
      const allLocal = await chrome.storage.local.get(null);
      const byId = new Map();
      const candidateKeys = [
        `exl_highlights_v1_${currentLayerId}_${url}`,
        `exl_highlights_v1_default_${url}`,
        `exl_highlights_v2_default_${url}`,
        `exl_highlights_${url}`
      ];
      // Also merge any custom layer keys matching this URL
      for (const key of Object.keys(allLocal || {})) {
        if ((key.startsWith('exl_highlights_v1_') || key.startsWith('exl_highlights_v2_')) && key.endsWith(`_${url}`)) {
          if (!candidateKeys.includes(key)) candidateKeys.push(key);
        }
      }

      for (const key of candidateKeys) {
        const raw = allLocal[key];
        const list = Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? Object.values(raw) : []);
        for (const h of list) {
          if (!h || !h.id) continue;
          const prev = byId.get(h.id);
          if (!prev || (h.updatedAt || h.timestamp || 0) >= (prev.updatedAt || prev.timestamp || 0)) {
            byId.set(h.id, { ...h, url: h.url || h.pageUrl || url });
          }
        }
      }
      return Array.from(byId.values()).sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
    } catch (_) {
      return [];
    }
  }

  async function persistHighlightsForUrl() {
    if (!currentSourceUrl) return;
    const layerId = currentLayerId || 'default';
    const layerHighlights = pageHighlights.filter((h) => !h.layerId || h.layerId === layerId || h.layerId === 'default');
    const storageKey = getHighlightStorageKey(currentSourceUrl, layerId);
    try {
      // Match modules/highlighter.js canonical keyed-object format { [id]: record }
      const existing = (await chrome.storage.local.get([storageKey]))[storageKey];
      const mapObj = {};
      if (existing && !Array.isArray(existing) && typeof existing === 'object') {
        Object.assign(mapObj, existing);
      }
      const activeIds = new Set(layerHighlights.map((h) => h.id));
      for (const k of Object.keys(mapObj)) {
        if (!activeIds.has(k)) delete mapObj[k];
      }
      for (const h of layerHighlights) {
        mapObj[h.id] = { ...h, layerId };
      }
      await chrome.storage.local.set({ [storageKey]: mapObj });
      if (typeof LocalDb !== 'undefined' && typeof LocalDb.bulkPutHighlights === 'function') {
        let domain = '';
        try { domain = new URL(currentSourceUrl).hostname.replace(/^www\./, ''); } catch (_) {}
        await LocalDb.bulkPutHighlights(pageHighlights.map((h) => ({
          ...h,
          pageUrl: h.pageUrl || h.url || currentSourceUrl,
          pageTitle: h.pageTitle || currentTitle || domain,
          domain: h.domain || domain,
          layerId: h.layerId || layerId,
          updatedAt: h.updatedAt || Date.now()
        })));
      }
    } catch (err) {
      console.warn('[Reader] Failed persisting highlights:', err);
    }
  }

  function applySpanVisuals(span, hl) {
    if (!span || !hl) return;
    const colorId = Number(hl.colorId || hl.color || 4);
    span.className = 'exl-hl-highlight';
    span.dataset.highlightId = hl.id;
    span.dataset.colorId = String(colorId);
    if (hl.note) {
      span.dataset.note = hl.note;
    } else {
      delete span.dataset.note;
    }
    if (hl.anchorStatus === 'changed') {
      span.classList.add('exl-hl-changed');
    }
    if (hl.intent === 'censor') {
      const mode = hl.censorMode === 'solid' ? 'solid' : (hl.censorMode === 'bg-match' ? 'bg-match' : 'blur');
      span.classList.add(`exl-hl-censor-${mode}`);
    }
  }

  function getRangeForHighlightId(hlId) {
    const spans = Array.from(el.article.querySelectorAll(`.exl-hl-highlight[data-highlight-id="${CSS.escape(hlId)}"]`));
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

  function unwrapHighlightSpans(hlId) {
    const spans = Array.from(el.article.querySelectorAll(`.exl-hl-highlight[data-highlight-id="${CSS.escape(hlId)}"]`));
    spans.forEach((span) => {
      const parent = span.parentNode;
      if (!parent) return;
      while (span.firstChild) {
        parent.insertBefore(span.firstChild, span);
      }
      parent.removeChild(span);
      parent.normalize();
    });
  }

  function restoreHighlightsInArticle() {
    if (!el.article || !window.PenaV2?.AnchorEngine) return;
    // Clear any prior highlight wrappers first
    const existing = Array.from(el.article.querySelectorAll('.exl-hl-highlight'));
    existing.forEach((span) => {
      const parent = span.parentNode;
      if (!parent) return;
      while (span.firstChild) parent.insertBefore(span.firstChild, span);
      parent.removeChild(span);
    });
    el.article.normalize();

    for (const hl of pageHighlights) {
      const resolved = window.PenaV2.AnchorEngine.resolveAnchor(hl, el.article);
      if (resolved && resolved.range) {
        window.PenaV2.AnchorEngine.wrapRangeSafely(
          resolved.range,
          () => {
            const span = document.createElement('span');
            applySpanVisuals(span, hl);
            return span;
          },
          hl.id
        );
      }
    }
    renderHighlightsSidebar();
  }

  function renderHighlightsSidebar() {
    if (!el.hlList || !el.hlCount) return;
    el.hlCount.textContent = String(pageHighlights.length);

    if (!pageHighlights.length) {
      el.hlList.innerHTML = '<div class="reader-muted">No highlights on this page yet. Select text in the article to highlight.</div>';
      return;
    }

    el.hlList.innerHTML = pageHighlights.map((hl) => {
      const colorKey = window.PenaV2?.normalizeColorIdToKey
        ? window.PenaV2.normalizeColorIdToKey(hl.colorId || hl.colorKey || 4)
        : 'amber';
      const borderHex = COLOR_HEX_BY_KEY[colorKey] || '#fbbf24';
      const meaning = hl.intent === 'censor'
        ? `Censor (${hl.censorMode || 'blur'})`
        : (window.PenaV2?.getColorMeaningLabel ? window.PenaV2.getColorMeaningLabel(colorKey, colorMeanings) : colorKey);
      const tagsHtml = Array.isArray(hl.tags) && hl.tags.length
        ? hl.tags.map((t) => `<span class="reader-tag-chip">#${escapeHtml(t)}</span>`).join('')
        : '';
      const statusHtml = hl.anchorStatus === 'changed'
        ? '<span class="reader-status-chip is-changed">Changed</span>'
        : (hl.anchorStatus === 'orphaned' ? '<span class="reader-status-chip is-orphaned">Not on live page</span>' : '');
      const quote = hl.originalText || hl.text || '';
      return `
        <div class="reader-hl-card" data-jump-hl="${escapeHtml(hl.id)}" style="border-left-color:${borderHex};">
          <p class="reader-hl-quote">“${escapeHtml(quote.slice(0, 220))}${quote.length > 220 ? '…' : ''}”</p>
          ${hl.note ? `<div class="reader-hl-note">${escapeHtml(hl.note)}</div>` : ''}
          <div class="reader-hl-meta">
            <span class="reader-muted">${escapeHtml(meaning)}</span>
            ${statusHtml}
            ${tagsHtml}
          </div>
        </div>
      `;
    }).join('');
  }

  function setupOverlay() {
    if (!window.PenaV2?.HighlighterOverlay) return;
    if (overlay) {
      overlay.destroy();
      overlay = null;
    }

    const engineAdapter = {
      getById(id) {
        const hl = pageHighlights.find((h) => h.id === id);
        if (!hl) return null;
        const colorKey = window.PenaV2?.normalizeColorIdToKey
          ? window.PenaV2.normalizeColorIdToKey(hl.colorId || hl.colorKey || 4)
          : 'amber';
        return {
          ...hl,
          colorKey,
          range: getRangeForHighlightId(id)
        };
      },
      async create({ range, text, colorKey, intent = 'highlight', censorMode = 'blur' }) {
        if (!range || range.collapsed) return null;
        const cleanText = String(text || range.toString() || '').trim();
        if (!cleanText) return null;

        const colorId = window.PenaV2?.colorKeyToPenaId ? window.PenaV2.colorKeyToPenaId(colorKey) : 4;
        const id = `hl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const anchor = window.PenaV2?.AnchorEngine
          ? window.PenaV2.AnchorEngine.captureAnchor(range, el.article)
          : null;
        let domain = '';
        try { domain = new URL(currentSourceUrl).hostname.replace(/^www\./, ''); } catch (_) {}

        const record = {
          id,
          text: cleanText,
          originalText: cleanText,
          colorId,
          colorKey: colorKey || 'amber',
          intent: intent === 'censor' ? 'censor' : 'highlight',
          censorMode: censorMode || 'blur',
          note: '',
          tags: [],
          layerId: 'default',
          url: currentSourceUrl,
          pageUrl: currentSourceUrl,
          pageTitle: currentTitle,
          domain,
          anchor,
          anchorStatus: 'live',
          createdAt: Date.now(),
          timestamp: Date.now(),
          updatedAt: Date.now(),
          sourceVersionId: currentVersion?.versionId || null
        };

        const spans = window.PenaV2.AnchorEngine.wrapRangeSafely(
          range,
          () => {
            const span = document.createElement('span');
            applySpanVisuals(span, record);
            return span;
          },
          id
        );
        if (!spans.length) return null;

        pageHighlights.push(record);
        await persistHighlightsForUrl();
        renderHighlightsSidebar();

        if (typeof window.PenaV2?.recordCapability === 'function') {
          window.PenaV2.recordCapability('first-highlight').catch(() => {});
        }
        return {
          ...record,
          range: getRangeForHighlightId(id) || range
        };
      },
      async update(id, patch) {
        const hl = pageHighlights.find((h) => h.id === id);
        if (!hl) return null;
        if (patch.colorKey) {
          hl.colorKey = patch.colorKey;
          hl.colorId = window.PenaV2?.colorKeyToPenaId ? window.PenaV2.colorKeyToPenaId(patch.colorKey) : hl.colorId;
        }
        if (patch.intent !== undefined) hl.intent = patch.intent;
        if (patch.censorMode !== undefined) hl.censorMode = patch.censorMode;
        if (patch.note !== undefined) hl.note = String(patch.note || '');
        if (patch.tags !== undefined) {
          hl.tags = window.PenaV2?.normalizeTags ? window.PenaV2.normalizeTags(patch.tags) : patch.tags;
        }
        hl.updatedAt = Date.now();

        const spans = Array.from(el.article.querySelectorAll(`.exl-hl-highlight[data-highlight-id="${CSS.escape(id)}"]`));
        spans.forEach((span) => applySpanVisuals(span, hl));

        await persistHighlightsForUrl();
        renderHighlightsSidebar();
        return {
          ...hl,
          colorKey: window.PenaV2?.normalizeColorIdToKey ? window.PenaV2.normalizeColorIdToKey(hl.colorId) : 'amber',
          range: getRangeForHighlightId(id)
        };
      },
      async delete(id) {
        unwrapHighlightSpans(id);
        pageHighlights = pageHighlights.filter((h) => h.id !== id);
        await persistHighlightsForUrl();
        try {
          if (typeof LocalDb !== 'undefined' && typeof LocalDb.deleteHighlight === 'function') {
            await LocalDb.deleteHighlight(id);
          }
        } catch (_) {}
        renderHighlightsSidebar();
      }
    };

    overlay = new window.PenaV2.HighlighterOverlay({
      engine: engineAdapter,
      articleEl: el.article,
      onToast: (msg) => showToast(msg)
    });
    overlay.setColorMeanings(colorMeanings);

    window.PenaV2.getPopupBarPrefs?.().then((prefs) => {
      if (overlay && prefs) {
        overlay.setMode(prefs.highlighterStyle || 'pill');
        overlay.setStampColor(prefs.highlighterStampColor || 'amber');
      }
    });
  }

  function renderDiffView() {
    if (!el.diffBody || !window.PenaV2?.PassageDiff) return;
    const fromId = el.diffFrom.value;
    const toId = el.diffTo.value;
    const vFrom = allVersionsForUrl.find((v) => v.versionId === fromId);
    const vTo = toId === '__live__' ? liveExtraction : allVersionsForUrl.find((v) => v.versionId === toId);

    if (!vFrom || !vTo) {
      el.diffBody.innerHTML = '<div class="reader-muted">Select two versions to compare.</div>';
      return;
    }

    const blockDiffs = window.PenaV2.PassageDiff.diffBlocks(vFrom.blocks || [], vTo.blocks || []);
    const changedBlocks = blockDiffs.filter((b) => b.status !== 'equal');
    let added = 0;
    let removed = 0;
    changedBlocks.forEach((b) => {
      added += b.diff?.addedWords || 0;
      removed += b.diff?.removedWords || 0;
    });

    if (el.diffStats) {
      el.diffStats.textContent = changedBlocks.length
        ? `+${added} words, -${removed} words across ${changedBlocks.length} paragraph(s)`
        : 'Identical content across selected versions';
    }

    if (!changedBlocks.length) {
      el.diffBody.innerHTML = '<div class="reader-muted">No text differences detected between these two versions.</div>';
      return;
    }

    el.diffBody.innerHTML = changedBlocks.map((b) => {
      const cls = b.status === 'added' ? 'is-added' : (b.status === 'removed' ? 'is-removed' : 'is-changed');
      const html = window.PenaV2.PassageDiff.renderDiffHtml(b.diff?.tokens || []);
      return `<div class="reader-diff-block ${cls}">${html}</div>`;
    }).join('');
  }

  function populateVersionControls() {
    const versions = [...allVersionsForUrl].sort((a, b) => (b.capturedAt || 0) - (a.capturedAt || 0));
    const hasVersions = versions.length > 0;
    el.versionWrap.classList.toggle('hidden', !hasVersions);

    if (hasVersions) {
      el.versionSelect.innerHTML = versions.map((v, idx) => {
        const vNum = versions.length - idx;
        const dt = new Date(v.capturedAt || Date.now()).toLocaleDateString();
        const selected = currentVersion && v.versionId === currentVersion.versionId ? ' selected' : '';
        return `<option value="${escapeHtml(v.versionId)}"${selected}>v${vNum} · ${escapeHtml(dt)}</option>`;
      }).join('');
    }

    const canCompare = versions.length >= 2 || (versions.length >= 1 && Boolean(liveExtraction));
    el.compareBtn.classList.toggle('hidden', !canCompare);

    if (canCompare) {
      const options = versions.map((v, idx) => {
        const vNum = versions.length - idx;
        return `<option value="${escapeHtml(v.versionId)}">v${vNum} (${new Date(v.capturedAt || Date.now()).toLocaleDateString()})</option>`;
      });
      if (liveExtraction) {
        options.unshift('<option value="__live__">Live Page (Current)</option>');
      }
      el.diffFrom.innerHTML = options.join('');
      el.diffTo.innerHTML = options.join('');
      // Default: compare oldest/previous -> newest/live
      if (liveExtraction && versions.length >= 1) {
        el.diffFrom.value = versions[0].versionId;
        el.diffTo.value = '__live__';
      } else if (versions.length >= 2) {
        el.diffFrom.value = versions[1].versionId;
        el.diffTo.value = versions[0].versionId;
      }
    }
  }

  async function renderArticleView({ mode, sourceUrl, title, byline, siteName, wordCount, capturedAt, contentHash, sanitizedHtml, versionRecord }) {
    currentMode = mode;
    currentSourceUrl = sourceUrl || '';
    currentTitle = title || sourceUrl || 'Saved Article';
    currentVersion = versionRecord || null;

    el.libraryView.classList.add('hidden');
    el.workspace.classList.remove('hidden');
    el.diffPanel.classList.add('hidden');
    el.exportMdBtn.classList.remove('hidden');
    el.exportHtmlBtn.classList.remove('hidden');
    el.saveSnapshotBtn.classList.toggle('hidden', mode !== 'live');

    el.modeBadge.textContent = mode === 'live' ? 'Live Clean View' : 'Saved Offline Copy';
    document.title = `${currentTitle} — Pena Reader`;

    const safeHref = safeUrlForHref(currentSourceUrl);
    el.sourceLink.textContent = currentSourceUrl || 'Local Snapshot';
    if (safeHref) {
      el.sourceLink.href = safeHref;
      el.sourceLink.removeAttribute('aria-disabled');
    } else {
      el.sourceLink.removeAttribute('href');
      el.sourceLink.setAttribute('aria-disabled', 'true');
    }

    el.capturedAt.textContent = capturedAt
      ? `${mode === 'live' ? 'Extracted' : 'Captured'} ${new Date(capturedAt).toLocaleString()}`
      : '';
    el.contentHash.textContent = contentHash ? String(contentHash).slice(0, 16) : 'unhashed';

    el.title.textContent = currentTitle;
    const metaParts = [];
    if (siteName) metaParts.push(siteName);
    if (byline) metaParts.push(`By ${byline}`);
    if (wordCount) metaParts.push(`${wordCount} words · ~${Math.max(1, Math.round(wordCount / 220))} min read`);
    el.metaSub.textContent = metaParts.join(' · ');

    el.article.innerHTML = sanitizeArticleHtml(sanitizedHtml || '<p>No readable article content available.</p>');

    // Load page summary note
    if (typeof Storage !== 'undefined' && Storage.getPageSummaryNote && currentSourceUrl) {
      const summary = await Storage.getPageSummaryNote(currentSourceUrl);
      el.summaryInput.value = summary?.content || '';
      el.summaryStatus.textContent = summary ? 'Saved' : '';
    } else {
      el.summaryInput.value = '';
      el.summaryStatus.textContent = '';
    }

    populateVersionControls();
    pageHighlights = await loadHighlightsForUrl(currentSourceUrl);
    restoreHighlightsInArticle();
    setupOverlay();

    if (typeof window.PenaV2?.recordCapability === 'function') {
      window.PenaV2.recordCapability('offline-reader').catch(() => {});
    }
  }

  function renderLibraryCards(filterQuery = '') {
    const q = String(filterQuery || '').trim().toLowerCase();
    // Deduplicate by pageUrl keeping newest version + version count
    const byUrl = new Map();
    for (const v of allLibraryVersions) {
      if (!v || !v.pageUrl) continue;
      const prev = byUrl.get(v.pageUrl);
      if (!prev) {
        byUrl.set(v.pageUrl, { latest: v, count: 1 });
      } else {
        prev.count += 1;
        if ((v.capturedAt || 0) > (prev.latest.capturedAt || 0)) {
          prev.latest = v;
        }
      }
    }

    const entries = Array.from(byUrl.values())
      .filter(({ latest }) => {
        if (!q) return true;
        return `${latest.title || ''} ${latest.domain || ''} ${latest.pageUrl || ''}`.toLowerCase().includes(q);
      })
      .sort((a, b) => (b.latest.capturedAt || 0) - (a.latest.capturedAt || 0));

    if (!entries.length) {
      el.libraryList.innerHTML = `
        <div class="reader-empty-state">
          <strong>${q ? 'No saved copies match your search.' : 'No saved offline copies yet.'}</strong>
          <p class="reader-muted" style="margin-top:8px;">Highlight text on any article to auto-save a local offline copy, or click "Reader View" from the Pena popup or floating menu.</p>
        </div>
      `;
      return;
    }

    el.libraryList.innerHTML = entries.map(({ latest, count }) => {
      const dt = new Date(latest.capturedAt || Date.now()).toLocaleDateString();
      const href = `reader.html?versionId=${encodeURIComponent(latest.versionId)}`;
      return `
        <a class="reader-lib-card" href="${href}">
          <h3 class="reader-lib-card-title">${escapeHtml(latest.title || latest.domain || latest.pageUrl)}</h3>
          <div class="reader-lib-card-meta">
            <span>${escapeHtml(latest.domain || '')}</span>
            <span>${dt}</span>
            <span>${latest.wordCount || 0} words</span>
            <span>${count} version${count === 1 ? '' : 's'}</span>
          </div>
        </a>
      `;
    }).join('');
  }

  async function showLibraryView() {
    currentMode = 'library';
    el.workspace.classList.add('hidden');
    el.libraryView.classList.remove('hidden');
    el.saveSnapshotBtn.classList.add('hidden');
    el.exportMdBtn.classList.add('hidden');
    el.exportHtmlBtn.classList.add('hidden');
    el.sensitiveBanner.classList.add('hidden');
    el.modeBadge.textContent = 'Saved Copies';
    document.title = 'Saved Copies — Pena Reader';

    try {
      allLibraryVersions = await LocalDb.getAllPageVersions();
    } catch (_) {
      allLibraryVersions = [];
    }
    renderLibraryCards(el.librarySearch?.value || '');
  }

  async function saveLiveSnapshot(force = false) {
    if (!liveExtraction) return;
    if (liveExtraction.guard?.sensitive && !force) {
      el.sensitiveReason.textContent = liveExtraction.guard.reason
        ? `Reason: ${liveExtraction.guard.reason}. Confirm if you want to store a local copy on this device.`
        : 'This page looks sensitive (login, banking, webmail, or checkout). Confirm if you want to save a local copy.';
      el.sensitiveBanner.classList.remove('hidden');
      return;
    }

    el.sensitiveBanner.classList.add('hidden');
    try {
      const resp = await chrome.runtime.sendMessage({
        type: 'SAVE_PAGE_VERSION',
        snapshot: {
          pageUrl: liveExtraction.pageUrl,
          canonicalUrl: liveExtraction.canonicalUrl || liveExtraction.pageUrl,
          domain: liveExtraction.domain,
          title: liveExtraction.title,
          byline: liveExtraction.byline,
          publishedTime: liveExtraction.publishedTime,
          siteName: liveExtraction.siteName,
          lang: liveExtraction.lang,
          wordCount: liveExtraction.wordCount,
          contentHash: liveExtraction.contentHash,
          plainText: liveExtraction.plainText,
          sanitizedHtml: liveExtraction.sanitizedHtml,
          blocks: liveExtraction.blocks,
          capturedAt: Date.now()
        },
        explicitMode: 'keep_both'
      });

      if (resp && resp.success && resp.versionId) {
        allVersionsForUrl = await LocalDb.getPageVersionsByUrl(liveExtraction.pageUrl);
        currentVersion = allVersionsForUrl.find((v) => v.versionId === resp.versionId) || allVersionsForUrl[0] || null;
        populateVersionControls();
        el.modeBadge.textContent = 'Saved Offline Copy';
        showToast(resp.deduplicated ? 'Identical snapshot already saved locally' : 'Snapshot saved to local archive');
      } else {
        showToast(resp?.error || 'Could not save snapshot');
      }
    } catch (err) {
      showToast(`Snapshot failed: ${err?.message || 'unknown error'}`);
    }
  }

  function bindEvents() {
    document.querySelectorAll('[data-reader-theme-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        updateReaderPrefs({ theme: btn.getAttribute('data-reader-theme-btn') });
      });
    });

    document.querySelectorAll('[data-reader-width-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        updateReaderPrefs({ width: btn.getAttribute('data-reader-width-btn') });
      });
    });

    el.fontDec?.addEventListener('click', () => {
      updateReaderPrefs({ fontSize: Math.max(14, readerPrefs.fontSize - 1) });
    });

    el.fontInc?.addEventListener('click', () => {
      updateReaderPrefs({ fontSize: Math.min(24, readerPrefs.fontSize + 1) });
    });

    el.lhToggle?.addEventListener('click', () => {
      const curIdx = LINE_HEIGHT_STEPS.findIndex((v) => Math.abs(v - readerPrefs.lineHeight) < 0.05);
      const next = LINE_HEIGHT_STEPS[(curIdx + 1) % LINE_HEIGHT_STEPS.length];
      updateReaderPrefs({ lineHeight: next });
    });

    el.libraryBtn?.addEventListener('click', () => {
      if (overlay) overlay.hide(true);
      showLibraryView();
    });

    el.librarySearch?.addEventListener('input', (e) => {
      renderLibraryCards(e.target.value);
    });

    el.saveSnapshotBtn?.addEventListener('click', () => saveLiveSnapshot(false));
    el.confirmSensitiveSave?.addEventListener('click', () => saveLiveSnapshot(true));
    el.dismissSensitiveSave?.addEventListener('click', () => el.sensitiveBanner.classList.add('hidden'));

    el.versionSelect?.addEventListener('change', async () => {
      const target = allVersionsForUrl.find((v) => v.versionId === el.versionSelect.value);
      if (target) {
        await renderArticleView({
          mode: 'archive',
          sourceUrl: target.pageUrl,
          title: target.title,
          byline: target.byline,
          siteName: target.siteName,
          wordCount: target.wordCount,
          capturedAt: target.capturedAt,
          contentHash: target.contentHash,
          sanitizedHtml: target.sanitizedHtml,
          versionRecord: target
        });
      }
    });

    el.compareBtn?.addEventListener('click', () => {
      const isHidden = el.diffPanel.classList.contains('hidden');
      el.diffPanel.classList.toggle('hidden', !isHidden);
      if (isHidden) renderDiffView();
    });

    el.diffFrom?.addEventListener('change', renderDiffView);
    el.diffTo?.addEventListener('change', renderDiffView);
    el.diffClose?.addEventListener('click', () => el.diffPanel.classList.add('hidden'));

    el.summaryInput?.addEventListener('input', () => {
      if (!currentSourceUrl) return;
      el.summaryStatus.textContent = 'Saving…';
      clearTimeout(summarySaveTimer);
      summarySaveTimer = setTimeout(async () => {
        if (typeof Storage !== 'undefined' && Storage.savePageSummaryNote) {
          await Storage.savePageSummaryNote(currentSourceUrl, el.summaryInput.value);
          el.summaryStatus.textContent = el.summaryInput.value.trim() ? 'Saved' : '';
        }
      }, 450);
    });

    el.exportMdBtn?.addEventListener('click', async () => {
      if (!currentSourceUrl || typeof ExportImport === 'undefined') return;
      await ExportImport.exportPageMarkdown(currentSourceUrl, {
        title: currentTitle,
        highlights: pageHighlights,
        summaryNote: el.summaryInput.value,
        colorMeanings
      });
      showToast('Exported Page Markdown (.md)');
    });

    el.exportHtmlBtn?.addEventListener('click', async () => {
      if (!currentSourceUrl || typeof ExportImport === 'undefined') return;
      const versionRecord = currentVersion || (liveExtraction ? {
        pageUrl: currentSourceUrl,
        title: currentTitle,
        capturedAt: Date.now(),
        contentHash: liveExtraction.contentHash,
        sanitizedHtml: liveExtraction.sanitizedHtml
      } : null);
      await ExportImport.exportArchivalHTML({
        url: currentSourceUrl,
        title: currentTitle,
        versionRecord,
        highlights: pageHighlights,
        summaryNote: el.summaryInput.value
      });
      showToast('Exported Self-Contained Archival HTML');
    });

    // Selection & highlight interaction inside #reader-article
    el.article?.addEventListener('mouseup', (e) => {
      if (!overlay) return;
      const clickedSpan = e.target.closest?.('.exl-hl-highlight');
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && window.PenaV2?.isSelectionAllowed?.(sel, el.article)) {
        const range = sel.getRangeAt(0);
        overlay.open({
          range,
          text: sel.toString(),
          recordId: null,
          pointer: { x: e.clientX, y: e.clientY }
        });
        return;
      }
      if (clickedSpan && clickedSpan.dataset.highlightId) {
        const hlId = clickedSpan.dataset.highlightId;
        const range = getRangeForHighlightId(hlId);
        const rec = pageHighlights.find((h) => h.id === hlId);
        if (range && rec) {
          overlay.open({
            range,
            text: rec.originalText || rec.text || clickedSpan.textContent,
            recordId: hlId,
            pointer: { x: e.clientX, y: e.clientY }
          });
        }
      }
    });

    document.addEventListener('mousedown', (e) => {
      if (!overlay || !overlay.isOpen) return;
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
      if (overlay.host && path.includes(overlay.host)) return;
      if (e.target.closest?.('#pena-highlighter-overlay-host')) return;
      if (e.target.closest?.('.exl-hl-highlight')) return;
      overlay.hide(false);
    });

    el.hlList?.addEventListener('click', (e) => {
      const card = e.target.closest('[data-jump-hl]');
      if (!card) return;
      const hlId = card.getAttribute('data-jump-hl');
      const span = el.article.querySelector(`.exl-hl-highlight[data-highlight-id="${CSS.escape(hlId)}"]`);
      if (span) {
        span.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const range = getRangeForHighlightId(hlId);
        const rec = pageHighlights.find((h) => h.id === hlId);
        if (overlay && range && rec) {
          overlay.open({ range, text: rec.originalText || rec.text, recordId: hlId });
        }
      } else {
        showToast('Highlight text is not present in this snapshot version');
      }
    });
  }

  async function init() {
    if (window.PenaV2?.ensureRewardStyles) {
      window.PenaV2.ensureRewardStyles(document);
    }
    if (window.PenaV2?.getReaderPrefs) {
      applyReaderPrefs(await window.PenaV2.getReaderPrefs());
    } else {
      applyReaderPrefs(readerPrefs);
    }
    if (window.PenaV2?.getColorMeanings) {
      colorMeanings = await window.PenaV2.getColorMeanings();
    }

    bindEvents();

    const params = new URLSearchParams(window.location.search);
    const versionId = params.get('versionId');
    const urlParam = params.get('url');
    const tabIdParam = params.get('tabId');

    // 1. Direct saved versionId (works 100% offline)
    if (versionId) {
      try {
        const version = await LocalDb.getPageVersion(versionId);
        if (version) {
          allVersionsForUrl = await LocalDb.getPageVersionsByUrl(version.pageUrl);
          await renderArticleView({
            mode: 'archive',
            sourceUrl: version.pageUrl,
            title: version.title,
            byline: version.byline,
            siteName: version.siteName,
            wordCount: version.wordCount,
            capturedAt: version.capturedAt,
            contentHash: version.contentHash,
            sanitizedHtml: version.sanitizedHtml,
            versionRecord: version
          });
          return;
        }
      } catch (err) {
        console.warn('[Reader] Failed loading versionId:', err);
      }
    }

    // 2. Live tab extraction (falls back to archived version if tab unreachable)
    if (tabIdParam && Number.isFinite(Number(tabIdParam))) {
      try {
        const extracted = await chrome.tabs.sendMessage(Number(tabIdParam), { action: 'extractLiveArticle' });
        const snap = extracted?.snapshot || extracted?.article;
        if (extracted && extracted.success && snap) {
          liveExtraction = {
            ...snap,
            guard: extracted.guard || { sensitive: false }
          };
          allVersionsForUrl = await LocalDb.getPageVersionsByUrl(liveExtraction.pageUrl).catch(() => []);
          await renderArticleView({
            mode: 'live',
            sourceUrl: liveExtraction.pageUrl,
            title: liveExtraction.title,
            byline: liveExtraction.byline,
            siteName: liveExtraction.siteName,
            wordCount: liveExtraction.wordCount,
            capturedAt: Date.now(),
            contentHash: liveExtraction.contentHash,
            sanitizedHtml: liveExtraction.sanitizedHtml,
            versionRecord: allVersionsForUrl[0] || null
          });
          return;
        }
      } catch (err) {
        console.warn('[Reader] Live tab extraction unavailable, trying offline archive:', err?.message);
      }
    }

    // 3. URL lookup in local offline archive
    if (urlParam) {
      try {
        allVersionsForUrl = await LocalDb.getPageVersionsByUrl(urlParam);
        allVersionsForUrl.sort((a, b) => (b.capturedAt || 0) - (a.capturedAt || 0));
        if (allVersionsForUrl.length > 0) {
          const latest = allVersionsForUrl[0];
          await renderArticleView({
            mode: 'archive',
            sourceUrl: latest.pageUrl,
            title: latest.title,
            byline: latest.byline,
            siteName: latest.siteName,
            wordCount: latest.wordCount,
            capturedAt: latest.capturedAt,
            contentHash: latest.contentHash,
            sanitizedHtml: latest.sanitizedHtml,
            versionRecord: latest
          });
          return;
        }
      } catch (err) {
        console.warn('[Reader] Failed loading archive by URL:', err);
      }
    }

    // 4. Default / fallback: Saved Copies library
    await showLibraryView();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
