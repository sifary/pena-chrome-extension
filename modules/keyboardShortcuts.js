/**
 * Keyboard Shortcuts Module
 * Handles keyboard shortcuts for text formatting and UI actions
 */

const KeyboardShortcuts = (function() {
  'use strict';

  let isEnabled = false; // The user's setting
  let isPaused = false; // While a sticky note is being edited
  let hasListeners = false;
  let activeTextarea = null;
  let shortcuts = {};

  // Default shortcut mappings
  const DEFAULT_SHORTCUTS = {
    // Text formatting shortcuts
    'Ctrl+B': { action: 'bold', description: 'Bold formatting' },
    'Ctrl+I': { action: 'italic', description: 'Italic formatting' },
    'Ctrl+Shift+C': { action: 'code', description: 'Code formatting' },
    'Ctrl+Shift+B': { action: 'boldserif', description: 'Bold Serif formatting' },
    'Ctrl+Alt+I': { action: 'bolditalic', description: 'Bold Italic formatting' },
    
    // Case conversion shortcuts
    'Ctrl+Shift+U': { action: 'uppercase', description: 'Convert to UPPERCASE' },
    'Ctrl+Shift+L': { action: 'lowercase', description: 'Convert to lowercase' },
    'Ctrl+Shift+T': { action: 'togglecase', description: 'Toggle Case' },
    
    // UI shortcuts
    'Escape': { action: 'closeModal', description: 'Close preview modal' },
    'Ctrl+Shift+R': { action: 'restoreComment', description: 'Open restore menu' },
    'Ctrl+Shift+S': { action: 'screenshot', description: 'Take screenshot (non-Salesforce pages only)' },
    
    // Remove formatting
    'Ctrl+Shift+N': { action: 'normal', description: 'Remove formatting' }
  };

  return {
    /**
     * Initializes keyboard shortcuts. Safe to call again when settings change.
     * @param {Object} settings - Settings object
     */
    init(settings = {}) {
      isEnabled = settings?.exlibris?.shortcuts?.optedIn === true;
      shortcuts = { ...DEFAULT_SHORTCUTS };

      if (isEnabled && !hasListeners) {
        hasListeners = true;
        this.attachListeners();
        activeTextarea = this.resolveEditableRoot(document.activeElement);
        console.log('[KeyboardShortcuts] Initialized');
      }
    },

    isEditableField(el) {
      if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
      if (el.tagName === 'TEXTAREA') return true;
      if (el.tagName === 'INPUT') {
        const type = (el.type || 'text').toLowerCase();
        return ['text', 'search', 'url', 'email', 'tel'].includes(type);
      }
      return Boolean(el.isContentEditable);
    },

    resolveEditableRoot(node) {
      let cur = node && node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
      while (cur) {
        if (cur.tagName === 'TEXTAREA') return cur;
        if (cur.tagName === 'INPUT') {
          const type = (cur.type || 'text').toLowerCase();
          if (['text', 'search', 'url', 'email', 'tel'].includes(type)) return cur;
        }
        if (cur.isContentEditable) {
          let root = cur;
          let parent = root.parentElement;
          while (parent && parent.isContentEditable) {
            root = parent;
            parent = root.parentElement;
          }
          return root;
        }
        cur = cur.parentElement;
      }
      return null;
    },

    /**
     * Attaches keyboard event listeners
     */
    attachListeners() {
      let focusOutTimer = null;

      // Main keyboard handler
      document.addEventListener('keydown', this.handleKeyDown.bind(this), true);

      // Track active editable field for formatting shortcuts
      document.addEventListener('focusin', (e) => {
        const root = this.resolveEditableRoot(e.target);
        if (root) {
          if (focusOutTimer) {
            clearTimeout(focusOutTimer);
            focusOutTimer = null;
          }
          activeTextarea = root;
        }
      }, true);

      document.addEventListener('focusout', () => {
        if (focusOutTimer) clearTimeout(focusOutTimer);
        focusOutTimer = setTimeout(() => {
          const focused = this.resolveEditableRoot(document.activeElement);
          if (!focused) activeTextarea = null;
          focusOutTimer = null;
        }, 120);
      }, true);
    },

    /**
     * Handles keyboard events
     * @param {KeyboardEvent} event
     */
    handleKeyDown(event) {
      if (!isEnabled || isPaused) return;

      const key = this.getKeyString(event);
      const shortcut = shortcuts[key];

      if (!shortcut) return;

      // Check if shortcut should be handled
      if (this.shouldHandleShortcut(event, shortcut)) {
        event.preventDefault();
        event.stopPropagation();
        this.executeAction(shortcut.action, event);
      }
    },

    /**
     * Gets key string from event (e.g., "Ctrl+B")
     * @param {KeyboardEvent} event
     * @returns {string}
     */
    getKeyString(event) {
      const parts = [];

      if (event.ctrlKey) parts.push('Ctrl');
      if (event.altKey) parts.push('Alt');
      if (event.shiftKey) parts.push('Shift');
      if (event.metaKey) parts.push('Meta');

      // Get key name
      let key = event.key;
      
      // Normalize key names
      if (key === ' ') key = 'Space';
      if (key.length === 1) key = key.toUpperCase();

      parts.push(key);

      return parts.join('+');
    },

    /**
     * Checks if shortcut should be handled
     * @param {KeyboardEvent} event
     * @param {Object} shortcut
     * @returns {boolean}
     */
    shouldHandleShortcut(event, shortcut) {
      const action = shortcut.action;

      // Screenshot shortcut
      if (action === 'screenshot') {
        return typeof ScreenshotManager !== 'undefined';
      }

      // Text formatting shortcuts - when editable field has selection
      const isTextFormatting = ['bold', 'italic', 'code', 'boldserif', 'bolditalic', 
                                'uppercase', 'lowercase', 'togglecase', 'normal'].includes(action);
      
      if (isTextFormatting) {
        if (!activeTextarea) return false;
        if (activeTextarea.isContentEditable) {
          const sel = window.getSelection();
          return Boolean(sel && sel.toString().length > 0);
        }
        return activeTextarea.selectionStart !== activeTextarea.selectionEnd;
      }

      return false;
    },

    /**
     * Executes shortcut action
     * @param {string} action
     * @param {KeyboardEvent} event
     */
    executeAction(action, event) {
      console.log(`[KeyboardShortcuts] Executing action: ${action}`);

      switch (action) {
        // Text formatting
        case 'bold':
          this.formatSelection('bold');
          break;
        case 'italic':
          this.formatSelection('italic');
          break;
        case 'code':
          this.formatSelection('code');
          break;
        case 'boldserif':
          this.formatSelection('boldSerif');
          break;
        case 'bolditalic':
          this.formatSelection('boldItalic');
          break;
        case 'normal':
          this.formatSelection('normal');
          break;

        // Case conversion
        case 'uppercase':
          this.convertCase('upper');
          break;
        case 'lowercase':
          this.convertCase('lower');
          break;
        case 'togglecase':
          this.convertCase('toggle');
          break;

        // UI actions
        case 'closeModal':
          this.closeModal();
          break;
        case 'restoreComment':
          this.openRestoreMenu();
          break;
        case 'screenshot':
          this.takeScreenshot();
          break;

        default:
          console.warn(`[KeyboardShortcuts] Unknown action: ${action}`);
      }
    },

    applyTextTransform(transformFn) {
      if (typeof ContextMenuHandler !== 'undefined' && typeof ContextMenuHandler.replaceActiveSelection === 'function') {
        if (ContextMenuHandler.replaceActiveSelection(transformFn)) {
          return true;
        }
      }

      const target = activeTextarea || this.resolveEditableRoot(document.activeElement);
      if (!target) return false;

      if (target.isContentEditable) {
        const selection = window.getSelection();
        if (!selection || selection.rangeCount === 0) return false;
        const selectedText = selection.toString();
        if (!selectedText) return false;
        const nextText = transformFn(selectedText);
        if (nextText === selectedText) return false;

        try {
          target.focus({ preventScroll: true });
        } catch (_) {
          target.focus();
        }
        const beforeText = target.textContent;
        if (typeof document.execCommand === 'function') {
          const ok = document.execCommand('insertText', false, nextText);
          if (ok && target.textContent !== beforeText) return true;
        }

        const range = selection.getRangeAt(0);
        range.deleteContents();
        const textNode = document.createTextNode(nextText);
        range.insertNode(textNode);
        range.setStartBefore(textNode);
        range.setEndAfter(textNode);
        selection.removeAllRanges();
        selection.addRange(range);
        target.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: nextText }));
        return true;
      }

      const start = target.selectionStart;
      const end = target.selectionEnd;
      const selectedText = target.value.substring(start, end);
      if (!selectedText) return false;

      const nextText = transformFn(selectedText);
      const nextValue = target.value.substring(0, start) + nextText + target.value.substring(end);
      const proto = target.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const desc = Object.getOwnPropertyDescriptor(proto, 'value');
      if (desc && typeof desc.set === 'function') {
        desc.set.call(target, nextValue);
      } else {
        target.value = nextValue;
      }
      target.selectionStart = start;
      target.selectionEnd = start + nextText.length;
      target.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: nextText }));
      return true;
    },

    /**
     * Formats selected text in editable field
     * @param {string} style
     */
    formatSelection(style) {
      if (!activeTextarea || typeof TextFormatter === 'undefined') return;
      if (this.applyTextTransform((txt) => TextFormatter.convertStyle(txt, style))) {
        console.log(`[KeyboardShortcuts] Applied ${style} formatting`);
      }
    },

    /**
     * Converts case of selected text
     * @param {string} caseType
     */
    convertCase(caseType) {
      if (!activeTextarea || typeof TextFormatter === 'undefined') return;
      if (this.applyTextTransform((txt) => TextFormatter.convertCase(txt, caseType))) {
        console.log(`[KeyboardShortcuts] Applied ${caseType} case conversion`);
      }
    },

    /**
     * Closes preview modal (no-op if none)
     */
    closeModal() {
      // Reserved for Esc modal dismissal
    },

    /**
     * Opens restore comment menu (legacy no-op)
     */
    openRestoreMenu() {
      // Legacy Salesforce hook removed
    },

    /**
     * Takes screenshot (non-Salesforce pages only)
     */
    takeScreenshot() {
      if (typeof ScreenshotManager !== 'undefined') {
        ScreenshotManager.startCapture();
        console.log('[KeyboardShortcuts] Started screenshot capture');
      } else {
        console.warn('[KeyboardShortcuts] ScreenshotManager not available');
      }
    },

    /**
     * Resumes after pause(). Shortcuts the user has switched off stay off.
     */
    resume() {
      isPaused = false;
    },

    /**
     * Pauses shortcuts for a moment, without changing the user's setting
     */
    pause() {
      isPaused = true;
    },

    /**
     * Gets all shortcuts
     * @returns {Object}
     */
    getAll() {
      return { ...shortcuts };
    },

    /**
     * Gets shortcuts by category
     * @param {string} category - 'formatting', 'case', 'ui'
     * @returns {Object}
     */
    getByCategory(category) {
      const categories = {
        formatting: ['bold', 'italic', 'code', 'boldserif', 'bolditalic', 'normal'],
        case: ['uppercase', 'lowercase', 'togglecase'],
        ui: ['closeModal', 'restoreComment', 'screenshot']
      };

      const actions = categories[category] || [];
      const result = {};

      for (const [key, shortcut] of Object.entries(shortcuts)) {
        if (actions.includes(shortcut.action)) {
          result[key] = shortcut;
        }
      }

      return result;
    },

    /**
     * Checks if shortcuts are enabled
     * @returns {boolean}
     */
    isEnabled() {
      return isEnabled;
    },

    /**
     * Gets help text for all shortcuts
     * @returns {string}
     */
    getHelpText() {
      const lines = ['Keyboard Shortcuts:', ''];

      // Formatting
      lines.push('Text Formatting:');
      const formatting = this.getByCategory('formatting');
      for (const [key, shortcut] of Object.entries(formatting)) {
        lines.push(`  ${key} - ${shortcut.description}`);
      }
      lines.push('');

      // Case
      lines.push('Case Conversion:');
      const caseShortcuts = this.getByCategory('case');
      for (const [key, shortcut] of Object.entries(caseShortcuts)) {
        lines.push(`  ${key} - ${shortcut.description}`);
      }
      lines.push('');

      // UI
      lines.push('UI Actions:');
      const ui = this.getByCategory('ui');
      for (const [key, shortcut] of Object.entries(ui)) {
        lines.push(`  ${key} - ${shortcut.description}`);
      }

      return lines.join('\n');
    },

    /**
     * Cleanup method
     */
    cleanup() {
      // Event listeners are added with 'true' (capture), so they'll be automatically removed
      // when the page navigates away. No explicit cleanup needed.
      activeTextarea = null;
      console.log('[KeyboardShortcuts] Cleanup complete');
    }
  };
})();

// Make available globally
if (typeof window !== 'undefined') {
  window.KeyboardShortcuts = KeyboardShortcuts;
}
