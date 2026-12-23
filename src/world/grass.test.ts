import { PerspectiveCamera } from "three";
import { describe, expect, it } from "vitest";
import budgets from "./budgets.json";
import { createGrassField } from "./grassView";
import { CARD_H, CARD_KINDS, CARD_W, CARDS_PER_TILE, GRASS, PLATFORM_LAWN, bareOf, cardPixels, cardsFor, grassMask, growsAt, mostTiles, mostTriangles, shareAt, tallnessAt, thicknessAt, thicknessOf, tileDistance, tilesOf } from "./grass";
import { GROUND_TOP, describe as describePicture, type BuildPart, type Picture, type PlotWord } from "./vocabulary";

/** a small village: a house of two blocks, a path of tiles, a slab of the square, a pool of water and a flower (one build at the middle), a plot with its rim and lawn, and a bush */
const PARTS: BuildPart[] = [
  { kind: "block", material: "planks", at: [4, 1, 4] },
  { kind: "block", material: "planks", at: [5, 1, 4] },
  { kind: "slab", material: "pathTile", at: [-6, 0, 2] },
  { kind: "slab", material: "pathTile", at: [-6, 0, 3] },
  { kind: "box", material: "squareTile", at: [0, 0.55, -8], size: [2, 0.1, 2] },
  { kind: "block", material: "water", at: [10, 1, -10] },
  { kind: "flower", at: [-10, 10] },
];
const PICTURE: Picture = [
  { word: "build", at: [0, 0], parts: PARTS, placed: PARTS.length, building: 0 },
  { word: "plot", at: [-10, -10], size: [5, 5], id: "p", state: "empty" },
  { word: "bush", at: [12, 12] },
];

