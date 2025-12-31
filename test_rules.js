
const engine = require('./server/api/autoFixEngine');

const testCases = [
    {
        name: "Missing Skill Param",
        input: `TestSkill:
  Skills:
  - skill{s=MySkill} @Target`,
        expectedCode: "SKILL_MECHANIC_USE_ALIAS_S"
    },
    {
        name: "Missing Skill Param (Error)",
        input: `TestSkill:
  Skills:
  - skill{cooldown=10} @Target`,
        expectedCode: "SKILL_MECHANIC_MISSING_SKILL_PARAM"
    },
    {
        name: "Projectile Missing Velocity",
        input: `TestSkill:
  Skills:
  - projectile{bulletType=ARROW;d=100} @Target`,
        expectedCode: "PROJECTILE_MISSING_VELOCITY_CHAIN"
    },
    {
        name: "Velocity Self",
        input: `TestSkill:
  Skills:
  - velocity{y=1} @Self`,
        expectedCode: "VELOCITY_TARGETER_SELF_SUSPICIOUS"
    }
];

console.log("Running Rule Engine Tests...\n");

testCases.forEach(test => {
    console.log(`Testing: ${test.name}`);
    const result = engine.apply(test.input);

    // Check if issues were found
    // The new API returns remaining issues in evaluation.issues
    // and applied fixes in fix_report.applied.
    // We want to check if the specific issue was detected and fixed.

    // Check detection (either in final issues or applied fixes)
    // Actually, if it was fixed, it won't be in evaluation.issues (hopefully).
    const detected = result.fix_report.applied.some(i => i.code === test.expectedCode) ||
        result.evaluation.issues.some(i => i.code === test.expectedCode);

    if (detected) {
        console.log(`  [PASS] Found issue: ${test.expectedCode}`);
    } else {
        console.error(`  [FAIL] Expected issue ${test.expectedCode} not found.`);
    }

    // Check fix
    if (result.fix_report.applied.length > 0) {
        console.log(`  [FIXED] -> ${result.yaml_fixed.trim().replace(/\n/g, '\n  ')}`);
    } else {
        console.log(`  [NO FIX APPLIED]`);
    }
    console.log("");
});
