/**
 * Retry + timeout helpers for network-bound steps (LLM, RAG, etc).
 *
 * @module utils/retryUtils
 */

/** Error with code property */
interface ErrorWithCode extends Error {
  code?: string;
  status?: number;
  statusCode?: number;
  response?: { status?: number };
}

/** Options for retryAsync */
interface RetryOptions {
  /** Maximum number of attempts (default: 2) */
  attempts?: number;
  /** Base delay in ms before first retry (default: 250) */
  baseDelayMs?: number;
  /** Maximum delay in ms between retries (default: 4000) */
  maxDelayMs?: number;
  /** Custom function to determine if error is retryable */
  shouldRetry?: (err: unknown) => boolean;
  /** Label for logging */
  label?: string;
}

/**
 * Sleep for ms.
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Run a promise with a timeout (best-effort; underlying promise is not cancelled).
 */
export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label = 'operation'
): Promise<T> {
  const ms = Number(timeoutMs) || 0;
  if (!ms) return promise;

  let t: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    t = setTimeout(() => {
      const err: ErrorWithCode = new Error(`${label} timed out after ${ms}ms`);
      err.code = 'ETIMEDOUT';
      reject(err);
    }, ms);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (t) clearTimeout(t);
  }
}

/**
 * Check if error is retryable (429, 5xx, timeout, rate limit).
 */
export function isRetryableError(err: unknown): boolean {
  const error = err as ErrorWithCode | undefined;
  const msg = String(error?.message || '').toLowerCase();
  const code = String(error?.code || '').toUpperCase();
  const status = Number(error?.status || error?.statusCode || error?.response?.status);

  if (status === 429) return true;
  if (status >= 500 && status <= 599) return true;

  if (code === 'ETIMEDOUT' || code === 'ECONNRESET' || code === 'ECONNREFUSED') return true;
  if (msg.includes('timeout')) return true;
  if (msg.includes('rate limit')) return true;
  if (msg.includes('temporarily') && msg.includes('unavailable')) return true;
  return false;
}

/**
 * Retry an async function with exponential backoff + jitter.
 */
export async function retryAsync<T>(
  fn: () => Promise<T>,
  opts: RetryOptions = {}
): Promise<T> {
  const attempts = Math.max(1, Number(opts.attempts) || 2);
  const baseDelayMs = Math.max(0, Number(opts.baseDelayMs) || 250);
  const maxDelayMs = Math.max(baseDelayMs, Number(opts.maxDelayMs) || 4000);
  const shouldRetry = typeof opts.shouldRetry === 'function' ? opts.shouldRetry : isRetryableError;
  const label = String(opts.label || 'operation');

  let lastErr: unknown = null;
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

      await sleep(delay);
    }
  }

  // should be unreachable, but keep TS happy
  throw lastErr || new Error(`${label} failed`);
}

// CommonJS compatibility
module.exports = {
  sleep,
  withTimeout,
  retryAsync,
  isRetryableError,
};

