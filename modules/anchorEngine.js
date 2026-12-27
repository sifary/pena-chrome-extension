/**
 * Pena Multi-Strategy Highlight Anchor Engine
 * Zero-build MV3 classic IIFE (attaches to window/self.PenaV2.AnchorEngine)
 * - Captures composite anchors: DOM (XPath + CSS selector), W3C TextQuoteSelector (exact + 64-char prefix/suffix),
 *   TextPositionSelector (start/end offsets), and normalized fingerprint.
 * - Multi-text-node TreeWalker range wrapping (cross-tag selections across <a>, <strong>, <code>, <li> never fail).
 * - 4-Tier layered restoration:
 *     Tier 1: Fast DOM XPath/CSS exact match -> 'live'
 *     Tier 2: Context quote + prefix/suffix + position proximity -> 'reanchored'
 *     Tier 3: Fuzzy normalized trigram/token match (>= 0.72) between prefix..suffix -> 'changed'
 *     Tier 4: Caller transitions unresolved items after DOM settle -> 'orphaned'
 */
(function (root) {
  'use strict';

  const PenaV2 = root.PenaV2 || (root.PenaV2 = {});

  const QUOTE_CONTEXT_LEN = 64;
  const FUZZY_THRESHOLD = 0.72;
  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'IFRAME', 'TEXTAREA', 'INPUT']);

  function isPenaChromeElement(node) {
    let el = node && node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    while (el && el.nodeType === Node.ELEMENT_NODE) {
      if (SKIP_TAGS.has(el.tagName)) return true;
      const id = el.id || '';
      if (
        id.startsWith('exl-hl-banner') ||
        id.startsWith('pena-') ||
        id === 'exl-annotation-modal' ||
        el.hasAttribute('data-ui-chrome') ||
        el.hasAttribute('data-tm-prompt-host') ||
        el.classList?.contains('exl-hl-note')
      ) {
        return true;
      }
      el = el.parentElement;
    }
    return false;
  }

  function normalizeText(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function fnv1aHash(str) {
    let hash = 0x811c9dc5;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      hash ^= s.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return `fnv1a_${(hash >>> 0).toString(16).padStart(8, '0')}`;
  }

  function getSafeXPath(node) {
    if (!node) return '';
    const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return '';
    if (el.id) {
      return `//*[@id="${String(el.id).replace(/"/g, '')}"]`;
    }
    if (el === document.body) return '/html/body';
    if (el === document.documentElement) return '/html';
    const parent = el.parentNode;
    if (!parent || parent.nodeType !== Node.ELEMENT_NODE) {
      return `/${el.tagName.toLowerCase()}`;
    }
    let idx = 1;
    const siblings = parent.childNodes;
    for (let i = 0; i < siblings.length; i++) {
      const sib = siblings[i];
      if (sib === el) break;
      if (sib.nodeType === Node.ELEMENT_NODE && sib.tagName === el.tagName) {
        idx++;
      }
    }
    const parentPath = getSafeXPath(parent);
    return `${parentPath}/${el.tagName.toLowerCase()}[${idx}]`;
  }

  function getElementByXPathSafe(xpath) {
    if (!xpath || typeof document === 'undefined') return null;
    try {
      const res = document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
      return res.singleNodeValue || null;
    } catch (_) {
      return null;
    }
  }

  function getCssSelector(node) {
    const el = node && node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return '';
    if (el.id && /^[a-zA-Z][\w-]*$/.test(el.id)) {
      return `#${el.id}`;
    }
    const parts = [];
    let cur = el;
    let depth = 0;
    while (cur && cur.nodeType === Node.ELEMENT_NODE && cur !== document.body && depth < 5) {
      let part = cur.tagName.toLowerCase();
      if (cur.id && /^[a-zA-Z][\w-]*$/.test(cur.id)) {
        parts.unshift(`#${cur.id}`);
        break;
      }
      const parent = cur.parentElement;
      if (parent) {
        const sameTag = Array.from(parent.children).filter((c) => c.tagName === cur.tagName);
        if (sameTag.length > 1) {
          part += `:nth-of-type(${sameTag.indexOf(cur) + 1})`;
        }
      }
      parts.unshift(part);
      cur = parent;
      depth++;
    }
    return parts.join(' > ');
  }

  /**
   * Returns count(from, to): how many different ids below `limit` appear in stream[from, to).
   * Bounds may only move forward, which keeps the total cost to one pass over the stream.
   */
  function slidingDistinctCount(stream, idCount, limit) {
    const seen = new Int32Array(idCount);
    let distinct = 0;
    let left = 0;
    let right = 0;
    return (from, to) => {
      for (; right < to; right++) {
        if (stream[right] < limit && seen[stream[right]]++ === 0) distinct++;
      }
      for (; left < from; left++) {
        if (stream[left] < limit && --seen[stream[left]] === 0) distinct--;
      }
      return distinct;
    };
  }

  /**
   * Find the run of words in `text` most similar to `exact` (first and shortest on a tie).
   * Gives the same answer as calling computeSimilarity on every window. Growing a window by one word
   * only adds trigrams and words, so scores are updated as it grows instead of recomputed each time.
   */
  function findBestFuzzyWindow(exact, text, threshold) {
    const target = normalizeText(exact);
    if (!target) return null;

    // Numbers are much cheaper Map keys than three-letter strings (a target under 3 letters gives NaN: no match)
    const trigramKey = (str, at) => (str.charCodeAt(at) * 65536 + str.charCodeAt(at + 1)) * 65536 + str.charCodeAt(at + 2);
    const trigramIds = new Map([...buildTrigrams(target)].map((g, id) => [trigramKey(g, 0), id]));
    const wordIds = new Map([...new Set(target.split(' '))].map((w, id) => [w, id]));
    const targetTrigrams = trigramIds.size; // Ids below these counts belong to the target
    const targetWords = wordIds.size;
    const idFor = (ids, key) => {
      let id = ids.get(key);
      if (id === undefined) {
        id = ids.size;
        ids.set(key, id);
      }
      return id;
    };

    const words = [];
    let normalized = '';
    for (const match of String(text || '').matchAll(/\S+/g)) {
      const word = match[0].toLowerCase();
      if (words.length) normalized += ' ';
      const from = normalized.length;
      normalized += word;
      words.push({
        start: match.index,
        end: match.index + match[0].length,
        from,
        trigramEnd: normalized.length - 2, // Trigrams starting before this fit inside the word's end
        id: idFor(wordIds, word)
      });
    }
    const trigrams = new Int32Array(Math.max(0, normalized.length - 2));
    for (let p = 0; p < trigrams.length; p++) {
      trigrams[p] = idFor(trigramIds, trigramKey(normalized, p));
    }

    const targetLength = Math.max(2, target.split(' ').length);
    const minWords = Math.max(2, Math.floor(targetLength * 0.65));
    const maxWords = Math.min(words.length, Math.ceil(targetLength * 1.45));

    // For every start, cap the score any window there could reach, and skip hopeless starts.
    // The longest window holds the most matches; the shortest already holds this much other text.
    const wordStream = Int32Array.from(words, (word) => word.id);
    const trigramHitsWithin = slidingDistinctCount(trigrams, trigramIds.size, targetTrigrams);
    const trigramsWithin = slidingDistinctCount(trigrams, trigramIds.size, Infinity);
    const wordHitsWithin = slidingDistinctCount(wordStream, wordIds.size, targetWords);
    const wordsWithin = slidingDistinctCount(wordStream, wordIds.size, Infinity);
    const highestJaccard = (hits, targetSize, windowSize) => hits / Math.max(targetSize, targetSize + windowSize - hits);

    const trigramSeenAt = new Int32Array(trigramIds.size).fill(-1);
    const wordSeenAt = new Int32Array(wordIds.size).fill(-1);
    let best = null;

    for (let i = 0; i + minWords <= words.length; i++) {
      const last = Math.min(words.length, i + maxWords) - 1;
      const { from } = words[i];
      const highestPossible = highestJaccard(
        trigramHitsWithin(from, words[last].trigramEnd),
        targetTrigrams,
        trigramsWithin(from, words[i + minWords - 1].trigramEnd)
      ) * 0.65 + highestJaccard(
        wordHitsWithin(i, last + 1),
        targetWords,
        wordsWithin(i, i + minWords)
      ) * 0.35;
      if (highestPossible + 1e-9 < (best ? best.similarity : threshold)) continue;

      let trigramCount = 0;
      let trigramHits = 0;
      let wordCount = 0;
      let wordHits = 0;
      let p = from;
      for (let j = i; j <= last; j++) {
        const word = words[j];
        if (wordSeenAt[word.id] !== i) {
          wordSeenAt[word.id] = i;
          wordCount++;
          if (word.id < targetWords) wordHits++;
        }
        for (; p < word.trigramEnd; p++) {
          const id = trigrams[p];
          if (trigramSeenAt[id] === i) continue;
          trigramSeenAt[id] = i;
          trigramCount++;
          if (id < targetTrigrams) trigramHits++;
        }
        if (j - i + 1 < minWords) continue;
        const similarity = (trigramHits / (targetTrigrams + trigramCount - trigramHits)) * 0.65
          + (wordHits / (targetWords + wordCount - wordHits)) * 0.35;
        if (similarity >= threshold && (!best || similarity > best.similarity)) {
          best = { start: words[i].start, end: word.end, similarity };
        }
      }
    }
    return best;
  }

  function buildTextIndex(rootEl) {
    const base = rootEl || document.body;
    if (!base) return { fullText: '', entries: [] };
    const entries = [];
    const chunks = [];
    let offset = 0;
    const walker = document.createTreeWalker(base, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.length) return NodeFilter.FILTER_REJECT;
        if (isPenaChromeElement(node)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let current;
    while ((current = walker.nextNode())) {
      const val = current.nodeValue;
      entries.push({ node: current, start: offset, end: offset + val.length });
      chunks.push(val);
      offset += val.length;
    }
    return { fullText: chunks.join(''), entries };
  }

  function createRangeFromOffsets(entries, startOff, endOff) {
    if (!entries.length || startOff < 0 || endOff <= startOff) return null;
    let startNode = null;
    let startOffset = 0;
    let endNode = null;
    let endOffset = 0;

    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (!startNode && startOff >= e.start && startOff < e.end) {
        startNode = e.node;
        startOffset = startOff - e.start;
      }
      if (endOff > e.start && endOff <= e.end) {
        endNode = e.node;
        endOffset = endOff - e.start;
        break;
      }
    }
    if (!startNode || !endNode) return null;
    try {
      const range = document.createRange();
      range.setStart(startNode, startOffset);
      range.setEnd(endNode, endOffset);
      return range;
    } catch (_) {
      return null;
    }
  }

  function getGlobalOffsetForPoint(entries, container, offset) {
    if (container.nodeType === Node.TEXT_NODE) {
      for (let i = 0; i < entries.length; i++) {
        if (entries[i].node === container) {
          return entries[i].start + Math.min(offset, entries[i].end - entries[i].start);
        }
      }
      return -1;
    }
    // Element container: find first text node at or after child offset
    try {
      const child = container.childNodes[offset] || container;
      const walker = document.createTreeWalker(child, NodeFilter.SHOW_TEXT);
      const firstText = walker.nextNode();
      if (firstText) {
        for (let i = 0; i < entries.length; i++) {
          if (entries[i].node === firstText) return entries[i].start;
        }
      }
    } catch (_) {}
    return -1;
  }

  function captureAnchor(range, rootEl) {
    const base = rootEl || document.body;
    const exact = range ? range.toString() : '';
    const commonEl = range
      ? (range.commonAncestorContainer.nodeType === Node.TEXT_NODE
        ? range.commonAncestorContainer.parentElement
        : range.commonAncestorContainer)
      : base;

    const index = buildTextIndex(base);
    let startPos = range ? getGlobalOffsetForPoint(index.entries, range.startContainer, range.startOffset) : -1;
    let endPos = range ? getGlobalOffsetForPoint(index.entries, range.endContainer, range.endOffset) : -1;

    if (startPos < 0 || endPos <= startPos) {
      const found = exact ? index.fullText.indexOf(exact) : -1;
      if (found >= 0) {
        startPos = found;
        endPos = found + exact.length;
      } else {
        startPos = 0;
        endPos = exact.length;
      }
    }

    const prefix = index.fullText.slice(Math.max(0, startPos - QUOTE_CONTEXT_LEN), startPos);
    const suffix = index.fullText.slice(endPos, Math.min(index.fullText.length, endPos + QUOTE_CONTEXT_LEN));
    const surrounding = normalizeText(`${prefix.slice(-32)} ${exact} ${suffix.slice(0, 32)}`);

    return {
      dom: {
        xpath: getSafeXPath(commonEl),
        cssSelector: getCssSelector(commonEl),
        containerTag: commonEl && commonEl.tagName ? commonEl.tagName.toLowerCase() : 'body',
        startOffset: range ? range.startOffset : 0,
        endOffset: range ? range.endOffset : 0
      },
      quote: {
        exact,
        prefix,
        suffix
      },
      position: {
        start: startPos,
        end: endPos,
        totalLength: index.fullText.length
      },
      fingerprint: fnv1aHash(surrounding)
    };
  }

  function collectRangeTextSegments(range, highlightId) {
    if (!range || range.collapsed) return [];
    const rootNode = range.commonAncestorContainer.nodeType === Node.TEXT_NODE
      ? range.commonAncestorContainer.parentNode
      : range.commonAncestorContainer;
    if (!rootNode) return [];

    const segments = [];
    const walker = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.length) return NodeFilter.FILTER_REJECT;
        if (isPenaChromeElement(node)) return NodeFilter.FILTER_REJECT;
        const existingSpan = node.parentElement?.closest?.('.exl-hl-highlight');
        if (existingSpan && highlightId && existingSpan.dataset.highlightId === highlightId) {
          return NodeFilter.FILTER_REJECT;
        }
        try {
          if (!range.intersectsNode(node)) return NodeFilter.FILTER_REJECT;
        } catch (_) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    let node;
    while ((node = walker.nextNode())) {
      const start = node === range.startContainer ? range.startOffset : 0;
      const end = node === range.endContainer ? range.endOffset : node.nodeValue.length;
      if (end > start) {
        segments.push({ node, start, end });
      }
    }
    return segments;
  }

  function wrapRangeSafely(range, createSpanFn, highlightId) {
    if (!range || range.collapsed || typeof createSpanFn !== 'function') return [];
    const segments = collectRangeTextSegments(range, highlightId);
    if (segments.length === 0) return [];

    const createdSpans = [];
    // Process in reverse so splitText() does not shift earlier offsets
    for (let i = segments.length - 1; i >= 0; i--) {
      const seg = segments[i];
      let targetNode = seg.node;
      if (!targetNode.parentNode) continue;

      if (seg.end < targetNode.nodeValue.length) {
        targetNode.splitText(seg.end);
      }
      if (seg.start > 0) {
        targetNode = targetNode.splitText(seg.start);
      }
      if (!targetNode.nodeValue || !targetNode.nodeValue.trim().length) {
        // Still wrap internal whitespace only if multiple segments exist, skip pure inter-block newlines
        if (/^\s*[\r\n]+\s*$/.test(targetNode.nodeValue)) continue;
      }
      const parentEl = targetNode.parentElement;
      const span = createSpanFn(targetNode.nodeValue, i, parentEl);
      if (!span) continue;
      targetNode.parentNode.insertBefore(span, targetNode);
      span.appendChild(targetNode);
      createdSpans.unshift(span);
    }

    return createdSpans;
  }

  function buildTrigrams(str) {
    const norm = normalizeText(str);
    const set = new Set();
    if (norm.length < 3) {
      if (norm) set.add(norm);
      return set;
    }
    for (let i = 0; i <= norm.length - 3; i++) {
      set.add(norm.slice(i, i + 3));
    }
    return set;
  }

  function computeSimilarity(a, b) {
    const na = normalizeText(a);
    const nb = normalizeText(b);
    if (!na || !nb) return 0;
    if (na === nb) return 1;

    // 3-gram Jaccard
    const ta = buildTrigrams(na);
    const tb = buildTrigrams(nb);
    let triIntersect = 0;
    for (const g of ta) {
      if (tb.has(g)) triIntersect++;
    }
    const triUnion = ta.size + tb.size - triIntersect;
    const triScore = triUnion > 0 ? triIntersect / triUnion : 0;

    // Word token Jaccard
    const wa = new Set(na.split(' ').filter(Boolean));
    const wb = new Set(nb.split(' ').filter(Boolean));
    let wordIntersect = 0;
    for (const w of wa) {
      if (wb.has(w)) wordIntersect++;
    }
    const wordUnion = wa.size + wb.size - wordIntersect;
    const wordScore = wordUnion > 0 ? wordIntersect / wordUnion : 0;

    return triScore * 0.65 + wordScore * 0.35;
  }

  function scoreContextMatch(fullText, matchIdx, matchLen, quote, position) {
    let score = 0;
    const prefix = quote?.prefix || '';
    const suffix = quote?.suffix || '';

    if (prefix) {
      const actualPre = fullText.slice(Math.max(0, matchIdx - prefix.length), matchIdx);
      let k = 0;
      while (k < prefix.length && k < actualPre.length &&
             prefix[prefix.length - 1 - k] === actualPre[actualPre.length - 1 - k]) {
        k++;
      }
      score += (k / prefix.length) * 0.45;
    }
    if (suffix) {
      const actualSuf = fullText.slice(matchIdx + matchLen, matchIdx + matchLen + suffix.length);
      let k = 0;
      while (k < suffix.length && k < actualSuf.length && suffix[k] === actualSuf[k]) {
        k++;
      }
      score += (k / suffix.length) * 0.45;
    }
    if (position && typeof position.start === 'number') {
      const dist = Math.abs(matchIdx - position.start);
      score += Math.max(0, 1 - dist / 4000) * 0.1;
    }
    return score;
  }

  function findFuzzyChangedMatch(index, exact, quote, position) {
    const fullText = index.fullText;
    if (!fullText || !exact || exact.length < 8) return null;

    // Determine candidate search window via prefix/suffix or position
    let winStart = 0;
    let winEnd = fullText.length;

    const preSeed = (quote?.prefix || '').slice(-20).trim();
    const sufSeed = (quote?.suffix || '').slice(0, 20).trim();
    const preIdx = preSeed.length >= 6 ? fullText.indexOf(preSeed) : -1;
    const sufIdx = sufSeed.length >= 6
      ? fullText.indexOf(sufSeed, preIdx >= 0 ? preIdx + preSeed.length : 0)
      : -1;

    if (preIdx >= 0 && sufIdx > preIdx && (sufIdx - (preIdx + preSeed.length)) <= Math.max(exact.length * 3, 400)) {
      const candidateStart = preIdx + preSeed.length;
      const candidateEnd = sufIdx;
      const rawCand = fullText.slice(candidateStart, candidateEnd);
      const trimmedLead = rawCand.length - rawCand.trimStart().length;
      const trimmedTrail = rawCand.length - rawCand.trimEnd().length;
      const finalStart = candidateStart + trimmedLead;
      const finalEnd = candidateEnd - trimmedTrail;
      const candidateText = fullText.slice(finalStart, finalEnd);
      const sim = computeSimilarity(exact, candidateText);
      if (sim >= FUZZY_THRESHOLD) {
        const range = createRangeFromOffsets(index.entries, finalStart, finalEnd);
        if (range) {
          return { status: 'changed', range, liveText: candidateText, similarity: sim };
        }
      }
    }

    if (preIdx >= 0) {
      winStart = Math.max(0, preIdx);
      winEnd = Math.min(fullText.length, preIdx + preSeed.length + exact.length * 2 + 120);
    } else if (position && typeof position.start === 'number') {
      winStart = Math.max(0, position.start - 600);
      winEnd = Math.min(fullText.length, position.end + 600);
    }

    const slice = fullText.slice(winStart, winEnd);
    const best = findBestFuzzyWindow(exact, slice, FUZZY_THRESHOLD);

    if (best) {
      const range = createRangeFromOffsets(index.entries, winStart + best.start, winStart + best.end);
      if (range) {
        return {
          status: 'changed',
          range,
          liveText: slice.slice(best.start, best.end),
          similarity: best.similarity
        };
      }
    }
    return null;
  }

  function resolveAnchor(highlight, rootEl) {
    if (!highlight) return { status: 'orphaned', range: null };
    const base = rootEl || document.body;
    const anchor = highlight.anchor || {};
    const exact = anchor.quote?.exact || highlight.originalText || highlight.text || '';
    if (!exact) return { status: 'orphaned', range: null };

    // Tier 1: Fast DOM (XPath or CSS selector)
    const domContainer =
      getElementByXPathSafe(anchor.dom?.xpath || highlight.xpath) ||
      (anchor.dom?.cssSelector ? (() => { try { return document.querySelector(anchor.dom.cssSelector); } catch (_) { return null; } })() : null);

    if (domContainer && base.contains(domContainer)) {
      const localIndex = buildTextIndex(domContainer);
      const idx = localIndex.fullText.indexOf(exact);
      if (idx >= 0) {
        const range = createRangeFromOffsets(localIndex.entries, idx, idx + exact.length);
        if (range) {
          return { status: 'live', range, liveText: exact };
        }
      }
    }

    // Build full index once for Tiers 2 & 3
    const fullIndex = buildTextIndex(base);

    // Tier 2: Context quote exact match disambiguated by prefix/suffix + position proximity
    const occurrences = [];
    let searchFrom = 0;
    while (searchFrom < fullIndex.fullText.length) {
      const found = fullIndex.fullText.indexOf(exact, searchFrom);
      if (found === -1) break;
      occurrences.push(found);
      searchFrom = found + Math.max(1, exact.length);
    }

    if (occurrences.length > 0) {
      let bestIdx = occurrences[0];
      let bestScore = -1;
      for (const occ of occurrences) {
        const sc = scoreContextMatch(fullIndex.fullText, occ, exact.length, anchor.quote, anchor.position);
        if (sc > bestScore) {
          bestScore = sc;
          bestIdx = occ;
        }
      }
      const range = createRangeFromOffsets(fullIndex.entries, bestIdx, bestIdx + exact.length);
      if (range) {
        const refreshed = captureAnchor(range, base);
        return {
          status: domContainer ? 'reanchored' : 'live',
          range,
          liveText: exact,
          refreshedAnchor: refreshed
        };
      }
    }

    // Tier 3: Fuzzy passage match (>= 0.72 similarity) — preserves originalText alongside liveText
    const fuzzy = findFuzzyChangedMatch(fullIndex, exact, anchor.quote, anchor.position);
    if (fuzzy) {
      return fuzzy;
    }

    // Tier 4: Unresolved (caller marks orphaned after DOM settle window)
    return { status: 'pending', range: null };
  }

  PenaV2.AnchorEngine = {
    QUOTE_CONTEXT_LEN,
    FUZZY_THRESHOLD,
    normalizeText,
    fnv1aHash,
    getSafeXPath,
    getElementByXPathSafe,
    getCssSelector,
    buildTextIndex,
    captureAnchor,
    wrapRangeSafely,
    computeSimilarity,
    findBestFuzzyWindow,
    resolveAnchor
  };
})(typeof window !== 'undefined' ? window : self);
