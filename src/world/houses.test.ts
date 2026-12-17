import { describe, expect, it } from "vitest";
import { MARGIN_X, MARGIN_Y, cameraFor, screenOf, type CameraName } from "./cameras";
import { HOUSE_A, HOUSE_B, VIEWS } from "./gallery";
import { buildHouse, housePicture, type HouseSpec } from "./houses";
import { plants } from "./layout";
import { MATERIALS } from "./materials";
import { makeRng } from "./rng";
import { countItems, describe as describePicture, extentOf, extraItems, yardOf, type BuildPart, type Item, type Picture, type Vec3 } from "./vocabulary";
import { YARD_MARGIN, blockedBy, spawnAnimals, stepAnimal, yardBlocked } from "./wander";

const SEEDS = 1000;
/** a tall phone, a phone with its panel, the world beside its panel at 1200, a wide screen */
const ASPECTS = [390 / 844, 390 / 350, 760 / 835, 1200 / 800, 1.8];
const BIG_HOUSE: HouseSpec = { width: 7, depth: 5, walls: "plaster", floor: "stone", roof: "roofBlue" };
const HOUSES: [string, HouseSpec][] = [
  ["5 by 3, stone", HOUSE_A],
  ["5 by 3, plaster", HOUSE_B],
  ["7 by 5", BIG_HOUSE],
];

/** the corners of what an item takes up, as the world sees it: a block is a unit, a box its size; the rest a thin pillar */
function corners(item: Item): Vec3[] {
  const size: Vec3 = item.kind === "box" || item.kind === "rail" ? item.size : item.kind === "slab" ? [0.92, 0.1, 0.92] : item.kind === "lamp" || item.kind === "post" || item.kind === "flower" ? [0.3, 1.4, 0.3] : [1, 1, 1];
  const out: Vec3[] = [];
  for (const dx of [-1, 1]) for (const dy of [-1, 1]) for (const dz of [-1, 1]) out.push([item.at[0] + (dx * size[0]) / 2, item.at[1] + (dy * size[1]) / 2, item.at[2] + (dz * size[2]) / 2]);
  return out;
}

describe("The parts of a building and what stands with them", () => {
  it("number every part, whatever its shape, and no extra; extras are not counted and grow with the part they stand along", () => {
    const parts: BuildPart[] = [
      { kind: "block", material: "stone", at: [0, 1, 0] },
      { kind: "slab", material: "pathTile", at: [1, 0.55, 0] },
      { kind: "box", material: "porch", at: [2, 0.75, 0], size: [1, 0.5, 1] },
      { kind: "flower", at: [3, 0], variety: 2 },
      { kind: "post", at: [4, 0] },
    ];
    const scene = describePicture([
      {
        word: "build",
        parts,
        placed: 1,
        building: 3,
        extras: [
          { along: 1, part: { kind: "block", material: "brick", at: [5, 1, 0] } },
          { along: 4, part: { kind: "box", material: "doorLeaf", at: [6, 2, 0], size: [1, 2, 0.2] } },
          { along: 0, part: { kind: "box", material: "flowerBox", at: [7, 1, 0], size: [1, 0.3, 0.3] } },
        ],
      },
    ]);
    const own = scene.items.filter((i) => !("extra" in i));
    expect(own.map((i) => ("num" in i ? i.num : "x"))).toEqual([undefined, 2, 3, 4]);
    // the last part is not built yet, and so its extra is not there; the extra of the second part grows with it, the one of the standing part stands
    const extras = extraItems(scene);
    expect(extras.map((i) => i.kind)).toEqual(["block", "box"]);
    expect(extras.every((i) => !("num" in i) || i.num === undefined)).toBe(true);
    const grown = extras.map((i) => ("order" in i ? i.order : "none"));
    expect(grown).toEqual([0, undefined]);
    expect(countItems(scene, "block")).toBe(1);
    expect(countItems(scene, "box")).toBe(1);
    expect(countItems(scene, "block", "brick")).toBe(0);
    expect(new Set(scene.items.map((i) => i.key)).size).toBe(scene.items.length);
  });

  it("give each kind of flower its own key and carry the kind, the first kind being the default", () => {
    const scene = describePicture([{ word: "decor", standing: true, flowers: [[0, 0], [0, 0, 0], [1, 0, 1], [2, 0, 2]] }]);
    const kinds = scene.items.map((i) => (i.kind === "flower" ? (i.variety ?? 0) : -1));
    expect(kinds).toEqual([0, 0, 1, 2]);
  });
});

