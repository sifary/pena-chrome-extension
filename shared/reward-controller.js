/**
 * Pena Moments Motion & Reward Controller + Local Capability Collections Tracker
 * Zero-build MV3 classic script (attaches to window/self.PenaV2)
 * - Compositor-only transform/opacity via Web Animations API (Element.animate)
 * - Central prefers-reduced-motion staticReveal substitution
 * - Cooldowns, <= 12 temporary nodes cap, deterministic animation cancellation & cleanup
 * - Never dims/flashes host pages or steals keyboard focus
 */
(function (root) {
  'use strict';

  const PenaV2 = root.PenaV2 || (root.PenaV2 = {});

  const activeAnimations = new Set();
  const activeNodes = new Set();
  const cooldownMap = new Map();
  let cachedSettings = null;
  let liveRegionEl = null;

  function hasChromeStorage(area) {
    return typeof chrome !== 'undefined' && chrome.storage && chrome.storage[area];
  }

  function storageGet(area, key, fallback) {
    return new Promise((resolve) => {
      try {
        if (hasChromeStorage(area)) {
          chrome.storage[area].get([key], (res) => {
            if (chrome.runtime && chrome.runtime.lastError) {
              resolve(fallback);
              return;
            }
            resolve(res && res[key] !== undefined ? res[key] : fallback);
          });
          return;
        }
        if (typeof localStorage !== 'undefined') {
          const raw = localStorage.getItem(key);
          if (raw) {
            resolve(JSON.parse(raw));
            return;
          }
        }
      } catch (_) {}
      resolve(fallback);
    });
  }

  function storageSet(area, key, value) {
    return new Promise((resolve) => {
      try {
        if (hasChromeStorage(area)) {
          chrome.storage[area].set({ [key]: value }, () => {
            resolve(!chrome.runtime?.lastError);
          });
          return;
        }
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(key, JSON.stringify(value));
          resolve(true);
          return;
        }
      } catch (_) {}
      resolve(false);
    });
  }

  function isReducedMotionPreferred() {
    try {
      return typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (_) {
      return false;
    }
  }

  async function getRewardSettings() {
    const defaults = PenaV2.DEFAULT_REWARD_SETTINGS || {
      rewardMode: 'balanced',
      milestoneCards: true,
      particles: true,
      sounds: false
    };
    const stored = await storageGet('sync', PenaV2.REWARD_SETTINGS_KEY || 'exl_reward_settings', null);
    cachedSettings = { ...defaults, ...(stored && typeof stored === 'object' ? stored : {}) };
    return cachedSettings;
  }

  async function saveRewardSettings(patch) {
    const curr = await getRewardSettings();
    const next = { ...curr, ...(patch || {}) };
    cachedSettings = next;
    await storageSet('sync', PenaV2.REWARD_SETTINGS_KEY || 'exl_reward_settings', next);
    return next;
  }

  function resolveReward(recipe, settings) {
    const mode = settings?.rewardMode || 'balanced';
    const reduced = isReducedMotionPreferred() || mode === 'reduced';
    if (mode === 'off') {
      return { ...recipe, effect: 'silentStatus', duration: 0, particleCount: 0, reduced: true, off: true };
    }
    if (reduced) {
      return { ...recipe, effect: 'staticReveal', duration: 120, particleCount: 0, reduced: true, off: false };
    }
    const maxP = PenaV2.REWARD_POLICY?.maximumParticles || 8;
    const desired = settings?.particles === false
      ? 0
      : (recipe.particles?.[mode] ?? recipe.particles?.balanced ?? 0);
    return {
      ...recipe,
      particleCount: Math.max(0, Math.min(maxP, desired)),
      reduced: false,
      off: false
    };
  }

  function announceStatus(text, container) {
    if (!text || typeof document === 'undefined') return;
    try {
      if (!liveRegionEl || !liveRegionEl.isConnected) {
        liveRegionEl = document.createElement('div');
        liveRegionEl.className = 'pena-sr-only';
        liveRegionEl.setAttribute('role', 'status');
        liveRegionEl.setAttribute('aria-live', 'polite');
        liveRegionEl.setAttribute('aria-atomic', 'true');
        (container || document.body || document.documentElement).appendChild(liveRegionEl);
      }
      liveRegionEl.textContent = '';
      setTimeout(() => {
        if (liveRegionEl) liveRegionEl.textContent = String(text);
      }, 20);
    } catch (_) {}
  }

  function getOverlayContainer(preferredRoot) {
    if (typeof document === 'undefined') return null;
    if (preferredRoot && preferredRoot.nodeType === 11) {
      // ShadowRoot
      if (PenaV2.ensureRewardStyles) PenaV2.ensureRewardStyles(preferredRoot);
      let layer = preferredRoot.querySelector('.pena-reward-layer');
      if (!layer) {
        layer = document.createElement('div');
        layer.className = 'pena-reward-layer';
        preferredRoot.appendChild(layer);
      }
      return layer;
    }
    if (PenaV2.ensureRewardStyles) PenaV2.ensureRewardStyles(document.head);
    // On host web pages, mount temporary nodes inside Pena's Shadow DOM host if available
    const isExtPage = typeof location !== 'undefined' && location.protocol === 'chrome-extension:';
    if (!isExtPage) {
      const overlayHost = document.getElementById('pena-highlighter-overlay-host');
      if (overlayHost && overlayHost.shadowRoot) {
        return getOverlayContainer(overlayHost.shadowRoot);
      }
      const fabHost = document.getElementById('pena-floating-corner-host');
      if (fabHost && fabHost.shadowRoot) {
        return getOverlayContainer(fabHost.shadowRoot);
      }
    }
    let layer = document.getElementById('pena-page-reward-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'pena-page-reward-layer';
      layer.className = 'pena-reward-layer';
      (document.body || document.documentElement).appendChild(layer);
    }
    return layer;
  }

  function trackNode(node) {
    const cap = PenaV2.REWARD_POLICY?.maxSimultaneousNodes || 12;
    while (activeNodes.size >= cap) {
      const oldest = activeNodes.values().next().value;
      if (!oldest) break;
      activeNodes.delete(oldest);
      try { oldest.remove(); } catch (_) {}
    }
    activeNodes.add(node);
    return node;
  }

  function untrackNode(node) {
    activeNodes.delete(node);
    try { node.remove(); } catch (_) {}
  }

  function runAnim(el, keyframes, options) {
    if (!el || typeof el.animate !== 'function') {
      return Promise.resolve();
    }
    try {
      const anim = el.animate(keyframes, options);
      activeAnimations.add(anim);
      return anim.finished
        .catch(() => {})
        .finally(() => {
          activeAnimations.delete(anim);
        });
    } catch (_) {
      return Promise.resolve();
    }
  }

  function spawnParticles(layer, originX, originY, count, palette) {
    if (!layer || !count || count <= 0) return;
    const colors = palette || ['#6366f1', '#fbbf24', '#34d399', '#ee5a6f'];
    const maxDist = 18;
    for (let i = 0; i < count; i++) {
      const p = trackNode(document.createElement('span'));
      p.className = 'pena-reward-node pena-reward-particle';
      const angle = (Math.PI * 2 * i) / count + (i % 2 ? 0.25 : -0.15);
      const dist = 12 + (i % 3) * 4;
      const dx = Math.round(Math.cos(angle) * Math.min(maxDist, dist));
      const dy = Math.round(Math.sin(angle) * Math.min(maxDist, dist));
      p.style.left = `${Math.round(originX - 3)}px`;
      p.style.top = `${Math.round(originY - 3)}px`;
      p.style.background = colors[i % colors.length];
      layer.appendChild(p);
      runAnim(
        p,
        [
          { transform: 'translate3d(0,0,0) scale(0.5)', opacity: 0.95 },
          { transform: `translate3d(${dx}px,${dy}px,0) scale(1)`, opacity: 0.85, offset: 0.55 },
          { transform: `translate3d(${Math.round(dx * 1.2)}px,${Math.round(dy * 1.2)}px,0) scale(0.2)`, opacity: 0 }
        ],
        { duration: 360, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' }
      ).finally(() => untrackNode(p));
    }
  }

  function showStatusPill(layer, title, reduced) {
    if (!layer || !title) return;
    const pill = trackNode(document.createElement('div'));
    pill.className = 'pena-reward-status-pill';
    const checkSvg = PenaV2.UI_ICONS?.check || '';
    const iconSpan = document.createElement('span');
    iconSpan.innerHTML = checkSvg;
    const textSpan = document.createElement('span');
    textSpan.textContent = title;
    pill.appendChild(iconSpan);
    pill.appendChild(textSpan);
    layer.appendChild(pill);
    const enterKeyframes = reduced
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [
          { opacity: 0, transform: 'translate3d(0, 8px, 0) scale(0.96)' },
          { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' }
        ];
    runAnim(pill, enterKeyframes, { duration: reduced ? 120 : 180, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' })
      .then(() => new Promise((r) => setTimeout(r, 1500)))
      .then(() => runAnim(pill, [{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }))
      .finally(() => untrackNode(pill));
  }

  function getRect(elOrRect) {
    if (!elOrRect) return null;
    if (typeof elOrRect.getBoundingClientRect === 'function') {
      const r = elOrRect.getBoundingClientRect();
      if (r && (r.width > 0 || r.height > 0)) return r;
    }
    if (typeof elOrRect.left === 'number' && typeof elOrRect.top === 'number') {
      return elOrRect;
    }
    return null;
  }

  async function playInkSweep(resolved, event) {
    const spans = Array.isArray(event.spans) ? event.spans.filter((s) => s && s.isConnected) : [];
    const capped = spans.slice(0, 6);
    if (!resolved.reduced && capped.length > 0) {
      capped.forEach((span, idx) => {
        runAnim(
          span,
          [
            { opacity: 0.35, filter: 'brightness(1.12)' },
            { opacity: 1, filter: 'brightness(1)' }
          ],
          {
            duration: 180,
            delay: Math.min(idx * 16, 80),
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)'
          }
        );
      });
    } else if (resolved.reduced && capped.length > 0) {
      capped.forEach((span) => {
        runAnim(span, [{ opacity: 0.72 }, { opacity: 1 }], { duration: 120, easing: 'ease-out' });
      });
    }

    const swatchEl = event.swatchEl && event.swatchEl.isConnected ? event.swatchEl : null;
    if (swatchEl && !resolved.reduced) {
      runAnim(
        swatchEl,
        [
          { transform: 'scale(0.94)' },
          { transform: 'scale(1.04)', offset: 0.65 },
          { transform: 'scale(1)' }
        ],
        { duration: 220, easing: 'cubic-bezier(0.34, 1.35, 0.64, 1)' }
      );
      const rect = getRect(swatchEl);
      const layer = getOverlayContainer(event.shadowRoot);
      if (rect && layer) {
        const spark = trackNode(document.createElement('span'));
        spark.className = 'pena-reward-node pena-reward-spark';
        spark.innerHTML = PenaV2.UI_ICONS?.sparkles || '';
        spark.style.left = `${Math.round(rect.right - 2)}px`;
        spark.style.top = `${Math.round(rect.top - 8)}px`;
        layer.appendChild(spark);
        runAnim(
          spark,
          [
            { opacity: 0, transform: 'scale(0.75)' },
            { opacity: 1, transform: 'scale(1)', offset: 0.45 },
            { opacity: 0, transform: 'scale(0.85) translate3d(0,-3px,0)' }
          ],
          { duration: 260, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' }
        ).finally(() => untrackNode(spark));
      }
    }
  }

  async function playNoteUnfold(resolved, event) {
    const targetEl = event.targetEl && event.targetEl.isConnected ? event.targetEl : null;
    const srcRect = getRect(event.sourceRect || event.source);
    const dstRect = getRect(targetEl);
    const layer = getOverlayContainer(event.shadowRoot);

    if (resolved.reduced) {
      if (targetEl) {
        runAnim(targetEl, [{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: 'ease-out' });
      }
      return;
    }

    let aborted = false;
    const abortOnFocus = () => { aborted = true; };
    if (targetEl) {
      targetEl.addEventListener('focusin', abortOnFocus, { once: true });
    }

    if (srcRect && dstRect && layer) {
      const ghost = trackNode(document.createElement('div'));
      ghost.className = 'pena-reward-node pena-reward-ghost-card';
      if (event.color) ghost.style.background = event.color;
      const sx = srcRect.left + srcRect.width / 2 - 12;
      const sy = srcRect.top + srcRect.height / 2 - 9;
      let dx = (dstRect.left + Math.min(dstRect.width, 200) / 2 - 12) - sx;
      let dy = (dstRect.top + 28) - sy;
      const dist = Math.hypot(dx, dy);
      if (dist > 320 && dist > 0) {
        const scale = 320 / dist;
        dx *= scale;
        dy *= scale;
      }
      const midX = dx * 0.5;
      const midY = dy * 0.5 - Math.min(24, Math.max(10, dist * 0.12));
      ghost.style.left = `${Math.round(sx)}px`;
      ghost.style.top = `${Math.round(sy)}px`;
      layer.appendChild(ghost);
      await runAnim(
        ghost,
        [
          { transform: 'translate3d(0,0,0) scale(0.85)', opacity: 0.85 },
          { transform: `translate3d(${Math.round(midX)}px,${Math.round(midY)}px,0) scale(1.15)`, opacity: 0.92, offset: 0.55 },
          { transform: `translate3d(${Math.round(dx)}px,${Math.round(dy)}px,0) scale(1.45)`, opacity: 0 }
        ],
        { duration: 280, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' }
      );
      untrackNode(ghost);
    }

    if (!aborted && targetEl && targetEl.isConnected) {
      await runAnim(
        targetEl,
        [
          { opacity: 0, transform: 'scale(0.96)' },
          { opacity: 1, transform: 'scale(1.015)', offset: 0.72 },
          { opacity: 1, transform: 'scale(1)' }
        ],
        { duration: 220, easing: 'cubic-bezier(0.34, 1.35, 0.64, 1)' }
      );
      const pinBtn = targetEl.querySelector('.exl-hl-note-pin-btn');
      if (pinBtn) {
        runAnim(
          pinBtn,
          [
            { transform: 'rotate(0deg)' },
            { transform: 'rotate(-8deg)', offset: 0.45 },
            { transform: 'rotate(0deg)' }
          ],
          { duration: 180, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
        );
      }
    }
    if (targetEl) {
      targetEl.removeEventListener('focusin', abortOnFocus);
    }
  }

  async function playCaptureToShots(resolved, event) {
    const layer = getOverlayContainer(event.shadowRoot);
    const dstRect = getRect(event.destination);
    const srcRect = getRect(event.sourceRect || event.source) || {
      left: Math.max(24, (window.innerWidth || 800) / 2 - 36),
      top: Math.max(24, (window.innerHeight || 600) / 2 - 22),
      width: 72,
      height: 45
    };

    if (resolved.reduced || !layer) {
      if (layer) showStatusPill(layer, event.title || 'Saved to Shots', true);
      return;
    }

    const thumb = trackNode(document.createElement('div'));
    thumb.className = 'pena-reward-node pena-reward-capture-thumb';
    if (typeof event.thumbnail === 'string' && event.thumbnail.startsWith('data:image/')) {
      const img = document.createElement('img');
      img.src = event.thumbnail;
      img.alt = '';
      thumb.appendChild(img);
    } else {
      thumb.innerHTML = PenaV2.UI_ICONS?.camera || '';
    }
    const sx = srcRect.left + (srcRect.width - 72) / 2;
    const sy = srcRect.top + (srcRect.height - 45) / 2;
    const targetX = dstRect ? dstRect.left : (window.innerWidth || 800) - 88;
    const targetY = dstRect ? dstRect.top : 44;
    let dx = targetX - sx;
    let dy = targetY - sy;
    const dist = Math.hypot(dx, dy);
    if (dist > 420 && dist > 0) {
      const scale = 420 / dist;
      dx *= scale;
      dy *= scale;
    }
    thumb.style.left = `${Math.round(sx)}px`;
    thumb.style.top = `${Math.round(sy)}px`;
    layer.appendChild(thumb);

    await runAnim(
      thumb,
      [
        { opacity: 0, transform: 'translate3d(0,0,0) scale(0.88)' },
        { opacity: 1, transform: 'translate3d(0,0,0) scale(1)', offset: 0.3 },
        { opacity: 0.9, transform: `translate3d(${Math.round(dx)}px,${Math.round(dy)}px,0) scale(0.32)` }
      ],
      { duration: 480, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' }
    );
    untrackNode(thumb);

    if (event.destination && event.destination.isConnected) {
      runAnim(
        event.destination,
        [
          { transform: 'scale(1)' },
          { transform: 'scale(1.12)', offset: 0.5 },
          { transform: 'scale(1)' }
        ],
        { duration: 200, easing: 'cubic-bezier(0.34, 1.35, 0.64, 1)' }
      );
    }
    if (resolved.particleCount > 0) {
      spawnParticles(layer, sx + dx + 20, sy + dy + 14, resolved.particleCount);
    }
    showStatusPill(layer, event.title || 'Saved to Shots', false);
  }

  async function playRecordingResolve(resolved, event) {
    const layer = getOverlayContainer(event.shadowRoot);
    const dest = event.destination && event.destination.isConnected ? event.destination : null;
    if (dest && !resolved.reduced) {
      runAnim(
        dest,
        [
          { transform: 'scale(0.96)' },
          { transform: 'scale(1.03)', offset: 0.6 },
          { transform: 'scale(1)' }
        ],
        { duration: 240, easing: 'cubic-bezier(0.34, 1.35, 0.64, 1)' }
      );
      const r = getRect(dest);
      if (r && layer && resolved.particleCount > 0) {
        spawnParticles(layer, r.left + r.width / 2, r.top + r.height / 2, resolved.particleCount, ['#34d399', '#6366f1']);
      }
    }
    if (layer) {
      showStatusPill(layer, event.title || 'Recording saved locally', resolved.reduced);
    }
  }

  async function playMilestoneCard(resolved, event, settings) {
    // Strictly Pena-owned surfaces only — never dim or block host webpages
    const isPenaSurface = typeof location !== 'undefined' && (
      location.protocol === 'chrome-extension:' ||
      Boolean(document.getElementById('wt-context-banner')) ||
      Boolean(document.querySelector('[data-pena-surface]'))
    );
    if (!isPenaSurface || settings.milestoneCards === false) {
      const layer = getOverlayContainer(event.shadowRoot);
      if (layer) showStatusPill(layer, event.title || resolved.title, true);
      return;
    }

    const milestoneKey = event.milestoneKey || resolved.milestoneKey;
    if (milestoneKey) {
      const milestones = await storageGet('local', PenaV2.REWARD_MILESTONES_KEY || 'exl_reward_milestones_v1', {});
      if (milestones && milestones[milestoneKey]) {
        // Already celebrated once — downgrade to Tier 2 Safe Seal
        const layer = getOverlayContainer(event.shadowRoot);
        if (layer) showStatusPill(layer, event.repeatTitle || 'Backup ready', resolved.reduced);
        return;
      }
      // Persist BEFORE playback to prevent duplicate multi-tab replays
      await storageSet('local', PenaV2.REWARD_MILESTONES_KEY || 'exl_reward_milestones_v1', {
        ...(milestones || {}),
        [milestoneKey]: Date.now()
      });
    }

    if (PenaV2.ensureRewardStyles) PenaV2.ensureRewardStyles(document.head);
    const existing = document.getElementById('pena-milestone-backdrop');
    if (existing) existing.remove();

    const compact = Boolean(event.compact) || (window.innerWidth > 0 && window.innerWidth <= 440 && window.innerHeight <= 620);
    const backdrop = document.createElement('div');
    backdrop.id = 'pena-milestone-backdrop';
    backdrop.className = 'pena-milestone-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', event.title || resolved.title || 'Milestone reached');

    const card = document.createElement('div');
    card.className = `pena-milestone-card${compact ? ' is-compact' : ''}`;

    const emblem = document.createElement('div');
    emblem.className = 'pena-milestone-emblem';
    emblem.innerHTML = `<span class="pena-milestone-ring"></span>${PenaV2.UI_ICONS?.shieldCheck || ''}`;

    const h3 = document.createElement('h3');
    h3.className = 'pena-milestone-title';
    h3.textContent = event.title || resolved.title || 'Milestone reached';

    const p = document.createElement('p');
    p.className = 'pena-milestone-body';
    p.textContent = event.body || resolved.body || '';

    const actions = document.createElement('div');
    actions.className = 'pena-milestone-actions';

    const closeCard = () => {
      backdrop.remove();
      if (typeof event.onClose === 'function') event.onClose();
    };

    const primaryBtn = document.createElement('button');
    primaryBtn.type = 'button';
    primaryBtn.className = 'pena-milestone-btn is-primary';
    primaryBtn.textContent = event.primaryLabel || 'Done';
    primaryBtn.addEventListener('click', closeCard);
    actions.appendChild(primaryBtn);

    if (typeof event.onSecondary === 'function' && event.secondaryLabel) {
      const secBtn = document.createElement('button');
      secBtn.type = 'button';
      secBtn.className = 'pena-milestone-btn';
      secBtn.textContent = event.secondaryLabel;
      secBtn.addEventListener('click', () => {
        closeCard();
        event.onSecondary();
      });
      actions.appendChild(secBtn);
    }

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeCard();
    });

    card.appendChild(emblem);
    card.appendChild(h3);
    card.appendChild(p);
    card.appendChild(actions);
    backdrop.appendChild(card);
    document.body.appendChild(backdrop);

    if (resolved.reduced) {
      runAnim(backdrop, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
    } else {
      runAnim(backdrop, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
      runAnim(
        card,
        [
          { opacity: 0, transform: 'scale(0.92) translate3d(0,8px,0)' },
          { opacity: 1, transform: 'scale(1.015) translate3d(0,0,0)', offset: 0.72 },
          { opacity: 1, transform: 'scale(1) translate3d(0,0,0)' }
        ],
        { duration: 360, easing: 'cubic-bezier(0.34, 1.35, 0.64, 1)' }
      );
      const ring = emblem.querySelector('.pena-milestone-ring');
      if (ring) {
        runAnim(
          ring,
          [
            { opacity: 0.75, transform: 'scale(0.94)' },
            { opacity: 0, transform: 'scale(1.38)' }
          ],
          { duration: 540, delay: 180, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' }
        );
      }
      if (resolved.particleCount > 0) {
        const layer = getOverlayContainer();
        const r = getRect(emblem);
        if (layer && r) {
          spawnParticles(layer, r.left + r.width / 2, r.top + r.height / 2, resolved.particleCount);
        }
      }
    }
  }

  async function reward(event) {
    if (!event || !event.type) return { played: false, reason: 'missing-type' };
    const recipes = PenaV2.REWARD_RECIPES || {};
    const recipe = recipes[event.type] || {
      tier: event.tier || 1,
      effect: 'staticReveal',
      duration: 160,
      particles: { calm: 0, balanced: 0, playful: 0 },
      title: event.title || ''
    };

    const policy = PenaV2.REWARD_POLICY || {};
    const key = event.cooldownKey || `${event.type}:${event.entityId || 'global'}`;
    const cooldownMs = event.type === 'highlight-applied'
      ? (policy.highlightCooldownMs || 250)
      : event.type === 'note-unfold'
        ? (policy.noteUnfoldCooldownMs || 800)
        : event.type === 'screenshot-saved'
          ? (policy.captureTravelCooldownMs || 700)
          : recipe.tier === 2
            ? (policy.workflowCooldownMs || 4000)
            : (policy.routineCooldownMs || 1200);

    const now = Date.now();
    const last = cooldownMap.get(key) || 0;
    if (recipe.tier < 3 && now - last < cooldownMs) {
      return { played: false, reason: 'cooldown' };
    }
    cooldownMap.set(key, now);

    const settings = cachedSettings || await getRewardSettings();
    const resolved = resolveReward(recipe, settings);

    const statusText = event.title || resolved.title;
    if (statusText) announceStatus(statusText);

    if (resolved.off) {
      return { played: false, reason: 'mode-off', resolved };
    }

    if (recipe.effect === 'inkSweep' || event.type === 'highlight-applied') {
      await playInkSweep(resolved, event);
    } else if (recipe.effect === 'noteUnfold') {
      await playNoteUnfold(resolved, event);
    } else if (recipe.effect === 'captureToShots') {
      await playCaptureToShots(resolved, event);
    } else if (recipe.effect === 'recordingResolve') {
      await playRecordingResolve(resolved, event);
    } else if (recipe.effect === 'milestoneCard') {
      await playMilestoneCard(resolved, event, settings);
    } else {
      const layer = getOverlayContainer(event.shadowRoot);
      if (layer && statusText && (recipe.tier >= 2 || event.showPill)) {
        showStatusPill(layer, statusText, resolved.reduced);
      }
    }

    return { played: true, resolved };
  }

  async function getCapabilityState() {
    const key = PenaV2.CAPABILITY_COLLECTIONS_KEY || 'exl_capability_collections_v1';
    const raw = await storageGet('local', key, {});
    return raw && typeof raw === 'object' ? raw : {};
  }

  async function recordCapability(capabilityId, meta) {
    if (!capabilityId) return null;
    const key = PenaV2.CAPABILITY_COLLECTIONS_KEY || 'exl_capability_collections_v1';
    const state = await getCapabilityState();
    const next = { ...state };
    if (capabilityId === 'capture-mode' && meta?.mode) {
      const modes = new Set(Array.isArray(next._captureModes) ? next._captureModes : []);
      modes.add(meta.mode);
      next._captureModes = Array.from(modes);
      if (modes.size >= 5 && !next['all-5-capture-modes']) {
        next['all-5-capture-modes'] = Date.now();
      }
    } else if (!next[capabilityId]) {
      next[capabilityId] = Date.now();
    }
    // Derive composite capabilities automatically
    if (next['first-mark'] && next['private-by-design'] && !next['highlight-and-redact']) {
      next['highlight-and-redact'] = Date.now();
    }
    await storageSet('local', key, next);
    return next;
  }

  function cancelAllRewards() {
    for (const anim of activeAnimations) {
      try { anim.cancel(); } catch (_) {}
    }
    activeAnimations.clear();
    for (const node of activeNodes) {
      try { node.remove(); } catch (_) {}
    }
    activeNodes.clear();
  }

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    try {
      chrome.storage.onChanged.addListener((changes, area) => {
        const key = PenaV2.REWARD_SETTINGS_KEY || 'exl_reward_settings';
        if (area === 'sync' && changes[key]) {
          const defaults = PenaV2.DEFAULT_REWARD_SETTINGS || {};
          cachedSettings = { ...defaults, ...(changes[key].newValue || {}) };
        }
      });
    } catch (_) {}
  }

  PenaV2.reward = reward;
  PenaV2.resolveReward = resolveReward;
  PenaV2.getRewardSettings = getRewardSettings;
  PenaV2.saveRewardSettings = saveRewardSettings;
  PenaV2.getCapabilityState = getCapabilityState;
  PenaV2.recordCapability = recordCapability;
  PenaV2.announceStatus = announceStatus;
  PenaV2.cancelAllRewards = cancelAllRewards;
})(typeof window !== 'undefined' ? window : self);
