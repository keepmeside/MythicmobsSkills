/**
 * Skill Tree Validator
 * Validates nested skill chains and detects circular dependencies
 * Phase 2: Advanced MM5 Support
 */

const logger = require("../utils/logger");

/**
 * Maximum allowed depth for nested skill chains
 */
const MAX_SKILL_DEPTH = 10;

/**
 * Extract skill references from a YAML skill block
 * @param {string} yaml - YAML content
 * @returns {Map<string, string[]>} Map of skill name -> referenced skills
 */
function extractSkillReferences(yaml) {
    const references = new Map();
    const lines = yaml.split("\n");

    let currentSkill = null;

    for (const line of lines) {
        // Match skill definition (top-level key)
        const skillDefMatch = line.match(/^([A-Za-z_][A-Za-z0-9_-]*):\s*$/);
        if (skillDefMatch) {
            currentSkill = skillDefMatch[1];
            if (!references.has(currentSkill)) {
                references.set(currentSkill, []);
            }
            continue;
        }

        if (!currentSkill) continue;

        // Match skill{skill=SkillName} or skill{s=SkillName}
        const skillMechanicMatches = line.matchAll(/skill\s*\{\s*(?:skill|s)\s*=\s*([A-Za-z_][A-Za-z0-9_-]*)/gi);
        for (const match of skillMechanicMatches) {
            const referencedSkill = match[1];
            const refs = references.get(currentSkill) || [];
            if (!refs.includes(referencedSkill)) {
                refs.push(referencedSkill);
                references.set(currentSkill, refs);
            }
        }

        // Match onTick, onHit, onEnd skill references
        const chainMatches = line.matchAll(/on(?:Tick|Hit|End|Start|Timer)\s*=\s*\[\s*([^\]]+)\s*\]/gi);
        for (const match of chainMatches) {
            const skillList = match[1].split(",").map(s => s.trim()).filter(Boolean);
            const refs = references.get(currentSkill) || [];
            for (const s of skillList) {
                if (!refs.includes(s)) {
                    refs.push(s);
                }
            }
            references.set(currentSkill, refs);
        }
    }

    return references;
}

/**
 * Detect circular dependencies in skill references
 * @param {Map<string, string[]>} references 
 * @returns {Array<{cycle: string[], path: string}>}
 */
function detectCircularDependencies(references) {
    const cycles = [];
    const visited = new Set();
    const recursionStack = new Set();

    function dfs(skill, path) {
        if (recursionStack.has(skill)) {
            // Found a cycle
            const cycleStart = path.indexOf(skill);
            const cycle = path.slice(cycleStart);
            cycle.push(skill); // Complete the cycle
            cycles.push({
                cycle,
                path: cycle.join(" -> ")
            });
            return true;
        }

        if (visited.has(skill)) {
            return false;
        }

        visited.add(skill);
        recursionStack.add(skill);
        path.push(skill);

        const refs = references.get(skill) || [];
        for (const ref of refs) {
            dfs(ref, [...path]);
        }

        recursionStack.delete(skill);
        return false;
    }

    for (const skill of references.keys()) {
        if (!visited.has(skill)) {
            dfs(skill, []);
        }
    }

    return cycles;
}

/**
 * Calculate skill tree depth for each skill
 * @param {Map<string, string[]>} references 
 * @returns {Map<string, number>}
 */
function calculateDepths(references) {
    const depths = new Map();
    const inProgress = new Set();

    function getDepth(skill) {
        if (depths.has(skill)) {
            return depths.get(skill);
        }

        if (inProgress.has(skill)) {
            // Circular reference, return 0 to avoid infinite loop
            return 0;
        }

        inProgress.add(skill);

        const refs = references.get(skill) || [];
        if (refs.length === 0) {
            depths.set(skill, 1);
            inProgress.delete(skill);
            return 1;
        }

        let maxChildDepth = 0;
        for (const ref of refs) {
            const childDepth = getDepth(ref);
            maxChildDepth = Math.max(maxChildDepth, childDepth);
        }

        const depth = maxChildDepth + 1;
        depths.set(skill, depth);
        inProgress.delete(skill);
        return depth;
    }

    for (const skill of references.keys()) {
        getDepth(skill);
    }

    return depths;
}

