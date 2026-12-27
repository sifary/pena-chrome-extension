// Pena Service Worker Entry
importScripts('shared/v2-constants.js', 'shared/floating-config.js', 'modules/dataMigration.js', 'utils/storage.js', 'modules/localDb.js');

/** Reads a checkbox from the popup's Features tab. Everything is on until switched off. */
async function isFeatureEnabled(name) {
  const { exlibris } = await chrome.storage.sync.get(['exlibris']).catch(() => ({}));
  return exlibris?.features?.[name] !== false;
}

// ========== CONTEXT MENU MANAGEMENT ==========

async function syncContextMenus() {
  if (await isFeatureEnabled('contextMenu')) {
    createContextMenus();
  } else {
    chrome.contextMenus.removeAll();
  }
}

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'sync' || !changes.exlibris) return;
  const { oldValue, newValue } = changes.exlibris;
  if ((oldValue?.features?.contextMenu !== false) !== (newValue?.features?.contextMenu !== false)) {
    syncContextMenus();
  }
});

/**
 * Creates context menus for universal Unicode text formatting (idempotent across SW restarts)
 */
function createContextMenus() {
  chrome.contextMenus.removeAll(() => {
    // Parent menu - show on both selection and editable fields
    chrome.contextMenus.create({
      id: 'exlibris-text-format',
      title: 'Pena Text Formatter',
      contexts: ['selection', 'editable']
    });

    // Style submenu
    chrome.contextMenus.create({
      id: 'exlibris-style',
      parentId: 'exlibris-text-format',
      title: 'Style',
      contexts: ['selection']
    });

    chrome.contextMenus.create({
      id: 'exlibris-style-bold',
      parentId: 'exlibris-style',
      title: 'Bold (𝗕𝗼𝗹𝗱)',
      contexts: ['selection']
    });

    chrome.contextMenus.create({
      id: 'exlibris-style-italic',
      parentId: 'exlibris-style',
      title: 'Italic (𝘐𝘵𝘢𝘭𝘪𝘤)',
      contexts: ['selection']
    });

    chrome.contextMenus.create({
      id: 'exlibris-style-bolditalic',
      parentId: 'exlibris-style',
      title: 'Bold Italic (𝙄𝙩𝙖𝙡𝙞𝙘)',
      contexts: ['selection']
    });

    chrome.contextMenus.create({
      id: 'exlibris-style-boldserif',
      parentId: 'exlibris-style',
      title: 'Bold Serif (𝐒𝐞𝐫𝐢𝐟)',
      contexts: ['selection']
    });

    chrome.contextMenus.create({
      id: 'exlibris-style-code',
      parentId: 'exlibris-style',
      title: 'Code (𝙲𝚘𝚍𝚎)',
      contexts: ['selection']
    });

    chrome.contextMenus.create({
      id: 'exlibris-style-normal',
      parentId: 'exlibris-style',
      title: 'Remove Formatting',
      contexts: ['selection']
    });

    // Case submenu
    chrome.contextMenus.create({
      id: 'exlibris-case',
      parentId: 'exlibris-text-format',
      title: 'Case',
      contexts: ['selection']
    });

    chrome.contextMenus.create({
      id: 'exlibris-case-toggle',
      parentId: 'exlibris-case',
      title: 'Toggle Case',
      contexts: ['selection']
    });

    chrome.contextMenus.create({
      id: 'exlibris-case-upper',
      parentId: 'exlibris-case',
      title: 'UPPERCASE',
      contexts: ['selection']
    });

    chrome.contextMenus.create({
      id: 'exlibris-case-lower',
      parentId: 'exlibris-case',
      title: 'lowercase',
      contexts: ['selection']
    });

    chrome.contextMenus.create({
      id: 'exlibris-case-capital',
      parentId: 'exlibris-case',
      title: 'Capital Case',
      contexts: ['selection']
    });

    chrome.contextMenus.create({
      id: 'exlibris-case-sentence',
      parentId: 'exlibris-case',
      title: 'Sentence case',
      contexts: ['selection']
    });

    // Symbols submenu
    chrome.contextMenus.create({
      id: 'exlibris-symbols',
      parentId: 'exlibris-text-format',
      title: 'Insert Symbol',
      contexts: ['selection', 'editable']
    });

    const symbols = ['▪', '∘', '▫', '►', '▻', '▸', '▹', '▿', '▾', '⋯', '⋮', '✓', '★', '→'];
    symbols.forEach((symbol) => {
      chrome.contextMenus.create({
        id: `exlibris-symbol-${symbol}`,
        parentId: 'exlibris-symbols',
        title: symbol,
        contexts: ['selection', 'editable']
      });
    });

    console.log('[Background] Context menus created');
  });
}

// Context menu click handler
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId.startsWith('exlibris-') && tab?.id) {
    const sendOpts = typeof info.frameId === 'number' ? { frameId: info.frameId } : undefined;
    chrome.tabs.sendMessage(tab.id, {
      action: 'contextMenuClick',
      info: info
    }, sendOpts).catch(() => {
      // Tab may not have content script (e.g., chrome:// page)
    });
  }
});

// ========== MESSAGE & URL BOUNDARY HELPERS ==========

