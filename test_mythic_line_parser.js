
const { MythicLineParser } = require('./server/parser/mythicLineParser');

console.log("Running MythicLineParser Tests...");

const p = new MythicLineParser();
let passed = 0;
let total = 0;

function expect(actual, label) {
    return {
        toBe: (expected) => {
            if (actual !== expected) {
                console.error(`[FAIL] ${label}: Expected '${expected}', got '${actual}'`);
                throw new Error("Test Failed");
            }
        },
        toBeGreaterThan: (val) => {
            if (actual <= val) {
                console.error(`[FAIL] ${label}: Expected > ${val}, got ${actual}`);
                throw new Error("Test Failed");
            }
        }
    }
}

function test(name, fn) {
    total++;
    try {
        fn();
        console.log(`[PASS] ${name}`);
        passed++;
    } catch (e) {
        console.error(`[FAIL] ${name}`);
        // console.error(e);
    }
}

test("parses mechanic + args + targeter + trigger", () => {
    const ast = p.parse(`- damage{amount=6;ignoreArmor=true} @PlayersInRadius{r=5} ~onAttack #L:1`);
    expect(ast.mechanic, "mechanic").toBe("damage");
    expect(ast.args.amount, "args.amount").toBe("6");
    expect(ast.targeter?.name, "targeter.name").toBe("PlayersInRadius");
    expect(ast.targeter?.args.r, "targeter.args.r").toBe("5");
    expect(ast.trigger, "trigger").toBe("~onAttack");
});

test("parses skill mechanic with alias s", () => {
    const ast = p.parse(`- skill{s=MeteorShower} @trigger ~onCast #L:2`);
    expect(ast.mechanic.toLowerCase(), "mechanic").toBe("skill");
    expect(ast.args.s, "args.s").toBe("MeteorShower");
    expect(ast.targeter?.name, "targeter.name").toBe("trigger");
});

test("parses projectilevelocity @origin", () => {
    const ast = p.parse(`- projectilevelocity{v=20} @origin #L:3`);
    expect(ast.mechanic.toLowerCase(), "mechanic").toBe("projectilevelocity");
    expect(ast.args.v, "args.v").toBe("20");
    expect(ast.targeter?.name.toLowerCase(), "targeter.name").toBe("origin");
});

test("best-effort inline conditions capture", () => {
    const ast = p.parse(`- velocity{v=1} @Self ?targetwithin{d=10} #L:4`);
    expect(ast.inlineConds.length, "inlineConds length").toBeGreaterThan(0);
});

console.log(`\nResults: ${passed}/${total} passed.`);
