/**
 * Simple in-memory rate limiter (Redis-optional later).
 * Uses a sliding window counter keyed by IP + route group.
 */

const config = require("../config/env");
const { MemoryCache } = require("../cache/memoryCache");

const mem = new MemoryCache();

function getClientIp(req) {
  const xf = req.headers["x-forwarded-for"];
  if (typeof xf === "string" && xf.trim()) return xf.split(",")[0].trim();
  return req.ip || req.connection?.remoteAddress || "unknown";
}

/**
 * Create a rate limiter middleware.
 * @param {Object} opts
 * @param {string} opts.keyPrefix
 * @param {number} opts.windowMs
 * @param {number} opts.max
 */
function rateLimit({ keyPrefix, windowMs = config.RATE_LIMIT_WINDOW_MS, max = config.RATE_LIMIT_MAX_REQUESTS }) {
  // In non-production, relax the limits heavily to make local testing easier
  const isDev = process.env.NODE_ENV !== "production";
  const w = Number(windowMs) || 15 * 60 * 1000;
  const m = Number(max) || 10;

  const effectiveMax = isDev ? m * 10 : m;

  return (req, res, next) => {
    const ip = getClientIp(req);
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();

    let bucket = mem.get(key);
    if (!bucket) bucket = { start: now, count: 0 };

    // reset window
    if (now - bucket.start >= w) {
      bucket = { start: now, count: 0 };
    }

    bucket.count += 1;
    mem.set(key, bucket, w);

    const remaining = Math.max(0, effectiveMax - bucket.count);
    res.setHeader("X-RateLimit-Limit", String(effectiveMax));
    res.setHeader("X-RateLimit-Remaining", String(remaining));
    res.setHeader("X-RateLimit-Reset", String(bucket.start + w));

    if (bucket.count > effectiveMax) {
      return res.status(429).json({
        error: "RATE_LIMITED",
        message: "Too many requests. Please try again later.",
      });
    }

    next();
  };
}

module.exports = { rateLimit };




