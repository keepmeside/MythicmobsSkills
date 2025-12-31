/**
 * assumptionManager.js
 * Detects implicit assumptions in generated YAML and manages user locks.
 */

function detectAssumptions(yamlContent) {
    const assumptions = [];

    if (!yamlContent) return assumptions;

    // 1. Projectile Range
    // Look for @forward{f=...}
    const forwardMatch = yamlContent.match(/@forward\{f=(\d+)\}/);
    if (forwardMatch) {
        assumptions.push({
            id: 'projectile_range',
            label: 'Projectile Range',
            value: forwardMatch[1],
            locked: false,
            description: 'Distance for @forward targeter.'
        });
    } else if (yamlContent.includes('projectile') || yamlContent.includes('missile')) {
        // If projectile exists but no @forward, maybe it's @target
        // If it's @target, the assumption is "Target: Focused Entity"
        if (yamlContent.includes('@target')) {
            assumptions.push({
                id: 'projectile_target',
                label: 'Projectile Target',
                value: '@target',
                locked: false,
                description: 'Homing missiles targeting the current entity.'
            });
        }
    }

    // 2. Cooldown
    const cdMatch = yamlContent.match(/Cooldown:\s*(\d+)/i);
    if (!cdMatch) {
        assumptions.push({
            id: 'cooldown',
            label: 'Cooldown',
            value: '0',
            locked: false,
            description: 'No cooldown specified (0s).'
        });
    }

    // 3. Trigger Fallback
    // Check if ~onInteract or similar is present
    if (yamlContent.includes('~onInteract')) {
        assumptions.push({
            id: 'trigger',
            label: 'Trigger',
            value: '~onInteract',
            locked: false,
            description: 'Triggered by right-clicking the mob.'
        });
    } else if (yamlContent.includes('~onSignal')) {
        assumptions.push({
            id: 'trigger',
            label: 'Trigger',
            value: '~onSignal',
            locked: false,
            description: 'Triggered by a signal.'
        });
    }

    return assumptions;
}

module.exports = { detectAssumptions };
