/**
 * JSON utility functions
 *
 * @module utils/jsonUtils
 */

/**
 * Safely extract JSON from text that may contain other content.
 * Finds the first { and last } and attempts to parse.
 */
export function safeJsonExtract(text: string | null | undefined): Record<string, unknown> | null {
  const s = String(text || '');
  const firstBrace = s.indexOf('{');
  const lastBrace = s.lastIndexOf('}');

  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    return null;
  }

  const candidate = s.slice(firstBrace, lastBrace + 1);
  try {
    return JSON.parse(candidate) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Normalize "none" values to empty string.
 * Handles null, undefined, and variations of "none", "null", "no", "n/a".
 */
export function normNone(x: unknown): string {
  if (x == null) return '';
  const s = String(x).trim();
  if (!s) return '';
  if (/^(none|null|no|n\/a)$/i.test(s)) return '';
  return s;
}

// CommonJS compatibility
module.exports = {
  safeJsonExtract,
  normNone,
};

