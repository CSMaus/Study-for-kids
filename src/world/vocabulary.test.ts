import { describe, expect, it } from "vitest";
import { VIEWS, VIEW_IDS, SHOWN_MATERIALS, gallerySearch, houseParts } from "./gallery";
import { MATERIALS, type MaterialId } from "./materials";
import { makeRng } from "./rng";
import { STAGGER } from "./labels";
import {
  FRAME_PLACES,
  GROUND_TOP,
  KERB_WIDTH,
  PLOT_LEAST,
  PLOT_MOST,
  ROW_PAUSE_SLOTS,
  SIGN_OUT,
  countItems,
  describe as describePicture,
  extentOf,
  yardsOf,
  PET_ANIMALS,
  PET_FURS,
  PET_POSES,
  PET_TRIMS,
  PET_TOP,
  lidFootprint,
  plotAnchor,
  rowPlace,
  type BuildPart,
  type FreeBlock,
  type Item,
  type LidWord,
  type Picture,
  type PlotWord,
  type Vec2,
  type Vec3,
} from "./vocabulary";

const SEEDS = 1000;
const SOLID: MaterialId[] = ["stone", "planks", "earth", "roofPink", "roofBlue", "log", "leaves"];

const whole = (rng: () => number, lo: number, hi: number): number => lo + Math.floor(rng() * (hi - lo + 1));
const pick = <T>(rng: () => number, list: readonly T[]): T => list[Math.floor(rng() * list.length)];

describe("The word frame10", () => {
  it("holds ten plates and as many blocks as are filled, of the material, with the marked places of the other (W8)", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const rng = makeRng(seed);
      const filled = whole(rng, 0, FRAME_PLACES);
      const [m, other] = [pick(rng, SOLID), pick(rng, SOLID)];
      const marks = Array.from({ length: FRAME_PLACES }, (_, i) => i).filter((i) => i < filled && rng() < 0.4);
      const scene = describePicture([{ word: "frame10", frame: rng() < 0.5 ? 0 : 1, filled, material: m, marked: { places: marks, material: other } }]);
      expect(countItems(scene, "slab")).toBe(FRAME_PLACES);
      expect(countItems(scene, "block")).toBe(filled);
      const otherCount = m === other ? 0 : marks.length;
      if (m !== other) {
        expect(countItems(scene, "block", other)).toBe(otherCount);
        expect(countItems(scene, "block", m)).toBe(filled - otherCount);
      }
      expect(new Set(scene.items.map((i) => i.key)).size).toBe(scene.items.length);
    }
  });

  it("puts the places of a frame in two rows of five, the second frame to the right of the first", () => {
    const scene = describePicture([{ word: "frame10", frame: 0, filled: 10, material: "stone" }, { word: "frame10", frame: 1, filled: 10, material: "stone" }]);
    const spots = scene.items.filter((i) => i.kind === "block").map((i) => `${i.at[0]},${i.at[2]}`);
    expect(new Set(spots).size).toBe(20);
    const xs = scene.items.filter((i) => i.kind === "block").map((i) => i.at[0]);
    expect(Math.min(...xs)).toBeLessThan(0);
    expect(Math.max(...xs)).toBeGreaterThan(0);
  });

  it("refuses a frame with more blocks than places", () => {
    expect(() => describePicture([{ word: "frame10", frame: 0, filled: 11, material: "stone" }])).toThrow(RangeError);
    expect(() => describePicture([{ word: "frame10", frame: 0, filled: -1, material: "stone" }])).toThrow(RangeError);
  });

  it("lets the blocks from `grow` on grow in one after another, and the rest stand", () => {
    const scene = describePicture([{ word: "frame10", frame: 0, filled: 10, material: "stone", grow: 6 }]);
    const orders = scene.items.filter((i): i is Extract<Item, { kind: "block" }> => i.kind === "block").map((i) => i.order);
    expect(orders.slice(0, 6).every((o) => o === undefined)).toBe(true);
    expect(orders.slice(6)).toEqual([0, 1, 2, 3]);
  });
});

