import { describe, expect, it } from "vitest";
import { ANNEX_IDS } from "../ids";
import { CELL } from "../kit/reach";
import { inSea } from "@/world/far";
import { RIVER, WORLD_SEED } from "../outer/site/data";
import { bridgesOf, inRiver } from "../outer/site/river";
import { stateAt } from "./access";
import { canStand, cellOf, centreX, centreZ, reach, routeOver, settle, surfaces, type Stand } from "./grid";
import { groundAt } from "./minimap";
import { RADIUS } from "./tuning";
import { BOUNDS, worldPlace } from "./world";

/** the river and its bridges, as the walk meets them: the water is no ground, a bridge is a floor from bank to bank, and the way from the village to the castle goes over a bridge */

const empty = worldPlace({ picture: [], state: stateAt(0, [], false) });
const whole = worldPlace({ picture: [], state: stateAt(20, ANNEX_IDS, true) });
const bridges = bridgesOf();
const onDeck = (x: number, z: number, grow = 0): boolean => bridges.some((b) => x > b.deck.x0 - grow && x < b.deck.x1 + grow && z > b.deck.z0 - grow && z < b.deck.z1 + grow);
const inBounds = (x: number, z: number): boolean => x > BOUNDS.x0 && x < BOUNDS.x1 && z > BOUNDS.z0 && z < BOUNDS.z1;
/** the middles of the walk's cells that lie in the river's water */
function wetCells(): [number, number][] {
  const out: [number, number][] = [];
  for (const r of RIVER) {
    for (let x = r.x0 + CELL / 2; x < r.x1; x += CELL) for (let z = r.z0 + CELL / 2; z < r.z1; z += CELL) if (inBounds(x, z)) out.push([x, z]);
  }
  return out;
}

describe("The river in the walk", () => {
  it("is no ground: a cell of its water is stood in only down in the water (water.test.ts), never at the height of the ground, but on the deck of a bridge", () => {
    const wet = wetCells();
    expect(wet.length).toBeGreaterThan(2000);
    for (const place of [empty, whole]) {
      const stood = wet.filter(([x, z]) => !onDeck(x, z, RADIUS + CELL) && surfaces(place.cells, cellOf(place.cells, x, z)).some((f) => f >= 0));
      expect(stood).toEqual([]);
      // and nobody stands in the water under a bridge: there the only surface is the deck
      for (const [x, z] of wet.filter(([x, z]) => onDeck(x, z))) expect(canStand(place.cells, x, z, 0) && surfaces(place.cells, cellOf(place.cells, x, z)).includes(0), `${x} ${z}`).toBe(false);
    }
  });

  it("crosses the whole of the walk's ground, so that there is no way round it", () => {
    for (let x = BOUNDS.x0 + CELL / 2; x < BOUNDS.x1; x += CELL) {
      let wet = false;
      for (let z = BOUNDS.z0 + CELL / 2; z < BOUNDS.z1 && !wet; z += CELL) wet = inRiver(x, z);
      expect(wet, `x ${x}`).toBe(true);
    }
  });

  it("has three bridges, each a floor at most a step up that is walked from one bank to the other without leaving it", () => {
    expect(bridges.map((b) => b.name)).toEqual(["path", "wood", "camp"]);
    for (const b of bridges) {
      const x = (b.deck.x0 + b.deck.x1) / 2;
      const south = settle(empty.cells, x, b.deck.z1 + 1, 0, 1) as Stand;
      const north = settle(empty.cells, x, b.deck.z0 - 1, 0, 1) as Stand;
      expect(south, b.name).not.toBeNull();
      expect(north, b.name).not.toBeNull();
      // the banks at the two ends are ground, and the middle of the deck is a floor at the deck's height
      expect(south.floor).toBe(0);
      expect(north.floor).toBe(0);
      const middle = cellOf(empty.cells, x, (b.deck.z0 + b.deck.z1) / 2);
      const over = surfaces(empty.cells, middle);
      expect(over.length, b.name).toBe(1);
      expect(over[0], b.name).toBeCloseTo(b.top);
      expect(b.top).toBeLessThanOrEqual(0.5);
      // the way over keeps to this bridge and the ground at its two ends
      const off = (px: number, pz: number): boolean => px < b.deck.x0 || px > b.deck.x1 || pz < b.deck.z0 - 2 || pz > b.deck.z1 + 2;
      const way = routeOver(empty.cells, south, north, off);
      expect(way, b.name).not.toBeNull();
      expect((way as Stand[]).some((s) => Math.abs(s.floor - b.top) < 0.01 && inRiver(s.x, s.z)), b.name).toBe(true);
      // and from the deck the ground is reached
      const reached = reach(empty.cells, { x, z: (b.deck.z0 + b.deck.z1) / 2, floor: over[0] });
      expect(reached.size).toBeGreaterThan(1000);
    }
  });

  it("is crossed on the way from the village to the castle, by a bridge and by nothing else", () => {
    for (const [place, to] of [
      [empty, settle(empty.cells, -14, -29.5, 0, 2) as Stand],
      [whole, whole.spawns.entry as Stand],
    ] as const) {
      const from = place.spawns.village;
      expect(from.z).toBeGreaterThan(-20);
      expect(to.z).toBeLessThan(-28);
      const way = routeOver(place.cells, from, to);
      expect(way).not.toBeNull();
      expect((way as Stand[]).some((s) => onDeck(s.x, s.z))).toBe(true);
      expect((way as Stand[]).every((s) => !inRiver(s.x, s.z) || onDeck(s.x, s.z, RADIUS + CELL))).toBe(true);
      // with the bridges kept off there is no way on the ground: the river ends in the sea of the east (world/far.ts), and the one way round its end is through the sea's water
      expect(routeOver(place.cells, from, to, (x, z) => onDeck(x, z, 1) || inSea(WORLD_SEED, x, z))).toBeNull();
      const round = routeOver(place.cells, from, to, (x, z) => onDeck(x, z, 1));
      expect(round === null || round.some((s) => inSea(WORLD_SEED, s.x, s.z))).toBe(true);
      // and each bridge alone is enough
      for (const b of bridges) {
        const others = (x: number, z: number): boolean => bridges.some((o) => o !== b && x > o.deck.x0 - 1 && x < o.deck.x1 + 1 && z > o.deck.z0 - 1 && z < o.deck.z1 + 1);
        expect(routeOver(place.cells, from, to, others), b.name).not.toBeNull();
      }
    }
  });

  // the way over the camp's bridge through its gate is checked with the camp's fence in the picture: src/lib/campYard.test.ts (the castle's code does not read the app's lib)

  it("is named on the small map, with its banks and its bridges, and so is the village", () => {
    expect(groundAt(empty, -11, -23)).toBe("river");
    expect(groundAt(empty, -20, -25.4)).toBe("river");
    expect(groundAt(empty, -2, -9)).toBe("village");
    expect(groundAt(empty, -14, -40)).toBeNull();
    expect(groundAt(empty, centreX(empty.cells, 0), centreZ(empty.cells, 0))).toBeNull();
  });
});
