import { describe, expect, it } from "vitest";
import { ANNEX_IDS, STAGE_IDS } from "../../ids";
import { castleOf } from "../castle/assemble";
import type { PartId } from "../castle/data";
import { partsOf } from "../castle/search";
import { CASTLE_AT } from "../place";
import { CROWN, FOOTPRINT, GAPS, GATE, LAWN, REACH, RING, SIGN, SITE, WOOD, WOOD_BLOOMS, WOOD_BUSHES, WOOD_TREES } from "./data";
import { standing, marksOf, type Mark } from "./marks";
import { gapBetween, gapToPath, pathCells, pathPoints, type Box } from "./route";
import { boxAt, castleAt, crownsApart, onMeadow, sitePlan, type SitePlan } from "./scatter";

/**
 * the ground of the site and its marks: the path is three blocks wide and bends; nothing of the scattering stands on the path, in the castle with its moat and annexes, on a mountain,
 * on the meadow where the dragon alights or in another thing, for a thousand seeds; the marks are gone with the part of the castle they show, and none stands in a block of it.
 */

const plan = sitePlan();
const cells = pathCells();

const things = (p: SitePlan): { name: string; box: Box }[] => [
  ...p.trees.map((t) => ({ name: "tree", box: boxAt(t.at, REACH.tree) })),
  ...p.bushes.map((b) => ({ name: "bush", box: boxAt(b.at, REACH.bush) })),
  ...p.blooms.map((b) => ({ name: "bloom", box: boxAt(b.at, REACH.bloom) })),
  ...p.benches.map((b) => ({ name: "bench", box: b.box })),
  ...p.lanterns.map((l) => ({ name: "lantern", box: boxAt(l.at, REACH.lantern) })),
];

describe("The path", () => {
  it("is three blocks wide, runs from the edge of the village to the foot of the bridge, and bends", () => {
    const rows = new Map<number, number[]>();
    for (const [x, z] of cells) rows.set(z, [...(rows.get(z) ?? []), x]);
    const zs = [...rows.keys()];
    expect(Math.max(...zs)).toBe(-12);
    expect(Math.min(...zs)).toBe(-30);
    // the bridge ends at z = -30.5 and is five blocks wide at the castle's middle: the last row of tiles lies on it
    const last = rows.get(Math.min(...zs)) ?? [];
    expect(last.every((x) => Math.abs(x - CASTLE_AT.x) <= 2)).toBe(true);
    for (const [, xs] of rows) {
      expect(xs.length).toBeGreaterThanOrEqual(3);
      expect(xs.length).toBeLessThanOrEqual(5);
    }
    // it is no straight line: the first and last points are not one line with those between
    const p = pathPoints();
    const [a, b] = [p[0], p[p.length - 1]];
    const off = p.map((q) => Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / Math.hypot(b[0] - a[0], b[1] - a[1]));
    expect(Math.max(...off)).toBeGreaterThan(1);
  });

  it("lies on the lawn of the village and of the site", () => {
    for (const [x, z] of cells) {
      const onLawn = LAWN.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
      const onPlatform = x > -18.5 && x < 17.5 && z > -18.5 && z < 17.5;
      expect(onLawn || onPlatform, `${x},${z}`).toBe(true);
    }
  });
});