describe("The words pile, rows and chest", () => {
  it("hold as many blocks as ordered, in a row for a pile and in rows that take two materials in turn (W8)", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const rng = makeRng(seed);
      const count = whole(rng, 0, 20);
      const rows = whole(rng, 1, 9);
      const perRow = whole(rng, 1, 9);
      const scene = describePicture([
        { word: "pile", count, material: "planks" },
        { word: "rows", rows, perRow, materials: ["stone", "earth"] },
      ]);
      expect(countItems(scene, "block", "planks")).toBe(count);
      expect(countItems(scene, "block", "stone")).toBe(Math.ceil(rows / 2) * perRow);
      expect(countItems(scene, "block", "earth")).toBe(Math.floor(rows / 2) * perRow);
      expect(new Set(scene.items.map((i) => i.key)).size).toBe(scene.items.length);
    }
  });

  it("lay rows so that no two blocks share a place, with every row beside the next", () => {
    for (let rows = 1; rows <= 9; rows++) {
      for (let perRow = 1; perRow <= 9; perRow++) {
        const spots = new Set<string>();
        for (let r = 0; r < rows; r++) for (let b = 0; b < perRow; b++) spots.add(rowPlace(rows, perRow, r, b).join(","));
        expect(spots.size).toBe(rows * perRow);
      }
    }
  });

  it("hold one chest per chest word, always the same", () => {
    const scene = describePicture([{ word: "chest", at: [-3, 4] }, { word: "chest", at: [3, 4] }]);
    expect(countItems(scene, "chest")).toBe(2);
    expect(scene.items.every((i) => i.kind === "chest")).toBe(true);
  });
});

describe("The word build", () => {
  const parts = houseParts();

  it("stands the first parts at once and grows the next ones in, with numbers one after another from the next of the standing (E10)", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const rng = makeRng(seed);
      const placed = whole(rng, 0, parts.length);
      const building = whole(rng, 0, parts.length - placed);
      const scene = describePicture([{ word: "build", parts, placed, building }]);
      expect(scene.items).toHaveLength(placed + building);
      const numbered = scene.items.map((i) => ("num" in i ? i.num : undefined)).filter((n): n is number => n !== undefined);
      expect(numbered).toEqual(Array.from({ length: building }, (_, i) => placed + i + 1));
      scene.items.forEach((item, i) => expect("order" in item && item.order !== undefined, `${seed} ${i}`).toBe(i >= placed));
    }
  });

  it("refuses more than the parts have", () => {
    expect(() => describePicture([{ word: "build", parts, placed: parts.length, building: 1 }])).toThrow(RangeError);
    expect(() => describePicture([{ word: "build", parts, placed: parts.length + 1, building: 0 }])).toThrow(RangeError);
  });

  it("builds flowers and posts as well as blocks, each with a number when it grows", () => {
    const mixed: BuildPart[] = [
      { kind: "flower", at: [0, 3] },
      { kind: "post", at: [1, 6] },
      { kind: "block", material: "stone", at: [0, 1, 0] },
    ];
    const scene = describePicture([{ word: "build", parts: mixed, placed: 0, building: 3 }]);
    expect(scene.items.map((i) => i.kind)).toEqual(["flower", "post", "block"]);
    expect(scene.items.map((i) => ("num" in i ? i.num : 0))).toEqual([1, 2, 3]);
  });
});

