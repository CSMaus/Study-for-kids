import { describe, expect, it } from "vitest";
import { ANNEX_IDS } from "../ids";
import { CELL, STEP_MOST, type Cells } from "../kit/reach";
import { bridgesOf } from "../outer/site/river";
import { stateAt } from "./access";
import { cellOf, cellOfNode, centreX, centreZ, reach, settle, surfaces, type Stand } from "./grid";
import type { Place } from "./place";
import { advance, createSession, isSafe, landOn, type Session } from "./session";
import { SPEED, SWIM_FACTOR, SWIM_SINK, WADE_FACTOR, WATER_JUMP_HEIGHT } from "./tuning";
import { NO_INTENT, eyeOf, inWater, putAt, stepWalker, swims, walkerAt, type Intent, type WalkEvent } from "./walker";
import { worldPlace } from "./world";

/**
 * the water of the river and of the moat, as the walk meets it (the owner's word of 23.12.2026): the hero walks or jumps off the bank into it, goes in it slower, and jumps out of it onto
 * the bank; every piece of water has a bank it is jumped out onto, nobody is put back for being in it, and the eye is never under it.
 */

const FRAME = 1 / 60;
const empty = worldPlace({ picture: [], state: stateAt(0, [], false) });
const whole = worldPlace({ picture: [], state: stateAt(20, ANNEX_IDS, true) });
const NORTH = Math.PI;
const SOUTH = 0;

function play(s: Session, intent: Partial<Intent>, seconds: number): void {
  for (let t = 0; t < seconds; t += FRAME) advance(s, { ...NO_INTENT, ...intent }, FRAME, false);
}

/** a session with the hero on a point of the ground, facing a way */
function standAt(place: Place, at: Stand, yaw: number): Session {
  const s = createSession(place, "village");
  putAt(s.walker, { ...at, yaw });
  s.safe = { ...at };
  return s;
}

const water = (place: Place): NonNullable<Place["water"]> => place.water as NonNullable<Place["water"]>;
const onDeck = (x: number, z: number): boolean => bridgesOf().some((b) => x > b.deck.x0 - 2 && x < b.deck.x1 + 2 && z > b.deck.z0 - 2 && z < b.deck.z1 + 2);

/** the hero goes into a piece of water from the bank, goes in it, and jumps out onto the bank it came from */
function inAndOut(place: Place, bank: Stand, into: number, back: number): void {
  const s = standAt(place, bank, into);
  const events: WalkEvent[] = s.events;
  play(s, { forward: 1 }, 1.2);
  const w = s.walker;
  expect(inWater(place, w), "in the water").toBe(true);
  expect(w.floor).toBeLessThan(bank.floor - STEP_MOST);
  expect(events.some((e) => e.type === "land" && e.surface === "water")).toBe(true);
  // it goes along in the water, slower than on the ground
  const x0 = w.x;
  w.yaw = into + Math.PI / 2;
  play(s, { forward: 1 }, 1);
  expect(inWater(place, w)).toBe(true);
  const gone = Math.abs(w.x - x0);
  expect(gone).toBeGreaterThan(SPEED * WADE_FACTOR * 0.5);
  expect(gone).toBeLessThan(SPEED * 0.9);
  // the eye is over the water
  expect(eyeOf(w)[1]).toBeGreaterThan(water(place).top + 0.3);
  // walking against the bank does not get it out; a jump does
  w.yaw = back;
  play(s, { forward: 1 }, 1.5);
  expect(inWater(place, w)).toBe(true);
  events.length = 0;
  play(s, { forward: 1, jump: true }, 0.8);
  play(s, {}, 0.5);
  expect(inWater(place, w), "out of the water").toBe(false);
  expect(w.floor).toBe(bank.floor);
  expect(events.some((e) => e.type === "jump" && e.surface === "water")).toBe(true);
  expect(s.rescued).toBe(0);
}

