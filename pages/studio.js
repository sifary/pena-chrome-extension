/**
 * Pena Unified Onboarding & Style Studio Controller
 * Shared by updated.html (data-page-mode="updated") and playground.html (data-page-mode="playground")
 */
(() => {
  'use strict';

  const LIVE_WALKTHROUGH_URL = 'https://sifary.github.io/pena-chrome-extension/walkthrough.html';
  const PenaV2 = window.PenaV2 || {};
  const COLORS = PenaV2.V2_COLORS || [];
  const COLOR_MAP = PenaV2.V2_COLOR_MAP || {};
  const MODE_NAMES = PenaV2.V2_MODE_NAMES || {
    pill: 'Morphing Pill',
    radial: 'Radial Wheel',
    rail: 'Margin Rail',
    stamp: 'Quick-Stamp'
  };
  const FAB_STYLE_NAMES = PenaV2.FLOATING_STYLE_NAMES || {
    'morph-card': 'Morphing Card',
    'speed-dial': 'Speed Dial Stack',
    'radial-arc': 'Radial Quarter-Arc',
    'expanding-pill': 'Expanding Pill'
  };

  const DEMO_PHRASES = [
    'effortless as gliding a real marker across warm paper',
    'API_KEY_DEMO_9482',
    'recolor it, attach a quick note, copy the highlighted text, or remove it in one tap'
  ];

  function findTextRange(rootEl, searchText) {
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null);
    const segs = [];
    let full = '';
    let node;
    while ((node = walker.nextNode())) {
      const len = node.nodeValue.length;
      if (len > 0) {
        segs.push({ node, start: full.length, end: full.length + len });
        full += node.nodeValue;
      }
    }
    const idx = full.indexOf(searchText);
    if (idx === -1) return null;
    const endIdx = idx + searchText.length;

    let sNode = null;
    let sOff = 0;
    let eNode = null;
    let eOff = 0;
    for (const seg of segs) {
      if (!sNode && idx >= seg.start && idx < seg.end) {
        sNode = seg.node;
        sOff = idx - seg.start;
      }
      if (endIdx > seg.start && endIdx <= seg.end) {
        eNode = seg.node;
        eOff = endIdx - seg.start;
        break;
      }
    }
    if (!sNode || !eNode) return null;
    const range = document.createRange();
    range.setStart(sNode, sOff);
    range.setEnd(eNode, eOff);
    return range;
  }

  function resolveEffectiveBgColor(el) {
    let cur = el;
    while (cur && cur.nodeType === Node.ELEMENT_NODE) {
      const bg = getComputedStyle(cur).backgroundColor;
      if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
        return bg;
      }
      cur = cur.parentElement;
    }
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'rgb(20, 20, 25)' : 'rgb(255, 255, 255)';
  }

  class StudioHighlightEngine {
    constructor(onChange, articleEl) {
      this.supportsNative =
        typeof CSS !== 'undefined' &&
        'highlights' in CSS &&
        typeof window.Highlight !== 'undefined';
      this.records = [];
      this.onChange = onChange;
      this.articleEl = articleEl;
      this.fallbackContainer = null;
    }

    attachFallbackLayer(el) {
      this.fallbackContainer = el;
      if (!this.supportsNative) this.renderFallbackRects();
    }

    _unwrapCensor(rec) {
      if (!rec || !Array.isArray(rec.censorSpans) || rec.censorSpans.length === 0) return;
      const parents = new Set();
      let firstTextNode = null;
      let lastTextNode = null;

      for (const span of rec.censorSpans) {
        if (!span.isConnected || !span.parentNode) continue;
        const parent = span.parentNode;
        parents.add(parent);
        while (span.firstChild) {
          const moved = span.firstChild;
          if (!firstTextNode && moved.nodeType === Node.TEXT_NODE) firstTextNode = moved;
          if (moved.nodeType === Node.TEXT_NODE) lastTextNode = moved;
          parent.insertBefore(moved, span);
        }
        span.remove();
      }
      rec.censorSpans = [];

      if (firstTextNode && lastTextNode && firstTextNode.isConnected && lastTextNode.isConnected) {
        try {
          const rebuilt = document.createRange();
          rebuilt.setStart(firstTextNode, 0);
          rebuilt.setEnd(lastTextNode, lastTextNode.nodeValue.length);
          rec.range = rebuilt;
        } catch (_) {}
      } else if (rec.text && this.articleEl) {
        const refound = findTextRange(this.articleEl, rec.text);
        if (refound) rec.range = refound;
      }
    }

    _applyCensorSpans(rec) {
      this._unwrapCensor(rec);
      const range = rec.range;
      if (!range || !this.articleEl) return;

      const root = range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
        ? range.commonAncestorContainer
        : range.commonAncestorContainer.parentElement;
      if (!root) return;

      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
      const textNodes = [];
      let n;
      while ((n = walker.nextNode())) {
        if (!n.nodeValue || n.nodeValue.length === 0) continue;
        try {
          if (range.intersectsNode(n)) textNodes.push(n);
        } catch (_) {}
      }

      const startContainer = range.startContainer;
      const startOffset = range.startOffset;
      const endContainer = range.endContainer;
      const endOffset = range.endOffset;
      const spans = [];

      for (const node of textNodes) {
        let target = node;
        let s = target === startContainer ? startOffset : 0;
        let e = target === endContainer ? endOffset : target.nodeValue.length;
        if (s >= e) continue;

        if (e < target.nodeValue.length) {
          target.splitText(e);
        }
        if (s > 0) {
          target = target.splitText(s);
        }
        if (!target.nodeValue) continue;

        const span = document.createElement('span');
        span.className = 'studio-censor';
        span.dataset.studioCensorId = rec.id;
        span.dataset.censorMode = rec.censorMode || 'blur';
        if (rec.censorMode === 'bg-match') {
          const bg = resolveEffectiveBgColor(target.parentElement || this.articleEl);
          span.style.backgroundColor = bg;
          span.style.color = bg;
        }
        target.parentNode.insertBefore(span, target);
        span.appendChild(target);
        spans.push(span);
      }

      rec.censorSpans = spans;
      if (spans.length > 0) {
        try {
          const r = document.createRange();
          r.setStartBefore(spans[0]);
          r.setEndAfter(spans[spans.length - 1]);
          rec.range = r;
        } catch (_) {}
      }
    }

    _syncRecordVisual(rec) {
      if (rec.intent === 'censor') {
        if (rec.censorSpans && rec.censorSpans.length > 0) {
          for (const span of rec.censorSpans) {
            span.dataset.censorMode = rec.censorMode || 'blur';
            if (rec.censorMode === 'bg-match') {
              const bg = resolveEffectiveBgColor(span.parentElement || this.articleEl);
              span.style.backgroundColor = bg;
              span.style.color = bg;
            } else {
              span.style.backgroundColor = '';
              span.style.color = '';
            }
          }
        } else {
          this._applyCensorSpans(rec);
        }
      } else {
        this._unwrapCensor(rec);
      }
    }

    refreshCensorBgMatch() {
      for (const rec of this.records) {
        if (rec.intent === 'censor' && rec.censorMode === 'bg-match') {
          this._syncRecordVisual(rec);
        }
      }
    }

    create({ range, text, colorKey, note = '', intent = 'highlight', censorMode = 'blur', isSeed = false }) {
      const normalizedIntent = intent === 'censor' ? 'censor' : 'highlight';
      const normalizedCensorMode = censorMode === 'solid' ? 'solid' : (censorMode === 'bg-match' ? 'bg-match' : 'blur');
      const rec = {
        id: 'hl_' + Math.random().toString(36).slice(2, 9),
        range: range.cloneRange(),
        text: String(text || '').trim(),
        colorKey: colorKey || 'amber',
        note: String(note || '').trim(),
        intent: normalizedIntent,
        censorMode: normalizedCensorMode,
        censorSpans: [],
        isSeed
      };
      this.records.push(rec);
      this._syncRecordVisual(rec);
      this.sync();
      return rec;
    }

    update(id, patch) {
      const rec = this.records.find((r) => r.id === id);
      if (!rec) return null;
      if (patch.colorKey !== undefined) rec.colorKey = patch.colorKey;
      if (patch.note !== undefined) rec.note = String(patch.note || '').trim();
      if (patch.intent !== undefined) rec.intent = patch.intent === 'censor' ? 'censor' : 'highlight';
      if (patch.censorMode !== undefined) {
        rec.censorMode = patch.censorMode === 'solid' ? 'solid' : (patch.censorMode === 'bg-match' ? 'bg-match' : 'blur');
      }
      this._syncRecordVisual(rec);
      this.sync();
      return rec;
    }

    delete(id) {
      const idx = this.records.findIndex((r) => r.id === id);
      if (idx === -1) return false;
      const [rec] = this.records.splice(idx, 1);
      this._unwrapCensor(rec);
      this.sync();
      return true;
    }

    clearAll() {
      for (const rec of this.records) {
        this._unwrapCensor(rec);
      }
      this.records = [];
      this.sync();
    }

    getById(id) {
      return this.records.find((r) => r.id === id) || null;
    }

    sync() {
      if (this.supportsNative) {
        try {
          for (const c of COLORS) {
            const ranges = this.records
              .filter((r) => r.intent !== 'censor' && r.colorKey === c.key)
              .map((r) => r.range);
            const key = `ext-hl-${c.key}`;
            if (ranges.length) {
              const hl = new Highlight(...ranges);
              hl.priority = 1;
              CSS.highlights.set(key, hl);
            } else {
              CSS.highlights.delete(key);
            }
          }
          const notedRanges = this.records
            .filter((r) => r.intent !== 'censor' && r.note)
            .map((r) => r.range);
          if (notedRanges.length) {
            const noted = new Highlight(...notedRanges);
            noted.priority = 2;
            CSS.highlights.set('ext-hl-noted', noted);
          } else {
            CSS.highlights.delete('ext-hl-noted');
          }
        } catch (_) {}
      } else {
        this.renderFallbackRects();
      }
      if (this.onChange) this.onChange(this.records);
    }

    renderFallbackRects() {
      if (this.supportsNative || !this.fallbackContainer || !PenaV2.getMeaningfulRects) return;
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      const frag = document.createDocumentFragment();
      for (const rec of this.records) {
        if (rec.intent === 'censor') continue;
        const c = COLOR_MAP[rec.colorKey] || COLORS[0];
        for (const rect of PenaV2.getMeaningfulRects(rec.range)) {
          const div = document.createElement('div');
          div.className = 'fallback-hl-rect' + (rec.note ? ' has-note' : '');
          div.style.transform = `translate3d(${rect.left}px, ${rect.top}px, 0)`;
          div.style.width = `${rect.width}px`;
          div.style.height = `${rect.height}px`;
          div.style.background = isDark ? c.fallbackDark : c.fallbackLight;
          frag.appendChild(div);
        }
      }
      this.fallbackContainer.replaceChildren(frag);
    }

    hitTest(x, y) {
      if (!PenaV2.getMeaningfulRects) return null;
      const pad = 2.5;
      for (let i = this.records.length - 1; i >= 0; i--) {
        const rec = this.records[i];
        if (rec.intent === 'censor' && rec.censorSpans?.length) {
          for (const sp of rec.censorSpans) {
            const r = sp.getBoundingClientRect();
            if (x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad) {
              return rec;
            }
          }
        }
        for (const r of PenaV2.getMeaningfulRects(rec.range)) {
          if (x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad) {
            return rec;
          }
        }
      }
      return null;
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const pageToast = document.getElementById('page-toast');
    const btnTheme = document.getElementById('btn-theme');
    const themeLabel = document.getElementById('theme-label');
    const btnOpenWalkthrough = document.getElementById('btn-open-walkthrough-studio');
    const studioTabs = document.getElementById('studio-tabs');
    const tabPanels = document.querySelectorAll('.studio-tab-panel');

    const step1 = document.getElementById('step-1');
    const step2 = document.getElementById('step-2');
    const step3 = document.getElementById('step-3');

    const urlParams = new URLSearchParams(window.location.search);
    const installReason = urlParams.get('reason');
    if (installReason === 'install') {
      const badgeSpan = document.querySelector('.hero-badge span:last-child');
      const heroTitle = document.querySelector('.hero-title');
      const heroSub = document.querySelector('.hero-subtitle');
      if (badgeSpan) badgeSpan.textContent = 'Welcome to Pena · 10-Second Setup';
      if (heroTitle) heroTitle.innerHTML = 'Welcome to <span class="hero-title-accent">Pena</span> — Personalize Your Workspace';
      if (heroSub) heroSub.textContent = 'Pick your selection popup bar & corner menu style below. Everything runs 100% locally in your browser.';
    }

    // Version badge
    try {
      const manifest = chrome?.runtime?.getManifest?.();
      const verEl = document.getElementById('studio-version');
      if (verEl && manifest?.version) verEl.textContent = `v${manifest.version}`;
    } catch (_) {}

    let toastTimer = null;
    function showToast(msg) {
      if (!pageToast) return;
      pageToast.textContent = msg;
      pageToast.classList.add('is-visible');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => pageToast.classList.remove('is-visible'), 2300);
    }

    function markStepDone(stepEl) {
      if (!stepEl || stepEl.classList.contains('is-done')) return;
      stepEl.classList.add('is-done');
      const circle = stepEl.querySelector('.step-circle');
      if (circle) circle.textContent = '✓';
    }

    if (btnOpenWalkthrough) {
      btnOpenWalkthrough.addEventListener('click', () => {
        if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
          chrome.tabs.create({ url: LIVE_WALKTHROUGH_URL }).catch(() => {
            window.open(LIVE_WALKTHROUGH_URL, '_blank', 'noopener');
          });
        } else {
          window.open(LIVE_WALKTHROUGH_URL, '_blank', 'noopener');
        }
      });
    }

    // Theme toggle
    if (btnTheme) {
      btnTheme.addEventListener('click', () => {
        const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        if (themeLabel) themeLabel.textContent = next === 'dark' ? 'Light Theme' : 'Dark Theme';
        engine.refreshCensorBgMatch();
        if (!engine.supportsNative) engine.renderFallbackRects();
      });
    }

    // 3-Tab navigation
    function activateTab(tabId) {
      studioTabs?.querySelectorAll('.studio-tab-btn').forEach((btn) => {
        const active = btn.dataset.tab === tabId;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });
      tabPanels.forEach((panel) => {
        panel.classList.toggle('is-active', panel.dataset.tabPanel === tabId);
      });
      if (tabId !== 'popup-bar') {
        overlay?.hide(true);
      }
    }

    studioTabs?.addEventListener('click', (e) => {
      const btn = e.target.closest('.studio-tab-btn');
      if (!btn) return;
      activateTab(btn.dataset.tab);
    });

    const requestedTab = urlParams.get('tab');
    if (requestedTab === 'floating' || requestedTab === 'floating-button') {
      activateTab('floating-button');
    } else if (requestedTab === 'guide' || requestedTab === 'quick-guide') {
      activateTab('quick-guide');
    }

    // =========================================================================
    // TAB 1: POPUP BAR STYLE
    // =========================================================================
    const tryArticle = document.getElementById('try-article');
    const stickyStage = document.getElementById('studio-sticky-stage');
    const styleCardsEl = document.getElementById('popup-style-cards');
    const sandboxModeLabel = document.getElementById('sandbox-mode-label');
    const stampPickerBox = document.getElementById('stamp-picker-inline');
    const stampDotsWrap = document.getElementById('stamp-dots-wrap');
    const activeHlCounter = document.getElementById('active-hl-counter');
    const btnToggleCensorLock = document.getElementById('btn-toggle-censor-lock');
    const btnAutoDemo = document.getElementById('btn-auto-demo');
    const btnResetHl = document.getElementById('btn-reset-highlights');
    const btnSavePopup = document.getElementById('btn-save-popup');

    let selectedMode = 'pill';
    let selectedStampColor = 'amber';
    let demoIndex = 0;

    const engine = new StudioHighlightEngine((records) => {
      if (activeHlCounter) {
        const hlCount = records.filter((r) => r.intent !== 'censor').length;
        const cenCount = records.filter((r) => r.intent === 'censor').length;
        const parts = [`${hlCount} ${hlCount === 1 ? 'highlight' : 'highlights'}`];
        if (cenCount > 0) parts.push(`${cenCount} censored`);
        activeHlCounter.textContent = parts.join(' · ');
      }
    }, tryArticle);

    function spawnSandboxStickyPreview({ text, note, colorKey }) {
      if (!stickyStage) return;
      const STICKY_BG = {
        amber: '#fef08a',
        emerald: '#bbf7d0',
        sky: '#bae6fd',
        violet: '#ddd6fe',
        rose: '#fecdd3',
        slate: '#e2e8f0'
      };
      const wrap = document.createElement('div');
      wrap.className = 'studio-sticky-preview';
      const swatches = ['amber', 'emerald', 'sky', 'violet'].map((k) => `
        <button type="button" class="studio-sticky-swatch" data-swatch="${k}" style="background:${STICKY_BG[k]};" title="${k}"></button>
      `).join('');

      wrap.innerHTML = `
        <div class="studio-sticky-dock">
          ${swatches}
          <button type="button" class="studio-sticky-btn" data-sticky-act="collapse" title="Toggle collapse (hover-peek when collapsed)">Collapse</button>
          <button type="button" class="studio-sticky-btn" data-sticky-act="close" title="Remove preview note">✕</button>
        </div>
        <div class="studio-sticky-card" style="background:${STICKY_BG[colorKey] || STICKY_BG.amber};">
          <div class="studio-sticky-head">
            <span style="display:inline-flex;align-items:center;gap:5px;">${PenaV2.UI_ICONS?.pin || ''}<span>Pinned Sticky Note</span></span>
            <span style="font-size:10px;opacity:0.75;">From Highlight</span>
          </div>
          ${text ? `<div class="studio-sticky-quote">“${String(text).slice(0, 80).replace(/</g, '&lt;')}”</div>` : ''}
          <div class="studio-sticky-body">${String(note).replace(/</g, '&lt;')}</div>
        </div>
      `;

      wrap.addEventListener('click', (ev) => {
        const sw = ev.target.closest('[data-swatch]');
        if (sw) {
          const card = wrap.querySelector('.studio-sticky-card');
          if (card) card.style.background = STICKY_BG[sw.dataset.swatch] || STICKY_BG.amber;
          return;
        }
        const actBtn = ev.target.closest('[data-sticky-act]');
        if (!actBtn) return;
        if (actBtn.dataset.stickyAct === 'collapse') {
          const collapsed = wrap.classList.toggle('is-collapsed');
          actBtn.textContent = collapsed ? 'Expand' : 'Collapse';
        } else if (actBtn.dataset.stickyAct === 'close') {
          wrap.remove();
        }
      });

      stickyStage.appendChild(wrap);
      if (typeof PenaV2 !== 'undefined' && typeof PenaV2.reward === 'function') {
        PenaV2.reward({ type: 'note-unfold', targetEl: wrap, color: STICKY_BG[colorKey] || STICKY_BG.amber });
      }
      showToast('Converted note to Sticky Note preview');
      markStepDone(step2);
    }

    const overlay = new PenaV2.HighlighterOverlay({
      engine,
      articleEl: tryArticle,
      onUserHighlight: () => markStepDone(step2),
      onToast: showToast,
      onStampColorSync: (colorKey) => {
        selectedStampColor = colorKey;
        renderStampDots();
      },
      onConvertToSticky: spawnSandboxStickyPreview
    });

    if (btnToggleCensorLock) {
      btnToggleCensorLock.addEventListener('click', () => {
        const nextLocked = document.documentElement.getAttribute('data-hl-censor-lock') !== 'true';
        document.documentElement.setAttribute('data-hl-censor-lock', String(nextLocked));
        btnToggleCensorLock.classList.toggle('is-locked', nextLocked);
        btnToggleCensorLock.setAttribute('aria-pressed', String(nextLocked));
        btnToggleCensorLock.innerHTML = nextLocked
          ? `${PenaV2.UI_ICONS?.lock || ''}<span>Blurs Locked</span>`
          : `${PenaV2.UI_ICONS?.unlock || ''}<span>Lock Blurs</span>`;
        showToast(nextLocked ? 'Blurs locked (hover-peek disabled for screenshots)' : 'Blurs unlocked (hover to peek)');
      });
    }

    function renderStampDots() {
      if (!stampDotsWrap) return;
      stampDotsWrap.innerHTML = COLORS.map((c) => `
        <button
          type="button"
          class="stamp-dot-choice ${selectedStampColor === c.key ? 'is-active' : ''}"
          data-stamp-color="${c.key}"
          title="Default Stamp Color: ${c.label}"
          style="background:${c.swatch};"
        ></button>
      `).join('');
    }

    stampDotsWrap?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-stamp-color]');
      if (!btn) return;
      selectedStampColor = btn.dataset.stampColor;
      overlay.setStampColor(selectedStampColor);
      renderStampDots();
      markStepDone(step1);
    });

    function selectPopupStyle(mode) {
      if (!MODE_NAMES[mode]) return;
      selectedMode = mode;
      overlay.setMode(mode);
      styleCardsEl?.querySelectorAll('.style-card').forEach((card) => {
        const active = card.dataset.mode === mode;
        card.classList.toggle('is-selected', active);
        card.setAttribute('aria-checked', String(active));
      });
      if (sandboxModeLabel) sandboxModeLabel.textContent = `${MODE_NAMES[mode]} Active`;
      if (stampPickerBox) stampPickerBox.style.display = mode === 'stamp' ? 'block' : 'none';
      if (btnSavePopup) {
        btnSavePopup.classList.remove('is-saved');
        btnSavePopup.textContent = `Save & Apply ${MODE_NAMES[mode]}`;
      }
    }

    styleCardsEl?.addEventListener('click', (e) => {
      const card = e.target.closest('.style-card');
      if (!card) return;
      markStepDone(step1);
      selectPopupStyle(card.dataset.mode);
    });

    function runAutoDemo() {
      if (!tryArticle || !PenaV2.getMeaningfulRects) return;
      const phrase = DEMO_PHRASES[demoIndex % DEMO_PHRASES.length];
      demoIndex += 1;
      const range = findTextRange(tryArticle, phrase);
      if (!range) return;
      const rects = PenaV2.getMeaningfulRects(range);
      if (!rects.length) return;
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      const last = rects[rects.length - 1];
      overlay.open({
        range,
        text: phrase,
        recordId: null,
        pointer: { x: last.left + last.width * 0.65, y: last.top + last.height / 2 }
      });
      markStepDone(step2);
    }

    btnAutoDemo?.addEventListener('click', runAutoDemo);

    function seedInitialHighlight() {
      if (!tryArticle) return;
      const quote = 'Reading without capturing a thought is like listening to great music without saving your favorite song.';
      const range = findTextRange(tryArticle, quote);
      if (range) {
        engine.create({
          range,
          text: quote,
          colorKey: 'amber',
          note: 'Click this highlight to test editing colors, notes, or Sticky conversion!',
          isSeed: true
        });
      }
    }

    btnResetHl?.addEventListener('click', () => {
      overlay.hide(true);
      engine.clearAll();
      if (stickyStage) stickyStage.replaceChildren();
      seedInitialHighlight();
      showToast('Sandbox highlights reset');
    });

    btnSavePopup?.addEventListener('click', async () => {
      await PenaV2.savePopupBarPrefs({
        highlighterStyle: selectedMode,
        highlighterStampColor: selectedStampColor,
        highlighterOnboardedVersion: PenaV2.FEATURE_ONBOARDING_VERSION || '2.0.0'
      });
      markStepDone(step1);
      markStepDone(step3);
      btnSavePopup.classList.add('is-saved');
      btnSavePopup.textContent = `✓ ${MODE_NAMES[selectedMode]} Saved & Active`;
      showToast(`Saved! ${MODE_NAMES[selectedMode]} synced across all tabs.`);
    });

    // Selection, Click-to-Edit & Hover-Note inside #try-article
    let pointerDownPos = null;
    let keyTimer = null;
    let hoverRaf = 0;

    tryArticle?.addEventListener('pointermove', (e) => {
      if (overlay.isOpen || hoverRaf) return;
      const x = e.clientX;
      const y = e.clientY;
      hoverRaf = requestAnimationFrame(() => {
        hoverRaf = 0;
        if (overlay.isOpen) return;
        const hit = engine.hitTest(x, y);
        if (hit && hit.note && hit.intent !== 'censor') {
          overlay.showHoverNote(hit);
        } else {
          overlay.hideHoverNote();
        }
      });
    });

    tryArticle?.addEventListener('pointerleave', () => {
      overlay.hideHoverNote();
    });

    document.addEventListener('pointerdown', (e) => {
      if (typeof e.composedPath === 'function' && e.composedPath().includes(overlay.host)) return;
      pointerDownPos = { x: e.clientX, y: e.clientY };
      if (overlay.isOpen) overlay.hide(false);
      overlay.hideHoverNote();
    });

    document.addEventListener('pointerup', (e) => {
      if (!tryArticle || !tryArticle.closest('.studio-tab-panel.is-active')) return;
      if (typeof e.composedPath === 'function' && e.composedPath().includes(overlay.host)) return;
      const upPos = { x: e.clientX, y: e.clientY };
      const dist = pointerDownPos ? Math.hypot(upPos.x - pointerDownPos.x, upPos.y - pointerDownPos.y) : 0;
      pointerDownPos = null;

      requestAnimationFrame(() => {
        const sel = window.getSelection();
        if (PenaV2.isSelectionAllowed && PenaV2.isSelectionAllowed(sel, tryArticle)) {
          overlay.open({ range: sel.getRangeAt(0), text: sel.toString(), recordId: null, pointer: upPos });
          return;
        }
        if (dist < 6 && tryArticle.contains(e.target)) {
          const censorEl = e.target.closest?.('.studio-censor');
          if (censorEl && censorEl.dataset.studioCensorId) {
            const rec = engine.getById(censorEl.dataset.studioCensorId);
            if (rec) {
              overlay.open({ range: rec.range, text: rec.text, recordId: rec.id, pointer: upPos });
              return;
            }
          }
          const hit = engine.hitTest(upPos.x, upPos.y);
          if (hit) {
            overlay.open({ range: hit.range, text: hit.text, recordId: hit.id, pointer: upPos });
          }
        }
      });
    });

    document.addEventListener('keyup', (e) => {
      if (!tryArticle || !tryArticle.closest('.studio-tab-panel.is-active')) return;
      if (!e.shiftKey && e.key !== 'Shift') return;
      clearTimeout(keyTimer);
      keyTimer = setTimeout(() => {
        const sel = window.getSelection();
        if (PenaV2.isSelectionAllowed && PenaV2.isSelectionAllowed(sel, tryArticle)) {
          overlay.open({ range: sel.getRangeAt(0), text: sel.toString(), recordId: null, pointer: null });
        }
      }, 140);
    });

    document.addEventListener('keydown', (e) => {
      const active = document.activeElement;
      if (active && (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT')) return;
      if (overlay.isNoteOpen) return;
      if (e.key === '1') selectPopupStyle('pill');
      else if (e.key === '2') selectPopupStyle('radial');
      else if (e.key === '3') selectPopupStyle('rail');
      else if (e.key === '4') selectPopupStyle('stamp');
      else if (e.key === 'Escape') overlay.hide(false);
    });

    const popupPrefs = await PenaV2.getPopupBarPrefs();
    selectedStampColor = popupPrefs.highlighterStampColor || 'amber';
    overlay.setStampColor(selectedStampColor);
    renderStampDots();
    selectPopupStyle(popupPrefs.highlighterStyle || 'pill');
    seedInitialHighlight();

    // =========================================================================
    // TAB 2: FLOATING BUTTON STYLE
    // =========================================================================
    const fabCardsEl = document.getElementById('fab-style-cards');
    const fabViewport = document.getElementById('fab-sandbox-viewport');
    const fabHideOnScrollEl = document.getElementById('fab-hide-on-scroll');
    const btnToggleSiteTheme = document.getElementById('btn-toggle-site-theme');
    const btnReplayFab = document.getElementById('btn-replay-fab');
    const btnSaveFloating = document.getElementById('btn-save-floating');
    const fabPreviewStyleLabel = document.getElementById('fab-preview-style-label');
    const fabHiddenBanner = document.getElementById('fab-hidden-banner');
    const btnRestoreFabPreview = document.getElementById('btn-restore-fab-preview');

    const fabState = {
      ...(await PenaV2.getFloatingConfig()),
      isOpen: true,
      darkSite: false,
      pinBannerActive: false,
      disableHlActive: false,
      hiddenInPreview: false
    };

    const icons = PenaV2.FLOATING_ICONS?.PENA_ACTION_ICONS || {};
    const STUDIO_FAB_ITEMS = [
      { id: 'highlight', label: 'Highlight Selection', shortLabel: 'Highlight', shortcut: 'H', color: '#f59e0b', icon: icons.highlight || '🖍️' },
      { id: 'note', label: 'Add Note', shortLabel: 'Note', shortcut: 'N', color: '#0d9488', icon: icons.note || '📝' },
      { id: 'screenshot', label: 'Capture Screenshot', shortLabel: 'Capture', shortcut: '⇧S', color: '#4f46e5', icon: icons.screenshot || '📸' },
      { id: 'record', label: 'Record Tab', shortLabel: 'Record', shortcut: 'R', color: '#e11d48', icon: icons.record || '🎥' },
      { id: 'sidepanel', label: 'Open Side Panel', shortLabel: 'Panel', shortcut: 'P', color: '#2563eb', icon: icons.sidepanel || '📋' },
      { id: 'bookmark', label: 'Bookmark Page', shortLabel: 'Bookmark', shortcut: 'B', color: '#7c3aed', icon: icons.bookmark || '🔖' }
    ];

    function buildSandboxFabUtils() {
      const isLeft = fabState.corner === 'bottom-left';
      const uIcons = PenaV2.FLOATING_ICONS?.PENA_UTIL_ICONS || {};
      return [
        { id: 'pin-banner', label: 'Pin Banner', icon: uIcons.pin || '', active: fabState.pinBannerActive },
        { id: 'toggle-site-hl', label: 'Disable HL', icon: uIcons.ban || '', active: fabState.disableHlActive },
        { id: 'switch-side', label: isLeft ? 'Move Right' : 'Move Left', icon: uIcons.swap || '', active: false },
        { id: 'disable-fab-site', label: 'Hide Here', icon: uIcons.eyeOff || '', active: false }
      ];
    }

    let fabPreviewHost = null;
    let fabPreviewRoot = null;
    let fabHoverTimer = null;

    if (fabViewport && PenaV2.renderFloatingCornerHTML) {
      fabPreviewHost = document.createElement('div');
      fabPreviewHost.id = 'studio-floating-preview-host';
      fabPreviewHost.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
      const shadow = fabPreviewHost.attachShadow({ mode: 'open' });
      const styleTag = document.createElement('style');
      styleTag.textContent = `
        :host { all: initial; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
        * { box-sizing: border-box; }
        .fc-root { pointer-events: auto; }
        ${PenaV2.FLOATING_MENU_CSS || ''}
      `;
      fabPreviewRoot = document.createElement('div');
      shadow.append(styleTag, fabPreviewRoot);
      fabViewport.appendChild(fabPreviewHost);

      function setFabPreviewOpen(nextOpen) {
        fabState.isOpen = Boolean(nextOpen);
        fabPreviewRoot.classList.toggle('is-open', fabState.isOpen);
        const trigger = fabPreviewRoot.querySelector('[data-action="toggle"]');
        if (trigger) trigger.setAttribute('aria-expanded', String(fabState.isOpen));
        if (fabState.style === 'expanding-pill' && PenaV2.updateExpandingPillTrigger) {
          PenaV2.updateExpandingPillTrigger(fabPreviewRoot, fabState.isOpen);
        }
      }

      fabPreviewRoot.addEventListener('click', (e) => {
        if (e.target.closest('[data-action="toggle"]')) {
          setFabPreviewOpen(!fabState.isOpen);
          markStepDone(step2);
          return;
        }
        if (e.target.closest('[data-action="close"]')) {
          setFabPreviewOpen(false);
          return;
        }
        const utilEl = e.target.closest('[data-util-id]');
        if (utilEl) {
          const uid = utilEl.dataset.utilId;
          markStepDone(step2);
          if (uid === 'switch-side') {
            fabState.corner = fabState.corner === 'bottom-left' ? 'bottom-right' : 'bottom-left';
            syncFabControlsUI();
            renderFabPreview();
            showToast(`Moved preview menu to ${fabState.corner}`);
          } else if (uid === 'pin-banner') {
            fabState.pinBannerActive = !fabState.pinBannerActive;
            renderFabPreview();
            showToast(fabState.pinBannerActive ? 'Preview: Banner pinned' : 'Preview: Banner unpinned');
          } else if (uid === 'toggle-site-hl') {
            fabState.disableHlActive = !fabState.disableHlActive;
            renderFabPreview();
            showToast(fabState.disableHlActive ? 'Preview: Site highlighter muted' : 'Preview: Site highlighter enabled');
          } else if (uid === 'disable-fab-site') {
            fabState.hiddenInPreview = true;
            if (fabPreviewHost) fabPreviewHost.style.display = 'none';
            if (fabHiddenBanner) fabHiddenBanner.style.display = 'flex';
            showToast('Floating menu hidden in preview (click Restore to undo)');
          }
          return;
        }
        const itemEl = e.target.closest('[data-item-id]');
        if (itemEl) {
          const item = STUDIO_FAB_ITEMS.find((i) => i.id === itemEl.dataset.itemId);
          markStepDone(step2);
          if (item) showToast(`Preview action: ${item.label}`);
        }
      });

      fabPreviewRoot.addEventListener('mouseenter', () => {
        if (fabState.triggerMode !== 'hover') return;
        clearTimeout(fabHoverTimer);
        setFabPreviewOpen(true);
      });

      fabPreviewRoot.addEventListener('mouseleave', () => {
        if (fabState.triggerMode !== 'hover') return;
        fabHoverTimer = setTimeout(() => {
          setFabPreviewOpen(false);
        }, 160);
      });
    }

    btnRestoreFabPreview?.addEventListener('click', () => {
      fabState.hiddenInPreview = false;
      if (fabPreviewHost) fabPreviewHost.style.display = 'block';
      if (fabHiddenBanner) fabHiddenBanner.style.display = 'none';
      showToast('Floating menu preview restored');
    });

    function renderFabPreview() {
      if (!fabPreviewRoot || !PenaV2.renderFloatingCornerHTML) return;
      PenaV2.renderFloatingCornerHTML(fabPreviewRoot, {
        style: fabState.style,
        feel: fabState.feel,
        corner: fabState.corner,
        triggerMode: fabState.triggerMode,
        isOpen: fabState.isOpen,
        inSandbox: true,
        darkOverride: fabState.darkSite,
        lightOverride: !fabState.darkSite,
        title: 'Pena Actions',
        items: STUDIO_FAB_ITEMS,
        utilities: buildSandboxFabUtils()
      });
    }

    function syncFabControlsUI() {
      fabCardsEl?.querySelectorAll('.style-card').forEach((card) => {
        const active = card.dataset.fabStyle === fabState.style;
        card.classList.toggle('is-selected', active);
        card.setAttribute('aria-checked', String(active));
      });
      document.querySelectorAll('.segmented[data-control]').forEach((group) => {
        const key = group.dataset.control;
        group.querySelectorAll('.seg-btn').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.val === fabState[key]);
        });
      });
      if (fabHideOnScrollEl) fabHideOnScrollEl.checked = Boolean(fabState.hideOnScroll);
      if (fabPreviewStyleLabel) {
        fabPreviewStyleLabel.textContent = `${FAB_STYLE_NAMES[fabState.style] || fabState.style} · ${fabState.corner}`;
      }
      if (btnSaveFloating) {
        btnSaveFloating.classList.remove('is-saved');
        btnSaveFloating.textContent = `Save & Apply ${FAB_STYLE_NAMES[fabState.style] || 'Button'}`;
      }
    }

    fabCardsEl?.addEventListener('click', (e) => {
      const card = e.target.closest('.style-card[data-fab-style]');
      if (!card) return;
      fabState.style = card.dataset.fabStyle;
      fabState.isOpen = true;
      fabState.hiddenInPreview = false;
      if (fabPreviewHost) fabPreviewHost.style.display = 'block';
      if (fabHiddenBanner) fabHiddenBanner.style.display = 'none';
      markStepDone(step1);
      syncFabControlsUI();
      renderFabPreview();
    });

    document.querySelectorAll('.segmented[data-control]').forEach((group) => {
      group.addEventListener('click', (e) => {
        const btn = e.target.closest('.seg-btn');
        if (!btn) return;
        const key = group.dataset.control;
        fabState[key] = btn.dataset.val;
        syncFabControlsUI();
        renderFabPreview();
      });
    });

    fabHideOnScrollEl?.addEventListener('change', () => {
      fabState.hideOnScroll = fabHideOnScrollEl.checked;
      syncFabControlsUI();
    });

    btnToggleSiteTheme?.addEventListener('click', () => {
      fabState.darkSite = !fabState.darkSite;
      fabViewport?.classList.toggle('dark-site', fabState.darkSite);
      btnToggleSiteTheme.textContent = fabState.darkSite ? 'Light Preview' : 'Dark Preview';
      renderFabPreview();
    });

    btnReplayFab?.addEventListener('click', () => {
      fabState.hiddenInPreview = false;
      if (fabPreviewHost) fabPreviewHost.style.display = 'block';
      if (fabHiddenBanner) fabHiddenBanner.style.display = 'none';
      fabState.isOpen = false;
      renderFabPreview();
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          fabState.isOpen = true;
          fabPreviewRoot?.classList.add('is-open');
          const trigger = fabPreviewRoot?.querySelector('[data-action="toggle"]');
          if (trigger) trigger.setAttribute('aria-expanded', 'true');
          if (fabState.style === 'expanding-pill' && PenaV2.updateExpandingPillTrigger) {
            PenaV2.updateExpandingPillTrigger(fabPreviewRoot, true);
          }
        });
      });
    });

    btnSaveFloating?.addEventListener('click', async () => {
      await PenaV2.saveFloatingConfig({
        enabled: true,
        style: fabState.style,
        feel: fabState.feel,
        corner: fabState.corner,
        triggerMode: fabState.triggerMode,
        hideOnScroll: Boolean(fabState.hideOnScroll)
      });
      await PenaV2.savePopupBarPrefs({
        highlighterOnboardedVersion: PenaV2.FEATURE_ONBOARDING_VERSION || '2.0.0'
      });
      markStepDone(step1);
      markStepDone(step3);
      btnSaveFloating.classList.add('is-saved');
      btnSaveFloating.textContent = `✓ ${FAB_STYLE_NAMES[fabState.style]} Saved & Active`;
      showToast(`Saved! ${FAB_STYLE_NAMES[fabState.style]} synced across all tabs.`);
    });

    syncFabControlsUI();
    renderFabPreview();
  });
})();
