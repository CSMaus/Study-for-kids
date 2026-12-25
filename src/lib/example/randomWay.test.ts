import { describe, expect, it } from "vitest";
import { makeRng } from "@/world/rng";
import { OPS, parseExample, writeExample, type Op } from "./example";
import { FIRST_BLOCKS, RANGE_BLOCKS, blocksOf, keepsTo } from "./ranges";
import { chooseWay, chosenOps, drawnFrom, lookTab, newSession, random, resetChoice, submit, toggleAll, toggleBlock, toggleOp, typed, type Session } from "./session";

/**
 * the owner, 23.12.2026 (said again and again): "Случайный" gives an example only of the actions chosen (several at once) and only within the blocks ticked of each; an action chosen
 * with nothing of it ticked is drawn from all its blocks; with nothing chosen ("Сбросить выбор") of anything. the choice is the session's: it stays when the sheet is closed, when a
 * tab is looked at, and when an example is typed or drawn
 */
const PRESSES = 200;
const CHOICES: readonly { name: string; ops: readonly Op[]; ticked: readonly string[] }[] = [
  { name: "the first choice", ops: ["add", "sub"], ticked: FIRST_BLOCKS },
  { name: "every action, nothing ticked (so nothing chosen)", ops: OPS, ticked: [] },
  { name: "one small block of each", ops: OPS, ticked: ["add:1-10", "sub:1-10", "mul:2", "div:2"] },
  { name: "the large ones", ops: OPS, ticked: ["add:51-100", "sub:51-100", "mul:9", "mul:long", "div:9", "div:long"] },
  { name: "addition to ten only", ops: ["add"], ticked: ["add:1-10", "sub:1-10"] },
  { name: "division only by 3, addition ticked but not chosen", ops: ["div"], ticked: ["add:1-10", "div:3"] },
  { name: "nothing chosen", ops: [], ticked: [] },
];

/** the blocks a choice is drawn from, worked out anew: the blocks ticked of the actions chosen; nothing of them, everything */
function expected(ops: readonly Op[], ticked: readonly string[]): string[] {
  const own = ops.flatMap((op) => blocksOf(op).map((b) => b.id).filter((id) => ticked.includes(id)));
  return own.length > 0 ? own : RANGE_BLOCKS.map((b) => b.id);
}

