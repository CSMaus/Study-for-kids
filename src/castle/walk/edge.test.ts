import { describe, expect, it } from "vitest";
import { fenceLine, insideLine, mountainFeet } from "../outer/site/fence";
import { SEA, ridgeOf } from "@/world/far";
import { WORLD_SEED, type Vec2 } from "../outer/site/data";
import { stateAt } from "./access";
import { settle } from "./grid";
import { NO_INTENT, inWater, stepWalker, walkerAt, type Walker } from "./walker";
import { insideFence, worldPlace } from "./world";

/**
 * the edge of the world as the walk meets it (the owner, 27.12.2026: no unseen wall): the hero that walks straight out to each of the eight sides is stopped at the wattle fence that is
 * seen, and on its way by nothing but a body of the place, the water or the fence itself
 */

const place = worldPlace({ picture: [], state: stateAt(0, [], false) });
const line = fenceLine();

/** how far a point is from the line of the fence: from the nearest point of its nearest piece */
function fromFence(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0, k = line.length - 1; i < line.length; k = i++) {
    const [a, b] = [line[k], line[i]];
    const [ex, ez] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1)));
    best = Math.min(best, Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t));
  }
  return best;
}

/** the hero is at the fence within this of its line, and never nearer to it than `LEAST` */
const MOST = 1;
const LEAST = 0.3;
/** a body that stops the hero is within this of its middle, and stands in the height of its body */
const BODY_NEAR = 0.6;
const HERO_HIGH = 1.8;
const OVER_FLOOR = 0.05;

/** whether a body of the place is beside the walker */
function bodyNear(w: Walker): boolean {
  return place.solids.some(({ body }) => {
    if (body.shape === "round") return Math.hypot(body.at[0] - w.x, body.at[2] - w.z) - body.radius <= BODY_NEAR && body.at[1] < w.floor + HERO_HIGH && body.at[1] + body.height > w.floor + OVER_FLOOR;
    const dx = Math.max(body.min[0] - w.x, 0, w.x - body.max[0]);
    const dz = Math.max(body.min[2] - w.z, 0, w.z - body.max[2]);
    return Math.hypot(dx, dz) <= BODY_NEAR && body.min[1] < w.floor + HERO_HIGH && body.max[1] > w.floor + OVER_FLOOR;
  });
}

/** what may stop or turn the hero where it is: the fence, the water it is in, a body beside it */
const explained = (w: Walker): boolean => fromFence(w.x, w.z) <= MOST || inWater(place, w) || bodyNear(w);

const DT = 1 / 60;
const SECONDS = 40;
const STILL = 1e-9;
/** a step that goes less straight than this was turned by something */
const STRAIGHT = 0.999;

type Walked = { end: Walker; gap: number; /** where it was stopped or turned by nothing that is seen */ unseen: string[] };

/** the hero walks straight the way [dx, dz] from a point until it stands (or the time is out), and what turned it on the way is looked at */
function walkOut(x: number, z: number, dx: number, dz: number): Walked | null {
  const from = settle(place.cells, x, z, 0, 2);
  if (!from) return null;
  const w = walkerAt({ ...from, yaw: Math.atan2(dx, dz) });
  const unseen: string[] = [];
  const note = (what: string): void => void (explained(w) || unseen.length > 0 || unseen.push(`${what} at ${w.x.toFixed(2)} ${w.z.toFixed(2)}, ${fromFence(w.x, w.z).toFixed(2)} from the fence`));
  for (let frame = 0; frame < SECONDS / DT; frame++) {
    const [x0, z0] = [w.x, w.z];
    stepWalker(place, w, { ...NO_INTENT, forward: 1 }, DT, true);
    const gone = Math.hypot(w.x - x0, w.z - z0);
    if (gone < STILL) {
      note("stopped");
      break;
    }
    if (((w.x - x0) * dx + (w.z - z0) * dz) / gone < STRAIGHT) note("turned");
  }
  return { end: w, gap: fromFence(w.x, w.z), unseen };
}

/** the sides on which the world ends at the sea, and how far the hero is from the nearest rock of its ridge */
const SEAWARD = ["east"];
function rockGap(w: Walker): number {
  let best = Infinity;
  for (const { body, part } of place.solids) {
    if (body.shape !== "box" || !part?.startsWith("sea.")) continue;
    best = Math.min(best, Math.hypot(Math.max(body.min[0] - w.x, 0, w.x - body.max[0]), Math.max(body.min[2] - w.z, 0, w.z - body.max[2])));
  }
  return best;
}

const DIAGONAL = Math.SQRT1_2;
/** north is to the castle, -z */
const SIDES: readonly (readonly [string, number, number])[] = [
  ["north", 0, -1],
  ["north-east", DIAGONAL, -DIAGONAL],
  ["east", 1, 0],
  ["south-east", DIAGONAL, DIAGONAL],
  ["south", 0, 1],
  ["south-west", -DIAGONAL, DIAGONAL],
  ["west", -1, 0],
  ["north-west", -DIAGONAL, -DIAGONAL],
];
/** the walk begins this far before the fence, on the straight from the middle of the world and beside it */
const BEFORE = 10;
const BESIDE = [0, -3, 3, -6, 6] as const;
const MARCH = 0.25;

