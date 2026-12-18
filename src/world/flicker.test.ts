import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { CAMERA_NAMES, DEPTH_BITS, FAR, MIN_GAP, NEAR, THIN_BOOST_MOST, THIN_PIXELS, cameraFor, depthStep, makeProjector, thinBoost } from "./cameras";
import { VIEWS } from "./gallery";
import { buildHouse, housePicture, type HouseSpec } from "./houses";
import { makeRng } from "./rng";
import { BUNNY, THIN_LEAST, flowerParts, wildParts, type Part } from "./shapes";
import { boxesOf, highlightBoxes, type Solid } from "./solids";
import { bushShape } from "./bush";
import { plantFootprints, plants, treeBlocks, visiblePlants } from "./layout";
import { clouds, drift } from "./sky";
import { YARD_MARGIN } from "./wander";
import { FAR_PLANE_DROP, textureOf } from "./view";
import { FLOWER_VARIETIES, GROUND_TOP, RAIL_THICK, describe as describePicture, extentOf, yardOf, type Picture, type Vec2 } from "./vocabulary";

/** the sizes of the pages the village camera is looked through: the world over its panel at 390, and a tall phone */
const PHONES: readonly (readonly [number, number])[] = [
  [390, 350],
  [390, 844],
];
const SPECS: HouseSpec[] = [
  { width: 5, depth: 3, walls: "stone", floor: "planks", roof: "roofPink" },
  { width: 7, depth: 5, walls: "plaster", floor: "stone", roof: "roofBlue" },
  { width: 5, depth: 5, walls: "stone", floor: "planks", roof: "roofBlue" },
  { width: 7, depth: 3, walls: "plaster", floor: "stone", roof: "roofPink" },
];
const AXES = [0, 1, 2] as const;
const OVERLAP = 1e-6;

/** a house with its yard put at a place, the way a village puts two on its plots */
function houseAt(spec: HouseSpec, at: Vec2, night: boolean): Picture {
  const house = buildHouse(spec);
  return [
    { word: "build", parts: house.parts, extras: house.extras, placed: house.parts.length, building: 0, at },
    { ...house.yard, at },
    ...(night ? [{ word: "finale" as const, cat: house.cat, at }] : []),
  ];
}

const villages: Picture[] = [
  [...houseAt(SPECS[0], [-9, 0], false), ...houseAt(SPECS[1], [9, 0], true)],
  [...houseAt(SPECS[2], [-10, 1], true), ...houseAt(SPECS[3], [10, 1], false)],
];

const pictures: [string, Picture][] = [
  ...SPECS.flatMap((spec, i): [string, Picture][] => [
    [`house ${spec.width}x${spec.depth} day`, housePicture(spec, false)],
    [`house ${spec.width}x${spec.depth} night ${i}`, housePicture(spec, true)],
  ]),
  ...villages.map((v, i): [string, Picture] => [`village ${i}`, v]),
  ...Object.entries(VIEWS).map(([id, view]): [string, Picture] => [`gallery ${id}`, view.picture]),
  ["frames and lid", [{ word: "frame10", frame: 0, filled: 10, material: "stone" }, { word: "frame10", frame: 1, filled: 6, material: "planks" }, { word: "lid", over: { frame: 0 } }, { word: "chest", at: [-3, 6] }, { word: "pile", count: 6, material: "earth" }]],
  ["rows with a gap", [{ word: "rows", rows: 4, perRow: 7, materials: ["stone", "planks"], gap: 0.4 }, { word: "lid", over: { rows: 4, perRow: 7, upTo: 3, gap: 0.4 } }]],
];

type Owned = Solid & { owner: string };

function solidsOf(picture: Picture): Owned[] {
  return describePicture(picture).items.flatMap((item) => boxesOf(item).map((s) => ({ ...s, owner: item.key })));
}

/** two faces of a pair of boxes that look the same way, lie closer than the depth buffer can tell apart and cover a common area: they flicker */
function flickering(a: Solid, b: Solid, undersides = true): string | null {
  for (const axis of AXES) {
    const others = AXES.filter((x) => x !== axis);
    const overlap = others.every((o) => Math.min(a.max[o], b.max[o]) - Math.max(a.min[o], b.min[o]) > OVERLAP);
    if (!overlap) continue;
    for (const [pa, pb, sign] of [[a.max[axis], b.max[axis], "+"], [a.min[axis], b.min[axis], "-"]] as const) {
      // the faces on the underside of what stands on the ground are under the ground and are never seen
      if (axis === 1 && sign === "-" && (pa <= GROUND_TOP + MIN_GAP || !undersides)) continue;
      if (Math.abs(pa - pb) < MIN_GAP) return `axis ${axis} ${sign}: ${pa} and ${pb}`;
    }
  }
  return null;
}

