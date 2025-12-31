
/**
 * MythicMobs Rule Definitions
 * Deterministic validation logic.
 */

const RULES = [
    // --- Structural Rules ---
    {
        id: "MISSING_SKILLS_ROOT",
        severity: "error",
        message: "YAML must start with a root key (usually the skill name or 'Skills')",
        check: (doc) => {
            // Very basic check: Is it a map?
            if (!doc || doc.type !== 'DOCUMENT' || !doc.contents) return true; // Let parser errors handle total failure
            // In MythicMobs skills file, usually keys are skill names.
            // If it's a mob file, it has keys like "MobName:".
            // We just ensure it's not empty or scalar.
            return false;
        },
        fixable: false
    },

    // --- Compatibility Rules ---
    {
        id: "INVALID_VELOCITY_TARGETER",
        severity: "error",
        message: "Velocity mechanics cannot use @Self targeter.",
        check: (node) => {
            // Node is a mechanic line? 
            // Better to operate on parsed object structure for this if possible, 
            // but AST is better for location.
            // For simplicity in this iteration, we assume the input 'node' is a Skill Mechanic string or object.

            // Actually, we'll write the scanner to pass "Instruction" objects
            return false; // Conceptual, implemented in scanner
        },
        fixable: true
    }
];

// We will implement the scanner logic in autoFixEngine.js and just export config here
// But actually, let's keep logic simple.
// The user wants clear separation.

module.exports = {
    // We define the logic in the Engine, these are just IDs/Messages for now 
    // or we can implement checking logic here if we pass the AST node.

    isVelocitySelf: (mechanicLine) => {
        return /mechanic\s*[:=]\s*velocity/i.test(mechanicLine) && /@self/i.test(mechanicLine);
    },

    // ...
};