describe("The water of the walk", () => {
  it("is the river's and the moat's: its cells have the floor of the water, and no cell under a bridge is water", () => {
    const wet = water(whole).cells;
    let count = 0;
    for (let n = 0; n < wet.length; n++) {
      if (wet[n] !== 1) continue;
      count++;
      expect(surfaces(whole.cells, n).every((f) => f < 0)).toBe(true);
    }
    expect(count).toBeGreaterThan(5000);
    for (const b of bridgesOf()) {
      const n = cellOf(whole.cells, (b.deck.x0 + b.deck.x1) / 2, (b.deck.z0 + b.deck.z1) / 2);
      expect(wet[n], b.name).toBe(0);
    }
  });

  it("is walked into from the bank of the river, gone along slower, and jumped out of", () => {
    // the river runs along x from -37.5 to -4.5 between z -24.5 and -21.5; its south bank is ground
    const x = [-30, -25, -20, -15].find((v) => !onDeck(v, -23)) as number;
    const bank = settle(empty.cells, x, -21, 0, 0.5) as Stand;
    expect(bank.floor).toBe(0);
    inAndOut(empty, bank, NORTH, SOUTH);
  });

  it("is walked into from the outer bank of the moat, and jumped out of", () => {
    // the south stretch of the moat lies between z -37 and -32 in the world; the castle's bridge is at x -14
    const bank = settle(whole.cells, -32, -31.4, 0, 0.5) as Stand;
    expect(bank.floor).toBe(0);
    inAndOut(whole, bank, NORTH, SOUTH);
  });

  it("keeps the whole body of the one in it out of the stone of the terrace and of the bank: pressed to the side, and just fallen from it", () => {
    /** how near the hero is to a cell whose floor is over its feet by more than a step */
    const gapOf = (s: Session): number => {
      const c = whole.cells;
      let least = Infinity;
      for (let n = 0; n < c.floor.length; n++) {
        if (c.floor[n] <= s.walker.floor + STEP_MOST) continue;
        const [dx, dz] = [Math.abs(centreX(c, n) - s.walker.x) - CELL / 2, Math.abs(centreZ(c, n) - s.walker.z) - CELL / 2];
        least = Math.min(least, Math.hypot(Math.max(dx, 0), Math.max(dz, 0)));
      }
      return least;
    };
    const bank = settle(whole.cells, -32, -31.4, 0, 0.5) as Stand;
    const s = standAt(whole, bank, NORTH);
    play(s, { forward: 1 }, 0.5);
    play(s, {}, 1);
    expect(inWater(whole, s.walker)).toBe(true);
    expect(gapOf(s), "fallen from the bank").toBeGreaterThan(whole.radius - 0.01);
    for (const yaw of [NORTH, NORTH + 0.6, SOUTH, SOUTH - 0.6]) {
      s.walker.yaw = yaw;
      play(s, { forward: 1 }, 4);
      expect(inWater(whole, s.walker)).toBe(true);
      expect(gapOf(s), `pressed to the side, looking ${yaw}`).toBeGreaterThan(whole.radius - 0.01);
      expect(gapOf(s)).toBeLessThan(whole.radius + CELL);
    }
  });

  it("is jumped into from the bank", () => {
    const x = [-30, -25, -20].find((v) => !onDeck(v, -23)) as number;
    const s = standAt(empty, settle(empty.cells, x, -20.5, 0, 0.5) as Stand, NORTH);
    play(s, { forward: 1, jump: true }, 0.3);
    play(s, { forward: 1 }, 0.6);
    expect(inWater(empty, s.walker)).toBe(true);
    expect(s.rescued).toBe(0);
  });

  it("has a bank every piece of it is jumped out onto, and that bank is the ground of the village", () => {
    for (const place of [empty, whole]) {
      const c = place.cells;
      const wet = water(place).cells;
      const village = reach(c, place.spawns.village);
      const done = new Uint8Array(wet.length);
      let pieces = 0;
      for (let n = 0; n < wet.length; n++) {
        if (wet[n] !== 1 || done[n] === 1 || c.taken[n] === 1) continue;
        pieces++;
        const piece = reach(c, { x: centreX(c, n), z: centreZ(c, n), floor: c.floor[n] });
        for (const node of piece) done[cellOfNode(node)] = 1;
        const exit = exitOf(c, wet, piece, village);
        expect(exit, `the piece of water at ${centreX(c, n)} ${centreZ(c, n)}`).not.toBeNull();
        // and the hero, put in the water there, jumps out
        const { from, to } = exit as { from: number; to: number };
        const s = standAt(place, { x: centreX(c, from), z: centreZ(c, from), floor: c.floor[from] }, Math.atan2(centreX(c, to) - centreX(c, from), centreZ(c, to) - centreZ(c, from)));
        play(s, { forward: 1, jump: true }, 0.8);
        play(s, {}, 0.5);
        expect(inWater(place, s.walker), `out at ${centreX(c, to)} ${centreZ(c, to)}`).toBe(false);
      }
      expect(pieces).toBeGreaterThan(0);
    }
  });

  it("is never a place one is put back at, nor set down in from the map", () => {
    const n = water(empty).cells.indexOf(1);
    const at = { x: centreX(empty.cells, n), z: centreZ(empty.cells, n), floor: empty.cells.floor[n] };
    expect(isSafe(empty, at)).toBe(false);
    const landed = landOn(empty, at.x, at.z) as Stand;
    expect(inWater(empty, landed)).toBe(false);
  });
});

