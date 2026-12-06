/**
 * Pena Offscreen Tab Recorder (MV3)
 * Records the active tab directly via chrome.tabCapture.getMediaStreamId streamId.
 */
(function () {
  'use strict';

  const MIME_FALLBACK_WEBM = 'video/webm;codecs=vp9,opus';
  const MIME_FALLBACK_WEBM_VP8 = 'video/webm;codecs=vp8,opus';
  const MIME_VIDEO_ONLY_VP9 = 'video/webm;codecs=vp9';
  const MIME_VIDEO_ONLY_VP8 = 'video/webm;codecs=vp8';
  const MIME_FALLBACK_WEBM_BASIC = 'video/webm';

  let mediaRecorder = null;
  let captureStream = null;
  let audioCtx = null;
  let audioSource = null;
  let recordedChunks = [];
  let startTime = 0;
  let stopTimer = null;
  let isStopping = false;
  let activeMimeType = MIME_FALLBACK_WEBM;
  let currentMeta = null;

  function selectMimeType(hasAudio = true) {
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
      activeMimeType = MIME_FALLBACK_WEBM_BASIC;
      return activeMimeType;
    }
    const candidates = hasAudio
      ? [MIME_FALLBACK_WEBM, MIME_FALLBACK_WEBM_VP8, MIME_VIDEO_ONLY_VP9, MIME_VIDEO_ONLY_VP8, MIME_FALLBACK_WEBM_BASIC]
      : [MIME_VIDEO_ONLY_VP9, MIME_VIDEO_ONLY_VP8, MIME_FALLBACK_WEBM_BASIC];
    for (const candidate of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(candidate)) {
          activeMimeType = candidate;
          return activeMimeType;
        }
      } catch (_) {}
    }
    activeMimeType = MIME_FALLBACK_WEBM_BASIC;
    return activeMimeType;
  }

  function notifyBackground(status, extra = {}) {
    try {
      chrome.runtime.sendMessage({
        type: 'RECORDING_STATE_CHANGED',
        status,
        tabId: currentMeta?.tabId || null,
        ...extra
      }).catch(() => {});
    } catch (_) {}
  }

  function clearRecorder() {
    if (stopTimer) {
      clearTimeout(stopTimer);
      stopTimer = null;
    }
    if (audioSource) {
      try { audioSource.disconnect(); } catch (_) {}
      audioSource = null;
    }
    if (audioCtx) {
      try { audioCtx.close(); } catch (_) {}
      audioCtx = null;
    }
    if (captureStream) {
      captureStream.getTracks().forEach((t) => {
        try { t.stop(); } catch (_) {}
      });
      captureStream = null;
    }
    mediaRecorder = null;
    recordedChunks = [];
    isStopping = false;
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = reject;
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
      const timer = setTimeout(() => {
        URL.revokeObjectURL(url);
        resolve('');
      }, 2500);
      video.onloadeddata = () => {
        clearTimeout(timer);
        try {
          const canvas = document.createElement('canvas');
          canvas.width = video.videoWidth || 640;
          canvas.height = video.videoHeight || 360;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
          URL.revokeObjectURL(url);
          resolve(dataUrl);
        } catch (_) {
          URL.revokeObjectURL(url);
          resolve('');
        }
      };
      video.onerror = () => {
        clearTimeout(timer);
        URL.revokeObjectURL(url);
        resolve('');
      };
    });
  }

  async function finalizeRecording() {
    const meta = currentMeta || {};
    const maxSizeBytes = meta.maxSizeBytes || 150 * 1024 * 1024;
    const durationMs = startTime ? Date.now() - startTime : 0;
    const blob = new Blob(recordedChunks, { type: activeMimeType });
    const sizeBytes = blob.size;

    if (sizeBytes === 0) {
      notifyBackground('discarded', { reason: 'empty', sizeBytes: 0 });
      clearRecorder();
      currentMeta = null;
      return;
    }

    if (sizeBytes > maxSizeBytes) {
      notifyBackground('discarded', { reason: 'size', sizeBytes });
      clearRecorder();
      currentMeta = null;
      return;
    }

    try {
      const poster = await createPoster(blob);
      const layerId = meta.layerId || 'default';
      const url = meta.url || '';
      const id = `recording_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      const fileExt = activeMimeType.includes('mp4') ? 'mp4' : 'webm';
      const timestamp = Date.now();
      let savedToIdb = false;

      if (typeof LocalDb !== 'undefined' && typeof LocalDb.saveRecordingBlob === 'function') {
        try {
          await LocalDb.saveRecordingBlob({
            id,
            blob,
            poster,
            timestamp,
            url,
            durationMs,
            sizeBytes,
            mimeType: activeMimeType,
            fileExt,
            layerId
          });
          savedToIdb = true;
        } catch (_idbErr) {
          savedToIdb = false;
        }
      }

      const recordingMeta = {
        id,
        poster,
        timestamp,
        url,
        durationMs,
        sizeBytes,
        mimeType: activeMimeType,
        fileExt,
        layerId,
        hasIdbBlob: savedToIdb
      };
      if (!savedToIdb) {
        recordingMeta.dataUrl = await blobToDataUrl(blob);
      }

      const urlHash = url.substring(0, 50).replace(/[^a-zA-Z0-9]/g, '_');
      const storageKey = `exl_recordings_v1_${layerId}_${urlHash}_${id}`;

      // MV3 offscreen documents do not expose chrome.storage; delegate metadata save to background SW
      await chrome.runtime.sendMessage({
        type: 'OFFSCREEN_SAVE_RECORDING_META',
        storageKey,
        recordingMeta,
        tabId: meta.tabId || null,
        durationMs,
        sizeBytes,
        recordingId: id,
        url
      });
    } catch (err) {
      notifyBackground('error', { error: err?.message || 'Failed to save recording' });
    } finally {
      clearRecorder();
      currentMeta = null;
    }
  }

  async function startTabRecording(msg) {
    if (mediaRecorder) {
      return { success: false, error: 'Recording already in progress' };
    }

    currentMeta = {
      tabId: msg.tabId,
      url: msg.url || '',
      layerId: msg.layerId || 'default',
      maxDurationMs: msg.maxDurationMs || 15 * 60 * 1000,
      maxSizeBytes: msg.maxSizeBytes || 150 * 1024 * 1024
    };

    try {
      const constraints = msg.videoOnly
        ? {
            audio: false,
            video: {
              mandatory: {
                chromeMediaSource: 'tab',
                chromeMediaSourceId: msg.streamId
              }
            }
          }
        : {
            audio: {
              mandatory: {
                chromeMediaSource: 'tab',
                chromeMediaSourceId: msg.streamId
              }
            },
            video: {
              mandatory: {
                chromeMediaSource: 'tab',
                chromeMediaSourceId: msg.streamId
              }
            }
          };

      try {
        captureStream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (gumErr) {
        if (!msg.videoOnly) {
          clearRecorder();
          currentMeta = null;
          return { success: false, retryVideoOnly: true, error: gumErr?.message || 'Audio+video tab capture failed' };
        }
        throw gumErr;
      }

      if (!captureStream) {
        throw new Error('Unable to acquire tab capture stream');
      }

      // Preserve tab audio playback to the user's speakers (chromeMediaSource:'tab' mutes by default)
      const hasAudio = captureStream.getAudioTracks().length > 0;
      if (hasAudio) {
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) {
            audioCtx = new AudioCtx();
            audioSource = audioCtx.createMediaStreamSource(captureStream);
            audioSource.connect(audioCtx.destination);
          }
        } catch (_) {}
      }

      recordedChunks = [];
      startTime = Date.now();
      isStopping = false;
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
          activeMimeType = mediaRecorder.mimeType || MIME_FALLBACK_WEBM_BASIC;
        }
      }
      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunks.push(event.data);
          const totalBytes = recordedChunks.reduce((sum, c) => sum + c.size, 0);
          if (totalBytes > currentMeta.maxSizeBytes && mediaRecorder && !isStopping) {
            isStopping = true;
            notifyBackground('stopping', { reason: 'size' });
            try { mediaRecorder.stop(); } catch (_) {}
          }
        }
      };

      mediaRecorder.onstop = () => {
        finalizeRecording();
      };

      mediaRecorder.onerror = (event) => {
        notifyBackground('error', { error: event.error?.message || 'Recorder error' });
        clearRecorder();
        currentMeta = null;
      };

      const videoTrack = captureStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.addEventListener('ended', () => {
          if (mediaRecorder && mediaRecorder.state !== 'inactive' && !isStopping) {
            isStopping = true;
            notifyBackground('stopping', { reason: 'track_ended' });
            try { mediaRecorder.requestData(); } catch (_) {}
            try { mediaRecorder.stop(); } catch (_) {}
          }
        });
      }

      mediaRecorder.start(500);
      stopTimer = setTimeout(() => {
        if (mediaRecorder && !isStopping) {
          isStopping = true;
          notifyBackground('stopping', { reason: 'duration' });
          try { mediaRecorder.stop(); } catch (_) {}
        }
      }, currentMeta.maxDurationMs);

      notifyBackground('recording', {
        startedAt: startTime,
        maxMs: currentMeta.maxDurationMs,
        maxBytes: currentMeta.maxSizeBytes
      });

      return { success: true, startedAt: startTime };
    } catch (err) {
      clearRecorder();
      currentMeta = null;
      return { success: false, error: err?.message || 'Offscreen capture failed' };
    }
  }

  function stopTabRecording() {
    if (!mediaRecorder || isStopping) {
      return { success: false, error: 'No active recording' };
    }
    isStopping = true;
    notifyBackground('stopping', { reason: 'manual' });
    try {
      if (mediaRecorder.state === 'recording') {
        try { mediaRecorder.requestData(); } catch (_) {}
      }
      mediaRecorder.stop();
      return { success: true };
    } catch (err) {
      return { success: false, error: err?.message || 'Failed to stop recording' };
    }
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || typeof msg !== 'object') return false;
    if (msg.type === 'OFFSCREEN_START_RECORDING') {
      startTabRecording(msg).then(sendResponse);
      return true;
    }
    if (msg.type === 'OFFSCREEN_STOP_RECORDING') {
      sendResponse(stopTabRecording());
      return true;
    }
    if (msg.type === 'OFFSCREEN_GET_STATUS') {
      sendResponse({
        isRecording: Boolean(mediaRecorder && mediaRecorder.state !== 'inactive'),
        tabId: currentMeta?.tabId || null,
        startedAt: startTime || null,
        url: currentMeta?.url || ''
      });
      return true;
    }
    return false;
  });
})();
