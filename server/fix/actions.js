
/**
 * AST Mutation Logic for MM5 Fixes
 * Ported from fix/actions.mm5.ts
 */

function ensureLineComment(line, lineId) {
    if (!line.raw.includes(`#${lineId}`) && !line.raw.includes("#L:")) {
        line.raw = `${line.raw} #${lineId}`;
        // Note: raw update here acts as a metadata tag, but serialization 
        // will likely reconstruct from properties, not raw.
    }
}

/**
 * Applies a fix action to the AST
 * @param {object} ast SkillDocAST
 * @param {string} actionId 
 * @param {string} lineId (optional)
 * @returns {object|null} FixRecord
 */
function applyFix(ast, actionId, lineId) {
    switch (actionId) {
        case "VELOCITY_TO_FORWARD": {
            // Convert @Self -> @Forward{f=10}
            // Need to find lineId if possible, or scan
            // Scan all skills
            for (const s of Object.values(ast.skills)) {
                for (const line of s.lines) {
                    if (line.mechanic.toLowerCase().includes("velocity") && line.targeter && line.targeter.name.toLowerCase() === "self") {
                        // Fix it
                        line.targeter = {
                            name: "Forward",
                            args: { f: "10" }
                        };
                        return { actionId, description: "Changed @Self to @Forward{f=10}.", lineId };
                    }
                }
            }
            return null;
        }

        case "SKILL_ALIAS_S_TO_SKILL": {
            // Convert skill{s=Name} -> skill{skill=Name}
            for (const s of Object.values(ast.skills)) {
                for (const line of s.lines) {
                    if (line.mechanic.toLowerCase() === "skill" && line.args["s"] && !line.args["skill"]) {
                        line.args["skill"] = line.args["s"];
                        delete line.args["s"];
                        return { actionId, description: "Rewrote skill{s=...} to skill{skill=...}.", lineId };
                    }
                }
            }
            return null;
        }

        case "ADD_MISSING_SKILL_NAME_PARAM": {
            // If missing, add placeholder to force visibility
            for (const s of Object.values(ast.skills)) {
                for (const line of s.lines) {
                    if (line.mechanic.toLowerCase() === "skill" && !line.args["skill"] && !line.args["s"]) {
                        line.args["skill"] = "TODO_SKILL_NAME";
                        return {
                            actionId,
                            description: "Added placeholder skill{skill=TODO_SKILL_NAME}.",
                            lineId,
                        };
                    }
                }
            }
            return null;
        }

        case "INSERT_DEFAULT_PROJECTILE_VELOCITY": {
            // Insert a new line after the first projectile line in each skill missing velocity.
            for (const s of Object.values(ast.skills)) {
                const idx = s.lines.findIndex((l) => {
                    const m = l.mechanic.toLowerCase();
                    return m === "projectile" || m === "mythicprojectile" || m === "effect:mythicprojectile";
                });

                if (idx >= 0) {
                    // Check if already has velocity?
                    // The rule engine decides IF we need a fix.
                    // But here we just apply it blindly?
                    // Ideally we check if velocity exists to avoid dupe insertion if called multiple times.
                    // For now, assume engine calls this only when needed.

                    const insert = {
                        raw: `- projectilevelocity{v=20} @origin #L:999`,
                        mechanic: "projectilevelocity",
                        args: { v: "20" },
                        targeter: { raw: "@origin", name: "origin", args: {} },
                        // trigger: undefined,
                        // inlineConds: [],
                        isNew: true // Marker for serializer?
                    };
                    s.lines.splice(idx + 1, 0, insert);
                    return { actionId, description: "Inserted projectilevelocity{v=20} @origin after projectile.", lineId };
                }
            }
            return null;
        }

        case "REWRITE_VELOCITY_SELF_TO_FORWARD": {
            // Change Velocity @Self -> @Forward{f=10}
            for (const s of Object.values(ast.skills)) {
                for (const line of s.lines) {
                    const m = line.mechanic.toLowerCase();
                    const isVel = m === "velocity" || m === "projectilevelocity";
                    if (isVel && line.targeter && line.targeter.name.toLowerCase() === "self") {
                        line.targeter = { raw: "@Forward{f=10}", name: "Forward", args: { f: "10" } };
                        return { actionId, description: "Rewrote @Self targeter to @Forward{f=10} for velocity.", lineId };
                    }
                }
            }
            return null;
        }

        // --- Production Pack Fixes ---

        case "INJECT_TARGETER_TRIGGER": {
            return applyToLine(ast, lineId, "INJECT_TARGETER_TRIGGER", (line) => {
                if (!line.targeter) {
                    line.targeter = { name: "trigger", args: {} };
                    return "Injected @trigger targeter.";
                }
                return null;
            });
        }

        case "INJECT_DEFAULT_DAMAGE": {
            return applyToLine(ast, lineId, "INJECT_DEFAULT_DAMAGE", (line) => {
                if (!line.args["amount"] && !line.args["a"]) {
                    line.args["amount"] = "5";
                    return "Injected amount=5.";
                }
                return null;
            });
        }

        case "INJECT_DEFAULT_POTION_DURATION": {
            return applyToLine(ast, lineId, "INJECT_DEFAULT_POTION_DURATION", (line) => {
                if (!line.args["duration"] && !line.args["d"]) {
                    line.args["duration"] = "100";
                    return "Injected duration=100.";
                }
                return null;
            });
        }

        case "INJECT_DEFAULT_RADIUS": {
            return applyToLine(ast, lineId, "INJECT_DEFAULT_RADIUS", (line) => {
                if (!line.args["radius"] && !line.args["r"]) {
                    line.args["r"] = "5"; // 'r' is standard for aura/radius
                    return "Injected r=5.";
                }
                return null;
            });
        }

        case "INJECT_DEFAULT_TOTEM_DURATION": {
            return applyToLine(ast, lineId, "INJECT_DEFAULT_TOTEM_DURATION", (line) => {
                if (!line.args["duration"] && !line.args["d"]) {
                    line.args["duration"] = "200";
                    return "Injected duration=200.";
                }
                return null;
            });
        }

        default:
            return null;
    }
}

/**
 * Helper to iterate lines and apply a fix callback
 */
function applyToLine(ast, lineId, actionId, callback) {
    for (const s of Object.values(ast.skills)) {
        for (const line of s.lines) {
            // If lineId is provided, strict match
            if (lineId && line.raw && !line.raw.includes(lineId)) continue;

            const desc = callback(line);
            if (desc) return { actionId, description: desc, lineId };
        }
    }
    return null;
}

module.exports = { applyFix };
