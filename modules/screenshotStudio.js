/**
 * Pena Screenshot Editing Studio (Dedicated Extension Page — v1.2.0)
 * Runs exclusively in screenshot-studio.html so Fabric.js (305 KB) never loads on host webpages.
 */
const ScreenshotStudio = (function() {
  'use strict';

  let activeDraftId = null;
  let activeDraftStorage = null;
  let annotationModal = null;
  let fabricCanvas = null;
  let capturedImage = null;
  let activeColor = '#ef4444';
  let activeStrokeWidth = 3;
  let activeTool = 'select';
  let calloutCounter = 1;
  let undoStack = [];
  let redoStack = [];
  let isRestoringHistory = false;
  let toolButtons = {};
  let swatchButtons = [];
  let colorInputEl = null;
  let widthSelectEl = null;
  let undoBtnEl = null;
  let redoBtnEl = null;
  let studioShortcutsEl = null;

  // Highlight tool state
  let highlightMode = 'handsfree'; // 'handsfree' | 'ruler' | 'rect'
  let rulerAngle = 0; // degrees
  let rulerWidth = 240; // canvas px
  let rulerHeight = 24; // canvas px
  let handsfreeHeight = 20; // canvas px
  let rectHighlightRadius = 6; // canvas px
  let highlightOpacity = 0.38;

  // Redact tool state (matches Highlight versatility: Style x Mode)
  let redactStyle = 'pixelate'; // 'pixelate' | 'blur' | 'solid'
  let redactMode = 'rect'; // 'rect' | 'ruler' | 'handsfree'
  let redactBlockSize = 12; // px (pixelate)
  let redactBlurRadius = 10; // px (blur)
  let redactSolidUseActiveColor = false;
  let redactAngle = 0; // degrees
  let redactWidth = 240; // canvas px
  let redactHeight = 24; // canvas px
  let redactHandsfreeHeight = 24; // canvas px
  let redactRectRadius = 4; // canvas px

  // Shape / Text / Callout contextual state
  let shapeFill = false;
  let shapeDashed = false;
  let boxCornerRadius = 6;
  let textFontSize = 20;
  let textBold = true;
  let textPillBg = false;
  let calloutRadius = 16;

  // Subbar & guide refs
  let lastRulerClientPos = null;
  let highlightSubBar = null;
  let highlightModeBtns = {};
  let highlightControlsWrap = null;
  let highlightHintEl = null;
  let rulerAngleLabel = null;
  let redactSubBar = null;
  let redactStyleBtns = {};
  let redactModeBtns = {};
  let redactControlsWrap = null;
  let redactHintEl = null;
  let redactReadoutEl = null;
  let toolSubBar = null;
  let rulerGuideEl = null;
  let canvasContainerEl = null;
  let dragState = null;
  let studioKeydownHandler = null;
  let lastFullPageMeta = null;

  const STUDIO_SWATCHES = [
    { hex: '#ef4444', name: 'Red' },
    { hex: '#f59e0b', name: 'Amber' },
    { hex: '#10b981', name: 'Emerald' },
    { hex: '#38bdf8', name: 'Sky' },
    { hex: '#6366f1', name: 'Indigo' },
    { hex: '#0f172a', name: 'Slate' }
  ];

  // Constants
  const JPEG_QUALITY = 0.92;
  const MAX_IMAGE_WIDTH = 2400;


  function dataUrlToImage(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = dataUrl;
    });
  }

  function waitForFrame() {
    // Two animation frames guarantee a committed paint after a scroll/style change; the
    // extra delay lets lazy images/compositor layers settle before captureVisibleTab.
    return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 100))));
  }

  /**
   * Process and resize image if needed
   * @param {HTMLCanvasElement} canvas - Original canvas
   * @returns {HTMLCanvasElement} Processed canvas
   */
  function processImage(canvas) {
    const width = canvas.width;
    const height = canvas.height;

    // Resize if too large
    if (width > MAX_IMAGE_WIDTH) {
      const ratio = MAX_IMAGE_WIDTH / width;
      const newWidth = MAX_IMAGE_WIDTH;
      const newHeight = height * ratio;

      const resizedCanvas = document.createElement('canvas');
      resizedCanvas.width = newWidth;
      resizedCanvas.height = newHeight;

      const ctx = resizedCanvas.getContext('2d');
      ctx.drawImage(canvas, 0, 0, newWidth, newHeight);

      return resizedCanvas;
    }

    return canvas;
  }

  /**
   * Open annotation UI modal (Dark-Glass Pena Screenshot Editing Studio)
   */
  function openAnnotationUI() {
    if (!capturedImage) return;

    // Dismiss any open Top-Layer highlighter popover so it cannot sit above the annotation modal
    try {
      window.getSelection?.()?.removeAllRanges?.();
      const overlayHost = document.getElementById('pena-highlighter-overlay-host');
      overlayHost?.shadowRoot?.querySelectorAll('[popover]').forEach((el) => {
        try { if (typeof el.hidePopover === 'function') el.hidePopover(); } catch (_) {}
      });
    } catch (_) {}

    annotationModal = document.createElement('div');
    annotationModal.id = 'exl-annotation-modal';

    // 1. Primary Dark-Glass Toolbar
    const toolbar = createAnnotationToolbar();
    annotationModal.appendChild(toolbar);

    // 2. Clear Contextual Shortcuts Strip (kept always informative & Test 17D compatible)
    studioShortcutsEl = document.createElement('div');
    studioShortcutsEl.id = 'exl-studio-shortcuts';
    studioShortcutsEl.innerHTML = [
      '<strong style="color:#f8fafc;">Wheel &amp; Studio Shortcuts:</strong>',
      '<span><strong style="color:#fde68a;">Ruler</strong> Alt+Scroll Angle (°) · Ctrl+Scroll Width (px) · Shift+Scroll Height (px)</span>',
      '<span style="opacity:.4;">|</span>',
      '<span><strong style="color:#7dd3fc;">Handsfree</strong> Shift+Scroll Height (px)</span>',
      '<span style="opacity:.4;">|</span>',
      '<span><strong style="color:#c4b5fd;">Rectangle</strong> Alt+Scroll Corner Radius (px)</span>',
      '<span style="opacity:.4;">|</span>',
      '<span><strong style="color:#86efac;">Keys</strong> Ctrl+Z Undo · Del Remove</span>'
    ].join('');
    annotationModal.appendChild(studioShortcutsEl);

    // 3. Contextual Subbars (Highlight, Redact, and Shape/Text/Callout/Select)
    highlightSubBar = createHighlightSubBar();
    annotationModal.appendChild(highlightSubBar);

    redactSubBar = createRedactSubBar();
    annotationModal.appendChild(redactSubBar);

    toolSubBar = document.createElement('div');
    toolSubBar.id = 'exl-tool-subbar';
    toolSubBar.className = 'exl-studio-subbar';
    annotationModal.appendChild(toolSubBar);

    // 4. Canvas Container
    const canvasContainer = document.createElement('div');
    canvasContainer.id = 'exl-studio-canvas-wrap';
    canvasContainerEl = canvasContainer;

    // Visual ruler guide overlay (1:1 scaled to canvas px, shared by Highlight Ruler & Redact Ruler)
    rulerGuideEl = document.createElement('div');
    rulerGuideEl.id = 'exl-ruler-guide';
    rulerGuideEl.style.cssText = `
      position: fixed;
      box-sizing: border-box;
      width: 240px;
      height: 24px;
      border: 2px dashed #ef4444;
      background: rgba(239, 68, 68, 0.2);
      border-radius: 2px;
      pointer-events: none;
      display: none;
      z-index: 2147483647;
      transform-origin: center center;
      transform: translate(-50%, -50%) rotate(0deg);
    `;
    annotationModal.appendChild(rulerGuideEl);

    const canvasEl = document.createElement('canvas');
    canvasEl.id = 'exl-annotation-canvas';
    canvasContainer.appendChild(canvasEl);
    annotationModal.appendChild(canvasContainer);

    document.body.appendChild(annotationModal);

    // Studio keyboard shortcuts (Undo/Redo/Delete/Escape + tool keys when not editing text)
    studioKeydownHandler = handleStudioKeydown;
    document.addEventListener('keydown', studioKeydownHandler, true);

    initFabricCanvas(canvasEl);
  }

  function handleStudioKeydown(e) {
    if (!annotationModal || !fabricCanvas) return;
    const targetTag = (e.target?.tagName || '').toLowerCase();
    const activeObj = fabricCanvas.getActiveObject?.();
    const isEditingText = Boolean(activeObj && activeObj.isEditing);
    if (isEditingText || targetTag === 'input' || targetTag === 'textarea' || targetTag === 'select') {
      if (e.key === 'Escape' && isEditingText) {
        activeObj.exitEditing();
        fabricCanvas.renderAll();
      }
      return;
    }

    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      e.stopPropagation();
      undoCanvas();
      return;
    }
    if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') || ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')) {
      e.preventDefault();
      e.stopPropagation();
      redoCanvas();
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (fabricCanvas.getActiveObjects?.().length) {
        e.preventDefault();
        e.stopPropagation();
        deleteSelectedObject();
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (dragState) {
        cancelActiveDrag();
      } else {
        closeAnnotationUI(true);
      }
      return;
    }

    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      const toolKeyMap = {
        v: 'select',
        a: 'arrow',
        r: 'rectangle',
        c: 'circle',
        t: 'text',
        d: 'freehand',
        h: 'highlighter',
        n: 'callout',
        x: 'blur'
      };
      const nextTool = toolKeyMap[e.key.toLowerCase()];
      if (nextTool) {
        e.preventDefault();
        e.stopPropagation();
        setAnnotationTool(nextTool);
      }
    }
  }

  function cancelActiveDrag() {
    if (!dragState || !fabricCanvas) {
      dragState = null;
      return;
    }
    isRestoringHistory = true;
    if (dragState.preview) fabricCanvas.remove(dragState.preview);
    if (dragState.line) fabricCanvas.remove(dragState.line);
    if (dragState.head) fabricCanvas.remove(dragState.head);
    isRestoringHistory = false;
    dragState = null;
    fabricCanvas.renderAll();
  }

  function setActiveColorValue(hex) {
    activeColor = hex;
    if (colorInputEl) colorInputEl.value = hex;
    swatchButtons.forEach((btn) => {
      btn.classList.toggle('is-selected', btn.dataset.hex.toLowerCase() === hex.toLowerCase());
    });
    if (fabricCanvas?.isDrawingMode && fabricCanvas.freeDrawingBrush) {
      if (activeTool === 'highlighter') {
        fabricCanvas.freeDrawingBrush.color = hexToRgba(activeColor, highlightOpacity);
      } else if (activeTool === 'blur') {
        fabricCanvas.freeDrawingBrush.color = getRedactBrushColor();
      } else {
        fabricCanvas.freeDrawingBrush.color = activeColor;
      }
    }
    if ((activeTool === 'highlighter' && highlightMode === 'ruler') || (activeTool === 'blur' && redactMode === 'ruler')) {
      syncRulerGuideGeometry();
    }
    applyColorToActiveObject(hex);
  }

  function applyColorToActiveObject(hex) {
    const activeObj = fabricCanvas?.getActiveObject?.();
    if (!activeObj) return;
    if (activeObj.type === 'i-text' || activeObj.type === 'text') {
      activeObj.set('fill', hex);
    } else if (activeObj.type === 'group' && typeof activeObj.getObjects === 'function') {
      activeObj.getObjects().forEach((child) => {
        if (child.type === 'line') child.set('stroke', hex);
        else if (child.type === 'triangle') child.set('fill', hex);
        else if (child.type === 'circle') child.set('fill', hex);
      });
    } else if (activeObj.penaRole === 'highlight-rect') {
      activeObj.set('fill', hexToRgba(hex, highlightOpacity));
    } else if (activeObj.penaRole === 'highlight-path') {
      activeObj.set('stroke', hexToRgba(hex, highlightOpacity));
    } else if (activeObj.penaRole === 'redact-solid') {
      activeObj.set('fill', hex);
    } else {
      if (activeObj.stroke) activeObj.set('stroke', hex);
      if (activeObj.fill && activeObj.fill !== 'transparent') {
        activeObj.set('fill', hexToRgba(hex, 0.2));
      }
    }
    fabricCanvas.renderAll();
    pushHistory();
  }

  /**
   * Reusable interactive slider + -/+ stepper + live unit readout control
   */
  function makeControlSlider({ label, min, max, step = 1, unit = 'px', value, onChange, resetValue = null, resetLabel = '' }) {
    const group = document.createElement('div');
    group.className = 'exl-studio-ctrl-group';

    const lbl = document.createElement('span');
    lbl.className = 'exl-studio-ctrl-label';
    lbl.textContent = label;

    const minusBtn = document.createElement('button');
    minusBtn.type = 'button';
    minusBtn.className = 'exl-studio-step-btn';
    minusBtn.textContent = '−';
    minusBtn.title = `Decrease ${label}`;

    const range = document.createElement('input');
    range.type = 'range';
    range.className = 'exl-studio-range';
    range.min = String(min);
    range.max = String(max);
    range.step = String(step);
    range.value = String(value);

    const plusBtn = document.createElement('button');
    plusBtn.type = 'button';
    plusBtn.className = 'exl-studio-step-btn';
    plusBtn.textContent = '+';
    plusBtn.title = `Increase ${label}`;

    const valSpan = document.createElement('span');
    valSpan.className = 'exl-studio-ctrl-val';
    valSpan.textContent = `${Math.round(value)}${unit}`;

    const commit = (next) => {
      const clamped = Math.max(min, Math.min(max, next));
      range.value = String(clamped);
      valSpan.textContent = `${Math.round(clamped)}${unit}`;
      onChange(clamped);
    };

    range.addEventListener('input', () => commit(Number(range.value)));
    minusBtn.addEventListener('click', () => commit(Number(range.value) - step));
    plusBtn.addEventListener('click', () => commit(Number(range.value) + step));

    group.append(lbl, minusBtn, range, plusBtn, valSpan);

    if (resetValue !== null) {
      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'exl-studio-step-btn';
      resetBtn.style.cssText = 'width:auto;padding:0 5px;font-size:10px;';
      resetBtn.textContent = resetLabel || `${resetValue}${unit}`;
      resetBtn.title = `Reset ${label} to ${resetValue}${unit}`;
      resetBtn.addEventListener('click', () => commit(resetValue));
      group.appendChild(resetBtn);
    }

    group._syncValue = (v) => {
      const clamped = Math.max(min, Math.min(max, v));
      range.value = String(clamped);
      valSpan.textContent = `${Math.round(clamped)}${unit}`;
    };

    return group;
  }

  function syncUndoRedoButtons() {
    if (undoBtnEl) undoBtnEl.disabled = undoStack.length <= 1;
    if (redoBtnEl) redoBtnEl.disabled = redoStack.length === 0;
  }

  /**
   * Create primary dark-glass annotation toolbar
   */
  function createAnnotationToolbar() {
    const toolbar = document.createElement('div');
    toolbar.id = 'exl-studio-toolbar';

    toolButtons = {};
    swatchButtons = [];

    const tools = [
      { id: 'select', label: '↖ Select', tip: 'Select, move, resize, or recolor annotations (V)' },
      { id: 'arrow', label: '→ Arrow', tip: 'Drag to draw a directional arrow (A)' },
      { id: 'rectangle', label: '□ Box', tip: 'Drag to draw a rectangle box (R)' },
      { id: 'circle', label: '○ Circle', tip: 'Drag to draw an ellipse or Shift+drag for circle (C)' },
      { id: 'text', label: 'T Text', tip: 'Click canvas to insert editable text (T)' },
      { id: 'freehand', label: '✎ Draw', tip: 'Freehand pen drawing (D)' },
      { id: 'highlighter', label: '🖍 Highlight', tip: 'Highlight with Handsfree, Ruler, or Rectangle (H)' },
      { id: 'callout', label: '① Callout', tip: 'Stamp numbered callout badges ①②③ (N)' },
      { id: 'blur', label: '▦ Redact', tip: 'Redact with Pixelate, Blur, or Solid (Rectangle / Ruler / Handsfree) (X)' }
    ];

    tools.forEach((tool) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'exl-studio-btn';
      btn.dataset.studioTool = tool.id;
      btn.textContent = tool.label;
      btn.title = tool.tip;
      if (tool.id === activeTool) btn.classList.add('is-active');
      btn.addEventListener('click', () => setAnnotationTool(tool.id));
      toolButtons[tool.id] = btn;
      toolbar.appendChild(btn);
    });

    const sep0 = document.createElement('div');
    sep0.className = 'exl-studio-sep';
    toolbar.appendChild(sep0);

    // Quick color swatches + custom color input
    const swatchesWrap = document.createElement('div');
    swatchesWrap.className = 'exl-studio-swatches';
    STUDIO_SWATCHES.forEach((sw) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'exl-studio-swatch';
      b.dataset.hex = sw.hex;
      b.title = `Color: ${sw.name}`;
      b.style.background = sw.hex;
      if (sw.hex.toLowerCase() === activeColor.toLowerCase()) b.classList.add('is-selected');
      b.addEventListener('click', () => setActiveColorValue(sw.hex));
      swatchButtons.push(b);
      swatchesWrap.appendChild(b);
    });
    toolbar.appendChild(swatchesWrap);

    colorInputEl = document.createElement('input');
    colorInputEl.type = 'color';
    colorInputEl.className = 'exl-studio-color-input';
    colorInputEl.value = activeColor;
    colorInputEl.title = 'Custom Annotation Color';
    colorInputEl.addEventListener('input', (e) => setActiveColorValue(e.target.value));
    toolbar.appendChild(colorInputEl);

    // Stroke width selector
    widthSelectEl = document.createElement('select');
    widthSelectEl.className = 'exl-studio-select';
    widthSelectEl.title = 'Stroke Width (px)';
    [2, 3, 5, 8, 12].forEach((w) => {
      const opt = document.createElement('option');
      opt.value = String(w);
      opt.textContent = `${w}px`;
      if (w === activeStrokeWidth) opt.selected = true;
      widthSelectEl.appendChild(opt);
    });
    widthSelectEl.addEventListener('change', (e) => {
      activeStrokeWidth = parseInt(e.target.value, 10) || 3;
      if (activeTool === 'highlighter' && highlightMode === 'handsfree') {
        handsfreeHeight = activeStrokeWidth * 5;
        if (fabricCanvas?.isDrawingMode && fabricCanvas.freeDrawingBrush) {
          fabricCanvas.freeDrawingBrush.width = handsfreeHeight;
        }
        rebuildHighlightControls();
        updateHighlightShortcutReadout();
      } else if (fabricCanvas?.isDrawingMode && fabricCanvas.freeDrawingBrush && activeTool === 'freehand') {
        fabricCanvas.freeDrawingBrush.width = activeStrokeWidth;
      }
      const activeObj = fabricCanvas?.getActiveObject?.();
      if (activeObj && activeObj.strokeWidth && activeObj.type !== 'i-text') {
        activeObj.set('strokeWidth', activeStrokeWidth);
        fabricCanvas.renderAll();
        pushHistory();
      }
      renderContextualToolSubbar();
    });
    toolbar.appendChild(widthSelectEl);

    const makeActionBtn = (text, onClick, extraClass = '', title = '') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `exl-studio-btn ${extraClass}`.trim();
      b.textContent = text;
      if (title) b.title = title;
      b.addEventListener('click', onClick);
      return b;
    };

    const sep1 = document.createElement('div');
    sep1.className = 'exl-studio-sep';
    toolbar.appendChild(sep1);

    undoBtnEl = makeActionBtn('↶ Undo', undoCanvas, '', 'Undo (Ctrl+Z)');
    redoBtnEl = makeActionBtn('↷ Redo', redoCanvas, '', 'Redo (Ctrl+Y)');
    toolbar.appendChild(undoBtnEl);
    toolbar.appendChild(redoBtnEl);
    toolbar.appendChild(makeActionBtn('🗑 Del', deleteSelectedObject, 'is-danger', 'Delete selected annotation (Delete)'));

    const sep2 = document.createElement('div');
    sep2.className = 'exl-studio-sep';
    toolbar.appendChild(sep2);

    toolbar.appendChild(makeActionBtn('📋 Copy', copyAnnotatedToClipboard, '', 'Copy annotated PNG to clipboard'));
    toolbar.appendChild(makeActionBtn('⬇ PNG', downloadAnnotatedPng, '', 'Download annotated PNG file'));

    const isEditingSaved = Boolean(capturedImage?.editingStorageKey);
    const saveBtn = makeActionBtn(
      isEditingSaved ? '💾 Update' : '💾 Save',
      () => saveAnnotatedScreenshot({ saveAsCopy: false }),
      'is-primary',
      isEditingSaved ? 'Overwrite saved screenshot' : 'Save screenshot to Side Panel & copy'
    );
    saveBtn.dataset.studioAction = 'save';
    toolbar.appendChild(saveBtn);

    if (isEditingSaved) {
      const saveCopyBtn = makeActionBtn(
        '📋 Save as Copy',
        () => saveAnnotatedScreenshot({ saveAsCopy: true }),
        '',
        'Save edited version as a new screenshot'
      );
      saveCopyBtn.dataset.studioAction = 'save-copy';
      toolbar.appendChild(saveCopyBtn);
    }

    toolbar.appendChild(makeActionBtn('↗ Panel', () => {
      try {
        chrome.storage?.session?.set({ penaPendingSidepanelTab: 'captured' }).catch(() => {});
        chrome.runtime.sendMessage({ type: 'OPEN_SIDEPANEL', tab: 'captured' }).catch(() => {});
      } catch (err) {
        if (typeof Logger !== 'undefined') Logger.warn('[ScreenshotStudio] Failed to open side panel', err);
      }
      saveAnnotatedScreenshot({ openSidepanel: false });
    }, '', 'Save & open Screenshots tab in Side Panel'));

    toolbar.appendChild(makeActionBtn('✕ Cancel', () => closeAnnotationUI(true), 'is-danger', 'Close Studio without saving (Esc)'));

    return toolbar;
  }

  // ========== HIGHLIGHT SUBBAR (Modes + Live Explicit Readout + Interactive Sliders) ==========
  function createHighlightSubBar() {
    const bar = document.createElement('div');
    bar.id = 'exl-highlight-subbar';
    bar.className = 'exl-studio-subbar';

    const topRow = document.createElement('div');
    topRow.className = 'exl-studio-subrow';

    const title = document.createElement('span');
    title.className = 'exl-studio-kicker';
    title.textContent = 'Highlight Mode';
    topRow.appendChild(title);

    highlightModeBtns = {};
    [
      { id: 'handsfree', label: '✋ Handsfree' },
      { id: 'ruler', label: '📏 Ruler' },
      { id: 'rect', label: '▭ Rectangle' }
    ].forEach((m) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `exl-studio-btn${highlightMode === m.id ? ' is-active' : ''}`;
      b.dataset.hlMode = m.id;
      b.textContent = m.label;
      b.addEventListener('click', () => {
        highlightMode = m.id;
        Object.entries(highlightModeBtns).forEach(([k, btn]) => {
          btn.classList.toggle('is-active', k === highlightMode);
        });
        setAnnotationTool('highlighter');
      });
      highlightModeBtns[m.id] = b;
      topRow.appendChild(b);
    });

    rulerAngleLabel = document.createElement('span');
    rulerAngleLabel.id = 'exl-hl-readout';
    rulerAngleLabel.className = 'exl-studio-readout';
    topRow.appendChild(rulerAngleLabel);
    bar.appendChild(topRow);

    highlightControlsWrap = document.createElement('div');
    highlightControlsWrap.className = 'exl-studio-subrow';
    bar.appendChild(highlightControlsWrap);

    highlightHintEl = document.createElement('div');
    highlightHintEl.className = 'exl-studio-hint';
    bar.appendChild(highlightHintEl);

    return bar;
  }

  function rebuildHighlightControls() {
    if (!highlightControlsWrap) return;
    highlightControlsWrap.innerHTML = '';
    const maxW = Math.max(40, fabricCanvas?.width || 1200);
    const maxH = Math.max(20, fabricCanvas?.height || 800);

    if (highlightMode === 'ruler') {
      highlightControlsWrap.appendChild(makeControlSlider({
        label: 'Angle',
        min: 0,
        max: 355,
        step: 5,
        unit: '°',
        value: rulerAngle,
        resetValue: 0,
        resetLabel: '0°',
        onChange: (v) => {
          rulerAngle = ((v % 360) + 360) % 360;
          syncRulerGuideGeometry();
          updateHighlightShortcutReadout();
        }
      }));
      highlightControlsWrap.appendChild(makeControlSlider({
        label: 'Width',
        min: 20,
        max: maxW,
        step: 10,
        unit: 'px',
        value: Math.min(maxW, rulerWidth),
        onChange: (v) => {
          rulerWidth = v;
          syncRulerGuideGeometry();
          updateHighlightShortcutReadout();
        }
      }));
      highlightControlsWrap.appendChild(makeControlSlider({
        label: 'Height',
        min: 6,
        max: Math.min(260, maxH),
        step: 2,
        unit: 'px',
        value: Math.min(260, rulerHeight),
        onChange: (v) => {
          rulerHeight = v;
          syncRulerGuideGeometry();
          updateHighlightShortcutReadout();
        }
      }));
      highlightControlsWrap.appendChild(makeControlSlider({
        label: 'Opacity',
        min: 15,
        max: 75,
        step: 5,
        unit: '%',
        value: Math.round(highlightOpacity * 100),
        onChange: (v) => {
          highlightOpacity = v / 100;
          syncRulerGuideGeometry();
          updateHighlightShortcutReadout();
        }
      }));
      if (highlightHintEl) {
        highlightHintEl.innerHTML = '<span>Adjust with sliders above or mouse wheel:</span> <span class="exl-studio-kbd">Alt+Scroll</span> Angle (°) · <span class="exl-studio-kbd">Ctrl+Scroll</span> Width (px) · <span class="exl-studio-kbd">Shift+Scroll</span> Height (px) · Click canvas to stamp full ruler or drag inside slot.';
      }
    } else if (highlightMode === 'handsfree') {
      highlightControlsWrap.appendChild(makeControlSlider({
        label: 'Brush Height',
        min: 6,
        max: Math.min(180, maxH),
        step: 2,
        unit: 'px',
        value: Math.min(180, handsfreeHeight),
        onChange: (v) => {
          handsfreeHeight = v;
          if (fabricCanvas?.isDrawingMode && fabricCanvas.freeDrawingBrush) {
            fabricCanvas.freeDrawingBrush.width = handsfreeHeight;
          }
          updateHighlightShortcutReadout();
        }
      }));
      highlightControlsWrap.appendChild(makeControlSlider({
        label: 'Opacity',
        min: 15,
        max: 75,
        step: 5,
        unit: '%',
        value: Math.round(highlightOpacity * 100),
        onChange: (v) => {
          highlightOpacity = v / 100;
          if (fabricCanvas?.isDrawingMode && fabricCanvas.freeDrawingBrush) {
            fabricCanvas.freeDrawingBrush.color = hexToRgba(activeColor, highlightOpacity);
          }
          updateHighlightShortcutReadout();
        }
      }));
      if (highlightHintEl) {
        highlightHintEl.innerHTML = '<span>Drag freely across text to highlight.</span> Adjust brush thickness with slider or <span class="exl-studio-kbd">Shift+Scroll</span>.';
      }
    } else if (highlightMode === 'rect') {
      highlightControlsWrap.appendChild(makeControlSlider({
        label: 'Corner Radius',
        min: 0,
        max: 120,
        step: 3,
        unit: 'px',
        value: rectHighlightRadius,
        resetValue: 0,
        resetLabel: '0px',
        onChange: (v) => {
          rectHighlightRadius = v;
          updateHighlightShortcutReadout();
        }
      }));
      highlightControlsWrap.appendChild(makeControlSlider({
        label: 'Opacity',
        min: 15,
        max: 75,
        step: 5,
        unit: '%',
        value: Math.round(highlightOpacity * 100),
        onChange: (v) => {
          highlightOpacity = v / 100;
          updateHighlightShortcutReadout();
        }
      }));
      if (highlightHintEl) {
        highlightHintEl.innerHTML = '<span>Drag to draw a highlight block.</span> Adjust rounded corners with slider or <span class="exl-studio-kbd">Alt+Scroll</span>.';
      }
    }
  }

  function updateHighlightShortcutReadout() {
    if (!rulerAngleLabel) return;
    if (highlightMode === 'ruler') {
      rulerAngleLabel.textContent = `Angle: ${rulerAngle}° · Width: ${Math.round(rulerWidth)}px · Height: ${Math.round(rulerHeight)}px`;
    } else if (highlightMode === 'handsfree') {
      rulerAngleLabel.textContent = `Brush Height: ${Math.round(handsfreeHeight)}px · Opacity: ${Math.round(highlightOpacity * 100)}%`;
    } else if (highlightMode === 'rect') {
      rulerAngleLabel.textContent = `Corner Radius: ${Math.round(rectHighlightRadius)}px · Opacity: ${Math.round(highlightOpacity * 100)}%`;
    }
  }

  // ========== REDACT SUBBAR (Pixelate / Blur / Solid x Rectangle / Ruler / Handsfree) ==========
  function createRedactSubBar() {
    const bar = document.createElement('div');
    bar.id = 'exl-redact-subbar';
    bar.className = 'exl-studio-subbar';

    const topRow = document.createElement('div');
    topRow.className = 'exl-studio-subrow';

    const styleLbl = document.createElement('span');
    styleLbl.className = 'exl-studio-kicker';
    styleLbl.textContent = 'Redact Style';
    topRow.appendChild(styleLbl);

    redactStyleBtns = {};
    [
      { id: 'pixelate', label: '▦ Pixelate' },
      { id: 'blur', label: '💧 Blur' },
      { id: 'solid', label: '■ Solid' }
    ].forEach((s) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `exl-studio-btn${redactStyle === s.id ? ' is-active' : ''}`;
      b.dataset.redactStyle = s.id;
      b.textContent = s.label;
      b.addEventListener('click', () => {
        redactStyle = s.id;
        Object.entries(redactStyleBtns).forEach(([k, btn]) => btn.classList.toggle('is-active', k === redactStyle));
        setAnnotationTool('blur');
      });
      redactStyleBtns[s.id] = b;
      topRow.appendChild(b);
    });

    const div = document.createElement('div');
    div.className = 'exl-studio-sep';
    topRow.appendChild(div);

    const shapeLbl = document.createElement('span');
    shapeLbl.className = 'exl-studio-kicker';
    shapeLbl.textContent = 'Shape';
    topRow.appendChild(shapeLbl);

    redactModeBtns = {};
    [
      { id: 'rect', label: '▭ Rectangle' },
      { id: 'ruler', label: '📏 Ruler' },
      { id: 'handsfree', label: '✋ Handsfree' }
    ].forEach((m) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `exl-studio-btn${redactMode === m.id ? ' is-active' : ''}`;
      b.dataset.redactMode = m.id;
      b.textContent = m.label;
      b.addEventListener('click', () => {
        redactMode = m.id;
        Object.entries(redactModeBtns).forEach(([k, btn]) => btn.classList.toggle('is-active', k === redactMode));
        setAnnotationTool('blur');
      });
      redactModeBtns[m.id] = b;
      topRow.appendChild(b);
    });

    redactReadoutEl = document.createElement('span');
    redactReadoutEl.id = 'exl-redact-readout';
    redactReadoutEl.className = 'exl-studio-readout';
    topRow.appendChild(redactReadoutEl);
    bar.appendChild(topRow);

    redactControlsWrap = document.createElement('div');
    redactControlsWrap.className = 'exl-studio-subrow';
    bar.appendChild(redactControlsWrap);

    redactHintEl = document.createElement('div');
    redactHintEl.className = 'exl-studio-hint';
    bar.appendChild(redactHintEl);

    return bar;
  }

  function getRedactSolidColor() {
    return redactSolidUseActiveColor ? activeColor : '#0f172a';
  }

  function getRedactBrushColor() {
    if (redactStyle === 'solid') return getRedactSolidColor();
    return redactStyle === 'blur' ? 'rgba(56, 189, 248, 0.45)' : 'rgba(245, 158, 11, 0.45)';
  }

  function rebuildRedactControls() {
    if (!redactControlsWrap) return;
    redactControlsWrap.innerHTML = '';
    const maxW = Math.max(40, fabricCanvas?.width || 1200);
    const maxH = Math.max(20, fabricCanvas?.height || 800);

    if (redactStyle === 'pixelate') {
      redactControlsWrap.appendChild(makeControlSlider({
        label: 'Pixel Size',
        min: 6,
        max: 28,
        step: 2,
        unit: 'px',
        value: redactBlockSize,
        onChange: (v) => {
          redactBlockSize = v;
          updateRedactReadout();
        }
      }));
    } else if (redactStyle === 'blur') {
      redactControlsWrap.appendChild(makeControlSlider({
        label: 'Blur Strength',
        min: 4,
        max: 24,
        step: 2,
        unit: 'px',
        value: redactBlurRadius,
        onChange: (v) => {
          redactBlurRadius = v;
          updateRedactReadout();
        }
      }));
    } else {
      const solidToggle = document.createElement('button');
      solidToggle.type = 'button';
      solidToggle.className = `exl-studio-btn${redactSolidUseActiveColor ? ' is-active' : ''}`;
      solidToggle.textContent = redactSolidUseActiveColor ? 'Fill: Active Color' : 'Fill: Dark Slate';
      solidToggle.title = 'Switch Solid redaction between Dark Slate (#0f172a) and your selected palette color';
      solidToggle.addEventListener('click', () => {
        redactSolidUseActiveColor = !redactSolidUseActiveColor;
        if (fabricCanvas?.isDrawingMode && fabricCanvas.freeDrawingBrush && activeTool === 'blur') {
          fabricCanvas.freeDrawingBrush.color = getRedactBrushColor();
        }
        rebuildRedactControls();
        updateRedactReadout();
      });
      redactControlsWrap.appendChild(solidToggle);
    }

    if (redactMode === 'ruler') {
      redactControlsWrap.appendChild(makeControlSlider({
        label: 'Angle',
        min: 0,
        max: 355,
        step: 5,
        unit: '°',
        value: redactAngle,
        resetValue: 0,
        resetLabel: '0°',
        onChange: (v) => {
          redactAngle = ((v % 360) + 360) % 360;
          syncRulerGuideGeometry();
          updateRedactReadout();
        }
      }));
      redactControlsWrap.appendChild(makeControlSlider({
        label: 'Width',
        min: 20,
        max: maxW,
        step: 10,
        unit: 'px',
        value: Math.min(maxW, redactWidth),
        onChange: (v) => {
          redactWidth = v;
          syncRulerGuideGeometry();
          updateRedactReadout();
        }
      }));
      redactControlsWrap.appendChild(makeControlSlider({
        label: 'Height',
        min: 6,
        max: Math.min(260, maxH),
        step: 2,
        unit: 'px',
        value: Math.min(260, redactHeight),
        onChange: (v) => {
          redactHeight = v;
          syncRulerGuideGeometry();
          updateRedactReadout();
        }
      }));
      if (redactHintEl) {
        redactHintEl.innerHTML = '<span>Precision Redact Ruler:</span> <span class="exl-studio-kbd">Alt+Scroll</span> Angle (°) · <span class="exl-studio-kbd">Ctrl+Scroll</span> Width (px) · <span class="exl-studio-kbd">Shift+Scroll</span> Height (px) · Click to stamp or drag inside ruler.';
      }
    } else if (redactMode === 'handsfree') {
      redactControlsWrap.appendChild(makeControlSlider({
        label: 'Brush Height',
        min: 8,
        max: Math.min(180, maxH),
        step: 2,
        unit: 'px',
        value: Math.min(180, redactHandsfreeHeight),
        onChange: (v) => {
          redactHandsfreeHeight = v;
          if (fabricCanvas?.isDrawingMode && fabricCanvas.freeDrawingBrush) {
            fabricCanvas.freeDrawingBrush.width = redactHandsfreeHeight;
          }
          updateRedactReadout();
        }
      }));
      if (redactHintEl) {
        redactHintEl.innerHTML = '<span>Paint over any text or region to redact on release.</span> Resize brush with slider or <span class="exl-studio-kbd">Shift+Scroll</span>.';
      }
    } else {
      redactControlsWrap.appendChild(makeControlSlider({
        label: 'Corner Radius',
        min: 0,
        max: 80,
        step: 2,
        unit: 'px',
        value: redactRectRadius,
        resetValue: 0,
        resetLabel: '0px',
        onChange: (v) => {
          redactRectRadius = v;
          updateRedactReadout();
        }
      }));
      if (redactHintEl) {
        redactHintEl.innerHTML = '<span>Drag across sensitive data to permanently redact it.</span> Adjust corner radius with slider or <span class="exl-studio-kbd">Alt+Scroll</span>.';
      }
    }
  }

  function updateRedactReadout() {
    if (!redactReadoutEl) return;
    const styleDesc = redactStyle === 'pixelate'
      ? `Pixelate (${Math.round(redactBlockSize)}px)`
      : (redactStyle === 'blur' ? `Blur (${Math.round(redactBlurRadius)}px)` : 'Solid');
    if (redactMode === 'ruler') {
      redactReadoutEl.textContent = `${styleDesc} · Angle: ${redactAngle}° · Width: ${Math.round(redactWidth)}px · Height: ${Math.round(redactHeight)}px`;
    } else if (redactMode === 'handsfree') {
      redactReadoutEl.textContent = `${styleDesc} · Brush Height: ${Math.round(redactHandsfreeHeight)}px`;
    } else {
      redactReadoutEl.textContent = `${styleDesc} · Corner Radius: ${Math.round(redactRectRadius)}px`;
    }
  }

  // ========== CONTEXTUAL SUBBAR FOR OTHER TOOLS (Select, Arrow, Box, Circle, Text, Draw, Callout) ==========
  function renderContextualToolSubbar() {
    if (!toolSubBar) return;
    if (activeTool === 'highlighter' || activeTool === 'blur') {
      toolSubBar.style.display = 'none';
      return;
    }

    toolSubBar.style.display = 'flex';
    toolSubBar.innerHTML = '';
    const row = document.createElement('div');
    row.className = 'exl-studio-subrow';

    if (activeTool === 'select') {
      const k = document.createElement('span');
      k.className = 'exl-studio-kicker';
      k.textContent = 'Select Mode';
      const dupBtn = document.createElement('button');
      dupBtn.type = 'button';
      dupBtn.className = 'exl-studio-btn';
      dupBtn.textContent = '⧉ Duplicate Selected';
      dupBtn.addEventListener('click', duplicateSelectedObject);
      const hint = document.createElement('span');
      hint.className = 'exl-studio-hint';
      hint.innerHTML = 'Click any annotation to move, resize, rotate, or recolor · <span class="exl-studio-kbd">Delete</span> remove · <span class="exl-studio-kbd">Ctrl+Z</span> undo · <span class="exl-studio-kbd">Ctrl+Y</span> redo';
      row.append(k, dupBtn, hint);
    } else if (activeTool === 'arrow') {
      const k = document.createElement('span');
      k.className = 'exl-studio-kicker';
      k.textContent = 'Arrow';
      row.appendChild(k);
      row.appendChild(makeControlSlider({
        label: 'Stroke',
        min: 2,
        max: 14,
        step: 1,
        unit: 'px',
        value: activeStrokeWidth,
        onChange: (v) => {
          activeStrokeWidth = v;
          if (widthSelectEl) widthSelectEl.value = String(v);
        }
      }));
      const dashBtn = document.createElement('button');
      dashBtn.type = 'button';
      dashBtn.className = `exl-studio-btn${shapeDashed ? ' is-active' : ''}`;
      dashBtn.textContent = shapeDashed ? '┄ Dashed: On' : '━ Solid Line';
      dashBtn.addEventListener('click', () => {
        shapeDashed = !shapeDashed;
        renderContextualToolSubbar();
      });
      const hint = document.createElement('span');
      hint.className = 'exl-studio-hint';
      hint.textContent = 'Drag from tail to target point (hold Shift to snap 45° angles).';
      row.append(dashBtn, hint);
    } else if (activeTool === 'rectangle' || activeTool === 'circle') {
      const k = document.createElement('span');
      k.className = 'exl-studio-kicker';
      k.textContent = activeTool === 'rectangle' ? 'Box' : 'Circle / Ellipse';
      row.appendChild(k);
      row.appendChild(makeControlSlider({
        label: 'Stroke',
        min: 1,
        max: 14,
        step: 1,
        unit: 'px',
        value: activeStrokeWidth,
        onChange: (v) => { activeStrokeWidth = v; }
      }));
      if (activeTool === 'rectangle') {
        row.appendChild(makeControlSlider({
          label: 'Radius',
          min: 0,
          max: 48,
          step: 2,
          unit: 'px',
          value: boxCornerRadius,
          onChange: (v) => { boxCornerRadius = v; }
        }));
      }
      const fillBtn = document.createElement('button');
      fillBtn.type = 'button';
      fillBtn.className = `exl-studio-btn${shapeFill ? ' is-active' : ''}`;
      fillBtn.textContent = shapeFill ? '▣ Tinted Fill' : '□ Outline Only';
      fillBtn.addEventListener('click', () => {
        shapeFill = !shapeFill;
        renderContextualToolSubbar();
      });
      const dashBtn = document.createElement('button');
      dashBtn.type = 'button';
      dashBtn.className = `exl-studio-btn${shapeDashed ? ' is-active' : ''}`;
      dashBtn.textContent = shapeDashed ? '┄ Dashed' : '━ Solid';
      dashBtn.addEventListener('click', () => {
        shapeDashed = !shapeDashed;
        renderContextualToolSubbar();
      });
      const hint = document.createElement('span');
      hint.className = 'exl-studio-hint';
      hint.textContent = activeTool === 'circle'
        ? 'Drag to draw an ellipse (hold Shift for a perfect circle) or click to stamp.'
        : 'Drag to draw a box of any size, or click to stamp a default box.';
      row.append(fillBtn, dashBtn, hint);
    } else if (activeTool === 'text') {
      const k = document.createElement('span');
      k.className = 'exl-studio-kicker';
      k.textContent = 'Text Label';
      row.appendChild(k);
      row.appendChild(makeControlSlider({
        label: 'Font Size',
        min: 12,
        max: 64,
        step: 2,
        unit: 'px',
        value: textFontSize,
        onChange: (v) => {
          textFontSize = v;
          const cur = fabricCanvas?.getActiveObject?.();
          if (cur && cur.type === 'i-text') {
            cur.set('fontSize', v);
            fabricCanvas.renderAll();
          }
        }
      }));
      const boldBtn = document.createElement('button');
      boldBtn.type = 'button';
      boldBtn.className = `exl-studio-btn${textBold ? ' is-active' : ''}`;
      boldBtn.textContent = 'B Bold';
      boldBtn.addEventListener('click', () => {
        textBold = !textBold;
        const cur = fabricCanvas?.getActiveObject?.();
        if (cur && cur.type === 'i-text') {
          cur.set('fontWeight', textBold ? 'bold' : 'normal');
          fabricCanvas.renderAll();
        }
        renderContextualToolSubbar();
      });
      const pillBtn = document.createElement('button');
      pillBtn.type = 'button';
      pillBtn.className = `exl-studio-btn${textPillBg ? ' is-active' : ''}`;
      pillBtn.textContent = textPillBg ? '⬛ Badge BG: On' : '⬜ Badge BG: Off';
      pillBtn.title = 'Add a high-contrast background behind text labels';
      pillBtn.addEventListener('click', () => {
        textPillBg = !textPillBg;
        const cur = fabricCanvas?.getActiveObject?.();
        if (cur && cur.type === 'i-text') {
          cur.set('backgroundColor', textPillBg ? 'rgba(15, 23, 42, 0.86)' : '');
          fabricCanvas.renderAll();
        }
        renderContextualToolSubbar();
      });
      const hint = document.createElement('span');
      hint.className = 'exl-studio-hint';
      hint.textContent = 'Click anywhere on canvas to place text; double-click text later to edit.';
      row.append(boldBtn, pillBtn, hint);
    } else if (activeTool === 'freehand') {
      const k = document.createElement('span');
      k.className = 'exl-studio-kicker';
      k.textContent = 'Freehand Draw';
      row.appendChild(k);
      row.appendChild(makeControlSlider({
        label: 'Brush Width',
        min: 1,
        max: 32,
        step: 1,
        unit: 'px',
        value: activeStrokeWidth,
        onChange: (v) => {
          activeStrokeWidth = v;
          if (fabricCanvas?.isDrawingMode && fabricCanvas.freeDrawingBrush) {
            fabricCanvas.freeDrawingBrush.width = v;
          }
        }
      }));
      const hint = document.createElement('span');
      hint.className = 'exl-studio-hint';
      hint.textContent = 'Draw freely on the screenshot; pick any swatch above to switch ink color.';
      row.appendChild(hint);
    } else if (activeTool === 'callout') {
      const k = document.createElement('span');
      k.className = 'exl-studio-kicker';
      k.textContent = 'Numbered Callout';
      row.appendChild(k);
      row.appendChild(makeControlSlider({
        label: 'Badge Radius',
        min: 12,
        max: 28,
        step: 2,
        unit: 'px',
        value: calloutRadius,
        onChange: (v) => { calloutRadius = v; }
      }));
      const nextChip = document.createElement('span');
      nextChip.className = 'exl-studio-readout';
      nextChip.style.marginLeft = '0';
      nextChip.textContent = `Next Badge: #${calloutCounter}`;
      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'exl-studio-btn';
      resetBtn.textContent = '↺ Reset to #1';
      resetBtn.addEventListener('click', () => {
        calloutCounter = 1;
        renderContextualToolSubbar();
      });
      const hint = document.createElement('span');
      hint.className = 'exl-studio-hint';
      hint.textContent = 'Click canvas to stamp sequential step badges.';
      row.append(nextChip, resetBtn, hint);
    }

    toolSubBar.appendChild(row);
  }

  function duplicateSelectedObject() {
    if (!fabricCanvas) return;
    const active = fabricCanvas.getActiveObject();
    if (!active) return;
    active.clone((cloned) => {
      cloned.set({
        left: (active.left || 0) + 18,
        top: (active.top || 0) + 18
      });
      fabricCanvas.add(cloned);
      fabricCanvas.setActiveObject(cloned);
      fabricCanvas.renderAll();
    });
  }

  function getCanvasCssScale() {
    const upper = fabricCanvas?.upperCanvasEl;
    if (!upper || !fabricCanvas) return { scaleX: 1, scaleY: 1, rect: null };
    const rect = upper.getBoundingClientRect();
    const scaleX = rect.width > 0 ? rect.width / Math.max(1, fabricCanvas.width) : 1;
    const scaleY = rect.height > 0 ? rect.height / Math.max(1, fabricCanvas.height) : 1;
    return { scaleX, scaleY, rect };
  }

  function syncRulerGuideGeometry() {
    if (!rulerGuideEl || !fabricCanvas) return;
    const isRedactRuler = activeTool === 'blur' && redactMode === 'ruler';
    const maxW = Math.max(20, fabricCanvas.width || 240);
    const maxH = Math.max(6, fabricCanvas.height || 24);

    if (isRedactRuler) {
      redactWidth = Math.max(20, Math.min(maxW, redactWidth));
      redactHeight = Math.max(6, Math.min(maxH, redactHeight));
    } else {
      rulerWidth = Math.max(20, Math.min(maxW, rulerWidth));
      rulerHeight = Math.max(6, Math.min(maxH, rulerHeight));
    }

    const w = isRedactRuler ? redactWidth : rulerWidth;
    const h = isRedactRuler ? redactHeight : rulerHeight;
    const angle = isRedactRuler ? redactAngle : rulerAngle;

    const { scaleX, scaleY } = getCanvasCssScale();
    rulerGuideEl.style.width = `${(w * scaleX).toFixed(2)}px`;
    rulerGuideEl.style.height = `${(h * scaleY).toFixed(2)}px`;
    if (isRedactRuler) {
      const guideColor = redactStyle === 'blur' ? '#38bdf8' : (redactStyle === 'solid' ? '#94a3b8' : '#f59e0b');
      rulerGuideEl.style.borderColor = guideColor;
      rulerGuideEl.style.background = hexToRgba(guideColor, 0.24);
    } else {
      rulerGuideEl.style.borderColor = activeColor;
      rulerGuideEl.style.background = hexToRgba(activeColor, Math.min(0.45, highlightOpacity * 0.65));
    }

    const pos = (dragState?.type === 'ruler' || dragState?.type === 'redact-ruler')
      ? dragState.anchorClient
      : lastRulerClientPos;
    if (pos) {
      rulerGuideEl.style.left = `${pos.x}px`;
      rulerGuideEl.style.top = `${pos.y}px`;
    }
    rulerGuideEl.style.transform = `translate(-50%, -50%) rotate(${angle}deg)`;
  }

  function hexToRgba(hex, alpha) {
    const clean = String(hex || '').replace('#', '');
    if (clean.length !== 6) return `rgba(239, 68, 68, ${alpha})`;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function pushHistory() {
    if (!fabricCanvas || isRestoringHistory) return;
    undoStack.push(JSON.stringify(fabricCanvas.toJSON(['penaRole'])));
    if (undoStack.length > 35) undoStack.shift();
    redoStack = [];
    syncUndoRedoButtons();
  }

  function undoCanvas() {
    if (!fabricCanvas || undoStack.length <= 1) return;
    isRestoringHistory = true;
    const current = undoStack.pop();
    redoStack.push(current);
    const prev = undoStack[undoStack.length - 1];
    fabricCanvas.loadFromJSON(prev, () => {
      fabricCanvas.renderAll();
      isRestoringHistory = false;
      syncUndoRedoButtons();
    });
  }

  function redoCanvas() {
    if (!fabricCanvas || redoStack.length === 0) return;
    isRestoringHistory = true;
    const next = redoStack.pop();
    undoStack.push(next);
    fabricCanvas.loadFromJSON(next, () => {
      fabricCanvas.renderAll();
      isRestoringHistory = false;
      syncUndoRedoButtons();
    });
  }

  function deleteSelectedObject() {
    if (!fabricCanvas) return;
    const active = fabricCanvas.getActiveObjects();
    if (active && active.length) {
      isRestoringHistory = true;
      active.forEach((obj) => fabricCanvas.remove(obj));
      fabricCanvas.discardActiveObject();
      fabricCanvas.renderAll();
      isRestoringHistory = false;
      pushHistory();
    }
  }

  function decodeImageDataUrlToBlob(dataUrl) {
    if (typeof PenaV2 !== 'undefined' && typeof PenaV2.dataUrlToBlob === 'function') {
      return PenaV2.dataUrlToBlob(dataUrl, /^image\//i);
    }
    const match = typeof dataUrl === 'string'
      ? dataUrl.trim().match(/^data:(image\/[a-z0-9.+-]+)(?:;[a-z0-9.=+-]+)*;base64,([\s\S]+)$/i)
      : null;
    if (!match) throw new Error('Invalid image data URL');
    const binary = atob(match[2].replace(/\s+/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: match[1].toLowerCase() });
  }

  async function copyAnnotatedToClipboard() {
    if (!fabricCanvas) return;
    try {
      const dataUrl = fabricCanvas.toDataURL({ format: 'png' });
      const blob = decodeImageDataUrlToBlob(dataUrl);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      showSuccessToast('Copied annotated image to clipboard');
    } catch (err) {
      showWarningToast('Clipboard copy failed: ' + (err?.message || 'Permission denied'));
    }
  }

  function downloadAnnotatedPng() {
    if (!fabricCanvas) return;
    const dataUrl = fabricCanvas.toDataURL({ format: 'png' });
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `pena-screenshot-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showSuccessToast('Downloaded PNG');
  }

  /**
   * Initialize fabric.js canvas
   */
  function initFabricCanvas(canvasEl) {
    if (typeof fabric === 'undefined') {
      if (typeof Logger !== 'undefined') Logger.error('[ScreenshotManager] fabric.js not loaded');
      showWarningToast('Annotation library not available');
      closeAnnotationUI();
      return;
    }

    calloutCounter = 1;
    undoStack = [];
    redoStack = [];

    const img = new Image();
    img.onload = function() {
      fabricCanvas = new fabric.Canvas(canvasEl, {
        width: img.width,
        height: img.height
      });

      fabricCanvas.setBackgroundImage(capturedImage.dataUrl, () => {
        fabricCanvas.renderAll();
        pushHistory();
      });

      fabricCanvas.on('object:added', pushHistory);
      fabricCanvas.on('object:modified', pushHistory);
      fabricCanvas.on('object:removed', pushHistory);
      fabricCanvas.on('path:created', handleFreehandPathCreated);

      setAnnotationTool('select');
    };
    img.src = capturedImage.dataUrl;
  }

  function handleFreehandPathCreated(opt) {
    const pathObj = opt?.path;
    if (!pathObj || !fabricCanvas) return;
    if (activeTool === 'highlighter' && highlightMode === 'handsfree') {
      pathObj.penaRole = 'highlight-path';
      return;
    }
    if (activeTool === 'blur' && redactMode === 'handsfree') {
      if (redactStyle === 'solid') {
        pathObj.penaRole = 'redact-solid';
        return;
      }
      // Replace preview path with a real Pixelated or Blurred freehand cutout sampled from background!
      applyFreehandMaskRedaction(pathObj);
    }
  }

  function applyFreehandMaskRedaction(pathObj) {
    try {
      const bgImg = fabricCanvas?.backgroundImage?._element;
      if (!bgImg) return;
      pathObj.setCoords();
      const br = pathObj.getBoundingRect(true, true);
      const pad = Math.ceil((pathObj.strokeWidth || redactHandsfreeHeight) * 0.6) + 4;
      const left = Math.max(0, Math.floor(br.left - pad));
      const top = Math.max(0, Math.floor(br.top - pad));
      const w = Math.max(1, Math.min(fabricCanvas.width - left, Math.ceil(br.width + pad * 2)));
      const h = Math.max(1, Math.min(fabricCanvas.height - top, Math.ceil(br.height + pad * 2)));

      // 1. Produce pixelated or blurred background patch for [left, top, w, h]
      const patch = renderRedactedPatch(bgImg, left + w / 2, top + h / 2, w, h, 0, 0);
      if (!patch) return;

      // 2. Render opaque path silhouette mask onto a matching canvas
      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = w;
      maskCanvas.height = h;
      const mctx = maskCanvas.getContext('2d');
      mctx.translate(-left, -top);
      const origStroke = pathObj.stroke;
      pathObj.set({ stroke: '#000000', opacity: 1 });
      pathObj.render(mctx);
      pathObj.set({ stroke: origStroke });

      // 3. Mask the redacted patch with the painted stroke
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const octx = out.getContext('2d');
      octx.drawImage(patch, 0, 0);
      octx.globalCompositeOperation = 'destination-in';
      octx.drawImage(maskCanvas, 0, 0);

      const dataUrl = out.toDataURL('image/png');
      fabric.Image.fromURL(dataUrl, (imgObj) => {
        isRestoringHistory = true;
        fabricCanvas.remove(pathObj);
        isRestoringHistory = false;
        imgObj.set({ left, top });
        fabricCanvas.add(imgObj);
        fabricCanvas.renderAll();
      });
    } catch (err) {
      if (typeof Logger !== 'undefined') Logger.warn('[ScreenshotManager] Freehand mask redact fallback:', err);
    }
  }

  /**
   * Wheel shortcuts for BOTH Highlight AND Redact tools
   */
  function handleHighlightWheel(e) {
    if ((activeTool !== 'highlighter' && activeTool !== 'blur') || !fabricCanvas) return;
    const dir = e.deltaY < 0 ? 1 : -1;
    const maxW = Math.max(20, fabricCanvas.width || 1200);
    const maxH = Math.max(6, fabricCanvas.height || 800);

    if (activeTool === 'highlighter') {
      if (highlightMode === 'ruler') {
        if (e.altKey) {
          e.preventDefault();
          rulerAngle = (rulerAngle + dir * 5 + 360) % 360;
          syncRulerGuideGeometry();
          rebuildHighlightControls();
          updateHighlightShortcutReadout();
        } else if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          rulerWidth = Math.max(20, Math.min(maxW, rulerWidth + dir * 20));
          syncRulerGuideGeometry();
          rebuildHighlightControls();
          updateHighlightShortcutReadout();
        } else if (e.shiftKey) {
          e.preventDefault();
          rulerHeight = Math.max(6, Math.min(maxH, rulerHeight + dir * 4));
          syncRulerGuideGeometry();
          rebuildHighlightControls();
          updateHighlightShortcutReadout();
        }
      } else if (highlightMode === 'handsfree') {
        if (e.shiftKey) {
          e.preventDefault();
          handsfreeHeight = Math.max(6, Math.min(maxH, handsfreeHeight + dir * 4));
          if (fabricCanvas.isDrawingMode && fabricCanvas.freeDrawingBrush) {
            fabricCanvas.freeDrawingBrush.width = handsfreeHeight;
          }
          rebuildHighlightControls();
          updateHighlightShortcutReadout();
        }
      } else if (highlightMode === 'rect') {
        if (e.altKey) {
          e.preventDefault();
          rectHighlightRadius = Math.max(0, Math.min(120, rectHighlightRadius + dir * 3));
          if (dragState?.type === 'hl-rect' && dragState.preview) {
            dragState.preview.set({ rx: rectHighlightRadius, ry: rectHighlightRadius });
            fabricCanvas.renderAll();
          }
          rebuildHighlightControls();
          updateHighlightShortcutReadout();
        }
      }
      return;
    }

    // Redact tool wheel modifiers
    if (redactMode === 'ruler') {
      if (e.altKey) {
        e.preventDefault();
        redactAngle = (redactAngle + dir * 5 + 360) % 360;
        syncRulerGuideGeometry();
        rebuildRedactControls();
        updateRedactReadout();
      } else if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        redactWidth = Math.max(20, Math.min(maxW, redactWidth + dir * 20));
        syncRulerGuideGeometry();
        rebuildRedactControls();
        updateRedactReadout();
      } else if (e.shiftKey) {
        e.preventDefault();
        redactHeight = Math.max(6, Math.min(maxH, redactHeight + dir * 4));
        syncRulerGuideGeometry();
        rebuildRedactControls();
        updateRedactReadout();
      }
    } else if (redactMode === 'handsfree') {
      if (e.shiftKey) {
        e.preventDefault();
        redactHandsfreeHeight = Math.max(8, Math.min(maxH, redactHandsfreeHeight + dir * 4));
        if (fabricCanvas.isDrawingMode && fabricCanvas.freeDrawingBrush) {
          fabricCanvas.freeDrawingBrush.width = redactHandsfreeHeight;
        }
        rebuildRedactControls();
        updateRedactReadout();
      }
    } else if (redactMode === 'rect') {
      if (e.altKey) {
        e.preventDefault();
        redactRectRadius = Math.max(0, Math.min(80, redactRectRadius + dir * 2));
        if (dragState?.type === 'redact' && dragState.preview) {
          dragState.preview.set({ rx: redactRectRadius, ry: redactRectRadius });
          fabricCanvas.renderAll();
        }
        rebuildRedactControls();
        updateRedactReadout();
      }
    }
  }

  function handleRulerMouseMove(e) {
    const isRulerActive = (activeTool === 'highlighter' && highlightMode === 'ruler') ||
      (activeTool === 'blur' && redactMode === 'ruler');
    if (!rulerGuideEl || !isRulerActive) return;
    lastRulerClientPos = { x: e.clientX, y: e.clientY };
    if (dragState?.type === 'ruler' || dragState?.type === 'redact-ruler') return;
    syncRulerGuideGeometry();
  }

  function setAnnotationTool(toolId) {
    if (!fabricCanvas) return;

    activeTool = toolId;
    dragState = null;
    Object.entries(toolButtons).forEach(([id, btn]) => {
      btn.classList.toggle('is-active', id === toolId);
    });

    if (highlightSubBar) {
      const showHl = toolId === 'highlighter';
      highlightSubBar.style.display = showHl ? 'flex' : 'none';
      if (showHl) {
        Object.entries(highlightModeBtns).forEach(([k, btn]) => btn.classList.toggle('is-active', k === highlightMode));
        rebuildHighlightControls();
        updateHighlightShortcutReadout();
      }
    }
    if (redactSubBar) {
      const showRedact = toolId === 'blur';
      redactSubBar.style.display = showRedact ? 'flex' : 'none';
      if (showRedact) {
        Object.entries(redactStyleBtns).forEach(([k, btn]) => btn.classList.toggle('is-active', k === redactStyle));
        Object.entries(redactModeBtns).forEach(([k, btn]) => btn.classList.toggle('is-active', k === redactMode));
        rebuildRedactControls();
        updateRedactReadout();
      }
    }
    renderContextualToolSubbar();

    const showRuler = (toolId === 'highlighter' && highlightMode === 'ruler') ||
      (toolId === 'blur' && redactMode === 'ruler');
    if (rulerGuideEl) {
      rulerGuideEl.style.display = showRuler ? 'block' : 'none';
      if (showRuler) syncRulerGuideGeometry();
    }

    if (annotationModal) {
      annotationModal.removeEventListener('wheel', handleHighlightWheel);
      annotationModal.removeEventListener('mousemove', handleRulerMouseMove);
      if (toolId === 'highlighter' || toolId === 'blur') {
        annotationModal.addEventListener('wheel', handleHighlightWheel, { passive: false });
        if (showRuler) {
          annotationModal.addEventListener('mousemove', handleRulerMouseMove);
        }
      }
    }

    fabricCanvas.isDrawingMode = false;
    fabricCanvas.selection = toolId === 'select';
    fabricCanvas.skipTargetFind = (
      (toolId === 'highlighter' && (highlightMode === 'ruler' || highlightMode === 'rect')) ||
      (toolId === 'blur' && (redactMode === 'ruler' || redactMode === 'rect')) ||
      toolId === 'arrow' ||
      toolId === 'rectangle' ||
      toolId === 'circle'
    );
    fabricCanvas.defaultCursor = toolId === 'select' ? 'default' : 'crosshair';
    fabricCanvas.off('mouse:down');
    fabricCanvas.off('mouse:move');
    fabricCanvas.off('mouse:up');

    switch (toolId) {
      case 'select':
        break;

      case 'freehand':
        fabricCanvas.isDrawingMode = true;
        fabricCanvas.freeDrawingBrush = new fabric.PencilBrush(fabricCanvas);
        fabricCanvas.freeDrawingBrush.color = activeColor;
        fabricCanvas.freeDrawingBrush.width = activeStrokeWidth;
        break;

      case 'highlighter':
        if (highlightMode === 'handsfree') {
          fabricCanvas.isDrawingMode = true;
          fabricCanvas.freeDrawingBrush = new fabric.PencilBrush(fabricCanvas);
          fabricCanvas.freeDrawingBrush.color = hexToRgba(activeColor, highlightOpacity);
          fabricCanvas.freeDrawingBrush.width = handsfreeHeight;
        } else if (highlightMode === 'rect') {
          setupRectHighlightDrag();
        } else {
          setupRulerHighlightDrag();
        }
        break;

      case 'arrow':
        setupArrowDrag();
        break;

      case 'rectangle':
        setupBoxDrag();
        break;

      case 'circle':
        setupCircleDrag();
        break;

      case 'blur':
      case 'pixelate':
        if (redactMode === 'handsfree') {
          fabricCanvas.isDrawingMode = true;
          fabricCanvas.freeDrawingBrush = new fabric.PencilBrush(fabricCanvas);
          fabricCanvas.freeDrawingBrush.color = getRedactBrushColor();
          fabricCanvas.freeDrawingBrush.width = redactHandsfreeHeight;
        } else if (redactMode === 'ruler') {
          setupRedactRulerDrag();
        } else {
          setupRedactDrag();
        }
        break;

      case 'text':
      case 'callout':
        fabricCanvas.on('mouse:down', (e) => {
          if (e.target) return;
          addShape(toolId, e);
        });
        break;
    }
  }

  function setupRulerHighlightDrag() {
    fabricCanvas.on('mouse:down', (opt) => {
      if (opt.target) return;
      const p = fabricCanvas.getPointer(opt.e);
      const anchorClient = { x: opt.e.clientX, y: opt.e.clientY };
      lastRulerClientPos = anchorClient;
      const angle = rulerAngle;
      const width = rulerWidth;
      const height = rulerHeight;

      const preview = new fabric.Rect({
        left: p.x,
        top: p.y,
        width: 2,
        height,
        angle,
        originX: 'center',
        originY: 'center',
        fill: hexToRgba(activeColor, highlightOpacity),
        strokeWidth: 0,
        rx: 2,
        ry: 2,
        selectable: false,
        evented: false,
        penaRole: 'highlight-rect'
      });

      dragState = {
        type: 'ruler',
        anchor: { x: p.x, y: p.y },
        anchorClient,
        angle,
        width,
        height,
        moved: false,
        maxDrag: 0,
        preview
      };
      syncRulerGuideGeometry();
      isRestoringHistory = true;
      fabricCanvas.add(preview);
      isRestoringHistory = false;
    });

    fabricCanvas.on('mouse:move', (opt) => {
      if (!dragState || dragState.type !== 'ruler') return;
      const p = fabricCanvas.getPointer(opt.e);
      const rad = (dragState.angle * Math.PI) / 180;
      const ux = Math.cos(rad);
      const uy = Math.sin(rad);
      const halfW = dragState.width / 2;

      const rawProj = (p.x - dragState.anchor.x) * ux + (p.y - dragState.anchor.y) * uy;
      const clampedProj = Math.max(-halfW, Math.min(halfW, rawProj));
      const absProj = Math.abs(clampedProj);
      if (absProj >= 4) dragState.moved = true;
      dragState.maxDrag = Math.max(dragState.maxDrag, absProj);

      const mid = clampedProj / 2;
      dragState.preview.set({
        left: dragState.anchor.x + mid * ux,
        top: dragState.anchor.y + mid * uy,
        width: Math.max(2, absProj),
        height: dragState.height,
        angle: dragState.angle
      });
      fabricCanvas.renderAll();
    });

    fabricCanvas.on('mouse:up', () => {
      if (!dragState || dragState.type !== 'ruler') return;
      const { preview, anchor, width, height, angle, moved, maxDrag } = dragState;
      if (!moved || maxDrag < 6) {
        preview.set({ left: anchor.x, top: anchor.y, width, height, angle });
      }
      preview.set({ selectable: true, evented: true });
      preview.setCoords();
      dragState = null;
      syncRulerGuideGeometry();
      fabricCanvas.renderAll();
      pushHistory();
    });
  }

  function setupRectHighlightDrag() {
    fabricCanvas.on('mouse:down', (opt) => {
      if (opt.target) return;
      const p = fabricCanvas.getPointer(opt.e);
      const preview = new fabric.Rect({
        left: p.x,
        top: p.y,
        width: 1,
        height: 1,
        fill: hexToRgba(activeColor, highlightOpacity),
        strokeWidth: 0,
        rx: rectHighlightRadius,
        ry: rectHighlightRadius,
        selectable: false,
        evented: false,
        penaRole: 'highlight-rect'
      });
      dragState = { type: 'hl-rect', start: { x: p.x, y: p.y }, preview };
      isRestoringHistory = true;
      fabricCanvas.add(preview);
      isRestoringHistory = false;
    });

    fabricCanvas.on('mouse:move', (opt) => {
      if (!dragState || dragState.type !== 'hl-rect') return;
      const p = fabricCanvas.getPointer(opt.e);
      dragState.preview.set({
        left: Math.min(p.x, dragState.start.x),
        top: Math.min(p.y, dragState.start.y),
        width: Math.max(1, Math.abs(p.x - dragState.start.x)),
        height: Math.max(1, Math.abs(p.y - dragState.start.y)),
        rx: rectHighlightRadius,
        ry: rectHighlightRadius
      });
      fabricCanvas.renderAll();
    });

    fabricCanvas.on('mouse:up', () => {
      if (!dragState || dragState.type !== 'hl-rect') return;
      const rectObj = dragState.preview;
      if (rectObj.width < 6 && rectObj.height < 6) {
        rectObj.set({ width: 120, height: 32, rx: rectHighlightRadius, ry: rectHighlightRadius });
      }
      rectObj.set({ selectable: true, evented: true });
      rectObj.setCoords();
      dragState = null;
      fabricCanvas.renderAll();
      pushHistory();
    });
  }

  function setupBoxDrag() {
    fabricCanvas.on('mouse:down', (opt) => {
      const p = fabricCanvas.getPointer(opt.e);
      const preview = new fabric.Rect({
        left: p.x,
        top: p.y,
        width: 1,
        height: 1,
        fill: shapeFill ? hexToRgba(activeColor, 0.18) : 'transparent',
        stroke: activeColor,
        strokeWidth: activeStrokeWidth,
        strokeDashArray: shapeDashed ? [8, 5] : null,
        rx: boxCornerRadius,
        ry: boxCornerRadius,
        selectable: false,
        evented: false
      });
      dragState = { type: 'box', start: p, preview };
      isRestoringHistory = true;
      fabricCanvas.add(preview);
      isRestoringHistory = false;
    });

    fabricCanvas.on('mouse:move', (opt) => {
      if (!dragState || dragState.type !== 'box') return;
      const p = fabricCanvas.getPointer(opt.e);
      let w = Math.abs(p.x - dragState.start.x);
      let h = Math.abs(p.y - dragState.start.y);
      if (opt.e?.shiftKey) {
        const s = Math.max(w, h);
        w = s;
        h = s;
      }
      dragState.preview.set({
        left: p.x < dragState.start.x ? dragState.start.x - w : dragState.start.x,
        top: p.y < dragState.start.y ? dragState.start.y - h : dragState.start.y,
        width: Math.max(1, w),
        height: Math.max(1, h)
      });
      fabricCanvas.renderAll();
    });

    fabricCanvas.on('mouse:up', () => {
      if (!dragState || dragState.type !== 'box') return;
      const obj = dragState.preview;
      if (obj.width < 8 && obj.height < 8) {
        obj.set({ width: 130, height: 80 });
      }
      obj.set({ selectable: true, evented: true });
      obj.setCoords();
      dragState = null;
      fabricCanvas.renderAll();
      pushHistory();
    });
  }

  function setupCircleDrag() {
    fabricCanvas.on('mouse:down', (opt) => {
      const p = fabricCanvas.getPointer(opt.e);
      const preview = new fabric.Ellipse({
        left: p.x,
        top: p.y,
        rx: 1,
        ry: 1,
        fill: shapeFill ? hexToRgba(activeColor, 0.18) : 'transparent',
        stroke: activeColor,
        strokeWidth: activeStrokeWidth,
        strokeDashArray: shapeDashed ? [8, 5] : null,
        selectable: false,
        evented: false
      });
      dragState = { type: 'circle', start: p, preview };
      isRestoringHistory = true;
      fabricCanvas.add(preview);
      isRestoringHistory = false;
    });

    fabricCanvas.on('mouse:move', (opt) => {
      if (!dragState || dragState.type !== 'circle') return;
      const p = fabricCanvas.getPointer(opt.e);
      let w = Math.abs(p.x - dragState.start.x);
      let h = Math.abs(p.y - dragState.start.y);
      if (opt.e?.shiftKey) {
        const s = Math.max(w, h);
        w = s;
        h = s;
      }
      dragState.preview.set({
        left: p.x < dragState.start.x ? dragState.start.x - w : dragState.start.x,
        top: p.y < dragState.start.y ? dragState.start.y - h : dragState.start.y,
        rx: Math.max(1, w / 2),
        ry: Math.max(1, h / 2)
      });
      fabricCanvas.renderAll();
    });

    fabricCanvas.on('mouse:up', () => {
      if (!dragState || dragState.type !== 'circle') return;
      const obj = dragState.preview;
      if (obj.rx < 5 && obj.ry < 5) {
        obj.set({ rx: 45, ry: 45 });
      }
      obj.set({ selectable: true, evented: true });
      obj.setCoords();
      dragState = null;
      fabricCanvas.renderAll();
      pushHistory();
    });
  }

  function setupArrowDrag() {
    fabricCanvas.on('mouse:down', (opt) => {
      const p = fabricCanvas.getPointer(opt.e);
      const line = new fabric.Line([p.x, p.y, p.x, p.y], {
        stroke: activeColor,
        strokeWidth: activeStrokeWidth,
        strokeDashArray: shapeDashed ? [8, 5] : null,
        selectable: false,
        evented: false
      });
      const headSize = Math.max(12, activeStrokeWidth * 3.5);
      const head = new fabric.Triangle({
        width: headSize,
        height: headSize,
        fill: activeColor,
        left: p.x,
        top: p.y,
        angle: 90,
        originX: 'center',
        originY: 'center',
        selectable: false,
        evented: false
      });
      dragState = { type: 'arrow', start: p, line, head, headSize };
      isRestoringHistory = true;
      fabricCanvas.add(line, head);
      isRestoringHistory = false;
    });

    fabricCanvas.on('mouse:move', (opt) => {
      if (!dragState || dragState.type !== 'arrow') return;
      let p = fabricCanvas.getPointer(opt.e);
      if (opt.e?.shiftKey) {
        const dx = p.x - dragState.start.x;
        const dy = p.y - dragState.start.y;
        const dist = Math.hypot(dx, dy);
        const snapped = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
        p = { x: dragState.start.x + Math.cos(snapped) * dist, y: dragState.start.y + Math.sin(snapped) * dist };
      }
      const dx = p.x - dragState.start.x;
      const dy = p.y - dragState.start.y;
      const angleDeg = Math.atan2(dy, dx) * (180 / Math.PI) + 90;
      dragState.line.set({ x2: p.x, y2: p.y });
      dragState.head.set({ left: p.x, top: p.y, angle: angleDeg });
      fabricCanvas.renderAll();
    });

    fabricCanvas.on('mouse:up', () => {
      if (!dragState || dragState.type !== 'arrow') return;
      const { start, line, head, headSize } = dragState;
      let x2 = line.x2;
      let y2 = line.y2;
      if (Math.hypot(x2 - start.x, y2 - start.y) < 10) {
        x2 = start.x + 110;
        y2 = start.y;
      }
      isRestoringHistory = true;
      fabricCanvas.remove(line, head);
      isRestoringHistory = false;

      const dx = x2 - start.x;
      const dy = y2 - start.y;
      const len = Math.hypot(dx, dy);
      const angleDeg = Math.atan2(dy, dx) * (180 / Math.PI);
      const finalLine = new fabric.Line([0, 0, Math.max(1, len - headSize * 0.4), 0], {
        stroke: activeColor,
        strokeWidth: activeStrokeWidth,
        strokeDashArray: shapeDashed ? [8, 5] : null,
        originX: 'left',
        originY: 'center'
      });
      const finalHead = new fabric.Triangle({
        width: headSize,
        height: headSize,
        fill: activeColor,
        left: len,
        top: 0,
        angle: 90,
        originX: 'center',
        originY: 'center'
      });
      const arrowGroup = new fabric.Group([finalLine, finalHead], {
        left: start.x,
        top: start.y,
        originX: 'left',
        originY: 'center',
        angle: angleDeg
      });
      dragState = null;
      fabricCanvas.add(arrowGroup);
      fabricCanvas.renderAll();
    });
  }

  // ========== REDACT INTERACTION HANDLERS (Rectangle, Ruler, Handsfree) ==========
  function setupRedactDrag() {
    fabricCanvas.on('mouse:down', (opt) => {
      const p = fabricCanvas.getPointer(opt.e);
      const box = new fabric.Rect({
        left: p.x,
        top: p.y,
        width: 1,
        height: 1,
        fill: 'rgba(15, 23, 42, 0.35)',
        stroke: redactStyle === 'blur' ? '#38bdf8' : '#f59e0b',
        strokeWidth: 1.5,
        strokeDashArray: [4, 4],
        rx: redactRectRadius,
        ry: redactRectRadius,
        selectable: false,
        evented: false
      });
      dragState = { type: 'redact', start: p, preview: box };
      isRestoringHistory = true;
      fabricCanvas.add(box);
      isRestoringHistory = false;
    });

    fabricCanvas.on('mouse:move', (opt) => {
      if (!dragState || dragState.type !== 'redact') return;
      const p = fabricCanvas.getPointer(opt.e);
      dragState.preview.set({
        left: Math.min(p.x, dragState.start.x),
        top: Math.min(p.y, dragState.start.y),
        width: Math.max(1, Math.abs(p.x - dragState.start.x)),
        height: Math.max(1, Math.abs(p.y - dragState.start.y)),
        rx: redactRectRadius,
        ry: redactRectRadius
      });
      fabricCanvas.renderAll();
    });

    fabricCanvas.on('mouse:up', () => {
      if (!dragState || dragState.type !== 'redact') return;
      const box = dragState.preview;
      const left = box.left;
      const top = box.top;
      let width = box.width;
      let height = box.height;
      if (width < 10 || height < 10) {
        width = 140;
        height = 36;
      }
      isRestoringHistory = true;
      fabricCanvas.remove(box);
      isRestoringHistory = false;
      dragState = null;

      createRedactionObject(left + width / 2, top + height / 2, width, height, 0, redactRectRadius);
    });
  }

  function setupRedactRulerDrag() {
    fabricCanvas.on('mouse:down', (opt) => {
      const p = fabricCanvas.getPointer(opt.e);
      const anchorClient = { x: opt.e.clientX, y: opt.e.clientY };
      lastRulerClientPos = anchorClient;
      const angle = redactAngle;
      const width = redactWidth;
      const height = redactHeight;

      const preview = new fabric.Rect({
        left: p.x,
        top: p.y,
        width: 2,
        height,
        angle,
        originX: 'center',
        originY: 'center',
        fill: 'rgba(15, 23, 42, 0.4)',
        stroke: redactStyle === 'blur' ? '#38bdf8' : '#f59e0b',
        strokeWidth: 1.5,
        strokeDashArray: [4, 4],
        selectable: false,
        evented: false
      });

      dragState = {
        type: 'redact-ruler',
        anchor: { x: p.x, y: p.y },
        anchorClient,
        angle,
        width,
        height,
        moved: false,
        maxDrag: 0,
        preview
      };
      syncRulerGuideGeometry();
      isRestoringHistory = true;
      fabricCanvas.add(preview);
      isRestoringHistory = false;
    });

    fabricCanvas.on('mouse:move', (opt) => {
      if (!dragState || dragState.type !== 'redact-ruler') return;
      const p = fabricCanvas.getPointer(opt.e);
      const rad = (dragState.angle * Math.PI) / 180;
      const ux = Math.cos(rad);
      const uy = Math.sin(rad);
      const halfW = dragState.width / 2;

      const rawProj = (p.x - dragState.anchor.x) * ux + (p.y - dragState.anchor.y) * uy;
      const clampedProj = Math.max(-halfW, Math.min(halfW, rawProj));
      const absProj = Math.abs(clampedProj);
      if (absProj >= 4) dragState.moved = true;
      dragState.maxDrag = Math.max(dragState.maxDrag, absProj);

      const mid = clampedProj / 2;
      dragState.preview.set({
        left: dragState.anchor.x + mid * ux,
        top: dragState.anchor.y + mid * uy,
        width: Math.max(2, absProj),
        height: dragState.height,
        angle: dragState.angle
      });
      fabricCanvas.renderAll();
    });

    fabricCanvas.on('mouse:up', () => {
      if (!dragState || dragState.type !== 'redact-ruler') return;
      const { preview, anchor, width, height, angle, moved, maxDrag } = dragState;
      const cx = (!moved || maxDrag < 6) ? anchor.x : preview.left;
      const cy = (!moved || maxDrag < 6) ? anchor.y : preview.top;
      const finalW = (!moved || maxDrag < 6) ? width : preview.width;
      const finalH = height;

      isRestoringHistory = true;
      fabricCanvas.remove(preview);
      isRestoringHistory = false;
      dragState = null;
      syncRulerGuideGeometry();

      createRedactionObject(cx, cy, finalW, finalH, angle, 2);
    });
  }

  function traceRoundedRectPath(ctx, w, h, r) {
    const rad = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(rad, 0);
    ctx.lineTo(w - rad, 0);
    ctx.quadraticCurveTo(w, 0, w, rad);
    ctx.lineTo(w, h - rad);
    ctx.quadraticCurveTo(w, h, w - rad, h);
    ctx.lineTo(rad, h);
    ctx.quadraticCurveTo(0, h, 0, h - rad);
    ctx.lineTo(0, rad);
    ctx.quadraticCurveTo(0, 0, rad, 0);
    ctx.closePath();
  }

  function renderRedactedPatch(bgImg, cx, cy, width, height, angleDeg = 0, cornerRadius = 0) {
    const w = Math.max(2, Math.round(width));
    const h = Math.max(2, Math.round(height));
    const rad = (angleDeg * Math.PI) / 180;

    // Sample upright patch centered at (cx, cy) with inverse rotation
    const pad = redactStyle === 'blur' ? Math.ceil(redactBlurRadius * 2) : 0;
    const sample = document.createElement('canvas');
    sample.width = w + pad * 2;
    sample.height = h + pad * 2;
    const sctx = sample.getContext('2d');
    sctx.save();
    sctx.translate(sample.width / 2, sample.height / 2);
    sctx.rotate(-rad);
    sctx.translate(-cx, -cy);
    sctx.drawImage(bgImg, 0, 0);
    sctx.restore();

    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');

    if (cornerRadius > 0) {
      traceRoundedRectPath(ctx, w, h, cornerRadius);
      ctx.clip();
    }

    if (redactStyle === 'blur') {
      const blurred = document.createElement('canvas');
      blurred.width = sample.width;
      blurred.height = sample.height;
      const bctx = blurred.getContext('2d');
      bctx.filter = `blur(${Math.max(2, redactBlurRadius)}px)`;
      bctx.drawImage(sample, 0, 0);
      ctx.drawImage(blurred, pad, pad, w, h, 0, 0, w, h);
    } else {
      // Pixelate
      const pixelSize = Math.max(4, Math.min(36, Math.round(redactBlockSize)));
      const smallW = Math.max(1, Math.ceil(w / pixelSize));
      const smallH = Math.max(1, Math.ceil(h / pixelSize));
      const small = document.createElement('canvas');
      small.width = smallW;
      small.height = smallH;
      small.getContext('2d').drawImage(sample, 0, 0, w, h, 0, 0, smallW, smallH);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(small, 0, 0, smallW, smallH, 0, 0, w, h);
    }

    return out;
  }

  function createRedactionObject(cx, cy, width, height, angleDeg = 0, cornerRadius = 4) {
    if (redactStyle === 'solid') {
      const block = new fabric.Rect({
        left: cx,
        top: cy,
        width: Math.max(2, width),
        height: Math.max(2, height),
        angle: angleDeg,
        originX: 'center',
        originY: 'center',
        fill: getRedactSolidColor(),
        stroke: 'rgba(255, 255, 255, 0.14)',
        strokeWidth: 1,
        rx: cornerRadius,
        ry: cornerRadius,
        penaRole: 'redact-solid'
      });
      fabricCanvas.add(block);
      fabricCanvas.renderAll();
      return;
    }

    try {
      const bgImg = fabricCanvas.backgroundImage?._element;
      if (bgImg) {
        const patch = renderRedactedPatch(bgImg, cx, cy, width, height, angleDeg, cornerRadius);
        const dataUrl = patch.toDataURL('image/png');
        fabric.Image.fromURL(dataUrl, (imgObj) => {
          imgObj.set({
            left: cx,
            top: cy,
            angle: angleDeg,
            originX: 'center',
            originY: 'center'
          });
          fabricCanvas.add(imgObj);
          fabricCanvas.renderAll();
        });
        return;
      }
    } catch (err) {
      if (typeof Logger !== 'undefined') Logger.warn('[ScreenshotManager] Redact patch fallback to solid:', err);
    }

    // Fallback solid block
    const block = new fabric.Rect({
      left: cx,
      top: cy,
      width,
      height,
      angle: angleDeg,
      originX: 'center',
      originY: 'center',
      fill: getRedactSolidColor(),
      stroke: '#334155',
      strokeWidth: 1,
      rx: cornerRadius,
      ry: cornerRadius,
      penaRole: 'redact-solid'
    });
    fabricCanvas.add(block);
    fabricCanvas.renderAll();
  }

  /**
   * Add click-placed shapes (Callout & Text)
   */
  function addShape(shapeType, event) {
    if (!fabricCanvas) return;
    const pointer = fabricCanvas.getPointer(event.e);

    switch (shapeType) {
      case 'callout': {
        const num = String(calloutCounter++);
        const r = Math.max(12, calloutRadius);
        const badge = new fabric.Circle({
          radius: r,
          fill: activeColor,
          stroke: '#ffffff',
          strokeWidth: 2,
          originX: 'center',
          originY: 'center'
        });
        const label = new fabric.Text(num, {
          fontSize: Math.round(r * 1.05),
          fontWeight: 'bold',
          fill: '#ffffff',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          originX: 'center',
          originY: 'center'
        });
        const callout = new fabric.Group([badge, label], {
          left: pointer.x,
          top: pointer.y,
          originX: 'center',
          originY: 'center'
        });
        fabricCanvas.add(callout);
        fabricCanvas.setActiveObject(callout);
        renderContextualToolSubbar();
        break;
      }

      case 'text': {
        const text = new fabric.IText('Label', {
          left: pointer.x,
          top: pointer.y,
          fontSize: Math.max(12, textFontSize),
          fill: activeColor,
          backgroundColor: textPillBg ? 'rgba(15, 23, 42, 0.86)' : '',
          padding: textPillBg ? 6 : 2,
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          fontWeight: textBold ? 'bold' : 'normal'
        });
        fabricCanvas.add(text);
        fabricCanvas.setActiveObject(text);
        text.enterEditing();
        text.selectAll();
        break;
      }
    }

    fabricCanvas.renderAll();
  }

  /**
   * Add a redaction/blur block to hide sensitive info
   */
  function applyEffect(effectType, event) {
    if (!fabricCanvas) return;
    const pointer = fabricCanvas.getPointer(event.e);
    const block = new fabric.Rect({
      left: pointer.x,
      top: pointer.y,
      width: 140,
      height: 36,
      fill: effectType === 'blur' ? 'rgba(17, 24, 39, 0.92)' : 'rgba(31, 41, 55, 0.96)',
      stroke: '#4b5563',
      strokeWidth: 1,
      rx: 4,
      ry: 4
    });
    fabricCanvas.add(block);
    fabricCanvas.setActiveObject(block);
    fabricCanvas.renderAll();
  }

  async function cleanupActiveDraft() {
    if (!activeDraftId) return;
    const id = activeDraftId;
    const src = activeDraftStorage;
    activeDraftId = null;
    activeDraftStorage = null;
    try {
      if (chrome.storage?.session) {
        await chrome.storage.session.remove(`penaScreenshotDraft_${id}`);
      }
    } catch (_) {}
    try {
      if (src === 'idb' && typeof LocalDb !== 'undefined' && typeof LocalDb.deleteScreenshotDraft === 'function') {
        await LocalDb.deleteScreenshotDraft(id);
      }
    } catch (_) {}
  }

  /**
   * Save annotated screenshot
   */
  async function saveAnnotatedScreenshot(options = {}) {
    if (!fabricCanvas || !capturedImage) return null;

    // Open Side Panel synchronously within user gesture BEFORE awaiting encoding/storage (AGENTS.md Rule 3)
    if (options.openSidepanel !== false) {
      try {
        if (chrome.storage?.session) {
          chrome.storage.session.set({ penaPendingSidepanelTab: 'captured' }).catch(() => {});
        }
        chrome.runtime.sendMessage({
          type: 'OPEN_SIDEPANEL',
          tab: 'captured',
          payload: { url: capturedImage.url }
        }).catch(() => {});
      } catch (_) {}
    }

    try {
      const finalDataUrl = fabricCanvas.toDataURL({
        format: 'jpeg',
        quality: JPEG_QUALITY
      });
      const pngDataUrl = fabricCanvas.toDataURL({ format: 'png' });

      const img = await dataUrlToImage(finalDataUrl);
      const thumbnailCanvas = document.createElement('canvas');
      thumbnailCanvas.width = Math.max(1, Math.round(img.width * 0.1));
      thumbnailCanvas.height = Math.max(1, Math.round(img.height * 0.1));
      thumbnailCanvas.getContext('2d').drawImage(img, 0, 0, thumbnailCanvas.width, thumbnailCanvas.height);
      const thumbnailDataUrl = thumbnailCanvas.toDataURL('image/jpeg', 0.5);

      const layerId = capturedImage.layerId || 'default';
      const overwriteKey = !options.saveAsCopy && capturedImage.editingStorageKey ? capturedImage.editingStorageKey : null;
      const shotId = overwriteKey && capturedImage.editingId
        ? capturedImage.editingId
        : `screenshot_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      const screenshotData = {
        id: shotId,
        title: capturedImage.title || '',
        dataUrl: finalDataUrl,
        thumbnail: thumbnailDataUrl,
        annotations: fabricCanvas.toJSON(),
        timestamp: overwriteKey && capturedImage.originalTimestamp ? capturedImage.originalTimestamp : Date.now(),
        updatedAt: Date.now(),
        url: capturedImage.url,
        bounds: capturedImage.bounds,
        captureMode: capturedImage.captureMode || 'region',
        width: img.width,
        height: img.height,
        layerId
      };

      const savedKey = await saveToStorage(screenshotData, overwriteKey);
      await cleanupActiveDraft();
      await copyToClipboard(pngDataUrl);

      // Update active editing reference so subsequent Save updates in place instead of duplicating
      capturedImage.editingStorageKey = savedKey;
      capturedImage.editingId = shotId;
      capturedImage.originalTimestamp = screenshotData.timestamp;
      document.body.dataset.penaStudioSavedKey = savedKey;
      document.body.dataset.penaStudioSavedId = shotId;

      const saveBtn = document.querySelector('#exl-studio-toolbar button[data-studio-action="save"]');
      if (saveBtn) {
        saveBtn.textContent = '💾 Update';
        saveBtn.title = 'Overwrite saved screenshot';
      }

      showSuccessToast(overwriteKey ? 'Screenshot updated & copied to clipboard' : 'Screenshot saved to Shots & copied to clipboard');

      if (typeof PenaV2 !== 'undefined') {
        PenaV2.recordCapability?.('moment-captured');
        PenaV2.recordCapability?.('capture-mode', { mode: screenshotData.captureMode });
      }

      if (options.openSidepanel !== false) {
        try {
          chrome.runtime.sendMessage({
            type: 'SIDEPANEL_FOCUS',
            tab: 'captured',
            payload: { justSavedId: screenshotData.id, url: screenshotData.url }
          }).catch(() => {});
        } catch (_) {}
      }

      return { id: shotId, storageKey: savedKey };
    } catch (error) {
      if (typeof Logger !== 'undefined') {
        Logger.error('[ScreenshotStudio] Save failed:', error);
      }
      showWarningToast('Failed to save screenshot: ' + (error?.message || 'Storage error'));
      return null;
    }
  }

  /**
   * Save screenshot to chrome.storage
   * @param {Object} screenshotData - Screenshot data
   */
  async function saveToStorage(screenshotData, explicitStorageKey = null) {
    try {
      const urlHash = (screenshotData.url || '').substring(0, 50).replace(/[^a-zA-Z0-9]/g, '_');
      const storageKey = explicitStorageKey || `exl_screenshots_v1_${screenshotData.layerId}_${urlHash}_${screenshotData.id}`;
      await chrome.storage.local.set({ [storageKey]: screenshotData });

      if (typeof Logger !== 'undefined') {
        Logger.info('[ScreenshotStudio] Screenshot saved:', storageKey);
      }
      return storageKey;
    } catch (error) {
      if (typeof Logger !== 'undefined') {
        Logger.error('[ScreenshotStudio] Storage save failed:', error);
      }
      throw error;
    }
  }

  /**
   * Copy image to clipboard
   * @param {string} dataUrl - Image data URL
   */
  async function copyToClipboard(dataUrl) {
    try {
      // Convert data URL to blob synchronously (zero network requests)
      const blob = decodeImageDataUrlToBlob(dataUrl);

      // Copy to clipboard
      await navigator.clipboard.write([
        new ClipboardItem({ [blob.type || 'image/png']: blob })
      ]);

      if (typeof Logger !== 'undefined') {
        Logger.info('[ScreenshotManager] Image copied to clipboard');
      }

    } catch (error) {
      if (typeof Logger !== 'undefined') {
        Logger.warn('[ScreenshotManager] Clipboard copy failed:', error);
      }
      // Non-critical error, continue
    }
  }

  /**
   * Close annotation UI (and close the dedicated studio tab when user cancels/exits)
   */
  function closeAnnotationUI(closeTab = false) {
    if (studioKeydownHandler) {
      document.removeEventListener('keydown', studioKeydownHandler, true);
      studioKeydownHandler = null;
    }
    if (annotationModal) {
      annotationModal.removeEventListener('wheel', handleHighlightWheel);
      annotationModal.removeEventListener('mousemove', handleRulerMouseMove);
      if (annotationModal.parentNode) {
        annotationModal.parentNode.removeChild(annotationModal);
      }
    }
    lastRulerClientPos = null;
    annotationModal = null;
    studioShortcutsEl = null;
    highlightSubBar = null;
    highlightControlsWrap = null;
    highlightHintEl = null;
    redactSubBar = null;
    redactControlsWrap = null;
    redactHintEl = null;
    redactReadoutEl = null;
    toolSubBar = null;
    undoBtnEl = null;
    redoBtnEl = null;
    colorInputEl = null;
    widthSelectEl = null;
    swatchButtons = [];
    rulerGuideEl = null;
    rulerAngleLabel = null;
    canvasContainerEl = null;
    dragState = null;
    fabricCanvas = null;
    capturedImage = null;
    cleanupActiveDraft().catch(() => {});
    if (closeTab && typeof window !== 'undefined' && typeof window.close === 'function') {
      setTimeout(() => {
        try { window.close(); } catch (_) {}
      }, 60);
    }
  }

  /**
   * Show warning toast
   * @param {string} message - Warning message
   */
  function showWarningToast(message) {
    const toast = document.createElement('div');
    toast.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: #ff6b6b;
      color: white;
      padding: 12px 24px;
      border-radius: 4px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.2);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 14px;
      z-index: 2147483647;
      animation: exl-hl-slide-in-right 0.22s cubic-bezier(0.16, 1, 0.3, 1);
    `;
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.textContent = message;
    toast.dataset.penaToast = 'true';
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.style.animation = 'exl-hl-slide-out-right 0.2s cubic-bezier(0.4, 0, 1, 1)';
      setTimeout(() => {
        if (toast.parentNode) {
          toast.parentNode.removeChild(toast);
        }
      }, 300);
    }, 3000);
  }

  /**
   * Show success toast
   * @param {string} message - Success message
   */
  function showSuccessToast(message) {
    const toast = document.createElement('div');
    toast.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: #51cf66;
      color: white;
      padding: 12px 24px;
      border-radius: 4px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.2);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 14px;
      z-index: 2147483647;
      animation: exl-hl-slide-in-right 0.22s cubic-bezier(0.16, 1, 0.3, 1);
    `;
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.textContent = message;
    toast.dataset.penaToast = 'true';
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.style.animation = 'exl-hl-slide-out-right 0.2s cubic-bezier(0.4, 0, 1, 1)';
      setTimeout(() => {
        if (toast.parentNode) {
          toast.parentNode.removeChild(toast);
        }
      }, 300);
    }, 3000);
  }

  /**
   * Cleanup function
   */
  function cleanup() {
    closeAnnotationUI(false);
  }

  function openSavedScreenshotForEdit(item) {
    if (!item || !item.dataUrl) return false;
    closeAnnotationUI(false);
    capturedImage = {
      dataUrl: item.dataUrl,
      bounds: item.bounds || { left: 0, top: 0, width: item.width || 800, height: item.height || 600 },
      timestamp: Date.now(),
      originalTimestamp: item.timestamp || Date.now(),
      url: item.url || window.location.href,
      devicePixelRatio: 1,
      captureMode: item.captureMode || 'region',
      title: item.title || '',
      layerId: item.layerId || 'default',
      editingId: item.id || null,
      editingStorageKey: item.key || null
    };
    openAnnotationUI();
    return true;
  }

  function showStudioError(msg) {
    const loadingEl = document.getElementById('pena-studio-loading');
    const errEl = document.getElementById('pena-studio-error');
    if (loadingEl) loadingEl.classList.add('hidden');
    if (errEl) {
      errEl.textContent = msg;
      errEl.classList.remove('hidden');
    }
  }

  async function bootStudioPage() {
    const loadingEl = document.getElementById('pena-studio-loading');
    try {
      const params = new URLSearchParams(window.location.search);
      const editKey = params.get('editKey');
      const draftId = params.get('draft');
      const src = params.get('src') || 'session';

      if (editKey) {
        if (!editKey.startsWith('exl_screenshots_v1_')) {
          showStudioError('Invalid screenshot key.');
          return;
        }
        const res = await chrome.storage.local.get([editKey]);
        const item = res?.[editKey];
        if (!item || !item.dataUrl) {
          showStudioError('Saved screenshot could not be found.');
          return;
        }
        if (loadingEl) loadingEl.classList.add('hidden');
        document.title = `Edit Screenshot — ${item.title || 'Pena Studio'}`;
        openSavedScreenshotForEdit({ ...item, key: editKey });
        return;
      }

      if (draftId) {
        let draft = null;
        if (src === 'session' && chrome.storage?.session) {
          const res = await chrome.storage.session.get([`penaScreenshotDraft_${draftId}`]);
          draft = res?.[`penaScreenshotDraft_${draftId}`] || null;
        }
        if (!draft && typeof LocalDb !== 'undefined' && typeof LocalDb.getScreenshotDraft === 'function') {
          draft = await LocalDb.getScreenshotDraft(draftId).catch(() => null);
        }
        if (!draft || !draft.dataUrl) {
          showStudioError('Captured screenshot draft expired or could not be loaded.');
          return;
        }
        activeDraftId = draftId;
        activeDraftStorage = src;
        capturedImage = {
          dataUrl: draft.dataUrl,
          bounds: draft.bounds || { left: 0, top: 0, width: 800, height: 600 },
          timestamp: draft.timestamp || Date.now(),
          originalTimestamp: draft.originalTimestamp || draft.timestamp || Date.now(),
          url: draft.url || '',
          devicePixelRatio: draft.devicePixelRatio || 1,
          captureMode: draft.captureMode || 'region',
          title: draft.title || '',
          layerId: draft.layerId || 'default',
          editingId: draft.editingId || null,
          editingStorageKey: draft.editingStorageKey || null
        };
        if (loadingEl) loadingEl.classList.add('hidden');
        openAnnotationUI();
        // Clean up temporary draft shortly after Fabric finishes reading it
        setTimeout(() => { cleanupActiveDraft().catch(() => {}); }, 2500);
        return;
      }

      showStudioError('No screenshot specified. Capture a screenshot or click Edit on any saved shot in the Pena Side Panel.');
    } catch (err) {
      showStudioError('Could not initialize Screenshot Studio: ' + (err?.message || 'Unknown error'));
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { bootStudioPage(); });
  } else {
    bootStudioPage();
  }

  return {
    openAnnotationUI,
    closeAnnotationUI,
    openSavedScreenshotForEdit,
    saveAnnotatedScreenshot,
    cleanup
  };
})();
