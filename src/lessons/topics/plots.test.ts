import { describe, expect, it } from "vitest";
import { emptyProgress, occasionKey } from "@/lessons/engine";
import type { Progress } from "@/lessons/engine";
import { cameraFor, screenOf } from "@/world/cameras";
import { KERB_WIDTH, PLOT_MOST, describe as sceneOf, extentOf } from "@/world/vocabulary";
import type { Item, Picture, Vec2, Word } from "@/world/vocabulary";
import { HOUSE_WHICH, LAWN_ROWS, LAWN_WIDTH, PLOTS, ROW_GAP, SITE_GAP, SITE_PLACES, SITE_SIZE, VILLAGE_SQUARE, builtCount, builtFits, builtOf, houseDone, housePartsOf, lawnId, layoutOf, lessonDone, onSite, plotAnchors, plotOf, plotOfTap, siteOf, siteSizeOf, topicSize, villagePicture } from "./plots";
import type { HouseWhich, PartsOf } from "./plots";

/**
 * the plots of the village (41-village.md, sections 2 and 5, and F-V1): two plots with two sites each and the lawns for
 * the next themes; a house built stands whole on its site, with all its yard, made of the same parts the house was
 * built from, and stands there whenever the village is opened again; a site not built is marked and empty; by night the
 * cat of the reward sits by each built house. the houses are tried on 1000 seeds.
 */

const SEEDS = 1000;

type Made = { form: "house"; seed: number; examples?: { key: string; hinted: boolean }[] };

/** a record in which these houses were finished, each under the occasion the page of the house keeps it under; a house may carry the examples it was made of */
function built(...houses: [topic: string, which: HouseWhich, seed: number, examples?: string[]][]): Progress {
  const done: Record<string, Made> = {};
  for (const [topic, which, seed, examples] of houses) done[occasionKey(`${topic}/house/${which}`, seed)] = { form: "house", seed, ...(examples ? { examples: examples.map((key) => ({ key, hinted: false })) } : {}) };
  return { ...emptyProgress(), done };
}

type Block = Extract<Item, { kind: "block" }>;
const blocksOf = (picture: Picture): Block[] => sceneOf(picture).items.filter((i): i is Block => i.kind === "block");
// a place is compared to the hundredth of a block: a shift by a fraction leaves the noise of floating point in the last digits
const near = (x: number) => Math.round(x * 100) / 100;
const key = (b: Block, dx = 0, dz = 0) => `${b.material}:${near(b.at[0] + dx)},${b.at[1]},${near(b.at[2] + dz)}`;
const plotsOf = (picture: Picture): Extract<Word, { word: "plot" }>[] => picture.filter((w): w is Extract<Word, { word: "plot" }> => w.word === "plot");

/** the box of a site on the ground */
function box(at: Vec2, size: Vec2) {
  return { x0: at[0] - size[0] / 2, x1: at[0] + size[0] / 2, z0: at[1] - size[1] / 2, z1: at[1] + size[1] / 2 };
}
const apart = (a: ReturnType<typeof box>, b: ReturnType<typeof box>) => a.x1 <= b.x0 || b.x1 <= a.x0 || a.z1 <= b.z0 || b.z1 <= a.z0;

/** how many things of each kind a picture holds, the plots' own rims, signs and lawn flowers left out */
function kinds(picture: Picture): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of sceneOf(picture).items) {
    if (item.kind === "kerb" || item.kind === "sign" || item.kind === "turf" || (item.kind === "flower" && item.plot !== undefined)) continue;
    out[item.kind] = (out[item.kind] ?? 0) + 1;
  }
  return out;
}

/** the house of the village on a site: the words of the village that are not the plots' own */
// the words of the houses alone: the plots are the village's own, and so is the cat of the reward, which the village seats by a built house by day and by night
// (and the boards of the signs of the sites, which show the sign of the topic)
const houseWords = (picture: Picture): Picture => picture.filter((word) => word.word !== "plot" && word.word !== "finale" && !(word.word === "painting" && word.art.endsWith(".sign")));

