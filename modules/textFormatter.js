/**
 * Text Formatter Module
 * Provides O(1) Unicode-based text formatting and case conversions.
 */

const TextFormatter = (() => {
  'use strict';

  const characterMaps = {
    bold: {
      lowercase: '𝗮𝗯𝗰𝗱𝗲𝗳𝗴𝗵𝗶𝗷𝗸𝗹𝗺𝗻𝗼𝗽𝗾𝗿𝘀𝘁𝘂𝘃𝘄𝘅𝘆𝘇',
      uppercase: '𝗔𝗕𝗖𝗗𝗘𝗙𝗚𝗛𝗜𝗝𝗞𝗟𝗠𝗡𝗢𝗣𝗤𝗥𝗦𝗧𝗨𝗩𝗪𝗫𝗬𝗭',
      digits: '𝟬𝟭𝟮𝟯𝟰𝟱𝟲𝟳𝟴𝟵'
    },
    boldItalic: {
      lowercase: '𝙖𝙗𝙘𝙙𝙚𝙛𝙜𝙝𝙞𝙟𝙠𝙡𝙢𝙣𝙤𝙥𝙦𝙧𝙨𝙩𝙪𝙫𝙬𝙭𝙮𝙯',
      uppercase: '𝘼𝘽𝘾𝘿𝙀𝙁𝙂𝙃𝙄𝙅𝙆𝙇𝙈𝙉𝙊𝙋𝙌𝙍𝙎𝙏𝙐𝙑𝙒𝙓𝙔𝙕',
      digits: '0123456789' // No bold italic digits in Unicode
    },
    italic: {
      lowercase: '𝘢𝘣𝘤𝘥𝘦𝘧𝘨𝘩𝘪𝘫𝘬𝘭𝘮𝘯𝘰𝘱𝘲𝘳𝘴𝘵𝘶𝘷𝘸𝘹𝘺𝘻',
      uppercase: '𝘈𝘉𝘊𝘋𝘌𝘍𝘎𝘏𝘐𝘑𝘒𝘓𝘔𝘕𝘖𝘗𝘘𝘙𝘚𝘛𝘜𝘝𝘞𝘟𝘠𝘡',
      digits: '0123456789' // No italic digits in Unicode
    },
    boldSerif: {
      lowercase: '𝐚𝐛𝐜𝐝𝐞𝐟𝐠𝐡𝐢𝐣𝐤𝐥𝐦𝐧𝐨𝐩𝐪𝐫𝐬𝐭𝐮𝐯𝐰𝐱𝐲𝐳',
      uppercase: '𝐀𝐁𝐂𝐃𝐄𝐅𝐆𝐇𝐈𝐉𝐊𝐋𝐌𝐍𝐎𝐏𝐐𝐑𝐒𝐓𝐔𝐕𝐖𝐗𝐘𝐙',
      digits: '𝟎𝟏𝟐𝟑𝟒𝟓𝟔𝟕𝟖𝟗'
    },
    code: {
      lowercase: '𝚊𝚋𝚌𝚍𝚎𝚏𝚐𝚑𝚒𝚓𝚔𝚕𝚖𝚗𝚘𝚙𝚚𝚛𝚜𝚝𝚞𝚟𝚠𝚡𝚢𝚣',
      uppercase: '𝙰𝙱𝙲𝙳𝙴𝙵𝙶𝙷𝙸𝙹𝙺𝙻𝙼𝙽𝙾𝙿𝚀𝚁𝚂𝚃𝚄𝚅𝚆𝚇𝚈𝚉',
      digits: '𝟶𝟷𝟸𝟹𝟺𝟻𝟼𝟽𝟾𝟿'
    },
    normal: {
      lowercase: 'abcdefghijklmnopqrstuvwxyz',
      uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      digits: '0123456789'
    }
  };

  const STYLE_ALIASES = {
    bold: 'bold',
    italic: 'italic',
    bolditalic: 'boldItalic',
    bold_italic: 'boldItalic',
    boldserif: 'boldSerif',
    bold_serif: 'boldSerif',
    code: 'code',
    monospace: 'code',
    normal: 'normal'
  };

  // Precomputed once at module load for O(1) lookup with zero per-char allocations
  const STYLE_ARRAYS = {};
  const NORMAL_LOWER = Array.from(characterMaps.normal.lowercase);
  const NORMAL_UPPER = Array.from(characterMaps.normal.uppercase);
  const NORMAL_DIGITS = Array.from(characterMaps.normal.digits);

  const NORMAL_LOWER_INDEX = new Map(NORMAL_LOWER.map((ch, idx) => [ch, idx]));
  const NORMAL_UPPER_INDEX = new Map(NORMAL_UPPER.map((ch, idx) => [ch, idx]));
  const NORMAL_DIGIT_INDEX = new Map(NORMAL_DIGITS.map((ch, idx) => [ch, idx]));

  // styledChar -> { char: normalChar, style: styleName }
  const REVERSE_MAP = new Map();

  for (const [styleName, map] of Object.entries(characterMaps)) {
    const lower = Array.from(map.lowercase);
    const upper = Array.from(map.uppercase);
    const digits = Array.from(map.digits);
    STYLE_ARRAYS[styleName] = { lower, upper, digits };

    if (styleName === 'normal') continue;

    lower.forEach((ch, idx) => {
      if (ch !== NORMAL_LOWER[idx] && !REVERSE_MAP.has(ch)) {
        REVERSE_MAP.set(ch, { char: NORMAL_LOWER[idx], style: styleName });
      }
    });
    upper.forEach((ch, idx) => {
      if (ch !== NORMAL_UPPER[idx] && !REVERSE_MAP.has(ch)) {
        REVERSE_MAP.set(ch, { char: NORMAL_UPPER[idx], style: styleName });
      }
    });
    digits.forEach((ch, idx) => {
      if (ch !== NORMAL_DIGITS[idx] && !REVERSE_MAP.has(ch)) {
        REVERSE_MAP.set(ch, { char: NORMAL_DIGITS[idx], style: styleName });
      }
    });
  }

  function resolveStyleName(style) {
    if (!style || typeof style !== 'string') return 'normal';
    if (STYLE_ARRAYS[style]) return style;
    return STYLE_ALIASES[style.trim().toLowerCase()] || style;
  }

  return {
    characterMaps,
    symbols: ['▪', '∘', '▫', '►', '▻', '▸', '▹', '▿', '▾', '⋯', '⋮'],

    convertStyle(text, style) {
      if (typeof text !== 'string' || !text) return text || '';
      const resolved = resolveStyleName(style);
      if (!resolved || resolved === 'normal') {
        return this.convertToNormal(text);
      }
      const base = this.convertToNormal(text);
      return this.convertToStyle(base, resolved);
    },

    convertToStyle(text, style) {
      if (typeof text !== 'string' || !text) return text || '';
      const resolved = resolveStyleName(style);
      const arrs = STYLE_ARRAYS[resolved];
      if (!arrs) return text;

      let result = '';
      for (const char of text) {
        const lowerIdx = NORMAL_LOWER_INDEX.get(char);
        if (lowerIdx !== undefined) {
          result += arrs.lower[lowerIdx] || char;
          continue;
        }
        const upperIdx = NORMAL_UPPER_INDEX.get(char);
        if (upperIdx !== undefined) {
          result += arrs.upper[upperIdx] || char;
          continue;
        }
        const digitIdx = NORMAL_DIGIT_INDEX.get(char);
        if (digitIdx !== undefined) {
          result += arrs.digits[digitIdx] || char;
          continue;
        }
        result += char;
      }
      return result;
    },

    convertToNormal(text) {
      if (typeof text !== 'string' || !text) return text || '';
      let result = '';
      for (const char of text) {
        const hit = REVERSE_MAP.get(char);
        result += hit ? hit.char : char;
      }
      return result;
    },

    detectStyle(text) {
      if (typeof text !== 'string' || !text) return 'normal';
      let detected = null;
      for (const char of text) {
        const hit = REVERSE_MAP.get(char);
        if (!hit) continue;
        if (!detected) {
          detected = hit.style;
        } else if (detected !== hit.style) {
          return 'mixed';
        }
      }
      return detected || 'normal';
    },

    convertCase(text, caseType) {
      if (typeof text !== 'string' || !text) return text || '';
      const type = String(caseType || '').toLowerCase();
      if (type === 'upper' || type === 'uppercase') {
        const style = this.detectStyle(text);
        const upper = this.convertToNormal(text).toUpperCase();
        return style !== 'normal' && style !== 'mixed'
          ? this.convertToStyle(upper, style)
          : upper;
      }
      if (type === 'lower' || type === 'lowercase') return this.toLowerCase(text);
      if (type === 'toggle' || type === 'togglecase') return this.toggleCase(text);
      if (type === 'capital' || type === 'capitalcase') return this.toCapitalCase(text);
      if (type === 'sentence' || type === 'sentencecase') return this.toSentenceCase(text);
      return text;
    },

    toggleCase(text) {
      if (typeof text !== 'string' || !text) return text || '';
      const style = this.detectStyle(text);
      const normalText = this.convertToNormal(text);

      let result = '';
      for (const char of normalText) {
        const upper = char.toUpperCase();
        result += char === upper ? char.toLowerCase() : upper;
      }

      if (style !== 'normal' && style !== 'mixed') {
        return this.convertToStyle(result, style);
      }
      return result;
    },

    toCapitalCase(text) {
      if (typeof text !== 'string' || !text) return text || '';
      const style = this.detectStyle(text);
      const normalText = this.convertToNormal(text);
      const result = normalText
        .split(/(\s+)/)
        .map((word) => (word.trim() === '' ? word : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()))
        .join('');

      if (style !== 'normal' && style !== 'mixed') {
        return this.convertToStyle(result, style);
      }
      return result;
    },

    toSentenceCase(text) {
      if (typeof text !== 'string' || !text) return text || '';
      const style = this.detectStyle(text);
      const normalText = this.convertToNormal(text);
      const result = normalText.charAt(0).toUpperCase() + normalText.slice(1).toLowerCase();

      if (style !== 'normal' && style !== 'mixed') {
        return this.convertToStyle(result, style);
      }
      return result;
    },

    toLowerCase(text) {
      if (typeof text !== 'string' || !text) return text || '';
      const style = this.detectStyle(text);
      const normalText = this.convertToNormal(text);
      const result = normalText.toLowerCase();

      if (style !== 'normal' && style !== 'mixed') {
        return this.convertToStyle(result, style);
      }
      return result;
    },

    getAvailableStyles() {
      return Object.keys(characterMaps).filter((s) => s !== 'normal');
    },

    getAvailableSymbols() {
      return this.symbols;
    }
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = TextFormatter;
}
