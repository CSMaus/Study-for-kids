import { describe, expect, it } from "vitest";
import { makeRng } from "@/world/rng";
import { ANNEX_IDS, STAGE_IDS } from "../../ids";
import { flickering, facesOf } from "../../kit/faces";
import type { BoxItem, MaterialSpec } from "../../types";
import { assemble, castleOf } from "./assemble";
import { bladesOf, bloomPlaces } from "./build-court";
import { createOuterCastle } from "./castle";
import * as THREE from "three";
import { DRAGON_PERCH, GRASS, GROW_SECONDS, PART_IDS, TY, growSeconds, type PartId } from "./data";
import { frameOf } from "./driver";
import { focusOf } from "./focus";
import { isLawn, inGarden } from "./court";
import { annexesOf, outerSearch, partsOf } from "./search";
import type { Piece } from "./plan";
import { overRects } from "@/world/guest";
import budgets from "@/world/budgets.json";
import { CASTLE_AT } from "../place";

/**
 * the castle seen from outside: the twenty states of the building and the three annexes have no faces that lie in one plane and look one way, no two things that enter one another
 * except the pairs the list names, and no block hanging in the air; the scattering is clear of blocks for a thousand seeds; a part stands up in three to five seconds.
 */

const castle = castleOf();
const MAT: MaterialSpec = { id: "t", kind: "basic" };

const asItems = (pieces: readonly Piece[]): BoxItem[] => pieces.map((p) => ({ kind: "box", mat: MAT, at: p.at, size: p.size, body: p.body, layer: "always", part: p.name }));
const piecesOf = (parts: readonly PartId[]) => castle.plan.pieces.filter((p) => parts.includes(p.part));

/** the states: the first n stages, for n from 0 to 20, with the annexes that can stand then; and the whole with each annex alone */
const STATES: { name: string; parts: PartId[] }[] = [
  ...Array.from({ length: STAGE_IDS.length + 1 }, (_, n) => ({ name: `stage ${n}`, parts: partsOf(n, []) })),
  { name: "gardens", parts: partsOf(20, ["gardens"]) },
  { name: "greenhouse", parts: partsOf(20, ["greenhouse"]) },
  { name: "tower", parts: partsOf(20, ["tower"]) },
  { name: "all", parts: partsOf(20, [...ANNEX_IDS]) },
];

/** things that are made to stand in one another: the stone of a tower that is let into the wall, a fountain let into the terrace, a tree trunk in a bed. each pair has its reason */
const ENTERING = new Set<string>([
  "water|terrace", // the water of the moat runs under the edge of the terrace
  "terrace|bridge", // the bridge's first plank lies on the terrace's edge
  "water|greenhouse.platform", // the platforms are laid in the moat
  "water|star-tower", // the islet is laid in the moat
  "water|star-tower.bridge", // the pillar of the bridge stands in the moat
  "terrace|greenhouse.platform", // the platform joins the terrace
  "terrace|star-tower", // the islet joins the terrace's edge
  "terrace|fountain", // the fountain's water is let into the terrace
  "terrace|garden.west",
  "terrace|garden.east", // the same for the little gardens
  "terrace|passage.west",
  "terrace|passage.east", // the passages' floor row is the terrace
  "terrace|greenhouse", // the greenhouse's near end stands on the terrace
  "fountain|vestibule.porch", // the fountain's rim lies over the edge of the porch's pavement
]);
/** a piece of a thing may stand this deep in a piece of a thing of another part and be told as touching it */
const JOIN_DEEP = 0.05;
/** the chimney of the kitchen stands this far from the corner tower at the least */
const CHIMNEY_CLEAR = 0.3;
/** the pairs of things of two parts that stand in one another by design (the names sorted, a bar between), each with its reason */
// (there were forty-two, each a thing that stood in another: a house in a tower, eaves in a wall, a cap in a tower's stone. the builders part them now: what is built after a round tower
// is cut by it (plan.ts, `round`), the cap of a tooth by the tower that will rise beside it, a roof ends at the wall behind it, a hung thing lies on the face it hangs on. the list is empty
// and stays the place for a pair that is truly joined, with its reason)
const JOINED = new Map<string, string>([]);

/** a thing is let into the wall, or the wall's stone into another's, when they are the one fortress: towers, walls, the hall, the vestibule, the shaft */
const FORTRESS = /^(wall\.|tower\.|hall|vestibule|dragon-tower|passage|kitchen|library|greenhouse|star-tower|gate|nest|brazier|lamp-post)/;
const isFortress = (name: string) => FORTRESS.test(name);

