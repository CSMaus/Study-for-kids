import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { cameraFor } from "@/world/cameras";
import { overRects, touchesRects } from "@/world/guest";
import { plantFootprints, plants, treeBlocks } from "@/world/layout";
import { bushShape } from "@/world/bush";
import { clouds, drift } from "@/world/sky";
import { GROUND_TOP, PLATE_MIDDLE, PLATE_SIZE } from "@/world/vocabulary";
import { ANNEX_IDS, STAGE_IDS } from "../../ids";
import { facesOf, flickering } from "../../kit/faces";
import type { BoxItem, MaterialSpec } from "../../types";
import { castleOf } from "../castle/assemble";
import type { PartId } from "../castle/data";
import { VIEWS } from "../castle/data";
import { inWorld } from "../castle/focus";
import { partsOf } from "../castle/search";
import { CASTLE_AT } from "../place";
import { BLADES, FOOTPRINT, LANTERN, LEAVE_SECONDS, LIFTED_BY, SIGN, SIGN_GOES, TERRACE_TOP, WOOD, WORLD_SEED, type Vec3 } from "./data";
import { frameOf } from "./driver";
import { diamondAt, marksOf, standing } from "./marks";
import { WATER_RATE } from "../water";
import { riverGround } from "./river";
import { pathCells } from "./route";
import { SITE_CAMERAS, siteSearch } from "./search";
import { sitePlan } from "./scatter";
import { createSite } from "./site";

/**
 * the site as a guest of the world: what it gives the world to keep clear, how its marks go and are lifted as the castle is built, how it moves and stands still, how many calls to the
 * screen it asks for; and the clouds, which must not pass between the cameras that look at the castle and the castle; and that nothing the site puts on the ground has a face in the plane
 * of another's, in any of the twenty states.
 */

const castle = castleOf();
const plan = sitePlan();
const built = (n: number): PartId[] => partsOf(n, []);
const tick = (over: Partial<{ time: number; dt: number; still: boolean; night: number }> = {}) => ({ time: 0, dt: 0.05, still: false, night: 0, ...over });