/** the dragon's marks of a building (work A subtask 4, 25.12.2026): blocks chipped off are not there and crumble as they go, scorched blocks are charred, mended blocks grow back with no number */
describe("The word build with the dragon's marks", () => {
  const row: BuildPart[] = Array.from({ length: 8 }, (_, i) => ({ kind: "block", material: "stone", at: [i, 0, 0] }) as BuildPart);
  const keysOf = (p: Picture) => describePicture(p).items.map((i) => i.key);

  it("leaves the chipped blocks out and names them to crumble, the others keeping their keys", () => {
    const whole = describePicture([{ word: "build", parts: row, placed: 8, building: 0 }]);
    const chipped = describePicture([{ word: "build", parts: row, placed: 8, building: 0, chipped: [6, 7] }]);
    expect(chipped.items.map((i) => i.key)).toEqual(whole.items.slice(0, 6).map((i) => i.key));
    expect([...(chipped.crumbles ?? [])].sort()).toEqual([whole.items[6].key, whole.items[7].key].sort());
    expect(whole.crumbles).toBeUndefined();
  });

  it("draws the scorched blocks charred, with the key they had, so they do not grow again", () => {
    const whole = keysOf([{ word: "build", parts: row, placed: 8, building: 0 }]);
    const scene = describePicture([{ word: "build", parts: row, placed: 8, building: 0, charred: [5] }]);
    expect(scene.items.map((i) => i.key)).toEqual(whole);
    expect(scene.items.map((i) => ("material" in i ? i.material : null))).toEqual(["stone", "stone", "stone", "stone", "stone", "charred", "stone", "stone"]);
  });

  it("grows the mended blocks back with their old keys, one after another, after a short wait and with no number", () => {
    const whole = keysOf([{ word: "build", parts: row, placed: 8, building: 0 }]);
    const scene = describePicture([{ word: "build", parts: row, placed: 8, building: 0, mended: [5, 6, 7] }]);
    expect(scene.items.map((i) => i.key)).toEqual(whole);
    expect(scene.items.some((i) => "num" in i && i.num !== undefined)).toBe(false);
    const orders = scene.items.map((i) => ("order" in i ? i.order : undefined));
    expect(orders.slice(0, 5).every((o) => o === undefined)).toBe(true);
    const grow = orders.slice(5) as number[];
    expect(grow[0]).toBeGreaterThan(0);
    expect(grow[1]).toBeGreaterThan(grow[0]);
    expect(grow[2]).toBeGreaterThan(grow[1]);
    // all are back within two seconds of the mend
    expect(grow[2] * STAGGER).toBeLessThan(2);
  });

  it("never marks the parts that grow in now", () => {
    const scene = describePicture([{ word: "build", parts: row, placed: 6, building: 2, chipped: [6], charred: [7], mended: [6] }]);
    expect(scene.items).toHaveLength(8);
    expect(scene.items.map((i) => ("num" in i ? i.num : undefined)).slice(6)).toEqual([7, 8]);
    expect(scene.items.every((i) => !("material" in i) || i.material === "stone")).toBe(true);
  });
});

describe("The words decor and finale", () => {
  it("hold the flowers, posts and lamps asked for, and no night by themselves", () => {
    const scene = describePicture([{ word: "decor", flowers: [[0, 3], [1, 3]], posts: [[2, 6]], lamps: [[3, 3], [4, 3], [5, 3]] }]);
    expect(countItems(scene, "flower")).toBe(2);
    expect(countItems(scene, "post")).toBe(1);
    expect(countItems(scene, "lamp")).toBe(3);
    expect(scene.night).toBe(false);
  });

  it("bring the night and one reward cat", () => {
    const scene = describePicture([{ word: "finale", cat: [0, 3] }]);
    expect(scene.night).toBe(true);
    expect(countItems(scene, "reward")).toBe(1);
  });
});

