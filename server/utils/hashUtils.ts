/**
 * Hash Utilities
 *
 * @module utils/hashUtils
 */

import crypto from 'crypto';

/**
 * Deterministic JSON stringify (stable key order).
 * Handles arrays/objects/primitives; drops functions/undefined like JSON.stringify.
 */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map((v) => stableStringify(v)).join(',')}]`;
  }

  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  const props = keys
    .map((k) => {
      const v = obj[k];
      if (typeof v === 'undefined' || typeof v === 'function') return null;
      return `${JSON.stringify(k)}:${stableStringify(v)}`;
    })
    .filter(Boolean);
  return `{${props.join(',')}}`;
}

/**
 * SHA256 hex digest.
 */
export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

/**
 * Compute a short idempotency key for a request payload.
 * Returns first 32 chars of SHA256 hash.
 */
export function idempotencyKeyFromPayload(payload: unknown): string {
  const stable = stableStringify(payload);
  // short-ish key but still collision-resistant for our use (16 bytes hex)
  return sha256Hex(stable).slice(0, 32);
}

// CommonJS compatibility
module.exports = {
  stableStringify,
  sha256Hex,
  idempotencyKeyFromPayload,
};

