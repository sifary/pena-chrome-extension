/**
 * RecordingManager Module
 * Tab-only recording (prefers MP4/H.264+AAC when supported, falls back to WebM) with 150MB cap and safety guards.
 * Runs on non-Salesforce domains (see manifest excludes).
 */
const RecordingManager = (function() {
  'use strict';

  const MAX_SIZE_BYTES = 150 * 1024 * 1024; // 150MB hard cap
  const MAX_DURATION_MS = 10 * 60 * 1000; // 10 minutes
  const SAVE_CHUNK_BYTES = 8 * 1024 * 1024; // Chrome rejects messages over 64MB
  const MIME_PREFERRED_MP4 = 'video/mp4;codecs=avc1.42E01E,mp4a.40.2';
  const MIME_FALLBACK_WEBM = 'video/webm;codecs=vp9,opus';
  const MIME_FALLBACK_WEBM_VP8 = 'video/webm;codecs=vp8,opus';
  const MIME_VIDEO_ONLY_VP9 = 'video/webm;codecs=vp9';
  const MIME_VIDEO_ONLY_VP8 = 'video/webm;codecs=vp8';
  const MIME_VIDEO_ONLY_BASIC = 'video/webm';
  let activeMimeType = MIME_FALLBACK_WEBM_VP8;

  function selectMimeType(hasAudio = true) {
    try {
      if (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') {
        const candidates = hasAudio
          ? [MIME_FALLBACK_WEBM, MIME_FALLBACK_WEBM_VP8, MIME_VIDEO_ONLY_VP9, MIME_VIDEO_ONLY_VP8, MIME_VIDEO_ONLY_BASIC]
          : [MIME_VIDEO_ONLY_VP9, MIME_VIDEO_ONLY_VP8, MIME_VIDEO_ONLY_BASIC];
        for (const candidate of candidates) {
          if (MediaRecorder.isTypeSupported(candidate)) {
            activeMimeType = candidate;
            logInfo('[RecordingManager] Selected MIME type:', activeMimeType);
            return;
          }
        }
      }
      activeMimeType = MIME_VIDEO_ONLY_BASIC;
      logWarn('[RecordingManager] MediaRecorder.isTypeSupported unavailable; defaulting to WebM');
    } catch (err) {
      activeMimeType = MIME_VIDEO_ONLY_BASIC;
      logWarn('[RecordingManager] Failed to select MIME type, defaulting to WebM', err);
    }
  }


  let mediaRecorder = null;
  let recordedChunks = [];
  let captureStream = null;
  let startTime = null;
  let stopTimer = null;
  let onStatus = null;
  let isStopping = false;
  let stopReason = '';
  let isOffscreenRecording = false;
  let pillElement = null;
  let pillTimerInterval = null;

  function formatDuration(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const secs = String(totalSec % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  }

  function showRecordingPill(startedAt) {
    removeRecordingPill();
    try {
      const pill = document.createElement('div');
      pill.id = 'pena-recording-pill';
      pill.setAttribute('data-ui-chrome', 'true');
      pill.style.cssText = [
        'position:fixed',
        'top:16px',
        'right:16px',
        'z-index:2147483647',
        'display:flex',
        'align-items:center',
        'gap:10px',
        'padding:7px 10px 7px 12px',
        'border-radius:999px',
        'background:rgba(15,23,42,0.94)',
        'color:#f8fafc',
        'border:1px solid rgba(244,63,94,0.55)',
        'box-shadow:0 12px 28px rgba(0,0,0,0.45)',
        'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
        'font-size:12.5px',
        'font-weight:600',
        'backdrop-filter:blur(12px)'
      ].join(';');

      const dot = document.createElement('span');
      dot.id = 'pena-recording-dot';
      dot.style.cssText = 'width:9px;height:9px;border-radius:50%;background:#ef4444;flex-shrink:0;transition:background-color 140ms ease, border-radius 140ms ease;';

      const label = document.createElement('span');
      label.id = 'pena-recording-timer';
      label.style.fontVariantNumeric = 'tabular-nums';
      label.textContent = 'REC 00:00';

      const stopBtn = document.createElement('button');
      stopBtn.id = 'pena-recording-stop-btn';
      stopBtn.type = 'button';
      stopBtn.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style="vertical-align:-1px;margin-right:4px;"><rect x="5" y="5" width="14" height="14" rx="2"/></svg><span>Stop</span>`;
      stopBtn.style.cssText = [
        'appearance:none',
        'border:none',
        'border-radius:999px',
        'background:#e11d48',
        'color:#ffffff',
        'padding:4px 10px',
        'font-size:12px',
        'font-weight:700',
        'cursor:pointer',
        'display:inline-flex',
        'align-items:center'
      ].join(';');
      stopBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setPillFinalizing();
        openRecordedSidepanelSync();
        safeStop('manual');
      });

      pill.append(dot, label, stopBtn);
      (document.body || document.documentElement).appendChild(pill);
      pillElement = pill;

      const baseTime = startedAt || Date.now();
      pillTimerInterval = setInterval(() => {
        const timerEl = document.getElementById('pena-recording-timer');
        if (timerEl) {
          timerEl.textContent = `REC ${formatDuration(Date.now() - baseTime)}`;
        }
      }, 500);
    } catch (err) {
      logWarn('[RecordingManager] Failed to render recording pill', err);
    }
  }

  function setPillFinalizing() {
    if (pillTimerInterval) {
      clearInterval(pillTimerInterval);
      pillTimerInterval = null;
    }
    if (!pillElement) return;
    pillElement.style.borderColor = 'rgba(148,163,184,0.45)';
    const dot = pillElement.querySelector('#pena-recording-dot');
    if (dot) {
      dot.style.background = '#94a3b8';
      dot.style.borderRadius = '3px';
    }
    const timerEl = pillElement.querySelector('#pena-recording-timer');
    if (timerEl) timerEl.textContent = 'Finalising…';
    const stopBtn = pillElement.querySelector('#pena-recording-stop-btn');
    if (stopBtn) {
      stopBtn.disabled = true;
      stopBtn.style.opacity = '0.5';
    }
  }

  function resolveRecordingPillThenRemove(recordingId) {
    if (typeof PenaV2 !== 'undefined') {
      PenaV2.recordCapability?.('session-recorded');
      PenaV2.reward?.({
        type: 'recording-saved',
        entityId: recordingId || String(Date.now()),
        source: pillElement,
        title: 'Recording saved locally'
      });
    }
    if (pillElement) {
      const dot = pillElement.querySelector('#pena-recording-dot');
      if (dot) {
        dot.style.background = '#34d399';
        dot.style.borderRadius = '3px';
      }
      const timerEl = pillElement.querySelector('#pena-recording-timer');
      if (timerEl) timerEl.textContent = 'Saved';
      setTimeout(() => removeRecordingPill(), 420);
    } else {
      removeRecordingPill();
    }
  }

  function removeRecordingPill() {
    if (pillTimerInterval) {
      clearInterval(pillTimerInterval);
      pillTimerInterval = null;
    }
    if (pillElement && pillElement.parentNode) {
      pillElement.parentNode.removeChild(pillElement);
    }
    pillElement = null;
  }

  function openRecordedSidepanelSync() {
    try {
      chrome.runtime.sendMessage({
        type: 'OPEN_SIDEPANEL',
        tab: 'recorded'
      });
    } catch (err) {
      logWarn('[RecordingManager] Failed to open recorded sidepanel', err);
    }
  }

  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (!msg || msg.type !== 'TAB_RECORDING_STATUS') return;
      if (msg.status === 'recording') {
        isOffscreenRecording = true;
        startTime = msg.startedAt || Date.now();
        showRecordingPill(startTime);
        notifyStatus('recording', { startedAt: startTime });
      } else if (msg.status === 'stopping') {
        setPillFinalizing();
        notifyStatus('stopping', { reason: msg.reason || 'manual' });
      } else if (msg.status === 'saved') {
        isOffscreenRecording = false;
        isStopping = false;
        resolveRecordingPillThenRemove(msg.recordingId);
        notifyStatus('saved', { recordingId: msg.recordingId, durationMs: msg.durationMs, sizeBytes: msg.sizeBytes });
      } else if (msg.status === 'discarded') {
        isOffscreenRecording = false;
        isStopping = false;
        removeRecordingPill();
        notifyStatus('discarded', { reason: msg.reason, sizeBytes: msg.sizeBytes });
      } else if (msg.status === 'error') {
        isOffscreenRecording = false;
        isStopping = false;
        removeRecordingPill();
        notifyStatus('error', { error: msg.error || 'Recording error' });
      }
    });
  }

  function resolveLayerId() {
    try {
      if (typeof LayerManager === 'undefined') return 'default';

      if (typeof LayerManager.getCurrentLayerId === 'function') {
        return LayerManager.getCurrentLayerId();
      }

      if (typeof LayerManager.getActiveLayerId === 'function') {
        return LayerManager.getActiveLayerId();
      }

      if (LayerManager.activeLayerId) {
        return LayerManager.activeLayerId;
      }

      if (LayerManager.currentLayerId) {
        return LayerManager.currentLayerId;
      }

      logWarn('[RecordingManager] LayerManager present without layer ID accessors; using default');
      return 'default';
    } catch (err) {
      logWarn('[RecordingManager] Failed to resolve layer ID, using default', err);
      return 'default';
    }
  }

  function logInfo(msg, data) {
    if (typeof Logger !== 'undefined') {
      Logger.info(msg, data);
    } else {
      console.log(msg, data || '');
    }
  }

  function logWarn(msg, data) {
    if (typeof Logger !== 'undefined') {
      Logger.warn(msg, data);
    } else {
      console.warn(msg, data || '');
    }
  }

  function logError(msg, data) {
    if (typeof Logger !== 'undefined') {
      Logger.error(msg, data);
    } else {
      console.error(msg, data || '');
    }
  }

  async function shouldEnforceRecordingQuota() {
    // Quota enforcement is disabled per user request
    return false;
  }

  function showRecordingToast(text, isError = false, options = {}) {
    try {
      const existing = document.getElementById('pena-rec-toast');
      if (existing) existing.remove();
      const toast = document.createElement('div');
      toast.id = 'pena-rec-toast';
      toast.setAttribute('data-ui-chrome', 'true');
      toast.setAttribute('data-pena-toast', 'true');
      toast.style.cssText = [
        'position:fixed',
        'bottom:22px',
        'left:50%',
        'transform:translateX(-50%)',
        'z-index:2147483647',
        'display:flex',
        'align-items:center',
        'gap:10px',
        'padding:9px 14px',
        'border-radius:10px',
        `background:${isError ? 'rgba(153,27,27,0.95)' : 'rgba(19,23,36,0.96)'}`,
        'color:#f8fafc',
        `border:1px solid ${isError ? 'rgba(248,113,113,0.6)' : 'rgba(129,140,248,0.45)'}`,
        'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
        'font-size:12.5px',
        'font-weight:600',
        'box-shadow:0 12px 28px rgba(0,0,0,0.45)',
        'max-width:480px',
        'text-align:center'
      ].join(';');

      const msgSpan = document.createElement('span');
      msgSpan.textContent = text;
      toast.appendChild(msgSpan);

      if (options?.recordingId && !isError) {
        const studioBtn = document.createElement('button');
        studioBtn.id = 'pena-rec-toast-studio-btn';
        studioBtn.type = 'button';
        studioBtn.textContent = 'Edit in Studio';
        studioBtn.style.cssText = [
          'appearance:none',
          'border:1px solid rgba(129,140,248,0.65)',
          'border-radius:7px',
          'background:#6366f1',
          'color:#ffffff',
          'padding:4px 9px',
          'font-size:11.5px',
          'font-weight:700',
          'cursor:pointer',
          'white-space:nowrap'
        ].join(';');
        studioBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          try {
            chrome.runtime.sendMessage({
              type: 'OPEN_VIDEO_STUDIO',
              recordingId: options.recordingId
            }).catch(() => {});
          } catch (_) {}
          try { toast.remove(); } catch (_) {}
        });
        toast.appendChild(studioBtn);
      }

      (document.body || document.documentElement).appendChild(toast);
      const ttl = isError ? 4500 : (options?.recordingId ? 6500 : 2600);
      setTimeout(() => { try { toast.remove(); } catch (_) {} }, ttl);
    } catch (_) {}
  }

  function notifyStatus(status, extra = {}) {
    const payload = { status, ...extra };
    if (status === 'recording') stopReason = '';
    if (status === 'stopping') stopReason = extra.reason || '';

    if (status === 'error' && extra?.error) {
      showRecordingToast(`Recording failed: ${extra.error}`, true);
    } else if (status === 'saved') {
      const limit = { size: '150 MB limit', duration: 'time limit' }[stopReason];
      showRecordingToast(limit
        ? `Recording stopped at the ${limit} and was saved to Videos panel`
        : 'Recording saved to Videos panel', false, { recordingId: extra?.recordingId || null });
    } else if (status === 'discarded') {
      showRecordingToast(`Recording discarded (${extra?.reason || 'empty'})`, true);
    }

    if (typeof onStatus === 'function') {
      onStatus(payload);
    }

    try {
      document.dispatchEvent(new CustomEvent('exlRecordingStatus', {
        detail: payload,
        bubbles: true,
        composed: true
      }));
    } catch (err) {
      logWarn('[RecordingManager] Failed to dispatch status event', err);
    }
  }

  function isSizeCapEnabled() {
    return typeof SettingsManager === 'undefined' || SettingsManager.isFeatureEnabled('recordingQuotaEnforced');
  }

  function stopIfOversize(approxBytes) {
    if (approxBytes > MAX_SIZE_BYTES && isSizeCapEnabled() && mediaRecorder && !isStopping) {
      isStopping = true;
      logWarn('[RecordingManager] Size cap reached, stopping recording');
      notifyStatus('stopping', { reason: 'size' });
      mediaRecorder.stop();
    }
  }

  function clearState() {
    recordedChunks = [];
    startTime = null;
    isStopping = false;
    isOffscreenRecording = false;
    removeRecordingPill();
    if (stopTimer) {
      clearTimeout(stopTimer);
      stopTimer = null;
    }
    if (captureStream) {
      captureStream.getTracks().forEach(t => {
        try { t.stop(); } catch (err) { logWarn('[RecordingManager] Track stop failed', err); }
      });
      captureStream = null;
    }
    mediaRecorder = null;
  }

  async function startRecording(statusCallback) {
    if (mediaRecorder || isOffscreenRecording) {
      logWarn('[RecordingManager] Recording already in progress');
      return false;
    }

    onStatus = statusCallback || null;

    // 1. Prefer direct MV3 Offscreen + tabCapture (no site picker)
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      try {
        const resp = await chrome.runtime.sendMessage({
          type: 'START_TAB_RECORDING',
          url: window.location.href,
          layerId: resolveLayerId(),
          maxDurationMs: MAX_DURATION_MS,
          maxSizeBytes: MAX_SIZE_BYTES
        });
        if (resp && resp.success) {
          isOffscreenRecording = true;
          startTime = resp.startedAt || Date.now();
          isStopping = false;
          showRecordingPill(startTime);
          notifyStatus('recording', { startedAt: startTime, maxMs: MAX_DURATION_MS, maxBytes: MAX_SIZE_BYTES });
          logInfo('[RecordingManager] Direct tab recording started via offscreen');
          return true;
        }
        if (resp && !resp.fallbackAllowed) {
          notifyStatus('error', { error: resp.error || 'Failed to start tab recording' });
          return false;
        }
      } catch (err) {
        logWarn('[RecordingManager] Offscreen tab recording unavailable, falling back', err);
      }
    }

    // 2. Fallback: getDisplayMedia (preferCurrentTab)
    try {
      captureStream = await getCaptureStream();
      if (!captureStream) {
        logWarn('[RecordingManager] No capture stream available');
        notifyStatus('error', { error: 'Unable to start recording (stream missing).' });
        return false;
      }

      recordedChunks = [];
      startTime = Date.now();
      isStopping = false;

      const hasAudio = captureStream.getAudioTracks().length > 0;
      selectMimeType(hasAudio);
      try {
        mediaRecorder = new MediaRecorder(captureStream, { mimeType: activeMimeType });
      } catch (_mrErr) {
        const videoOnlyFallback = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => {
          try { return MediaRecorder.isTypeSupported(t); } catch (_) { return false; }
        });
        if (videoOnlyFallback) {
          activeMimeType = videoOnlyFallback;
          mediaRecorder = new MediaRecorder(captureStream, { mimeType: activeMimeType });
        } else {
          mediaRecorder = new MediaRecorder(captureStream);
          activeMimeType = mediaRecorder.mimeType || 'video/webm';
        }
      }

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunks.push(event.data);
          const totalBytes = recordedChunks.reduce((sum, c) => sum + c.size, 0);
          stopIfOversize(totalBytes);
        }
      };

      mediaRecorder.onstop = () => {
        finalizeRecording().catch(err => logError('[RecordingManager] Finalize failed', err));
      };

      mediaRecorder.onerror = (event) => {
        logError('[RecordingManager] Recorder error', event.error);
        notifyStatus('error', { error: event.error?.message || 'Recording error' });
        clearState();
      };

      const videoTrack = captureStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.addEventListener('ended', () => {
          if (mediaRecorder && mediaRecorder.state !== 'inactive' && !isStopping) {
            openRecordedSidepanelSync();
            safeStop('track_ended');
          }
        });
      }

      mediaRecorder.start(500); // gather data every 500ms
      stopTimer = setTimeout(() => safeStop('duration'), MAX_DURATION_MS);
      showRecordingPill(startTime);
      notifyStatus('recording', { startedAt: startTime, maxMs: MAX_DURATION_MS, maxBytes: MAX_SIZE_BYTES });
      logInfo('[RecordingManager] Recording started');
      window.addEventListener('beforeunload', handleBeforeUnload);
      return true;
    } catch (error) {
      logError('[RecordingManager] Failed to start recording', error);
      notifyStatus('error', { error: error.message || 'Failed to start recording' });
      clearState();
      return false;
    }
  }

  function handleBeforeUnload(event) {
    if (mediaRecorder || isOffscreenRecording) {
      event.preventDefault();
      event.returnValue = '';
      safeStop('navigation');
    }
  }

  function safeStop(reason = 'manual') {
    if (isOffscreenRecording && !isStopping) {
      isStopping = true;
      logInfo('[RecordingManager] Stopping offscreen recording', { reason });
      notifyStatus('stopping', { reason });
      chrome.runtime.sendMessage({ type: 'STOP_TAB_RECORDING' }).catch((err) => {
        logWarn('[RecordingManager] Stop offscreen error', err);
      });
      return;
    }
    if (!mediaRecorder || isStopping) return;
    isStopping = true;
    logInfo('[RecordingManager] Stopping recording', { reason });
    notifyStatus('stopping', { reason });
    try {
      if (mediaRecorder.state === 'recording') {
        try { mediaRecorder.requestData(); } catch (_) {}
      }
      mediaRecorder.stop();
    } catch (err) {
      logWarn('[RecordingManager] Stop error', err);
    }
  }

  async function finalizeRecording() {
    window.removeEventListener('beforeunload', handleBeforeUnload);
    const durationMs = startTime ? Date.now() - startTime : 0;
    const blob = new Blob(recordedChunks, { type: activeMimeType });
    const sizeBytes = blob.size;

    try {
      const poster = await createPoster(blob);
      const layerId = resolveLayerId();
      const recordingData = {
        id: `recording_${Date.now()}_${Math.random().toString(36).substr(2, 8)}`,
        poster,
        timestamp: Date.now(),
        url: window.location.href,
        durationMs,
        sizeBytes,
        mimeType: activeMimeType,
        fileExt: activeMimeType.includes('mp4') ? 'mp4' : 'webm',
        layerId
      };

      const enforceQuota = await shouldEnforceRecordingQuota();
      if (enforceQuota && typeof StorageQuotaManager !== 'undefined' && typeof StorageQuotaManager.canStoreRecording === 'function') {
        const estimatedBytes = typeof StorageQuotaManager.estimateSize === 'function'
          ? StorageQuotaManager.estimateSize(recordingData)
          : Math.ceil(sizeBytes * 1.4);

        const allowed = await StorageQuotaManager.canStoreRecording(estimatedBytes);
        if (!allowed) {
          logWarn('[RecordingManager] Recording dropped due to quota', { estimatedBytes });
          notifyStatus('discarded', { reason: 'quota', sizeBytes: estimatedBytes });
          clearState();
          return;
        }
      }

      try {
        await saveRecording(recordingData, blob);
      } catch (err) {
        logWarn('[RecordingManager] Recording dropped while saving (likely quota)', err);
        notifyStatus('discarded', { reason: 'quota', sizeBytes });
        clearState();
        return;
      }

      try {
        chrome.runtime.sendMessage({
          type: 'OPEN_SIDEPANEL',
          tab: 'recorded',
          payload: { justSavedId: recordingData.id, url: recordingData.url }
        });
      } catch (err) {
        logWarn('[RecordingManager] Failed to open side panel after save', err);
      }

      notifyStatus('saved', { recordingId: recordingData.id, durationMs, sizeBytes });
      if (typeof PenaV2 !== 'undefined') {
        PenaV2.recordCapability?.('session-recorded');
        PenaV2.reward?.({
          type: 'recording-saved',
          entityId: recordingData.id,
          title: 'Recording saved locally'
        });
      }
      logInfo('[RecordingManager] Recording saved', { durationMs, sizeBytes });
    } catch (error) {
      logError('[RecordingManager] Failed to finalize recording', error);
      notifyStatus('error', { error: error.message || 'Finalize error' });
    } finally {
      clearState();
    }
  }

  /**
   * Acquire capture stream using user-mediated getDisplayMedia (content-script safe).
   * Top-level preferCurrentTab + selfBrowserSurface + surfaceSwitching lock the prompt to this tab.
   * @returns {Promise<MediaStream|null>}
   */
  async function getCaptureStream() {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          displaySurface: 'browser'
        },
        audio: true,
        preferCurrentTab: true,
        selfBrowserSurface: 'include',
        surfaceSwitching: 'exclude'
      });
      if (stream) {
        logInfo('[RecordingManager] Acquired stream via getDisplayMedia');
        return stream;
      }
    } catch (err) {
      logError('[RecordingManager] getDisplayMedia failed', err);
    }

    return null;
  }

  async function saveRecording(recordingData, blob) {
    try {
      const type = activeMimeType.split(';')[0];
      for (let index = 0; index * SAVE_CHUNK_BYTES < blob.size; index++) {
        const start = index * SAVE_CHUNK_BYTES;
        await sendToBackground({
          type: 'SAVE_RECORDING_CHUNK',
          id: recordingData.id,
          index,
          dataUrl: await blobToDataUrl(blob.slice(start, start + SAVE_CHUNK_BYTES, type))
        });
      }
      await sendToBackground({ type: 'SAVE_RECORDING_BLOB', recording: recordingData });
      return;
    } catch (err) {
      logWarn('[RecordingManager] Background IDB save failed, falling back to storage.local', err);
    }
    const urlHash = (recordingData.url || '').substring(0, 50).replace(/[^a-zA-Z0-9]/g, '_');
    const storageKey = `exl_recordings_v1_${recordingData.layerId}_${urlHash}_${recordingData.id}`;
    await chrome.storage.local.set({ [storageKey]: { ...recordingData, dataUrl: await blobToDataUrl(blob) } });
  }

  async function sendToBackground(message) {
    const response = await chrome.runtime.sendMessage(message);
    if (!response?.success) throw new Error(response?.error || 'No response from background');
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  function createPoster(blob) {
    return new Promise((resolve) => {
      const video = document.createElement('video');
      const url = URL.createObjectURL(blob);
      video.src = url;
      video.muted = true;
      video.playsInline = true;
      video.onloadeddata = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = video.videoWidth || 640;
          canvas.height = video.videoHeight || 360;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
          URL.revokeObjectURL(url);
          resolve(dataUrl);
        } catch (err) {
          URL.revokeObjectURL(url);
          resolve('');
        }
      };
      video.onerror = () => {
        URL.revokeObjectURL(url);
        resolve('');
      };
    });
  }

  function getStatus() {
    return {
      isRecording: Boolean(mediaRecorder || isOffscreenRecording),
      startedAt: startTime,
      elapsedMs: startTime ? Date.now() - startTime : 0,
      maxDurationMs: MAX_DURATION_MS,
      maxSizeBytes: MAX_SIZE_BYTES
    };
  }

  async function syncRecordingStatusFromBackground() {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
    try {
      const status = await chrome.runtime.sendMessage({ type: 'GET_TAB_RECORDING_STATUS' });
      if (status && status.isRecording) {
        isOffscreenRecording = true;
        startTime = status.startedAt || Date.now();
        isStopping = false;
        showRecordingPill(startTime);
        notifyStatus('recording', { startedAt: startTime });
      }
    } catch (_) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncRecordingStatusFromBackground, { once: true });
  } else {
    syncRecordingStatusFromBackground();
  }

  return {
    startRecording,
    syncStatus: syncRecordingStatusFromBackground,
    stopRecording: () => {
      openRecordedSidepanelSync();
      safeStop('manual');
    },
    toggleRecording: async (statusCb) => {
      if (mediaRecorder || isOffscreenRecording) {
        openRecordedSidepanelSync();
        safeStop('manual');
        return 'stopping';
      }

      const started = await startRecording(statusCb);
      if (started) {
        return 'starting';
      }

      // Start failed (likely restricted domain or missing stream)
      return 'blocked';
    },
    getStatus
  };
})();
