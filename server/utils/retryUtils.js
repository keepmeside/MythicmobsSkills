/**
 * Retry + timeout helpers for network-bound steps (LLM, RAG, etc).
 */

/**
 * Sleep for ms.
 * @param {number} ms
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Run a promise with a timeout (best-effort; underlying promise is not cancelled).
 * @template T
 * @param {Promise<T>} promise
 * @param {number} timeoutMs
 * @param {string} label
 * @returns {Promise<T>}
 */
async function withTimeout(promise, timeoutMs, label = "operation") {
  const ms = Number(timeoutMs) || 0;
  if (!ms) return promise;

  let t = null;
  const timeoutPromise = new Promise((_, reject) => {
    t = setTimeout(() => {
      const err = new Error(`${label} timed out after ${ms}ms`);
      err.code = "ETIMEDOUT";
      reject(err);
    }, ms);
  });

  try {
    // eslint-disable-next-line no-undef
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (t) clearTimeout(t);
  }
}

function isRetryableError(err) {
  const msg = String(err?.message || "").toLowerCase();
  const code = String(err?.code || "").toUpperCase();
  const status = Number(err?.status || err?.statusCode || err?.response?.status);

  if (status === 429) return true;
  if (status >= 500 && status <= 599) return true;

  if (code === "ETIMEDOUT" || code === "ECONNRESET" || code === "ECONNREFUSED") return true;
  if (msg.includes("timeout")) return true;
  if (msg.includes("rate limit")) return true;
  if (msg.includes("temporarily") && msg.includes("unavailable")) return true;
  return false;
}

/**
 * Retry an async function with exponential backoff + jitter.
 * @template T
 * @param {() => Promise<T>} fn
 * @param {Object} opts
 * @param {number} [opts.attempts=2]
 * @param {number} [opts.baseDelayMs=250]
 * @param {number} [opts.maxDelayMs=4000]
 * @param {(err:any)=>boolean} [opts.shouldRetry]
 * @param {string} [opts.label]
 * @returns {Promise<T>}
 */
async function retryAsync(fn, opts = {}) {
  const attempts = Math.max(1, Number(opts.attempts) || 2);
  const baseDelayMs = Math.max(0, Number(opts.baseDelayMs) || 250);
  const maxDelayMs = Math.max(baseDelayMs, Number(opts.maxDelayMs) || 4000);
  const shouldRetry = typeof opts.shouldRetry === "function" ? opts.shouldRetry : isRetryableError;
  const label = String(opts.label || "operation");

  let lastErr = null;
  for (let i = 1; i <= attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const retryable = shouldRetry(err);
      if (!retryable || i === attempts) throw err;

      const exp = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, i - 1));
      const jitter = Math.floor(Math.random() * Math.min(250, exp));
      const delay = exp + jitter;

      // eslint-disable-next-line no-console
      // console.debug(`[retryAsync] ${label} failed (attempt ${i}/${attempts}), retrying in ${delay}ms: ${err?.message}`);
      await sleep(delay);
    }
  }

  // should be unreachable, but keep TS/linters happy
  throw lastErr || new Error(`${label} failed`);
}

module.exports = {
  sleep,
  withTimeout,
  retryAsync,
  isRetryableError,
};