/**
 * Find undefined skill references
 * @param {Map<string, string[]>} references 
 * @returns {Array<{skill: string, undefined: string[]}>}
 */
function findUndefinedReferences(references) {
    const definedSkills = new Set(references.keys());
    const undefined = [];

    for (const [skill, refs] of references) {
        const undefinedRefs = refs.filter(r => !definedSkills.has(r));
        if (undefinedRefs.length > 0) {
            undefined.push({ skill, undefined: undefinedRefs });
        }
    }

    return undefined;
}

/**
 * Validate a skill tree YAML
 * @param {string} yaml 
 * @returns {{
 *   valid: boolean,
 *   issues: Array<{code: string, severity: string, message: string, data?: any}>,
 *   stats: {skillCount: number, maxDepth: number, totalReferences: number}
 * }}
 */
function validateSkillTree(yaml) {
    const issues = [];

    try {
        const references = extractSkillReferences(yaml);
        const skillCount = references.size;

        if (skillCount === 0) {
            return {
                valid: true,
                issues: [],
                stats: { skillCount: 0, maxDepth: 0, totalReferences: 0 }
            };
        }

        // Check for circular dependencies
        const cycles = detectCircularDependencies(references);
        for (const { cycle, path } of cycles) {
            issues.push({
                code: "SKILL_TREE_CIRCULAR_DEPENDENCY",
                severity: "error",
                message: `Circular skill reference detected: ${path}`,
                data: { cycle }
            });
        }

        // Calculate depths
        const depths = calculateDepths(references);
        const maxDepth = Math.max(...depths.values(), 0);

        // Check max depth
        if (maxDepth > MAX_SKILL_DEPTH) {
            issues.push({
                code: "SKILL_TREE_MAX_DEPTH_EXCEEDED",
                severity: "warning",
                message: `Skill tree depth (${maxDepth}) exceeds recommended maximum (${MAX_SKILL_DEPTH})`,
                data: { maxDepth, limit: MAX_SKILL_DEPTH }
            });
        }

        // Find undefined references
        const undefinedRefs = findUndefinedReferences(references);
        for (const { skill, undefined: undefs } of undefinedRefs) {
            issues.push({
                code: "SKILL_TREE_UNDEFINED_REFERENCE",
                severity: "warning",
                message: `Skill "${skill}" references undefined skills: ${undefs.join(", ")}`,
                data: { skill, undefined: undefs }
            });
        }

        // Calculate total references
        let totalReferences = 0;
        for (const refs of references.values()) {
            totalReferences += refs.length;
        }

        return {
            valid: issues.filter(i => i.severity === "error").length === 0,
            issues,
            stats: { skillCount, maxDepth, totalReferences }
        };
    } catch (err) {
        logger.error("[SkillTreeValidator] Validation failed", { error: err.message });
        issues.push({
            code: "SKILL_TREE_PARSE_ERROR",
            severity: "error",
            message: `Failed to parse skill tree: ${err.message}`,
            data: { error: err.message }
        });
        return {
            valid: false,
            issues,
            stats: { skillCount: 0, maxDepth: 0, totalReferences: 0 }
        };
    }
}

/**
 * Get skill tree visualization (for debugging)
 * @param {string} yaml 
 * @returns {string}
 */
function visualizeSkillTree(yaml) {
    const references = extractSkillReferences(yaml);
    const depths = calculateDepths(references);
    const lines = [];

    // Sort by depth (root skills first)
    const sortedSkills = [...references.keys()].sort((a, b) => {
        return (depths.get(a) || 0) - (depths.get(b) || 0);
    });

    for (const skill of sortedSkills) {
        const depth = depths.get(skill) || 1;
        const refs = references.get(skill) || [];
        const indent = "  ".repeat(depth - 1);

        if (refs.length > 0) {
            lines.push(`${indent}${skill} -> [${refs.join(", ")}]`);
        } else {
            lines.push(`${indent}${skill} (leaf)`);
        }
    }

    return lines.join("\n");
}

module.exports = {
    MAX_SKILL_DEPTH,
    extractSkillReferences,
    detectCircularDependencies,
    calculateDepths,
    findUndefinedReferences,
    validateSkillTree,
    visualizeSkillTree
};