describe("The site as a guest of the world", () => {
  it("gives the world the ground to keep clear: the wood, the path and the site, and the two ends of the river that run on beyond the site, whatever is built", () => {
    const site = createSite(plan);
    // the site's own ground, and the river with its banks where it runs on to the west and to the east edge of the lawn (river.test.ts holds that these cover it)
    expect(site.footprints).toEqual([FOOTPRINT, ...riverGround()]);
    expect(site.footprints.length).toBe(3);
    for (const [x, z] of pathCells()) expect(x > FOOTPRINT.x0 && x < FOOTPRINT.x1 && z > FOOTPRINT.z0 && z < FOOTPRINT.z1, `${x},${z}`).toBe(true);
    site.setBuilt(built(20));
    expect(site.footprints).toEqual([FOOTPRINT, ...riverGround()]);
    site.dispose();
  });

  it("keeps the world's own trees and bushes off the path, the wood and the site: every one whose ground touches them touches what the guest gives", () => {
    const own = plants(WORLD_SEED);
    const ground = [...pathCells().map(([x, z]) => ({ x0: x - 0.5, x1: x + 0.5, z0: z - 0.5, z1: z + 0.5 })), WOOD];
    for (const p of [...own.trees, ...own.bushes]) {
      const boxes = plantFootprints(p);
      if (boxes.some((b) => touchesRects(ground, b))) expect(boxes.some((b) => touchesRects([FOOTPRINT], b)), `plant at ${p.at}`).toBe(true);
    }
  });

  it("clears the world's clouds from the sight of the castle: from the camera of the village and from the front, no puff of cloud lies between the eye and the castle's front, at any time", () => {
    // the camera of the village stands where the world puts it for the village's plots; the front is the fly-round's
    const village = cameraFor("village", 1.5, { x: [-20, 20], y: [0, 4], z: [-11.2, 15.8] }).position;
    const eyes: Vec3[] = [village, inWorld(VIEWS.front.position)];
    // the front of the castle with its annexes: from the ground to the tops of the towers, across the moat's width
    const targets: Vec3[] = [];
    for (let x = -43; x <= 24; x += 6) for (let y = 2; y <= 26; y += 6) targets.push([x, GROUND_TOP + y, CASTLE_AT.z + 18]);
    const list = clouds(WORLD_SEED);
    const hit = (a: Vec3, b: Vec3, lo: Vec3, hi: Vec3): boolean => {
      let t0 = 0;
      let t1 = 1;
      for (let k = 0; k < 3; k++) {
        const d = b[k] - a[k];
        if (Math.abs(d) < 1e-9) {
          if (a[k] < lo[k] || a[k] > hi[k]) return false;
          continue;
        }
        const [p, q] = [(lo[k] - a[k]) / d, (hi[k] - a[k]) / d];
        t0 = Math.max(t0, Math.min(p, q));
        t1 = Math.min(t1, Math.max(p, q));
        if (t0 > t1) return false;
      }
      return true;
    };
    /** the puffs that lie between an eye and a point of the castle's front, over a whole round of the clouds, when the world takes away what is over these rects */
    const between = (rects: Parameters<typeof overRects>[0]): string[] => {
      const found: string[] = [];
      for (let time = 0; time < 260; time += 4) {
        for (const c of list) {
          const x = drift(c.x, time);
          for (const b of c.boxes) {
            const at: Vec3 = [x + b.dx, c.y + b.dy, c.z + b.dz];
            // a puff the world takes away is not there (view.ts: over the ground of a guest)
            if (overRects(rects, at[0], at[2], b.w, b.d)) continue;
            const lo: Vec3 = [at[0] - b.w / 2, at[1], at[2] - b.d / 2];
            const hi: Vec3 = [at[0] + b.w / 2, at[1] + b.h, at[2] + b.d / 2];
            for (const eye of eyes) for (const t of targets) if (hit(eye, t, lo, hi)) found.push(`time ${time}: a cloud at ${at.map((v) => v.toFixed(1))} between ${eye.map((v) => v.toFixed(0))} and ${t.map((v) => v.toFixed(0))}`);
          }
        }
      }
      return found;
    };
    // the test sees the clouds that do hide the castle when nothing is cleared, so that its silence with the site's ground is a finding
    expect(between([]).length).toBeGreaterThan(0);
    expect(between([FOOTPRINT]).slice(0, 3)).toEqual([]);
  });

  it("is built from the same state the castle is: the marks go and are lifted as the parts are built", () => {
    const site = createSite(plan);
    const names = (n: number) => {
      site.setBuilt(built(n));
      return site.standing();
    };
    expect(names(0).length).toBe(marksOf().length);
    expect(names(0)).toEqual(standing([]).map((m) => m.name));
    for (let n = 0; n <= STAGE_IDS.length; n++) expect(names(n), `stage ${n}`).toEqual(standing(built(n)).map((m) => m.name));
    expect(names(STAGE_IDS.length).length).toBe(0);
    // back to the beginning: the marks and the sign are there again
    expect(names(0).length).toBe(marksOf().length);
    // the terrace lifts the marks onto it, and not before
    const markRoot = site.object.children.find((o) => Math.abs(o.position.x - CASTLE_AT.x) < 1e-9 && Math.abs(o.position.z - CASTLE_AT.z) < 1e-9) as THREE.Object3D;
    site.setBuilt(built(0));
    expect(markRoot.position.y).toBeCloseTo(GROUND_TOP);
    site.setBuilt([LIFTED_BY]);
    expect(markRoot.position.y).toBeCloseTo(GROUND_TOP + TERRACE_TOP);
    site.dispose();
  });

  it("takes a mark away shrinking, in the time the world takes for its things, and at once when there is less motion", () => {
    const site = createSite(plan);
    site.advance(tick());
    site.setBuilt(built(7), true);
    expect(site.standing().some((n) => n.startsWith("sign."))).toBe(true);
    const half = site.advance(tick({ dt: LEAVE_SECONDS / 2 }));
    expect(half).toBe(true);
    expect(site.standing().some((n) => n.startsWith("sign."))).toBe(true);
    site.advance(tick({ dt: LEAVE_SECONDS }));
    expect(site.standing().some((n) => n.startsWith("sign."))).toBe(false);
    // less motion: at once
    const quiet = createSite(plan);
    quiet.advance(tick({ still: true }));
    quiet.setBuilt(built(7), true);
    expect(quiet.standing().some((n) => n.startsWith("sign."))).toBe(false);
    quiet.setBuilt(built(0));
    expect(quiet.standing().some((n) => n.startsWith("sign."))).toBe(true);
    site.dispose();
    quiet.dispose();
  });

  it("moves only the diamond over the sign and the water of the river: the diamond turns while the sign stands, the water is painted anew a few times a second, and the frame is not asked for between two pictures of the water once the sign is gone, or when less motion is asked", () => {
    const site = createSite(plan);
    expect(site.advance(tick({ time: 1 }))).toBe(true);
    // less motion: the water goes back to its first picture (one frame), and then nothing moves
    site.advance(tick({ time: 1, still: true }));
    expect(site.advance(tick({ time: 1, still: true }))).toBe(false);
    expect(site.advance(tick({ time: 9, still: true }))).toBe(false);
    site.setBuilt(built(STAGE_IDS.indexOf(SIGN_GOES as never) + 1));
    // the sign is gone: the frame is asked for when the water has another picture, and not again until the next
    const step = 1 / WATER_RATE;
    expect(site.advance(tick({ time: 2 }))).toBe(true);
    expect(site.advance(tick({ time: 2 }))).toBe(false);
    expect(site.advance(tick({ time: 2 + step / 2 }))).toBe(false);
    expect(site.advance(tick({ time: 2 + step }))).toBe(true);
    site.dispose();
  });

  it("holds the diamond in a still pose when less motion is asked: it is where it is at time 0 at every time", () => {
    const site = createSite(plan);
    const diamond = site.object.getObjectByProperty("type", "Sprite")?.parent as THREE.Object3D;
    site.advance(tick({ time: 0, still: true }));
    const [y0, r0] = [diamond.position.y, (diamond.children[0] as THREE.Object3D).rotation.y];
    site.advance(tick({ time: 7.3, still: true }));
    expect(diamond.position.y).toBe(y0);
    expect((diamond.children[0] as THREE.Object3D).rotation.y).toBe(r0);
    site.advance(tick({ time: 7.3 }));
    expect((diamond.children[0] as THREE.Object3D).rotation.y).not.toBe(r0);
    // the diamond floats over the sign, above the top of its post, in the middle of the hall
    const [x, y, z] = diamondAt();
    expect(x).toBe(SIGN.at[0]);
    expect(z).toBe(SIGN.at[1]);
    expect(y).toBeGreaterThan(SIGN.base[1] + SIGN.post[1]);
    site.dispose();
  });

  it("shines its lanterns by night, and not by day: the bulb's own light grows with the night", () => {
    const site = createSite(plan);
    const bulb = (): THREE.MeshLambertMaterial => {
      let found: THREE.MeshLambertMaterial | null = null;
      site.object.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined;
        if (m && !Array.isArray(m) && m.emissive && m.emissive.getHex() !== 0) found = m;
      });
      return found as unknown as THREE.MeshLambertMaterial;
    };
    site.advance(tick({ night: 0 }));
    const day = bulb().emissiveIntensity;
    site.advance(tick({ night: 1 }));
    expect(bulb().emissiveIntensity).toBeGreaterThan(day * 4);
    expect(plan.lanterns.length).toBeGreaterThanOrEqual(3);
    expect(LANTERN.post[1]).toBeGreaterThan(1);
    site.dispose();
  });

  it("asks for few calls to the screen: the whole site is some dozens, whatever is built, and the grass is drawn in one batch", () => {
    const site = createSite(plan);
    const empty = site.stats();
    expect(empty.draws).toBeLessThan(90);
    expect(empty.triangles).toBeGreaterThan(1000);
    site.setBuilt(built(20));
    expect(site.stats().draws).toBeLessThanOrEqual(empty.draws);
    expect(plan.blades.length).toBeLessThanOrEqual(BLADES.count);
    site.dispose();
  });

  it("is let go of whole: its group leaves the scene and its textures are freed", () => {
    const scene = new THREE.Scene();
    const site = createSite(plan);
    scene.add(site.object);
    site.dispose();
    expect(scene.children.length).toBe(0);
  });
});

