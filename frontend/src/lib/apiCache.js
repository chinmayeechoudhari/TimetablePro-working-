import axios from 'axios';

// In-memory cache: url -> { data, timestamp, promise }
const cache = new Map();
const DEFAULT_TTL = 3 * 60 * 1000; // Soft stale threshold: 3 minutes
const MAX_CACHE_AGE = 30 * 60 * 1000; // Hard cache retention: 30 minutes (mutations invalidate immediately)

/**
 * Perform a GET request with caching, in-flight request deduplication,
 * and background stale-while-revalidate so tab switches stay instant.
 *
 * @param {string} url - The URL to fetch.
 * @param {object} options - Configuration options.
 * @param {boolean} [options.forceRefresh=false] - Bypass and update cache.
 * @param {number} [options.ttl=180000] - Soft refresh threshold in ms.
 * @returns {Promise<any>} The axios response object ({ data, status, ... }).
 */
export async function apiGet(url, options = {}) {
  const { forceRefresh = false, ttl = DEFAULT_TTL, ...axiosConfig } = options;
  const now = Date.now();
  const entry = cache.get(url);

  const launchFetch = () => {
    const promise = axios.get(url, { ...axiosConfig, skipCache: forceRefresh })
      .then((res) => {
        cache.set(url, {
          data: res.data,
          timestamp: Date.now(),
          promise: null,
        });
        return res;
      })
      .catch((err) => {
        const current = cache.get(url);
        if (current && current.data !== undefined && !forceRefresh) {
          cache.set(url, { ...current, promise: null });
        } else {
          cache.delete(url);
        }
        throw err;
      });

    cache.set(url, {
      data: entry ? entry.data : undefined,
      timestamp: entry ? entry.timestamp : 0,
      promise,
    });
    return promise;
  };

  // 1. Return cached data immediately when within hard retention window
  if (!forceRefresh && entry && entry.data !== undefined) {
    const age = now - entry.timestamp;
    if (age < MAX_CACHE_AGE) {
      // Soft-expired (> ttl): serve immediately and refresh quietly in background
      if (age >= ttl && !entry.promise) {
        launchFetch().catch(() => {});
      }
      return { data: entry.data, fromCache: true };
    }
  }

  // 2. If an identical request is already in-flight, reuse its promise (deduplication)
  if (!forceRefresh && entry && entry.promise) {
    return entry.promise;
  }

  // 3. Initiate the network request
  return launchFetch();
}

/**
 * Invalidate specific cached URL(s) or pattern, or clear all cache.
 * @param {string|RegExp|null} pattern - URL string or RegExp to invalidate. If null, clears entire cache.
 */
export function invalidateCache(pattern = null) {
  if (!pattern) {
    cache.clear();
    return;
  }

  for (const key of cache.keys()) {
    if (typeof pattern === 'string' && key.includes(pattern)) {
      cache.delete(key);
    } else if (pattern instanceof RegExp && pattern.test(key)) {
      cache.delete(key);
    }
  }
}

/**
 * Directly set or pre-populate cached data for a URL.
 */
export function setCache(url, data) {
  cache.set(url, {
    data,
    timestamp: Date.now(),
    promise: null,
  });
}