describe("The blades of grass: where they grow (world/grass.ts)", () => {
  const items = describePicture(PICTURE).items;
  const mask = grassMask([PLATFORM_LAWN], bareOf(items, PICTURE.filter((w): w is PlotWord => w.word === "plot")));

  it("grow on the open lawn of the platform", () => {
    for (const [x, z] of [[0, 0], [-14, 14], [15, -3], [8, -14]]) expect(growsAt(mask, x, z), `${x},${z}`).toBe(true);
  });

  it("do not grow under a house, on a path, on the square, in the water, on a plot or under a bush, nor at the edge of any of them", () => {
    const keep = GRASS.margin - 0.05;
    const spots: [string, number, number][] = [
      ["house", 4.5, 4],
      ["house edge", 3.5 - keep, 4],
      ["path", -6, 2.5],
      ["path edge", -6 + 0.46 + keep, 2],
      ["square", 0.5, -8.5],
      ["water", 10, -10],
      ["plot", -10, -10],
      ["plot rim", -12.4, -10],
      ["bush", 12, 12],
    ];
    for (const [name, x, z] of spots) expect(growsAt(mask, x, z), name).toBe(false);
  });

  it("grow round a flower: a flower stands in the grass", () => {
    expect(growsAt(mask, -10, 10)).toBe(true);
  });

  it("do not grow off the lawns: beyond the platform there is no grass unless a guest lays a lawn there", () => {
    expect(growsAt(mask, 30, 0)).toBe(false);
    expect(growsAt(mask, 0, -40)).toBe(false);
    const more = grassMask([PLATFORM_LAWN, { x0: -10, x1: 10, z0: -60, z1: -18.5 }], [{ x0: -2, x1: 2, z0: -50, z1: -40 }]);
    expect(growsAt(more, 0, -30)).toBe(true);
    expect(growsAt(more, 0, -45)).toBe(false);
  });

  it("lay the picture point by point as the shader reads it: a point is grass when its middle is", () => {
    const one = grassMask([{ x0: 0, x1: 4, z0: 0, z1: 4 }], [{ x0: 1, x1: 2, z0: 1, z1: 2 }]);
    expect(one.width).toBe(4 * GRASS.maskPerBlock);
    expect(growsAt(one, 0.2, 0.2)).toBe(true);
    expect(growsAt(one, 1.2, 1.2)).toBe(false);
    expect(growsAt(one, 1.8, 1.8)).toBe(false);
    expect(growsAt(one, 2.2, 1.2)).toBe(true);
  });

  it("grow in patches: thick in places, sparse in others, and lower in some, the same every time (the owner, 23.12.2026)", () => {
    const open = grassMask([{ x0: -60, x1: 60, z0: -60, z1: 60 }], []);
    let thick = 0;
    let sparse = 0;
    let low = 0;
    let all = 0;
    for (let x = -50; x < 50; x += 0.5) {
      for (let z = -50; z < 50; z += 0.5) {
        const t = thicknessOf(open, x, z);
        expect(t).toBeGreaterThan(0);
        if (t > 0.85) thick++;
        if (t < 0.2) sparse++;
        if (tallnessAt(x, z) < 0.25) low++;
        all++;
      }
    }
    expect(thick / all, "thick").toBeGreaterThan(0.15);
    expect(sparse / all, "sparse").toBeGreaterThan(0.1);
    expect(low / all, "low").toBeGreaterThan(0.1);
    // fewer blades than a carpet: the mean thickness is well under the most
    expect(Array.from(open.data).reduce((a, b) => a + b, 0) / open.data.length / 255).toBeLessThan(0.65);
    expect(Array.from(grassMask([{ x0: -60, x1: 60, z0: -60, z1: 60 }], []).data)).toEqual(Array.from(open.data));
  });

  it("thin toward the edge of the lawn and toward what stands on it, and do not end in a line", () => {
    const lawn = { x0: -40, x1: 40, z0: -40, z1: 40 };
    const thick = grassMask([lawn], []);
    const plain = (x: number, z: number) => thicknessOf(thick, x, z) / thicknessAt(x, z);
    // the middles of the points of the picture, so the noise is read where the picture read it
    const half = 0.5 / GRASS.maskPerBlock;
    for (let z = -30 + half; z <= 30; z += 3) {
      // at the edge a little, at half the edge's width more, past it all
      expect(plain(lawn.x1 - half, z)).toBeLessThan(0.15);
      expect(plain(lawn.x1 - GRASS.edge / 2 - half, z)).toBeGreaterThan(plain(lawn.x1 - half, z));
      expect(plain(lawn.x1 - GRASS.edge - 1 - half, z)).toBeCloseTo(1, 1);
    }
    const path = grassMask([lawn], [{ x0: -1, x1: 1, z0: -40, z1: 40 }]);
    expect(thicknessOf(path, 0, 0)).toBe(0);
    // by a path the grass thins over a narrower band: about half at the first point, all a band beyond
    expect(thicknessOf(path, 1 + half, 0) / thicknessAt(1 + half, 0)).toBeLessThan(0.6);
    expect(thicknessOf(path, 1 + GRASS.byThings + 3 * half, 0) / thicknessAt(1 + GRASS.byThings + 3 * half, 0)).toBeCloseTo(1, 1);
  });

  it("make the picture of a big world quickly, so the start does not wait for it", () => {
    const big = Array.from({ length: 3000 }, (_, n) => ({ x0: (n % 60) * 2 - 60, x1: (n % 60) * 2 - 59, z0: Math.floor(n / 60) * 3 - 80, z1: Math.floor(n / 60) * 3 - 79 }));
    const started = Date.now();
    const made = grassMask([{ x0: -70, x1: 52, z0: -95, z1: 72 }], big);
    expect(made.width * made.height).toBeGreaterThan(70000);
    expect(Date.now() - started).toBeLessThan(150);
  });

  it("leave out the tiles with no grass in them", () => {
    const tiles = tilesOf(mask);
    expect(tiles.length).toBeGreaterThan(0);
    const empty = grassMask([PLATFORM_LAWN], [PLATFORM_LAWN]);
    expect(tilesOf(empty)).toEqual([]);
  });
});