describe("The plots of the village", () => {
  it("are the two themes of the pack, with the lessons and the houses the orchestrator named, and after them division (28.12.2026), so the two of before keep their rows", () => {
    expect(PLOTS.map((p) => p.id)).toEqual(["addition", "multiplication", "division"]);
    expect(PLOTS[0].lessons).toEqual(["addition", "subtraction"]);
    expect(PLOTS[1].lessons).toEqual(["multiplication"]);
    expect(PLOTS[2].lessons).toEqual(["division"]);
    expect(PLOTS[2].houses).toBe("division");
    // the sites of before stand where they stood
    expect(SITE_PLACES.slice(0, 2)).toEqual([
      { a: { side: -1, inner: 25, front: 16.5 }, b: { side: 1, inner: 25, front: 16.5 } },
      { a: { side: -1, inner: 25, front: 32.5 }, b: { side: 1, inner: 25, front: 32.5 } },
    ]);
  });

  it("are found by their own name and by the name of any of their lessons, and by nothing else", () => {
    expect(plotOf("addition")?.id).toBe("addition");
    expect(plotOf("subtraction")?.id).toBe("addition");
    expect(plotOf("multiplication")?.id).toBe("multiplication");
    expect(plotOf("division")?.id).toBe("division");
    for (const unknown of ["", "nowhere", "constructor", "__proto__", "toString", "lawn-3"]) expect(plotOf(unknown), unknown).toBeNull();
  });

  it("are the only thing a tap on a plot opens: a lawn, the ground and a thing open nothing", () => {
    expect(plotOfTap({ kind: "plot", id: "addition" })?.id).toBe("addition");
    expect(plotOfTap({ kind: "plot", id: lawnId(0) })).toBeNull();
    expect(plotOfTap({ kind: "plot", id: "nowhere" })).toBeNull();
    expect(plotOfTap({ kind: "ground" })).toBeNull();
    expect(plotOfTap({ kind: "item" })).toBeNull();
  });
});

describe("The village with nothing built", () => {
  const words = villagePicture(emptyProgress());
  const scene = sceneOf(words);
  const plots = plotsOf(words);

  it("has every plot marked and empty on both its sites, and the two lawns of before with the names they had", () => {
    expect(plots.filter((p) => p.state === "empty").map((p) => p.id)).toEqual(["addition", "addition", "multiplication", "multiplication", "division", "division"]);
    expect(plots.filter((p) => p.state === "lawn").map((p) => p.id)).toEqual(["lawn-3", "lawn-4"]);
    expect(plots.filter((p) => p.state === "lawn").length).toBe(LAWN_ROWS);
  });

  it("holds no block, no night and no house: the first screen is the rims, the signs and the lawns, and is not empty", () => {
    expect(scene.night).toBe(false);
    expect(scene.items.some((i) => i.kind === "block")).toBe(false);
    for (const kind of ["kerb", "sign", "turf"] as const) expect(scene.items.some((i) => i.kind === kind), kind).toBe(true);
    expect(builtCount(emptyProgress())).toBe(0);
  });

  it("makes every site as big as the yard of the biggest house, whole blocks, and the same size for all of them", () => {
    const size = siteSizeOf(emptyProgress());
    for (const p of plots.filter((p) => p.state === "empty")) expect(p.size).toEqual(size);
    expect(Number.isInteger(size[0]) && Number.isInteger(size[1])).toBe(true);
    expect(size[0]).toBeLessThanOrEqual(PLOT_MOST);
    expect(size[1]).toBeLessThanOrEqual(PLOT_MOST);
  });

  it("puts no two plots on one another, and leaves the room between rows for the signs, which stand in front of the plots", () => {
    const boxes = plots.map((p) => box(p.at, p.size));
    boxes.forEach((a, i) =>
      boxes.slice(i + 1).forEach((b) => {
        expect(apart(a, b), `${i}`).toBe(true);
      }),
    );
    const signs = scene.items.filter((i) => i.kind === "sign");
    // a sign for each marked site, and none stands on a plot
    expect(signs).toHaveLength(plots.filter((p) => p.state === "empty").length);
    for (const sign of signs) {
      const board = { x0: sign.at[0] - 0.4, x1: sign.at[0] + 0.4, z0: sign.at[2] - 0.4, z1: sign.at[2] + 0.4 };
      expect(boxes.filter((b) => !apart(board, b))).toHaveLength(0);
    }
  });

  it("is all in the picture of the village camera on a phone and on a wide screen: the camera is set by what the village names", () => {
    const named = extentOf(words);
    expect(named).not.toBeNull();
    for (const aspect of [390 / 520, 1200 / 700]) {
      const pose = cameraFor("village", aspect, named);
      const screen = screenOf(pose, aspect, 1);
      for (const x of named!.x) {
        for (const z of named!.z) {
          const spot = screen([x, 0.5, z]);
          expect(spot, `${aspect} ${x} ${z}`).not.toBeNull();
          expect(spot!.x / aspect).toBeGreaterThanOrEqual(0);
          expect(spot!.x / aspect).toBeLessThanOrEqual(1);
          expect(spot!.y).toBeGreaterThanOrEqual(0);
          expect(spot!.y).toBeLessThanOrEqual(1);
        }
      }
    }
  });
});