describe("The word lid", () => {
  it("is one solid thing, whatever is under it, of a size that does not depend on how many blocks are under it (E4)", () => {
    const sizes = new Set<string>();
    for (let seed = 0; seed < SEEDS; seed++) {
      const rng = makeRng(seed);
      const frame = rng() < 0.5 ? 0 : 1;
      const scene = describePicture([{ word: "frame10", frame, filled: whole(rng, 0, FRAME_PLACES), material: pick(rng, SOLID) }, { word: "lid", over: { frame } }]);
      expect(countItems(scene, "lid")).toBe(1);
      const lid = scene.items.find((i) => i.kind === "lid");
      if (lid?.kind === "lid") sizes.add(`${frame} ${lid.size.join(",")}`);
    }
    expect(sizes.size).toBe(2);
  });

  it("leaves nothing under it to count: no block, plate, flower or post is in the scene where it lies, however the words were written (E4)", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const rng = makeRng(seed);
      const frame = rng() < 0.5 ? 0 : 1;
      const rows = whole(rng, 2, 9);
      const perRow = whole(rng, 1, 9);
      const upTo = whole(rng, 1, rows);
      const lids: LidWord[] = [{ word: "lid", over: { frame } }, { word: "lid", over: { rows, perRow, upTo } }];
      const picture: Picture = [
        { word: "frame10", frame, filled: whole(rng, 0, FRAME_PLACES), material: "stone" },
        { word: "rows", rows, perRow, materials: ["stone", "planks"] },
        ...lids,
      ];
      const scene = describePicture(picture);
      for (const lid of lids) {
        const area = lidFootprint(lid);
        const inside = scene.items.filter((i) => i.kind !== "lid" && i.at[0] > area.x0 && i.at[0] < area.x1 && i.at[2] > area.z0 && i.at[2] < area.z1);
        expect(inside, `${seed}`).toEqual([]);
      }
    }
  });

  it("covers only what it lies over: the rows beyond it and the other frame stay", () => {
    const rows = describePicture([{ word: "rows", rows: 4, perRow: 5, materials: ["stone", "planks"] }, { word: "lid", over: { rows: 4, perRow: 5, upTo: 3 } }]);
    expect(countItems(rows, "block")).toBe(5);
    const frames = describePicture([{ word: "frame10", frame: 0, filled: 7, material: "stone" }, { word: "frame10", frame: 1, filled: 3, material: "stone" }, { word: "lid", over: { frame: 0 } }]);
    expect(countItems(frames, "block")).toBe(3);
    expect(countItems(frames, "slab")).toBe(FRAME_PLACES);
  });
});

describe("The word build, by rows", () => {
  const parts = houseParts();

  it("grows the parts row after row when it has a row size: a pause between the rows, the numbers going on by rows, for every seed", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const rng = makeRng(seed);
      const placed = whole(rng, 0, parts.length);
      const building = whole(rng, 0, parts.length - placed);
      const rowSize = whole(rng, 1, parts.length);
      const scene = describePicture([{ word: "build", parts, placed, building, rowSize }]);
      expect(scene.items).toHaveLength(placed + building);
      scene.items.forEach((item, i) => {
        if (i < placed) {
          expect("order" in item && item.order !== undefined, `${seed} ${i}`).toBe(false);
          return;
        }
        const order = "order" in item ? item.order : undefined;
        const row = Math.floor(i / rowSize) - Math.floor(placed / rowSize);
        expect(order, `${seed} ${i}`).toBe(i - placed + row * ROW_PAUSE_SLOTS);
        expect("num" in item ? item.num : undefined, `${seed} ${i}`).toBe(i + 1);
      });
      // the parts of one row follow each other closely; the first of the next row comes after a pause that can be seen
      const orders = scene.items.map((item) => ("order" in item ? item.order : undefined)).filter((o): o is number => o !== undefined);
      orders.forEach((o, k) => {
        if (k === 0) return;
        const sameRow = Math.floor((placed + k) / rowSize) === Math.floor((placed + k - 1) / rowSize);
        expect(o - orders[k - 1], `${seed} ${k}`).toBe(sameRow ? 1 : 1 + ROW_PAUSE_SLOTS);
      });
    }
    expect(ROW_PAUSE_SLOTS * STAGGER).toBeGreaterThanOrEqual(0.4);
  });

  it("grows the parts one after another, as before, when there is no row size", () => {
    const scene = describePicture([{ word: "build", parts, placed: 3, building: 5 }]);
    const orders = scene.items.map((item) => ("order" in item ? item.order : undefined));
    expect(orders).toEqual([undefined, undefined, undefined, 0, 1, 2, 3, 4]);
  });

  it("refuses a row size that is not a whole number of at least one and at most the parts", () => {
    expect(() => describePicture([{ word: "build", parts, placed: 0, building: 4, rowSize: 0 }])).toThrow(RangeError);
    expect(() => describePicture([{ word: "build", parts, placed: 0, building: 4, rowSize: 1.5 }])).toThrow(RangeError);
    expect(() => describePicture([{ word: "build", parts, placed: 0, building: 4, rowSize: parts.length + 1 }])).toThrow(RangeError);
  });
});

