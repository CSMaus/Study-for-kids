import { describe, expect, it } from "vitest";
import { DRAGONS, RIDGE, SEA, SEA_LEVEL, SERPENT, WHALE, farCount, farLand, farLife, inFarShore, inSea, mountainFeet, ridgeOf, type Flat } from "./far";
import { BACK, BODY, RIM, backdrop, bandTop, peakTop } from "./farBack";
import { isIsle, mountainFields } from "./farRock";
import { createFar } from "./farView";
import { plants } from "./layout";
import { SKY_BODY_SIZE, mountains, skyBodyAt } from "./sky";

/** what is far beyond the fence (far.ts): it stands in no mountain, it is the same boxes at every time, it costs little, and it stands still when less motion is asked */

const SEED = 7;
/** the most all of it may cost: calls to the screen and triangles */
const MOST = { draws: 5, triangles: 44900 };
/** from where the sun and the moon are looked at in the pass of the sun: the middle of the world, the eye this high */
const SUN_EYES: readonly (readonly [number, number, number])[] = [[0, 3, 0], [-10, 3, 10], [10, 3, 10], [-15, 3, -20], [15, 3, -20]];
/**
 * the painted backdrop of the mountains (farBack.ts): its outline stands at least this high over the ground (blocks) in the west (the dragons' mountain), in the north (the ridge
 * behind the castle) and in the south (the hills), each looked for `wide` radians either way; the main mountain's picture is at least `points` points tall; the isles of the sea
 * that are still columns are no taller than `isle`
 */
const PAINTED = { west: 90, north: 60, south: 30, wide: 0.3, points: 140, isle: 14, bands: [3, 4] } as const;
const [WEST, NORTH, SOUTH, EAST] = [Math.PI / 2, 0, Math.PI, -Math.PI / 2];
/** how high over the ground a jump out of the water lifts the hero's feet (castle/walk/tuning.ts: WATER_JUMP_HEIGHT 2.1 from the bed a block under the ground) */
const WATER_JUMP_OVER_GROUND = 1.1;
/** the times looked at: two rounds of the serpent, every half second */
const TIMES = Array.from({ length: 2 * SERPENT.every * 2 }, (_, i) => i / 2);

type Told = { lit: boolean; x: number; y: number; z: number; reach: number; high: number };
const told = (time: number, still: boolean): Told[] => {
  const out: Told[] = [];
  // the reach of a turned box on the ground is no more than half its diagonal
  farLife(SEED, time, still, (lit, _colour, x, y, z, w, h, d) => out.push({ lit, x, y, z, reach: Math.hypot(w, d, h) / 2, high: h }));
  return out;
};
const slabs = mountains(SEED).map((s) => ({ x0: s.x - s.w / 2, x1: s.x + s.w / 2, y1: s.y + s.h / 2, z0: s.z - s.d / 2, z1: s.z + s.d / 2 }));
const overlap = (a: Flat, b: Flat): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;

