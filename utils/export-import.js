/**
 * Pena Full-Workspace Export & Import Utility
 *
 * Exports and imports ALL Pena workspace entities cleanly:
 *   - Page Notes (notes_map)
 *   - Highlights & Attached Notes (exl_highlights_* + LocalDb)
 *   - Sticky Notes (exl_notes_* + LocalDb)
 *   - Multi-Layer Definitions & Active Layers (exl_layers_*, exl_active_layer_*)
 *   - Bookmarks & Collections (exl_bookmarks_v1, exl_bookmark_collections_v1, legacy keys + LocalDb)
 *   - Screenshots (exl_screenshots_v1_*)
 *   - Recordings Metadata (exl_recordings_v1_*; binary video blobs excluded from JSON exports)
 *   - World Clock, Site Rules & Synced UI Preferences (chrome.storage.sync)
 *
 * Backward-compatible on import with:
 *   - pena-workspace-v2 JSON backups
 *   - legacy LocalDb.exportEntities() JSON ({ version, stores })
 *   - legacy Smart Notes JSON ({ "https://...": [ ... ] })
 *   - Markdown (.md), Text (.txt), and XML (.xml) backups
 */
const ExportImport = (function () {
  'use strict';

  const SCHEMA_ID = 'pena-workspace-v2';

  function getTodayStamp() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function stripHtmlText(html) {
    if (!html) return '';
    try {
      const div = document.createElement('div');
      div.innerHTML = String(html);
      return (div.textContent || div.innerText || '').trim();
    } catch (_) {
      return String(html).replace(/<[^>]+>/g, ' ').trim();
    }
  }

  function extractUrlFromKey(key, prefix) {
    const m = String(key || '').match(/(https?:\/\/.+|file:\/\/.+|chrome-extension:\/\/.+)$/);
    if (m) return m[1];
    return String(key || '').replace(new RegExp(`^${prefix}(?:v\\d+_[a-zA-Z0-9_-]+_)?`), '');
  }

  function extractLayerIdFromKey(key, prefix) {
    const m = String(key || '').match(new RegExp(`^${prefix}v\\d+_([^_]+(?:_[^_]+)*?)_(?:https?:\\/\\/|file:\\/\\/|chrome-extension:\\/\\/)`));
    return m ? m[1] : 'default';
  }

  function getSafeLocalAll() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get(null, (res) => {
          if (chrome.runtime?.lastError) {
            resolve({});
            return;
          }
          resolve(res || {});
        });
      } catch (_) {
        resolve({});
      }
    });
  }

  function getSafeSyncAll() {
    return new Promise((resolve) => {
      try {
        if (!chrome.storage?.sync) {
          resolve({});
          return;
        }
        chrome.storage.sync.get(null, (res) => {
          if (chrome.runtime?.lastError) {
            resolve({});
            return;
          }
          resolve(res || {});
        });
      } catch (_) {
        resolve({});
      }
    });
  }

  function setSafeLocal(payload) {
    return new Promise((resolve) => {
      if (!payload || !Object.keys(payload).length) {
        resolve();
        return;
      }
      try {
        chrome.storage.local.set(payload, () => resolve());
      } catch (_) {
        resolve();
      }
    });
  }

  function setSafeSync(payload) {
    return new Promise((resolve) => {
      if (!payload || !Object.keys(payload).length || !chrome.storage?.sync) {
        resolve();
        return;
      }
      try {
        chrome.storage.sync.set(payload, () => resolve());
      } catch (_) {
        resolve();
      }
    });
  }

  function isExportableLocalKey(key) {
    if (!key) return false;
    if (key.startsWith('penaPending')) return false;
    return (
      key === 'notes_map' ||
      key === 'pena_worldclock' ||
      key.startsWith('exl_') ||
      key.startsWith('pena_')
    );
  }

  /**
   * Gather the entire Pena workspace from chrome.storage.local, chrome.storage.sync, and LocalDb.
   */
  async function buildWorkspaceExport() {
    const [allLocal, allSync] = await Promise.all([getSafeLocalAll(), getSafeSyncAll()]);

    let dbExport = null;
    if (typeof LocalDb !== 'undefined' && typeof LocalDb.exportEntities === 'function') {
      try {
        dbExport = await LocalDb.exportEntities();
      } catch (_) {
        dbExport = null;
      }
    }

    // 1. Page Notes (notes_map)
    const notesMap = (allLocal.notes_map && typeof allLocal.notes_map === 'object')
      ? allLocal.notes_map
      : {};

    // 2. Highlights (deduplicated across chrome.storage.local + LocalDb)
    const highlightsById = new Map();
    const addHighlight = (h, fallbackUrl, storageKey, fallbackId) => {
      if (!h || typeof h !== 'object') return;
      const pageUrl = h.pageUrl || h.url || fallbackUrl || '';
      const id = h.id || fallbackId || `${pageUrl}::${(h.text || '').slice(0, 48)}::${h.timestamp || h.createdAt || 0}`;
      const layerId = h.layerId || (storageKey ? extractLayerIdFromKey(storageKey, 'exl_highlights_') : 'default') || 'default';
      if (!highlightsById.has(id)) {
        highlightsById.set(id, { ...h, id, pageUrl, layerId, storageKey: storageKey || h.storageKey || '' });
      } else {
        const cur = highlightsById.get(id);
        if (storageKey && !cur.storageKey) cur.storageKey = storageKey;
        if (h.note && !cur.note) cur.note = h.note;
      }
    };

    if (Array.isArray(dbExport?.stores?.highlights)) {
      dbExport.stores.highlights.forEach((h) => addHighlight(h, h.pageUrl || h.url, '', h.id));
    }
    Object.entries(allLocal).forEach(([key, val]) => {
      if (!key.startsWith('exl_highlights_') || key === 'exl_highlighter_storage_version') return;
      const fallbackUrl = extractUrlFromKey(key, 'exl_highlights_');
      if (Array.isArray(val)) {
        val.forEach((h, i) => addHighlight(h, fallbackUrl, key, h?.id || `${key}_${i}`));
      } else if (val && typeof val === 'object') {
        Object.entries(val).forEach(([k, h]) => addHighlight(h, fallbackUrl, key, h?.id || k));
      }
    });

    // 3. Sticky Notes (deduplicated across chrome.storage.local + LocalDb)
    const stickiesById = new Map();
    const addSticky = (n, fallbackUrl, storageKey, fallbackId) => {
      if (!n || typeof n !== 'object') return;
      const pageUrl = n.pageUrl || n.url || fallbackUrl || '';
      const id = n.id || fallbackId || `${pageUrl}::${n.timestamp || n.createdAt || 0}`;
      const layerId = n.layerId || (storageKey ? extractLayerIdFromKey(storageKey, 'exl_notes_') : 'default') || 'default';
      if (!stickiesById.has(id)) {
        stickiesById.set(id, { ...n, id, pageUrl, layerId, storageKey: storageKey || n.storageKey || '' });
      } else {
        const cur = stickiesById.get(id);
        if (storageKey && !cur.storageKey) cur.storageKey = storageKey;
      }
    };

    if (Array.isArray(dbExport?.stores?.notes)) {
      dbExport.stores.notes.forEach((n) => addSticky(n, n.pageUrl || n.url, '', n.id));
    }
    Object.entries(allLocal).forEach(([key, val]) => {
      if (!key.startsWith('exl_notes_') || key === 'exl_notes_storage_version') return;
      const fallbackUrl = extractUrlFromKey(key, 'exl_notes_');
      if (Array.isArray(val)) {
        val.forEach((n, i) => addSticky(n, fallbackUrl, key, n?.id || `${key}_${i}`));
      } else if (val && typeof val === 'object') {
        Object.entries(val).forEach(([k, n]) => addSticky(n, fallbackUrl, key, n?.id || k));
      }
    });

    // 4. Layers
    const layers = {};
    const activeLayers = {};
    Object.entries(allLocal).forEach(([key, val]) => {
      if (key.startsWith('exl_layers_')) {
        layers[key] = val;
      } else if (key.startsWith('exl_active_layer_')) {
        activeLayers[key] = val;
      }
    });

    // 5. Bookmarks & Collections (deduplicated across v1, legacy, and LocalDb)
    const collectionsById = new Map();
    const addCol = (c, fallbackId) => {
      if (!c || typeof c !== 'object') return;
      const id = c.id || fallbackId;
      if (!id) return;
      const existing = collectionsById.get(id);
      const mergedIds = Array.from(new Set([
        ...(Array.isArray(existing?.bookmarkIds) ? existing.bookmarkIds : []),
        ...(Array.isArray(c.bookmarkIds) ? c.bookmarkIds : [])
      ]));
      collectionsById.set(id, { ...(existing || {}), ...c, id, bookmarkIds: mergedIds });
    };
    if (Array.isArray(dbExport?.stores?.collections)) {
      dbExport.stores.collections.forEach((c) => addCol(c, c?.id));
    }
    [allLocal.exl_bookmark_collections, allLocal.exl_bookmark_collections_v1].forEach((src) => {
      if (Array.isArray(src)) src.forEach((c) => addCol(c, c?.id));
      else if (src && typeof src === 'object') Object.entries(src).forEach(([k, c]) => addCol(c, k));
    });

    const bookmarksById = new Map();
    const addBm = (b, fallbackId) => {
      if (!b || typeof b !== 'object') return;
      const id = b.id || fallbackId;
      if (!id) return;
      bookmarksById.set(id, { ...(bookmarksById.get(id) || {}), ...b, id });
    };
    if (Array.isArray(dbExport?.stores?.bookmarks)) {
      dbExport.stores.bookmarks.forEach((b) => addBm(b, b?.id));
    }
    [allLocal.exl_bookmarks, allLocal.exl_bookmarks_v1].forEach((src) => {
      if (Array.isArray(src)) src.forEach((b) => addBm(b, b?.id));
      else if (src && typeof src === 'object') Object.entries(src).forEach(([k, b]) => addBm(b, k));
    });

    // 6. Screenshots & Recordings Metadata (exclude binary video blobs per MV3/LocalDb spec)
    const screenshots = [];
    const recordingsMeta = [];
    Object.entries(allLocal).forEach(([key, val]) => {
      if (key.startsWith('exl_screenshots_v1_') && val && typeof val === 'object') {
        screenshots.push({ ...val, storageKey: key });
      } else if (key.startsWith('exl_recordings_v1_') && val && typeof val === 'object') {
        const { dataUrl: _omitDataUrl, ...metaOnly } = val;
        recordingsMeta.push({ ...metaOnly, storageKey: key });
      }
    });

    // 7. Full snapshot of Pena chrome.storage.local keys for lossless restore
    const storageLocal = {};
    Object.entries(allLocal).forEach(([key, val]) => {
      if (!isExportableLocalKey(key)) return;
      if (key.startsWith('exl_recordings_v1_')) return; // Binary video blobs aren't exported in JSON
      storageLocal[key] = val;
    });

    const notesCount = Object.values(notesMap).reduce((sum, list) => sum + (Array.isArray(list) ? list.length : 0), 0);
    const highlights = Array.from(highlightsById.values());
    const stickyNotes = Array.from(stickiesById.values());
    const bookmarks = Array.from(bookmarksById.values());
    const bookmarkCollections = Array.from(collectionsById.values());

    let extVersion = '1.0.0';
    try {
      extVersion = chrome.runtime?.getManifest?.()?.version || '1.0.0';
    } catch (_) {}

    return {
      schema: SCHEMA_ID,
      version: extVersion,
      exportedAt: new Date().toISOString(),
      exportedAtMs: Date.now(),
      summary: {
        notes: notesCount,
        highlights: highlights.length,
        stickyNotes: stickyNotes.length,
        bookmarks: bookmarks.length,
        collections: bookmarkCollections.length,
        layers: Object.keys(layers).length,
        screenshots: screenshots.length,
        recordingsMetaOnly: recordingsMeta.length
      },
      data: {
        notesMap,
        highlights,
        stickyNotes,
        layers,
        activeLayers,
        bookmarks,
        bookmarkCollections,
        screenshots,
        recordingsMeta,
        worldClock: allLocal.pena_worldclock || null
      },
      storageLocal,
      storageSync: allSync,
      localDbStores: dbExport?.stores || null
    };
  }

  // --- EXPORT FUNCTIONS ---

  async function exportJSON() {
    const payload = await buildWorkspaceExport();
    const jsonText = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonText], { type: 'application/json' });
    downloadFile(blob, `pena_workspace_backup_${getTodayStamp()}.json`);
    return payload;
  }

  async function exportMarkdown() {
    const payload = await buildWorkspaceExport();
    const { notesMap, highlights, stickyNotes, bookmarks, bookmarkCollections } = payload.data;
    const colNameMap = new Map(bookmarkCollections.map((c) => [c.id, c.name]));

    let md = `# Pena Workspace Export\n\n`;
    md += `*Exported: ${new Date(payload.exportedAtMs).toLocaleString()} · v${payload.version}*\n\n`;

    // Page Notes (also compatible with legacy parseMarkdown)
    const noteUrls = Object.keys(notesMap);
    if (noteUrls.length > 0) {
      md += `## Page Notes\n\n`;
      for (const [url, notes] of Object.entries(notesMap)) {
        if (!Array.isArray(notes) || !notes.length) continue;
        md += `## URL: ${url}\n\n`;
        notes.forEach((note) => {
          md += `### ${note.title || 'Untitled Note'}\n`;
          md += `*Created: ${new Date(note.createdAt || Date.now()).toLocaleString()}*\n\n`;
          md += `${note.content || ''}\n\n---\n\n`;
        });
      }
    }

    // Highlights
    if (highlights.length > 0) {
      md += `## Highlights (${highlights.length})\n\n`;
      highlights.forEach((h) => {
        const tag = h.intent === 'censor' ? '[Censored]' : `[Layer: ${h.layerId || 'default'}]`;
        md += `- ${tag} "${h.text || ''}"\n`;
        if (h.note) md += `  - Note: ${h.note}\n`;
        if (h.pageUrl) md += `  - URL: ${h.pageUrl}\n`;
      });
      md += '\n';
    }

    // Sticky Notes
    if (stickyNotes.length > 0) {
      md += `## Sticky Notes (${stickyNotes.length})\n\n`;
      stickyNotes.forEach((s) => {
        const body = stripHtmlText(s.html || s.content || s.text || '');
        md += `### ${s.title || 'Sticky Note'}\n`;
        if (s.pageUrl) md += `*Page: ${s.pageUrl} · Layer: ${s.layerId || 'default'}*\n\n`;
        md += `${body}\n\n---\n\n`;
      });
    }

    // Bookmarks
    if (bookmarks.length > 0) {
      md += `## Bookmarks (${bookmarks.length})\n\n`;
      bookmarks.forEach((b) => {
        const col = colNameMap.get(b.collectionId) || 'General';
        md += `- [${b.title || b.url}](${b.url || ''}) *(${col})*`;
        if (b.description) md += ` — ${b.description}`;
        md += '\n';
      });
      md += '\n';
    }

    const blob = new Blob([md], { type: 'text/markdown' });
    downloadFile(blob, `pena_workspace_backup_${getTodayStamp()}.md`);
    return md;
  }

  async function exportText() {
    const payload = await buildWorkspaceExport();
    const { notesMap, highlights, stickyNotes, bookmarks, bookmarkCollections } = payload.data;
    const colNameMap = new Map(bookmarkCollections.map((c) => [c.id, c.name]));

    let txt = `PENA WORKSPACE EXPORT\n=====================\nExported: ${new Date(payload.exportedAtMs).toLocaleString()}\n\n`;

    for (const [url, notes] of Object.entries(notesMap)) {
      if (!Array.isArray(notes) || !notes.length) continue;
      txt += `URL: ${url}\n----------------------------------------\n`;
      notes.forEach((note) => {
        txt += `Title: ${note.title || 'Untitled Note'}\n`;
        txt += `Date: ${new Date(note.createdAt || Date.now()).toLocaleString()}\n`;
        txt += `Content:\n${note.content || ''}\n\n`;
        txt += `-------------------\n\n`;
      });
    }

    if (highlights.length > 0) {
      txt += `HIGHLIGHTS (${highlights.length})\n----------------------------------------\n`;
      highlights.forEach((h) => {
        txt += `• "${h.text || ''}" (${h.pageUrl || ''})\n`;
        if (h.note) txt += `  Note: ${h.note}\n`;
      });
      txt += '\n';
    }

    if (stickyNotes.length > 0) {
      txt += `STICKY NOTES (${stickyNotes.length})\n----------------------------------------\n`;
      stickyNotes.forEach((s) => {
        const body = stripHtmlText(s.html || s.content || s.text || '');
        txt += `• ${s.title || 'Sticky Note'} (${s.pageUrl || ''})\n  ${body}\n\n`;
      });
    }

    if (bookmarks.length > 0) {
      txt += `BOOKMARKS (${bookmarks.length})\n----------------------------------------\n`;
      bookmarks.forEach((b) => {
        const col = colNameMap.get(b.collectionId) || 'General';
        txt += `• [${col}] ${b.title || b.url} — ${b.url || ''}\n`;
        if (b.description) txt += `  ${b.description}\n`;
      });
      txt += '\n';
    }

    const blob = new Blob([txt], { type: 'text/plain' });
    downloadFile(blob, `pena_workspace_backup_${getTodayStamp()}.txt`);
    return txt;
  }

  async function exportXML() {
    const payload = await buildWorkspaceExport();
    const { notesMap, highlights, stickyNotes, bookmarks } = payload.data;

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<penaWorkspace version="${escapeXML(payload.version)}" exportedAt="${escapeXML(payload.exportedAt)}">\n`;

    xml += `  <notes>\n`;
    for (const [url, notes] of Object.entries(notesMap)) {
      if (!Array.isArray(notes) || !notes.length) continue;
      xml += `    <url location="${escapeXML(url)}">\n`;
      notes.forEach((note) => {
        xml += `      <note id="${escapeXML(note.id || '')}">\n`;
        xml += `        <title>${escapeXML(note.title || '')}</title>\n`;
        xml += `        <content>${escapeXML(note.content || '')}</content>\n`;
        xml += `        <createdAt>${note.createdAt || Date.now()}</createdAt>\n`;
        xml += `        <updatedAt>${note.updatedAt || Date.now()}</updatedAt>\n`;
        xml += `      </note>\n`;
      });
      xml += `    </url>\n`;
    }
    xml += `  </notes>\n`;

    xml += `  <highlights>\n`;
    highlights.forEach((h) => {
      xml += `    <highlight id="${escapeXML(h.id || '')}" layerId="${escapeXML(h.layerId || 'default')}" url="${escapeXML(h.pageUrl || '')}">\n`;
      xml += `      <text>${escapeXML(h.text || '')}</text>\n`;
      xml += `      <note>${escapeXML(h.note || '')}</note>\n`;
      xml += `    </highlight>\n`;
    });
    xml += `  </highlights>\n`;

    xml += `  <stickyNotes>\n`;
    stickyNotes.forEach((s) => {
      xml += `    <stickyNote id="${escapeXML(s.id || '')}" layerId="${escapeXML(s.layerId || 'default')}" url="${escapeXML(s.pageUrl || '')}">\n`;
      xml += `      <title>${escapeXML(s.title || '')}</title>\n`;
      xml += `      <content>${escapeXML(stripHtmlText(s.html || s.content || s.text || ''))}</content>\n`;
      xml += `    </stickyNote>\n`;
    });
    xml += `  </stickyNotes>\n`;

    xml += `  <bookmarks>\n`;
    bookmarks.forEach((b) => {
      xml += `    <bookmark id="${escapeXML(b.id || '')}" collectionId="${escapeXML(b.collectionId || '')}">\n`;
      xml += `      <title>${escapeXML(b.title || '')}</title>\n`;
      xml += `      <url>${escapeXML(b.url || '')}</url>\n`;
      xml += `      <description>${escapeXML(b.description || '')}</description>\n`;
      xml += `    </bookmark>\n`;
    });
    xml += `  </bookmarks>\n`;

    xml += `</penaWorkspace>`;

    const blob = new Blob([xml], { type: 'application/xml' });
    downloadFile(blob, `pena_workspace_backup_${getTodayStamp()}.xml`);
    return xml;
  }

  function downloadFile(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // Defer object URL revocation so Chrome never aborts the download stream
    setTimeout(() => {
      try { URL.revokeObjectURL(url); } catch (_) {}
    }, 5000);
  }

  function escapeXML(str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/[<>&'"]/g, (c) => {
      switch (c) {
        case '<': return '&lt;';
        case '>': return '&gt;';
        case '&': return '&amp;';
        case "'": return '&apos;';
        case '"': return '&quot;';
        default: return c;
      }
    });
  }

  // --- IMPORT FUNCTIONS ---

  function mergeByIdArray(existing = [], incoming = []) {
    const byId = new Map();
    (Array.isArray(existing) ? existing : []).forEach((item) => {
      if (item && typeof item === 'object') {
        byId.set(item.id || JSON.stringify(item), item);
      }
    });
    (Array.isArray(incoming) ? incoming : []).forEach((item) => {
      if (item && typeof item === 'object') {
        const id = item.id || JSON.stringify(item);
        byId.set(id, { ...(byId.get(id) || {}), ...item });
      }
    });
    return Array.from(byId.values());
  }

  function mergeNotesMap(existing = {}, incoming = {}) {
    const merged = { ...(existing || {}) };
    Object.entries(incoming || {}).forEach(([url, list]) => {
      if (!Array.isArray(list)) return;
      merged[url] = mergeByIdArray(merged[url] || [], list);
    });
    return merged;
  }

  /**
   * Import any parsed JSON backup object (pena-workspace-v2, LocalDb stores, or legacy notes_map).
   */
  async function importJSONPayload(parsed) {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Invalid JSON backup structure.');
    }

    const existingLocal = await getSafeLocalAll();
    const localUpdates = {};
    const syncUpdates = {};
    const counts = { notes: 0, highlights: 0, stickyNotes: 0, bookmarks: 0, collections: 0, screenshots: 0, settings: 0 };

    // CASE 1: Pena Full Workspace Backup (pena-workspace-v2)
    if (parsed.schema === SCHEMA_ID || (parsed.data && typeof parsed.data === 'object' && (parsed.storageLocal || parsed.data.notesMap || parsed.data.highlights || parsed.data.bookmarks))) {
      // 1a. Merge lossless storageLocal snapshot keys first
      if (parsed.storageLocal && typeof parsed.storageLocal === 'object') {
        Object.entries(parsed.storageLocal).forEach(([key, val]) => {
          if (!isExportableLocalKey(key) || key.startsWith('exl_recordings_v1_')) return;
          if (key === 'notes_map') {
            localUpdates.notes_map = mergeNotesMap(existingLocal.notes_map, val);
          } else if (key === 'exl_bookmarks_v1' || key === 'exl_bookmarks') {
            const cur = { ...(existingLocal.exl_bookmarks_v1 || {}), ...(localUpdates.exl_bookmarks_v1 || {}) };
            if (Array.isArray(val)) {
              val.forEach((b) => { if (b?.id) cur[b.id] = b; });
            } else if (val && typeof val === 'object') {
              Object.entries(val).forEach(([k, b]) => { if (b && typeof b === 'object') cur[b.id || k] = { ...b, id: b.id || k }; });
            }
            localUpdates.exl_bookmarks_v1 = cur;
          } else if (key === 'exl_bookmark_collections_v1' || key === 'exl_bookmark_collections') {
            const cur = { ...(existingLocal.exl_bookmark_collections_v1 || {}), ...(localUpdates.exl_bookmark_collections_v1 || {}) };
            if (Array.isArray(val)) {
              val.forEach((c) => { if (c?.id) cur[c.id] = c; });
            } else if (val && typeof val === 'object') {
              Object.entries(val).forEach(([k, c]) => {
                if (!c || typeof c !== 'object') return;
                const cid = c.id || k;
                const prev = cur[cid];
                const mergedBmIds = Array.from(new Set([
                  ...(Array.isArray(prev?.bookmarkIds) ? prev.bookmarkIds : []),
                  ...(Array.isArray(c.bookmarkIds) ? c.bookmarkIds : [])
                ]));
                cur[cid] = { ...(prev || {}), ...c, id: cid, bookmarkIds: mergedBmIds };
              });
            }
            localUpdates.exl_bookmark_collections_v1 = cur;
          } else if (key.startsWith('exl_highlights_') && key !== 'exl_highlighter_storage_version') {
            if (Array.isArray(val)) {
              localUpdates[key] = mergeByIdArray(existingLocal[key] || [], val);
            } else if (val && typeof val === 'object') {
              localUpdates[key] = { ...(existingLocal[key] || {}), ...val };
            }
          } else if (key.startsWith('exl_notes_') && key !== 'exl_notes_storage_version') {
            if (Array.isArray(val)) {
              localUpdates[key] = mergeByIdArray(existingLocal[key] || [], val);
            } else if (val && typeof val === 'object') {
              localUpdates[key] = { ...(existingLocal[key] || {}), ...val };
            }
          } else if (key.startsWith('exl_layers_')) {
            localUpdates[key] = { ...(existingLocal[key] || {}), ...(val && typeof val === 'object' ? val : {}) };
          } else {
            localUpdates[key] = val;
          }
        });
      }

      // 1b. Merge structured data arrays/maps in case storageLocal was omitted or hand-edited
      const d = parsed.data || {};
      if (d.notesMap && typeof d.notesMap === 'object') {
        localUpdates.notes_map = mergeNotesMap(localUpdates.notes_map || existingLocal.notes_map, d.notesMap);
        counts.notes = Object.values(d.notesMap).reduce((s, arr) => s + (Array.isArray(arr) ? arr.length : 0), 0);
      }

      if (Array.isArray(d.highlights)) {
        counts.highlights = d.highlights.length;
        d.highlights.forEach((h) => {
          if (!h || !h.id) return;
          const layerId = h.layerId || 'default';
          const key = h.storageKey || (h.pageUrl ? `exl_highlights_v2_${layerId}_${h.pageUrl}` : '');
          if (!key) return;
          const cur = localUpdates[key] ?? existingLocal[key];
          if (Array.isArray(cur)) {
            localUpdates[key] = mergeByIdArray(cur, [h]);
          } else {
            localUpdates[key] = { ...(cur && typeof cur === 'object' ? cur : {}), [h.id]: h };
          }
        });
      }

      if (Array.isArray(d.stickyNotes)) {
        counts.stickyNotes = d.stickyNotes.length;
        d.stickyNotes.forEach((n) => {
          if (!n || !n.id) return;
          const layerId = n.layerId || 'default';
          const key = n.storageKey || (n.pageUrl ? `exl_notes_v2_${layerId}_${n.pageUrl}` : '');
          if (!key) return;
          const cur = localUpdates[key] ?? existingLocal[key];
          if (Array.isArray(cur)) {
            localUpdates[key] = mergeByIdArray(cur, [n]);
          } else {
            localUpdates[key] = { ...(cur && typeof cur === 'object' ? cur : {}), [n.id]: n };
          }
        });
      }

      if (Array.isArray(d.bookmarkCollections)) {
        counts.collections = d.bookmarkCollections.length;
        const cols = { ...(existingLocal.exl_bookmark_collections_v1 || {}), ...(localUpdates.exl_bookmark_collections_v1 || {}) };
        d.bookmarkCollections.forEach((c) => {
          if (!c || !c.id) return;
          const prev = cols[c.id];
          const mergedIds = Array.from(new Set([
            ...(Array.isArray(prev?.bookmarkIds) ? prev.bookmarkIds : []),
            ...(Array.isArray(c.bookmarkIds) ? c.bookmarkIds : [])
          ]));
          cols[c.id] = { ...(prev || {}), ...c, bookmarkIds: mergedIds };
        });
        localUpdates.exl_bookmark_collections_v1 = cols;
      }

      if (Array.isArray(d.bookmarks)) {
        counts.bookmarks = d.bookmarks.length;
        const bms = { ...(existingLocal.exl_bookmarks_v1 || {}), ...(localUpdates.exl_bookmarks_v1 || {}) };
        const cols = { ...(existingLocal.exl_bookmark_collections_v1 || {}), ...(localUpdates.exl_bookmark_collections_v1 || {}) };
        d.bookmarks.forEach((b) => {
          if (!b || !b.id) return;
          bms[b.id] = b;
          if (b.collectionId && cols[b.collectionId]) {
            const ids = Array.isArray(cols[b.collectionId].bookmarkIds) ? cols[b.collectionId].bookmarkIds : [];
            if (!ids.includes(b.id)) cols[b.collectionId].bookmarkIds = [...ids, b.id];
          }
        });
        localUpdates.exl_bookmarks_v1 = bms;
        if (Object.keys(cols).length) localUpdates.exl_bookmark_collections_v1 = cols;
      }

      if (Array.isArray(d.screenshots)) {
        counts.screenshots = d.screenshots.length;
        d.screenshots.forEach((s) => {
          if (!s || !s.id) return;
          const key = s.storageKey || `exl_screenshots_v1_${s.layerId || 'default'}_imported_${s.id}`;
          if (!localUpdates[key]) localUpdates[key] = s;
        });
      }

      if (d.worldClock && typeof d.worldClock === 'object') {
        localUpdates.pena_worldclock = d.worldClock;
      }

      // 1c. Restore chrome.storage.sync preferences
      if (parsed.storageSync && typeof parsed.storageSync === 'object') {
        Object.assign(syncUpdates, parsed.storageSync);
        counts.settings = Object.keys(parsed.storageSync).length;
      }

      // 1d. Also mirror into LocalDb if available
      if (typeof LocalDb !== 'undefined' && typeof LocalDb.importEntities === 'function' && parsed.localDbStores) {
        await LocalDb.importEntities({ version: 2, stores: parsed.localDbStores }, { merge: true }).catch(() => {});
      }

      await setSafeLocal(localUpdates);
      await setSafeSync(syncUpdates);
      await notifyOpenTabsOfImport();
      return { success: true, counts };
    }

    // CASE 2: Legacy LocalDb.exportEntities() format ({ version, stores: { ... } })
    if (parsed.stores && typeof parsed.stores === 'object') {
      if (typeof LocalDb !== 'undefined' && typeof LocalDb.importEntities === 'function') {
        await LocalDb.importEntities(parsed, { merge: true }).catch(() => {});
      }
      const { highlights = [], notes = [], bookmarks = [], collections = [] } = parsed.stores;
      highlights.forEach((h) => {
        if (!h || !h.id || !(h.pageUrl || h.url)) return;
        const url = h.pageUrl || h.url;
        const key = `exl_highlights_v2_${h.layerId || 'default'}_${url}`;
        const cur = localUpdates[key] ?? existingLocal[key];
        localUpdates[key] = Array.isArray(cur) ? mergeByIdArray(cur, [h]) : { ...(cur || {}), [h.id]: h };
        counts.highlights++;
      });
      notes.forEach((n) => {
        if (!n || !n.id || !(n.pageUrl || n.url)) return;
        const url = n.pageUrl || n.url;
        const key = `exl_notes_v2_${n.layerId || 'default'}_${url}`;
        const cur = localUpdates[key] ?? existingLocal[key];
        localUpdates[key] = Array.isArray(cur) ? mergeByIdArray(cur, [n]) : { ...(cur || {}), [n.id]: n };
        counts.stickyNotes++;
      });
      if (collections.length) {
        const cols = { ...(existingLocal.exl_bookmark_collections_v1 || {}) };
        collections.forEach((c) => { if (c?.id) { cols[c.id] = c; counts.collections++; } });
        localUpdates.exl_bookmark_collections_v1 = cols;
      }
      if (bookmarks.length) {
        const bms = { ...(existingLocal.exl_bookmarks_v1 || {}) };
        bookmarks.forEach((b) => { if (b?.id) { bms[b.id] = b; counts.bookmarks++; } });
        localUpdates.exl_bookmarks_v1 = bms;
      }
      await setSafeLocal(localUpdates);
      await notifyOpenTabsOfImport();
      return { success: true, counts };
    }

    // CASE 3: Legacy Smart Notes JSON ({ "https://...": [ { id, title, content } ] })
    const validNoteEntries = Object.entries(parsed).filter(([, v]) => Array.isArray(v));
    if (validNoteEntries.length === 0 && Object.keys(parsed).length === 0) {
      throw new Error('The selected JSON file is empty.');
    }
    const notesObj = Object.fromEntries(validNoteEntries);
    await mergeData(notesObj);
    counts.notes = validNoteEntries.reduce((s, [, arr]) => s + arr.length, 0);
    return { success: true, counts };
  }

  async function notifyOpenTabsOfImport() {
    try {
      if (!chrome.tabs?.query) return;
      const tabs = await chrome.tabs.query({});
      tabs.forEach((t) => {
        if (t.id && t.url && /^https?:\/\//.test(t.url)) {
          chrome.tabs.sendMessage(t.id, { action: 'penaWorkspaceImported' }).catch(() => {});
        }
      });
    } catch (_) {}
  }

  function formatImportSummary(counts) {
    if (!counts) return 'Import successful!';
    const parts = [];
    if (counts.notes) parts.push(`${counts.notes} note${counts.notes === 1 ? '' : 's'}`);
    if (counts.highlights) parts.push(`${counts.highlights} highlight${counts.highlights === 1 ? '' : 's'}`);
    if (counts.stickyNotes) parts.push(`${counts.stickyNotes} sticky note${counts.stickyNotes === 1 ? '' : 's'}`);
    if (counts.bookmarks) parts.push(`${counts.bookmarks} bookmark${counts.bookmarks === 1 ? '' : 's'}`);
    if (counts.collections) parts.push(`${counts.collections} collection${counts.collections === 1 ? '' : 's'}`);
    if (counts.screenshots) parts.push(`${counts.screenshots} screenshot${counts.screenshots === 1 ? '' : 's'}`);
    if (counts.settings) parts.push(`${counts.settings} setting${counts.settings === 1 ? '' : 's'}`);
    return parts.length ? `Imported ${parts.join(', ')}!` : 'Workspace backup imported!';
  }

  async function handleImport(file, { silent = false } = {}) {
    const text = await file.text();
    const type = (file.name.split('.').pop() || '').toLowerCase();

    try {
      if (type === 'json') {
        const parsed = JSON.parse(text);
        const res = await importJSONPayload(parsed);
        const message = formatImportSummary(res.counts);
        if (!silent) alert(message);
        return { success: true, message, counts: res.counts };
      }

      let importedNotesMap = {};
      if (type === 'xml') {
        importedNotesMap = parseXML(text);
      } else if (type === 'md') {
        importedNotesMap = parseMarkdown(text);
      } else if (type === 'txt') {
        importedNotesMap = parseText(text);
      } else {
        const msg = 'Unsupported file type. Use .json, .md, .txt, or .xml.';
        if (!silent) alert(msg);
        return { success: false, message: msg };
      }

      await mergeData(importedNotesMap);
      const notesCount = Object.values(importedNotesMap).reduce((s, arr) => s + (Array.isArray(arr) ? arr.length : 0), 0);
      const message = formatImportSummary({ notes: notesCount });
      if (!silent) alert(message);
      return { success: true, message, counts: { notes: notesCount } };
    } catch (e) {
      console.error('[ExportImport] Import failed:', e);
      const msg = 'Failed to import file: ' + (e?.message || 'Invalid format');
      if (!silent) alert(msg);
      return { success: false, message: msg };
    }
  }

  function parseXML(xmlText) {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlText, 'text/xml');
    const notesMap = {};

    const urlNodes = xmlDoc.getElementsByTagName('url');
    for (let i = 0; i < urlNodes.length; i++) {
      const urlNode = urlNodes[i];
      const location = urlNode.getAttribute('location');
      if (!location) continue;
      const noteNodes = urlNode.getElementsByTagName('note');
      notesMap[location] = [];

      for (let j = 0; j < noteNodes.length; j++) {
        const n = noteNodes[j];
        notesMap[location].push({
          id: n.getAttribute('id') || crypto.randomUUID(),
          title: n.getElementsByTagName('title')[0]?.textContent || '',
          content: n.getElementsByTagName('content')[0]?.textContent || '',
          createdAt: parseInt(n.getElementsByTagName('createdAt')[0]?.textContent, 10) || Date.now(),
          updatedAt: parseInt(n.getElementsByTagName('updatedAt')[0]?.textContent, 10) || Date.now()
        });
      }
    }
    return notesMap;
  }

  function parseMarkdown(mdText) {
    const notesMap = {};
    // Only parse the Page Notes / URL sections before Highlights/Sticky Notes/Bookmarks sections
    const pageNotesPart = mdText.split(/\n## (?:Highlights|Sticky Notes|Bookmarks)\b/)[0];
    const urlSections = pageNotesPart.split('## URL: ');

    for (let i = 1; i < urlSections.length; i++) {
      const section = urlSections[i];
      const urlEndIdx = section.indexOf('\n');
      if (urlEndIdx === -1) continue;
      const url = section.substring(0, urlEndIdx).trim();
      const content = section.substring(urlEndIdx).trim();
      notesMap[url] = [];

      const noteSections = content.split('### ');
      for (let j = 1; j < noteSections.length; j++) {
        const noteBlock = noteSections[j];
        const titleEndIdx = noteBlock.indexOf('\n');
        const title = titleEndIdx > -1 ? noteBlock.substring(0, titleEndIdx).trim() : noteBlock.trim();
        let body = titleEndIdx > -1 ? noteBlock.substring(titleEndIdx).trim() : '';

        const createdMatch = body.match(/\*Created: (.*)\*/);
        let createdAt = Date.now();
        if (createdMatch) {
          createdAt = new Date(createdMatch[1]).getTime() || Date.now();
          body = body.replace(createdMatch[0], '').trim();
        }
        body = body.replace(/---$/, '').trim();

        notesMap[url].push({
          id: crypto.randomUUID(),
          title,
          content: body,
          createdAt,
          updatedAt: Date.now()
        });
      }
    }
    return notesMap;
  }

  function parseText(txtText) {
    const notesMap = {};
    const pageNotesPart = txtText.split(/\n(?:HIGHLIGHTS|STICKY NOTES|BOOKMARKS) \(/)[0];
    const urlSections = pageNotesPart.split('URL: ');

    for (let i = 1; i < urlSections.length; i++) {
      const section = urlSections[i];
      const urlEndIdx = section.indexOf('\n');
      if (urlEndIdx === -1) continue;
      const url = section.substring(0, urlEndIdx).trim();
      const content = section.substring(urlEndIdx).trim();
      notesMap[url] = [];

      const noteSections = content.split('-------------------');
      for (let j = 0; j < noteSections.length; j++) {
        const noteBlock = noteSections[j].trim();
        if (!noteBlock) continue;

        const titleMatch = noteBlock.match(/Title: (.*)/);
        const dateMatch = noteBlock.match(/Date: (.*)/);
        const contentMatch = noteBlock.match(/Content:\n([\s\S]*)/);

        const title = titleMatch ? titleMatch[1].trim() : 'Untitled Note';
        const createdAt = dateMatch ? new Date(dateMatch[1]).getTime() || Date.now() : Date.now();
        const body = contentMatch ? contentMatch[1].trim() : '';

        notesMap[url].push({
          id: crypto.randomUUID(),
          title,
          content: body,
          createdAt,
          updatedAt: Date.now()
        });
      }
    }
    return notesMap;
  }

  async function mergeData(importedData) {
    const existing = typeof Storage !== 'undefined' && Storage.getAllNotes
      ? await Storage.getAllNotes()
      : ((await getSafeLocalAll()).notes_map || {});
    const merged = mergeNotesMap(existing, importedData);
    if (typeof Storage !== 'undefined' && Storage.setAllNotes) {
      await Storage.setAllNotes(merged);
    } else {
      await setSafeLocal({ notes_map: merged });
    }
  }

  return {
    SCHEMA_ID,
    buildWorkspaceExport,
    exportJSON,
    exportMarkdown,
    exportText,
    exportXML,
    downloadFile,
    escapeXML,
    handleImport,
    importJSONPayload,
    parseXML,
    parseMarkdown,
    parseText,
    mergeData
  };
})();