describe("The fence and the decor that grows", () => {
  it("is posts a block apart, two rails between them, and no post and no rail at the gate", () => {
    for (let from = -9; from <= -2; from++) {
      for (let to = 2; to <= 9; to++) {
        for (let gate = from + 1; gate < to; gate++) {
          const scene = describePicture([{ word: "decor", standing: true, fence: { from: [from, 7], to: [to, 7], gate } }]);
          expect(countItems(scene, "post"), `${from} ${to} ${gate}`).toBe(to - from);
          expect(scene.items.some((i) => i.kind === "post" && i.at[0] === gate)).toBe(false);
          const rails = scene.items.filter((i) => i.kind === "rail");
          expect(rails.length).toBeLessThanOrEqual(4);
          for (const r of rails) if (r.kind === "rail") expect(Math.abs(r.at[0] - gate) >= 1 + r.size[0] / 2 - 1e-9 || r.size[0] === 0).toBe(true);
        }
      }
    }
    const alongZ = describePicture([{ word: "decor", standing: true, fence: { from: [3, -2], to: [3, 4] } }]);
    expect(countItems(alongZ, "post")).toBe(7);
    expect(alongZ.items.filter((i) => i.kind === "rail")).toHaveLength(2);
    expect(() => describePicture([{ word: "decor", fence: { from: [0, 0], to: [3, 4] } }])).toThrow(RangeError);
    expect(() => describePicture([{ word: "decor", fence: { from: [0, 0], to: [4, 0], gate: 9 } }])).toThrow(RangeError);
  });

  it("grows what is new a few at a time, unless it is told to stand, and carries the picture by `at`", () => {
    const words = { flowers: [[0, 0], [1, 0], [2, 0]] as [number, number][], lamps: [[3, 3]] as [number, number][], tiles: [[0, 4]] as [number, number][] };
    const grows = describePicture([{ word: "decor", ...words }]).items.map((i) => ("order" in i ? i.order : undefined));
    expect(grows.every((o) => o !== undefined)).toBe(true);
    expect(grows).toEqual([...grows].sort((a, b) => (a ?? 0) - (b ?? 0)));
    const stands = describePicture([{ word: "decor", ...words, standing: true }]).items.map((i) => ("order" in i ? i.order : undefined));
    expect(stands.every((o) => o === undefined)).toBe(true);
  });

  it("has a reward cat by day when it is asked for, and by night otherwise", () => {
    expect(describePicture([{ word: "finale", cat: [0, 3], night: false }]).night).toBe(false);
    expect(describePicture([{ word: "finale", cat: [0, 3] }]).night).toBe(true);
  });
});

