
// State
let currentTabUrl = '';
let currentNoteId = null; // If editing
let allNotesData = {}; // Cache for 'All Notes' view
let aiAvailable = false;
let suggestionDebounceTimer = null;
let quotaEnforced = true;
let highlightsRenderSeq = 0;
let currentNotesRenderSeq = 0;
let lastNonSettingsTab = 'current';

const HIGHLIGHT_COLOR_MAP = {
  1: 'rgb(191, 229, 255)',
  2: 'rgb(166, 217, 255)',
  3: 'rgb(168, 224, 165)',
  4: 'rgb(255, 238, 163)',
  5: 'rgb(255, 228, 168)',
  6: 'rgb(255, 212, 168)',
  7: 'rgb(255, 199, 194)',
  8: 'rgb(255, 199, 216)',
  9: 'rgb(238, 199, 255)',
  10: 'rgb(212, 207, 255)',
  11: 'rgb(204, 207, 216)'
};

const HIGHLIGHT_VIBRANT_MAP = {
  1: '#0284c7',
  2: '#2563eb',
  3: '#10b981',
  4: '#f59e0b',
  5: '#eab308',
  6: '#f97316',
  7: '#ef4444',
  8: '#ec4899',
  9: '#8b5cf6',
  10: '#6366f1',
  11: '#64748b'
};

// Monochrome Lucide-style SVGs matching Popup Bar v2 (shared/highlighter-overlay.js)
const SP_ICONS = {
  edit: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
  copy: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>',
  paste: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>',
  check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
  trash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>',
  open: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
  eye: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
  locate: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/></svg>',
  sticky: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z"/><path d="M15 3v6h6"/></svg>',
  play: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 3 20 12 6 21 6 3"/></svg>',
  download: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  fullscreen: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>',
  pin: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>'
};

// DOM Elements
const notesListEl = document.getElementById('notes-list');
const allNotesListEl = document.getElementById('all-notes-list');
const editorEl = document.getElementById('editor');
const noteTitleInput = document.getElementById('note-title');
const noteContentInput = document.getElementById('note-content');
const searchInput = document.getElementById('search-notes');
const aiSuggestionBox = document.getElementById('ai-suggestion');
const suggestionTextEl = document.getElementById('suggestion-text');
const storageQuotaToggle = document.getElementById('toggle-storage-quota');

// Initialization
document.addEventListener('DOMContentLoaded', async () => {
  // Check AI
  aiAvailable = await AI.init();
  if (!aiAvailable) {
    document.querySelector('.ai-tools').style.display = 'none';
  }

  setupTabs();
  setupEventListeners();
  await initStorageQuotaToggle();
  await updateCurrentTab();
  
  // Listen for tab updates to refresh the view
  chrome.tabs.onActivated.addListener(updateCurrentTab);
  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status === 'complete' && tab.active) {
      updateCurrentTab();
    }
  });

  // Listen for focus requests from other contexts (e.g., screenshots)
  chrome.runtime.onMessage.addListener((req) => {
    if (req.type === 'SIDEPANEL_FOCUS' || req.type === 'SIDEpanel_FOCUS') {
      focusTab(req.tab || 'captured', req.payload || null);
    }
  });

  // Real-time refresh when captures/highlights/notes change in storage
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    const keys = Object.keys(changes || {});
    if (keys.some(k => k.startsWith('exl_screenshots_v1_'))) {
      if (document.getElementById('tab-captured')?.classList.contains('active')) {
        renderCaptured();
      }
    }
    if (keys.some(k => k.startsWith('exl_recordings_'))) {
      if (document.getElementById('tab-recorded')?.classList.contains('active')) {
        renderRecorded();
      }
    }
    if (keys.some(k => k.startsWith('exl_highlights_') || k.startsWith('exl_layers_') || k.startsWith('exl_active_layer_'))) {
      if (document.getElementById('tab-highlights')?.classList.contains('active')) {
        renderHighlights();
      }
    }
    if (keys.some(k => k.startsWith('exl_notes_') || k.startsWith('exl_layers_') || k.startsWith('exl_active_layer_'))) {
      if (document.getElementById('tab-all')?.classList.contains('active')) {
        renderAllNotes(searchInput?.value || '');
      }
    }
  });

  // Handle initial ?tab= query parameter (used by fallback popup window) or pending session tab
  const initialTab = new URLSearchParams(window.location.search).get('tab');
  if (initialTab) {
    focusTab(initialTab);
  } else if (chrome.storage?.session) {
    try {
      const pending = await chrome.storage.session.get(['penaPendingSidepanelTab', 'penaPendingSidepanelPayload']);
      if (pending?.penaPendingSidepanelTab) {
        focusTab(pending.penaPendingSidepanelTab, pending.penaPendingSidepanelPayload || null);
        chrome.storage.session.remove(['penaPendingSidepanelTab', 'penaPendingSidepanelPayload']).catch(() => {});
      }
    } catch (_) {}
  }
});

async function initStorageQuotaToggle() {
  if (!storageQuotaToggle) return;

  const settings = await safeSyncGet(['exlibris']);
  quotaEnforced = settings?.exlibris?.features?.storageQuotaEnforced !== false;
  storageQuotaToggle.checked = quotaEnforced;

  storageQuotaToggle.addEventListener('change', async (e) => {
    quotaEnforced = e.target.checked;
    const next = settings?.exlibris ? { ...settings.exlibris } : { features: {} };
    next.features = { ...(next.features || {}), storageQuotaEnforced: quotaEnforced };
    await safeSyncSet({ exlibris: next });
  });
}

function safeSyncGet(keys) {
  return new Promise((resolve) => {
    try {
      chrome.storage.sync.get(keys, (result) => {
        if (chrome.runtime?.lastError) {
          console.warn('[Sidepanel] sync.get failed:', chrome.runtime.lastError);
          resolve({});
          return;
        }
        resolve(result || {});
      });
    } catch (error) {
      console.warn('[Sidepanel] sync.get threw:', error);
      resolve({});
    }
  });
}

function safeSyncSet(items) {
  return new Promise((resolve) => {
    try {
      chrome.storage.sync.set(items, () => {
        if (chrome.runtime?.lastError) {
          console.warn('[Sidepanel] sync.set failed:', chrome.runtime.lastError);
          resolve(false);
          return;
        }
        resolve(true);
      });
    } catch (error) {
      console.warn('[Sidepanel] sync.set threw:', error);
      resolve(false);
    }
  });
}

function setupTabs() {
  const tabs = {
    'tab-current': 'content-current',
    'tab-all': 'content-all',
    'tab-highlights': 'content-highlights',
    'tab-bookmarks': 'content-bookmarks',
    'tab-captured': 'content-captured',
    'tab-recorded': 'content-recorded'
  };

  Object.keys(tabs).forEach(tabId => {
    const btn = document.getElementById(tabId);
    if (!btn) return;
    btn.addEventListener('click', () => {
      const name = tabId.replace(/^tab-/, '');
      focusTab(name);
    });
  });

  // Settings icon button in .sp-header-actions toggles Settings view open/closed
  document.getElementById('btn-open-settings')?.addEventListener('click', () => {
    const settingsOpen = document.getElementById('content-settings')?.classList.contains('active');
    if (settingsOpen) {
      focusTab(lastNonSettingsTab || 'current');
    } else {
      focusTab('settings');
    }
  });

  // Walkthrough icon button in .sp-header-actions
  document.getElementById('btn-open-walkthrough')?.addEventListener('click', () => {
    chrome.tabs.create({ url: 'https://sifary.github.io/pena-chrome-extension/walkthrough.html' }).catch(() => {});
  });

  document.getElementById('notes-scope')?.addEventListener('change', () => renderCurrentPageNotes());
  document.getElementById('search-current-notes')?.addEventListener('input', () => renderCurrentPageNotes());
  document.getElementById('sticky-scope')?.addEventListener('change', () => renderAllNotes(searchInput?.value || ''));
  document.getElementById('sticky-layer-filter')?.addEventListener('change', () => renderAllNotes(searchInput?.value || ''));
  document.getElementById('highlights-scope')?.addEventListener('change', () => renderHighlights());
  document.getElementById('highlights-layer-filter')?.addEventListener('change', () => renderHighlights());
  document.getElementById('search-highlights')?.addEventListener('input', () => renderHighlights());
  document.getElementById('bookmarks-scope')?.addEventListener('change', () => renderBookmarks());
  document.getElementById('bookmarks-collection-filter')?.addEventListener('change', () => renderBookmarks());
  document.getElementById('search-bookmarks')?.addEventListener('input', () => renderBookmarks());
  document.getElementById('btn-sp-add-bookmark')?.addEventListener('click', () => quickBookmarkCurrentPageFromSidepanel());
  document.getElementById('btn-sp-new-collection')?.addEventListener('click', () => createCollectionFromSidepanel());
  document.getElementById('captured-scope')?.addEventListener('change', () => renderCaptured());
  document.getElementById('search-captured')?.addEventListener('input', () => renderCaptured());
  document.getElementById('recorded-scope')?.addEventListener('change', () => renderRecorded());
  document.getElementById('search-recorded')?.addEventListener('input', () => renderRecorded());

  // Shots tab capture buttons (#11)
  document.querySelectorAll('[data-sp-capture]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const mode = btn.dataset.spCapture || 'region';
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id || !tab.url?.startsWith('http')) {
        alert('Open a webpage first to capture a screenshot.');
        return;
      }
      chrome.tabs.sendMessage(tab.id, { action: 'startScreenshotCapture', mode }).catch(() => {
        alert('Reload the webpage to enable screenshot capture.');
      });
    });
  });

  // Videos tab Record / Stop button (#2)
  const spRecordBtn = document.getElementById('btn-sp-record-tab');
  const spRecStatus = document.getElementById('sp-rec-status');
  if (spRecordBtn) {
    const syncSpRecBtn = async () => {
      try {
        const status = await chrome.runtime.sendMessage({ type: 'GET_TAB_RECORDING_STATUS' });
        const recording = Boolean(status && status.isRecording);
        spRecordBtn.dataset.recording = String(recording);
        spRecordBtn.classList.toggle('is-recording', recording);
        spRecordBtn.textContent = recording ? '⏹ Stop Tab Recording' : '🎥 Record Current Tab';
        if (spRecStatus) {
          spRecStatus.textContent = recording ? 'Recording active tab… click Stop to save.' : '';
        }
      } catch (_) {}
    };
    syncSpRecBtn();
    setInterval(() => {
      if (document.getElementById('tab-recorded')?.classList.contains('active')) {
        syncSpRecBtn();
      }
    }, 2000);

    spRecordBtn.addEventListener('click', async () => {
      if (spRecordBtn.dataset.recording === 'true') {
        if (spRecStatus) spRecStatus.textContent = 'Stopping and saving recording…';
        await chrome.runtime.sendMessage({ type: 'STOP_TAB_RECORDING' }).catch(() => {});
        setTimeout(syncSpRecBtn, 400);
        return;
      }
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id || !tab.url?.startsWith('http')) {
        if (spRecStatus) spRecStatus.textContent = 'Open an http/https webpage first to record.';
        return;
      }
      if (spRecStatus) spRecStatus.textContent = 'Starting tab recording…';
      const resp = await chrome.runtime.sendMessage({
        type: 'START_TAB_RECORDING',
        tabId: tab.id,
        url: tab.url
      }).catch((err) => ({ success: false, error: err?.message }));

      if (resp && resp.success) {
        await syncSpRecBtn();
      } else {
        // Fallback: trigger in-page RecordingManager if activeTab wasn't invoked
        if (spRecStatus) spRecStatus.textContent = resp?.error ? `Using page recorder (${resp.error})` : 'Starting page recorder…';
        chrome.tabs.sendMessage(tab.id, { action: 'toggleRecording' }).catch(() => {
          if (spRecStatus) spRecStatus.textContent = resp?.error || 'Unable to start recording. Click Record from the Pena toolbar popup.';
        });
      }
    });
  }
  document.getElementById('btn-open-worldclock')?.addEventListener('click', async () => {
    try {
      await chrome.storage.local.set({ penaPopupInitialTab: 'clock' });
      if (chrome.action && typeof chrome.action.openPopup === 'function') {
        await chrome.action.openPopup();
        return;
      }
    } catch (_) {}
    chrome.tabs.create({ url: chrome.runtime.getURL('popup.html?tab=clock') }).catch(() => {});
  });
}