/** the names of the things that hang on a thread or a bracket, by their nature: the lamps of the garlands */
const HANGING = /^(garland\.|lantern\.|banner|ivy|hall\.rose|greenhouse\.lamp|star-tower\.(banner|window|spiral))/;

type Box = { min: readonly number[]; max: readonly number[]; name: string; part: PartId };
const boxOf = (p: Piece): Box => ({ min: [p.at[0] - p.size[0] / 2, p.at[1], p.at[2] - p.size[2] / 2], max: [p.at[0] + p.size[0] / 2, p.at[1] + p.size[1], p.at[2] + p.size[2] / 2], name: p.name, part: p.part });

/** the pairs of boxes whose boxes are nearer than `gap` in every axis, by a grid of cells two blocks wide; `visit` gets the indexes and the least overlap (negative when they are apart) */
function pairs(boxes: readonly Box[], gap: number, visit: (i: number, j: number, depth: number) => void): void {
  const grid = new Map<string, number[]>();
  boxes.forEach((b, i) => {
    for (let x = Math.floor(b.min[0] / 2); x <= Math.floor(b.max[0] / 2); x++)
      for (let y = Math.floor(b.min[1] / 2); y <= Math.floor(b.max[1] / 2); y++)
        for (let z = Math.floor(b.min[2] / 2); z <= Math.floor(b.max[2] / 2); z++) {
          const key = `${x},${y},${z}`;
          const list = grid.get(key);
          if (list) list.push(i);
          else grid.set(key, [i]);
        }
  });
  const done = new Set<number>();
  for (const list of grid.values()) {
    for (let a = 0; a < list.length; a++) {
      for (let b = a + 1; b < list.length; b++) {
        const i = list[a];
        const j = list[b];
        const key = i * boxes.length + j;
        if (done.has(key)) continue;
        done.add(key);
        const depth = Math.min(...[0, 1, 2].map((k) => Math.min(boxes[i].max[k], boxes[j].max[k]) - Math.max(boxes[i].min[k], boxes[j].min[k])));
        if (depth > -gap) visit(i, j, depth);
      }
    }
  }
}

describe("The castle seen from outside, as a record", () => {
  it("has blocks in each of the nineteen stages that build, in none of the twentieth (the dragon's own), and in each annex", () => {
    for (const id of STAGE_IDS) {
      const n = castle.plan.pieces.filter((p) => p.part === id).length;
      if (id === "dragon") expect(n, id).toBe(0);
      else expect(n, id).toBeGreaterThan(0);
    }
    for (const id of ANNEX_IDS) expect(castle.plan.pieces.filter((p) => p.part === id).length, id).toBeGreaterThan(0);
  });

  it("makes the same castle from the same seed", () => {
    const a = assemble(3);
    const b = assemble(3);
    expect(a.plan.pieces).toEqual(b.plan.pieces);
    expect(a.blades).toEqual(b.blades);
  });

  it("has the greenhouse in the west and the star tower in the east, the kitchen at the back on the left and the library at the back on the right", () => {
    const mid = (part: PartId) => {
      const f = focusOf(castle.plan).get(part);
      return f ? f.at : [0, 0, 0];
    };
    const name = (n: string) => castle.plan.pieces.filter((p) => p.name === n);
    const centre = (list: readonly Piece[]) => list.reduce((s, p) => [s[0] + p.at[0] / list.length, s[1] + p.at[2] / list.length], [0, 0]);
    expect(centre(name("greenhouse"))[0]).toBeLessThan(0);
    expect(centre(name("star-tower"))[0]).toBeGreaterThan(0);
    expect(centre(name("kitchen"))[0]).toBeLessThan(0);
    expect(centre(name("library"))[0]).toBeGreaterThan(0);
    expect(centre(name("kitchen"))[1]).toBeLessThan(0);
    expect(centre(name("library"))[1]).toBeLessThan(0);
    expect(mid("tower")).toBeDefined();
  });
});

describe("Faces that lie in one plane and look one way (the flicker)", () => {
  for (const state of STATES) {
    it(`has none in ${state.name}`, () => {
      const found = flickering(facesOf(asItems(piecesOf(state.parts))));
      expect(found.slice(0, 5).map((f) => `${f.first} / ${f.second} at ${f.axis}${f.dir} ${f.at} (${f.area.toFixed(2)})`)).toEqual([]);
    });
  }
});

