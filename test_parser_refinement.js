
const { parse, stringify } = require('./server/parser/simpleParser');

const complexYaml = `
ComplexSkill:
  Cooldown: 5
  Conditions:
  - night
  Skills:
  - command{c="say Hello"} @Self ~onInteract ?raining
  - damage{a=10} @Target ~onAttack
`;

console.log("Testing Parser Refinement...");
const ast = parse(complexYaml);

let passed = true;

// check metadata
const skill = ast.skills['ComplexSkill'];
if (skill.cooldown != 5) {
    console.error("[FAIL] Cooldown mismatch. Expected 5, got", skill.cooldown);
    passed = false;
}
if (!skill.conditions || skill.conditions[0] !== 'night') {
    console.error("[FAIL] Conditions mismatch. Expected ['night'], got", skill.conditions);
    passed = false;
}

// check lines
const line1 = skill.lines[0];
if (line1.mechanic !== 'command') { console.error("[FAIL] Line 1 Mechanic mismatch"); passed = false; }
if (line1.trigger !== 'onInteract') { console.error("[FAIL] Line 1 Trigger mismatch. Expected onInteract, got", line1.trigger); passed = false; }
if (line1.inlineConds.length !== 1 || line1.inlineConds[0].expr !== 'raining') { console.error("[FAIL] Line 1 InlineCondition mismatch"); passed = false; }

// check reconstruction
const reconstructed = stringify(ast);
if (!reconstructed.includes("Cooldown: 5") || !reconstructed.includes("~onInteract")) {
    console.error("[FAIL] Reconstruction failed to include metadata or triggers.");
    console.log("Output:\n", reconstructed);
    passed = false;
}

if (passed) {
    console.log("[PASS] All parser refinement tests passed!");
    console.log("Reconstructed YAML:\n" + reconstructed);
} else {
    console.log("[FAIL] Some tests failed.");
}
