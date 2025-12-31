/**
 * Cache layer: Redis (if available) with in-memory fallback.
 * If Redis is not reachable, cache still works in-memory and app continues normally.
 * Phase 3: Enhanced with batch operations and structured keys
 */

const config = require("../config/env");
const logger = require("../utils/logger");
const { MemoryCache } = require("./memoryCache");

let Redis = null;
try {
  Redis = require("ioredis");
} catch {
  Redis = null;
}

const memory = new MemoryCache();

let redis = null;
let redisReady = false;

/**
 * Cache key prefixes for structured caching
 */
const CACHE_PREFIXES = {
  RAG: "rag:",
  EMBEDDING: "emb:",
  SKILL: "skill:",
  GENERATION: "gen:",
  WIKI: "wiki:",
  USER: "user:",
};

async function init() {
  if (!Redis) return false;
  if (redis) return redisReady;

  try {
    redis = new Redis(config.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      retryStrategy: (times) => {
        if (times > 3) return null; // Stop retrying after 3 attempts
        return Math.min(times * 200, 1000);
      },
    });
    redis.on("error", (err) => {
      redisReady = false;
      logger.warn("Redis error (cache disabled)", { error: err?.message || String(err) });
    });
    redis.on("ready", () => {
      redisReady = true;
      logger.info("Redis reconnected");
    });
    await redis.connect();
    redisReady = true;
    logger.info("Redis connected (cache enabled)");
    return true;
  } catch (e) {
    redisReady = false;
    logger.warn("Redis not available; using in-memory cache", { error: e?.message || String(e) });
    return false;
  }
}

/**
 * Build a structured cache key
 * @param {keyof typeof CACHE_PREFIXES} type 
 * @param {string} identifier 
 * @returns {string}
 */
function getCacheKey(type, identifier) {
  const prefix = CACHE_PREFIXES[type] || "";
  return `${prefix}${identifier}`;
}

async function get(key) {
  // try redis first
  if (redisReady && redis) {
    try {
      const raw = await redis.get(key);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      // fall back to memory
    }
  }
  return memory.get(key);
}

async function set(key, value, ttlMs) {
  memory.set(key, value, ttlMs);
  if (redisReady && redis) {
    try {
      const raw = JSON.stringify(value);
      if (ttlMs) {
        await redis.set(key, raw, "PX", ttlMs);
      } else {
        await redis.set(key, raw);
      }
    } catch {
      // ignore
    }
  }
}

async function del(key) {
  memory.delete(key);
  if (redisReady && redis) {
    try {
      await redis.del(key);
    } catch {
      // ignore
    }
  }
}

/**
 * Batch get multiple keys
 * @param {string[]} keys 
 * @returns {Promise<Map<string, any>>}
 */
async function mget(keys) {
  const results = new Map();

  if (redisReady && redis && keys.length > 0) {
    try {
      const values = await redis.mget(...keys);
      for (let i = 0; i < keys.length; i++) {
        if (values[i]) {
          try {
            results.set(keys[i], JSON.parse(values[i]));
          } catch {
            results.set(keys[i], null);
          }
        }
      }
      return results;
    } catch {
      // fall back to memory
    }
  }

  // Memory fallback
  for (const key of keys) {
    const value = memory.get(key);
    if (value !== undefined) {
      results.set(key, value);
    }
  }

  return results;
}

/**
 * Batch set multiple key-value pairs
 * @param {Array<{key: string, value: any, ttlMs?: number}>} items 
 */
async function mset(items) {
  // Set in memory first
  for (const { key, value, ttlMs } of items) {
    memory.set(key, value, ttlMs);
  }

  if (redisReady && redis && items.length > 0) {
    try {
      const pipeline = redis.pipeline();
      for (const { key, value, ttlMs } of items) {
        const raw = JSON.stringify(value);
        if (ttlMs) {
          pipeline.set(key, raw, "PX", ttlMs);
        } else {
          pipeline.set(key, raw);
        }
      }
      await pipeline.exec();
    } catch {
      // ignore redis errors
    }
  }
}

/**
 * Delete keys matching a pattern (Redis only)
 * @param {string} pattern - Redis pattern (e.g., "rag:*")
 * @returns {Promise<number>} Number of deleted keys
 */
async function invalidatePattern(pattern) {
  if (!redisReady || !redis) return 0;

  try {
    let cursor = "0";
    let deletedCount = 0;

    do {
      const [newCursor, keys] = await redis.scan(cursor, "MATCH", pattern, "COUNT", 100);
      cursor = newCursor;

      if (keys.length > 0) {
        await redis.del(...keys);
        deletedCount += keys.length;

        // Also remove from memory
        for (const key of keys) {
          memory.delete(key);
        }
      }
    } while (cursor !== "0");

    return deletedCount;
  } catch (err) {
    logger.warn("Pattern invalidation failed", { pattern, error: err?.message });
    return 0;
  }
}

/**
 * Check if a key exists
 * @param {string} key 
 * @returns {Promise<boolean>}
 */
async function exists(key) {
  if (redisReady && redis) {
    try {
      return (await redis.exists(key)) === 1;
    } catch {
      // fall back to memory
    }
  }
  return memory.has(key);
}

/**
 * Get cache statistics
 * @returns {Promise<{redisReady: boolean, memorySize: number, redisKeyCount?: number}>}
 */
async function stats() {
  const result = {
    redisReady,
    memorySize: memory.size || 0,
  };

  if (redisReady && redis) {
    try {
      result.redisKeyCount = await redis.dbsize();
    } catch {
      result.redisKeyCount = -1;
    }
  }

  return result;
}

module.exports = {
  init,
  get,
  set,
  del,
  mget,
  mset,
  exists,
  invalidatePattern,
  getCacheKey,
  stats,
  CACHE_PREFIXES,
  get redisReady() {
    return redisReady;
  },
};
