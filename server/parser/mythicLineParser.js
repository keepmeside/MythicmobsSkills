/**
 * Port of MythicLineParser.ts
 * Robust parsing for MythicMobs skill lines
 */

class MythicLineParser {
    parse(lineRaw) {
        const raw = lineRaw.trim();
        // Strip comments first? 
        // Or handle them? The parser uses #L:3.
        // If we strip comments blindly, we lose #L:3 but maybe that's fine for the AST structure if `raw` is preserved?
        // Wait, types.ts doesn't explicitly mention comments in SkillLineAST.
        // If I strip comments effectively, `rest` won't contain them.
        // But `raw` preserves them.

        let cleanBody = raw;
        const commentIdx = raw.indexOf('#');
        if (commentIdx !== -1) {
            cleanBody = raw.substring(0, commentIdx).trim();
        }

        // Strip leading "- " if present
        const body = cleanBody.startsWith("- ") ? cleanBody.slice(2).trim() : cleanBody;

        // 1) mechanic token
        const mechanicRes = this.readUntilAny(body, ["{", "@", "~"]);
        const mechanic = mechanicRes.token.trim() || "UNKNOWN_MECHANIC";

        let rest = body.slice(mechanic.length).trim();

        // 2) args {...} (optional)
        let args = {};
        if (rest.startsWith("{")) {
            const { content, next } = this.readBalancedBraces(rest);
            args = this.parseArgs(content);
            rest = next.trim();
        }

        // 3) targeter @... (optional)
        let targeter = undefined; // TargeterAST | undefined
        if (rest.startsWith("@")) {
            // Stop at ~ (trigger) or ? (inline condition)
            const tRes = this.readUntilAny(rest, ["~", "?"]);
            const tToken = tRes.token.trim();
            targeter = this.parseTargeter(tToken);
            rest = rest.slice(tToken.length).trim();
        }

        // 4) trigger ~... (optional)
        let trigger = undefined;
        if (rest.startsWith("~")) {
            const t = rest.split(/\s+/)[0];
            trigger = t; // Keep ~ as per TS implementation and tests

            rest = rest.slice(t.length).trim();
        }

        // 5) inline conditions (best-effort)
        // rest might still contain something if we processed everything?
        // Wait, inline conditions could be anywhere in "best effort" if not strict.
        // But the test case: "- velocity{v=1} @Self ?targetwithin{d=10} #L:4"
        // Here, targeter @Self is consumed. Rest starts with "?...".
        // My previous logic: 
        // if (rest.startsWith("@")) ... consume ... rest = slice
        // if (rest.startsWith("~")) ... consume ... rest = slice
        // so if there is NO trigger, `rest` remains valid for inline conds?
        // Let's check logic order in `MythicLineParser.js`.

        // Order: 1. Mechanic, 2. Args, 3. Targeter, 4. Trigger, 5. Inline.
        // In the failing test: "... @Self ?targetwithin..."
        // Targeter consumes "@Self". `rest` becomes "?targetwithin...".
        // Trigger check: `rest.startsWith("~")`. False.
        // `inlineConds` check: uses `rest`.
        // So `rest` should confirm "?targetwithin...".
        // Let's check parseInlineConds logic in `MythicLineParser.js`.
        // It splits by space. `?targetwithin{d=10}` is one token?
        // "const tokens = s.split(/\s+/).filter(Boolean);"
        // Loop: if (tok.startsWith("?")) ...
        // `?targetwithin{d=10}` starts with `?`. Should match.

        const inlineConds = this.parseInlineConds(rest);

        return {
            raw,
            mechanic,
            args,
            targeter,
            trigger,
            inlineConds,
        };
    }

    readUntilAny(s, stopChars) {
        let i = 0;
        while (i < s.length && !stopChars.includes(s[i])) i++;
        return { token: s.slice(0, i), index: i };
    }

    readBalancedBraces(s) {
        // s must start with "{"
        let depth = 0;
        let i = 0;
        for (; i < s.length; i++) {
            const ch = s[i];
            if (ch === "{") depth++;
            else if (ch === "}") {
                depth--;
                if (depth === 0) {
                    const content = s.slice(1, i); // exclude braces
                    const next = s.slice(i + 1);
                    return { content, next };
                }
            }
        }
        // Unbalanced braces: return best-effort
        return { content: s.slice(1), next: "" };
    }

    parseArgs(content) {
        // Accept separators: ; or ,  (normalize by splitting on ; first, then fallback)
        const out = {};

        const parts = content
            .split(/[;,]/g)
            .map((p) => p.trim())
            .filter(Boolean);

        for (const part of parts) {
            const eq = part.indexOf("=");
            if (eq > 0) {
                // key=value
                const k = part.slice(0, eq).trim();
                const v = part.slice(eq + 1).trim().replace(/^"|"$/g, "");
                if (k) out[k] = v;
            } else if (eq === -1 && part.length > 0) {
                // key only
                out[part] = "";
            }
        }
        return out;
    }

    parseTargeter(raw) {
        // @Name{args} or @Name
        const trimmed = raw.trim();
        if (!trimmed.startsWith("@")) {
            return { raw: trimmed, name: "UNKNOWN", args: {} };
        }
        const withoutAt = trimmed.slice(1);

        const nameTokenRes = this.readUntilAny(withoutAt, ["{"]);
        const nameToken = nameTokenRes.token.trim();

        let args = {};
        let rest = withoutAt.slice(nameToken.length).trim();

        if (rest.startsWith("{")) {
            const { content } = this.readBalancedBraces(rest);
            args = this.parseArgs(content);
        }

        return { raw: trimmed, name: nameToken || "UNKNOWN", args };
    }

    parseInlineConds(rest) {
        const s = rest.trim();
        if (!s) return [];

        // Best-effort patterns:
        // - tokens starting with "?" or "[" or "cond:" treated as inline condition blobs
        const tokens = s.split(/\s+/).filter(Boolean);
        const out = [];

        for (const tok of tokens) {
            if (tok.startsWith("?") || tok.startsWith("[") || tok.startsWith("cond:")) {
                out.push({
                    raw: tok, // e.g. ?day
                    kind: "unknown",
                    expr: tok.startsWith("?") ? tok.slice(1) : tok,
                });
            }
        }
        return out;
    }
}

module.exports = { MythicLineParser };

