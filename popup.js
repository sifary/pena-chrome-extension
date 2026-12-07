/**
 * Pena Popup Controller
 * General-purpose quick actions, feature toggles, site pinning, and backup management.
 */

const DEFAULT_EXLIBRIS_SETTINGS = {
  features: {
    highlighterEnabled: true,
    contextMenu: true,
    storageQuotaEnforced: true,
    recordingQuotaEnforced: true
  },
  shortcuts: {
    enabled: true,
    bold: true,
    italic: true,
    code: true,
    closeModal: true
  }
};

function showStatus(msg, isError = false) {
  const el = document.getElementById('statusMsg');
  if (!el) return;
  el.textContent = msg;
  el.style.color = isError ? '#fca5a5' : '#86efac';
  setTimeout(() => {
    if (el.textContent === msg) el.textContent = '';
  }, 3000);
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab || null;
}

function setupTabs() {
  const tabs = document.querySelectorAll('.tab');
  const contents = document.querySelectorAll('.tab-content');
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.tab;
      tabs.forEach((t) => t.classList.toggle('active', t === tab));
      contents.forEach((c) => c.classList.toggle('active', c.dataset.tab === target));
      document.documentElement.classList.toggle('is-clock-wide', target === 'clock');
    });
  });
}

async function loadFeatureSettings() {
  const data = await chrome.storage.sync.get(['exlibris']);
  const ex = data.exlibris || {};
  const features = { ...DEFAULT_EXLIBRIS_SETTINGS.features, ...(ex.features || {}) };
  const shortcuts = { ...DEFAULT_EXLIBRIS_SETTINGS.shortcuts, ...(ex.shortcuts || {}) };

  document.getElementById('featureHighlighter').checked = features.highlighterEnabled !== false;
  document.getElementById('featureContextMenu').checked = features.contextMenu !== false;
  document.getElementById('shortcutsEnabled').checked = shortcuts.enabled !== false;
  document.getElementById('featureStorageQuota').checked = features.storageQuotaEnforced !== false;
  document.getElementById('recordingQuotaEnforced').checked = features.recordingQuotaEnforced !== false;
}

async function saveFeatureSettings() {
  const data = await chrome.storage.sync.get(['exlibris']);
  const existing = data.exlibris || {};
  const next = {
    ...existing,
    features: {
      ...(existing.features || {}),
      highlighterEnabled: document.getElementById('featureHighlighter').checked,
      contextMenu: document.getElementById('featureContextMenu').checked,
      storageQuotaEnforced: document.getElementById('featureStorageQuota').checked,
      recordingQuotaEnforced: document.getElementById('recordingQuotaEnforced').checked
    },
    shortcuts: {
      ...(existing.shortcuts || {}),
      enabled: document.getElementById('shortcutsEnabled').checked
    }
  };
  await chrome.storage.sync.set({ exlibris: next });
  showStatus('Preferences saved!');
}

async function getWhitelist() {
  const res = await chrome.storage.local.get(['exl_hl_banner_whitelist']);
  const wl = res.exl_hl_banner_whitelist || { domains: [], urls: [] };
  if (!Array.isArray(wl.domains)) wl.domains = [];
  if (!Array.isArray(wl.urls)) wl.urls = [];
  return wl;
}

async function renderSites() {
  const wl = await getWhitelist();
  const listEl = document.getElementById('whitelistedSitesList');
  if (!listEl) return;
  listEl.innerHTML = '';

  if (wl.domains.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'info-text';
    empty.textContent = 'No pinned sites yet.';
    listEl.appendChild(empty);
  } else {
    wl.domains.forEach((domain) => {
      const row = document.createElement('div');
      row.className = 'site-row';
      const label = document.createElement('span');
      label.textContent = domain;
      const btn = document.createElement('button');
      btn.className = 'site-remove';
      btn.textContent = 'Remove';
      btn.addEventListener('click', async () => {
        const current = await getWhitelist();
        current.domains = current.domains.filter((d) => d !== domain);
        await chrome.storage.local.set({ exl_hl_banner_whitelist: current });
        await renderSites();
        await updateCurrentSiteBannerState();
      });
      row.appendChild(label);
      row.appendChild(btn);
      listEl.appendChild(row);
    });
  }
}

