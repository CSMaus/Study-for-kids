import { describe, expect, it } from "vitest";
import { bushShape } from "@/world/bush";
import { touchesRects, type Rect } from "@/world/guest";
import { plantFootprints, plants, wildflowers } from "@/world/layout";
import { mountains } from "@/world/sky";
import { blocked } from "../castle/court";
import { CASTLE_AT } from "../place";
import { BANK, BRIDGES, FOOTPRINT, LANTERN, LAWN, PATH, PLATFORM_NORTH, REACH, RIVER, WORLD_SEED } from "./data";
import { bridgesOf, cut, inRiver, moatInWorld, riverGround, wetArea } from "./river";
import { gapBetween, pathCells, pathPoints } from "./route";
import { boxAt, onMeadow, sitePlan } from "./scatter";
import { createSite } from "./site";

/**
 * the river of the site: whole blocks of water from one edge of the lawn to the other, off the village's platform, the dragon's meadow and the castle; nothing of the site or of the
 * world stands in it or on its banks; the path crosses it square, by a bridge, and a second bridge crosses it in the wood; the lawn is laid round it.
 */

const plan = sitePlan();
/** the strip in front of the castle's bridge (court.ts, the last line of `blocked`): half its width, and where it begins, in the castle's blocks */
const APPROACH = { half: 2, from: 23 } as const;
const area = (r: Rect): number => (r.x1 - r.x0) * (r.z1 - r.z0);
const shared = (a: Rect, b: Rect): number => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0));
const grown = (r: Rect, by: number): Rect => ({ x0: r.x0 - by, x1: r.x1 + by, z0: r.z0 - by, z1: r.z1 + by });

