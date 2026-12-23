import { describe, expect, it } from "vitest";
import { makeRng } from "@/world/rng";
import { keepsTo, RANGE_BLOCKS } from "./ranges";
import { again, atEnd, toggleOp, chooseThings, chooseWay, chosenOps, eraseBack, eraseForward, insert, moveCursor, newSession, next, other, place, random, resetChoice, stepsOf, submit, toEnd, toggleAll, toggleBlock, typed } from "./session";
import { waysFor } from "./ways";

describe("the tab of the example, step by step", () => {
  it("shows a typed example from its first step and goes on to its end", () => {
    let s = submit(typed(newSession(), "12:3"));
    expect(s.example).toEqual({ op: "div", terms: [12, 3] });
    expect(s.step).toBe(0);
    const count = stepsOf(s).length;
    for (let n = 0; n < count + 3; n++) s = next(s);
    expect(s.step).toBe(count - 1);
    expect(atEnd(s)).toBe(true);
    expect(again(s).step).toBe(0);
  });

  it("lights the wrong place of what cannot be read and shows nothing new", () => {
    const s = submit(typed(newSession(), "7+a"));
    expect(s.fault).toEqual({ fault: "symbol", at: 2, length: 1 });
    expect(s.example).toBeNull();
    expect(typed(s, "7+").fault).toBeNull();
  });

  it("meets the tens once a visit, before the first way with tens", () => {
    const s = submit(typed(newSession(), "38+27"));
    expect(s.intro).toBe(true);
    expect(stepsOf(s)[0].say.key).toBe("intro.cube");
    const later = submit(typed(s, "52-27"));
    expect(later.intro).toBe(false);
  });

  it("jumps to the answer at once, and shows another way round and round", () => {
    let s = submit(typed(newSession(), "15-7"));
    s = toEnd(s);
    expect(atEnd(s)).toBe(true);
    expect(s.instant).toBe(true);
    const ways = waysFor({ op: "sub", terms: [15, 7] }).map((w) => w.id);
    const seen = [s.wayId];
    for (let n = 1; n < ways.length; n++) {
      s = other(s);
      seen.push(s.wayId);
    }
    expect(new Set(seen)).toEqual(new Set(ways));
    expect(other(s).wayId).toBe(seen[0]);
  });

  it("keeps the way chosen when it fits, and changes the things", () => {
    let s = chooseWay(submit(typed(newSession(), "12:3")), "divCrates");
    expect(s.wayId).toBe("divCrates");
    s = chooseThings(s, "bunnies");
    expect(s.wayId).toBe("divCrates");
    expect(stepsOf(s).at(-1)?.things.some((t) => t.look === "carrot")).toBe(true);
  });

  it("draws only from the blocks ticked, and ticks all of an action at once", () => {
    let s = toggleAll({ ...newSession(), ticked: [] }, "mul");
    expect(s.ticked.length).toBe(RANGE_BLOCKS.filter((b) => b.op === "mul").length);
    expect(toggleAll(s, "mul").ticked).toEqual([]);
    s = toggleBlock({ ...s, ticked: [] }, "div:7");
    expect(toggleOp(s, "div").ops).not.toContain("div");
    const rng = makeRng(3);
    for (let n = 0; n < 50; n++) {
      s = random(s, rng);
      expect(s.example && keepsTo(RANGE_BLOCKS.find((b) => b.id === "div:7")!, s.example)).toBe(true);
    }
  });

  it("draws from every action chosen at once, and from everything once the choice is undone (the owner, 23.12.2026)", () => {
    // a bound of the shared tab is ticked for addition and subtraction both
    let s = toggleBlock(toggleBlock({ ...newSession(), ticked: [] }, "add:1-10"), "div:3");
    expect(chosenOps(s)).toEqual(["add", "sub", "div"]);
    const rng = makeRng(5);
    const ops = new Set<string>();
    for (let n = 0; n < 90; n++) {
      s = random(s, rng);
      ops.add(s.example!.op);
      expect(["add", "sub", "div"]).toContain(s.example!.op);
    }
    expect(ops.size).toBe(3);
    s = resetChoice(s);
    expect(chosenOps(s)).toEqual([]);
    for (let n = 0; n < 200; n++) {
      s = random(s, rng);
      ops.add(s.example!.op);
    }
    expect([...ops].sort()).toEqual(["add", "div", "mul", "sub"]);
  });
});

describe("the cursor of the field (the owner, 23.12.2026: every figure and sign can be changed, not only the last)", () => {
  it("stands after what is typed, and a key goes where it stands", () => {
    let s = typed(newSession(), "33-29");
    expect(s.cursor).toBe(5);
    s = place(s, 1);
    s = eraseForward(s);
    s = insert(s, "4");
    expect(s.text).toBe("34-29");
    expect(s.cursor).toBe(2);
    s = moveCursor(s, 1);
    s = eraseBack(s);
    s = insert(s, "+");
    expect(s.text).toBe("34+29");
    s = submit(s);
    expect(s.example).toEqual({ op: "add", terms: [34, 29] });
  });

  it("never leaves the text, and erases nothing past its ends", () => {
    let s = typed(newSession(), "12");
    expect(moveCursor(s, 5).cursor).toBe(2);
    expect(moveCursor(s, -5).cursor).toBe(0);
    expect(place(s, -3).cursor).toBe(0);
    s = place(s, 0);
    expect(eraseBack(s)).toBe(s);
    s = place(s, 2);
    expect(eraseForward(s)).toBe(s);
    expect(random(s, makeRng(1)).cursor).toBe(random(s, makeRng(1)).text.length);
  });
});
