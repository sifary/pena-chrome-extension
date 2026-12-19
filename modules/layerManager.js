/**
 * Layer Manager Module
 * Handles layer creation, switching, renaming, deletion, and persistence
 * @module layerManager
 */

const LayerManager = (function() {
  'use strict';

  const STORAGE_KEY_PREFIX = 'exl_layers_';
  const ACTIVE_LAYER_KEY = 'exl_active_layer';
  const DEFAULT_LAYER_ID = 'default';
  const DEFAULT_LAYER_NAME = 'Layer 1';
  
  let layers = {};
  let activeLayerId = null;
  let isInitialized = false;
  let isPersisted = false;

  function createVirtualDefaultLayer() {
    const now = Date.now();
    layers = {
      [DEFAULT_LAYER_ID]: {
        id: DEFAULT_LAYER_ID,
        name: DEFAULT_LAYER_NAME,
        created: now,
        modified: now
      }
    };
    activeLayerId = DEFAULT_LAYER_ID;
    isPersisted = false;
  }

  function getActiveStorageKey() {
    return ACTIVE_LAYER_KEY + '_' + window.location.href;
  }

  /**
   * Load both layers and activeLayerId in a single storage IPC read (zero writes on passive visits).
   */
  async function loadLayerStateForCurrentUrl() {
    return new Promise((resolve) => {
      const layersKey = getStorageKey();
      const activeKey = getActiveStorageKey();
      chrome.storage.local.get([layersKey, activeKey], (result) => {
        if (chrome.runtime.lastError) {
          console.error('[LayerManager] Error loading layer state:', chrome.runtime.lastError);
          createVirtualDefaultLayer();
          resolve();
          return;
        }

        const storedLayers = result?.[layersKey];
        const storedActive = result?.[activeKey] || null;
        if (storedLayers && typeof storedLayers === 'object' && Object.keys(storedLayers).length > 0) {
          layers = storedLayers;
          activeLayerId = (storedActive && layers[storedActive]) ? storedActive : Object.keys(layers)[0];
          isPersisted = true;
        } else {
          createVirtualDefaultLayer();
        }
        resolve();
      });
    });
  }

  /**
   * Persist virtual default layer lazily on first real user write (highlight, note, layer mutation).
   */
  async function ensurePersisted() {
    if (isPersisted) return true;
    if (Object.keys(layers).length === 0) {
      createVirtualDefaultLayer();
    }
    return new Promise((resolve) => {
      const layersKey = getStorageKey();
      const activeKey = getActiveStorageKey();
      chrome.storage.local.set({ [layersKey]: layers, [activeKey]: activeLayerId }, () => {
        if (chrome.runtime.lastError) {
          console.error('[LayerManager] Error persisting layer state:', chrome.runtime.lastError);
          resolve(false);
          return;
        }
        isPersisted = true;
        resolve(true);
      });
    });
  }

  /**
   * Initialize layer manager (strictly lazy: 0 storage writes on passive visits)
   */
  async function init() {
    if (isInitialized) return;
    await loadLayerStateForCurrentUrl();
    isInitialized = true;
  }

  /**
   * Get storage key for layers (per URL)
   */
  function getStorageKey() {
    return STORAGE_KEY_PREFIX + window.location.href;
  }

  /**
   * Load layers from storage
   */
  async function loadLayers() {
    return new Promise((resolve) => {
      const key = getStorageKey();
      chrome.storage.local.get([key], (result) => {
        if (chrome.runtime.lastError) {
          console.error('[LayerManager] Error loading layers:', chrome.runtime.lastError);
          layers = {};
          resolve();
          return;
        }
        
        layers = result[key] || {};
        console.log('[LayerManager] Loaded', Object.keys(layers).length, 'layers');
        resolve();
      });
    });
  }

  /**
   * Save layers to storage
   */
  async function saveLayers() {
    return new Promise((resolve) => {
      const key = getStorageKey();
      const payload = isPersisted
        ? { [key]: layers }
        : { [key]: layers, [getActiveStorageKey()]: activeLayerId };
      chrome.storage.local.set(payload, () => {
        if (chrome.runtime.lastError) {
          console.error('[LayerManager] Error saving layers:', chrome.runtime.lastError);
        } else {
          isPersisted = true;
        }
        resolve();
      });
    });
  }

  /**
   * Load active layer ID from storage
   */
  async function loadActiveLayer() {
    return new Promise((resolve) => {
      const key = ACTIVE_LAYER_KEY + '_' + window.location.href;
      chrome.storage.local.get([key], (result) => {
        if (chrome.runtime.lastError) {
          console.error('[LayerManager] Error loading active layer:', chrome.runtime.lastError);
          activeLayerId = null;
          resolve();
          return;
        }
        
        activeLayerId = result[key] || null;
        console.log('[LayerManager] Loaded active layer:', activeLayerId);
        resolve();
      });
    });
  }

  /**
   * Save active layer ID to storage
   */
  async function saveActiveLayer() {
    return new Promise((resolve) => {
      const key = ACTIVE_LAYER_KEY + '_' + window.location.href;
      chrome.storage.local.set({ [key]: activeLayerId }, () => {
        if (chrome.runtime.lastError) {
          console.error('[LayerManager] Error saving active layer:', chrome.runtime.lastError);
        } else {
          console.log('[LayerManager] Saved active layer:', activeLayerId);
        }
        resolve();
      });
    });
  }

  /**
   * Create a new layer
   */
  async function createLayer(name = null) {
    const layerId = 'layer_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    
    // Auto-generate name if not provided
    if (!name) {
      const layerCount = Object.keys(layers).length + 1;
      name = `Layer ${layerCount}`;
    }
    
    layers[layerId] = {
      id: layerId,
      name: name.trim(),
      created: Date.now(),
      modified: Date.now()
    };

    await saveLayers();
    console.log('[LayerManager] Created layer:', layerId, name);
    
    return layerId;
  }

  /**
   * Rename a layer
   */
  async function renameLayer(layerId, newName) {
    if (!layers[layerId]) {
      console.warn('[LayerManager] Layer not found for rename:', layerId);
      return false;
    }

    if (!newName || newName.trim() === '') {
      console.warn('[LayerManager] Invalid layer name');
      return false;
    }

    layers[layerId].name = newName.trim();
    layers[layerId].modified = Date.now();
    
    await saveLayers();
    console.log('[LayerManager] Renamed layer:', layerId, 'to', newName);
    
    return true;
  }

  /**
   * Purge all highlights and sticky notes belonging to a deleted layer on this URL
   */
  async function purgeLayerData(layerId, pageUrl) {
    if (!layerId || !pageUrl) return;
    try {
      const allLocal = await new Promise((resolve) => {
        chrome.storage.local.get(null, (res) => resolve(res || {}));
      });
      const keysToRemove = Object.keys(allLocal).filter((k) => (
        (k.startsWith('exl_highlights_') || k.startsWith('exl_notes_'))
        && k.includes(`_${layerId}_`)
        && k.endsWith(pageUrl)
      ));
      if (keysToRemove.length) {
        await new Promise((resolve) => chrome.storage.local.remove(keysToRemove, resolve));
      }
    } catch (err) {
      console.warn('[LayerManager] Failed to purge chrome.storage.local keys for layer:', layerId, err);
    }

    if (typeof LocalDb !== 'undefined') {
      try {
        if (typeof LocalDb.getAllHighlights === 'function' && typeof LocalDb.deleteHighlight === 'function') {
          const allHls = await LocalDb.getAllHighlights();
          await Promise.all(
            (allHls || [])
              .filter((h) => h && h.layerId === layerId && (h.pageUrl || h.url) === pageUrl)
              .map((h) => LocalDb.deleteHighlight(h.id).catch(() => {}))
          );
        }
        if (typeof LocalDb.getAllNotes === 'function' && typeof LocalDb.deleteNote === 'function') {
          const allNotes = await LocalDb.getAllNotes();
          await Promise.all(
            (allNotes || [])
              .filter((n) => n && n.layerId === layerId && (n.pageUrl || n.url) === pageUrl)
              .map((n) => LocalDb.deleteNote(n.id).catch(() => {}))
          );
        }
      } catch (err) {
        console.warn('[LayerManager] Failed to purge LocalDb records for layer:', layerId, err);
      }
    }
  }

  /**
   * Delete a layer (and purge its stored highlights & sticky notes)
   */
  async function deleteLayer(layerId) {
    // Prevent deletion of last layer
    if (Object.keys(layers).length === 1) {
      console.warn('[LayerManager] Cannot delete last layer');
      return false;
    }

    if (!layers[layerId]) {
      console.warn('[LayerManager] Layer not found for deletion:', layerId);
      return false;
    }

    delete layers[layerId];
    
    // If deleted layer was active, switch to another layer
    if (activeLayerId === layerId) {
      const remainingLayerIds = Object.keys(layers);
      await setActiveLayer(remainingLayerIds[0]);
    }
    
    await saveLayers();
    await purgeLayerData(layerId, window.location.href);
    console.log('[LayerManager] Deleted layer & purged layer data:', layerId);
    
    return true;
  }

  /**
   * Reload layers for a new URL (SPA route change — strictly lazy, 0 writes on passive visits)
   */
  async function reloadForNewUrl() {
    layers = {};
    activeLayerId = null;
    isPersisted = false;
    await loadLayerStateForCurrentUrl();
    isInitialized = true;
  }

  /**
   * Set active layer
   */
  async function setActiveLayer(layerId) {
    if (!layers[layerId]) {
      console.warn('[LayerManager] Cannot set active layer - layer not found:', layerId);
      return false;
    }

    activeLayerId = layerId;
    if (!isPersisted) {
      await saveLayers();
    } else {
      await saveActiveLayer();
    }
    
    return true;
  }

  /**
   * Get active layer ID
   */
  function getActiveLayerId() {
    return activeLayerId;
  }

  /**
   * Get active layer object
   */
  function getActiveLayer() {
    return layers[activeLayerId] || null;
  }

  /**
   * Get all layers
   */
  function getAllLayers() {
    return Object.values(layers).sort((a, b) => a.created - b.created);
  }

  /**
   * Get layer by ID
   */
  function getLayer(layerId) {
    return layers[layerId] || null;
  }

  /**
   * Get layer count
   */
  function getLayerCount() {
    return Object.keys(layers).length;
  }

  /**
   * Export layers data
   */
  function exportLayers() {
    return {
      layers: layers,
      activeLayerId: activeLayerId
    };
  }

  /**
   * Import layers data
   */
  async function importLayers(data) {
    if (data.layers) {
      layers = data.layers;
      await saveLayers();
    }
    
    if (data.activeLayerId && layers[data.activeLayerId]) {
      await setActiveLayer(data.activeLayerId);
    }
    
    console.log('[LayerManager] Imported', Object.keys(layers).length, 'layers');
  }

  /**
   * Cleanup
   */
  function cleanup() {
    layers = {};
    activeLayerId = null;
    isInitialized = false;
    isPersisted = false;
  }

  return {
    init,
    ensurePersisted,
    isPersisted: () => isPersisted,
    reloadForNewUrl,
    createLayer,
    renameLayer,
    deleteLayer,
    setActiveLayer,
    getActiveLayerId,
    getActiveLayer,
    getAllLayers,
    getLayer,
    getLayerCount,
    exportLayers,
    importLayers,
    cleanup
  };
})();

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = LayerManager;
}
