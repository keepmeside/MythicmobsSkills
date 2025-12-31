/**
 * Utilities for separating skill and mob YAML from mixed content
 * 
 * @module utils/domainSeparator
 */

/**
 * Extract skill blocks from YAML text
 * @param {string} yamlText - YAML text that may contain skills
 * @returns {Array<string>} Array of skill block strings
 */
function extractSkills(yamlText) {
  if (!yamlText) return [];
  
  const lines = String(yamlText).split("\n");
  const skills = [];
  let currentSkill = null;
  let inSkill = false;
  let indentLevel = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    
    // Skip empty lines and comments at root level
    if (!trimmed || trimmed.startsWith("#")) {
      if (inSkill && currentSkill) {
        currentSkill.push(line);
      }
      continue;
    }

    // Detect skill block start (line with colon at root level, not indented)
    const match = line.match(/^(\s*)([A-Za-z0-9_\-]+):\s*$/);
    if (match && !match[1]) {
      // Root level key - could be skill or mob
      if (currentSkill && inSkill) {
        skills.push(currentSkill.join("\n"));
      }
      currentSkill = [line];
      inSkill = true;
      indentLevel = 0;
    } else if (inSkill && currentSkill) {
      // Continue current skill block
      currentSkill.push(line);
      
      // Check if we've left the skill block (back to root level)
      if (line.match(/^[A-Za-z0-9_\-]+:\s*$/) && !line.startsWith(" ")) {
        // New root level key - end current skill
        skills.push(currentSkill.slice(0, -1).join("\n"));
        currentSkill = [line];
      }
    }
  }

  if (currentSkill && inSkill) {
    skills.push(currentSkill.join("\n"));
  }

  return skills.filter(s => s.trim().length > 0);
}

/**
 * Extract mob blocks from YAML text
 * @param {string} yamlText - YAML text that may contain mobs
 * @returns {Array<string>} Array of mob block strings
 */
function extractMobs(yamlText) {
  if (!yamlText) return [];
  
  const lines = String(yamlText).split("\n");
  const mobs = [];
  let currentMob = null;
  let inMob = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    
    if (!trimmed || trimmed.startsWith("#")) {
      if (inMob && currentMob) {
        currentMob.push(line);
      }
      continue;
    }

    // Detect mob block (similar to skills but look for mob-specific patterns)
    const match = line.match(/^(\s*)([A-Za-z0-9_\-]+):\s*$/);
    if (match && !match[1]) {
      if (currentMob && inMob) {
        mobs.push(currentMob.join("\n"));
      }
      currentMob = [line];
      inMob = true;
    } else if (inMob && currentMob) {
      currentMob.push(line);
      
      if (line.match(/^[A-Za-z0-9_\-]+:\s*$/) && !line.startsWith(" ")) {
        mobs.push(currentMob.slice(0, -1).join("\n"));
        currentMob = [line];
      }
    }
  }

  if (currentMob && inMob) {
    mobs.push(currentMob.join("\n"));
  }

  // Heuristic: treat a block as a mob only if it contains typical mob fields
  // e.g. "Type:", "Health:", or "Options:" at nested indentation.
  const isMobBlock = (block) => {
    if (!block) return false;
    const lines = block.split("\n");
    return lines.some((line) => {
      const trimmed = line.trimStart();
      return (
        trimmed.startsWith("Type:") ||
        trimmed.startsWith("Health:") ||
        trimmed.startsWith("Options:")
      );
    });
  };

  return mobs
    .filter((m) => m.trim().length > 0)
    .filter(isMobBlock);
}

/**
 * Separate skill and mob YAML from mixed content
 * @param {string} yamlText - Mixed YAML text
 * @returns {Object} Object with skillYaml and mobYaml properties
 */
function separateDomains(yamlText) {
  if (!yamlText) {
    return { skillYaml: "", mobYaml: "" };
  }

  const skills = extractSkills(yamlText);
  const mobs = extractMobs(yamlText);

  return {
    skillYaml: skills.join("\n\n"),
    mobYaml: mobs.join("\n\n")
  };
}

/**
 * Merge mob YAML blocks
 * @param {string} existing - Existing mob YAML
 * @param {string} additional - Additional mob YAML to merge
 * @returns {string} Merged mob YAML
 */
function mergeMobYaml(existing, additional) {
  if (!existing) return additional || "";
  if (!additional) return existing;
  
  // Simple merge: append if not duplicate
  const existingMobs = extractMobs(existing);
  const additionalMobs = extractMobs(additional);
  
  const merged = [...existingMobs];
  for (const mob of additionalMobs) {
    const mobName = mob.split(":")[0]?.trim();
    if (mobName && !existingMobs.some(m => m.startsWith(mobName + ":"))) {
      merged.push(mob);
    }
  }
  
  return merged.join("\n\n");
}

module.exports = {
  extractSkills,
  extractMobs,
  separateDomains,
  mergeMobYaml
};