describe("The record of what was built", () => {
  it("reads each house of a plot once, from the occasion the page of the house keeps, with or without a seed in it", () => {
    expect(builtOf(emptyProgress(), PLOTS[0])).toEqual([]);
    expect(builtOf(built(["addition", "a", 5]), PLOTS[0])).toEqual([{ which: "a", seed: 5 }]);
    expect(builtOf(built(["addition", "b", 7], ["addition", "a", 5]), PLOTS[0])).toEqual([
      { which: "a", seed: 5 },
      { which: "b", seed: 7 },
    ]);
    const unseeded: Progress = { ...emptyProgress(), done: { "addition/house/a": { form: "house", seed: 9 } } };
    expect(builtOf(unseeded, PLOTS[0])).toEqual([{ which: "a", seed: 9 }]);
  });

  it("reads a house made from a list of examples, whose address has the code of the list and no number: a class of keys the village once missed", () => {
    const record: Progress = { ...emptyProgress(), done: { "addition/house/b?AbCd-_09": { form: "house", seed: 0, examples: [{ key: "x", hinted: false }, { key: "y", hinted: true }] } } };
    expect(builtOf(record, PLOTS[0])).toEqual([{ which: "b", seed: 0, examples: ["x", "y"] }]);
    expect(builtCount(record)).toBe(1);
  });

  it("gives a house to the plot of its topic only, and counts the one house of subtraction on the plot of addition", () => {
    const record = built(["multiplication", "b", 2]);
    expect(builtOf(record, PLOTS[0])).toEqual([]);
    expect(builtOf(record, PLOTS[1])).toEqual([{ which: "b", seed: 2 }]);
    expect(builtOf(built(["subtraction", "a", 3]), PLOTS[0])).toEqual([{ which: "a", seed: 3 }]);
    expect(builtCount(built(["addition", "a", 1], ["multiplication", "a", 1], ["multiplication", "b", 1]))).toBe(3);
  });

  it("does not take a lesson for a house, or a house for a lesson", () => {
    const lessons: Progress = { ...emptyProgress(), done: { "addition/lesson": { form: "lesson", seed: 1 } } };
    expect(builtOf(lessons, PLOTS[0])).toEqual([]);
    expect(lessonDone(lessons, "addition")).toBe(true);
    expect(lessonDone(lessons, "subtraction")).toBe(false);
    expect(lessonDone(built(["addition", "a", 1]), "addition")).toBe(false);
    expect(houseDone(built(["addition", "a", 1]), PLOTS[0], "a")).toBe(true);
    expect(houseDone(built(["addition", "a", 1]), PLOTS[0], "b")).toBe(false);
  });
});

