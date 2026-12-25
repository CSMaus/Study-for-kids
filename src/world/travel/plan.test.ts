import { describe, expect, it } from "vitest";
import { ALL_CAP, HERO_KEY, MOTION, PACES, PENTATONIC, PLACE_CAP, VOICES_MOST, easeOf, flightOf, flightPoint, landOf, landingsOf, localOf, noteOf, orderOf, overOf, passed, seedOf, startOf, tearsOf, timingOf, whirlAt, type BlockList, type V3 } from "./plan";
import { BLOCK_VERTEX } from "./shaders";

const STRIDE = 4;

/** a small place: a floor of 9 by 9 blocks, a wall of three rows at its back, and a hero of three blocks in its middle */
function place(): BlockList {
  const xs: number[] = [];
  const ys: number[] = [];
  const zs: number[] = [];
  const hero: number[] = [];
  const put = (x: number, y: number, z: number, h: number) => {
    xs.push(x);
    ys.push(y);
    zs.push(z);
    hero.push(h);
  };
  for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) put(x, 0, z, 0);
  for (let x = -4; x <= 4; x++) for (let y = 1; y <= 3; y++) put(x, y, -4, 0);
  for (let y = 1; y <= 3; y++) put(0, y, 1, 1);
  return { count: xs.length, x: Float32Array.from(xs), y: Float32Array.from(ys), z: Float32Array.from(zs), hero: Uint8Array.from(hero) };
}

const ORIGIN: V3 = [0, 1, 1];