describe("The houses of the new kind", () => {
  it("have every part the plan names, in the sizes it names: a floor of 15, rings of 11, 11 and 12, two layers of roof of 14, a ridge with the end logs and the chimney of 11, a garden of 12 (W10)", () => {
    expect(buildHouse(HOUSE_A).groups).toEqual([15, 11, 11, 12, 14, 14, 11, 12]);
    expect(buildHouse(BIG_HOUSE).groups.slice(0, 4)).toEqual([35, 19, 19, 20]);
  });

  it("have a facade that is the same either side of the door, the door in the middle, a window each side of it, the roof a block past the walls, and the extras standing with the second row", () => {
    for (const [name, spec] of HOUSES) {
      const house = buildHouse(spec);
      const scene = describePicture(housePicture(spec, false));
      const hw = (spec.width - 1) / 2;
      const hd = (spec.depth - 1) / 2;
      const front = scene.items.filter((i): i is Extract<Item, { kind: "block" }> => i.kind === "block" && i.at[2] === hd && (i.material === "window" || i.at[1] === 3));
      // the door cell is open in both rows of walls, and a window stands at each side of it, mirrored
      expect(front.some((i) => i.at[0] === 0), name).toBe(false);
      const windows = front.filter((i) => i.material === "window").map((i) => i.at[0]).sort((a, b) => a - b);
      expect(windows, name).toEqual(windows.map((x) => -x).sort((a, b) => a - b));
      expect(windows.length, name).toBe(2);
      const door = extraItems(scene).find((i) => i.kind === "box" && i.material === "doorLeaf");
      expect(door?.at[0], name).toBe(0);
      expect(door?.kind === "box" ? door.size[1] : 0, name).toBe(2);
      expect(extraItems(scene).filter((i) => i.kind === "box" && i.material === "flowerBox").map((i) => i.at[0]).sort(), name).toEqual(windows.map((x) => x).sort());
      expect(extraItems(scene).some((i) => i.kind === "box" && i.material === "porch"), name).toBe(true);
      // the roof stands out past the walls: farther along x, and farther along z, than any wall block
      const roof = scene.items.filter((i) => i.kind === "block" && i.material === spec.roof);
      expect(Math.max(...roof.map((i) => i.at[0])), name).toBe(hw + 1);
      expect(Math.min(...roof.map((i) => i.at[0])), name).toBe(-(hw + 1));
      expect(Math.max(...roof.map((i) => i.at[2])), name).toBe(hd + 1);
      expect(Math.min(...roof.map((i) => i.at[2])), name).toBe(-(hd + 1));
      // the logs stand at the four corners, the belt over the door as well
      for (const [x, z] of [[hw, hd], [-hw, hd], [hw, -hd], [-hw, -hd]]) expect(scene.items.some((i) => i.kind === "block" && i.material === "log" && i.at[0] === x && i.at[2] === z && i.at[1] === 2), name).toBe(true);
      expect(scene.items.some((i) => i.kind === "block" && i.material === "log" && i.at[0] === 0 && i.at[2] === hd && i.at[1] === 4), name).toBe(true);
      // the walls are of the material the plan says and no other, apart from the logs and windows
      const wallMaterials = new Set(scene.items.filter((i) => i.kind === "block" && i.at[1] >= 2 && i.at[1] <= 3).map((i) => (i.kind === "block" ? i.material : "")));
      expect([...wallMaterials].sort(), name).toEqual([spec.walls, "log", "window"].sort());
      expect(house.extras.every((e) => e.along < house.parts.length), name).toBe(true);
      expect(extraItems(scene).length, name).toBe(4);
    }
  });

  it("use the new materials, each in a place where it can be seen", () => {
    const used = new Set<string>();
    for (const [, spec] of HOUSES) {
      for (const item of describePicture(housePicture(spec, true)).items) {
        if ("material" in item && item.material) used.add(item.material);
      }
    }
    for (const material of ["plaster", "doorLeaf", "pathTile", "brick", "flowerBox", "porch"] as const) expect(used.has(material), material).toBe(true);
    expect(MATERIALS).toContain("blossom");
  });

  it("have a path, a fence with a gate, lamps and the cat in the gallery's houses, and the night only in the night view", () => {
    for (const id of ["house-a", "house-b", "house-night"] as const) {
      const scene = describePicture(VIEWS[id].picture);
      expect(countItems(scene, "slab", "pathTile"), id).toBe(4);
      expect(scene.items.some((i) => i.kind === "rail"), id).toBe(true);
      expect(countItems(scene, "lamp"), id).toBe(2);
      expect(scene.night, id).toBe(id === "house-night");
      expect(countItems(scene, "reward"), id).toBe(id === "house-night" ? 1 : 0);
    }
  });

  it("stay in the picture of the house camera and of the village camera, whole, on every width, for the house of 5 by 3 and the house of 7 by 5 (W10)", () => {
    const problems: string[] = [];
    for (const [name, spec] of HOUSES) {
      const pictures: Picture[] = [housePicture(spec, false), housePicture(spec, true)];
      for (const picture of pictures) {
        const named = extentOf(picture);
        const items = describePicture(picture).items;
        for (const camera of ["house", "village"] as CameraName[]) {
          for (const aspect of ASPECTS) {
            const screen = screenOf(cameraFor(camera, aspect, named), aspect, 1);
            for (const item of items) {
              for (const at of corners(item)) {
                const spot = screen(at);
                const across = spot ? spot.x / aspect : -1;
                if (!spot || across < MARGIN_X - 1e-6 || across > 1 - MARGIN_X + 1e-6 || spot.y < MARGIN_Y - 1e-6 || spot.y > 1 - MARGIN_Y + 1e-6) problems.push(`${name} ${camera} ${aspect.toFixed(2)} ${item.kind} ${at.map((v) => v.toFixed(1)).join(",")}`);
              }
            }
          }
        }
      }
    }
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it("are inside the box the picture names, and the box is what the camera holds", () => {
    for (const [name, spec] of HOUSES) {
      const picture = housePicture(spec, true);
      const box = extentOf(picture);
      expect(box, name).not.toBeNull();
      if (!box) continue;
      for (const item of describePicture(picture).items) {
        for (const at of corners(item)) {
          expect(at[0], `${name} ${item.kind}`).toBeGreaterThanOrEqual(box.x[0] - 1e-6);
          expect(at[0], `${name} ${item.kind}`).toBeLessThanOrEqual(box.x[1] + 1e-6);
          expect(at[2], `${name} ${item.kind}`).toBeGreaterThanOrEqual(box.z[0] - 1e-6);
          expect(at[2], `${name} ${item.kind}`).toBeLessThanOrEqual(box.z[1] + 1e-6);
        }
      }
    }
  });
});

describe("The yard", () => {
  it("is everything the picture names, with a block to spare: the walls and roof, the garden, the path, the fence, the lamps, the cat", () => {
    for (const [name, spec] of HOUSES) {
      const picture = housePicture(spec, true);
      const yard = yardOf(picture, YARD_MARGIN);
      expect(yard, name).not.toBeNull();
      if (!yard) continue;
      const inside = yardBlocked(yard);
      for (const item of describePicture(picture).items) {
        expect(inside(item.at[0], item.at[2]), `${name} ${item.kind} ${item.at}`).toBe(true);
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) expect(inside(item.at[0] + dx * YARD_MARGIN * 0.9, item.at[2] + dz * YARD_MARGIN * 0.9), `${name} ${item.kind}`).toBe(true);
      }
    }
    expect(yardOf([{ word: "frame10", frame: 0, filled: 3, material: "stone" }], YARD_MARGIN)).toBeNull();
  });

  it("is never entered by an animal, on any seed, with a house of either size standing (W10)", () => {
    const problems: string[] = [];
    for (const [name, spec] of HOUSES) {
      const yard = yardOf(housePicture(spec, true), YARD_MARGIN);
      const inYard = yardBlocked(yard);
      for (let seed = 0; seed < SEEDS; seed += 4) {
        const blocked = blockedBy(plants(seed), inYard);
        const rng = makeRng(seed);
        let animals = spawnAnimals(seed, blocked);
        for (let step = 0; step < 300; step++) {
          animals = animals.map((a) => stepAnimal(a, 0.05, rng, blocked));
          for (const a of animals) if (inYard(a.x, a.z)) problems.push(`${name} ${seed} ${step}`);
        }
      }
    }
    expect(problems.slice(0, 5)).toEqual([]);
  });
});
