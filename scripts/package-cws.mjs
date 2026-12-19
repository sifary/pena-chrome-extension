#!/usr/bin/env node
/**
 * Chrome Web Store Pre-Flight Audit & Clean POSIX ZIP Packager for Pena
 * - Runs strict Manifest V3, CSP, icon, remote-code, and store-doc checks
 * - Writes a clean POSIX forward-slash ZIP to dist/pena-v<version>.zip (zero external deps)
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const EXCLUDED_DIRS = new Set([
  '.git',
  'node_modules',
  'tests',
  'ExampleImplementation',
  'scripts',
  'docs',
  'dist',
  'store-assets',
  'promo-assets',
  '.vscode',
  '.idea'
]);

const EXCLUDED_FILES = new Set([
  'AGENTS.md',
  'CHROMEWEBSTORE.md',
  'README.md',
  'CHANGELOG.md',
  'explaination.md',
  'fixes.md',
  'privacy-policy.html',
  'screenshots_and_screenrecording.html',
  'package.json',
  'package-lock.json',
  '.DS_Store',
  'Thumbs.db',
  '.gitignore',
  '.env'
]);

const EXCLUDED_EXTENSIONS = new Set(['.map', '.zip', '.crx', '.pem', '.md', '.sh', '.ps1', '.mp4', '.webm']);

const THIRD_PARTY_MINIFIED = new Set([
  'lib/DOMPurify.min.js',
  'lib/fabric.min.js',
  'lib/html2canvas.min.js',
  'preact-modules/lib/d3.min.js',
  'preact-modules/lib/topojson-client.umd.js',
  'preact-modules/lib/preact.module.js',
  'preact-modules/lib/preact-hooks.module.js',
  'preact-modules/lib/htm.module.js'
]);

function fail(msg) {
  console.error(`[FAIL] ${msg}`);
  process.exitCode = 1;
}

function pass(msg) {
  console.log(`[PASS] ${msg}`);
}

function collectPackagedFiles(dir, relBase = '', out = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name) || entry.name.startsWith('.')) continue;
      collectPackagedFiles(full, rel, out);
    } else {
      if (EXCLUDED_FILES.has(entry.name) || entry.name.startsWith('.')) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (EXCLUDED_EXTENSIONS.has(ext)) continue;
      out.push({ rel, full });
    }
  }
  return out;
}

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  const sig = buf.subarray(0, 8).toString('hex');
  if (sig !== '89504e470d0a1a0a') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

// Pure-Node POSIX ZIP writer (always uses '/' separators required by Chrome Web Store)
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function writeZip(entries, outputPath) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  const now = new Date();
  const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | ((now.getSeconds() >> 1) & 0x1f);
  const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) | (((now.getMonth() + 1) & 0x0f) << 5) | (now.getDate() & 0x1f);

  for (const { rel, full } of entries) {
    const namePosix = rel.replace(/\\/g, '/');
    const nameBuf = Buffer.from(namePosix, 'utf8');
    const raw = fs.readFileSync(full);
    const compressed = zlib.deflateRawSync(raw, { level: 9 });
    const useDeflate = compressed.length < raw.length;
    const data = useDeflate ? compressed : raw;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(raw);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(data.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, data);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(0x0314, 4); // Unix + version 2.0
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(data.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + data.length;
  }

  const centralSize = centralParts.reduce((acc, b) => acc + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, Buffer.concat([...localParts, ...centralParts, eocd]));
}

function main() {
  console.log('=== Pena Chrome Web Store Pre-Flight Audit & Packager ===\n');

  const manifestPath = path.join(ROOT_DIR, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  // 1. Manifest structure checks
  if (manifest.manifest_version !== 3) fail(`Expected manifest_version 3, got ${manifest.manifest_version}`);
  else pass('Manifest V3 verified');

  if (!/^\d+\.\d+\.\d+(\.\d+)?$/.test(manifest.version || '')) fail(`Invalid manifest version: ${manifest.version}`);
  else pass(`Manifest version valid: ${manifest.version}`);

  if (!manifest.name || manifest.name.length > 75) fail(`Name missing or >75 chars (${manifest.name?.length})`);
  else pass(`Manifest name (${manifest.name.length}/75 chars): "${manifest.name}"`);

  if (!manifest.description || manifest.description.length > 132) fail(`Description missing or >132 chars (${manifest.description?.length})`);
  else pass(`Manifest description (${manifest.description.length}/132 chars)`);

  if ('update_url' in manifest) fail('manifest.json contains update_url (must be removed for Chrome Web Store)');
  else pass('No update_url in manifest.json');

  if ('key' in manifest) fail('manifest.json contains development key (remove before CWS upload)');
  else pass('No dev key in manifest.json');

  const cspExt = manifest.content_security_policy?.extension_pages || '';
  const requiredCspTokens = [
    "script-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "connect-src 'self' data: blob:",
    "form-action 'none'",
    "frame-ancestors 'none'"
  ];
  const missingCspTokens = requiredCspTokens.filter((tok) => !cspExt.includes(tok));
  if (missingCspTokens.length > 0) {
    fail(`Missing strict content_security_policy.extension_pages directives (${missingCspTokens.join(', ')}) in manifest.json: "${cspExt}"`);
  } else {
    pass('Explicit strict outbound-blocked MV3 content_security_policy verified');
  }

  const warEntries = manifest.web_accessible_resources || [];
  const badWar = warEntries.some((entry) =>
    !entry.use_dynamic_url || (entry.resources || []).some((r) => r.endsWith('.js') || r.endsWith('.json'))
  );
  if (warEntries.length === 0 || badWar) {
    fail('web_accessible_resources must expose only minimal non-JS static assets with use_dynamic_url: true');
  } else {
    pass('Minimal web_accessible_resources verified (0 JS/JSON files exposed, use_dynamic_url enabled)');
  }

  // 2. Icon file & dimension checks
  const iconSets = [manifest.icons || {}, manifest.action?.default_icon || {}];
  let iconsOk = true;
  for (const set of iconSets) {
    for (const [sizeStr, relIcon] of Object.entries(set)) {
      const expected = Number(sizeStr);
      const fullIcon = path.join(ROOT_DIR, relIcon);
      if (!fs.existsSync(fullIcon)) {
        fail(`Missing icon file: ${relIcon}`);
        iconsOk = false;
        continue;
      }
      const dims = readPngDimensions(fullIcon);
      if (!dims || dims.width !== expected || dims.height !== expected) {
        fail(`Icon ${relIcon} dimensions ${dims ? `${dims.width}x${dims.height}` : 'invalid'} != ${expected}x${expected}`);
        iconsOk = false;
      }
    }
  }
  if (iconsOk) pass('All manifest icons exist with exact PNG dimensions (16x16, 48x48, 128x128)');

  // 3. Verify all manifest-referenced files exist
  const referencedFiles = [
    manifest.background?.service_worker,
    manifest.action?.default_popup,
    manifest.side_panel?.default_path,
    ...(manifest.content_scripts || []).flatMap((cs) => [...(cs.js || []), ...(cs.css || [])])
  ].filter(Boolean);

  let refsOk = true;
  for (const rel of referencedFiles) {
    if (!fs.existsSync(path.join(ROOT_DIR, rel))) {
      fail(`Manifest references missing file: ${rel}`);
      refsOk = false;
    }
  }
  if (refsOk) pass(`All ${referencedFiles.length} manifest-referenced script/HTML/CSS paths exist`);

  // 3B. Verify per-tab content-script payload budget (< 1150 KB, down ~500 KB from 1591 KB) & zero heavy/legacy eager scripts
  const csFiles = (manifest.content_scripts || []).flatMap((cs) => [...(cs.js || []), ...(cs.css || [])]);
  const csBytes = csFiles.reduce((sum, rel) => {
    const p = path.join(ROOT_DIR, rel);
    return sum + (fs.existsSync(p) ? fs.statSync(p).size : 0);
  }, 0);
  const forbiddenEager = [
    'lib/fabric.min.js',
    'modules/dataMigration.js',
    'modules/storageQuotaManager.js',
    'modules/highlightsSidepanel.js',
    'modules/passageDiff.js'
  ].filter((rel) => csFiles.includes(rel));
  if (forbiddenEager.length > 0) {
    fail(`Heavy/legacy scripts eagerly injected in content_scripts: ${forbiddenEager.join(', ')}`);
  } else if (csBytes >= 1150 * 1024) {
    fail(`Per-tab content_scripts payload exceeds 1150 KB budget: ${(csBytes / 1024).toFixed(1)} KB`);
  } else {
    pass(`Per-tab content_scripts payload within zero-footprint budget (${(csBytes / 1024).toFixed(1)} KB < 1150 KB, ${csFiles.length} files)`);
  }

  // 4. Verify CHROMEWEBSTORE.md documents every permission + host_permission
  const cwsDocPath = path.join(ROOT_DIR, 'CHROMEWEBSTORE.md');
  if (!fs.existsSync(cwsDocPath)) {
    fail('Missing CHROMEWEBSTORE.md');
  } else {
    const cwsText = fs.readFileSync(cwsDocPath, 'utf8');
    const allPerms = [...(manifest.permissions || []), ...(manifest.host_permissions || [])];
    const missingPerms = allPerms.filter((p) => !cwsText.includes(`\`${p}\``));
    if (missingPerms.length > 0) {
      fail(`CHROMEWEBSTORE.md missing justifications for: ${missingPerms.join(', ')}`);
    } else {
      pass(`CHROMEWEBSTORE.md documents all ${allPerms.length} permissions & host_permissions`);
    }
    if (!cwsText.includes(manifest.name)) {
      fail('CHROMEWEBSTORE.md extension name does not match manifest.json');
    } else {
      pass('CHROMEWEBSTORE.md extension name matches manifest.json');
    }
  }

  // 5. Collect files for ZIP & audit CSP / remote code / dynamic script injection / JS syntax
  const files = collectPackagedFiles(ROOT_DIR);
  const contentScriptSet = new Set((manifest.content_scripts || []).flatMap((cs) => cs.js || []));
  let cspOk = true;
  let remoteOk = true;
  let zeroFetchOk = true;
  let syntaxOk = true;
  let mainWorldOk = true;
  let staleCopyOk = true;
  let totalRawBytes = 0;

  for (const { rel, full } of files) {
    const stat = fs.statSync(full);
    totalRawBytes += stat.size;

    if (rel.endsWith('.html')) {
      const htmlSrc = fs.readFileSync(full, 'utf8');
      if (/<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?\S[\s\S]*?<\/script>/i.test(htmlSrc)) {
        fail(`Inline <script> detected in ${rel}`);
        cspOk = false;
      }
      if (/\son(?:click|change|input|load|error|submit|keydown|keyup|mousedown|mouseover)\s*=/i.test(htmlSrc)) {
        fail(`Inline event handler attribute detected in ${rel}`);
        cspOk = false;
      }
      if (/Google Drive/i.test(htmlSrc)) {
        fail(`Stale "Google Drive" mention detected in packaged HTML: ${rel}`);
        staleCopyOk = false;
      }
    }

    if ((rel.endsWith('.js') || rel.endsWith('.html')) && !THIRD_PARTY_MINIFIED.has(rel)) {
      const src = fs.readFileSync(full, 'utf8');
      if (/(?:esm\.sh|unpkg\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|graph\.microsoft\.com|googleapis\.com\/drive)/i.test(src)) {
        fail(`Remote CDN or legacy cloud URL detected in ${rel}`);
        remoteOk = false;
      }
      if (/\beval\s*\(|new\s+Function\s*\(/.test(src)) {
        fail(`Dynamic code execution (eval/new Function) detected in ${rel}`);
        cspOk = false;
      }
      if (rel.endsWith('.js')) {
        const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
        if (/\bfetch\s*\(/.test(codeOnly)) {
          fail(`Raw fetch() call detected in packaged first-party script: ${rel}`);
          zeroFetchOk = false;
        }
      }
      if (contentScriptSet.has(rel) && /createElement\s*\(\s*['"]script['"]\s*\)/.test(src) && /new\s+Blob|createObjectURL|\bimport\s*\(/.test(src)) {
        fail(`Dynamic Main-World script injection detected in content script: ${rel}`);
        mainWorldOk = false;
      }
    }

    if (rel.endsWith('.js') && !THIRD_PARTY_MINIFIED.has(rel)) {
      try {
        execFileSync(process.execPath, ['--check', full], { stdio: 'pipe' });
      } catch (err) {
        fail(`JS syntax error in ${rel}: ${err.stderr?.toString() || err.message}`);
        syntaxOk = false;
      }
    }
  }

  const bgSrc = fs.readFileSync(path.join(ROOT_DIR, 'background.js'), 'utf8');
  if (!bgSrc.includes('isAllowedTabUrl') || !bgSrc.includes('chrome.runtime.id')) {
    fail('background.js missing isAllowedTabUrl or sender.id boundary guard');
  } else {
    pass('Service Worker message & URL protocol boundaries verified (sender.id + isAllowedTabUrl)');
  }

  if (cspOk) pass('Strict MV3 CSP check passed (0 inline scripts, 0 inline handlers, 0 eval/Function)');
  if (mainWorldOk) pass('Zero Main-World dynamic Blob <script> injections in content scripts');
  if (staleCopyOk) pass('Zero stale cloud backup claims in packaged HTML pages');
  if (remoteOk) pass('Zero remote CDN scripts or legacy cloud URLs in packaged files');
  if (zeroFetchOk) pass('Zero raw fetch() calls in packaged first-party JS files');
  if (syntaxOk) pass('All packaged first-party JS files passed node --check');

  if (process.exitCode && process.exitCode !== 0) {
    console.error('\nPre-flight audit failed. Aborting ZIP generation.');
    return;
  }

  // 6. Write clean POSIX ZIP archive
  const zipName = `pena-v${manifest.version}.zip`;
  const zipPath = path.join(DIST_DIR, zipName);
  writeZip(files, zipPath);

  const zipSize = fs.statSync(zipPath).size;
  const maxBytes = 20 * 1024 * 1024;
  if (zipSize > maxBytes) {
    fail(`ZIP unexpectedly large: ${(zipSize / 1024 / 1024).toFixed(2)} MB`);
  } else {
    pass(`Packaged ${files.length} files -> dist/${zipName} (${(zipSize / 1024).toFixed(1)} KB compressed, ${(totalRawBytes / 1024).toFixed(1)} KB raw)`);
  }
}

main();