describe("The place of a building, `at`", () => {
  const parts = houseParts();

  it("moves every thing of a build, a decor and a finale by the same x and z, and changes nothing else, for every seed", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const rng = makeRng(seed);
      const at: Vec2 = [whole(rng, -12, 12), whole(rng, -6, 10)];
      const placed = whole(rng, 0, parts.length);
      const building = whole(rng, 0, parts.length - placed);
      const words: Picture = [
        { word: "build", parts, placed, building },
        { word: "decor", flowers: [[0, 3], [1, 3]], posts: [[2, 6]], lamps: [[3, 3]] },
        { word: "finale", cat: [0, 3] },
      ];
      const moved: Picture = [
        { word: "build", parts, placed, building, at },
        { word: "decor", flowers: [[0, 3], [1, 3]], posts: [[2, 6]], lamps: [[3, 3]], at },
        { word: "finale", cat: [0, 3], at },
      ];
      const before = describePicture(words).items;
      const after = describePicture(moved).items;
      expect(after).toHaveLength(before.length);
      before.forEach((item, i) => {
        expect(after[i].kind, `${seed} ${i}`).toBe(item.kind);
        expect(after[i].at, `${seed} ${i}`).toEqual([item.at[0] + at[0], item.at[1], item.at[2] + at[1]]);
        expect("order" in item ? item.order : undefined).toBe("order" in after[i] ? (after[i] as { order?: number }).order : undefined);
      });
    }
  });

  it("lets several words build stand in one picture, each on its own ground, the things of all of them there and no two with one key", () => {
    const here: Vec2[] = [[-9, 0], [0, 0], [9, 0]];
    const scene = describePicture(here.map((at): Picture[number] => ({ word: "build", parts, placed: parts.length, building: 0, at })));
    expect(scene.items).toHaveLength(parts.length * here.length);
    expect(new Set(scene.items.map((i) => i.key)).size).toBe(scene.items.length);
  });
});

