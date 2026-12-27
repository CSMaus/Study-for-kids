import { describe, expect, it } from "vitest";
import { RIVER_ZONE } from "./data";
import { CELLS, built, covered, freeCells, fresh, keep, kept, lay, lengthOf, putDown, record, spans, take, takeOff, type Bridge } from "./bridge";
import { BOARDS, CELL } from "./things";

/** a board is carried from the ground into the bridge; the answer is the riddle after, or how many cells it was over */
function carry(s: Bridge, board: number): Bridge | number {
  const held = take(s, board);
  expect(held, `board ${board} is taken`).not.toBeNull();
  const laid = lay(held as Bridge);
  expect(laid).not.toBeNull();
  return "next" in (laid as object) ? (laid as { next: Bridge }).next : (laid as { over: number }).over;
}

/** every order of every choice of the boards */
function* orders(left: number[], done: number[] = []): Generator<number[]> {
  yield done;
  for (const k of left) yield* orders(left.filter((m) => m !== k), [...done, k]);
}

describe("The riddle of the bridge", () => {
  it("has seven cells and five boards of 1, 2, 3, 4 and 2, all on the ground at first, with every notch free", () => {
    expect(CELLS).toBe(7);
    expect(BOARDS.map((b) => b.n).sort()).toEqual([1, 2, 2, 3, 4]);
    const s = fresh();
    expect([s.held, s.laid, Object.keys(s.lying).length, covered(s), built(s), record(s)]).toEqual([null, [], 5, 0, false, null]);
    expect(freeCells(s)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it("is built by every order of boards that are seven cells together and by no other, and a board too long never lies", () => {
    let builtWays = 0;
    for (const order of orders(BOARDS.map((_, k) => k))) {
      let s = fresh();
      let sum = 0;
      for (const board of order) {
        const after = carry(s, board);
        if (typeof after === "number") {
          // over by exactly what does not fit; the riddle is as it was, the board on the ground again
          expect(after).toBe(sum + lengthOf(board) - CELLS);
          s = putDown(take(s, board) as Bridge, fresh().lying[board]) as Bridge;
          continue;
        }
        s = after;
        sum += lengthOf(board);
        if (built(s)) break;
      }
      expect(covered(s)).toBe(sum);
      expect(built(s)).toBe(sum === CELLS);
      if (built(s)) {
        builtWays++;
        expect(record(s)).toBe(`${s.laid.map(lengthOf).join(" + ")} = 7`);
        expect(freeCells(s)).toEqual([]);
        expect(takeOff(s)).toBeNull();
      }
    }
    expect(builtWays).toBeGreaterThan(10);
  });

  it("lays board after board from the near bank north, each over its own cells, and gives the last back", () => {
    let s = carry(carry(fresh(), 1) as Bridge, 0) as Bridge;
    // the 3, then the 1
    expect(spans(s)).toEqual([
      { board: 1, z0: RIVER_ZONE.z1 - 3 * CELL, z1: RIVER_ZONE.z1 },
      { board: 0, z0: RIVER_ZONE.z1 - 4 * CELL, z1: RIVER_ZONE.z1 - 3 * CELL },
    ]);
    expect(freeCells(s)).toEqual([4, 5, 6]);
    // the 4 is one cell over; nothing changes
    expect(carry(s, 2)).toBe(1);
    s = takeOff(s) as Bridge;
    expect([s.held, s.laid]).toEqual([0, [1]]);
    // one board on the shoulder at a time
    expect(take(s, 2)).toBeNull();
    expect(takeOff(s)).toBeNull();
    s = putDown(s, { x: 3, z: 10, yaw: 20 }) as Bridge;
    expect(s.lying[0]).toEqual({ x: 3, z: 10, yaw: 20 });
    expect(putDown(s, { x: 0, z: 0, yaw: 0 })).toBeNull();
  });

  it("is kept between visits as it is; a board left on the shoulder lies where it lay at first, and a thing that is no riddle gives the fresh one", () => {
    const s = carry(fresh(), 2) as Bridge;
    expect(kept(keep(s))).toEqual(s);
    const held = take(s, 3) as Bridge;
    expect(kept(keep(held))).toEqual(s);
    for (const bad of [null, "", "{}", "[1]", JSON.stringify({ held: null, laid: [0, 0], lying: {} })]) expect(kept(bad)).toEqual(fresh());
  });
});