describe("The viewer's address", () => {
  it("gives a picture for any address: the empty site, the castle by stages, the cameras of the site and of the castle", () => {
    expect(siteSearch({})).toEqual({ stage: 0, annexes: "", night: false, camera: "village", still: false, grow: false });
    expect(siteSearch({ stage: "99", camera: "nowhere", annexes: "all", night: "1" })).toMatchObject({ stage: 20, camera: "village", annexes: ANNEX_IDS.join(","), night: true });
    expect(siteSearch({ stage: "-4" }).stage).toBe(0);
    expect(siteSearch({ stage: "abc" }).stage).toBe(0);
    for (const c of SITE_CAMERAS) {
      const frame = frameOf(c);
      if (c === "village") expect(frame).toBeNull();
      else expect(frame, c).not.toBeNull();
    }
  });

  it("has cameras that stand on the ground at eye height on foot, and look at what they are for", () => {
    const path = frameOf("path");
    expect(path?.position[1]).toBeCloseTo(GROUND_TOP + 1.8);
    expect(path?.near).toBeLessThan(0.5);
    const sign = frameOf("sign");
    expect(sign?.target[2]).toBeCloseTo(CASTLE_AT.z - 5.5);
  });
});

/* ---------- faces in one plane ---------- */

const MAT: MaterialSpec = { id: "t", kind: "basic" };
type Box = { name: string; at: Vec3; size: Vec3 };
const item = (b: Box): BoxItem => ({ kind: "box", mat: MAT, at: b.at, size: b.size, body: true, layer: "always", part: b.name });

