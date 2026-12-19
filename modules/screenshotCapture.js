/**
 * Lightweight In-Page Screenshot Capture Module (Pena v1.2.0)
 * Handles Region selection, Visible viewport, Scrollable Area, Full Page, and Force Full Page captures
 * via chrome.tabs.captureVisibleTab and hands off captured frames to the dedicated Screenshot Studio
 * extension page (screenshot-studio.html) — keeping Fabric.js (305 KB) and Studio UI off host webpages.
 */

const ScreenshotManager = (function() {
  'use strict';

  // State
  let isCapturing = false;
  let selectionOverlay = null;
  let startPoint = null;
  let selectionBox = null;
  let lastFullPageMeta = null;

  // Constants
  const JPEG_QUALITY = 0.92;
  const MAX_IMAGE_WIDTH = 2400;
  const MAX_CANVAS_SIDE = 32000;
  const MAX_CANVAS_AREA = 250000000;
  const MAX_FULLPAGE_SLICES = 60;
  const CAPTURE_MIN_INTERVAL_MS = 540;
  let lastCaptureCallAt = 0;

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

  function isRestrictedDomain() {
    return false;
  }

  function init() {
    return true;
  }

  function startCapture() {
    if (isCapturing) return;
    isCapturing = true;
    createSelectionOverlay();
  }

  function isPenaUi(el) {
    try {
      return Boolean(el && el.nodeType === 1 && el.matches && el.matches(PENA_UI_SELECTOR));
    } catch (_e) {
      return false;
    }
  }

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

  function dismissOpenPopovers() {
    try {
      window.getSelection?.()?.removeAllRanges?.();
      const overlayHost = document.getElementById('pena-highlighter-overlay-host');
      overlayHost?.shadowRoot?.querySelectorAll('[popover]').forEach((el) => {
        try { if (typeof el.hidePopover === 'function') el.hidePopover(); } catch (_) {}
      });
    } catch (_) {}
  }

  /**
   * Hide Pena UI + freeze smooth scrolling/animations while a capture runs.
   * Returns a restore() function (always call in finally).
   */
  function prepareDocumentForCapture() {
    dismissOpenPopovers();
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

  function dataUrlToImage(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = dataUrl;
    });
  }

  function waitForFrame() {
    return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 100))));
  }

  function processImage(canvas) {
    const width = canvas.width;
    const height = canvas.height;
    if (width > MAX_IMAGE_WIDTH) {
      const ratio = MAX_IMAGE_WIDTH / width;
      const newWidth = MAX_IMAGE_WIDTH;
      const newHeight = Math.max(1, Math.round(height * ratio));
      const resizedCanvas = document.createElement('canvas');
      resizedCanvas.width = newWidth;
      resizedCanvas.height = newHeight;
      resizedCanvas.getContext('2d').drawImage(canvas, 0, 0, newWidth, newHeight);
      return resizedCanvas;
    }
    return canvas;
  }

  /**
   * Request a visible tab capture from background with Chrome MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND pacing & retry.
   */
  async function captureVisibleTab(maxAttempts = 4) {
    let lastError = null;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const elapsed = Date.now() - lastCaptureCallAt;
      if (lastCaptureCallAt > 0 && elapsed < CAPTURE_MIN_INTERVAL_MS) {
        await new Promise((r) => setTimeout(r, CAPTURE_MIN_INTERVAL_MS - elapsed));
      }
      lastCaptureCallAt = Date.now();
      try {
        const dataUrl = await new Promise((resolve, reject) => {
          chrome.runtime.sendMessage({ type: 'CAPTURE_VISIBLE_TAB' }, (response) => {
            const lastErr = chrome.runtime.lastError;
            if (lastErr || !response || !response.success || !response.dataUrl) {
              reject(new Error(lastErr?.message || response?.error || 'Capture failed'));
              return;
            }
            resolve(response.dataUrl);
          });
        });
        return dataUrl;
      } catch (err) {
        lastError = err;
        const msg = String(err?.message || '');
        const isQuotaOrTransient = /MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND|quota|rate|busy|active/i.test(msg);
        if (!isQuotaOrTransient || attempt === maxAttempts - 1) {
          throw err;
        }
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      }
    }
    throw lastError || new Error('Capture failed');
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

  async function captureViewportCanvas() {
    const dataUrl = await captureVisibleTab();
    const img = await dataUrlToImage(dataUrl);
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    canvas.getContext('2d').drawImage(img, 0, 0);
    return canvas;
  }

  async function openStudioWithPayload(payload) {
    dismissOpenPopovers();
    const layerId = payload.layerId ||
      (typeof LayerManager !== 'undefined' && (LayerManager.getActiveLayerId?.() || LayerManager.getCurrentLayerId?.())) ||
      'default';
    const enriched = {
      ...payload,
      layerId,
      title: payload.title || (document.title || '').slice(0, 80)
    };
    const resp = await new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type: 'OPEN_SCREENSHOT_STUDIO', payload: enriched }, (res) => {
          if (chrome.runtime.lastError) {
            resolve({ success: false, error: chrome.runtime.lastError.message });
            return;
          }
          resolve(res || { success: false, error: 'No response from background' });
        });
      } catch (err) {
        resolve({ success: false, error: err?.message || 'Failed to open Screenshot Studio' });
      }
    });
    if (!resp || !resp.success) {
      showWarningToast('Could not open Screenshot Studio: ' + (resp?.error || 'Unknown error'));
      return false;
    }
    return true;
  }

  async function captureVisible() {
    if (isCapturing) cancelCapture();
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
      isCapturing = false;
      await openStudioWithPayload({
        dataUrl: processedCanvas.toDataURL('image/png'),
        bounds,
        timestamp: Date.now(),
        url: window.location.href,
        devicePixelRatio: dpr,
        captureMode: 'visible'
      });
    } catch (err) {
      isCapturing = false;
      showWarningToast('Visible capture failed: ' + (err?.message || 'Unknown error'));
    }
  }

  async function runFullPageCapture(mode = 'full') {
    if (isCapturing) cancelCapture();
    isCapturing = true;
    try {
      await new Promise((resolve) => setTimeout(resolve, 80));
      const dpr = window.devicePixelRatio || 1;
      const initialScroll = { x: window.scrollX, y: window.scrollY };
      const preferInner = mode === 'scrollable';

      if (mode === 'force_full') {
        const target = detectScrollTarget({ preferInner: false });
        await preScrollForLazyContent(target, initialScroll);
      }

      let fullCanvas;
      let outScale = dpr;
      let truncated = false;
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
      isCapturing = false;
      if (truncated) {
        showWarningToast('Page is very long — capture was truncated to the first ' + MAX_FULLPAGE_SLICES + ' screens.');
      }
      await openStudioWithPayload({
        dataUrl: processedCanvas.toDataURL('image/jpeg', JPEG_QUALITY),
        bounds: { left: 0, top: 0, width: fullCanvas.width / outScale, height: fullCanvas.height / outScale },
        timestamp: Date.now(),
        url: window.location.href,
        devicePixelRatio: outScale,
        captureMode: mode
      });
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

  function createSelectionOverlay() {
    selectionOverlay = document.createElement('div');
    selectionOverlay.id = 'exl-screenshot-overlay';
    selectionOverlay.style.cssText = [
      'position:fixed',
      'top:0',
      'left:0',
      'width:100%',
      'height:100%',
      'background:rgba(0,0,0,0.3)',
      'cursor:crosshair',
      'z-index:2147483647',
      'user-select:none'
    ].join(';');

    selectionBox = document.createElement('div');
    selectionBox.style.cssText = [
      'position:absolute',
      'border:2px dashed #6366f1',
      'background:rgba(99,102,241,0.12)',
      'display:none',
      'pointer-events:none'
    ].join(';');
    selectionOverlay.appendChild(selectionBox);

    const instructions = document.createElement('div');
    instructions.style.cssText = [
      'position:fixed',
      'top:20px',
      'left:50%',
      'transform:translateX(-50%)',
      'background:#111827',
      'color:#f9fafb',
      'padding:10px 16px',
      'border-radius:8px',
      'box-shadow:0 8px 24px rgba(0,0,0,0.35)',
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
      'font-size:13px',
      'display:flex',
      'align-items:center',
      'gap:10px',
      'z-index:2147483648'
    ].join(';');
    const labelSpan = document.createElement('span');
    labelSpan.textContent = 'Drag to select area • ESC to cancel';
    instructions.appendChild(labelSpan);

    const makeModeBtn = (text, handler) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.style.cssText = [
        'padding:5px 10px',
        'border:1px solid #374151',
        'background:#1f2937',
        'color:#f9fafb',
        'border-radius:5px',
        'cursor:pointer',
        'font-size:12px',
        'font-weight:600'
      ].join(';');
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

    selectionOverlay.addEventListener('mousedown', handleMouseDown);
    selectionOverlay.addEventListener('mousemove', handleMouseMove);
    selectionOverlay.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('keydown', handleEscape);

    document.body.appendChild(selectionOverlay);
  }

  function handleMouseDown(e) {
    startPoint = { x: e.clientX, y: e.clientY };
    selectionBox.style.display = 'block';
    selectionBox.style.left = startPoint.x + 'px';
    selectionBox.style.top = startPoint.y + 'px';
    selectionBox.style.width = '0px';
    selectionBox.style.height = '0px';
  }

  function handleMouseMove(e) {
    if (!startPoint) return;
    const width = Math.abs(e.clientX - startPoint.x);
    const height = Math.abs(e.clientY - startPoint.y);
    const left = Math.min(e.clientX, startPoint.x);
    const top = Math.min(e.clientY, startPoint.y);
    selectionBox.style.left = left + 'px';
    selectionBox.style.top = top + 'px';
    selectionBox.style.width = width + 'px';
    selectionBox.style.height = height + 'px';
  }

  async function handleMouseUp(e) {
    if (!startPoint) return;
    const width = Math.abs(e.clientX - startPoint.x);
    const height = Math.abs(e.clientY - startPoint.y);
    if (width < 10 || height < 10) {
      cancelCapture();
      return;
    }
    const bounds = {
      left: Math.min(e.clientX, startPoint.x),
      top: Math.min(e.clientY, startPoint.y),
      width,
      height
    };
    await captureScreenshot(bounds);
  }

  function handleEscape(e) {
    if (e.key === 'Escape' && isCapturing) {
      cancelCapture();
    }
  }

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

  async function captureScreenshot(bounds) {
    try {
      if (selectionOverlay) {
        selectionOverlay.style.display = 'none';
      }
      await new Promise((resolve) => setTimeout(resolve, 120));

      const devicePixelRatio = window.devicePixelRatio || 1;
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

      cancelCapture();

      const processedCanvas = processImage(croppedCanvas);
      const dataUrl = processedCanvas.toDataURL('image/jpeg', JPEG_QUALITY);

      await openStudioWithPayload({
        dataUrl,
        bounds,
        timestamp: Date.now(),
        url: window.location.href,
        devicePixelRatio,
        captureMode: 'region'
      });
    } catch (error) {
      if (typeof Logger !== 'undefined') {
        Logger.error('[ScreenshotCapture] Capture failed:', error);
      }
      showWarningToast('Screenshot capture failed: ' + (error?.message || 'Unknown error'));
      cancelCapture();
    }
  }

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
      const initialClip = target.getClipRect();
      const pinned = collectPinnedElements(target.el, initialClip);
      pinned.sticky.forEach((el) => overrideStyle(el, 'position', 'static', stickyRegistry));
      await waitForFrame();

      const totalHeight = target.getTotalHeight();
      if (!totalHeight) throw new Error('Nothing to capture');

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

        if (isFirst && includeOuterChrome && topChrome > 0) {
          const topSrcW = Math.min((document.documentElement.clientWidth || window.innerWidth) * clip.scaleX, img.width);
          const topSrcH = Math.min(topChrome * clip.scaleY, img.height);
          const topDestH = Math.round(topChrome * outScale);
          if (topSrcW > 0 && topSrcH > 0 && topDestH > 0) {
            ctx.drawImage(img, 0, 0, topSrcW, topSrcH, 0, 0, stitchedCanvas.width, topDestH);
          }
        }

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

  function showWarningToast(message) {
    const toast = document.createElement('div');
    toast.style.cssText = [
      'position:fixed',
      'top:20px',
      'right:20px',
      'background:#ef4444',
      'color:#ffffff',
      'padding:11px 20px',
      'border-radius:8px',
      'box-shadow:0 8px 24px rgba(0,0,0,0.3)',
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
      'font-size:13px',
      'font-weight:600',
      'z-index:2147483647'
    ].join(';');
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.textContent = message;
    toast.dataset.penaToast = 'true';
    (document.body || document.documentElement).appendChild(toast);
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 3200);
  }

  function openSavedScreenshotForEdit(item) {
    if (!item) return false;
    if (item.key) {
      chrome.runtime.sendMessage({
        type: 'OPEN_SCREENSHOT_STUDIO',
        editKey: item.key
      }).catch(() => {});
      return true;
    }
    if (!item.dataUrl) return false;
    openStudioWithPayload({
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
    });
    return true;
  }

  function cleanup() {
    cancelCapture();
  }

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

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ScreenshotManager;
}
