/**
 * YAML sanitization and cleaning utilities
 * 
 * @module utils/yamlSanitizer
 */

/**
 * Remove code fences (```yaml, ```) from text
 * @param {string} text - Text that may contain code fences
 * @returns {string} Text with code fences removed
 */
function stripCodeFences(text) {
  if (!text) return "";
  let t = String(text);

  // remove leading fence: ```yaml / ``` / ```anything
  t = t.replace(/^\s*```[a-zA-Z0-9_-]*\s*\n?/i, "");
  // remove trailing fence
  t = t.replace(/\n?\s*```\s*$/i, "");
  // if model inserted multiple fences, remove residual standalone fences
  t = t.replace(/^\s*```\s*$/gim, "");

  return t.trim();
}

/**
 * Remove filename headers from YAML text
 * @param {string} yamlText - YAML text that may contain filename headers
 * @returns {string} YAML text with filename headers removed
 */
function stripFilenameHeaders(yamlText) {
  let t = String(yamlText || "");

  // Common cases: Skills/FireStorm.yml, Mobs/Marker.yml, FireStorm.yml, FireStorm.yml:
  t = t.replace(/^\s*(?:[\w\-\s]+\/)?[\w\-\s]+\.ya?ml:?\s*$/gim, "");

  // Also remove explicit "Skills/" or "Mobs/" prefix lines even if weird spacing
  t = t.replace(/^\s*(Skills|Mobs)\s*\/\s*[\w\-\s]+\.ya?ml:?\s*$/gim, "");

  return t.trim();
}

/**
 * Unwrap root "Skills:" key if present
 * @param {string} yamlText - YAML text that may have root Skills key
 * @returns {string} YAML text with root Skills key unwrapped
 */
function unwrapRootSkillsKey(yamlText) {
  const raw = String(yamlText || "");
  const lines = raw.split("\n");

  // Find first non-empty, non-comment line
  const firstIdx = lines.findIndex((l) => {
    const t = l.trim();
    return t.length > 0 && !t.startsWith("#");
  });
  if (firstIdx === -1) return raw;

  if (!/^Skills:\s*$/i.test(lines[firstIdx].trim())) return raw;

  // Remove that line; then unindent the rest by minimum indentation observed
  const after = lines.slice(firstIdx + 1);
  const indentCandidates = after
    .map((l) => {
      const t = l.trim();
      if (!t || t.startsWith("#")) return null;
      const m = l.match(/^(\s+)/);
      return m ? m[1].length : 0;
    })
    .filter((n) => typeof n === "number" && n > 0);

  const minIndent = indentCandidates.length ? Math.min(...indentCandidates) : 2;

  const unindented = after.map((l) => {
    if (!l.trim()) return l;
    if (l.startsWith("#")) return l;
    if (l.length <= minIndent) return l;
    return l.slice(minIndent);
  });

  return unindented.join("\n").trim();
}

/**
 * Sanitize YAML candidate by removing code fences, filename headers, and unwrapping root keys
 * @param {string} yamlCandidate - Raw YAML text from LLM
 * @returns {string} Sanitized YAML text
 */
function sanitizeYamlCandidate(yamlCandidate) {
  if (!yamlCandidate) return "";
  let sanitized = String(yamlCandidate);
  sanitized = stripCodeFences(sanitized);
  sanitized = stripFilenameHeaders(sanitized);
  sanitized = unwrapRootSkillsKey(sanitized);
  return sanitized.trim();
}

module.exports = {
  stripCodeFences,
  stripFilenameHeaders,
  unwrapRootSkillsKey,
  sanitizeYamlCandidate
};