function isAllowedTabUrl(rawUrl) {
  if (typeof PenaV2 !== 'undefined' && typeof PenaV2.isSafeHttpOrExtUrl === 'function') {
    return PenaV2.isSafeHttpOrExtUrl(rawUrl);
  }
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  const trimmed = rawUrl.trim();
  const extOrigin = chrome.runtime.getURL('');
  if (trimmed.startsWith(extOrigin)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch (_) {
    return false;
  }
}

// ========== HIGHLIGHT STORAGE (SINGLE WRITER) ==========

/**
 * Pages, Side Panel and Reader View send only the highlights they changed. Changes are applied here
 * one at a time, so no tab can overwrite another tab's highlights with its own copy.
 */
let highlightWriteQueue = Promise.resolve();

function applyHighlightChanges(change) {
  const result = highlightWriteQueue.then(() => writeHighlightChanges(change));
  highlightWriteQueue = result.catch(() => {});
  return result;
}

function toHighlightMap(value) {
  const map = {};
  for (const [key, record] of Object.entries(value && typeof value === 'object' ? value : {})) {
    if (record && typeof record === 'object') map[record.id || key] = record;
  }
  return map;
}

async function writeHighlightChanges({ pageUrl, layerId, storageKey, upserts, deletes, clear }) {
  const canonicalKey = `exl_highlights_v1_${layerId}_${pageUrl}`;
  const targetKey = storageKey || canonicalKey;
  // Pages read these older keys too, so a deleted highlight has to leave all of them.
  const keys = [...new Set([
    `exl_highlights_${layerId}_${pageUrl}`,
    `exl_highlights_v2_${layerId}_${pageUrl}`,
    canonicalKey,
    targetKey
  ])];
  const stored = await chrome.storage.local.get(keys);
  const maps = Object.fromEntries(keys.map((key) => [key, toHighlightMap(stored[key])]));
  const updates = {};
  // Imports can store a plain list instead of an { id: record } object; keep whichever is there
  const stage = (key) => {
    updates[key] = Array.isArray(stored[key]) ? Object.values(maps[key]) : maps[key];
  };

  for (const key of keys) {
    const doomed = clear ? Object.keys(maps[key]) : deletes.filter((id) => maps[key][id]);
    if (!doomed.length) continue;
    doomed.forEach((id) => delete maps[key][id]);
    stage(key);
  }
  if (upserts.length) {
    upserts.forEach((record) => { maps[targetKey][record.id] = record; });
    stage(targetKey);
  }
  if (Object.keys(updates).length) {
    await chrome.storage.local.set(updates);
  }

  const remaining = Object.values(Object.assign({}, ...keys.map((key) => maps[key])));
  await mirrorHighlightsToIdb(pageUrl, layerId, remaining).catch((err) => {
    console.warn('[Background] Highlight mirror failed:', err?.message);
  });
  return remaining.length;
}

async function mirrorHighlightsToIdb(pageUrl, layerId, records) {
  if (typeof LocalDb === 'undefined') return;
  const keepIds = new Set(records.map((h) => h.id));
  const existing = await LocalDb.getHighlightsByUrl(pageUrl).catch(() => []);
  const stale = existing.filter((h) => (h.layerId || 'default') === layerId && !keepIds.has(h.id));
  await Promise.all(stale.map((h) => LocalDb.deleteHighlight(h.id)));
  if (records.length) {
    await LocalDb.bulkPutHighlights(records.map((h) => ({
      ...h,
      pageUrl: h.pageUrl || pageUrl,
      layerId: h.layerId || layerId,
      updatedAt: h.updatedAt || h.timestamp || Date.now()
    })));
  }
}

const RECORDING_TRANSITION_STALE_MS = 12000;

// Recordings a page is still sending, by recording id. A whole video is too large for one message.
const recordingUploads = new Map();

async function getRecordingState() {
  try {
    if (chrome.storage?.session) {
      const res = await chrome.storage.session.get('penaRecordingState');
      const entry = res?.penaRecordingState;
      if (entry && typeof entry.state === 'string') {
        const age = Date.now() - (entry.updatedAt || 0);
        if ((entry.state === 'starting' || entry.state === 'stopping') && age > RECORDING_TRANSITION_STALE_MS) {
          await chrome.storage.session.set({ penaRecordingState: { state: 'idle', updatedAt: Date.now() } });
          return { state: 'idle', updatedAt: Date.now() };
        }
        return entry;
      }
    }
  } catch (_) {}
  return { state: 'idle', updatedAt: 0 };
}

async function setRecordingState(state) {
  try {
    if (chrome.storage?.session) {
      await chrome.storage.session.set({
        penaRecordingState: { state: String(state || 'idle'), updatedAt: Date.now() }
      });
    }
  } catch (_) {}
}

async function getLastCaptureAt() {
  try {
    if (chrome.storage?.session) {
      const res = await chrome.storage.session.get('penaLastCaptureAt');
      return Number(res?.penaLastCaptureAt || 0);
    }
  } catch (_) {}
  return 0;
}

async function setLastCaptureAt(ts) {
  try {
    if (chrome.storage?.session) {
      await chrome.storage.session.set({ penaLastCaptureAt: Number(ts || Date.now()) });
    }
  } catch (_) {}
}

async function setCaptureLock(locked) {
  try {
    if (chrome.storage?.session) {
      await chrome.storage.session.set({ penaCaptureInProgress: Boolean(locked) });
    }
  } catch (e) {
    // Ignore session storage errors
  }
}

async function isCaptureLocked() {
  try {
    if (chrome.storage?.session) {
      const res = await chrome.storage.session.get('penaCaptureInProgress');
      return Boolean(res?.penaCaptureInProgress);
    }
  } catch (e) {
    // Ignore
  }
  return false;
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (!sender || sender.id !== chrome.runtime.id) {
    return false;
  }

  if (request.action === 'createContextMenus') {
    createContextMenus();
    sendResponse({ success: true });
    return true;
  }

  if (request.type === 'OPEN_SCREENSHOT_STUDIO') {
    (async () => {
      try {
        const createOpts = { active: true };
        if (typeof sender.tab?.index === 'number') {
          createOpts.index = sender.tab.index + 1;
        }
        if (typeof sender.tab?.windowId === 'number') {
          createOpts.windowId = sender.tab.windowId;
        }

        if (typeof request.editKey === 'string' && request.editKey.startsWith('exl_screenshots_v1_')) {
          createOpts.url = chrome.runtime.getURL(
            `screenshot-studio.html?editKey=${encodeURIComponent(request.editKey)}`
          );
          const tab = await chrome.tabs.create(createOpts);
          sendResponse({ success: true, tabId: tab?.id || null });
          return;
        }

        const payload = request.payload;
        if (!payload || typeof payload.dataUrl !== 'string' || !/^data:image\//i.test(payload.dataUrl.trim())) {
          sendResponse({ success: false, error: 'Invalid screenshot payload' });
          return;
        }

        const draftId = `ssdraft_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const draftRecord = {
          ...payload,
          id: draftId,
          timestamp: payload.timestamp || Date.now()
        };

        let src = 'session';
        const preferIdb = payload.dataUrl.length > 3800000 || !chrome.storage?.session;
        if (!preferIdb) {
          try {
            await chrome.storage.session.set({ [`penaScreenshotDraft_${draftId}`]: draftRecord });
          } catch (_) {
            src = 'idb';
          }
        } else {
          src = 'idb';
        }

        if (src === 'idb') {
          if (typeof LocalDb !== 'undefined' && typeof LocalDb.saveScreenshotDraft === 'function') {
            await LocalDb.saveScreenshotDraft(draftRecord);
          } else {
            throw new Error('Draft staging storage unavailable');
          }
        }

        createOpts.url = chrome.runtime.getURL(
          `screenshot-studio.html?draft=${encodeURIComponent(draftId)}&src=${src}`
        );
        const tab = await chrome.tabs.create(createOpts);
        sendResponse({ success: true, draftId, tabId: tab?.id || null });
      } catch (err) {
        sendResponse({ success: false, error: err?.message || 'Failed to launch Screenshot Studio' });
      }
    })();
    return true;
  }

  if (request.type === 'OPEN_SIDEPANEL') {
    (async () => {
      const targetTab = request.tab || 'current';
      if (chrome.storage?.session) {
        chrome.storage.session.set({
          penaPendingSidepanelTab: targetTab,
          penaPendingSidepanelPayload: request.payload || null
        }).catch(() => {});
      }
      try {
        const openOpts = sender.tab?.id
          ? { tabId: sender.tab.id }
          : { windowId: request.windowId || sender.tab?.windowId };
        await chrome.sidePanel.open(openOpts);
        setTimeout(() => {
          chrome.runtime.sendMessage({
            type: 'SIDEPANEL_FOCUS',
            tab: targetTab,
            payload: request.payload || null
          }).catch(() => {});
        }, 120);
        sendResponse({ success: true });
      } catch (err) {
        console.warn('[Background] sidePanel.open failed, opening fallback window:', err?.message);
        try {
          const url = chrome.runtime.getURL(`sidepanel.html?tab=${encodeURIComponent(targetTab)}`);
          await chrome.windows.create({ url, type: 'popup', width: 440, height: 740 });
          sendResponse({ success: true, fallbackWindow: true });
        } catch (winErr) {
          sendResponse({ success: false, error: winErr?.message || err?.message });
        }
      }
    })();
    return true;
  }

  if (request.type === 'START_TAB_RECORDING') {
    (async () => {
      let lockedStarting = false;
      try {
        const recLock = await getRecordingState();
        if (recLock.state === 'starting' || recLock.state === 'stopping') {
          sendResponse({ success: false, fallbackAllowed: false, error: 'Recording transition already in progress' });
          return;
        }
        if (recLock.state === 'recording') {
          const hasDocExisting = chrome.offscreen && typeof chrome.offscreen.hasDocument === 'function'
            ? await chrome.offscreen.hasDocument().catch(() => false)
            : false;
          const statusExisting = hasDocExisting
            ? await chrome.runtime.sendMessage({ type: 'OFFSCREEN_GET_STATUS' }).catch(() => null)
            : null;
          if (statusExisting && statusExisting.isRecording) {
            sendResponse({ success: false, fallbackAllowed: false, error: 'A tab recording is already active' });
            return;
          }
        }
        await setRecordingState('starting');
        lockedStarting = true;

        let tabId = typeof request.tabId === 'number' ? request.tabId : sender.tab?.id;
        let tabUrl = request.url || sender.tab?.url || '';
        if (typeof tabId !== 'number') {
          const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
          tabId = activeTab?.id;
          if (!tabUrl && activeTab?.url) tabUrl = activeTab.url;
        }
        if (typeof tabId !== 'number') {
          await setRecordingState('idle');
          sendResponse({ success: false, fallbackAllowed: true, error: 'No active tab ID' });
          return;
        }
        if (!chrome.tabCapture || typeof chrome.tabCapture.getMediaStreamId !== 'function' || !chrome.offscreen) {
          await setRecordingState('idle');
          sendResponse({ success: false, fallbackAllowed: true, error: 'tabCapture/offscreen unavailable' });
          return;
        }

        const getFreshStreamId = () => new Promise((resolve, reject) => {
          chrome.tabCapture.getMediaStreamId({ targetTabId: tabId }, (id) => {
            if (chrome.runtime.lastError || !id) {
              reject(new Error(chrome.runtime.lastError?.message || 'getMediaStreamId failed'));
            } else {
              resolve(id);
            }
          });
        });

        const hasDoc = await chrome.offscreen.hasDocument();
        if (!hasDoc) {
          await chrome.offscreen.createDocument({
            url: 'offscreen.html',
            reasons: ['USER_MEDIA'],
            justification: 'Record active tab video and audio directly without a site picker'
          });
          await new Promise((r) => setTimeout(r, 60));
        }

        const enforceSizeCap = await isFeatureEnabled('recordingQuotaEnforced');
        const startOffscreen = async (videoOnly) => {
          const streamId = await getFreshStreamId();
          const payload = {
            type: 'OFFSCREEN_START_RECORDING',
            streamId,
            videoOnly,
            tabId,
            url: tabUrl,
            layerId: request.layerId || 'default',
            maxDurationMs: request.maxDurationMs,
            maxSizeBytes: request.maxSizeBytes,
            enforceSizeCap
          };
          let r = await chrome.runtime.sendMessage(payload).catch(() => null);
          if (!r) {
            await new Promise((res) => setTimeout(res, 100));
            r = await chrome.runtime.sendMessage(payload).catch(() => null);
          }
          return r;
        };

        let resp = await startOffscreen(false);
        if (resp && resp.retryVideoOnly) {
          resp = await startOffscreen(true);
        }

        if (resp && resp.success) {
          const startedAt = resp.startedAt || Date.now();
          await setRecordingState('recording');
          if (chrome.storage?.session) {
            chrome.storage.session.set({
              penaActiveRecording: { tabId, startedAt, url: tabUrl }
            }).catch(() => {});
          }
          chrome.tabs.sendMessage(tabId, {
            type: 'TAB_RECORDING_STATUS',
            status: 'recording',
            startedAt
          }).catch(() => {});
        } else {
          await setRecordingState('idle');
        }

        sendResponse(resp || { success: false, fallbackAllowed: true, error: 'Offscreen did not respond' });
      } catch (err) {
        if (lockedStarting) await setRecordingState('idle');
        console.warn('[Background] START_TAB_RECORDING failed:', err?.message);
        sendResponse({ success: false, fallbackAllowed: true, error: err?.message || 'Failed to start tab recording' });
      }
    })();
    return true;
  }

  if (request.type === 'STOP_TAB_RECORDING') {
    (async () => {
      await setRecordingState('stopping');
      try {
        const resp = await chrome.runtime.sendMessage({ type: 'OFFSCREEN_STOP_RECORDING' });
        if (chrome.storage?.session) {
          chrome.storage.session.remove(['penaActiveRecording']).catch(() => {});
        }
        sendResponse(resp || { success: false });
      } catch (err) {
        if (chrome.storage?.session) {
          chrome.storage.session.remove(['penaActiveRecording']).catch(() => {});
        }
        sendResponse({ success: false, error: err?.message });
      } finally {
        await setRecordingState('idle');
      }
    })();
    return true;
  }

  if (request.type === 'GET_TAB_RECORDING_STATUS') {
    (async () => {
      try {
        const hasDoc = chrome.offscreen && typeof chrome.offscreen.hasDocument === 'function'
          ? await chrome.offscreen.hasDocument()
          : false;
        if (hasDoc) {
          const status = await chrome.runtime.sendMessage({ type: 'OFFSCREEN_GET_STATUS' }).catch(() => null);
          if (status && status.isRecording) {
            sendResponse({
              isRecording: true,
              tabId: status.tabId,
              startedAt: status.startedAt,
              url: status.url || ''
            });
            return;
          }
        }
        if (chrome.storage?.session) {
          await chrome.storage.session.remove(['penaActiveRecording']).catch(() => {});
        }
        sendResponse({ isRecording: false, tabId: null, startedAt: null, url: '' });
      } catch (err) {
        sendResponse({ isRecording: false, tabId: null, startedAt: null, url: '', error: err?.message });
      }
    })();
    return true;
  }

  if (request.type === 'SAVE_RECORDING_CHUNK') {
    try {
      if (sender?.id !== chrome.runtime.id || !request.id || !/^data:(video|audio)\//i.test(request.dataUrl || '')) {
        throw new Error('Unauthorized or invalid recording chunk');
      }
      if (request.index === 0) recordingUploads.set(request.id, []);
      const chunks = recordingUploads.get(request.id);
      if (chunks?.length !== request.index) throw new Error('Recording chunk out of order');
      chunks.push(PenaV2.dataUrlToBlob(request.dataUrl, /^(video|audio)\//i));
      sendResponse({ success: true });
    } catch (err) {
      recordingUploads.delete(request.id);
      sendResponse({ success: false, error: err?.message || 'Failed to receive recording chunk' });
    }
    return false;
  }

  if (request.type === 'SAVE_RECORDING_BLOB') {
    (async () => {
      try {
        const rec = request.recording || {};
        const chunks = recordingUploads.get(rec.id);
        recordingUploads.delete(rec.id);
        if (!rec.id || (!chunks && (typeof rec.dataUrl !== 'string' || !/^data:(video\/|audio\/|application\/octet-stream[;,])/i.test(rec.dataUrl)))) {
          sendResponse({ success: false, error: 'Invalid or missing recording payload' });
          return;
        }
        const blob = chunks
          ? new Blob(chunks, { type: rec.mimeType || 'video/webm' })
          : PenaV2.dataUrlToBlob(rec.dataUrl, /^(video\/|audio\/|application\/octet-stream$)/i);
        if (chunks && blob.size !== rec.sizeBytes) throw new Error('Recording arrived incomplete');
        let savedToIdb = false;
        if (typeof LocalDb !== 'undefined' && typeof LocalDb.saveRecordingBlob === 'function') {
          await LocalDb.saveRecordingBlob({
            id: rec.id,
            blob,
            poster: rec.poster || '',
            timestamp: rec.timestamp || Date.now(),
            url: rec.url || '',
            durationMs: rec.durationMs || 0,
            sizeBytes: rec.sizeBytes || blob.size,
            mimeType: rec.mimeType || blob.type || 'video/webm',
            fileExt: rec.fileExt || 'webm',
            layerId: rec.layerId || 'default'
          });
          savedToIdb = true;
        }
        const meta = {
          id: rec.id,
          poster: rec.poster || '',
          timestamp: rec.timestamp || Date.now(),
          url: rec.url || '',
          durationMs: rec.durationMs || 0,
          sizeBytes: rec.sizeBytes || blob.size,
          mimeType: rec.mimeType || blob.type || 'video/webm',
          fileExt: rec.fileExt || 'webm',
          layerId: rec.layerId || 'default',
          hasIdbBlob: savedToIdb
        };
        if (!savedToIdb) {
          if (!rec.dataUrl) throw new Error('Recording database is unavailable');
          meta.dataUrl = rec.dataUrl;
        }
        const urlHash = (meta.url || '').substring(0, 50).replace(/[^a-zA-Z0-9]/g, '_');
        const storageKey = `exl_recordings_v1_${meta.layerId}_${urlHash}_${meta.id}`;
        await chrome.storage.local.set({ [storageKey]: meta });
        if (!request.skipAutoStudio) {
          maybeAutoOpenVideoStudio(meta.id).catch(() => {});
        }
        sendResponse({ success: true, hasIdbBlob: savedToIdb, storageKey });
      } catch (err) {
        sendResponse({ success: false, error: err?.message || 'Failed to save recording blob' });
      }
    })();
    return true;
  }

  async function openVideoStudioTab(recordingId) {
    if (!recordingId || typeof recordingId !== 'string') return false;
    const studioUrl = chrome.runtime.getURL(`video-player.html?id=${encodeURIComponent(recordingId)}&studio=1`);
    try {
      const existingTabs = await chrome.tabs.query({});
      const match = existingTabs.find((t) => t.url && t.url.startsWith(chrome.runtime.getURL('video-player.html')) && t.url.includes(`id=${encodeURIComponent(recordingId)}`));
      if (match?.id) {
        await chrome.tabs.update(match.id, { active: true, url: studioUrl });
        if (typeof match.windowId === 'number') {
          await chrome.windows.update(match.windowId, { focused: true }).catch(() => {});
        }
        return true;
      }
    } catch (_) {}
    await chrome.tabs.create({ url: studioUrl });
    return true;
  }

  async function maybeAutoOpenVideoStudio(recordingId) {
    if (!recordingId) return;
    try {
      const prefs = typeof PenaV2 !== 'undefined' && typeof PenaV2.getVideoStudioPrefs === 'function'
        ? await PenaV2.getVideoStudioPrefs()
        : { autoOpenOnStop: false };
      if (prefs && prefs.autoOpenOnStop === true) {
        await openVideoStudioTab(recordingId);
      }
    } catch (_) {}
  }

  if (request.type === 'OPEN_VIDEO_STUDIO') {
    if (sender?.id !== chrome.runtime.id) {
      sendResponse({ success: false, error: 'Unauthorized sender' });
      return false;
    }
    (async () => {
      try {
        const ok = await openVideoStudioTab(request.recordingId);
        sendResponse({ success: ok });
      } catch (err) {
        sendResponse({ success: false, error: err?.message || 'Failed to open Video Studio' });
      }
    })();
    return true;
  }

  if (request.type === 'OFFSCREEN_SAVE_RECORDING_META') {
    const extOrigin = chrome.runtime.getURL('');
    const isExtensionSender = !sender?.tab || (typeof sender?.url === 'string' && sender.url.startsWith(extOrigin));
    if (!isExtensionSender || typeof request.storageKey !== 'string' || !request.storageKey.startsWith('exl_recordings_v1_')) {
      sendResponse({ success: false, error: 'Unauthorized recording metadata request' });
      return false;
    }
    (async () => {
      try {
        if (request.storageKey && request.recordingMeta) {
          await chrome.storage.local.set({ [request.storageKey]: request.recordingMeta });
        }
        if (chrome.storage?.session) {
          chrome.storage.session.remove(['penaActiveRecording']).catch(() => {});
        }
        await setRecordingState('idle');
        if (typeof request.tabId === 'number') {
          chrome.tabs.sendMessage(request.tabId, {
            type: 'TAB_RECORDING_STATUS',
            status: 'saved',
            durationMs: request.durationMs,
            sizeBytes: request.sizeBytes,
            recordingId: request.recordingId,
            url: request.url
          }).catch(() => {});
        }
        if (!request.skipAutoStudio && request.recordingId) {
          maybeAutoOpenVideoStudio(request.recordingId).catch(() => {});
        }
        if (chrome.offscreen && typeof chrome.offscreen.closeDocument === 'function') {
          setTimeout(() => {
            chrome.offscreen.closeDocument().catch(() => {});
          }, 250);
        }
        sendResponse({ success: true });
      } catch (err) {
        if (typeof request.tabId === 'number') {
          chrome.tabs.sendMessage(request.tabId, {
            type: 'TAB_RECORDING_STATUS',
            status: 'error',
            error: err?.message || 'Failed to save recording metadata'
          }).catch(() => {});
        }
        sendResponse({ success: false, error: err?.message });
      }
    })();
    return true;
  }

  if (request.type === 'RECORDING_STATE_CHANGED') {
    const isTerminal = request.status === 'saved' || request.status === 'discarded' || request.status === 'error';
    if (isTerminal) {
      if (chrome.storage?.session) {
        chrome.storage.session.remove(['penaActiveRecording']).catch(() => {});
      }
      setRecordingState('idle').catch(() => {});
      // Close offscreen document cleanly after terminal recording state so stale media/audio handles never leak
      if (chrome.offscreen && typeof chrome.offscreen.closeDocument === 'function') {
        setTimeout(() => {
          chrome.offscreen.closeDocument().catch(() => {});
        }, 250);
      }
    }
    if (typeof request.tabId === 'number') {
      chrome.tabs.sendMessage(request.tabId, {
        type: 'TAB_RECORDING_STATUS',
        status: request.status,
        startedAt: request.startedAt,
        durationMs: request.durationMs,
        sizeBytes: request.sizeBytes,
        recordingId: request.recordingId,
        url: request.url,
        error: request.error,
        reason: request.reason
      }).catch(() => {});
    }
    sendResponse({ received: true });
    return true;
  }

  if (request.action === 'openStorageManager') {
    (async () => {
      if (chrome.storage?.session) {
        chrome.storage.session.set({ penaPendingSidepanelTab: 'settings' }).catch(() => {});
      }
      try {
        const openOpts = sender.tab?.id
          ? { tabId: sender.tab.id }
          : { windowId: sender.tab?.windowId };
        await chrome.sidePanel.open(openOpts);
        setTimeout(() => {
          chrome.runtime.sendMessage({ type: 'SIDEPANEL_FOCUS', tab: 'settings' }).catch(() => {});
        }, 120);
        sendResponse({ success: true });
      } catch (err) {
        sendResponse({ success: false, error: err?.message });
      }
    })();
    return true;
  }

  if (request.type === 'APPLY_HIGHLIGHT_CHANGES') {
    const pageUrl = typeof request.pageUrl === 'string' ? request.pageUrl : '';
    const storageKey = typeof request.storageKey === 'string' ? request.storageKey : '';
    if (sender?.id !== chrome.runtime.id || !pageUrl || (storageKey && !storageKey.startsWith('exl_highlights_'))) {
      sendResponse({ success: false, error: 'Unauthorized or invalid highlight change' });
      return false;
    }
    applyHighlightChanges({
      pageUrl,
      layerId: String(request.layerId || 'default'),
      storageKey,
      upserts: (Array.isArray(request.upserts) ? request.upserts : []).filter((h) => h && typeof h === 'object' && h.id),
      deletes: (Array.isArray(request.deletes) ? request.deletes : []).map(String),
      clear: request.clear === true
    })
      .then((count) => sendResponse({ success: true, count }))
      .catch((err) => sendResponse({ success: false, error: err?.message || 'Failed to save highlights' }));
    return true;
  }

  if (request.type === 'DELETE_HIGHLIGHT_FROM_IDB') {
    if (sender?.id !== chrome.runtime.id || !request.id) {
      sendResponse({ success: false, error: 'Unauthorized or missing id' });
      return false;
    }
    (async () => {
      try {
        await LocalDb.deleteHighlight(request.id);
        sendResponse({ success: true });
      } catch (err) {
        sendResponse({ success: false, error: err?.message });
      }
    })();
    return true;
  }

  if (request.type === 'SAVE_PAGE_VERSION') {
    if (sender?.id !== chrome.runtime.id) {
      sendResponse({ success: false, error: 'Unauthorized sender' });
      return false;
    }
    (async () => {
      try {
        const snap = request.snapshot || {};
        if (!snap.pageUrl || !snap.contentHash) {
          sendResponse({ success: false, error: 'Missing snapshot URL or contentHash' });
          return;
        }
        const existing = await LocalDb.getPageVersionsByUrl(snap.pageUrl).catch(() => []);
        existing.sort((a, b) => (a.versionNumber || 1) - (b.versionNumber || 1));
        const latest = existing[existing.length - 1] || null;
        const explicitMode = request.explicitMode || 'auto';
        const now = Date.now();

        // Deduplicate identical captures automatically
        if (latest && latest.contentHash === snap.contentHash) {
          const refreshed = { ...latest, lastVerifiedAt: now, updatedAt: now };
          await LocalDb.putPageVersion(refreshed);
          sendResponse({ success: true, deduplicated: true, versionId: latest.versionId, versionCount: existing.length });
          return;
        }

        // Non-destructive drift handling: never auto-overwrite existing versions
        if (latest && explicitMode === 'auto') {
          const flagged = {
            ...latest,
            driftDetectedAt: now,
            pendingLiveSnapshot: {
              title: snap.title,
              contentHash: snap.contentHash,
              plainText: snap.plainText,
              sanitizedHtml: snap.sanitizedHtml,
              blocks: snap.blocks || [],
              wordCount: snap.wordCount || 0,
              capturedAt: now
            },
            updatedAt: now
          };
          await LocalDb.putPageVersion(flagged);
          sendResponse({ success: true, drifted: true, versionId: latest.versionId, versionCount: existing.length });
          return;
        }

        if (latest && explicitMode === 'update_version') {
          const updated = {
            ...latest,
            ...snap,
            versionId: latest.versionId,
            versionNumber: latest.versionNumber || 1,
            capturedAt: now,
            lastVerifiedAt: now,
            driftDetectedAt: null,
            pendingLiveSnapshot: null,
            updatedAt: now
          };
          await LocalDb.putPageVersion(updated);
          sendResponse({ success: true, updated: true, versionId: updated.versionId, versionCount: existing.length });
          return;
        }

        // First capture OR explicit 'keep_both' -> append new version record
        const nextNum = (latest?.versionNumber || 0) + 1;
        const versionId = `pv_${now}_${Math.random().toString(36).slice(2, 8)}`;
        const record = {
          versionId,
          versionNumber: nextNum,
          pageUrl: snap.pageUrl,
          canonicalUrl: snap.canonicalUrl || snap.pageUrl,
          domain: (snap.domain || '').replace(/^www\./, '').toLowerCase(),
          title: snap.title || snap.pageUrl,
          byline: snap.byline || '',
          publishedTime: snap.publishedTime || '',
          siteName: snap.siteName || '',
          lang: snap.lang || 'en',
          wordCount: snap.wordCount || 0,
          contentHash: snap.contentHash,
          plainText: snap.plainText || '',
          sanitizedHtml: snap.sanitizedHtml || '',
          blocks: Array.isArray(snap.blocks) ? snap.blocks : [],
          capturedAt: snap.capturedAt || now,
          lastVerifiedAt: now,
          pinned: Boolean(request.pinned),
          driftDetectedAt: null,
          pendingLiveSnapshot: null,
          updatedAt: now
        };
        if (latest && latest.pendingLiveSnapshot) {
          await LocalDb.putPageVersion({ ...latest, driftDetectedAt: null, pendingLiveSnapshot: null, updatedAt: now });
        }
        await LocalDb.putPageVersion(record);
        sendResponse({ success: true, created: true, versionId, versionNumber: nextNum, versionCount: existing.length + 1 });
      } catch (err) {
        sendResponse({ success: false, error: err?.message });
      }
    })();
    return true;
  }

  if (request.type === 'GET_PAGE_VERSIONS') {
    if (sender?.id !== chrome.runtime.id) {
      sendResponse({ success: false, error: 'Unauthorized sender' });
      return false;
    }
    (async () => {
      try {
        let versions;
        if (request.versionId) {
          const single = await LocalDb.getPageVersion(request.versionId);
          versions = single ? [single] : [];
        } else if (request.pageUrl) {
          versions = await LocalDb.getPageVersionsByUrl(request.pageUrl);
        } else if (request.domain) {
          versions = await LocalDb.getPageVersionsByDomain(request.domain);
        } else {
          versions = await LocalDb.getAllPageVersions();
        }
        versions.sort((a, b) => (b.capturedAt || 0) - (a.capturedAt || 0));
        sendResponse({ success: true, versions });
      } catch (err) {
        sendResponse({ success: false, error: err?.message, versions: [] });
      }
    })();
    return true;
  }

  if (request.type === 'CHECK_PAGE_VERSION') {
    if (sender?.id !== chrome.runtime.id) {
      sendResponse({ success: false, error: 'Unauthorized sender' });
      return false;
    }
    (async () => {
      try {
        const pageUrl = String(request.pageUrl || '');
        const snap = request.snapshot || null;
        const versions = pageUrl ? await LocalDb.getPageVersionsByUrl(pageUrl).catch(() => []) : [];
        versions.sort((a, b) => (a.versionNumber || 1) - (b.versionNumber || 1));
        const latest = versions[versions.length - 1] || null;
        if (!latest) {
          sendResponse({ success: true, hasSavedVersion: false, drifted: false });
          return;
        }
        if (snap && snap.contentHash && snap.contentHash !== latest.contentHash) {
          const now = Date.now();
          await LocalDb.putPageVersion({
            ...latest,
            driftDetectedAt: now,
            pendingLiveSnapshot: {
              title: snap.title,
              contentHash: snap.contentHash,
              plainText: snap.plainText,
              sanitizedHtml: snap.sanitizedHtml,
              blocks: snap.blocks || [],
              wordCount: snap.wordCount || 0,
              capturedAt: now
            },
            updatedAt: now
          });
          sendResponse({
            success: true,
            hasSavedVersion: true,
            drifted: true,
            versionId: latest.versionId,
            capturedAt: latest.capturedAt
          });
          return;
        }
        await LocalDb.putPageVersion({ ...latest, lastVerifiedAt: Date.now() });
        sendResponse({ success: true, hasSavedVersion: true, drifted: false, versionId: latest.versionId });
      } catch (err) {
        sendResponse({ success: false, error: err?.message });
      }
    })();
    return true;
  }

  if (request.type === 'RESOLVE_VERSION_DIFF') {
    if (sender?.id !== chrome.runtime.id) {
      sendResponse({ success: false, error: 'Unauthorized sender' });
      return false;
    }
    (async () => {
      try {
        const { pageUrl, versionId, action } = request;
        let target = versionId ? await LocalDb.getPageVersion(versionId) : null;
        if (!target && pageUrl) {
          const list = await LocalDb.getPageVersionsByUrl(pageUrl);
          list.sort((a, b) => (b.versionNumber || 1) - (a.versionNumber || 1));
          target = list[0] || null;
        }
        if (!target) {
          sendResponse({ success: true, resolved: true, noVersion: true });
          return;
        }
        const now = Date.now();
        if (action === 'keep_original') {
          await LocalDb.putPageVersion({ ...target, driftDetectedAt: null, pendingLiveSnapshot: null, updatedAt: now });
          sendResponse({ success: true, action, versionId: target.versionId });
          return;
        }
        const pending = target.pendingLiveSnapshot || request.liveSnapshot;
        if (!pending) {
          sendResponse({ success: true, action, versionId: target.versionId });
          return;
        }
        if (action === 'update_version') {
          await LocalDb.putPageVersion({
            ...target,
            ...pending,
            versionId: target.versionId,
            versionNumber: target.versionNumber || 1,
            capturedAt: now,
            lastVerifiedAt: now,
            driftDetectedAt: null,
            pendingLiveSnapshot: null,
            updatedAt: now
          });
          sendResponse({ success: true, action, versionId: target.versionId });
          return;
        }
        if (action === 'keep_both') {
          const all = await LocalDb.getPageVersionsByUrl(target.pageUrl);
          const maxNum = all.reduce((m, v) => Math.max(m, v.versionNumber || 1), 1);
          const newVersionId = `pv_${now}_${Math.random().toString(36).slice(2, 8)}`;
          await LocalDb.putPageVersion({ ...target, driftDetectedAt: null, pendingLiveSnapshot: null, updatedAt: now });
          await LocalDb.putPageVersion({
            ...target,
            ...pending,
            versionId: newVersionId,
            versionNumber: maxNum + 1,
            capturedAt: now,
            lastVerifiedAt: now,
            driftDetectedAt: null,
            pendingLiveSnapshot: null,
            updatedAt: now
          });
          sendResponse({ success: true, action, versionId: newVersionId, versionNumber: maxNum + 1 });
          return;
        }
        sendResponse({ success: false, error: 'Unsupported diff action' });
      } catch (err) {
        sendResponse({ success: false, error: err?.message });
      }
    })();
    return true;
  }

  if (request.type === 'DELETE_SITE_ARCHIVE') {
    if (sender?.id !== chrome.runtime.id) {
      sendResponse({ success: false, error: 'Unauthorized sender' });
      return false;
    }
    (async () => {
      try {
        const domain = String(request.domain || '').replace(/^www\./, '').toLowerCase();
        if (!domain) {
          sendResponse({ success: false, error: 'Missing domain' });
          return;
        }
        const deletedVersions = await LocalDb.deletePageVersionsByDomain(domain);
        let deletedLocalKeys = 0;
        if (request.includeAllSiteData) {
          const allLocal = await chrome.storage.local.get(null);
          const keysToRemove = [];
          for (const key of Object.keys(allLocal || {})) {
            if ((key.startsWith('exl_highlights_') || key.startsWith('exl_notes_') || key.startsWith('exl_screenshots_')) &&
                key.toLowerCase().includes(domain)) {
              keysToRemove.push(key);
            }
          }
          if (keysToRemove.length > 0) {
            await chrome.storage.local.remove(keysToRemove);
            deletedLocalKeys = keysToRemove.length;
          }
        }
        sendResponse({ success: true, domain, deletedVersions, deletedLocalKeys });
      } catch (err) {
        sendResponse({ success: false, error: err?.message });
      }
    })();
    return true;
  }

  if (request.type === 'GET_STORAGE_REPORT') {
    if (sender?.id !== chrome.runtime.id) {
      sendResponse({ success: false, error: 'Unauthorized sender' });
      return false;
    }
    (async () => {
      try {
        const idbMetrics = await LocalDb.getStorageMetrics();
        const allLocal = await chrome.storage.local.get(null);
        const categories = {
          highlights: 0,
          notes: 0,
          pageVersions: idbMetrics.pageVersionsBytes || 0,
          screenshots: 0,
          recordings: idbMetrics.recordingsBytes || 0,
          other: 0
        };
        const byDomain = { ...(idbMetrics.byDomain || {}) };

        const addDomain = (urlOrHost, bytes) => {
          let host = '';
          try {
            host = urlOrHost.startsWith('http') ? new URL(urlOrHost).hostname : urlOrHost;
          } catch (_) {
            host = urlOrHost;
          }
          host = String(host || 'other').replace(/^www\./, '').toLowerCase() || 'other';
          if (!byDomain[host]) {
            byDomain[host] = { domain: host, totalBytes: 0, pageVersionsCount: 0, highlightsCount: 0, recordingsCount: 0 };
          }
          byDomain[host].totalBytes += bytes;
        };

        for (const [k, v] of Object.entries(allLocal || {})) {
          const sz = (JSON.stringify(v) || '').length * 2;
          if (k.startsWith('exl_highlights_')) {
            categories.highlights += sz;
            const urlMatch = k.match(/https?:\/\/[^\s]+/);
            if (urlMatch) addDomain(urlMatch[0], sz);
          } else if (k.startsWith('exl_notes_') || k === 'notes_map') {
            categories.notes += sz;
          } else if (k.startsWith('exl_screenshots_')) {
            categories.screenshots += sz;
            if (v?.url) addDomain(v.url, sz);
          } else if (k.startsWith('exl_recordings_')) {
            categories.recordings += sz;
          } else {
            categories.other += sz;
          }
        }

        const totalBytes = Object.values(categories).reduce((a, b) => a + b, 0);
        const sites = Object.values(byDomain)
          .filter((s) => s.domain !== 'other' && (s.totalBytes > 0 || s.pageVersionsCount > 0))
          .sort((a, b) => b.totalBytes - a.totalBytes);

        sendResponse({
          success: true,
          totalBytes,
          categories,
          counts: {
            pageVersions: idbMetrics.pageVersionsCount,
            recordings: idbMetrics.recordingsCount,
            highlights: idbMetrics.highlightsCount
          },
          sites
        });
      } catch (err) {
        sendResponse({ success: false, error: err?.message });
      }
    })();
    return true;
  }

  if (request.type === 'OPEN_READER_VIEW') {
    if (sender?.id !== chrome.runtime.id) {
      sendResponse({ success: false, error: 'Unauthorized sender' });
      return false;
    }
    (async () => {
      try {
        const params = new URLSearchParams();
        if (request.versionId) params.set('versionId', String(request.versionId));
        if (request.url) params.set('url', String(request.url));
        const tabId = typeof request.tabId === 'number' ? request.tabId : sender.tab?.id;
        if (typeof tabId === 'number' && !request.versionId) params.set('tabId', String(tabId));
        const qs = params.toString();
        const readerUrl = chrome.runtime.getURL(`reader.html${qs ? `?${qs}` : ''}`);
        await chrome.tabs.create({ url: readerUrl, active: true });
        sendResponse({ success: true, url: readerUrl });
      } catch (err) {
        sendResponse({ success: false, error: err?.message });
      }
    })();
    return true;
  }

  if (request.type === 'OPEN_WORLD_CLOCK') {
    chrome.tabs.create({ url: chrome.runtime.getURL('worldclock.html') }, () => {
      if (chrome.runtime.lastError) {
        sendResponse({ success: false, error: chrome.runtime.lastError.message });
      } else {
        sendResponse({ success: true });
      }
    });
    return true;
  }

  if (request.type === 'OPEN_TAB') {
    if (!isAllowedTabUrl(request.url)) {
      sendResponse({ success: false, error: 'Blocked unsupported URL protocol' });
      return false;
    }
    try {
      chrome.tabs.create({ url: request.url.trim() }, () => {
        if (chrome.runtime.lastError) {
          sendResponse({ success: false, error: chrome.runtime.lastError?.message });
        } else {
          sendResponse({ success: true });
        }
      });
    } catch (err) {
      sendResponse({ success: false, error: err?.message });
    }
    return true;
  }

  if (request.type === 'EXT_OPEN_PLAYGROUND') {
    (async () => {
      try {
        const targetUrl = chrome.runtime.getURL('playground.html');
        const existingTabs = await chrome.tabs.query({ url: targetUrl });
        if (existingTabs.length > 0 && existingTabs[0].id) {
          await chrome.tabs.update(existingTabs[0].id, { active: true });
          await chrome.windows.update(existingTabs[0].windowId, { focused: true });
        } else {
          await chrome.tabs.create({ url: targetUrl, active: true });
        }
        sendResponse({ success: true });
      } catch (err) {
        sendResponse({ success: false, error: err?.message });
      }
    })();
    return true;
  }

  if (request.type === 'CAPTURE_VISIBLE_TAB') {
    (async () => {
      if (await isCaptureLocked()) {
        sendResponse({ success: false, error: 'Capture already in progress' });
        return;
      }
      await setCaptureLock(true);

      const windowId = sender.tab?.windowId;

      const finish = async (resp) => {
        await setCaptureLock(false);
        sendResponse(resp);
      };

      // Chrome enforces MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND (2/sec).
      // Pace consecutive captures (>= 520ms apart) via session storage (survives SW restarts) and retry once on quota errors.
      const MIN_CAPTURE_INTERVAL_MS = 520;
      const now = Date.now();
      const lastCaptureAt = await getLastCaptureAt();
      const waitMs = Math.max(0, lastCaptureAt + MIN_CAPTURE_INTERVAL_MS - now);
      if (waitMs > 0) {
        await new Promise((r) => setTimeout(r, waitMs));
      }

      const captureOnce = () => new Promise((resolve, reject) => {
        chrome.tabs.captureVisibleTab(windowId || undefined, { format: 'png' }, (dataUrl) => {
          const errMsg = chrome.runtime.lastError?.message;
          if (errMsg || !dataUrl) {
            reject(new Error(errMsg || 'captureVisibleTab failed'));
            return;
          }
          setLastCaptureAt(Date.now()).catch(() => {});
          resolve(dataUrl);
        });
      });

      try {
        let dataUrl;
        try {
          dataUrl = await captureOnce();
        } catch (firstErr) {
          if (/MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND|quota/i.test(firstErr?.message || '')) {
            await new Promise((r) => setTimeout(r, 600));
            dataUrl = await captureOnce();
          } else {
            throw firstErr;
          }
        }
        await finish({ success: true, dataUrl });
      } catch (err) {
        await finish({ success: false, error: err?.message || 'captureVisibleTab failed' });
      }
    })();
    return true;
  }
});

// Auto-stop offscreen recording if the recorded tab is closed
if (chrome.tabs?.onRemoved) {
  chrome.tabs.onRemoved.addListener(async (closedTabId) => {
    try {
      const res = await chrome.storage.session?.get(['penaActiveRecording']);
      const active = res?.penaActiveRecording;
      if (active && active.tabId === closedTabId) {
        await chrome.storage.session.remove(['penaActiveRecording']);
        await setRecordingState('idle');
        await chrome.runtime.sendMessage({ type: 'OFFSCREEN_STOP_RECORDING' }).catch(() => {});
      }
    } catch (_) {}
  });
}

// Event-driven SPA URL change relay (replaces 500ms per-tab setInterval polling)
if (chrome.tabs?.onUpdated) {
  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (!changeInfo || typeof changeInfo.url !== 'string') return;
    if (!changeInfo.url.startsWith('http://') && !changeInfo.url.startsWith('https://')) return;
    chrome.tabs.sendMessage(tabId, {
      action: 'urlChanged',
      url: changeInfo.url
    }).catch(() => {
      // Expected when tab has no content script or is still initializing
    });
  });
}

// ========== EXTENSION UPDATE & INSTALL HANDLING ==========

async function runOneTimeStorageHousekeeping() {
  if (typeof DataMigration === 'undefined') return;
  try {
    await DataMigration.migrateAll?.();
  } catch (err) {
    console.error('[Background] DataMigration.migrateAll failed:', err);
  }
  try {
    await DataMigration.pruneEmptyDefaultLayers?.();
  } catch (err) {
    console.error('[Background] DataMigration.pruneEmptyDefaultLayers failed:', err);
  }
}

if (chrome.runtime?.onStartup) {
  chrome.runtime.onStartup.addListener(() => {
    runOneTimeStorageHousekeeping();
  });
}

chrome.runtime.onInstalled.addListener(async (details) => {
  console.log('[Background] Pena installed/updated:', details.reason);
  syncContextMenus();

  const featureVersion = (typeof PenaV2 !== 'undefined' && PenaV2.FEATURE_ONBOARDING_VERSION) || '2.0.0';

  if (details.reason === 'update' && typeof DataMigration !== 'undefined') {
    try {
      await DataMigration.createBackup?.();
    } catch (error) {
      console.error('[Background] Workspace backup failed:', error);
    }

    try {
      const result = await DataMigration.restoreLatestBackupIfMissing?.();
      if (result?.restored) {
        console.log('[Background] Workspace data restored from backup', result.backupKey);
      }
    } catch (error) {
      console.error('[Background] Workspace restore failed:', error);
    }
  }

  // Run one-time migration & empty-layer housekeeping non-blockingly so install onboarding isn't delayed
  runOneTimeStorageHousekeeping().catch(() => {});

  try {
    const syncRes = await chrome.storage.sync.get([
      'highlighterStyle',
      'highlighterStampColor',
      'highlighterOnboardedVersion',
      'floatingButtonConfig',
      'buttonSide',
      'showFloatingBtn'
    ]);

    if (!syncRes.highlighterStyle || !syncRes.highlighterStampColor) {
      await chrome.storage.sync.set({
        highlighterStyle: syncRes.highlighterStyle || 'pill',
        highlighterStampColor: syncRes.highlighterStampColor || 'amber'
      });
    }

    if (typeof PenaV2 !== 'undefined' && PenaV2.getFloatingConfig && PenaV2.saveFloatingConfig) {
      const fabCfg = await PenaV2.getFloatingConfig();
      if (!fabCfg.updatedAt) {
        const migrated = {};
        if (syncRes.buttonSide === 'left') migrated.corner = 'bottom-left';
        if (syncRes.showFloatingBtn === false) migrated.enabled = false;
        await PenaV2.saveFloatingConfig({ ...fabCfg, ...migrated });
      }
    }

    const shouldShowUpdated =
      details.reason === 'install' ||
      (details.reason === 'update' && syncRes.highlighterOnboardedVersion !== featureVersion);

    if (shouldShowUpdated) {
      await chrome.storage.sync.set({ highlighterOnboardedVersion: featureVersion });
      const reasonParam = encodeURIComponent(details.reason || 'install');
      chrome.tabs.create({
        url: chrome.runtime.getURL(`updated.html?reason=${reasonParam}`),
        active: true
      });
    }
  } catch (err) {
    console.error('[Background] v2 onboarding init failed:', err);
  }
});
