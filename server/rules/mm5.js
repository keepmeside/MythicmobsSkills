/**
 * MythicMobs 5 Rule Specifications
 * Phase 4: Enhanced with Metaskill and Advanced Mechanic rules
 */

const RULE_SPECS_MM5 = [
    // ==========================================
    // METASKILL RULES (Phase 4)
    // ==========================================
    {
        id: "SKILL_MECHANIC_MISSING_SKILL_PARAM",
        pack: "metaskill",
        version: "5.x",
        severity: "error",
        priority: 10,
        fix: { actionId: "ADD_MISSING_SKILL_NAME_PARAM", confidence: "medium" },
        message: "skill{} mechanic must specify which meta-skill to run (e.g., skill{skill=AnotherSkill})."
    },
    {
        id: "SKILL_MECHANIC_USE_ALIAS_S",
        pack: "metaskill",
        version: "5.x",
        severity: "warning",
        priority: 50,
        fix: { actionId: "SKILL_ALIAS_S_TO_SKILL", confidence: "high" },
        message: "Prefer skill{skill=Name} instead of shorthand skill{s=Name} for consistency."
    },
    {
        id: "METASKILL_UNDEFINED_REFERENCE",
        pack: "metaskill",
        version: "5.x",
        severity: "warning",
        priority: 15,
        fix: null,
        message: "Referenced skill not defined in output. Ensure the skill block exists or is defined elsewhere."
    },
    {
        id: "METASKILL_CIRCULAR_REFERENCE",
        pack: "metaskill",
        version: "5.x",
        severity: "error",
        priority: 5,
        fix: null,
        message: "Circular skill reference detected. Skill chains must not create infinite loops."
    },

    // ==========================================
    // PROJECTILE RULES
    // ==========================================
    {
        id: "PROJECTILE_MISSING_VELOCITY_CHAIN",
        pack: "projectile",
        version: "5.x",
        severity: "error",
        priority: 20,
        fix: { actionId: "INSERT_DEFAULT_PROJECTILE_VELOCITY", confidence: "high" },
        message: "Projectile skills should define velocity (either via projectile options or projectilevelocity/velocity chain)."
    },
    {
        id: "PROJECTILE_ONTICK_MISSING_ORIGIN_TARGETER",
        pack: "projectile",
        version: "5.x",
        severity: "warning",
        priority: 25,
        fix: { actionId: "INJECT_ORIGIN_TARGETER", confidence: "medium" },
        message: "onTick skills should typically use @origin targeter to affect projectile location."
    },
    {
        id: "PROJECTILE_ONHIT_MISSING_TARGET_TARGETER",
        pack: "projectile",
        version: "5.x",
        severity: "warning",
        priority: 25,
        fix: { actionId: "INJECT_TARGET_TARGETER", confidence: "medium" },
        message: "onHit skills should use @target or entity-targeting to affect hit entity."
    },

    // ==========================================
    // AURA RULES (Phase 4 Enhanced)
    // ==========================================
    {
        id: "AURA_WITHOUT_RADIUS",
        pack: "aura",
        version: "5.x",
        severity: "error",
        priority: 4,
        fix: { actionId: "INJECT_DEFAULT_RADIUS", confidence: "high" },
        message: "Aura should define radius."
    },
    {
        id: "AURA_MISSING_DURATION",
        pack: "aura",
        version: "5.x",
        severity: "error",
        priority: 4,
        fix: { actionId: "INJECT_DEFAULT_AURA_DURATION", confidence: "high" },
        message: "Aura should define duration (d=ticks)."
    },
    {
        id: "AURA_ONTICK_WITHOUT_INTERVAL",
        pack: "aura",
        version: "5.x",
        severity: "warning",
        priority: 30,
        fix: { actionId: "INJECT_DEFAULT_AURA_INTERVAL", confidence: "medium" },
        message: "Aura with onTick should define interval (i=ticks) for tick frequency."
    },
    {
        id: "AURA_MISSING_NAME",
        pack: "aura",
        version: "5.x",
        severity: "error",
        priority: 3,
        fix: { actionId: "INJECT_DEFAULT_AURA_NAME", confidence: "medium" },
        message: "Aura should have auraName for identification and stacking control."
    },

    // ==========================================
    // TOTEM RULES (Phase 4 Enhanced)
    // ==========================================
    {
        id: "TOTEM_NO_DURATION",
        pack: "totem",
        version: "5.x",
        severity: "error",
        priority: 4,
        fix: { actionId: "INJECT_DEFAULT_TOTEM_DURATION", confidence: "medium" },
        message: "Totem should define duration."
    },
    {
        id: "TOTEM_MISSING_MOB_TYPE",
        pack: "totem",
        version: "5.x",
        severity: "error",
        priority: 3,
        fix: { actionId: "INJECT_DEFAULT_TOTEM_MOB", confidence: "low" },
        message: "Totem should specify mob type (m=MobName) for the summoned entity."
    },

    // ==========================================
    // SUMMON RULES (Phase 4)
    // ==========================================
    {
        id: "SUMMON_MISSING_TYPE",
        pack: "summon",
        version: "5.x",
        severity: "error",
        priority: 3,
        fix: { actionId: "INJECT_DEFAULT_SUMMON_TYPE", confidence: "low" },
        message: "Summon mechanic requires entity type."
    },
    {
        id: "SUMMON_MOB_UNDEFINED",
        pack: "summon",
        version: "5.x",
        severity: "warning",
        priority: 20,
        fix: null,
        message: "Referenced mob in summon{m=...} should be defined in Mobs YAML."
    },

    // ==========================================
    // VELOCITY RULES
    // ==========================================
    {
        id: "VELOCITY_TARGETER_SELF_SUSPICIOUS",
        pack: "velocity",
        version: "5.x",
        severity: "warning",
        priority: 7,
        fix: { actionId: "VELOCITY_TO_FORWARD", confidence: "high" },
        message: "Velocity mechanics using @Self usually do nothing (or move relative to self). Prefer @Forward{f=...} for shooting.",
    },

    // ==========================================
    // DAMAGE RULES
    // ==========================================
    {
        id: "TARGETER_MISSING_FOR_DAMAGE",
        pack: "damage",
        version: "5.x",
        severity: "error",
        priority: 5,
        fix: { actionId: "INJECT_TARGETER_TRIGGER", confidence: "high" },
        message: "Damage mechanic should define a targeter.",
    },
    {
        id: "DAMAGE_WITHOUT_AMOUNT",
        pack: "damage",
        version: "5.x",
        severity: "error",
        priority: 3,
        fix: { actionId: "INJECT_DEFAULT_DAMAGE", confidence: "high" },
        message: "Damage requires amount parameter.",
    },

    // ==========================================
    // POTION RULES
    // ==========================================
    {
        id: "POTION_MISSING_DURATION",
        pack: "potion",
        version: "5.x",
        severity: "error",
        priority: 4,
        fix: { actionId: "INJECT_DEFAULT_POTION_DURATION", confidence: "high" },
        message: "Potion should define duration.",
    },
    {
        id: "POTION_MISSING_TYPE",
        pack: "potion",
        version: "5.x",
        severity: "error",
        priority: 3,
        fix: { actionId: "INJECT_DEFAULT_POTION_TYPE", confidence: "medium" },
        message: "Potion should specify effect type."
    },

    // ==========================================
    // GENERAL STRUCTURE RULES
    // ==========================================
    {
        id: "SKILL_MISSING_COOLDOWN",
        pack: "structure",
        version: "5.x",
        severity: "info",
        priority: 100,
        fix: { actionId: "INJECT_DEFAULT_COOLDOWN", confidence: "high" },
        message: "Skill block should define Cooldown for proper timing control."
    },
    {
        id: "MECHANIC_LINE_INVALID_SYNTAX",
        pack: "structure",
        version: "5.x",
        severity: "error",
        priority: 1,
        fix: null,
        message: "Mechanic line has invalid syntax. Check brackets and parameters."
    },

    // ==========================================
    // SKILL TREE RULES (Phase 4 - Advanced)
    // ==========================================
    {
        id: "SKILL_TREE_CIRCULAR_DEPENDENCY",
        pack: "skilltree",
        version: "5.x",
        severity: "error",
        priority: 1,
        fix: null,
        message: "Circular skill reference detected. Skill chains must not create infinite loops."
    },
    {
        id: "SKILL_TREE_MAX_DEPTH_EXCEEDED",
        pack: "skilltree",
        version: "5.x",
        severity: "warning",
        priority: 10,
        fix: null,
        message: "Skill tree depth exceeds recommended maximum (10). Consider flattening the skill chain."
    },
    {
        id: "SKILL_TREE_UNDEFINED_REFERENCE",
        pack: "skilltree",
        version: "5.x",
        severity: "warning",
        priority: 15,
        fix: null,
        message: "Skill references undefined skill. Ensure all referenced skills are defined."
    },
    {
        id: "SKILL_TREE_ORPHAN_SKILL",
        pack: "skilltree",
        version: "5.x",
        severity: "info",
        priority: 50,
        fix: null,
        message: "Skill is not referenced by any other skill or trigger. Consider if this is intentional."
    }
];

/**
 * Rule packs for categorization and filtering
 */
const RULE_PACKS = Object.freeze({
    metaskill: "Metaskill/skill chain rules",
    projectile: "Projectile mechanic rules",
    aura: "Aura mechanic rules",
    totem: "Totem mechanic rules",
    summon: "Summon mechanic rules",
    velocity: "Velocity mechanic rules",
    damage: "Damage mechanic rules",
    potion: "Potion mechanic rules",
    structure: "General YAML structure rules",
    skilltree: "Skill tree and nested skill rules",
});

module.exports = { RULE_SPECS_MM5, RULE_PACKS };

