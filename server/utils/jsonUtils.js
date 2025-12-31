/**
 * JSON utility functions
 * 
 * @module utils/jsonUtils
 */

/**
 * Safely extract JSON from text that may contain other content
 * @param {string} text - Text that may contain JSON
 * @returns {Object|null} Parsed JSON object or null if not found
 */
function safeJsonExtract(text) {
  const s = String(text || "");
  const firstBrace = s.indexOf("{");
  const lastBrace = s.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) return null;
  const candidate = s.slice(firstBrace, lastBrace + 1);
  try {
    return JSON.parse(candidate);
  } catch {
    return null;
  }
}

/**
 * Normalize "none" values to empty string
 * @param {*} x - Value to normalize
 * @returns {string} Normalized string value
 */
function normNone(x) {
  if (x == null) return "";
  const s = String(x).trim();
  if (!s) return "";
  if (/^(none|null|no|n\/a)$/i.test(s)) return "";
  return s;
}

module.exports = {
  safeJsonExtract,
  normNone
};