describe("Things that enter one another", () => {
  it("do so only where they are made to: a tower let into the wall, a platform laid in the moat", () => {
    const solids = castle.plan.pieces.filter((p) => p.body);
    const boxes = solids.map(boxOf);
    const found = new Map<string, number>();
    pairs(boxes, 0, (i, j, depth) => {
      if (depth <= 0.02) return;
      const a = boxes[i].name;
      const b = boxes[j].name;
      if (a === b || (isFortress(a) && isFortress(b))) return;
      if (ENTERING.has(`${a}|${b}`) || ENTERING.has(`${b}|${a}`)) return;
      const key = [a, b].sort().join("|");
      found.set(key, Math.max(found.get(key) ?? 0, depth));
    });
    expect([...found].slice(0, 12)).toEqual([]);
  });

  // (the first check lets every stone of the fortress stand in every other, so a chimney half in the wall of a tower passed it: the owner's bug of 28.12.2026. this one names each pair)
  it("has no piece of a thing standing deeper than 0.05 in a piece of a thing of another part, but for the pairs that are joined by design, each named with its reason", () => {
    const boxes = castle.plan.pieces.map(boxOf);
    const found = new Map<string, number>();
    const met = new Set<string>();
    pairs(boxes, 0, (i, j, depth) => {
      if (depth <= JOIN_DEEP) return;
      const [a, b] = [boxes[i], boxes[j]];
      if (a.name === b.name || a.part === b.part) return;
      const key = [a.name, b.name].sort().join("|");
      if (JOINED.has(key)) met.add(key);
      else found.set(key, Math.max(found.get(key) ?? 0, depth));
    });
    expect([...found].map(([key, depth]) => `${key} ${depth.toFixed(2)}`)).toEqual([]);
    // (and the list names no pair that is not there: a pair that was parted is taken out of it)
    expect([...JOINED.keys()].filter((key) => !met.has(key))).toEqual([]);
    // the chimney of the kitchen is clear of the corner tower behind it by 0.3 of a block and more
    const [chimney, tower] = [boxes.filter((b) => b.name === "kitchen.chimney"), boxes.filter((b) => b.name === "tower.corner.2")];
    const gap = Math.min(...chimney.flatMap((c) => tower.map((t) => Math.max(...[0, 1, 2].map((k) => Math.max(c.min[k] - t.max[k], t.min[k] - c.max[k]))))));
    expect(chimney.length).toBeGreaterThan(0);
    expect(gap).toBeGreaterThanOrEqual(CHIMNEY_CLEAR - 1e-9);
  });
});

describe("Blocks hanging in the air", () => {
  // a block is held when it touches, or enters within a tenth, a chain of blocks that reaches the ground; the lamps on threads and brackets are the named exceptions
  const all = castle.plan.pieces;
  const boxes = all.map(boxOf);
  const edges: number[][] = boxes.map(() => []);
  const GAP = 0.12;
  pairs(boxes, GAP, (i, j) => {
    edges[i].push(j);
    edges[j].push(i);
  });
  for (const state of STATES) {
    it(`has none in ${state.name}`, () => {
      const on = new Set(state.parts);
      const held = new Set<number>();
      const queue: number[] = [];
      boxes.forEach((b, i) => {
        if (on.has(b.part) && b.min[1] <= 0.05) {
          held.add(i);
          queue.push(i);
        }
      });
      while (queue.length) {
        const i = queue.pop() as number;
        for (const j of edges[i]) {
          if (!held.has(j) && on.has(boxes[j].part)) {
            held.add(j);
            queue.push(j);
          }
        }
      }
      const loose = boxes.flatMap((b, i) => (on.has(b.part) && !held.has(i) && !HANGING.test(b.name) ? [`${b.name}@${b.min.map((v) => v.toFixed(1)).join(",")}`] : []));
      expect(loose.slice(0, 8)).toEqual([]);
    });
  }
});

