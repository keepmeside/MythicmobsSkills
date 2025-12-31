/**
 * Advanced MythicMobs 5 Mechanics Constants
 * Phase 4: Metaskills, Skill Trees, Advanced Mechanics
 *
 * @module constants/advancedMechanics
 */

/** Metaskill trigger configuration */
interface TriggerConfig {
  description: string;
  targetContext: string;
  commonUse: string;
}

/** Skill chain phase */
interface ChainPhase {
  phase: string;
  delay?: string | number;
  purpose: string;
}

/** Skill chain pattern */
interface ChainPattern {
  description: string;
  structure: ChainPhase[];
  example: string;
}

/** Advanced mechanic configuration */
interface MechanicConfig {
  required: string[];
  recommended?: string[];
  optional: string[];
  targeters: string[];
}

/** SkillTree configuration */
interface SkillTreeConfig {
  description: string;
  structure: Record<string, string>;
  example: string;
}

/**
 * Metaskill configuration - skills that call other skills.
 * Used in skill{}, projectile onTick/onHit/onEnd, aura onTick, etc.
 */
export const METASKILL_TRIGGERS: Readonly<Record<string, TriggerConfig>> = Object.freeze({
  // Projectile callbacks
  onTick: {
    description: 'Called every tick while projectile is active',
    targetContext: '@origin (projectile location)',
    commonUse: 'Particles, trail effects',
  },
  onHit: {
    description: 'Called when projectile hits an entity',
    targetContext: '@target (hit entity)',
    commonUse: 'Damage, debuffs, explosions',
  },
  onEnd: {
    description: 'Called when projectile ends (expires or hits)',
    targetContext: '@origin (final location)',
    commonUse: 'Explosion effects, area damage',
  },

  // Aura callbacks
  onStart: {
    description: 'Called when aura starts',
    targetContext: '@self (caster)',
    commonUse: 'Buff notifications, initial effects',
  },
  onTick_aura: {
    description: 'Called every interval while aura is active',
    targetContext: '@EntitiesInRadius',
    commonUse: 'Periodic damage, healing, effects',
  },
  onEnd_aura: {
    description: 'Called when aura expires',
    targetContext: '@self (caster)',
    commonUse: 'Cleanup effects, final burst',
  },

  // Totem callbacks
  onSpawn: {
    description: 'Called when totem entity spawns',
    targetContext: '@self (totem)',
    commonUse: 'Spawn effects, announcements',
  },
  onDeath: {
    description: 'Called when totem dies/expires',
    targetContext: '@self (totem location)',
    commonUse: 'Death effects, area damage',
  },
});

/**
 * Skill chain patterns for complex skill compositions
 */
export const SKILL_CHAIN_PATTERNS: Readonly<Record<string, ChainPattern>> = Object.freeze({
  // Windup -> Cast -> Impact pattern
  WINDUP_CAST_IMPACT: {
    description: 'Classic spell pattern with charging phase',
    structure: [
      { phase: 'Windup', delay: 0, purpose: 'Visual warning, charging effects' },
      { phase: 'Cast', delay: '~20 ticks', purpose: 'Main mechanic execution' },
      { phase: 'Impact', delay: '~5 ticks after cast', purpose: 'Final effects, damage' },
    ],
    example: `
WindupSkill:
  Skills:
  - effect:particles{p=FLAME;a=20} @self
  - delay 20
  - skill{skill=CastSkill}

CastSkill:
  Skills:
  - projectile{v=20;i=1;onTick=TrailEffect;onHit=ImpactDamage} @forward{f=20}`,
  },

  // DoT (Damage over Time) pattern
  DOT_AURA: {
    description: 'Periodic damage/effect over time',
    structure: [
      { phase: 'Apply', purpose: 'Apply aura to target' },
      { phase: 'Tick', purpose: 'Periodic effect every interval' },
      { phase: 'Expire', purpose: 'Aura ends naturally' },
    ],
    example: `
ApplyPoison:
  Skills:
  - aura{auraName=PoisonAura;d=100;i=20;onTick=PoisonTick} @target

PoisonTick:
  Skills:
  - damage{a=2;i=true} @self
  - effect:particles{p=SPELL_MOB;c=#00FF00} @self`,
  },

  // Summon + Control pattern
  SUMMON_MINION: {
    description: 'Summon helper entity with AI',
    structure: [
      { phase: 'Summon', purpose: 'Create minion entity' },
      { phase: 'Control', purpose: 'Minion AI/behavior' },
      { phase: 'Death', purpose: 'Minion death effects' },
    ],
    example: `
SummonMinion:
  Skills:
  - summon{type=ZOMBIE;m=MyMinion;d=200} @self

# MyMinion must be defined in Mobs YAML with appropriate Skills/AI`,
  },
});

