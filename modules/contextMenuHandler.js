/**
 * Context Menu Handler Module
 * Safely applies Unicode text formatting & symbols in textareas, inputs,
 * and rich contenteditable editors (LinkedIn/Quill, Lexical, ProseMirror, Gmail).
 */

const ContextMenuHandler = (function () {
  'use strict';

  const MENU_IDS = {
    PARENT: 'exlibris-text-format',

    STYLE_PARENT: 'exlibris-style',
    STYLE_BOLD: 'exlibris-style-bold',
    STYLE_ITALIC: 'exlibris-style-italic',
    STYLE_BOLD_ITALIC: 'exlibris-style-bolditalic',
    STYLE_BOLD_SERIF: 'exlibris-style-boldserif',
    STYLE_CODE: 'exlibris-style-code',
    STYLE_NORMAL: 'exlibris-style-normal',

    CASE_PARENT: 'exlibris-case',
    CASE_TOGGLE: 'exlibris-case-toggle',
    CASE_UPPER: 'exlibris-case-upper',
    CASE_LOWER: 'exlibris-case-lower',
    CASE_CAPITAL: 'exlibris-case-capital',
    CASE_SENTENCE: 'exlibris-case-sentence',

    SYMBOLS_PARENT: 'exlibris-symbols'
  };

  const TEXT_INPUT_TYPES = new Set(['', 'text', 'search', 'url', 'email', 'tel']);
  const CONTEXT_SNAPSHOT_TTL_MS = 15000;

  let isInitialized = false;
  let activeEditable = null;
  let focusOutTimer = null;
  let contextSnapshot = null;

  function isInputLike(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
    if (el.tagName === 'TEXTAREA') return !el.disabled && !el.readOnly;
    if (el.tagName === 'INPUT') {
      const type = String(el.type || 'text').toLowerCase();
      return TEXT_INPUT_TYPES.has(type) && !el.disabled && !el.readOnly;
    }
    return false;
  }

  function isContentEditableRoot(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
    if (!el.isContentEditable) return false;
    const ce = el.getAttribute && el.getAttribute('contenteditable');
    return ce === '' || ce === 'true' || ce === 'plaintext-only' || el.isContentEditable;
  }

  /**
   * Resolves the owning editable field (<textarea>, <input>, or outermost [contenteditable] root),
   * traversing Shadow DOM hosts if needed.
   */
  function resolveEditableRoot(node) {
    let cur = node && node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    while (cur) {
      if (isInputLike(cur)) return cur;
      if (isContentEditableRoot(cur)) {
        // Walk up to the outermost contiguous contenteditable root (e.g. .ql-editor / [role="textbox"])
        let root = cur;
        let parent = root.parentElement;
        while (parent && parent.isContentEditable) {
          root = parent;
          parent = root.parentElement;
        }
        return root;
      }
      if (cur.parentElement) {
        cur = cur.parentElement;
      } else {
        const rootNode = cur.getRootNode && cur.getRootNode();
        cur = rootNode && rootNode.host ? rootNode.host : null;
      }
    }
    return null;
  }

  function getSelectionInDocument(editableRoot) {
    const rootNode = editableRoot && editableRoot.getRootNode ? editableRoot.getRootNode() : document;
    if (rootNode && typeof rootNode.getSelection === 'function') {
      return rootNode.getSelection();
    }
    return window.getSelection();
  }

  function clearFocusOutTimer() {
    if (focusOutTimer) {
      clearTimeout(focusOutTimer);
      focusOutTimer = null;
    }
  }

  function captureEditableSnapshot(targetNode) {
    const editable = resolveEditableRoot(targetNode || document.activeElement);
    if (!editable) return;

    activeEditable = editable;

    if (isInputLike(editable)) {
      const start = typeof editable.selectionStart === 'number' ? editable.selectionStart : 0;
      const end = typeof editable.selectionEnd === 'number' ? editable.selectionEnd : start;
      const text = editable.value.substring(start, end);
      contextSnapshot = {
        type: editable.tagName === 'TEXTAREA' ? 'textarea' : 'input',
        element: editable,
        start,
        end,
        text,
        range: null,
        capturedAt: Date.now()
      };
      return;
    }

    if (editable.isContentEditable) {
      const sel = getSelectionInDocument(editable);
      let range = null;
      let text = '';
      if (sel && sel.rangeCount > 0) {
        const candidate = sel.getRangeAt(0);
        if (editable.contains(candidate.commonAncestorContainer)) {
          range = candidate.cloneRange();
          text = sel.toString();
        }
      }
      contextSnapshot = {
        type: 'contenteditable',
        element: editable,
        start: 0,
        end: 0,
        text,
        range,
        capturedAt: Date.now()
      };
    }
  }

  function getLiveSelectionContext(fallbackSelectionText) {
    const currentFocus = resolveEditableRoot(document.activeElement) || activeEditable;

    // 1. Live selection on current active/tracked editable element
    if (currentFocus && currentFocus.isConnected) {
      if (isInputLike(currentFocus)) {
        const start = typeof currentFocus.selectionStart === 'number' ? currentFocus.selectionStart : 0;
        const end = typeof currentFocus.selectionEnd === 'number' ? currentFocus.selectionEnd : start;
        const text = currentFocus.value.substring(start, end);
        if (text) {
          return {
            type: currentFocus.tagName === 'TEXTAREA' ? 'textarea' : 'input',
            element: currentFocus,
            start,
            end,
            text,
            range: null
          };
        }
      } else if (currentFocus.isContentEditable) {
        const sel = getSelectionInDocument(currentFocus);
        if (sel && sel.rangeCount > 0) {
          const range = sel.getRangeAt(0);
          const text = sel.toString();
          if (text && currentFocus.contains(range.commonAncestorContainer)) {
            return {
              type: 'contenteditable',
              element: currentFocus,
              range: range.cloneRange(),
              text
            };
          }
        }
      }
    }

    // 2. Fallback to snapshot captured right on contextmenu (survives menu blur/focusout)
    if (contextSnapshot && Date.now() - contextSnapshot.capturedAt <= CONTEXT_SNAPSHOT_TTL_MS) {
      const snap = contextSnapshot;
      if (snap.element && snap.element.isConnected) {
        if (snap.type === 'contenteditable') {
          if (snap.range && snap.range.startContainer.isConnected && snap.element.contains(snap.range.commonAncestorContainer)) {
            const snapText = snap.text || snap.range.toString();
            if (snapText) {
              return {
                type: 'contenteditable',
                element: snap.element,
                range: snap.range.cloneRange(),
                text: snapText
              };
            }
          }
        } else if (isInputLike(snap.element)) {
          const liveSlice = snap.element.value.substring(snap.start, snap.end);
          const expected = snap.text || fallbackSelectionText || '';
          if (liveSlice && (!expected || liveSlice === expected)) {
            return {
              type: snap.type,
              element: snap.element,
              start: snap.start,
              end: snap.end,
              text: liveSlice,
              range: null
            };
          }
        }
      }
    }

    return null;
  }

  function getCaretContext() {
    const el = resolveEditableRoot(document.activeElement) || activeEditable || contextSnapshot?.element;
    if (!el || !el.isConnected) return null;

    if (isInputLike(el)) {
      const start = typeof el.selectionStart === 'number'
        ? el.selectionStart
        : (contextSnapshot?.element === el ? contextSnapshot.start : 0);
      const end = typeof el.selectionEnd === 'number'
        ? el.selectionEnd
        : (contextSnapshot?.element === el ? contextSnapshot.end : start);
      return {
        type: el.tagName === 'TEXTAREA' ? 'textarea' : 'input',
        element: el,
        start,
        end,
        text: el.value.substring(start, end),
        range: null
      };
    }

    if (el.isContentEditable) {
      const sel = getSelectionInDocument(el);
      let range = null;
      if (sel && sel.rangeCount > 0 && el.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        range = sel.getRangeAt(0).cloneRange();
      } else if (
        contextSnapshot?.element === el &&
        contextSnapshot.range &&
        contextSnapshot.range.startContainer.isConnected &&
        el.contains(contextSnapshot.range.commonAncestorContainer)
      ) {
        range = contextSnapshot.range.cloneRange();
      } else {
        range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
      }
      return {
        type: 'contenteditable',
        element: el,
        range,
        text: range.toString()
      };
    }
    return null;
  }

  function setNativeValueAndSelect(el, nextValue, selStart, selEnd, insertedText) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && typeof desc.set === 'function') {
      desc.set.call(el, nextValue);
    } else {
      el.value = nextValue;
    }
    try {
      el.setSelectionRange(selStart, selEnd);
    } catch (_) {}
    el.dispatchEvent(new InputEvent('input', {
      bubbles: true,
      cancelable: false,
      inputType: 'insertText',
      data: insertedText
    }));
  }

  function replaceInInput(context, text, keepSelected = true) {
    const el = context.element;
    const before = el.value.substring(0, context.start);
    const after = el.value.substring(context.end);
    const expectedValue = before + text + after;
    const newEnd = context.start + text.length;

    try {
      el.focus({ preventScroll: true });
    } catch (_) {
      el.focus();
    }
    try {
      el.setSelectionRange(context.start, context.end);
    } catch (_) {}

    let execApplied = false;
    try {
      if (typeof document.execCommand === 'function') {
        execApplied = Boolean(document.execCommand('insertText', false, text));
      }
    } catch (_) {
      execApplied = false;
    }

    if (!execApplied || el.value !== expectedValue) {
      setNativeValueAndSelect(el, expectedValue, keepSelected ? context.start : newEnd, newEnd, text);
    } else if (keepSelected) {
      try {
        el.setSelectionRange(context.start, newEnd);
      } catch (_) {}
    }
    return true;
  }

  function replaceInContentEditable(context, text, keepSelected = true) {
    const el = context.element;
    const range = context.range;
    if (!el || !el.isConnected || !range) return false;

    try {
      el.focus({ preventScroll: true });
    } catch (_) {
      el.focus();
    }

    const sel = getSelectionInDocument(el);
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(range.cloneRange());
    }

    const beforeTextContent = el.textContent;
    const noopSameText = text === context.text;

    // Tier 1: Native browser edit pipeline (Quill/LinkedIn, ProseMirror, Gmail, Draft.js)
    // Automatically preserves Parchment/framework state, Undo stack, and triggers beforeinput + input.
    let updatedByExec = false;
    try {
      if (typeof document.execCommand === 'function') {
        const ok = document.execCommand('insertText', false, text);
        if (ok && (noopSameText || el.textContent !== beforeTextContent)) {
          updatedByExec = true;
        }
      }
    } catch (_) {
      updatedByExec = false;
    }

    if (updatedByExec) {
      if (!keepSelected && sel && sel.rangeCount > 0) {
        const afterRange = sel.getRangeAt(0).cloneRange();
        afterRange.collapse(false);
        sel.removeAllRanges();
        sel.addRange(afterRange);
      }
      return true;
    }

    // Tier 2: Synthetic ClipboardEvent('paste') fallback for editors that intercept paste (Lexical/Slate)
    if (sel && typeof ClipboardEvent === 'function' && typeof DataTransfer === 'function') {
      try {
        sel.removeAllRanges();
        sel.addRange(range.cloneRange());
        const dt = new DataTransfer();
        dt.setData('text/plain', text);
        const pasteEvt = new ClipboardEvent('paste', {
          bubbles: true,
          cancelable: true,
          clipboardData: dt
        });
        el.dispatchEvent(pasteEvt);
        if (noopSameText || el.textContent !== beforeTextContent) {
          return true;
        }
      } catch (_) {
        // Continue to Tier 3
      }
    }

    // Tier 3: Last-resort Range replacement + InputEvent
    try {
      const workRange = range.cloneRange();
      workRange.deleteContents();
      const textNode = document.createTextNode(text);
      workRange.insertNode(textNode);
      if (keepSelected) {
        workRange.setStartBefore(textNode);
        workRange.setEndAfter(textNode);
      } else {
        workRange.setStartAfter(textNode);
        workRange.collapse(true);
      }
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(workRange);
      }
      el.dispatchEvent(new InputEvent('input', {
        bubbles: true,
        cancelable: false,
        inputType: 'insertText',
        data: text
      }));
      return true;
    } catch (err) {
      console.warn('[ContextMenuHandler] ContentEditable fallback failed:', err?.message);
      return false;
    }
  }

  function replaceSelection(formattedText, fallbackSelectionText) {
    const context = getLiveSelectionContext(fallbackSelectionText);
    if (!context) {
      console.warn('[ContextMenuHandler] No selection context available');
      return false;
    }

    activeEditable = context.element;
    let ok = false;
    if (context.type === 'contenteditable') {
      ok = replaceInContentEditable(context, formattedText, true);
    } else {
      ok = replaceInInput(context, formattedText, true);
    }

    // Snapshot was consumed; clear to avoid stale re-application
    contextSnapshot = null;
    return ok;
  }

  function insertSymbolAtCursor(symbol) {
    const context = getCaretContext();
    if (!context) {
      console.warn('[ContextMenuHandler] No active editable field for symbol insertion');
      return false;
    }
    const ok = context.type === 'contenteditable'
      ? replaceInContentEditable(context, symbol, false)
      : replaceInInput(context, symbol, false);
    if (ok) showToast(`Inserted ${symbol}`);
    contextSnapshot = null;
    return ok;
  }

  function showToast(message) {
    try {
      const existing = document.getElementById('pena-formatter-toast');
      if (existing) existing.remove();
      const toast = document.createElement('div');
      toast.id = 'pena-formatter-toast';
      toast.textContent = message;
      toast.style.cssText = 'position:fixed;bottom:20px;right:20px;background:#0f172a;color:#f8fafc;padding:8px 14px;border-radius:6px;font-size:12.5px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,0.3);z-index:2147483647;pointer-events:none;';
      document.body.appendChild(toast);
      setTimeout(() => toast.remove(), 1800);
    } catch { /* ignore */ }
  }

  function transformTextForMenuItem(selectedText, menuItemId) {
    if (menuItemId === MENU_IDS.STYLE_BOLD) return TextFormatter.convertStyle(selectedText, 'bold');
    if (menuItemId === MENU_IDS.STYLE_ITALIC) return TextFormatter.convertStyle(selectedText, 'italic');
    if (menuItemId === MENU_IDS.STYLE_BOLD_ITALIC) return TextFormatter.convertStyle(selectedText, 'boldItalic');
    if (menuItemId === MENU_IDS.STYLE_BOLD_SERIF) return TextFormatter.convertStyle(selectedText, 'boldSerif');
    if (menuItemId === MENU_IDS.STYLE_CODE) return TextFormatter.convertStyle(selectedText, 'code');
    if (menuItemId === MENU_IDS.STYLE_NORMAL) return TextFormatter.convertStyle(selectedText, 'normal');

    if (menuItemId === MENU_IDS.CASE_TOGGLE) return TextFormatter.toggleCase(selectedText);
    if (menuItemId === MENU_IDS.CASE_UPPER) return TextFormatter.convertCase(selectedText, 'upper');
    if (menuItemId === MENU_IDS.CASE_LOWER) return TextFormatter.toLowerCase(selectedText);
    if (menuItemId === MENU_IDS.CASE_CAPITAL) return TextFormatter.toCapitalCase(selectedText);
    if (menuItemId === MENU_IDS.CASE_SENTENCE) return TextFormatter.toSentenceCase(selectedText);

    return selectedText;
  }

  function handleContextMenuClick(info) {
    if (!info || !info.menuItemId) return;

    if (info.menuItemId.startsWith('exlibris-symbol-')) {
      const symbol = info.menuItemId.replace('exlibris-symbol-', '');
      const context = getLiveSelectionContext(info.selectionText);
      if (context && context.text) {
        if (replaceSelection(`${context.text} ${symbol}`, info.selectionText)) {
          showToast(`Inserted ${symbol}`);
        }
      } else {
        insertSymbolAtCursor(symbol);
      }
      return;
    }

    const context = getLiveSelectionContext(info.selectionText);
    if (!context || !context.text) {
      console.warn('[ContextMenuHandler] No selection available for formatting');
      return;
    }

    const formattedText = transformTextForMenuItem(context.text, info.menuItemId);
    if (formattedText !== context.text) {
      if (replaceSelection(formattedText, info.selectionText)) {
        showToast('Formatted selection');
      }
    }
  }

  function attachListeners() {
    document.addEventListener('focusin', (e) => {
      const root = resolveEditableRoot(e.target);
      if (root) {
        clearFocusOutTimer();
        activeEditable = root;
      }
    }, true);

    document.addEventListener('focusout', () => {
      clearFocusOutTimer();
      focusOutTimer = setTimeout(() => {
        const focused = resolveEditableRoot(document.activeElement);
        if (!focused) {
          activeEditable = null;
        }
        focusOutTimer = null;
      }, 4000);
    }, true);

    document.addEventListener('mousedown', (e) => {
      const root = resolveEditableRoot(e.target);
      if (root) {
        clearFocusOutTimer();
        activeEditable = root;
      }
    }, true);

    document.addEventListener('contextmenu', (e) => {
      const pathTarget = typeof e.composedPath === 'function' ? (e.composedPath()[0] || e.target) : e.target;
      if (resolveEditableRoot(pathTarget)) {
        clearFocusOutTimer();
        captureEditableSnapshot(pathTarget);
      }
    }, true);
  }

  return {
    init() {
      if (isInitialized) return;
      attachListeners();

      chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request && request.action === 'contextMenuClick') {
          handleContextMenuClick(request.info);
          sendResponse({ success: true });
          return true;
        }
        return undefined;
      });

      isInitialized = true;
    },

    getMenuIds() {
      return MENU_IDS;
    },

    replaceActiveSelection(transformFn) {
      const context = getLiveSelectionContext('');
      if (!context || !context.text || typeof transformFn !== 'function') return false;
      const nextText = transformFn(context.text);
      if (nextText === context.text) return false;
      return replaceSelection(nextText, '');
    },

    applyFormatting(formatType) {
      return this.replaceActiveSelection((txt) => TextFormatter.convertStyle(txt, formatType));
    },

    insertSymbol(symbol) {
      return insertSymbolAtCursor(symbol);
    },

    isAvailable() {
      return isInitialized && activeEditable !== null;
    },

    cleanup() {
      if (!isInitialized) return;
      clearFocusOutTimer();
      activeEditable = null;
      contextSnapshot = null;
      isInitialized = false;
    }
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ContextMenuHandler;
}