describe("The word plot", () => {
  const plot = (over: Partial<PlotWord> = {}): PlotWord => ({ word: "plot", at: [0, 2], size: [5, 5], id: "adding", state: "empty", ...over });
  const inside = (word: PlotWord, at: Vec3, slack = 0): boolean => Math.abs(at[0] - word.at[0]) <= word.size[0] / 2 + slack && Math.abs(at[2] - word.at[1]) <= word.size[1] / 2 + slack;

  it("holds nothing that is counted: no block, no plate, no lid, whatever its size, place or state, for every seed", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const rng = makeRng(seed);
      const word = plot({ at: [whole(rng, -12, 12), whole(rng, -6, 10)], size: [whole(rng, PLOT_LEAST, PLOT_MOST), whole(rng, PLOT_LEAST, PLOT_MOST)], id: `t${seed}`, state: rng() < 0.5 ? "empty" : "lawn" });
      const scene = describePicture([word]);
      for (const kind of ["block", "slab", "lid", "chest", "reward"] as const) expect(countItems(scene, kind), `${seed} ${kind}`).toBe(0);
      expect(scene.night).toBe(false);
      expect(new Set(scene.items.map((i) => i.key)).size, `${seed}`).toBe(scene.items.length);
    }
  });

  it("is, when marked and empty, a low rim with a peg at each corner and one post with a board by it, all of them its own", () => {
    const word = plot();
    const scene = describePicture([word]);
    expect(countItems(scene, "kerb")).toBe(8);
    expect(countItems(scene, "sign")).toBe(1);
    expect(scene.items).toHaveLength(9);
    for (const item of scene.items) {
      if (item.kind === "kerb" || item.kind === "sign") expect(item.plot).toBe(word.id);
      if (item.kind === "kerb") {
        expect(inside(word, item.at)).toBe(true);
        expect(item.size[1]).toBeLessThan(1);
        expect(item.size[0]).toBeGreaterThanOrEqual(KERB_WIDTH);
      }
    }
    const sign = scene.items.find((i) => i.kind === "sign");
    expect(sign?.at).toEqual([0, GROUND_TOP, 2 + 2.5 + SIGN_OUT]);
    expect(plotAnchor(word)[0]).toBe(0);
    expect(plotAnchor(word)[2]).toBeCloseTo(2 + 2.5 + SIGN_OUT, 6);
    expect(plotAnchor(word)[1]).toBeGreaterThan(GROUND_TOP + 1);
  });

  it("is, as a lawn, one flat patch with flowers on it, at least four, all inside it, the same every time", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const rng = makeRng(seed);
      const word = plot({ id: `lawn${seed}`, state: "lawn", size: [whole(rng, PLOT_LEAST, 12), whole(rng, PLOT_LEAST, 12)] });
      const scene = describePicture([word]);
      expect(countItems(scene, "turf"), `${seed}`).toBe(1);
      expect(countItems(scene, "flower"), `${seed}`).toBeGreaterThanOrEqual(4);
      expect(countItems(scene, "kerb") + countItems(scene, "sign"), `${seed}`).toBe(0);
      for (const item of scene.items) expect(inside(word, item.at), `${seed} ${item.kind}`).toBe(true);
      expect(describePicture([word]).items).toEqual(scene.items);
    }
  });

  it("refuses a plot that is too small or too large", () => {
    expect(() => describePicture([plot({ size: [PLOT_LEAST - 1, 4] })])).toThrow(RangeError);
    expect(() => describePicture([plot({ size: [4, PLOT_MOST + 1] })])).toThrow(RangeError);
    expect(() => describePicture([plot({ size: [2.5, 4] })])).toThrow(RangeError);
  });

  it("stands round a building on it without taking anything of the building away or adding a block to it", () => {
    const parts = houseParts();
    const house: Picture = [{ word: "build", parts, placed: parts.length, building: 0, at: [0, 0] }];
    const alone = describePicture(house);
    const withPlot = describePicture([plot({ at: [0, 0], size: [8, 8] }), ...house]);
    expect(countItems(withPlot, "block")).toBe(countItems(alone, "block"));
  });
});

describe("The word blocks", () => {
  it("holds as many blocks as are in its list, each in its cell and of its material, every one growing in, for every seed", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const rng = makeRng(seed);
      const cells = new Map<string, FreeBlock>();
      const count = whole(rng, 0, 30);
      for (let i = 0; i < count; i++) {
        const cell: Vec3 = [whole(rng, -8, 8), whole(rng, 1, 5), whole(rng, -4, 6)];
        cells.set(cell.join(","), { cell, material: pick(rng, SOLID) });
      }
      const list = [...cells.values()];
      const scene = describePicture([{ word: "blocks", list }]);
      expect(countItems(scene, "block"), `${seed}`).toBe(list.length);
      expect(new Set(scene.items.map((i) => i.key)).size, `${seed}`).toBe(list.length);
      list.forEach((b, i) => {
        const item = scene.items[i];
        expect(item.kind).toBe("block");
        if (item.kind === "block") {
          expect(item.at, `${seed} ${i}`).toEqual(b.cell);
          expect(item.material).toBe(b.material);
          expect(item.order).toBe(0);
          expect(item.num).toBeUndefined();
        }
      });
    }
  });

  it("gives a block that stays the key it had, and a block that is taken out of the list is not in the scene", () => {
    const a: FreeBlock = { cell: [0, 1, 0], material: "stone" };
    const b: FreeBlock = { cell: [1, 1, 0], material: "planks" };
    const before = describePicture([{ word: "blocks", list: [a, b] }]).items;
    const after = describePicture([{ word: "blocks", list: [a] }]).items;
    expect(after.map((i) => i.key)).toEqual([before[0].key]);
    expect(after.map((i) => i.key)).not.toContain(before[1].key);
  });
});

