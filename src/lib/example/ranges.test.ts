import { describe, expect, it } from "vitest";
import { makeRng } from "@/world/rng";
import { parseExample, writeExample } from "./example";
import { FIRST_BLOCKS, RANGE_BLOCKS, exampleOf, keepsTo, randomExample, summaryOf } from "./ranges";

const DRAWS = 400;

describe("the blocks of the random example", () => {
  it("each give only examples within their bounds, never below zero, exact unless a remainder is asked", () => {
    const rng = makeRng(17);
    for (const block of RANGE_BLOCKS) {
      for (const rest of block.op === "div" ? [false, true] : [false]) {
        for (let n = 0; n < DRAWS; n++) {
          const example = exampleOf(block, rng, rest);
          expect(keepsTo(block, example, rest), `${block.id} ${writeExample(example)}`).toBe(true);
          // what is drawn can be typed too
          expect(parseExample(writeExample(example)).ok, writeExample(example)).toBe(true);
        }
      }
    }
  });

  it("draw only from the blocks ticked, and another than the last when there is one", () => {
    const rng = makeRng(5);
    const ticked = ["sub:21-50", "mul:7"];
    let last = null;
    for (let n = 0; n < DRAWS; n++) {
      const example = randomExample(ticked, rng, false, last);
      expect(example).not.toBeNull();
      if (!example) return;
      expect(RANGE_BLOCKS.filter((b) => ticked.includes(b.id)).some((b) => keepsTo(b, example))).toBe(true);
      if (last) expect(writeExample(example)).not.toBe(writeExample(last));
      last = example;
    }
    expect(randomExample([], rng)).toBeNull();
  });

  it("open with blocks that are there, and the same seed gives the same examples", () => {
    for (const id of FIRST_BLOCKS) expect(RANGE_BLOCKS.some((b) => b.id === id)).toBe(true);
    const one = makeRng(9);
    const two = makeRng(9);
    for (let n = 0; n < 20; n++) expect(randomExample(FIRST_BLOCKS, one)).toEqual(randomExample(FIRST_BLOCKS, two));
  });

  it("are told in short: blocks side by side join into one run, each action once, in the order of the actions", () => {
    expect(summaryOf(FIRST_BLOCKS)).toEqual([
      { op: "add", runs: [{ lo: 1, hi: 20 }], long: false },
      { op: "sub", runs: [{ lo: 1, hi: 20 }], long: false },
    ]);
    expect(summaryOf(["mul:5", "mul:2", "mul:3", "mul:4", "mul:7", "mul:long"])).toEqual([{ op: "mul", runs: [{ lo: 2, hi: 5 }, { lo: 7, hi: 7 }], long: true }]);
    expect(summaryOf([])).toEqual([]);
  });
});
