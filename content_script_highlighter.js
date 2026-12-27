/**
 * Highlighter Content Script Controller
 * Orchestrates highlighter, sticky notes, bookmark manager, floating corner, and optional top banner.
 * Zero host-page layout shift on default page loads: banner is created lazily only when pinned,
 * and Shadow DOM hosts are mounted strictly out-of-flow.
 */

(function() {
  'use strict';

  const BANNER_ICONS = {
    highlight: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/></svg>',
    censor: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>',
    layers: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
    stickyNote: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z"/><path d="M15 3v6h6"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>',
    camera: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>',
    record: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/></svg>',
    stop: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>',
    themeAuto: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor"/></svg>',
    themeDark: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
    themeLight: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>',
    sidepanel: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="15" y1="3" x2="15" y2="21"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
    edit: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
    close: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>'
  };

  const HighlighterController = {
    isInitialized: false,
    isFeatureOff: false, // "Web Highlighter" switched off in the popup
    hasListeners: false,
    currentColor: null,
    bannerElement: null,
    currentUrl: null,
    urlCheckInterval: null,
    floatingButtonElement: null,
    floatingCornerHost: null,
    floatingCornerShadow: null,
    floatingCornerRoot: null,
    floatingCornerConfig: null,
    floatingCornerIsOpen: false,
    floatingCornerHoverTimer: null,
    floatingCornerPointerDownHandler: null,
    floatingCornerKeydownHandler: null,
    floatingCornerFullscreenHandler: null,
    floatingCornerScrollHandler: null,
    floatingCornerStorageListener: null,
    floatingBannerElement: null,
    undoNotificationTimer: null,
    closeButtonElement: null,
    bannerMode: 'hidden', // 'hidden' | 'floating' | 'sticky'
    isDragging: false,
    dragStartPos: { x: 0, y: 0 },

    // Radial menu + floating button state
    radialMenuState: {
      isExpanded: false,
      menuElement: null,
      items: [],
      radius: 120,
      innerRadius: 76,
      animationDelay: 20,
      keyboardHandler: null
    },
    floatingButtonPosition: { x: null, y: null },
    recordingStatusHandler: null,
    _appliedBodyPadding: { applied: false, origValue: '', origPriority: '' },

    isBannerVisible() {
      return Boolean(
        this.bannerElement &&
        this.bannerElement.isConnected &&
        this.bannerElement.style.display !== 'none'
      );
    },

    /**
     * Safe storage helpers to tolerate invalidated contexts
     */
    safeLocalGet(keys, cb) {
      try {
        chrome.storage.local.get(keys, (result) => {
          const err = chrome.runtime.lastError;
          if (err) {
            console.warn('[HighlighterController] storage.local.get failed:', err);
            cb({});
            return;
          }
          cb(result || {});
        });
      } catch (error) {
        console.warn('[HighlighterController] storage.local.get threw:', error);
        cb({});
      }
    },

    safeLocalSet(items, cb = () => {}) {
      try {
        chrome.storage.local.set(items, () => {
          const err = chrome.runtime.lastError;
          if (err) {
            console.warn('[HighlighterController] storage.local.set failed:', err);
          }
          cb();
        });
      } catch (error) {
        console.warn('[HighlighterController] storage.local.set threw:', error);
        cb();
      }
    },

    getActiveNoteColorId() {
      if (typeof Highlighter === 'undefined' || typeof Highlighter.getCurrentColor !== 'function') {
        return null;
      }

      const current = Highlighter.getCurrentColor();
      if (!current || current.id === undefined || current.id === null) {
        return null;
      }

      const rawId = current.id;
      if (typeof rawId === 'string') {
        return rawId.startsWith('hl-') ? rawId : `hl-${rawId}`;
      }

      return `hl-${rawId}`;
    },

    safeSyncGet(keys, cb) {
      try {
        chrome.storage.sync.get(keys, (result) => {
          const err = chrome.runtime.lastError;
          if (err) {
            console.warn('[HighlighterController] storage.sync.get failed:', err);
            cb({});
            return;
          }
          cb(result || {});
        });
      } catch (error) {
        console.warn('[HighlighterController] storage.sync.get threw:', error);
        cb({});
      }
    },

    ensureRadialStyles() {
      // No-op: Floating Corner v2 styles are encapsulated inside #pena-floating-corner-host Shadow DOM.
    },

    /**
     * Initialize controller
     * Follows best practices: feature flag check, early returns, error handling
     */
    async init() {
      // Idempotency check (best practice)
      if (this.isInitialized) return;

      console.log('[HighlighterController] Initializing...');

      try {
        // Check if feature is enabled (async - best practice)
        await this.loadSettings();
        this.isFeatureOff = !(await this.isFeatureEnabled());
        if (this.isFeatureOff) {
          console.log('[HighlighterController] Feature disabled in settings');
          this.removeEarlyLayoutAdjustment();
          // Text formatting, capture and recording have their own switches; also lets the highlighter be turned back on live
          this.initTextTools();
          this.setupListeners();
          return; // Early return (best practice)
        }

        // Initialize modules (sequential - best practice for dependencies)
        // LayerManager must be initialized first as other modules depend on it (lazy virtual default; 0 idle storage writes)
        if (typeof LayerManager !== 'undefined') {
          await LayerManager.init();
        }
        // Check per-site Highlighter disable list
        this.isHighlighterDisabledOnSite = await this.isHighlighterDisabledForSite();
        if (!this.isHighlighterDisabledOnSite) {
          await Highlighter.init();
          await StickyNotes.init();
        } else {
          // On disabled sites, avoid eager sticky-note initialization unless notes already exist for this URL
          if (typeof StickyNotes !== 'undefined' && typeof StickyNotes.hasSavedNotesForCurrentUrl === 'function') {
            const hasNotes = await StickyNotes.hasSavedNotesForCurrentUrl();
            if (hasNotes) {
              await StickyNotes.init();
            }
          }
        }
        // BookmarkManager is initialized lazily on demand (showBookmarkDialog / openPanel) to avoid eager storage loads on every tab

        this.initTextTools();

        // Load banner mode preference before deciding what to render
        await this.loadBannerMode();

        // Check if banner should be shown using new decision logic BEFORE creating UI
        const bannerResult = await this.shouldShowBannerForSite();
        
        if (bannerResult.show && this.bannerMode !== 'floating') {
          // Banner should show as sticky (default) unless explicitly set to floating
          this.createBanner();
          this.setupListeners();
          
          // Setup MutationObserver to watch for dynamically added fixed elements (only relevant for sticky)
          if (this.bannerMode === 'sticky') {
            this.setupFixedElementObserver();
          }
          
          // Hide floating affordances when sticky is active
          this.hideFloatingButton();
          this.hideFloatingBanner();
        } else {
          console.log('[HighlighterController] Banner not pinned for site:', bannerResult.reason);
          // Lazy-create banner: do NOT inject hidden #exl-hl-banner or mutate host body/html layout
          this.setupListeners();

          // Show floating button (out-of-flow Shadow DOM host; zero host layout shift)
          if (this.bannerMode !== 'sticky') {
            await this.checkAndShowFloatingButton();
          }
        }

        // Track current URL for SPA navigation detection
        this.currentUrl = window.location.href;

        this.isInitialized = true;
        console.log('[HighlighterController] Initialized successfully');
        
      } catch (error) {
        // Error handling (best practice: log with context, don't break extension)
        console.error('[HighlighterController] Error during initialization:', error);
        // Don't set isInitialized on error - allows retry
      }
    },

    async loadSettings() {
      if (typeof SettingsManager === 'undefined') return;
      await SettingsManager.load().catch((error) => {
        console.warn('[HighlighterController] Using default settings:', error?.message);
      });
    },

    /**
     * Initialize universal Unicode text formatting & keyboard shortcuts
     */
    initTextTools() {
      if (typeof ContextMenuHandler !== 'undefined') {
        ContextMenuHandler.init();
      }
      if (typeof KeyboardShortcuts !== 'undefined') {
        KeyboardShortcuts.init(typeof SettingsManager !== 'undefined' ? SettingsManager.get() : {});
      }
    },

    /**
     * Apply preferences saved in the popup to this open page
     */
    async applySavedSettings() {
      await this.loadSettings();
      this.isFeatureOff = !(await this.isFeatureEnabled());
      if (this.isFeatureOff) {
        this.removeEarlyLayoutAdjustment();
        this.cleanup();
      } else {
        await this.init();
      }
      this.initTextTools();
    },

    /**
     * Check if feature is enabled in settings
     * Uses SettingsManager if available, otherwise checks storage directly with consistent logic
     */
    async isFeatureEnabled() {
      // Try SettingsManager first (preferred method)
      if (typeof SettingsManager !== 'undefined') {
        return SettingsManager.isFeatureEnabled('highlighterEnabled');
      }
      
      // Fallback to direct storage check with consistent logic
      return new Promise((resolve) => {
        this.safeSyncGet(['exlibris'], (result) => {
          // Consistent check: !== false (undefined/true = enabled, false = disabled)
          const enabled = result.exlibris?.features?.highlighterEnabled !== false;
          resolve(enabled);
        });
      });
    },

    /**
     * Check if hostname is a default banner domain
     * Default banner domains show banner by default
     * @param {string} hostname - Hostname to check (optional, defaults to current)
     * @returns {boolean} True if domain is in default list
     */
    isDefaultBannerDomain() {
      return false;
    },

    /**
     * Check if URL or domain is in banner whitelist
     * @param {string} url - URL to check
     * @returns {Promise<boolean>} True if URL/domain is whitelisted
     */
    async isInBannerWhitelist(url) {
      return new Promise((resolve) => {
        this.safeLocalGet(['exl_hl_banner_whitelist'], (result) => {
          const whitelist = result.exl_hl_banner_whitelist || { domains: [], urls: [] };
          
          try {
            const urlObj = new URL(url);
            const hostname = urlObj.hostname.toLowerCase().replace(/^www\./, '');
            const urlPath = urlObj.href;
            
            // Check exact URL match
            if (whitelist.urls.includes(urlPath)) {
              resolve(true);
              return;
            }
            
            // Check domain match
            if (whitelist.domains.some(domain => {
              const checkDomain = domain.toLowerCase().replace(/^www\./, '');
              return hostname === checkDomain || hostname.endsWith('.' + checkDomain);
            })) {
              resolve(true);
              return;
            }
            
            resolve(false);
          } catch (error) {
            console.error('[HighlighterController] Error checking whitelist:', error);
            resolve(false);
          }
        });
      });
    },

    /**
     * Get domain from URL
     * @param {string} url - URL to extract domain from
     * @returns {string} Domain (hostname without www)
     */
    getDomainFromUrl(url) {
      try {
        const urlObj = new URL(url);
        return urlObj.hostname.toLowerCase().replace(/^www\./, '');
      } catch (error) {
        console.error('[HighlighterController] Error extracting domain:', error);
        return '';
      }
    },

    /**
     * Check if domain is permanently dismissed
     * @param {string} domain - Domain to check
     * @returns {Promise<boolean>} True if permanently dismissed
     */
    async isDomainPermanentlyDismissed(domain) {
      return new Promise((resolve) => {
        this.safeLocalGet(['exl_hl_banner_dismissals'], (result) => {
          const dismissals = result.exl_hl_banner_dismissals || {};
          const domainData = dismissals[domain] || {};
          resolve(domainData.dismissed === true);
        });
      });
    },

    /**
     * Check if URL is permanently dismissed
     * @param {string} url - URL to check
     * @returns {Promise<boolean>} True if permanently dismissed
     */
    async isUrlPermanentlyDismissed(url) {
      return new Promise((resolve) => {
        this.safeLocalGet(['exl_hl_banner_page_dismissals'], (result) => {
          const pageDismissals = result.exl_hl_banner_page_dismissals || {};
          resolve(pageDismissals[url] === true);
        });
      });
    },

    /**
     * Check if domain is dismissed in current session
     * @param {string} domain - Domain to check
     * @returns {boolean} True if dismissed in session
     */
    isDomainSessionDismissed(domain) {
      try {
        const sessionDismissals = JSON.parse(
          sessionStorage.getItem('exl_hl_banner_session_dismissals') || '{}'
        );
        return sessionDismissals[domain] === true;
      } catch (error) {
        return false;
      }
    },

    /**
     * Main function to determine if banner should show for a site
     * Checks: default domains, whitelist, permanent dismissals, session dismissals
     * @param {string} url - URL to check (optional, defaults to current)
     * @returns {Promise<{show: boolean, reason: string}>} Show status and reason
     */
    async shouldShowBannerForSite(url = null) {
      const currentUrl = url || window.location.href;
      const domain = this.getDomainFromUrl(currentUrl);

      // 1. Check if domain is in default banner domains
      if (this.isDefaultBannerDomain(domain)) {
        // Check dismissals for default domains
        const urlDismissed = await this.isUrlPermanentlyDismissed(currentUrl);
        const domainDismissed = await this.isDomainPermanentlyDismissed(domain);
        const sessionDismissed = this.isDomainSessionDismissed(domain);

        if (urlDismissed) {
          return { show: false, reason: 'url_permanently_dismissed' };
        }
        if (domainDismissed) {
          return { show: false, reason: 'domain_permanently_dismissed' };
        }
        if (sessionDismissed) {
          return { show: false, reason: 'session_dismissed' };
        }
        return { show: true, reason: 'default_domain' };
      }

      // 2. Check if site/URL is in whitelist
      const inWhitelist = await this.isInBannerWhitelist(currentUrl);
      if (inWhitelist) {
        // Check dismissals for whitelisted sites
        const urlDismissed = await this.isUrlPermanentlyDismissed(currentUrl);
        const domainDismissed = await this.isDomainPermanentlyDismissed(domain);
        const sessionDismissed = this.isDomainSessionDismissed(domain);

        if (urlDismissed) {
          return { show: false, reason: 'url_permanently_dismissed' };
        }
        if (domainDismissed) {
          return { show: false, reason: 'domain_permanently_dismissed' };
        }
        if (sessionDismissed) {
          return { show: false, reason: 'session_dismissed' };
        }
        return { show: true, reason: 'whitelisted' };
      }

      // 3. For non-default, non-whitelisted sites, don't show banner by default
      // Show floating button instead
      return { show: false, reason: 'not_default_or_whitelisted' };
    },

    /**
     * Check if banner should be shown for current URL
     * Legacy method - now uses shouldShowBannerForSite()
     * @returns {Promise<boolean>} True if banner should be shown
     */
    async shouldShowBanner() {
      const result = await this.shouldShowBannerForSite();
      return result.show;
    },

    /**
     * Check if banner is dismissed for a specific URL
     * @param {string} url - URL to check
     * @returns {Promise<boolean>} True if dismissed
     */
    async isBannerDismissed(url) {
      const result = await this.shouldShowBannerForSite(url);
      return !result.show;
    },

    /**
     * Track banner dismissal and increment count
     * @param {string} domain - Domain of the dismissal
     * @param {string} url - Full URL
     * @returns {Promise<{count: number, shouldShowModal: boolean}>} Dismissal info
     */
    async trackBannerDismissal(domain, url) {
      return new Promise((resolve) => {
        this.safeLocalGet(['exl_hl_banner_dismissals'], (result) => {
          const dismissals = result.exl_hl_banner_dismissals || {};
          
          if (!dismissals[domain]) {
            dismissals[domain] = {
              count: 0,
              dismissed: false,
              lastDismissed: null,
              modalShown: false
            };
          }
          
          // Increment count
          dismissals[domain].count = (dismissals[domain].count || 0) + 1;
          dismissals[domain].lastDismissed = Date.now();
          
          // Check if we should show modal (3rd attempt and modal not shown yet)
          const shouldShowModal = dismissals[domain].count === 3 && !dismissals[domain].modalShown;
          
          this.safeLocalSet({ exl_hl_banner_dismissals: dismissals }, () => {
            console.log(`[HighlighterController] Tracked dismissal for ${domain}, count: ${dismissals[domain].count}`);
            resolve({
              count: dismissals[domain].count,
              shouldShowModal: shouldShowModal
            });
          });
        });
      });
    },

    /**
     * Dismiss banner for session (temporary, resets on browser restart)
     * @param {string} domain - Domain to dismiss
     * @returns {void}
     */
    dismissBannerForSession(domain) {
      try {
        const sessionDismissals = JSON.parse(
          sessionStorage.getItem('exl_hl_banner_session_dismissals') || '{}'
        );
        sessionDismissals[domain] = true;
        sessionStorage.setItem('exl_hl_banner_session_dismissals', JSON.stringify(sessionDismissals));
        console.log('[HighlighterController] Banner dismissed for session:', domain);
      } catch (error) {
        console.error('[HighlighterController] Error setting session dismissal:', error);
      }
    },

    /**
     * Dismiss banner permanently for a specific URL
     * @param {string} url - URL to dismiss
     * @returns {Promise<void>}
     */
    async dismissBannerPermanentlyForUrl(url) {
      return new Promise((resolve) => {
        this.safeLocalGet(['exl_hl_banner_page_dismissals'], (result) => {
          const pageDismissals = result.exl_hl_banner_page_dismissals || {};
          pageDismissals[url] = true;
          this.safeLocalSet({ exl_hl_banner_page_dismissals: pageDismissals }, () => {
            console.log('[HighlighterController] Banner permanently dismissed for URL:', url);
            resolve();
          });
        });
      });
    },

    /**
     * Dismiss banner permanently for a domain
     * @param {string} domain - Domain to dismiss
     * @returns {Promise<void>}
     */
    async dismissBannerPermanentlyForDomain(domain) {
      return new Promise((resolve) => {
        this.safeLocalGet(['exl_hl_banner_dismissals'], (result) => {
          const dismissals = result.exl_hl_banner_dismissals || {};
          
          if (!dismissals[domain]) {
            dismissals[domain] = {};
          }
          
          dismissals[domain].dismissed = true;
          dismissals[domain].count = 0; // Reset count
          
          this.safeLocalSet({ exl_hl_banner_dismissals: dismissals }, () => {
            console.log('[HighlighterController] Banner permanently dismissed for domain:', domain);
            resolve();
          });
        });
      });
    },

    /**
     * Mark modal as shown for a domain (don't ask again)
     * @param {string} domain - Domain
     * @returns {Promise<void>}
     */
    async markModalShownForDomain(domain) {
      return new Promise((resolve) => {
        this.safeLocalGet(['exl_hl_banner_dismissals'], (result) => {
          const dismissals = result.exl_hl_banner_dismissals || {};
          
          if (!dismissals[domain]) {
            dismissals[domain] = {};
          }
          
          dismissals[domain].modalShown = true;
          dismissals[domain].count = 0; // Reset count
          
          this.safeLocalSet({ exl_hl_banner_dismissals: dismissals }, () => {
            resolve();
          });
        });
      });
    },

    /**
     * Add site to banner whitelist
     * @param {string} type - 'domain' or 'url'
     * @param {string} value - Domain or URL to add
     * @returns {Promise<boolean>} True if successful
     */
    async addToBannerWhitelist(type, value) {
      return new Promise((resolve) => {
        this.safeLocalGet(['exl_hl_banner_whitelist'], (result) => {
          const whitelist = result.exl_hl_banner_whitelist || { domains: [], urls: [] };
          
          try {
            if (type === 'domain') {
              const domain = value.toLowerCase().replace(/^www\./, '').replace(/^https?:\/\//, '').split('/')[0];
              if (!whitelist.domains.includes(domain)) {
                whitelist.domains.push(domain);
              }
            } else if (type === 'url') {
              const url = value.trim();
              if (!whitelist.urls.includes(url)) {
                whitelist.urls.push(url);
              }
            }
            
            this.safeLocalSet({ exl_hl_banner_whitelist: whitelist }, () => {
              console.log('[HighlighterController] Added to whitelist:', type, value);
              resolve(true);
            });
          } catch (error) {
            console.error('[HighlighterController] Error adding to whitelist:', error);
            resolve(false);
          }
        });
      });
    },

    /**
     * Remove site from banner whitelist
     * @param {string} type - 'domain' or 'url'
     * @param {string} value - Domain or URL to remove
     * @returns {Promise<boolean>} True if successful
     */
    async removeFromBannerWhitelist(type, value) {
      return new Promise((resolve) => {
        this.safeLocalGet(['exl_hl_banner_whitelist'], (result) => {
          const whitelist = result.exl_hl_banner_whitelist || { domains: [], urls: [] };
          
          try {
            if (type === 'domain') {
              const domain = value.toLowerCase().replace(/^www\./, '').replace(/^https?:\/\//, '').split('/')[0];
              whitelist.domains = whitelist.domains.filter(d => d !== domain);
            } else if (type === 'url') {
              whitelist.urls = whitelist.urls.filter(u => u !== value);
            }
            
            this.safeLocalSet({ exl_hl_banner_whitelist: whitelist }, () => {
              console.log('[HighlighterController] Removed from whitelist:', type, value);
              resolve(true);
            });
          } catch (error) {
            console.error('[HighlighterController] Error removing from whitelist:', error);
            resolve(false);
          }
        });
      });
    },

    /**
     * Check if floating button should be shown for current domain
     * Shows on non-default, non-whitelisted sites (or when banner is dismissed)
     * @returns {Promise<boolean>} True if floating button should show
     */
    async shouldShowFloatingButton(force = false) {
      try {
        if (typeof PenaV2 !== 'undefined' && typeof PenaV2.getFloatingConfig === 'function') {
          const cfg = await PenaV2.getFloatingConfig();
          this.floatingCornerConfig = cfg;
          if (cfg && cfg.enabled === false) {
            return false;
          }
        }

        // Exclude Salesforce domains
        const hostname = window.location.hostname.toLowerCase();
        const isSalesforce = /\.force\.com$|\.salesforce\.com$|\.lightning\.force\.com$/i.test(hostname);
        if (isSalesforce) {
          return false;
        }

        if (force) {
          return true;
        }

        // Show floating button if banner shouldn't be shown
        const bannerResult = await this.shouldShowBannerForSite();
        const shouldShow = !bannerResult.show;
        
        // Also check if banner element exists but is hidden
        if (this.bannerElement && this.bannerElement.style.display === 'none') {
          return true;
        }
        
        return shouldShow;
      } catch (error) {
        console.error('[HighlighterController] Error checking floating button eligibility:', error);
        // Default to showing on error (better UX - user can always dismiss)
        return true;
      }
    },

    /**
     * Create sticky banner UI
     * Unified dark-glass design matching Pena Side Panel & Popup Bar v2
     */
    createBanner() {
      if (this.bannerElement) return;

      const banner = document.createElement('div');
      banner.className = 'exl-hl-banner';
      banner.id = 'exl-hl-banner';

      const container = document.createElement('div');
      container.className = 'exl-banner-container';

      const showActionToast = (text) => {
        try {
          const toast = document.createElement('div');
          toast.className = 'exl-hl-toast';
          toast.textContent = text;
          document.body.appendChild(toast);
          setTimeout(() => toast.remove(), 3500);
        } catch (err) {
          console.warn('[HighlighterController] Toast failed', err);
        }
      };

      const captureSelectionOnMouseDown = (btn, onCapture) => {
        let pendingRange = null;
        btn.addEventListener('mousedown', (e) => {
          const sel = window.getSelection();
          if (sel && sel.rangeCount > 0 && !sel.isCollapsed && sel.toString().trim().length > 0) {
            pendingRange = sel.getRangeAt(0).cloneRange();
            e.preventDefault();
          } else {
            pendingRange = null;
          }
        });
        btn.addEventListener('click', () => {
          let useRange = pendingRange;
          pendingRange = null;
          if (!useRange) {
            const sel = window.getSelection();
            if (sel && sel.rangeCount > 0 && !sel.isCollapsed && sel.toString().trim().length > 0) {
              useRange = sel.getRangeAt(0).cloneRange();
            }
          }
          onCapture(useRange);
        });
      };

      // Section 1: Pena Brand
      const brandSection = document.createElement('div');
      brandSection.className = 'exl-banner-section exl-banner-brand';

      const brandLogo = document.createElement('img');
      brandLogo.className = 'exl-hl-banner-logo';
      brandLogo.alt = 'Pena';
      brandLogo.width = 20;
      brandLogo.height = 20;
      try {
        brandLogo.src = chrome.runtime.getURL('icons/icon-48.png');
      } catch (_) {
        brandLogo.style.display = 'none';
      }

      const title = document.createElement('div');
      title.className = 'exl-hl-banner-title';
      title.textContent = 'Pena';

      brandSection.appendChild(brandLogo);
      brandSection.appendChild(title);
      container.appendChild(brandSection);

      // Section 2: Highlight, Censor & Color Swatches
      const highlightSection = document.createElement('div');
      highlightSection.className = 'exl-banner-section exl-banner-highlight';

      const highlightLabel = document.createElement('div');
      highlightLabel.className = 'exl-banner-label';
      highlightLabel.textContent = 'Highlight';

      const highlightBtn = document.createElement('button');
      highlightBtn.type = 'button';
      highlightBtn.className = 'exl-hl-btn exl-hl-primary-btn';
      highlightBtn.innerHTML = `<span class="exl-hl-btn-icon" aria-hidden="true">${BANNER_ICONS.highlight}</span><span class="exl-hl-btn-label">Highlight</span>`;
      highlightBtn.title = 'Highlight selected text with active color';
      highlightBtn.setAttribute('aria-label', 'Highlight selected text');
      captureSelectionOnMouseDown(highlightBtn, (useRange) => {
        if (typeof Highlighter !== 'undefined' && Highlighter.createHighlight) {
          Highlighter.createHighlight(useRange || null);
          Highlighter.hideSelectionToolbar?.();
        }
      });

      const censorBtn = document.createElement('button');
      censorBtn.type = 'button';
      censorBtn.className = 'exl-hl-btn exl-hl-censor-btn';
      censorBtn.innerHTML = `<span class="exl-hl-btn-icon" aria-hidden="true">${BANNER_ICONS.censor}</span><span class="exl-hl-btn-label">Censor</span>`;
      censorBtn.title = 'Blur / redact selected text (click censored text to switch Blur / Solid / Match BG)';
      censorBtn.setAttribute('aria-label', 'Censor selected text');
      captureSelectionOnMouseDown(censorBtn, (useRange) => {
        if (typeof Highlighter !== 'undefined' && Highlighter.createHighlight) {
          Highlighter.createHighlight(useRange || null, { intent: 'censor', censorMode: 'blur' });
          Highlighter.hideSelectionToolbar?.();
        }
      });

      const palette = this.createColorPalette();

      highlightSection.appendChild(highlightLabel);
      highlightSection.appendChild(highlightBtn);
      highlightSection.appendChild(censorBtn);
      highlightSection.appendChild(palette);
      container.appendChild(highlightSection);

      // Section 3: Layers
      const layerSection = document.createElement('div');
      layerSection.className = 'exl-banner-section exl-banner-layers';

      const layerBtn = this.createLayerDropdown();
      layerSection.appendChild(layerBtn);
      container.appendChild(layerSection);

      // Section 4: Tools (Sticky Note, Bookmark, 5-Mode Capture, Record, Page Theme, Sidepanel)
      const actionsSection = document.createElement('div');
      actionsSection.className = 'exl-banner-section exl-banner-actions';

      const toolsLabel = document.createElement('div');
      toolsLabel.className = 'exl-banner-label';
      toolsLabel.textContent = 'Tools';
      actionsSection.appendChild(toolsLabel);

      const noteBtn = document.createElement('button');
      noteBtn.type = 'button';
      noteBtn.className = 'exl-hl-btn';
      noteBtn.innerHTML = `<span class="exl-hl-btn-icon" aria-hidden="true">${BANNER_ICONS.stickyNote}</span><span class="exl-hl-btn-label">Add Note</span>`;
      noteBtn.title = 'Create sticky note on active layer';
      noteBtn.setAttribute('aria-label', 'Create sticky note');
      noteBtn.addEventListener('click', () => {
        const colorId = this.getActiveNoteColorId();
        StickyNotes.createNote(colorId ? { colorId } : {});
      });

      const bookmarkBtn = document.createElement('button');
      bookmarkBtn.type = 'button';
      bookmarkBtn.className = 'exl-hl-btn';
      bookmarkBtn.innerHTML = `<span class="exl-hl-btn-icon" aria-hidden="true">${BANNER_ICONS.bookmark}</span><span class="exl-hl-btn-label">Bookmark</span>`;
      bookmarkBtn.title = 'Bookmark this page into a collection';
      bookmarkBtn.setAttribute('aria-label', 'Bookmark this page');
      bookmarkBtn.addEventListener('click', () => {
        this.showBookmarkDialog();
      });

      // Split Capture button (main click = Area capture; chevron = 5-mode Capture menu)
      const captureSplit = document.createElement('div');
      captureSplit.className = 'exl-hl-capture-split';

      const runCaptureMode = (mode) => {
        if (typeof ScreenshotManager === 'undefined') {
          showActionToast('Screenshots are unavailable on this page.');
          return;
        }
        if (mode === 'visible' && typeof ScreenshotManager.captureVisible === 'function') {
          ScreenshotManager.captureVisible();
        } else if (mode === 'scrollable' && typeof ScreenshotManager.captureScrollableArea === 'function') {
          ScreenshotManager.captureScrollableArea();
        } else if (mode === 'full' && typeof ScreenshotManager.captureFullPage === 'function') {
          ScreenshotManager.captureFullPage();
        } else if (mode === 'force_full' && typeof ScreenshotManager.captureForceFullPage === 'function') {
          ScreenshotManager.captureForceFullPage();
        } else if (typeof ScreenshotManager.startCapture === 'function') {
          ScreenshotManager.startCapture();
          showActionToast('Drag to capture an area, or use the dropdown for Screen / Scrollable / Full Page.');
        } else {
          showActionToast('Screenshots are unavailable on this page.');
        }
      };

      const captureBtn = document.createElement('button');
      captureBtn.type = 'button';
      captureBtn.className = 'exl-hl-btn exl-hl-capture-main-btn';
      captureBtn.innerHTML = `<span class="exl-hl-btn-icon" aria-hidden="true">${BANNER_ICONS.camera}</span><span class="exl-hl-btn-label">Capture</span>`;
      captureBtn.title = 'Capture screenshot area (use ▾ for Screen, Scrollable Area, Full Page, Force Full Page)';
      captureBtn.setAttribute('aria-label', 'Capture screenshot area');
      captureBtn.addEventListener('click', () => runCaptureMode('region'));

      const captureCaretBtn = document.createElement('button');
      captureCaretBtn.type = 'button';
      captureCaretBtn.className = 'exl-hl-capture-caret-btn';
      captureCaretBtn.textContent = '▾';
      captureCaretBtn.title = 'Screenshot capture modes';
      captureCaretBtn.setAttribute('aria-label', 'More screenshot modes');
      captureCaretBtn.setAttribute('aria-expanded', 'false');

      const captureDropdown = document.createElement('div');
      captureDropdown.className = 'exl-hl-capture-dropdown';
      captureDropdown.style.display = 'none';

      const CAPTURE_MODES = [
        { mode: 'region', title: 'Area', desc: 'Drag to select a region' },
        { mode: 'visible', title: 'Screen', desc: 'Capture visible viewport' },
        { mode: 'scrollable', title: 'Scrollable Area', desc: 'Capture scrollable container (e.g. chat)' },
        { mode: 'full', title: 'Full Page', desc: 'Capture currently loaded page' },
        { mode: 'force_full', title: 'Force Full Page', desc: 'Auto-scroll & load lazy content' }
      ];

      CAPTURE_MODES.forEach((opt) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'exl-hl-capture-option';
        item.dataset.captureMode = opt.mode;
        item.innerHTML = `<span class="exl-hl-capture-opt-title">${opt.title}</span><span class="exl-hl-capture-opt-desc">${opt.desc}</span>`;
        item.addEventListener('click', (e) => {
          e.stopPropagation();
          captureDropdown.style.display = 'none';
          captureCaretBtn.setAttribute('aria-expanded', 'false');
          runCaptureMode(opt.mode);
        });
        captureDropdown.appendChild(item);
      });

      document.body.appendChild(captureDropdown);

      captureCaretBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = captureDropdown.style.display !== 'none';
        if (isOpen) {
          captureDropdown.style.display = 'none';
          captureCaretBtn.setAttribute('aria-expanded', 'false');
        } else {
          const rect = captureSplit.getBoundingClientRect();
          captureDropdown.style.display = 'block';
          captureDropdown.style.top = `${rect.bottom + 8}px`;
          const rightPos = Math.max(8, window.innerWidth - rect.right);
          captureDropdown.style.right = `${rightPos}px`;
          captureDropdown.style.left = 'auto';
          captureCaretBtn.setAttribute('aria-expanded', 'true');
        }
      });

      document.addEventListener('click', (e) => {
        if (!captureSplit.contains(e.target) && !captureDropdown.contains(e.target)) {
          captureDropdown.style.display = 'none';
          captureCaretBtn.setAttribute('aria-expanded', 'false');
        }
      });

      captureSplit.appendChild(captureBtn);
      captureSplit.appendChild(captureCaretBtn);

      const recordBtn = document.createElement('button');
      recordBtn.type = 'button';
      recordBtn.className = 'exl-hl-btn exl-hl-record-btn';
      const setRecordLabel = (isRecording) => {
        recordBtn.classList.toggle('is-recording', Boolean(isRecording));
        recordBtn.innerHTML = isRecording
          ? `<span class="exl-hl-btn-icon" aria-hidden="true">${BANNER_ICONS.stop}</span><span class="exl-hl-btn-label">Stop Rec</span>`
          : `<span class="exl-hl-btn-icon" aria-hidden="true">${BANNER_ICONS.record}</span><span class="exl-hl-btn-label">Record</span>`;
        recordBtn.title = isRecording ? 'Stop recording and save' : 'Start tab recording';
        recordBtn.setAttribute('aria-label', recordBtn.title);
      };

      const handleRecordingStatus = (payload) => {
        const status = payload?.status;
        if (!status) return;

        if (status === 'recording') {
          setRecordLabel(true);
          showActionToast('Recording... click Stop Rec to finish.');
        } else if (status === 'stopping') {
          setRecordLabel(true);
          showActionToast('Stopping recording...');
        } else if (status === 'saved') {
          setRecordLabel(false);
          showActionToast('Recording saved. Opening Side Panel...');
        } else if (status === 'discarded') {
          setRecordLabel(false);
          showActionToast(payload.reason === 'quota'
            ? 'Recording could not be saved: storage is full.'
            : 'Recording was empty, so nothing was saved.');
        } else if (status === 'error') {
          setRecordLabel(false);
          showActionToast('Recording failed. See console for details.');
        }
      };

      try {
        if (this.recordingStatusHandler) {
          document.removeEventListener('exlRecordingStatus', this.recordingStatusHandler);
        }
        this.recordingStatusHandler = (evt) => handleRecordingStatus(evt?.detail);
        document.addEventListener('exlRecordingStatus', this.recordingStatusHandler);
      } catch (err) {
        console.warn('[HighlighterController] Failed to register recording status listener', err);
      }

      setRecordLabel(typeof RecordingManager !== 'undefined' && typeof RecordingManager.getStatus === 'function' && RecordingManager.getStatus().isRecording);

      recordBtn.addEventListener('click', async () => {
        if (typeof RecordingManager === 'undefined' || typeof RecordingManager.toggleRecording !== 'function') {
          showActionToast('Recording unavailable on this page.');
          return;
        }

        const current = typeof RecordingManager.getStatus === 'function' && RecordingManager.getStatus().isRecording;
        setRecordLabel(!current);
        const result = await RecordingManager.toggleRecording();
        if (result === 'starting') {
          showActionToast('Starting recording...');
        } else if (result === 'stopping') {
          showActionToast('Stopping recording...');
        } else if (result === 'blocked') {
          setRecordLabel(false);
          showActionToast('Recording is blocked on this page.');
        }
      });

      // Whole-Page Theme Toggle (cycles auto -> dark -> light for current host via tm_site_overrides)
      const themeBtn = document.createElement('button');
      themeBtn.type = 'button';
      themeBtn.className = 'exl-hl-btn exl-hl-theme-btn';
      const THEME_ORDER = ['auto', 'dark', 'light'];
      let currentThemeMode = 'auto';

      const renderThemeBtn = (mode) => {
        const normalized = THEME_ORDER.includes(mode) ? mode : 'auto';
        currentThemeMode = normalized;
        const icon = normalized === 'dark'
          ? BANNER_ICONS.themeDark
          : (normalized === 'light' ? BANNER_ICONS.themeLight : BANNER_ICONS.themeAuto);
        const label = normalized === 'dark' ? 'Dark' : (normalized === 'light' ? 'Light' : 'Auto');
        const next = THEME_ORDER[(THEME_ORDER.indexOf(normalized) + 1) % THEME_ORDER.length];
        themeBtn.dataset.themeMode = normalized;
        themeBtn.classList.toggle('is-active', normalized !== 'auto');
        themeBtn.innerHTML = `<span class="exl-hl-btn-icon" aria-hidden="true">${icon}</span><span class="exl-hl-btn-label">${label}</span>`;
        themeBtn.title = `Page Theme: ${label} (click to switch to ${next})`;
        themeBtn.setAttribute('aria-label', `Page Theme: ${label}`);
      };

      const syncThemeBtnState = async () => {
        try {
          if (window.PageThemeEngine && typeof window.PageThemeEngine.getEffectiveConfig === 'function') {
            const cfg = await window.PageThemeEngine.getEffectiveConfig();
            renderThemeBtn(cfg?.mode || 'auto');
            return;
          }
          if (chrome.storage?.sync) {
            const host = window.location.hostname || 'local-file';
            chrome.storage.sync.get({ tm_global_mode: 'auto', tm_site_overrides: {} }, (res) => {
              const mode = res?.tm_site_overrides?.[host]?.mode || res?.tm_global_mode || 'auto';
              renderThemeBtn(mode);
            });
          }
        } catch (_) {
          renderThemeBtn('auto');
        }
      };

      renderThemeBtn('auto');
      syncThemeBtnState();

      themeBtn.addEventListener('click', async () => {
        const nextMode = THEME_ORDER[(THEME_ORDER.indexOf(currentThemeMode) + 1) % THEME_ORDER.length];
        renderThemeBtn(nextMode);
        try {
          if (window.PageThemeEngine && typeof window.PageThemeEngine.setSiteMode === 'function') {
            await window.PageThemeEngine.setSiteMode(nextMode);
          } else if (chrome.storage?.sync) {
            const host = window.location.hostname || 'local-file';
            const res = await new Promise((r) => chrome.storage.sync.get({ tm_site_overrides: {} }, r));
            const overrides = { ...(res?.tm_site_overrides || {}) };
            overrides[host] = { ...(overrides[host] || {}), mode: nextMode };
            await new Promise((r) => chrome.storage.sync.set({ tm_site_overrides: overrides }, r));
          }
          showActionToast(`Page theme set to ${nextMode.charAt(0).toUpperCase() + nextMode.slice(1)}`);
        } catch (err) {
          console.warn('[HighlighterController] Failed to update site theme:', err);
        }
      });

      document.addEventListener('tm:polarity-changed', () => {
        syncThemeBtnState();
      });

      // Unified Sidepanel button
      const sidepanelBtn = document.createElement('button');
      sidepanelBtn.type = 'button';
      sidepanelBtn.className = 'exl-hl-btn exl-hl-sidepanel-btn';
      sidepanelBtn.innerHTML = `<span class="exl-hl-btn-icon" aria-hidden="true">${BANNER_ICONS.sidepanel}</span><span class="exl-hl-btn-label">Sidepanel</span>`;
      sidepanelBtn.title = 'Open Pena Side Panel (Notes, Sticky Notes, Highlights, Bookmarks, Shots, Videos)';
      sidepanelBtn.setAttribute('aria-label', 'Open Pena Side Panel');
      sidepanelBtn.addEventListener('click', () => {
        try {
          chrome.runtime.sendMessage({ type: 'OPEN_SIDEPANEL', tab: 'current' });
        } catch (err) {
          console.warn('[HighlighterController] Failed to open sidepanel', err);
        }
      });

      actionsSection.appendChild(noteBtn);
      actionsSection.appendChild(bookmarkBtn);
      actionsSection.appendChild(captureSplit);
      actionsSection.appendChild(recordBtn);
      actionsSection.appendChild(themeBtn);
      actionsSection.appendChild(sidepanelBtn);

      container.appendChild(actionsSection);

      // Add close button (top-right corner)
      const closeBtn = this.createCloseButton();
      banner.appendChild(closeBtn);
      this.closeButtonElement = closeBtn;

      banner.appendChild(container);
      document.body.appendChild(banner);
      this.bannerElement = banner;

      // Ensure banner height is at least 48px
      this.ensureBannerHeight();

      // Adjust page content to avoid banner overlap (additive top padding only, zero horizontal shift)
      this.adjustPageLayout(true);

      // Handle "skip to main content" links that might overlap
      this.handleSkipToContentLinks();

      // Also adjust fixed elements after banner is inserted (only if still visible)
      setTimeout(() => {
        if (this.isBannerVisible()) {
          this.adjustFixedElements();
        }
      }, 200);
    },

    /**
     * Ensure banner height is at least 48px
     * Checks actual rendered height and enforces minimum
     */
    ensureBannerHeight() {
      if (!this.bannerElement) return;
      
      const BANNER_HEIGHT_PX = 48;
      
      try {
        // Use ResizeObserver or check after a short delay to ensure layout is complete
        setTimeout(() => {
          if (!this.bannerElement) return;
          
          const computedHeight = this.bannerElement.offsetHeight || 
                                parseInt(window.getComputedStyle(this.bannerElement).height, 10);
          
          if (isNaN(computedHeight) || computedHeight < BANNER_HEIGHT_PX) {
            this.bannerElement.style.minHeight = `${BANNER_HEIGHT_PX}px`;
            this.bannerElement.style.height = `${BANNER_HEIGHT_PX}px`;
            console.log(`[HighlighterController] Banner height enforced to ${BANNER_HEIGHT_PX}px (was ${computedHeight}px)`);
          }
        }, 100);
      } catch (error) {
        console.error('[HighlighterController] Error ensuring banner height:', error);
      }
    },

    /**
     * Handle "skip to main content" accessibility links
     * These links can overlap headers when they become visible
     * We hide them or adjust their position to prevent overlap
     */
    handleSkipToContentLinks() {
      if (!this.isBannerVisible()) return;
      try {
        // Common patterns for skip links
        const skipLinkSelectors = [
          'a[href*="#main"]',
          'a[href*="#content"]',
          'a.skip',
          'a.skip-link',
          'a.skip-to-main',
          'a.skip-to-content',
          'a[class*="skip"]',
          'a[id*="skip"]',
          'a[aria-label*="skip" i]',
          'a[aria-label*="main content" i]',
          'a[title*="skip" i]',
          'a[title*="main content" i]'
        ];
        
        // Also check by text content
        const allLinks = document.querySelectorAll('a');
        const skipLinks = [];
        
        // Find links by selector
        skipLinkSelectors.forEach(selector => {
          try {
            const links = document.querySelectorAll(selector);
            links.forEach(link => {
              if (!skipLinks.includes(link)) {
                skipLinks.push(link);
              }
            });
          } catch (e) {
            // Invalid selector, skip
          }
        });
        
        // Find links by text content (case-insensitive)
        allLinks.forEach(link => {
          const text = (link.textContent || '').toLowerCase().trim();
          if ((text.includes('skip') && (text.includes('main') || text.includes('content'))) ||
              text === 'skip to main content' ||
              text === 'skip to content') {
            if (!skipLinks.includes(link)) {
              skipLinks.push(link);
            }
          }
        });
        
        // Handle each skip link
        skipLinks.forEach(link => {
          try {
            const style = window.getComputedStyle(link);
            const position = style.position;
            const top = parseInt(style.top, 10);
            const zIndex = parseInt(style.zIndex, 10);
            
            // Check if link is visible and might overlap
            if (style.display !== 'none' && 
                style.visibility !== 'hidden' &&
                style.opacity !== '0' &&
                (position === 'fixed' || position === 'absolute') &&
                (isNaN(top) || top < 50)) {
              if (!link.hasAttribute('data-exl-hl-skip-link-hidden')) {
                link.setAttribute('data-exl-hl-orig-display', link.style.getPropertyValue('display'));
                link.setAttribute('data-exl-hl-orig-display-prio', link.style.getPropertyPriority('display'));
                link.style.setProperty('display', 'none', 'important');
                link.setAttribute('data-exl-hl-skip-link-hidden', 'true');
                console.log('[HighlighterController] Hidden skip link to prevent header overlap:', link);
              }
            } else if (position === 'fixed' && !isNaN(top) && top < 50) {
              if (!link.hasAttribute('data-exl-hl-skip-link-adjusted')) {
                link.setAttribute('data-exl-hl-orig-top', link.style.getPropertyValue('top'));
                link.setAttribute('data-exl-hl-orig-top-prio', link.style.getPropertyPriority('top'));
                link.style.setProperty('top', '48px', 'important');
                link.setAttribute('data-exl-hl-skip-link-adjusted', 'true');
                console.log('[HighlighterController] Adjusted skip link position:', link);
              }
            }
          } catch (error) {
            console.error('[HighlighterController] Error handling skip link:', error);
          }
        });
        
        if (skipLinks.length > 0) {
          console.log(`[HighlighterController] Processed ${skipLinks.length} skip link(s)`);
        }
      } catch (error) {
        console.error('[HighlighterController] Error handling skip to content links:', error);
      }
    },

    /**
     * Restore skip to content links when banner is hidden
     */
    restoreSkipToContentLinks() {
      try {
        // Restore hidden skip links to exact original inline style
        const hiddenLinks = document.querySelectorAll('[data-exl-hl-skip-link-hidden]');
        hiddenLinks.forEach(link => {
          const orig = link.getAttribute('data-exl-hl-orig-display');
          const prio = link.getAttribute('data-exl-hl-orig-display-prio') || '';
          if (orig) link.style.setProperty('display', orig, prio);
          else link.style.removeProperty('display');
          link.removeAttribute('data-exl-hl-orig-display');
          link.removeAttribute('data-exl-hl-orig-display-prio');
          link.removeAttribute('data-exl-hl-skip-link-hidden');
        });
        
        // Restore adjusted skip links to exact original inline style
        const adjustedLinks = document.querySelectorAll('[data-exl-hl-skip-link-adjusted]');
        adjustedLinks.forEach(link => {
          const orig = link.getAttribute('data-exl-hl-orig-top');
          const prio = link.getAttribute('data-exl-hl-orig-top-prio') || '';
          if (orig) link.style.setProperty('top', orig, prio);
          else link.style.removeProperty('top');
          link.removeAttribute('data-exl-hl-orig-top');
          link.removeAttribute('data-exl-hl-orig-top-prio');
          link.removeAttribute('data-exl-hl-skip-link-adjusted');
        });
        
        if (hiddenLinks.length > 0 || adjustedLinks.length > 0) {
          console.log(`[HighlighterController] Restored ${hiddenLinks.length + adjustedLinks.length} skip link(s)`);
        }
      } catch (error) {
        console.error('[HighlighterController] Error restoring skip links:', error);
      }
    },

    /**
     * Create close button for banner
     * @returns {HTMLElement} Close button element
     */
    createCloseButton() {
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'exl-hl-banner-close-btn';
      closeBtn.innerHTML = BANNER_ICONS.close;
      closeBtn.title = 'Hide Pena banner for this page';
      closeBtn.setAttribute('aria-label', 'Close banner');
      
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.handleBannerClose();
      });
      
      return closeBtn;
    },

    /**
     * Handle banner close button click
     * Dismisses banner and tracks dismissal count
     * Shows modal on 3rd dismissal attempt
     */
    async handleBannerClose() {
      console.log('[HighlighterController] Close button clicked');
      
      const currentUrl = window.location.href;
      const domain = this.getDomainFromUrl(currentUrl);
      
      // Track dismissal and check if we should show modal
      const dismissalInfo = await this.trackBannerDismissal(domain, currentUrl);
      
      // If this is the 3rd dismissal, show modal instead of just hiding
      if (dismissalInfo.shouldShowModal) {
        this.showDismissalModal(domain, currentUrl);
        return; // Modal will handle the dismissal
      }
      
      // Regular dismissal (1st or 2nd time) - session-based
      this.dismissBannerForSession(domain);
      
      // Hide banner with slide-up animation
      if (this.bannerElement) {
        this.bannerElement.style.transition = 'transform 0.3s ease-out, opacity 0.3s ease-out';
        this.bannerElement.style.transform = 'translateY(-100%)';
        this.bannerElement.style.opacity = '0';
        setTimeout(() => {
          if (this.bannerElement) {
            this.bannerElement.style.display = 'none';
          }
        }, 300);
      }
      if (document.body) {
        document.body.removeAttribute('data-exl-hl-banner-hidden');
      }

      // Restore exact saved host layout without clobbering host margins/paddings
      this.adjustPageLayout(false);
      
      // Show floating button if appropriate for this domain
      this.checkAndShowFloatingButton();
      
      // Show undo notification
      this.showUndoNotification();
    },

    /**
     * Show 3rd dismissal attempt modal
     * @param {string} domain - Domain
     * @param {string} url - Full URL
     */
    showDismissalModal(domain, url) {
      // Remove any existing modal
      const existing = document.querySelector('.exl-hl-dismissal-modal-overlay');
      if (existing) {
        existing.remove();
      }
      
      // Create modal overlay
      const overlay = document.createElement('div');
      overlay.className = 'exl-hl-dismissal-modal-overlay';
      
      const modal = document.createElement('div');
      modal.className = 'exl-hl-dismissal-modal';
      
      // Header
      const header = document.createElement('div');
      header.className = 'exl-hl-dismissal-modal-header';
      header.textContent = 'Hide Banner?';
      modal.appendChild(header);
      
      // Body
      const safeDomain = String(domain || '').replace(/[&<>"']/g, (ch) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[ch]));
      const body = document.createElement('div');
      body.className = 'exl-hl-dismissal-modal-body';
      body.innerHTML = `
        <p>You've closed the banner multiple times. Would you like to:</p>
        <div class="exl-hl-dismissal-options">
          <button class="exl-hl-dismissal-option" data-choice="url">
            <strong>Don't show for this page</strong>
            <span>Hide banner permanently on this specific page</span>
          </button>
          <button class="exl-hl-dismissal-option" data-choice="domain">
            <strong>Don't show for this domain</strong>
            <span>Hide banner permanently on all pages of ${safeDomain}</span>
          </button>
          <button class="exl-hl-dismissal-option" data-choice="session">
            <strong>Just this time</strong>
            <span>Hide for this session only (don't ask again)</span>
          </button>
        </div>
        <p class="exl-hl-dismissal-footer">You can change these settings anytime in the extension popup menu.</p>
      `;
      modal.appendChild(body);
      
      // Handle option clicks
      const options = body.querySelectorAll('.exl-hl-dismissal-option');
      options.forEach(option => {
        option.addEventListener('click', async () => {
          const choice = option.dataset.choice;
          await this.handleDismissalChoice(choice, domain, url);
          overlay.remove();
        });
      });
      
      overlay.appendChild(modal);
      document.body.appendChild(overlay);
      
      // Close on overlay click
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
          // Default to session dismissal if user clicks outside
          this.handleDismissalChoice('session', domain, url);
          overlay.remove();
        }
      });
    },

    /**
     * Handle dismissal choice from modal
     * @param {string} choice - 'url', 'domain', or 'session'
     * @param {string} domain - Domain
     * @param {string} url - Full URL
     */
    async handleDismissalChoice(choice, domain, url) {
      console.log('[HighlighterController] Handling dismissal choice:', choice, domain, url);
      
      // Hide banner
      if (this.bannerElement) {
        this.bannerElement.style.transition = 'transform 0.3s ease-out, opacity 0.3s ease-out';
        this.bannerElement.style.transform = 'translateY(-100%)';
        this.bannerElement.style.opacity = '0';
        setTimeout(() => {
          if (this.bannerElement) {
            this.bannerElement.style.display = 'none';
          }
        }, 300);
      }
      if (document.body) {
        document.body.removeAttribute('data-exl-hl-banner-hidden');
      }
      
      // Handle based on choice
      switch (choice) {
        case 'url':
          // Permanently dismiss for this URL
          await this.dismissBannerPermanentlyForUrl(url);
          await this.markModalShownForDomain(domain);
          break;
          
        case 'domain':
          // Permanently dismiss for entire domain
          await this.dismissBannerPermanentlyForDomain(domain);
          break;
          
        case 'session':
        default:
          // Session dismissal, don't ask again
          this.dismissBannerForSession(domain);
          await this.markModalShownForDomain(domain);
          break;
      }
      
      // Restore exact saved host layout without clobbering host margins/paddings
      this.adjustPageLayout(false);
      
      // Show floating button
      this.checkAndShowFloatingButton();
      
      // Show success notification
      const toast = document.createElement('div');
      toast.className = 'exl-hl-toast';
      toast.textContent = '✅ Banner hidden. You can change this in the extension popup.';
      document.body.appendChild(toast);
      setTimeout(() => toast.remove(), 3000);
    },

    /**
     * Show undo notification
     * Similar to PersistentBanner pattern
     */
    showUndoNotification() {
      // Clear any existing notification
      const existing = document.querySelector('.exl-hl-undo-notification');
      if (existing) {
        existing.remove();
      }
      
      // Clear any existing timer
      if (this.undoNotificationTimer) {
        clearTimeout(this.undoNotificationTimer);
      }
      
      const notification = document.createElement('div');
      notification.className = 'exl-hl-undo-notification';
      notification.innerHTML = `
        <div style="font-weight: 600; margin-bottom: 4px;">Banner Hidden</div>
        <div style="font-size: 11px; opacity: 0.9;">You can reactivate it via the extension popup or the floating button.</div>
      `;
      
      document.body.appendChild(notification);
      
      // Auto-remove after 7 seconds
      this.undoNotificationTimer = setTimeout(() => {
        if (notification.parentNode) {
          notification.style.transition = 'opacity 0.3s ease-out, transform 0.3s ease-out';
          notification.style.opacity = '0';
          notification.style.transform = 'translateY(10px)';
          setTimeout(() => {
            if (notification.parentNode) {
              notification.remove();
            }
          }, 300);
        }
      }, 7000);
    },

    async loadBannerMode() {
      return new Promise((resolve) => {
        this.safeLocalGet(['exl_hl_banner_mode'], (result) => {
          const mode = result.exl_hl_banner_mode;
          if (mode === 'sticky' || mode === 'floating') {
            this.bannerMode = mode;
          } else {
            this.bannerMode = 'hidden';
          }
          resolve(this.bannerMode);
        });
      });
    },

    async saveBannerMode(mode) {
      const normalized = mode === 'floating' ? 'floating' : mode === 'sticky' ? 'sticky' : 'hidden';
      this.bannerMode = normalized;
      return new Promise((resolve) => {
        this.safeLocalSet({ exl_hl_banner_mode: normalized }, resolve);
      });
    },

    /**
     * Check and show floating button if conditions are met
     * Shows if: banner should not be shown (not default/whitelisted or dismissed)
     */
    async checkAndShowFloatingButton(options = {}) {
      const shouldShow = await this.shouldShowFloatingButton(options.force === true);
      if (shouldShow) {
        this.showFloatingButton();
      } else {
        this.hideFloatingButton();
      }
    },

    /**
     * Create and show Floating Corner Menu v2 (Shadow DOM #pena-floating-corner-host)
     */
    async showFloatingButton() {
      if (window.top !== window || !document.documentElement) return;
      if (typeof PenaV2 === 'undefined' || typeof PenaV2.renderFloatingCornerHTML !== 'function') {
        console.warn('[HighlighterController] PenaV2 floating menu modules not loaded');
        return;
      }

      const cfg = await PenaV2.getFloatingConfig();
      this.floatingCornerConfig = cfg;
      const hostKey = this.getCurrentDomainNormalized() || 'local-file';
      const isDisabledHere = typeof PenaV2.isFloatingDisabledForHost === 'function'
        ? PenaV2.isFloatingDisabledForHost(cfg, hostKey)
        : (cfg && cfg.enabled === false);
      if (isDisabledHere) {
        this.hideFloatingButton();
        return;
      }

      if (this.floatingCornerHost && this.floatingCornerHost.isConnected) {
        this.floatingCornerHost.style.display = document.fullscreenElement ? 'none' : '';
        this.renderFloatingCorner();
        return;
      }

      const existing = document.getElementById('pena-floating-corner-host');
      if (existing) existing.remove();

      const hostEl = document.createElement('div');
      hostEl.id = 'pena-floating-corner-host';
      hostEl.setAttribute('data-ui-chrome', 'true');
      hostEl.style.cssText = 'all:initial !important;position:fixed !important;inset:0 !important;margin:0 !important;padding:0 !important;border:0 !important;overflow:visible !important;background:transparent !important;z-index:2147483647 !important;pointer-events:none !important;';

      const shadowRoot = hostEl.attachShadow({ mode: 'open' });
      const styleTag = document.createElement('style');
      styleTag.textContent = `
        :host {
          all: initial !important;
          position: fixed !important;
          inset: 0 !important;
          margin: 0 !important;
          padding: 0 !important;
          border: 0 !important;
          overflow: visible !important;
          background: transparent !important;
          pointer-events: none !important;
          z-index: 2147483647 !important;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
        }
        * { box-sizing: border-box; }
        .fc-root { position: fixed !important; pointer-events: auto; }
        ${PenaV2.FLOATING_MENU_CSS || ''}
      `;

      const fcRoot = document.createElement('div');
      shadowRoot.append(styleTag, fcRoot);
      document.documentElement.appendChild(hostEl);

      this.floatingCornerHost = hostEl;
      this.floatingCornerShadow = shadowRoot;
      this.floatingCornerRoot = fcRoot;
      this.floatingButtonElement = hostEl;
      this.floatingCornerIsOpen = false;

      if (document.fullscreenElement) {
        hostEl.style.display = 'none';
      }

      this.bindFloatingCornerEvents();
      this.renderFloatingCorner();
      console.log('[HighlighterController] Floating Corner v2 mounted');
    },

    /**
     * Hide / unmount Floating Corner Menu v2
     */
    hideFloatingButton() {
      this.floatingCornerIsOpen = false;
      clearTimeout(this.floatingCornerHoverTimer);
      if (this.floatingCornerHost) {
        this.floatingCornerHost.remove();
        this.floatingCornerHost = null;
        this.floatingCornerShadow = null;
        this.floatingCornerRoot = null;
      }
      this.floatingButtonElement = null;
    },

    getFloatingCornerActions() {
      const icons = (typeof PenaV2 !== 'undefined' && PenaV2.FLOATING_ICONS?.PENA_ACTION_ICONS) || {};
      const items = [];

      if (!this.isHighlighterDisabledOnSite) {
        items.push({
          id: 'highlight',
          label: 'Highlight Selection',
          shortLabel: 'Highlight',
          shortcut: 'H',
          color: '#f59e0b',
          icon: icons.highlight || '🖍️',
          onSelect: () => {
            if (typeof Highlighter !== 'undefined' && Highlighter.createHighlight) {
              Highlighter.createHighlight();
            }
          }
        });
      }

      items.push(
        {
          id: 'note',
          label: 'Add Note',
          shortLabel: 'Note',
          shortcut: 'N',
          color: '#0d9488',
          icon: icons.note || '📝',
          onSelect: () => {
            if (typeof StickyNotes !== 'undefined' && StickyNotes.createNote) {
              const colorId = this.getActiveNoteColorId();
              StickyNotes.createNote(colorId ? { colorId } : {});
            }
          }
        },
        {
          id: 'screenshot',
          label: 'Capture Screenshot',
          shortLabel: 'Capture',
          shortcut: '⇧S',
          color: '#4f46e5',
          icon: icons.screenshot || '📸',
          onSelect: () => {
            if (typeof ScreenshotManager !== 'undefined' && ScreenshotManager.startCapture) {
              ScreenshotManager.startCapture();
            }
          }
        },
        {
          id: 'record',
          label: (typeof RecordingManager !== 'undefined' && RecordingManager.getStatus?.().isRecording) ? 'Stop Recording' : 'Record Tab',
          shortLabel: (typeof RecordingManager !== 'undefined' && RecordingManager.getStatus?.().isRecording) ? 'Stop' : 'Record',
          shortcut: 'R',
          color: '#e11d48',
          icon: icons.record || '🎥',
          onSelect: () => {
            if (typeof RecordingManager !== 'undefined' && RecordingManager.toggleRecording) {
              RecordingManager.toggleRecording();
            }
          }
        },
        {
          id: 'sidepanel',
          label: 'Open Side Panel',
          shortLabel: 'Panel',
          shortcut: 'P',
          color: '#2563eb',
          icon: icons.sidepanel || '📋',
          onSelect: () => {
            try {
              chrome.runtime.sendMessage({ type: 'OPEN_SIDEPANEL', tab: 'highlights' });
            } catch (_) {}
          }
        },
        {
          id: 'bookmark',
          label: 'Bookmark Page',
          shortLabel: 'Bookmark',
          shortcut: 'B',
          color: '#7c3aed',
          icon: icons.bookmark || '',
          onSelect: () => {
            this.showBookmarkDialog();
          }
        },
        {
          id: 'reader',
          label: 'Reader View',
          shortLabel: 'Reader',
          shortcut: 'V',
          color: '#0284c7',
          icon: icons.reader || '',
          onSelect: () => {
            try {
              chrome.runtime.sendMessage({ type: 'OPEN_READER_VIEW', url: window.location.href });
            } catch (_) {}
          }
        }
      );

      return items;
    },

    getFloatingCornerUtilities() {
      const cfg = this.floatingCornerConfig || (typeof PenaV2 !== 'undefined' ? PenaV2.DEFAULT_FLOATING_CONFIG : {});
      const hostKey = this.getCurrentDomainNormalized() || 'local-file';
      const effectiveCorner = (typeof PenaV2 !== 'undefined' && PenaV2.getEffectiveCorner)
        ? PenaV2.getEffectiveCorner(cfg, hostKey)
        : (cfg.corner || 'bottom-right');
      const isLeft = effectiveCorner === 'bottom-left';
      const uIcons = (typeof PenaV2 !== 'undefined' && PenaV2.FLOATING_ICONS?.PENA_UTIL_ICONS) || {};

      return [
        {
          id: 'pin-banner',
          label: 'Pin Banner',
          title: 'Pin Pena top banner on this site',
          icon: uIcons.pin || '',
          active: false
        },
        {
          id: 'toggle-site-hl',
          label: this.isHighlighterDisabledOnSite ? 'Enable HL' : 'Disable HL',
          title: this.isHighlighterDisabledOnSite ? 'Enable Highlighter on This Site' : 'Disable Highlighter on This Site',
          icon: this.isHighlighterDisabledOnSite ? (uIcons.check || '') : (uIcons.ban || ''),
          active: this.isHighlighterDisabledOnSite
        },
        {
          id: 'switch-side',
          label: isLeft ? 'Move Right' : 'Move Left',
          title: isLeft ? 'Switch floating button to bottom-right on this site' : 'Switch floating button to bottom-left on this site',
          icon: uIcons.swap || '',
          active: false
        },
        {
          id: 'disable-fab-site',
          label: 'Hide Here',
          title: 'Disable floating corner button on this site',
          icon: uIcons.eyeOff || '',
          active: false
        }
      ];
    },

    showFloatingDisabledToast(hostKey) {
      try {
        document.getElementById('pena-fab-disabled-toast')?.remove();
        const toast = document.createElement('div');
        toast.id = 'pena-fab-disabled-toast';
        toast.style.cssText = 'position:fixed;bottom:22px;right:22px;display:flex;align-items:center;gap:10px;background:rgba(19,23,36,0.96);color:#f4f4f6;border:1px solid rgba(129,140,248,0.45);padding:10px 14px;border-radius:10px;font-size:12.5px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;box-shadow:0 12px 28px rgba(0,0,0,0.45);z-index:2147483647;';
        const msg = document.createElement('span');
        msg.textContent = `Floating button hidden on ${hostKey}. Re-enable anytime in Pena Popup.`;
        const undoBtn = document.createElement('button');
        undoBtn.type = 'button';
        undoBtn.dataset.action = 'undo-hide-fab';
        undoBtn.textContent = 'Undo';
        undoBtn.style.cssText = 'background:#4f46e5;color:#fff;border:none;border-radius:6px;padding:4px 10px;font-size:12px;font-weight:700;cursor:pointer;flex-shrink:0;';
        undoBtn.addEventListener('click', async () => {
          toast.remove();
          if (typeof PenaV2 !== 'undefined' && PenaV2.getFloatingConfig && PenaV2.saveFloatingConfig) {
            const cur = await PenaV2.getFloatingConfig();
            const nextDisabled = (cur.disabledDomains || []).filter((d) => d !== hostKey);
            this.floatingCornerConfig = await PenaV2.saveFloatingConfig({ disabledDomains: nextDisabled });
            await this.showFloatingButton();
          }
        });
        toast.append(msg, undoBtn);
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 6500);
      } catch (_) {}
    },

    renderFloatingCorner() {
      if (!this.floatingCornerRoot || typeof PenaV2 === 'undefined' || !PenaV2.renderFloatingCornerHTML) return;
      const cfg = this.floatingCornerConfig || PenaV2.DEFAULT_FLOATING_CONFIG;
      const hostKey = this.getCurrentDomainNormalized() || 'local-file';
      const effectiveCorner = PenaV2.getEffectiveCorner ? PenaV2.getEffectiveCorner(cfg, hostKey) : (cfg.corner || 'bottom-right');
      PenaV2.renderFloatingCornerHTML(this.floatingCornerRoot, {
        ...cfg,
        corner: effectiveCorner,
        isOpen: this.floatingCornerIsOpen,
        pinRealCorner: true,
        title: 'Pena Actions',
        items: this.getFloatingCornerActions(),
        utilities: this.getFloatingCornerUtilities()
      });
    },

    setFloatingCornerOpen(nextOpen) {
      this.floatingCornerIsOpen = Boolean(nextOpen);
      if (!this.floatingCornerRoot) return;
      this.floatingCornerRoot.classList.toggle('is-open', this.floatingCornerIsOpen);
      const trigger = this.floatingCornerRoot.querySelector('[data-action="toggle"]');
      if (trigger) trigger.setAttribute('aria-expanded', String(this.floatingCornerIsOpen));
      if (this.floatingCornerConfig?.style === 'expanding-pill' && PenaV2?.updateExpandingPillTrigger) {
        PenaV2.updateExpandingPillTrigger(this.floatingCornerRoot, this.floatingCornerIsOpen);
      }
    },

    bindFloatingCornerEvents() {
      if (!this.floatingCornerRoot) return;

      this.floatingCornerRoot.addEventListener('click', async (e) => {
        if (e.target.closest('[data-action="toggle"]')) {
          this.setFloatingCornerOpen(!this.floatingCornerIsOpen);
          return;
        }
        if (e.target.closest('[data-action="close"]')) {
          this.setFloatingCornerOpen(false);
          return;
        }

        const itemEl = e.target.closest('[data-item-id]');
        if (itemEl) {
          const action = this.getFloatingCornerActions().find((a) => a.id === itemEl.dataset.itemId);
          this.setFloatingCornerOpen(false);
          if (action && typeof action.onSelect === 'function') {
            action.onSelect();
          }
          return;
        }

        const utilEl = e.target.closest('[data-util-id]');
        if (utilEl) {
          const utilId = utilEl.dataset.utilId;
          this.setFloatingCornerOpen(false);
          if (utilId === 'pin-banner') {
            this.reactivateBannerForCurrentUrl();
          } else if (utilId === 'toggle-site-hl') {
            await this.toggleHighlighterForCurrentSite();
            this.renderFloatingCorner();
          } else if (utilId === 'switch-side') {
            if (typeof PenaV2 !== 'undefined' && PenaV2.getFloatingConfig && PenaV2.saveFloatingConfig) {
              const hostKey = this.getCurrentDomainNormalized() || 'local-file';
              const cur = await PenaV2.getFloatingConfig();
              const curCorner = PenaV2.getEffectiveCorner ? PenaV2.getEffectiveCorner(cur, hostKey) : (cur.corner || 'bottom-right');
              const nextCorner = curCorner === 'bottom-left' ? 'bottom-right' : 'bottom-left';
              const nextSiteCorners = { ...(cur.siteCorners || {}), [hostKey]: nextCorner };
              this.floatingCornerConfig = await PenaV2.saveFloatingConfig({ siteCorners: nextSiteCorners });
              this.renderFloatingCorner();
              this.showNotification?.(`Floating button moved to ${nextCorner === 'bottom-left' ? 'left' : 'right'} side on ${hostKey}`);
            }
          } else if (utilId === 'disable-fab-site') {
            if (typeof PenaV2 !== 'undefined' && PenaV2.getFloatingConfig && PenaV2.saveFloatingConfig) {
              const hostKey = this.getCurrentDomainNormalized() || 'local-file';
              const cur = await PenaV2.getFloatingConfig();
              const existing = Array.isArray(cur.disabledDomains) ? cur.disabledDomains : [];
              const nextDisabled = existing.includes(hostKey) ? existing : [...existing, hostKey];
              this.floatingCornerConfig = await PenaV2.saveFloatingConfig({ disabledDomains: nextDisabled });
              this.hideFloatingButton();
              this.showFloatingDisabledToast(hostKey);
            }
          }
        }
      });

      this.floatingCornerRoot.addEventListener('mouseenter', () => {
        if (this.floatingCornerConfig?.triggerMode !== 'hover') return;
        clearTimeout(this.floatingCornerHoverTimer);
        this.setFloatingCornerOpen(true);
      });

      this.floatingCornerRoot.addEventListener('mouseleave', () => {
        if (this.floatingCornerConfig?.triggerMode !== 'hover') return;
        this.floatingCornerHoverTimer = setTimeout(() => this.setFloatingCornerOpen(false), 160);
      });

      if (!this.floatingCornerPointerDownHandler) {
        this.floatingCornerPointerDownHandler = (e) => {
          if (!this.floatingCornerIsOpen || !this.floatingCornerHost) return;
          const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
          if (!path.includes(this.floatingCornerHost)) {
            this.setFloatingCornerOpen(false);
          }
        };
        document.addEventListener('pointerdown', this.floatingCornerPointerDownHandler, true);
      }

      if (!this.floatingCornerKeydownHandler) {
        this.floatingCornerKeydownHandler = (e) => {
          if (e.key === 'Escape' && this.floatingCornerIsOpen) {
            this.setFloatingCornerOpen(false);
          }
        };
        document.addEventListener('keydown', this.floatingCornerKeydownHandler);
      }

      if (!this.floatingCornerFullscreenHandler) {
        this.floatingCornerFullscreenHandler = () => {
          if (!this.floatingCornerHost) return;
          this.floatingCornerHost.style.display = document.fullscreenElement ? 'none' : '';
        };
        document.addEventListener('fullscreenchange', this.floatingCornerFullscreenHandler);
      }

      if (!this.floatingCornerScrollHandler) {
        let lastScrollY = window.scrollY;
        let scrollIdleTimer = null;
        this.floatingCornerScrollHandler = () => {
          if (!this.floatingCornerRoot || !this.floatingCornerConfig?.hideOnScroll) {
            this.floatingCornerRoot?.classList.remove('is-scroll-hidden');
            return;
          }
          const curY = window.scrollY;
          if (curY > lastScrollY + 8 && !this.floatingCornerIsOpen) {
            this.floatingCornerRoot.classList.add('is-scroll-hidden');
          } else if (curY < lastScrollY - 4) {
            this.floatingCornerRoot.classList.remove('is-scroll-hidden');
          }
          lastScrollY = curY;
          clearTimeout(scrollIdleTimer);
          scrollIdleTimer = setTimeout(() => {
            this.floatingCornerRoot?.classList.remove('is-scroll-hidden');
          }, 900);
        };
        window.addEventListener('scroll', this.floatingCornerScrollHandler, { passive: true });
      }
    },

    async loadFloatingButtonPosition() {
      return new Promise((resolve) => {
        this.safeLocalGet(['exl_hl_floating_btn_pos'], (result) => {
          const pos = result.exl_hl_floating_btn_pos;
          if (pos && typeof pos.x === 'number' && typeof pos.y === 'number') {
            this.floatingButtonPosition = { x: pos.x, y: pos.y };
          }
          resolve();
        });
      });
    },

    applyFloatingButtonPosition() {
      if (!this.floatingButtonElement) return;
      const { x, y } = this.floatingButtonPosition;
      if (x === null || y === null) return;
      this.floatingButtonElement.style.left = `${x}px`;
      this.floatingButtonElement.style.top = `${y}px`;
      this.floatingButtonElement.style.right = 'auto';
      this.floatingButtonElement.style.bottom = 'auto';
      this.floatingButtonElement.style.transform = 'none';
    },

    saveFloatingButtonPosition(x, y) {
      this.floatingButtonPosition = { x, y };
      this.safeLocalSet({ exl_hl_floating_btn_pos: { x, y } });
    },

    clampFloatingButtonToViewport() {
      if (!this.floatingButtonElement) return;
      const rect = this.floatingButtonElement.getBoundingClientRect();
      const padding = 8;
      const width = rect.width || 48;
      const height = rect.height || 48;
      const clampedX = Math.min(Math.max(rect.left, padding), Math.max(padding, window.innerWidth - width - padding));
      const clampedY = Math.min(Math.max(rect.top, padding), Math.max(padding, window.innerHeight - height - padding));
      this.floatingButtonElement.style.left = `${clampedX}px`;
      this.floatingButtonElement.style.top = `${clampedY}px`;
      this.floatingButtonElement.style.right = 'auto';
      this.floatingButtonElement.style.bottom = 'auto';
      this.saveFloatingButtonPosition(clampedX, clampedY);

      // If radial menu is open, reposition it to stay centered on the button
      if (this.radialMenuState.isExpanded) {
        const centerX = clampedX + (width / 2);
        const centerY = clampedY + (height / 2);
        if (this.radialMenuState.menuElement) {
          this.radialMenuState.menuElement.style.left = `${centerX}px`;
          this.radialMenuState.menuElement.style.top = `${centerY}px`;
        }
      }
    },

    setupResizeHandler() {
      if (this._resizeHandler) return;
      const debounced = (() => {
        let timer = null;
        return () => {
          clearTimeout(timer);
          timer = setTimeout(() => {
            this.clampFloatingButtonToViewport();
            if (this.radialMenuState.isExpanded) {
              // Re-render radial menu to recalc positions with current viewport
              this.hideRadialMenu();
              this.showRadialMenu();
            }
          }, 120);
        };
      })();

      this._resizeHandler = debounced;
      window.addEventListener('resize', this._resizeHandler);
    },

    makeFloatingButtonDraggable(button) {
      if (!button) return;

      // Load saved position then apply and clamp to viewport
      this.loadFloatingButtonPosition().then(() => {
        this.applyFloatingButtonPosition();
        this.clampFloatingButtonToViewport();
      });

      let isDragging = false;
      let startX = 0;
      let startY = 0;
      let initialLeft = 0;
      let initialTop = 0;
      const CLICK_THRESHOLD = 5;

      const onMouseMove = (e) => {
        if (!isDragging) return;
        const deltaX = e.clientX - startX;
        const deltaY = e.clientY - startY;

        let newLeft = initialLeft + deltaX;
        let newTop = initialTop + deltaY;

        // Constrain to viewport with padding
        const padding = 8;
        const maxX = Math.max(padding, window.innerWidth - (button.offsetWidth || 48) - padding);
        const maxY = Math.max(padding, window.innerHeight - (button.offsetHeight || 48) - padding);
        newLeft = Math.min(Math.max(newLeft, padding), maxX);
        newTop = Math.min(Math.max(newTop, padding), maxY);

        button.style.left = `${newLeft}px`;
        button.style.top = `${newTop}px`;
        button.style.right = 'auto';
        button.style.bottom = 'auto';

        // Keep radial menu centered on the moving button
        if (this.radialMenuState.isExpanded && this.radialMenuState.menuElement) {
          const centerX = newLeft + button.offsetWidth / 2;
          const centerY = newTop + button.offsetHeight / 2;
          this.radialMenuState.menuElement.style.left = `${centerX}px`;
          this.radialMenuState.menuElement.style.top = `${centerY}px`;
        }
      };

      const onMouseUp = (e) => {
        if (!isDragging) return;

        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);

        // Restore cursor and selection
        document.body.style.userSelect = '';
        document.body.style.cursor = '';

        const moved = Math.abs(e.clientX - startX) > CLICK_THRESHOLD || Math.abs(e.clientY - startY) > CLICK_THRESHOLD;
        const rect = button.getBoundingClientRect();

        // Only persist/adjust position when the user actually dragged; avoid micro-jumps on click
        if (moved) {
          this.saveFloatingButtonPosition(rect.left, rect.top);
          this.clampFloatingButtonToViewport();
        }

        button.classList.remove('dragging');
        isDragging = false;

        if (!moved) {
          // Treat as click
          if (this.bannerMode === 'floating') {
            this.toggleFloatingBanner();
          } else {
            this.toggleRadialMenu(e);
          }
        }
      };

      const onMouseDown = (e) => {
        // Only start drag on direct interaction with the button
        if (e.target !== button && !button.contains(e.target)) return;

        startX = e.clientX;
        startY = e.clientY;
        const rect = button.getBoundingClientRect();
        initialLeft = rect.left;
        initialTop = rect.top;
        isDragging = true;
        button.classList.add('dragging');

        // Prevent text selection during drag
        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'grabbing';

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
      };

      button.addEventListener('mousedown', onMouseDown);

      // Prevent context menu during drag
      button.addEventListener('contextmenu', (e) => {
        if (isDragging) {
          e.preventDefault();
        }
      });
    },

    setupFloatingButtonProximity() {
      if (!this.floatingButtonElement) return;
      if (this._proximityHandler) return;

      const button = this.floatingButtonElement;
      const handler = (evt) => {
        if (!button || button.style.display === 'none') return;
        const rect = button.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const dx = evt.clientX - centerX;
        const dy = evt.clientY - centerY;
        const distance = Math.hypot(dx, dy);
        const radius = rect.width / 2;
        const proximityThreshold = radius + 30;

        if (distance <= proximityThreshold) {
          const angleDeg = Math.atan2(dy, dx) * 180 / Math.PI;
          button.style.setProperty('--exl-glow-angle', `${angleDeg}deg`);
          button.classList.add('proximity');
        } else {
          button.classList.remove('proximity');
        }
      };

      this._proximityHandler = handler;
      window.addEventListener('mousemove', handler);
    },

    // ========== RADIAL MENU (delegates to Floating Corner v2) ========== 

    toggleRadialMenu() {
      this.setFloatingCornerOpen(!this.floatingCornerIsOpen);
    },

    showRadialMenu() {
      this.setFloatingCornerOpen(true);
    },

    showNotification(message, isError = false) {
      try {
        const existing = document.getElementById('pena-controller-toast');
        if (existing) existing.remove();
        const toast = document.createElement('div');
        toast.id = 'pena-controller-toast';
        toast.textContent = message;
        toast.style.cssText = `position:fixed;top:20px;right:20px;background:${isError ? '#dc2626' : '#0f172a'};color:#f8fafc;padding:10px 16px;border-radius:8px;font-size:13px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,0.3);z-index:2147483647;pointer-events:none;`;
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 2600);
      } catch { /* ignore */ }
    },

    getCurrentDomainNormalized() {
      try {
        return window.location.hostname.replace(/^www\./, '').toLowerCase();
      } catch {
        return '';
      }
    },

    async isHighlighterDisabledForSite() {
      const domain = this.getCurrentDomainNormalized();
      if (!domain) return false;
      return new Promise((resolve) => {
        this.safeLocalGet(['exl_hl_disabled_domains'], (res) => {
          const list = Array.isArray(res?.exl_hl_disabled_domains) ? res.exl_hl_disabled_domains : [];
          resolve(list.includes(domain));
        });
      });
    },

    async toggleHighlighterForCurrentSite() {
      const domain = this.getCurrentDomainNormalized();
      if (!domain) return;
      const list = await new Promise((resolve) => {
        this.safeLocalGet(['exl_hl_disabled_domains'], (res) => {
          resolve(Array.isArray(res?.exl_hl_disabled_domains) ? res.exl_hl_disabled_domains : []);
        });
      });
      const currentlyDisabled = list.includes(domain);
      const nextList = currentlyDisabled ? list.filter(d => d !== domain) : [...list, domain];
      await new Promise((resolve) => this.safeLocalSet({ exl_hl_disabled_domains: nextList }, resolve));
      this.isHighlighterDisabledOnSite = !currentlyDisabled;

      if (!this.isHighlighterDisabledOnSite) {
        if (typeof Highlighter !== 'undefined' && Highlighter.init) {
          await Highlighter.init();
        }
        this.showNotification?.(`Highlighter enabled on ${domain}`);
      } else {
        if (typeof Highlighter !== 'undefined' && Highlighter.cleanup) {
          Highlighter.cleanup();
        }
        this.showNotification?.(`Highlighter disabled on ${domain} (Capture & Notes stay active)`);
      }
    },

    getRadialMenuItems() {
      const items = [];

      if (!this.isHighlighterDisabledOnSite) {
        items.push({
          icon: '🖍️',
          label: 'Highlight Selection',
          closeOnAction: false,
          action: () => {
            if (typeof Highlighter !== 'undefined' && Highlighter.createHighlight) {
              Highlighter.createHighlight();
            }
          }
        });
      }

      items.push(
        {
          icon: '📸',
          label: 'Capture Screenshot',
          action: () => {
            if (typeof ScreenshotManager !== 'undefined' && ScreenshotManager.startCapture) {
              ScreenshotManager.startCapture();
            }
          }
        },
        {
          icon: '🎥',
          label: 'Record Tab',
          action: () => {
            if (typeof RecordingManager !== 'undefined' && RecordingManager.toggleRecording) {
              RecordingManager.toggleRecording();
            }
          }
        },
        {
          icon: '📝',
          label: 'Add Note',
          action: () => {
            if (typeof StickyNotes !== 'undefined' && StickyNotes.createNote) {
              const colorId = this.getActiveNoteColorId();
              StickyNotes.createNote(colorId ? { colorId } : {});
            }
          }
        },
        {
          icon: '📋',
          label: 'Open Pena Side Panel',
          action: () => {
            try {
              chrome.runtime.sendMessage({ type: 'OPEN_SIDEPANEL', tab: 'highlights' });
            } catch (_) {}
          }
        },
        {
          icon: '🔖',
          label: 'Bookmark Page',
          action: () => {
            this.showBookmarkDialog();
          }
        },
        {
          icon: '📌',
          label: 'Pin Banner',
          action: () => {
            this.reactivateBannerForCurrentUrl();
          }
        },
        {
          icon: this.isHighlighterDisabledOnSite ? '✅' : '🚫',
          label: this.isHighlighterDisabledOnSite ? 'Enable Highlighter on This Site' : 'Disable Highlighter on This Site',
          action: () => {
            this.toggleHighlighterForCurrentSite();
          }
        }
      );

      if (!this.isHighlighterDisabledOnSite) {
        items.push({
          icon: '🗑️',
          label: 'Clear Page Highlights',
          action: () => {
            if (typeof Highlighter !== 'undefined' && Highlighter.clearCurrentPageHighlights) {
              if (confirm('Clear all highlights on this page?')) {
                Highlighter.clearCurrentPageHighlights();
              }
            }
          }
        });
      }

      try {
        const pref = (typeof Highlighter !== 'undefined' && Highlighter.getSelectionToolbarPreference)
          ? Highlighter.getSelectionToolbarPreference()
          : 'palette';
        if (pref !== 'palette') {
          items.push({
            icon: '🚦',
            label: 'Restore Selection Palette',
            action: async () => {
              if (typeof Highlighter !== 'undefined' && Highlighter.setSelectionToolbarPreference) {
                await Highlighter.setSelectionToolbarPreference('palette');
              }
            }
          });
        }
      } catch (error) {
        console.warn('[HighlighterController] Unable to read selection palette preference:', error);
      }

      return items;
    },

    async selectRadialColor(colorId, element, useRange = null) {
      if (typeof Highlighter !== 'undefined' && Highlighter.setColor) {
        Highlighter.setColor(colorId);
      }
      if (typeof StickyNotes !== 'undefined' && StickyNotes.setDefaultColor) {
        StickyNotes.setDefaultColor(colorId);
      }
      this.safeLocalSet({ exl_hl_current_banner_color: colorId });

      const allColorChips = document.querySelectorAll('.exl-hl-radial-color-chip');
      allColorChips.forEach(chip => chip.classList.remove('selected'));
      if (element) {
        element.classList.add('selected');
      }

      // Sync top banner palette selection state if present
      document.querySelectorAll('.exl-hl-palette .exl-hl-color-chip').forEach(chip => {
        chip.classList.toggle('exl-hl-selected', Number(chip.dataset.colorId) === Number(colorId));
      });

      // If there's an active text selection, highlight it with this color
      let rangeToHighlight = useRange;
      if (!rangeToHighlight) {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && !sel.isCollapsed && sel.toString().trim().length > 0) {
          rangeToHighlight = sel.getRangeAt(0).cloneRange();
        }
      }
      if (rangeToHighlight && typeof Highlighter !== 'undefined' && Highlighter.createHighlight) {
        await Highlighter.createHighlight(rangeToHighlight);
        Highlighter.hideSelectionToolbar?.();
      }
    },

    setupRadialMenuKeyboard(menu) {
      const handleKeydown = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          this.hideRadialMenu();
        } else if (e.key === 'Tab') {
          const focusable = menu.querySelectorAll('button');
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      };

      document.addEventListener('keydown', handleKeydown);
      this.radialMenuState.keyboardHandler = handleKeydown;

      const firstItem = menu.querySelector('button');
      if (firstItem) {
        setTimeout(() => firstItem.focus(), 100);
      }
    },

    hideRadialMenu() {
      this.setFloatingCornerOpen(false);
    },

    /**
     * Create floating sidebar banner that expands from button
     * @deprecated Use radial menu instead. Kept for sticky/floating mode transition.
     */
    showFloatingBanner() {
      // Don't create if already exists
      if (this.floatingBannerElement) {
        this.floatingBannerElement.style.display = 'flex';
        return;
      }

      if (!this.floatingButtonElement) {
        console.warn('[HighlighterController] Cannot show floating banner: button not found');
        return;
      }

      // Get button position
      const buttonRect = this.floatingButtonElement.getBoundingClientRect();
      const buttonY = buttonRect.top;

      // Create floating banner container
      const floatingBanner = document.createElement('div');
      floatingBanner.className = 'exl-hl-floating-banner';
      floatingBanner.id = 'exl-hl-floating-banner';

      // Create container with all banner sections
      const container = document.createElement('div');
      container.className = 'exl-banner-container';

      // Section 1: Title
      const titleSection = document.createElement('div');
      titleSection.className = 'exl-banner-section';
      
      const titleLabel = document.createElement('div');
      titleLabel.className = 'exl-banner-label';
      titleLabel.textContent = 'Tool';
      
      const title = document.createElement('div');
      title.className = 'exl-hl-banner-title';
      title.textContent = 'Pena';
      
      titleSection.appendChild(titleLabel);
      titleSection.appendChild(title);
      container.appendChild(titleSection);

      // Section 2: Highlight Action
      const highlightSection = document.createElement('div');
      highlightSection.className = 'exl-banner-section';
      
      const highlightBtn = document.createElement('button');
      highlightBtn.className = 'exl-hl-btn';
      highlightBtn.innerHTML = '🖍️ Highlight';
      highlightBtn.title = 'Highlight selected text';
      highlightBtn.addEventListener('click', () => {
        if (typeof Highlighter !== 'undefined' && Highlighter.createHighlight) {
          Highlighter.createHighlight();
        }
      });
      
      highlightSection.appendChild(highlightBtn);
      container.appendChild(highlightSection);

      // Section 3: Color Palette
      const paletteSection = document.createElement('div');
      paletteSection.className = 'exl-banner-section';
      
      const paletteLabel = document.createElement('div');
      paletteLabel.className = 'exl-banner-label';
      paletteLabel.textContent = 'Colors';
      
      const palette = this.createColorPalette();
      paletteSection.appendChild(paletteLabel);
      paletteSection.appendChild(palette);
      container.appendChild(paletteSection);

      // Section 4: Layers
      const layerSection = document.createElement('div');
      layerSection.className = 'exl-banner-section';
      
      const layerBtn = this.createLayerDropdown();
      layerSection.appendChild(layerBtn);
      container.appendChild(layerSection);

      // Section 5: Actions (Notes, Collections, Bookmark)
      const actionsSection = document.createElement('div');
      actionsSection.className = 'exl-banner-section exl-banner-actions';
      
      const noteBtn = document.createElement('button');
      noteBtn.className = 'exl-hl-btn';
      noteBtn.innerHTML = '📝 Add Note';
      noteBtn.title = 'Create sticky note';
      noteBtn.addEventListener('click', () => {
        if (typeof StickyNotes !== 'undefined' && StickyNotes.createNote) {
          StickyNotes.createNote();
        }
      });

      const collectionsBtn = document.createElement('button');
      collectionsBtn.className = 'exl-hl-btn';
      collectionsBtn.innerHTML = '📚 Collections';
      collectionsBtn.title = 'Open collections';
      collectionsBtn.addEventListener('click', async () => {
        if (typeof BookmarkManager !== 'undefined') {
          if (typeof BookmarkManager.ensureInitialized === 'function') {
            await BookmarkManager.ensureInitialized();
          }
          if (BookmarkManager.openPanel) {
            BookmarkManager.openPanel();
          }
        }
      });

      const bookmarkBtn = document.createElement('button');
      bookmarkBtn.className = 'exl-hl-btn';
      bookmarkBtn.innerHTML = '🔖 Bookmark';
      bookmarkBtn.title = 'Bookmark this page';
      bookmarkBtn.addEventListener('click', () => {
        this.showBookmarkDialog();
      });
      
      actionsSection.appendChild(noteBtn);
      actionsSection.appendChild(collectionsBtn);
      actionsSection.appendChild(bookmarkBtn);
      container.appendChild(actionsSection);

      floatingBanner.appendChild(container);

      // Add collapse button (chevron pointing toward button)
      const collapseBtn = document.createElement('button');
      collapseBtn.className = 'exl-hl-floating-collapse-btn';
      collapseBtn.innerHTML = '◀';
      collapseBtn.title = 'Collapse to button';
      collapseBtn.setAttribute('aria-label', 'Collapse banner');
      collapseBtn.setAttribute('tabindex', '0');
      collapseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hideFloatingBanner();
      });
      floatingBanner.appendChild(collapseBtn);

      // Add pin button (pin inside window)
      const pinBtn = document.createElement('button');
      pinBtn.className = 'exl-hl-floating-pin-btn';
      pinBtn.innerHTML = '📌';
      pinBtn.title = 'Pin to top';
      pinBtn.setAttribute('aria-label', 'Pin banner to top');
      pinBtn.setAttribute('tabindex', '0');
      pinBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.switchToStickyMode();
      });
      floatingBanner.appendChild(pinBtn);

      // Position floating banner on left side, anchored to button Y position
      floatingBanner.style.top = `${buttonY}px`;
      floatingBanner.style.left = '0px';
      floatingBanner.style.height = '48px';

      document.body.appendChild(floatingBanner);
      this.floatingBannerElement = floatingBanner;

      // Hide floating button when banner is shown
      if (this.floatingButtonElement) {
        this.floatingButtonElement.style.display = 'none';
      }

      console.log('[HighlighterController] Floating banner shown');
    },

    /**
     * Hide floating banner and show button
     */
    hideFloatingBanner() {
      if (this.floatingBannerElement) {
        this.floatingBannerElement.style.display = 'none';
      }
      
      // Show floating button
      if (this.floatingButtonElement) {
        this.floatingButtonElement.style.display = 'block';
      }
      
      console.log('[HighlighterController] Floating banner hidden');
    },

    /**
     * Toggle between floating button and floating banner
     */
    toggleFloatingBanner() {
      if (this.floatingBannerElement && this.floatingBannerElement.style.display !== 'none') {
        this.hideFloatingBanner();
      } else {
        this.showFloatingBanner();
      }
    },

    /**
     * Switch from floating to sticky mode
     */
    async switchToStickyMode() {
      // Hide floating banner and button
      this.hideFloatingBanner();
      if (this.floatingButtonElement) {
        this.floatingButtonElement.style.display = 'none';
      }

      // Show sticky banner
      if (!this.bannerElement) {
        this.createBanner();
      }
      
      if (this.bannerElement) {
        this.bannerElement.style.display = 'block';
        this.bannerElement.classList.add('sticky-mode');
        if (document.body) {
          document.body.removeAttribute('data-exl-hl-banner-hidden');
        }
        this.adjustPageLayout(true);
      }

      // Save mode
      await this.saveBannerMode('sticky');
      
      console.log('[HighlighterController] Switched to sticky mode');
    },

    /**
     * Switch from sticky to floating mode
     */
    async switchToFloatingMode() {
      // Hide sticky banner
      if (this.bannerElement) {
        this.bannerElement.style.display = 'none';
        this.bannerElement.classList.remove('sticky-mode');
        if (document.body) {
          document.body.removeAttribute('data-exl-hl-banner-hidden');
        }
        // Restore exact saved host layout
        this.adjustPageLayout(false);
      }

      // Show floating button
      await this.showFloatingButton();

      // Save mode
      await this.saveBannerMode('floating');
      
      console.log('[HighlighterController] Switched to floating mode');
    },

    /**
     * Clear all dismissals for current URL/domain (reactivate banner)
     * @param {string} url - URL (optional, defaults to current)
     * @param {string} domain - Domain (optional, defaults to current)
     * @returns {Promise<void>}
     */
    async clearDismissals(url = null, domain = null) {
      const currentUrl = url || window.location.href;
      const currentDomain = domain || this.getDomainFromUrl(currentUrl);
      
      // Clear permanent URL dismissal
      return new Promise((resolve) => {
        this.safeLocalGet(['exl_hl_banner_page_dismissals', 'exl_hl_banner_dismissals'], (result) => {
          const pageDismissals = result.exl_hl_banner_page_dismissals || {};
          const dismissals = result.exl_hl_banner_dismissals || {};
          
          // Remove URL dismissal
          delete pageDismissals[currentUrl];
          
          // Remove domain permanent dismissal
          if (dismissals[currentDomain]) {
            dismissals[currentDomain].dismissed = false;
            dismissals[currentDomain].count = 0;
            dismissals[currentDomain].modalShown = false;
          }
          
          this.safeLocalSet({
            exl_hl_banner_page_dismissals: pageDismissals,
            exl_hl_banner_dismissals: dismissals
          }, () => {
            // Clear session dismissal
            try {
              const sessionDismissals = JSON.parse(
                sessionStorage.getItem('exl_hl_banner_session_dismissals') || '{}'
              );
              delete sessionDismissals[currentDomain];
              sessionStorage.setItem('exl_hl_banner_session_dismissals', JSON.stringify(sessionDismissals));
            } catch (error) {
              console.error('[HighlighterController] Error clearing session dismissal:', error);
            }
            
            resolve();
          });
        });
      });
    },

    /**
     * Reactivate banner for current URL
     */
    async reactivateBannerForCurrentUrl() {
      const currentUrl = window.location.href;
      const domain = this.getDomainFromUrl(currentUrl);
      
      // Clear all dismissals
      await this.clearDismissals(currentUrl, domain);
      
      // Hide floating button
      this.hideFloatingButton();
      
      // Show banner
      if (this.bannerElement) {
        this.bannerElement.style.display = 'block';
        this.bannerElement.style.transition = 'transform 0.3s ease-out, opacity 0.3s ease-out';
        this.bannerElement.style.transform = 'translateY(0)';
        this.bannerElement.style.opacity = '1';
        // Ensure height is maintained
        this.ensureBannerHeight();
      } else {
        // Recreate banner if it doesn't exist
        this.createBanner();
      }
      
      // Remove hidden marker from body
      if (document.body) {
        document.body.removeAttribute('data-exl-hl-banner-hidden');
      }
      
      // Apply layout adjustment
      this.adjustPageLayout(true);
      
      // Handle skip links
      this.handleSkipToContentLinks();
      
      // Show success message
      const toast = document.createElement('div');
      toast.className = 'exl-hl-toast';
      toast.textContent = '✅ Banner restored!';
      document.body.appendChild(toast);
      setTimeout(() => toast.remove(), 2000);
    },

    /**
     * Create color palette
     */
    createColorPalette() {
      const palette = document.createElement('div');
      palette.className = 'exl-hl-palette';

      const colors = Highlighter.getColors();
      colors.forEach(color => {
        const chip = document.createElement('div');
        chip.className = 'exl-hl-color-chip';
        chip.dataset.colorId = color.id;
        chip.style.background = color.rgb;
        chip.title = color.name;

        // Mark current color as selected
        const currentColor = Highlighter.getCurrentColor();
        if (color.id === currentColor.id) {
          chip.classList.add('exl-hl-selected');
        }

        let pendingRange = null;

        chip.addEventListener('mousedown', (e) => {
          const sel = window.getSelection();
          if (sel && sel.rangeCount > 0 && !sel.isCollapsed && sel.toString().trim().length > 0) {
            pendingRange = sel.getRangeAt(0).cloneRange();
            e.preventDefault();
          } else {
            pendingRange = null;
          }
        });

        chip.addEventListener('click', async () => {
          // Remove selection from all chips
          palette.querySelectorAll('.exl-hl-color-chip').forEach(c => {
            c.classList.remove('exl-hl-selected');
          });
          
          // Select this chip
          chip.classList.add('exl-hl-selected');
          
          // Set color in highlighter
          Highlighter.setColor(color.id);
          this.safeLocalSet?.({ exl_hl_current_banner_color: color.id });

          // If there's an active text selection (captured on mousedown or still active), highlight it
          let useRange = pendingRange;
          pendingRange = null;
          if (!useRange) {
            const sel = window.getSelection();
            if (sel && sel.rangeCount > 0 && !sel.isCollapsed && sel.toString().trim().length > 0) {
              useRange = sel.getRangeAt(0).cloneRange();
            }
          }

          if (useRange) {
            await Highlighter.createHighlight(useRange);
            Highlighter.hideSelectionToolbar?.();
          }
        });

        palette.appendChild(chip);
      });

      return palette;
    },

    /**
     * Create layer dropdown
     * Follows best practices: dependency checks, error handling
     */
    createLayerDropdown() {
      // Check if LayerManager is available (dependency check - best practice)
      if (typeof LayerManager === 'undefined') {
        console.warn('[HighlighterController] LayerManager not available, skipping layer dropdown');
        return document.createElement('div'); // Return empty div as fallback
      }

      const container = document.createElement('div');
      container.className = 'exl-hl-layer-container';

      const button = document.createElement('button');
      button.className = 'exl-hl-btn exl-hl-layer-btn';
      button.title = 'Manage layers';
      
      // Update button text with active layer name
      const setLayerButtonContent = (labelText) => {
        button.textContent = '';
        const iconSpan = document.createElement('span');
        iconSpan.className = 'exl-hl-btn-icon';
        iconSpan.setAttribute('aria-hidden', 'true');
        iconSpan.innerHTML = BANNER_ICONS.layers;
        const labelSpan = document.createElement('span');
        labelSpan.className = 'exl-hl-btn-label';
        labelSpan.textContent = labelText;
        const caretSpan = document.createElement('span');
        caretSpan.className = 'exl-hl-btn-caret';
        caretSpan.setAttribute('aria-hidden', 'true');
        caretSpan.textContent = '▾';
        button.appendChild(iconSpan);
        button.appendChild(labelSpan);
        button.appendChild(caretSpan);
        button.setAttribute('aria-label', `Manage layers (${labelText})`);
      };
      const updateButtonText = () => {
        if (typeof LayerManager !== 'undefined' && LayerManager.getActiveLayer) {
          try {
            const activeLayer = LayerManager.getActiveLayer();
            setLayerButtonContent(activeLayer ? activeLayer.name : 'Layers');
          } catch (error) {
            console.error('[HighlighterController] Error updating layer button text:', error);
            setLayerButtonContent('Layers');
          }
        } else {
          setLayerButtonContent('Layers');
        }
      };
      this._updateBannerLayerButton = updateButtonText;
      updateButtonText();

      // Create dropdown menu
      const dropdown = document.createElement('div');
      dropdown.className = 'exl-hl-layer-dropdown';
      dropdown.style.display = 'none';

      // Function to render layer list
      const renderLayerList = () => {
        if (typeof LayerManager === 'undefined') {
          console.warn('[HighlighterController] LayerManager not available, cannot render layer list');
          return;
        }

        dropdown.innerHTML = '';
        
        try {
          const layers = LayerManager.getAllLayers();
          const activeLayerId = LayerManager.getActiveLayerId();

          const openInlineLayerEditor = ({ placeholder, initialValue = '', submitLabel = 'Save', role = 'new-layer-input', onCommit }) => {
            dropdown.querySelector('.exl-hl-inline-editor')?.remove();
            const row = document.createElement('div');
            row.className = 'exl-hl-inline-editor';
            const input = document.createElement('input');
            input.type = 'text';
            input.dataset.role = role;
            input.placeholder = placeholder;
            input.value = initialValue;
            input.maxLength = 40;
            const saveBtn = document.createElement('button');
            saveBtn.type = 'button';
            saveBtn.dataset.action = 'inline-layer-commit';
            saveBtn.textContent = submitLabel;
            const cancelBtn = document.createElement('button');
            cancelBtn.type = 'button';
            cancelBtn.className = 'is-cancel';
            cancelBtn.textContent = 'Cancel';

            const closeEditor = () => row.remove();
            const commit = async () => {
              const trimmed = input.value.trim();
              closeEditor();
              if (trimmed) await onCommit(trimmed);
            };
            row.addEventListener('click', (ev) => ev.stopPropagation());
            saveBtn.addEventListener('click', (ev) => { ev.stopPropagation(); commit(); });
            cancelBtn.addEventListener('click', (ev) => { ev.stopPropagation(); closeEditor(); });
            input.addEventListener('keydown', (ev) => {
              ev.stopPropagation();
              if (ev.key === 'Enter') { ev.preventDefault(); commit(); }
              else if (ev.key === 'Escape') { ev.preventDefault(); closeEditor(); }
            });
            row.append(input, saveBtn, cancelBtn);
            dropdown.insertBefore(row, dropdown.firstChild?.nextSibling || null);
            setTimeout(() => { input.focus(); input.select(); }, 0);
          };

          const showLayerUndoToast = (deletedLayer, snapshotStorage) => {
            try {
              document.getElementById('pena-layer-deleted-toast')?.remove();
              const toast = document.createElement('div');
              toast.id = 'pena-layer-deleted-toast';
              toast.setAttribute('role', 'status');
              toast.setAttribute('aria-live', 'polite');
              toast.style.cssText = 'position:fixed;bottom:22px;right:22px;display:flex;align-items:center;gap:10px;background:rgba(19,23,36,0.96);color:#f8fafc;border:1px solid rgba(129,140,248,0.45);padding:10px 14px;border-radius:10px;font-size:12.5px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Inter,sans-serif;box-shadow:0 12px 28px rgba(0,0,0,0.45);z-index:2147483647;';
              const msg = document.createElement('span');
              msg.textContent = `Deleted layer "${deletedLayer.name}".`;
              const undoBtn = document.createElement('button');
              undoBtn.type = 'button';
              undoBtn.dataset.action = 'undo-delete-layer';
              undoBtn.textContent = 'Undo';
              undoBtn.style.cssText = 'background:#4f46e5;color:#fff;border:none;border-radius:6px;padding:4px 10px;font-size:12px;font-weight:600;cursor:pointer;';
              undoBtn.addEventListener('click', async () => {
                toast.remove();
                try {
                  const recreated = await LayerManager.createLayer(deletedLayer.name);
                  const newId = typeof recreated === 'string' ? recreated : recreated?.id;
                  if (newId && snapshotStorage && Object.keys(snapshotStorage).length > 0) {
                    const restoredPayload = {};
                    for (const [k, v] of Object.entries(snapshotStorage)) {
                      const remappedKey = k.replace(`_${deletedLayer.id}_`, `_${newId}_`);
                      restoredPayload[remappedKey] = v;
                    }
                    await chrome.storage.local.set(restoredPayload);
                  }
                  renderLayerList();
                  updateButtonText();
                } catch (_) {}
              });
              toast.append(msg, undoBtn);
              document.body.appendChild(toast);
              setTimeout(() => { if (toast.isConnected) toast.remove(); }, 6500);
            } catch (_) {}
          };

          // New Layer button (non-blocking inline dark-glass input)
          const newLayerBtn = document.createElement('div');
          newLayerBtn.className = 'exl-hl-layer-item exl-hl-new-layer';
          newLayerBtn.innerHTML = `<span class="exl-hl-layer-icon" aria-hidden="true">${BANNER_ICONS.plus}</span><span>New Layer</span>`;
          newLayerBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (typeof LayerManager === 'undefined' || !LayerManager.createLayer) {
              console.error('[HighlighterController] LayerManager.createLayer not available');
              return;
            }
            openInlineLayerEditor({
              placeholder: 'New layer name…',
              submitLabel: 'Add',
              role: 'new-layer-input',
              onCommit: async (layerName) => {
                try {
                  await LayerManager.createLayer(layerName);
                  renderLayerList();
                  if (typeof PenaV2 !== 'undefined') {
                    PenaV2.recordCapability?.('named-custom-layer');
                    PenaV2.reward?.({ type: 'layer-created', title: `Layer "${layerName}" created` });
                  }
                } catch (error) {
                  console.error('[HighlighterController] Error creating layer:', error);
                }
              }
            });
          });
          dropdown.appendChild(newLayerBtn);

          // Separator
          const separator = document.createElement('div');
          separator.className = 'exl-hl-layer-separator';
          dropdown.appendChild(separator);

          // Layer list
          layers.forEach(layer => {
            const item = document.createElement('div');
            item.className = 'exl-hl-layer-item';
            item.dataset.layerId = layer.id;
            if (layer.id === activeLayerId) {
              item.classList.add('exl-hl-active-layer');
            }

            const nameSpan = document.createElement('span');
            nameSpan.className = 'exl-hl-layer-name';
            nameSpan.textContent = layer.name;
            
            // Active checkmark
            if (layer.id === activeLayerId) {
              const checkmark = document.createElement('span');
              checkmark.className = 'exl-hl-layer-checkmark';
              checkmark.innerHTML = BANNER_ICONS.check;
              item.appendChild(checkmark);
            }
            
            item.appendChild(nameSpan);

            // Click to switch layer
            item.addEventListener('click', async (e) => {
              e.stopPropagation();
              if (typeof LayerManager === 'undefined' || !LayerManager.setActiveLayer) {
                console.error('[HighlighterController] LayerManager.setActiveLayer not available');
                return;
              }
              if (layer.id !== activeLayerId) {
                try {
                  await LayerManager.setActiveLayer(layer.id);
                  
                  // Switch both highlighter and sticky notes
                  if (typeof Highlighter !== 'undefined' && Highlighter.switchLayer &&
                      typeof StickyNotes !== 'undefined' && StickyNotes.switchLayer) {
                    await Promise.all([
                      Highlighter.switchLayer(),
                      StickyNotes.switchLayer()
                    ]);
                  }
                  
                  updateButtonText();
                  renderLayerList();
                  if (typeof PenaV2 !== 'undefined') {
                    PenaV2.recordCapability?.('multi-layer-flow');
                  }
                } catch (error) {
                  console.error('[HighlighterController] Error switching layer:', error);
                }
              }
              dropdown.style.display = 'none';
            });

            // Right-click context menu for rename/delete
            item.addEventListener('contextmenu', (e) => {
              e.preventDefault();
              e.stopPropagation();
              
              const contextMenu = document.createElement('div');
              contextMenu.className = 'exl-hl-layer-context';
              contextMenu.style.position = 'fixed';
              contextMenu.style.left = e.clientX + 'px';
              contextMenu.style.top = e.clientY + 'px';

              // Rename option (non-blocking inline input)
              const renameOption = document.createElement('div');
              renameOption.className = 'exl-hl-layer-context-item';
              renameOption.innerHTML = `<span aria-hidden="true">${BANNER_ICONS.edit}</span><span>Rename</span>`;
              renameOption.addEventListener('click', (ev) => {
                ev.stopPropagation();
                if (document.body.contains(contextMenu)) {
                  document.body.removeChild(contextMenu);
                }
                if (typeof LayerManager === 'undefined' || !LayerManager.renameLayer) {
                  console.error('[HighlighterController] LayerManager.renameLayer not available');
                  return;
                }
                openInlineLayerEditor({
                  placeholder: 'Rename layer…',
                  initialValue: layer.name,
                  submitLabel: 'Rename',
                  role: 'rename-layer-input',
                  onCommit: async (newName) => {
                    if (newName === layer.name) return;
                    try {
                      await LayerManager.renameLayer(layer.id, newName);
                      updateButtonText();
                      renderLayerList();
                      if (typeof PenaV2 !== 'undefined') {
                        PenaV2.recordCapability?.('named-custom-layer');
                      }
                    } catch (error) {
                      console.error('[HighlighterController] Error renaming layer:', error);
                    }
                  }
                });
              });
              contextMenu.appendChild(renameOption);

              // Delete option (non-blocking with 6.5s Undo toast)
              if (typeof LayerManager !== 'undefined' && LayerManager.getLayerCount && 
                  typeof LayerManager.getLayerCount === 'function' && LayerManager.getLayerCount() > 1) {
                const deleteOption = document.createElement('div');
                deleteOption.className = 'exl-hl-layer-context-item exl-hl-layer-delete';
                deleteOption.innerHTML = `<span aria-hidden="true">${BANNER_ICONS.trash}</span><span>Delete</span>`;
                deleteOption.addEventListener('click', async (ev) => {
                  ev.stopPropagation();
                  if (document.body.contains(contextMenu)) {
                    document.body.removeChild(contextMenu);
                  }
                  if (typeof LayerManager === 'undefined' || !LayerManager.deleteLayer) {
                    console.error('[HighlighterController] LayerManager.deleteLayer not available');
                    return;
                  }
                  const wasActive = layer.id === activeLayerId;
                  try {
                    const allStorage = await chrome.storage.local.get(null).catch(() => ({}));
                    const snapshotStorage = {};
                    for (const [k, v] of Object.entries(allStorage || {})) {
                      if (k.includes(`_${layer.id}_`)) snapshotStorage[k] = v;
                    }
                    await LayerManager.deleteLayer(layer.id);
                    if (wasActive) {
                      if (typeof Highlighter !== 'undefined' && Highlighter.switchLayer &&
                          typeof StickyNotes !== 'undefined' && StickyNotes.switchLayer) {
                        await Promise.all([
                          Highlighter.switchLayer(),
                          StickyNotes.switchLayer()
                        ]);
                      }
                      updateButtonText();
                    }
                    renderLayerList();
                    showLayerUndoToast(layer, snapshotStorage);
                  } catch (error) {
                    console.error('[HighlighterController] Error deleting layer:', error);
                  }
                });
                contextMenu.appendChild(deleteOption);
              }

              document.body.appendChild(contextMenu);

              // Close context menu on click outside
              const closeContextMenu = (e) => {
                if (!contextMenu.contains(e.target)) {
                  if (document.body.contains(contextMenu)) {
                    document.body.removeChild(contextMenu);
                  }
                  document.removeEventListener('click', closeContextMenu);
                }
              };
              setTimeout(() => document.addEventListener('click', closeContextMenu), 0);
            });

            dropdown.appendChild(item);
          });

          const hint = document.createElement('div');
          hint.className = 'exl-hl-layer-hint';
          hint.textContent = 'Right-click a layer to rename or delete';
          dropdown.appendChild(hint);
        } catch (error) {
          console.error('[HighlighterController] Error rendering layer list:', error);
        }
      };

      // Toggle dropdown
      button.addEventListener('click', (e) => {
        e.stopPropagation();
        const isVisible = dropdown.style.display !== 'none';
        if (isVisible) {
          dropdown.style.display = 'none';
        } else {
          // Calculate position for fixed dropdown
          const buttonRect = button.getBoundingClientRect();
          dropdown.style.display = 'block';
          dropdown.style.top = (buttonRect.bottom + 8) + 'px';
          // Position dropdown aligned to the right edge of the button
          dropdown.style.right = (window.innerWidth - buttonRect.right) + 'px';
          dropdown.style.left = 'auto';
          renderLayerList();
        }
      });

      // Close dropdown when clicking outside
      document.addEventListener('click', (e) => {
        if (!container.contains(e.target) && !dropdown.contains(e.target)) {
          dropdown.style.display = 'none';
        }
      });

      // Append dropdown to body for proper stacking context
      document.body.appendChild(dropdown);

      container.appendChild(button);

      return container;
    },

    /**
     * Show bookmark dialog (auto-ensures default collection & supports inline "+ New" collection)
     */
    async showBookmarkDialog() {
      if (typeof BookmarkManager === 'undefined') return;
      if (typeof BookmarkManager.ensureInitialized === 'function') {
        await BookmarkManager.ensureInitialized().catch(() => {});
      }
      if (typeof BookmarkManager.reload === 'function') {
        await BookmarkManager.reload().catch(() => {});
      }
      let collections = BookmarkManager.getCollections();
      if (collections.length === 0 && typeof BookmarkManager.ensureDefaultCollection === 'function') {
        await BookmarkManager.ensureDefaultCollection();
        collections = BookmarkManager.getCollections();
      }
      if (collections.length === 0) {
        await BookmarkManager.createCollection('General');
        collections = BookmarkManager.getCollections();
      }

      // Remove any stale bookmark modal
      document.querySelectorAll('.exl-hl-modal-overlay[data-pena-bookmark-modal="true"]').forEach((el) => el.remove());

      // Create modal overlay
      const overlay = document.createElement('div');
      overlay.className = 'exl-hl-modal-overlay';
      overlay.dataset.penaBookmarkModal = 'true';

      const modal = document.createElement('div');
      modal.className = 'exl-hl-modal';

      // Header
      const header = document.createElement('div');
      header.className = 'exl-hl-modal-header';
      const title = document.createElement('h2');
      title.className = 'exl-hl-modal-title';
      title.style.cssText = 'display:flex;align-items:center;gap:8px;';
      title.innerHTML = `${(typeof PenaV2 !== 'undefined' && PenaV2.UI_ICONS?.bookmark) || ''}<span>Bookmark This Page</span>`;
      header.appendChild(title);

      // Body
      const body = document.createElement('div');
      body.className = 'exl-hl-modal-body';

      // Existing bookmark notice (non-blocking)
      const existingMatches = typeof BookmarkManager.findBookmarksByUrl === 'function'
        ? BookmarkManager.findBookmarksByUrl(window.location.href)
        : [];
      if (existingMatches.length > 0) {
        const colNameById = new Map(collections.map((c) => [c.id, c.name]));
        const colNames = Array.from(new Set(existingMatches.map((b) => colNameById.get(b.collectionId) || 'General'))).join(', ');
        const dupNotice = document.createElement('div');
        dupNotice.className = 'exl-hl-bm-dup-notice';
        dupNotice.textContent = `Already bookmarked in ${colNames}. Saving adds another entry, or edit it in the Side Panel.`;
        body.appendChild(dupNotice);
      }

      // Collection select + inline "+ New" button
      const collGroup = document.createElement('div');
      collGroup.className = 'exl-hl-form-group';
      const collLabel = document.createElement('label');
      collLabel.className = 'exl-hl-label';
      collLabel.textContent = 'Collection';
      const collRow = document.createElement('div');
      collRow.style.cssText = 'display:flex;gap:8px;align-items:center;';
      const collSelect = document.createElement('select');
      collSelect.className = 'exl-hl-select';
      collSelect.style.flex = '1';
      const populateCollections = (selectedId = null) => {
        const list = BookmarkManager.getCollections();
        collSelect.innerHTML = '';
        list.forEach((coll) => {
          const option = document.createElement('option');
          option.value = coll.id;
          option.textContent = coll.name;
          if (selectedId && coll.id === selectedId) option.selected = true;
          collSelect.appendChild(option);
        });
      };
      populateCollections();

      const newCollBtn = document.createElement('button');
      newCollBtn.type = 'button';
      newCollBtn.className = 'exl-hl-btn exl-hl-btn-secondary';
      newCollBtn.textContent = '+ New';
      newCollBtn.title = 'Create a new bookmark collection';
      newCollBtn.style.cssText = 'flex-shrink:0;height:36px;padding:0 12px;';
      newCollBtn.addEventListener('click', () => {
        collGroup.querySelector('.exl-hl-inline-editor')?.remove();
        const row = document.createElement('div');
        row.className = 'exl-hl-inline-editor';
        row.style.marginTop = '6px';
        row.style.borderRadius = '8px';
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.placeholder = 'New collection name…';
        inp.dataset.role = 'new-collection-input';
        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.textContent = 'Create';
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'is-cancel';
        cancelBtn.textContent = 'Cancel';
        const commit = async () => {
          const val = inp.value.trim();
          row.remove();
          if (!val) return;
          const createdId = await BookmarkManager.createCollection(val);
          if (createdId) {
            populateCollections(createdId);
            if (typeof PenaV2 !== 'undefined') PenaV2.recordCapability?.('collections-filed');
          }
        };
        addBtn.addEventListener('click', commit);
        cancelBtn.addEventListener('click', () => row.remove());
        inp.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') { ev.preventDefault(); commit(); }
          else if (ev.key === 'Escape') { ev.preventDefault(); row.remove(); }
        });
        row.append(inp, addBtn, cancelBtn);
        collGroup.appendChild(row);
        setTimeout(() => inp.focus(), 0);
      });
      collRow.appendChild(collSelect);
      collRow.appendChild(newCollBtn);
      collGroup.appendChild(collLabel);
      collGroup.appendChild(collRow);

      // Title input (first .exl-hl-input inside .exl-hl-modal)
      const titleGroup = document.createElement('div');
      titleGroup.className = 'exl-hl-form-group';
      const titleLabel = document.createElement('label');
      titleLabel.className = 'exl-hl-label';
      titleLabel.textContent = 'Title (max 100 characters)';
      const titleInput = document.createElement('input');
      titleInput.className = 'exl-hl-input';
      titleInput.type = 'text';
      titleInput.maxLength = 100;
      titleInput.value = document.title || window.location.hostname;
      titleGroup.appendChild(titleLabel);
      titleGroup.appendChild(titleInput);

      // URL input (editable so user can clean tracking params if desired)
      const urlGroup = document.createElement('div');
      urlGroup.className = 'exl-hl-form-group';
      const urlLabel = document.createElement('label');
      urlLabel.className = 'exl-hl-label';
      urlLabel.textContent = 'URL';
      const urlInput = document.createElement('input');
      urlInput.className = 'exl-hl-input';
      urlInput.type = 'url';
      urlInput.value = window.location.href;
      urlGroup.appendChild(urlLabel);
      urlGroup.appendChild(urlInput);

      // Description textarea
      const descGroup = document.createElement('div');
      descGroup.className = 'exl-hl-form-group';
      const descLabel = document.createElement('label');
      descLabel.className = 'exl-hl-label';
      descLabel.textContent = 'Description (max 200 characters)';
      const descTextarea = document.createElement('textarea');
      descTextarea.className = 'exl-hl-textarea-input';
      descTextarea.maxLength = 200;
      descTextarea.rows = 3;
      descTextarea.placeholder = 'Optional notes about this bookmark...';
      const charCounter = document.createElement('div');
      charCounter.className = 'exl-hl-char-counter';
      charCounter.textContent = '0 / 200';
      descTextarea.addEventListener('input', () => {
        charCounter.textContent = `${descTextarea.value.length} / 200`;
      });
      descGroup.appendChild(descLabel);
      descGroup.appendChild(descTextarea);
      descGroup.appendChild(charCounter);

      body.appendChild(collGroup);
      body.appendChild(titleGroup);
      body.appendChild(urlGroup);
      body.appendChild(descGroup);

      // Footer
      const footer = document.createElement('div');
      footer.className = 'exl-hl-modal-footer';

      const closeModal = () => {
        document.removeEventListener('keydown', onEsc);
        overlay.remove();
      };
      const onEsc = (ev) => {
        if (ev.key === 'Escape') closeModal();
      };
      document.addEventListener('keydown', onEsc);

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'exl-hl-btn exl-hl-btn-secondary';
      cancelBtn.textContent = 'Cancel';
      cancelBtn.addEventListener('click', closeModal);

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'exl-hl-btn exl-hl-primary-btn';
      saveBtn.textContent = 'Save Bookmark';
      saveBtn.addEventListener('click', async () => {
        const collectionId = collSelect.value;
        const bmTitle = titleInput.value.trim();
        const bmUrl = urlInput.value.trim();
        const description = descTextarea.value.trim();

        if (!bmTitle) {
          alert('Please enter a title');
          return;
        }
        try {
          new URL(bmUrl);
        } catch (_) {
          alert('Please enter a valid URL');
          return;
        }

        await BookmarkManager.createBookmark(collectionId, bmTitle, bmUrl, description);
        closeModal();

        const toast = document.createElement('div');
        toast.className = 'exl-hl-toast';
        toast.textContent = '✅ Page bookmarked!';
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 3000);
      });

      footer.appendChild(cancelBtn);
      footer.appendChild(saveBtn);

      modal.appendChild(header);
      modal.appendChild(body);
      modal.appendChild(footer);
      overlay.appendChild(modal);

      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeModal();
      });

      document.body.appendChild(overlay);
      titleInput.focus();
    },

    showCloudSyncDialog() {
      console.log('[HighlighterController] Cloud sync dialog not available in this build');
      alert('Cloud sync settings are not available in this build.');
    },

    /**
     * Find and adjust fixed-positioned elements that might overlap banner
     * This handles elements with position: fixed and top: 0 (or close to 0)
     */
    adjustFixedElements() {
      const BANNER_HEIGHT_PX = 48;
      const ADJUSTMENT_ATTR = 'data-exl-hl-adjusted';
      
      try {
        // Strictly require the top banner to be actively visible
        if (!this.isBannerVisible()) {
          return;
        }

        // Find all elements that might be fixed headers
        const allElements = document.querySelectorAll('*');
        const fixedElements = [];
        
        allElements.forEach(el => {
          // Skip if already adjusted or if it's our own extension UI / Shadow DOM host
          if (el.hasAttribute(ADJUSTMENT_ATTR) || 
              el.hasAttribute('data-ui-chrome') ||
              el.hasAttribute('data-tm-prompt-host') ||
              el.id === 'exl-hl-banner' || 
              el.id === 'pena-floating-corner-host' ||
              el.id === 'pena-highlighter-overlay-host' ||
              el.id === 'pena-recording-pill' ||
              el.id === 'exl-annotation-modal' ||
              el.classList.contains('exl-hl-banner') ||
              el.classList.contains('exl-hl-note') ||
              el.closest(`[${ADJUSTMENT_ATTR}], #exl-hl-banner, #pena-floating-corner-host, #pena-highlighter-overlay-host, [data-ui-chrome="true"]`)) {
            return;
          }
          
          const style = window.getComputedStyle(el);
          const position = style.position;
          const top = parseInt(style.top, 10);
          
          // Check if element is fixed/sticky and at top of page
          if ((position === 'fixed' || position === 'sticky') && 
              (isNaN(top) || top <= 2)) {
            fixedElements.push(el);
          }
        });
        
        // Adjust fixed elements while recording their exact original inline top
        fixedElements.forEach(el => {
          const currentTop = parseInt(window.getComputedStyle(el).top, 10);
          const newTop = isNaN(currentTop) || currentTop >= BANNER_HEIGHT_PX 
            ? BANNER_HEIGHT_PX 
            : currentTop + BANNER_HEIGHT_PX;
          
          el.setAttribute('data-exl-hl-orig-top', el.style.getPropertyValue('top'));
          el.setAttribute('data-exl-hl-orig-top-prio', el.style.getPropertyPriority('top'));
          el.style.setProperty('top', `${newTop}px`, 'important');
          el.setAttribute(ADJUSTMENT_ATTR, 'true');
        });
        
        if (fixedElements.length > 0) {
          console.log(`[HighlighterController] Adjusted ${fixedElements.length} fixed elements`);
        }
      } catch (error) {
        console.error('[HighlighterController] Error adjusting fixed elements:', error);
      }
    },

    /**
     * Remove adjustments from fixed elements (restores exact saved inline top)
     */
    removeFixedElementAdjustments() {
      const ADJUSTMENT_ATTR = 'data-exl-hl-adjusted';
      
      try {
        const adjustedElements = document.querySelectorAll(`[${ADJUSTMENT_ATTR}]`);
        adjustedElements.forEach(el => {
          const orig = el.getAttribute('data-exl-hl-orig-top');
          const prio = el.getAttribute('data-exl-hl-orig-top-prio') || '';
          if (orig) {
            el.style.setProperty('top', orig, prio);
          } else {
            el.style.removeProperty('top');
          }
          el.removeAttribute('data-exl-hl-orig-top');
          el.removeAttribute('data-exl-hl-orig-top-prio');
          el.removeAttribute(ADJUSTMENT_ATTR);
        });
        
        if (adjustedElements.length > 0) {
          console.log(`[HighlighterController] Removed adjustments from ${adjustedElements.length} elements`);
        }
      } catch (error) {
        console.error('[HighlighterController] Error removing fixed element adjustments:', error);
      }
    },

    /**
     * Adjust page layout ONLY for an actively visible Top Banner.
     * Applies strictly reversible additive body padding-top (+48px) and NEVER touches
     * margin-left/right, margin-top, padding-left/right, html, or body > *:first-child.
     */
    adjustPageLayout(apply) {
      const BANNER_HEIGHT_PX = 48;
      const EARLY_STYLE_ID = 'exl-hl-early-layout';
      
      try {
        const earlyStyle = document.getElementById(EARLY_STYLE_ID);
        if (earlyStyle) earlyStyle.remove();

        if (apply) {
          if (!document.body || !this.isBannerVisible()) return;
          if (!this._appliedBodyPadding.applied) {
            const origValue = document.body.style.getPropertyValue('padding-top');
            const origPriority = document.body.style.getPropertyPriority('padding-top');
            const computedTop = parseFloat(window.getComputedStyle(document.body).paddingTop) || 0;
            this._appliedBodyPadding = { applied: true, origValue, origPriority };
            document.body.style.setProperty('padding-top', `${computedTop + BANNER_HEIGHT_PX}px`, 'important');
          }
        } else {
          if (document.body && this._appliedBodyPadding.applied) {
            if (this._appliedBodyPadding.origValue) {
              document.body.style.setProperty(
                'padding-top',
                this._appliedBodyPadding.origValue,
                this._appliedBodyPadding.origPriority || ''
              );
            } else {
              document.body.style.removeProperty('padding-top');
            }
            this._appliedBodyPadding = { applied: false, origValue: '', origPriority: '' };
          }
          this.removeFixedElementAdjustments();
          this.restoreSkipToContentLinks();
        }
      } catch (error) {
        console.error('[HighlighterController] Error adjusting page layout:', error);
      }
    },

    /**
     * Remove any layout adjustments applied by Pena (strictly non-destructive to host styles)
     */
    removeEarlyLayoutAdjustment() {
      this.adjustPageLayout(false);
    },

    /**
     * Setup MutationObserver to watch for dynamically added fixed elements
     * This ensures fixed headers added after page load are also adjusted
     */
    setupFixedElementObserver() {
      try {
        // Only observe if banner is visible
        if (!this.bannerElement || this.bannerElement.style.display === 'none') {
          return;
        }

        const pendingCandidates = new Set();
        const isIgnoredMutationNode = (node) => {
          if (!node) return true;
          const el = node.nodeType === 1 ? node : node.parentElement;
          if (!el) return true;
          if (el.id && (el.id.startsWith('pena-') || el.id.startsWith('exl-'))) return true;
          return Boolean(el.closest('[contenteditable], [role="textbox"], textarea, input, #exl-hl-banner, #pena-highlighter-overlay-host, #pena-floating-corner-host'));
        };

        // Zero synchronous querySelectorAll('*') or getComputedStyle inside MutationObserver:
        // Queue top-level candidates and inspect only header/nav/fixed/sticky selectors after settle.
        const observer = new MutationObserver((mutations) => {
          for (let i = 0; i < mutations.length; i++) {
            const mutation = mutations[i];
            if (isIgnoredMutationNode(mutation.target)) continue;
            const added = mutation.addedNodes;
            for (let j = 0; j < added.length; j++) {
              const node = added[j];
              if (node.nodeType === 1 && !isIgnoredMutationNode(node)) {
                pendingCandidates.add(node);
                if (pendingCandidates.size >= 40) break;
              }
            }
            if (pendingCandidates.size >= 40) break;
          }

          if (pendingCandidates.size === 0) return;
          clearTimeout(this._fixedElementAdjustTimeout);
          this._fixedElementAdjustTimeout = setTimeout(() => {
            const batch = Array.from(pendingCandidates);
            pendingCandidates.clear();
            let shouldAdjust = false;

            for (const el of batch) {
              if (!el.isConnected) continue;
              const style = window.getComputedStyle(el);
              if ((style.position === 'fixed' || style.position === 'sticky') &&
                  (parseInt(style.top, 10) <= 10 || isNaN(parseInt(style.top, 10)))) {
                shouldAdjust = true;
                break;
              }
              const likelyFixed = el.querySelectorAll('header, nav, [role="banner"], [class*="nav"], [class*="header"], [style*="fixed"], [style*="sticky"]');
              for (let k = 0; k < Math.min(likelyFixed.length, 25); k++) {
                const childStyle = window.getComputedStyle(likelyFixed[k]);
                if ((childStyle.position === 'fixed' || childStyle.position === 'sticky') &&
                    (parseInt(childStyle.top, 10) <= 10 || isNaN(parseInt(childStyle.top, 10)))) {
                  shouldAdjust = true;
                  break;
                }
              }
              if (shouldAdjust) break;
            }

            if (shouldAdjust) {
              this.adjustFixedElements();
              this.handleSkipToContentLinks();
            }
          }, 350);
        });

        observer.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: false
        });

        this._fixedElementObserver = observer;
      } catch (error) {
        console.error('[HighlighterController] Error setting up fixed element observer:', error);
      }
    },

    /**
     * Setup settings listener and URL change detection
     * Follows best practices: dependency checks, error handling
     */
    setupListeners() {
      try {
        // URL change detection for SPA navigation (cleanup() removes it, so it is set up on every init)
        this.setupUrlChangeDetection();

        // The listeners below stay for the life of the page; adding them twice would run every command twice
        if (this.hasListeners) return;
        this.hasListeners = true;

        // Popup preferences, applied one change at a time
        let settingsApplied = Promise.resolve();
        chrome.storage.onChanged.addListener((changes, areaName) => {
          if (areaName !== 'sync' || !changes.exlibris) return;
          settingsApplied = settingsApplied
            .then(() => this.applySavedSettings())
            .catch((error) => console.error('[HighlighterController] Error applying settings:', error));
        });

        if (!this._floatingRecStatusHandler) {
          this._floatingRecStatusHandler = () => {
            this.renderFloatingCorner();
          };
          document.addEventListener('exlRecordingStatus', this._floatingRecStatusHandler);
        }

        // Sync per-site Highlighter disable changes & Floating Corner v2 config changes
        chrome.storage.onChanged.addListener(async (changes, area) => {
          if (this.isFeatureOff) return; // init() reads the current values when it is switched on
          if (area === 'local' && changes.exl_hl_disabled_domains) {
            const domain = this.getCurrentDomainNormalized();
            const list = Array.isArray(changes.exl_hl_disabled_domains.newValue) ? changes.exl_hl_disabled_domains.newValue : [];
            const disabled = domain ? list.includes(domain) : false;
            if (disabled !== this.isHighlighterDisabledOnSite) {
              this.isHighlighterDisabledOnSite = disabled;
              if (!disabled && typeof Highlighter !== 'undefined' && Highlighter.init) {
                await Highlighter.init();
              } else if (disabled && typeof Highlighter !== 'undefined' && Highlighter.cleanup) {
                Highlighter.cleanup();
              }
              this.renderFloatingCorner();
            }
          }

          if (area === 'sync' && typeof PenaV2 !== 'undefined' && changes[PenaV2.FLOATING_CONFIG_KEY]) {
            const rawNext = changes[PenaV2.FLOATING_CONFIG_KEY].newValue || {};
            const next = {
              ...PenaV2.DEFAULT_FLOATING_CONFIG,
              ...rawNext,
              disabledDomains: Array.isArray(rawNext.disabledDomains) ? [...rawNext.disabledDomains] : [],
              siteCorners: rawNext.siteCorners && typeof rawNext.siteCorners === 'object' ? { ...rawNext.siteCorners } : {}
            };
            this.floatingCornerConfig = next;
            const hostKey = this.getCurrentDomainNormalized() || 'local-file';
            const disabledHere = typeof PenaV2.isFloatingDisabledForHost === 'function'
              ? PenaV2.isFloatingDisabledForHost(next, hostKey)
              : !next.enabled;
            if (disabledHere) {
              this.hideFloatingButton();
            } else if (this.bannerMode !== 'sticky') {
              await this.showFloatingButton();
              this.floatingCornerIsOpen = false;
              this.renderFloatingCorner();
            }
          }
        });

        // Listen for messages from popup/background for banner reactivation
        const ensureLayerActive = async (targetLayerId) => {
          if (!targetLayerId || typeof LayerManager === 'undefined') return;
          if (LayerManager.getActiveLayerId?.() === targetLayerId) return;
          if (!LayerManager.getLayer?.(targetLayerId)) return;
          await LayerManager.setActiveLayer(targetLayerId);
          const tasks = [];
          if (typeof Highlighter !== 'undefined' && Highlighter.switchLayer) tasks.push(Highlighter.switchLayer());
          if (typeof StickyNotes !== 'undefined' && StickyNotes.switchLayer) tasks.push(StickyNotes.switchLayer());
          await Promise.all(tasks);
          this._updateBannerLayerButton?.();
        };

        chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
          try {
            if (this.isFeatureOff && ['createStickyFromHighlightNote', 'penaWorkspaceImported', 'toggleBanner'].includes(request.action)) {
              sendResponse({ success: false, error: 'Web Highlighter is turned off' });
              return true;
            }
            if (request.action === 'showStickyNote') {
              if (typeof StickyNotes !== 'undefined' && typeof StickyNotes.showNote === 'function') {
                ensureLayerActive(request.layerId)
                  .then(() => StickyNotes.showNote(request.noteId))
                  .then((shown) => sendResponse({ success: Boolean(shown) }))
                  .catch(() => sendResponse({ success: false }));
              } else {
                sendResponse({ success: false, error: 'StickyNotes unavailable' });
              }
              return true;
            }
            if (request.action === 'scrollToStickyNote') {
              if (typeof StickyNotes !== 'undefined' && typeof StickyNotes.scrollToNote === 'function') {
                ensureLayerActive(request.layerId)
                  .then(() => StickyNotes.scrollToNote(request.noteId))
                  .then((scrolled) => sendResponse({ success: Boolean(scrolled) }))
                  .catch(() => sendResponse({ success: false }));
              } else {
                sendResponse({ success: false, error: 'StickyNotes unavailable' });
              }
              return true;
            }
            if (request.action === 'switchLayer') {
              ensureLayerActive(request.layerId)
                .then(() => sendResponse({ success: true }))
                .catch(() => sendResponse({ success: false }));
              return true;
            }
            if (request.action === 'removeStickyNoteFromPage') {
              const activeId = typeof LayerManager !== 'undefined' ? LayerManager.getActiveLayerId?.() : '';
              const matchesLayer = !request.layerId || !activeId || request.layerId === activeId;
              if (matchesLayer && typeof StickyNotes !== 'undefined' && typeof StickyNotes.removeNoteLocally === 'function' && request.noteId) {
                StickyNotes.removeNoteLocally(request.noteId);
                sendResponse({ success: true });
              } else {
                sendResponse({ success: !matchesLayer });
              }
              return true;
            }
            if (request.action === 'startScreenshotCapture') {
              if (typeof ScreenshotManager !== 'undefined') {
                if (request.mode === 'visible' && typeof ScreenshotManager.captureVisible === 'function') {
                  ScreenshotManager.captureVisible();
                } else if (request.mode === 'scrollable' && typeof ScreenshotManager.captureScrollableArea === 'function') {
                  ScreenshotManager.captureScrollableArea();
                } else if (request.mode === 'force_full' && typeof ScreenshotManager.captureForceFullPage === 'function') {
                  ScreenshotManager.captureForceFullPage();
                } else if (request.mode === 'full' && typeof ScreenshotManager.captureFullPage === 'function') {
                  ScreenshotManager.captureFullPage();
                } else {
                  ScreenshotManager.startCapture();
                }
                sendResponse({ success: true });
              } else {
                sendResponse({ success: false, error: 'ScreenshotManager unavailable' });
              }
              return true;
            }
            if (request.action === 'editSavedScreenshot') {
              if (typeof ScreenshotManager !== 'undefined' && typeof ScreenshotManager.openSavedScreenshotForEdit === 'function') {
                const ok = ScreenshotManager.openSavedScreenshotForEdit(request.item);
                sendResponse({ success: Boolean(ok) });
              } else if (request.item?.key) {
                chrome.runtime.sendMessage({
                  type: 'OPEN_SCREENSHOT_STUDIO',
                  editKey: request.item.key
                }).catch(() => {});
                sendResponse({ success: true });
              } else {
                sendResponse({ success: false, error: 'ScreenshotManager unavailable' });
              }
              return true;
            }
            if (request.action === 'toggleRecording') {
              if (typeof RecordingManager !== 'undefined' && typeof RecordingManager.toggleRecording === 'function') {
                RecordingManager.toggleRecording();
                sendResponse({ success: true });
              } else {
                sendResponse({ success: false, error: 'RecordingManager unavailable' });
              }
              return true;
            }
            if (request.action === 'updateHighlightNoteOnPage') {
              const activeId = typeof LayerManager !== 'undefined' ? LayerManager.getActiveLayerId?.() : '';
              const matchesLayer = !request.layerId || !activeId || request.layerId === activeId;
              if (matchesLayer && typeof Highlighter !== 'undefined' && typeof Highlighter.updateHighlightNote === 'function' && request.highlightId) {
                Highlighter.updateHighlightNote(request.highlightId, request.note || '');
                sendResponse({ success: true });
              } else {
                sendResponse({ success: !matchesLayer });
              }
              return true;
            }
            if (request.action === 'updateHighlightTagsOnPage') {
              const activeId = typeof LayerManager !== 'undefined' ? LayerManager.getActiveLayerId?.() : '';
              const matchesLayer = !request.layerId || !activeId || request.layerId === activeId;
              if (matchesLayer && typeof Highlighter !== 'undefined' && typeof Highlighter.updateHighlightTags === 'function' && request.highlightId) {
                Highlighter.updateHighlightTags(request.highlightId, request.tags || []);
                sendResponse({ success: true });
              } else {
                sendResponse({ success: !matchesLayer });
              }
              return true;
            }
            if (request.action === 'extractLiveArticle') {
              (async () => {
                try {
                  if (typeof PenaV2 === 'undefined' || !PenaV2.ArticleExtractor) {
                    sendResponse({ success: false, error: 'ArticleExtractor unavailable' });
                    return;
                  }
                  const archiveSettings = PenaV2.getArchiveSettings ? await PenaV2.getArchiveSettings() : { excludedDomains: [] };
                  const guard = PenaV2.SensitivePageGuard
                    ? PenaV2.SensitivePageGuard.evaluatePage(window.location.href, document, archiveSettings.excludedDomains || [])
                    : { sensitive: false };
                  const snapshot = await PenaV2.ArticleExtractor.extractPage(document, window.location.href);
                  sendResponse({ success: true, snapshot, guard });
                } catch (err) {
                  sendResponse({ success: false, error: err?.message || 'Extract failed' });
                }
              })();
              return true;
            }
            if (request.action === 'createStickyFromHighlightNote') {
              if (typeof StickyNotes !== 'undefined' && typeof StickyNotes.createNoteFromHighlight === 'function' && request.highlight) {
                ensureLayerActive(request.layerId)
                  .then(() => StickyNotes.createNoteFromHighlight(request.highlight))
                  .then(() => sendResponse({ success: true }))
                  .catch(() => sendResponse({ success: false }));
              } else {
                sendResponse({ success: false });
              }
              return true;
            }
            if (request.action === 'penaWorkspaceImported') {
              (async () => {
                if (typeof LayerManager !== 'undefined' && LayerManager.reloadForNewUrl) {
                  await LayerManager.reloadForNewUrl();
                  this._updateBannerLayerButton?.();
                }
                if (typeof Highlighter !== 'undefined' && Highlighter.reloadForNewUrl) {
                  await Highlighter.reloadForNewUrl();
                }
                if (typeof StickyNotes !== 'undefined' && StickyNotes.reloadForNewUrl) {
                  await StickyNotes.reloadForNewUrl();
                }
                if (typeof BookmarkManager !== 'undefined' && BookmarkManager.reload) {
                  await BookmarkManager.reload();
                }
              })()
                .then(() => sendResponse({ success: true }))
                .catch(() => sendResponse({ success: false }));
              return true;
            }
            if (request.action === 'urlChanged') {
              const nextUrl = request.url || window.location.href;
              if (nextUrl && nextUrl !== this.currentUrl) {
                this.handleUrlChange(nextUrl);
              }
              sendResponse({ success: true });
              return true;
            }
            if (request.action === 'getPerformanceTelemetry') {
              sendResponse({
                success: true,
                currentUrl: this.currentUrl,
                hasUrlCheckInterval: Boolean(this.urlCheckInterval),
                highlighter: typeof Highlighter !== 'undefined' && Highlighter.getPerfStats ? Highlighter.getPerfStats() : null,
                stickyNotes: typeof StickyNotes !== 'undefined' && StickyNotes.getPerfStats ? StickyNotes.getPerfStats() : null,
                layerPersisted: typeof LayerManager !== 'undefined' && LayerManager.isPersisted ? LayerManager.isPersisted() : null,
                themeBaseStyleMounted: Boolean(document.getElementById('tm-base-engine-css')),
                themeTier: window.PageThemeEngine?.instance?.activeTier || 'none'
              });
              return true;
            }
            if (request.action === 'clearPageHighlights') {
              if (typeof Highlighter !== 'undefined' && typeof Highlighter.clearCurrentPageHighlights === 'function') {
                Highlighter.clearCurrentPageHighlights().then(() => sendResponse({ success: true })).catch(() => sendResponse({ success: false }));
              } else {
                sendResponse({ success: false });
              }
              return true;
            }
            if (request.action === 'testSyncFullscreenVideoFilter') {
              const te = window.PageThemeEngine?.instance;
              if (te && typeof te._syncFullscreenVideoFilter === 'function') {
                const targetEl = request.selector ? document.querySelector(request.selector) : null;
                te._syncFullscreenVideoFilter(request.mode || 'dark', targetEl);
                sendResponse({
                  success: true,
                  filter: document.documentElement.getAttribute('data-tm-filter'),
                  suspended: document.documentElement.getAttribute('data-tm-filter-suspended')
                });
              } else {
                sendResponse({ success: false });
              }
              return true;
            }
            if (request.action === 'toggleBanner') {
              const url = request.url || window.location.href;
              const show = request.show !== false; // Default to true
              
              if (show) {
                this.reactivateBannerForCurrentUrl().then(() => {
                  sendResponse({ success: true });
                });
              } else {
                this.handleBannerClose().then(() => {
                  sendResponse({ success: true });
                });
              }
              
              return true; // Keep channel open for async response
            }
          } catch (error) {
            console.error('[HighlighterController] Error handling message:', error);
            sendResponse({ success: false, error: error.message });
            return false;
          }
        });
      } catch (error) {
        // Error handling (best practice: log with context)
        console.error('[HighlighterController] Error setting up listeners:', error);
      }
    },

    /**
     * Setup event-driven URL change detection for SPA navigation (zero setInterval polling).
     * Relies on background.js chrome.tabs.onUpdated (changeInfo.url) relay + native popstate/hashchange.
     */
    setupUrlChangeDetection() {
      if (typeof NavigationObserver !== 'undefined' && NavigationObserver.registerCallback) {
        NavigationObserver.registerCallback(() => {
          this.handleUrlChange(window.location.href);
        });
        return;
      }

      const checkUrl = () => {
        const newUrl = window.location.href;
        if (newUrl && newUrl !== this.currentUrl) {
          this.handleUrlChange(newUrl);
        }
      };

      if (!this._popstateHandler) {
        this._popstateHandler = () => {
          setTimeout(checkUrl, 50);
        };
        window.addEventListener('popstate', this._popstateHandler);
      }

      if (!this._hashchangeHandler) {
        this._hashchangeHandler = () => {
          checkUrl();
        };
        window.addEventListener('hashchange', this._hashchangeHandler);
      }
    },

    /**
     * Handle URL change - reload highlights and notes for new URL
     * Also checks if banner should be shown/hidden based on dismissal status
     * @param {string} newUrl - The new URL
     */
    async handleUrlChange(newUrl) {
      if (!this.isInitialized) {
        return;
      }

      console.log('[HighlighterController] URL changed from', this.currentUrl, 'to', newUrl);
      this.currentUrl = newUrl;

      try {
        // Check if banner should be shown for new URL using new decision logic
        const bannerResult = await this.shouldShowBannerForSite(newUrl);
        
        if (bannerResult.show) {
          // Show banner if it should be shown
          if (this.bannerElement) {
            this.bannerElement.style.display = 'block';
            this.bannerElement.style.transform = 'translateY(0)';
            this.bannerElement.style.opacity = '1';
            // Remove hidden marker from body
            if (document.body) {
              document.body.removeAttribute('data-exl-hl-banner-hidden');
            }
            this.adjustPageLayout(true);
            // Hide floating button when banner is shown
            this.hideFloatingButton();
            // Re-adjust fixed elements after a delay for new page content
            setTimeout(() => {
              this.adjustFixedElements();
              // Re-check skip links for new page
              this.handleSkipToContentLinks();
            }, 300);
          } else {
            // Create banner if it doesn't exist
            this.createBanner();
          }
          this.hideFloatingButton();
        } else {
          // Hide banner if it shouldn't be shown (strictly reversible, zero host style clobbering)
          if (this.bannerElement) {
            this.bannerElement.style.display = 'none';
            if (document.body) {
              document.body.removeAttribute('data-exl-hl-banner-hidden');
            }
            this.adjustPageLayout(false);
          }
          
          // Show floating button - ensure it appears
          await this.checkAndShowFloatingButton();
        }

        // Reload layers first for new URL (SPA route change)
        if (typeof LayerManager !== 'undefined' && LayerManager.reloadForNewUrl) {
          await LayerManager.reloadForNewUrl();
          this._updateBannerLayerButton?.();
        }

        // Reload highlights for new URL
        if (typeof Highlighter !== 'undefined' && Highlighter.reloadForNewUrl) {
          await Highlighter.reloadForNewUrl();
        }

        // Reload notes for new URL
        if (typeof StickyNotes !== 'undefined' && StickyNotes.reloadForNewUrl) {
          await StickyNotes.reloadForNewUrl();
        }
      } catch (error) {
        console.error('[HighlighterController] Error reloading data for new URL:', error);
      }
    },

    /**
     * Cleanup
     * Follows best practices: idempotency check, proper cleanup order
     */
    cleanup() {
      // Idempotency check (best practice)
      if (!this.isInitialized) return;

      try {
        // Ensure radial UI is fully removed
        this.hideRadialMenu();
        const strayRadialOverlay = document.querySelector('.exl-hl-radial-overlay');
        if (strayRadialOverlay) {
          strayRadialOverlay.remove();
        }

        // Remove event-driven URL listeners
        if (this._popstateHandler) {
          window.removeEventListener('popstate', this._popstateHandler);
          this._popstateHandler = null;
        }
        if (this._hashchangeHandler) {
          window.removeEventListener('hashchange', this._hashchangeHandler);
          this._hashchangeHandler = null;
        }

        // Clear undo notification timer
        if (this.undoNotificationTimer) {
          clearTimeout(this.undoNotificationTimer);
          this.undoNotificationTimer = null;
        }

        // Clear fixed element adjustment timeout
        if (this._fixedElementAdjustTimeout) {
          clearTimeout(this._fixedElementAdjustTimeout);
          this._fixedElementAdjustTimeout = null;
        }

        // Disconnect MutationObserver if present
        if (this._fixedElementObserver) {
          this._fixedElementObserver.disconnect();
          this._fixedElementObserver = null;
        }

        // Remove undo notification if present
        const undoNotification = document.querySelector('.exl-hl-undo-notification');
        if (undoNotification) {
          undoNotification.remove();
        }

        // Remove banner from DOM (check existence first - best practice)
        if (this.bannerElement) {
          this.bannerElement.remove();
          this.bannerElement = null;
        }

        // Remove radial style tag if injected
        const radialStyle = document.getElementById('exl-hl-radial-styles');
        if (radialStyle) {
          radialStyle.remove();
        }

        if (this.recordingStatusHandler) {
          document.removeEventListener('exlRecordingStatus', this.recordingStatusHandler);
          this.recordingStatusHandler = null;
        }

        if (this._proximityHandler) {
          window.removeEventListener('mousemove', this._proximityHandler);
          this._proximityHandler = null;
        }

        // Remove floating button / Floating Corner v2 if present
        this.hideFloatingButton();
        if (this.floatingCornerPointerDownHandler) {
          document.removeEventListener('pointerdown', this.floatingCornerPointerDownHandler, true);
          this.floatingCornerPointerDownHandler = null;
        }
        if (this.floatingCornerKeydownHandler) {
          document.removeEventListener('keydown', this.floatingCornerKeydownHandler);
          this.floatingCornerKeydownHandler = null;
        }
        if (this.floatingCornerFullscreenHandler) {
          document.removeEventListener('fullscreenchange', this.floatingCornerFullscreenHandler);
          this.floatingCornerFullscreenHandler = null;
        }
        if (this.floatingCornerScrollHandler) {
          window.removeEventListener('scroll', this.floatingCornerScrollHandler);
          this.floatingCornerScrollHandler = null;
        }

        if (this._resizeHandler) {
          window.removeEventListener('resize', this._resizeHandler);
          this._resizeHandler = null;
        }

        // Remove layout adjustment
        this.adjustPageLayout(false);
        this.removeEarlyLayoutAdjustment();

        // Cleanup modules (best practice: cleanup in reverse order of init)
        if (typeof Highlighter !== 'undefined') {
          Highlighter.cleanup();
        }
        if (typeof StickyNotes !== 'undefined') {
          StickyNotes.cleanup();
        }
        if (typeof BookmarkManager !== 'undefined') {
          BookmarkManager.cleanup();
        }

        this.currentUrl = null;
        this.closeButtonElement = null;
        this.isInitialized = false;
        console.log('[HighlighterController] Cleaned up');
        
      } catch (error) {
        // Error handling (best practice: log with context)
        console.error('[HighlighterController] Error during cleanup:', error);
        // Still mark as not initialized to allow retry
        this.isInitialized = false;
      }
    }
  };

  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      HighlighterController.init();
    });
  } else {
    HighlighterController.init();
  }

  // Make available globally for debugging
  window.HighlighterController = HighlighterController;

})();
