const crypto = require("crypto");

/**
 * Deterministic JSON stringify (stable key order).
 * Handles arrays/objects/primitives; drops functions/undefined like JSON.stringify.
 * @param {any} value
 * @returns {string}
 */
function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => stableStringify(v)).join(",")}]`;

  const keys = Object.keys(value).sort();
  const props = keys
    .map((k) => {
      const v = value[k];
      if (typeof v === "undefined" || typeof v === "function") return null;
      return `${JSON.stringify(k)}:${stableStringify(v)}`;
    })
    .filter(Boolean);
  return `{${props.join(",")}}`;
}

/**
 * SHA256 hex digest.
 * @param {string} input
 * @returns {string}
 */
function sha256Hex(input) {
  return crypto.createHash("sha256").update(input).digest("hex");
}

/**
 * Compute a short idempotency key for a request payload.
 * @param {any} payload
 * @returns {string}
 */
function idempotencyKeyFromPayload(payload) {
  const stable = stableStringify(payload);
  // short-ish key but still collision-resistant for our use (16 bytes hex)
  return sha256Hex(stable).slice(0, 32);
}

module.exports = {
  stableStringify,
  sha256Hex,
  idempotencyKeyFromPayload,
};