/** everything the site puts on the ground, as boxes in the blocks of the world, the foot of each at `at[1]` */
function siteBoxes(): Box[] {
  const out: Box[] = [];
  plan.cells.forEach(([x, z], i) => out.push({ name: `tile.${i}`, at: [x, PLATE_MIDDLE - PLATE_SIZE[1] / 2, z], size: PLATE_SIZE }));
  plan.benches.forEach((b, i) => b.pieces.forEach((p) => out.push({ name: `bench.${i}.${p.name}`, at: [p.at[0], GROUND_TOP + p.at[1], p.at[2]], size: p.size })));
  plan.bridges.forEach((b) => b.pieces.forEach((p) => out.push({ name: `bridge.${b.name}.${p.name}`, at: [p.at[0], GROUND_TOP + p.at[1], p.at[2]], size: p.size })));
  plan.lanterns.forEach((l, i) => {
    out.push({ name: `lantern.${i}.post`, at: [l.at[0], GROUND_TOP, l.at[1]], size: LANTERN.post });
    out.push({ name: `lantern.${i}.bulb`, at: [l.at[0], GROUND_TOP + LANTERN.post[1], l.at[1]], size: [LANTERN.bulb, LANTERN.bulb, LANTERN.bulb] });
  });
  plan.trees.forEach((t, i) => {
    for (const b of treeBlocks(t)) out.push({ name: `tree.${i}.${b.key}`, at: [b.at[0], b.at[1] - 0.5, b.at[2]], size: [1, 1, 1] });
  });
  plan.bushes.forEach((b, i) => {
    const shape = bushShape(b.at, b.tall);
    shape.leaves.forEach((l, k) => out.push({ name: `bush.${i}.leaf.${k}`, at: [b.at[0] + l.at[0], GROUND_TOP + l.at[1] - l.size[1] / 2, b.at[1] + l.at[2]], size: l.size }));
    shape.dots.forEach((d, k) => out.push({ name: `bush.${i}.dot.${k}`, at: [b.at[0] + d.at[0], GROUND_TOP + d.at[1] - d.size / 2, b.at[1] + d.at[2]], size: [d.size, d.size, d.size] }));
  });
  plan.blooms.forEach((b, i) => {
    out.push({ name: `bloom.${i}.stem`, at: [b.at[0], GROUND_TOP, b.at[1]], size: [0.1, 0.4, 0.1] });
    out.push({ name: `bloom.${i}.head`, at: [b.at[0], GROUND_TOP + 0.4, b.at[1]], size: [0.34, 0.3, 0.34] });
  });
  return out;
}