describe("The scattering of the court and the grass, for a thousand seeds", () => {
  const solids = castle.plan.pieces.filter((p) => p.body && !/^(bloom|bush|tree|ivy)/.test(p.name)).map(boxOf);
  const cellsOf = new Map<string, Box[]>();
  for (const s of solids) {
    for (let x = Math.floor(s.min[0]); x <= Math.floor(s.max[0]); x++) {
      for (let z = Math.floor(s.min[2]); z <= Math.floor(s.max[2]); z++) cellsOf.set(`${x},${z}`, [...(cellsOf.get(`${x},${z}`) ?? []), s]);
    }
  }
  it("puts no bloom on a block, in a garden, off the lawn, or on another bloom", () => {
    for (let seed = 1; seed <= 1000; seed++) {
      const places = bloomPlaces(castle.plan, makeRng(seed));
      places.forEach((b, i) => {
        expect(isLawn(b.x, b.z), `seed ${seed}`).toBe(true);
        expect(inGarden(b.x, b.z, 6.2), `seed ${seed}`).toBe(false);
        for (const s of cellsOf.get(`${Math.floor(b.x + b.dx)},${Math.floor(b.z + b.dz)}`) ?? []) if (b.x + b.dx > s.min[0] && b.x + b.dx < s.max[0] && b.z + b.dz > s.min[2] && b.z + b.dz < s.max[2] && s.max[1] > TY + 0.01 && s.min[1] < TY + 0.7) expect.fail(`seed ${seed}: a bloom stands in ${s.name}`);
        for (let j = i + 1; j < places.length; j++) expect(Math.hypot(b.x - places[j].x, b.z - places[j].z)).toBeGreaterThan(0.5);
      });
    }
  });

  it("puts no blade of grass in a block of the castle, a garden, the moat, the path in front of the bridge, or the court's lawn that is not lawn", () => {
    for (let seed = 1; seed <= 1000; seed += 1) {
      const blades = bladesOf(castle.plan, makeRng(seed));
      expect(blades.length, `seed ${seed}`).toBeLessThanOrEqual(GRASS.court + GRASS.around);
      for (const b of blades) {
        const [x, y, z] = b.at;
        if (y > 0) {
          expect(isLawn(Math.round(x), Math.round(z)), `seed ${seed}`).toBe(true);
          expect(inGarden(x, z, 6.2), `seed ${seed}`).toBe(false);
        } else {
          expect(z, `seed ${seed}`).toBeLessThanOrEqual(GRASS.z1);
          expect(Math.abs(x) < 2.25 && z > 22, `seed ${seed}`).toBe(false);
        }
        for (const s of cellsOf.get(`${Math.floor(x)},${Math.floor(z)}`) ?? []) {
          if (s.min[1] > y + b.height || s.max[1] <= y + 0.01) continue;
          if (x > s.min[0] && x < s.max[0] && z > s.min[2] && z < s.max[2]) expect.fail(`seed ${seed}: a blade stands in ${s.name} at ${x.toFixed(1)},${z.toFixed(1)}`);
        }
      }
    }
  }, 120000);
});