describe("A house built stands on its plot, whole", () => {
  it("is the very house of the lesson: on 1000 seeds, every block of the house of the topic stands on its site with the same material, shifted by one step for the whole house", () => {
    for (const [row, plot] of PLOTS.entries()) {
      for (const which of HOUSE_WHICH) {
        for (let seed = 0; seed < SEEDS; seed++) {
          const house = blocksOf(housePartsOf(plot, which, seed) as Picture);
          const village = blocksOf(villagePicture(built([plot.houses, which, seed])));
          expect(village.length, `${plot.id} ${which} ${seed}`).toBe(house.length);
          expect(house.length).toBeGreaterThan(0);
          const dx = village[0].at[0] - house[0].at[0];
          const dz = village[0].at[2] - house[0].at[2];
          expect(village.map((b) => key(b)).sort(), `${plot.id} ${which} ${seed}`).toEqual(house.map((b) => key(b, dx, dz)).sort());
          expect(row).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it("is the house of the parts of the topic: houseParts of its folder, by day with no cat, is what stands, thing for thing, nothing left out and nothing added", () => {
    for (const plot of PLOTS) {
      for (const which of HOUSE_WHICH) {
        for (let seed = 0; seed < SEEDS; seed += 3) {
          const parts = (plot.parts as NonNullable<typeof plot.parts>)(which, seed);
          const village = houseWords(villagePicture(built([plot.houses, which, seed])));
          expect(kinds(village), `${plot.id} ${which} ${seed}`).toEqual(kinds(parts));
        }
      }
    }
  });

  it("stands with all its yard inside the rim of its site, and no house on the next site: on 1000 seeds, for every house of every plot, the walls, the roof, the garden, the path, the fence and the lamps", () => {
    const layout = layoutOf(siteSizeOf(emptyProgress()));
    for (const [row, plot] of PLOTS.entries()) {
      for (const which of HOUSE_WHICH) {
        const [x, z] = layout.site(row, which);
        const area = box([x, z], layout.size);
        for (let seed = 0; seed < SEEDS; seed++) {
          const words = houseWords(villagePicture(built([plot.houses, which, seed]), housePartsOf, true));
          const named = extentOf(words) as NonNullable<ReturnType<typeof extentOf>>;
          const label = `${plot.id} ${which} ${seed}`;
          expect(named.x[0], label).toBeGreaterThanOrEqual(area.x0 + KERB_WIDTH);
          expect(named.x[1], label).toBeLessThanOrEqual(area.x1 - KERB_WIDTH);
          expect(named.z[0], label).toBeGreaterThanOrEqual(area.z0 + KERB_WIDTH);
          expect(named.z[1], label).toBeLessThanOrEqual(area.z1 - KERB_WIDTH);
        }
      }
    }
  });

  it("has one size of site, 16 by 13, whatever was built: the village does not move as houses are built, and every house of every topic fits it (the houses of 23.12.2026)", () => {
    expect(SITE_SIZE).toEqual([16, 13]);
    expect(siteSizeOf(emptyProgress())).toEqual(SITE_SIZE);
    const all = built(["addition", "a", 5], ["addition", "b", 6], ["multiplication", "a", 7], ["multiplication", "b", 8]);
    expect(siteSizeOf(all)).toEqual(SITE_SIZE);
    expect(builtFits(all)).toBe(true);
  });

  it("takes the size of a site from what the topic of the houses says (`houseSize`) with the room inside the rim, and tries no seeds", () => {
    expect(siteOf([14, 9])).toEqual([Math.ceil(14 + 2 * (KERB_WIDTH + 0.2)), Math.ceil(9 + 2 * (KERB_WIDTH + 0.2))]);
    expect(topicSize({ ...PLOTS[0], size: (which) => (which === "a" ? [9, 6] : [7, 8]) })).toEqual(siteOf([9, 8]));
    for (const plot of PLOTS) {
      const size = topicSize(plot);
      for (const which of HOUSE_WHICH) {
        const [wide, deep] = plot.size(which);
        expect(Number.isInteger(wide) && Number.isInteger(deep), plot.id).toBe(true);
        expect(size[0], plot.id).toBeGreaterThanOrEqual(siteOf([wide, deep])[0]);
        expect(size[1], plot.id).toBeGreaterThanOrEqual(siteOf([wide, deep])[1]);
      }
      // the site of the village is the biggest of the topics', whole blocks, with no house built
      expect(siteSizeOf(emptyProgress())[0]).toBeGreaterThanOrEqual(size[0]);
      expect(siteSizeOf(emptyProgress())[1]).toBeGreaterThanOrEqual(size[1]);
    }
  });

  it("names for each theme one point of the scene for its label, halfway between the signs of its two sites, and none for a lawn", () => {
    const anchors = plotAnchors(villagePicture(emptyProgress()));
    expect(anchors.map((a) => a.id)).toEqual(["addition", "multiplication", "division"]);
    const layout = layoutOf(siteSizeOf(emptyProgress()));
    anchors.forEach((anchor, row) => {
      const [ax] = layout.site(row, "a");
      const [bx] = layout.site(row, "b");
      expect(anchor.at[0]).toBeCloseTo((ax + bx) / 2, 6);
      expect(anchor.at[1]).toBeGreaterThan(1);
    });
    expect(plotAnchors([])).toEqual([]);
  });

  it("puts a house by the middle of all it names, by whole cells, nothing left out, and moves what has a place of its own", () => {
    const house: Picture = [
      { word: "build", parts: [{ kind: "block", material: "stone", at: [4, 1, 4] }, { kind: "block", material: "stone", at: [6, 1, 6] }], placed: 2, building: 0, settle: true },
      { word: "decor", lamps: [[5, 7]], flowers: [[9, 4]] },
      { word: "finale", cat: [5, 9] },
      { word: "chest", at: [1, 1] },
    ];
    const named = extentOf(house) as NonNullable<ReturnType<typeof extentOf>>;
    const [dx, dz] = [Math.round(-(named.x[0] + named.x[1]) / 2), Math.round(-(named.z[0] + named.z[1]) / 2)];
    const placed = onSite(house, [0, 0]);
    expect((placed[0] as Extract<Word, { word: "build" }>).at).toEqual([dx, dz]);
    expect((placed[1] as Extract<Word, { word: "decor" }>).at).toEqual([dx, dz]);
    expect((placed[1] as Extract<Word, { word: "decor" }>).standing).toBe(true);
    expect((placed[1] as Extract<Word, { word: "decor" }>).flowers).toEqual([[9, 4]]);
    expect((placed[2] as Extract<Word, { word: "finale" }>).at).toEqual([dx, dz]);
    expect((placed[3] as Extract<Word, { word: "chest" }>).at).toEqual([1 + dx, 1 + dz]);
    // a house of the village stands whole: nothing of it grows in
    expect("settle" in placed[0]).toBe(false);
    const centred = extentOf(placed) as NonNullable<ReturnType<typeof extentOf>>;
    expect(Math.abs((centred.x[0] + centred.x[1]) / 2)).toBeLessThanOrEqual(0.5);
    expect(Math.abs((centred.z[0] + centred.z[1]) / 2)).toBeLessThanOrEqual(0.5);
    // a picture that names nothing has no middle and stays as it is
    expect(onSite([{ word: "chest", at: [1, 1] }], [0, 0])).toEqual([{ word: "chest", at: [1, 1] }]);
  });

  it("leaves the other site of the plot, and the other plot, marked and empty", () => {
    const words = villagePicture(built(["addition", "a", 4]));
    const layout = layoutOf(siteSizeOf(built(["addition", "a", 4])));
    const area = box(layout.site(0, "a"), layout.size);
    const blocks = blocksOf(words);
    expect(blocks.length).toBeGreaterThan(0);
    expect(blocks.every((b) => b.at[0] >= area.x0 && b.at[0] <= area.x1 && b.at[2] >= area.z0 && b.at[2] <= area.z1)).toBe(true);
    // every site of every plot is marked by its kerbs, built or not
    expect(sceneOf(words).items.filter((i) => i.kind === "kerb").length).toBe(PLOTS.length * HOUSE_WHICH.length * 8);
  });

  it("stands the same on the next visit: the village is made of the record alone, and the same record makes the same village", () => {
    const record = built(["addition", "a", 11], ["multiplication", "b", 12]);
    expect(JSON.stringify(villagePicture(record))).toBe(JSON.stringify(villagePicture(JSON.parse(JSON.stringify(record)) as Progress)));
    expect(villagePicture(record).filter((w) => w.word === "build").length).toBeGreaterThanOrEqual(2);
  });

  it("is made of the examples the lesson was made of when the record has them, and of the seed when it has none", () => {
    const seen: { which: string; seed: number; examples?: readonly string[] }[] = [];
    const spy: PartsOf = (_plot, which, seed, examples) => {
      seen.push({ which, seed, examples });
      return [{ word: "build", parts: [{ kind: "block", material: "stone", at: [0, 1, 0] }], placed: 1, building: 0 }];
    };
    villagePicture(built(["addition", "a", 0, ["a:1", "a:2"]], ["multiplication", "b", 7]), spy);
    // asked once, for the picture: the size of the site no longer weighs what was built
    expect(seen.filter((s) => s.seed === 0 && s.which === "a" && s.examples !== undefined)).toEqual([{ which: "a", seed: 0, examples: ["a:1", "a:2"] }]);
    expect(seen.some((s) => s.seed === 7 && s.which === "b" && s.examples === undefined)).toBe(true);
  });
});

describe("The night of the village", () => {
  it("brings the cat of the reward to each house that was built, and to no other site, and the houses stand where they stood by day", () => {
    const record = built(["addition", "a", 3], ["addition", "b", 4], ["multiplication", "a", 5]);
    const day = villagePicture(record);
    const night = villagePicture(record, housePartsOf, true);
    // the cat sits by its house by day as well, each in a coat of its own, and the day stays a day
    expect(sceneOf(day).items.filter((i) => i.kind === "reward")).toHaveLength(3);
    expect(sceneOf(day).night).toBe(false);
    expect(new Set(sceneOf(day).items.flatMap((i) => (i.kind === "reward" ? [i.coat ?? 0] : []))).size).toBe(3);
    expect(sceneOf(night).items.filter((i) => i.kind === "reward")).toHaveLength(3);
    expect(sceneOf(night).night).toBe(true);
    expect(blocksOf(night).map((b) => key(b)).sort()).toEqual(blocksOf(day).map((b) => key(b)).sort());
    expect(sceneOf(night).items.filter((i) => i.kind === "lamp").length).toBe(sceneOf(day).items.filter((i) => i.kind === "lamp").length);
    expect(sceneOf(day).items.filter((i) => i.kind === "lamp").length).toBeGreaterThan(0);
  });

  it("brings no cat to a village with nothing built, and each cat stands on the site of its own house", () => {
    expect(sceneOf(villagePicture(emptyProgress(), housePartsOf, true)).items.some((i) => i.kind === "reward")).toBe(false);
    const layout = layoutOf(siteSizeOf(built(["multiplication", "b", 5])));
    const night = villagePicture(built(["multiplication", "b", 5]), housePartsOf, true);
    const cat = sceneOf(night).items.find((i) => i.kind === "reward") as Item;
    const area = box(layout.site(1, "b"), layout.size);
    expect(cat.at[0]).toBeGreaterThan(area.x0);
    expect(cat.at[0]).toBeLessThan(area.x1);
    expect(cat.at[2]).toBeGreaterThan(area.z0);
    expect(cat.at[2]).toBeLessThan(area.z1);
  });

  it("has no night of its own by day: the cat of a house sits by it and brings no night, so the village is a day until the child asks for the night", () => {
    const finale: PartsOf = () => [{ word: "build", parts: [{ kind: "block", material: "stone", at: [0, 1, 0] }], placed: 1, building: 0 }, { word: "finale", cat: [0, 3] }];
    const scene = sceneOf(villagePicture(built(["addition", "a", 1]), finale));
    expect(scene.night).toBe(false);
    expect(scene.items.filter((i) => i.kind === "reward")).toHaveLength(1);
    expect(scene.items.filter((i) => i.kind === "block")).toHaveLength(1);
  });

  it("leaves a site empty when its house cannot be made, and the rest of the village stands", () => {
    const broken = { ...PLOTS[0], parts: () => { throw new Error("no house"); }, finale: null };
    expect(housePartsOf(broken, "a", 1)).toBeNull();
    expect(housePartsOf({ ...PLOTS[0], parts: null, finale: null }, "a", 1)).toBeNull();
    const none: PartsOf = () => null;
    expect(blocksOf(villagePicture(built(["addition", "a", 1]), none))).toEqual([]);
  });
});

describe("The lawns", () => {
  it("wait after the plots, one to a row, flat and with flowers, where the next themes will stand, in the column after the sites", () => {
    const words = villagePicture(emptyProgress());
    const lawns = plotsOf(words).filter((l) => l.state === "lawn");
    const layout = layoutOf(siteSizeOf(emptyProgress()));
    // the two rows the village had when the lawns were laid have one each; a row added later (division) has none
    const lawnRows = Array.from({ length: LAWN_ROWS }, (_, row) => row);
    expect(lawns.map((l) => l.at)).toEqual(lawnRows.map((row) => layout.lawn(row)));
    expect(lawns.map((l) => l.at)).toEqual([
      [-45, 10],
      [-45, 26],
    ]);
    expect(lawns.every((l) => l.size[0] === LAWN_WIDTH && l.size[1] === layout.size[1])).toBe(true);
    const scene = sceneOf(lawns);
    expect(scene.items.filter((i) => i.kind === "turf")).toHaveLength(2);
    expect(scene.items.filter((i) => i.kind === "flower").length).toBeGreaterThanOrEqual(8);
    expect(scene.items.some((i) => i.kind === "kerb" || i.kind === "sign")).toBe(false);
    // the lawn of a row is beside its first site, further out from the middle of the village, with a gap, and level with it
    for (const row of lawnRows) {
      const [a, lawn] = [layout.site(row, "a"), layout.lawn(row)];
      const side = Math.sign(a[0]);
      expect(side).not.toBe(0);
      expect((lawn[0] - a[0]) * side).toBe(layout.size[0] / 2 + SITE_GAP + LAWN_WIDTH / 2);
      expect(lawn[1]).toBe(a[1]);
    }
  });
});

describe("The places of the sites in the village", () => {
  it("are in four different parts of the village (the owner's decision of 22.12.2026): a site on each side of the square for each plot, the plots one north and one south of the main road", () => {
    const layout = layoutOf(siteSizeOf(emptyProgress()));
    for (const row of PLOTS.keys()) {
      const [a, b] = [layout.site(row, "a"), layout.site(row, "b")];
      // the two sites of a plot face each other across the middle of the village, at one depth
      expect(a[0]).toBeLessThan(0);
      expect(b[0]).toBeGreaterThan(0);
      expect(a[0]).toBeCloseTo(-b[0], 9);
      expect(a[1]).toBe(b[1]);
      expect(Math.abs(a[0]) - layout.size[0] / 2).toBe(SITE_PLACES[row].a.inner);
      // the front of each site, where its sign stands, is where SITE_PLACES says, whatever the size of the site
      expect(a[1] + layout.size[1] / 2).toBe(SITE_PLACES[row].a.front);
    }
    // the first plot north of the square's middle, the second south of it, more than a site apart
    expect(layout.site(0, "a")[1]).toBeLessThan(VILLAGE_SQUARE.z);
    expect(layout.site(1, "a")[1]).toBeGreaterThan(VILLAGE_SQUARE.z);
    expect(layout.site(1, "a")[1] - layout.site(0, "a")[1]).toBeGreaterThan(layout.size[1] + ROW_GAP);
  });

  it("keep their fronts and their inner edges when a site grows: a bigger site grows away from the square and back from its sign", () => {
    const small = layoutOf([10, 8]);
    const big = layoutOf([18, 14]);
    for (const row of PLOTS.keys()) {
      for (const which of HOUSE_WHICH) {
        const edge = (l: typeof small) => {
          const [x, z] = l.site(row, which);
          return [Math.abs(x) - l.size[0] / 2, z + l.size[1] / 2];
        };
        expect(edge(big)).toEqual(edge(small));
      }
    }
  });

  it("are given for a plot to come, south of the village, one row of sites further for each, none on another", () => {
    const layout = layoutOf(siteSizeOf(emptyProgress()));
    // the rows placed (the last of them division), and two rows to come after them
    const rows = [0, 1, 2, 3, 4];
    expect(SITE_PLACES.length).toBe(3);
    const boxes = rows.flatMap((row) => HOUSE_WHICH.map((which) => box(layout.site(row, which), layout.size)));
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(apart(a, b)).toBe(true)));
    expect(layout.site(4, "a")[1] - layout.site(3, "a")[1]).toBe(layout.size[1] + ROW_GAP);
  });
});