/** the boxes the plants a picture leaves are drawn as: the blocks of the trees, and the lumps and small flowers of the bushes */
function plantSolids(picture: Picture, seed: number): Owned[] {
  const named = yardOf(picture, YARD_MARGIN);
  const set = visiblePlants(plants(seed), named);
  const box = (name: string, at: readonly [number, number, number], size: readonly [number, number, number]): Owned => ({
    owner: name,
    min: [at[0] - size[0] / 2, at[1] - size[1] / 2, at[2] - size[2] / 2],
    max: [at[0] + size[0] / 2, at[1] + size[1] / 2, at[2] + size[2] / 2],
  });
  const trees = set.trees.flatMap((t) => treeBlocks(t).map((b) => box(b.key, b.at, [1, 1, 1])));
  const bushes = set.bushes.flatMap((b) => {
    const shape = bushShape(b.at, b.tall);
    return [...shape.leaves.map((l, i) => box(`bush ${b.at}:${i}`, [b.at[0] + l.at[0], GROUND_TOP + l.at[1], b.at[1] + l.at[2]], l.size)), ...shape.dots.map((d, i) => box(`dot ${b.at}:${i}`, [b.at[0] + d.at[0], GROUND_TOP + d.at[1], b.at[1] + d.at[2]], [d.size, d.size, d.size]))];
  });
  return [...trees, ...bushes];
}

/** the clouds at a time, as boxes */
function cloudSolids(time: number): Owned[] {
  return clouds(7).flatMap((c, k) => c.boxes.map((b, i): Owned => {
    const at: [number, number, number] = [drift(c.x, time) + b.dx, c.y + b.dy, c.z + b.dz];
    return { owner: `cloud ${k}:${i}`, min: [at[0] - b.w / 2, at[1] - b.h / 2, at[2] - b.d / 2], max: [at[0] + b.w / 2, at[1] + b.h / 2, at[2] + b.d / 2] };
  }));
}

describe("The world does not flicker: the whole scene (the green in a roof)", () => {
  const built = [...villages, VIEWS.plots.picture, VIEWS["village-night"].picture, ...SPECS.map((s) => housePicture(s, true))];

  it("has no block of a tree or a bush, and no lump of one, inside the ground a picture names with a block's margin, on a hundred worlds and every village and house built", () => {
    for (let seed = 0; seed < 100; seed++) {
      for (const picture of built) {
        const named = yardOf(picture, YARD_MARGIN);
        expect(named).not.toBeNull();
        if (!named) continue;
        for (const s of plantSolids(picture, seed)) {
          const inside = s.min[0] < named.x1 && s.max[0] > named.x0 && s.min[2] < named.z1 && s.max[2] > named.z0;
          expect(inside, `${seed} ${s.owner}`).toBe(false);
        }
      }
    }
  });

  it("has no leaf of the world drawn in a roof: with the plants, the clouds and the houses together, no two faces in one plane cover one area", () => {
    for (const [index, picture] of built.entries()) {
      const everything = [...solidsOf(picture), ...plantSolids(picture, 7), ...cloudSolids(0), ...cloudSolids(60)];
      for (let i = 0; i < everything.length; i++) {
        for (let j = i + 1; j < everything.length; j++) {
          // the underside of a lump of a bush or a cloud is above the camera's eye never: the cameras look down from higher than the plants
          const bothPlants = /^(bush|dot|cloud)/.test(everything[i].owner) && /^(bush|dot|cloud)/.test(everything[j].owner);
          expect(flickering(everything[i], everything[j], !bothPlants), `${index}: ${everything[i].owner} with ${everything[j].owner}`).toBeNull();
        }
      }
    }
  });

  it("makes every bush, wherever it stands and tall or low, of lumps and flowers none of which has a face in the plane of another's", () => {
    const rng = makeRng(77);
    for (let n = 0; n < 1000; n++) {
      const at: Vec2 = [Math.round((rng() - 0.5) * 36), Math.round((rng() - 0.5) * 36)];
      const shape = bushShape(at, rng() < 0.5);
      const boxes: Solid[] = [...shape.leaves.map((l) => ({ at: l.at, size: l.size })), ...shape.dots.map((d) => ({ at: d.at, size: [d.size, d.size, d.size] as const }))].map(({ at: c, size }) => ({
        min: [c[0] - size[0] / 2, c[1] - size[1] / 2, c[2] - size[2] / 2],
        max: [c[0] + size[0] / 2, c[1] + size[1] / 2, c[2] + size[2] / 2],
      }));
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(flickering(boxes[i], boxes[j], false), `${at} ${i} ${j}`).toBeNull();
    }
  });

  it("had a tree through the house before: without leaving out the plants of the named ground, some world has a plant in a village's yard", () => {
    let inside = 0;
    for (let seed = 0; seed < 100; seed++) {
      const named = yardOf(villages[0], YARD_MARGIN);
      if (!named) continue;
      const all = plants(seed);
      inside += [...all.trees, ...all.bushes].filter((p) => plantFootprints(p).some((f) => f.x0 < named.x1 && f.x1 > named.x0 && f.z0 < named.z1 && f.z1 > named.z0)).length;
    }
    expect(inside).toBeGreaterThan(0);
  });
});