function setupEventListeners() {
  // Add Note Button
  document.getElementById('btn-add-note').addEventListener('click', () => {
    openEditor();
  });

  // Editor Actions
  document.getElementById('btn-close-editor').addEventListener('click', closeEditor);
  document.getElementById('btn-save-note').addEventListener('click', saveCurrentNote);

  // AI Actions
  document.querySelectorAll('.ai-tools button').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const action = e.target.dataset.action;
      const content = noteContentInput.value;
      if (!content) return;

      // Show loading state?
      const originalText = e.target.innerText;
      e.target.innerText = 'Processing...';
      e.target.disabled = true;

      try {
        if (['clear', 'concise', 'simple', 'verbose'].includes(action)) {
          const newText = await AI.enhanceText(content, action);
          if (newText) noteContentInput.value = newText;
        } else if (action === 'review') {
          const review = await AI.generateReview(content);
          if (review) createDerivedNote('Flashcards Review', review);
        } else if (action === 'quiz') {
          const quiz = await AI.generateQuiz(content);
          if (quiz) createDerivedNote('Quiz', quiz);
        }
      } catch (err) {
        console.error(err);
        alert('AI processing failed.');
      } finally {
        e.target.innerText = originalText;
        e.target.disabled = false;
      }
    });
  });

  // Suggest as I type
  noteContentInput.addEventListener('input', () => {
    if (!aiAvailable) return;
    
    // Clear existing timer
    if (suggestionDebounceTimer) clearTimeout(suggestionDebounceTimer);
    
    // Hide previous suggestion
    aiSuggestionBox.classList.add('hidden');

    const text = noteContentInput.value;
    if (text.length < 20) return; // Don't annoy for short text

    suggestionDebounceTimer = setTimeout(async () => {
      const suggestion = await AI.suggestImprovement(text);
      if (suggestion) {
        suggestionTextEl.textContent = suggestion;
        aiSuggestionBox.classList.remove('hidden');
      }
    }, 2000); // 2 seconds pause
  });

  document.getElementById('btn-accept-suggestion').addEventListener('click', () => {
    // This is tricky. AI usually returns a full rewritten sentence or just a comment.
    // If it's a "better phrasing", we might want to replace. 
    // For now, let's just append or replace? 
    // The prompt in ai.js asks for "short, single-sentence suggestion".
    // It might be meta-commentary "Change X to Y".
    // A safer UX for "Accept" is hard without structured output.
    // Let's assume the user reads it and manually fixes, OR if the AI returns rewritten text, we replace.
    // Given the prompt "If there are errors... provide a short suggestion", it might be "Use 'their' instead of 'there'".
    // Automated replacement is risky. Let's make "Accept" just copy to clipboard or maybe disable "Accept" and just have "Dismiss".
    // Wait, the prompt I wrote: "rewrite... or suggest".
    // Let's keep it simple: "Dismiss" hides it. User can manually edit.
    // Or we update the prompt to be "Rewrite this sentence correctly". 
    // Let's stick to "Dismiss" only for now to be safe, or make "Accept" append it as a comment.
    
    // Actually, let's make Accept replace the content IF the suggestion looks like a full rewrite.
    // But since we can't guarantee, let's change "Accept" to "Copy to Clipboard" behavior or just remove it.
    // I will remove the "Accept" button logic from here and the HTML effectively, 
    // OR just make it copy the suggestion to clipboard.
    navigator.clipboard.writeText(suggestionTextEl.textContent);
    alert('Suggestion copied to clipboard.');
    aiSuggestionBox.classList.add('hidden');
  });

  document.getElementById('btn-dismiss-suggestion').addEventListener('click', () => {
    aiSuggestionBox.classList.add('hidden');
  });

  // Search
  searchInput.addEventListener('input', (e) => {
    renderAllNotes(e.target.value);
  });

  // Copy to Clipboard
  document.getElementById('btn-copy')?.addEventListener('click', () => {
    const title = noteTitleInput.value || 'Untitled Note';
    const content = noteContentInput.value || '';
    const url = editorEl.dataset.editingUrl || currentTabUrl;
    const textToCopy = `Title: ${title}\nURL: ${url}\n\n${content}`;
    const btn = document.getElementById('btn-copy');
    navigator.clipboard.writeText(textToCopy).then(() => {
      if (!btn) return;
      const origHtml = btn.innerHTML;
      btn.classList.add('is-success');
      btn.innerHTML = SP_ICONS.check;
      setTimeout(() => {
        btn.classList.remove('is-success');
        btn.innerHTML = origHtml;
      }, 1500);
    }).catch(() => {});
  });

  // Paste from Clipboard into Note Editor
  document.getElementById('btn-paste-note')?.addEventListener('click', async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text) return;
      const start = noteContentInput.selectionStart ?? noteContentInput.value.length;
      const end = noteContentInput.selectionEnd ?? noteContentInput.value.length;
      noteContentInput.value = noteContentInput.value.slice(0, start) + text + noteContentInput.value.slice(end);
      noteContentInput.focus();
      noteContentInput.setSelectionRange(start + text.length, start + text.length);
    } catch (_) {}
  });

  // Export Buttons (Full Pena Workspace JSON, MD, TXT, XML)
  document.getElementById('btn-export-json').addEventListener('click', () => ExportImport.exportJSON());
  document.getElementById('btn-export-md').addEventListener('click', () => ExportImport.exportMarkdown());
  document.getElementById('btn-export-txt').addEventListener('click', () => ExportImport.exportText());
  document.getElementById('btn-export-xml').addEventListener('click', () => ExportImport.exportXML());

  // Import (refreshes all Side Panel views cleanly)
  const fileInput = document.getElementById('file-import');
  document.getElementById('btn-import').addEventListener('click', () => {
    if (fileInput.files.length > 0) {
      ExportImport.handleImport(fileInput.files[0]).then((res) => {
        const ok = Boolean(res && (res === true || res.success));
        if (ok) {
          renderCurrentPageNotes();
          renderAllNotes(searchInput?.value || '');
          renderHighlights();
          renderBookmarks();
          renderCaptured();
          renderRecorded();
          fileInput.value = '';
        }
      });
    } else {
      alert('Please select a file first.');
    }
  });

  // Live sync Bookmarks & Highlights when modified from open tabs
  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      const keys = Object.keys(changes || {});
      if (keys.some((k) => k.startsWith('exl_bookmark'))) {
        if (document.getElementById('tab-bookmarks')?.classList.contains('active')) {
          renderBookmarks();
        }
      }
    });
  }
}

