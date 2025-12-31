/**
 * Input normalization utilities
 *
 * @module utils/inputNormalizer
 */

import type { GenerationPayload, NormalizedInput, RAGConfig } from '../types/generator';

const { normNone } = require('./jsonUtils');

/** Input payload with optional nested skill/mob objects */
interface RawPayload extends Partial<GenerationPayload> {
  skill?: Partial<GenerationPayload>;
  mob?: Partial<GenerationPayload>;
}

/**
 * Normalize input payload to standard format.
 * Handles both flat and nested payloads (skill.*, mob.*).
 */
export function normalizeInput(payload: RawPayload | null | undefined): NormalizedInput {
  const p = payload || {};

  const rag: RAGConfig = {
    topK: Number(p.rag?.topK || 8),
    maxCharsPerDoc: Number(p.rag?.maxCharsPerDoc || 1100),
    maxTotalChars: Number(p.rag?.maxTotalChars || 7000),
    refreshWiki: Boolean(p.rag?.refreshWiki),
  };

  return {
    mode: ((p.mode || 'auto') as string).toLowerCase() as NormalizedInput['mode'],
    freeform: normNone(p.freeform),

    // skill
    skill_name: normNone(p.skill_name) || normNone(p.skill?.skill_name),
    conditions_input: normNone(p.conditions_input) || normNone(p.skill?.conditions_input),
    mechanic_input: normNone(p.mechanic_input) || normNone(p.skill?.mechanic_input),
    effect_input: normNone(p.effect_input) || normNone(p.skill?.effect_input),
    damage_input: normNone(p.damage_input) || normNone(p.skill?.damage_input),
    cooldown: String(p.cooldown ?? p.skill?.cooldown ?? '0'),
    range: String(p.range ?? p.skill?.range ?? '0'),
    target: normNone(p.target) || normNone(p.skill?.target),
    repeat: normNone(p.repeat) || normNone(p.skill?.repeat),

    // mob
    mob_name: normNone(p.mob_name) || normNone(p.mob?.mob_name),
    mob_type: normNone(p.mob_type) || normNone(p.mob?.mob_type),
    mob_display: normNone(p.mob_display) || normNone(p.mob?.mob_display),
    mob_health: normNone(p.mob_health) || normNone(p.mob?.mob_health),
    mob_damage: normNone(p.mob_damage) || normNone(p.mob?.mob_damage),
    mob_ai: normNone(p.mob_ai) || normNone(p.mob?.mob_ai),
    mob_options: normNone(p.mob_options) || normNone(p.mob?.mob_options),

    // Advanced Options
    mythic_version: p.mythic_version || '5.x',
    target_type: p.target_type || 'Single',
    mechanics_checklist: p.mechanics_checklist || [],
    generation_mode: p.generation_mode || 'Standard',

    qualityMode: ((p.qualityMode || 'balanced') as string).toLowerCase() as NormalizedInput['qualityMode'],
    rag,
  };
}

// CommonJS compatibility
module.exports = {
  normalizeInput,
};

