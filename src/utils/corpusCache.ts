import { SITE_CONFIG } from '../data/siteConfig';
const DB_NAME = `${SITE_CONFIG.appId}-cache-v1`;
const STORE_NAME = 'json_datasets';
const CACHE_VERSION = '2026-12-13-v23b';

interface CacheEnvelope<T> {
  key: string;
  version: string;
  ts: number;
  data: T;
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readIdb<T>(key: string): Promise<T | null> {
  const db = await openCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        const env = req.result as CacheEnvelope<T> | undefined;
        if (env && env.version === CACHE_VERSION && env.data !== undefined) {
          resolve(env.data);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeIdb<T>(key: string, data: T): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const env: CacheEnvelope<T> = { key, version: CACHE_VERSION, ts: Date.now(), data };
      tx.objectStore(STORE_NAME).put(env);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Loads large JSON corpora & question banks with transparent IndexedDB caching.
 * Instant local load on repeat visits and offline sessions.
 */
export async function fetchJsonCached<T>(cacheKey: string, url: string): Promise<T> {
  const cached = await readIdb<T>(cacheKey);
  if (cached !== null) {
    return cached;
  }
  // Append CACHE_VERSION query param so older active Service Workers can never
  // serve stale unversioned JSON from runtime cache into a newer IndexedDB version.
  const sep = url.includes('?') ? '&' : '?';
  const versionedUrl = `${url}${sep}v=${encodeURIComponent(CACHE_VERSION)}`;
  let res: Response;
  try {
    res = await fetch(versionedUrl, { cache: 'no-store' });
  } catch {
    res = await fetch(url);
  }
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const data = (await res.json()) as T;
  void writeIdb(cacheKey, data);
  return data;
}