/**
 * Advanced mechanic types with required/optional parameters
 */
export const ADVANCED_MECHANICS: Readonly<Record<string, MechanicConfig>> = Object.freeze({
  // Projectile variants
  projectile: {
    required: ['v (velocity)'],
    recommended: ['i (interval)', 'onTick', 'onHit', 'onEnd'],
    optional: ['d (duration)', 'g (gravity)', 'ho (hitOffset)', 'se (stopAtEntity)'],
    targeters: ['@Forward', '@Target', '@Location'],
  },
  missile: {
    required: ['v (velocity)'],
    recommended: ['onTick', 'onHit'],
    optional: ['d (duration)', 'ht (homing target)'],
    targeters: ['@Target', '@NearestEntity'],
  },
  orbital: {
    required: ['r (radius)', 'p (points)'],
    recommended: ['onTick', 'onHit'],
    optional: ['d (duration)', 'rx/ry/rz (rotation)'],
    targeters: ['@self', '@target'],
  },

  // Aura types
  aura: {
    required: ['auraName', 'd (duration)'],
    recommended: ['i (interval)', 'r (radius)', 'onTick'],
    optional: ['onStart', 'onEnd', 'charges', 'maxStacks'],
    targeters: ['@self', '@target'],
  },

  // Totem
  totem: {
    required: ['m (mob type)'],
    recommended: ['d (duration)', 'onSpawn', 'onDeath'],
    optional: ['yaw', 'maxCharges'],
    targeters: ['@self', '@forward'],
  },

  // Skill call
  skill: {
    required: ['skill (skill name)'],
    optional: ['sync', 'power', 'delay'],
    targeters: ['inherits parent targeter'],
  },

  // Summon
  summon: {
    required: ['type (entity type)'],
    recommended: ['m (mob name)', 'd (duration)'],
    optional: ['a (amount)', 'r (radius)', 'copyThreatTable'],
    targeters: ['@self', '@target', '@forward'],
  },
});

/**
 * SkillTree mechanic for progressive skill unlocks (MM5 Premium).
 * Note: This is a premium feature in MythicMobs.
 */
export const SKILLTREE_CONFIG: SkillTreeConfig = Object.freeze({
  description: 'Progressive skill unlock system (MM5 Premium)',
  structure: {
    tree: 'Named skill tree containing nodes',
    node: 'Individual skill/ability in tree',
    tier: 'Level/row in tree (unlocks progressively)',
    cost: 'Points required to unlock',
  },
  example: `
# SkillTrees/MyTree.yml
MySkillTree:
  Id: warrior_tree
  Type: PASSIVE
  Nodes:
    tier1_strength:
      Tier: 1
      Cost: 1
      Skills:
      - modifyAttribute{a=GENERIC_ATTACK_DAMAGE;am=2;o=ADD}
    tier2_rage:
      Tier: 2
      Cost: 2
      Requires:
      - tier1_strength
      Skills:
      - aura{auraName=RageBuff;d=100}`,
});

/**
 * Trigger list for skill activation
 */
export const SKILL_TRIGGERS: readonly string[] = Object.freeze([
  // Combat
  '~onAttack',
  '~onDamaged',
  '~onCombat',
  '~onKill',
  '~onDeath',

  // Movement
  '~onJump',
  '~onSprint',
  '~onCrouch',

  // Interaction
  '~onInteract',
  '~onRightClick',
  '~onLeftClick',
  '~onShoot',

  // Timer
  '~onTimer:X',

  // Spawn/Despawn
  '~onSpawn',
  '~onDespawn',
  '~onLoad',

  // Health
  '~onHealthChange',
  '~onLowHealth',

  // Signal (cross-skill communication)
  '~onSignal:NAME',
]);

/**
 * Common targeter list
 */
export const ADVANCED_TARGETERS: readonly string[] = Object.freeze([
  // Entity targeters
  '@self',
  '@target',
  '@trigger',
  '@NearestEntity{r=X}',
  '@EntitiesInRadius{r=X}',
  '@PlayersInRadius{r=X}',
  '@MobsInRadius{r=X}',
  '@LivingInRadius{r=X}',

  // Location targeters
  '@forward{f=X}',
  '@targetLocation',
  '@selfLocation',
  '@origin',
  '@Location{w=world;x=X;y=Y;z=Z}',
  '@RandomLocationInRadius{r=X}',

  // Line/Cone
  '@Line{r=X;d=Y}',
  '@Cone{a=X;r=Y}',
  '@Ring{r=X;p=Y}',
]);

// CommonJS compatibility
module.exports = {
  METASKILL_TRIGGERS,
  SKILL_CHAIN_PATTERNS,
  ADVANCED_MECHANICS,
  SKILLTREE_CONFIG,
  SKILL_TRIGGERS,
  ADVANCED_TARGETERS,
};

