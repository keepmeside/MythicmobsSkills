const { RULE_SPECS_MM5 } = require('../rules/mm5');
const { parse } = require('../parser/simpleParser');
const { evaluateMm5 } = require('../rules/runtime');
const { applyFix } = require('../fix/actions');
const { stringify } = require('../parser/simpleParser');

class AutoFixEngine {
    constructor() {
        this.ruleSpecs = RULE_SPECS_MM5;
    }

    /**
     * Evaluates the YAML string using AST Runtime
     * @param {string} yamlString 
     * @returns {Array} List of issues
     */
    evaluate(yamlString) {
        // 1. Parse
        const ast = parse(yamlString);
        // 2. Evaluate
        const issues = evaluateMm5(ast);
        return issues;
    }

    /**
     * Applies auto-fixes to the YAML string (max 2 loops)
     * @param {string} yamlString 
     * @returns {{yaml_original: string, yaml_fixed: string, evaluation: {issues: Array}, fix_report: {applied: Array}}}
     */
    apply(yamlString) {
        let currentYaml = yamlString;
        let appliedAll = [];
        let finalIssues = [];

        for (let loop = 0; loop < 2; loop++) {
            // 1. Parse AST
            const ast = parse(currentYaml);

            // 2. Evaluate issues
            const issues = evaluateMm5(ast);
            finalIssues = issues; // Store current state

            const fixable = issues.filter(i => i.fixable && i.fixActionId);
            if (fixable.length === 0) {
                break; // No more fixes possible
            }

            // 3. Apply fixes
            let loopFixed = false;
            fixable.forEach(issue => {
                const result = applyFix(ast, issue.fixActionId, issue.lineId);
                if (result) {
                    loopFixed = true;
                    appliedAll.push({
                        code: issue.code,
                        message: `Fixed: ${issue.message} (${result.description})`,
                        severity: "warning",
                        lineId: issue.lineId
                    });
                }
            });

            if (!loopFixed) {
                break; // Evaluator found issues but Fixer couldn't fix them
            }

            // 4. Serialize for next loop
            currentYaml = stringify(ast);
        }

        // Final evaluation to ensure 'issues' reflects final state
        // (Optional: if we broke early, finalIssues is already set. If we fixed in last loop, we usually re-evaluate or trust it)
        // User suggestion: "Re-stringify YAML -> re-evaluate"
        // Let's do one final strict parse/eval if we did changes in the last loop?
        // Actually simplest is: Loop finishes, finalIssues might be stale if we just modified code.
        // Let's re-eval final state for reporting.
        const finalAst = parse(currentYaml);
        finalIssues = evaluateMm5(finalAst);

        return {
            yaml_original: yamlString,
            yaml_fixed: currentYaml,
            evaluation: {
                issues: finalIssues
            },
            fix_report: {
                applied: appliedAll
            }
        };
    }
}

module.exports = new AutoFixEngine();