describe("the random example of the actions chosen", () => {
  for (const { name, ops, ticked } of CHOICES)
    for (const rest of [false, true]) {
      it(`is only of the actions chosen, within their blocks: ${name}${rest ? ", with a remainder" : ""}`, () => {
        const want = expected(ops, ticked);
        const s0: Session = { ...newSession(), ops, ticked, rest };
        expect(drawnFrom(s0).sort()).toEqual([...want].sort());
        const blocks = RANGE_BLOCKS.filter((b) => want.includes(b.id));
        const rng = makeRng(want.length * 7 + (rest ? 1 : 0));
        let s = s0;
        const seen = new Set<string>();
        for (let n = 0; n < PRESSES; n++) {
          s = random(s, rng);
          const ex = s.example;
          const at = `${name}: ${ex ? writeExample(ex) : "none"}`;
          expect(ex, at).not.toBeNull();
          if (!ex) return;
          seen.add(ex.op);
          expect(
            blocks.some((b) => keepsTo(b, ex, rest && b.op === "div")),
            at,
          ).toBe(true);
          expect(parseExample(s.text).ok, at).toBe(true);
          // a random example never changes the choice
          expect(s.ops, at).toEqual(ops);
          expect(s.ticked, at).toEqual(ticked);
        }
        // every action chosen comes up
        expect([...seen].sort(), name).toEqual([...new Set(blocks.map((b) => b.op))].sort());
      });
    }

  it("is division only once its check is on and the others are off, whatever tab is looked at after", () => {
    let s = newSession();
    // the checks: one press, one change, and the tab looked at is not changed by them
    s = toggleOp(s, "div");
    s = toggleOp(s, "add");
    s = toggleOp(s, "sub");
    expect(chosenOps(s)).toEqual(["div"]);
    expect(s.op).toBe("add");
    const rng = makeRng(3);
    for (let n = 0; n < 50; n++) {
      s = random(s, rng);
      expect(s.example?.op).toBe("div");
    }
    // looking at a tab chooses nothing and lets nothing go
    const before = drawnFrom(s);
    expect(drawnFrom(lookTab(lookTab(s, "mul"), "add"))).toEqual(before);
    expect(lookTab(s, "mul").op).toBe("mul");
    expect(lookTab(s, "sub").op).toBe("add");
  });

  it("ticks a bound of addition and of subtraction together, on their shared tab", () => {
    let s = toggleBlock(newSession(), "add:11-20"); // off, for both
    expect(drawnFrom(s).sort()).toEqual(["add:1-10", "sub:1-10"]);
    s = toggleBlock(s, "sub:51-100"); // on, for both
    expect(drawnFrom(s).sort()).toEqual(["add:1-10", "add:51-100", "sub:1-10", "sub:51-100"]);
    // subtraction's check off: its bounds stay ticked with addition's, and are not drawn
    s = toggleOp(s, "sub");
    expect(drawnFrom(s).sort()).toEqual(["add:1-10", "add:51-100"]);
    expect(drawnFrom(toggleOp(s, "sub")).sort()).toEqual(["add:1-10", "add:51-100", "sub:1-10", "sub:51-100"]);
  });

  it("keeps the ticks of each tab apart, and a check on again brings back its ticks", () => {
    let s = toggleOp(newSession(), "mul"); // on, whole
    s = toggleAll(s, "mul"); // all taken away, and let go
    s = toggleBlock(s, "mul:7"); // chosen again, by its table of 7 only
    expect(drawnFrom(s).sort()).toEqual(["add:1-10", "add:11-20", "mul:7", "sub:1-10", "sub:11-20"]);
    expect(drawnFrom(toggleOp(toggleOp(s, "mul"), "mul")).sort()).toEqual(["add:1-10", "add:11-20", "mul:7", "sub:1-10", "sub:11-20"]);
  });

  it("lights the tiles of a tab only when a check of it is on, and a press on a tile of a tab with none chooses its actions by that tile alone", () => {
    let s = toggleOp(toggleOp(newSession(), "add"), "sub"); // both off, their bounds kept ticked underneath
    expect(chosenOps(s)).toEqual([]);
    s = toggleBlock(s, "add:21-50");
    expect(chosenOps(s)).toEqual(["add", "sub"]);
    expect(drawnFrom(s).sort()).toEqual(["add:21-50", "sub:21-50"]);
    // the last tile taken away lets the tab's actions go
    expect(chosenOps(toggleBlock(s, "add:21-50"))).toEqual([]);
    // "all" on a tab with no check on chooses it whole
    const t = toggleAll(toggleOp(toggleOp(newSession(), "add"), "sub"), "add");
    expect(chosenOps(t)).toEqual(["add", "sub"]);
    expect(drawnFrom(t)).toHaveLength(8);
  });

  it("chooses an action when a block of it is ticked, or all its blocks at once", () => {
    const s = resetChoice(newSession());
    expect(chosenOps(toggleBlock(s, "mul:3"))).toEqual(["mul"]);
    expect(chosenOps(toggleAll(s, "div"))).toEqual(["div"]);
    expect(chosenOps(toggleOp(s, "div"))).toEqual(["div"]);
    expect(drawnFrom(toggleOp(s, "div"))).toHaveLength(10);
  });

  it("is of anything once the choice is undone", () => {
    expect(drawnFrom(resetChoice(newSession())).sort()).toEqual(RANGE_BLOCKS.map((b) => b.id).sort());
  });

  it("starts with addition and subtraction to twenty, and an example typed changes neither the choice nor the tab", () => {
    expect(newSession().op).toBe("add");
    expect(drawnFrom(newSession())).toEqual([...FIRST_BLOCKS]);
    const s = submit(typed(newSession(), "56:8"));
    expect(s.op).toBe("add");
    expect(s.ops).toEqual(["add", "sub"]);
  });

  it("keeps the way shown when it fits the new example", () => {
    let s = chooseWay(submit(typed({ ...newSession(), ops: ["add"], ticked: ["add:1-10"] }, "3+4")), "addLine");
    const rng = makeRng(9);
    for (let n = 0; n < 50; n++) {
      s = random(s, rng);
      expect(s.wayId).toBe("addLine");
    }
  });
});
