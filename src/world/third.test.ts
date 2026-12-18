import { describe, expect, it } from "vitest";
import { CAMERA_NAMES, cameraFor, screenOf } from "./cameras";
import { doorLampAt, lightAt } from "./daylight";
import { VIEWS } from "./gallery";
import { buildHouse, type HouseSpec } from "./houses";
import { GLOW_CLEAR, GLOW_FADE, GLOW_HOLD, GROW, LEAVE_PAUSE, LIFE, STAGGER, glowAt, tagsOf } from "./labels";
import { ACTION_ZONE, corridor, distanceOutside } from "./layout";
import { makeRng } from "./rng";
import { HIGHLIGHT_BAR, HIGHLIGHT_HEIGHT, highlightBoxes } from "./solids";
import { FRAME_PLACES, GROUND_TOP, ROW_GAP_MOST, describe as describePicture, extentOf, framePlace, leaveWaves, sameTap, type Picture, type Tap, type Vec3 } from "./vocabulary";

const SEEDS = 1000;
const SPEC: HouseSpec = { width: 5, depth: 3, walls: "stone", floor: "planks", roof: "roofPink" };
const WIDE: HouseSpec = { width: 7, depth: 5, walls: "plaster", floor: "stone", roof: "roofBlue" };
/** the pictures the world really has: the world beside its panel at 1200, over its panel at 390 */
const PAGES: readonly number[] = [760 / 835, 390 / 350];

function houseSteps(spec: HouseSpec, placed: number, building: number): Picture {
  const house = buildHouse(spec);
  return [{ word: "build", parts: house.parts, extras: house.extras, placed, building }];
}

describe("The house camera (item 7)", () => {
  it("holds, on the first step, the little that stands and not the whole yard to come, so the house fills much more of the picture", () => {
    for (const aspect of PAGES) {
      const first = cameraFor("house", aspect, extentOf(houseSteps(SPEC, 0, 1), "standing"));
      const whole = cameraFor("house", aspect, extentOf(houseSteps(SPEC, 0, 1), "named"));
      const old = cameraFor("house", aspect, null);
      expect(first.distance, `${aspect}`).toBeLessThan(old.distance);
      expect(first.distance, `${aspect}`).toBeLessThan(whole.distance);
    }
  });

  it("holds all that stands, with room round it, on every step of the building", () => {
    const house = buildHouse(WIDE);
    for (const aspect of PAGES) {
      for (let placed = 1; placed <= house.parts.length; placed += 7) {
        const named = extentOf(houseSteps(WIDE, placed - 1, 1), "standing");
        expect(named).not.toBeNull();
        if (!named) continue;
        const screen = screenOf(cameraFor("house", aspect, named), aspect, 1);
        for (const x of named.x) for (const y of named.y) for (const z of named.z) {
          const spot = screen([x, y, z]);
          expect(spot, `${aspect} ${placed}`).not.toBeNull();
          if (!spot) continue;
          expect(spot.x / aspect).toBeGreaterThan(0);
          expect(spot.x / aspect).toBeLessThan(1);
          expect(spot.y).toBeGreaterThan(0);
          expect(spot.y).toBeLessThan(1);
        }
      }
    }
  });

  it("names what stands now, a part going up counted, and not the parts and the extras that are still to come", () => {
    const house = buildHouse(SPEC);
    const few = extentOf(houseSteps(SPEC, 3, 2), "standing");
    const all = extentOf(houseSteps(SPEC, 3, 2), "named");
    expect(few && all).toBeTruthy();
    if (few && all) {
      expect(few.y[1]).toBeLessThan(all.y[1]);
      expect(few.x[1] - few.x[0]).toBeLessThanOrEqual(all.x[1] - all.x[0]);
    }
    const full = extentOf(houseSteps(SPEC, house.parts.length, 0), "standing");
    expect(full).toEqual(extentOf(houseSteps(SPEC, house.parts.length, 0), "named"));
  });
});

