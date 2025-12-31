/**
 * Debug utility functions
 * 
 * @module utils/debugUtils
 */

const { DEFAULT_VALUES } = require("../constants/defaults");

/**
 * Truncate text for debug output
 * @param {string} text - Text to truncate
 * @param {number} maxChars - Maximum characters (default from constants)
 * @returns {string} Truncated text
 */
function truncateForDebug(text, maxChars = DEFAULT_VALUES.TRUNCATE_DEBUG_CHARS) {
  const t = String(text || "");
  if (t.length <= maxChars) return t;
  return t.slice(0, maxChars) + "\n...(truncated)";
}

module.exports = {
  truncateForDebug
};