describe("The blades of grass: how many (world/grass.ts)", () => {
  it("are all drawn near the camera, fewer farther, and none beyond the reach", () => {
    expect(shareAt(0)).toBe(1);
    expect(shareAt(GRASS.near)).toBe(1);
    let last = 1;
    for (let d = GRASS.near; d <= GRASS.reach + 1; d += 0.5) {
      expect(shareAt(d)).toBeLessThanOrEqual(last + 1e-9);
      last = shareAt(d);
    }
    expect(shareAt(GRASS.reach)).toBe(0);
    expect(shareAt(GRASS.reach - GRASS.fade)).toBeCloseTo(GRASS.far);
  });

  it("follow the quality: all at 1, about half at 0.5, none at 0", () => {
    expect(cardsFor(0, 1)).toBe(CARDS_PER_TILE);
    expect(cardsFor(0, 0.5)).toBe(Math.ceil(CARDS_PER_TILE / 2));
    expect(cardsFor(0, 0)).toBe(0);
    expect(cardsFor(GRASS.reach + 1, 1)).toBe(0);
  });

  it("count a tile's distance from its nearest point, with the height of the camera", () => {
    expect(tileDistance({ x: 0, z: 0 }, [5, GROUND_TOP, 5])).toBe(0);
    expect(tileDistance({ x: 0, z: 0 }, [5, GROUND_TOP + 30, 5])).toBe(30);
    expect(tileDistance({ x: 0, z: 0 }, [GRASS.tile + 3, GROUND_TOP, GRASS.tile + 4])).toBeCloseTo(5);
  });

  it(`keep within their own line of the budget (budgets.json, grass): at most ${budgets.grass.draws} calls and ${budgets.grass.triangles} triangles, a camera on the ground seeing every tile near it`, () => {
    // every tile near the camera goes in the one call (grassView.ts reads a table of at most `mostTiles` tiles)
    expect(mostTiles()).toBeGreaterThan(0);
    const field = createGrassField();
    field.setGround([{ x0: -60, x1: 60, z0: -60, z1: 60 }], []);
    const camera = new PerspectiveCamera(60, 1.6, 0.1, 500);
    for (const [x, y, z, lx, lz] of [[0, GROUND_TOP + 2, 0, 0, -10], [7, GROUND_TOP + 1.5, 13, 20, -5], [0, GROUND_TOP + 40, 0, 0, -1]]) {
      camera.position.set(x, y, z);
      camera.lookAt(lx, GROUND_TOP, lz);
      field.update(camera, 1);
      expect(field.stats().draws).toBeLessThanOrEqual(budgets.grass.draws);
      expect(field.stats().triangles).toBeLessThanOrEqual(budgets.grass.triangles);
    }
    field.dispose();
    expect(mostTriangles()).toBeLessThanOrEqual(budgets.grass.triangles);
    // and the budget is no wider than it must be
    expect(mostTriangles()).toBeGreaterThan(budgets.grass.triangles * 0.9);
  });
});

describe("The picture of the cards (world/grass.ts)", () => {
  const px = cardPixels([10, 20, 30], [40, 50, 60], [70, 80, 90], [100, 110, 120]);
  const width = CARD_W * CARD_KINDS;

  it("is see-through where no blade is, and has blades in every kind, from the foot up", () => {
    let clear = 0;
    for (let i = 3; i < px.length; i += 4) if (px[i] === 0) clear++;
    expect(clear / (width * CARD_H)).toBeGreaterThan(0.5);
    for (let k = 0; k < CARD_KINDS; k++) {
      let foot = 0;
      for (let x = k * CARD_W; x < (k + 1) * CARD_W; x++) if (px[((CARD_H - 1) * width + x) * 4 + 3] === 255) foot++;
      expect(foot, `kind ${k}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("is the same every time", () => {
    expect(Array.from(cardPixels([10, 20, 30], [40, 50, 60], [70, 80, 90], [100, 110, 120]))).toEqual(Array.from(px));
  });
});