describe("The village camera (item 7)", () => {
  /** the projected width, as a share of the picture's width, of the plots of a village */
  function share(picture: Picture, aspect: number): number {
    const screen = screenOf(cameraFor("village", aspect, extentOf(picture, "standing")), aspect, 1);
    const xs: number[] = [];
    for (const word of picture) {
      if (word.word !== "plot") continue;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const spot = screen([word.at[0] + (sx * word.size[0]) / 2, GROUND_TOP, word.at[1] + (sz * word.size[1]) / 2]);
          if (spot) xs.push(spot.x / aspect);
        }
      }
    }
    return Math.max(...xs) - Math.min(...xs);
  }

  it("makes the plots fill at least two thirds of the width of the picture, at 1200 and at 390, for a village of three plots, of five, and the gallery's (two plots are too little to fill the height of a picture as wide as it is tall)", () => {
    const plot = (id: string, x: number): Picture[number] => ({ word: "plot", at: [x, 2], size: [5, 5], id, state: "empty" });
    const villages: Picture[] = [[plot("a", -6), plot("b", 0), plot("c", 6)], [plot("a", -12), plot("b", -6), plot("c", 0), plot("d", 6), plot("e", 12)], VIEWS.plots.picture];
    for (const aspect of PAGES) villages.forEach((picture, i) => expect(share(picture, aspect), `${aspect} village ${i}`).toBeGreaterThanOrEqual(2 / 3));
  });
});

describe("The camera and the trees", () => {
  it("stands, with the widest box a picture may name, inside the ground between the cameras and the place that the trees keep clear", () => {
    const hull = corridor();
    const box = { x: [ACTION_ZONE.x0, ACTION_ZONE.x1], y: [0.5, 9], z: [ACTION_ZONE.z0, ACTION_ZONE.z1] } as const;
    for (const name of CAMERA_NAMES.filter((n) => n === "house" || n === "village")) {
      for (const aspect of [0.45, 1.8]) {
        const pose = cameraFor(name, aspect, box);
        expect(distanceOutside([pose.position[0], pose.position[2]], hull), `${name} ${aspect}`).toBe(0);
      }
    }
  });
});

describe("The night (item 9)", () => {
  it("is much darker than the day on the ground and the house, and its light is blue, while the windows and the lamps glow warm", () => {
    const day = lightAt(0);
    const night = lightAt(1);
    expect(night.ambient).toBeLessThanOrEqual(0.25);
    expect(night.ambient).toBeLessThan(day.ambient / 2.5);
    expect(night.sun).toBeLessThanOrEqual(0.1);
    expect(night.glow).toBeGreaterThanOrEqual(1);
    expect(night.lampGlow).toBeGreaterThanOrEqual(1.5);
    expect(night.lamp).toBeGreaterThanOrEqual(3);
    expect(night.ambientColour & 255).toBeGreaterThan((night.ambientColour >> 16) & 255);
    expect(day.ambientColour).toBe(0xffffff);
  });

  it("puts the light of the door in front of the door of the picture, and a place of its own where there is none", () => {
    const fallback: Vec3 = [0, 2.2, 3.2];
    const house = buildHouse(WIDE);
    const none = describePicture([{ word: "build", parts: house.parts, extras: house.extras, placed: 0, building: 0 }]).items;
    expect(doorLampAt(none, fallback)).toEqual(fallback);
    const built = describePicture([{ word: "build", parts: house.parts, extras: house.extras, placed: house.parts.length, building: 0, at: [4, 0] }]).items;
    const door = built.find((i) => i.kind === "box" && i.material === "doorLeaf");
    expect(door).toBeDefined();
    const at = doorLampAt(built, fallback);
    expect(at[0]).toBe(4);
    expect(at[2]).toBeGreaterThan(door?.at[2] ?? 0);
  });
});

describe("Blocks just set (item 8)", () => {
  it("glow while they grow and for two seconds more, then go out, and with less motion stay marked", () => {
    const born = 3;
    expect(glowAt(born, born - 0.1)).toBe(0);
    expect(glowAt(born, born + GROW)).toBeCloseTo(GLOW_CLEAR, 5);
    expect(glowAt(born, born + GROW + GLOW_HOLD - GLOW_FADE)).toBeCloseTo(GLOW_CLEAR, 5);
    expect(glowAt(born, born + GROW + GLOW_HOLD - GLOW_FADE / 2)).toBeCloseTo(GLOW_CLEAR / 2, 5);
    expect(glowAt(born, born + GROW + GLOW_HOLD + 0.01)).toBe(0);
    expect(glowAt(born, born + 100, true)).toBe(GLOW_CLEAR);
    expect(GLOW_HOLD).toBeGreaterThanOrEqual(2);
    expect(STAGGER).toBeGreaterThan(0);
  });
});

