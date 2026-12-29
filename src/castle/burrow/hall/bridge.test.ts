import { describe, expect, it } from "vitest";
import { RIVER_ZONE } from "./data";
import { CELLS, RAMP_CELLS, built, covered, freeCells, fresh, keep, kept, lay, layRamp, lengthOf, putDown, railsOf, rampBuilt, rampCovered, rampOf, rampRecord, record, setRail, spans, take, takeOff, takeOffRamp, unramped, type Bridge } from "./bridge";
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

describe("The ramp to the ledge", () => {
  const laidOn = (s: Bridge, board: number): Bridge => carry(s, board) as Bridge;
  const up = (s: Bridge, board: number): Bridge | number => {
    const laid = layRamp(take(s, board) as Bridge);
    expect(laid).not.toBeNull();
    return "next" in (laid as object) ? (laid as { next: Bridge }).next : (laid as { over: number }).over;
  };

  it("is 5 cells, and what every built bridge leaves over is 5 cells together: laid in any order the left boards make the ramp whole, and none is ever too long", () => {
    expect(RAMP_CELLS).toBe(5);
    expect(BOARDS.reduce((sum, b) => sum + b.n, 0) - CELLS).toBe(RAMP_CELLS);
    let ways = 0;
    for (const order of orders(BOARDS.map((_, k) => k))) {
      const bridge = order.reduce<Bridge | null>((s, k) => (s && !built(s) && lengthOf(k) <= CELLS - covered(s) ? laidOn(s, k) : null), fresh());
      if (!bridge || !built(bridge)) continue;
      const left = Object.keys(bridge.lying).map(Number);
      expect(left.reduce((sum, k) => sum + lengthOf(k), 0)).toBe(RAMP_CELLS);
      for (const rest of orders(left)) {
        if (rest.length !== left.length) continue;
        let s = bridge;
        for (const k of rest) {
          expect(rampBuilt(s)).toBe(false);
          const next = up(s, k);
          expect(typeof next, `board ${k} lies`).toBe("object");
          s = next as Bridge;
        }
        expect([rampBuilt(s), rampCovered(s), rampOf(s), Object.keys(s.lying).length, s.laid]).toEqual([true, RAMP_CELLS, rest, 0, bridge.laid]);
        expect(rampRecord(s)).toBe(`${rest.map(lengthOf).join(" + ")} = 5`);
        expect([takeOffRamp(s), layRamp(s)]).toEqual([null, null]);
        ways++;
      }
    }
    expect(ways).toBeGreaterThan(0);
  });

  it("takes no board till the bridge is built, gives its last board back till it is whole, and keeps the railing and the bridge as they are", () => {
    expect(layRamp(take(fresh(), 0) as Bridge)).toBeNull();
    expect(layRamp(take(laidOn(fresh(), 1), 0) as Bridge)).toBeNull();
    const bridge = setRail(laidOn(laidOn(fresh(), 1), 2)) as Bridge;
    expect([rampOf(bridge), rampCovered(bridge), rampBuilt(bridge), rampRecord(bridge), takeOffRamp(bridge), layRamp(bridge)]).toEqual([[], 0, false, null, null, null]);
    const one = up(bridge, 3) as Bridge;
    expect([one.ramp, one.held, one.laid, railsOf(one), "3" in one.lying]).toEqual([[3], null, [1, 2], 1, false]);
    const two = up(one, 0) as Bridge;
    expect(rampOf(two)).toEqual([3, 0]);
    // the last one is taken off onto the shoulder, and put down, and the ramp has one board again; an empty ramp is not written
    const off = takeOffRamp(two) as Bridge;
    expect([off.held, off.ramp, takeOffRamp(off)]).toEqual([0, [3], null]);
    const bare = takeOffRamp(putDown(off, { x: 0, z: -7, yaw: 0 }) as Bridge) as Bridge;
    expect([bare.held, "ramp" in bare, railsOf(bare), built(bare)]).toEqual([3, false, 1, true]);
    // a board on the shoulder moves no board of the ramp, and a rail set keeps the ramp
    expect(rampOf(setRail(two) as Bridge)).toEqual([3, 0]);
    expect(rampOf(putDown(take(one, 0) as Bridge, { x: 0, z: -7, yaw: 0 }) as Bridge)).toEqual([3]);
  });

  it("is kept with the riddle and read again; a riddle kept before there was a ramp has none, and a ramp that is no ramp of these boards gives the fresh riddle", () => {
    const bridge = laidOn(laidOn(fresh(), 1), 2);
    const two = up(up(bridge, 3) as Bridge, 0) as Bridge;
    expect(kept(keep(two))).toEqual(two);
    // (kept in two parts, as the state of the castle keeps it)
    expect(kept(keep(unramped(two)), rampOf(two))).toEqual(two);
    expect("ramp" in unramped(two)).toBe(false);
    expect(kept(keep(bridge))).toEqual(bridge);
    expect("ramp" in kept(keep(bridge))).toBe(false);
    for (const wrong of [[3, 3], [9], [1], "3", [0.5]]) expect(kept(keep(unramped(two)), wrong), JSON.stringify(wrong)).toEqual(fresh());
    // (boards in a ramp with no built bridge)
    expect(kept(JSON.stringify({ held: null, laid: [1], lying: { 2: { x: 0, z: 0, yaw: 0 }, 3: { x: 0, z: 0, yaw: 0 }, 4: { x: 0, z: 0, yaw: 0 } }, ramp: [0] }))).toEqual(fresh());
  });
});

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
