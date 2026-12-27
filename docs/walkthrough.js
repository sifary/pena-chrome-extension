/**
 * Pena Interactive Walkthrough & QA Test-Drive Controller
 * 100% MV3 CSP-compliant (zero inline scripts, zero inline event handlers, zero CDNs).
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'pena_walkthrough_state_v759';
  let state = { theme: 'dark', steps: {}, notes: {}, verdicts: {} };

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object') {
        state = {
          theme: parsed.theme === 'light' ? 'light' : 'dark',
          steps: parsed.steps && typeof parsed.steps === 'object' ? parsed.steps : {},
          notes: parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : {},
          verdicts: parsed.verdicts && typeof parsed.verdicts === 'object' ? parsed.verdicts : {}
        };
      }
    }
  } catch (_) {}

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  // Toast helper
  const toastEl = document.getElementById('toast');
  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
  }

  // Logo fallback without inline onerror attribute
  const brandLogo = document.getElementById('wt-brand-logo');
  if (brandLogo) {
    brandLogo.addEventListener('error', () => {
      brandLogo.style.display = 'none';
    });
  }

  // Context-aware protocol banner
  const ctxBanner = document.getElementById('wt-context-banner');
  if (ctxBanner) {
    const proto = window.location.protocol;
    if (proto === 'chrome-extension:') {
      ctxBanner.className = 'context-banner is-ext';
      ctxBanner.innerHTML =
        '<div><strong>Extension Page Mode:</strong> Chrome blocks content scripts on <code>chrome-extension://</code> pages. Use this page as your QA tracker, or open the <a href="https://sifary.github.io/pena-chrome-extension/walkthrough.html" target="_blank" rel="noopener" style="color:#c7d2fe;font-weight:700;text-decoration:underline;">Live GitHub Pages Walkthrough</a> on <code>https://</code> so Pena\'s Top Banner, Popup Bar, Sticky Notes &amp; Capture run directly on this sandbox!</div>';
    } else {
      ctxBanner.className = 'context-banner is-live';
      ctxBanner.innerHTML =
        '<div><strong>Live Sandbox Active:</strong> Pena content scripts (Top Banner, Popup Bar v2, Sticky Notes, Capture &amp; Theme Engine) are active on this page.</div>';
    }
  }

  // Theme Toggle
  const themeBtn = document.getElementById('btn-theme');
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    if (themeBtn) {
      const icon = theme === 'dark' ? (window.PenaV2?.UI_ICONS?.sun || '') : (window.PenaV2?.UI_ICONS?.moon || '');
      themeBtn.innerHTML = `${icon}<span>${theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>`;
    }
  }
  applyTheme(state.theme);
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      applyTheme(state.theme);
      saveState();
    });
  }

  // Step Checkboxes + Progress Calculation
  const checkboxes = Array.from(document.querySelectorAll('input[type="checkbox"][data-step]'));
  const progressText = document.getElementById('progress-text');
  const progressFill = document.getElementById('progress-fill');

  function updateProgressUI() {
    const total = checkboxes.length;
    let checked = 0;
    const stationCounts = {};

    checkboxes.forEach((cb) => {
      const id = cb.dataset.step;
      const st = id.split('-')[0];
      if (!stationCounts[st]) stationCounts[st] = { done: 0, total: 0 };
      stationCounts[st].total += 1;

      const isChecked = Boolean(state.steps[id]);
      cb.checked = isChecked;
      const item = cb.closest('.step-item');
      if (item) item.classList.toggle('is-checked', isChecked);
      if (isChecked) {
        checked += 1;
        stationCounts[st].done += 1;
      }
    });

    if (progressText) progressText.textContent = `${checked} / ${total} steps`;
    if (progressFill) progressFill.style.width = total ? `${Math.round((checked / total) * 100)}%` : '0%';

    Object.keys(stationCounts).forEach((st) => {
      const { done, total: stTotal } = stationCounts[st];
      const countEl = document.querySelector(`[data-count="${st}"]`);
      const navEl = document.querySelector(`[data-nav="${st}"]`);
      const statusEl = document.querySelector(`[data-status="${st}"]`);
      if (countEl) countEl.textContent = `${done}/${stTotal}`;
      if (navEl) navEl.classList.toggle('is-complete', done === stTotal && stTotal > 0);
      if (statusEl) {
        statusEl.classList.remove('is-partial', 'is-done');
        if (done === 0) {
          statusEl.textContent = 'Not Started';
        } else if (done === stTotal) {
          statusEl.textContent = 'Completed ✓';
          statusEl.classList.add('is-done');
        } else {
          statusEl.textContent = `${done}/${stTotal} Tested`;
          statusEl.classList.add('is-partial');
        }
      }
    });

    if (checked === total && total > 0 && window.PenaV2) {
      window.PenaV2.recordCapability?.('walkthrough-complete');
      window.PenaV2.reward?.({
        type: 'walkthrough-complete',
        title: 'Pena Constellation Complete',
        body: 'All 8 stations illuminated. Every Pena tool family is verified and ready.'
      });
    }
  }

  checkboxes.forEach((cb) => {
    cb.addEventListener('change', () => {
      state.steps[cb.dataset.step] = cb.checked;
      saveState();
      updateProgressUI();
    });
  });

  // QA Notes
  document.querySelectorAll('.qa-note-input').forEach((input) => {
    const key = input.dataset.note;
    if (state.notes[key]) input.value = state.notes[key];
    input.addEventListener('input', () => {
      state.notes[key] = input.value;
      saveState();
    });
  });

  // Verdict Buttons
  function updateVerdictsUI() {
    document.querySelectorAll('.verdict-btn').forEach((btn) => {
      const key = btn.dataset.verdict;
      const val = btn.dataset.val;
      btn.classList.toggle('is-pass', state.verdicts[key] === 'pass' && val === 'pass');
      btn.classList.toggle('is-fail', state.verdicts[key] === 'fail' && val === 'fail');
    });
  }

  document.querySelectorAll('.verdict-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.verdict;
      const val = btn.dataset.val;
      state.verdicts[key] = state.verdicts[key] === val ? null : val;
      saveState();
      updateVerdictsUI();
    });
  });

  // GIF / Screenshot Local Preview Loader
  document.querySelectorAll('.gif-box').forEach((box) => {
    const fileInput = box.querySelector('.gif-file-input');
    const img = box.querySelector('.gif-preview');
    const clearBtn = box.querySelector('.btn-clear-gif');
    let objectUrl = null;

    if (fileInput) {
      fileInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        objectUrl = URL.createObjectURL(file);
        if (img) img.src = objectUrl;
        box.classList.add('has-gif');
        if (clearBtn) clearBtn.style.display = 'inline-flex';
        showToast(`Loaded preview: ${file.name}`);
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        objectUrl = null;
        if (img) img.src = '';
        if (fileInput) fileInput.value = '';
        box.classList.remove('has-gif');
        clearBtn.style.display = 'none';
      });
    }
  });

  // Station 2: Sample Graphic Copy-to-Clipboard
  const copyImgBtn = document.getElementById('btn-copy-sample-img');
  if (copyImgBtn) {
    copyImgBtn.addEventListener('click', async () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 480;
        canvas.height = 180;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#131724';
        ctx.fillRect(0, 0, 480, 180);
        ctx.strokeStyle = '#6366f1';
        ctx.lineWidth = 6;
        ctx.strokeRect(8, 8, 464, 164);
        ctx.fillStyle = '#a5b4fc';
        ctx.font = 'bold 22px -apple-system, sans-serif';
        ctx.fillText('Pena Sticky Note Paste Test', 28, 74);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '15px -apple-system, sans-serif';
        ctx.fillText('Paste succeeded! (480x180 sample PNG)', 28, 112);
        ctx.fillStyle = '#34d399';
        ctx.fillText('Pena v1.0.2 · Interactive Walkthrough', 28, 144);

        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        showToast('Sample PNG copied! Press Ctrl+V inside a Pena Sticky Note.');
      } catch (_) {
        showToast('Clipboard image write blocked — take a quick screenshot instead.');
      }
    });
  }

  // Station 4: Live Recording Stage Canvas Animation + Timer
  const recCanvas = document.getElementById('wt-rec-canvas');
  const recClock = document.getElementById('wt-rec-clock');
  const toggleAnimBtn = document.getElementById('btn-toggle-anim');
  if (recCanvas && recCanvas.getContext) {
    const ctx = recCanvas.getContext('2d');
    const prefersReduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let animRunning = !prefersReduced;
    let startTs = performance.now();
    let elapsedPaused = 0;

    function renderCanvasAt(t) {
      ctx.fillStyle = '#0b0e17';
      ctx.fillRect(0, 0, recCanvas.width, recCanvas.height);
      ctx.strokeStyle = 'rgba(129, 140, 248, 0.12)';
      ctx.lineWidth = 1;
      for (let x = 20; x < recCanvas.width; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, recCanvas.height);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.strokeStyle = '#6366f1';
      ctx.lineWidth = 3;
      for (let x = 0; x <= recCanvas.width; x += 4) {
        const y = 50 + Math.sin(x * 0.045 + t * 3.2) * 24;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      const orbX = 24 + ((t * 68) % (recCanvas.width - 48));
      const orbY = 50 + Math.sin(orbX * 0.045 + t * 3.2) * 24;
      ctx.beginPath();
      ctx.fillStyle = '#34d399';
      ctx.arc(orbX, orbY, 7, 0, Math.PI * 2);
      ctx.fill();
      if (recClock) {
        const mins = String(Math.floor(t / 60)).padStart(2, '0');
        const secs = String(Math.floor(t % 60)).padStart(2, '0');
        const tenths = Math.floor((t * 10) % 10);
        recClock.textContent = `${mins}:${secs}.${tenths}`;
      }
    }

    function drawFrame(now) {
      if (animRunning) {
        const elapsedMs = now - startTs + elapsedPaused;
        renderCanvasAt(elapsedMs / 1000);
        requestAnimationFrame(drawFrame);
      }
    }
    renderCanvasAt(0);
    if (animRunning) {
      requestAnimationFrame(drawFrame);
    } else if (toggleAnimBtn) {
      toggleAnimBtn.textContent = 'Resume Motion';
    }

    if (toggleAnimBtn) {
      toggleAnimBtn.addEventListener('click', () => {
        if (animRunning) {
          elapsedPaused += performance.now() - startTs;
          animRunning = false;
          toggleAnimBtn.textContent = 'Resume Motion';
        } else {
          startTs = performance.now();
          animRunning = true;
          toggleAnimBtn.textContent = 'Pause Motion';
          requestAnimationFrame(drawFrame);
        }
      });
    }
  }

  // Station 5: Reset Unicode Formatter Sample Text
  const resetFmtBtn = document.getElementById('btn-reset-formatter');
  if (resetFmtBtn) {
    resetFmtBtn.addEventListener('click', () => {
      const inp = document.getElementById('fmt-input');
      const ta = document.getElementById('fmt-textarea');
      const ed = document.getElementById('fmt-editable');
      if (inp) inp.value = 'Quarterly Launch Update: Make this Bold, Italic, or UPPERCASE';
      if (ta) ta.value = 'Shipping Pena v1.0.2 today! Try formatting key phrases into Bold, Italic, Serif, or Monospace Code like npm run test right inside this box.';
      if (ed) ed.textContent = 'Select any words in this contenteditable block and right-click to open Pena Text Formatter. With Keyboard Shortcuts ticked in the popup, you can also press Ctrl+B, Ctrl+I, or Ctrl+Shift+C.';
      showToast('Sample formatter text restored.');
    });
  }

  // Station 7: Scroll-Hide Sensor Indicator
  const scrollInd = document.getElementById('scroll-indicator');
  let lastScrollY = window.scrollY;
  window.addEventListener('scroll', () => {
    const curr = Math.round(window.scrollY);
    const dir = curr > lastScrollY ? 'Scrolling Down ↓' : (curr < lastScrollY ? 'Scrolling Up ↑' : 'Idle');
    lastScrollY = curr;
    if (scrollInd) scrollInd.textContent = `Scroll Y: ${curr}px (${dir})`;
  }, { passive: true });

  // Station 8: Reload Persistence Helper
  const reloadBtn = document.getElementById('btn-reload-test');
  if (reloadBtn) {
    reloadBtn.addEventListener('click', () => window.location.reload());
  }

  // Export QA Report (Markdown)
  const exportBtn = document.getElementById('btn-export-qa');
  if (exportBtn) {
    exportBtn.addEventListener('click', async () => {
      const stationNames = {
        s1: '1. Highlight, Censor & Layers',
        s2: '2. Sticky Notes & Scrollable Pinning',
        s3: '3. 5-Mode Screenshots & Studio Highlighter',
        s4: '4. Screen Recording, MP4 & GIF Export',
        s5: '5. Unicode Text Formatter Anywhere',
        s6: '6. World Clock & Timezone Planner',
        s7: '7. Popup Bar v2, Floating Corner & Theme Engine',
        s8: '8. Redesigned Banner, Header Settings & Privacy'
      };

      let md = `# Pena v1.1.0 Walkthrough QA Report\nDate: ${new Date().toLocaleString()}\n\n`;
      Object.keys(stationNames).forEach((st) => {
        const verdict = state.verdicts[st] ? state.verdicts[st].toUpperCase() : 'UNRATED';
        const note = state.notes[st] ? state.notes[st].trim() : 'None';
        md += `## ${stationNames[st]} — [${verdict}]\n`;
        document.querySelectorAll(`input[data-step^="${st}-"]`).forEach((cb) => {
          const strong = cb.nextElementSibling && cb.nextElementSibling.querySelector('strong');
          const label = strong ? strong.textContent : cb.dataset.step;
          md += `- [${cb.checked ? 'x' : ' '}] ${label}\n`;
        });
        md += `**Notes:** ${note}\n\n`;
      });

      try {
        await navigator.clipboard.writeText(md);
        showToast('QA Report copied as Markdown!');
      } catch (_) {
        showToast('Could not access clipboard automatically.');
      }
    });
  }

  // Reset All Progress (non-blocking inline two-step confirm)
  const resetAllBtn = document.getElementById('btn-reset-all');
  if (resetAllBtn) {
    let resetArmedUntil = 0;
    resetAllBtn.addEventListener('click', () => {
      const now = Date.now();
      if (now > resetArmedUntil) {
        resetArmedUntil = now + 4500;
        const orig = resetAllBtn.textContent;
        resetAllBtn.textContent = 'Click again to confirm reset';
        setTimeout(() => {
          if (Date.now() > resetArmedUntil) resetAllBtn.textContent = orig;
        }, 4600);
        return;
      }
      resetArmedUntil = 0;
      resetAllBtn.textContent = 'Reset Progress';
      state = { theme: state.theme, steps: {}, notes: {}, verdicts: {} };
      saveState();
      document.querySelectorAll('.qa-note-input').forEach((i) => { i.value = ''; });
      updateProgressUI();
      updateVerdictsUI();
      showToast('Walkthrough progress cleared.');
    });
  }

  updateProgressUI();
  updateVerdictsUI();
})();
