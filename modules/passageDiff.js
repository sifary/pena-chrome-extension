/**
 * Pena Word-Level Passage & Article Diff Engine
 * Zero-build MV3 classic IIFE (attaches to window/self.PenaV2.PassageDiff)
 * - Pure-JS word/whitespace LCS diff with complexity guardrail for long texts.
 * - Produces { tokens: [{ type: 'equal' | 'insert' | 'delete', text }], addedWords, removedWords, changed }.
 * - Safe escaped HTML renderer (<ins class="pena-diff-ins"> / <del class="pena-diff-del">).
 */
(function (root) {
  'use strict';

  const PenaV2 = root.PenaV2 || (root.PenaV2 = {});

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function tokenizeWords(str) {
    const matches = String(str || '').match(/\S+|\s+/g);
    return matches || [];
  }

  function mergeAdjacentTokens(tokens) {
    const out = [];
    for (const tok of tokens) {
      if (!tok.text) continue;
      const prev = out[out.length - 1];
      if (prev && prev.type === tok.type) {
        prev.text += tok.text;
      } else {
        out.push({ type: tok.type, text: tok.text });
      }
    }
    return out;
  }

  function lcsDiffArrays(a, b) {
    const n = a.length;
    const m = b.length;

    // Trim shared prefix & suffix first for speed
    let prefixLen = 0;
    while (prefixLen < n && prefixLen < m && a[prefixLen] === b[prefixLen]) {
      prefixLen++;
    }
    let suffixLen = 0;
    while (
      suffixLen < (n - prefixLen) &&
      suffixLen < (m - prefixLen) &&
      a[n - 1 - suffixLen] === b[m - 1 - suffixLen]
    ) {
      suffixLen++;
    }

    const midA = a.slice(prefixLen, n - suffixLen);
    const midB = b.slice(prefixLen, m - suffixLen);
    const tokens = [];

    if (prefixLen > 0) {
      tokens.push({ type: 'equal', text: a.slice(0, prefixLen).join('') });
    }

    const r = midA.length;
    const c = midB.length;
    if (r === 0 && c > 0) {
      tokens.push({ type: 'insert', text: midB.join('') });
    } else if (c === 0 && r > 0) {
      tokens.push({ type: 'delete', text: midA.join('') });
    } else if (r * c > 160000) {
      // Bounded fallback for very large blocks so UI never freezes
      tokens.push({ type: 'delete', text: midA.join('') });
      tokens.push({ type: 'insert', text: midB.join('') });
    } else if (r > 0 && c > 0) {
      const cols = c + 1;
      const dp = new Uint16Array((r + 1) * cols);
      for (let i = r - 1; i >= 0; i--) {
        const rowOff = i * cols;
        const nextRowOff = (i + 1) * cols;
        for (let j = c - 1; j >= 0; j--) {
          if (midA[i] === midB[j]) {
            dp[rowOff + j] = dp[nextRowOff + j + 1] + 1;
          } else {
            const down = dp[nextRowOff + j];
            const right = dp[rowOff + j + 1];
            dp[rowOff + j] = down >= right ? down : right;
          }
        }
      }

      let i = 0;
      let j = 0;
      while (i < r && j < c) {
        if (midA[i] === midB[j]) {
          tokens.push({ type: 'equal', text: midA[i] });
          i++;
          j++;
        } else if (dp[(i + 1) * cols + j] >= dp[i * cols + (j + 1)]) {
          tokens.push({ type: 'delete', text: midA[i] });
          i++;
        } else {
          tokens.push({ type: 'insert', text: midB[j] });
          j++;
        }
      }
      while (i < r) {
        tokens.push({ type: 'delete', text: midA[i++] });
      }
      while (j < c) {
        tokens.push({ type: 'insert', text: midB[j++] });
      }
    }

    if (suffixLen > 0) {
      tokens.push({ type: 'equal', text: a.slice(n - suffixLen).join('') });
    }

    return mergeAdjacentTokens(tokens);
  }

  function diffWords(originalText, currentText) {
    const orig = String(originalText || '');
    const curr = String(currentText || '');
    if (orig === curr) {
      return {
        tokens: orig ? [{ type: 'equal', text: orig }] : [],
        addedWords: 0,
        removedWords: 0,
        changed: false
      };
    }

    const tokens = lcsDiffArrays(tokenizeWords(orig), tokenizeWords(curr));
    let addedWords = 0;
    let removedWords = 0;
    for (const tok of tokens) {
      const count = (tok.text.match(/\S+/g) || []).length;
      if (tok.type === 'insert') addedWords += count;
      else if (tok.type === 'delete') removedWords += count;
    }

    return {
      tokens,
      addedWords,
      removedWords,
      changed: addedWords > 0 || removedWords > 0
    };
  }

  function diffBlocks(oldBlocks = [], newBlocks = []) {
    const oldTexts = (oldBlocks || []).map((b) => String(b?.text || '').trim()).filter(Boolean);
    const newTexts = (newBlocks || []).map((b) => String(b?.text || '').trim()).filter(Boolean);
    const maxLen = Math.max(oldTexts.length, newTexts.length);
    const results = [];

    for (let i = 0; i < maxLen; i++) {
      const o = oldTexts[i] || '';
      const n = newTexts[i] || '';
      if (o === n) {
        results.push({ status: 'equal', original: o, current: n, diff: diffWords(o, n) });
      } else if (!o) {
        results.push({ status: 'added', original: '', current: n, diff: diffWords('', n) });
      } else if (!n) {
        results.push({ status: 'removed', original: o, current: '', diff: diffWords(o, '') });
      } else {
        results.push({ status: 'changed', original: o, current: n, diff: diffWords(o, n) });
      }
    }
    return results;
  }

  function renderDiffHtml(tokens) {
    return (tokens || []).map((tok) => {
      const safe = escapeHtml(tok.text);
      if (tok.type === 'insert') return `<ins class="pena-diff-ins">${safe}</ins>`;
      if (tok.type === 'delete') return `<del class="pena-diff-del">${safe}</del>`;
      return safe;
    }).join('');
  }

  PenaV2.PassageDiff = {
    diffWords,
    diffBlocks,
    renderDiffHtml
  };
})(typeof window !== 'undefined' ? window : self);
