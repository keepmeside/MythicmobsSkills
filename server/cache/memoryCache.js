/**
 * Simple in-memory TTL cache
 */

class MemoryCache {
  constructor() {
    this.map = new Map(); // key -> { value, expiresAt }
  }

  get(key) {
    const item = this.map.get(key);
    if (!item) return null;
    if (item.expiresAt && Date.now() > item.expiresAt) {
      this.map.delete(key);
      return null;
    }
    return item.value;
  }

  set(key, value, ttlMs) {
    const expiresAt = ttlMs ? Date.now() + ttlMs : null;
    this.map.set(key, { value, expiresAt });
  }

  delete(key) {
    this.map.delete(key);
  }
}

module.exports = { MemoryCache };




