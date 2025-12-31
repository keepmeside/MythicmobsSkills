
const { RULE_SPECS_MM5 } = require('./mm5');

function lineIdFromRaw(raw) {
    const m = raw.match(/#L:(\d+)/);
    return m ? `L:${m[1]}` : undefined;
}

function isSkillMechanic(line) {
    return line.mechanic.toLowerCase() === "skill";
}

function isProjectileMechanic(line) {
    const m = line.mechanic.toLowerCase();
    return m === "projectile" || m === "mythicprojectile" || m === "effect:mythicprojectile";
}

function isVelocityMechanic(line) {
    const m = line.mechanic.toLowerCase();
    return m === "velocity" || m === "projectilevelocity";
}

/**
 * Evaluates the AST against MM5 rules
 * @param {object} ast SkillDocAST
 * @returns {Array} List of issues
 */
function evaluateMm5(ast) {
    const issues = [];

    for (const skillName of Object.keys(ast.skills)) {
        const skill = ast.skills[skillName];

        for (const line of skill.lines) {
            const lineId = lineIdFromRaw(line.raw);

            // --- SKILL mechanic missing param ---
            if (isSkillMechanic(line)) {
                const hasSkill = !!line.args["skill"] || !!line.args["s"];
                if (!hasSkill) {
                    const spec = RULE_SPECS_MM5.find((r) => r.id === "SKILL_MECHANIC_MISSING_SKILL_PARAM");
                    if (spec) {
                        issues.push({
                            code: spec.id,
                            severity: spec.severity,
                            message: spec.message,
                            fixable: !!spec.fix,
                            fixActionId: spec.fix?.actionId,
                            lineId,
                            lineRaw: line.raw
                        });
                    }
                } else if (line.args["s"] && !line.args["skill"]) {
                    const spec = RULE_SPECS_MM5.find((r) => r.id === "SKILL_MECHANIC_USE_ALIAS_S");
                    if (spec) {
                        issues.push({
                            code: spec.id,
                            severity: spec.severity,
                            message: spec.message,
                            fixable: !!spec.fix,
                            fixActionId: spec.fix?.actionId,
                            lineId,
                            lineRaw: line.raw
                        });
                    }
                }
            }

            // --- PROJECTILE: missing velocity (heuristic) ---
            if (isProjectileMechanic(line)) {
                const hasInlineVel = "velocity" in line.args || "v" in line.args || "speed" in line.args;

                // Check chained velocity in same skill block
                // Simplified check: does ANY velocity mechanic appear in this skill?
                // Ideally we check if it's "linked" or next in chain, but finding ANY is a safe bet for "missing chain" warning
                const hasChainedVel = skill.lines.some(
                    (l) => isVelocityMechanic(l) && (l.targeter?.raw?.includes("@origin") || true)
                );

                if (!hasInlineVel && !hasChainedVel) {
                    const spec = RULE_SPECS_MM5.find((r) => r.id === "PROJECTILE_MISSING_VELOCITY_CHAIN");
                    if (spec) {
                        issues.push({
                            code: spec.id,
                            severity: spec.severity,
                            message: spec.message,
                            fixable: !!spec.fix,
                            fixActionId: spec.fix?.actionId,
                            lineId,
                            lineRaw: line.raw
                        });
                    }
                }
            }

            // --- VELOCITY suspicious @Self ---
            if (isVelocityMechanic(line)) {
                if (line.targeter && line.targeter.name.toLowerCase() === "self") {
                    addIssue(issues, "VELOCITY_TARGETER_SELF_SUSPICIOUS", lineId, line.raw);
                }
            }

            // --- Production Pack Rules ---

            // DAMAGE: missing targeter
            if (line.mechanic.toLowerCase() === "damage") {
                // Check if targeter exists
                // Note: damage mechanic often inherits targeter, but strict rule says "should define".
                // "Targeter Missing For Damage" rule
                if (!line.targeter) {
                    addIssue(issues, "TARGETER_MISSING_FOR_DAMAGE", lineId, line.raw);
                }

                // DAMAGE: without amount
                if (!line.args["amount"] && !line.args["a"]) {
                    addIssue(issues, "DAMAGE_WITHOUT_AMOUNT", lineId, line.raw);
                }
            }

            // POTION: missing duration
            if (line.mechanic.toLowerCase().includes("potion")) {
                if (!line.args["duration"] && !line.args["d"]) {
                    addIssue(issues, "POTION_MISSING_DURATION", lineId, line.raw);
                }
            }

            // AURA: missing radius
            if (line.mechanic.toLowerCase().includes("aura")) {
                if (!line.args["radius"] && !line.args["r"]) {
                    addIssue(issues, "AURA_WITHOUT_RADIUS", lineId, line.raw);
                }
            }

            // TOTEM: missing duration
            if (line.mechanic.toLowerCase() === "totem") {
                if (!line.args["duration"] && !line.args["d"]) {
                    addIssue(issues, "TOTEM_NO_DURATION", lineId, line.raw);
                }
            }
        }
    }

    // Sort by priority
    return issues.sort((a, b) => {
        const pa = RULE_SPECS_MM5.find((r) => r.id === a.code)?.priority ?? 9999;
        const pb = RULE_SPECS_MM5.find((r) => r.id === b.code)?.priority ?? 9999;
        return pa - pb;
    });
}

function addIssue(issues, ruleId, lineId, lineRaw) {
    const spec = RULE_SPECS_MM5.find((r) => r.id === ruleId);
    if (spec) {
        issues.push({
            code: spec.id,
            severity: spec.severity,
            message: spec.message,
            fixable: !!spec.fix,
            fixActionId: spec.fix?.actionId,
            lineId,
            lineRaw
        });
    }

}

module.exports = { evaluateMm5 };