const xs = line.map((p) => p[0]);
const zs = line.map((p) => p[1]);
const MIDDLE: Vec2 = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];

describe("The edge of the world in the walk", () => {
  for (const [name, dx, dz] of SIDES) {
    it(`stops the hero that walks ${name} at the fence, and nothing unseen stops or turns it before`, () => {
      let far = 0;
      while (insideLine(line, MIDDLE[0] + dx * far, MIDDLE[1] + dz * far)) far += MARCH;
      const walks = BESIDE.flatMap((side) => {
        const walk = walkOut(MIDDLE[0] + dx * (far - BEFORE) - dz * side, MIDDLE[1] + dz * (far - BEFORE) + dx * side, dx, dz);
        return walk ? [walk] : [];
      });
      expect(walks.length).toBeGreaterThan(0);
      expect(walks.flatMap((w) => w.unseen)).toEqual([]);
      if (SEAWARD.includes(name)) {
        // to the sea: the fence is left out along the shore. the hero walks down the beach into the water, goes on through the lagoon and is stopped by the rocks of the ridge, which
        // are bodies: it stands in the water within a block of one of them, on the ground that is walked
        for (const w of walks) {
          expect(inWater(place, w.end), `${w.end.x.toFixed(2)} ${w.end.z.toFixed(2)}`).toBe(true);
          expect(rockGap(w.end), `${w.end.x.toFixed(2)} ${w.end.z.toFixed(2)}`).toBeLessThanOrEqual(MOST);
          expect(insideFence(w.end.x, w.end.z)).toBe(true);
        }
        return;
      }
      const reached = walks.filter((w) => w.gap <= MOST);
      expect(reached.length, walks.map((w) => w.gap.toFixed(2)).join(" ")).toBeGreaterThan(0);
      for (const w of reached) expect(w.gap).toBeGreaterThanOrEqual(LEAST);
      // and it stands on the ground that is walked
      for (const w of walks) expect(insideFence(w.end.x, w.end.z)).toBe(true);
    });
  }

  it("lets the hero walk down the beach into the sea by steps of a quarter of a block, and jump out of the water onto a low rock of the ridge and stand on it", () => {
    // down the beach, east, from dry sand: no step of the bed is more than a quarter of a block
    const from = settle(place.cells, SEA.west - 4, 10, 0, 2);
    expect(from).not.toBeNull();
    const w = walkerAt({ ...(from as NonNullable<typeof from>), yaw: Math.PI / 2 });
    let floor = w.floor;
    let deepest = 0;
    for (let frame = 0; frame < 12 / DT && w.x < SEA.west + 8; frame++) {
      stepWalker(place, w, { ...NO_INTENT, forward: 1 }, DT, true);
      expect(Math.abs(w.floor - floor)).toBeLessThanOrEqual(0.25 + 1e-6);
      floor = w.floor;
      deepest = Math.min(deepest, w.floor);
    }
    expect(w.x).toBeGreaterThan(SEA.west + 4);
    expect(inWater(place, w)).toBe(true);
    expect(deepest).toBeLessThanOrEqual(-0.75);
    // onto a ledge: from the water beside it, walking to it and jumping
    const ledge = ridgeOf(WORLD_SEED).filter((r) => r.ledge)[0];
    const [lx, lz] = [(ledge.x0 + ledge.x1) / 2, (ledge.z0 + ledge.z1) / 2];
    const starts = [[-3, 0], [3, 0], [0, -3], [0, 3]].flatMap(([dx, dz]) => {
      const at = settle(place.cells, lx + dx, lz + dz, -1, 1);
      return at && inWater(place, at) ? [{ at, dx, dz }] : [];
    });
    expect(starts.length).toBeGreaterThan(0);
    const up = starts.some(({ at, dx, dz }) => {
      const s = walkerAt({ ...at, yaw: Math.atan2(-dx, -dz) });
      // it goes on and jumps until its feet are on the rock, then stands a second
      for (let frame = 0; frame < 6 / DT && !(s.lift === 0 && s.floor >= ledge.top - 1e-6); frame++) stepWalker(place, s, { ...NO_INTENT, forward: 1, jump: true }, DT, true);
      for (let frame = 0; frame < 1 / DT; frame++) stepWalker(place, s, NO_INTENT, DT, true);
      return !inWater(place, s) && (s.perched === true || s.floor >= ledge.top - 1e-6) && rockGap(s) === 0;
    });
    expect(up).toBe(true);
  });

  it("has no mountain on the ground that is walked: the grey slopes begin behind the fence", () => {
    const on: string[] = [];
    for (const f of mountainFeet()) {
      for (let x = f.x0; x <= f.x1; x++) for (let z = f.z0; z <= f.z1; z++) if (insideFence(x, z) && on.length < 4) on.push(`${x} ${z}`);
    }
    expect(on).toEqual([]);
  });
});