async function updateCurrentTab() {
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let tab = activeTab;
  // When sidepanel.html is opened as a standalone extension tab, fall back to the window's active webpage tab
  if (tab && tab.url && tab.url.startsWith('chrome-extension://')) {
    const windowTabs = await chrome.tabs.query({ currentWindow: true });
    const webTab = windowTabs.find((t) => t.url && /^https?:\/\//.test(t.url));
    if (webTab) tab = webTab;
  }
  if (tab && tab.url) {
    // Normalize URL to avoid query params if desired, or keep exact. 
    // Requirement says "persists per url", usually exact URL or ignoring fragments.
    // Let's keep exact URL for now but maybe strip hash.
    try {
      const urlObj = new URL(tab.url);
      currentTabUrl = urlObj.href; // Keep full URL including query params
      const pill = document.getElementById('current-site-pill');
      if (pill) {
        pill.textContent = urlObj.hostname.replace(/^www\./, '') || 'Extension Page';
        pill.title = currentTabUrl;
      }
      renderCurrentPageNotes();
      if (document.getElementById('tab-all')?.classList.contains('active')) {
        renderAllNotes(searchInput?.value || '');
      }
      if (document.getElementById('tab-highlights')?.classList.contains('active')) {
        renderHighlights();
      }
      if (document.getElementById('tab-bookmarks')?.classList.contains('active')) {
        renderBookmarks();
      }
      if (document.getElementById('tab-captured')?.classList.contains('active')) {
        renderCaptured();
      }
      if (document.getElementById('tab-recorded')?.classList.contains('active')) {
        renderRecorded();
      }
    } catch (e) {
      console.log('Invalid URL', tab.url);
    }
  }
}

function stripNoteHtml(html) {
  const tmp = document.createElement('div');
  tmp.innerHTML = html || '';
  return (tmp.textContent || tmp.innerText || '').trim();
}

function createStickyNoteElement(sticky, showUrl = false, layerBadgeName = '') {
  const div = document.createElement('div');
  div.className = 'note-item sticky-note-card';
  div.dataset.stickyId = sticky.id || '';
  if (sticky.layerId) div.dataset.layerId = sticky.layerId;
  const plain = stripNoteHtml(sticky.html || sticky.content || sticky.text || '');
  const preview = plain ? plain.slice(0, 140) : '(Empty sticky note)';
  const titleText = (sticky.title || '').trim() || 'Sticky Note';
  const url = sticky.pageUrl || sticky.url || '';
  const isPinnedToArea = sticky.pinMode === 'element';
  const isOnCurrentPage = Boolean(url && currentTabUrl && url === currentTabUrl);

  const pinBadge = isPinnedToArea
    ? `<span class="sticky-pin-badge" title="Pinned to scrollable element/area">${SP_ICONS.pin} Pinned</span>`
    : '';
  const layerBadge = layerBadgeName
    ? `<span class="layer-badge" title="Layer: ${escapeHtml(layerBadgeName)}">${escapeHtml(layerBadgeName)}</span>`
    : '';
  const hiddenBadge = sticky.isHidden
    ? '<span class="sticky-hidden-badge">Hidden</span>'
    : '';

  let navButtonsHtml = '';
  if (isOnCurrentPage) {
    if (isPinnedToArea) {
      navButtonsHtml += `<button type="button" class="sp-icon-action is-accent btn-scroll-sticky" title="Scroll to view" aria-label="Scroll to view">${SP_ICONS.locate}</button>`;
    }
    const focusLabel = sticky.isHidden ? 'Show on Page' : 'Focus on Page';
    navButtonsHtml += `<button type="button" class="sp-icon-action btn-show-sticky" title="${focusLabel}" aria-label="${focusLabel}">${SP_ICONS.eye}</button>`;
  } else if (url) {
    navButtonsHtml += `<button type="button" class="sp-icon-action is-accent btn-open-scroll-sticky" title="Open page and scroll to view" aria-label="Open page and scroll to view">${SP_ICONS.open}</button>`;
  }

  div.innerHTML = `
    <h4>${SP_ICONS.sticky}<span>${escapeHtml(titleText)}</span>${pinBadge}${layerBadge}${hiddenBadge}</h4>
    ${showUrl && url ? `<small style="display:block; margin-bottom:4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(url)}</small>` : ''}
    <p>${escapeHtml(preview)}</p>
    <div class="hl-card-actions">
      ${navButtonsHtml}
      <button type="button" class="sp-icon-action btn-copy-sticky" title="Copy sticky note" aria-label="Copy sticky note">${SP_ICONS.copy}</button>
      <button type="button" class="sp-icon-action is-danger btn-delete-sticky" title="Delete sticky note" aria-label="Delete sticky note">${SP_ICONS.trash}</button>
    </div>
  `;

  div.querySelector('.btn-scroll-sticky')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    const tabs = await chrome.tabs.query({ currentWindow: true });
    const targetTab = tabs.find((t) => t.id && url && t.url === url) || tabs.find((t) => t.active && t.id);
    if (targetTab?.id) {
      chrome.tabs.sendMessage(targetTab.id, { action: 'scrollToStickyNote', noteId: sticky.id, layerId: sticky.layerId || '' }).catch(() => {});
      sticky.isHidden = false;
      renderAllNotes(searchInput?.value || '');
    }
  });

  div.querySelector('.btn-show-sticky')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    const tabs = await chrome.tabs.query({ currentWindow: true });
    const targetTab = tabs.find((t) => t.id && url && t.url === url);
    if (targetTab?.id) {
      chrome.tabs.sendMessage(targetTab.id, { action: 'showStickyNote', noteId: sticky.id, layerId: sticky.layerId || '' }).catch(() => {});
      sticky.isHidden = false;
      renderAllNotes(searchInput?.value || '');
    } else if (url) {
      chrome.tabs.create({ url });
    }
  });

  div.querySelector('.btn-open-scroll-sticky')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (!url) return;
    await chrome.storage.local.set({
      penaPendingStickyScroll: { noteId: sticky.id, url, layerId: sticky.layerId || '', timestamp: Date.now() }
    }).catch(() => {});
    try {
      const tabs = await chrome.tabs.query({});
      const existing = tabs.find((t) => t.id && t.url === url);
      if (existing?.id) {
        await chrome.tabs.update(existing.id, { active: true });
        if (typeof existing.windowId === 'number') {
          await chrome.windows.update(existing.windowId, { focused: true }).catch(() => {});
        }
        chrome.tabs.sendMessage(existing.id, { action: 'scrollToStickyNote', noteId: sticky.id, layerId: sticky.layerId || '' }).catch(() => {});
        return;
      }
    } catch (_) {}
    chrome.tabs.create({ url });
  });

  div.querySelector('.btn-copy-sticky')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const copyBtn = e.currentTarget;
    const text = titleText !== 'Sticky Note' ? `${titleText}\n${plain}` : plain;
    navigator.clipboard.writeText(text).then(() => {
      copyBtn.classList.add('is-success');
      copyBtn.innerHTML = SP_ICONS.check;
      setTimeout(() => {
        copyBtn.classList.remove('is-success');
        copyBtn.innerHTML = SP_ICONS.copy;
      }, 1300);
    }).catch(() => {});
  });

  div.querySelector('.btn-delete-sticky').addEventListener('click', async (e) => {
    e.stopPropagation();
    if (!confirm('Delete this sticky note?')) return;
    if (typeof LocalDb !== 'undefined' && typeof LocalDb.deleteNote === 'function') {
      await LocalDb.deleteNote(sticky.id).catch(() => {});
    }
    if (sticky.storageKey) {
      const res = await chrome.storage.local.get([sticky.storageKey]);
      const cur = res[sticky.storageKey];
      if (Array.isArray(cur)) {
        await chrome.storage.local.set({ [sticky.storageKey]: cur.filter(x => x && x.id !== sticky.id) });
      } else if (cur && typeof cur === 'object') {
        const next = { ...cur };
        delete next[sticky.id];
        for (const [k, v] of Object.entries(next)) {
          if (v && v.id === sticky.id) delete next[k];
        }
        await chrome.storage.local.set({ [sticky.storageKey]: next });
      }
    } else {
      const allLocal = await chrome.storage.local.get(null);
      for (const [key, val] of Object.entries(allLocal || {})) {
        if (!key.startsWith('exl_notes_') || key === 'exl_notes_storage_version') continue;
        if (Array.isArray(val) && val.some(x => x && x.id === sticky.id)) {
          await chrome.storage.local.set({ [key]: val.filter(x => x && x.id !== sticky.id) });
        } else if (val && typeof val === 'object') {
          let changed = false;
          const next = { ...val };
          if (sticky.id in next) {
            delete next[sticky.id];
            changed = true;
          }
          for (const [k, v] of Object.entries(next)) {
            if (v && v.id === sticky.id) {
              delete next[k];
              changed = true;
            }
          }
          if (changed) await chrome.storage.local.set({ [key]: next });
        }
      }
    }
    // Live remove from open tab if present
    try {
      const tabs = await chrome.tabs.query({});
      tabs.forEach((t) => {
        if (t.id && (!url || t.url === url)) {
          chrome.tabs.sendMessage(t.id, { action: 'removeStickyNoteFromPage', noteId: sticky.id, layerId: sticky.layerId || '' }).catch(() => {});
        }
      });
    } catch (_) {}
    renderAllNotes(searchInput?.value || '');
  });

  return div;
}

async function getLocalDbStickyNotes(targetUrl = null) {
  const byId = new Map();
  if (typeof LocalDb !== 'undefined' && typeof LocalDb.getAllNotes === 'function') {
    try {
      const all = await LocalDb.getAllNotes();
      if (Array.isArray(all)) {
        all.forEach(n => {
          if (n && n.id && (!targetUrl || (n.pageUrl || n.url) === targetUrl)) {
            byId.set(n.id, n);
          }
        });
      }
    } catch (err) {
      console.warn('[Sidepanel] Failed to load LocalDb sticky notes:', err);
    }
  }

  try {
    const allLocal = await chrome.storage.local.get(null);
    Object.entries(allLocal || {}).forEach(([key, val]) => {
      if (!key.startsWith('exl_notes_') || key === 'exl_notes_storage_version') return;
      const urlMatch = key.match(/(https?:\/\/.+|file:\/\/.+|chrome-extension:\/\/.+)$/);
      const fallbackUrl = urlMatch ? urlMatch[1] : '';
      const entries = Array.isArray(val) ? val : (val && typeof val === 'object' ? Object.values(val) : []);
      entries.forEach(n => {
        if (!n || typeof n !== 'object') return;
        const noteUrl = n.pageUrl || n.url || fallbackUrl;
        if (targetUrl && noteUrl !== targetUrl) return;
        const id = n.id || `${noteUrl}::${n.createdAt || 0}`;
        if (!byId.has(id)) {
          byId.set(id, { ...n, id, pageUrl: noteUrl, storageKey: key });
        } else if (!byId.get(id).storageKey) {
          byId.get(id).storageKey = key;
        }
      });
    });
  } catch (err) {
    console.warn('[Sidepanel] Failed to load chrome.storage sticky notes:', err);
  }

  return Array.from(byId.values());
}

async function renderCurrentPageNotes() {
  const seq = ++currentNotesRenderSeq;
  notesListEl.innerHTML = '';
  const scope = document.getElementById('notes-scope')?.value || 'current_url';
  const query = (document.getElementById('search-current-notes')?.value || '').toLowerCase().trim();

  const allData = await Storage.getAllNotes();
  if (seq !== currentNotesRenderSeq) return;
  allNotesData = allData || {};

  const matched = [];
  Object.entries(allNotesData).forEach(([url, list]) => {
    if (!Array.isArray(list) || !matchesMediaScope(url, scope)) return;
    list.forEach((note) => {
      if (!note) return;
      if (query) {
        const hay = `${note.title || ''} ${note.content || ''} ${url}`.toLowerCase();
        if (!hay.includes(query)) return;
      }
      matched.push({ note, url });
    });
  });

  if (matched.length === 0) {
    notesListEl.innerHTML = '<p style="color:#888; text-align:center;">No notes found.</p>';
    return;
  }

  const showUrl = scope !== 'current_url';
  matched.forEach(({ note, url }) => {
    notesListEl.appendChild(createNoteElement(note, url, showUrl));
  });
}

async function renderAllNotes(filterText = '') {
  allNotesListEl.innerHTML = '';
  const scope = document.getElementById('sticky-scope')?.value || 'all';
  const filter = (filterText || searchInput?.value || '').toLowerCase().trim();
  const [stickyNotes, allLocal] = await Promise.all([
    getLocalDbStickyNotes(null),
    chrome.storage.local.get(null)
  ]);

  const layerDir = extractLayerDirectory(allLocal);
  const scopedStickies = stickyNotes
    .map((s) => ({
      ...s,
      layerId: s.layerId || extractLayerIdFromStorageKey(s.storageKey, 'exl_notes_') || ''
    }))
    .filter((sticky) => matchesMediaScope(sticky.pageUrl || sticky.url || '', scope));

  const layerFilterSelect = document.getElementById('sticky-layer-filter');
  const activeLayerFilter = syncLayerFilterSelect(layerFilterSelect, scopedStickies, layerDir);
  const showLayerBadges = Boolean(layerFilterSelect && !layerFilterSelect.classList.contains('hidden'));

  let hasNotes = false;
  const showUrl = scope !== 'current_url';

  scopedStickies
    .sort((a, b) => (b.lastModified || b.timestamp || 0) - (a.lastModified || a.timestamp || 0))
    .forEach((sticky) => {
      if (activeLayerFilter !== 'all' && sticky.layerId !== activeLayerFilter) return;
      const url = sticky.pageUrl || sticky.url || '';
      const plain = stripNoteHtml(sticky.html || sticky.content || sticky.text || '').toLowerCase();
      const title = (sticky.title || '').toLowerCase();
      if (!filter || plain.includes(filter) || title.includes(filter) || url.toLowerCase().includes(filter)) {
        hasNotes = true;
        const badgeName = showLayerBadges && sticky.layerId
          ? (layerDir.get(sticky.layerId)?.name || (sticky.layerId === 'default' ? 'Layer 1' : sticky.layerId))
          : '';
        allNotesListEl.appendChild(createStickyNoteElement(sticky, showUrl, badgeName));
      }
    });

  if (!hasNotes) {
    allNotesListEl.innerHTML = '<p style="color:#888; text-align:center;">No sticky notes found.</p>';
  }
}

function createDerivedNote(titleSuffix, content) {
  const title = (noteTitleInput.value || 'Untitled') + ' - ' + titleSuffix;
  const editingUrl = editorEl.dataset.editingUrl || currentTabUrl;
  
  const noteData = {
    title,
    content
  };

  Storage.saveNote(editingUrl, noteData).then(() => {
    alert(`Created new note: ${title}`);
    // Refresh if needed
    if (document.getElementById('tab-current').classList.contains('active')) {
      renderCurrentPageNotes();
    }
  });
}

function createNoteElement(note, url, showUrl = false) {
  const div = document.createElement('div');
  div.className = 'note-item';
  div.innerHTML = `
    <h4>${escapeHtml(note.title || 'Untitled Note')}</h4>
    ${showUrl ? `<small style="display:block; margin-bottom:4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(url)}</small>` : ''}
    <p>${escapeHtml(note.content)}</p>
    <div class="hl-card-actions">
       <button type="button" class="sp-icon-action btn-edit-note" title="Edit note" aria-label="Edit note">${SP_ICONS.edit}</button>
       <button type="button" class="sp-icon-action btn-copy-note" title="Copy note" aria-label="Copy note">${SP_ICONS.copy}</button>
       <button type="button" class="sp-icon-action is-danger btn-delete-note" title="Delete note" aria-label="Delete note">${SP_ICONS.trash}</button>
    </div>
  `;
  
  div.addEventListener('click', (e) => {
    const delBtn = e.target.closest('.btn-delete-note');
    if (delBtn) {
      e.stopPropagation();
      if (confirm('Delete this note?')) {
        Storage.deleteNote(url, note.id).then(() => {
          renderCurrentPageNotes();
        });
      }
      return;
    }
    const copyBtn = e.target.closest('.btn-copy-note');
    if (copyBtn) {
      e.stopPropagation();
      const text = `${note.title || 'Untitled Note'}\n${note.content || ''}`;
      navigator.clipboard.writeText(text).then(() => {
        copyBtn.classList.add('is-success');
        copyBtn.innerHTML = SP_ICONS.check;
        setTimeout(() => {
          copyBtn.classList.remove('is-success');
          copyBtn.innerHTML = SP_ICONS.copy;
        }, 1300);
      }).catch(() => {});
      return;
    }
    openEditor(note, url);
  });
  return div;
}

function openEditor(note = null, url = null) {
  // If opening from "All Notes", we need to know which URL we are editing for.
  // If note is null, we assume we are adding to currentTabUrl.
  
  currentNoteId = note ? note.id : null;
  // If we are editing an existing note, we need to preserve its original URL context
  // If it's a new note, it belongs to currentTabUrl
  const editingUrl = url || currentTabUrl;
  
  // Store the editing URL on the editor element or a variable so save knows where to put it
  editorEl.dataset.editingUrl = editingUrl;

  noteTitleInput.value = note ? note.title : '';
  noteContentInput.value = note ? note.content : '';
  
  editorEl.classList.remove('hidden');
}

function closeEditor() {
  editorEl.classList.add('hidden');
  currentNoteId = null;
  
  // Hide AI suggestion if open
  document.getElementById('ai-suggestion').classList.add('hidden');
}

async function saveCurrentNote() {
  const title = noteTitleInput.value.trim();
  const content = noteContentInput.value.trim();
  const editingUrl = editorEl.dataset.editingUrl;

  if (!title && !content) {
    alert('Note cannot be empty');
    return;
  }

  const noteData = {
    id: currentNoteId, // undefined if new
    title,
    content
  };

  await Storage.saveNote(editingUrl, noteData);
  closeEditor();
  
  // Refresh views
  if (document.getElementById('tab-current').classList.contains('active')) {
    renderCurrentPageNotes();
  } else {
    renderAllNotes(searchInput.value);
  }
}

function escapeHtml(text) {
  if (!text) return '';
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// ============ Screenshot Panels ============

const SCREENSHOT_PAGE_SIZE = 10;
const screenshotPageState = {};
const screenshotHighlightState = {};
const recordingPageState = {};
const recordingHighlightState = {};

function activateTab(tabId, contentId) {
  document.querySelectorAll('.tabs button').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(c => {
    c.classList.add('hidden');
    c.classList.remove('active');
  });

  const settingsBtn = document.getElementById('btn-open-settings');
  const isSettings = contentId === 'content-settings';
  if (settingsBtn) settingsBtn.classList.toggle('is-active', isSettings);

  const tabEl = document.getElementById(tabId);
  const contentEl = document.getElementById(contentId);
  if (tabEl) tabEl.classList.add('active');
  if (contentEl) {
    contentEl.classList.remove('hidden');
    contentEl.classList.add('active');
  }
}

function focusTab(name, payload) {
  if (name && name !== 'settings') {
    lastNonSettingsTab = name;
  }
  const tabId = `tab-${name}`;
  const contentId = `content-${name}`;
  activateTab(tabId, contentId);
  if (name === 'current') {
    renderCurrentPageNotes();
  } else if (name === 'all') {
    renderAllNotes(searchInput?.value || '');
  } else if (name === 'highlights') {
    renderHighlights();
  } else if (name === 'bookmarks') {
    renderBookmarks();
  } else if (name === 'captured') {
    renderCaptured(payload || {});
  } else if (name === 'recorded') {
    renderRecorded(payload || {});
  }
}

function extractLayerDirectory(allLocal) {
  const byId = new Map();
  Object.entries(allLocal || {}).forEach(([key, val]) => {
    if (!key.startsWith('exl_layers_') || !val || typeof val !== 'object') return;
    const url = key.slice('exl_layers_'.length);
    Object.values(val).forEach((layer) => {
      if (layer && layer.id) {
        byId.set(layer.id, { id: layer.id, name: layer.name || layer.id, url });
      }
    });
  });
  return byId;
}

function extractLayerIdFromStorageKey(storageKey, prefix) {
  if (!storageKey || !storageKey.startsWith(prefix)) return '';
  const m = storageKey.match(/^exl_(?:highlights|notes)_v\d+_([^_]+(?:_[^_]+)*?)_(?:https?:\/\/|file:\/\/|chrome-extension:\/\/)/);
  return m ? m[1] : '';
}

function syncLayerFilterSelect(selectEl, items, layerDir) {
  if (!selectEl) return 'all';
  const distinct = new Map();
  items.forEach((it) => {
    const lid = it.layerId || '';
    if (!lid) return;
    const meta = layerDir.get(lid);
    distinct.set(lid, meta?.name || (lid === 'default' ? 'Layer 1' : lid));
  });
  // Also include any defined layers for currentTabUrl
  layerDir.forEach((meta) => {
    if (meta.url === currentTabUrl && !distinct.has(meta.id)) {
      distinct.set(meta.id, meta.name);
    }
  });

  if (distinct.size <= 1) {
    selectEl.classList.add('hidden');
    selectEl.value = 'all';
    return 'all';
  }

  const prev = selectEl.value || 'all';
  selectEl.innerHTML = '<option value="all">All Layers</option>' +
    Array.from(distinct.entries()).map(([id, name]) => (
      `<option value="${escapeHtml(id)}" ${id === prev ? 'selected' : ''}>${escapeHtml(name)}</option>`
    )).join('');
  selectEl.classList.remove('hidden');
  return distinct.has(prev) ? prev : 'all';
}

async function renderHighlights() {
  const listEl = document.getElementById('highlights-list');
  if (!listEl) return;
  const seq = ++highlightsRenderSeq;
  listEl.innerHTML = 'Loading...';

  const scope = document.getElementById('highlights-scope')?.value || 'current_url';
  const query = (document.getElementById('search-highlights')?.value || '').toLowerCase().trim();
  const byId = new Map();

  let currentDomain = '';
  try { currentDomain = new URL(currentTabUrl).hostname; } catch { /* ignore */ }

  const addHl = (h, fallbackUrl, storageKey, fallbackId) => {
    if (!h || typeof h !== 'object') return;
    const url = h.pageUrl || h.url || fallbackUrl || '';
    const text = h.text || h.selectedText || '';
    const id = h.id || fallbackId || `${url}::${text.slice(0, 64)}::${h.timestamp || h.createdAt || 0}`;
    let domain = '';
    try { domain = new URL(url).hostname; } catch { /* ignore */ }

    if (scope === 'current_url' && url !== currentTabUrl) return;
    if (scope === 'current_domain' && domain !== currentDomain) return;

    const colorIdNum = Number(h.colorId) || 4;
    const isCensor = h.intent === 'censor';
    const resolvedColor = isCensor
      ? '#64748b'
      : (typeof h.color === 'object'
          ? (h.color?.rgb || h.color?.hex || HIGHLIGHT_COLOR_MAP[colorIdNum] || '#ffeea3')
          : (h.color || HIGHLIGHT_COLOR_MAP[colorIdNum] || '#ffeea3'));
    const vibrantColor = isCensor ? '#475569' : (HIGHLIGHT_VIBRANT_MAP[colorIdNum] || '#f59e0b');
    const noteText = String(h.note || '').trim();

    if (query && !text.toLowerCase().includes(query) && !url.toLowerCase().includes(query) && !noteText.toLowerCase().includes(query)) return;

    const layerId = h.layerId || extractLayerIdFromStorageKey(storageKey, 'exl_highlights_') || '';

    if (!byId.has(id)) {
      byId.set(id, {
        id,
        text,
        url,
        layerId,
        note: noteText,
        colorId: colorIdNum,
        intent: h.intent || 'highlight',
        color: resolvedColor,
        vibrantColor,
        createdAt: h.createdAt || h.timestamp || h.updatedAt || Date.now(),
        storageKey: storageKey || ''
      });
    } else {
      const existing = byId.get(id);
      if (storageKey && !existing.storageKey) existing.storageKey = storageKey;
      if (layerId && !existing.layerId) existing.layerId = layerId;
      if (noteText && !existing.note) existing.note = noteText;
    }
  };

  if (typeof LocalDb !== 'undefined' && typeof LocalDb.getAllHighlights === 'function') {
    try {
      const dbHls = await LocalDb.getAllHighlights();
      if (seq !== highlightsRenderSeq) return;
      if (Array.isArray(dbHls)) dbHls.forEach(h => addHl(h, h.pageUrl || h.url, '', h.id));
    } catch { /* ignore */ }
  }

  const allLocal = await chrome.storage.local.get(null);
  if (seq !== highlightsRenderSeq) return;
  Object.entries(allLocal || {}).forEach(([key, val]) => {
    if (key.startsWith('exl_highlights_') && key !== 'exl_highlighter_storage_version') {
      const urlMatch = key.match(/(https?:\/\/.+|file:\/\/.+|chrome-extension:\/\/.+)$/);
      const fallbackUrl = urlMatch
        ? urlMatch[1]
        : key.replace(/^exl_highlights_(?:v\d+_[a-zA-Z0-9_-]+_)?/, '');
      if (Array.isArray(val)) {
        val.forEach((h, idx) => addHl(h, fallbackUrl, key, h?.id || `${key}_${idx}`));
      } else if (val && typeof val === 'object') {
        Object.entries(val).forEach(([objKey, h]) => addHl(h, fallbackUrl, key, h?.id || objKey));
      }
    }
  });

  if (seq !== highlightsRenderSeq) return;
  const layerDir = extractLayerDirectory(allLocal);
  const allScopedItems = Array.from(byId.values()).sort((a, b) => b.createdAt - a.createdAt);
  const layerFilterEl = document.getElementById('highlights-layer-filter');
  const activeLayerFilter = syncLayerFilterSelect(layerFilterEl, allScopedItems, layerDir);
  const showLayerBadges = Boolean(layerFilterEl && !layerFilterEl.classList.contains('hidden'));
  const items = activeLayerFilter === 'all'
    ? allScopedItems
    : allScopedItems.filter((hl) => hl.layerId === activeLayerFilter);

  listEl.innerHTML = '';
  if (!items.length) {
    listEl.innerHTML = '<p style="color:#888; text-align:center;">No highlights found.</p>';
    return;
  }

  items.forEach(hl => {
    const card = document.createElement('div');
    card.className = 'note-item hl-card';
    card.dataset.highlightId = hl.id;
    if (hl.layerId) card.dataset.layerId = hl.layerId;
    card.style.borderLeft = `4px solid ${hl.vibrantColor}`;
    const layerName = showLayerBadges && hl.layerId
      ? (layerDir.get(hl.layerId)?.name || (hl.layerId === 'default' ? 'Layer 1' : hl.layerId))
      : '';
    card.innerHTML = `
      <div class="hl-text-row">
        <span class="hl-swatch-dot" style="background:${hl.vibrantColor};" title="${hl.intent === 'censor' ? 'Censored' : 'Highlight color'}"></span>
        <p>"${escapeHtml(hl.text.slice(0, 220))}${hl.text.length > 220 ? '…' : ''}"</p>
        ${layerName ? `<span class="layer-badge" title="Layer: ${escapeHtml(layerName)}">${escapeHtml(layerName)}</span>` : ''}
      </div>
      ${hl.note ? `<div class="hl-note-box">📝 ${escapeHtml(hl.note)}</div>` : ''}
      <div class="hl-note-editor hidden">
        <textarea class="hl-note-input" placeholder="Add or edit note for this highlight...">${escapeHtml(hl.note || '')}</textarea>
        <div class="hl-note-editor-actions">
          <button type="button" class="sp-icon-action btn-hl-note-paste" title="Paste from clipboard" aria-label="Paste from clipboard">${SP_ICONS.paste}</button>
          <button type="button" class="btn-hl-note-cancel">Cancel</button>
          <button type="button" class="btn-hl-note-save">Save Note</button>
        </div>
      </div>
      <small class="hl-url" style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-left:22px;">${escapeHtml(hl.url)}</small>
      <div class="hl-card-actions">
        <button type="button" class="sp-icon-action btn-hl-edit-note" title="${hl.note ? 'Edit highlight note' : 'Add highlight note'}" aria-label="${hl.note ? 'Edit highlight note' : 'Add highlight note'}">${SP_ICONS.edit}</button>
        ${hl.note ? `<button type="button" class="sp-icon-action is-accent btn-hl-to-sticky" title="Create Sticky Note from this highlight note" aria-label="Create Sticky Note from this highlight note">${SP_ICONS.sticky}</button>` : ''}
        <button type="button" class="sp-icon-action btn-hl-copy" title="Copy highlight" aria-label="Copy highlight">${SP_ICONS.copy}</button>
        <button type="button" class="sp-icon-action btn-hl-open" title="Open page" aria-label="Open page">${SP_ICONS.open}</button>
        <button type="button" class="sp-icon-action is-danger btn-hl-del" title="Delete highlight" aria-label="Delete highlight">${SP_ICONS.trash}</button>
      </div>
    `;

    const noteEditorEl = card.querySelector('.hl-note-editor');
    const noteInputEl = card.querySelector('.hl-note-input');

    card.querySelector('.btn-hl-note-paste')?.addEventListener('click', async () => {
      try {
        const text = await navigator.clipboard.readText();
        if (!text) return;
        const start = noteInputEl.selectionStart ?? noteInputEl.value.length;
        const end = noteInputEl.selectionEnd ?? noteInputEl.value.length;
        noteInputEl.value = noteInputEl.value.slice(0, start) + text + noteInputEl.value.slice(end);
        noteInputEl.focus();
      } catch (_) {}
    });

    card.querySelector('.btn-hl-edit-note').addEventListener('click', () => {
      noteEditorEl.classList.toggle('hidden');
      if (!noteEditorEl.classList.contains('hidden')) {
        noteInputEl.focus();
      }
    });
    card.querySelector('.btn-hl-note-cancel').addEventListener('click', () => {
      noteInputEl.value = hl.note || '';
      noteEditorEl.classList.add('hidden');
    });
    card.querySelector('.btn-hl-note-save').addEventListener('click', async () => {
      const nextNote = noteInputEl.value.trim();
      if (typeof LocalDb !== 'undefined' && typeof LocalDb.getHighlight === 'function' && typeof LocalDb.putHighlight === 'function') {
        try {
          const existing = await LocalDb.getHighlight(hl.id);
          if (existing) {
            if (nextNote) existing.note = nextNote;
            else delete existing.note;
            existing.updatedAt = Date.now();
            await LocalDb.putHighlight(existing);
          }
        } catch (_) {}
      }
      if (hl.storageKey) {
        const res = await chrome.storage.local.get([hl.storageKey]);
        const cur = res[hl.storageKey];
        if (Array.isArray(cur)) {
          const nextArr = cur.map((x) => {
            if (x && x.id === hl.id) {
              const copy = { ...x };
              if (nextNote) copy.note = nextNote;
              else delete copy.note;
              return copy;
            }
            return x;
          });
          await chrome.storage.local.set({ [hl.storageKey]: nextArr });
        } else if (cur && typeof cur === 'object') {
          const nextObj = { ...cur };
          for (const [k, v] of Object.entries(nextObj)) {
            if (k === hl.id || (v && v.id === hl.id)) {
              const copy = { ...v };
              if (nextNote) copy.note = nextNote;
              else delete copy.note;
              nextObj[k] = copy;
            }
          }
          await chrome.storage.local.set({ [hl.storageKey]: nextObj });
        }
      }
      // Real-time sync to matching open tabs (#4 & #7)
      try {
        const tabs = await chrome.tabs.query({});
        tabs.forEach((t) => {
          if (t.id && (!hl.url || t.url === hl.url)) {
            chrome.tabs.sendMessage(t.id, {
              action: 'updateHighlightNoteOnPage',
              highlightId: hl.id,
              layerId: hl.layerId || '',
              note: nextNote
            }).catch(() => {});
          }
        });
      } catch (_) {}
      renderHighlights();
    });

    card.querySelector('.btn-hl-to-sticky')?.addEventListener('click', async () => {
      try {
        const tabs = await chrome.tabs.query({});
        const match = tabs.find((t) => t.id && (!hl.url || t.url === hl.url)) || tabs.find((t) => t.active && t.id);
        if (match?.id) {
          chrome.tabs.sendMessage(match.id, {
            action: 'createStickyFromHighlightNote',
            layerId: hl.layerId || '',
            highlight: {
              highlightId: hl.id,
              text: hl.text,
              note: hl.note,
              colorId: hl.colorId
            }
          }).catch(() => {});
        }
      } catch (_) {}
    });

    card.querySelector('.btn-hl-copy').addEventListener('click', (e) => {
      const btn = e.currentTarget;
      const copyBody = hl.note ? `"${hl.text}"\nNote: ${hl.note}\n${hl.url}` : `"${hl.text}"\n${hl.url}`;
      navigator.clipboard.writeText(copyBody).then(() => {
        btn.classList.add('is-success');
        btn.innerHTML = SP_ICONS.check;
        setTimeout(() => {
          btn.classList.remove('is-success');
          btn.innerHTML = SP_ICONS.copy;
        }, 1300);
      }).catch(() => {});
    });
    card.querySelector('.btn-hl-open').addEventListener('click', () => {
      if (hl.url) chrome.tabs.create({ url: hl.url });
    });
    card.querySelector('.btn-hl-del').addEventListener('click', async () => {
      if (!confirm('Delete this highlight?')) return;
      if (typeof LocalDb !== 'undefined' && typeof LocalDb.deleteHighlight === 'function') {
        await LocalDb.deleteHighlight(hl.id).catch(() => {});
      }
      if (hl.storageKey) {
        const res = await chrome.storage.local.get([hl.storageKey]);
        const cur = res[hl.storageKey];
        if (Array.isArray(cur)) {
          await chrome.storage.local.set({ [hl.storageKey]: cur.filter(x => x && x.id !== hl.id) });
        } else if (cur && typeof cur === 'object') {
          const next = { ...cur };
          delete next[hl.id];
          for (const [k, v] of Object.entries(next)) {
            if (v && v.id === hl.id) delete next[k];
          }
          await chrome.storage.local.set({ [hl.storageKey]: next });
        }
      }
      // Real-time sync removal to matching open tabs (#4)
      try {
        const tabs = await chrome.tabs.query({});
        tabs.forEach((t) => {
          if (t.id && (!hl.url || t.url === hl.url)) {
            chrome.tabs.sendMessage(t.id, {
              action: 'removeHighlightFromPage',
              highlightId: hl.id,
              layerId: hl.layerId || ''
            }).catch(() => {});
          }
        });
      } catch (_) {}
      renderHighlights();
    });
    listEl.appendChild(card);
  });
}

async function loadCanonicalBookmarksAndCollections() {
  const stored = await chrome.storage.local.get([
    'exl_bookmarks',
    'exl_bookmarks_v1',
    'exl_bookmark_collections',
    'exl_bookmark_collections_v1'
  ]);

  const collectionsMap = {};
  const addCol = (c, fallbackId) => {
    if (!c || typeof c !== 'object') return;
    const id = c.id || fallbackId;
    if (!id) return;
    const prev = collectionsMap[id];
    const mergedIds = Array.from(new Set([
      ...(Array.isArray(prev?.bookmarkIds) ? prev.bookmarkIds : []),
      ...(Array.isArray(c.bookmarkIds) ? c.bookmarkIds : [])
    ]));
    collectionsMap[id] = { ...(prev || {}), ...c, id, bookmarkIds: mergedIds };
  };

  if (typeof LocalDb !== 'undefined' && typeof LocalDb.getAllCollections === 'function') {
    try {
      const dbCols = await LocalDb.getAllCollections();
      if (Array.isArray(dbCols)) dbCols.forEach((c) => addCol(c, c?.id));
    } catch { /* ignore */ }
  }
  [stored.exl_bookmark_collections, stored.exl_bookmark_collections_v1].forEach((src) => {
    if (Array.isArray(src)) src.forEach((c) => addCol(c, c?.id));
    else if (src && typeof src === 'object') Object.entries(src).forEach(([k, c]) => addCol(c, k));
  });

  const bookmarksMap = {};
  const addBm = (b, fallbackId) => {
    if (!b || typeof b !== 'object') return;
    const id = b.id || fallbackId;
    if (!id) return;
    bookmarksMap[id] = { ...(bookmarksMap[id] || {}), ...b, id };
  };

  if (typeof LocalDb !== 'undefined' && typeof LocalDb.getAllBookmarks === 'function') {
    try {
      const dbBms = await LocalDb.getAllBookmarks();
      if (Array.isArray(dbBms)) dbBms.forEach((b) => addBm(b, b?.id));
    } catch { /* ignore */ }
  }
  [stored.exl_bookmarks, stored.exl_bookmarks_v1].forEach((src) => {
    if (Array.isArray(src)) src.forEach((b) => addBm(b, b?.id));
    else if (src && typeof src === 'object') Object.entries(src).forEach(([k, b]) => addBm(b, k));
  });

  return { bookmarksMap, collectionsMap };
}

async function saveCanonicalBookmarksAndCollections(bookmarksMap, collectionsMap) {
  await chrome.storage.local.set({
    exl_bookmarks_v1: bookmarksMap,
    exl_bookmark_collections_v1: collectionsMap,
    exl_bookmark_storage_version: 1
  });
  await chrome.storage.local.remove(['exl_bookmarks', 'exl_bookmark_collections']).catch(() => {});
}

async function createCollectionFromSidepanel() {
  const name = prompt('Enter new bookmark collection name:');
  if (!name || !name.trim()) return null;
  const { bookmarksMap, collectionsMap } = await loadCanonicalBookmarksAndCollections();
  const id = 'col_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  collectionsMap[id] = {
    id,
    name: name.trim().slice(0, 60),
    created: Date.now(),
    bookmarkIds: []
  };
  await saveCanonicalBookmarksAndCollections(bookmarksMap, collectionsMap);
  renderBookmarks();
  return id;
}

async function quickBookmarkCurrentPageFromSidepanel() {
  let targetUrl = currentTabUrl;
  let targetTitle = '';
  try {
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    let tab = activeTab;
    if (tab && tab.url && tab.url.startsWith('chrome-extension://')) {
      const windowTabs = await chrome.tabs.query({ currentWindow: true });
      const webTab = windowTabs.find((t) => t.url && /^https?:\/\//.test(t.url));
      if (webTab) tab = webTab;
    }
    if (tab && tab.url && /^https?:\/\//.test(tab.url)) {
      targetUrl = tab.url;
      targetTitle = tab.title || '';
    }
  } catch (_) {}

  if (!targetUrl || !/^https?:\/\//.test(targetUrl)) {
    alert('Open an http/https webpage first to bookmark it.');
    return;
  }

  const { bookmarksMap, collectionsMap } = await loadCanonicalBookmarksAndCollections();
  let colList = Object.values(collectionsMap);
  if (colList.length === 0) {
    const defId = 'col_default_general';
    collectionsMap[defId] = { id: defId, name: 'General', created: Date.now(), bookmarkIds: [] };
    colList = [collectionsMap[defId]];
  }
  const activeFilterCol = document.getElementById('bookmarks-collection-filter')?.value;
  const targetColId = (activeFilterCol && activeFilterCol !== 'all' && collectionsMap[activeFilterCol])
    ? activeFilterCol
    : colList[0].id;

  const bmId = 'bm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  bookmarksMap[bmId] = {
    id: bmId,
    title: (targetTitle || targetUrl).trim().slice(0, 100),
    url: targetUrl,
    description: '',
    collectionId: targetColId,
    created: Date.now()
  };
  collectionsMap[targetColId].bookmarkIds = Array.from(new Set([...(collectionsMap[targetColId].bookmarkIds || []), bmId]));

  await saveCanonicalBookmarksAndCollections(bookmarksMap, collectionsMap);
  renderBookmarks();
}

async function renderBookmarks() {
  const listEl = document.getElementById('bookmarks-list');
  if (!listEl) return;
  listEl.innerHTML = 'Loading...';

  const scope = document.getElementById('bookmarks-scope')?.value || 'all';
  const query = (document.getElementById('search-bookmarks')?.value || '').toLowerCase().trim();
  const { bookmarksMap, collectionsMap } = await loadCanonicalBookmarksAndCollections();

  // Populate collection filter dropdown
  const colFilterEl = document.getElementById('bookmarks-collection-filter');
  const colList = Object.values(collectionsMap).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  let selectedCol = colFilterEl?.value || 'all';
  if (colFilterEl) {
    colFilterEl.innerHTML = '<option value="all">All Collections</option>' +
      colList.map((c) => `<option value="${escapeHtml(c.id)}" ${c.id === selectedCol ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('');
    if (selectedCol !== 'all' && !collectionsMap[selectedCol]) {
      selectedCol = 'all';
      colFilterEl.value = 'all';
    }
  }

  const items = Object.values(bookmarksMap)
    .map((b) => ({
      ...b,
      title: b.title || b.name || b.url || 'Untitled Bookmark',
      url: b.url || '',
      description: b.description || '',
      collectionId: b.collectionId || '',
      collectionName: collectionsMap[b.collectionId]?.name || '',
      createdAt: b.createdAt || b.created || b.updatedAt || Date.now()
    }))
    .filter((bm) => {
      if (!matchesMediaScope(bm.url, scope)) return false;
      if (selectedCol !== 'all' && bm.collectionId !== selectedCol) return false;
      if (query) {
        const hay = `${bm.title} ${bm.url} ${bm.description} ${bm.collectionName}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    })
    .sort((a, b) => b.createdAt - a.createdAt);

  listEl.innerHTML = '';
  if (!items.length) {
    listEl.innerHTML = '<p style="color:#888; text-align:center;">No bookmarks found.</p>';
    return;
  }

  items.forEach((bm) => {
    const card = document.createElement('div');
    card.className = 'note-item bm-card';
    card.dataset.bookmarkId = bm.id;

    const colBadge = bm.collectionName
      ? `<span class="layer-badge" title="Collection: ${escapeHtml(bm.collectionName)}">${escapeHtml(bm.collectionName)}</span>`
      : '';

    const colOptionsHtml = colList.length
      ? colList.map((c) => `<option value="${escapeHtml(c.id)}" ${c.id === bm.collectionId ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')
      : '<option value="col_default_general">General</option>';

    card.innerHTML = `
      <div class="bm-header-row">
        <h4>🔖 <span>${escapeHtml(bm.title)}</span></h4>
        ${colBadge}
      </div>
      <small class="bm-url" style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escapeHtml(bm.url)}">${escapeHtml(bm.url)}</small>
      ${bm.description ? `<p class="bm-desc">${escapeHtml(bm.description)}</p>` : ''}
      <div class="bm-edit-panel hidden">
        <input type="text" class="search-input bm-edit-title" maxlength="100" placeholder="Bookmark title">
        <input type="url" class="search-input bm-edit-url" placeholder="https://...">
        <select class="select-input bm-edit-col" aria-label="Collection">${colOptionsHtml}</select>
        <textarea class="bm-edit-desc" maxlength="200" rows="2" placeholder="Description (optional)..."></textarea>
        <div class="hl-note-editor-actions">
          <button type="button" class="btn-hl-note-cancel bm-edit-cancel">Cancel</button>
          <button type="button" class="btn-hl-note-save bm-edit-save">Save</button>
        </div>
      </div>
      <div class="hl-card-actions">
        <button type="button" class="sp-icon-action btn-bm-edit" title="Edit bookmark" aria-label="Edit bookmark">${SP_ICONS.edit}</button>
        <button type="button" class="sp-icon-action btn-bm-copy" title="Copy bookmark URL" aria-label="Copy bookmark URL">${SP_ICONS.copy}</button>
        <button type="button" class="sp-icon-action btn-bm-open" title="Open bookmark" aria-label="Open bookmark">${SP_ICONS.open}</button>
        <button type="button" class="sp-icon-action is-danger btn-bm-del" title="Delete bookmark" aria-label="Delete bookmark">${SP_ICONS.trash}</button>
      </div>
    `;

    const editPanel = card.querySelector('.bm-edit-panel');
    const editTitle = card.querySelector('.bm-edit-title');
    const editUrl = card.querySelector('.bm-edit-url');
    const editCol = card.querySelector('.bm-edit-col');
    const editDesc = card.querySelector('.bm-edit-desc');
    editTitle.value = bm.title;
    editUrl.value = bm.url;
    editDesc.value = bm.description;

    card.querySelector('.btn-bm-edit').addEventListener('click', (e) => {
      e.stopPropagation();
      editPanel.classList.toggle('hidden');
      if (!editPanel.classList.contains('hidden')) editTitle.focus();
    });

    card.querySelector('.bm-edit-cancel').addEventListener('click', (e) => {
      e.stopPropagation();
      editTitle.value = bm.title;
      editUrl.value = bm.url;
      editDesc.value = bm.description;
      editPanel.classList.add('hidden');
    });

    card.querySelector('.bm-edit-save').addEventListener('click', async (e) => {
      e.stopPropagation();
      const nextTitle = editTitle.value.trim();
      const nextUrl = editUrl.value.trim();
      const nextColId = editCol.value;
      const nextDesc = editDesc.value.trim();
      if (!nextTitle) {
        alert('Title cannot be empty.');
        return;
      }
      try {
        new URL(nextUrl);
      } catch (_) {
        alert('Please enter a valid URL.');
        return;
      }
      const latest = await loadCanonicalBookmarksAndCollections();
      if (!latest.collectionsMap[nextColId]) {
        latest.collectionsMap[nextColId] = { id: nextColId, name: 'General', created: Date.now(), bookmarkIds: [] };
      }
      // Remove from old collection lists and attach to new collection
      Object.values(latest.collectionsMap).forEach((col) => {
        if (Array.isArray(col.bookmarkIds)) {
          col.bookmarkIds = col.bookmarkIds.filter((id) => id !== bm.id);
        }
      });
      latest.collectionsMap[nextColId].bookmarkIds.push(bm.id);
      latest.bookmarksMap[bm.id] = {
        ...(latest.bookmarksMap[bm.id] || bm),
        id: bm.id,
        title: nextTitle.slice(0, 100),
        url: nextUrl,
        description: nextDesc.slice(0, 200),
        collectionId: nextColId,
        updatedAt: Date.now()
      };
      await saveCanonicalBookmarksAndCollections(latest.bookmarksMap, latest.collectionsMap);
      if (typeof LocalDb !== 'undefined' && typeof LocalDb.putBookmark === 'function') {
        await LocalDb.putBookmark(latest.bookmarksMap[bm.id]).catch(() => {});
      }
      renderBookmarks();
    });

    card.querySelector('.btn-bm-copy').addEventListener('click', (e) => {
      e.stopPropagation();
      const btn = e.currentTarget;
      navigator.clipboard.writeText(bm.url || '').then(() => {
        btn.classList.add('is-success');
        btn.innerHTML = SP_ICONS.check;
        setTimeout(() => {
          btn.classList.remove('is-success');
          btn.innerHTML = SP_ICONS.copy;
        }, 1300);
      }).catch(() => {});
    });

    card.querySelector('.btn-bm-open').addEventListener('click', (e) => {
      e.stopPropagation();
      if (bm.url) chrome.tabs.create({ url: bm.url });
    });

    card.querySelector('.btn-bm-del').addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!confirm('Delete this bookmark?')) return;
      if (typeof LocalDb !== 'undefined' && typeof LocalDb.deleteBookmark === 'function') {
        await LocalDb.deleteBookmark(bm.id).catch(() => {});
      }
      const latest = await loadCanonicalBookmarksAndCollections();
      delete latest.bookmarksMap[bm.id];
      Object.values(latest.collectionsMap).forEach((col) => {
        if (Array.isArray(col.bookmarkIds)) {
          col.bookmarkIds = col.bookmarkIds.filter((id) => id !== bm.id);
        }
      });
      await saveCanonicalBookmarksAndCollections(latest.bookmarksMap, latest.collectionsMap);
      renderBookmarks();
    });

    listEl.appendChild(card);
  });
}