async function getDisabledHighlighterSites() {
  const res = await chrome.storage.local.get(['exl_hl_disabled_domains']);
  return Array.isArray(res.exl_hl_disabled_domains) ? res.exl_hl_disabled_domains : [];
}

async function renderDisabledHighlighterSites() {
  const list = await getDisabledHighlighterSites();
  const listEl = document.getElementById('disabledHighlighterSitesList');
  if (!listEl) return;
  listEl.innerHTML = '';

  if (list.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'info-text';
    empty.textContent = 'Highlighter is enabled on all sites.';
    listEl.appendChild(empty);
    return;
  }

  list.forEach((domain) => {
    const row = document.createElement('div');
    row.className = 'site-row';
    const label = document.createElement('span');
    label.textContent = domain;
    const btn = document.createElement('button');
    btn.className = 'site-remove';
    btn.textContent = 'Re-enable';
    btn.addEventListener('click', async () => {
      const cur = await getDisabledHighlighterSites();
      await chrome.storage.local.set({ exl_hl_disabled_domains: cur.filter((d) => d !== domain) });
      await renderDisabledHighlighterSites();
      await updateCurrentSiteBannerState();
    });
    row.appendChild(label);
    row.appendChild(btn);
    listEl.appendChild(row);
  });
}

async function renderDisabledFabSites() {
  const listEl = document.getElementById('disabledFabSitesList');
  if (!listEl || typeof PenaV2 === 'undefined' || !PenaV2.getFloatingConfig) return;
  const cfg = await PenaV2.getFloatingConfig();
  const list = Array.isArray(cfg.disabledDomains) ? cfg.disabledDomains : [];
  listEl.innerHTML = '';

  if (list.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'info-text';
    empty.textContent = 'Floating button is visible on all sites.';
    listEl.appendChild(empty);
    return;
  }

  list.forEach((domain) => {
    const row = document.createElement('div');
    row.className = 'site-row';
    const label = document.createElement('span');
    label.textContent = domain;
    const btn = document.createElement('button');
    btn.className = 'site-remove';
    btn.textContent = 'Re-enable';
    btn.addEventListener('click', async () => {
      const cur = await PenaV2.getFloatingConfig();
      const next = (cur.disabledDomains || []).filter((d) => d !== domain);
      await PenaV2.saveFloatingConfig({ disabledDomains: next });
      await renderDisabledFabSites();
      await updateCurrentSiteBannerState();
    });
    row.appendChild(label);
    row.appendChild(btn);
    listEl.appendChild(row);
  });
}

async function updateCurrentSiteBannerState() {
  const tab = await getActiveTab();
  const domainEl = document.getElementById('currentDomainText');
  const toggleBtn = document.getElementById('toggleSiteBannerBtn');
  const toggleHlBtn = document.getElementById('toggleSiteHighlighterBtn');
  const toggleFabBtn = document.getElementById('toggleSiteFabBtn');
  if (!tab?.url || !tab.url.startsWith('http')) {
    domainEl.textContent = 'Site controls are available on http/https pages.';
    toggleBtn.disabled = true;
    if (toggleHlBtn) toggleHlBtn.disabled = true;
    if (toggleFabBtn) toggleFabBtn.disabled = true;
    return;
  }

  const hostname = new URL(tab.url).hostname.replace(/^www\./, '').toLowerCase();
  const [wl, disabledList, fabCfg] = await Promise.all([
    getWhitelist(),
    getDisabledHighlighterSites(),
    typeof PenaV2 !== 'undefined' && PenaV2.getFloatingConfig ? PenaV2.getFloatingConfig() : Promise.resolve({ disabledDomains: [] })
  ]);
  const isPinned = wl.domains.includes(hostname);
  const isHlDisabled = disabledList.includes(hostname);
  const isFabDisabledHere = Array.isArray(fabCfg?.disabledDomains) && fabCfg.disabledDomains.includes(hostname);

  domainEl.textContent = `Current site: ${hostname}`;
  toggleBtn.disabled = false;
  toggleBtn.textContent = isPinned ? 'Unpin Banner' : 'Pin Banner';
  toggleBtn.dataset.pinned = String(isPinned);
  toggleBtn.dataset.hostname = hostname;

  if (toggleHlBtn) {
    toggleHlBtn.disabled = false;
    toggleHlBtn.textContent = isHlDisabled ? 'Enable Highlighter' : 'Disable Highlighter';
    toggleHlBtn.dataset.hostname = hostname;
  }

  if (toggleFabBtn) {
    toggleFabBtn.disabled = false;
    toggleFabBtn.textContent = isFabDisabledHere ? 'Show Floating Button Here' : 'Hide Floating Button Here';
    toggleFabBtn.dataset.hostname = hostname;
  }
}

