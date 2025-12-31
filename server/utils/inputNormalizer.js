/**
 * Input normalization utilities
 * 
 * @module utils/inputNormalizer
 */

const { normNone } = require("./jsonUtils");

/**
 * Normalize input payload to standard format
 * @param {Object} payload - Raw input payload
 * @returns {Object} Normalized input object
 */
function normalizeInput(payload) {
  return {
    mode: (payload?.mode || "auto").toLowerCase(), // auto|skill|mob|both
    freeform: normNone(payload?.freeform),

    // skill
    skill_name: normNone(payload?.skill_name) || normNone(payload?.skill?.skill_name),
    conditions_input: normNone(payload?.conditions_input) || normNone(payload?.skill?.conditions_input),
    mechanic_input: normNone(payload?.mechanic_input) || normNone(payload?.skill?.mechanic_input),
    effect_input: normNone(payload?.effect_input) || normNone(payload?.skill?.effect_input),
    damage_input: normNone(payload?.damage_input) || normNone(payload?.skill?.damage_input),
    cooldown: payload?.cooldown ?? payload?.skill?.cooldown ?? "0",
    range: payload?.range ?? payload?.skill?.range ?? "0",
    target: normNone(payload?.target) || normNone(payload?.skill?.target),
    repeat: normNone(payload?.repeat) || normNone(payload?.skill?.repeat),

    // mob
    mob_name: normNone(payload?.mob_name) || normNone(payload?.mob?.mob_name),
    mob_type: normNone(payload?.mob_type) || normNone(payload?.mob?.mob_type),
    mob_display: normNone(payload?.mob_display) || normNone(payload?.mob?.mob_display),
    mob_health: normNone(payload?.mob_health) || normNone(payload?.mob?.mob_health),
    mob_damage: normNone(payload?.mob_damage) || normNone(payload?.mob?.mob_damage),
    mob_ai: normNone(payload?.mob_ai) || normNone(payload?.mob?.mob_ai),
    mob_options: normNone(payload?.mob_options) || normNone(payload?.mob?.mob_options),

    // Advanced Options
    mythic_version: payload?.mythic_version || "5.x",
    target_type: payload?.target_type || "Single",
    mechanics_checklist: payload?.mechanics_checklist || [],
    generation_mode: payload?.generation_mode || "Standard",

    qualityMode: (payload?.qualityMode || "balanced").toLowerCase(), // fast|balanced|quality
    rag: {
      topK: Number(payload?.rag?.topK || 8),
      maxCharsPerDoc: Number(payload?.rag?.maxCharsPerDoc || 1100),
      maxTotalChars: Number(payload?.rag?.maxTotalChars || 7000),
      refreshWiki: Boolean(payload?.rag?.refreshWiki),
    },
  };
}

module.exports = {
  normalizeInput
};




