/**
 * Pena Fullscreen Video Player Tab
 * Loads recording Blob directly from extension-origin LocalDb (IndexedDB)
 * so playback stays alive independently of Side Panel lifecycle.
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
    const titleEl = document.getElementById('vp-title');
    const metaEl = document.getElementById('vp-meta');
    const stageEl = document.getElementById('vp-stage');
    const statusEl = document.getElementById('vp-status');
    const dlBtn = document.getElementById('vp-download-native');
    const dlFmtEl = document.getElementById('vp-native-fmt');

    if (!recordingId) {
      statusEl.textContent = 'No recording ID provided.';
      return;
    }

    try {
      const all = await chrome.storage.local.get(null);
      let meta = null;
      for (const [key, val] of Object.entries(all || {})) {
        if (key.startsWith('exl_recordings_v1_') && val && val.id === recordingId) {
          meta = val;
          break;
        }
      }

      let blob = null;
      if (typeof LocalDb !== 'undefined' && typeof LocalDb.getRecordingBlob === 'function') {
        const rec = await LocalDb.getRecordingBlob(recordingId).catch(() => null);
        if (rec && rec.blob instanceof Blob) {
          blob = rec.blob;
          if (!meta) meta = rec;
        }
      }

      if (!blob && meta?.dataUrl) {
        const res = await fetch(meta.dataUrl);
        blob = await res.blob();
      }

      if (!blob) {
        statusEl.textContent = 'Recording data could not be found. It may have been deleted.';
        return;
      }

      const ext = (meta?.fileExt || (meta?.mimeType?.includes('mp4') ? 'mp4' : 'webm')).toLowerCase();
      const displayTitle = (meta?.title && meta.title.trim()) || `Recording (${recordingId})`;
      document.title = `${displayTitle} — Pena Video Player`;
      titleEl.textContent = displayTitle;
      metaEl.textContent = [
        meta?.timestamp ? new Date(meta.timestamp).toLocaleString() : '',
        meta?.durationMs ? formatDuration(meta.durationMs) : '',
        formatSize(meta?.sizeBytes || blob.size),
        ext.toUpperCase()
      ].filter(Boolean).join(' · ');

      const objectUrl = URL.createObjectURL(blob);
      const video = document.createElement('video');
      video.className = 'vp-video';
      video.src = objectUrl;
      video.controls = true;
      video.autoplay = true;
      video.playsInline = true;

      stageEl.innerHTML = '';
      stageEl.appendChild(video);

      dlFmtEl.textContent = ext.toUpperCase();
      dlBtn.classList.remove('hidden');
      dlBtn.title = `Download as ${ext.toUpperCase()}`;
      dlBtn.addEventListener('click', () => {
        const a = document.createElement('a');
        a.href = objectUrl;
        a.download = `${sanitizeName(displayTitle, recordingId)}.${ext}`;
        a.click();
      });

      window.addEventListener('beforeunload', () => {
        try { URL.revokeObjectURL(objectUrl); } catch (_) {}
      });
    } catch (err) {
      statusEl.textContent = `Failed to load recording: ${err?.message || 'Unknown error'}`;
    }
  });
})();