async function setupActions() {
  document.getElementById('openSidepanelBtn').addEventListener('click', async () => {
    const tab = await getActiveTab();
    if (tab?.windowId) {
      await chrome.sidePanel.open({ windowId: tab.windowId });
      window.close();
    }
  });

  document.getElementById('openWorldClockBtn').addEventListener('click', () => {
    const clockTabBtn = document.querySelector('.tab[data-tab="clock"]');
    if (clockTabBtn) {
      clockTabBtn.click();
    }
  });

  document.getElementById('openReaderViewBtn')?.addEventListener('click', async () => {
    const tab = await getActiveTab();
    if (!tab?.id || !tab.url?.startsWith('http')) {
      showStatus('Open an article webpage first for Reader View.', true);
      return;
    }
    await chrome.runtime.sendMessage({
      type: 'OPEN_READER_VIEW',
      tabId: tab.id,
      url: tab.url
    }).catch(() => {});
    window.close();
  });

  document.getElementById('openGuideBtn').addEventListener('click', async () => {
    await chrome.runtime.sendMessage({
      type: 'OPEN_TAB',
      url: 'https://sifary.github.io/pena-chrome-extension/walkthrough.html'
    });
    window.close();
  });

  document.getElementById('captureRegionBtn').addEventListener('click', async () => {
    const tab = await getActiveTab();
    if (!tab?.id || !tab.url?.startsWith('http')) {
      showStatus('Open a webpage first to capture.', true);
      return;
    }
    try {
      await chrome.tabs.sendMessage(tab.id, { action: 'startScreenshotCapture', mode: 'region' });
      window.close();
    } catch {
      showStatus('Reload the page to enable capture.', true);
    }
  });

  document.getElementById('captureVisibleBtn').addEventListener('click', async () => {
    const tab = await getActiveTab();
    if (!tab?.id || !tab.url?.startsWith('http')) {
      showStatus('Open a webpage first to capture.', true);
      return;
    }
    try {
      await chrome.tabs.sendMessage(tab.id, { action: 'startScreenshotCapture', mode: 'visible' });
      window.close();
    } catch {
      showStatus('Reload the page to enable capture.', true);
    }
  });

  const wireCaptureBtn = (id, mode) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.addEventListener('click', async () => {
      const tab = await getActiveTab();
      if (!tab?.id || !tab.url?.startsWith('http')) {
        showStatus('Open a webpage first to capture.', true);
        return;
      }
      try {
        await chrome.tabs.sendMessage(tab.id, { action: 'startScreenshotCapture', mode });
        window.close();
      } catch {
        showStatus('Reload the page to enable capture.', true);
      }
    });
  };
  wireCaptureBtn('captureScrollableBtn', 'scrollable');
  wireCaptureBtn('captureFullPageBtn', 'full');
  wireCaptureBtn('captureForceFullPageBtn', 'force_full');

  const recordTabBtn = document.getElementById('recordTabBtn');
  if (recordTabBtn) {
    const syncRecordBtn = async () => {
      try {
        const status = await chrome.runtime.sendMessage({ type: 'GET_TAB_RECORDING_STATUS' });
        const recording = Boolean(status && status.isRecording);
        recordTabBtn.dataset.recording = String(recording);
        const icon = recording
          ? (PenaV2?.UI_ICONS?.stop || '')
          : (PenaV2?.UI_ICONS?.record || '');
        recordTabBtn.innerHTML = `${icon}<span>${recording ? 'Stop Tab Recording' : 'Record Current Tab'}</span>`;
        recordTabBtn.style.background = recording ? '#e11d48' : '';
        recordTabBtn.style.color = recording ? '#ffffff' : '';
      } catch (_) {}
    };
    syncRecordBtn();

    recordTabBtn.addEventListener('click', async () => {
      const tab = await getActiveTab();
      if (recordTabBtn.dataset.recording === 'true') {
        if (chrome.storage?.session) {
          chrome.storage.session.set({ penaPendingSidepanelTab: 'recorded' }).catch(() => {});
        }
        if (tab?.windowId && chrome.sidePanel?.open) {
          chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
        }
        await chrome.runtime.sendMessage({ type: 'STOP_TAB_RECORDING' }).catch(() => {});
        window.close();
        return;
      }

      if (!tab?.id || !tab.url?.startsWith('http')) {
        showStatus('Open a webpage first to record.', true);
        return;
      }
      const resp = await chrome.runtime.sendMessage({
        type: 'START_TAB_RECORDING',
        tabId: tab.id,
        url: tab.url
      }).catch((err) => ({ success: false, error: err?.message }));
      if (resp && resp.success) {
        window.close();
      } else {
        showStatus(resp?.error || 'Unable to start tab recording.', true);
      }
    });
  }

  document.getElementById('toggleSiteBannerBtn').addEventListener('click', async (e) => {
    const hostname = e.currentTarget.dataset.hostname;
    if (!hostname) return;
    const wl = await getWhitelist();
    if (wl.domains.includes(hostname)) {
      wl.domains = wl.domains.filter((d) => d !== hostname);
    } else {
      wl.domains.push(hostname);
    }
    await chrome.storage.local.set({ exl_hl_banner_whitelist: wl });
    await updateCurrentSiteBannerState();
    await renderSites();
    showStatus('Updated banner site preference');
  });

  document.getElementById('addSiteBtn').addEventListener('click', async () => {
    const input = document.getElementById('addSiteInput');
    const raw = (input.value || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
    if (!raw) return;
    const wl = await getWhitelist();
    if (!wl.domains.includes(raw)) {
      wl.domains.push(raw);
      await chrome.storage.local.set({ exl_hl_banner_whitelist: wl });
    }
    input.value = '';
    await renderSites();
    await updateCurrentSiteBannerState();
    showStatus(`Pinned ${raw}`);
  });

  document.getElementById('toggleSiteHighlighterBtn')?.addEventListener('click', async (e) => {
    const hostname = e.currentTarget.dataset.hostname;
    if (!hostname) return;
    const list = await getDisabledHighlighterSites();
    const next = list.includes(hostname) ? list.filter((d) => d !== hostname) : [...list, hostname];
    await chrome.storage.local.set({ exl_hl_disabled_domains: next });
    await updateCurrentSiteBannerState();
    await renderDisabledHighlighterSites();
    showStatus(next.includes(hostname) ? `Highlighter disabled on ${hostname}` : `Highlighter enabled on ${hostname}`);
  });

  document.getElementById('toggleSiteFabBtn')?.addEventListener('click', async (e) => {
    const hostname = e.currentTarget.dataset.hostname;
    if (!hostname || typeof PenaV2 === 'undefined' || !PenaV2.getFloatingConfig || !PenaV2.saveFloatingConfig) return;
    const cfg = await PenaV2.getFloatingConfig();
    const cur = Array.isArray(cfg.disabledDomains) ? cfg.disabledDomains : [];
    const next = cur.includes(hostname) ? cur.filter((d) => d !== hostname) : [...cur, hostname];
    await PenaV2.saveFloatingConfig({ disabledDomains: next });
    await updateCurrentSiteBannerState();
    await renderDisabledFabSites();
    showStatus(next.includes(hostname) ? `Floating button hidden on ${hostname}` : `Floating button shown on ${hostname}`);
  });

  document.getElementById('addDisabledSiteBtn')?.addEventListener('click', async () => {
    const input = document.getElementById('addDisabledSiteInput');
    const raw = (input.value || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
    if (!raw) return;
    const list = await getDisabledHighlighterSites();
    if (!list.includes(raw)) {
      await chrome.storage.local.set({ exl_hl_disabled_domains: [...list, raw] });
    }
    input.value = '';
    await renderDisabledHighlighterSites();
    await updateCurrentSiteBannerState();
    showStatus(`Highlighter disabled on ${raw}`);
  });

  document.getElementById('saveFeaturesBtn').addEventListener('click', saveFeatureSettings);
}

async function setupBackup() {
  document.getElementById('localDbExportBtn').addEventListener('click', async () => {
    try {
      if (typeof ExportImport !== 'undefined' && typeof ExportImport.exportJSON === 'function') {
        const payload = await ExportImport.exportJSON();
        const s = payload?.summary || {};
        const total = (s.notes || 0) + (s.highlights || 0) + (s.stickyNotes || 0) + (s.bookmarks || 0) + (s.screenshots || 0);
        showStatus(`Exported workspace JSON (${total} item${total === 1 ? '' : 's'} + settings)`);
        document.getElementById('popup-backup-reminder')?.classList.add('hidden');
        if (typeof PenaV2 !== 'undefined') {
          PenaV2.recordCapability?.('workspace-secured');
          if (total >= 2) PenaV2.recordCapability?.('full-workspace-backup');
          PenaV2.reward?.({
            type: 'workspace-secured',
            compact: true,
            repeatTitle: 'Backup ready',
            secondaryLabel: 'Backup settings',
            onSecondary: async () => {
              const tab = await getActiveTab();
              if (chrome.storage?.session) {
                chrome.storage.session.set({ penaPendingSidepanelTab: 'settings' }).catch(() => {});
              }
              if (tab?.windowId && chrome.sidePanel?.open) {
                chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
              }
            }
          });
        }
        return;
      }
      if (typeof LocalDb === 'undefined') return;
      const payload = await LocalDb.exportEntities();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pena-workspace-${Date.now()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      showStatus('Exported workspace JSON');
    } catch (err) {
      showStatus('Export failed: ' + (err?.message || 'Unknown error'), true);
    }
  });

  document.getElementById('localDbImportBtn').addEventListener('click', () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,.md,.txt,.xml';
    input.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        if (typeof ExportImport !== 'undefined' && typeof ExportImport.handleImport === 'function') {
          const res = await ExportImport.handleImport(file, { silent: true });
          if (res?.success) {
            await loadFeatureSettings();
            await renderSites();
            await renderDisabledHighlighterSites();
            await renderDisabledFabSites();
            showStatus(res.message || 'Imported workspace data!');
            if (typeof PenaV2 !== 'undefined') {
              PenaV2.recordCapability?.('workspace-restored');
              PenaV2.reward?.({ type: 'workspace-restored', compact: true });
            }
          } else {
            showStatus(res?.message || 'Import failed', true);
          }
          return;
        }
        if (typeof LocalDb === 'undefined') return;
        const text = await file.text();
        const json = JSON.parse(text);
        await LocalDb.importEntities(json);
        showStatus('Imported workspace data!');
      } catch (err) {
        showStatus('Import failed: ' + err.message, true);
      }
    });
    input.click();
  });

  document.getElementById('resetSettingsBtn').addEventListener('click', async () => {
    await chrome.storage.sync.set({ exlibris: DEFAULT_EXLIBRIS_SETTINGS });
    await loadFeatureSettings();
    showStatus('Settings reset to defaults');
  });
}