describe("The river", () => {
  it("is whole blocks of water, two to four wide, in stretches that lie side by side and cover one another nowhere", () => {
    for (const r of RIVER) {
      for (const v of [r.x0, r.x1, r.z0, r.z1]) expect(Math.abs(v % 1)).toBe(0.5);
      const wide = Math.min(r.x1 - r.x0, r.z1 - r.z0);
      expect(wide).toBeGreaterThanOrEqual(2);
      expect(wide).toBeLessThanOrEqual(4);
    }
    for (let i = 0; i < RIVER.length; i++) for (let j = i + 1; j < RIVER.length; j++) expect(shared(RIVER[i], RIVER[j]), `${i} and ${j}`).toBe(0);
    // each stretch goes on into the next: they share a side at least two blocks long
    for (let i = 0; i + 1 < RIVER.length; i++) {
      const [a, b] = [RIVER[i], RIVER[i + 1]];
      const alongX = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
      const alongZ = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
      const touch = (a.x1 === b.x0 || a.x0 === b.x1) && alongZ >= 2 ? alongZ : (a.z1 === b.z0 || a.z0 === b.z1) && alongX >= 2 ? alongX : 0;
      expect(touch, `${i} and ${i + 1}`).toBeGreaterThanOrEqual(2);
    }
    // it bends: it is not one straight line
    expect(new Set(RIVER.map((r) => r.z0)).size).toBeGreaterThan(2);
  });

  it("runs from the west edge of the lawn to the east one, beyond the ground the world is told the site takes, so it has no end to walk round", () => {
    const lawn = LAWN[0];
    expect(Math.min(...RIVER.map((r) => r.x0))).toBe(lawn.x0);
    expect(Math.max(...RIVER.map((r) => r.x1))).toBe(lawn.x1);
    for (const r of RIVER) expect(r.z0 > lawn.z0 && r.z1 < lawn.z1 && r.x0 >= lawn.x0 && r.x1 <= lawn.x1).toBe(true);
    expect(lawn.x0).toBeLessThan(FOOTPRINT.x0);
    expect(lawn.x1).toBeGreaterThan(FOOTPRINT.x1);
  });

  it("keeps a bank of lawn between it and the village's platform, and keeps off the dragon's meadow, the mountains and the castle with its moat and annexes", () => {
    for (const r of RIVER) {
      expect(r.z1).toBeLessThanOrEqual(PLATFORM_NORTH - BANK);
      expect(onMeadow(r)).toBe(false);
      for (const s of mountains(WORLD_SEED)) expect(gapBetween(r, { x0: s.x - s.w / 2, x1: s.x + s.w / 2, z0: s.z - s.d / 2, z1: s.z + s.d / 2 })).toBeGreaterThan(BANK);
      for (const m of moatInWorld()) expect(gapBetween(r, m)).toBeGreaterThanOrEqual(BANK);
      // the castle's own ground (the prototype's `blocked`), looked at every half block of the water. the strip in front of the castle's bridge, which `blocked` keeps clear of grass for the
      // path, is no part of the castle: the river crosses it under the path's bridge
      for (let x = r.x0; x <= r.x1; x += 0.5) {
        for (let z = r.z0; z <= r.z1; z += 0.5) {
          const [cx, cz] = [x - CASTLE_AT.x, z - CASTLE_AT.z];
          if (Math.abs(cx) < APPROACH.half && cz > APPROACH.from) continue;
          expect(blocked(cx, cz, 0), `${x},${z}`).toBe(false);
        }
      }
    }
  });

  it("has nothing of the site in it or on its banks: no tree, bush, flower, bench, lantern or blade of grass, for many seeds", () => {
    for (const p of [plan, ...Array.from({ length: 40 }, (_, i) => sitePlan(i + 200))]) {
      const things: { name: string; box: Rect }[] = [
        ...p.trees.map((t) => ({ name: "tree", box: boxAt(t.at, REACH.tree) })),
        ...p.bushes.map((b) => ({ name: "bush", box: boxAt(b.at, REACH.bush) })),
        ...p.blooms.map((b) => ({ name: "bloom", box: boxAt(b.at, REACH.bloom) })),
        ...p.benches.map((b) => ({ name: "bench", box: b.box })),
        ...p.lanterns.map((l) => ({ name: "lantern", box: boxAt(l.at, LANTERN.post[0] / 2) })),
      ];
      for (const t of things) for (const r of RIVER) expect(gapBetween(t.box, r), `${t.name} at ${t.box.x0},${t.box.z0}`).toBeGreaterThanOrEqual(BANK - 1e-9);
      // the lumps of a bush, which are wider than its middle, are over no water
      for (const b of p.bushes) for (const l of bushShape(b.at, b.tall).leaves) expect(wetArea({ x0: b.at[0] + l.at[0] - l.size[0] / 2, x1: b.at[0] + l.at[0] + l.size[0] / 2, z0: b.at[1] + l.at[2] - l.size[2] / 2, z1: b.at[1] + l.at[2] + l.size[2] / 2 })).toBe(0);
      for (const b of p.blades) expect(inRiver(b.at[0], b.at[2])).toBe(false);
      // the tiles of the path lie on the ground: none is over the water
      for (const [x, z] of p.cells) expect(inRiver(x, z), `tile ${x},${z}`).toBe(false);
    }
  });

  it("has nothing of the world in it or on its banks: the ground the site gives the world covers the river with its banks from end to end", () => {
    const site = createSite(plan);
    const given = site.footprints;
    expect(given[0]).toEqual(FOOTPRINT);
    expect(given.slice(1)).toEqual(riverGround());
    for (const r of RIVER) {
      const banked = grown(r, BANK);
      const covered = given.reduce((sum, g) => sum + shared(banked, g), 0);
      expect(covered).toBeCloseTo(area(banked), 6);
    }
    // every tree, bush and wild flower of the world that would touch the water or a bank touches the ground the site gives: the world does not draw it
    const own = plants(WORLD_SEED);
    const wet = RIVER.map((r) => grown(r, BANK));
    for (const p of [...own.trees, ...own.bushes]) {
      const boxes = plantFootprints(p);
      if (boxes.some((b) => touchesRects(wet, b))) expect(boxes.some((b) => touchesRects(given, b)), `plant at ${p.at}`).toBe(true);
    }
    // (the wild flowers of the world grow on the village's platform only, which the river keeps off)
    for (const w of wildflowers(WORLD_SEED, own)) expect(inRiver(w.at[0], w.at[1])).toBe(false);
    site.dispose();
  });
});

