import { describe, expect, it } from "vitest";
import { PLACE_CAP } from "./plan";
import { LEVELS, addRows, beginVoxels, createVoxels, endVoxels, type Look } from "./voxels";

/** a camera at the origin looking down -z (its place in the world is the identity), the small picture 40 by 30 */
const W = 40;
const H = 30;
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** pictures of a flat wall facing the camera at depth `d` over the lower half, the sky over the upper half */
function wall(d: number): { pos: Float32Array; col: Uint8Array } {
  const pos = new Float32Array(W * H * 4);
  const col = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (y < H / 2) {
        pos[i] = (x - W / 2) * 0.1;
        pos[i + 1] = (y - H / 2) * 0.1;
        pos[i + 2] = -d;
        pos[i + 3] = 5;
        col.set([200, 100, 50, 255], i);
      } else col.set([100, 180, 250, 255], i);
    }
  }
  return { pos, col };
}

const look = (px: number): Look => ({ M: IDENTITY, focal: 20, R: 46, px, hero: null });

describe("The blocks of a frame", () => {
  it("makes the seen pixels into blocks of the world's grid, with the colour of their pixels, and the rest into the sky", () => {
    const v = createVoxels(PLACE_CAP);
    const { pos, col } = wall(4);
    beginVoxels(v);
    addRows(v, pos, col, W, H, 0, H, look(2));
    const n = endVoxels(v, null);
    expect(n).toBeGreaterThan(0);
    for (let k = 0; k < n; k++) {
      expect(LEVELS).toContain(v.s[k]);
      // the block's middle is on the grid of its size
      const cells = v.x[k] / v.s[k] - 0.5;
      expect(cells - Math.round(cells)).toBeCloseTo(0, 4);
      expect(v.r[k]).toBeCloseTo(200 / 255, 5);
      expect(v.g[k]).toBeCloseTo(100 / 255, 5);
    }
    // the upper half of the picture is the sky: its colour is told
    expect(v.skyCount[0]).toBeGreaterThan(0);
    expect(v.sky[0]).toBeCloseTo(100 / 255, 5);
    expect(v.sky[2]).toBeCloseTo(250 / 255, 5);
  });

  it("makes the far larger blocks than the near, and nothing past the radius", () => {
    const v = createVoxels(PLACE_CAP);
    const near = wall(2);
    beginVoxels(v);
    addRows(v, near.pos, near.col, W, H, 0, H, look(2));
    endVoxels(v, null);
    const nearSize = v.s[0];
    const far = wall(30);
    beginVoxels(v);
    addRows(v, far.pos, far.col, W, H, 0, H, look(2));
    endVoxels(v, null);
    expect(v.s[0]).toBeGreaterThan(nearSize);
    const past = wall(60);
    beginVoxels(v);
    addRows(v, past.pos, past.col, W, H, 0, H, look(2));
    expect(endVoxels(v, null)).toBe(0);
  });

  it("gives the same blocks whether the rows are made at once or a band at a time, and never more than it holds", () => {
    const { pos, col } = wall(5);
    const whole = createVoxels(PLACE_CAP);
    beginVoxels(whole);
    addRows(whole, pos, col, W, H, 0, H, look(1));
    endVoxels(whole, null);
    const bands = createVoxels(PLACE_CAP);
    beginVoxels(bands);
    for (let y = 0; y < H; y += 7) addRows(bands, pos, col, W, H, y, Math.min(H, y + 7), look(1));
    endVoxels(bands, null);
    expect(bands.count).toBe(whole.count);
    expect(Array.from(bands.x.subarray(0, bands.count))).toEqual(Array.from(whole.x.subarray(0, whole.count)));
    const small = createVoxels(5);
    beginVoxels(small);
    addRows(small, pos, col, W, H, 0, H, look(0.2));
    expect(endVoxels(small, null)).toBe(5);
    expect(small.full).toBe(true);
  });

  it("marks the blocks inside the hero's body", () => {
    const v = createVoxels(PLACE_CAP);
    const { pos, col } = wall(4);
    beginVoxels(v);
    addRows(v, pos, col, W, H, 0, H, look(2));
    const n = endVoxels(v, { x: 0, z: -4, y0: -1, y1: 0, r: 0.6 });
    const marked = Array.from(v.hero.subarray(0, n)).filter((h) => h === 1).length;
    expect(marked).toBeGreaterThan(0);
    expect(marked).toBeLessThan(n);
  });
});
