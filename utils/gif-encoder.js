/**
 * Pena Pure-JS GIF89a Encoder (Zero-Build MV3, Zero External Dependencies)
 * Uses a 256-color palette (6x6x6 RGB cube + 40 grayscale levels) with O(1) pixel
 * quantization and spec-compliant GIF89a LZW compression.
 * Exposes window.PenaGifEncoder / self.PenaGifEncoder.
 */
(function (root) {
  'use strict';

  function buildGlobalPalette() {
    const palette = new Uint8Array(256 * 3);
    let idx = 0;
    // 0..215: 6x6x6 uniform RGB cube (0, 51, 102, 153, 204, 255)
    for (let r = 0; r < 6; r++) {
      for (let g = 0; g < 6; g++) {
        for (let b = 0; b < 6; b++) {
          palette[idx++] = r * 51;
          palette[idx++] = g * 51;
          palette[idx++] = b * 51;
        }
      }
    }
    // 216..255: 40 smooth grayscale levels for crisp UI text/borders
    for (let i = 0; i < 40; i++) {
      const v = Math.round((i + 1) * (255 / 41));
      palette[idx++] = v;
      palette[idx++] = v;
      palette[idx++] = v;
    }
    return palette;
  }

  const GLOBAL_PALETTE = buildGlobalPalette();

  // Map RGBA pixel buffer to 8-bit palette indices in O(1) per pixel
  function quantizeRgba(rgba, pixelCount) {
    const out = new Uint8Array(pixelCount);
    for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
      const r = rgba[p];
      const g = rgba[p + 1];
      const b = rgba[p + 2];

      // Check near-neutral gray for crisp UI text & chrome
      const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
      const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
      if (maxC - minC <= 12 && minC > 8 && maxC < 247) {
        const lum = (r * 77 + g * 150 + b * 29) >> 8;
        const gIdx = Math.min(39, Math.max(0, Math.round((lum / 255) * 41) - 1));
        out[i] = 216 + gIdx;
      } else {
        const ri = Math.round(r / 51);
        const gi = Math.round(g / 51);
        const bi = Math.round(b / 51);
        out[i] = ri * 36 + gi * 6 + bi;
      }
    }
    return out;
  }

  // GIF89a LZW encoder (minCodeSize = 8)
  function lzwEncode(indices) {
    const minCodeSize = 8;
    const clearCode = 256;
    const eoiCode = 257;
    const maxTableSize = 4096;

    const bytes = [];
    let bitBuf = 0;
    let bitCount = 0;

    function writeCode(code, codeSize) {
      bitBuf |= (code << bitCount);
      bitCount += codeSize;
      while (bitCount >= 8) {
        bytes.push(bitBuf & 0xff);
        bitBuf >>= 8;
        bitCount -= 8;
      }
    }

    // Flat open-addressed hash table (size 8192) for fast zero-GC encoding
    const HASH_SIZE = 8192;
    const hashKeys = new Int32Array(HASH_SIZE);
    const hashVals = new Int16Array(HASH_SIZE);
    hashKeys.fill(-1);

    let nextCode = 258;
    let codeSize = 9;

    function resetTable() {
      hashKeys.fill(-1);
      nextCode = 258;
      codeSize = 9;
    }

    writeCode(clearCode, codeSize);

    if (indices.length > 0) {
      let prefix = indices[0];
      for (let i = 1; i < indices.length; i++) {
        const k = indices[i];
        const key = (prefix << 8) | k;
        let slot = ((key * 2654435761) >>> 19) & (HASH_SIZE - 1);
        let found = -1;

        while (true) {
          const hk = hashKeys[slot];
          if (hk === -1) break;
          if (hk === key) {
            found = hashVals[slot];
            break;
          }
          slot = (slot + 1) & (HASH_SIZE - 1);
        }

        if (found !== -1) {
          prefix = found;
        } else {
          writeCode(prefix, codeSize);
          if (nextCode < maxTableSize) {
            hashKeys[slot] = key;
            hashVals[slot] = nextCode;
            nextCode++;
            if (nextCode === (1 << codeSize) && codeSize < 12) {
              codeSize++;
            }
          } else {
            writeCode(clearCode, codeSize);
            resetTable();
          }
          prefix = k;
        }
      }
      writeCode(prefix, codeSize);
    }

    writeCode(eoiCode, codeSize);
    if (bitCount > 0) {
      bytes.push(bitBuf & 0xff);
    }

    // Wrap into GIF sub-blocks (max 255 bytes each)
    const out = [minCodeSize];
    for (let offset = 0; offset < bytes.length; offset += 255) {
      const len = Math.min(255, bytes.length - offset);
      out.push(len);
      for (let j = 0; j < len; j++) {
        out.push(bytes[offset + j]);
      }
    }
    out.push(0x00); // Block terminator
    return new Uint8Array(out);
  }

  class GifWriter {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.chunks = [];
      this._writeHeader();
    }

    _writeHeader() {
      const w = this.width;
      const h = this.height;
      // Header "GIF89a" + Logical Screen Descriptor (256-color GCT: packed 0xF7)
      const hdr = new Uint8Array([
        0x47, 0x49, 0x46, 0x38, 0x39, 0x61,
        w & 0xff, (w >> 8) & 0xff,
        h & 0xff, (h >> 8) & 0xff,
        0xf7, 0x00, 0x00
      ]);
      // Netscape 2.0 Application Extension (infinite loop)
      const netscape = new Uint8Array([
        0x21, 0xff, 0x0b,
        0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
        0x03, 0x01, 0x00, 0x00, 0x00
      ]);
      this.chunks.push(hdr, GLOBAL_PALETTE, netscape);
    }

    addFrame(rgbaData, delayMs = 100) {
      const w = this.width;
      const h = this.height;
      const delayCs = Math.max(2, Math.round(delayMs / 10));

      // Graphic Control Extension
      const gce = new Uint8Array([
        0x21, 0xf9, 0x04,
        0x04, // Disposal: do not dispose, no transparency
        delayCs & 0xff, (delayCs >> 8) & 0xff,
        0x00, 0x00
      ]);

      // Image Descriptor
      const desc = new Uint8Array([
        0x2c,
        0x00, 0x00, 0x00, 0x00,
        w & 0xff, (w >> 8) & 0xff,
        h & 0xff, (h >> 8) & 0xff,
        0x00 // Use global color table, non-interlaced
      ]);

      const indices = quantizeRgba(rgbaData, w * h);
      const lzw = lzwEncode(indices);
      this.chunks.push(gce, desc, lzw);
    }

    finish() {
      this.chunks.push(new Uint8Array([0x3b])); // GIF Trailer
      return new Blob(this.chunks, { type: 'image/gif' });
    }
  }

  root.PenaGifEncoder = {
    GifWriter,
    quantizeRgba,
    lzwEncode
  };
})(typeof window !== 'undefined' ? window : self);
