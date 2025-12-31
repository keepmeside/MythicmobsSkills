/**
 * RAG query templates for MythicMobs wiki retrieval
 * Phase 4: Expanded for metaskills, skill trees, advanced mechanics
 *
 * @module constants/ragQueries
 */

/**
 * Base RAG queries for common mechanics
 */
export const BASE_RAG_QUERIES: readonly string[] = Object.freeze([
  // Core mechanics
  'Skills Mechanics',
  'Skills Conditions',
  'Skills Targeters',
  'Skills Triggers',
  'Skills Effects Particles',

  // Projectiles
  'Projectile',
  'Missile',
  'Orbital',
  'onTick',
  'onHit',
  'onEnd',

  // Basic mechanics
  'Damage',
  'Totem',
  'Aura',
  'Potion',
  'Summon',
]);

/**
 * Extended RAG queries for advanced MM5 features.
 * Used when complexity is high or specific features are detected.
 */
export const ADVANCED_RAG_QUERIES: readonly string[] = Object.freeze([
  // Metaskills
  'skill mechanic',
  'Metaskills',
  'skill chains',
  'nested skills',

  // Aura advanced
  'Aura onTick',
  'Aura stacks',
  'Aura charges',

  // Totem advanced
  'Totem onSpawn',
  'Totem onDeath',

  // SkillTree (Premium)
  'SkillTree',
  'Skill Trees',
  'SkillTree nodes',

  // Advanced targeters
  'Line targeter',
  'Cone targeter',
  'Ring targeter',
  'EntitiesInRadius',
  'LivingInRadius',

  // Advanced mechanics
  'Velocity mechanic',
  'ModifyAttribute',
  'SetVariable',
  'RandomSkill',
  'ChainMissile',

  // Entity AI
  'AI Goal Selectors',
  'AI Target Selectors',
  'Custom AI',

  // Signals
  'Signal mechanic',
  'onSignal trigger',
]);

/**
 * Query patterns for specific mechanic types
 */
export const MECHANIC_RAG_QUERIES: Readonly<Record<string, readonly string[]>> = Object.freeze({
  projectile: ['Projectile', 'Missile', 'onTick', 'onHit', 'onEnd', 'projectile velocity'],
  aura: ['Aura', 'Aura onTick', 'Aura duration', 'Aura stacks'],
  totem: ['Totem', 'Totem onSpawn', 'Totem duration'],
  summon: ['Summon', 'Summon mob', 'minion AI'],
  damage: ['Damage mechanic', 'damage amount', 'ignoreArmor'],
  metaskill: ['skill mechanic', 'Metaskills', 'skill chains', 'nested skills'],
  skilltree: ['SkillTree', 'Skill Trees', 'SkillTree nodes', 'skill progression'],
});

// CommonJS compatibility
module.exports = {
  BASE_RAG_QUERIES,
  ADVANCED_RAG_QUERIES,
  MECHANIC_RAG_QUERIES,
};