async function initV2StyleControls() {
  const grid = document.getElementById('popup-style-grid');
  const fabToggle = document.getElementById('toggleFabEnabled');
  const fabLabel = document.getElementById('currentFabStyle');
  const openStudioBtn = document.getElementById('openPlaygroundBtn');

  function syncPopupStyleButtons(activeStyle) {
    grid?.querySelectorAll('[data-style]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.style === activeStyle);
    });
  }

  if (typeof PenaV2 !== 'undefined' && PenaV2.getPopupBarPrefs) {
    const prefs = await PenaV2.getPopupBarPrefs();
    syncPopupStyleButtons(prefs.highlighterStyle || 'pill');
  }

  grid?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-style]');
    if (!btn) return;
    const style = btn.dataset.style;
    if (typeof PenaV2 !== 'undefined' && PenaV2.savePopupBarPrefs) {
      await PenaV2.savePopupBarPrefs({ highlighterStyle: style });
    } else {
      await chrome.storage.sync.set({ highlighterStyle: style });
    }
    syncPopupStyleButtons(style);
    showStatus(`Popup Bar set to ${PenaV2?.V2_MODE_NAMES?.[style] || style}`);
  });

  if (typeof PenaV2 !== 'undefined' && PenaV2.getFloatingConfig) {
    const cfg = await PenaV2.getFloatingConfig();
    if (fabToggle) fabToggle.checked = cfg.enabled !== false;
    if (fabLabel) fabLabel.textContent = PenaV2.FLOATING_STYLE_NAMES?.[cfg.style] || 'Morphing Card';
  }

  fabToggle?.addEventListener('change', async () => {
    if (typeof PenaV2 !== 'undefined' && PenaV2.saveFloatingConfig) {
      await PenaV2.saveFloatingConfig({ enabled: fabToggle.checked });
      showStatus(fabToggle.checked ? 'Floating Corner Button enabled' : 'Floating Corner Button hidden');
    }
  });

  openStudioBtn?.addEventListener('click', async () => {
    const targetUrl = chrome.runtime.getURL('playground.html');
    const existingTabs = await chrome.tabs.query({ url: targetUrl });
    if (existingTabs.length > 0 && existingTabs[0].id) {
      await chrome.tabs.update(existingTabs[0].id, { active: true });
      await chrome.windows.update(existingTabs[0].windowId, { focused: true });
    } else {
      await chrome.tabs.create({ url: targetUrl, active: true });
    }
    window.close();
  });
}

