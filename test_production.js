const engine = require('./server/api/autoFixEngine');

const testCases = [
    {
        name: "Damage Missing Targeter",
        input: `TestSkill:
  Skills:
  - damage{a=10} #L:1`,
        expectedCode: "TARGETER_MISSING_FOR_DAMAGE",
        expectedFix: "@trigger"
    },
    {
        name: "Damage Missing Amount",
        input: `TestSkill:
  Skills:
  - damage{type=PHYSICAL} @Target #L:1`,
        expectedCode: "DAMAGE_WITHOUT_AMOUNT",
        expectedFix: "amount=5"
    },
    {
        name: "Potion Missing Duration",
        input: `TestSkill:
  Skills:
  - potion{type=SPEED} @Self #L:1`,
        expectedCode: "POTION_MISSING_DURATION",
        expectedFix: "duration=100"
    },
    {
        name: "Aura Missing Radius",
        input: `TestSkill:
  Skills:
  - aura{auraName=MyAura} @Self #L:1`,
        expectedCode: "AURA_WITHOUT_RADIUS",
        expectedFix: "r=5"
    },
    {
        name: "Totem Missing Duration",
        input: `TestSkill:
  Skills:
  - totem{md=2} @Target #L:1`,
        expectedCode: "TOTEM_NO_DURATION",
        expectedFix: "duration=200"
    }
];

console.log("Running Production Pack Tests...\n");

testCases.forEach(test => {
    console.log(`[TEST] ${test.name}`);
    const result = engine.apply(test.input);

    const detected = result.fix_report.applied.some(i => i.code === test.expectedCode) ||
        result.evaluation.issues.some(i => i.code === test.expectedCode);

    if (detected) console.log(`  [PASS] Issue Detected: ${test.expectedCode}`);
    else console.error(`  [FAIL] Issue NOT Detected: ${test.expectedCode}`);

    if (result.fix_report.applied.length > 0) {
        const fixedYaml = result.yaml_fixed;
        if (fixedYaml.includes(test.expectedFix)) {
            console.log(`  [PASS] Fix Applied Successfully: "${test.expectedFix}" found.`);
            console.log(`  [YAML] -> ${fixedYaml.replace(/\n/g, '\n  ').trim()}`);
        } else {
            console.error(`  [FAIL] Fix Applied but expected "${test.expectedFix}" missing.`);
            console.log(`  [YAML] -> ${fixedYaml}`);
        }
    } else {
        console.log(`  [NO FIX]`);
    }
    console.log("");
});