describe("Leaving in two goes (item 11)", () => {
  it("marks the blocks of the places named, with the material the word gives that place, and nothing else", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const rng = makeRng(seed);
      const frame: 0 | 1 = rng() < 0.5 ? 0 : 1;
      const filled = 1 + Math.floor(rng() * FRAME_PLACES);
      const places = Array.from({ length: FRAME_PLACES }, (_, i) => i);
      const marked = places.filter(() => rng() < 0.3);
      const first = places.filter(() => rng() < 0.4);
      const before: Picture = [{ word: "frame10", frame, filled: FRAME_PLACES, material: "stone", marked: { places: marked, material: "earth" } }];
      const after: Picture = [{ word: "frame10", frame, filled, material: "stone", marked: { places: marked, material: "earth" }, leave: { first } }];
      const old = describePicture(before).items.filter((i) => i.kind === "block");
      const keys = describePicture(after).leaveFirst;
      expect(keys.size, `${seed}`).toBe(first.length);
      for (const place of first) {
        const [x, z] = framePlace(frame, place);
        expect(old.some((i) => keys.has(i.key) && i.at[0] === x && i.at[2] === z), `${seed} ${place}`).toBe(true);
      }
    }
  });

  it("leaves the picture as it was when a frame names no order, and takes keys as they are given", () => {
    expect(describePicture([{ word: "frame10", frame: 0, filled: 4, material: "stone" }]).leaveFirst.size).toBe(0);
    expect(describePicture([{ word: "frame10", frame: 0, filled: 4, material: "stone", leave: { first: ["block:stone:1,1,1"] } }]).leaveFirst.has("block:stone:1,1,1")).toBe(true);
    expect(() => describePicture([{ word: "frame10", frame: 0, filled: 4, material: "stone", leave: { first: [10] } }])).toThrow(RangeError);
  });

  it("tells those that go first from the rest, with none lost and none twice, and there is a pause between the goes", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const rng = makeRng(seed);
      const going = Array.from({ length: Math.floor(rng() * 20) }, (_, i) => ({ key: `k${i}` }));
      const first = new Set(going.filter(() => rng() < 0.5).map((g) => g.key));
      const waves = leaveWaves(going, first);
      expect(waves.first.length + waves.later.length).toBe(going.length);
      expect(waves.first.every((g) => first.has(g.key))).toBe(true);
      expect(waves.later.every((g) => !first.has(g.key))).toBe(true);
    }
    expect(LEAVE_PAUSE).toBeGreaterThan(GROW);
  });
});

describe("The gap between rows (item 12)", () => {
  it("sets row after row a block and the gap apart, gives the same blocks, and with no gap is as it was", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const rng = makeRng(seed);
      const rows = 1 + Math.floor(rng() * 6);
      const perRow = 1 + Math.floor(rng() * 8);
      const gap = rng() * ROW_GAP_MOST;
      const plain = describePicture([{ word: "rows", rows, perRow, materials: ["stone", "planks"] }]).items;
      const spaced = describePicture([{ word: "rows", rows, perRow, materials: ["stone", "planks"], gap }]).items;
      expect(spaced).toHaveLength(plain.length);
      for (let r = 0; r + 1 < rows; r++) expect(spaced[(r + 1) * perRow].at[2] - spaced[r * perRow].at[2], `${seed}`).toBeCloseTo(1 + gap, 9);
      expect(describePicture([{ word: "rows", rows, perRow, materials: ["stone", "planks"], gap: 0 }]).items).toEqual(plain);
    }
    expect(() => describePicture([{ word: "rows", rows: 2, perRow: 2, materials: ["stone", "planks"], gap: -0.1 }])).toThrow(RangeError);
    expect(() => describePicture([{ word: "rows", rows: 2, perRow: 2, materials: ["stone", "planks"], gap: ROW_GAP_MOST + 0.1 }])).toThrow(RangeError);
  });

  it("covers rows with their gap under a lid", () => {
    const scene = describePicture([{ word: "rows", rows: 3, perRow: 4, materials: ["stone", "planks"], gap: 0.5 }, { word: "lid", over: { rows: 3, perRow: 4, upTo: 2, gap: 0.5 } }]);
    expect(scene.items.filter((i) => i.kind === "block")).toHaveLength(4);
  });
});