async function renderCaptured(payload = {}) {
  await renderScreenshots('captured-list', payload);
}

async function renderRecorded(payload = {}) {
  await renderRecordings('recorded-list', payload);
}

async function renderSaved(payload = {}) {
  await renderScreenshots('saved-list', payload);
}

function matchesMediaScope(itemUrl, scope) {
  if (!scope || scope === 'all') return true;
  if (scope === 'current_url') return itemUrl === currentTabUrl;
  if (scope === 'current_domain') {
    try {
      return new URL(itemUrl).hostname === new URL(currentTabUrl).hostname;
    } catch (_) {
      return false;
    }
  }
  return true;
}

function getDefaultMediaTitle(item, prefix) {
  if (item.title && item.title.trim()) return item.title.trim();
  let host = 'page';
  try { host = new URL(item.url).hostname.replace(/^www\./, ''); } catch (_) {}
  const d = new Date(item.timestamp || Date.now());
  const pad = (n) => String(n).padStart(2, '0');
  return `${prefix} · ${host} (${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())})`;
}

function sanitizeFilename(name, fallback) {
  const clean = String(name || '').trim().replace(/[<>:"/\\|?*]+/g, '_').replace(/\s+/g, '_').slice(0, 80);
  return clean || fallback;
}

async function renderScreenshots(containerId, payload = {}) {
  const listEl = document.getElementById(containerId);
  if (!listEl) return;
  listEl.innerHTML = 'Loading...';

  const scope = document.getElementById('captured-scope')?.value || 'all';
  const query = (document.getElementById('search-captured')?.value || '').toLowerCase().trim();

  try {
    const all = await chrome.storage.local.get(null);
    const entries = Object.entries(all)
      .filter(([k]) => k.startsWith('exl_screenshots_v1_'))
      .map(([key, v]) => ({ ...v, key }))
      .filter((item) => {
        if (!matchesMediaScope(item.url || '', scope)) return false;
        if (!query) return true;
        const title = getDefaultMediaTitle(item, 'Shot').toLowerCase();
        return title.includes(query) || (item.url || '').toLowerCase().includes(query);
      })
      .sort((a, b) => b.timestamp - a.timestamp);

    if (!entries.length) {
      listEl.innerHTML = '<p style="color:#888; text-align:center;">No screenshots found.</p>';
      return;
    }

    const highlightId = payload.justSavedId || screenshotHighlightState[containerId];
    if (payload.justSavedId) {
      screenshotHighlightState[containerId] = payload.justSavedId;
    }

    // Choose page, ensuring highlighted item is visible
    let currentPage = payload.page || screenshotPageState[containerId] || 1;
    if (highlightId) {
      const idx = entries.findIndex(item => item.id === highlightId);
      if (idx >= 0) {
        currentPage = Math.floor(idx / SCREENSHOT_PAGE_SIZE) + 1;
      }
    }

    const totalPages = Math.max(1, Math.ceil(entries.length / SCREENSHOT_PAGE_SIZE));
    currentPage = Math.min(Math.max(1, currentPage), totalPages);
    screenshotPageState[containerId] = currentPage;

    const start = (currentPage - 1) * SCREENSHOT_PAGE_SIZE;
    const pagedEntries = entries.slice(start, start + SCREENSHOT_PAGE_SIZE);

    listEl.innerHTML = '';

    const paginationTop = renderScreenshotPagination(containerId, currentPage, totalPages, payload, highlightId);
    if (paginationTop) listEl.appendChild(paginationTop);

    pagedEntries.forEach(item => listEl.appendChild(renderScreenshotCard(item, { ...payload, justSavedId: highlightId })));

    const paginationBottom = renderScreenshotPagination(containerId, currentPage, totalPages, payload, highlightId);
    if (paginationBottom) listEl.appendChild(paginationBottom);
  } catch (err) {
    listEl.innerHTML = '<p style="color:#c00; text-align:center;">Failed to load screenshots.</p>';
    console.error('[Sidepanel] Failed to render screenshots', err);
  }
}

function renderScreenshotPagination(containerId, currentPage, totalPages, payload, highlightId) {
  if (totalPages <= 1) return null;

  const nav = document.createElement('div');
  nav.className = 'screenshot-pagination';

  const prev = document.createElement('button');
  prev.textContent = 'Prev';
  prev.disabled = currentPage === 1;
  prev.addEventListener('click', () => {
    renderScreenshots(containerId, { ...payload, page: currentPage - 1, justSavedId: highlightId });
  });

  const info = document.createElement('span');
  info.textContent = `Page ${currentPage} of ${totalPages}`;

  const next = document.createElement('button');
  next.textContent = 'Next';
  next.disabled = currentPage === totalPages;
  next.addEventListener('click', () => {
    renderScreenshots(containerId, { ...payload, page: currentPage + 1, justSavedId: highlightId });
  });

  nav.appendChild(prev);
  nav.appendChild(info);
  nav.appendChild(next);
  return nav;
}

function renderScreenshotCard(item, payload) {
  const card = document.createElement('div');
  card.className = 'screenshot-card';
  card.dataset.screenshotId = item.id || '';
  const displayTitle = getDefaultMediaTitle(item, 'Shot');
  let hostLabel = '';
  try { hostLabel = new URL(item.url).hostname.replace(/^www\./, ''); } catch (_) {}
  const dimChip = item.width && item.height ? `<span class="media-meta-chip">${item.width}×${item.height}</span>` : '';
  const modeChip = item.captureMode ? `<span class="media-meta-chip">${escapeHtml(item.captureMode)}</span>` : '';

  card.innerHTML = `
    <div class="screenshot-card-top">
      <div class="screenshot-thumb-wrap"><img src="${item.thumbnail || item.dataUrl}" class="screenshot-thumb" alt="Screenshot thumbnail"></div>
      <div class="screenshot-meta">
        <div class="media-title-row">
          <input type="text" class="media-title-input" value="${escapeHtml(displayTitle)}" title="Click to rename screenshot" aria-label="Screenshot name">
        </div>
        <div class="screenshot-url" title="${escapeHtml(item.url)}">${escapeHtml(hostLabel || item.url)}</div>
        <div class="media-meta-chips">
          <span class="media-meta-chip">${new Date(item.timestamp).toLocaleString()}</span>
          ${modeChip}
          ${dimChip}
        </div>
      </div>
    </div>
    <div class="screenshot-actions">
      <button type="button" class="sp-icon-action is-accent" data-act="edit" title="Edit in Annotation Studio" aria-label="Edit in Annotation Studio">${SP_ICONS.edit}</button>
      <button type="button" class="sp-icon-action" data-act="open" title="Open in new tab" aria-label="Open in new tab">${SP_ICONS.open}</button>
      <button type="button" class="sp-icon-action" data-act="copy" title="Copy image to clipboard" aria-label="Copy image to clipboard">${SP_ICONS.copy}</button>
      <button type="button" class="sp-dl-btn" data-act="png" title="Download as PNG">${SP_ICONS.download}<span>PNG</span></button>
      <button type="button" class="sp-dl-btn" data-act="jpg" title="Download as JPEG">${SP_ICONS.download}<span>JPEG</span></button>
      <button type="button" class="sp-icon-action is-danger" data-act="delete" title="Delete screenshot" aria-label="Delete screenshot">${SP_ICONS.trash}</button>
    </div>`;

  const titleInput = card.querySelector('.media-title-input');
  const saveRename = async () => {
    const nextTitle = titleInput.value.trim();
    if (!item.key || nextTitle === (item.title || '')) return;
    item.title = nextTitle;
    const res = await chrome.storage.local.get([item.key]);
    if (res && res[item.key]) {
      await chrome.storage.local.set({ [item.key]: { ...res[item.key], title: nextTitle } });
    }
  };
  titleInput.addEventListener('blur', saveRename);
  titleInput.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') { ev.preventDefault(); titleInput.blur(); }
  });

  card.addEventListener('click', async (e) => {
    const actBtn = e.target.closest('[data-act]');
    const act = actBtn?.dataset?.act;
    if (!act) return;
    e.stopPropagation();
    const baseName = sanitizeFilename(titleInput.value || item.title, item.id || 'screenshot');
    switch (act) {
      case 'edit': {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab?.id || !tab.url?.startsWith('http')) {
          alert('Switch to an http/https webpage tab to open Annotation Studio.');
          return;
        }
        chrome.tabs.sendMessage(tab.id, { action: 'editSavedScreenshot', item }).catch(() => {
          alert('Reload the active webpage to open Annotation Studio.');
        });
        break;
      }
      case 'open':
        chrome.tabs.create({ url: item.dataUrl });
        break;
      case 'png':
        downloadDataUrl(item.dataUrl, `${baseName}.png`);
        break;
      case 'jpg':
        downloadDataUrl(item.dataUrl.replace('image/png', 'image/jpeg'), `${baseName}.jpg`);
        break;
      case 'copy':
        await copyDataUrl(item.dataUrl);
        actBtn.classList.add('is-success');
        actBtn.innerHTML = SP_ICONS.check;
        setTimeout(() => {
          actBtn.classList.remove('is-success');
          actBtn.innerHTML = SP_ICONS.copy;
        }, 1300);
        break;
      case 'delete':
        await deleteScreenshot(item);
        card.remove();
        break;
      default:
        break;
    }
  });

  if (payload && payload.justSavedId && payload.justSavedId === item.id) {
    card.classList.add('highlight');
  }

  return card;
}

