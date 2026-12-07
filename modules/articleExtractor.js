/**
 * Pena Clean Article Extractor & Deterministic Content Fingerprinter
 * Zero-build MV3 classic IIFE (attaches to window/self.PenaV2.ArticleExtractor)
 * - Scores <article>, <main>, [role="main"], or highest text-density content container.
 * - Strips scripts, styles, navs, ads, forms, and Pena UI chrome.
 * - Produces structured semantic blocks, DOMPurify-sanitized HTML, metadata,
 *   deterministic SHA-256 / FNV-1a contentHash, and highlight surrounding context.
 */
(function (root) {
  'use strict';

  const PenaV2 = root.PenaV2 || (root.PenaV2 = {});

  const NOISE_SELECTOR = [
    'script', 'style', 'noscript', 'iframe', 'svg', 'canvas', 'template',
    'nav', 'footer', 'header', 'aside', 'form', 'button', 'input', 'select', 'textarea',
    '[role="navigation"]', '[role="banner"]', '[role="contentinfo"]', '[role="complementary"]',
    '[aria-hidden="true"]', '.advertisement', '.ad-banner', '.cookie-banner', '.social-share',
    '#exl-hl-banner', '#pena-highlighter-overlay-host', '#pena-floating-corner-host',
    '[data-ui-chrome]', '[data-tm-prompt-host]', '.exl-hl-note', '#exl-annotation-modal'
  ].join(',');

  function fnv1aHex(str) {
    let h1 = 0x811c9dc5;
    let h2 = 0x811c9dc5 ^ 0x9e3779b9;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= (c + i) & 0xffff;
      h2 = Math.imul(h2, 0x01000193);
    }
    return `fnv_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
  }

  async function computeContentHash(plainText) {
    const normalized = String(plainText || '').toLowerCase().replace(/\s+/g, ' ').trim();
    if (!normalized) return fnv1aHex('');
    try {
      if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
        const buf = new TextEncoder().encode(normalized);
        const digest = await crypto.subtle.digest('SHA-256', buf);
        const bytes = new Uint8Array(digest);
        let hex = '';
        for (let i = 0; i < bytes.length; i++) {
          hex += bytes[i].toString(16).padStart(2, '0');
        }
        return `sha256_${hex}`;
      }
    } catch (_) {
      // Non-secure http:// origins fall back cleanly to deterministic 64-bit FNV-1a
    }
    return fnv1aHex(normalized);
  }

  function getMetaContent(doc, selectors) {
    for (const sel of selectors) {
      const el = doc.querySelector(sel);
      if (el) {
        const val = el.getAttribute('content') || el.getAttribute('datetime') || el.textContent;
        if (val && val.trim()) return val.trim();
      }
    }
    return '';
  }

  function findPrimaryContainer(doc) {
    const directCandidates = [
      doc.querySelector('article'),
      doc.querySelector('main'),
      doc.querySelector('[role="main"]'),
      doc.querySelector('.article-content, .post-content, .entry-content, .markdown-body')
    ].filter(Boolean);

    let bestEl = null;
    let bestScore = -1;

    for (const cand of directCandidates) {
      const textLen = (cand.innerText || cand.textContent || '').trim().length;
      if (textLen >= 160 && textLen > bestScore) {
        bestEl = cand;
        bestScore = textLen;
      }
    }
    if (bestEl) return bestEl;

    // Score section/div candidates by paragraph text density
    const containers = Array.from(doc.querySelectorAll('section, div')).slice(0, 120);
    for (const el of containers) {
      if (el.id && (el.id.startsWith('pena-') || el.id.startsWith('exl-'))) continue;
      const pCount = el.querySelectorAll(':scope > p, :scope > h1, :scope > h2, :scope > h3, :scope > ul, :scope > ol').length;
      if (pCount < 2) continue;
      const textLen = (el.innerText || el.textContent || '').trim().length;
      const linkLen = Array.from(el.querySelectorAll('a')).reduce((acc, a) => acc + (a.textContent || '').length, 0);
      const linkDensity = textLen > 0 ? linkLen / textLen : 1;
      const score = textLen * (1 - Math.min(0.85, linkDensity)) + pCount * 80;
      if (score > bestScore && textLen >= 120) {
        bestScore = score;
        bestEl = el;
      }
    }

    return bestEl || doc.body;
  }

  function unwrapHighlightSpansInClone(cloneRoot) {
    cloneRoot.querySelectorAll('.exl-hl-highlight').forEach((span) => {
      const parent = span.parentNode;
      if (!parent) return;
      while (span.firstChild) parent.insertBefore(span.firstChild, span);
      parent.removeChild(span);
    });
  }

  function extractSemanticBlocks(cleanRoot) {
    const blocks = [];
    const blockSelector = 'h1, h2, h3, h4, h5, h6, p, ul, ol, blockquote, pre, table';
    const nodes = Array.from(cleanRoot.querySelectorAll(blockSelector));
    const seen = new Set();

    for (const node of nodes) {
      // Skip nested blocks inside blockquote/list/table already captured
      let anc = node.parentElement;
      let nested = false;
      while (anc && anc !== cleanRoot) {
        if (seen.has(anc)) {
          nested = true;
          break;
        }
        anc = anc.parentElement;
      }
      if (nested) continue;

      const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
      if (!text) continue;
      seen.add(node);

      const tag = node.tagName.toLowerCase();
      let type = 'p';
      let level = null;
      if (/^h[1-6]$/.test(tag)) {
        type = 'heading';
        level = parseInt(tag.slice(1), 10);
      } else if (tag === 'ul' || tag === 'ol') {
        type = 'list';
      } else if (tag === 'blockquote') {
        type = 'blockquote';
      } else if (tag === 'pre') {
        type = 'code';
      } else if (tag === 'table') {
        type = 'table';
      }

      blocks.push({
        id: `blk_${blocks.length + 1}`,
        type,
        level,
        text: text.slice(0, 4000),
        html: node.outerHTML
      });
      if (blocks.length >= 250) break;
    }

    if (blocks.length === 0) {
      const fallbackText = (cleanRoot.textContent || '').replace(/\s+/g, ' ').trim();
      if (fallbackText) {
        blocks.push({
          id: 'blk_1',
          type: 'p',
          level: null,
          text: fallbackText.slice(0, 8000),
          html: `<p>${fallbackText.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`
        });
      }
    }

    return blocks;
  }

  function sanitizeArticleHtml(rawHtml) {
    const cfg = {
      ALLOWED_TAGS: [
        'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr',
        'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'strong', 'b',
        'em', 'i', 'u', 's', 'mark', 'a', 'table', 'thead', 'tbody',
        'tr', 'th', 'td', 'figure', 'figcaption', 'img', 'span', 'div'
      ],
      ALLOWED_ATTR: ['href', 'title', 'alt', 'src', 'colspan', 'rowspan'],
      ALLOW_DATA_ATTR: false
    };
    if (typeof DOMPurify !== 'undefined' && typeof DOMPurify.sanitize === 'function') {
      return DOMPurify.sanitize(rawHtml, cfg);
    }
    return String(rawHtml || '').replace(/<script[\s\S]*?<\/script>/gi, '');
  }

  async function extractPage(doc, rawUrl) {
    const targetDoc = doc || (typeof document !== 'undefined' ? document : null);
    if (!targetDoc || !targetDoc.body) return null;

    const url = rawUrl || (typeof location !== 'undefined' ? location.href : '');
    let domain = '';
    try {
      domain = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    } catch (_) {}

    const primary = findPrimaryContainer(targetDoc);
    const clone = primary.cloneNode(true);
    clone.querySelectorAll(NOISE_SELECTOR).forEach((el) => el.remove());
    unwrapHighlightSpansInClone(clone);

    // Strip non-http(s) links to guarantee clean CSP/safety
    clone.querySelectorAll('a[href]').forEach((a) => {
      try {
        const resolved = new URL(a.getAttribute('href'), url);
        if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
          a.setAttribute('href', resolved.href);
        } else {
          a.removeAttribute('href');
        }
      } catch (_) {
        a.removeAttribute('href');
      }
    });

    const blocks = extractSemanticBlocks(clone);
    const plainText = blocks.map((b) => b.text).join('\n\n').slice(0, 120000);
    const rawHtml = blocks.map((b) => b.html).join('\n');
    const sanitizedHtml = sanitizeArticleHtml(rawHtml);
    const contentHash = await computeContentHash(plainText);

    const canonicalEl = targetDoc.querySelector('link[rel="canonical"]');
    const title = getMetaContent(targetDoc, ['meta[property="og:title"]', 'meta[name="twitter:title"]'])
      || (targetDoc.querySelector('h1')?.textContent || '').trim()
      || (targetDoc.title || domain || 'Untitled Page').trim();
    const byline = getMetaContent(targetDoc, ['meta[name="author"]', 'meta[property="article:author"]', '[rel="author"]', '.byline', '.author']);
    const publishedTime = getMetaContent(targetDoc, ['meta[property="article:published_time"]', 'meta[name="publish-date"]', 'time[datetime]']);
    const siteName = getMetaContent(targetDoc, ['meta[property="og:site_name"]']) || domain;
    const lang = targetDoc.documentElement?.getAttribute('lang') || 'en';
    const wordCount = plainText ? plainText.split(/\s+/).filter(Boolean).length : 0;

    return {
      pageUrl: url,
      canonicalUrl: canonicalEl?.href || url,
      domain,
      title,
      byline,
      publishedTime,
      siteName,
      lang,
      wordCount,
      contentHash,
      plainText,
      sanitizedHtml,
      blocks: blocks.map(({ id, type, level, text }) => ({ id, type, level, text })),
      capturedAt: Date.now()
    };
  }

  function extractHighlightContext(range) {
    if (!range) return null;
    try {
      const exact = range.toString().trim();
      const base = range.commonAncestorContainer.nodeType === Node.TEXT_NODE
        ? range.commonAncestorContainer.parentElement
        : range.commonAncestorContainer;
      const block = base?.closest?.('p, li, blockquote, dd, td, h1, h2, h3, h4, section, article, div') || base;
      const sentenceExact = (block?.textContent || exact).replace(/\s+/g, ' ').trim().slice(0, 600);
      const prevEl = block?.previousElementSibling;
      const nextEl = block?.nextElementSibling;
      const paragraphBefore = prevEl ? (prevEl.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 400) : '';
      const paragraphAfter = nextEl ? (nextEl.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 400) : '';
      return { paragraphBefore, sentenceExact, paragraphAfter };
    } catch (_) {
      return null;
    }
  }

  PenaV2.ArticleExtractor = {
    extractPage,
    extractHighlightContext,
    computeContentHash
  };
})(typeof window !== 'undefined' ? window : self);