describe("The bridges", () => {
  const bridges = bridgesOf();

  it("are three: one carries the path of tiles and is as wide as it, one is a footbridge in the wood, one leads to the training camp", () => {
    expect(bridges.map((b) => b.name)).toEqual(["path", "wood", "camp"]);
    expect(bridges[0].deck.x1 - bridges[0].deck.x0).toBe(PATH.width);
    expect(bridges[1].deck.x1 - bridges[1].deck.x0).toBeGreaterThanOrEqual(2);
    expect(plan.bridges).toEqual(bridges);
  });

  it("lie square across the water, from bank to bank: under each deck the river runs from side to side, and the deck ends a block onto the lawn of each bank", () => {
    for (const b of bridges) {
      const d = b.deck;
      const over = { x0: d.x0, x1: d.x1, z0: d.z0 + BANK, z1: d.z1 - BANK };
      // all of the deck between its two ends is over water, and its two ends are over none
      expect(wetArea(over), b.name).toBeCloseTo(area(over), 6);
      expect(wetArea({ ...d, z1: d.z0 + BANK }), b.name).toBe(0);
      expect(wetArea({ ...d, z0: d.z1 - BANK }), b.name).toBe(0);
      // the water goes on at both sides of the deck: the bridge crosses the river and does not end it
      expect(inRiver(d.x0 - 0.5, (d.z0 + d.z1) / 2) && inRiver(d.x1 + 0.5, (d.z0 + d.z1) / 2), b.name).toBe(true);
    }
  });

  it("have a deck no higher than a step, of boards, and low rails over the water only: posts and two rails at each side, the ends on the banks open", () => {
    for (const b of bridges) {
      expect(b.top).toBeGreaterThan(0);
      expect(b.top).toBeLessThanOrEqual(0.5);
      const boards = b.pieces.filter((p) => p.name.startsWith("board."));
      expect(boards.length).toBe(b.deck.z1 - b.deck.z0);
      for (const p of boards) expect(p.at[1] + p.size[1]).toBeCloseTo(b.top);
      expect(b.pieces.filter((p) => p.name.startsWith("post.")).length).toBe(6);
      expect(b.pieces.filter((p) => p.name.startsWith("rail.")).length).toBe(4);
      expect(b.rails.length).toBe(2);
      for (const r of b.rails) {
        expect(r.top).toBeLessThanOrEqual(1.25);
        expect(r.box.z0).toBeGreaterThanOrEqual(b.deck.z0 + BANK);
        expect(r.box.z1).toBeLessThanOrEqual(b.deck.z1 - BANK);
        expect(r.box.x0 >= b.deck.x0 && r.box.x1 <= b.deck.x1).toBe(true);
      }
      // between the rails there is room for the child: more than a block
      expect(b.rails[1].box.x0 - b.rails[0].box.x1).toBeGreaterThan(1);
    }
  });

  it("carry the path: where the curve of the path is over the water it is on the deck of its bridge, and every tile's place there is the deck's", () => {
    const deck = bridges[0].deck;
    const wet = pathPoints().filter(([x, z]) => inRiver(x, z));
    expect(wet.length).toBeGreaterThan(10);
    for (const [x, z] of wet) expect(x > deck.x0 + 1 && x < deck.x1 - 1 && z > deck.z0 && z < deck.z1, `${x},${z}`).toBe(true);
    for (const [x, z] of pathCells()) if (inRiver(x, z)) expect(x > deck.x0 && x < deck.x1, `tile ${x},${z}`).toBe(true);
    // the tiles go on at both ends of the deck
    expect(plan.cells.some(([x, z]) => x > deck.x0 && x < deck.x1 && z === Math.round(deck.z1 + 0.5))).toBe(true);
    expect(plan.cells.some(([x, z]) => x > deck.x0 && x < deck.x1 && z === Math.round(deck.z0 - 0.5))).toBe(true);
    expect(BRIDGES[0].name).toBe("path");
  });
});

describe("The lawn round the water", () => {
  it("is cut into pieces that lie side by side and cover the whole lawn but the water", () => {
    for (const holes of [RIVER, [...RIVER, ...moatInWorld()]]) {
      const pieces = cut(LAWN[0], holes);
      for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) expect(shared(pieces[i], pieces[j])).toBe(0);
      for (const p of pieces) for (const h of holes) expect(shared(p, h)).toBe(0);
      const laid = pieces.reduce((sum, p) => sum + area(p), 0);
      const water = holes.reduce((sum, h) => sum + area(h), 0);
      expect(laid).toBeCloseTo(area(LAWN[0]) - water, 6);
      expect(pieces.length).toBeLessThan(60);
    }
    // a lawn the water does not touch is one piece
    expect(cut(LAWN[1], RIVER)).toEqual([LAWN[1]]);
  });
});