describe("The world does not flicker: textures", () => {
  it("shrinks every texture through levels of detail with smoothing between them, keeps its pixels sharp when near, and takes the card's anisotropy", () => {
    for (const id of ["grass.top", "grass.cap", "stone", "planks", "leaves", "roofPink", "pathTile", "window", "flowerBox.top"]) {
      const texture = textureOf(id, 8);
      expect(texture.magFilter, id).toBe(THREE.NearestFilter);
      expect(texture.minFilter, id).toBe(THREE.LinearMipmapLinearFilter);
      expect(texture.generateMipmaps, id).toBe(true);
      expect(texture.anisotropy, id).toBe(8);
    }
  });
});

describe("The world does not flicker: planes", () => {
  it("has no two faces of the things of a scene that look the same way, lie in one plane (nearer than the depth buffer tells apart) and cover a common area, in any house, village, frame or plot", () => {
    for (const [name, picture] of pictures) {
      const solids = solidsOf(picture);
      for (let i = 0; i < solids.length; i++) {
        for (let j = i + 1; j < solids.length; j++) {
          const problem = flickering(solids[i], solids[j]);
          expect(problem, `${name}: ${solids[i].owner} with ${solids[j].owner}`).toBeNull();
        }
      }
    }
  });

  it("has no top face of a thing within a depth step of the top of the ground, which the tiles of the ground draw", () => {
    for (const [name, picture] of pictures) {
      for (const solid of solidsOf(picture)) {
        // a face that lies on the ground and looks up would be the ground's own plane
        expect(Math.abs(solid.max[1] - GROUND_TOP) < MIN_GAP, `${name}: ${solid.owner}`).toBe(false);
      }
    }
  });

  it("keeps the frame of a cell the page points at clear of the plates, the lawn and the blocks, on every cell of the place of the lesson", () => {
    const placed = solidsOf(villages[0]).concat(solidsOf(housePicture(SPECS[0], true)));
    const rng = makeRng(31);
    for (let n = 0; n < 1000; n++) {
      const cell: [number, number] = [Math.round((rng() - 0.5) * 20), Math.round((rng() - 0.5) * 12)];
      for (const bar of highlightBoxes({ cell, tone: "good" })) {
        for (const solid of placed) expect(flickering(bar, solid), `${cell} with ${solid.owner}`).toBeNull();
      }
    }
  });

  it("lays the plain under the platform lower than the depth buffer can mistake on the farthest camera of every kind", () => {
    const wholeVillage = { x: [-18, 18], y: [0.5, 9], z: [-6, 12] } as const;
    const far = Math.max(...CAMERA_NAMES.flatMap((name) => [null, wholeVillage].map((named) => cameraFor(name, 390 / 844, named).maxDistance + 10)));
    expect(depthStep(far)).toBeLessThan(FAR_PLANE_DROP / 2);
    expect(depthStep(far)).toBeLessThan(MIN_GAP / 2);
  });
});

describe("The world does not flicker: the depth buffer", () => {
  it("has a near plane of half a block at least and a far plane no farther than the sky needs, so the depth is fine where the blocks are", () => {
    expect(NEAR).toBeGreaterThanOrEqual(0.5);
    expect(FAR).toBeLessThanOrEqual(700);
    expect(DEPTH_BITS).toBeGreaterThanOrEqual(24);
  });

  it("tells two faces a hundredth apart apart at the farthest the village camera is, even when the child has pulled it back as far as it goes, with and without a building", () => {
    for (const [width, height] of PHONES) {
      for (const named of [null, { x: [-18, 18], y: [0.5, 9], z: [-6, 12] } as const]) {
        const pose = cameraFor("village", width / height, named);
        expect(depthStep(pose.maxDistance + 10), `${width}x${height}`).toBeLessThan(MIN_GAP / 2);
      }
    }
  });
});