/** a cell of the piece of water next to a cell of the bank that is ground of the village and is jumped onto from the water */
function exitOf(c: Cells, wet: Uint8Array, piece: ReadonlySet<number>, village: ReadonlySet<number>): { from: number; to: number } | null {
  const MARGIN = 0.1;
  for (const node of piece) {
    const n = cellOfNode(node);
    const i = n % c.w;
    const j = (n - i) / c.w;
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        if (di !== 0 && dj !== 0) continue;
        const m = (j + dj) * c.w + i + di;
        if (m < 0 || m >= wet.length || wet[m] === 1 || c.taken[m] === 1 || !village.has(m * 2)) continue;
        if (c.floor[m] - c.floor[n] <= WATER_JUMP_HEIGHT + STEP_MOST - MARGIN) {
          // a cell a little inside the water, so the jump has a run
          const back = (j - dj * 2) * c.w + i - di * 2;
          return { from: wet[back] === 1 ? back : n, to: m };
        }
      }
    }
  }
  return null;
}

describe("Deep water", () => {
  /** a pool made by hand: a bank a block over the top of the water at x < 0, and water deeper than one wades in at x > 0 */
  const W = 32;
  const TOP = -0.125;
  const cells: Cells = { x0: -4, z0: -4, w: W, h: W, taken: new Uint8Array(W * W), floor: new Float32Array(W * W), deck: new Float32Array(W * W), deckTaken: new Uint8Array(W * W) };
  const wet = new Uint8Array(W * W);
  for (let n = 0; n < W * W; n++) {
    const x = cells.x0 + ((n % W) + 0.5) * CELL;
    const edge = n % W === 0 || n % W === W - 1 || n < W || n >= W * (W - 1);
    if (edge) cells.taken[n] = 1;
    if (x > 0) {
      wet[n] = 1;
      cells.floor[n] = TOP - SWIM_SINK;
    } else cells.floor[n] = TOP + 1;
  }
  const pool: Place = { id: "world", cells, radius: 0.3, spawns: { village: { x: -2, z: 0, floor: TOP + 1, yaw: Math.PI / 2 } }, doors: [], seats: [], chests: [], finds: [], solids: [], water: { cells: wet, top: TOP } };

  it("is swum in with the head and shoulders over it, slower than wading, and jumped out of onto a bank a block over it", () => {
    const s = createSession(pool, "village");
    play(s, { forward: 1 }, 1);
    const w = s.walker;
    expect(swims(pool, w)).toBe(true);
    expect(eyeOf(w)[1]).toBeGreaterThan(TOP + 0.3);
    const x0 = w.x;
    play(s, { forward: 1 }, 0.5);
    expect(w.x - x0).toBeLessThan(SPEED * SWIM_FACTOR * 0.5 + 0.05);
    expect(w.x - x0).toBeGreaterThan(0);
    w.yaw = -Math.PI / 2;
    play(s, { forward: 1, jump: true }, 1.5);
    play(s, {}, 0.5);
    expect(inWater(pool, w)).toBe(false);
    expect(w.floor).toBeCloseTo(TOP + 1);
    expect(s.rescued).toBe(0);
  });

  it("keeps the walker that has none as it was", () => {
    const w = walkerAt({ x: 0, z: 0, floor: 0, yaw: 0 });
    const plain: Place = { ...pool, water: undefined };
    stepWalker(plain, w, { ...NO_INTENT, forward: 1 }, FRAME, false);
    expect(inWater(plain, w)).toBe(false);
  });
});