describe("The gallery of the world", () => {
  it("shows every material, a row of nine blocks of each, and the chest", () => {
    expect([...SHOWN_MATERIALS, "chest"].sort()).toEqual([...MATERIALS].sort());
    for (const id of ["materials-1", "materials-2", "materials-3"] as const) {
      const scene = describePicture(VIEWS[id].picture);
      for (const m of new Set(scene.items.map((i) => (i.kind === "block" ? i.material : null)))) if (m) expect(countItems(scene, "block", m)).toBe(9);
    }
  });

  it("describes every view without error, and none is empty", () => {
    for (const id of VIEW_IDS) expect(describePicture(VIEWS[id].picture).items.length, id).toBeGreaterThan(0);
  });

  it("shows each word of the vocabulary", () => {
    const words = new Set(VIEW_IDS.flatMap((id) => VIEWS[id].picture.map((w) => w.word)));
    expect([...words].sort()).toEqual(["blocks", "build", "bush", "chest", "decor", "finale", "frame10", "lid", "pet", "pile", "plot", "rows"]);
  });

  it("reads the address, keeping what it knows and dropping the rest", () => {
    expect(gallerySearch({})).toEqual({ view: VIEW_IDS[0], cam: undefined, light: "auto", still: false });
    expect(gallerySearch({ view: "rows", cam: "village", light: "night", still: true })).toEqual({ view: "rows", cam: "village", light: "night", still: true });
    expect(gallerySearch({ view: "nope", cam: 3, light: "dusk", still: "x" })).toEqual({ view: VIEW_IDS[0], cam: undefined, light: "auto", still: false });
  });
});

describe("The word pet", () => {
  it("is one still small animal of a house, a cat or a rabbit in a coat, trim and pose of its own, standing where it is put and as high as it is lifted", () => {
    for (const animal of PET_ANIMALS) {
      for (const fur of PET_FURS) {
        for (const trim of PET_TRIMS) {
          for (const pose of PET_POSES) {
            const items = describePicture([{ word: "pet", animal, fur, trim, pose, at: [2, -3], on: 0.4, facing: 1 }]).items;
            expect(items).toHaveLength(1);
            const pet = items[0];
            expect(pet.kind === "pet" && pet.animal === animal && pet.fur === fur && pet.trim === trim && pet.pose === pose && pet.facing === 1).toBe(true);
            expect(pet.at).toEqual([2, GROUND_TOP + 0.4, -3]);
          }
        }
      }
    }
    // left out, the trim is none, the pose sitting and the animal looks south
    const plain = describePicture([{ word: "pet", animal: "cat", fur: "white", at: [0, 0] }]).items[0];
    expect(plain.kind === "pet" && plain.trim === "none" && plain.pose === "sit" && plain.facing === 0).toBe(true);
    const box = extentOf([{ word: "pet", animal: "bunny", fur: "grey", at: [0, 0] }]);
    expect(box?.y).toEqual([GROUND_TOP, GROUND_TOP + PET_TOP]);
  });

  it("keeps the yards of a picture apart: things far from each other are yards of their own, things that meet are one", () => {
    const far: Picture = [
      { word: "pet", animal: "cat", fur: "white", at: [0, 0] },
      { word: "pet", animal: "cat", fur: "white", at: [20, 0] },
    ];
    expect(yardsOf(far, 1)).toHaveLength(2);
    const near: Picture = [
      { word: "pet", animal: "cat", fur: "white", at: [0, 0] },
      { word: "pet", animal: "cat", fur: "white", at: [1, 0] },
    ];
    expect(yardsOf(near, 1)).toHaveLength(1);
  });
});