describe("The passage of cubes, as numbers", () => {
  it("takes the motion of the owner's approved sample, quicker for a passage and with a small whirl for a door", () => {
    expect(MOTION).toEqual({ wave: 0.3, jitter: 0.06, flight: 0.42, arc: 3.5, spin: 1.1, height: 9, width: 5, swap: 0.28 });
    const sample = timingOf({ time: 1, size: 1 });
    // the sample's length of the falling apart, as its page says: 0.81 s
    expect(sample.T).toBeCloseTo(0.81, 5);
    const far = timingOf(PACES.far);
    const door = timingOf(PACES.door);
    expect(far.T).toBeLessThan(sample.T);
    expect(door.T).toBeLessThan(far.T);
    expect(door.width).toBeLessThan(far.width);
    // the next place is put together after the swap of the sets in the whirl has begun
    for (const t of [sample, far, door]) expect(t.start).toBeGreaterThan(t.swap);
  });

  it("plays the same simulation for the same point of travel, and another for another point", () => {
    const blocks = place();
    const a = new Float32Array(blocks.count * STRIDE);
    const b = new Float32Array(blocks.count * STRIDE);
    const c = new Float32Array(blocks.count * STRIDE);
    orderOf(blocks, ORIGIN, seedOf("door:hall:to-library"), a, STRIDE, 0);
    orderOf(blocks, ORIGIN, seedOf("door:hall:to-library"), b, STRIDE, 0);
    orderOf(blocks, ORIGIN, seedOf("atlas:village:square"), c, STRIDE, 0);
    expect(Array.from(a)).toEqual(Array.from(b));
    expect(Array.from(a)).not.toEqual(Array.from(c));
    expect(seedOf("door:hall:to-library")).toBe(seedOf("door:hall:to-library"));
    // the scatter and the seeds lie between 0 and 1
    for (let i = 0; i < blocks.count; i++) {
      for (let k = 1; k < STRIDE; k++) {
        expect(a[i * STRIDE + k]).toBeGreaterThanOrEqual(0);
        expect(a[i * STRIDE + k]).toBeLessThan(1);
      }
    }
  });

  it("puts the hero together first, its feet first, then the place from the hero outward and from the ground up", () => {
    const blocks = place();
    const order = new Float32Array(blocks.count * STRIDE);
    const t = timingOf(PACES.far);
    const { heroes } = orderOf(blocks, ORIGIN, seedOf("atlas"), order, STRIDE, 0);
    expect(heroes).toBe(3);
    const landing = (i: number) => landOf(startOf(order[i * STRIDE], order[i * STRIDE + 1], t), 0, t);
    const heroIs = [...Array(blocks.count).keys()].filter((i) => blocks.hero[i]);
    const rest = [...Array(blocks.count).keys()].filter((i) => !blocks.hero[i]);
    const lastHero = Math.max(...heroIs.map(landing));
    for (const i of rest) expect(landing(i)).toBeGreaterThan(lastHero);
    for (const i of heroIs) expect(order[i * STRIDE]).toBeGreaterThanOrEqual(HERO_KEY);
    // the hero's feet before its head
    const byHeight = heroIs.slice().sort((p, q) => blocks.y[p] - blocks.y[q]);
    expect(landing(byHeight[0])).toBeLessThan(landing(byHeight[2]));
    // a block of the floor next to the hero lands before a block of the floor at the far edge, and the foot of the wall before its top (keys, before the scatter)
    const at = (x: number, y: number, z: number) => rest.find((i) => blocks.x[i] === x && blocks.y[i] === y && blocks.z[i] === z) as number;
    expect(order[at(0, 0, 0) * STRIDE]).toBeGreaterThan(order[at(4, 0, 4) * STRIDE]);
    expect(order[at(2, 1, -4) * STRIDE]).toBeGreaterThan(order[at(2, 3, -4) * STRIDE]);
  });

  it("gives the clicks at the moments the blocks come home, in order, and climbs a pentatonic scale with them", () => {
    const blocks = place();
    const order = new Float32Array(blocks.count * STRIDE);
    const t = timingOf(PACES.far);
    orderOf(blocks, ORIGIN, seedOf("atlas"), order, STRIDE, 0);
    const begin = 1.2;
    const lands = new Float32Array(blocks.count);
    landingsOf(order, STRIDE, 0, blocks.count, begin, t, lands);
    for (let i = 1; i < blocks.count; i++) expect(lands[i]).toBeGreaterThanOrEqual(lands[i - 1]);
    // every block lands after the putting together began and before it ends
    expect(lands[0]).toBeGreaterThanOrEqual(begin + t.D - 1e-6);
    expect(lands[blocks.count - 1]).toBeLessThanOrEqual(begin + t.T + 1e-6);
    // the clicks of the frames, counted by the frames of a screen, are all the blocks, each once
    let from = 0;
    let heard = 0;
    for (let g = begin; g <= begin + t.T + 0.05; g += 1 / 60) {
      const next = passed(lands, blocks.count, from, g);
      heard += next - from;
      from = next;
    }
    expect(heard).toBe(blocks.count);
    // the notes rise and keep to the scale
    const rates = [0, 0.25, 0.5, 0.75, 0.999].map((p) => noteOf(p).rate);
    for (let i = 1; i < rates.length; i++) expect(rates[i]).toBeGreaterThanOrEqual(rates[i - 1]);
    for (const p of [0, 0.3, 0.6, 0.99]) expect(PENTATONIC.map((s) => Math.pow(2, s / 12))).toContainEqual(noteOf(p).rate);
    expect(VOICES_MOST).toBeGreaterThanOrEqual(8);
    expect(VOICES_MOST).toBeLessThanOrEqual(12);
    // the crackle of the falling apart: every block tears off once, the edges first
    const tears = new Float32Array(blocks.count);
    tearsOf(order, STRIDE, 0, blocks.count, t, tears);
    for (let i = 1; i < blocks.count; i++) expect(tears[i]).toBeGreaterThanOrEqual(tears[i - 1]);
  });

  it("keeps a place and the two places with their sparks in the budget of one mesh", () => {
    expect(PLACE_CAP).toBe(20000);
    expect(PLACE_CAP * 2).toBeLessThanOrEqual(ALL_CAP);
    expect(ALL_CAP).toBe(40000);
  });

  it("is reversible: a block of the place put together at T - t stands where it stands in the falling apart at t", () => {
    const t = timingOf(PACES.far);
    const blocks = place();
    const order = new Float32Array(blocks.count * STRIDE);
    orderOf(blocks, ORIGIN, seedOf("atlas"), order, STRIDE, 0);
    const begin = 0.9;
    const view = (p: V3): V3 => [p[0] - 2, p[1] - 6, p[2] - 20];
    const at = (i: number, local: number, g: number): V3 => {
      const k = i * STRIDE;
      const home: V3 = [blocks.x[i], blocks.y[i], blocks.z[i]];
      const s = easeOf(flightOf(local, startOf(order[k], order[k + 1], t), t));
      return flightPoint(view(home), view(overOf(home, ORIGIN, order[k + 2], order[k + 3], t)), whirlAt(order[k + 2], order[k + 3], g, t, 18), s);
    };
    for (const i of [0, 17, 40, blocks.count - 1]) {
      for (const local of [0, 0.1, 0.25, 0.4, t.T]) {
        // the moment of the putting together that plays the moment `local` of the falling apart backwards
        const g = begin + t.T - local;
        expect(localOf(g, begin, t)).toBeCloseTo(local, 9);
        const a = at(i, local, g);
        const b = at(i, localOf(g, begin, t), g);
        for (let k = 0; k < 3; k++) expect(b[k]).toBeCloseTo(a[k], 9);
      }
      // at the end of the putting together every block is at its place, with no bounce on the way: its share of the way only falls
      const home = view([blocks.x[i], blocks.y[i], blocks.z[i]]);
      const end = at(i, localOf(begin + t.T, begin, t), begin + t.T);
      for (let k = 0; k < 3; k++) expect(end[k]).toBeCloseTo(home[k], 9);
      let was = 2;
      for (let g = begin; g <= begin + t.T; g += 1 / 120) {
        const share = flightOf(localOf(g, begin, t), startOf(order[i * STRIDE], order[i * STRIDE + 1], t), t);
        expect(share).toBeLessThanOrEqual(was + 1e-9);
        was = share;
      }
    }
  });

  it("is the motion the vertex shader computes: the same whirl, the same arc, the same easing", () => {
    expect(BLOCK_VERTEX).toContain("float r = 1.2 + a1 * uVR;");
    expect(BLOCK_VERTEX).toContain("float w = 2.6 - 1.4 * a1;");
    expect(BLOCK_VERTEX).toContain("b.s = b.u * b.u * b.u;");
    expect(BLOCK_VERTEX).toContain("uArc * (0.6 + iC.z * 0.8)");
    expect(BLOCK_VERTEX).toContain("outw * (0.8 + 2.0 * iC.w)");
    // leaves of the place leave earlier (order 0.55, never later than startOf), so the whole still ends by the time plan.ts counts
    expect(BLOCK_VERTEX).toContain("b.t0 = iC.x * order * uW + iC.y * uJ;");
    expect(BLOCK_VERTEX).toMatch(/order = [^;]*0\.55[^;]*1\.0|order = [^;]*1\.0[^;]*0\.55/);
  });
});
