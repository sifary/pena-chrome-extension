/**
 * Data Migration Module
 * Handles migration of highlighter data across storage version changes
 * @module dataMigration
 */

const DataMigration = (function() {
  'use strict';

  const BACKUP_PREFIX = 'exl_highlighter_backup_';
  const FULL_BACKUP_PREFIX = 'exl_backup_';
  const MIGRATION_DONE_KEY = 'exl_migration_v1_done';
  const LAYER_PRUNE_DONE_KEY = 'exl_layer_prune_v1_done';
  const MAX_BACKUPS = 5;
  const FULL_BACKUP_LIMIT = 5;
  const STORAGE_QUOTA_WARNING_THRESHOLD = 0.8; // 80% of quota
  const WORKSPACE_PREFIXES = [
    'exl_highlights_',
    'exl_notes_',
    'exl_bookmark_',
    'exl_layers_',
    'exl_active_layer'
  ];
  const WORKSPACE_VERSION_KEYS = [
    'exl_highlighter_storage_version',
    'exl_notes_storage_version',
    'exl_bookmark_storage_version'
  ];

  function isWorkspaceKey(key, options = {}) {
    const includeBackups = options.includeBackups === true;
    if (WORKSPACE_PREFIXES.some(prefix => key.startsWith(prefix))) {
      return true;
    }
    if (WORKSPACE_VERSION_KEYS.includes(key)) {
      return true;
    }
    if (includeBackups && key.startsWith(BACKUP_PREFIX)) {
      return true;
    }
    return false;
  }

  async function getAllStorageItems() {
    return new Promise((resolve) => {
      chrome.storage.local.get(null, (items) => {
        if (chrome.runtime.lastError) {
          console.error('[DataMigration] Error loading storage items:', chrome.runtime.lastError);
          resolve({});
          return;
        }
        resolve(items || {});
      });
    });
  }

  async function getSyncSnapshot() {
    return new Promise((resolve) => {
      chrome.storage.sync.get(null, (items) => {
        if (chrome.runtime.lastError) {
          console.warn('[DataMigration] Error loading sync settings:', chrome.runtime.lastError);
          resolve({});
          return;
        }
        resolve(items || {});
      });
    });
  }

  async function getFullBackupList() {
    const allData = await getAllStorageItems();
    return Object.entries(allData)
      .filter(([key]) => key.startsWith(FULL_BACKUP_PREFIX))
      .map(([key, payload]) => ({
        key,
        payload,
        timestamp: payload?.timestamp || parseInt(key.substring(FULL_BACKUP_PREFIX.length), 10) || 0
      }))
      .sort((a, b) => b.timestamp - a.timestamp);
  }

  async function pruneFullBackups() {
    const backups = await getFullBackupList();
    if (backups.length <= FULL_BACKUP_LIMIT) {
      return;
    }

    const toDelete = backups.slice(FULL_BACKUP_LIMIT).map(({ key }) => key);
    await new Promise((resolve) => {
      chrome.storage.local.remove(toDelete, () => {
        if (chrome.runtime.lastError) {
          console.warn('[DataMigration] Error pruning full backups:', chrome.runtime.lastError);
        }
        resolve();
      });
    });
  }

  async function createFullBackup() {
    try {
      const timestamp = Date.now();
      const [syncData, localDataRaw] = await Promise.all([getSyncSnapshot(), getAllStorageItems()]);

      // Avoid nesting previous backups inside new backups
      const localData = Object.fromEntries(
        Object.entries(localDataRaw).filter(([key]) =>
          !key.startsWith(FULL_BACKUP_PREFIX) && !key.startsWith(BACKUP_PREFIX)
        )
      );

      const payload = {
        timestamp,
        manifestVersion: (chrome.runtime?.getManifest?.() || {}).version || 'unknown',
        data: {
          sync: syncData,
          local: localData
        }
      };

      const backupKey = `${FULL_BACKUP_PREFIX}${timestamp}`;

      await new Promise((resolve) => {
        chrome.storage.local.set({ [backupKey]: payload }, () => {
          if (chrome.runtime.lastError) {
            console.error('[DataMigration] Error writing full backup:', chrome.runtime.lastError);
          } else {
            console.log('[DataMigration] Created full backup at', backupKey);
          }
          resolve();
        });
      });

      await pruneFullBackups();
      return { backupKey, timestamp };
    } catch (error) {
      console.error('[DataMigration] Failed to create full backup:', error);
      return { backupKey: null, error };
    }
  }

  async function restoreFullBackup(backupKey = null, options = {}) {
    const { clearExisting = true } = options;
    const backups = await getFullBackupList();
    const target = backupKey
      ? backups.find((b) => b.key === backupKey)
      : backups[0];

    if (!target || !target.payload?.data) {
      return { restored: false, reason: 'no_backup' };
    }

    const { local = {}, sync = {} } = target.payload.data;

    if (clearExisting) {
      const current = await getAllStorageItems();
      const keysToRemove = Object.keys(current).filter((key) =>
        !key.startsWith(FULL_BACKUP_PREFIX) && !key.startsWith(BACKUP_PREFIX)
      );
      if (keysToRemove.length) {
        await new Promise((resolve) => {
          chrome.storage.local.remove(keysToRemove, () => {
            if (chrome.runtime.lastError) {
              console.warn('[DataMigration] Error clearing before restore:', chrome.runtime.lastError);
            }
            resolve();
          });
        });
      }
    }

    // Restore local payload
    await new Promise((resolve) => {
      chrome.storage.local.set(local, () => {
        if (chrome.runtime.lastError) {
          console.error('[DataMigration] Error restoring local backup data:', chrome.runtime.lastError);
        }
        resolve();
      });
    });

    // Restore sync payload
    await new Promise((resolve) => {
      chrome.storage.sync.set(sync, () => {
        if (chrome.runtime.lastError) {
          console.error('[DataMigration] Error restoring sync backup data:', chrome.runtime.lastError);
        }
        resolve();
      });
    });

    console.log('[DataMigration] Restored full backup from', target.key);
    return { restored: true, backupKey: target.key };
  }

  async function getWorkspaceSnapshot(options = {}) {
    const includeBackups = options.includeBackups === true;
    const allData = await getAllStorageItems();
    const snapshot = {};

    Object.keys(allData).forEach((key) => {
      if (isWorkspaceKey(key, { includeBackups })) {
        snapshot[key] = allData[key];
      }
    });

    return snapshot;
  }

  async function hasWorkspaceData() {
    const snapshot = await getWorkspaceSnapshot();
    return Object.keys(snapshot).length > 0;
  }

  async function clearWorkspaceData(options = {}) {
    const includeBackups = options.includeBackups === true;
    const allData = await getAllStorageItems();
    const keysToRemove = Object.keys(allData).filter((key) => isWorkspaceKey(key, { includeBackups }));

    if (keysToRemove.length === 0) {
      return;
    }

    await new Promise((resolve) => {
      chrome.storage.local.remove(keysToRemove, () => {
        if (chrome.runtime.lastError) {
          console.error('[DataMigration] Error clearing workspace data:', chrome.runtime.lastError);
        }
        resolve();
      });
    });
  }

  async function getLatestBackupMeta() {
    const allData = await getAllStorageItems();
    const backups = Object.entries(allData)
      .filter(([key]) => key.startsWith(BACKUP_PREFIX))
      .map(([key, value]) => ({
        key,
        payload: value,
        timestamp: value?.timestamp || parseInt(key.substring(BACKUP_PREFIX.length), 10) || 0
      }))
      .sort((a, b) => b.timestamp - a.timestamp);

    return backups[0] || null;
  }

  async function restoreLatestBackupIfMissing() {
    const exists = await hasWorkspaceData();
    if (exists) {
      return { restored: false, reason: 'data_present' };
    }

    const latest = await getLatestBackupMeta();
    if (!latest || !latest.payload?.data) {
      console.warn('[DataMigration] No backup available to restore');
      return { restored: false, reason: 'no_backup' };
    }

    await clearWorkspaceData({ includeBackups: false });
    await new Promise((resolve) => {
      chrome.storage.local.set(latest.payload.data, () => {
        if (chrome.runtime.lastError) {
          console.error('[DataMigration] Error restoring backup:', chrome.runtime.lastError);
        } else {
          console.log('[DataMigration] Restored workspace data from backup', latest.key);
        }
        resolve();
      });
    });

    return { restored: true, backupKey: latest.key };
  }

  /**
   * Find all old-format storage keys (without version)
   * @param {string} prefix - Storage key prefix to search for
   * @returns {Promise<Array<string>>} Array of old-format keys
   */
  async function findOldFormatKeys(prefix) {
    return new Promise((resolve) => {
      chrome.storage.local.get(null, (items) => {
        if (chrome.runtime.lastError) {
          console.error('[DataMigration] Error finding old keys:', chrome.runtime.lastError);
          resolve([]);
          return;
        }

        const oldKeys = Object.keys(items).filter(key => {
          // Match keys with prefix but without version (v1, v2, etc.)
          if (!key.startsWith(prefix)) return false;
          // Check if key doesn't have version pattern (v1_, v2_, etc.)
          const versionPattern = /v\d+_/;
          return !versionPattern.test(key.substring(prefix.length));
        });

        resolve(oldKeys);
      });
    });
  }

  /**
   * Convert old storage key to new format with version
   * @param {string} oldKey - Old storage key
   * @param {number} version - New version number
   * @param {string} prefix - Storage prefix
   * @returns {string} New storage key
   */
  function convertKeyToNewFormat(oldKey, version, prefix) {
    // Extract the part after prefix
    const suffix = oldKey.substring(prefix.length);
    return `${prefix}v${version}_${suffix}`;
  }

  /**
   * Migrate highlights from old format to new format
   * @param {number} oldVersion - Old version (0 means no version)
   * @param {number} newVersion - New version
   * @returns {Promise<boolean>} Success status
   */
  async function migrateHighlights(oldVersion, newVersion) {
    try {
      console.log('[DataMigration] Migrating highlights from version', oldVersion, 'to', newVersion);

      const prefix = 'exl_highlights_';
      const oldKeys = await findOldFormatKeys(prefix);

      if (oldKeys.length === 0) {
        console.log('[DataMigration] No old highlight keys found');
        return true;
      }

      console.log('[DataMigration] Found', oldKeys.length, 'old highlight keys to migrate');

      // Load all old data
      const oldData = await new Promise((resolve) => {
        chrome.storage.local.get(oldKeys, (result) => {
          if (chrome.runtime.lastError) {
            console.error('[DataMigration] Error loading old highlights:', chrome.runtime.lastError);
            resolve({});
            return;
          }
          resolve(result);
        });
      });

      // Create new keys and data
      const newData = {};
      for (const oldKey of oldKeys) {
        const newKey = convertKeyToNewFormat(oldKey, newVersion, prefix);
        newData[newKey] = oldData[oldKey];
      }

      // Save new format data
      await new Promise((resolve) => {
        chrome.storage.local.set(newData, () => {
          if (chrome.runtime.lastError) {
            console.error('[DataMigration] Error saving migrated highlights:', chrome.runtime.lastError);
            resolve(false);
            return;
          }
          console.log('[DataMigration] Migrated', Object.keys(newData).length, 'highlight keys');
          resolve(true);
        });
      });

      // Remove old keys only after successful save
      await new Promise((resolve) => {
        chrome.storage.local.remove(oldKeys, () => {
          if (chrome.runtime.lastError) {
            console.error('[DataMigration] Error removing old highlight keys:', chrome.runtime.lastError);
          } else {
            console.log('[DataMigration] Removed', oldKeys.length, 'old highlight keys');
          }
          resolve();
        });
      });

      return true;
    } catch (error) {
      console.error('[DataMigration] Error migrating highlights:', error);
      return false;
    }
  }

  /**
   * Migrate notes from old format to new format
   * @param {number} oldVersion - Old version (0 means no version)
   * @param {number} newVersion - New version
   * @returns {Promise<boolean>} Success status
   */
  async function migrateNotes(oldVersion, newVersion) {
    try {
      console.log('[DataMigration] Migrating notes from version', oldVersion, 'to', newVersion);

      const prefix = 'exl_notes_';
      const oldKeys = await findOldFormatKeys(prefix);

      if (oldKeys.length === 0) {
        console.log('[DataMigration] No old note keys found');
        return true;
      }

      console.log('[DataMigration] Found', oldKeys.length, 'old note keys to migrate');

      // Load all old data
      const oldData = await new Promise((resolve) => {
        chrome.storage.local.get(oldKeys, (result) => {
          if (chrome.runtime.lastError) {
            console.error('[DataMigration] Error loading old notes:', chrome.runtime.lastError);
            resolve({});
            return;
          }
          resolve(result);
        });
      });

      // Create new keys and data
      const newData = {};
      for (const oldKey of oldKeys) {
        const newKey = convertKeyToNewFormat(oldKey, newVersion, prefix);
        newData[newKey] = oldData[oldKey];
      }

      // Save new format data
      await new Promise((resolve) => {
        chrome.storage.local.set(newData, () => {
          if (chrome.runtime.lastError) {
            console.error('[DataMigration] Error saving migrated notes:', chrome.runtime.lastError);
            resolve(false);
            return;
          }
          console.log('[DataMigration] Migrated', Object.keys(newData).length, 'note keys');
          resolve(true);
        });
      });

      // Remove old keys only after successful save
      await new Promise((resolve) => {
        chrome.storage.local.remove(oldKeys, () => {
          if (chrome.runtime.lastError) {
            console.error('[DataMigration] Error removing old note keys:', chrome.runtime.lastError);
          } else {
            console.log('[DataMigration] Removed', oldKeys.length, 'old note keys');
          }
          resolve();
        });
      });

      return true;
    } catch (error) {
      console.error('[DataMigration] Error migrating notes:', error);
      return false;
    }
  }

  /**
   * Migrate bookmarks from old format to new format
   * @param {number} oldVersion - Old version (0 means no version)
   * @param {number} newVersion - New version
   * @returns {Promise<boolean>} Success status
   */
  async function migrateBookmarks(oldVersion, newVersion) {
    try {
      console.log('[DataMigration] Migrating bookmarks from version', oldVersion, 'to', newVersion);

      const oldCollectionKey = 'exl_bookmark_collections';
      const oldBookmarkKey = 'exl_bookmarks';
      const newCollectionKey = `${oldCollectionKey}_v${newVersion}`;
      const newBookmarkKey = `${oldBookmarkKey}_v${newVersion}`;

      // Load old data
      const oldData = await new Promise((resolve) => {
        chrome.storage.local.get([oldCollectionKey, oldBookmarkKey], (result) => {
          if (chrome.runtime.lastError) {
            console.error('[DataMigration] Error loading old bookmarks:', chrome.runtime.lastError);
            resolve({});
            return;
          }
          resolve(result);
        });
      });

      const hasOldData = oldData[oldCollectionKey] || oldData[oldBookmarkKey];
      if (!hasOldData) {
        console.log('[DataMigration] No old bookmark data found');
        return true;
      }

      // Create new format data
      const newData = {};
      if (oldData[oldCollectionKey]) {
        newData[newCollectionKey] = oldData[oldCollectionKey];
      }
      if (oldData[oldBookmarkKey]) {
        newData[newBookmarkKey] = oldData[oldBookmarkKey];
      }

      // Save new format data
      await new Promise((resolve) => {
        chrome.storage.local.set(newData, () => {
          if (chrome.runtime.lastError) {
            console.error('[DataMigration] Error saving migrated bookmarks:', chrome.runtime.lastError);
            resolve(false);
            return;
          }
          console.log('[DataMigration] Migrated bookmark data');
          resolve(true);
        });
      });

      // Remove old keys only after successful save
      const keysToRemove = [];
      if (oldData[oldCollectionKey]) keysToRemove.push(oldCollectionKey);
      if (oldData[oldBookmarkKey]) keysToRemove.push(oldBookmarkKey);

      if (keysToRemove.length > 0) {
        await new Promise((resolve) => {
          chrome.storage.local.remove(keysToRemove, () => {
            if (chrome.runtime.lastError) {
              console.error('[DataMigration] Error removing old bookmark keys:', chrome.runtime.lastError);
            } else {
              console.log('[DataMigration] Removed old bookmark keys');
            }
            resolve();
          });
        });
      }

      return true;
    } catch (error) {
      console.error('[DataMigration] Error migrating bookmarks:', error);
      return false;
    }
  }

  /**
   * Find all old-format data across all types in a SINGLE storage read
   * @returns {Promise<Object>} Object with arrays of old keys by type
   */
  async function findOldData() {
    const allItems = await getAllStorageItems();
    const keys = Object.keys(allItems);
    const versionPattern = /v\d+_/;

    const highlights = keys.filter((key) =>
      key.startsWith('exl_highlights_') && !versionPattern.test(key.substring('exl_highlights_'.length))
    );
    const notes = keys.filter((key) =>
      key.startsWith('exl_notes_') && !versionPattern.test(key.substring('exl_notes_'.length))
    );
    const bookmarks = [];
    if (allItems['exl_bookmark_collections']) bookmarks.push('exl_bookmark_collections');
    if (allItems['exl_bookmarks']) bookmarks.push('exl_bookmarks');

    return {
      highlights,
      notes,
      bookmarks
    };
  }

  /**
   * Create backup of all highlighter data
   * @returns {Promise<string>} Backup key
   */
  async function createBackup() {
    try {
      console.log('[DataMigration] Creating backup...');

      const backupData = await getWorkspaceSnapshot();
      if (Object.keys(backupData).length === 0) {
        console.log('[DataMigration] No workspace data found; backup skipped');
        return null;
      }

      const backup = {
        timestamp: Date.now(),
        version: 1,
        data: backupData
      };

      const backupKey = `${BACKUP_PREFIX}${backup.timestamp}`;
      
      await new Promise((resolve) => {
        chrome.storage.local.set({ [backupKey]: backup }, () => {
          if (chrome.runtime.lastError) {
            console.error('[DataMigration] Error creating backup:', chrome.runtime.lastError);
            resolve(false);
            return;
          }
          console.log('[DataMigration] Backup created:', backupKey);
          resolve(true);
        });
      });

      return backupKey;
    } catch (error) {
      console.error('[DataMigration] Error creating backup:', error);
      return null;
    }
  }

  /**
   * Export all highlighter data to JSON
   * @returns {Promise<Object>} Exported data
   */
  async function exportAllData(options = {}) {
    try {
      const includeBackups = options.includeBackups !== false;
      const exportData = await getWorkspaceSnapshot({ includeBackups });

      return {
        timestamp: Date.now(),
        version: 1,
        data: exportData,
        backupCount: includeBackups ? Object.keys(exportData).filter((key) => key.startsWith(BACKUP_PREFIX)).length : 0
      };
    } catch (error) {
      console.error('[DataMigration] Error exporting data:', error);
      return null;
    }
  }

  /**
   * Import data from JSON backup
   * @param {Object} data - Data to import
   * @returns {Promise<boolean>} Success status
   */
  async function importAllData(data) {
    try {
      const payload = data?.workspace || data?.data;
      if (!payload || Object.keys(payload).length === 0) {
        console.error('[DataMigration] Invalid import data format');
        return false;
      }

      console.log('[DataMigration] Importing data...');

      // Remove existing workspace data before importing
      await clearWorkspaceData({ includeBackups: true });

      await new Promise((resolve) => {
        chrome.storage.local.set(payload, () => {
          if (chrome.runtime.lastError) {
            console.error('[DataMigration] Error importing data:', chrome.runtime.lastError);
            resolve(false);
            return;
          }
          console.log('[DataMigration] Imported', Object.keys(payload).length, 'workspace keys');
          resolve(true);
        });
      });

      return true;
    } catch (error) {
      console.error('[DataMigration] Error importing data:', error);
      return false;
    }
  }

  /**
   * Cleanup old version data after successful migration
   * @returns {Promise<void>}
   */
  async function cleanupOldVersions() {
    try {
      const oldData = await findOldData();
      const allOldKeys = [
        ...oldData.highlights,
        ...oldData.notes,
        ...oldData.bookmarks
      ];

      if (allOldKeys.length === 0) {
        return;
      }

      console.log('[DataMigration] Cleaning up', allOldKeys.length, 'old version keys');

      await new Promise((resolve) => {
        chrome.storage.local.remove(allOldKeys, () => {
          if (chrome.runtime.lastError) {
            console.error('[DataMigration] Error cleaning up old versions:', chrome.runtime.lastError);
          } else {
            console.log('[DataMigration] Cleaned up old version keys');
          }
          resolve();
        });
      });
    } catch (error) {
      console.error('[DataMigration] Error cleaning up old versions:', error);
    }
  }

  /**
   * Cleanup old backups, keeping only the last MAX_BACKUPS
   * @returns {Promise<void>}
   */
  async function cleanupOldBackups() {
    try {
      const allData = await new Promise((resolve) => {
        chrome.storage.local.get(null, (items) => {
          resolve(items || {});
        });
      });

      // Find all backup keys
      const backupKeys = Object.keys(allData)
        .filter(key => key.startsWith(BACKUP_PREFIX))
        .map(key => ({
          key,
          timestamp: parseInt(key.substring(BACKUP_PREFIX.length)) || 0
        }))
        .sort((a, b) => b.timestamp - a.timestamp); // Sort by timestamp, newest first

      // Keep only the last MAX_BACKUPS
      if (backupKeys.length > MAX_BACKUPS) {
        const keysToRemove = backupKeys.slice(MAX_BACKUPS).map(b => b.key);
        console.log('[DataMigration] Removing', keysToRemove.length, 'old backups');

        await new Promise((resolve) => {
          chrome.storage.local.remove(keysToRemove, () => {
            if (chrome.runtime.lastError) {
              console.error('[DataMigration] Error cleaning up old backups:', chrome.runtime.lastError);
            } else {
              console.log('[DataMigration] Cleaned up old backups');
            }
            resolve();
          });
        });
      }
    } catch (error) {
      console.error('[DataMigration] Error cleaning up old backups:', error);
    }
  }

  /**
   * Check storage quota and warn if approaching limit
   * @returns {Promise<Object>} Quota information
   */
  async function checkStorageQuota() {
    return new Promise((resolve) => {
      chrome.storage.local.getBytesInUse(null, (bytesInUse) => {
        if (chrome.runtime.lastError) {
          console.error('[DataMigration] Error checking storage quota:', chrome.runtime.lastError);
          resolve({ bytesInUse: 0, quota: 0, percentage: 0, warning: false });
          return;
        }

        // Chrome storage.local quota is typically 10MB (10,485,760 bytes)
        const quota = chrome.storage.local.QUOTA_BYTES || 10485760;
        const percentage = bytesInUse / quota;
        const warning = percentage >= STORAGE_QUOTA_WARNING_THRESHOLD;

        if (warning) {
          console.warn('[DataMigration] Storage quota warning:', 
            `${(percentage * 100).toFixed(1)}% used (${(bytesInUse / 1024 / 1024).toFixed(2)}MB / ${(quota / 1024 / 1024).toFixed(2)}MB)`);
        }

        resolve({
          bytesInUse,
          quota,
          percentage,
          warning
        });
      });
    });
  }

  /**
   * Run all migrations (runs once in background SW; O(1) short-circuit once exl_migration_v1_done === true)
   * @returns {Promise<boolean>} Success status
   */
  async function migrateAll(options = {}) {
    try {
      if (!options.force) {
        const flagRes = await new Promise((resolve) => {
          chrome.storage.local.get([MIGRATION_DONE_KEY], (res) => resolve(res || {}));
        });
        if (flagRes[MIGRATION_DONE_KEY] === true) {
          return true;
        }
      }

      // Check for old data in a single read
      const oldData = await findOldData();
      const hasOldData = oldData.highlights.length > 0 || 
                        oldData.notes.length > 0 || 
                        oldData.bookmarks.length > 0;

      if (!hasOldData) {
        await new Promise((resolve) => {
          chrome.storage.local.set({ [MIGRATION_DONE_KEY]: true }, resolve);
        });
        return true;
      }

      // Create backup before migration
      await createBackup();

      // Run migrations
      const highlightSuccess = await migrateHighlights(0, 1);
      const noteSuccess = await migrateNotes(0, 1);
      const bookmarkSuccess = await migrateBookmarks(0, 1);

      const allSuccess = highlightSuccess && noteSuccess && bookmarkSuccess;

      if (allSuccess) {
        await cleanupOldVersions();
        await new Promise((resolve) => {
          chrome.storage.local.set({ [MIGRATION_DONE_KEY]: true }, resolve);
        });
      }

      // Always cleanup old backups
      await cleanupOldBackups();

      // Check storage quota
      await checkStorageQuota();

      console.log('[DataMigration] Migration completed:', allSuccess ? 'success' : 'partial');
      return allSuccess;
    } catch (error) {
      console.error('[DataMigration] Error during migration:', error);
      return false;
    }
  }

  /**
   * Safe, idempotent one-time cleanup of empty default-only "Layer 1" entries
   * created on passively visited URLs in pre-1.2.0 builds.
   * Preserves 100% of URLs that have highlights, notes, screenshots, recordings, or custom layers.
   */
  async function pruneEmptyDefaultLayers(options = {}) {
    try {
      if (!options.force) {
        const flagRes = await new Promise((resolve) => {
          chrome.storage.local.get([LAYER_PRUNE_DONE_KEY], (res) => resolve(res || {}));
        });
        if (flagRes[LAYER_PRUNE_DONE_KEY] === true) {
          return { prunedKeys: 0, skipped: true };
        }
      }

      const allItems = await getAllStorageItems();
      const entries = Object.entries(allItems);

      // Collect every URL, URL-hash, and layerId that holds ANY non-empty user data
      const busyUrls = new Set();
      const busyUrlHashes = new Set();
      const busyLayerIds = new Set();

      const markBusy = (url, layerId) => {
        if (typeof url === 'string' && url) {
          busyUrls.add(url);
          busyUrlHashes.add(url.substring(0, 50).replace(/[^a-zA-Z0-9]/g, '_'));
        }
        if (typeof layerId === 'string' && layerId && layerId !== 'default') {
          busyLayerIds.add(layerId);
        }
      };

      for (const [k, v] of entries) {
        if (!v || typeof v !== 'object') continue;
        if (k.startsWith('exl_highlights_') && k !== 'exl_highlighter_storage_version') {
          const vals = Array.isArray(v) ? v : Object.values(v);
          if (vals.length > 0) {
            vals.forEach((item) => markBusy(item?.pageUrl || item?.url, item?.layerId));
            // Also extract trailing URL from key format exl_highlights_v1_<layerId>_<url>
            const urlMatch = k.match(/https?:\/\/.+$/);
            if (urlMatch) markBusy(urlMatch[0], null);
          }
        } else if (k.startsWith('exl_notes_') && k !== 'exl_notes_storage_version') {
          const vals = Array.isArray(v) ? v : Object.values(v);
          if (vals.length > 0) {
            vals.forEach((item) => markBusy(item?.pageUrl || item?.url, item?.layerId));
            const urlMatch = k.match(/https?:\/\/.+$/);
            if (urlMatch) markBusy(urlMatch[0], null);
          }
        } else if (k.startsWith('exl_screenshots_v1_') || k.startsWith('exl_recordings_v1_')) {
          markBusy(v.url || v.pageUrl, v.layerId);
        }
      }

      // Cross-check extension-origin IndexedDB (LocalDb) if available
      if (typeof LocalDb !== 'undefined') {
        try {
          if (typeof LocalDb.getAllHighlights === 'function') {
            const dbHls = await LocalDb.getAllHighlights();
            (dbHls || []).forEach((h) => markBusy(h?.pageUrl || h?.url, h?.layerId));
          }
          if (typeof LocalDb.getAllNotes === 'function') {
            const dbNotes = await LocalDb.getAllNotes();
            (dbNotes || []).forEach((n) => markBusy(n?.pageUrl || n?.url, n?.layerId));
          }
          if (typeof LocalDb.getAllRecordings === 'function') {
            const dbRecs = await LocalDb.getAllRecordings();
            (dbRecs || []).forEach((r) => markBusy(r?.url || r?.pageUrl, r?.layerId));
          }
        } catch (_) {}
      }

      const keysToRemove = [];
      for (const [k, v] of entries) {
        if (!k.startsWith('exl_layers_')) continue;
        const pageUrl = k.substring('exl_layers_'.length);
        if (!v || typeof v !== 'object') continue;
        const layerList = Object.values(v);
        if (layerList.length !== 1) continue;
        const onlyLayer = layerList[0];
        if (!onlyLayer || (onlyLayer.name || '').trim() !== 'Layer 1') continue;

        const urlHash = pageUrl.substring(0, 50).replace(/[^a-zA-Z0-9]/g, '_');
        if (
          busyUrls.has(pageUrl) ||
          busyUrlHashes.has(urlHash) ||
          (onlyLayer.id && busyLayerIds.has(onlyLayer.id))
        ) {
          continue;
        }

        keysToRemove.push(k);
        const activeKey = `exl_active_layer_${pageUrl}`;
        if (activeKey in allItems) {
          keysToRemove.push(activeKey);
        }
      }

      if (keysToRemove.length > 0) {
        await new Promise((resolve) => {
          chrome.storage.local.remove(keysToRemove, resolve);
        });
      }

      await new Promise((resolve) => {
        chrome.storage.local.set({ [LAYER_PRUNE_DONE_KEY]: true }, resolve);
      });

      return { prunedKeys: keysToRemove.length, skipped: false };
    } catch (error) {
      console.error('[DataMigration] Error pruning empty default layers:', error);
      return { prunedKeys: 0, error: error.message };
    }
  }

  return {
    migrateAll,
    pruneEmptyDefaultLayers,
    migrateHighlights,
    migrateNotes,
    migrateBookmarks,
    findOldData,
    createBackup,
    createFullBackup,
    exportAllData,
    importAllData,
    restoreFullBackup,
    cleanupOldVersions,
    cleanupOldBackups,
    checkStorageQuota,
    hasWorkspaceData,
    restoreLatestBackupIfMissing,
    clearWorkspaceData
  };
})();

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DataMigration;
}

