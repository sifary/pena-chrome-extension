/**
 * LocalDb (v3)
 * Extension-origin IndexedDB persistence for shareable entities:
 * highlights, notes, bookmarks, collections, settings, recordings, and page_versions.
 * Provides CRUD helpers, per-site cleanup, storage metrics, and import/export.
 */

const LocalDb = (function() {
  'use strict';

  const DB_NAME = 'ExLibrisLocalDB';
  const DB_VERSION = 4;

  const STORES = {
    highlights: {
      keyPath: 'id',
      indexes: [
        { name: 'by_url', keyPath: 'pageUrl', options: { unique: false } },
        { name: 'by_layer', keyPath: 'layerId', options: { unique: false } },
        { name: 'by_updated', keyPath: 'updatedAt', options: { unique: false } }
      ]
    },
    notes: {
      keyPath: 'id',
      indexes: [
        { name: 'by_url', keyPath: 'pageUrl', options: { unique: false } },
        { name: 'by_updated', keyPath: 'updatedAt', options: { unique: false } }
      ]
    },
    bookmarks: {
      keyPath: 'id',
      indexes: [
        { name: 'by_url', keyPath: 'url', options: { unique: false } },
        { name: 'by_tag', keyPath: 'tags', options: { unique: false, multiEntry: true } },
        { name: 'by_updated', keyPath: 'updatedAt', options: { unique: false } }
      ]
    },
    collections: {
      keyPath: 'id',
      indexes: [
        { name: 'by_name', keyPath: 'name', options: { unique: false } },
        { name: 'by_updated', keyPath: 'updatedAt', options: { unique: false } }
      ]
    },
    settings: {
      keyPath: 'key',
      indexes: [
        { name: 'by_updated', keyPath: 'updatedAt', options: { unique: false } }
      ]
    },
    recordings: {
      keyPath: 'id',
      indexes: [
        { name: 'by_timestamp', keyPath: 'timestamp', options: { unique: false } }
      ]
    },
    page_versions: {
      keyPath: 'versionId',
      indexes: [
        { name: 'by_url', keyPath: 'pageUrl', options: { unique: false } },
        { name: 'by_domain', keyPath: 'domain', options: { unique: false } },
        { name: 'by_hash', keyPath: 'contentHash', options: { unique: false } },
        { name: 'by_capturedAt', keyPath: 'capturedAt', options: { unique: false } }
      ]
    },
    screenshot_drafts: {
      keyPath: 'id',
      indexes: [
        { name: 'by_timestamp', keyPath: 'timestamp', options: { unique: false } }
      ]
    }
  };

  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = () => {
        dbPromise = null;
        reject(request.error);
      };

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        Object.entries(STORES).forEach(([storeName, def]) => {
          if (!db.objectStoreNames.contains(storeName)) {
            const store = db.createObjectStore(storeName, { keyPath: def.keyPath });
            def.indexes.forEach((idx) => {
              store.createIndex(idx.name, idx.keyPath, idx.options);
            });
          }
        });
      };

      request.onsuccess = () => {
        resolve(request.result);
      };
    });

    return dbPromise;
  }

  function tx(storeName, mode = 'readonly') {
    return openDb().then((db) => db.transaction(storeName, mode).objectStore(storeName));
  }

  function toPromise(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function normalizeEntity(entity, defaults = {}) {
    const now = Date.now();
    return {
      ...defaults,
      ...entity,
      updatedAt: entity?.updatedAt || now
    };
  }

  async function put(storeName, entity) {
    const store = await tx(storeName, 'readwrite');
    const normalized = normalizeEntity(entity);
    return toPromise(store.put(normalized));
  }

  async function bulkPut(storeName, entities = []) {
    if (!Array.isArray(entities) || entities.length === 0) return;
    const store = await tx(storeName, 'readwrite');
    await Promise.all(entities.map((item) => toPromise(store.put(normalizeEntity(item)))));
  }

  async function get(storeName, id) {
    const store = await tx(storeName, 'readonly');
    return toPromise(store.get(id));
  }

  async function getAll(storeName) {
    const store = await tx(storeName, 'readonly');
    return toPromise(store.getAll());
  }

  async function getByIndex(storeName, indexName, queryValue) {
    const store = await tx(storeName, 'readonly');
    const index = store.index(indexName);
    return toPromise(index.getAll(queryValue));
  }

  async function deleteById(storeName, id) {
    const store = await tx(storeName, 'readwrite');
    return toPromise(store.delete(id));
  }

  async function clearStore(storeName) {
    const store = await tx(storeName, 'readwrite');
    return toPromise(store.clear());
  }

  function estimateRecordBytes(record) {
    if (!record) return 0;
    try {
      let bytes = 0;
      if (record.blob && typeof record.blob.size === 'number') {
        bytes += record.blob.size;
      }
      const copy = { ...record };
      delete copy.blob;
      bytes += JSON.stringify(copy).length * 2;
      return bytes;
    } catch (_) {
      return 0;
    }
  }

  async function getStorageMetrics() {
    const [highlights, pageVersions, recordings] = await Promise.all([
      getAll('highlights').catch(() => []),
      getAll('page_versions').catch(() => []),
      getAll('recordings').catch(() => [])
    ]);

    const byDomain = {};
    const addDomainBytes = (domain, bucket, bytes) => {
      const host = String(domain || 'other').replace(/^www\./, '').toLowerCase() || 'other';
      if (!byDomain[host]) {
        byDomain[host] = { domain: host, totalBytes: 0, pageVersionsCount: 0, highlightsCount: 0, recordingsCount: 0 };
      }
      byDomain[host].totalBytes += bytes;
      if (bucket === 'page_versions') byDomain[host].pageVersionsCount += 1;
      if (bucket === 'highlights') byDomain[host].highlightsCount += 1;
      if (bucket === 'recordings') byDomain[host].recordingsCount += 1;
    };

    let highlightsBytes = 0;
    for (const h of highlights) {
      const b = estimateRecordBytes(h);
      highlightsBytes += b;
      let host = h.domain || '';
      if (!host && h.pageUrl) {
        try { host = new URL(h.pageUrl).hostname; } catch (_) {}
      }
      addDomainBytes(host, 'highlights', b);
    }

    let pageVersionsBytes = 0;
    for (const pv of pageVersions) {
      const b = estimateRecordBytes(pv);
      pageVersionsBytes += b;
      addDomainBytes(pv.domain, 'page_versions', b);
    }

    let recordingsBytes = 0;
    for (const rec of recordings) {
      const b = estimateRecordBytes(rec);
      recordingsBytes += b;
      let host = '';
      if (rec.url) {
        try { host = new URL(rec.url).hostname; } catch (_) {}
      }
      addDomainBytes(host, 'recordings', b);
    }

    return {
      highlightsCount: highlights.length,
      highlightsBytes,
      pageVersionsCount: pageVersions.length,
      pageVersionsBytes,
      recordingsCount: recordings.length,
      recordingsBytes,
      byDomain
    };
  }

  async function deletePageVersionsByDomain(domain) {
    const normalized = String(domain || '').replace(/^www\./, '').toLowerCase();
    if (!normalized) return 0;
    const all = await getAll('page_versions');
    const targets = all.filter((v) => String(v.domain || '').replace(/^www\./, '').toLowerCase() === normalized);
    await Promise.all(targets.map((v) => deleteById('page_versions', v.versionId)));
    return targets.length;
  }

  async function exportEntities(storeNames = Object.keys(STORES).filter((n) => n !== 'recordings' && n !== 'screenshot_drafts')) {
    const payload = {};
    for (const name of storeNames) {
      if (!STORES[name]) continue;
      // eslint-disable-next-line no-await-in-loop
      payload[name] = await getAll(name);
    }
    return {
      version: DB_VERSION,
      exportedAt: Date.now(),
      stores: payload
    };
  }

  async function importEntities(json, { merge = true } = {}) {
    if (!json || typeof json !== 'object' || !json.stores) return false;
    const storeNames = Object.keys(STORES).filter((name) => json.stores[name]);

    for (const name of storeNames) {
      const records = Array.isArray(json.stores[name]) ? json.stores[name] : [];
      if (!merge) {
        // eslint-disable-next-line no-await-in-loop
        await clearStore(name);
      }
      // eslint-disable-next-line no-await-in-loop
      await bulkPut(name, records);
    }

    return true;
  }

  return {
    DB_VERSION,
    openDb,
    putHighlight: (entity) => put('highlights', entity),
    bulkPutHighlights: (entities) => bulkPut('highlights', entities),
    getHighlight: (id) => get('highlights', id),
    getAllHighlights: () => getAll('highlights'),
    getHighlightsByUrl: (url) => getByIndex('highlights', 'by_url', url),
    deleteHighlight: (id) => deleteById('highlights', id),

    putNote: (entity) => put('notes', entity),
    getNote: (id) => get('notes', id),
    getAllNotes: () => getAll('notes'),
    deleteNote: (id) => deleteById('notes', id),

    putBookmark: (entity) => put('bookmarks', entity),
    getBookmark: (id) => get('bookmarks', id),
    getAllBookmarks: () => getAll('bookmarks'),
    deleteBookmark: (id) => deleteById('bookmarks', id),

    putCollection: (entity) => put('collections', entity),
    getCollection: (id) => get('collections', id),
    getAllCollections: () => getAll('collections'),
    deleteCollection: (id) => deleteById('collections', id),

    putSetting: (entity) => put('settings', entity),
    getSetting: (key) => get('settings', key),
    getAllSettings: () => getAll('settings'),
    deleteSetting: (key) => deleteById('settings', key),

    saveRecordingBlob: (record) => put('recordings', record),
    getRecordingBlob: (id) => get('recordings', id),
    getAllRecordingBlobs: () => getAll('recordings'),
    deleteRecordingBlob: (id) => deleteById('recordings', id),

    putPageVersion: (record) => put('page_versions', record),
    getPageVersion: (versionId) => get('page_versions', versionId),
    getPageVersionsByUrl: (url) => getByIndex('page_versions', 'by_url', url),
    getPageVersionsByDomain: (domain) => getByIndex('page_versions', 'by_domain', domain),
    getAllPageVersions: () => getAll('page_versions'),
    deletePageVersion: (versionId) => deleteById('page_versions', versionId),
    deletePageVersionsByDomain,

    saveScreenshotDraft: (record) => put('screenshot_drafts', record),
    getScreenshotDraft: (id) => get('screenshot_drafts', id),
    deleteScreenshotDraft: (id) => deleteById('screenshot_drafts', id),

    getStorageMetrics,
    clearStore,
    exportEntities,
    importEntities
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = LocalDb;
}