async function initStandalonePageThemePanel() {
  const card = document.getElementById('tm-page-theme-card');
  if (!card) return;

  const hostPill = document.getElementById('tm-current-host');
  const modeGroup = document.getElementById('tm-mode-group');
  const applyGlobalCb = document.getElementById('tm-apply-global');
  const censorLockCb = document.getElementById('tm-censor-lock');
  const brightRange = document.getElementById('tm-brightness');
  const contrastRange = document.getElementById('tm-contrast');
  const warmthRange = document.getElementById('tm-warmth');
  const brightVal = document.getElementById('tm-bright-val');
  const contrastVal = document.getElementById('tm-contrast-val');
  const warmthVal = document.getElementById('tm-warmth-val');
  const fixMediaCb = document.getElementById('tm-fix-media');
  const engineSelect = document.getElementById('tm-engine-select');

  const DEFAULTS = {
    mode: 'auto',
    engine: 'smart',
    brightness: 100,
    contrast: 100,
    warmth: 0,
    fixMedia: true
  };

  let activeHostname = null;

  try {
    const tab = await getActiveTab();
    if (tab && tab.url) {
      const url = new URL(tab.url);
      if (url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'file:') {
        activeHostname = url.hostname || 'local-file';
      }
    }
  } catch (_) {}

  if (!activeHostname) {
    hostPill.textContent = 'Restricted page';
    card.classList.add('is-restricted');
    return;
  }

  hostPill.textContent = activeHostname;

  const stored = await chrome.storage.sync.get({
    tm_global_mode: 'auto',
    tm_site_overrides: {},
    hl_censor_lock: false
  });

  let globalMode = stored.tm_global_mode || 'auto';
  let siteOverrides = stored.tm_site_overrides || {};
  let currentCfg = { ...DEFAULTS, ...(siteOverrides[activeHostname] || {}) };
  if (currentCfg.mode === 'auto' && globalMode !== 'auto') {
    currentCfg.mode = globalMode;
  }

  function renderUI() {
    modeGroup.querySelectorAll('.tm-seg-btn').forEach((btn) => {
      const active = btn.dataset.mode === currentCfg.mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', String(active));
    });
    applyGlobalCb.checked = globalMode !== 'auto' && globalMode === currentCfg.mode;
    censorLockCb.checked = !!stored.hl_censor_lock;
    brightRange.value = String(currentCfg.brightness);
    contrastRange.value = String(currentCfg.contrast);
    warmthRange.value = String(currentCfg.warmth);
    brightVal.textContent = `${currentCfg.brightness}%`;
    contrastVal.textContent = `${currentCfg.contrast}%`;
    warmthVal.textContent = `${currentCfg.warmth}%`;
    fixMediaCb.checked = currentCfg.fixMedia !== false;
    engineSelect.value = currentCfg.engine || 'smart';
  }

  async function persistSitePatch(patch) {
    currentCfg = { ...currentCfg, ...patch };
    siteOverrides = { ...siteOverrides, [activeHostname]: currentCfg };
    const payload = { tm_site_overrides: siteOverrides };
    if (applyGlobalCb.checked) {
      globalMode = currentCfg.mode;
      payload.tm_global_mode = globalMode;
    }
    await chrome.storage.sync.set(payload);
    renderUI();
  }

  modeGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.tm-seg-btn');
    if (!btn) return;
    persistSitePatch({ mode: btn.dataset.mode });
  });

  applyGlobalCb.addEventListener('change', async () => {
    globalMode = applyGlobalCb.checked ? currentCfg.mode : 'auto';
    await chrome.storage.sync.set({ tm_global_mode: globalMode });
    renderUI();
  });

  censorLockCb.addEventListener('change', async () => {
    stored.hl_censor_lock = censorLockCb.checked;
    await chrome.storage.sync.set({ hl_censor_lock: censorLockCb.checked });
  });

  brightRange.addEventListener('input', () => {
    brightVal.textContent = `${brightRange.value}%`;
    persistSitePatch({ brightness: Number(brightRange.value) });
  });

  contrastRange.addEventListener('input', () => {
    contrastVal.textContent = `${contrastRange.value}%`;
    persistSitePatch({ contrast: Number(contrastRange.value) });
  });

  warmthRange.addEventListener('input', () => {
    warmthVal.textContent = `${warmthRange.value}%`;
    persistSitePatch({ warmth: Number(warmthRange.value) });
  });

  fixMediaCb.addEventListener('change', () => {
    persistSitePatch({ fixMedia: fixMediaCb.checked });
  });

  engineSelect.addEventListener('change', () => {
    persistSitePatch({ engine: engineSelect.value });
  });

  renderUI();
}

