import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { cellsOf, isFree, floorAt } from "../../kit/reach";
import { heightsOf } from "../../walk/place";
import { RADIUS } from "../../walk/tuning";

/** the highest a jump from the ground brings the feet to a top: the lift of the jump and the step the walker takes up */
const JUMP_REACH = 1.2 + 0.5;
import type { Solid } from "../../types";
import { BANK, GAPS, REACH, RIVER, STUMP, STUMP_MOUTH, STUMP_STAGE, STUMP_VIEW, WOOD_SOWN } from "./data";
import { gapBetween } from "./route";
import { boxAt, sitePlan } from "./scatter";
import { luma, paint } from "@/world/materials";
import { stumpOf } from "./stump";
import { BARK_SIDE, barkPixels } from "./stumpBark";
import { createStumpView, type StumpHero, type StumpView } from "./stumpView";

/**
 * the old stump by the river (.local/labyrinth/v2/pieces/01-stump.md): where it stands, the glade the wood keeps round it and the open strip from its slit to the path, and how the walk
 * meets it: its trunk is not gone into, the low steps of its roots are stood on, its top is over a jump.
 */

const stump = stumpOf();
const plan = sitePlan();

describe("The stump by the river", () => {
  it("stands with its middle at (-18; -18.5), three blocks by three, its slit to the east, a block and a half from the water", () => {
    expect(stump.trunk).toEqual({ x0: -19.5, x1: -16.5, z0: -20, z1: -17 });
    expect(stump.slit).toEqual({ at: [-16.5, -18.5], facing: [1, 0] });
    expect(Math.min(...RIVER.map((r) => gapBetween(stump.trunk, r)))).toBeGreaterThanOrEqual(BANK);
    expect(STUMP.height).toBeGreaterThan(2);
  });

  it("has a glade round it: no trunk of a tree within two blocks of the trunk, no bush within one, no trunk and no bush in the strip from the slit to the path, no lantern straight before the slit", () => {
    for (const t of plan.trees) expect(gapBetween(boxAt(t.at, REACH.tree), stump.trunk)).toBeGreaterThanOrEqual(GAPS.stump.tree ?? 0);
    for (const b of plan.bushes) expect(gapBetween(boxAt(b.at, REACH.bush), stump.trunk)).toBeGreaterThanOrEqual(GAPS.stump.bush ?? 0);
    const inView = [...plan.trees.map((t) => boxAt(t.at, REACH.tree)), ...plan.bushes.map((b) => boxAt(b.at, REACH.bush))];
    for (const box of inView) expect(gapBetween(box, STUMP_VIEW)).toBeGreaterThan(0);
    for (const l of plan.lanterns) expect(gapBetween(boxAt(l.at, REACH.lantern), STUMP_MOUTH)).toBeGreaterThan(0);
    // no flower grows in a root, a mushroom, a molehill or on the trodden way
    for (const b of plan.blooms) for (const n of stump.nook) expect(gapBetween(boxAt(b.at, REACH.bloom), n)).toBeGreaterThan(0);
  });

  it("costs the village nothing: the wood has its twelve trees (the nine that stood stand where they stood, the rest in its western strip), the path its two benches and four lanterns", () => {
    const wood = plan.trees.filter((t) => !t.ring);
    expect(wood.slice(0, 9).map((t) => t.at.join(";"))).toEqual(["-24;-15", "-22;-19", "-30;-16", "-27;-14", "-14;-14", "-21;-14", "-17;-14", "-27;-18", "-30;-20"]);
    expect(wood.length).toBeGreaterThanOrEqual(12);
    for (const t of wood.slice(9)) expect(t.at[0]).toBeLessThanOrEqual(WOOD_SOWN.x0);
    expect(plan.benches.length).toBe(2);
    expect(plan.lanterns.length).toBe(4);
    // no lantern stands where the camera is when the hero looks into the slit, and none within four blocks of the stump's middle
    for (const l of plan.lanterns) {
      expect(gapBetween(boxAt(l.at, REACH.lantern), STUMP_STAGE)).toBeGreaterThan(0);
      expect(Math.hypot(l.at[0] - STUMP.at[0], l.at[1] - STUMP.at[1])).toBeGreaterThanOrEqual(4);
    }
  });

  it("is made of what the passport names: four roots of four steps, five rootlets across the slit, five rings on the cut, three mushrooms with three spots each, two molehills, a board", () => {
    const named = (start: string): number => stump.parts.filter((p) => p.name.startsWith(start)).length;
    expect(stump.bodies.filter((b) => b.name.startsWith("root.")).length).toBe(16);
    expect(new Set(stump.parts.filter((p) => /^rootlet\.\d/.test(p.name)).map((p) => p.name.split(".")[1])).size).toBe(5);
    expect(stump.parts.filter((p) => p.name.startsWith("cut.ring.") && p.tone === "ring").length).toBe(5);
    expect(stump.caps.length / 4).toBe(3);
    expect(stump.mushrooms.length).toBe(3);
    expect(stump.spots.filter((p) => p.name.startsWith("mushroom.")).length).toBe(9);
    expect(named("molehill.") / 4).toBe(2);
    // the board and its carved can are drawn unshaded, with the spots: each dark pixel of the can has its light edge under it
    const carved = stump.spots.filter((p) => p.name.startsWith("board.can.")).length;
    expect(carved).toBeGreaterThan(20);
    expect(stump.spots.filter((p) => p.name.startsWith("board.edge.")).length).toBe(carved);
    // the rootlets in the slit, the crack of the cut and the cracks of the bark all shine; the cracks are five thin cuts, a pixel of the bark's painting wide
    for (const start of ["slit.rootlet", "cut.crack", "crack.east", "crack.south", "crack.north", "crack.west"]) expect(stump.lights.some((l) => l.name.startsWith(start))).toBe(true);
    const cracks = stump.lights.filter((l) => l.name.startsWith("crack."));
    expect(new Set(cracks.map((l) => l.name.replace(/\.(low|high)$/, ""))).size).toBe(5);
    for (const l of cracks) expect(Math.min(l.size[0], l.size[2])).toBeLessThanOrEqual(0.071);
    // no bench stands in the strip before the slit either: it moved along the path
    for (const b of plan.benches) expect(gapBetween(b.box, STUMP_MOUTH)).toBeGreaterThan(0);
    // the trunk and the roots are whole blocks of painted bark, not laths: seven boxes of the trunk, sixteen steps of roots, and no part of the stump is a strip of bark
    expect(stump.blocks.filter((b) => b.name.startsWith("trunk.")).length).toBe(7);
    expect(stump.blocks.filter((b) => b.name.startsWith("root.")).length).toBe(16);
    expect(stump.parts.some((p) => p.name.startsWith("bark."))).toBe(false);
    // the painting of the bark: a sheet of four blocks by four, sixteen pixels a block, the same every time, lighter than the log of the wood's trees (the stump stands out of the wood)
    const sheet = barkPixels();
    expect(sheet.length).toBe(BARK_SIDE * BARK_SIDE * 4);
    expect(BARK_SIDE).toBe(64);
    expect([...barkPixels()]).toEqual([...sheet]);
    const mean = (px: ArrayLike<number>): number => {
      let sum = 0;
      for (let i = 0; i < px.length; i += 4) sum += luma(px[i], px[i + 1], px[i + 2]);
      return sum / (px.length / 4);
    };
    expect(mean(sheet)).toBeGreaterThan(mean(paint("log.side")));
    // the edges of the slit are lit from within: a rim on the bark round the opening, and the inner faces of its jambs
    expect(stump.lights.filter((l) => l.name.startsWith("slit.rim.")).length).toBeGreaterThanOrEqual(7);
    expect(stump.lights.some((l) => l.name.startsWith("slit.cheek."))).toBe(true);
  });

  describe("what it does", () => {
    const make = (): StumpView => createStumpView(new THREE.MeshLambertMaterial(), new THREE.Texture(), stump);
    const [sx, sz] = stump.slit.at;
    /** the frames of so many seconds, a tenth each; what was heard in them, each with the second it was heard at */
    const run = (view: StumpView, seconds: number, hero: StumpHero | null, still = false): { what: string; n?: number; at: number }[] => {
      const out: { what: string; n?: number; at: number }[] = [];
      for (let f = 0; f < Math.round(seconds * 20); f++) {
        view.advance({ dt: 0.05, still, night: 0 }, hero);
        for (const e of view.heard()) out.push({ what: e.what, ...(e.n === undefined ? {} : { n: e.n }), at: Math.round(f * 5) / 100 });
      }
      return out;
    };

    it("breathes: its light goes between 0.55 and 1 in four seconds, in three when the hero is within six blocks, and each breath is heard within hearing", () => {
      const view = make();
      const levels: number[] = [];
      for (let f = 0; f < 80; f++) {
        view.advance({ dt: 0.05, still: false, night: 0 }, null);
        levels.push(view.state().level);
      }
      expect(Math.min(...levels)).toBeCloseTo(STUMP.breath.low, 1);
      expect(Math.max(...levels)).toBeCloseTo(1, 1);
      expect(levels[79]).toBeCloseTo(STUMP.breath.low, 2);
      // nobody near: nothing is heard; a hero five blocks away on the far side hears a breath every three seconds
      expect(view.heard()).toEqual([]);
      const heard = run(make(), 6.5, { x: STUMP.at[0] - 5, z: STUMP.at[1], y: 0 }).filter((e) => e.what === "breath");
      expect(heard.length).toBe(2);
      expect(heard[1].at - heard[0].at).toBeCloseTo(STUMP.breath.fast, 1);
    });

    it("opens its slit when the hero is three blocks before it: five rootlets part one after another, the light sparkles and grows; and closes it when the hero is eight blocks away", () => {
      const view = make();
      // from behind the stump nothing opens
      expect(run(view, 1, { x: STUMP.at[0] - 2.5, z: sz, y: 0 }).some((e) => e.what === "open")).toBe(false);
      const near = { x: sx + 2.5, z: sz, y: 0 };
      const heard = run(view, 1.3, near).filter((e) => e.what !== "breath" && e.what !== "note");
      expect(heard.map((e) => e.what)).toEqual(["open", "creak", "creak", "creak", "creak", "creak", "sparkle", "draw"]);
      const creaks = heard.filter((e) => e.what === "creak");
      expect(creaks.map((e) => e.n)).toEqual([0, 1, 2, 3, 4]);
      // one each 0.14 s (the frames here are a twentieth of a second)
      creaks.forEach((e, n) => expect(Math.abs(e.at - n * STUMP.slit.each)).toBeLessThanOrEqual(0.06));
      expect(view.state().open).toBe(1);
      // the key looks into it only from its mouth
      expect(view.mouth()).toBe(false);
      expect(view.peek()).toBe(false);
      run(view, 0.1, { x: sx + 0.8, z: sz, y: 0 });
      expect(view.mouth()).toBe(true);
      expect(view.peek()).toBe(true);
      expect(view.state().sparks).toBe(STUMP.peek.count);
      expect(view.heard().map((e) => e.what)).toContain("peek");
      run(view, STUMP.peek.sparks + 0.1, { x: sx + 0.8, z: sz, y: 0 });
      expect(view.state().sparks).toBe(0);
      // six blocks away it stays open; nine blocks away it closes in a second and a half
      expect(run(view, 1, { x: sx + 5, z: sz, y: 0 }).some((e) => e.what === "close")).toBe(false);
      const closing = run(view, 1.4, { x: sx + 8, z: sz, y: 0 });
      expect(closing.filter((e) => e.what === "close").length).toBe(1);
      expect(view.state().open).toBeGreaterThan(0);
      run(view, 0.2, { x: sx + 8, z: sz, y: 0 });
      expect(view.state().open).toBe(0);
    });

    it("turns its mushrooms to the hero one after another, springs one that is stepped on, and drops crumbs of bark when the hero pushes the trunk", () => {
      const view = make();
      const notes = run(view, 1.4, { x: sx + 4, z: sz + 2, y: 0 }).filter((e) => e.what === "note");
      expect(notes.map((e) => e.n)).toEqual([0, 1, 2]);
      notes.forEach((e, n) => expect(Math.abs(e.at - n * STUMP.mushrooms.turn)).toBeLessThanOrEqual(0.06));
      expect(view.state().yaw.every((y) => y !== 0)).toBe(true);
      const [mx, mz] = stump.mushrooms[2].at;
      const stepped = run(view, 0.15, { x: mx, z: mz, y: 0 });
      expect(stepped.map((e) => e.what)).toEqual(expect.arrayContaining(["note", "squash"]));
      expect(view.state().press[2]).toBeGreaterThan(0.1);
      run(view, 0.3, { x: mx, z: mz, y: 0 });
      expect(view.state().press[2]).toBe(0);
      // over it in a jump it is not pressed
      const other = make();
      expect(run(other, 0.2, { x: mx, z: mz, y: 1.2 }).some((e) => e.what === "squash")).toBe(false);
      // the push: a knock at once, the crumbs heard a tenth of a second after, and not again while the hero leans on the trunk
      const pushed = run(view, 0.6, { x: stump.trunk.x0 - 0.32, z: STUMP.at[1], y: 0 }).filter((e) => e.what === "knock" || e.what === "dust");
      expect(pushed).toEqual([{ what: "knock", at: 0 }, { what: "dust", at: 0.1 }]);
      // the crumbs fly their arc, lie a second where they fell, and are gone
      expect(view.state().crumbs).toBe(STUMP.knock.crumbs);
      run(view, 2.4, { x: stump.trunk.x0 - 0.32, z: STUMP.at[1], y: 0 });
      expect(view.state().crumbs).toBe(0);
      const again = make();
      again.advance({ dt: 0.05, still: false, night: 0 }, { x: stump.trunk.x0 - 0.32, z: STUMP.at[1], y: 0 });
      expect(again.state().crumbs).toBe(STUMP.knock.crumbs);
    });

    it("with less motion holds an even light, opens and closes at once, keeps its mushrooms still, and is still heard", () => {
      const view = make();
      const heard = run(view, 0.1, { x: sx + 2, z: sz, y: 0 }, true).map((e) => e.what);
      expect(view.state()).toMatchObject({ level: STUMP.breath.even, open: 1, yaw: [0, 0, 0], crumbs: 0 });
      expect(heard).toEqual(expect.arrayContaining(["open", "creak", "sparkle", "draw"]));
      const [mx, mz] = stump.mushrooms[0].at;
      expect(run(view, 0.1, { x: mx, z: mz, y: 0 }, true).map((e) => e.what)).toContain("squash");
      expect(view.state().press).toEqual([0, 0, 0]);
      run(view, 0.05, { x: sx + 9, z: sz, y: 0 }, true);
      expect(view.state().open).toBe(0);
    });
  });

  it("stops the walker at its trunk and in its slit, lets it stand on the low steps of a root, and has no perch for a jump as high as its top", () => {
    const solids: Solid[] = stump.bodies.map((b) => ({ body: b.step ? { shape: "box", min: b.min, max: b.max, step: true } : { shape: "box", min: b.min, max: b.max }, layer: "always", part: b.name }));
    const middle: readonly [number, number] = STUMP.at;
    const cells = cellsOf([6, 6], solids, RADIUS, () => true, middle);
    expect(isFree(cells, STUMP.at[0], STUMP.at[1])).toBe(false);
    // in the slit, and at its mouth
    expect(isFree(cells, -17, -18.5)).toBe(false);
    expect(isFree(cells, -16.6, -18.5)).toBe(false);
    // before the slit the ground is free
    expect(isFree(cells, -15.6, -18.5)).toBe(true);
    // the steps of the north-east root: a quarter, a half and three quarters of a block, each free to stand on
    for (const [x, high] of [[-15.2, 0.25], [-15.55, 0.5], [-15.94, 0.75]] as const) {
      expect(floorAt(cells, x, -19.7)).toBeCloseTo(high);
      expect(isFree(cells, x, -19.7)).toBe(true);
    }
    const heights = heightsOf(cells, solids, RADIUS, () => true);
    // the top of every thing that is seen is stood on by one who comes to it (the owner's rule of 27.12.2026: no top that is seen is fallen through), the trunk's as well; a jump
    // from the ground lifts the feet 1.2, so the trunk's top is come to only from something as high
    expect(Math.max(...heights.perch)).toBeGreaterThan(JUMP_REACH);
  });
});
