/**
 * Pena Video Studio Engine (#cp-v3-studio-modal)
 * Adapted for MV3 extension-origin LocalDb access, strict CSP (zero inline handlers,
 * zero window.prompt/confirm), audio preservation, even-dimension spatial crop,
 * per-shape In/Out time windows, WebM/MP4/GIF/Motion-JPEG export, and Shots/Videos persistence.
 */
(function (root) {
  'use strict';

  const STUDIO_SWATCHES = [
    { name: 'Indigo', hex: '#6366f1' },
    { name: 'Crimson', hex: '#ef4444' },
    { name: 'Amber', hex: '#fbbf24' },
    { name: 'Emerald', hex: '#10b981' },
    { name: 'Sky', hex: '#38bdf8' },
    { name: 'White', hex: '#ffffff' }
  ];

  function clamp(v, min, max) {
    return Math.min(Math.max(v, min), max);
  }

  function toEven(n, min = 32) {
    return Math.max(min, Math.round(n) & ~1);
  }

  function formatSec(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const mins = Math.floor(s / 60);
    const rem = s - mins * 60;
    return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
  }

  function sanitizeFilename(name, fallback) {
    const clean = String(name || '')
      .trim()
      .replace(/[<>:"/\\|?*]+/g, '_')
      .replace(/\s+/g, '_')
      .slice(0, 80);
    return clean || fallback || 'pena_video';
  }

  function cloneState(shapes, videoCrop) {
    return {
      shapes: JSON.parse(JSON.stringify(shapes || [])),
      videoCrop: videoCrop ? { ...videoCrop } : null
    };
  }

  function isShapeVisibleAt(shape, timeSec) {
    if (!shape || shape.timeMode !== 'range') return true;
    const t = Number(timeSec) || 0;
    const start = Number(shape.tStart) || 0;
    const end = Number.isFinite(Number(shape.tEnd)) ? Number(shape.tEnd) : Infinity;
    return t >= start - 0.03 && t <= end + 0.03;
  }

  function getShapeBounds(s, ctx) {
    if (!s) return { x: 0, y: 0, w: 0, h: 0 };
    if (s.tool === 'pen' && Array.isArray(s.pts) && s.pts.length) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const p of s.pts) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      return { x: minX - 6, y: minY - 6, w: Math.max(12, maxX - minX + 12), h: Math.max(12, maxY - minY + 12) };
    }
    if (s.tool === 'callout') {
      const r = s.radius || 18;
      return { x: s.x1 - r - 2, y: s.y1 - r - 2, w: (r + 2) * 2, h: (r + 2) * 2 };
    }
    if (s.tool === 'text') {
      let tw = Math.max(60, String(s.text || '').length * 10);
      if (ctx) {
        ctx.save();
        ctx.font = `700 ${s.fontSize || 20}px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        tw = ctx.measureText(s.text || '').width;
        ctx.restore();
      }
      const fh = (s.fontSize || 20) + 12;
      return { x: s.x1 - 8, y: s.y1 - fh + 6, w: tw + 16, h: fh };
    }
    const x = Math.min(s.x1, s.x2);
    const y = Math.min(s.y1, s.y2);
    const w = Math.abs(s.x2 - s.x1);
    const h = Math.abs(s.y2 - s.y1);
    return { x, y, w: Math.max(12, w), h: Math.max(12, h) };
  }

  function translateShape(s, dx, dy) {
    if (!s) return;
    if (typeof s.x1 === 'number') s.x1 += dx;
    if (typeof s.y1 === 'number') s.y1 += dy;
    if (typeof s.x2 === 'number') s.x2 += dx;
    if (typeof s.y2 === 'number') s.y2 += dy;
    if (Array.isArray(s.pts)) {
      s.pts = s.pts.map((p) => ({ x: p.x + dx, y: p.y + dy }));
    }
  }

  function drawShapeOnContext(ctx, canvas, s) {
    if (!s) return;
    ctx.save();
    const x = Math.min(s.x1 || 0, s.x2 || 0);
    const y = Math.min(s.y1 || 0, s.y2 || 0);
    const w = Math.abs((s.x2 || 0) - (s.x1 || 0));
    const h = Math.abs((s.y2 || 0) - (s.y1 || 0));
    const sw = Math.max(2, Number(s.strokeWidth) || 4);

    if (s.tool === 'rect') {
      ctx.strokeStyle = s.color || '#6366f1';
      ctx.lineWidth = sw;
      ctx.strokeRect(x, y, w, h);
    } else if (s.tool === 'circle') {
      ctx.strokeStyle = s.color || '#6366f1';
      ctx.lineWidth = sw;
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h / 2, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (s.tool === 'highlight') {
      ctx.fillStyle = s.color || '#fbbf24';
      ctx.globalAlpha = 0.34;
      ctx.fillRect(x, y, w, h);
    } else if (s.tool === 'redact') {
      ctx.fillStyle = '#05070c';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, w, h);
    } else if (s.tool === 'blur' && w > 4 && h > 4) {
      const rx = clamp(Math.floor(x), 0, Math.max(0, canvas.width - 1));
      const ry = clamp(Math.floor(y), 0, Math.max(0, canvas.height - 1));
      const rw = clamp(Math.ceil(w), 1, Math.max(1, canvas.width - rx));
      const rh = clamp(Math.ceil(h), 1, Math.max(1, canvas.height - ry));
      if (rw > 2 && rh > 2) {
        if (s.blurStyle === 'gaussian') {
          const rad = clamp(Number(s.blurAmount) || 12, 4, 28);
          const pad = Math.ceil(rad * 2);
          const tmp = document.createElement('canvas');
          tmp.width = rw + pad * 2;
          tmp.height = rh + pad * 2;
          const tCtx = tmp.getContext('2d');
          const sx = Math.max(0, rx - pad);
          const sy = Math.max(0, ry - pad);
          const swSrc = Math.min(canvas.width - sx, rw + pad * 2);
          const shSrc = Math.min(canvas.height - sy, rh + pad * 2);
          tCtx.filter = `blur(${rad}px)`;
          tCtx.drawImage(canvas, sx, sy, swSrc, shSrc, sx - (rx - pad), sy - (ry - pad), swSrc, shSrc);
          ctx.drawImage(tmp, pad, pad, rw, rh, rx, ry, rw, rh);
        } else {
          const block = clamp(Number(s.blurAmount) || 12, 4, 32);
          const smallW = Math.max(1, Math.floor(rw / block));
          const smallH = Math.max(1, Math.floor(rh / block));
          const tmp = document.createElement('canvas');
          tmp.width = smallW;
          tmp.height = smallH;
          const tCtx = tmp.getContext('2d');
          tCtx.imageSmoothingEnabled = false;
          tCtx.drawImage(canvas, rx, ry, rw, rh, 0, 0, smallW, smallH);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(tmp, 0, 0, smallW, smallH, rx, ry, rw, rh);
        }
      }
    } else if (s.tool === 'arrow') {
      const head = Math.max(14, sw * 4);
      const ang = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
      ctx.strokeStyle = s.color || '#ef4444';
      ctx.fillStyle = s.color || '#ef4444';
      ctx.lineWidth = sw;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2 - head * 0.65 * Math.cos(ang), s.y2 - head * 0.65 * Math.sin(ang));
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s.x2, s.y2);
      ctx.lineTo(s.x2 - head * Math.cos(ang - Math.PI / 6), s.y2 - head * Math.sin(ang - Math.PI / 6));
      ctx.lineTo(s.x2 - head * Math.cos(ang + Math.PI / 6), s.y2 - head * Math.sin(ang + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
    } else if (s.tool === 'pen' && Array.isArray(s.pts) && s.pts.length > 1) {
      ctx.strokeStyle = s.color || '#ef4444';
      ctx.lineWidth = sw;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(s.pts[0].x, s.pts[0].y);
      for (let i = 1; i < s.pts.length; i++) {
        ctx.lineTo(s.pts[i].x, s.pts[i].y);
      }
      ctx.stroke();
    } else if (s.tool === 'callout') {
      const r = s.radius || 18;
      ctx.fillStyle = s.color || '#6366f1';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(s.x1, s.y1, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.round(r * 1.05)}px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(s.number || 1), s.x1, s.y1 + 0.5);
    } else if (s.tool === 'text' && s.text) {
      const fSize = s.fontSize || 20;
      ctx.font = `700 ${fSize}px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      const tw = ctx.measureText(s.text).width;
      const boxH = fSize + 12;
      const bx = s.x1 - 8;
      const by = s.y1 - boxH + 6;
      ctx.fillStyle = 'rgba(11, 15, 25, 0.88)';
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(bx, by, tw + 16, boxH, 6);
      } else {
        ctx.rect(bx, by, tw + 16, boxH);
      }
      ctx.fill();
      ctx.strokeStyle = s.color || '#818cf8';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = s.color || '#ffffff';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(s.text, s.x1, s.y1);
    }
    ctx.restore();
  }

  class VideoStudioController {
    constructor() {
      this.isOpen = false;
      this.isEncoding = false;
      this.encodeCancelled = false;
      this.activeRecording = null; // { id, storageKey, meta, blob }
      this.onRecordingUpdated = null;
      this.onCloseCallback = null;

      this.activeVideoUrl = null;
      this.srcVideoW = 1280;
      this.srcVideoH = 720;
      this.videoDuration = 10;
      this.trimStart = 0;
      this.trimEnd = 10;
      this.videoSpeed = 1.0;
      this.muteAudio = false;
      this.selectedFormat = 'webm'; // 'webm' | 'mp4' | 'gif' | 'jpeg'
      this.qualityPreset = 'normal';

      this.tool = 'arrow';
      this.color = '#6366f1';
      this.strokeWidth = 4;
      this.blurStyle = 'pixelate';
      this.blurAmount = 12;
      this.cropAspect = 'free'; // 'free' | '16:9' | '1:1' | '9:16'
      this.calloutCounter = 1;

      this.shapes = [];
      this.videoCrop = null; // { x, y, w, h } in source video pixels
      this.pendingCrop = null; // { x, y, w, h } in current canvas pixels
      this.selectedShapeId = null;

      this.undoStack = [];
      this.redoStack = [];

      this.isDrawing = false;
      this.isDraggingShape = false;
      this.dragOffset = null;
      this.draftShape = null;
      this.inlineTextContext = null; // { x, y, editingShapeId }

      this.rafId = null;
      this.lastFocusedEl = null;
      this.toastTimer = null;
      this.initialized = false;
    }

    init() {
      if (this.initialized) return;
      this.modalEl = document.getElementById('cp-v3-studio-modal');
      this.cardEl = this.modalEl?.querySelector('.cp-v3-studio-card');
      this.canvas = document.getElementById('cp-v3-main-canvas');
      this.videoEl = document.getElementById('cp-v3-hidden-video');
      if (!this.modalEl || !this.canvas || !this.videoEl) return;

      this.initialized = true;
      this._cacheElements();
      this._bindEvents();
      this._renderFormatBar();
      this._syncToolUI();
    }

    _cacheElements() {
      this.el = {
        badge: document.getElementById('cp-v3-studio-badge'),
        filename: document.getElementById('inp-cp-v3-filename'),
        btnStamp: document.getElementById('btn-cp-v3-stamp'),
        btnUndo: document.getElementById('btn-cp-v3-undo'),
        btnRedo: document.getElementById('btn-cp-v3-redo'),
        btnDelShape: document.getElementById('btn-cp-v3-del-shape'),
        btnClear: document.getElementById('btn-cp-v3-clear'),
        btnClose: document.getElementById('btn-cp-v3-close'),
        swatchesWrap: document.getElementById('cp-v3-swatches'),
        colorInput: document.getElementById('inp-cp-v3-color'),
        strokeSelect: document.getElementById('sel-cp-v3-stroke'),
        subbar: document.getElementById('cp-v3-subbar'),
        cropBar: document.getElementById('cp-v3-crop-bar'),
        cropInfo: document.getElementById('lbl-cp-v3-crop-info'),
        btnApplyCrop: document.getElementById('btn-cp-v3-apply-crop'),
        btnResetCrop: document.getElementById('btn-cp-v3-reset-crop'),
        btnCancelCrop: document.getElementById('btn-cp-v3-cancel-crop'),
        inlineTextWrap: document.getElementById('cp-v3-inline-text-wrap'),
        inlineTextInput: document.getElementById('inp-cp-v3-inline-text'),
        btnInlineTextOk: document.getElementById('btn-cp-v3-inline-text-ok'),
        btnInlineTextCancel: document.getElementById('btn-cp-v3-inline-text-cancel'),
        busyOverlay: document.getElementById('cp-v3-busy-overlay'),
        busyMsg: document.getElementById('lbl-cp-v3-busy-msg'),
        busyFill: document.getElementById('cp-v3-busy-fill'),
        btnCancelEncode: document.getElementById('btn-cp-v3-cancel-encode'),
        videoDeck: document.getElementById('cp-v3-video-deck'),
        btnPlay: document.getElementById('btn-cp-v3-vid-play'),
        lblTime: document.getElementById('lbl-cp-v3-vid-time'),
        rngSeek: document.getElementById('rng-cp-v3-seek'),
        rngStart: document.getElementById('rng-cp-v3-start'),
        lblStart: document.getElementById('lbl-cp-v3-start'),
        rngEnd: document.getElementById('rng-cp-v3-end'),
        lblEnd: document.getElementById('lbl-cp-v3-end'),
        selSpeed: document.getElementById('sel-cp-v3-speed'),
        btnAudio: document.getElementById('btn-cp-v3-audio'),
        btnCopyFrame: document.getElementById('btn-cp-v3-copy-frame'),
        btnSaveFrameShot: document.getElementById('btn-cp-v3-save-frame-shot'),
        shapeTiming: document.getElementById('cp-v3-shape-timing'),
        lblShapeTiming: document.getElementById('lbl-cp-v3-shape-timing'),
        btnShapeFull: document.getElementById('btn-cp-v3-shape-full'),
        btnShapeRange: document.getElementById('btn-cp-v3-shape-range'),
        inpShapeIn: document.getElementById('inp-cp-v3-shape-in'),
        inpShapeOut: document.getElementById('inp-cp-v3-shape-out'),
        btnShapeSetIn: document.getElementById('btn-cp-v3-shape-set-in'),
        btnShapeSetOut: document.getElementById('btn-cp-v3-shape-set-out'),
        btnShapePlus3: document.getElementById('btn-cp-v3-shape-plus3'),
        formatBar: document.getElementById('cp-v3-format-bar'),
        selPreset: document.getElementById('sel-cp-v3-preset'),
        lblEst: document.getElementById('lbl-cp-v3-est'),
        gifWarn: document.getElementById('cp-v3-gif-warn'),
        btnTrim20: document.getElementById('btn-cp-v3-trim-20'),
        btnCopyClip: document.getElementById('btn-cp-v3-copy-clip'),
        btnDownload: document.getElementById('btn-cp-v3-download'),
        btnOverwrite: document.getElementById('btn-cp-v3-overwrite'),
        btnSaveCopy: document.getElementById('btn-cp-v3-save-copy'),
        toast: document.getElementById('cp-v3-status-toast')
      };
    }

    _bindEvents() {
      // Backdrop click closes only if not encoding
      this.modalEl.addEventListener('click', (e) => {
        if (e.target === this.modalEl && !this.isEncoding) {
          this.close();
        }
      });

      this.el.btnClose?.addEventListener('click', () => this.close());
      this.el.btnStamp?.addEventListener('click', () => this.stampTimestampHeader());
      this.el.btnUndo?.addEventListener('click', () => this.undo());
      this.el.btnRedo?.addEventListener('click', () => this.redo());
      this.el.btnDelShape?.addEventListener('click', () => this.deleteSelectedShape());
      this.el.btnClear?.addEventListener('click', () => this.clearAllShapes());

      // Tool buttons
      this.modalEl.querySelectorAll('.cp-v3-studio-tools [data-tool]').forEach((btn) => {
        btn.addEventListener('click', () => this.setTool(btn.dataset.tool));
      });

      // Swatches & color picker & stroke
      this.el.swatchesWrap?.addEventListener('click', (e) => {
        const sw = e.target.closest('[data-color]');
        if (sw) this.setColor(sw.dataset.color);
      });
      this.el.colorInput?.addEventListener('input', (e) => this.setColor(e.target.value));
      this.el.strokeSelect?.addEventListener('change', (e) => {
        this.strokeWidth = Math.max(2, parseInt(e.target.value, 10) || 4);
        const sel = this._getSelectedShape();
        if (sel) {
          sel.strokeWidth = this.strokeWidth;
          this._pushHistory();
          this.renderCanvas();
        }
      });

      // Crop bar buttons
      this.el.btnApplyCrop?.addEventListener('click', () => this.applyVideoCrop());
      this.el.btnResetCrop?.addEventListener('click', () => this.resetVideoCrop());
      this.el.btnCancelCrop?.addEventListener('click', () => this.cancelCropSelection());

      // Inline text composer (zero window.prompt)
      this.el.btnInlineTextOk?.addEventListener('click', () => this._commitInlineText());
      this.el.btnInlineTextCancel?.addEventListener('click', () => this._hideInlineText());
      this.el.inlineTextInput?.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
          e.preventDefault();
          this._commitInlineText();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          this._hideInlineText();
        }
      });

      // Cancel active encode
      this.el.btnCancelEncode?.addEventListener('click', () => {
        this.encodeCancelled = true;
        if (this.el.busyMsg) this.el.busyMsg.textContent = 'Cancelling render…';
      });

      // Video deck controls
      this.el.btnPlay?.addEventListener('click', () => this.togglePlay());
      this.el.rngSeek?.addEventListener('input', (e) => {
        const t = clamp(parseFloat(e.target.value) || 0, this.trimStart, this.trimEnd);
        this.videoEl.currentTime = t;
        this._syncTimeReadout();
        this.renderCanvas();
      });
      this.el.rngStart?.addEventListener('input', (e) => this.updateTrim('start', e.target.value));
      this.el.rngEnd?.addEventListener('input', (e) => this.updateTrim('end', e.target.value));
      this.el.selSpeed?.addEventListener('change', (e) => this.setSpeed(e.target.value));
      this.el.btnAudio?.addEventListener('click', () => this.toggleAudio());
      this.el.btnCopyFrame?.addEventListener('click', () => this.copyCurrentFrameToClipboard());
      this.el.btnSaveFrameShot?.addEventListener('click', () => this.saveCurrentFrameToShots());

      // Per-shape time window controls
      this.el.btnShapeFull?.addEventListener('click', () => this._setSelectedShapeTimeMode('full'));
      this.el.btnShapeRange?.addEventListener('click', () => this._setSelectedShapeTimeMode('range'));
      this.el.inpShapeIn?.addEventListener('change', () => this._applySelectedShapeTimingInputs());
      this.el.inpShapeOut?.addEventListener('change', () => this._applySelectedShapeTimingInputs());
      this.el.btnShapeSetIn?.addEventListener('click', () => {
        const s = this._getSelectedShape();
        if (!s) return;
        s.timeMode = 'range';
        const cur = Number((this.videoEl.currentTime || 0).toFixed(1));
        s.tStart = clamp(cur, 0, Math.max(0, this.videoDuration - 0.2));
        if (!Number.isFinite(s.tEnd) || s.tEnd <= s.tStart + 0.1) {
          s.tEnd = Number(Math.min(this.trimEnd, s.tStart + 3).toFixed(1));
        }
        this._pushHistory();
        this._syncShapeTimingBar();
        this.renderCanvas();
      });
      this.el.btnShapeSetOut?.addEventListener('click', () => {
        const s = this._getSelectedShape();
        if (!s) return;
        s.timeMode = 'range';
        const cur = Number((this.videoEl.currentTime || 0).toFixed(1));
        s.tEnd = clamp(cur, Math.min(this.videoDuration, (s.tStart || 0) + 0.2), this.videoDuration);
        this._pushHistory();
        this._syncShapeTimingBar();
        this.renderCanvas();
      });
      this.el.btnShapePlus3?.addEventListener('click', () => {
        const s = this._getSelectedShape();
        if (!s) return;
        s.timeMode = 'range';
        const cur = Number((this.videoEl.currentTime || 0).toFixed(1));
        s.tStart = clamp(cur, 0, Math.max(0, this.videoDuration - 0.2));
        s.tEnd = Number(Math.min(this.videoDuration, s.tStart + 3).toFixed(1));
        this._pushHistory();
        this._syncShapeTimingBar();
        this.renderCanvas();
      });

      // Footer format & actions
      this.el.formatBar?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-format]');
        if (btn) this.selectFormat(btn.dataset.format);
      });
      this.el.selPreset?.addEventListener('change', (e) => {
        this.qualityPreset = e.target.value || 'normal';
        this._updateExportEstimate();
      });
      this.el.btnTrim20?.addEventListener('click', () => {
        const maxSpan = 19.8 * this.videoSpeed;
        this.trimEnd = Number(Math.min(this.videoDuration, this.trimStart + maxSpan).toFixed(1));
        if (this.el.rngEnd) this.el.rngEnd.value = String(this.trimEnd);
        this._syncTrimUI();
        this._updateExportEstimate();
        this._showToast('Trimmed clip end to fit 20s GIF limit');
      });
      this.el.btnCopyClip?.addEventListener('click', () => this.copyPrimaryOutputToClipboard());
      this.el.btnDownload?.addEventListener('click', () => this.downloadEditedMedia());
      this.el.btnOverwrite?.addEventListener('click', () => this.saveEditedMedia({ overwrite: true }));
      this.el.btnSaveCopy?.addEventListener('click', () => this.saveEditedMedia({ overwrite: false }));

      // Canvas pointer interaction
      this._bindCanvasEvents();

      // Modal keyboard shortcuts + focus trap
      document.addEventListener('keydown', (e) => this._handleKeydown(e));

      // Guard closing tab mid-encode
      window.addEventListener('beforeunload', (e) => {
        if (this.isEncoding) {
          e.preventDefault();
          e.returnValue = '';
        }
      });
    }

    _getCanvasPoint(e) {
      const r = this.canvas.getBoundingClientRect();
      const scaleX = r.width > 0 ? this.canvas.width / r.width : 1;
      const scaleY = r.height > 0 ? this.canvas.height / r.height : 1;
      return {
        x: clamp(Math.round((e.clientX - r.left) * scaleX), 0, this.canvas.width),
        y: clamp(Math.round((e.clientY - r.top) * scaleY), 0, this.canvas.height)
      };
    }

    _hitTestShape(pt) {
      const ctx = this.canvas.getContext('2d');
      const curTime = this.videoEl.currentTime || 0;
      for (let i = this.shapes.length - 1; i >= 0; i--) {
        const s = this.shapes[i];
        if (!isShapeVisibleAt(s, curTime)) continue;
        const b = getShapeBounds(s, ctx);
        if (pt.x >= b.x - 6 && pt.x <= b.x + b.w + 6 && pt.y >= b.y - 6 && pt.y <= b.y + b.h + 6) {
          return s;
        }
      }
      return null;
    }

    _bindCanvasEvents() {
      this.canvas.addEventListener('dblclick', (e) => {
        if (!this.isOpen || this.isEncoding) return;
        const pt = this._getCanvasPoint(e);
        const hit = this._hitTestShape(pt);
        if (hit && hit.tool === 'text') {
          this.selectedShapeId = hit.id;
          this._openInlineText(hit.x1, hit.y1, hit.id, hit.text);
        }
      });

      this.canvas.addEventListener('mousedown', (e) => {
        if (!this.isOpen || this.isEncoding || e.button !== 0) return;
        this._hideInlineText();
        const pt = this._getCanvasPoint(e);

        if (this.tool === 'select') {
          const hit = this._hitTestShape(pt);
          this.selectedShapeId = hit ? hit.id : null;
          this._syncShapeTimingBar();
          if (hit) {
            this.isDraggingShape = true;
            this.dragOffset = { lastX: pt.x, lastY: pt.y, moved: false };
          }
          this.renderCanvas();
          return;
        }

        if (this.tool === 'text') {
          this._openInlineText(pt.x, pt.y, null, '');
          return;
        }

        if (this.tool === 'callout') {
          const shape = {
            id: `sh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            tool: 'callout',
            color: this.color,
            strokeWidth: this.strokeWidth,
            x1: pt.x,
            y1: pt.y,
            x2: pt.x,
            y2: pt.y,
            radius: 18,
            number: this.calloutCounter++,
            timeMode: 'full',
            tStart: this.trimStart,
            tEnd: this.trimEnd
          };
          this.shapes.push(shape);
          this.selectedShapeId = shape.id;
          this._pushHistory();
          this._syncShapeTimingBar();
          this.renderCanvas();
          return;
        }

        this.isDrawing = true;
        this.draftShape = {
          id: `sh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          tool: this.tool,
          color: this.color,
          strokeWidth: this.strokeWidth,
          blurStyle: this.blurStyle,
          blurAmount: this.blurAmount,
          x1: pt.x,
          y1: pt.y,
          x2: pt.x,
          y2: pt.y,
          pts: [pt],
          timeMode: 'full',
          tStart: this.trimStart,
          tEnd: this.trimEnd
        };
        this.renderCanvas();
      });

      window.addEventListener('mousemove', (e) => {
        if (!this.isOpen) return;
        if (this.isDraggingShape && this.dragOffset && this.selectedShapeId) {
          const pt = this._getCanvasPoint(e);
          const dx = pt.x - this.dragOffset.lastX;
          const dy = pt.y - this.dragOffset.lastY;
          if (dx !== 0 || dy !== 0) {
            const sel = this._getSelectedShape();
            if (sel) {
              translateShape(sel, dx, dy);
              this.dragOffset.lastX = pt.x;
              this.dragOffset.lastY = pt.y;
              this.dragOffset.moved = true;
              this.renderCanvas();
            }
          }
          return;
        }
        if (!this.isDrawing || !this.draftShape) return;
        const pt = this._getCanvasPoint(e);
        if (this.draftShape.tool === 'crop' && this.cropAspect !== 'free') {
          const ratio = this.cropAspect === '16:9' ? 16 / 9 : this.cropAspect === '9:16' ? 9 / 16 : 1;
          const dx = pt.x - this.draftShape.x1;
          const dy = pt.y - this.draftShape.y1;
          const signX = dx >= 0 ? 1 : -1;
          const signY = dy >= 0 ? 1 : -1;
          let absW = Math.abs(dx);
          let absH = Math.round(absW / ratio);
          if (Math.abs(dy) > absH) {
            absH = Math.abs(dy);
            absW = Math.round(absH * ratio);
          }
          this.draftShape.x2 = clamp(this.draftShape.x1 + signX * absW, 0, this.canvas.width);
          this.draftShape.y2 = clamp(this.draftShape.y1 + signY * absH, 0, this.canvas.height);
        } else {
          this.draftShape.x2 = pt.x;
          this.draftShape.y2 = pt.y;
        }
        if (this.draftShape.tool === 'pen') {
          this.draftShape.pts.push(pt);
        }
        this.renderCanvas();
      });

      window.addEventListener('mouseup', () => {
        if (!this.isOpen) return;
        if (this.isDraggingShape) {
          const moved = Boolean(this.dragOffset?.moved);
          this.isDraggingShape = false;
          this.dragOffset = null;
          if (moved) this._pushHistory();
          return;
        }
        if (!this.isDrawing || !this.draftShape) return;
        this.isDrawing = false;
        const s = this.draftShape;
        this.draftShape = null;

        if (s.tool !== 'pen' && Math.hypot(s.x2 - s.x1, s.y2 - s.y1) < 6) {
          this.renderCanvas();
          return;
        }

        if (s.tool === 'crop') {
          const cx = Math.min(s.x1, s.x2);
          const cy = Math.min(s.y1, s.y2);
          const cw = toEven(Math.abs(s.x2 - s.x1), 32);
          const ch = toEven(Math.abs(s.y2 - s.y1), 32);
          const clampedW = Math.min(cw, toEven(this.canvas.width - cx, 32));
          const clampedH = Math.min(ch, toEven(this.canvas.height - cy, 32));
          if (clampedW >= 32 && clampedH >= 32) {
            this.pendingCrop = { x: cx, y: cy, w: clampedW, h: clampedH };
            this._syncCropBar(true);
          } else {
            this.pendingCrop = null;
            this._syncCropBar(false);
          }
          this.renderCanvas();
          return;
        }

        this.shapes.push(s);
        this.selectedShapeId = s.id;
        this._pushHistory();
        this._syncShapeTimingBar();
        this.renderCanvas();
      });
    }

    _openInlineText(canvasX, canvasY, editingShapeId = null, initialText = '') {
      if (!this.el.inlineTextWrap || !this.el.inlineTextInput) return;
      this.inlineTextContext = { x: canvasX, y: canvasY, editingShapeId };
      const r = this.canvas.getBoundingClientRect();
      const stageRect = this.canvas.parentElement.getBoundingClientRect();
      const px = (canvasX / Math.max(1, this.canvas.width)) * r.width + (r.left - stageRect.left);
      const py = (canvasY / Math.max(1, this.canvas.height)) * r.height + (r.top - stageRect.top);
      const left = clamp(px, 8, Math.max(8, stageRect.width - 230));
      const top = clamp(py - 18, 8, Math.max(8, stageRect.height - 46));
      this.el.inlineTextWrap.style.left = `${Math.round(left)}px`;
      this.el.inlineTextWrap.style.top = `${Math.round(top)}px`;
      this.el.inlineTextInput.value = initialText || '';
      this.el.inlineTextWrap.classList.add('visible');
      requestAnimationFrame(() => {
        this.el.inlineTextInput.focus();
        this.el.inlineTextInput.select();
      });
    }

    _hideInlineText() {
      this.inlineTextContext = null;
      this.el.inlineTextWrap?.classList.remove('visible');
    }

    _commitInlineText() {
      if (!this.inlineTextContext || !this.el.inlineTextInput) return;
      const val = this.el.inlineTextInput.value.trim();
      const { x, y, editingShapeId } = this.inlineTextContext;
      this._hideInlineText();
      if (!val) return;
      if (editingShapeId) {
        const existing = this.shapes.find((s) => s.id === editingShapeId);
        if (existing) {
          existing.text = val;
          this.selectedShapeId = existing.id;
          this._pushHistory();
          this._syncShapeTimingBar();
          this.renderCanvas();
          return;
        }
      }
      const shape = {
        id: `sh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        tool: 'text',
        color: this.color,
        strokeWidth: this.strokeWidth,
        fontSize: Math.max(18, Math.round(this.canvas.height * 0.03)),
        x1: x,
        y1: y,
        x2: x,
        y2: y,
        text: val,
        timeMode: 'full',
        tStart: this.trimStart,
        tEnd: this.trimEnd
      };
      this.shapes.push(shape);
      this.selectedShapeId = shape.id;
      this._pushHistory();
      this._syncShapeTimingBar();
      this.renderCanvas();
    }

    _handleKeydown(e) {
      if (!this.isOpen) return;

      // Tab focus trap inside open modal
      if (e.key === 'Tab') {
        const focusables = Array.from(this.modalEl.querySelectorAll(
          'button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )).filter((el) => el.offsetParent !== null);
        if (focusables.length) {
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
        return;
      }

      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') {
        if (e.key === 'Escape') {
          e.target.blur();
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (this.inlineTextContext) {
          this._hideInlineText();
        } else if (this.pendingCrop) {
          this.cancelCropSelection();
        } else if (!this.isEncoding) {
          this.close();
        }
        return;
      }

      if (this.isEncoding) return;

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        this.undo();
        return;
      }
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') || ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')) {
        e.preventDefault();
        this.redo();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (this.selectedShapeId) {
          e.preventDefault();
          this.deleteSelectedShape();
        }
        return;
      }
      if (e.key === ' ') {
        e.preventDefault();
        this.togglePlay();
        return;
      }

      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const keyMap = {
          v: 'select',
          a: 'arrow',
          r: 'rect',
          c: 'circle',
          h: 'highlight',
          d: 'pen',
          t: 'text',
          n: 'callout',
          x: 'blur',
          b: 'redact',
          k: 'crop'
        };
        const nextTool = keyMap[e.key.toLowerCase()];
        if (nextTool) {
          e.preventDefault();
          this.setTool(nextTool);
        }
      }
    }

    async open({ id, storageKey = null, meta = {}, blob, onRecordingUpdated = null, onClose = null }) {
      this.init();
      if (!this.modalEl || !blob) return false;

      this.lastFocusedEl = document.activeElement;
      this.activeRecording = { id, storageKey, meta: { ...meta }, blob };
      this.onRecordingUpdated = onRecordingUpdated;
      this.onCloseCallback = onClose;

      // Fresh non-destructive session (never re-draws already-baked shapes)
      this.shapes = [];
      this.videoCrop = null;
      this.pendingCrop = null;
      this.selectedShapeId = null;
      this.calloutCounter = 1;
      this.muteAudio = false;
      this.videoSpeed = 1.0;
      this.selectedFormat = (meta?.fileExt === 'mp4' && PenaVideoConverter?.isMp4ExportSupported?.()) ? 'mp4' : 'webm';
      this.qualityPreset = 'normal';
      this.undoStack = [];
      this.redoStack = [];
      this._hideInlineText();
      this._syncCropBar(false);

      const defaultName = (meta?.title && meta.title.trim()) || `Pena_Video_${id || Date.now()}`;
      if (this.el.filename) this.el.filename.value = defaultName;
      if (this.el.badge) this.el.badge.textContent = 'VIDEO STUDIO';
      if (this.el.selSpeed) this.el.selSpeed.value = '1';

      this._syncAudioButton();
      this._renderFormatBar();
      this._syncToolUI();
      this._syncShapeTimingBar();

      await this._loadVideoBlob(blob, meta?.durationMs || 0);
      this._pushHistory();

      this.el.videoDeck?.classList.add('visible');
      this.modalEl.classList.add('open');
      this.isOpen = true;
      this._startPreviewLoop();

      requestAnimationFrame(() => {
        this.el.filename?.focus();
      });
      return true;
    }

    close() {
      if (this.isEncoding) return;
      this.isOpen = false;
      this._hideInlineText();
      this._syncCropBar(false);
      this.modalEl?.classList.remove('open');
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.videoEl) {
        this.videoEl.pause();
        this.videoEl.removeAttribute('src');
        try { this.videoEl.load(); } catch (_) {}
      }
      this._revokeVideoUrl();
      if (this.lastFocusedEl && typeof this.lastFocusedEl.focus === 'function' && document.contains(this.lastFocusedEl)) {
        requestAnimationFrame(() => this.lastFocusedEl.focus());
      }
      if (typeof this.onCloseCallback === 'function') {
        this.onCloseCallback();
      }
    }

    _revokeVideoUrl() {
      if (this.activeVideoUrl) {
        try { URL.revokeObjectURL(this.activeVideoUrl); } catch (_) {}
        this.activeVideoUrl = null;
      }
    }

    async _loadVideoBlob(blob, durationHintMs = 0) {
      this._revokeVideoUrl();
      const url = URL.createObjectURL(blob);
      this.activeVideoUrl = url;
      this.videoEl.muted = this.muteAudio;
      this.videoEl.playsInline = true;
      this.videoEl.preload = 'auto';
      this.videoEl.src = url;

      await new Promise((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          this.videoEl.onloadedmetadata = null;
          this.videoEl.onerror = null;
          resolve();
        };
        this.videoEl.onloadedmetadata = finish;
        this.videoEl.onerror = finish;
        setTimeout(finish, 900);
      });

      // Reliable Chrome WebM Infinity duration resolution
      if (!Number.isFinite(this.videoEl.duration) || this.videoEl.duration <= 0) {
        await new Promise((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            this.videoEl.removeEventListener('seeked', onCheck);
            this.videoEl.removeEventListener('timeupdate', onCheck);
            try { this.videoEl.currentTime = 0; } catch (_) {}
            setTimeout(resolve, 60);
          };
          const onCheck = () => {
            if (Number.isFinite(this.videoEl.duration) && this.videoEl.duration > 0) finish();
          };
          this.videoEl.addEventListener('seeked', onCheck);
          this.videoEl.addEventListener('timeupdate', onCheck);
          setTimeout(finish, 900);
          try { this.videoEl.currentTime = 1e6; } catch (_) { finish(); }
        });
      }

      const resolvedDuration = (Number.isFinite(this.videoEl.duration) && this.videoEl.duration > 0)
        ? this.videoEl.duration
        : Math.max(0.5, (durationHintMs || 4000) / 1000);

      this.videoDuration = Math.max(0.4, Number(resolvedDuration.toFixed(1)));
      this.trimStart = 0;
      this.trimEnd = this.videoDuration;

      this.srcVideoW = toEven(this.videoEl.videoWidth || 1280, 64);
      this.srcVideoH = toEven(this.videoEl.videoHeight || 720, 64);
      this.canvas.width = this.srcVideoW;
      this.canvas.height = this.srcVideoH;

      this._syncTrimUI();
      this._updateExportEstimate();

      try {
        this.videoEl.currentTime = 0;
        this.videoEl.playbackRate = this.videoSpeed;
        await this.videoEl.play();
        if (this.el.btnPlay) this.el.btnPlay.textContent = 'Pause';
      } catch (_) {
        // Fallback to muted playback if browser autoplay policy requires it
        this.videoEl.muted = true;
        this.videoEl.play().catch(() => {});
      }
      this.renderCanvas();
    }

    _startPreviewLoop() {
      if (this.rafId) cancelAnimationFrame(this.rafId);
      const tick = () => {
        if (!this.isOpen) return;
        if (!this.isEncoding) {
          if (this.videoEl.currentTime >= this.trimEnd || this.videoEl.ended) {
            this.videoEl.currentTime = this.trimStart;
            if (!this.videoEl.paused) {
              this.videoEl.play().catch(() => {});
            }
          }
          if (this.videoEl.currentTime < this.trimStart - 0.05) {
            this.videoEl.currentTime = this.trimStart;
          }
          this._syncTimeReadout();
          this.renderCanvas();
        }
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    _syncTimeReadout() {
      const cur = clamp(this.videoEl.currentTime || 0, 0, this.videoDuration);
      const clipLen = Math.max(0.2, (this.trimEnd - this.trimStart) / this.videoSpeed);
      if (this.el.lblTime) {
        this.el.lblTime.textContent = `${formatSec(cur)} / ${formatSec(this.trimEnd)} · ${clipLen.toFixed(1)}s`;
      }
      if (this.el.rngSeek && document.activeElement !== this.el.rngSeek) {
        this.el.rngSeek.min = String(this.trimStart);
        this.el.rngSeek.max = String(this.trimEnd);
        this.el.rngSeek.value = String(cur.toFixed(1));
      }
    }

    _syncTrimUI() {
      if (this.el.rngStart) {
        this.el.rngStart.max = String(this.videoDuration);
        this.el.rngStart.value = String(this.trimStart);
      }
      if (this.el.rngEnd) {
        this.el.rngEnd.max = String(this.videoDuration);
        this.el.rngEnd.value = String(this.trimEnd);
      }
      if (this.el.lblStart) this.el.lblStart.textContent = `${this.trimStart.toFixed(1)}s`;
      if (this.el.lblEnd) this.el.lblEnd.textContent = `${this.trimEnd.toFixed(1)}s`;
      this._syncTimeReadout();
    }

    togglePlay() {
      if (!this.videoEl) return;
      if (this.videoEl.paused) {
        if (this.videoEl.currentTime >= this.trimEnd - 0.05) {
          this.videoEl.currentTime = this.trimStart;
        }
        this.videoEl.play().catch(() => {});
        if (this.el.btnPlay) this.el.btnPlay.textContent = 'Pause';
      } else {
        this.videoEl.pause();
        if (this.el.btnPlay) this.el.btnPlay.textContent = 'Play';
      }
    }

    updateTrim(which, rawVal) {
      const val = Number(parseFloat(rawVal) || 0);
      if (which === 'start') {
        this.trimStart = Number(clamp(val, 0, Math.max(0, this.trimEnd - 0.2)).toFixed(1));
        this.videoEl.currentTime = this.trimStart;
      } else {
        this.trimEnd = Number(clamp(val, Math.min(this.videoDuration, this.trimStart + 0.2), this.videoDuration).toFixed(1));
        if (this.videoEl.currentTime > this.trimEnd) {
          this.videoEl.currentTime = this.trimStart;
        }
      }
      this._syncTrimUI();
      this._updateExportEstimate();
      this.renderCanvas();
    }

    setSpeed(rawVal) {
      this.videoSpeed = clamp(parseFloat(rawVal) || 1.0, 0.25, 4.0);
      this.videoEl.playbackRate = this.videoSpeed;
      this._syncTimeReadout();
      this._updateExportEstimate();
    }

    toggleAudio() {
      this.muteAudio = !this.muteAudio;
      this.videoEl.muted = this.muteAudio;
      this._syncAudioButton();
    }

    _syncAudioButton() {
      if (!this.el.btnAudio) return;
      this.el.btnAudio.classList.toggle('is-active', !this.muteAudio);
      this.el.btnAudio.textContent = this.muteAudio ? 'Muted' : 'Audio On';
      this.el.btnAudio.title = this.muteAudio
        ? 'Audio muted for preview and export (Click to unmute)'
        : 'Keep original audio in preview and WebM/MP4 export (Click to mute)';
    }

    setTool(t) {
      this.tool = t;
      this.pendingCrop = null;
      this._syncCropBar(false);
      this._hideInlineText();
      this._syncToolUI();
      this.renderCanvas();
    }

    _syncToolUI() {
      this.modalEl?.querySelectorAll('.cp-v3-studio-tools [data-tool]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.tool === this.tool);
      });
      this.canvas?.classList.toggle('mode-select', this.tool === 'select');
      this._renderSubbar();
    }

    _renderSubbar() {
      const bar = this.el.subbar;
      if (!bar) return;
      if (this.tool === 'blur') {
        bar.classList.add('visible');
        bar.innerHTML = `
          <div class="cp-v3-row">
            <span class="cp-v3-kicker">Live Video PII Redaction</span>
            <button type="button" class="cp-v3-btn ${this.blurStyle === 'pixelate' ? 'is-active' : ''}" data-sub-blur="pixelate">Pixelate</button>
            <button type="button" class="cp-v3-btn ${this.blurStyle === 'gaussian' ? 'is-active' : ''}" data-sub-blur="gaussian">Blur</button>
            <label class="cp-v3-row" style="gap:6px;">
              <span>Strength</span>
              <input type="range" id="rng-cp-v3-blur-amt" min="4" max="28" step="2" value="${this.blurAmount}" style="width:96px;accent-color:#6366f1;">
              <span class="cp-v3-trim-val" id="lbl-cp-v3-blur-amt">${this.blurAmount}px</span>
            </label>
          </div>
          <span>Dynamically blurs moving video frames underneath during preview and export.</span>
        `;
        bar.querySelectorAll('[data-sub-blur]').forEach((b) => {
          b.addEventListener('click', () => {
            this.blurStyle = b.dataset.subBlur;
            const sel = this._getSelectedShape();
            if (sel && sel.tool === 'blur') {
              sel.blurStyle = this.blurStyle;
              this._pushHistory();
            }
            this._renderSubbar();
            this.renderCanvas();
          });
        });
        const rng = bar.querySelector('#rng-cp-v3-blur-amt');
        const lbl = bar.querySelector('#lbl-cp-v3-blur-amt');
        rng?.addEventListener('input', () => {
          this.blurAmount = parseInt(rng.value, 10) || 12;
          if (lbl) lbl.textContent = `${this.blurAmount}px`;
          const sel = this._getSelectedShape();
          if (sel && sel.tool === 'blur') {
            sel.blurAmount = this.blurAmount;
            this.renderCanvas();
          }
        });
      } else if (this.tool === 'crop' || this.videoCrop) {
        bar.classList.add('visible');
        const cropBadge = this.videoCrop
          ? `Active Crop: ${this.videoCrop.w}×${this.videoCrop.h}px (even-aligned for MP4)`
          : 'Drag on canvas to select video crop region';
        bar.innerHTML = `
          <div class="cp-v3-row">
            <span class="cp-v3-kicker">Video Crop</span>
            ${['free', '16:9', '1:1', '9:16'].map((asp) => `
              <button type="button" class="cp-v3-btn ${this.cropAspect === asp ? 'is-active' : ''}" data-crop-aspect="${asp}">${asp === 'free' ? 'Free' : asp}</button>
            `).join('')}
            ${this.videoCrop ? '<button type="button" class="cp-v3-btn is-danger" data-crop-reset="1">Reset Crop</button>' : ''}
          </div>
          <span>${cropBadge}</span>
        `;
        bar.querySelectorAll('[data-crop-aspect]').forEach((b) => {
          b.addEventListener('click', () => {
            this.cropAspect = b.dataset.cropAspect;
            this._renderSubbar();
          });
        });
        bar.querySelector('[data-crop-reset]')?.addEventListener('click', () => this.resetVideoCrop());
      } else {
        bar.classList.remove('visible');
        bar.innerHTML = '';
      }
    }

    setColor(hex) {
      this.color = hex;
      if (this.el.colorInput) this.el.colorInput.value = hex;
      this.el.swatchesWrap?.querySelectorAll('.cp-v3-swatch').forEach((s) => {
        s.classList.toggle('active', (s.dataset.color || '').toLowerCase() === hex.toLowerCase());
      });
      const sel = this._getSelectedShape();
      if (sel) {
        sel.color = hex;
        this._pushHistory();
        this.renderCanvas();
      }
    }

    _getSelectedShape() {
      if (!this.selectedShapeId) return null;
      return this.shapes.find((s) => s.id === this.selectedShapeId) || null;
    }

    _syncShapeTimingBar() {
      const bar = this.el.shapeTiming;
      const sel = this._getSelectedShape();
      if (this.el.btnDelShape) this.el.btnDelShape.disabled = !sel;
      if (!bar) return;
      if (!sel) {
        bar.classList.remove('visible');
        return;
      }
      bar.classList.add('visible');
      const isRange = sel.timeMode === 'range';
      if (this.el.lblShapeTiming) {
        this.el.lblShapeTiming.textContent = `Selected ${sel.tool.toUpperCase()} timing:`;
      }
      this.el.btnShapeFull?.classList.toggle('is-active', !isRange);
      this.el.btnShapeRange?.classList.toggle('is-active', isRange);
      if (this.el.inpShapeIn) {
        this.el.inpShapeIn.value = String(Number((sel.tStart ?? this.trimStart).toFixed(1)));
        this.el.inpShapeIn.disabled = !isRange;
      }
      if (this.el.inpShapeOut) {
        this.el.inpShapeOut.value = String(Number((sel.tEnd ?? this.trimEnd).toFixed(1)));
        this.el.inpShapeOut.disabled = !isRange;
      }
    }

    _setSelectedShapeTimeMode(mode) {
      const sel = this._getSelectedShape();
      if (!sel) return;
      sel.timeMode = mode === 'range' ? 'range' : 'full';
      if (sel.timeMode === 'range') {
        const cur = Number((this.videoEl.currentTime || this.trimStart).toFixed(1));
        if (!Number.isFinite(sel.tStart) || sel.tStart < 0) sel.tStart = cur;
        if (!Number.isFinite(sel.tEnd) || sel.tEnd <= sel.tStart) {
          sel.tEnd = Number(Math.min(this.trimEnd, sel.tStart + 3).toFixed(1));
        }
      }
      this._pushHistory();
      this._syncShapeTimingBar();
      this.renderCanvas();
    }

    _applySelectedShapeTimingInputs() {
      const sel = this._getSelectedShape();
      if (!sel) return;
      sel.timeMode = 'range';
      const tIn = clamp(parseFloat(this.el.inpShapeIn?.value) || 0, 0, Math.max(0, this.videoDuration - 0.1));
      const tOut = clamp(parseFloat(this.el.inpShapeOut?.value) || this.videoDuration, Math.min(this.videoDuration, tIn + 0.1), this.videoDuration);
      sel.tStart = Number(tIn.toFixed(1));
      sel.tEnd = Number(tOut.toFixed(1));
      this._pushHistory();
      this._syncShapeTimingBar();
      this.renderCanvas();
    }

    _pushHistory() {
      this.undoStack.push(cloneState(this.shapes, this.videoCrop));
      if (this.undoStack.length > 40) this.undoStack.shift();
      this.redoStack = [];
      this._syncHistoryButtons();
    }

    _syncHistoryButtons() {
      if (this.el.btnUndo) this.el.btnUndo.disabled = this.undoStack.length <= 1;
      if (this.el.btnRedo) this.el.btnRedo.disabled = this.redoStack.length === 0;
    }

    _applyHistorySnapshot(snap) {
      this.shapes = JSON.parse(JSON.stringify(snap.shapes || []));
      this.videoCrop = snap.videoCrop ? { ...snap.videoCrop } : null;
      this.canvas.width = this.videoCrop ? this.videoCrop.w : this.srcVideoW;
      this.canvas.height = this.videoCrop ? this.videoCrop.h : this.srcVideoH;
      if (this.selectedShapeId && !this.shapes.some((s) => s.id === this.selectedShapeId)) {
        this.selectedShapeId = null;
      }
      this._renderSubbar();
      this._syncShapeTimingBar();
      this._syncHistoryButtons();
      this._updateExportEstimate();
      this.renderCanvas();
    }

    undo() {
      if (this.undoStack.length <= 1) return;
      const cur = this.undoStack.pop();
      this.redoStack.push(cur);
      this._applyHistorySnapshot(this.undoStack[this.undoStack.length - 1]);
    }

    redo() {
      if (!this.redoStack.length) return;
      const next = this.redoStack.pop();
      this.undoStack.push(next);
      this._applyHistorySnapshot(next);
    }

    deleteSelectedShape() {
      if (!this.selectedShapeId) return;
      this.shapes = this.shapes.filter((s) => s.id !== this.selectedShapeId);
      this.selectedShapeId = null;
      this._pushHistory();
      this._syncShapeTimingBar();
      this.renderCanvas();
    }

    clearAllShapes() {
      if (!this.shapes.length && !this.pendingCrop) return;
      this.shapes = [];
      this.selectedShapeId = null;
      this.pendingCrop = null;
      this.calloutCounter = 1;
      this._syncCropBar(false);
      this._pushHistory();
      this._syncShapeTimingBar();
      this.renderCanvas();
    }

    stampTimestampHeader() {
      let host = 'Pena Capture';
      try {
        if (this.activeRecording?.meta?.url) {
          host = new URL(this.activeRecording.meta.url).hostname.replace(/^www\./, '') || host;
        }
      } catch (_) {}
      const stampStr = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
      const shape = {
        id: `sh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        tool: 'text',
        color: '#a5b4fc',
        strokeWidth: 2,
        fontSize: Math.max(15, Math.round(this.canvas.height * 0.024)),
        x1: 22,
        y1: 38,
        x2: 22,
        y2: 38,
        text: `${host} · ${stampStr}`,
        timeMode: 'full',
        tStart: this.trimStart,
        tEnd: this.trimEnd
      };
      this.shapes.push(shape);
      this.selectedShapeId = shape.id;
      this._pushHistory();
      this._syncShapeTimingBar();
      this.renderCanvas();
    }

    _syncCropBar(visible) {
      if (!this.el.cropBar) return;
      this.el.cropBar.classList.toggle('visible', Boolean(visible));
      if (visible && this.pendingCrop && this.el.cropInfo) {
        this.el.cropInfo.textContent = `Crop: ${this.pendingCrop.w}×${this.pendingCrop.h}px`;
      }
      if (this.el.btnResetCrop) {
        this.el.btnResetCrop.classList.toggle('cp-v3-hidden', !this.videoCrop);
      }
    }

    cancelCropSelection() {
      this.pendingCrop = null;
      this._syncCropBar(false);
      this.renderCanvas();
    }

    applyVideoCrop() {
      if (!this.pendingCrop) return;
      const prev = this.videoCrop || { x: 0, y: 0, w: this.srcVideoW, h: this.srcVideoH };
      const nx = clamp(prev.x + this.pendingCrop.x, 0, Math.max(0, this.srcVideoW - 32));
      const ny = clamp(prev.y + this.pendingCrop.y, 0, Math.max(0, this.srcVideoH - 32));
      const nw = toEven(Math.min(this.pendingCrop.w, this.srcVideoW - nx), 32);
      const nh = toEven(Math.min(this.pendingCrop.h, this.srcVideoH - ny), 32);

      // Translate existing shapes so they stay aligned with the cropped video region
      this.shapes.forEach((s) => translateShape(s, -this.pendingCrop.x, -this.pendingCrop.y));
      this.videoCrop = { x: nx, y: ny, w: nw, h: nh };
      this.pendingCrop = null;
      this.canvas.width = nw;
      this.canvas.height = nh;
      this._syncCropBar(false);
      this._pushHistory();
      this._renderSubbar();
      this._updateExportEstimate();
      this.renderCanvas();
      this._showToast(`Video cropped to ${nw}×${nh}px`);
    }

    resetVideoCrop() {
      if (!this.videoCrop) return;
      const { x, y } = this.videoCrop;
      this.shapes.forEach((s) => translateShape(s, x, y));
      this.videoCrop = null;
      this.pendingCrop = null;
      this.canvas.width = this.srcVideoW;
      this.canvas.height = this.srcVideoH;
      this._syncCropBar(false);
      this._pushHistory();
      this._renderSubbar();
      this._updateExportEstimate();
      this.renderCanvas();
      this._showToast('Video crop reset to full frame');
    }

    _compositeFrame(ctx, targetCanvas, sourceVideo, timeSec, { showEditorOverlays = false } = {}) {
      ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
      const crop = this.videoCrop || { x: 0, y: 0, w: this.srcVideoW, h: this.srcVideoH };
      if (sourceVideo && sourceVideo.readyState >= 2) {
        const vw = sourceVideo.videoWidth || this.srcVideoW;
        const vh = sourceVideo.videoHeight || this.srcVideoH;
        const sx = clamp(crop.x, 0, Math.max(0, vw - 2));
        const sy = clamp(crop.y, 0, Math.max(0, vh - 2));
        const sw = clamp(crop.w, 2, Math.max(2, vw - sx));
        const sh = clamp(crop.h, 2, Math.max(2, vh - sy));
        ctx.drawImage(sourceVideo, sx, sy, sw, sh, 0, 0, targetCanvas.width, targetCanvas.height);
      } else {
        ctx.fillStyle = '#05070c';
        ctx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
      }

      const scaleX = targetCanvas.width / Math.max(1, this.canvas.width);
      const scaleY = targetCanvas.height / Math.max(1, this.canvas.height);
      const list = showEditorOverlays && this.draftShape ? [...this.shapes, this.draftShape] : this.shapes;

      for (const s of list) {
        if (!s || s.tool === 'crop') continue;
        if (s !== this.draftShape && !isShapeVisibleAt(s, timeSec)) continue;
        if (scaleX === 1 && scaleY === 1) {
          drawShapeOnContext(ctx, targetCanvas, s);
        } else {
          // Scale shape into target export canvas space (so pixelate/blur samples target pixels accurately)
          const scaled = {
            ...s,
            x1: (s.x1 || 0) * scaleX,
            y1: (s.y1 || 0) * scaleY,
            x2: (s.x2 || 0) * scaleX,
            y2: (s.y2 || 0) * scaleY,
            strokeWidth: Math.max(2, (s.strokeWidth || 4) * scaleX),
            fontSize: s.fontSize ? Math.max(12, Math.round(s.fontSize * scaleY)) : undefined,
            radius: s.radius ? Math.max(10, Math.round(s.radius * scaleX)) : undefined,
            pts: Array.isArray(s.pts) ? s.pts.map((p) => ({ x: p.x * scaleX, y: p.y * scaleY })) : undefined
          };
          drawShapeOnContext(ctx, targetCanvas, scaled);
        }
      }

      if (showEditorOverlays) {
        // Highlight selected shape outline
        if (this.selectedShapeId && this.tool === 'select') {
          const sel = this._getSelectedShape();
          if (sel && isShapeVisibleAt(sel, timeSec)) {
            const b = getShapeBounds(sel, ctx);
            ctx.save();
            ctx.strokeStyle = '#818cf8';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 4]);
            ctx.strokeRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8);
            ctx.restore();
          }
        }
        // Crop overlay preview
        const c = (this.draftShape && this.draftShape.tool === 'crop')
          ? {
              x: Math.min(this.draftShape.x1, this.draftShape.x2),
              y: Math.min(this.draftShape.y1, this.draftShape.y2),
              w: Math.abs(this.draftShape.x2 - this.draftShape.x1),
              h: Math.abs(this.draftShape.y2 - this.draftShape.y1)
            }
          : this.pendingCrop;
        if (c && c.w > 6 && c.h > 6) {
          ctx.save();
          ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
          ctx.fillRect(0, 0, targetCanvas.width, c.y);
          ctx.fillRect(0, c.y + c.h, targetCanvas.width, targetCanvas.height - (c.y + c.h));
          ctx.fillRect(0, c.y, c.x, c.h);
          ctx.fillRect(c.x + c.w, c.y, targetCanvas.width - (c.x + c.w), c.h);
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.strokeRect(c.x, c.y, c.w, c.h);
          ctx.restore();
        }
      }
    }

    renderCanvas(hideOverlays = false) {
      if (!this.canvas) return;
      const ctx = this.canvas.getContext('2d');
      this._compositeFrame(ctx, this.canvas, this.videoEl, this.videoEl.currentTime || 0, {
        showEditorOverlays: !hideOverlays
      });
    }

    _renderFormatBar() {
      const bar = this.el.formatBar;
      if (!bar) return;
      const mp4Ok = typeof PenaVideoConverter !== 'undefined' && PenaVideoConverter.isMp4ExportSupported();
      const formats = [
        { id: 'webm', label: 'WebM' },
        ...(mp4Ok ? [{ id: 'mp4', label: 'MP4' }] : []),
        { id: 'gif', label: 'GIF' },
        { id: 'jpeg', label: 'Motion Strip (JPG)' }
      ];
      if (!formats.some((f) => f.id === this.selectedFormat)) {
        this.selectedFormat = 'webm';
      }
      bar.innerHTML = `<span class="cp-v3-kicker">Format</span>` + formats.map((f) => `
        <button type="button" class="cp-v3-tool-pill ${f.id === this.selectedFormat ? 'active' : ''}" data-format="${f.id}">${f.label}</button>
      `).join('');
      this._syncFooterControls();
    }

    selectFormat(fmt) {
      this.selectedFormat = fmt;
      this._renderFormatBar();
      this._updateExportEstimate();
    }

    _syncFooterControls() {
      const isVideo = this.selectedFormat === 'webm' || this.selectedFormat === 'mp4';
      const isGif = this.selectedFormat === 'gif';
      const isStrip = this.selectedFormat === 'jpeg';

      if (this.el.selPreset) {
        this.el.selPreset.classList.toggle('cp-v3-hidden', isStrip);
        if (!isStrip && typeof PenaVideoConverter !== 'undefined') {
          const presets = PenaVideoConverter.getPresets(isGif ? 'gif' : 'mp4');
          this.el.selPreset.innerHTML = ['low', 'normal', 'high'].map((k) => (
            `<option value="${k}" ${k === this.qualityPreset ? 'selected' : ''}>${presets[k].label}</option>`
          )).join('');
        }
      }
      if (this.el.btnOverwrite) {
        this.el.btnOverwrite.classList.toggle('cp-v3-hidden', !isVideo);
      }
      if (this.el.btnSaveCopy) {
        if (isStrip) {
          this.el.btnSaveCopy.textContent = 'Save Strip to Shots';
          this.el.btnSaveCopy.title = 'Save 6-frame annotated Motion-JPEG Storyboard directly into Side Panel Shots';
        } else if (isGif) {
          this.el.btnSaveCopy.textContent = 'Download GIF';
          this.el.btnSaveCopy.title = 'Encode and download animated GIF';
        } else {
          this.el.btnSaveCopy.textContent = 'Save as New Copy';
          this.el.btnSaveCopy.title = 'Save trimmed & annotated video as a new recording in Side Panel Videos (preserves original)';
        }
      }
      if (this.el.btnCopyClip) {
        this.el.btnCopyClip.textContent = isStrip ? 'Copy Strip (Ctrl+V)' : 'Copy Frame (Ctrl+V)';
      }
      this._updateExportEstimate();
    }

    _updateExportEstimate() {
      const effSec = Math.max(0.2, (this.trimEnd - this.trimStart) / this.videoSpeed);
      const effMs = Math.round(effSec * 1000);
      const gifMaxMs = (typeof PenaVideoConverter !== 'undefined' && PenaVideoConverter.GIF_MAX_DURATION_MS) || 20000;
      const gifTooLong = this.selectedFormat === 'gif' && effMs > gifMaxMs + 500;

      if (this.el.gifWarn) {
        this.el.gifWarn.classList.toggle('visible', gifTooLong);
      }
      if (this.el.lblEst) {
        if (this.selectedFormat === 'jpeg') {
          this.el.lblEst.textContent = `6 frames · ~350 KB`;
        } else if (typeof PenaVideoConverter !== 'undefined') {
          const est = PenaVideoConverter.estimateSizeBytes(
            this.selectedFormat === 'gif' ? 'gif' : 'mp4',
            this.qualityPreset,
            effMs,
            0,
            this.canvas.width,
            this.canvas.height
          );
          this.el.lblEst.textContent = `${effSec.toFixed(1)}s · Est. ${PenaVideoConverter.formatEstimatedSize(est)}`;
        } else {
          this.el.lblEst.textContent = `${effSec.toFixed(1)}s`;
        }
      }
    }

    _setBusy(active, msg = 'Rendering media…', progress = 0.05) {
      this.isEncoding = Boolean(active);
      if (this.el.busyOverlay) this.el.busyOverlay.classList.toggle('visible', this.isEncoding);
      if (this.el.busyMsg) this.el.busyMsg.textContent = msg;
      if (this.el.busyFill) {
        const clamped = clamp(Number(progress) || 0.04, 0.04, 1);
        this.el.busyFill.style.transform = `scaleX(${clamped})`;
      }
    }

    _showToast(msg, isError = false) {
      if (!this.el.toast) return;
      clearTimeout(this.toastTimer);
      this.el.toast.textContent = msg;
      this.el.toast.classList.toggle('is-error', Boolean(isError));
      this.el.toast.classList.add('visible');
      this.toastTimer = setTimeout(() => {
        this.el.toast?.classList.remove('visible');
      }, isError ? 4000 : 2400);
    }

    async copyCurrentFrameToClipboard() {
      this.renderCanvas(true);
      const blob = await new Promise((r) => this.canvas.toBlob(r, 'image/png'));
      this.renderCanvas(false);
      if (!blob || !navigator.clipboard || !window.ClipboardItem) {
        this._showToast('Clipboard image copy unavailable', true);
        return false;
      }
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        this._showToast('Annotated frame copied to clipboard (Ctrl+V)');
        return true;
      } catch (err) {
        this._showToast(`Copy failed: ${err?.message || 'Permission denied'}`, true);
        return false;
      }
    }

    async copyPrimaryOutputToClipboard() {
      if (this.selectedFormat === 'jpeg') {
        const stripBlob = await this.encodeVideoToMotionJpegStrip();
        if (!stripBlob) return;
        try {
          const img = await new Promise((resolve, reject) => {
            const u = URL.createObjectURL(stripBlob);
            const im = new Image();
            im.onload = () => { URL.revokeObjectURL(u); resolve(im); };
            im.onerror = (e) => { URL.revokeObjectURL(u); reject(e); };
            im.src = u;
          });
          const c = document.createElement('canvas');
          c.width = img.width;
          c.height = img.height;
          c.getContext('2d').drawImage(img, 0, 0);
          const pngBlob = await new Promise((r) => c.toBlob(r, 'image/png'));
          if (pngBlob && navigator.clipboard && window.ClipboardItem) {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
            this._showToast('Motion-JPEG Storyboard copied to clipboard (Ctrl+V)');
          }
        } catch (err) {
          this._showToast(`Copy failed: ${err?.message || 'Clipboard error'}`, true);
        }
        return;
      }
      await this.copyCurrentFrameToClipboard();
    }

    async saveCurrentFrameToShots() {
      this.renderCanvas(true);
      const dataUrl = this.canvas.toDataURL('image/png');
      const w = this.canvas.width;
      const h = this.canvas.height;
      this.renderCanvas(false);

      const baseTitle = this.el.filename?.value.trim() || this.activeRecording?.meta?.title || 'Video Frame';
      const tsLabel = formatSec(this.videoEl.currentTime || 0);
      const saved = await this._saveImageToShotsStorage(dataUrl, {
        title: `${baseTitle} @ ${tsLabel}`,
        captureMode: 'video-frame',
        width: w,
        height: h
      });
      if (saved) {
        this._showToast('Frame saved to Side Panel Shots');
        this._triggerReward('screenshot-saved', saved.id, 'Frame saved to Shots');
      }
      return saved;
    }

    async _saveImageToShotsStorage(dataUrl, { title, captureMode, width, height }) {
      try {
        const img = await new Promise((resolve, reject) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = reject;
          im.src = dataUrl;
        });
        const thumbCanvas = document.createElement('canvas');
        const tw = Math.min(240, Math.max(80, Math.round(img.width * 0.25)));
        const th = Math.max(45, Math.round((img.height / Math.max(1, img.width)) * tw));
        thumbCanvas.width = tw;
        thumbCanvas.height = th;
        thumbCanvas.getContext('2d').drawImage(img, 0, 0, tw, th);
        const thumbnail = thumbCanvas.toDataURL('image/jpeg', 0.65);

        const layerId = this.activeRecording?.meta?.layerId || 'default';
        const url = this.activeRecording?.meta?.url || window.location.href;
        const urlHash = url.substring(0, 50).replace(/[^a-zA-Z0-9]/g, '_');
        const shotId = `screenshot_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        const storageKey = `exl_screenshots_v1_${layerId}_${urlHash}_${shotId}`;

        const record = {
          id: shotId,
          title: title || 'Video Frame',
          dataUrl,
          thumbnail,
          timestamp: Date.now(),
          updatedAt: Date.now(),
          url,
          captureMode: captureMode || 'video-frame',
          width: width || img.width,
          height: height || img.height,
          layerId
        };
        await chrome.storage.local.set({ [storageKey]: record });
        return { ...record, storageKey };
      } catch (err) {
        this._showToast(`Failed to save to Shots: ${err?.message || 'Storage error'}`, true);
        return null;
      }
    }

    async _captureAnnotatedPosterAt(timeSec) {
      const prevTime = this.videoEl.currentTime;
      const wasPaused = this.videoEl.paused;
      this.videoEl.pause();
      if (typeof PenaVideoConverter?.seekVideo === 'function') {
        await PenaVideoConverter.seekVideo(this.videoEl, clamp(timeSec, 0, this.videoDuration));
      }
      this.renderCanvas(true);
      const pw = Math.min(640, this.canvas.width);
      const ph = Math.max(120, Math.round((this.canvas.height / Math.max(1, this.canvas.width)) * pw));
      const pCanvas = document.createElement('canvas');
      pCanvas.width = pw;
      pCanvas.height = ph;
      pCanvas.getContext('2d').drawImage(this.canvas, 0, 0, pw, ph);
      const poster = pCanvas.toDataURL('image/jpeg', 0.76);
      this.renderCanvas(false);
      try {
        this.videoEl.currentTime = prevTime;
        if (!wasPaused) this.videoEl.play().catch(() => {});
      } catch (_) {}
      return poster;
    }

    async encodeVideoStreamBlob(fmt, { keepBusyOnExit = false } = {}) {
      if (!this.activeRecording?.blob) throw new Error('No source video available');
      this.encodeCancelled = false;
      this.lastError = null;
      const wasPaused = this.videoEl.paused;
      this.videoEl.pause();

      const preset = PenaVideoConverter?.MP4_PRESETS?.[this.qualityPreset] || {
        maxHeight: 720,
        videoBitsPerSecond: 2200000,
        audioBitsPerSecond: 128000
      };
      const scaled = PenaVideoConverter?.computeScaledSize
        ? PenaVideoConverter.computeScaledSize(this.canvas.width, this.canvas.height, preset.maxHeight)
        : { width: toEven(this.canvas.width, 64), height: toEven(this.canvas.height, 64) };

      this._setBusy(true, `Encoding ${fmt.toUpperCase()} (${this.videoSpeed}x)… 0%`, 0.04);

      const exportUrl = URL.createObjectURL(this.activeRecording.blob);
      const exportVideo = document.createElement('video');
      exportVideo.playsInline = true;
      exportVideo.preload = 'auto';
      exportVideo.src = exportUrl;
      let audioCtx = null;
      let canvasStream = null;
      let combinedStream = null;

      try {
        await new Promise((resolve, reject) => {
          exportVideo.onloadedmetadata = () => resolve();
          exportVideo.onerror = () => reject(new Error('Unable to decode video for export'));
          setTimeout(resolve, 1000);
        });

        const exportCanvas = document.createElement('canvas');
        exportCanvas.width = toEven(scaled.width, 32);
        exportCanvas.height = toEven(scaled.height, 32);
        const eCtx = exportCanvas.getContext('2d');

        canvasStream = exportCanvas.captureStream(30);
        const canvasVideoTrack = canvasStream.getVideoTracks()[0] || null;
        const tracks = [...canvasStream.getVideoTracks()];

        // Detect whether source recording actually carries an audio stream before muxing audio
        const metaMime = String(this.activeRecording?.meta?.mimeType || this.activeRecording?.blob?.type || '').toLowerCase();
        const metaHasAudioCodec = metaMime.includes('opus') || metaMime.includes('mp4a') || metaMime.includes('vorbis') || metaMime.includes('aac');
        let elementHasAudio = Boolean(exportVideo.mozHasAudio || (exportVideo.audioTracks && exportVideo.audioTracks.length > 0));
        if (!elementHasAudio && typeof exportVideo.captureStream === 'function') {
          try {
            const probeStream = exportVideo.captureStream();
            elementHasAudio = probeStream.getAudioTracks().length > 0;
            probeStream.getTracks().forEach((tr) => { try { tr.stop(); } catch (_) {} });
          } catch (_) {}
        }
        const shouldAttachAudio = !this.muteAudio && (metaHasAudioCodec || elementHasAudio);

        if (shouldAttachAudio) {
          try {
            exportVideo.muted = false;
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) {
              audioCtx = new AudioCtx();
              if (audioCtx.state === 'suspended') {
                await audioCtx.resume().catch(() => {});
              }
              if (audioCtx.state === 'running') {
                const srcNode = audioCtx.createMediaElementSource(exportVideo);
                const gainNode = audioCtx.createGain();
                gainNode.gain.value = 1;
                const destNode = audioCtx.createMediaStreamDestination();
                srcNode.connect(gainNode);
                gainNode.connect(destNode);
                const aTracks = destNode.stream.getAudioTracks();
                if (aTracks.length) tracks.push(...aTracks);
              } else {
                exportVideo.muted = true;
              }
            }
          } catch (_) {
            exportVideo.muted = true;
          }
        } else {
          exportVideo.muted = true;
        }

        combinedStream = new MediaStream(tracks);
        const hasAudio = combinedStream.getAudioTracks().length > 0;
        let chosenMime = fmt === 'mp4'
          ? (PenaVideoConverter?.pickSupportedMp4Mime?.() || '')
          : (PenaVideoConverter?.pickSupportedWebmMime?.(hasAudio) || 'video/webm');
        if (fmt === 'mp4' && !chosenMime) {
          throw new Error('MP4 MediaRecorder encoding is unsupported in this browser build');
        }
        if (fmt === 'mp4' && !hasAudio && chosenMime.includes('mp4a')) {
          chosenMime = MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.42E01E')
            ? 'video/mp4;codecs=avc1.42E01E'
            : 'video/mp4';
        }

        let recorder;
        try {
          recorder = new MediaRecorder(combinedStream, {
            mimeType: chosenMime,
            videoBitsPerSecond: preset.videoBitsPerSecond,
            ...(hasAudio ? { audioBitsPerSecond: preset.audioBitsPerSecond } : {})
          });
        } catch (_) {
          const fallbackMime = fmt === 'mp4' ? 'video/mp4' : 'video/webm';
          recorder = MediaRecorder.isTypeSupported(fallbackMime)
            ? new MediaRecorder(combinedStream, { mimeType: fallbackMime })
            : new MediaRecorder(combinedStream);
        }

        const chunks = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };

        const donePromise = new Promise((resolve, reject) => {
          recorder.onerror = (ev) => reject(ev.error || new Error(`${fmt.toUpperCase()} encoding failed`));
          recorder.onstop = () => {
            if (this.encodeCancelled) {
              reject(new Error('Encoding cancelled'));
              return;
            }
            const outBlob = new Blob(chunks, { type: fmt === 'mp4' ? 'video/mp4' : 'video/webm' });
            if (outBlob.size === 0) {
              reject(new Error('Encoder produced an empty video file'));
            } else {
              resolve(outBlob);
            }
          };
        });

        exportVideo.playbackRate = this.videoSpeed;
        if (typeof PenaVideoConverter?.seekVideo === 'function') {
          await PenaVideoConverter.seekVideo(exportVideo, this.trimStart);
        } else {
          exportVideo.currentTime = this.trimStart;
        }

        // Draw initial frame before starting MediaRecorder
        this._compositeFrame(eCtx, exportCanvas, exportVideo, this.trimStart, { showEditorOverlays: false });

        const spanSec = Math.max(0.2, this.trimEnd - this.trimStart);
        let stopped = false;
        let vfcHandle = null;

        const paintFrame = () => {
          if (stopped) return;
          const t = exportVideo.currentTime || this.trimStart;
          this._compositeFrame(eCtx, exportCanvas, exportVideo, t, { showEditorOverlays: false });
          if (canvasVideoTrack && typeof canvasVideoTrack.requestFrame === 'function') {
            try { canvasVideoTrack.requestFrame(); } catch (_) {}
          }
          const ratio = clamp((t - this.trimStart) / spanSec, 0.04, 0.96);
          this._setBusy(true, `Encoding ${fmt.toUpperCase()} (${this.videoSpeed}x)… ${Math.round(ratio * 100)}%`, ratio);
        };

        const scheduleVfc = () => {
          if (stopped || typeof exportVideo.requestVideoFrameCallback !== 'function') return;
          vfcHandle = exportVideo.requestVideoFrameCallback(() => {
            paintFrame();
            scheduleVfc();
          });
        };

        recorder.start(150);
        paintFrame();
        scheduleVfc();
        try {
          await exportVideo.play();
        } catch (_) {
          exportVideo.muted = true;
          await exportVideo.play().catch(() => {});
        }

        const wallDurationMs = Math.ceil((spanSec / this.videoSpeed) * 1000);
        const startedAt = Date.now();
        await new Promise((resolve) => {
          const finish = () => {
            clearInterval(pumpTimer);
            clearTimeout(watchdog);
            exportVideo.onended = null;
            resolve();
          };
          const canFinish = (elapsed) => elapsed >= 220 && (chunks.length > 0 || elapsed >= 1000);
          const pumpTimer = setInterval(() => {
            paintFrame();
            const elapsed = Date.now() - startedAt;
            if (this.encodeCancelled) {
              finish();
              return;
            }
            if (canFinish(elapsed) && (exportVideo.ended || exportVideo.currentTime >= this.trimEnd - 0.02)) {
              finish();
            }
          }, 33);
          const watchdog = setTimeout(finish, wallDurationMs + 4500);
          exportVideo.onended = () => {
            if (canFinish(Date.now() - startedAt)) finish();
          };
        });

        stopped = true;
        if (vfcHandle && typeof exportVideo.cancelVideoFrameCallback === 'function') {
          try { exportVideo.cancelVideoFrameCallback(vfcHandle); } catch (_) {}
        }
        try { exportVideo.pause(); } catch (_) {}
        this._compositeFrame(eCtx, exportCanvas, exportVideo, Math.min(this.trimEnd, exportVideo.currentTime || this.trimEnd), { showEditorOverlays: false });
        if (canvasVideoTrack && typeof canvasVideoTrack.requestFrame === 'function') {
          try { canvasVideoTrack.requestFrame(); } catch (_) {}
        }
        if (recorder.state !== 'inactive') {
          try { recorder.requestData(); } catch (_) {}
          recorder.stop();
        }

        const outBlob = await donePromise;
        this._setBusy(true, 'Finalizing… 98%', 0.98);
        return outBlob;
      } finally {
        try { exportVideo.pause(); } catch (_) {}
        try { combinedStream?.getTracks().forEach((tr) => tr.stop()); } catch (_) {}
        try { canvasStream?.getTracks().forEach((tr) => tr.stop()); } catch (_) {}
        try { if (audioCtx) audioCtx.close(); } catch (_) {}
        URL.revokeObjectURL(exportUrl);
        if (!keepBusyOnExit) {
          this._setBusy(false);
          if (!wasPaused && this.isOpen) {
            this.videoEl.play().catch(() => {});
          }
        }
      }
    }

    async encodeVideoToGifBlob() {
      if (typeof PenaGifEncoder === 'undefined' || !PenaGifEncoder.GifWriter) {
        throw new Error('GIF encoder is unavailable');
      }
      const effSec = Math.max(0.2, (this.trimEnd - this.trimStart) / this.videoSpeed);
      const gifMaxMs = (typeof PenaVideoConverter !== 'undefined' && PenaVideoConverter.GIF_MAX_DURATION_MS) || 20000;
      if (effSec * 1000 > gifMaxMs + 500) {
        throw new Error(`GIF export is limited to ${Math.round(gifMaxMs / 1000)}s (current trimmed clip is ${effSec.toFixed(1)}s). Click "Trim to 20s" or increase speed.`);
      }

      this.encodeCancelled = false;
      const wasPaused = this.videoEl.paused;
      this.videoEl.pause();
      const preset = PenaVideoConverter?.GIF_PRESETS?.[this.qualityPreset] || { maxHeight: 480, fps: 10 };
      const scaled = PenaVideoConverter?.computeScaledSize
        ? PenaVideoConverter.computeScaledSize(this.canvas.width, this.canvas.height, preset.maxHeight)
        : { width: 480, height: 270 };

      this._setBusy(true, 'Encoding Animated GIF… 0%', 0.04);

      const exportUrl = URL.createObjectURL(this.activeRecording.blob);
      const exportVideo = document.createElement('video');
      exportVideo.muted = true;
      exportVideo.playsInline = true;
      exportVideo.preload = 'auto';
      exportVideo.src = exportUrl;

      try {
        await new Promise((resolve, reject) => {
          exportVideo.onloadedmetadata = () => resolve();
          exportVideo.onerror = () => reject(new Error('Unable to decode video for GIF'));
          setTimeout(resolve, 900);
        });

        const work = document.createElement('canvas');
        work.width = scaled.width;
        work.height = scaled.height;
        const wCtx = work.getContext('2d', { willReadFrequently: true });
        const writer = new PenaGifEncoder.GifWriter(scaled.width, scaled.height);

        const frameDelayMs = Math.round(1000 / preset.fps);
        const totalFrames = Math.max(1, Math.min(Math.ceil(effSec * preset.fps), 240));
        const sourceStep = (1 / preset.fps) * this.videoSpeed;

        for (let i = 0; i < totalFrames; i++) {
          if (this.encodeCancelled) throw new Error('GIF encoding cancelled');
          const t = Math.min(this.trimEnd - 0.01, this.trimStart + i * sourceStep);
          if (typeof PenaVideoConverter?.seekVideo === 'function') {
            await PenaVideoConverter.seekVideo(exportVideo, Math.max(0, t));
          } else {
            exportVideo.currentTime = Math.max(0, t);
          }
          this._compositeFrame(wCtx, work, exportVideo, t, { showEditorOverlays: false });
          const imgData = wCtx.getImageData(0, 0, scaled.width, scaled.height);
          writer.addFrame(imgData.data, frameDelayMs);
          const ratio = (i + 1) / totalFrames;
          this._setBusy(true, `Encoding Animated GIF… ${Math.round(ratio * 100)}%`, ratio);
          if (i % 3 === 2) {
            await new Promise((r) => setTimeout(r, 0));
          }
        }

        return writer.finish();
      } finally {
        try { exportVideo.pause(); } catch (_) {}
        URL.revokeObjectURL(exportUrl);
        this._setBusy(false);
        if (!wasPaused && this.isOpen) this.videoEl.play().catch(() => {});
      }
    }

    async encodeVideoToMotionJpegStrip() {
      this.encodeCancelled = false;
      const wasPaused = this.videoEl.paused;
      this.videoEl.pause();
      this._setBusy(true, 'Building 6-Frame Motion Storyboard… 0%', 0.06);

      const exportUrl = URL.createObjectURL(this.activeRecording.blob);
      const exportVideo = document.createElement('video');
      exportVideo.muted = true;
      exportVideo.playsInline = true;
      exportVideo.preload = 'auto';
      exportVideo.src = exportUrl;

      try {
        await new Promise((resolve) => {
          exportVideo.onloadedmetadata = () => resolve();
          exportVideo.onerror = () => resolve();
          setTimeout(resolve, 900);
        });

        const cols = 3;
        const rows = 2;
        const count = 6;
        const tileW = 400;
        const tileH = Math.max(160, Math.round((this.canvas.height / Math.max(1, this.canvas.width)) * tileW));
        const pad = 12;
        const headerH = 52;

        const sheet = document.createElement('canvas');
        sheet.width = cols * tileW + (cols + 1) * pad;
        sheet.height = headerH + rows * tileH + (rows + 1) * pad;
        const sCtx = sheet.getContext('2d');

        sCtx.fillStyle = '#0b0f19';
        sCtx.fillRect(0, 0, sheet.width, sheet.height);

        const title = this.el.filename?.value.trim() || 'Pena Video Storyboard';
        sCtx.fillStyle = '#c7d2fe';
        sCtx.font = '700 16px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        sCtx.fillText(title.slice(0, 56), pad, 26);

        sCtx.fillStyle = '#94a3b8';
        sCtx.font = '600 12px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        sCtx.fillText(`Motion-JPEG Strip · Trim ${this.trimStart.toFixed(1)}s – ${this.trimEnd.toFixed(1)}s (${this.videoSpeed}x)`, pad, 44);

        const tileCanvas = document.createElement('canvas');
        tileCanvas.width = tileW;
        tileCanvas.height = tileH;
        const tCtx = tileCanvas.getContext('2d');

        const span = Math.max(0.2, this.trimEnd - this.trimStart);
        for (let i = 0; i < count; i++) {
          if (this.encodeCancelled) throw new Error('Storyboard cancelled');
          const t = this.trimStart + span * (i / (count - 1));
          if (typeof PenaVideoConverter?.seekVideo === 'function') {
            await PenaVideoConverter.seekVideo(exportVideo, t);
          } else {
            exportVideo.currentTime = t;
          }
          this._compositeFrame(tCtx, tileCanvas, exportVideo, t, { showEditorOverlays: false });

          const dx = pad + (i % cols) * (tileW + pad);
          const dy = headerH + pad + Math.floor(i / cols) * (tileH + pad);
          sCtx.fillStyle = '#131724';
          sCtx.fillRect(dx - 1, dy - 1, tileW + 2, tileH + 2);
          sCtx.drawImage(tileCanvas, 0, 0, tileW, tileH, dx, dy, tileW, tileH);

          // Timestamp pill
          const ts = formatSec(t);
          sCtx.fillStyle = 'rgba(11, 15, 25, 0.86)';
          sCtx.fillRect(dx + 8, dy + tileH - 26, 62, 20);
          sCtx.strokeStyle = 'rgba(129, 140, 248, 0.55)';
          sCtx.lineWidth = 1;
          sCtx.strokeRect(dx + 8, dy + tileH - 26, 62, 20);
          sCtx.fillStyle = '#e0e7ff';
          sCtx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
          sCtx.fillText(ts, dx + 14, dy + tileH - 12);

          this._setBusy(true, `Building 6-Frame Motion Storyboard… ${Math.round(((i + 1) / count) * 100)}%`, (i + 1) / count);
        }

        return await new Promise((resolve) => sheet.toBlob(resolve, 'image/jpeg', 0.92));
      } finally {
        try { exportVideo.pause(); } catch (_) {}
        URL.revokeObjectURL(exportUrl);
        this._setBusy(false);
        if (!wasPaused && this.isOpen) this.videoEl.play().catch(() => {});
      }
    }

    async buildExportBlob() {
      if (this.selectedFormat === 'gif') return this.encodeVideoToGifBlob();
      if (this.selectedFormat === 'jpeg') return this.encodeVideoToMotionJpegStrip();
      return this.encodeVideoStreamBlob(this.selectedFormat);
    }

    async downloadEditedMedia() {
      if (this.isEncoding) return;
      try {
        const blob = await this.buildExportBlob();
        if (!blob) return;
        const base = sanitizeFilename(this.el.filename?.value, this.activeRecording?.id || 'pena_video');
        const ext = this.selectedFormat === 'jpeg' ? 'jpg' : this.selectedFormat;
        const suffix = this.selectedFormat === 'jpeg' ? '_storyboard' : '';
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${base}${suffix}.${ext}`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        this._showToast(`Downloaded ${base}${suffix}.${ext}`);
      } catch (err) {
        if (!/cancel/i.test(err?.message || '')) {
          this._showToast(err?.message || 'Export failed', true);
        } else {
          this._showToast('Render cancelled');
        }
      }
    }

    async saveEditedMedia({ overwrite = false } = {}) {
      if (this.isEncoding || !this.activeRecording) return;

      // GIF -> download cleanly
      if (this.selectedFormat === 'gif') {
        await this.downloadEditedMedia();
        return;
      }

      // Motion-JPEG Storyboard -> save directly into Side Panel Shots
      if (this.selectedFormat === 'jpeg') {
        try {
          const blob = await this.encodeVideoToMotionJpegStrip();
          if (!blob) return;
          const dataUrl = await new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onloadend = () => resolve(r.result);
            r.onerror = reject;
            r.readAsDataURL(blob);
          });
          const img = await new Promise((resolve) => {
            const im = new Image();
            im.onload = () => resolve(im);
            im.onerror = () => resolve({ width: 1248, height: 600 });
            im.src = dataUrl;
          });
          const baseTitle = this.el.filename?.value.trim() || this.activeRecording.meta?.title || 'Video';
          const saved = await this._saveImageToShotsStorage(dataUrl, {
            title: `${baseTitle} (Storyboard)`,
            captureMode: 'video-storyboard',
            width: img.width,
            height: img.height
          });
          if (saved) {
            this._showToast('Motion-JPEG Storyboard saved to Side Panel Shots');
            this._triggerReward('screenshot-saved', saved.id, 'Storyboard saved to Shots');
          }
        } catch (err) {
          if (!/cancel/i.test(err?.message || '')) {
            this._showToast(err?.message || 'Storyboard save failed', true);
          }
        }
        return;
      }

      // WebM / MP4 video save to LocalDb + chrome.storage.local
      this.lastError = null;
      const wasPausedBeforeSave = this.videoEl.paused;
      try {
        const outBlob = await this.encodeVideoStreamBlob(this.selectedFormat, { keepBusyOnExit: true });
        if (!outBlob) return;
        this._setBusy(true, 'Saving recording locally…', 0.99);
        const poster = await this._captureAnnotatedPosterAt(this.trimStart);
        const newDurationMs = Math.max(200, Math.round(((this.trimEnd - this.trimStart) / this.videoSpeed) * 1000));
        const ext = this.selectedFormat === 'mp4' ? 'mp4' : 'webm';
        const mimeType = ext === 'mp4' ? 'video/mp4' : 'video/webm';
        const origMeta = this.activeRecording.meta || {};
        const layerId = origMeta.layerId || 'default';
        const pageUrl = origMeta.url || window.location.href;
        const urlHash = pageUrl.substring(0, 50).replace(/[^a-zA-Z0-9]/g, '_');
        const enteredTitle = this.el.filename?.value.trim() || origMeta.title || 'Edited Video';

        if (overwrite && this.activeRecording.id) {
          const recId = this.activeRecording.id;
          const storageKey = this.activeRecording.storageKey || `exl_recordings_v1_${layerId}_${urlHash}_${recId}`;
          const updatedMeta = {
            ...origMeta,
            id: recId,
            title: enteredTitle,
            poster,
            durationMs: newDurationMs,
            sizeBytes: outBlob.size,
            mimeType,
            fileExt: ext,
            layerId,
            url: pageUrl,
            hasIdbBlob: true,
            updatedAt: Date.now()
          };
          delete updatedMeta.dataUrl;

          if (typeof LocalDb !== 'undefined' && typeof LocalDb.saveRecordingBlob === 'function') {
            await LocalDb.saveRecordingBlob({
              id: recId,
              blob: outBlob,
              poster,
              timestamp: origMeta.timestamp || Date.now(),
              url: pageUrl,
              durationMs: newDurationMs,
              sizeBytes: outBlob.size,
              mimeType,
              fileExt: ext,
              layerId
            });
          }
          await chrome.storage.local.set({ [storageKey]: updatedMeta });

          // Reset session cleanly on the newly baked blob (prevents double-burn!)
          this.activeRecording = { id: recId, storageKey, meta: updatedMeta, blob: outBlob };
          this.shapes = [];
          this.videoCrop = null;
          this.pendingCrop = null;
          this.selectedShapeId = null;
          this.videoSpeed = 1.0;
          if (this.el.selSpeed) this.el.selSpeed.value = '1';
          this.undoStack = [];
          this.redoStack = [];
          await this._loadVideoBlob(outBlob, newDurationMs);
          this._pushHistory();
          this._renderSubbar();
          this._syncShapeTimingBar();

          if (typeof this.onRecordingUpdated === 'function') {
            this.onRecordingUpdated(updatedMeta, outBlob);
          }
          this._showToast('Recording updated in Side Panel Videos');
          this._triggerReward('recording-saved', recId, 'Recording updated');
        } else {
          const copyId = `recording_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
          const copyKey = `exl_recordings_v1_${layerId}_${urlHash}_${copyId}`;
          const copyTitle = enteredTitle === (origMeta.title || '') ? `${enteredTitle} (Edited)` : enteredTitle;
          const copyMeta = {
            id: copyId,
            title: copyTitle,
            poster,
            timestamp: Date.now(),
            updatedAt: Date.now(),
            url: pageUrl,
            durationMs: newDurationMs,
            sizeBytes: outBlob.size,
            mimeType,
            fileExt: ext,
            layerId,
            hasIdbBlob: true,
            editedFromId: this.activeRecording.id || null
          };

          if (typeof LocalDb !== 'undefined' && typeof LocalDb.saveRecordingBlob === 'function') {
            await LocalDb.saveRecordingBlob({
              id: copyId,
              blob: outBlob,
              poster,
              timestamp: copyMeta.timestamp,
              url: pageUrl,
              durationMs: newDurationMs,
              sizeBytes: outBlob.size,
              mimeType,
              fileExt: ext,
              layerId
            });
          }
          await chrome.storage.local.set({ [copyKey]: copyMeta });
          this._showToast('Saved edited copy to Side Panel Videos');
          this._triggerReward('recording-saved', copyId, 'Saved video copy');
        }
      } catch (err) {
        this.lastError = err?.message || String(err);
        if (!/cancel/i.test(err?.message || '')) {
          this._showToast(err?.message || 'Failed to save edited video', true);
        } else {
          this._showToast('Render cancelled');
        }
      } finally {
        this._setBusy(false);
        if (!wasPausedBeforeSave && this.isOpen) {
          this.videoEl.play().catch(() => {});
        }
      }
    }

    _triggerReward(type, entityId, title) {
      try {
        if (typeof PenaV2 !== 'undefined' && typeof PenaV2.reward === 'function') {
          PenaV2.reward({ type, entityId: entityId || String(Date.now()), title });
        }
      } catch (_) {}
    }
  }

  root.PenaVideoStudio = new VideoStudioController();
  root.PenaVideoStudio.STUDIO_SWATCHES = STUDIO_SWATCHES;
})(typeof window !== 'undefined' ? window : self);
