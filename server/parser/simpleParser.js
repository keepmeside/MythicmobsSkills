/**
 * Simple AST Parser for MythicMobs YAML
 * Converts YAML string to structured AST for rule evaluation.
 */

const YAML = require('yaml');
const { MythicLineParser } = require('./mythicLineParser');

const lineParser = new MythicLineParser();

function parseSkillLine(rawLine) {
    return lineParser.parse(rawLine);
}


/**
 * Parses YAML content into SkillDocAST
 * @param {string} yamlString 
 * @returns {object} SkillDocAST
 */
function parse(yamlString) {
    const skills = {};

    try {
        const doc = YAML.parse(yamlString);

        if (doc && typeof doc === 'object') {
            for (const key of Object.keys(doc)) {
                // Check if valid skill block (has Skills or is list)
                const val = doc[key];
                let linesObj = [];
                let metadata = {};

                if (val && Array.isArray(val.Skills)) {
                    linesObj = val.Skills;
                    // Capture Metadata
                    if (val.Cooldown) metadata.cooldown = val.Cooldown;
                    if (val.Conditions) metadata.conditions = val.Conditions;
                } else if (Array.isArray(val)) {
                    // Legacy list
                    linesObj = val;
                }

                if (linesObj && Array.isArray(linesObj)) {
                    const skillLines = linesObj.map(l => parseSkillLine("- " + l)).filter(x => x);
                    skills[key] = {
                        name: key,
                        lines: skillLines,
                        ...metadata
                    };
                }
            }
        }
    } catch (e) {
        // console.error("YAML Parse Error", e);
    }

    return { skills };
}

/**
 * Stable Stringify for Skill Line (ported from user request)
 * sorts keys, preserves/generates #L:ID
 */
function reconstructLine(line, lineIdOverride) {
    let out = "- ";

    // 1) mechanic
    out += line.mechanic;

    // 2) args (sorted keys)
    const argKeys = Object.keys(line.args || {});
    if (argKeys.length > 0) {
        const argsStr = argKeys.sort().map(k => `${k}=${line.args[k]}`).join(";");
        out += `{${argsStr}}`;
    }

    // 3) targeter (sorted keys)
    if (line.targeter) {
        out += ` @${line.targeter.name}`;
        const tKeys = Object.keys(line.targeter.args || {});
        if (tKeys.length > 0) {
            const tArgsStr = tKeys.sort().map(k => `${k}=${line.targeter.args[k]}`).join(";");
            out += `{${tArgsStr}}`;
        }
    }

    // 4) trigger
    if (line.trigger) {
        // trigger in AST might or might not have ~, parser keeps it usually in recent change
        // But let's be safe: if parser kept ~, just append. If clean, add ~?
        // MythicLineParser.js now keeps `~`.
        out += line.trigger.startsWith('~') ? ` ${line.trigger}` : ` ~${line.trigger}`;
    }

    // 5) inline conditions (from parser)
    if (line.inlineConds && line.inlineConds.length > 0) {
        line.inlineConds.forEach(c => {
            out += ` ${c.raw}`;
        });
    }

    // 6) line id
    // Strategy: use existing #L:ID from raw if available, else generate new if lineIdOverride provided
    // User logic: const id = l.raw.match(/#L:(\d+)/)?.[1] ?? `${i + 1}`;
    // We should probably rely on the Caller to provide the fallback ID, 
    // BUT usually we want to preserve the existing ID if it exists in the AST. 
    // The parser doesn't explicitly parse "id" into the AST object, it's just in "raw".
    // So we assume "raw" holds the truth for existing ID.

    let existingId = null;
    if (line.raw) {
        const m = line.raw.match(/#L:(\w+)/);
        if (m) existingId = m[1];
    }

    const finalId = existingId || lineIdOverride;
    if (finalId) {
        out += ` #L:${finalId}`;
    } else {
        // If no ID and no override, maybe don't add? 
        // User spec says: else out += " #L:UNKNOWN";
        // But for cleaner output let's stick to adding it only if we have a context or it really matters.
        // Actually, for the Fix Engine to work deterministically, having IDs is good.
        // Let's default to "UNKNOWN" if strictly following spec, OR rely on stringify passing indices.
    }

    return out;
}

/**
 * Converts AST back to YAML string (stable)
 * @param {object} ast 
 */
function stringify(ast) {
    const out = [];

    // Keys usually sorted by insertion order in JS, but let's trust AST order
    for (const skillName of Object.keys(ast.skills)) {
        const skill = ast.skills[skillName];
        out.push(`${skillName}:`);

        // Metadata
        out.push(`  Cooldown: ${skill.cooldown ?? 0}`);

        if (skill.conditions && skill.conditions.length > 0) {
            out.push(`  Conditions:`);
            skill.conditions.forEach(c => out.push(`  - ${c}`));
        }

        out.push(`  Skills:`);

        if (skill.lines) {
            skill.lines.forEach((l, i) => {
                // Generate default ID if missing: i+1
                // We pass it to reconstructLine, but reconstructLine checks raw first.
                // Actually, if we want to ENFORCE IDs like the user spec, we should pass it.
                // User spec: const id = l.raw.match(/#L:(\d+)/)?.[1] ?? `${i + 1}`;
                // We'll reproduce that logic.

                let id = `${i + 1}`;
                if (l.raw) {
                    const m = l.raw.match(/#L:(\w+)/);
                    if (m) id = m[1];
                }

                out.push(`  ${reconstructLine(l, id)}`);
            });
        }
        out.push(""); // spacer
    }

    return out.join("\n").trim();
}

module.exports = { parse, stringify };