describe("The world does not flicker: thin things", () => {
  const boxMin = (parts: readonly Part[]) => parts.map((p) => Math.min(p[0], p[1], p[2]));

  it("makes every part of every flower, wild or planted, and every rail, at least a pixel and a half across on the village camera at the width of a phone", () => {
    for (const [width, height] of PHONES) {
      for (const picture of [...villages, VIEWS["village-day"].picture, VIEWS.plots.picture]) {
        const pose = cameraFor("village", width / height, extentOf(picture, "standing"));
        const perBlock = (makeProjector(pose, width, height)(pose.target, 1)?.r ?? 0) * 2;
        expect(perBlock, `${width}x${height}`).toBeGreaterThan(0);
        const boost = thinBoost(perBlock);
        expect(boost, `${width}x${height}`).toBeLessThanOrEqual(THIN_BOOST_MOST);
        expect(boost * THIN_LEAST * perBlock, `${width}x${height} parts`).toBeGreaterThanOrEqual(THIN_PIXELS);
        expect(boost * RAIL_THICK * perBlock, `${width}x${height} rails`).toBeGreaterThanOrEqual(THIN_PIXELS);
      }
    }
  });

  it("has no flower part thinner than the thinnest thing, and the rabbit's body is no thin thing", () => {
    for (const variety of FLOWER_VARIETIES) {
      for (const least of [...boxMin(flowerParts(variety)), ...boxMin(wildParts(variety))]) expect(least).toBeGreaterThanOrEqual(THIN_LEAST);
    }
    expect(Math.min(...BUNNY.slice(0, 4).map((p) => Math.min(p[0], p[2])))).toBeGreaterThanOrEqual(0.08);
    for (const item of villages.flatMap((v) => describePicture(v).items)) if (item.kind === "rail") expect(Math.min(...item.size)).toBeGreaterThanOrEqual(THIN_LEAST);
  });
});

describe("The world does not flicker: the picture changes", () => {
  it("keeps the key of every thing that stays when the picture goes on one step (a block more, a row more, a part of a house more, a decoration more)", () => {
    const rng = makeRng(8);
    const house = buildHouse(SPECS[1]);
    for (let n = 0; n < 1000; n++) {
      const filled = Math.floor(rng() * 10);
      const rows = 1 + Math.floor(rng() * 5);
      const gap = rng() * 2;
      const placed = Math.floor(rng() * (house.parts.length - 2));
      const kinds: [Picture, Picture][] = [
        [[{ word: "frame10", frame: 0, filled, material: "stone" }], [{ word: "frame10", frame: 0, filled: filled + 1, material: "stone", grow: filled }]],
        [[{ word: "rows", rows, perRow: 5, materials: ["stone", "planks"], gap }], [{ word: "rows", rows, perRow: 5, materials: ["stone", "planks"], gap, grow: 0 }]],
        [
          [{ word: "build", parts: house.parts, extras: house.extras, placed, building: 0 }],
          [{ word: "build", parts: house.parts, extras: house.extras, placed, building: 2 }],
        ],
      ];
      for (const [before, after] of kinds) {
        const kept = new Set(describePicture(after).items.map((i) => i.key));
        for (const item of describePicture(before).items) expect(kept.has(item.key), `${n} ${item.key}`).toBe(true);
      }
    }
  });
});

describe("The world does not flicker: the drawing", () => {
  const sources = import.meta.glob<string>(["./view.ts", "./World.tsx"], { query: "?raw", import: "default", eager: true });
  const view = sources["./view.ts"].replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
  const component = sources["./World.tsx"].replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

  it("draws the scene in one place only, and no other function of the view draws it", () => {
    expect(view.match(/renderer\.render\(/g)?.length).toBe(1);
    expect(view).not.toMatch(/addEventListener\("change", draw\)/);
    expect(view.match(/\bdraw\(\)/g)?.length).toBeLessThanOrEqual(3);
  });

  it("makes the canvas again only when its whole size has changed, and draws in the same tick", () => {
    expect(view).toMatch(/Math\.round\(width\)/);
    expect(view).toMatch(/w === sizeW && h === sizeH/);
    expect(view.match(/renderer\.setSize\(/g)?.length).toBe(1);
  });

  it("does not draw the page's component again on a tick: the world takes the story's state and not its time", () => {
    expect(component).toMatch(/useStoryPlaying/);
    expect(component).not.toMatch(/useStoryClock/);
    expect(component).not.toMatch(/\.frame\(/);
  });

  it("does not bring a reward cat in again when the picture goes on and it stays, and skips what stands unchanged", () => {
    expect(view).toMatch(/known\.has\(r\.key\)/);
  });
});
