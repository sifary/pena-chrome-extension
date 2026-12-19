/**
 * Sticky Notes Module (Enhanced with Rich Text Editor)
 * Handles note creation, dragging, editing, and persistence
 * Features: ContentEditable, formatting toolbar, image paste, lazy-loading, BroadcastChannel sync
 * @module stickyNotes
 */

const StickyNotes = (function() {
  'use strict';

  const STORAGE_PREFIX = 'exl_notes_';
  const STORAGE_VERSION = 2; // Incremented for rich text support
  const VERSION_KEY = 'exl_notes_storage_version';
  const MIN_NOTE_WIDTH = 180;
  const MIN_NOTE_HEIGHT = 120;
  const DEFAULT_NOTE_WIDTH = 240;
  const DEFAULT_NOTE_HEIGHT = 180;

  // Popup-Bar-v2-matched monochrome Lucide-style SVGs
  const SN_ICONS = {
    grip: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="18" r="1"/></svg>',
    pin: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>',
    linkHl: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/></svg>',
    chevronUp: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>',
    chevronDown: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
    eyeOff: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>',
    trash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>',
    bold: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4h8a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z"/><path d="M6 12h9a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z"/></svg>',
    italic: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="4" x2="10" y2="4"/><line x1="14" y1="20" x2="5" y2="20"/><line x1="15" y1="4" x2="9" y2="20"/></svg>',
    underline: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4v6a6 6 0 0 0 12 0V4"/><line x1="4" y1="20" x2="20" y2="20"/></svg>',
    list: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>',
    link: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
    clearFormat: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/><line x1="3" y1="3" x2="21" y2="21"/></svg>'
  };
  const NOTE_COLORS_DEFAULT = [
    { id: 'yellow', name: 'Light Yellow', rgb: 'rgb(254, 252, 232)' },
    { id: 'blue', name: 'Light Blue', rgb: 'rgb(239, 246, 255)' },
    { id: 'pink', name: 'Soft Pink', rgb: 'rgb(253, 242, 248)' },
    { id: 'green', name: 'Mint Green', rgb: 'rgb(240, 253, 244)' },
    { id: 'purple', name: 'Lavender', rgb: 'rgb(245, 243, 255)' },
    { id: 'peach', name: 'Soft Peach', rgb: 'rgb(254, 240, 236)' }
  ];

  const LEGACY_COLOR_MAP = {
    yellow: 'hl-4', // Light Yellow
    blue: 'hl-2',   // Light Blue
    pink: 'hl-8',   // Pink
    green: 'hl-3',  // Mint Green
    purple: 'hl-9', // Lavender
    peach: 'hl-6'   // Peach
  };

  let noteColors = [...NOTE_COLORS_DEFAULT];

  // Virtual scrolling constants
  const VIRTUAL_SCROLL_THRESHOLD = 50;
  const VISIBLE_NOTE_BUFFER = 10; // Render 10 above and 10 below viewport

  let notes = {};
  let isInitialized = false;
  let draggedNote = null;
  let resizingNote = null;
  let dragOffset = { x: 0, y: 0 };
  let resizeStart = { width: 0, height: 0, x: 0, y: 0 };
  let highestZIndex = 999998;
  let broadcastChannel = null;
  let tabId = 'tab_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  let lazyLoadObserver = null;
  let virtualScrollEnabled = false;
  let visibleNoteIds = new Set();
  let pinnedSyncRaf = null;
  let pinnedScrollHandler = null;
  let virtualScrollHandler = null;

  function refreshNoteColorsFromHighlighter() {
    if (typeof Highlighter !== 'undefined' && typeof Highlighter.getColors === 'function') {
      const hlColors = Highlighter.getColors();
      if (Array.isArray(hlColors) && hlColors.length) {
        noteColors = hlColors
          .map((c) => {
            const rgb = c.rgb || c.hex || c.color || c.value;
            return rgb
              ? { id: `hl-${c.id}`, name: c.name || `Colour ${c.id}`, rgb }
              : null;
          })
          .filter(Boolean);
        return;
      }
    }

    noteColors = [...NOTE_COLORS_DEFAULT];
  }

  function getNoteColors() {
    return noteColors;
  }

  function resolveNoteColorId(colorId) {
    const palette = getNoteColors();
    if (palette.some((c) => c.id === colorId)) {
      return colorId;
    }

    const mapped = LEGACY_COLOR_MAP[colorId];
    if (mapped && palette.some((c) => c.id === mapped)) {
      return mapped;
    }

    return palette[0]?.id || NOTE_COLORS_DEFAULT[0].id;
  }

  function applyNoteColor(noteEl, colorId) {
    const palette = getNoteColors();
    const chosen = palette.find((c) => c.id === colorId) || palette[0] || NOTE_COLORS_DEFAULT[0];

    noteEl.dataset.noteColor = colorId;
    const contentEl = noteEl.querySelector('.exl-hl-note-content');
    if (contentEl) {
      contentEl.style.background = chosen.rgb;
    } else {
      noteEl.style.background = chosen.rgb;
    }
    const triggerDot = noteEl.querySelector('.exl-hl-swatch-trigger');
    if (triggerDot) {
      triggerDot.style.background = chosen.rgb;
    }
  }

  function positionOptionsDock(noteEl) {
    if (!noteEl) return;
    const optionsEl = noteEl.querySelector('.exl-hl-note-options');
    const contentEl = noteEl.querySelector('.exl-hl-note-content');
    if (!optionsEl || !contentEl) return;

    optionsEl.style.transform = '';
    const contentRect = contentEl.getBoundingClientRect();
    const dockRect = optionsEl.getBoundingClientRect();
    const dockH = dockRect.height || 40;
    const dockW = dockRect.width || 220;

    // Flip below sticky-note-content if too close to viewport top edge
    const flipBelow = contentRect.top < dockH + 14 && (window.innerHeight - contentRect.bottom) > dockH + 10;
    optionsEl.classList.toggle('is-below', flipBelow);

    // Shift horizontally inward so full Options Dock renders close to top-left anchor without clipping edges
    let shiftX = 0;
    if (contentRect.left + dockW > window.innerWidth - 10) {
      shiftX = (window.innerWidth - 10) - (contentRect.left + dockW);
    }
    if (contentRect.left + shiftX < 10) {
      shiftX = 10 - contentRect.left;
    }
    if (Math.abs(shiftX) > 0.5) {
      optionsEl.style.transform = `translateX(${Math.round(shiftX)}px)`;
    }
  }

  function isScrollableContainer(el) {
    if (!el || el === document.body || el === document.documentElement) return false;
    const style = window.getComputedStyle(el);
    const canScrollY = (style.overflowY === 'auto' || style.overflowY === 'scroll' || style.overflowY === 'overlay')
      && el.scrollHeight > el.clientHeight + 4;
    const canScrollX = (style.overflowX === 'auto' || style.overflowX === 'scroll' || style.overflowX === 'overlay')
      && el.scrollWidth > el.clientWidth + 4;
    return canScrollY || canScrollX;
  }

  function buildStableSelector(el) {
    if (!el || el === document.body || el === document.documentElement) return '';
    if (el.id) {
      try {
        const idSel = `#${CSS.escape(el.id)}`;
        if (document.querySelectorAll(idSel).length === 1) return idSel;
      } catch (_) {}
    }
    const parts = [];
    let cur = el;
    while (cur && cur !== document.body && cur !== document.documentElement && parts.length < 7) {
      let part = cur.tagName.toLowerCase();
      if (cur.id) {
        try {
          const idSel = `#${CSS.escape(cur.id)}`;
          if (document.querySelectorAll(idSel).length === 1) {
            parts.unshift(idSel);
            break;
          }
        } catch (_) {}
      }
      const parent = cur.parentElement;
      if (parent) {
        const sameTagSiblings = Array.from(parent.children).filter((c) => c.tagName === cur.tagName);
        if (sameTagSiblings.length > 1) {
          const idx = sameTagSiblings.indexOf(cur) + 1;
          part += `:nth-of-type(${idx})`;
        }
      }
      parts.unshift(part);
      cur = parent;
    }
    return parts.join(' > ');
  }

  function findPinTargetUnderPoint(clientX, clientY, ignoreNoteEl) {
    const sampleX = Math.min(Math.max(1, clientX + 4), window.innerWidth - 2);
    const sampleY = Math.min(Math.max(1, clientY + 4), window.innerHeight - 2);
    const elements = document.elementsFromPoint ? document.elementsFromPoint(sampleX, sampleY) : [];

    for (const el of elements) {
      if (!el) continue;
      if (ignoreNoteEl && (el === ignoreNoteEl || ignoreNoteEl.contains(el))) continue;
      if (el.closest?.('.exl-hl-note, #exl-hl-banner, #pena-highlighter-overlay-host, #pena-floating-corner-host, [data-ui-chrome="true"]')) {
        continue;
      }
      // Walk up to find nearest scrollable container
      let cur = el;
      while (cur && cur !== document.body && cur !== document.documentElement) {
        if (isScrollableContainer(cur)) {
          const rect = cur.getBoundingClientRect();
          const selector = buildStableSelector(cur);
          if (selector) {
            return {
              isDocument: false,
              selector,
              offsetX: Math.round(clientX - rect.left + cur.scrollLeft),
              offsetY: Math.round(clientY - rect.top + cur.scrollTop)
            };
          }
        }
        cur = cur.parentElement;
      }
      break;
    }

    // Fallback: pin to main document coordinates (scrolls with page)
    return {
      isDocument: true,
      selector: '',
      offsetX: Math.round(clientX + window.scrollX),
      offsetY: Math.round(clientY + window.scrollY)
    };
  }

  function syncPinnedNotePosition(note, noteEl) {
    if (!note || !noteEl || note.isHidden || draggedNote === noteEl) return;
    if (note.pinMode !== 'element' || !note.pinAnchor) {
      noteEl.style.visibility = '';
      positionOptionsDock(noteEl);
      return;
    }

    const anchor = note.pinAnchor;
    if (anchor.isDocument || !anchor.selector) {
      const vx = anchor.offsetX - window.scrollX;
      const vy = anchor.offsetY - window.scrollY;
      noteEl.style.left = `${vx}px`;
      noteEl.style.top = `${vy}px`;
      noteEl.style.visibility = '';
      positionOptionsDock(noteEl);
      return;
    }

    let container = null;
    try {
      container = document.querySelector(anchor.selector);
    } catch (_) {}

    if (!container) {
      noteEl.style.visibility = '';
      positionOptionsDock(noteEl);
      return;
    }

    const rect = container.getBoundingClientRect();
    const vx = rect.left + anchor.offsetX - container.scrollLeft;
    const vy = rect.top + anchor.offsetY - container.scrollTop;
    const contentEl = noteEl.querySelector('.exl-hl-note-content');
    const cH = contentEl?.offsetHeight || note.size?.height || DEFAULT_NOTE_HEIGHT;
    const cW = contentEl?.offsetWidth || note.size?.width || DEFAULT_NOTE_WIDTH;

    const outOfBounds = (vy + cH < rect.top + 8) || (vy > rect.bottom - 8)
      || (vx + cW < rect.left + 8) || (vx > rect.right - 8);

    noteEl.style.left = `${vx}px`;
    noteEl.style.top = `${vy}px`;
    noteEl.style.visibility = outOfBounds ? 'hidden' : '';
    if (!outOfBounds) {
      positionOptionsDock(noteEl);
    }
  }

  function syncAllPinnedNotes() {
    Object.values(notes).forEach((note) => {
      if (!note || note.isHidden) return;
      const noteEl = document.querySelector(`[data-note-id="${note.id}"]`);
      if (noteEl) syncPinnedNotePosition(note, noteEl);
    });
  }

  function schedulePinnedSync() {
    if (pinnedSyncRaf) return;
    pinnedSyncRaf = requestAnimationFrame(() => {
      pinnedSyncRaf = null;
      syncAllPinnedNotes();
    });
  }

  function initPinnedScrollTracking() {
    if (pinnedScrollHandler) return;
    pinnedScrollHandler = () => {
      if (Object.keys(notes).length === 0) return;
      schedulePinnedSync();
    };
    window.addEventListener('scroll', pinnedScrollHandler, { capture: true, passive: true });
    window.addEventListener('resize', pinnedScrollHandler, { passive: true });
  }

  function stopPinnedScrollTracking() {
    if (pinnedScrollHandler) {
      window.removeEventListener('scroll', pinnedScrollHandler, { capture: true });
      window.removeEventListener('resize', pinnedScrollHandler);
      pinnedScrollHandler = null;
    }
    if (pinnedSyncRaf) {
      cancelAnimationFrame(pinnedSyncRaf);
      pinnedSyncRaf = null;
    }
  }

  function stopBroadcastChannel() {
    if (broadcastChannel) {
      try { broadcastChannel.close(); } catch (_) {}
      broadcastChannel = null;
    }
  }

  function stopVirtualScrolling() {
    if (virtualScrollHandler) {
      window.removeEventListener('scroll', virtualScrollHandler);
      virtualScrollHandler = null;
    }
  }

  /**
   * Lazily activate/deactivate capture-phase scroll tracking, BroadcastChannel,
   * lazy-load observer, and keyboard blocker based on whether notes exist on this page.
   */
  function syncActiveNoteListeners() {
    const hasNotes = Object.keys(notes).length > 0;
    if (hasNotes) {
      if (typeof NoteKeyboardBlocker !== 'undefined' && typeof NoteKeyboardBlocker.init === 'function') {
        NoteKeyboardBlocker.init();
      }
      if (!broadcastChannel) initBroadcastChannel();
      if (!lazyLoadObserver) initLazyLoadObserver();
      initPinnedScrollTracking();
    } else {
      stopPinnedScrollTracking();
      stopBroadcastChannel();
      stopVirtualScrolling();
      if (lazyLoadObserver) {
        lazyLoadObserver.disconnect();
        lazyLoadObserver = null;
      }
    }
  }

  async function pinNoteToPoint(noteId, clientX, clientY) {
    const note = notes[noteId];
    const noteEl = document.querySelector(`[data-note-id="${noteId}"]`);
    if (!note) return;
    const anchor = findPinTargetUnderPoint(clientX, clientY, noteEl);
    note.pinMode = 'element';
    note.pinAnchor = anchor;
    note.position = { x: Math.round(clientX), y: Math.round(clientY) };
    note.lastModified = Date.now();
    if (noteEl) {
      noteEl.dataset.pinMode = 'element';
      const pinBtn = noteEl.querySelector('.exl-hl-note-pin-btn');
      if (pinBtn) {
        pinBtn.classList.add('is-active-mode');
        pinBtn.title = anchor.isDocument
          ? 'Pinned to page (click to switch to Floating)'
          : 'Pinned to scrollable area (click to switch to Floating)';
      }
      syncPinnedNotePosition(note, noteEl);
    }
    await saveNotes();
    broadcastChange('noteUpdated', noteId, {
      pinMode: note.pinMode,
      pinAnchor: note.pinAnchor,
      position: note.position,
      lastModified: note.lastModified
    });
  }

  async function toggleNotePinMode(noteId) {
    const note = notes[noteId];
    const noteEl = document.querySelector(`[data-note-id="${noteId}"]`);
    if (!note || !noteEl) return;

    const contentEl = noteEl.querySelector('.exl-hl-note-content') || noteEl;
    const rect = contentEl.getBoundingClientRect();

    if (note.pinMode === 'element') {
      note.pinMode = 'viewport';
      note.pinAnchor = null;
      const clampedX = Math.max(8, Math.min(Math.round(rect.left), window.innerWidth - (contentEl.offsetWidth || DEFAULT_NOTE_WIDTH) - 8));
      const clampedY = Math.max(8, Math.min(Math.round(rect.top), window.innerHeight - (contentEl.offsetHeight || DEFAULT_NOTE_HEIGHT) - 8));
      note.position = { x: clampedX, y: clampedY };
      note.lastModified = Date.now();
      noteEl.dataset.pinMode = 'viewport';
      noteEl.style.left = `${clampedX}px`;
      noteEl.style.top = `${clampedY}px`;
      noteEl.style.visibility = '';
      const pinBtn = noteEl.querySelector('.exl-hl-note-pin-btn');
      if (pinBtn) {
        pinBtn.classList.remove('is-active-mode');
        pinBtn.title = 'Floating on screen (click to Pin to scrollable area/page)';
      }
      positionOptionsDock(noteEl);
      await saveNotes();
      broadcastChange('noteUpdated', noteId, {
        pinMode: 'viewport',
        pinAnchor: null,
        position: note.position,
        lastModified: note.lastModified
      });
    } else {
      await pinNoteToPoint(noteId, rect.left, rect.top);
    }
  }

  async function checkPendingStickyScroll() {
    try {
      const res = await new Promise((resolve) => chrome.storage.local.get(['penaPendingStickyScroll'], resolve));
      const pending = res?.penaPendingStickyScroll;
      if (pending && pending.noteId && pending.url === window.location.href && (Date.now() - (pending.timestamp || 0)) < 30000) {
        chrome.storage.local.remove(['penaPendingStickyScroll']).catch?.(() => {});
        if (pending.layerId && typeof LayerManager !== 'undefined' && LayerManager.getActiveLayerId?.() !== pending.layerId && LayerManager.getLayer?.(pending.layerId)) {
          await LayerManager.setActiveLayer(pending.layerId);
          if (typeof Highlighter !== 'undefined' && Highlighter.switchLayer) {
            await Highlighter.switchLayer();
          }
          await switchLayer();
          window.HighlighterController?._updateBannerLayerButton?.();
        }
        setTimeout(() => {
          scrollToNote(pending.noteId);
        }, 250);
      }
    } catch (_) {}
  }

  /**
   * Initialize sticky notes
   */
  async function init() {
    if (isInitialized) return;
    
    console.log('[StickyNotes] Initializing enhanced version...');
    
    refreshNoteColorsFromHighlighter();

    // Wait for DOM to be ready before loading and rendering
    const domReady = await waitForDOMReady();
    if (!domReady) {
      console.warn('[StickyNotes] DOM not ready after timeout, proceeding anyway');
    }

    await loadNotes();
    
    // Check if virtual scrolling should be enabled
    const noteCount = Object.keys(notes).length;
    virtualScrollEnabled = noteCount > VIRTUAL_SCROLL_THRESHOLD;
    
    if (noteCount > 0) {
      syncActiveNoteListeners();
      if (virtualScrollEnabled) {
        setupVirtualScrolling();
      } else {
        renderNotes();
      }
    }
    
    isInitialized = true;
    checkPendingStickyScroll();
  }

  /**
   * Wait for DOM to be ready before rendering notes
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
   * Initialize BroadcastChannel for cross-tab synchronization
   */
  function initBroadcastChannel() {
    try {
      broadcastChannel = new BroadcastChannel('exl-notes-sync');
      
      broadcastChannel.onmessage = (event) => {
        const { type, noteId, updates, timestamp, senderId } = event.data;
        
        // Ignore messages from this tab
        if (senderId === tabId) return;
        
        console.log('[StickyNotes] Received broadcast:', type, noteId);
        
        switch (type) {
          case 'noteCreated':
            handleRemoteNoteCreated(noteId, updates);
            break;
          case 'noteUpdated':
            handleRemoteNoteUpdated(noteId, updates, timestamp);
            break;
          case 'noteDeleted':
            handleRemoteNoteDeleted(noteId);
            break;
        }
      };
      
      console.log('[StickyNotes] BroadcastChannel initialized');
    } catch (error) {
      console.warn('[StickyNotes] BroadcastChannel not supported:', error);
    }
  }

  /**
   * Broadcast note change to other tabs
   * @param {string} type - Event type (noteCreated, noteUpdated, noteDeleted)
   * @param {string} noteId - Note ID
   * @param {Object} updates - Updated note data
   */
  function broadcastChange(type, noteId, updates = null) {
    if (!broadcastChannel) return;
    
    try {
      broadcastChannel.postMessage({
        type,
        noteId,
        updates,
        timestamp: Date.now(),
        senderId: tabId
      });
    } catch (error) {
      console.warn('[StickyNotes] Broadcast failed:', error);
    }
  }

  /**
   * Handle remote note creation
   * @param {string} noteId - Note ID
   * @param {Object} noteData - Note data
   */
  function handleRemoteNoteCreated(noteId, noteData) {
    if (!notes[noteId]) {
      notes[noteId] = noteData;
      renderNote(noteData);
    }
  }

  /**
   * Handle remote note update
   * @param {string} noteId - Note ID
   * @param {Object} updates - Updated fields
   * @param {number} remoteTimestamp - Remote update timestamp
   */
  function handleRemoteNoteUpdated(noteId, updates, remoteTimestamp) {
    if (!notes[noteId]) return;
    
    const localNote = notes[noteId];
    const localEditAge = Date.now() - (localNote.lastLocalEdit || 0);
    
    // Check for conflict (local edit within last 5 seconds)
    if (localEditAge < 5000) {
      showConflictToast(noteId, localNote, updates);
      return;
    }
    
    // No conflict, apply remote changes
    Object.assign(localNote, updates);
    updateNoteDOM(noteId);
  }

  /**
   * Handle remote note deletion
   * @param {string} noteId - Note ID
   */
  function handleRemoteNoteDeleted(noteId) {
    if (notes[noteId]) {
      const noteEl = document.querySelector(`[data-note-id="${noteId}"]`);
      if (noteEl) {
        noteEl.remove();
      }
      delete notes[noteId];
    }
  }

  /**
   * Show conflict resolution toast
   * @param {string} noteId - Note ID
   * @param {Object} localNote - Local note data
   * @param {Object} remoteUpdates - Remote updates
   */
  function showConflictToast(noteId, localNote, remoteUpdates) {
    const toast = document.createElement('div');
    toast.className = 'exl-conflict-toast';
    toast.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: #ffc107;
      color: #000;
      padding: 16px;
      border-radius: 4px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.2);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 14px;
      z-index: 2147483647;
      max-width: 400px;
    `;

    const title = document.createElement('div');
    title.textContent = `Conflict: Note "${localNote.title || 'Untitled'}" was edited in another tab`;
    title.style.fontWeight = '500';
    title.style.marginBottom = '12px';
    toast.appendChild(title);

    const buttonContainer = document.createElement('div');
    buttonContainer.style.display = 'flex';
    buttonContainer.style.gap = '8px';

    const buttons = [
      { label: 'Keep Local', action: () => keepLocal(noteId, toast) },
      { label: 'Use Remote', action: () => useRemote(noteId, remoteUpdates, toast) },
      { label: 'Copy to Clipboard', action: () => copyAndUseRemote(noteId, localNote, remoteUpdates, toast) }
    ];

    buttons.forEach(({ label, action }) => {
      const btn = document.createElement('button');
      btn.textContent = label;
      btn.style.cssText = `
        padding: 6px 12px;
        border: none;
        background: #000;
        color: #ffc107;
        border-radius: 3px;
        cursor: pointer;
        font-size: 12px;
        font-weight: 500;
        flex: 1;
      `;
      btn.addEventListener('click', action);
      buttonContainer.appendChild(btn);
    });

    toast.appendChild(buttonContainer);
    document.body.appendChild(toast);

    // Auto-resolve to "Use Remote" after 10 seconds
    const autoResolveTimeout = setTimeout(() => {
      if (toast.parentNode) {
        useRemote(noteId, remoteUpdates, toast);
      }
    }, 10000);

    toast.dataset.autoResolveTimeout = autoResolveTimeout;
  }

  /**
   * Keep local version (broadcast local changes)
   * @param {string} noteId - Note ID
   * @param {HTMLElement} toast - Toast element
   */
  function keepLocal(noteId, toast) {
    broadcastChange('noteUpdated', noteId, notes[noteId]);
    toast.remove();
    showSuccessToast('Kept local version');
  }

  /**
   * Use remote version (apply remote changes)
   * @param {string} noteId - Note ID
   * @param {Object} remoteUpdates - Remote updates
   * @param {HTMLElement} toast - Toast element
   */
  function useRemote(noteId, remoteUpdates, toast) {
    Object.assign(notes[noteId], remoteUpdates);
    updateNoteDOM(noteId);
    saveNotes();
    toast.remove();
    showSuccessToast('Applied remote version');
  }

  /**
   * Copy local content to clipboard and use remote version
   * @param {string} noteId - Note ID
   * @param {Object} localNote - Local note data
   * @param {Object} remoteUpdates - Remote updates
   * @param {HTMLElement} toast - Toast element
   */
  async function copyAndUseRemote(noteId, localNote, remoteUpdates, toast) {
    try {
      const textContent = localNote.html || localNote.content || '';
      await navigator.clipboard.writeText(textContent);
      
      Object.assign(notes[noteId], remoteUpdates);
      updateNoteDOM(noteId);
      saveNotes();
      toast.remove();
      showSuccessToast('Local content copied to clipboard, applied remote version');
    } catch (error) {
      console.error('[StickyNotes] Clipboard copy failed:', error);
      showWarningToast('Failed to copy to clipboard');
    }
  }

  /**
   * Update note DOM without full re-render
   * @param {string} noteId - Note ID
   */
  function updateNoteDOM(noteId) {
    const noteEl = document.querySelector(`[data-note-id="${noteId}"]`);
    if (!noteEl) return;

    const note = notes[noteId];
    const editor = noteEl.querySelector('.exl-hl-note-editor');
    const titleInput = noteEl.querySelector('.exl-hl-note-title-input');

    if (editor && note.html) {
      editor.innerHTML = sanitizeHTML(note.html);
    }
    if (titleInput && note.title) {
      titleInput.value = note.title;
    }
  }

  /**
   * Initialize IntersectionObserver for lazy-loading images
   */
  function initLazyLoadObserver() {
    if ('IntersectionObserver' in window) {
      lazyLoadObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            const img = entry.target;
            if (img.dataset.src) {
              img.src = img.dataset.src;
              img.removeAttribute('data-src');
              img.classList.remove('exl-lazy-img');
              lazyLoadObserver.unobserve(img);
            }
          }
        });
      }, {
        rootMargin: '200px' // Load images 200px before they enter viewport
      });
      
      console.log('[StickyNotes] Lazy-load observer initialized');
    }
  }

  /**
   * Setup virtual scrolling for large number of notes
   */
  function setupVirtualScrolling() {
    stopVirtualScrolling();
    // Calculate visible range based on viewport
    updateVisibleNotes();

    // Throttled passive scroll handler so Chrome's compositor thread is never blocked
    virtualScrollHandler = throttle(() => {
      updateVisibleNotes();
    }, 100);

    window.addEventListener('scroll', virtualScrollHandler, { passive: true });
  }

  /**
   * Update which notes are visible and should be rendered
   */
  function updateVisibleNotes() {
    const viewportTop = window.scrollY;
    const viewportBottom = viewportTop + window.innerHeight;
    const newVisibleIds = new Set();

    Object.values(notes).forEach(note => {
      const noteTop = note.position.y;
      const noteBottom = noteTop + (note.size?.height || 200);

      // Check if note is in viewport with buffer
      if (noteBottom >= viewportTop - 500 && noteTop <= viewportBottom + 500) {
        newVisibleIds.add(note.id);
      }
    });

    // Render newly visible notes
    newVisibleIds.forEach(noteId => {
      if (!visibleNoteIds.has(noteId)) {
        renderNote(notes[noteId]);
      }
    });

    // Remove notes that are no longer visible
    visibleNoteIds.forEach(noteId => {
      if (!newVisibleIds.has(noteId)) {
        const noteEl = document.querySelector(`[data-note-id="${noteId}"]`);
        if (noteEl) {
          noteEl.style.display = 'none'; // Hide instead of removing for performance
        }
      }
    });

    visibleNoteIds = newVisibleIds;
  }

  /**
   * Throttle function
   * @param {Function} func - Function to throttle
   * @param {number} wait - Wait time in milliseconds
   * @returns {Function} Throttled function
   */
  function throttle(func, wait) {
    let timeout = null;
    let lastRan = 0;

    return function(...args) {
      const now = Date.now();
      
      if (!lastRan || now - lastRan >= wait) {
        func.apply(this, args);
        lastRan = now;
      } else {
        clearTimeout(timeout);
        timeout = setTimeout(() => {
          func.apply(this, args);
          lastRan = Date.now();
        }, wait - (now - lastRan));
      }
    };
  }

  /**
   * Show success toast
   * @param {string} message - Success message
   */
  function showSuccessToast(message) {
    const toast = document.createElement('div');
    toast.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: #51cf66;
      color: white;
      padding: 12px 24px;
      border-radius: 4px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.2);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 14px;
      z-index: 2147483647;
    `;
    toast.textContent = message;
    document.body.appendChild(toast);

    setTimeout(() => {
      if (toast.parentNode) {
        toast.remove();
      }
    }, 3000);
  }

  /**
   * Show warning toast
   * @param {string} message - Warning message
   */
  function showWarningToast(message) {
    const toast = document.createElement('div');
    toast.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: #ff6b6b;
      color: white;
      padding: 12px 24px;
      border-radius: 4px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.2);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 14px;
      z-index: 2147483647;
    `;
    toast.textContent = message;
    document.body.appendChild(toast);

    setTimeout(() => {
      if (toast.parentNode) {
        toast.remove();
      }
    }, 3000);
  }

  function isLocalDbAvailable() {
    return typeof LocalDb !== 'undefined' && typeof LocalDb.getAllNotes === 'function';
  }

  function getPersistenceContext() {
    const layerId = typeof LayerManager !== 'undefined' 
      ? LayerManager.getActiveLayerId() 
      : 'default';
    return {
      layerId,
      pageUrl: window.location.href
    };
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
    const layerId = typeof LayerManager !== 'undefined' 
      ? LayerManager.getActiveLayerId() 
      : 'default';
    return `${STORAGE_PREFIX}v${STORAGE_VERSION}_${layerId}_${window.location.href}`;
  }

  /**
   * Get old-format storage key (for backward compatibility)
   */
  function getOldStorageKey() {
    const layerId = typeof LayerManager !== 'undefined' 
      ? LayerManager.getActiveLayerId() 
      : 'default';
    return STORAGE_PREFIX + layerId + '_' + window.location.href;
  }

  /**
   * Load notes from storage (with backward compatibility for old format)
   */
  async function loadNotes() {
    const { layerId, pageUrl } = getPersistenceContext();

    if (isLocalDbAvailable()) {
      try {
        const all = await LocalDb.getAllNotes();
        const scoped = all.filter((item) => item.pageUrl === pageUrl && item.layerId === layerId);
        if (scoped.length > 0) {
          notes = scoped.reduce((acc, item) => {
            acc[item.id] = item;
            return acc;
          }, {});
          console.log('[StickyNotes] Loaded', scoped.length, 'notes from LocalDb');
          return;
        }
      } catch (error) {
        console.warn('[StickyNotes] LocalDb load failed, falling back to chrome.storage:', error);
      }
    }

    return new Promise((resolve) => {
      const key = getStorageKey();
      const oldKey = getOldStorageKey();
      
      // Try new format first, then fall back to old format
      chrome.storage.local.get([key, oldKey], async (result) => {
        if (chrome.runtime.lastError) {
          console.error('[StickyNotes] Error loading notes:', chrome.runtime.lastError);
          notes = {};
          resolve();
          return;
        }
        
        // Prefer new format, fall back to old format
        notes = result[key] || result[oldKey] || {};
        
        if (result[oldKey] && !result[key]) {
          console.log('[StickyNotes] Loaded notes from old format, migration will handle upgrade');
        }

        if (isLocalDbAvailable() && Object.keys(notes).length > 0) {
          try {
            await persistNotesToLocalDb();
            console.log('[StickyNotes] Migrated notes to LocalDb');
          } catch (error) {
            console.warn('[StickyNotes] Failed to migrate notes to LocalDb:', error);
          }
        }
        
        console.log('[StickyNotes] Loaded', Object.keys(notes).length, 'notes');
        resolve();
      });
    });
  }

  /**
   * Save notes to storage
   */
  async function saveNotes() {
    if (isLocalDbAvailable()) {
      try {
        await persistNotesToLocalDb();
        console.log('[StickyNotes] Saved', Object.keys(notes).length, 'notes to LocalDb');
        return;
      } catch (error) {
        console.warn('[StickyNotes] LocalDb save failed, falling back to chrome.storage:', error);
      }
    }

    return new Promise((resolve) => {
      const key = getStorageKey();
      chrome.storage.local.set({ [key]: notes }, () => {
        if (chrome.runtime.lastError) {
          console.error('[StickyNotes] Error saving notes:', chrome.runtime.lastError);
        } else {
          console.log('[StickyNotes] Saved', Object.keys(notes).length, 'notes');
        }
        resolve();
      });
    });
  }

  async function persistNotesToLocalDb() {
    const { layerId, pageUrl } = getPersistenceContext();
    const incomingIds = Object.keys(notes);
    const existing = await LocalDb.getAllNotes();
    const scopedExisting = existing.filter((item) => item.pageUrl === pageUrl && item.layerId === layerId);
    const staleIds = scopedExisting.map((item) => item.id).filter((id) => !incomingIds.includes(id));

    await Promise.all(staleIds.map((id) => LocalDb.deleteNote(id)));

    await Promise.all(incomingIds.map((id) => {
      const record = notes[id] || {};
      return LocalDb.putNote({
        ...record,
        id,
        pageUrl,
        layerId,
        updatedAt: record.lastModified || record.timestamp || Date.now()
      });
    }));
  }

  async function hasSavedNotesForCurrentUrl() {
    try {
      const key = getStorageKey();
      const oldKey = getOldStorageKey();
      const res = await new Promise((resolve) => {
        chrome.storage.local.get([key, oldKey], (result) => resolve(result || {}));
      });
      const existing = res[key] || res[oldKey] || {};
      return Object.keys(existing).length > 0;
    } catch (_) {
      return false;
    }
  }

  /**
   * Create a new sticky note (Enhanced with rich text support)
   */
  async function createNote(options = {}) {
    if (!isInitialized) {
      await init();
    }
    const {
      colorId,
      title = '',
      content = '',
      html = '',
      x: optX,
      y: optY,
      pinMode = 'viewport',
      pinAnchor = null
    } = options || {};
    const noteId = 'note_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);

    const palette = getNoteColors();
    const fallbackColorId = resolveNoteColorId(palette[0]?.id || NOTE_COLORS_DEFAULT[0].id);
    const defaultColorId = colorId ? resolveNoteColorId(colorId) : fallbackColorId;
    
    const defaultX = Math.max(16, Math.round(window.innerWidth / 2 - DEFAULT_NOTE_WIDTH / 2));
    const defaultY = Math.max(64, Math.round(window.innerHeight / 2 - DEFAULT_NOTE_HEIGHT / 2));
    const x = typeof optX === 'number' && Number.isFinite(optX)
      ? Math.max(8, Math.min(Math.round(optX), window.innerWidth - MIN_NOTE_WIDTH - 8))
      : defaultX;
    const y = typeof optY === 'number' && Number.isFinite(optY)
      ? Math.max(16, Math.min(Math.round(optY), window.innerHeight - MIN_NOTE_HEIGHT - 8))
      : defaultY;

    const plainText = String(content || '');
    const safeHtml = html ? sanitizeHTML(html) : '';

    const note = {
      id: noteId,
      title: String(title || ''),
      content: plainText,
      html: safeHtml,
      color: defaultColorId,
      position: { x, y },
      size: { width: DEFAULT_NOTE_WIDTH, height: DEFAULT_NOTE_HEIGHT },
      pinMode: pinMode === 'element' ? 'element' : 'viewport',
      pinAnchor: pinMode === 'element' ? pinAnchor : null,
      isCollapsed: false,
      isHidden: false,
      timestamp: Date.now(),
      lastModified: Date.now(),
      lastLocalEdit: Date.now(),
      zIndex: ++highestZIndex,
      layerId: getPersistenceContext().layerId,
      pageUrl: getPersistenceContext().pageUrl
    };

    notes[noteId] = note;
    
    // Check storage quota before saving
    if (typeof StorageQuotaManager !== 'undefined') {
      const noteSize = StorageQuotaManager.estimateSize(note);
      const canStore = await StorageQuotaManager.canStoreNote(noteSize);
      if (!canStore) {
        delete notes[noteId];
        showWarningToast('Storage limit reached. Cannot create new note.');
        return null;
      }
    }

    if (typeof LayerManager !== 'undefined' && typeof LayerManager.ensurePersisted === 'function') {
      await LayerManager.ensurePersisted();
    }
    syncActiveNoteListeners();
    await saveNotes();
    renderNote(note);
    const noteEl = document.querySelector(`[data-note-id="${noteId}"]`);
    if (typeof PenaV2 !== 'undefined') {
      PenaV2.recordCapability?.('thought-anchored');
      if (noteEl && !options.skipUnfoldReward) {
        const resolvedBg = palette.find((c) => c.id === defaultColorId)?.bg || '#fbbf24';
        PenaV2.reward?.({
          type: 'note-unfold',
          entityId: noteId,
          sourceRect: options.sourceRect || null,
          targetEl: noteEl,
          color: resolvedBg
        });
      }
    }
    const createdEl = noteEl?.querySelector('.exl-hl-note-editor');
    if (createdEl && typeof createdEl.focus === 'function') {
      createdEl.focus();
    }
    
    // Broadcast creation to other tabs
    broadcastChange('noteCreated', noteId, note);

    console.log('[StickyNotes] Created note:', noteId);
    return noteId;
  }

  /**
   * Update note content (Enhanced with HTML support)
   */
  async function updateNote(noteId, html, plainText = '') {
    if (notes[noteId]) {
      notes[noteId].html = sanitizeHTML(html);
      notes[noteId].content = plainText; // Backward compatibility
      notes[noteId].timestamp = Date.now();
      notes[noteId].lastModified = Date.now();
      notes[noteId].lastLocalEdit = Date.now();
      
      await saveNotes();
      
      // Broadcast update to other tabs
      broadcastChange('noteUpdated', noteId, {
        html: notes[noteId].html,
        content: notes[noteId].content,
        lastModified: notes[noteId].lastModified
      });
    }
  }

  /**
   * Update note title
   * @param {string} noteId - Note ID
   * @param {string} title - New title
   */
  async function updateNoteTitle(noteId, title) {
    if (notes[noteId]) {
      notes[noteId].title = title;
      notes[noteId].lastModified = Date.now();
      notes[noteId].lastLocalEdit = Date.now();
      
      await saveNotes();
      broadcastChange('noteUpdated', noteId, { title, lastModified: notes[noteId].lastModified });
    }
  }

  /**
   * Toggle note collapsed state
   * @param {string} noteId - Note ID
   */
  async function toggleNoteCollapse(noteId) {
    if (notes[noteId]) {
      notes[noteId].isCollapsed = !notes[noteId].isCollapsed;
      notes[noteId].lastModified = Date.now();
      
      const noteEl = document.querySelector(`[data-note-id="${noteId}"]`);
      if (noteEl) {
        noteEl.classList.toggle('exl-hl-note-collapsed', notes[noteId].isCollapsed);
        positionOptionsDock(noteEl);
      }
      
      await saveNotes();
      broadcastChange('noteUpdated', noteId, { isCollapsed: notes[noteId].isCollapsed });
    }
  }

  /**
   * Toggle note hidden state
   * @param {string} noteId - Note ID
   */
  async function toggleNoteHidden(noteId) {
    if (notes[noteId]) {
      notes[noteId].isHidden = !notes[noteId].isHidden;
      notes[noteId].lastModified = Date.now();
      
      const noteEl = document.querySelector(`[data-note-id="${noteId}"]`);
      if (noteEl) {
        noteEl.style.display = notes[noteId].isHidden ? 'none' : 'block';
      }
      
      await saveNotes();
      broadcastChange('noteUpdated', noteId, { isHidden: notes[noteId].isHidden });
      return notes[noteId].isHidden;
    }
    return null;
  }

  /**
   * Unhide and focus a sticky note on the page
   * @param {string} noteId - Note ID
   */
  async function showNote(noteId) {
    if (!notes[noteId]) return false;
    if (notes[noteId].isHidden) {
      notes[noteId].isHidden = false;
      notes[noteId].lastModified = Date.now();
      await saveNotes();
      broadcastChange('noteUpdated', noteId, { isHidden: false });
    }
    let noteEl = document.querySelector(`[data-note-id="${noteId}"]`);
    if (!noteEl) {
      renderNote(notes[noteId]);
      noteEl = document.querySelector(`[data-note-id="${noteId}"]`);
    }
    if (noteEl) {
      noteEl.style.display = 'block';
      noteEl.style.visibility = '';
      highestZIndex += 1;
      noteEl.style.zIndex = String(highestZIndex);
      syncPinnedNotePosition(notes[noteId], noteEl);
    }
    return true;
  }

  /**
   * Scroll pinned container and/or page viewport to bring a sticky note into view
   */
  async function scrollToNote(noteId) {
    const shown = await showNote(noteId);
    if (!shown) return false;
    const note = notes[noteId];
    const noteEl = document.querySelector(`[data-note-id="${noteId}"]`);
    if (!note || !noteEl) return false;

    if (note.pinMode === 'element' && note.pinAnchor) {
      const anchor = note.pinAnchor;
      if (anchor.isDocument || !anchor.selector) {
        window.scrollTo({
          left: Math.max(0, anchor.offsetX - 80),
          top: Math.max(0, anchor.offsetY - 120),
          behavior: 'smooth'
        });
      } else {
        let container = null;
        try { container = document.querySelector(anchor.selector); } catch (_) {}
        if (container) {
          container.scrollIntoView({ behavior: 'auto', block: 'center', inline: 'nearest' });
          const targetScrollLeft = Math.max(0, anchor.offsetX - Math.round(container.clientWidth * 0.25));
          const targetScrollTop = Math.max(0, anchor.offsetY - Math.round(container.clientHeight * 0.25));
          if (typeof container.scrollTo === 'function') {
            container.scrollTo({ left: targetScrollLeft, top: targetScrollTop, behavior: 'smooth' });
          } else {
            container.scrollLeft = targetScrollLeft;
            container.scrollTop = targetScrollTop;
          }
        }
      }
      // Keep syncing position across smooth-scroll frames
      syncPinnedNotePosition(note, noteEl);
      setTimeout(() => syncPinnedNotePosition(note, noteEl), 120);
      setTimeout(() => syncPinnedNotePosition(note, noteEl), 380);
    }

    noteEl.classList.remove('exl-hl-note-pulse');
    void noteEl.offsetWidth;
    noteEl.classList.add('exl-hl-note-pulse');
    setTimeout(() => noteEl.classList.remove('exl-hl-note-pulse'), 1500);
    return true;
  }

  function removeNoteLocally(noteId) {
    const noteEl = document.querySelector(`[data-note-id="${noteId}"]`);
    if (noteEl) noteEl.remove();
    if (notes[noteId]) delete notes[noteId];
    syncActiveNoteListeners();
  }

  /**
   * Focus a sticky note (unhiding if needed)
   * @param {string} noteId - Note ID
   */
  async function focusNote(noteId) {
    const shown = await showNote(noteId);
    if (!shown) return false;
    const noteEl = document.querySelector(`[data-note-id="${noteId}"]`);
    const editor = noteEl?.querySelector('.exl-note-content, [contenteditable="true"]');
    if (editor && typeof editor.focus === 'function') {
      editor.focus();
    }
    return true;
  }

  /**
   * Sanitize HTML to prevent XSS attacks
   * @param {string} html - HTML string to sanitize
   * @returns {string} Sanitized HTML
   */
  function sanitizeHTML(html) {
    if (typeof DOMPurify !== 'undefined') {
      return DOMPurify.sanitize(html, {
        ALLOWED_TAGS: ['b', 'i', 'u', 'a', 'ul', 'ol', 'li', 'br', 'p', 'img', 'strong', 'em'],
        ALLOWED_ATTR: ['href', 'target', 'src', 'alt', 'data-src', 'class'],
        ALLOWED_CLASSES: {
          img: ['exl-lazy-img']
        }
      });
    }
    
    // Fallback: basic sanitization
    const temp = document.createElement('div');
    temp.textContent = html;
    return temp.innerHTML;
  }

  /**
   * Update note color
   */
  async function updateNoteColor(noteId, colorId) {
    if (notes[noteId]) {
      const resolvedColorId = resolveNoteColorId(colorId);
      notes[noteId].color = resolvedColorId;
      notes[noteId].timestamp = Date.now();
      notes[noteId].lastModified = Date.now();
      await saveNotes();
      
      // Update DOM
      const noteEl = document.querySelector(`[data-note-id="${noteId}"]`);
      if (noteEl) {
        applyNoteColor(noteEl, resolvedColorId);
        
        // Update selected state
        noteEl.querySelectorAll('.exl-hl-note-color-chip').forEach(chip => {
          if (chip.dataset.colorId === resolvedColorId) {
            chip.classList.add('exl-hl-selected');
          } else {
            chip.classList.remove('exl-hl-selected');
          }
        });
      }
      
      // Broadcast update
      broadcastChange('noteUpdated', noteId, { color: resolvedColorId, lastModified: notes[noteId].lastModified });
    }
  }

  /**
   * Update note position
   */
  async function updateNotePosition(noteId, x, y) {
    if (notes[noteId]) {
      notes[noteId].position = { x, y };
      notes[noteId].timestamp = Date.now();
      notes[noteId].lastModified = Date.now();
      await saveNotes();
      
      // Broadcast update (debounced to avoid too many messages during drag)
      broadcastChange('noteUpdated', noteId, { position: { x, y } });
    }
  }

  /**
   * Update note size
   * @param {string} noteId - Note ID
   * @param {number} width - New width
   * @param {number} height - New height
   */
  async function updateNoteSize(noteId, width, height) {
    if (notes[noteId]) {
      notes[noteId].size = { width, height };
      notes[noteId].lastModified = Date.now();
      await saveNotes();
      
      broadcastChange('noteUpdated', noteId, { size: { width, height } });
    }
  }

  /**
   * Delete note
   */
  async function deleteNote(noteId) {
    const noteEl = document.querySelector(`[data-note-id="${noteId}"]`);
    if (noteEl) {
      noteEl.remove();
    }

    delete notes[noteId];
    await saveNotes();
    
    // Broadcast deletion before potentially closing channel when last note is removed
    broadcastChange('noteDeleted', noteId);
    syncActiveNoteListeners();
    
    console.log('[StickyNotes] Deleted note:', noteId);
  }

  /**
   * Render all notes
   */
  function renderNotes() {
    Object.values(notes).forEach(note => {
      renderNote(note);
    });
  }

  /**
   * Render a single note (Enhanced with rich text editor)
   */
  function renderNote(note) {
    // Check if already rendered
    if (document.querySelector(`[data-note-id="${note.id}"]`)) {
      return;
    }

    // Check if note should be hidden
    if (note.isHidden) {
      return;
    }

    const noteEl = document.createElement('div');
    const resolvedColorId = resolveNoteColorId(note.color);
    note.color = resolvedColorId;
    noteEl.className = 'exl-hl-note' + (note.isCollapsed ? ' exl-hl-note-collapsed' : '');
    noteEl.dataset.noteId = note.id;
    noteEl.dataset.pinMode = note.pinMode === 'element' ? 'element' : 'viewport';
    noteEl.style.left = (note.position?.x ?? 40) + 'px';
    noteEl.style.top = (note.position?.y ?? 80) + 'px';
    noteEl.style.zIndex = note.zIndex || highestZIndex;

    // Update highest z-index
    if (note.zIndex > highestZIndex) {
      highestZIndex = note.zIndex;
    }

    // =========================================================================
    // 1. Detached Dark-Glass Sticky Note Options Dock (matches Popup Bar v2)
    // =========================================================================
    const optionsDock = document.createElement('div');
    optionsDock.className = 'exl-hl-note-options';
    optionsDock.setAttribute('data-ui-chrome', 'true');

    const optionsRow = document.createElement('div');
    optionsRow.className = 'exl-hl-note-options-row';

    // Drag grip
    const dragGrip = document.createElement('div');
    dragGrip.className = 'exl-hl-note-drag-grip';
    dragGrip.title = 'Drag sticky note';
    dragGrip.innerHTML = SN_ICONS.grip;
    optionsRow.appendChild(dragGrip);

    // Popup-Bar-style inline expandable swatch palette
    const swatchWrap = document.createElement('div');
    swatchWrap.className = 'exl-hl-note-swatch-wrap';

    const swatchTrigger = document.createElement('button');
    swatchTrigger.type = 'button';
    swatchTrigger.className = 'exl-hl-swatch-trigger';
    swatchTrigger.title = 'Expand color swatches';
    swatchTrigger.setAttribute('aria-label', 'Expand color swatches');
    swatchTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleColorPicker(note.id);
    });
    swatchWrap.appendChild(swatchTrigger);

    const colorPicker = document.createElement('div');
    colorPicker.className = 'exl-hl-note-colors';
    getNoteColors().forEach(color => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'exl-hl-note-color-chip';
      chip.dataset.colorId = color.id;
      chip.title = color.name;
      chip.style.background = color.rgb;
      if (color.id === resolvedColorId) {
        chip.classList.add('exl-hl-selected');
      }
      chip.addEventListener('click', (e) => {
        e.stopPropagation();
        updateNoteColor(note.id, color.id);
        optionsDock.classList.remove('is-swatches-open');
        positionOptionsDock(noteEl);
      });
      colorPicker.appendChild(chip);
    });
    swatchWrap.appendChild(colorPicker);
    optionsRow.appendChild(swatchWrap);

    const vdiv = document.createElement('span');
    vdiv.className = 'exl-hl-note-vdiv';
    optionsRow.appendChild(vdiv);

    // Header action controls (Popup Bar SVG icon buttons)
    const controls = document.createElement('div');
    controls.className = 'exl-hl-note-controls';

    // Pin Mode Toggle (Floating on Viewport vs Pin to Scrollable Area/Page)
    const isPinned = note.pinMode === 'element';
    const pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.className = 'exl-hl-note-control-btn exl-hl-note-pin-btn' + (isPinned ? ' is-active-mode' : '');
    pinBtn.innerHTML = SN_ICONS.pin;
    pinBtn.title = isPinned
      ? 'Pinned to scrollable area/page (click to switch to Floating)'
      : 'Floating on screen (click to Pin to scrollable area/page)';
    pinBtn.setAttribute('aria-label', 'Toggle pin to scrollable area');
    pinBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleNotePinMode(note.id);
    });

    // Link to Highlight button (#9)
    const linkHlBtn = document.createElement('button');
    linkHlBtn.type = 'button';
    linkHlBtn.className = 'exl-hl-note-control-btn exl-hl-note-link-hl';
    linkHlBtn.innerHTML = SN_ICONS.linkHl;
    linkHlBtn.title = 'Attach this note to an existing highlight on the page';
    linkHlBtn.setAttribute('aria-label', 'Attach note to highlight');
    linkHlBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      startHighlightPickerForNote(note.id, noteEl);
    });

    // Collapse button
    const collapseBtn = document.createElement('button');
    collapseBtn.type = 'button';
    collapseBtn.className = 'exl-hl-note-control-btn exl-hl-note-collapse-btn';
    collapseBtn.innerHTML = note.isCollapsed ? SN_ICONS.chevronDown : SN_ICONS.chevronUp;
    collapseBtn.title = note.isCollapsed ? 'Expand' : 'Collapse';
    collapseBtn.setAttribute('aria-label', note.isCollapsed ? 'Expand' : 'Collapse');
    collapseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleNoteCollapse(note.id);
      const collapsed = Boolean(notes[note.id]?.isCollapsed);
      collapseBtn.innerHTML = collapsed ? SN_ICONS.chevronDown : SN_ICONS.chevronUp;
      collapseBtn.title = collapsed ? 'Expand' : 'Collapse';
      if (collapsed) {
        collapseBtn.blur();
      }
    });

    // Hide button
    const hideBtn = document.createElement('button');
    hideBtn.type = 'button';
    hideBtn.className = 'exl-hl-note-control-btn exl-hl-note-hide-btn';
    hideBtn.innerHTML = SN_ICONS.eyeOff;
    hideBtn.title = 'Hide note';
    hideBtn.setAttribute('aria-label', 'Hide note');
    hideBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleNoteHidden(note.id);
    });

    // Delete button
    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'exl-hl-note-control-btn exl-hl-note-delete';
    deleteBtn.innerHTML = SN_ICONS.trash;
    deleteBtn.title = 'Delete note';
    deleteBtn.setAttribute('aria-label', 'Delete note');
    deleteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (confirm('Delete this note?')) {
        deleteNote(note.id);
      }
    });

    controls.appendChild(pinBtn);
    controls.appendChild(linkHlBtn);
    controls.appendChild(collapseBtn);
    controls.appendChild(hideBtn);
    controls.appendChild(deleteBtn);
    optionsRow.appendChild(controls);

    // Formatting toolbar (grouped inside detached Options Dock, expands on hover/focus)
    const toolbar = document.createElement('div');
    toolbar.className = 'exl-hl-note-toolbar';

    const toolbarButtons = [
      { command: 'bold', icon: SN_ICONS.bold, title: 'Bold' },
      { command: 'italic', icon: SN_ICONS.italic, title: 'Italic' },
      { command: 'underline', icon: SN_ICONS.underline, title: 'Underline' },
      { command: 'insertUnorderedList', icon: SN_ICONS.list, title: 'Bullet List' },
      { command: 'createLink', icon: SN_ICONS.link, title: 'Insert Link' },
      { command: 'removeFormat', icon: SN_ICONS.clearFormat, title: 'Remove Format' }
    ];

    toolbarButtons.forEach(({ command, icon, title }) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'exl-hl-note-toolbar-btn';
      btn.innerHTML = icon;
      btn.title = title;
      btn.setAttribute('aria-label', title);
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        
        if (command === 'createLink') {
          const url = prompt('Enter URL:');
          if (url) {
            document.execCommand(command, false, url);
          }
        } else {
          document.execCommand(command, false, null);
        }
        
        const editor = noteEl.querySelector('.exl-hl-note-editor');
        if (editor) {
          updateNote(note.id, editor.innerHTML, editor.textContent);
        }
      });
      toolbar.appendChild(btn);
    });

    optionsDock.appendChild(optionsRow);
    optionsDock.appendChild(toolbar);

    // =========================================================================
    // 2. Sticky Note Content Card (Title + Body + Resize Handle; Anchor = top-left)
    // =========================================================================
    const contentCard = document.createElement('div');
    contentCard.className = 'exl-hl-note-content';
    const w = Math.max(MIN_NOTE_WIDTH, note.size?.width || DEFAULT_NOTE_WIDTH);
    const h = Math.max(MIN_NOTE_HEIGHT, note.size?.height || DEFAULT_NOTE_HEIGHT);
    contentCard.style.width = `${w}px`;
    contentCard.style.height = `${h}px`;

    const titleBar = document.createElement('div');
    titleBar.className = 'exl-hl-note-title-bar';

    const titleInput = document.createElement('input');
    titleInput.type = 'text';
    titleInput.className = 'exl-hl-note-title-input';
    titleInput.placeholder = 'Untitled';
    titleInput.value = note.title || '';
    titleInput.addEventListener('input', (e) => {
      updateNoteTitle(note.id, e.target.value);
    });
    titleInput.addEventListener('mousedown', (e) => e.stopPropagation());
    titleBar.appendChild(titleInput);

    // Note body (collapsed visibility driven purely by CSS so hover-peek works cleanly)
    const body = document.createElement('div');
    body.className = 'exl-hl-note-body';

    // ContentEditable editor
    const editor = document.createElement('div');
    editor.className = 'exl-hl-note-editor';
    editor.contentEditable = 'true';
    editor.setAttribute('data-placeholder', 'Type your note here...');
    
    if (note.html) {
      editor.innerHTML = sanitizeHTML(note.html);
    } else if (note.content) {
      editor.textContent = note.content;
    }

    editor.addEventListener('input', () => {
      updateNote(note.id, editor.innerHTML, editor.textContent);
    });

    editor.addEventListener('paste', (e) => {
      handlePaste(e, note.id, editor);
    });

    if (typeof NoteKeyboardBlocker !== 'undefined') {
      editor.addEventListener('focus', () => {
        NoteKeyboardBlocker.blockShortcutsForElement(editor);
        positionOptionsDock(noteEl);
      });
      editor.addEventListener('blur', () => {
        NoteKeyboardBlocker.unblockShortcutsForElement(editor);
      });
      titleInput.addEventListener('focus', () => {
        NoteKeyboardBlocker.blockShortcutsForElement(titleInput);
        positionOptionsDock(noteEl);
      });
      titleInput.addEventListener('blur', () => {
        NoteKeyboardBlocker.unblockShortcutsForElement(titleInput);
      });
    }

    body.appendChild(editor);

    // Resize handle
    const resizeHandle = document.createElement('div');
    resizeHandle.className = 'exl-hl-note-resize-handle';
    resizeHandle.addEventListener('mousedown', (e) => startResize(e, note.id));

    contentCard.appendChild(titleBar);
    contentCard.appendChild(body);
    contentCard.appendChild(resizeHandle);

    noteEl.appendChild(optionsDock);
    noteEl.appendChild(contentCard);

    applyNoteColor(noteEl, resolvedColorId);

    // Drag from either Options Dock row or Title Bar
    optionsRow.addEventListener('mousedown', startDrag);
    titleBar.addEventListener('mousedown', startDrag);

    // Reposition options dock on hover so expanded toolbar never clips page edges
    noteEl.addEventListener('mouseenter', () => {
      requestAnimationFrame(() => positionOptionsDock(noteEl));
    });

    document.body.appendChild(noteEl);
    syncPinnedNotePosition(note, noteEl);
    requestAnimationFrame(() => positionOptionsDock(noteEl));

    if (lazyLoadObserver) {
      const images = editor.querySelectorAll('img[data-src]');
      images.forEach(img => {
        img.classList.add('exl-lazy-img');
        lazyLoadObserver.observe(img);
      });
    }
  }

  function toggleColorPicker(noteId) {
    const noteEl = document.querySelector(`[data-note-id="${noteId}"]`);
    if (!noteEl) return;
    const optionsDock = noteEl.querySelector('.exl-hl-note-options');
    if (optionsDock) {
      optionsDock.classList.toggle('is-swatches-open');
      requestAnimationFrame(() => positionOptionsDock(noteEl));
    }
  }

  /**
   * Handle paste event (support image paste)
   * @param {ClipboardEvent} e - Paste event
   * @param {string} noteId - Note ID
   * @param {HTMLElement} editor - Editor element
   */
  async function handlePaste(e, noteId, editor) {
    const items = e.clipboardData?.items;
    if (!items) return;

    for (const item of items) {
      if (item.type.indexOf('image') !== -1) {
        e.preventDefault();
        
        const blob = item.getAsFile();
        if (!blob) continue;

        try {
          // Convert to base64
          const reader = new FileReader();
          reader.onload = function(event) {
            const base64 = event.target.result;
            
            // Create image element with lazy loading
            const img = document.createElement('img');
            img.dataset.src = base64;
            img.alt = 'Pasted image';
            img.classList.add('exl-lazy-img');
            img.style.maxWidth = '100%';
            
            // Insert into editor
            const selection = window.getSelection();
            if (selection.rangeCount > 0) {
              const range = selection.getRangeAt(0);
              range.deleteContents();
              range.insertNode(img);
              
              // Move cursor after image
              range.setStartAfter(img);
              range.setEndAfter(img);
              selection.removeAllRanges();
              selection.addRange(range);
            } else {
              editor.appendChild(img);
            }

            // Setup lazy loading
            if (lazyLoadObserver) {
              lazyLoadObserver.observe(img);
            }

            // Update note content
            updateNote(noteId, editor.innerHTML, editor.textContent);
          };
          reader.readAsDataURL(blob);
          
        } catch (error) {
          console.error('[StickyNotes] Image paste failed:', error);
          showWarningToast('Failed to paste image');
        }
        
        break; // Handle only first image
      }
    }
  }

  /**
   * Start dragging a note
   */
  function startDrag(e) {
    if (e.target.closest('button') || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT' ||
        e.target.classList.contains('exl-hl-note-color-chip')) {
      return;
    }

    const noteEl = e.target.closest('.exl-hl-note');
    if (!noteEl) return;

    draggedNote = noteEl;
    const noteId = noteEl.dataset.noteId;

    // Bring to front
    noteEl.style.zIndex = ++highestZIndex;
    notes[noteId].zIndex = highestZIndex;

    const contentEl = noteEl.querySelector('.exl-hl-note-content') || noteEl;
    const rect = contentEl.getBoundingClientRect();
    dragOffset.x = e.clientX - rect.left;
    dragOffset.y = e.clientY - rect.top;

    noteEl.classList.add('exl-hl-dragging');

    document.addEventListener('mousemove', drag);
    document.addEventListener('mouseup', stopDrag);

    e.preventDefault();
  }

  /**
   * Drag note (top-left of sticky-note-content is anchor point)
   */
  function drag(e) {
    if (!draggedNote) return;

    const x = e.clientX - dragOffset.x;
    const y = e.clientY - dragOffset.y;

    const contentEl = draggedNote.querySelector('.exl-hl-note-content') || draggedNote;
    const contentW = contentEl.offsetWidth || DEFAULT_NOTE_WIDTH;
    const contentH = contentEl.offsetHeight || DEFAULT_NOTE_HEIGHT;

    const maxX = Math.max(8, window.innerWidth - contentW - 8);
    const maxY = Math.max(8, window.innerHeight - contentH - 8);

    const finalX = Math.max(8, Math.min(x, maxX));
    const finalY = Math.max(8, Math.min(y, maxY));

    draggedNote.style.left = finalX + 'px';
    draggedNote.style.top = finalY + 'px';
    draggedNote.style.visibility = '';
    positionOptionsDock(draggedNote);
  }

  /**
   * Stop dragging note
   */
  function stopDrag(e) {
    if (!draggedNote) return;

    draggedNote.classList.remove('exl-hl-dragging');

    const noteId = draggedNote.dataset.noteId;
    const x = parseInt(draggedNote.style.left, 10) || 0;
    const y = parseInt(draggedNote.style.top, 10) || 0;

    draggedNote = null;

    document.removeEventListener('mousemove', drag);
    document.removeEventListener('mouseup', stopDrag);

    if (notes[noteId]?.pinMode === 'element') {
      pinNoteToPoint(noteId, x, y);
    } else {
      updateNotePosition(noteId, x, y);
    }
  }

  /**
   * Start resizing a note
   * @param {MouseEvent} e - Mouse event
   * @param {string} noteId - Note ID
   */
  function startResize(e, noteId) {
    e.preventDefault();
    e.stopPropagation();

    const noteEl = document.querySelector(`[data-note-id="${noteId}"]`);
    if (!noteEl) return;

    resizingNote = noteEl;
    const contentEl = noteEl.querySelector('.exl-hl-note-content') || noteEl;
    const rect = contentEl.getBoundingClientRect();
    
    resizeStart = {
      width: rect.width,
      height: rect.height,
      x: e.clientX,
      y: e.clientY
    };

    document.addEventListener('mousemove', resize);
    document.addEventListener('mouseup', stopResize);
  }

  /**
   * Resize note
   * @param {MouseEvent} e - Mouse event
   */
  function resize(e) {
    if (!resizingNote) return;

    const deltaX = e.clientX - resizeStart.x;
    const deltaY = e.clientY - resizeStart.y;

    const newWidth = Math.max(MIN_NOTE_WIDTH, Math.round(resizeStart.width + deltaX));
    const newHeight = Math.max(MIN_NOTE_HEIGHT, Math.round(resizeStart.height + deltaY));

    const contentEl = resizingNote.querySelector('.exl-hl-note-content') || resizingNote;
    contentEl.style.width = newWidth + 'px';
    contentEl.style.height = newHeight + 'px';
    positionOptionsDock(resizingNote);
  }

  /**
   * Stop resizing note
   */
  function stopResize() {
    if (!resizingNote) return;

    const noteId = resizingNote.dataset.noteId;
    const contentEl = resizingNote.querySelector('.exl-hl-note-content') || resizingNote;
    const width = parseInt(contentEl.style.width, 10) || DEFAULT_NOTE_WIDTH;
    const height = parseInt(contentEl.style.height, 10) || DEFAULT_NOTE_HEIGHT;

    updateNoteSize(noteId, width, height);

    resizingNote = null;
    resizeStart = null;

    document.removeEventListener('mousemove', resize);
    document.removeEventListener('mouseup', stopResize);
  }

  /**
   * Get all notes data (for export)
   */
  function getAllNotes() {
    return { [getStorageKey()]: notes };
  }

  /**
   * Import notes data
   */
  async function importNotes(data) {
    const key = getStorageKey();
    if (data[key]) {
      notes = data[key];
      if (Object.keys(notes).length > 0 && typeof LayerManager !== 'undefined' && typeof LayerManager.ensurePersisted === 'function') {
        await LayerManager.ensurePersisted();
      }
      syncActiveNoteListeners();
      await saveNotes();
      renderNotes();
      console.log('[StickyNotes] Imported', Object.keys(notes).length, 'notes');
    }
  }

  /**
   * Cleanup (Enhanced)
   */
  function cleanup() {
    document.querySelectorAll('.exl-hl-note').forEach(note => note.remove());
    notes = {};
    draggedNote = null;
    resizingNote = null;
    highestZIndex = 999998;
    isInitialized = false;
    visibleNoteIds.clear();
    
    // Cleanup keyboard blocker
    if (typeof NoteKeyboardBlocker !== 'undefined' && NoteKeyboardBlocker.cleanup) {
      NoteKeyboardBlocker.cleanup();
    }
    
    // Disconnect observers & scroll listeners
    stopPinnedScrollTracking();
    stopVirtualScrolling();
    if (lazyLoadObserver) {
      lazyLoadObserver.disconnect();
      lazyLoadObserver = null;
    }
    
    // Close broadcast channel
    stopBroadcastChannel();
    
    console.log('[StickyNotes] Cleaned up');
  }

  /**
   * Switch to a different layer (Enhanced)
   * Clears current notes from DOM and loads the new layer's notes
   */
  async function switchLayer() {
    console.log('[StickyNotes] Switching layer...');
    
    // Clear all note elements from DOM
    document.querySelectorAll('.exl-hl-note').forEach(note => note.remove());
    
    // Reset state
    draggedNote = null;
    resizingNote = null;
    visibleNoteIds.clear();
    
    // Load notes for new layer
    await loadNotes();
    
    // Check if virtual scrolling should be enabled
    const noteCount = Object.keys(notes).length;
    virtualScrollEnabled = noteCount > VIRTUAL_SCROLL_THRESHOLD;
    syncActiveNoteListeners();
    
    if (noteCount > 0) {
      if (virtualScrollEnabled) {
        setupVirtualScrolling();
      } else {
        renderNotes();
      }
    }
    
    console.log('[StickyNotes] Layer switched, loaded', noteCount, 'notes');
  }

  /**
   * Reload notes for new URL (Enhanced - called when URL changes in SPA)
   * Clears existing notes from DOM and loads notes for new URL
   */
  async function reloadForNewUrl() {
    console.log('[StickyNotes] Reloading notes for new URL:', window.location.href);
    
    // Clear all note elements from DOM
    document.querySelectorAll('.exl-hl-note').forEach(note => note.remove());
    
    // Reset state
    draggedNote = null;
    resizingNote = null;
    visibleNoteIds.clear();
    
    // Clear current notes object
    notes = {};
    
    // Wait for DOM to be ready before loading and rendering
    const domReady = await waitForDOMReady();
    if (!domReady) {
      console.warn('[StickyNotes] DOM not ready after timeout, proceeding anyway');
    }
    
    // Load notes for new URL
    await loadNotes();
    
    // Check if virtual scrolling should be enabled
    const noteCount = Object.keys(notes).length;
    virtualScrollEnabled = noteCount > VIRTUAL_SCROLL_THRESHOLD;
    syncActiveNoteListeners();
    
    if (noteCount > 0) {
      if (virtualScrollEnabled) {
        setupVirtualScrolling();
      } else {
        renderNotes();
      }
    }
    checkPendingStickyScroll();
    
    console.log('[StickyNotes] Reloaded', noteCount, 'notes for new URL');
  }

  let activeHighlightPicker = null;

  function stopHighlightPicker() {
    if (!activeHighlightPicker) return;
    document.body.classList.remove('pena-hl-picker-active');
    document.removeEventListener('click', activeHighlightPicker.onClick, true);
    document.removeEventListener('keydown', activeHighlightPicker.onKeyDown, true);
    activeHighlightPicker.banner?.remove();
    activeHighlightPicker = null;
  }

  function showOneTimeQuickStampPrompt(anchorEl, message, confirmLabel, onConfirm) {
    document.querySelectorAll('.pena-quick-stamp-prompt').forEach((el) => el.remove());
    const promptEl = document.createElement('div');
    promptEl.className = 'pena-quick-stamp-prompt';
    promptEl.setAttribute('data-ui-chrome', 'true');
    promptEl.style.cssText = [
      'position:fixed',
      'z-index:2147483647',
      'display:flex',
      'align-items:center',
      'gap:8px',
      'padding:8px 11px',
      'border-radius:12px',
      'background:rgba(15,23,42,0.96)',
      'color:#f8fafc',
      'border:1px solid rgba(56,189,248,0.45)',
      'box-shadow:0 14px 32px rgba(0,0,0,0.45)',
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
      'font-size:12px',
      'max-width:340px'
    ].join(';');

    const msgSpan = document.createElement('span');
    msgSpan.textContent = message;
    msgSpan.style.flex = '1';

    const yesBtn = document.createElement('button');
    yesBtn.type = 'button';
    yesBtn.className = 'pena-qsp-confirm';
    yesBtn.textContent = confirmLabel;
    yesBtn.style.cssText = 'border:none;border-radius:7px;background:#e11d48;color:#fff;padding:4px 9px;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap;';

    const keepBtn = document.createElement('button');
    keepBtn.type = 'button';
    keepBtn.className = 'pena-qsp-keep';
    keepBtn.textContent = 'Keep';
    keepBtn.style.cssText = 'border:1px solid rgba(148,163,184,0.35);border-radius:7px;background:rgba(255,255,255,0.08);color:#e2e8f0;padding:4px 8px;font-size:11.5px;font-weight:600;cursor:pointer;white-space:nowrap;';

    const dismiss = () => { try { promptEl.remove(); } catch (_) {} };
    yesBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      dismiss();
      await Promise.resolve(onConfirm?.());
    });
    keepBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      dismiss();
    });

    promptEl.append(msgSpan, yesBtn, keepBtn);
    (document.body || document.documentElement).appendChild(promptEl);

    const rect = anchorEl?.getBoundingClientRect?.();
    const left = rect ? Math.min(Math.max(12, rect.left), window.innerWidth - 352) : 20;
    const top = rect ? Math.min(Math.max(12, rect.bottom + 8), window.innerHeight - 64) : 20;
    promptEl.style.left = `${left}px`;
    promptEl.style.top = `${top}px`;

    setTimeout(dismiss, 10000);
    return promptEl;
  }

  function startHighlightPickerForNote(noteId, noteEl) {
    stopHighlightPicker();
    const note = notes[noteId];
    if (!note) return;

    const existingHighlights = document.querySelectorAll('.exl-hl-highlight[data-highlight-id]');
    if (!existingHighlights.length) {
      alert('No highlights found on this page to attach to.');
      return;
    }

    document.body.classList.add('pena-hl-picker-active');
    if (noteEl) noteEl.style.zIndex = '2147483640';

    const banner = document.createElement('div');
    banner.className = 'pena-hl-picker-banner';
    banner.setAttribute('data-ui-chrome', 'true');
    banner.style.cssText = [
      'padding:6px 10px',
      'background:rgba(14,165,233,0.95)',
      'color:#ffffff',
      'font-size:11.5px',
      'font-weight:600',
      'text-align:center',
      'border-radius:6px 6px 0 0'
    ].join(';');
    banner.textContent = '🖍️ Click any highlighted text on the page to attach this note (click elsewhere or Esc to cancel)';
    const bannerTarget = noteEl?.querySelector('.exl-hl-note-content') || noteEl;
    if (bannerTarget) {
      bannerTarget.insertBefore(banner, bannerTarget.firstChild);
    }

    const extractNotePlainText = (n) => {
      const tmp = document.createElement('div');
      tmp.innerHTML = n.content || '';
      const bodyText = (tmp.textContent || '').trim();
      const titleText = (n.title || '').trim();
      if (titleText && titleText !== 'Untitled Note' && bodyText) return `${titleText}: ${bodyText}`;
      return bodyText || titleText || '';
    };

    const onClick = async (e) => {
      const hlSpan = e.target?.closest?.('.exl-hl-highlight[data-highlight-id]');
      if (!hlSpan) {
        stopHighlightPicker();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      const hlId = hlSpan.dataset.highlightId;
      stopHighlightPicker();

      if (typeof Highlighter !== 'undefined' && typeof Highlighter.updateHighlightNote === 'function') {
        const currentHl = Highlighter.getHighlightById?.(hlId);
        const existingNote = (currentHl?.note || hlSpan.dataset.note || '').trim();
        const stickyText = extractNotePlainText(note);
        const combined = existingNote && stickyText
          ? `${existingNote}\n${stickyText}`
          : (stickyText || existingNote);
        if (combined) {
          await Highlighter.updateHighlightNote(hlId, combined);
          showOneTimeQuickStampPrompt(
            hlSpan,
            'Attached to highlight! Delete the source sticky note?',
            'Delete Sticky',
            () => deleteNote(noteId)
          );
        }
      }
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        stopHighlightPicker();
      }
    };

    activeHighlightPicker = { noteId, banner, onClick, onKeyDown };
    setTimeout(() => {
      document.addEventListener('click', onClick, true);
      document.addEventListener('keydown', onKeyDown, true);
    }, 0);
  }

  async function createNoteFromHighlight({ highlightId, text, note, colorId, anchorRect, sourceRect } = {}) {
    const snippet = String(text || '').trim().slice(0, 48);
    const title = snippet ? `Note: ${snippet}${text && text.length > 48 ? '…' : ''}` : 'Highlight Note';
    const createdId = await createNote({
      title,
      content: String(note || ''),
      colorId,
      sourceRect: sourceRect || null,
      x: anchorRect ? Math.min(Math.max(16, anchorRect.left), window.innerWidth - DEFAULT_NOTE_WIDTH - 16) : undefined,
      y: anchorRect ? Math.min(Math.max(56, anchorRect.top + 12), window.innerHeight - DEFAULT_NOTE_HEIGHT - 16) : undefined
    });
    if (createdId && highlightId) {
      if (typeof PenaV2 !== 'undefined') PenaV2.recordCapability?.('linked-sticky-note');
      const noteEl = document.querySelector(`[data-note-id="${createdId}"]`);
      const anchor = noteEl?.querySelector('.exl-hl-note-content') || noteEl;
      showOneTimeQuickStampPrompt(
        anchor,
        'Sticky note created! Delete the original highlight note?',
        'Delete Note',
        async () => {
          if (typeof Highlighter !== 'undefined' && typeof Highlighter.updateHighlightNote === 'function') {
            await Highlighter.updateHighlightNote(highlightId, '');
          }
        }
      );
    }
    return createdId;
  }

  return {
    init,
    hasSavedNotesForCurrentUrl,
    createNote,
    createNoteFromHighlight,
    startHighlightPickerForNote,
    stopHighlightPicker,
    deleteNote,
    removeNoteLocally,
    getAllNotes,
    importNotes,
    toggleNoteHidden,
    toggleNotePinMode,
    pinNoteToPoint,
    showNote,
    scrollToNote,
    focusNote,
    getPerfStats: () => ({
      pinnedScrollAttached: Boolean(pinnedScrollHandler),
      broadcastActive: Boolean(broadcastChannel),
      virtualScrollAttached: Boolean(virtualScrollHandler),
      noteCount: Object.keys(notes).length
    }),
    cleanup,
    switchLayer,
    reloadForNewUrl
  };
})();

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = StickyNotes;
}