// ============ Recordings (video) ============

async function renderRecordings(containerId, payload = {}) {
  const listEl = document.getElementById(containerId);
  if (!listEl) return;
  listEl.innerHTML = 'Loading...';

  const scope = document.getElementById('recorded-scope')?.value || 'all';
  const query = (document.getElementById('search-recorded')?.value || '').toLowerCase().trim();

  try {
    const all = await chrome.storage.local.get(null);
    const entries = Object.entries(all)
      .filter(([k]) => k.startsWith('exl_recordings_v1_'))
      .map(([key, v]) => ({ ...v, key }))
      .filter((item) => {
        if (!matchesMediaScope(item.url || '', scope)) return false;
        if (!query) return true;
        const title = getDefaultMediaTitle(item, 'Video').toLowerCase();
        return title.includes(query) || (item.url || '').toLowerCase().includes(query);
      })
      .sort((a, b) => b.timestamp - a.timestamp);

    if (!entries.length) {
      listEl.innerHTML = '<p style="color:#888; text-align:center;">No recordings found.</p>';
      return;
    }

    const highlightId = payload.justSavedId || recordingHighlightState[containerId];
    if (payload.justSavedId) {
      recordingHighlightState[containerId] = payload.justSavedId;
    }

    let currentPage = payload.page || recordingPageState[containerId] || 1;
    if (highlightId) {
      const idx = entries.findIndex(item => item.id === highlightId);
      if (idx >= 0) {
        currentPage = Math.floor(idx / SCREENSHOT_PAGE_SIZE) + 1;
      }
    }

    const totalPages = Math.max(1, Math.ceil(entries.length / SCREENSHOT_PAGE_SIZE));
    currentPage = Math.min(Math.max(1, currentPage), totalPages);
    recordingPageState[containerId] = currentPage;

    const start = (currentPage - 1) * SCREENSHOT_PAGE_SIZE;
    const pagedEntries = entries.slice(start, start + SCREENSHOT_PAGE_SIZE);

    listEl.innerHTML = '';

    const paginationTop = renderRecordingPagination(containerId, currentPage, totalPages, payload, highlightId);
    if (paginationTop) listEl.appendChild(paginationTop);

    pagedEntries.forEach(item => listEl.appendChild(renderRecordingCard(item, { ...payload, justSavedId: highlightId })));

    const paginationBottom = renderRecordingPagination(containerId, currentPage, totalPages, payload, highlightId);
    if (paginationBottom) listEl.appendChild(paginationBottom);
  } catch (err) {
    listEl.innerHTML = '<p style="color:#c00; text-align:center;">Failed to load recordings.</p>';
    console.error('[Sidepanel] Failed to render recordings', err);
  }
}

