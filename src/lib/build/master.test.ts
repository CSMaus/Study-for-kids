import { describe, expect, it } from "vitest";
import { answerOf } from "@/lib/example/example";
import { choose, nextPractice, startPractice } from "@/lib/example/practice";
import { makeRng } from "@/world/rng";
import { CRATE, MASTER_BLOCKS, crateOf, masterSession } from "./master";

/** the master's board of the building (src/lib/build/master.ts): what it asks, and how many blocks a crate holds */

describe("The master's board", () => {
  it("asks adding and taking away to twenty and the tables of 2, 5 and 10, drawn as the sandbox draws its own", () => {
    expect(MASTER_BLOCKS).toEqual(["add:1-10", "add:11-20", "sub:1-10", "sub:11-20", "mul:2", "mul:5", "mul:10"]);
    const session = masterSession();
    const rng = makeRng(7);
    let practice = startPractice(session, rng)!;
    const seen = new Set<string>();
    for (let n = 0; n < 300; n++) {
      const { example, choices } = practice;
      const [a, b] = example.terms;
      seen.add(example.op);
      const right = answerOf(example).value;
      expect(choices).toContain(right);
      if (example.op === "add") expect(a + b).toBeLessThanOrEqual(20);
      if (example.op === "sub") expect(a).toBeLessThanOrEqual(20);
      if (example.op === "mul") expect([2, 5, 10].some((t) => a === t || b === t)).toBe(true);
      expect(example.op).not.toBe("div");
      practice = nextPractice(choose(practice, right, session, rng), session, rng);
      expect(practice.solved).toBe(false);
    }
    expect([...seen].sort()).toEqual(["add", "mul", "sub"]);
  });

  it("gives a crate of three for a plain example, five for one over a ten, six for a multiplication or a division", () => {
    expect(CRATE).toEqual({ plain: 3, overTen: 5, table: 6 });
    expect(crateOf({ op: "add", terms: [3, 4] })).toBe(3);
    expect(crateOf({ op: "add", terms: [12, 5] })).toBe(3);
    expect(crateOf({ op: "add", terms: [8, 5] })).toBe(5);
    expect(crateOf({ op: "add", terms: [6, 4] })).toBe(5);
    expect(crateOf({ op: "sub", terms: [9, 4] })).toBe(3);
    expect(crateOf({ op: "sub", terms: [17, 5] })).toBe(3);
    expect(crateOf({ op: "sub", terms: [13, 5] })).toBe(5);
    expect(crateOf({ op: "mul", terms: [5, 7] })).toBe(6);
    expect(crateOf({ op: "div", terms: [20, 5] })).toBe(6);
  });
});