describe("What is under the pointer (item 13)", () => {
  it("says a place once and says it again only when it is another, and nothing is the same as nothing", () => {
    const ground: Tap = { kind: "ground", cell: [2, 3] };
    expect(sameTap(null, null)).toBe(true);
    expect(sameTap(ground, null)).toBe(false);
    expect(sameTap(ground, { kind: "ground", cell: [2, 3] })).toBe(true);
    expect(sameTap(ground, { kind: "ground", cell: [2, 4] })).toBe(false);
    expect(sameTap({ kind: "item", key: "a", cell: [1, 1], normal: [0, 1, 0] }, { kind: "item", key: "a", cell: [1, 1], normal: [1, 0, 0] })).toBe(false);
    expect(sameTap({ kind: "plot", id: "p" }, { kind: "plot", id: "p" })).toBe(true);
  });

  it("frames a cell with four bars inside it that stand a little above what lies on the ground, on the ground or round a block of a higher layer", () => {
    for (const cell of [[2, 3], [-4, 0, 1], [0, 0, 2]] as const) {
      const bars = highlightBoxes({ cell, tone: "good" });
      expect(bars).toHaveLength(4);
      const foot = cell.length === 3 ? cell[2] - 0.5 : GROUND_TOP;
      for (const bar of bars) {
        expect(bar.min[0]).toBeGreaterThanOrEqual(cell[0] - 0.5);
        expect(bar.max[0]).toBeLessThanOrEqual(cell[0] + 0.5);
        expect(bar.min[2]).toBeGreaterThanOrEqual(cell[1] - 0.5);
        expect(bar.max[2]).toBeLessThanOrEqual(cell[1] + 0.5);
        expect(bar.min[1]).toBeCloseTo(foot, 9);
        expect(bar.max[1] - bar.min[1]).toBeCloseTo(HIGHLIGHT_HEIGHT, 9);
        expect(Math.min(bar.max[0] - bar.min[0], bar.max[2] - bar.min[2])).toBeCloseTo(HIGHLIGHT_BAR, 9);
      }
    }
  });
});

describe("Row totals (rowTotals)", () => {
  it("numbers only the last block of each row, with how many blocks stand by its end, the last being the whole count, and keeps every one till two seconds after the last", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const rng = makeRng(seed);
      const rowSize = 1 + Math.floor(rng() * 6);
      const rows = 1 + Math.floor(rng() * 5);
      const count = rowSize * rows;
      const parts = Array.from({ length: count }, (_, i) => ({ kind: "block" as const, material: "stone" as const, at: [i % 7, 1 + Math.floor(i / 7), 0] as const }));
      const scene = describePicture([{ word: "build", parts, placed: 0, building: count, rowSize, rowTotals: true }]);
      const tags = tagsOf(scene.items);
      expect(tags.length, `${seed}`).toBe(rows);
      expect(tags.map((t) => t.num), `${seed}`).toEqual(Array.from({ length: rows }, (_, r) => (r + 1) * rowSize));
      expect(tags.every((t) => t.num % rowSize === 0)).toBe(true);
      expect(tags[tags.length - 1].num).toBe(count);
      const last = Math.max(...tags.map((t) => t.born));
      for (const t of tags) expect(t.until).toBeCloseTo(last + LIFE, 9);
      // without the parameter every block has its number, as before
      const plain = tagsOf(describePicture([{ word: "build", parts, placed: 0, building: count, rowSize }]).items);
      expect(plain).toHaveLength(count);
      expect(plain.every((t) => t.until === undefined)).toBe(true);
    }
  });

  it("numbers the last block that is going up when the row is not done, and the numbers of one row stay apart from the next row's", () => {
    const parts = Array.from({ length: 12 }, (_, i) => ({ kind: "block" as const, material: "stone" as const, at: [i, 1, 0] as const }));
    const tags = tagsOf(describePicture([{ word: "build", parts, placed: 2, building: 6, rowSize: 4, rowTotals: true }]).items);
    expect(tags.map((t) => t.num)).toEqual([4, 8]);
  });
});

describe("The drawing (items 10 and 13)", () => {
  const source = import.meta.glob<string>("./view.ts", { query: "?raw", import: "default", eager: true })["./view.ts"];

  it("keeps every reward cat of a picture, moves all of them, and keeps none in a variable of its own", () => {
    expect(source).toMatch(/let rewards:/);
    expect(source).toMatch(/rewards\.forEach\(\(r\) =>/);
    expect(source).not.toMatch(/\breward\.(mesh|rig|born)\b/);
  });

  it("tells the page what is under the mouse only for a mouse: a finger does not hover", () => {
    expect(source).toMatch(/e\.pointerType !== "mouse"/);
    expect(source).toMatch(/handlers\.onHover\?\.\(tap\)/);
  });

  it("makes the first-going things and the later ones two layers, the later one after a pause", () => {
    expect(source).toMatch(/fill\(waves\.later, true, LEAVE_PAUSE\)/);
  });
});