function renderRecordingPagination(containerId, currentPage, totalPages, payload, highlightId) {
  if (totalPages <= 1) return null;

  const nav = document.createElement('div');
  nav.className = 'screenshot-pagination';

  const prev = document.createElement('button');
  prev.textContent = 'Prev';
  prev.disabled = currentPage === 1;
  prev.addEventListener('click', () => {
    renderRecordings(containerId, { ...payload, page: currentPage - 1, justSavedId: highlightId });
  });

  const info = document.createElement('span');
  info.textContent = `Page ${currentPage} of ${totalPages}`;

  const next = document.createElement('button');
  next.textContent = 'Next';
  next.disabled = currentPage === totalPages;
  next.addEventListener('click', () => {
    renderRecordings(containerId, { ...payload, page: currentPage + 1, justSavedId: highlightId });
  });

  nav.appendChild(prev);
  nav.appendChild(info);
  nav.appendChild(next);
  return nav;
}

async function resolveRecordingObjectUrl(item) {
  if (!item) return null;
  if (item.hasIdbBlob && typeof LocalDb !== 'undefined' && typeof LocalDb.getRecordingBlob === 'function') {
    try {
      const rec = await LocalDb.getRecordingBlob(item.id);
      if (rec && rec.blob instanceof Blob) {
        return { url: URL.createObjectURL(rec.blob), blob: rec.blob, revoke: true };
      }
    } catch (err) {
      console.warn('[Sidepanel] Failed to read recording blob from LocalDb', err);
    }
  }
  if (item.dataUrl) {
    try {
      const res = await fetch(item.dataUrl);
      const blob = await res.blob();
      return { url: URL.createObjectURL(blob), blob, revoke: true };
    } catch (_) {
      return { url: item.dataUrl, blob: null, revoke: false };
    }
  }
  return null;
}