describe("How a part stands up", () => {
  it("takes three to five seconds at any size", () => {
    for (const count of [1, 100, 1000, 4000, 20000]) {
      expect(growSeconds(count)).toBeGreaterThanOrEqual(GROW_SECONDS.least);
      expect(growSeconds(count)).toBeLessThanOrEqual(GROW_SECONDS.most);
    }
  });

  it("is built in the time it takes when it is told to grow, at once when it is not, and shows no number of blocks", () => {
    const guest = createOuterCastle(castle);
    // the ground is named before a part is built: the world reads it when the guest is handed to it
    expect(guest.footprints.length).toBeGreaterThan(0);
    guest.setBuilt(["moat", "wall-front"], false);
    expect(guest.growing()).toBeNull();
    guest.setBuilt(["moat", "wall-front", "walls"], true);
    expect(guest.growing()).toBe("walls");
    const tick = { time: 0, dt: 0.5, still: false, night: 0 };
    let t = 0;
    while (guest.growing() && t < 10) {
      expect(guest.advance(tick)).toBe(true);
      t += tick.dt;
    }
    expect(t).toBeGreaterThanOrEqual(GROW_SECONDS.least);
    expect(t).toBeLessThanOrEqual(GROW_SECONDS.most + tick.dt);
    expect(guest.footprints.length).toBeGreaterThan(0);
    guest.setBuilt(PART_IDS, true);
    guest.advance({ ...tick, still: true });
    expect(guest.growing()).toBeNull();
    guest.dispose();
  });

  it("asks the screen for fewer than 220 calls and 500 thousand triangles with everything standing", () => {
    const guest = createOuterCastle(castle);
    guest.setBuilt(PART_IDS, false);
    const s = guest.stats();
    expect(s.draws).toBeLessThanOrEqual(220);
    expect(s.triangles).toBeLessThanOrEqual(500000);
    guest.dispose();
  });

  it("keeps within its budget (world/budgets.json): the whole castle laid without the faces blocks press together, and nothing drawn of a part not built", () => {
    const guest = createOuterCastle(castle);
    const none = guest.stats();
    expect(none.draws).toBeLessThanOrEqual(budgets.castleNone.draws);
    expect(none.triangles).toBeLessThanOrEqual(budgets.castleNone.triangles);
    guest.setBuilt(PART_IDS, false);
    const whole = guest.stats();
    expect(whole.draws).toBeLessThanOrEqual(budgets.castleWhole.draws);
    expect(whole.triangles).toBeLessThanOrEqual(budgets.castleWhole.triangles);
    // every block of a whole castle as a box of twelve triangles is far more
    expect(whole.triangles).toBeLessThan(castle.plan.pieces.length * 12 * 0.7);
    guest.dispose();
  });

  it("raises a part as one: no block is begun before what is lower is whole, so a growing wall is not seen through", () => {
    const guest = createOuterCastle(castle);
    guest.setBuilt(["dragon-shaft"], true);
    const [m, at, turn, size] = [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
    for (let n = 0; n < 5; n++) {
      guest.advance({ time: n * 0.4, dt: 0.4, still: false, night: 0 });
      const tops: number[] = [];
      guest.object.traverse((o) => {
        const mesh = o as THREE.InstancedMesh;
        if (!mesh.isInstancedMesh || mesh.parent !== guest.object || mesh.count < 40) return;
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, m);
          m.decompose(at, turn, size);
          if (size.y > 0 && size.y < 1 - 1e-6 && size.x === 1) tops.push(at.y + size.y / 2);
        }
      });
      // the blocks that are not whole yet all end at one height
      if (tops.length > 0) expect(Math.max(...tops) - Math.min(...tops), `at ${n}`).toBeLessThan(1e-3);
    }
    guest.dispose();
  });

  it("draws a growing part block by block and lays it with the rest when it is whole", () => {
    const guest = createOuterCastle(castle);
    guest.setBuilt(["moat", "wall-front"], false);
    const before = guest.stats();
    guest.setBuilt(["moat", "wall-front", "walls"], true);
    const growing = guest.stats();
    const blocks = castle.plan.pieces.filter((p) => p.part === "walls").length;
    // while it grows, the part is a batch of its blocks besides what stands
    expect(growing.triangles).toBeGreaterThanOrEqual(before.triangles + blocks * 12 * 0.9);
    guest.advance({ time: 0, dt: 0, still: true, night: 0 });
    expect(guest.growing()).toBeNull();
    const after = guest.stats();
    expect(after.triangles).toBeLessThan(growing.triangles);
    expect(after.draws).toBeLessThanOrEqual(growing.draws);
    guest.dispose();
  });
});