document.addEventListener('DOMContentLoaded', async () => {
  const manifest = chrome.runtime.getManifest();
  const verEl = document.getElementById('versionValue');
  if (verEl && manifest?.version) {
    verEl.textContent = `v${manifest.version}`;
  }
  setupTabs();
  const urlTab = new URLSearchParams(window.location.search).get('tab');
  if (urlTab) {
    document.querySelector(`.tab[data-tab="${urlTab}"]`)?.click();
  } else if (chrome.storage?.local) {
    try {
      const res = await chrome.storage.local.get(['penaPopupInitialTab']);
      if (res?.penaPopupInitialTab) {
        document.querySelector(`.tab[data-tab="${res.penaPopupInitialTab}"]`)?.click();
        chrome.storage.local.remove(['penaPopupInitialTab']).catch(() => {});
      }
    } catch (_) {}
  }
  await loadFeatureSettings();
  await updateCurrentSiteBannerState();
  await renderSites();
  await renderDisabledHighlighterSites();
  await renderDisabledFabSites();
  await setupActions();
  await setupBackup();
  await initV2StyleControls();
  await initStandalonePageThemePanel();
  await initColorMeaningsEditor();
  await initRewardPreferences();
  await initPopupBanners();
});

async function initColorMeaningsEditor() {
  const grid = document.getElementById('popupColorMeaningsGrid');
  const saveBtn = document.getElementById('saveColorMeaningsBtn');
  if (!grid || typeof PenaV2 === 'undefined' || !PenaV2.V2_COLORS) return;
  const meanings = PenaV2.getColorMeanings ? await PenaV2.getColorMeanings() : { ...(PenaV2.DEFAULT_COLOR_MEANINGS || {}) };
  grid.innerHTML = PenaV2.V2_COLORS.map((c) => `
    <label class="meaning-item" title="${c.label}">
      <span class="meaning-dot" style="background:${c.swatch};"></span>
      <input type="text" data-color-key="${c.key}" value="${String(meanings[c.key] || c.label).replace(/"/g, '&quot;')}" maxlength="28" aria-label="${c.label} meaning">
    </label>
  `).join('');
  saveBtn?.addEventListener('click', async () => {
    const next = {};
    grid.querySelectorAll('input[data-color-key]').forEach((inp) => {
      next[inp.dataset.colorKey] = inp.value;
    });
    if (PenaV2.saveColorMeanings) {
      await PenaV2.saveColorMeanings(next);
      showStatus('Color meanings updated');
    }
  });
}