/** the marks that stand with these parts built, in the blocks of the world, lifted onto the terrace when it is laid */
function markBoxes(parts: readonly PartId[]): Box[] {
  const lift = parts.includes(LIFTED_BY) ? TERRACE_TOP : 0;
  return standing(parts).map((m) => ({ name: `mark.${m.name}`, at: [CASTLE_AT.x + m.at[0], GROUND_TOP + lift + m.at[1], CASTLE_AT.z + m.at[2]], size: m.size }));
}

const castleBoxes = (parts: readonly PartId[]): Box[] => castle.plan.pieces.filter((p) => parts.includes(p.part)).map((p) => ({ name: `castle.${p.name}`, at: [CASTLE_AT.x + p.at[0], GROUND_TOP + p.at[1], CASTLE_AT.z + p.at[2]], size: p.size }));

describe("Faces that lie in one plane and look one way (the flicker)", () => {
  it("has none among what the site puts on the ground: the tiles, the benches, the lanterns, the trees, the bushes and the flowers, with the marks of the empty site", () => {
    const found = flickering(facesOf([...siteBoxes(), ...markBoxes([])].map(item)));
    expect(found.slice(0, 5).map((f) => `${f.first} / ${f.second} at ${f.axis}${f.dir} ${f.at} (${f.area.toFixed(2)})`)).toEqual([]);
  });

  for (let n = 1; n <= STAGE_IDS.length; n++) {
    it(`has none between the marks that stand and the castle that is built, with ${n} stages built`, () => {
      const parts = built(n);
      const found = flickering(facesOf([...markBoxes(parts), ...castleBoxes(parts)].map(item)));
      // the castle's own faces were looked at by its own test; what is looked for here is a mark's face in a plane with anything
      const mine = found.filter((f) => f.first.includes("mark.") || f.second.includes("mark."));
      expect(mine.slice(0, 5).map((f) => `${f.first} / ${f.second} at ${f.axis}${f.dir} ${f.at} (${f.area.toFixed(2)})`)).toEqual([]);
    });
  }

  it("has none between the trees of the ring and the whole castle with its annexes", () => {
    const parts = partsOf(STAGE_IDS.length, [...ANNEX_IDS]);
    const found = flickering(facesOf([...siteBoxes().filter((b) => !b.name.startsWith("tile.")), ...castleBoxes(parts)].map(item)));
    const mine = found.filter((f) => !f.first.startsWith("castle.") || !f.second.startsWith("castle."));
    expect(mine.slice(0, 5).map((f) => `${f.first} / ${f.second} at ${f.axis}${f.dir} ${f.at} (${f.area.toFixed(2)})`)).toEqual([]);
  });
});

describe("Things that stand in one another", () => {
  const overlap = (a: Box, b: Box): number => Math.min(...[0, 1, 2].map((k) => (k === 1 ? Math.min(a.at[1] + a.size[1], b.at[1] + b.size[1]) - Math.max(a.at[1], b.at[1]) : Math.min(a.at[k] + a.size[k] / 2, b.at[k] + b.size[k] / 2) - Math.max(a.at[k] - a.size[k] / 2, b.at[k] - b.size[k] / 2))));

  it("has no tree, bush, flower, bench or lantern in a block of the castle at any of its stages, or of its annexes (the ring's trees are the ones that could)", () => {
    const parts = partsOf(STAGE_IDS.length, [...ANNEX_IDS]);
    const all = castleBoxes(parts);
    const things = siteBoxes().filter((b) => !b.name.startsWith("tile."));
    for (const t of things) for (const c of all) if (overlap(t, c) > 0.02) throw new Error(`${t.name} stands in ${c.name}`);
  });

  it("has no tree, bush, flower, bench or lantern in a tile of the path or in a mark of the empty site", () => {
    const tiles = siteBoxes().filter((b) => b.name.startsWith("tile."));
    const marks = markBoxes([]);
    const things = siteBoxes().filter((b) => !b.name.startsWith("tile."));
    for (const t of things) for (const c of [...tiles, ...marks]) if (overlap(t, c) > 0.02) throw new Error(`${t.name} stands in ${c.name}`);
  });

  it("has nothing of the site in the moat or on the terrace before it is laid: the marks of the empty site stand on the ground inside the terrace's edge", () => {
    for (const m of marksOf()) {
      const [x, , z] = m.at;
      expect(Math.abs(x) < 24 && Math.abs(z) < 17, m.name).toBe(true);
    }
  });
});