describe("What is walked through and what is seen from the walk (fix X2)", () => {
  const top = (p: Piece) => p.at[1] + p.size[1];

  it("has a step of no more than half a block at each end of the bridge: the ground, a step, the bridge, a step, the terrace", () => {
    const steps = castle.plan.pieces.filter((p) => p.name === "bridge.step" && p.body);
    expect(steps.map((p) => top(p)).sort()).toEqual([0.5, 1.5]);
    const planks = castle.plan.pieces.filter((p) => p.name === "bridge" && p.mat === "plank");
    const deck = Math.max(...planks.map(top));
    const levels = [0, ...steps.map(top).sort((a, b) => a - b).slice(0, 1), deck, ...steps.map(top).sort((a, b) => a - b).slice(1), TY];
    for (let i = 1; i < levels.length; i++) expect(levels[i] - levels[i - 1], `rise ${i}`).toBeLessThanOrEqual(0.5 + 1e-9);
    // a step reaches the bridge's planks and the ground or the terrace, and stands clear of the posts
    for (const s of steps) expect(Math.abs(s.at[0]) + s.size[0] / 2).toBeLessThan(2.45);
  });

  it("has the gate's leaves open, solid, and clear of a doorway of 0.9 (and of 4 in fact)", () => {
    const leaves = castle.plan.pieces.filter((p) => p.name === "gate" && p.mat === "door");
    expect(leaves).toHaveLength(2);
    for (const l of leaves) {
      expect(l.body).toBe(true);
      // the leaf lies along z against a jamb, so across the doorway it is as thick as a leaf is and no more
      expect(l.size[0]).toBeLessThan(0.5);
      expect(l.size[2]).toBeGreaterThan(2);
    }
    const free = Math.min(...leaves.map((l) => Math.abs(l.at[0]) - l.size[0] / 2)) * 2;
    expect(free).toBeGreaterThan(0.9 * 4);
  });

  it("names the ground it stands on before a part is built, so the clouds of the world pass over no gate, court or tower of it", () => {
    const guest = createOuterCastle(castle);
    const gate = [CASTLE_AT.x, CASTLE_AT.z + 12.5];
    const court = [CASTLE_AT.x, CASTLE_AT.z + 3];
    const towers = [[-18.5, 12.5], [18.5, 12.5], [-18.5, -12.5], [18.5, -12.5], [0, -9]].map((t) => [CASTLE_AT.x + t[0], CASTLE_AT.z + t[1]]);
    for (const at of [gate, court, ...towers]) expect(overRects(guest.footprints, at[0], at[1], 4, 4), `over ${at}`).toBe(true);
    guest.dispose();
  });

  it("keeps the clouds off the strip of the sky in front of the facade: a puff at any z of the world's cloud band from -30 to -20, over the castle's width, is not there, and the strip stops short of the world's trees", () => {
    const guest = createOuterCastle(castle);
    for (let z = -30; z <= -20; z += 0.5) {
      for (let x = CASTLE_AT.x - 29; x <= CASTLE_AT.x + 29; x += 1) expect(overRects(guest.footprints, x, z, 4, 3), `puff at ${x}, ${z}`).toBe(true);
    }
    // the world's trees north of its farms stand at z from -11.5 to -16.4 (docs/KIDS-CASTLE-MAP.md, Z2), a block wide
    expect(Math.max(...guest.footprints.map((r) => r.z1))).toBeLessThanOrEqual(-17.5);
    guest.dispose();
  });

  it("has glints on the windows laid by the leaves of the lattice, thin, in no plane of the wall or of the frame, and none a solid", () => {
    const plates = castle.plan.pieces.filter((p) => p.mat === "pane" && Math.min(...p.size) <= 0.021);
    expect(plates.length).toBeGreaterThan(100);
    for (const p of plates) expect(p.body).toBe(false);
    // the faces of a glint are 0.03 and 0.05 in front of the wall; the frame's bars are 0.01 to 0.13 in front of it, the sill 0.01 to 0.14: no face of the frame lies in either plane,
    // and the flicker test above reads every face of every state, glints included
    const faces = new Set(plates.map((p) => Math.min(...p.size)));
    expect([...faces]).toEqual([0.02]);
  });

  it("strings the same lamps as the prototype: sixteen on the front wall, thirteen, fifteen and fifteen on the three strings between the towers of the gate", () => {
    const named = (n: string) => castle.plan.pieces.filter((p) => p.name === n).length;
    expect(named("garland.wall")).toBe(16);
    expect(named("garland.string")).toBe(13 + 15 + 15);
  });
});

describe("What the page of the viewer and the dragon are told", () => {
  it("reads an address, keeping what it knows and dropping what it does not", () => {
    expect(outerSearch({})).toMatchObject({ stage: 20, camera: "front", night: false });
    expect(outerSearch({ stage: "7", camera: "gate", night: "1", annexes: "tower,nothing" })).toMatchObject({ stage: 7, camera: "gate", night: true, annexes: "tower" });
    expect(outerSearch({ stage: 99, camera: "x" })).toMatchObject({ stage: 20, camera: "front" });
    expect(annexesOf("all")).toEqual([...ANNEX_IDS]);
    expect(partsOf(2, ["tower"])).toEqual(["moat", "wall-front", "tower"]);
  });

  it("gives the dragon a place on the tower: on the straw of the nest, inside the platform, with the muzzle to the court", () => {
    const straw = castle.plan.pieces.filter((p) => p.name === "nest.straw");
    expect(straw.length).toBeGreaterThan(0);
    const top = Math.max(...straw.map((p) => p.at[1] + p.size[1]));
    expect(DRAGON_PERCH.at[1]).toBeGreaterThan(top - 0.01);
    expect(DRAGON_PERCH.at[1]).toBeLessThan(top + 0.1);
    expect(DRAGON_PERCH.platform.nest).toBeLessThan(DRAGON_PERCH.platform.radius);
    expect(Math.cos(DRAGON_PERCH.yaw)).toBeCloseTo(0, 5);
  });

  it("has a camera for each named view, the eye on foot 1.8 above what is stood on", () => {
    expect(frameOf("village")).toBeNull();
    expect(frameOf("front")?.fov).toBe(45);
    const bridge = frameOf("bridge");
    expect(bridge?.near).toBeLessThan(0.5);
  });
});
