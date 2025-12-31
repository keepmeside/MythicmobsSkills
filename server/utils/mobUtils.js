/**
 * Mob-related utility functions
 * 
 * @module utils/mobUtils
 */

const { separateDomains } = require("./domainSeparator");

/**
 * Extract mob references from skill YAML (e.g., m=Zombie)
 * @param {string} skillYaml - Skill YAML text
 * @returns {Set<string>} Set of mob reference names
 */
function extractMobRefsFromSkill(skillYaml) {
  const refs = new Set();
  const re = /\bm\s*=\s*([A-Za-z0-9_-]+)\b/g;
  const s = String(skillYaml || "");
  let m;
  while ((m = re.exec(s)) !== null) {
    if (m[1]) refs.add(m[1]);
  }
  return refs;
}

/**
 * Filter mob YAML to only include referenced mobs
 * @param {string} mobYaml - Mob YAML text
 * @param {Set|Array} refs - Set or array of mob reference names
 * @returns {string} Filtered mob YAML
 */
function filterMobYamlByRefs(mobYaml, refs) {
  const refSet = refs instanceof Set ? refs : new Set(refs || []);
  if (!mobYaml || refSet.size === 0) return String(mobYaml || "").trim();

  const { mobYaml: onlyMobs } = separateDomains(mobYaml);
  if (!onlyMobs) return "";

  const blocks = [];
  const lines = onlyMobs.split("\n");
  let current = [];
  let key = null;

  const flush = () => {
    if (!key || current.length === 0) return;
    if (refSet.has(key)) blocks.push(current.join("\n").trimEnd());
  };

  for (const line of lines) {
    const k = line.match(/^([A-Za-z0-9_-]+):\s*$/);
    if (k && !line.startsWith(" ")) {
      flush();
      key = k[1];
      current = [line];
    } else {
      current.push(line);
    }
  }
  flush();

  // If filtering removed everything but we had mobYaml, keep original (safer)
  const out = blocks.join("\n\n").trim();
  return out || String(onlyMobs).trim();
}

/**
 * Merge two mob YAML strings, keeping unique mob blocks
 * @param {string} existingMobYaml - Existing mob YAML
 * @param {string} newMobYaml - New mob YAML to merge
 * @returns {string} Merged mob YAML
 */
function mergeMobYaml(existingMobYaml, newMobYaml) {
  const a = String(existingMobYaml || "").trim();
  const b = String(newMobYaml || "").trim();
  if (!a) return b;
  if (!b) return a;

  // Merge by top-level mob key, keep first occurrence from existing, then add missing
  const parseKeys = (yaml) => {
    const keys = new Map(); // key -> block
    const lines = yaml.split("\n");
    let current = [];
    let key = null;

    const flush = () => {
      if (!key || current.length === 0) return;
      keys.set(key, current.join("\n").trimEnd());
    };

    for (const line of lines) {
      const k = line.match(/^([A-Za-z0-9_-]+):\s*$/);
      if (k && !line.startsWith(" ")) {
        flush();
        key = k[1];
        current = [line];
      } else {
        current.push(line);
      }
    }
    flush();
    return keys;
  };

  const existingKeys = parseKeys(a);
  const newKeys = parseKeys(b);

  // Start with existing, then add new ones not in existing
  const merged = Array.from(existingKeys.values());
  for (const [key, block] of newKeys) {
    if (!existingKeys.has(key)) {
      merged.push(block);
    }
  }

  return merged.join("\n\n").trim();
}

module.exports = {
  extractMobRefsFromSkill,
  filterMobYamlByRefs,
  mergeMobYaml
};




