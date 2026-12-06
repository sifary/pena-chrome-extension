// Pena Service Worker Entry
importScripts('shared/v2-constants.js', 'shared/floating-config.js', 'modules/dataMigration.js', 'utils/storage.js', 'modules/localDb.js');

// ========== CONTEXT MENU MANAGEMENT ==========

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
  if (sender?.id && sender.id !== chrome.runtime.id) {
    return false;
  }

  if (request.action === 'createContextMenus') {
    createContextMenus();
    sendResponse({ success: true });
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
      try {
        let tabId = typeof request.tabId === 'number' ? request.tabId : sender.tab?.id;
        let tabUrl = request.url || sender.tab?.url || '';
        if (typeof tabId !== 'number') {
          const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
          tabId = activeTab?.id;
          if (!tabUrl && activeTab?.url) tabUrl = activeTab.url;
        }
        if (typeof tabId !== 'number') {
          sendResponse({ success: false, fallbackAllowed: true, error: 'No active tab ID' });
          return;
        }
        if (!chrome.tabCapture || typeof chrome.tabCapture.getMediaStreamId !== 'function' || !chrome.offscreen) {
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
            maxSizeBytes: request.maxSizeBytes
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
        }

        sendResponse(resp || { success: false, fallbackAllowed: true, error: 'Offscreen did not respond' });
      } catch (err) {
        console.warn('[Background] START_TAB_RECORDING failed:', err?.message);
        sendResponse({ success: false, fallbackAllowed: true, error: err?.message || 'Failed to start tab recording' });
      }
    })();
    return true;
  }

  if (request.type === 'STOP_TAB_RECORDING') {
    (async () => {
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

  if (request.type === 'SAVE_RECORDING_BLOB') {
    (async () => {
      try {
        const rec = request.recording || {};
        if (!rec.id || typeof rec.dataUrl !== 'string' || !/^data:(video\/|audio\/|application\/octet-stream[;,])/i.test(rec.dataUrl)) {
          sendResponse({ success: false, error: 'Invalid or missing recording payload' });
          return;
        }
        const res = await fetch(rec.dataUrl);
        const blob = await res.blob();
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
        if (!savedToIdb) meta.dataUrl = rec.dataUrl;
        const urlHash = (meta.url || '').substring(0, 50).replace(/[^a-zA-Z0-9]/g, '_');
        const storageKey = `exl_recordings_v1_${meta.layerId}_${urlHash}_${meta.id}`;
        await chrome.storage.local.set({ [storageKey]: meta });
        sendResponse({ success: true, hasIdbBlob: savedToIdb, storageKey });
      } catch (err) {
        sendResponse({ success: false, error: err?.message || 'Failed to save recording blob' });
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
      // Pace consecutive captures (>= 520ms apart) and retry once on quota errors.
      const MIN_CAPTURE_INTERVAL_MS = 520;
      const now = Date.now();
      const waitMs = Math.max(0, (self.__penaLastCaptureAt || 0) + MIN_CAPTURE_INTERVAL_MS - now);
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
          self.__penaLastCaptureAt = Date.now();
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
        await chrome.runtime.sendMessage({ type: 'OFFSCREEN_STOP_RECORDING' }).catch(() => {});
      }
    } catch (_) {}
  });
}

// ========== EXTENSION UPDATE & INSTALL HANDLING ==========

chrome.runtime.onInstalled.addListener(async (details) => {
  console.log('[Background] Pena installed/updated:', details.reason);
  createContextMenus();

  const featureVersion = (typeof PenaV2 !== 'undefined' && PenaV2.FEATURE_ONBOARDING_VERSION) || '2.0.0';

  if (details.reason === 'update' && typeof DataMigration !== 'undefined') {
    DataMigration.createBackup?.().catch((error) => {
      console.error('[Background] Workspace backup failed:', error);
    });

    DataMigration.restoreLatestBackupIfMissing?.().then((result) => {
      if (result?.restored) {
        console.log('[Background] Workspace data restored from backup', result.backupKey);
      }
    }).catch((error) => {
      console.error('[Background] Workspace restore failed:', error);
    });
  }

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