function renderRecordingCard(item, payload) {
  const card = document.createElement('div');
  card.className = 'screenshot-card recording-card';
  card.dataset.recordingId = item.id || '';
  const ext = (item.fileExt || (item.mimeType && item.mimeType.includes('mp4') ? 'mp4' : 'webm')).toLowerCase();
  const nativeFmtLabel = ext.toUpperCase();
  const displayTitle = getDefaultMediaTitle(item, 'Video');
  let hostLabel = '';
  try { hostLabel = new URL(item.url).hostname.replace(/^www\./, ''); } catch (_) {}

  const gifMaxMs = (typeof PenaVideoConverter !== 'undefined' && PenaVideoConverter.GIF_MAX_DURATION_MS) || 20000;
  const gifMaxSec = Math.round(gifMaxMs / 1000);
  const isGifTooLong = Boolean(item.durationMs && item.durationMs > gifMaxMs);
  const gifTooltip = isGifTooLong
    ? `GIF export is limited to videos ≤ ${gifMaxSec}s (this video is ${formatDuration(item.durationMs)})`
    : `Export & download as GIF (max ${gifMaxSec}s)`;

  card.innerHTML = `
    <div class="screenshot-card-top">
      <div class="screenshot-thumb-wrap recording-media-wrap">
        ${item.poster || item.thumbnail
          ? `<img src="${item.poster || item.thumbnail}" class="screenshot-thumb" alt="Recording preview">`
          : `<div class="screenshot-thumb" style="display:flex;align-items:center;justify-content:center;background:#0f172a;color:#94a3b8;font-size:12px;">🎥 Video</div>`}
      </div>
      <div class="screenshot-meta">
        <div class="media-title-row">
          <input type="text" class="media-title-input" value="${escapeHtml(displayTitle)}" title="Click to rename recording" aria-label="Recording name">
        </div>
        <div class="screenshot-url" title="${escapeHtml(item.url)}">${escapeHtml(hostLabel || item.url)}</div>
        <div class="media-meta-chips">
          <span class="media-meta-chip">${new Date(item.timestamp).toLocaleString()}</span>
          <span class="media-meta-chip">⏱ ${formatDuration(item.durationMs)}</span>
          <span class="media-meta-chip">💾 ${formatSize(item.sizeBytes)}</span>
        </div>
      </div>
    </div>
    <div class="screenshot-actions">
      <button type="button" class="sp-icon-action is-accent" data-act="play" title="Play / Pause video" aria-label="Play or pause video">${SP_ICONS.play}</button>
      <button type="button" class="sp-dl-btn" data-act="download" title="Download original ${nativeFmtLabel}">${SP_ICONS.download}<span>${nativeFmtLabel}</span></button>
      <button type="button" class="sp-dl-btn" data-act="toggle-mp4" title="Export & download as MP4 with resolution options">${SP_ICONS.download}<span>MP4</span></button>
      <button type="button" class="sp-dl-btn" data-act="toggle-gif" title="${escapeHtml(gifTooltip)}" ${isGifTooLong ? 'disabled' : ''}>${SP_ICONS.download}<span>GIF</span></button>
      <button type="button" class="sp-icon-action is-danger" data-act="delete" title="Delete recording" aria-label="Delete recording">${SP_ICONS.trash}</button>
    </div>
    <div class="video-export-drawer hidden" data-export-format="">
      <div class="video-export-row">
        <select class="select-input video-export-preset" aria-label="Export resolution quality">
          <option value="low">Low Res</option>
          <option value="normal" selected>Normal</option>
          <option value="high">High Res</option>
        </select>
        <span class="video-export-est">Est. —</span>
        <button type="button" class="sp-dl-btn is-active video-export-run" data-act="run-export" title="Start conversion and download">${SP_ICONS.download}<span class="video-export-run-label">MP4</span></button>
      </div>
      <div class="video-export-hint"></div>
      <div class="video-export-progress hidden"><div class="video-export-progress-fill"></div></div>
    </div>`;

  const titleInput = card.querySelector('.media-title-input');
  const saveRename = async () => {
    const nextTitle = titleInput.value.trim();
    if (!item.key || nextTitle === (item.title || '')) return;
    item.title = nextTitle;
    const res = await chrome.storage.local.get([item.key]);
    if (res && res[item.key]) {
      await chrome.storage.local.set({ [item.key]: { ...res[item.key], title: nextTitle } });
    }
  };
  titleInput.addEventListener('blur', saveRename);
  titleInput.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') { ev.preventDefault(); titleInput.blur(); }
  });

  const drawerEl = card.querySelector('.video-export-drawer');
  const presetSelect = card.querySelector('.video-export-preset');
  const estSpan = card.querySelector('.video-export-est');
  const hintEl = card.querySelector('.video-export-hint');
  const progressWrap = card.querySelector('.video-export-progress');
  const progressFill = card.querySelector('.video-export-progress-fill');
  const runBtn = card.querySelector('.video-export-run');
  const runLabel = card.querySelector('.video-export-run-label');
  const mp4ToggleBtn = card.querySelector('[data-act="toggle-mp4"]');
  const gifToggleBtn = card.querySelector('[data-act="toggle-gif"]');

  const updateExportEstimate = () => {
    const fmt = drawerEl.dataset.exportFormat || 'mp4';
    const presetKey = presetSelect.value || 'normal';
    if (typeof PenaVideoConverter !== 'undefined') {
      const estBytes = PenaVideoConverter.estimateSizeBytes(fmt, presetKey, item.durationMs || 5000, item.sizeBytes || 0);
      estSpan.textContent = `Est. ${PenaVideoConverter.formatEstimatedSize(estBytes)}`;
    } else {
      estSpan.textContent = 'Est. —';
    }
  };

  const openExportDrawer = (fmt) => {
    const wasSameOpen = !drawerEl.classList.contains('hidden') && drawerEl.dataset.exportFormat === fmt;
    mp4ToggleBtn?.classList.remove('is-active');
    gifToggleBtn?.classList.remove('is-active');
    if (wasSameOpen) {
      drawerEl.classList.add('hidden');
      drawerEl.dataset.exportFormat = '';
      return;
    }
    drawerEl.dataset.exportFormat = fmt;
    drawerEl.classList.remove('hidden');
    if (fmt === 'mp4') mp4ToggleBtn?.classList.add('is-active');
    if (fmt === 'gif') gifToggleBtn?.classList.add('is-active');

    if (typeof PenaVideoConverter !== 'undefined') {
      const presets = PenaVideoConverter.getPresets(fmt);
      const curVal = presetSelect.value || 'normal';
      presetSelect.innerHTML = ['low', 'normal', 'high'].map((k) => (
        `<option value="${k}" ${k === curVal ? 'selected' : ''}>${escapeHtml(presets[k].label)}</option>`
      )).join('');
    }
    runLabel.textContent = fmt.toUpperCase();
    hintEl.textContent = fmt === 'gif'
      ? `Animated GIF (max ${gifMaxSec}s). Encoded locally in your browser.`
      : 'H.264 MP4 re-encoded locally with selected resolution.';
    progressWrap.classList.add('hidden');
    progressFill.style.width = '0%';
    updateExportEstimate();
  };

  presetSelect.addEventListener('change', updateExportEstimate);

  let activeObjectUrl = null;
  let isConverting = false;

  card.addEventListener('click', async (e) => {
    const actBtn = e.target.closest('[data-act]');
    const act = actBtn?.dataset?.act;
    if (!act) return;
    e.stopPropagation();
    const baseName = sanitizeFilename(titleInput.value || item.title, item.id || 'recording');
    switch (act) {
      case 'play': {
        const wrap = card.querySelector('.recording-media-wrap');
        if (!wrap) return;
        const existingVideo = wrap.querySelector('video');
        if (existingVideo) {
          if (existingVideo.paused) existingVideo.play().catch(() => {});
          else existingVideo.pause();
          return;
        }
        const resolved = await resolveRecordingObjectUrl(item);
        if (!resolved || !resolved.url) {
          wrap.innerHTML = '<div style="padding:12px;color:#ef4444;font-size:12px;text-align:center;">Video data unavailable.</div>';
          return;
        }
        activeObjectUrl = resolved.revoke ? resolved.url : null;
        wrap.innerHTML = '';
        const shell = document.createElement('div');
        shell.className = 'recording-player-shell';

        const video = document.createElement('video');
        video.className = 'recording-inline-video';
        video.src = resolved.url;
        video.controls = true;
        video.playsInline = true;
        video.setAttribute('controlsList', 'nofullscreen');
        video.style.cssText = 'width:100%;max-height:240px;border-radius:6px;background:#000;display:block;';

        const fsBtn = document.createElement('button');
        fsBtn.type = 'button';
        fsBtn.className = 'sp-icon-action recording-fullscreen-btn';
        fsBtn.dataset.act = 'open-player-tab';
        fsBtn.title = 'Fullscreen (Open video in new tab)';
        fsBtn.setAttribute('aria-label', 'Open video in new tab');
        fsBtn.innerHTML = SP_ICONS.fullscreen;

        shell.appendChild(video);
        shell.appendChild(fsBtn);
        wrap.appendChild(shell);
        video.play().catch(() => {});
        break;
      }
      case 'open-player-tab': {
        const playerUrl = chrome.runtime.getURL(`video-player.html?id=${encodeURIComponent(item.id)}`);
        chrome.tabs.create({ url: playerUrl });
        break;
      }
      case 'download': {
        const resolved = await resolveRecordingObjectUrl(item);
        if (resolved && resolved.url) {
          downloadDataUrl(resolved.url, `${baseName}.${ext}`);
          if (resolved.revoke) setTimeout(() => URL.revokeObjectURL(resolved.url), 10000);
        }
        break;
      }
      case 'toggle-mp4':
        openExportDrawer('mp4');
        break;
      case 'toggle-gif':
        if (!isGifTooLong) openExportDrawer('gif');
        break;
      case 'run-export': {
        if (isConverting) return;
        const fmt = drawerEl.dataset.exportFormat || 'mp4';
        const presetKey = presetSelect.value || 'normal';
        const resolved = await resolveRecordingObjectUrl(item);
        if (!resolved || !resolved.blob) {
          hintEl.textContent = 'Recording video data unavailable.';
          return;
        }
        isConverting = true;
        runBtn.disabled = true;
        progressWrap.classList.remove('hidden');
        progressFill.style.width = '4%';
        hintEl.textContent = `Converting to ${fmt.toUpperCase()}…`;
        try {
          const onProgress = (ratio) => {
            const pct = Math.max(4, Math.min(100, Math.round(ratio * 100)));
            progressFill.style.width = `${pct}%`;
            hintEl.textContent = `Encoding ${fmt.toUpperCase()}… ${pct}%`;
          };
          const outBlob = fmt === 'gif'
            ? await PenaVideoConverter.convertToGif(resolved.blob, presetKey, onProgress, item.durationMs || 0)
            : await PenaVideoConverter.convertToMp4(resolved.blob, presetKey, onProgress, item.durationMs || 0);
          const outUrl = URL.createObjectURL(outBlob);
          downloadDataUrl(outUrl, `${baseName}_${presetKey}.${fmt}`);
          setTimeout(() => URL.revokeObjectURL(outUrl), 15000);
          hintEl.textContent = `Downloaded ${fmt.toUpperCase()} (${formatSize(outBlob.size)})`;
        } catch (err) {
          hintEl.textContent = `Export failed: ${err?.message || 'Unsupported format'}`;
        } finally {
          if (resolved.revoke && resolved.url) URL.revokeObjectURL(resolved.url);
          isConverting = false;
          runBtn.disabled = false;
        }
        break;
      }
      case 'delete':
        if (activeObjectUrl) {
          URL.revokeObjectURL(activeObjectUrl);
          activeObjectUrl = null;
        }
        await deleteRecording(item);
        card.remove();
        break;
      default:
        break;
    }
  });

  if (payload && payload.justSavedId && payload.justSavedId === item.id) {
    card.classList.add('highlight');
  }

  return card;
}

async function deleteRecording(item) {
  if (item.key) {
    await chrome.storage.local.remove(item.key);
  }
  if (item.id && typeof LocalDb !== 'undefined' && typeof LocalDb.deleteRecordingBlob === 'function') {
    await LocalDb.deleteRecordingBlob(item.id).catch(() => {});
  }
}

function formatDuration(ms) {
  if (!ms || Number.isNaN(ms)) return '—';
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function formatSize(bytes) {
  if (!bytes || Number.isNaN(bytes)) return '—';
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

async function deleteScreenshot(item) {
  if (!item.key) return;
  await chrome.storage.local.remove(item.key);
}

function downloadDataUrl(dataUrl, filename) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  a.click();
}

async function copyDataUrl(dataUrl) {
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
  } catch (err) {
    console.warn('[Sidepanel] Copy failed', err);
  }
}