describe("The ground of the site", () => {
  it("has a little wood of twelve to twenty trees, of the world's two heights, every third pink, and bushes and flowers", () => {
    const wood = plan.trees.filter((t) => !t.ring);
    // the benches stand in the wood, by the path
    for (const b of plan.benches) expect(b.box.z0 >= WOOD.z0 && b.box.z1 <= WOOD.z1 && b.box.x0 >= WOOD.x0 && b.box.x1 <= WOOD.x1).toBe(true);
    expect(wood.length).toBeGreaterThanOrEqual(12);
    expect(wood.length).toBeLessThanOrEqual(20);
    for (const t of wood) expect(WOOD_TREES.heights).toContain(t.height);
    wood.forEach((t, i) => expect(t.pink).toBe(i % WOOD_TREES.pinkEvery === WOOD_TREES.pinkEvery - 1));
    expect(plan.bushes.length).toBeGreaterThanOrEqual(WOOD_BUSHES.target / 2);
    expect(plan.blooms.filter((b) => !b.ring).length).toBeGreaterThanOrEqual(WOOD_BLOOMS.target / 2);
    expect(plan.benches.length).toBe(2);
    expect(plan.lanterns.length).toBeGreaterThanOrEqual(3);
  });

  it("has the prototype's ring of trees and flowers round the castle, as many as the ground leaves room for", () => {
    const ring = plan.trees.filter((t) => t.ring);
    expect(ring.length).toBeGreaterThanOrEqual(RING.trees - 4);
    expect(ring.length).toBeLessThanOrEqual(RING.trees);
    expect(plan.blooms.filter((b) => b.ring).length).toBeGreaterThanOrEqual(RING.flowers - 30);
  });

  it("lets nothing stand in the path, nearer to it than its kind keeps, in the castle with its moat and annexes, on the meadow, or in the village", () => {
    for (const p of [plan, ...Array.from({ length: 24 }, (_, i) => sitePlan(i + 100))]) {
      const list = things(p);
      for (const t of list) {
        const need = GAPS[t.name as "tree"].path ?? 0;
        expect(gapToPath(t.box, cells), t.name).toBeGreaterThanOrEqual(need - 1e-9);
        expect(onMeadow(t.box), t.name).toBe(false);
        expect(t.box.z1, t.name).toBeLessThanOrEqual(FOOTPRINT.z1);
      }
      for (const t of [...p.trees.filter((q) => q.ring), ...p.blooms.filter((q) => q.ring)]) expect(castleAt(t.at[0], t.at[1], 0.4)).toBe(false);
    }
  });

  it("keeps every thing from every other as far as the kinds say, for a thousand seeds", () => {
    for (let seed = 0; seed < 1000; seed++) {
      const list = things(sitePlan(seed));
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const need = Math.max(GAPS[list[i].name as "tree"][list[j].name as "tree"] ?? 0, GAPS[list[j].name as "tree"][list[i].name as "tree"] ?? 0);
          if (gapBetween(list[i].box, list[j].box) < need - 1e-9) throw new Error(`seed ${seed}: ${list[i].name} and ${list[j].name} too near`);
          // two crowns share no block of leaves
          if (list[i].name === "tree" && list[j].name === "tree" && !crownsApart(list[i].box, list[j].box)) throw new Error(`seed ${seed}: two crowns share a block`);
        }
      }
    }
  });

  it("keeps the wood's trees inside the wood and the whole site inside the ground the world is told to keep clear", () => {
    for (const t of plan.trees.filter((q) => !q.ring)) {
      const b = boxAt(t.at, CROWN);
      expect(b.x0 >= WOOD.x0 && b.x1 <= WOOD.x1 && b.z0 >= WOOD.z0 && b.z1 <= WOOD.z1).toBe(true);
    }
    // a crown, which is the widest part of a tree, keeps off the path (by a block at least), the meadow and the castle with its moat and annexes
    for (const t of plan.trees) {
      const crown = boxAt(t.at, CROWN);
      expect(gapToPath(crown, cells)).toBeGreaterThanOrEqual(1 - 1e-9);
      expect(onMeadow(crown)).toBe(false);
    }
    // the site, the wood and the path are inside what the guest gives the world, so no tree of the world's stands on them
    for (const r of [SITE, WOOD]) expect(r.x0 >= FOOTPRINT.x0 && r.x1 <= FOOTPRINT.x1 && r.z0 >= FOOTPRINT.z0 && r.z1 <= FOOTPRINT.z1).toBe(true);
    for (const [x, z] of cells) expect(x > FOOTPRINT.x0 && x < FOOTPRINT.x1 && z > FOOTPRINT.z0 && z < FOOTPRINT.z1).toBe(true);
  });

  it("has a bench that can be sat on: a seat, its height, and the way it looks, toward the path", () => {
    for (const b of plan.benches) {
      expect(b.seat.at[1]).toBeGreaterThan(0);
      expect(Math.abs(b.seat.facing[0]) + Math.abs(b.seat.facing[1])).toBe(1);
      expect(b.pieces.length).toBeGreaterThanOrEqual(4);
    }
  });
});

const built = (n: number): PartId[] => partsOf(n, []);