async function initRewardPreferences() {
  if (typeof PenaV2 === 'undefined' || !PenaV2.getRewardSettings) return;
  const modeSel = document.getElementById('rewardModeSelect');
  const mileCb = document.getElementById('rewardMilestonesCb');
  const partCb = document.getElementById('rewardParticlesCb');
  const sndCb = document.getElementById('rewardSoundsCb');
  if (!modeSel || !mileCb || !partCb || !sndCb) return;

  const settings = await PenaV2.getRewardSettings();
  modeSel.value = settings.rewardMode || 'balanced';
  mileCb.checked = settings.milestoneCards !== false;
  partCb.checked = settings.particles !== false;
  sndCb.checked = settings.sounds === true;

  const persist = async () => {
    await PenaV2.saveRewardSettings({
      rewardMode: modeSel.value,
      milestoneCards: mileCb.checked,
      particles: partCb.checked,
      sounds: sndCb.checked
    });
    showStatus('Motion preferences updated');
  };
  modeSel.addEventListener('change', persist);
  mileCb.addEventListener('change', persist);
  partCb.addEventListener('change', persist);
  sndCb.addEventListener('change', persist);
}

async function initPopupBanners() {
  // 1. Periodic Backup Reminder Banner
  const backupBanner = document.getElementById('popup-backup-reminder');
  const backupText = document.getElementById('popup-backup-reminder-text');
  const backupNowBtn = document.getElementById('popup-backup-now-btn');
  const backupSnoozeBtn = document.getElementById('popup-backup-snooze-btn');
  if (backupBanner && typeof ExportImport !== 'undefined' && typeof ExportImport.getBackupReminderStatus === 'function') {
    const status = await ExportImport.getBackupReminderStatus().catch(() => null);
    if (status?.shouldShow) {
      const daysText = status.daysSinceBackup === null ? 'no backup yet' : `${status.daysSinceBackup}d ago`;
      backupText.textContent = `${status.unsavedChanges} unsaved changes (${daysText})`;
      backupBanner.classList.remove('hidden');
      backupNowBtn?.addEventListener('click', async () => {
        document.getElementById('localDbExportBtn')?.click();
      });
      backupSnoozeBtn?.addEventListener('click', async () => {
        await ExportImport.snoozeBackupReminder?.(7);
        backupBanner.classList.add('hidden');
        showStatus('Backup reminder snoozed for 7 days');
      });
    }
  }

  // 2. Daily Recap quick badge (shows only when >= 3 non-censored highlights exist)
  const recapBanner = document.getElementById('popup-recap-banner');
  const recapText = document.getElementById('popup-recap-text');
  const recapOpenBtn = document.getElementById('popup-recap-open-btn');
  if (recapBanner) {
    try {
      const syncRes = await chrome.storage.sync.get({ exl_daily_recap_enabled: true });
      if (syncRes.exl_daily_recap_enabled !== false) {
        const all = await chrome.storage.local.get(null);
        let count = 0;
        for (const [k, v] of Object.entries(all || {})) {
          if (k.startsWith('exl_highlights_') && k !== 'exl_highlighter_storage_version' && v && typeof v === 'object') {
            for (const hl of Object.values(v)) {
              if (hl && hl.text && hl.intent !== 'censor') count++;
            }
          }
        }
        if (count >= 3) {
          recapText.textContent = `Daily Recap: 3 of ${count} highlights ready to revisit`;
          recapBanner.classList.remove('hidden');
          recapOpenBtn?.addEventListener('click', async () => {
            const tab = await getActiveTab();
            if (chrome.storage?.session) {
              chrome.storage.session.set({ penaPendingSidepanelTab: 'highlights', penaPendingSidepanelPayload: { scope: 'all' } }).catch(() => {});
            }
            if (tab?.windowId && chrome.sidePanel?.open) {
              await chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
              window.close();
            }
          });
        }
      }
    } catch (_) {}
  }
}