describe("What is far beyond the fence", () => {
  it("lays its sea and its sand in no mountain, and its pieces do not lie on one another", () => {
    const land = farLand(SEED);
    const feet = mountainFeet(SEED);
    const flats = [...land.sea, ...land.sand];
    expect(land.sea.length).toBeGreaterThan(0);
    expect(land.sand.length).toBeGreaterThan(0);
    for (const f of flats) for (const foot of feet) expect(overlap(f, foot), JSON.stringify(f)).toBe(false);
    flats.forEach((a, i) => flats.slice(i + 1).forEach((b) => expect(overlap(a, b), JSON.stringify([a, b])).toBe(false)));
    // the islands are there: the sea is cut round a mountain of the east
    expect(feet.some((f) => f.x0 > SEA.west && f.z0 > SEA.north)).toBe(true);
  });

  it("stands its stones on the shore and its ridge in the open sea, off every mountain", () => {
    const land = farLand(SEED);
    for (const b of land.boxes) {
      const box = { x0: b.at[0] - b.size[0] / 2, x1: b.at[0] + b.size[0] / 2, z0: b.at[2] - b.size[2] / 2, z1: b.at[2] + b.size[2] / 2 };
      for (const foot of mountainFeet(SEED)) expect(overlap(box, foot)).toBe(false);
      expect(box.x0).toBeGreaterThanOrEqual(SEA.west - SEA.beach);
    }
  });

  it("closes the lagoon with a ridge of rocks that leaves no way between two: each rock is joined to the rest by a side, from the north cape to the south one", () => {
    const rocks = ridgeOf(SEED);
    const wall = rocks.filter((r) => !r.ledge);
    const joined = (a: Flat, b: Flat): boolean => (a.x0 === b.x0 && (a.z1 === b.z0 || b.z1 === a.z0)) || (a.z0 === b.z0 && (a.x1 === b.x0 || b.x1 === a.x0));
    const on = (p: readonly [number, number]): number => wall.findIndex((r) => p[0] >= r.x0 && p[0] <= r.x1 && p[1] >= r.z0 && p[1] <= r.z1);
    const [from, to] = [on(RIDGE.line[0]), on(RIDGE.line[RIDGE.line.length - 1])];
    expect(from).toBeGreaterThanOrEqual(0);
    expect(to).toBeGreaterThanOrEqual(0);
    const seen = new Set([from]);
    const todo = [from];
    while (todo.length > 0) {
      const a = wall[todo.pop() as number];
      wall.forEach((b, i) => {
        if (!seen.has(i) && joined(a, b)) {
          seen.add(i);
          todo.push(i);
        }
      });
    }
    expect(seen.size).toBe(wall.length);
    for (const r of wall) {
      // (in a window of the ridge a rock is low, yet higher than a jump out of the water lifts the feet over the ground)
      expect(r.top).toBeGreaterThanOrEqual(Math.min(RIDGE.high[0], ...RIDGE.windows.map((w) => w.top)));
      expect(r.top).toBeGreaterThan(WATER_JUMP_OVER_GROUND);
      expect(r.top).toBeLessThanOrEqual(RIDGE.high[1]);
      for (const foot of mountainFeet(SEED)) expect(overlap(r, foot)).toBe(false);
    }
    // the low rocks one climbs onto lie in the water of the lagoon, each beside the wall or beside another of them, and no two rocks stand on one square
    const ledges = rocks.filter((r) => r.ledge);
    expect(ledges.length).toBeGreaterThan(0);
    for (const l of ledges) {
      expect(l.top).toBeLessThanOrEqual(1);
      expect(rocks.some((r) => r !== l && joined(l, r))).toBe(true);
      expect(inSea(SEED, (l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2)).toBe(true);
    }
    rocks.forEach((a, i) => rocks.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBe(false)));
  });

  it("tells the same boxes at every time, none of them in a mountain, the whale and the serpent in the sea and the dragons over the peaks of the west", () => {
    const count = farCount(SEED);
    const land = farLand(SEED);
    for (const time of TIMES) {
      const boxes = told(time, false);
      expect(boxes.filter((b) => b.lit).length).toBe(count.lit);
      expect(boxes.filter((b) => !b.lit).length).toBe(count.plain);
      for (const b of boxes) {
        if (b.high === 0) continue;
        expect(Number.isFinite(b.x + b.y + b.z)).toBe(true);
        const box = { x0: b.x - b.reach, x1: b.x + b.reach, z0: b.z - b.reach, z1: b.z + b.reach };
        for (const s of slabs) if (overlap(box, s)) expect(b.y - b.reach, `time ${time}`).toBeGreaterThan(s.y1);
        // (the picture of a mountain is taller than its steps: a dragon goes round a peak, and is in no column of it)
        if (b.x < 0) for (const [x, z] of [[b.x, b.z], [box.x0, box.z0], [box.x1, box.z0], [box.x0, box.z1], [box.x1, box.z1]]) expect(b.y - b.high / 2, `time ${time} ${JSON.stringify(b)}`).toBeGreaterThan(peakTop(SEED, x, z));
        // (the sea is in pieces: each corner of the box's ground is in one of them)
        const wet = (x: number, z: number): boolean => land.sea.some((f) => x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1);
        if (b.x > 0) expect([[box.x0, box.z0], [box.x1, box.z0], [box.x0, box.z1], [box.x1, box.z1]].every(([x, z]) => wet(x, z)), `time ${time} ${JSON.stringify(b)}`).toBe(true);
        else expect(b.y).toBeGreaterThan(SEA_LEVEL + Math.min(...DRAGONS.rounds.map((r) => r.high)) / 2);
      }
    }
  });

  it("brings the whale up at another place each time", () => {
    const backAt = (n: number) => told((n + WHALE.stillAt) * WHALE.every, false)[0];
    const places = new Set([0, 1, 2, 3].map((n) => `${backAt(n).x.toFixed(1)},${backAt(n).z.toFixed(1)}`));
    expect(places.size).toBe(4);
    // it is up then: its back is over the water
    expect(backAt(0).y + backAt(0).high / 2).toBeGreaterThan(SEA_LEVEL);
  });

  it("stands in one pose when less motion is asked, with the whale and the serpent up", () => {
    expect(told(3, true)).toEqual(told(47.5, true));
    const pose = told(0, true);
    expect(pose.filter((b) => b.x > 0 && !b.lit && b.y + b.high / 2 > SEA_LEVEL + 1).length).toBeGreaterThan(10);
  });

  it("paints its mountains as a backdrop of bands round the west, the north and the south, taller than the steps, keeps low isles in the sea, and leaves a pass for the sun and the moon", () => {
    // the only mountains that are columns are the isles of the sea, each on the foot the world knows (the sea keeps off that), and low
    const fields = mountainFields(SEED);
    const isles = mountains(SEED).filter((s) => s.y < s.h && isIsle(s));
    expect(fields.length).toBe(isles.length);
    isles.forEach((s, n) => {
      const f = fields[n];
      expect(f.x0).toBeGreaterThanOrEqual(s.x - s.w / 2);
      expect(f.x0 + f.w * f.cell).toBeLessThanOrEqual(s.x + s.w / 2);
      expect(f.z0).toBeGreaterThanOrEqual(s.z - s.d / 2);
      expect(f.z0 + f.h * f.cell).toBeLessThanOrEqual(s.z + s.d / 2);
      expect(Math.max(...f.high)).toBeLessThan(PAINTED.isle);
    });
    // the backdrop: three or four bands, a nearer one nearer; its picture is whole (a point is the air, a body or a lit edge)
    const back = backdrop(SEED);
    expect(back.bands.length).toBeGreaterThanOrEqual(PAINTED.bands[0]);
    expect(back.bands.length).toBeLessThanOrEqual(PAINTED.bands[1]);
    back.bands.slice(1).forEach((b, n) => expect(b.radius).toBeLessThan(back.bands[n].radius));
    expect(back.data.length).toBe(back.wide * back.tall * 4);
    const marks = new Set<number>();
    for (let n = 3; n < back.data.length; n += 4) marks.add(back.data[n]);
    expect([...marks].sort((a, b) => a - b)).toEqual([0, RIM, BODY]);
    // the mountains are there: the highest outline of the west, of the north and of the south, and nothing in the east, where the sea is
    const most = (turn: number): number => {
      let high = 0;
      for (let t = turn - PAINTED.wide; t <= turn + PAINTED.wide; t += BACK.point) high = Math.max(high, ...back.bands.map((b) => bandTop(b, t)));
      return high;
    };
    const steps = Math.max(...slabs.map((s) => s.y1));
    expect(most(WEST)).toBeGreaterThan(PAINTED.west);
    expect(most(WEST)).toBeGreaterThan(steps);
    expect(most(WEST)).toBeGreaterThan(most(NORTH));
    expect(most(NORTH)).toBeGreaterThan(PAINTED.north);
    expect(most(SOUTH)).toBeGreaterThan(PAINTED.south);
    expect(most(SOUTH)).toBeLessThan(most(NORTH));
    expect(most(EAST)).toBeLessThan(1);
    expect(Math.max(...back.bands.map((b) => Math.max(...b.high)))).toBeGreaterThanOrEqual(PAINTED.points);
    // the feet the world knows are still there, in the south too (the fence, the river and the sea keep off them)
    expect(mountainFeet(SEED).some((f) => f.z0 > SEA.south)).toBe(true);
    // the line from an eye in the middle of the world to the lower edge of the sun passes over every band and every column
    const body = skyBodyAt();
    for (const eye of SUN_EYES) {
      for (let t = 0.02; t < 0.9; t += 0.004) {
        const [x, y, z] = [eye[0] + (body[0] - eye[0]) * t, eye[1] + (body[1] - SKY_BODY_SIZE / 2 - eye[1]) * t, eye[2] + (body[2] - eye[2]) * t];
        expect(peakTop(SEED, x, z), `eye ${eye.join(",")} at ${x.toFixed(0)},${z.toFixed(0)}`).toBeLessThan(y);
      }
    }
  });

  it("is three calls to the screen and few triangles", () => {
    const far = createFar(SEED);
    const cost = far.stats();
    expect(cost.draws).toBeLessThanOrEqual(MOST.draws);
    expect(cost.triangles).toBeLessThanOrEqual(MOST.triangles);
    far.update(12, false, 1);
    far.dispose();
  });

  it("leaves the trees and the bushes of the world where they stood: none is in the sea or on its sand", () => {
    const grown = plants(SEED);
    for (const p of [...grown.trees, ...grown.bushes]) expect(inFarShore(SEED, p.at[0], p.at[1]), JSON.stringify(p.at)).toBe(false);
  });
});