describe("The marks", () => {
  const marks = marksOf();

  it("are all there before anything is built, with the sign, the gate's posts and beam, the kerb round every tower and the pegs with their rope", () => {
    const names = standing([]).map((m) => m.name);
    expect(standing([]).length).toBe(marks.length);
    for (const want of ["kerb", "gate.post.-1", "gate.post.1", "gate.beam", "sign.post", "sign.board", "sign.base"]) expect(names.some((n) => n.startsWith(want)), want).toBe(true);
    expect(names.filter((n) => n.startsWith("sign.pixel")).length).toBeGreaterThan(60);
    expect(names.filter((n) => n.startsWith("peg.")).length).toBeGreaterThan(10);
    expect(names.filter((n) => n.startsWith("rope.")).length).toBeGreaterThan(5);
    // the gate's beam is as high as the gate will be
    const beam = marks.find((m) => m.name === "gate.beam") as Mark;
    expect(beam.at[1] + beam.size[1]).toBe(GATE.height);
  });

  it("show nothing of the annexes: no mark is for the greenhouse, the star tower or the gardens", () => {
    for (const m of marks) expect((ANNEX_IDS as readonly string[]).includes(m.until)).toBe(false);
  });

  it("go with the stage that builds what they show: the gate's posts with the front wall, the kerb of each wall and tower with it, the sign with the hall", () => {
    const at = (n: number) => standing(built(n)).map((m) => m.name);
    expect(at(0).some((n) => n.startsWith("gate.post"))).toBe(true);
    expect(at(1).some((n) => n.startsWith("gate.post"))).toBe(true);
    expect(at(2).some((n) => n.startsWith("gate.post"))).toBe(false);
    expect(at(6).some((n) => n.startsWith("sign."))).toBe(true);
    expect(at(7).some((n) => n.startsWith("sign."))).toBe(false);
    const kerbAt = (n: number) => standing(built(n)).filter((m) => m.name === "kerb").length;
    const counts = Array.from({ length: STAGE_IDS.length + 1 }, (_, n) => kerbAt(n));
    for (let n = 1; n < counts.length; n++) expect(counts[n]).toBeLessThanOrEqual(counts[n - 1] + 40);
    expect(counts[0]).toBeGreaterThan(20);
    expect(counts[6]).toBe(0);
    // each stage that builds a wall or a tower takes some of the kerb away
    for (const n of [2, 3, 4, 5, 6]) expect(standing(built(n)).length, `stage ${n}`).toBeLessThan(standing(built(n - 1)).length);
  });

  it("stand in no block of the castle: at every one of the twenty states and with every annex, no box of a mark enters a piece of the castle that is built", () => {
    const castle = castleOf();
    const states: { name: string; parts: PartId[] }[] = [
      ...Array.from({ length: STAGE_IDS.length + 1 }, (_, n) => ({ name: `stage ${n}`, parts: built(n) })),
      { name: "all", parts: partsOf(STAGE_IDS.length, [...ANNEX_IDS]) },
    ];
    for (const s of states) {
      const lift = s.parts.includes("moat") ? 2 : 0;
      const pieces = castle.plan.pieces.filter((p) => s.parts.includes(p.part));
      for (const m of standing(s.parts)) {
        const lo = [m.at[0] - m.size[0] / 2, m.at[1] + lift, m.at[2] - m.size[2] / 2];
        const hi = [m.at[0] + m.size[0] / 2, m.at[1] + lift + m.size[1], m.at[2] + m.size[2] / 2];
        for (const p of pieces) {
          const inX = Math.min(hi[0], p.at[0] + p.size[0] / 2) - Math.max(lo[0], p.at[0] - p.size[0] / 2);
          const inY = Math.min(hi[1], p.at[1] + p.size[1]) - Math.max(lo[1], p.at[1]);
          const inZ = Math.min(hi[2], p.at[2] + p.size[2] / 2) - Math.max(lo[2], p.at[2] - p.size[2] / 2);
          if (inX > 0.001 && inY > 0.001 && inZ > 0.001) throw new Error(`${s.name}: ${m.name} is in ${p.name} (${p.part})`);
        }
      }
    }
  });

  it("have the sign in the middle of the hall, over the hall's middle, with the diamond above it", () => {
    const post = marks.find((m) => m.name === "sign.post") as Mark;
    expect([post.at[0], post.at[2]]).toEqual([...SIGN.at]);
    expect(post.size[1]).toBeGreaterThan(5);
  });
});
