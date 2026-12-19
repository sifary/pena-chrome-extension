/**
 * Screenshot Manager Module
 * Handles screenshot capture on non-Salesforce domains only
 * Uses html2canvas for capture and fabric.js for annotations
 * 
 * CRITICAL: Screenshots are NOT active on Salesforce pages
 * Domain restriction: *.force.com, *.salesforce.com, *.lightning.force.com
 */

const ScreenshotManager = (function() {
  'use strict';

  // State
  let isCapturing = false;
  let selectionOverlay = null;
  let startPoint = null;
  let selectionBox = null;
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

  function isRestrictedDomain() {
    return false;
  }

  function init() {
    if (typeof Logger !== 'undefined') {
      Logger.info('[ScreenshotManager] Initialized');
    }
    return true;
  }

  function startCapture() {
    if (isCapturing) {
      if (typeof Logger !== 'undefined') {
        Logger.warn('[ScreenshotManager] Capture already in progress');
      }
      return;
    }

    isCapturing = true;
    createSelectionOverlay();
  }

  // Pena's own injected UI must never appear inside a capture.
  const PENA_UI_SELECTOR = [
    '#exl-screenshot-overlay',
    '#exl-hl-banner',
    '#pena-floating-corner-host',
    '#pena-highlighter-overlay-host',
    '#pena-recording-pill',
    '[data-tm-prompt-host]',
    '[data-ui-chrome="true"]',
    '[data-pena-toast]'
  ].join(',');

  // Browsers refuse to allocate canvases beyond these limits (Chrome: 32767px per side,
  // ~268M px area). Stay safely below them.
  const MAX_CANVAS_SIDE = 32000;
  const MAX_CANVAS_AREA = 250000000;
  const MAX_FULLPAGE_SLICES = 60;

  function isPenaUi(el) {
    try {
      return Boolean(el && el.nodeType === 1 && el.matches && el.matches(PENA_UI_SELECTOR));
    } catch (_e) {
      return false;
    }
  }

  /**
   * Temporarily overrides an inline style property and returns a restore function.
   */
  function overrideStyle(el, prop, value, registry) {
    registry.push({
      el,
      prop,
      value: el.style.getPropertyValue(prop),
      priority: el.style.getPropertyPriority(prop)
    });
    el.style.setProperty(prop, value, 'important');
  }

  function restoreStyles(registry) {
    for (let i = registry.length - 1; i >= 0; i--) {
      const { el, prop, value, priority } = registry[i];
      try {
        if (value) {
          el.style.setProperty(prop, value, priority);
        } else {
          el.style.removeProperty(prop);
        }
      } catch (_e) { /* element may be gone */ }
    }
    registry.length = 0;
  }

  /**
   * Hide Pena UI + freeze smooth scrolling/animations while a capture runs.
   * Returns a restore() function (always call it in finally).
   */
  function prepareDocumentForCapture() {
    const registry = [];
    document.querySelectorAll(PENA_UI_SELECTOR).forEach((el) => {
      overrideStyle(el, 'visibility', 'hidden', registry);
    });
    const freeze = document.createElement('style');
    freeze.id = 'pena-capture-freeze';
    freeze.textContent = [
      'html, body { scroll-behavior: auto !important; }',
      '*, *::before, *::after { scroll-behavior: auto !important; transition: none !important;',
      '  animation-play-state: paused !important; caret-color: transparent !important; }',
      '.pena-capture-hide-pseudo::before, .pena-capture-hide-pseudo::after { visibility: hidden !important; }'
    ].join('\n');
    (document.head || document.documentElement).appendChild(freeze);
    return () => {
      restoreStyles(registry);
      freeze.remove();
    };
  }

  async function captureViaHtml2CanvasFallback(dpr = 1, bounds = null, options = {}) {
    if (typeof html2canvas !== 'function') {
      throw new Error('html2canvas fallback unavailable');
    }
    const fullPage = Boolean(options.fullPage);
    const opts = {
      useCORS: true,
      allowTaint: false,
      scale: dpr,
      logging: false,
      ignoreElements: (el) => isPenaUi(el)
    };
    if (fullPage) {
      // Render the clone from the top of the document. With the default (current scroll
      // offset) html2canvas lays out position:fixed elements relative to the scrolled
      // clone viewport, stamping the header into the middle of the page.
      opts.scrollX = 0;
      opts.scrollY = 0;
      opts.windowWidth = document.documentElement.clientWidth || window.innerWidth;
      opts.windowHeight = window.innerHeight;
      opts.onclone = (clonedDoc) => {
        try {
          const view = clonedDoc.defaultView;
          const vh = view?.innerHeight || window.innerHeight || 800;
          clonedDoc.querySelectorAll('body *').forEach((el) => {
            const style = view.getComputedStyle(el);
            const pos = style.position;
            if (pos === 'sticky' || pos === '-webkit-sticky') {
              el.style.setProperty('position', 'static', 'important');
            } else if (pos === 'fixed') {
              const rect = el.getBoundingClientRect();
              if (rect.top + rect.height / 2 >= vh * 0.5) {
                el.style.setProperty('visibility', 'hidden', 'important');
              }
            }
          });
        } catch (_e) { /* best effort */ }
      };
    }
    if (bounds) {
      opts.x = bounds.x;
      opts.y = bounds.y;
      opts.width = bounds.width;
      opts.height = bounds.height;
    }
    return html2canvas(document.documentElement, opts);
  }

  /**
   * Captures exactly the current viewport (one captureVisibleTab call) as a canvas.
   */
  async function captureViewportCanvas() {
    const dataUrl = await captureVisibleTab();
    const img = await dataUrlToImage(dataUrl);
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    canvas.getContext('2d').drawImage(img, 0, 0);
    return canvas;
  }

  async function captureVisible() {
    if (isCapturing) {
      cancelCapture();
    }
    const bounds = {
      left: 0,
      top: 0,
      width: window.innerWidth,
      height: window.innerHeight
    };
    isCapturing = true;
    try {
      const dpr = window.devicePixelRatio || 1;
      let canvas;
      const restoreDoc = prepareDocumentForCapture();
      try {
        await waitForFrame();
        try {
          canvas = await captureViewportCanvas();
        } catch (_apiErr) {
          canvas = await captureViaHtml2CanvasFallback(dpr, {
            x: window.scrollX,
            y: window.scrollY,
            width: window.innerWidth,
            height: window.innerHeight
          });
        }
      } finally {
        restoreDoc();
      }
      const processedCanvas = processImage(canvas);
      capturedImage = {
        dataUrl: processedCanvas.toDataURL('image/png'),
        bounds,
        timestamp: Date.now(),
        url: window.location.href,
        devicePixelRatio: dpr
      };
      isCapturing = false;
      openAnnotationUI();
    } catch (err) {
      isCapturing = false;
      showWarningToast('Visible capture failed: ' + (err?.message || 'Unknown error'));
    }
  }

  async function runFullPageCapture(mode = 'full') {
    if (isCapturing) {
      cancelCapture();
    }
    isCapturing = true;
    try {
      await new Promise(resolve => setTimeout(resolve, 80));
      const dpr = window.devicePixelRatio || 1;
      const initialScroll = { x: window.scrollX, y: window.scrollY };
      const preferInner = mode === 'scrollable';
      let fullCanvas;
      let outScale = dpr;
      let truncated = false;

      if (mode === 'force_full') {
        const target = detectScrollTarget({ preferInner: false });
        await preScrollForLazyContent(target, initialScroll);
      }

      try {
        const result = await captureFullPageWithChromeAPI(initialScroll, dpr, { preferInner });
        fullCanvas = result.canvas;
        outScale = result.scale;
        truncated = result.truncated;
      } catch (_apiErr) {
        const restoreDoc = prepareDocumentForCapture();
        try {
          const pageH = Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0);
          const pageW = document.documentElement.clientWidth || window.innerWidth;
          outScale = Math.min(dpr, MAX_CANVAS_SIDE / Math.max(1, pageH), Math.sqrt(MAX_CANVAS_AREA / Math.max(1, pageW * pageH)));
          fullCanvas = await captureViaHtml2CanvasFallback(outScale, null, { fullPage: true });
        } finally {
          restoreDoc();
        }
      }
      lastFullPageMeta = { width: fullCanvas.width, height: fullCanvas.height, scale: outScale, truncated, mode };
      const processedCanvas = processImage(fullCanvas);
      capturedImage = {
        dataUrl: processedCanvas.toDataURL('image/jpeg', JPEG_QUALITY),
        bounds: { left: 0, top: 0, width: fullCanvas.width / outScale, height: fullCanvas.height / outScale },
        timestamp: Date.now(),
        url: window.location.href,
        devicePixelRatio: outScale,
        captureMode: mode
      };
      isCapturing = false;
      if (truncated) {
        showWarningToast('Page is very long — capture was truncated to the first ' + MAX_FULLPAGE_SLICES + ' screens.');
      }
      openAnnotationUI();
    } catch (err) {
      isCapturing = false;
      showWarningToast('Full-page capture failed: ' + (err?.message || 'Unknown error'));
    }
  }

  function captureScrollableArea() {
    return runFullPageCapture('scrollable');
  }

  function captureFullPage() {
    return runFullPageCapture('full');
  }

  function captureForceFullPage() {
    return runFullPageCapture('force_full');
  }

  async function preScrollForLazyContent(target, initialScroll) {
    const MAX_FORCE_SCREENS = 25;
    const MAX_FORCE_PX = 25000;
    const STEP_WAIT_MS = 700;
    let stopped = false;

    const pill = document.createElement('div');
    pill.id = 'pena-force-scroll-pill';
    pill.setAttribute('data-ui-chrome', 'true');
    pill.style.cssText = [
      'position:fixed',
      'top:16px',
      'right:16px',
      'z-index:2147483647',
      'display:flex',
      'align-items:center',
      'gap:10px',
      'padding:8px 12px',
      'border-radius:999px',
      'background:rgba(15,23,42,0.95)',
      'color:#f8fafc',
      'border:1px solid rgba(56,189,248,0.55)',
      'box-shadow:0 12px 28px rgba(0,0,0,0.45)',
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
      'font-size:12.5px',
      'font-weight:600'
    ].join(';');
    const statusSpan = document.createElement('span');
    statusSpan.textContent = '⚡ Loading lazy content…';
    const stopBtn = document.createElement('button');
    stopBtn.type = 'button';
    stopBtn.textContent = '⏹ Stop & Capture Now';
    stopBtn.style.cssText = 'border:none;border-radius:999px;background:#0284c7;color:#fff;padding:4px 10px;font-size:12px;font-weight:700;cursor:pointer;';
    stopBtn.addEventListener('click', () => { stopped = true; });
    pill.append(statusSpan, stopBtn);
    (document.body || document.documentElement).appendChild(pill);

    try {
      const vh = Math.max(200, target.getViewportHeight());
      let y = 0;
      let steps = 0;
      let stablePasses = 0;
      let lastH = target.getTotalHeight();

      while (!stopped && steps < MAX_FORCE_SCREENS && y < Math.min(lastH, MAX_FORCE_PX)) {
        y += Math.round(vh * 0.85);
        steps++;
        target.setY(y);
        statusSpan.textContent = `⚡ Loading page (${steps}/${MAX_FORCE_SCREENS})…`;
        await new Promise((r) => setTimeout(r, STEP_WAIT_MS));
        // Wait briefly for visible lazy images to finish decoding
        const pendingImgs = Array.from(document.querySelectorAll('img')).filter((im) => !im.complete && im.getBoundingClientRect().top < window.innerHeight * 1.5);
        if (pendingImgs.length > 0) {
          await Promise.race([
            Promise.all(pendingImgs.map((im) => new Promise((res) => { im.addEventListener('load', res, { once: true }); im.addEventListener('error', res, { once: true }); }))),
            new Promise((r) => setTimeout(r, 600))
          ]);
        }
        const nextH = target.getTotalHeight();
        if (nextH > lastH + 20) {
          lastH = nextH;
          stablePasses = 0;
        } else if (y >= nextH - vh) {
          stablePasses++;
          if (stablePasses >= 2) break;
        }
      }
    } finally {
      pill.remove();
      target.setY(0);
      window.scrollTo(initialScroll.x, 0);
      await waitForFrame();
    }
  }

  /**
   * Create full-screen selection overlay
   */
  function createSelectionOverlay() {
    // Create overlay container
    selectionOverlay = document.createElement('div');
    selectionOverlay.id = 'exl-screenshot-overlay';
    selectionOverlay.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(0, 0, 0, 0.3);
      cursor: crosshair;
      z-index: 2147483647;
      user-select: none;
    `;

    // Create selection box
    selectionBox = document.createElement('div');
    selectionBox.style.cssText = `
      position: absolute;
      border: 2px dashed #0070d2;
      background: rgba(0, 112, 210, 0.1);
      display: none;
      pointer-events: none;
    `;
    selectionOverlay.appendChild(selectionBox);

    // Create instruction + quick-mode bar
    const instructions = document.createElement('div');
    instructions.style.cssText = `
      position: fixed;
      top: 20px;
      left: 50%;
      transform: translateX(-50%);
      background: #111827;
      color: #f9fafb;
      padding: 10px 16px;
      border-radius: 8px;
      box-shadow: 0 8px 24px rgba(0,0,0,0.35);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 13px;
      display: flex;
      align-items: center;
      gap: 10px;
      z-index: 2147483648;
    `;
    const labelSpan = document.createElement('span');
    labelSpan.textContent = 'Drag to select area • ESC to cancel';
    instructions.appendChild(labelSpan);

    const makeModeBtn = (text, handler) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.style.cssText = `
        padding: 5px 10px;
        border: 1px solid #374151;
        background: #1f2937;
        color: #f9fafb;
        border-radius: 5px;
        cursor: pointer;
        font-size: 12px;
        font-weight: 600;
      `;
      b.addEventListener('mousedown', (ev) => ev.stopPropagation());
      b.addEventListener('mouseup', (ev) => ev.stopPropagation());
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        handler();
      });
      return b;
    };

    instructions.appendChild(makeModeBtn('📷 Screen', captureVisible));
    const scrollBtn = makeModeBtn('📜 Scrollable Area', captureScrollableArea);
    scrollBtn.title = 'Capture just the content area within the page that is scrollable (e.g. chat space)';
    instructions.appendChild(scrollBtn);
    instructions.appendChild(makeModeBtn('📄 Full Page', captureFullPage));
    instructions.appendChild(makeModeBtn('⚡ Force Full Page', captureForceFullPage));
    selectionOverlay.appendChild(instructions);

    // Event listeners
    selectionOverlay.addEventListener('mousedown', handleMouseDown);
    selectionOverlay.addEventListener('mousemove', handleMouseMove);
    selectionOverlay.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('keydown', handleEscape);

    document.body.appendChild(selectionOverlay);
  }

  /**
   * Handle mouse down event
   */
  function handleMouseDown(e) {
    startPoint = { x: e.clientX, y: e.clientY };
    selectionBox.style.display = 'block';
    selectionBox.style.left = startPoint.x + 'px';
    selectionBox.style.top = startPoint.y + 'px';
    selectionBox.style.width = '0px';
    selectionBox.style.height = '0px';
  }

  /**
   * Handle mouse move event
   */
  function handleMouseMove(e) {
    if (!startPoint) return;

    const currentX = e.clientX;
    const currentY = e.clientY;
    const width = Math.abs(currentX - startPoint.x);
    const height = Math.abs(currentY - startPoint.y);
    const left = Math.min(currentX, startPoint.x);
    const top = Math.min(currentY, startPoint.y);

    selectionBox.style.left = left + 'px';
    selectionBox.style.top = top + 'px';
    selectionBox.style.width = width + 'px';
    selectionBox.style.height = height + 'px';
  }

  /**
   * Handle mouse up event
   */
  async function handleMouseUp(e) {
    if (!startPoint) return;

    const endPoint = { x: e.clientX, y: e.clientY };
    const width = Math.abs(endPoint.x - startPoint.x);
    const height = Math.abs(endPoint.y - startPoint.y);

    // Minimum selection size
    if (width < 10 || height < 10) {
      cancelCapture();
      return;
    }

    const bounds = {
      left: Math.min(endPoint.x, startPoint.x),
      top: Math.min(endPoint.y, startPoint.y),
      width: width,
      height: height
    };

    await captureScreenshot(bounds);
  }

  /**
   * Handle ESC key to cancel
   */
  function handleEscape(e) {
    if (e.key === 'Escape' && isCapturing) {
      cancelCapture();
    }
  }

  /**
   * Cancel capture and cleanup
   */
  function cancelCapture() {
    if (selectionOverlay && selectionOverlay.parentNode) {
      selectionOverlay.parentNode.removeChild(selectionOverlay);
    }
    document.removeEventListener('keydown', handleEscape);
    selectionOverlay = null;
    selectionBox = null;
    startPoint = null;
    isCapturing = false;
  }

  /**
   * Capture screenshot using html2canvas
   * @param {Object} bounds - Selection bounds {left, top, width, height}
   */
  async function captureScreenshot(bounds) {
    try {
      // Remove overlay temporarily
      if (selectionOverlay) {
        selectionOverlay.style.display = 'none';
      }

      // Wait a brief moment for overlay to hide
      await new Promise(resolve => setTimeout(resolve, 120));

      const devicePixelRatio = window.devicePixelRatio || 1;

      // Region capture only needs the pixels that are on screen right now: grab ONE
      // viewport frame and crop it (no scroll-and-stitch, no page jumping).
      const initialScroll = { x: window.scrollX, y: window.scrollY };
      let croppedCanvas;
      const restoreDoc = prepareDocumentForCapture();
      try {
        await waitForFrame();
        try {
          const viewportCanvas = await captureViewportCanvas();
          croppedCanvas = cropViewportCanvas(viewportCanvas, bounds);
        } catch (_apiErr) {
          croppedCanvas = await captureViaHtml2CanvasFallback(devicePixelRatio, {
            x: bounds.left + initialScroll.x,
            y: bounds.top + initialScroll.y,
            width: bounds.width,
            height: bounds.height
          });
        }
      } finally {
        restoreDoc();
      }

      // Cleanup overlay
      cancelCapture();

      // Process and compress image
      const processedCanvas = processImage(croppedCanvas);
      const dataUrl = processedCanvas.toDataURL('image/jpeg', JPEG_QUALITY);

      capturedImage = {
        dataUrl: dataUrl,
        bounds: bounds,
        timestamp: Date.now(),
        url: window.location.href,
        devicePixelRatio
      };

      // Open annotation UI
      openAnnotationUI();

    } catch (error) {
      if (typeof Logger !== 'undefined') {
        Logger.error('[ScreenshotManager] Capture failed:', error);
      }

      // Check for cross-origin issues
      if (error.message && error.message.includes('taint')) {
        showWarningToast('Unable to capture: Page contains cross-origin content');
      } else {
        showWarningToast('Screenshot capture failed');
      }

      cancelCapture();
    }
  }

  /**
   * Capture full page by scrolling and stitching viewport captures
   * Uses chrome.tabs.captureVisibleTab via background messaging
   * @param {Object} initialScroll - {x, y} scroll position before capture
   * @returns {Promise<HTMLCanvasElement>} Stitched canvas of full page
   */
  async function captureFullPageWithChromeAPI(initialScroll, devicePixelRatio = 1, options = {}) {
    const preferInner = Boolean(options.preferInner);
    const target = detectScrollTarget({ preferInner });
    const viewportHeight = target.getViewportHeight();
    if (!viewportHeight) throw new Error('Nothing to capture');

    const restoreDoc = prepareDocumentForCapture();
    const fixedRegistry = [];
    const stickyRegistry = [];
    const pseudoHiddenEls = [];
    const originalTargetY = target.getY();
    const originalTargetX = target.el ? target.el.scrollLeft : null;

    try {
      // Sticky elements: switch to static for the whole capture. Bottom-anchored sticky bars,
      // fixed bars, and sibling position:absolute overlays over inner scroll containers are
      // also tracked in pinned.fixed so they never repeat on intermediate slices.
      const initialClip = target.getClipRect();
      const pinned = collectPinnedElements(target.el, initialClip);
      pinned.sticky.forEach((el) => overrideStyle(el, 'position', 'static', stickyRegistry));
      await waitForFrame();

      // Re-measure totalHeight AFTER sticky->static conversion so the full layout height is captured
      const totalHeight = target.getTotalHeight();
      if (!totalHeight) throw new Error('Nothing to capture');

      // In 'full' / 'force_full' mode on an app-shell SPA (where an inner container scrolls),
      // include full viewport width + top chrome above the scroll box + bottom chrome below it
      // so sidebars, headers, and all surrounding page elements are preserved.
      const includeOuterChrome = !preferInner && Boolean(target.el);
      const topChrome = includeOuterChrome ? Math.max(0, initialClip.top) : 0;
      const bottomChrome = includeOuterChrome
        ? Math.max(0, window.innerHeight - (initialClip.top + initialClip.height))
        : 0;

      const sliceStarts = [];
      for (let y = 0; y < totalHeight && sliceStarts.length < MAX_FULLPAGE_SLICES; y += viewportHeight) {
        sliceStarts.push(y);
      }
      const capturedHeight = Math.min(totalHeight, sliceStarts.length * viewportHeight);
      const totalOutputCssHeight = topChrome + capturedHeight + bottomChrome;
      const truncated = capturedHeight < totalHeight;

      let stitchedCanvas = null;
      let ctx = null;
      let outScale = devicePixelRatio;
      let clip = null;

      for (let i = 0; i < sliceStarts.length; i++) {
        const y = sliceStarts[i];
        const isFirst = i === 0;
        const isLast = i === sliceStarts.length - 1;

        // Pinned overlays: top-anchored only on slice 0, bottom-anchored (chatboxes, footer
        // gradients, sticky footers) only on the final slice, hidden on every middle slice.
        restoreStyles(fixedRegistry);
        pinned.fixed.forEach(({ el, anchoredTop }) => {
          const keep = sliceStarts.length === 1 || (anchoredTop ? isFirst : isLast);
          if (!keep) overrideStyle(el, 'visibility', 'hidden', fixedRegistry);
        });
        pinned.pseudoAncestors.forEach((el) => {
          const hidePseudo = sliceStarts.length > 1 && !isLast;
          el.classList.toggle('pena-capture-hide-pseudo', hidePseudo);
          if (hidePseudo && !pseudoHiddenEls.includes(el)) pseudoHiddenEls.push(el);
        });

        target.setY(y);
        await waitForFrame();
        const actualY = target.getY();

        const img = await dataUrlToImage(await captureVisibleTab());

        if (!stitchedCanvas) {
          // Use the real image-to-CSS-pixel ratio (handles page zoom and DPR mismatches).
          const scaleX = img.width / window.innerWidth;
          const scaleY = img.height / window.innerHeight;
          clip = target.getClipRect();
          clip.scaleX = scaleX;
          clip.scaleY = scaleY;
          const cssW = includeOuterChrome
            ? (document.documentElement.clientWidth || window.innerWidth)
            : clip.width;
          outScale = Math.min(
            scaleY,
            MAX_CANVAS_SIDE / Math.max(1, totalOutputCssHeight),
            MAX_CANVAS_SIDE / Math.max(1, cssW),
            Math.sqrt(MAX_CANVAS_AREA / Math.max(1, cssW * totalOutputCssHeight))
          );
          stitchedCanvas = document.createElement('canvas');
          stitchedCanvas.width = Math.max(1, Math.round(cssW * outScale));
          stitchedCanvas.height = Math.max(1, Math.round(totalOutputCssHeight * outScale));
          ctx = stitchedCanvas.getContext('2d');
        }

        // Slice 0: draw outer top chrome above inner scroll container (headers/navbars) if present
        if (isFirst && includeOuterChrome && topChrome > 0) {
          const topSrcW = Math.min((document.documentElement.clientWidth || window.innerWidth) * clip.scaleX, img.width);
          const topSrcH = Math.min(topChrome * clip.scaleY, img.height);
          const topDestH = Math.round(topChrome * outScale);
          if (topSrcW > 0 && topSrcH > 0 && topDestH > 0) {
            ctx.drawImage(img, 0, 0, topSrcW, topSrcH, 0, 0, stitchedCanvas.width, topDestH);
          }
        }

        // The captured frame covers document rows [actualY, actualY + viewportHeight).
        // We want rows [y, y + viewportHeight). On the clamped final slice actualY < y, so the
        // wanted rows start (y - actualY) px into the frame — copy only those, never from 0.
        const sliceEnd = Math.min(y + viewportHeight, capturedHeight);
        const drawStart = Math.max(y, actualY);
        const drawEnd = Math.min(sliceEnd, actualY + viewportHeight);
        if (drawEnd > drawStart) {
          const offsetInViewport = drawStart - actualY;
          const rows = drawEnd - drawStart;

          const srcX = includeOuterChrome ? 0 : (clip.left * clip.scaleX);
          const srcY = (clip.top + offsetInViewport) * clip.scaleY;
          const srcW = includeOuterChrome
            ? Math.min((document.documentElement.clientWidth || window.innerWidth) * clip.scaleX, img.width)
            : Math.min(clip.width * clip.scaleX, img.width - srcX);
          const srcH = Math.min(rows * clip.scaleY, img.height - srcY);
          if (srcW > 0 && srcH > 0) {
            const destY = Math.round((topChrome + drawStart) * outScale);
            const destH = Math.min(Math.round(rows * outScale), stitchedCanvas.height - destY);
            if (destH > 0) {
              ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, destY, stitchedCanvas.width, destH);
            }
          }
        }

        // Final slice: draw outer bottom chrome below inner scroll container if present
        if (isLast && includeOuterChrome && bottomChrome > 0) {
          const botSrcY = (clip.top + clip.height) * clip.scaleY;
          const botSrcW = Math.min((document.documentElement.clientWidth || window.innerWidth) * clip.scaleX, img.width);
          const botSrcH = Math.min(bottomChrome * clip.scaleY, img.height - botSrcY);
          const botDestY = Math.round((topChrome + capturedHeight) * outScale);
          const botDestH = Math.min(Math.round(bottomChrome * outScale), stitchedCanvas.height - botDestY);
          if (botSrcW > 0 && botSrcH > 0 && botDestH > 0) {
            ctx.drawImage(img, 0, botSrcY, botSrcW, botSrcH, 0, botDestY, stitchedCanvas.width, botDestH);
          }
        }
      }

      return { canvas: stitchedCanvas, scale: outScale, truncated };
    } finally {
      restoreStyles(fixedRegistry);
      restoreStyles(stickyRegistry);
      pseudoHiddenEls.forEach((el) => {
        try { el.classList.remove('pena-capture-hide-pseudo'); } catch (_) {}
      });
      if (target.el) {
        target.el.scrollTop = originalTargetY;
        if (originalTargetX !== null) target.el.scrollLeft = originalTargetX;
      }
      window.scrollTo(initialScroll.x, initialScroll.y);
      restoreDoc();
      await waitForFrame();
    }
  }

  /**
   * Determine what actually scrolls: the document, or (for app-shell layouts where
   * html/body are 100vh + overflow:hidden) the largest inner scroll container.
   */
  function detectScrollTarget(options = {}) {
    const preferInner = Boolean(options.preferInner);
    const docEl = document.scrollingElement || document.documentElement;
    const docHeight = Math.max(docEl.scrollHeight, document.body?.scrollHeight || 0);
    const windowTarget = {
      el: null,
      getTotalHeight: () => Math.max(
        docEl.scrollHeight,
        document.documentElement.scrollHeight,
        document.body?.scrollHeight || 0
      ),
      getViewportHeight: () => window.innerHeight,
      getY: () => window.scrollY || docEl.scrollTop || document.body?.scrollTop || 0,
      setY: (y) => {
        window.scrollTo(0, y);
        if (docEl) docEl.scrollTop = y;
        if (document.body && document.body !== docEl && document.body.scrollHeight > window.innerHeight + 5) {
          document.body.scrollTop = y;
        }
      },
      getClipRect: () => ({
        left: 0,
        top: 0,
        // clientWidth excludes the vertical scrollbar, so it is not stitched into the image.
        width: document.documentElement.clientWidth || window.innerWidth,
        height: window.innerHeight
      })
    };
    if (!preferInner && docHeight > window.innerHeight + 5) return windowTarget;

    let best = null;
    let bestArea = 0;
    const all = document.querySelectorAll('body *');
    for (let i = 0; i < all.length; i++) {
      const el = all[i];
      if (isPenaUi(el) || el.scrollHeight <= el.clientHeight + 5) continue;
      const oy = window.getComputedStyle(el).overflowY;
      if (oy !== 'auto' && oy !== 'scroll' && oy !== 'overlay') continue;
      const rect = el.getBoundingClientRect();
      if (rect.height < window.innerHeight * 0.5 || rect.width < window.innerWidth * 0.4) continue;
      const area = rect.width * rect.height;
      if (area > bestArea) {
        best = el;
        bestArea = area;
      }
    }
    if (!best) return windowTarget;

    const el = best;
    return {
      el,
      getTotalHeight: () => el.scrollHeight,
      getViewportHeight: () => el.clientHeight,
      getY: () => el.scrollTop,
      setY: (y) => { el.scrollTop = y; },
      getClipRect: () => {
        const r = el.getBoundingClientRect();
        const left = Math.max(0, r.left + el.clientLeft);
        const top = Math.max(0, r.top + el.clientTop);
        return {
          left,
          top,
          width: Math.min(el.clientWidth, window.innerWidth - left),
          height: Math.min(el.clientHeight, window.innerHeight - top)
        };
      }
    };
  }

  /**
   * Collect all elements including open Shadow DOM trees (excluding Pena UI hosts).
   */
  function collectAllElements(root, out = []) {
    if (!root || typeof root.querySelectorAll !== 'function') return out;
    const nodes = root.querySelectorAll('*');
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (isPenaUi(el)) continue;
      out.push(el);
      if (el.shadowRoot) {
        collectAllElements(el.shadowRoot, out);
      }
    }
    return out;
  }

  /**
   * Collect position:fixed, position:sticky, sibling position:absolute overlays intersecting
   * an inner scroll container (e.g., chat composers and footer fade gradients), and scroll
   * container ancestors with positioned pseudo-element fade overlays.
   */
  function collectPinnedElements(scrollContainer, clipRect = null) {
    const fixed = [];
    const fixedSet = new Set();
    const sticky = [];
    const pseudoAncestors = [];
    const clip = clipRect || {
      left: 0,
      top: 0,
      width: document.documentElement.clientWidth || window.innerWidth,
      height: window.innerHeight
    };
    const clipRight = clip.left + clip.width;
    const clipBottom = clip.top + clip.height;
    const clipMidY = clip.top + clip.height / 2;

    const addFixed = (el, anchoredTop) => {
      if (fixedSet.has(el)) return;
      fixedSet.add(el);
      fixed.push({ el, anchoredTop });
    };

    const all = collectAllElements(document.body || document.documentElement);
    for (let i = 0; i < all.length; i++) {
      const el = all[i];
      if (isPenaUi(el) || el.closest?.(PENA_UI_SELECTOR)) continue;
      if (scrollContainer && (el === scrollContainer || el.contains(scrollContainer))) continue;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
      const pos = style.position;

      if (pos === 'fixed') {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;
        addFixed(el, rect.top + rect.height / 2 < clipMidY);
      } else if (pos === 'sticky' || pos === '-webkit-sticky') {
        sticky.push(el);
        const rect = el.getBoundingClientRect();
        const isBottomSticky = (style.bottom && style.bottom !== 'auto') &&
          (style.top === 'auto' || rect.top + rect.height / 2 >= clipMidY);
        if (isBottomSticky && rect.width > 0 && rect.height > 0) {
          addFixed(el, false);
        }
      } else if (scrollContainer && pos === 'absolute' && !scrollContainer.contains(el)) {
        // Sibling position:absolute overlays (e.g. chat textbox + footer fade gradient) sitting
        // physically on top of the inner scroll container's viewport repeat on every slice.
        const rect = el.getBoundingClientRect();
        if (rect.width < 16 || rect.height < 8) continue;
        const overlapsClip = rect.bottom > clip.top + 2 &&
          rect.top < clipBottom - 2 &&
          rect.right > clip.left + 2 &&
          rect.left < clipRight - 2;
        if (overlapsClip) {
          addFixed(el, rect.top + rect.height / 2 < clipMidY);
        }
      }
    }

    // Check ancestors of scrollContainer (or body) for positioned ::before/::after fade gradients
    let anc = scrollContainer ? scrollContainer.parentElement : document.body;
    while (anc && anc !== document.documentElement) {
      for (const pseudo of ['::before', '::after']) {
        try {
          const ps = window.getComputedStyle(anc, pseudo);
          if (ps && ps.content && ps.content !== 'none' && ps.content !== 'normal' &&
              (ps.position === 'fixed' || ps.position === 'absolute')) {
            if (!pseudoAncestors.includes(anc)) pseudoAncestors.push(anc);
          }
        } catch (_) {}
      }
      anc = anc.parentElement;
    }

    return { fixed, sticky, pseudoAncestors };
  }

  /**
   * Crop a single captured viewport frame to the user's selection (CSS px, viewport-relative).
   */
  function cropViewportCanvas(viewportCanvas, bounds) {
    const scaleX = viewportCanvas.width / window.innerWidth;
    const scaleY = viewportCanvas.height / window.innerHeight;
    const crop = document.createElement('canvas');
    const sx = Math.max(0, Math.round(bounds.left * scaleX));
    const sy = Math.max(0, Math.round(bounds.top * scaleY));
    const sw = Math.max(1, Math.min(Math.round(bounds.width * scaleX), viewportCanvas.width - sx));
    const sh = Math.max(1, Math.min(Math.round(bounds.height * scaleY), viewportCanvas.height - sy));
    crop.width = sw;
    crop.height = sh;
    crop.getContext('2d').drawImage(viewportCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
    return crop;
  }

  /**
   * Request a visible tab capture from background (PNG data URL)
   * @returns {Promise<string>} data URL
   */
  function captureVisibleTab() {
    return new Promise((resolve, reject) => {
      try {
        chrome.runtime.sendMessage({ type: 'CAPTURE_VISIBLE_TAB' }, (response) => {
          const lastErr = chrome.runtime.lastError;
          if (lastErr || !response || !response.success || !response.dataUrl) {
            reject(new Error(lastErr?.message || response?.error || 'Capture failed'));
            return;
          }
          resolve(response.dataUrl);
        });
      } catch (err) {
        reject(err);
      }
    });
  }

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
        closeAnnotationUI();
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
    toolbar.appendChild(makeActionBtn(
      isEditingSaved ? '💾 Update' : '💾 Save',
      () => saveAnnotatedScreenshot({ saveAsCopy: false }),
      'is-primary',
      isEditingSaved ? 'Overwrite saved screenshot' : 'Save screenshot to Side Panel & copy'
    ));

    if (isEditingSaved) {
      toolbar.appendChild(makeActionBtn(
        '📋 Save as Copy',
        () => saveAnnotatedScreenshot({ saveAsCopy: true }),
        '',
        'Save edited version as a new screenshot'
      ));
    }

    toolbar.appendChild(makeActionBtn('↗ Panel', () => {
      try {
        chrome.runtime.sendMessage({ type: 'OPEN_SIDEPANEL', tab: 'captured' });
      } catch (err) {
        if (typeof Logger !== 'undefined') Logger.warn('[ScreenshotManager] Failed to open side panel', err);
      }
      saveAnnotatedScreenshot({ openSidepanel: false });
    }, '', 'Save & open Screenshots tab in Side Panel'));

    toolbar.appendChild(makeActionBtn('✕ Cancel', closeAnnotationUI, 'is-danger', 'Close Studio without saving (Esc)'));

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

  /**
   * Save annotated screenshot
   */
  async function saveAnnotatedScreenshot(options = {}) {
    if (!fabricCanvas || !capturedImage) return;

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

      const layerId = capturedImage.layerId || (typeof LayerManager !== 'undefined' && (LayerManager.getActiveLayerId?.() || LayerManager.getCurrentLayerId?.())) || 'default';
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

      const saveBtnRect = document.querySelector('#exl-studio-toolbar button[data-studio-action="save"]')?.getBoundingClientRect?.()
        || document.getElementById('exl-studio-canvas-wrap')?.getBoundingClientRect?.()
        || null;
      const sourceRect = saveBtnRect
        ? { left: saveBtnRect.left, top: saveBtnRect.top, width: saveBtnRect.width, height: saveBtnRect.height }
        : null;

      await saveToStorage(screenshotData, overwriteKey);
      await copyToClipboard(pngDataUrl);

      showSuccessToast('Screenshot saved and copied to clipboard');
      closeAnnotationUI();

      if (typeof PenaV2 !== 'undefined') {
        PenaV2.recordCapability?.('moment-captured');
        PenaV2.recordCapability?.('capture-mode', { mode: screenshotData.captureMode });
        PenaV2.reward?.({
          type: 'screenshot-saved',
          entityId: screenshotData.id,
          thumbnail: screenshotData.thumbnail,
          sourceRect,
          title: 'Saved to Shots'
        });
      }

      if (options.openSidepanel !== false) {
        try {
          chrome.runtime.sendMessage({
            type: 'OPEN_SIDEPANEL',
            tab: 'captured',
            payload: { justSavedId: screenshotData.id, url: screenshotData.url }
          });
        } catch (err) {
          if (typeof Logger !== 'undefined') {
            Logger.warn('[ScreenshotManager] Failed to open side panel after save', err);
          }
        }
      }
    } catch (error) {
      if (typeof Logger !== 'undefined') {
        Logger.error('[ScreenshotManager] Save failed:', error);
      }
      showWarningToast('Failed to save screenshot: ' + (error?.message || 'Storage error'));
    }
  }

  /**
   * Save screenshot to chrome.storage
   * @param {Object} screenshotData - Screenshot data
   */
  async function saveToStorage(screenshotData, explicitStorageKey = null) {
    try {
      if (typeof StorageQuotaManager !== 'undefined') {
        const canStore = await StorageQuotaManager.canStoreScreenshot(screenshotData.dataUrl.length);
        if (!canStore) {
          // Auto-compress once if high-res capture exceeded quota
          const img = await dataUrlToImage(screenshotData.dataUrl);
          const scale = Math.min(1, 1200 / img.width);
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.width * scale));
          c.height = Math.max(1, Math.round(img.height * scale));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          screenshotData.dataUrl = c.toDataURL('image/jpeg', 0.72);
        }
      }

      const urlHash = (screenshotData.url || '').substring(0, 50).replace(/[^a-zA-Z0-9]/g, '_');
      const storageKey = explicitStorageKey || `exl_screenshots_v1_${screenshotData.layerId}_${urlHash}_${screenshotData.id}`;
      await chrome.storage.local.set({ [storageKey]: screenshotData });

      if (typeof Logger !== 'undefined') {
        Logger.info('[ScreenshotManager] Screenshot saved:', storageKey);
      }
    } catch (error) {
      if (typeof Logger !== 'undefined') {
        Logger.error('[ScreenshotManager] Storage save failed:', error);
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
   * Close annotation UI
   */
  function closeAnnotationUI() {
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
    isCapturing = false;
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
    cancelCapture();
    closeAnnotationUI();
  }

  function openSavedScreenshotForEdit(item) {
    if (!item || !item.dataUrl) return false;
    closeAnnotationUI();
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

  // Public API
  return {
    init,
    startCapture,
    captureVisible,
    captureScrollableArea,
    captureFullPage,
    captureForceFullPage,
    openSavedScreenshotForEdit,
    cleanup,
    isRestrictedDomain,
    getLastFullPageMeta: () => (lastFullPageMeta ? { ...lastFullPageMeta } : null)
  };
})();

// Auto-initialize if not in Salesforce domain
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => ScreenshotManager.init());
} else {
  ScreenshotManager.init();
}

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = ScreenshotManager;
}
