/**
 * Pena Local Video Converter (MP4 & GIF Export with Resolution Presets & Size Estimation)
 * Zero-Build MV3 classic script (attaches to window.PenaVideoConverter).
 */
(function (root) {
  'use strict';

  const GIF_MAX_DURATION_MS = 20000; // 20 seconds max for GIF export

  const MP4_PRESETS = {
    low: {
      key: 'low',
      label: 'Low Res (480p)',
      maxHeight: 480,
      videoBitsPerSecond: 900000,
      audioBitsPerSecond: 64000
    },
    normal: {
      key: 'normal',
      label: 'Normal (720p)',
      maxHeight: 720,
      videoBitsPerSecond: 2200000,
      audioBitsPerSecond: 128000
    },
    high: {
      key: 'high',
      label: 'High Res (1080p)',
      maxHeight: 1080,
      videoBitsPerSecond: 4800000,
      audioBitsPerSecond: 192000
    }
  };

  const GIF_PRESETS = {
    low: {
      key: 'low',
      label: 'Low Res (360p · 8fps)',
      maxHeight: 360,
      fps: 8,
      bytesPerPixelFrame: 0.13
    },
    normal: {
      key: 'normal',
      label: 'Normal (480p · 10fps)',
      maxHeight: 480,
      fps: 10,
      bytesPerPixelFrame: 0.15
    },
    high: {
      key: 'high',
      label: 'High Res (720p · 12fps)',
      maxHeight: 720,
      fps: 12,
      bytesPerPixelFrame: 0.17
    }
  };

  function getPresets(format) {
    return format === 'gif' ? GIF_PRESETS : MP4_PRESETS;
  }

  function pickSupportedMp4Mime() {
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
      return '';
    }
    const candidates = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4;codecs=avc1.4D401E,mp4a.40.2',
      'video/mp4;codecs=avc1.42E01E',
      'video/mp4;codecs=avc1',
      'video/mp4'
    ];
    for (const mime of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(mime)) return mime;
      } catch (_) {}
    }
    return '';
  }

  function pickSupportedWebmMime(hasAudio = true) {
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
      return 'video/webm';
    }
    const candidates = hasAudio
      ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
      : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    for (const mime of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(mime)) return mime;
      } catch (_) {}
    }
    return 'video/webm';
  }

  function isMp4ExportSupported() {
    return Boolean(pickSupportedMp4Mime());
  }

  function computeScaledSize(srcW, srcH, maxHeight) {
    const w = srcW || 1280;
    const h = srcH || 720;
    const scale = h > maxHeight ? maxHeight / h : 1;
    // H.264 requires even dimensions
    const outW = Math.max(2, Math.round(w * scale) & ~1);
    const outH = Math.max(2, Math.round(h * scale) & ~1);
    return { width: outW, height: outH };
  }

  function estimateSizeBytes(format, presetKey, durationMs, sourceBytes = 0, srcW = 1280, srcH = 720) {
    const seconds = Math.max(0.5, (durationMs || 0) / 1000);
    if (format === 'gif') {
      const p = GIF_PRESETS[presetKey] || GIF_PRESETS.normal;
      const { width, height } = computeScaledSize(srcW, srcH, p.maxHeight);
      const frames = Math.max(1, Math.round(seconds * p.fps));
      return Math.round(frames * width * height * p.bytesPerPixelFrame);
    }
    const p = MP4_PRESETS[presetKey] || MP4_PRESETS.normal;
    const totalBps = p.videoBitsPerSecond + p.audioBitsPerSecond;
    const estimated = Math.round((totalBps / 8) * seconds * 1.04);
    if (sourceBytes > 0 && presetKey === 'high') {
      return Math.max(estimated, Math.round(sourceBytes * 0.85));
    }
    return estimated;
  }

  function formatEstimatedSize(bytes) {
    if (!bytes || Number.isNaN(bytes)) return '—';
    if (bytes < 1024 * 1024) {
      return `~${Math.max(1, Math.round(bytes / 1024))} KB`;
    }
    return `~${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function loadVideoMetadata(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.src = url;

      const cleanup = () => {
        video.onloadedmetadata = null;
        video.onerror = null;
      };

      video.onloadedmetadata = async () => {
        cleanup();
        // Workaround for Chrome WebM blobs reporting Infinity duration initially
        if (!Number.isFinite(video.duration) || video.duration <= 0) {
          await new Promise((res) => {
            let settled = false;
            const finish = () => {
              if (settled) return;
              settled = true;
              video.removeEventListener('seeked', onSeeked);
              video.removeEventListener('timeupdate', onSeeked);
              try { video.currentTime = 0; } catch (_) {}
              setTimeout(res, 60);
            };
            const onSeeked = () => {
              if (Number.isFinite(video.duration) && video.duration > 0) {
                finish();
              }
            };
            video.addEventListener('seeked', onSeeked);
            video.addEventListener('timeupdate', onSeeked);
            setTimeout(finish, 900);
            try { video.currentTime = 1e6; } catch (_) { finish(); }
          });
        }
        resolve({ video, url });
      };
      video.onerror = () => {
        cleanup();
        URL.revokeObjectURL(url);
        reject(new Error('Unable to decode video recording'));
      };
    });
  }

  async function convertToMp4(blob, presetKey = 'normal', onProgress = null, durationHintMs = 0) {
    const mimeType = pickSupportedMp4Mime();
    if (!mimeType) {
      throw new Error('This browser build does not support native MP4 MediaRecorder encoding.');
    }

    const preset = MP4_PRESETS[presetKey] || MP4_PRESETS.normal;
    const { video, url } = await loadVideoMetadata(blob);
    let audioCtx = null;

    try {
      const durationSec = (Number.isFinite(video.duration) && video.duration > 0)
        ? video.duration
        : Math.max(0.5, (durationHintMs || 1000) / 1000);
      const { width, height } = computeScaledSize(video.videoWidth, video.videoHeight, preset.maxHeight);

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');

      const canvasStream = canvas.captureStream(30);
      const tracks = [...canvasStream.getVideoTracks()];

      // Route audio silently into MediaRecorder if available
      try {
        video.muted = false;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          audioCtx = new AudioCtx();
          const source = audioCtx.createMediaElementSource(video);
          const dest = audioCtx.createMediaStreamDestination();
          source.connect(dest);
          const audioTracks = dest.stream.getAudioTracks();
          if (audioTracks.length) {
            tracks.push(...audioTracks);
          }
        }
      } catch (_) {
        video.muted = true;
      }

      const combinedStream = new MediaStream(tracks);
      const hasAudio = combinedStream.getAudioTracks().length > 0;
      let chosenMime = mimeType;
      if (!hasAudio && chosenMime.includes('mp4a')) {
        chosenMime = MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.42E01E')
          ? 'video/mp4;codecs=avc1.42E01E'
          : 'video/mp4';
      }

      const recorder = new MediaRecorder(combinedStream, {
        mimeType: chosenMime,
        videoBitsPerSecond: preset.videoBitsPerSecond,
        ...(hasAudio ? { audioBitsPerSecond: preset.audioBitsPerSecond } : {})
      });

      const chunks = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise((resolve, reject) => {
        recorder.onerror = (ev) => reject(ev.error || new Error('MP4 encoding failed'));
        recorder.onstop = () => {
          const outBlob = new Blob(chunks, { type: 'video/mp4' });
          if (outBlob.size === 0) {
            reject(new Error('MP4 encoder produced an empty file'));
          } else {
            resolve(outBlob);
          }
        };
      });

      let rafId = null;
      let stopped = false;
      const drawLoop = () => {
        if (stopped) return;
        ctx.drawImage(video, 0, 0, width, height);
        if (typeof onProgress === 'function' && durationSec > 0) {
          onProgress(Math.min(0.98, Math.max(0.02, video.currentTime / durationSec)));
        }
        if (!video.paused && !video.ended) {
          rafId = requestAnimationFrame(drawLoop);
        }
      };

      video.currentTime = 0;
      recorder.start(250);
      await video.play();
      drawLoop();

      await new Promise((resolve) => {
        video.onended = () => resolve();
        setTimeout(() => resolve(), Math.ceil(durationSec * 1000) + 4000);
      });

      stopped = true;
      if (rafId) cancelAnimationFrame(rafId);
      ctx.drawImage(video, 0, 0, width, height);
      if (recorder.state !== 'inactive') {
        try { recorder.requestData(); } catch (_) {}
        recorder.stop();
      }

      const mp4Blob = await donePromise;
      if (typeof onProgress === 'function') onProgress(1);
      return mp4Blob;
    } finally {
      try { video.pause(); } catch (_) {}
      try { if (audioCtx) audioCtx.close(); } catch (_) {}
      URL.revokeObjectURL(url);
    }
  }

  function seekVideo(video, targetSec) {
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        video.removeEventListener('seeked', finish);
        resolve();
      };
      video.addEventListener('seeked', finish, { once: true });
      setTimeout(finish, 400);
      try {
        video.currentTime = targetSec;
      } catch (_) {
        finish();
      }
    });
  }

  async function convertToGif(blob, presetKey = 'normal', onProgress = null, durationHintMs = 0) {
    if (typeof PenaGifEncoder === 'undefined' || !PenaGifEncoder.GifWriter) {
      throw new Error('GIF encoder module is unavailable.');
    }
    if (durationHintMs > GIF_MAX_DURATION_MS) {
      throw new Error(`GIF export is limited to videos up to ${GIF_MAX_DURATION_MS / 1000} seconds.`);
    }

    const preset = GIF_PRESETS[presetKey] || GIF_PRESETS.normal;
    const { video, url } = await loadVideoMetadata(blob);

    try {
      const durationSec = (Number.isFinite(video.duration) && video.duration > 0)
        ? video.duration
        : Math.max(0.5, (durationHintMs || 1000) / 1000);

      if (durationSec * 1000 > GIF_MAX_DURATION_MS + 500) {
        throw new Error(`GIF export is limited to videos up to ${GIF_MAX_DURATION_MS / 1000} seconds.`);
      }

      const { width, height } = computeScaledSize(video.videoWidth, video.videoHeight, preset.maxHeight);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      const frameDelayMs = Math.round(1000 / preset.fps);
      const totalFrames = Math.max(1, Math.min(Math.ceil(durationSec * preset.fps), 240));
      const writer = new PenaGifEncoder.GifWriter(width, height);

      for (let i = 0; i < totalFrames; i++) {
        const t = Math.min(durationSec - 0.01, i / preset.fps);
        await seekVideo(video, Math.max(0, t));
        ctx.drawImage(video, 0, 0, width, height);
        const imgData = ctx.getImageData(0, 0, width, height);
        writer.addFrame(imgData.data, frameDelayMs);
        if (typeof onProgress === 'function') {
          onProgress(Math.min(0.98, (i + 1) / totalFrames));
        }
        // Yield periodically so extension UI remains responsive
        if (i % 4 === 3) {
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      const gifBlob = writer.finish();
      if (typeof onProgress === 'function') onProgress(1);
      return gifBlob;
    } finally {
      try { video.pause(); } catch (_) {}
      URL.revokeObjectURL(url);
    }
  }

  root.PenaVideoConverter = {
    GIF_MAX_DURATION_MS,
    MP4_PRESETS,
    GIF_PRESETS,
    getPresets,
    pickSupportedMp4Mime,
    pickSupportedWebmMime,
    isMp4ExportSupported,
    computeScaledSize,
    loadVideoMetadata,
    seekVideo,
    estimateSizeBytes,
    formatEstimatedSize,
    convertToMp4,
    convertToGif
  };
})(typeof window !== 'undefined' ? window : self);
