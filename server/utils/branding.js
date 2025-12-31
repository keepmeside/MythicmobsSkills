/**
 * Branding utilities for adding headers to YAML
 * 
 * @module utils/branding
 */

const BRAND_SKILL_HEADER =
  "#SKILL TẠO BỞI: MYTHICMOBS GENERATOR AI (FORMAT LẠI NGHE HAY HƠN)\n#AUTHOR AI: SALYYY\n";
const BRAND_MOB_HINT = "#Skill có đi kèm với Mobs. Qua Tab MOBS YAML để xem\n";
const BRAND_MOB_HEADER = "#MOB TẠO BỞI: MYTHICMOBS GENERATOR AI\n#AUTHOR AI: SALYYY\n";

/**
 * Apply branding to skill YAML
 * @param {string} skillYaml - Skill YAML
 * @param {boolean} hasMob - Whether there is mob YAML
 * @returns {string} Branded skill YAML
 */
function brandSkillYaml(skillYaml, hasMob) {
  if (!skillYaml) return "";
  let skillOut = skillYaml.trim();
  if (hasMob && !skillOut.startsWith(BRAND_MOB_HINT.trim())) {
    skillOut = BRAND_MOB_HINT + skillOut;
  }
  if (!skillOut.includes("#SKILL TẠO BỞI")) {
    skillOut = BRAND_SKILL_HEADER + skillOut;
  }
  return skillOut.trimEnd() + "\n";
}

/**
 * Apply branding to mob YAML
 * @param {string} mobYaml - Mob YAML
 * @returns {string} Branded mob YAML
 */
function brandMobYaml(mobYaml) {
  if (!mobYaml || !mobYaml.trim()) return "";
  let mobOut = mobYaml.trim();
  if (!mobOut.includes("#AUTHOR AI: SALYYY")) {
    mobOut = BRAND_MOB_HEADER + mobOut;
  }
  return mobOut.trimEnd() + "\n";
}

module.exports = {
  brandSkillYaml,
  brandMobYaml
};




