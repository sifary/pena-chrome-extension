/**
 * Pena Fullscreen Video Player & Video Studio Host Tab
 * Loads recording Blob directly from extension-origin LocalDb (IndexedDB)
 * so playback and Video Studio (#cp-v3-studio-modal) run with zero IPC overhead.
 */
(function () {
  'use strict';

  function formatDuration(ms) {
    if (!ms || Number.isNaN(ms)) return '—';
    const totalSeconds = Math.round(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }

  function formatSize(bytes) {
    if (!bytes || Number.isNaN(bytes)) return '—';
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function sanitizeName(name, fallback) {
    const clean = String(name || '').trim().replace(/[<>:"/\\|?*]+/g, '_').replace(/\s+/g, '_').slice(0, 80);
    return clean || fallback;
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const params = new URLSearchParams(window.location.search);
    const recordingId = params.get('id');
    const autoStudio = params.get('studio') === '1' || params.get('studio') === 'true';

    const titleEl = document.getElementById('vp-title');
    const metaEl = document.getElementById('vp-meta');
    const stageEl = document.getElementById('vp-stage');
    const statusEl = document.getElementById('vp-status');
    const dlBtn = document.getElementById('vp-download-native');
    const dlFmtEl = document.getElementById('vp-native-fmt');
    const studioBtn = document.getElementById('vp-open-studio');

    if (!recordingId) {
      statusEl.textContent = 'No recording ID provided.';
      return;
    }

    let currentObjectUrl = null;
    let currentBlob = null;
    let currentMeta = null;
    let currentStorageKey = null;
    let playerVideo = null;

    function revokeCurrentUrl() {
      if (currentObjectUrl) {
        try { URL.revokeObjectURL(currentObjectUrl); } catch (_) {}
        currentObjectUrl = null;
      }
    }

    function renderPlayerSurface(meta, blob) {
      revokeCurrentUrl();
      currentMeta = meta || {};
      currentBlob = blob;

      const ext = (currentMeta.fileExt || (currentMeta.mimeType?.includes('mp4') ? 'mp4' : 'webm')).toLowerCase();
      const displayTitle = (currentMeta.title && currentMeta.title.trim()) || `Recording (${recordingId})`;
      document.title = `${displayTitle} — Pena Video Player`;
      titleEl.textContent = displayTitle;
      metaEl.textContent = [
        currentMeta.timestamp ? new Date(currentMeta.timestamp).toLocaleString() : '',
        currentMeta.durationMs ? formatDuration(currentMeta.durationMs) : '',
        formatSize(currentMeta.sizeBytes || blob.size),
        ext.toUpperCase()
      ].filter(Boolean).join(' · ');

      currentObjectUrl = URL.createObjectURL(blob);
      const video = document.createElement('video');
      video.className = 'vp-video';
      video.src = currentObjectUrl;
      video.controls = true;
      video.autoplay = !autoStudio;
      video.playsInline = true;
      playerVideo = video;

      stageEl.innerHTML = '';
      stageEl.appendChild(video);

      dlFmtEl.textContent = ext.toUpperCase();
      dlBtn.classList.remove('hidden');
      dlBtn.title = `Download as ${ext.toUpperCase()}`;
      if (studioBtn) {
        studioBtn.classList.remove('hidden');
      }
    }

    async function launchStudio() {
      if (!currentBlob || typeof PenaVideoStudio === 'undefined') return;
      try { playerVideo?.pause(); } catch (_) {}
      await PenaVideoStudio.open({
        id: recordingId,
        storageKey: currentStorageKey,
        meta: currentMeta,
        blob: currentBlob,
        onRecordingUpdated: (updatedMeta, updatedBlob) => {
          renderPlayerSurface(updatedMeta, updatedBlob);
        }
      });
    }

    try {
      const all = await chrome.storage.local.get(null);
      for (const [key, val] of Object.entries(all || {})) {
        if (key.startsWith('exl_recordings_v1_') && val && val.id === recordingId) {
          currentMeta = val;
          currentStorageKey = key;
          break;
        }
      }

      let blob = null;
      if (typeof LocalDb !== 'undefined' && typeof LocalDb.getRecordingBlob === 'function') {
        const rec = await LocalDb.getRecordingBlob(recordingId).catch(() => null);
        if (rec && rec.blob instanceof Blob) {
          blob = rec.blob;
          if (!currentMeta) currentMeta = rec;
        }
      }

      if (!blob && currentMeta?.dataUrl) {
        try {
          blob = PenaV2.dataUrlToBlob(currentMeta.dataUrl, /^(video\/|audio\/|application\/octet-stream$)/i);
        } catch (err) {
          console.warn('[VideoPlayer] Invalid legacy recording dataUrl rejected:', err?.message);
        }
      }

      if (!blob) {
        statusEl.textContent = 'Recording data could not be found. It may have been deleted.';
        return;
      }

      renderPlayerSurface(currentMeta, blob);

      dlBtn.addEventListener('click', () => {
        if (!currentObjectUrl) return;
        const ext = (currentMeta?.fileExt || (currentMeta?.mimeType?.includes('mp4') ? 'mp4' : 'webm')).toLowerCase();
        const displayTitle = (currentMeta?.title && currentMeta.title.trim()) || recordingId;
        const a = document.createElement('a');
        a.href = currentObjectUrl;
        a.download = `${sanitizeName(displayTitle, recordingId)}.${ext}`;
        a.click();
      });

      studioBtn?.addEventListener('click', () => {
        launchStudio();
      });

      if (autoStudio) {
        await launchStudio();
      }

      window.addEventListener('beforeunload', revokeCurrentUrl);
    } catch (err) {
      statusEl.textContent = `Failed to load recording: ${err?.message || 'Unknown error'}`;
    }
  });
})();
