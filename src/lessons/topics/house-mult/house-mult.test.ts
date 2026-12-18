/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { askHint, auditBalance, auditSpec, buildLesson, decodeTasks, emptyAccount, encodeTasks, entryText, fillLine, idsOf, learn, next, placesIn, start, submit, unnamedNumbers, viewOf } from "@/lessons/engine";
import type { Account, Lesson, Picture, Step, StepView } from "@/lessons/engine";
import { APPROVED_LANGUAGES, approvedTextProblems } from "@/test/approved";
import { MARGIN_X, MARGIN_Y, cameraFor, screenOf } from "@/world/cameras";
import type { CameraName } from "@/world/cameras";
import { ACTION_ZONE } from "@/world/layout";
import { ROW_PAUSE_SLOTS, countItems, describe as sceneOf, extentOf, extraItems } from "@/world/vocabulary";
import type { Item, Picture as WorldPicture, Vec3, Word } from "@/world/vocabulary";
import enA from "@/explain/multiplication/house-a.en.json";
import frA from "@/explain/multiplication/house-a.fr.json";
import koA from "@/explain/multiplication/house-a.ko.json";
import ruA from "@/explain/multiplication/house-a.ru.json";
import enB from "@/explain/multiplication/house-b.en.json";
import frB from "@/explain/multiplication/house-b.fr.json";
import koB from "@/explain/multiplication/house-b.ko.json";
import ruB from "@/explain/multiplication/house-b.ru.json";
import { MATERIALS, PART_KINDS, PLANS, builtOf, examplesOf, floorOf, frontOf, houseA, houseB, houseFinale, houseGroup, houseParts, houseSize, houseSpecOf, isGarden, partOf, roofLayer, sizeOf, yardFor } from "./index";
import type { PartKind, Plan, Which } from "./index";

/**
 * the houses of multiplication, on 1000 seeds: every part of a house is rows of blocks named in the condition, the numbers
 * of every part are in the bounds of lesson 3, a right answer puts the part up row after row with the blocks numbered
 * along the rows, the products of the parts of a house are all different, a lesson takes one plan and one pair of gardens,
 * and the house a list of examples makes is the house of the seed. the texts are the task's, word for word, in four languages.
 */

const SEEDS = 1000;
const WHICH: readonly Which[] = ["a", "b"];
const texts: Record<Which, Record<string, Record<string, string>>> = {
  a: { ru: ruA.lines, en: enA.lines, ko: koA.lines, fr: frA.lines },
  b: { ru: ruB.lines, en: enB.lines, ko: koB.lines, fr: frB.lines },
};
const houses = { a: Array.from({ length: SEEDS }, (_, seed) => buildLesson(houseA, seed)), b: Array.from({ length: SEEDS }, (_, seed) => buildLesson(houseB, seed)) };

/** the examples each house has, counted by hand: a part of a plan is one, and a garden is one for each pair of gardens the plan has */
const EXPECTED: Record<Which, number> = { a: 3 * 5 + 3 * 2 * 2, b: 3 * 5 + (2 + 1 + 2) * 2 };

/** a topic may not import the shell, so the way a picture of a lesson becomes a picture of the world is written here as well (src/lib/picture.ts) */
const worldPicture = (picture: Picture): WorldPicture => picture.map(({ word, params }) => ({ word, ...params }) as unknown as Word);
const scene = (picture: Picture) => sceneOf(worldPicture(picture));
type Placed = Item & { at: Vec3 };
const NUMBERED = ["block", "slab", "box", "flower", "post"];
const isExtra = (item: Item): boolean => "extra" in item && item.extra === true;
/** what is a part of a task: every numbered kind of thing that is not an extra */
const placed = (items: readonly Item[]): Placed[] => items.filter((i): i is Placed => NUMBERED.includes(i.kind) && !isExtra(i));
/** the parts of the house, not the posts of its fence */
const houseParts_ = (items: readonly Item[]): Placed[] => placed(items).filter((i) => i.kind !== "post");
const numOf = (item: Item): number | undefined => ("num" in item ? item.num : undefined);
const orderOf = (item: Item): number | undefined => ("order" in item ? item.order : undefined);
/** what grows in: the part just built, every block of it (with the row totals only the last block of each row carries a number, so a thing grows if it has an order) */
const growing = (picture: Picture): Placed[] => placed(scene(picture).items).filter((i) => orderOf(i) !== undefined);
const keysOf = (items: readonly Item[]): string[] => items.map((i) => i.key).sort();

/** the pairs of factors of lesson 3: (2, 2 to 9), (3, 2 to 5), (2 to 9, 5) */
const inLessonThree = (r: number, c: number): boolean => (r === 2 && c >= 2 && c <= 9) || (r === 3 && c >= 2 && c <= 5) || (r >= 2 && r <= 9 && c === 5);

const plansOf = (which: Which) => PLANS[which].map((plan, index) => ({ plan, index }));
/** every plan of a house with every pair of gardens it has */
const housesOf = (which: Which) => plansOf(which).flatMap(({ plan, index }) => plan.gardens.map((_, pair) => ({ plan, index, pair })));
const sizesOf = (lesson: Lesson): string[] => lesson.tasks.map((t) => `${t.numbers.r}x${t.numbers.c}`);
/** the sizes of the five parts of a plan that no garden changes */
const baseSizes = (which: Which, plan: Plan): string[] => PART_KINDS.filter((k) => !isGarden(k)).map((k) => `${sizeOf(which, plan, k).r}x${sizeOf(which, plan, k).c}`);

type Axis = "x" | "y" | "z";
const coordOf = (item: Placed, axis: Axis): number => item.at[axis === "x" ? 0 : axis === "y" ? 1 : 2];
/** the coordinate that is the same along a row of a part: the height of a wall row, the x or the z of the others */
const rowAxis = (kind: PartKind, plan: Plan): Axis => (kind === "back" || kind === "front" ? "y" : kind === "roof" ? plan.roofRows : kind === "top" ? plan.topRows : "x");

/** the whole house of a plan as the world's scene: every part standing, with what stands with it */
function wholeScene(which: Which, plan: Plan, pair: number) {
  const { parts, extras } = builtOf(which, plan, PART_KINDS, pair);
  return sceneOf([{ word: "build", parts, extras, placed: parts.length, building: 0 }]);
}

describe("The plans of the houses of multiplication", () => {
  it("are at least three for each house, and the two houses share no plan and no sizes of the parts", () => {
    for (const which of WHICH) expect(PLANS[which].length).toBeGreaterThanOrEqual(3);
    const a = PLANS.a.map((p) => JSON.stringify(p));
    for (const plan of PLANS.b) expect(a).not.toContain(JSON.stringify(plan));
    const sizes = (which: Which) => PLANS[which].map((plan) => baseSizes(which, plan).join(","));
    for (const one of sizes("a")) expect(sizes("b")).not.toContain(one);
    expect(new Set([...sizes("a"), ...sizes("b")]).size).toBe(PLANS.a.length + PLANS.b.length);
    // the width is odd, so that the door stands in the middle of the facade
    for (const which of WHICH) for (const plan of PLANS[which]) expect(plan.width % 2, `${which} ${JSON.stringify(plan)}`).toBe(1);
  });

  it("have the sample of the addendum as the first plan of the house at the lesson: 5 by 3, walls 2 by 7, front 2 by 4, roof 7 by 5 and 3 by 5, path 2 rows", () => {
    const sample = Object.fromEntries(PART_KINDS.filter((k) => !isGarden(k)).map((k) => [k, sizeOf("a", PLANS.a[0], k)]));
    expect(PLANS.a[0]).toMatchObject({ width: 5, depth: 3, height: 2 });
    expect(sample).toMatchObject({ back: { r: 2, c: 7 }, front: { r: 2, c: 4 }, roof: { r: 7, c: 5 }, top: { r: 3, c: 5 }, path: { r: 2 } });
    expect(sizeOf("a", PLANS.a[0], "garden", 0).r).toBe(2);
    expect(sizeOf("a", PLANS.a[0], "small", 0).r).toBe(3);
  });

  it("make every part rows of the same length, with the two factors in the bounds of lesson 3, every row on a line of its own, in every plan", () => {
    for (const which of WHICH) {
      for (const { plan, index, pair } of housesOf(which)) {
        for (const kind of PART_KINDS) {
          const { rows } = partOf(which, plan, kind, pair);
          const where = `${which} plan ${index} pair ${pair} ${kind}`;
          expect(new Set(rows.map((row) => row.length)).size, where).toBe(1);
          const { r, c } = sizeOf(which, plan, kind, pair);
          expect(inLessonThree(r, c), `${where} is ${r} by ${c}`).toBe(true);
          expect(new Set(rows.flat().map((p) => p.at.join(","))).size, where).toBe(r * c);
          // a row is one line: the height of a wall, the x or the z of the rest, and no two rows are on the same line
          const scenePart = sceneOf([{ word: "build", parts: rows.flat(), placed: 0, building: r * c, rowSize: c }]);
          const items = placed(scenePart.items);
          const axis = rowAxis(kind, plan);
          const lines = Array.from({ length: r }, (_, k) => new Set(items.slice(k * c, (k + 1) * c).map((i) => coordOf(i, axis))));
          for (const line of lines) expect(line.size, `${where} one line to a row`).toBe(1);
          expect(new Set(lines.map((l) => [...l][0])).size, `${where} a line for each row`).toBe(r);
        }
      }
    }
  });

  it("have every product of the parts of a house different, whichever pair of gardens it takes (agreement 29)", () => {
    for (const which of WHICH) {
      for (const { plan, index, pair } of housesOf(which)) {
        const products = PART_KINDS.map((kind) => {
          const { r, c } = sizeOf(which, plan, kind, pair);
          return r * c;
        });
        expect(new Set(products).size, `${which} plan ${index} pair ${pair}: ${products.join(" ")}`).toBe(PART_KINDS.length);
      }
    }
  });

  it("differ from one another in at least three of the five parts that no garden changes, every plan of a house from every other", () => {
    for (const which of WHICH) {
      for (const [i, one] of plansOf(which).entries()) {
        for (const other of plansOf(which).slice(i + 1)) {
          const [x, y] = [baseSizes(which, one.plan), baseSizes(which, other.plan)];
          expect(x.filter((size, k) => size !== y[k]).length, `${which} plans ${one.index} and ${other.index}`).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it("make the garden examples the pairs of gardens: the big one from 6 to 9 flowers in a row, the small one 3 or 4, and every pair has its own products", () => {
    const big = new Set<number>();
    const small = new Set<number>();
    for (const which of WHICH) {
      for (const { plan } of plansOf(which)) {
        plan.gardens.forEach(([n, m], pair) => {
          expect(sizeOf(which, plan, "garden", pair)).toEqual({ r: 2, c: n });
          expect(sizeOf(which, plan, "small", pair)).toEqual({ r: 3, c: m });
          big.add(n);
          small.add(m);
        });
      }
    }
    expect([...big].sort()).toEqual([6, 8, 9]);
    expect([...small].sort()).toEqual([3, 4]);
  });
});

describe("The house a plan makes (W10)", () => {
  type Block = Extract<Item, { kind: "block" }>;
  const blocksOf = (which: Which, plan: Plan, pair: number): Block[] => wholeScene(which, plan, pair).items.filter((i): i is Block => i.kind === "block");
  const cellsOf = (blocks: readonly Block[]) => new Set(blocks.map((b) => `${b.at[0]},${b.at[2]}`));

  it("has no block twice and no hole in the floor, the lower roof or the upper roof, and the floor under the walls", () => {
    for (const which of WHICH) {
      for (const { plan, index, pair } of housesOf(which)) {
        const where = `${which} plan ${index}`;
        const blocks = blocksOf(which, plan, pair);
        expect(new Set(blocks.map((b) => b.at.join(","))).size, where).toBe(blocks.length);
        const floor = floorOf(which, plan);
        expect(floor).toHaveLength(plan.width * plan.depth);
        for (const layer of [1, roofLayer(plan), roofLayer(plan) + 1]) {
          const cells = blocks.filter((b) => b.at[1] === layer);
          const xs = cells.map((p) => p.at[0]);
          const zs = cells.map((p) => p.at[2]);
          expect(cells.length, `${where} layer ${layer}`).toBe((Math.max(...xs) - Math.min(...xs) + 1) * (Math.max(...zs) - Math.min(...zs) + 1));
        }
      }
    }
  });

  it("closes the ring of the walls on every layer but the door cell, with logs in the corners, and nothing stands in the doorway", () => {
    for (const which of WHICH) {
      for (const { plan, index, pair } of housesOf(which)) {
        const hw = (plan.width - 1) / 2;
        const zf = frontOf(plan);
        const blocks = blocksOf(which, plan, pair);
        for (let y = 2; y < 2 + plan.height; y++) {
          const layer = blocks.filter((b) => b.at[1] === y);
          const wanted = new Set<string>();
          for (let x = -hw; x <= hw; x++) for (let z = -1; z <= zf; z++) if (Math.abs(x) === hw || z === -1 || z === zf) wanted.add(`${x},${z}`);
          // the doorway is open on the layers of the door; a taller wall has a lintel over it
          if (y < 4) wanted.delete(`0,${zf}`);
          expect(cellsOf(layer), `${which} plan ${index} layer ${y}`).toEqual(wanted);
          for (const [x, z] of [[hw, zf], [-hw, zf], [hw, -1], [-hw, -1]]) expect(layer.find((b) => b.at[0] === x && b.at[2] === z)?.material, `${which} plan ${index} corner`).toBe("log");
        }
        expect(blocks.some((b) => b.at[1] >= 2 && b.at[1] <= 3 && b.at[0] === 0 && b.at[2] === zf), `${which} plan ${index}`).toBe(false);
      }
    }
  });

  it("has a facade that is the same either side of the door, a door in the middle with its leaf, a porch, and window boxes under the windows", () => {
    for (const which of WHICH) {
      for (const { plan, index, pair } of housesOf(which)) {
        const where = `${which} plan ${index}`;
        const hw = (plan.width - 1) / 2;
        const zf = frontOf(plan);
        const world = wholeScene(which, plan, pair);
        const front = world.items.filter((i): i is Block => i.kind === "block" && i.at[2] === zf && i.at[1] >= 2);
        for (const b of front) {
          const mirror = front.find((o) => o.at[0] === -b.at[0] && o.at[1] === b.at[1]);
          expect(mirror?.material, `${where} ${b.at}`).toBe(b.material);
        }
        const windows = front.filter((b) => b.material === "window").map((b) => b.at[0]);
        expect(windows.length, where).toBe(hw >= 2 ? 2 : 0);
        const extras = extraItems(world).filter((i) => i.kind === "box");
        const door = extras.find((i) => i.kind === "box" && i.material === "doorLeaf");
        expect(door?.at[0], where).toBe(0);
        expect(door?.kind === "box" ? door.size[1] : 0, where).toBe(2);
        expect(extras.some((i) => i.kind === "box" && i.material === "porch" && i.at[0] === 0), where).toBe(true);
        const boxes = extras.filter((i) => i.kind === "box" && i.material === "flowerBox").map((i) => i.at[0]);
        expect(boxes.sort(), where).toEqual([...windows].sort());
        // the extras have no number and are not counted
        expect(extras.every((i) => numOf(i) === undefined), where).toBe(true);
        expect(countItems(world, "box"), where).toBe(0);
      }
    }
  });

  it("stands the roof out a block past the walls on every side, the upper layer on the walls, and the ridge and the chimney on the upper layer", () => {
    for (const which of WHICH) {
      for (const { plan, index, pair } of housesOf(which)) {
        const where = `${which} plan ${index}`;
        const hw = (plan.width - 1) / 2;
        const zf = frontOf(plan);
        const blocks = blocksOf(which, plan, pair);
        const lower = blocks.filter((b) => b.at[1] === roofLayer(plan));
        expect(Math.max(...lower.map((b) => b.at[0])), where).toBe(hw + 1);
        expect(Math.min(...lower.map((b) => b.at[0])), where).toBe(-(hw + 1));
        expect(Math.max(...lower.map((b) => b.at[2])), where).toBe(zf + 1);
        expect(Math.min(...lower.map((b) => b.at[2])), where).toBe(-2);
        const upper = blocks.filter((b) => b.at[1] === roofLayer(plan) + 1);
        const upperCells = cellsOf(upper);
        expect(upper.every((b) => b.material === MATERIALS[which].roof), where).toBe(true);
        for (const cell of upperCells) expect(cellsOf(lower).has(cell), where).toBe(true);
        for (const b of blocks.filter((o) => o.at[1] >= roofLayer(plan) + 2)) {
          // each block of the ridge and the chimney stands on a block of the layer under it
          expect(blocks.some((o) => o.at[0] === b.at[0] && o.at[2] === b.at[2] && o.at[1] === b.at[1] - 1), `${where} ${b.at}`).toBe(true);
        }
        expect(blocks.filter((o) => o.material === "brick"), where).toHaveLength(2);
      }
    }
  });

  it("holds nothing in the air: every block stands on a block or is joined in its layer to one that does, and the layers are one after another", () => {
    for (const which of WHICH) {
      for (const { plan, index, pair } of housesOf(which)) {
        const blocks = blocksOf(which, plan, pair);
        const has = new Set(blocks.map((b) => b.at.join(",")));
        const layers = new Map<number, Block[]>();
        for (const b of blocks) layers.set(b.at[1], [...(layers.get(b.at[1]) ?? []), b]);
        const heights = [...layers.keys()].sort((x, y) => x - y);
        expect(heights, `${which} plan ${index}`).toEqual(Array.from({ length: heights.length }, (_, i) => i + 1));
        for (const [y, layer] of layers) {
          if (y === 1) continue;
          const cells = new Map(layer.map((b) => [`${b.at[0]},${b.at[2]}`, b]));
          const held = new Set(layer.filter((b) => has.has([b.at[0], y - 1, b.at[2]].join(","))).map((b) => `${b.at[0]},${b.at[2]}`));
          for (let grew = true; grew; ) {
            grew = false;
            for (const key of cells.keys()) {
              if (held.has(key)) continue;
              const [x, z] = key.split(",").map(Number);
              if ([`${x + 1},${z}`, `${x - 1},${z}`, `${x},${z + 1}`, `${x},${z - 1}`].some((n) => held.has(n))) {
                held.add(key);
                grew = true;
              }
            }
          }
          expect(held.size, `${which} plan ${index} layer ${y}`).toBe(cells.size);
        }
      }
    }
  });

  it("is made of the surfaces of its own house: stone walls and a pink roof at the lesson, plaster walls and a blue roof for home, logs in the corners", () => {
    for (const which of WHICH) {
      for (const { plan, pair } of housesOf(which)) {
        const blocks = blocksOf(which, plan, pair);
        const of = (layer: number) => new Set(blocks.filter((b) => b.at[1] === layer).map((b) => b.material));
        expect([...of(1)]).toEqual([MATERIALS[which].floor]);
        expect([...of(2)].sort()).toEqual([MATERIALS[which].wall, "log"].sort());
        expect([...of(roofLayer(plan))]).toEqual([MATERIALS[which].roof]);
      }
    }
    expect(MATERIALS.a.wall).toBe("stone");
    expect(MATERIALS.b.wall).toBe("plaster");
    expect(MATERIALS.a.roof).not.toBe(MATERIALS.b.roof);
    expect(MATERIALS.a.floor).not.toBe(MATERIALS.b.floor);
  });

  it("puts every flower, tile, lamp, fence post and the cat inside the place of the lesson, and the walls and the flowers apart", () => {
    for (const which of WHICH) {
      for (const { plan, index, pair } of housesOf(which)) {
        const picture: WorldPicture = [...houseFinaleOf(which, index, pair)];
        const box = extentOf(picture);
        expect(box, `${which} plan ${index}`).not.toBeNull();
        if (!box) continue;
        expect(box.x[0], `${which} plan ${index}`).toBeGreaterThanOrEqual(ACTION_ZONE.x0);
        expect(box.x[1], `${which} plan ${index}`).toBeLessThanOrEqual(ACTION_ZONE.x1);
        expect(box.z[0], `${which} plan ${index}`).toBeGreaterThanOrEqual(ACTION_ZONE.z0);
        expect(box.z[1], `${which} plan ${index}`).toBeLessThanOrEqual(ACTION_ZONE.z1);
        const world = sceneOf(picture);
        const hw = (plan.width - 1) / 2;
        for (const flower of world.items.filter((i) => i.kind === "flower")) expect(Math.abs(flower.at[0]), `${which} plan ${index}`).toBeGreaterThan(hw + 1);
        // the path leads from the porch to the gate, and the cat of the finale sits on it
        const tiles = world.items.filter((i) => i.kind === "slab");
        expect(tiles).toHaveLength(2 * plan.path);
        expect(Math.min(...tiles.map((t) => t.at[2]))).toBeGreaterThan(frontOf(plan) + 1);
        expect(Math.max(...tiles.map((t) => t.at[2]))).toBeLessThanOrEqual(7);
        const cat = world.items.find((i) => i.kind === "reward");
        expect(cat?.at[0]).toBe(0);
        expect(cat?.at[2]).toBeGreaterThanOrEqual(Math.min(...tiles.map((t) => t.at[2])));
        expect(cat?.at[2]).toBeLessThanOrEqual(Math.max(...tiles.map((t) => t.at[2])));
      }
    }
  });

  /** the picture of a whole house of a plan with its yard and the cat, by the names of the plan and the pair of gardens */
  function houseFinaleOf(which: Which, plan: number, pair: number): WorldPicture {
    const lesson = houses[which].find((l) => l.tasks[0].numbers.plan === plan && l.tasks[l.tasks.length - 1].numbers.pair === pair);
    if (!lesson) throw new Error(`no lesson of ${which} has plan ${plan} and pair ${pair}`);
    return houseFinale(which, lesson.seed);
  }

  it("stays whole in the picture of the house camera and of the village camera, on a tall phone, a phone with its panel, the world beside its panel and a wide screen", () => {
    const aspects = [390 / 844, 390 / 350, 760 / 835, 1200 / 800, 1.8];
    const problems: string[] = [];
    for (const which of WHICH) {
      for (const { index, pair } of housesOf(which)) {
        const picture = houseFinaleOf(which, index, pair);
        const named = extentOf(picture);
        const items = sceneOf(picture).items;
        for (const camera of ["house", "village"] as CameraName[]) {
          for (const aspect of aspects) {
            const screen = screenOf(cameraFor(camera, aspect, named), aspect, 1);
            for (const item of items) {
              for (const dx of [-0.5, 0.5]) {
                for (const dz of [-0.5, 0.5]) {
                  const spot = screen([item.at[0] + dx, item.at[1], item.at[2] + dz]);
                  const across = spot ? spot.x / aspect : -1;
                  if (!spot || across < MARGIN_X - 1e-6 || across > 1 - MARGIN_X + 1e-6 || spot.y < MARGIN_Y - 1e-6 || spot.y > 1 - MARGIN_Y + 1e-6) problems.push(`${which} plan ${index} ${camera} ${aspect.toFixed(2)} ${item.kind} ${item.at.join(",")}`);
                }
              }
            }
          }
        }
      }
    }
    expect(problems.slice(0, 5)).toEqual([]);
  });
});

describe("The tasks of the houses of multiplication, on 1000 seeds", () => {
  it("are seven, one for each part, in the order of building, each with one step", () => {
    for (const which of WHICH) {
      for (const lesson of houses[which]) {
        expect(lesson.form).toBe("house");
        expect(lesson.tasks.map((t) => t.kind)).toEqual([...PART_KINDS]);
        expect(lesson.steps.map((s) => s.taskIndex)).toEqual([0, 1, 2, 3, 4, 5, 6]);
        expect(lesson.steps.map((s) => s.part?.id)).toEqual(PART_KINDS.map((k) => `part.${k}`));
      }
    }
  });

  it("keep every part to rows and a row in the bounds of lesson 3, with the answer r times c, one plan for the whole house and one pair of gardens for both gardens", () => {
    for (const which of WHICH) {
      for (const lesson of houses[which]) {
        const plan = lesson.tasks[0].numbers.plan;
        const pair = lesson.tasks[5].numbers.pair;
        expect(plan).toBeGreaterThanOrEqual(0);
        expect(plan).toBeLessThan(PLANS[which].length);
        expect(lesson.tasks[6].numbers.pair).toBe(pair);
        expect(pair).toBeLessThan(PLANS[which][plan].gardens.length);
        lesson.tasks.forEach((task, i) => {
          const { r, c, total } = task.numbers;
          const where = `${which} seed ${lesson.seed} ${task.kind}`;
          expect(task.numbers.plan, where).toBe(plan);
          expect(inLessonThree(r, c), `${where} ${r} by ${c}`).toBe(true);
          expect(total, where).toBe(r * c);
          expect(lesson.steps[i].answer, where).toBe(r * c);
          expect({ r, c }, where).toEqual(sizeOf(which, PLANS[which][plan], task.kind as PartKind, pair));
        });
        // agreement 29: the products of the parts of one house are all different
        expect(new Set(lesson.tasks.map((t) => t.numbers.total)).size, `${which} seed ${lesson.seed}`).toBe(PART_KINDS.length);
      }
    }
  });

  it("pass every rule of the engine on 1000 seeds, the entry of every step included, in all four languages", () => {
    for (const which of WHICH) expect(auditSpec(houseSpecOf(which), { seeds: SEEDS, texts: texts[which], requireEntry: true }), which).toEqual([]);
  });

  it("have the examples of the group counted, all of them reachable, a lesson of every seed with no repeat, the number of the group the count of going through it, and the lessons of 30 in a row even (E14, E15, E18)", () => {
    for (const which of WHICH) {
      expect(examplesOf(which)).toHaveLength(EXPECTED[which]);
      expect(auditBalance(houseSpecOf(which), [{ group: houseGroup(which), expected: EXPECTED[which] }]), which).toEqual([]);
    }
  });

  it("keep to one plan and one pair of gardens in a lesson made with the account of a device, however many lessons the account has", () => {
    for (const which of WHICH) {
      const spec = houseSpecOf(which);
      let account: Account = emptyAccount();
      const plans = new Map<number, number>();
      for (let n = 0; n < 120; n++) {
        const lesson = buildLesson(spec, n * 7919, account);
        expect(new Set(lesson.tasks.map((t) => t.numbers.plan)).size, `${which} lesson ${n}`).toBe(1);
        expect(lesson.tasks[5].numbers.pair).toBe(lesson.tasks[6].numbers.pair);
        expect(new Set(lesson.tasks.map((t) => t.numbers.total)).size, `${which} lesson ${n}`).toBe(PART_KINDS.length);
        expect(lesson.soft, `${which} lesson ${n}`).toBe(0);
        plans.set(lesson.tasks[0].numbers.plan, (plans.get(lesson.tasks[0].numbers.plan) ?? 0) + 1);
        account = learn(account, lesson, { ...start(lesson), step: lesson.steps.length, phase: "finished" });
      }
      // by the weights the plans come in turn
      const counts = [...plans.values()];
      expect(counts).toHaveLength(PLANS[which].length);
      expect(Math.max(...counts) - Math.min(...counts), which).toBeLessThanOrEqual(3);
    }
  });

  it("give the same lesson for the same seed, and take all the plans of the house over the seeds, each with all its pairs of gardens", () => {
    for (const which of WHICH) {
      expect(JSON.stringify(buildLesson(houseSpecOf(which), 123))).toBe(JSON.stringify(buildLesson(houseSpecOf(which), 123)));
      const counts = new Map<string, number>();
      for (const lesson of houses[which]) {
        const key = `${lesson.tasks[0].numbers.plan}:${lesson.tasks[5].numbers.pair}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      const all = housesOf(which).map(({ index, pair }) => `${index}:${pair}`);
      expect([...counts.keys()].sort()).toEqual(all.sort());
      for (const count of counts.values()) expect(count, `${which} houses over 1000 seeds`).toBeGreaterThan(SEEDS / all.length / 3);
    }
  });

  it("differ between two seeds: another plan changes at least three parts, the same plan keeps the five parts that no garden changes", () => {
    for (const which of WHICH) {
      const sample = houses[which].slice(0, 150);
      for (const [i, first] of sample.entries()) {
        for (const second of sample.slice(i + 1)) {
          const [x, y] = [sizesOf(first), sizesOf(second)];
          const different = x.filter((size, k) => size !== y[k]).length;
          if (first.tasks[0].numbers.plan !== second.tasks[0].numbers.plan) expect(different, `${which} seeds ${first.seed} and ${second.seed}`).toBeGreaterThanOrEqual(3);
          else expect(x.slice(0, 5), `${which} seeds ${first.seed} and ${second.seed}`).toEqual(y.slice(0, 5));
        }
      }
    }
  });

  it("give the two houses different plans over all seeds", () => {
    const sizes = (which: Which) => new Set(houses[which].map((l) => sizesOf(l).slice(0, 5).join(",")));
    for (const one of sizes("a")) expect(sizes("b")).not.toContain(one);
  });
});

describe("The pictures of the houses of multiplication", () => {
  const steps = (lesson: Lesson): readonly Step[] => lesson.steps;
  const partBlocks = (which: Which, lesson: Lesson, upTo: number): number => floorOf(which, PLANS[which][lesson.tasks[0].numbers.plan]).length + lesson.tasks.slice(0, upTo).reduce((sum, t) => sum + t.numbers.total, 0);

  it("show before the answer the floor and the parts built, with nothing of the part asked for and nothing to count it by", () => {
    for (const which of WHICH) {
      for (const lesson of houses[which].slice(0, 300)) {
        for (const step of steps(lesson)) {
          const before = scene(step.before);
          const where = `${which} seed ${lesson.seed} ${step.kind}`;
          expect(placed(before.items).filter((i) => numOf(i) !== undefined), where).toHaveLength(0);
          expect(step.before.flatMap((item) => item.shown ?? []), where).not.toContain("total");
          expect(placed(before.items), where).toHaveLength(partBlocks(which, lesson, step.index));
          expect(step.hintPicture, where).toBeNull();
        }
      }
    }
  });

  it("stand the floor from the start: the first picture of every lesson holds the floor and nothing numbered", () => {
    for (const which of WHICH) {
      for (const lesson of houses[which].slice(0, 100)) {
        const plan = PLANS[which][lesson.tasks[0].numbers.plan];
        const first = placed(scene(lesson.steps[0].before).items);
        expect(first).toHaveLength(plan.width * plan.depth);
        expect(first.every((i) => i.kind === "block" && i.material === MATERIALS[which].floor && i.at[1] === 1)).toBe(true);
      }
    }
  });

  it("put up, after the answer, exactly r times c parts, in r rows of c, the number over the last block of each row only and saying how many stand by then (c, 2c, 3c, to r times c), the rows next to one another in their row", () => {
    for (const which of WHICH) {
      for (const lesson of houses[which]) {
        const plan = PLANS[which][lesson.tasks[0].numbers.plan];
        for (const step of lesson.steps) {
          const { r, c, total } = lesson.tasks[step.taskIndex].numbers;
          const where = `${which} seed ${lesson.seed} ${step.kind}`;
          const made = growing(step.after).sort((x, y) => (orderOf(x) ?? 0) - (orderOf(y) ?? 0));
          expect(made, where).toHaveLength(total);
          // a row is read as a row (F4-TEXTS.md, item 16): the totals stand over the last block of each row, 5, 10, 15 for three rows of 5
          expect(
            made.flatMap((item, i) => (numOf(item) === undefined ? [] : [[i, numOf(item)]])),
            where,
          ).toEqual(Array.from({ length: r }, (_, k) => [(k + 1) * c - 1, (k + 1) * c]));
          const axis = rowAxis(step.kind as PartKind, plan);
          const rows = Array.from({ length: r }, (_, k) => made.slice(k * c, (k + 1) * c));
          for (const row of rows) expect(new Set(row.map((m) => coordOf(m, axis))).size, `${where} one line to a row`).toBe(1);
          expect(new Set(rows.map((row) => coordOf(row[0], axis))).size, `${where} a line for each row`).toBe(r);
          rows.forEach((row, k) => {
            // the numbers of a row go from block to block next to one another; the front wall has the doorway between its two halves
            row.slice(1).forEach((m, i) => expect(Math.hypot(m.at[0] - row[i].at[0], m.at[1] - row[i].at[1], m.at[2] - row[i].at[2]), `${where} row ${k + 1}`).toBeCloseTo(step.kind === "front" && row[i].at[0] < 0 && m.at[0] > 0 ? 2 : 1, 5));
            // the blocks of a row come one after another, and a pause lies between one row and the next
            const order = row.map((m) => orderOf(m) ?? NaN);
            expect(order, where).toEqual(Array.from({ length: c }, (_, i) => order[0] + i));
            if (k > 0) expect((orderOf(row[0]) ?? NaN) - (orderOf(rows[k - 1][c - 1]) ?? NaN), `${where} pause`).toBe(1 + ROW_PAUSE_SLOTS);
          });
          expect(orderOf(made[0]), where).toBe(0);
        }
      }
    }
  });

  it("number nothing that stands without a task: the door, the porch, the window boxes, the lintel, the ridge and the chimney are extras that grow with their part", () => {
    for (const which of WHICH) {
      for (const lesson of houses[which].slice(0, 200)) {
        const plan = PLANS[which][lesson.tasks[0].numbers.plan];
        const extrasOf = (kind: PartKind) => extraItems(scene(lesson.steps[PART_KINDS.indexOf(kind)].after)).map((i) => (i.kind === "box" ? i.material : i.kind === "block" ? i.material : i.kind));
        const front = extrasOf("front");
        expect(front.filter((m) => m === "doorLeaf")).toHaveLength(1);
        expect(front.filter((m) => m === "porch")).toHaveLength(1);
        expect(front.filter((m) => m === "flowerBox")).toHaveLength(plan.width >= 5 ? 2 : 0);
        expect(front.filter((m) => m === "log")).toHaveLength(plan.height - 2);
        const top = extrasOf("top").filter((m) => m !== "doorLeaf" && m !== "porch" && m !== "flowerBox" && m !== "log");
        expect(top.filter((m) => m === "brick")).toHaveLength(2);
        expect(top.filter((m) => m === MATERIALS[which].roof).length).toBeGreaterThanOrEqual(1);
        // the extras of an earlier part stand, with no order, while the next part grows
        const later = scene(lesson.steps[PART_KINDS.indexOf("roof")].before);
        expect(extraItems(later).filter((i) => i.kind === "box" && i.material === "doorLeaf")).toHaveLength(1);
        expect(extraItems(later).every((i) => orderOf(i) === undefined)).toBe(true);
        for (const step of lesson.steps) expect(extraItems(scene(step.after)).every((i) => numOf(i) === undefined)).toBe(true);
      }
    }
  });

  it("keep the parts built standing, and never grow a block twice: what one step shows after is what the next shows before", () => {
    for (const which of WHICH) {
      for (const lesson of houses[which].slice(0, 300)) {
        for (const step of lesson.steps.slice(1)) {
          const before = scene(step.before).items.map((i) => i.key).sort();
          const after = scene(lesson.steps[step.index - 1].after).items.map((i) => i.key).sort();
          expect(before, `${which} seed ${lesson.seed} ${step.kind}`).toEqual(after);
          expect(scene(step.before).items.every((i) => orderOf(i) === undefined)).toBe(true);
          expect(new Set(before).size, `${which} seed ${lesson.seed} ${step.kind}`).toBe(before.length);
        }
      }
    }
  });

  it("keep the yard of the whole house in every picture of the lesson, so that the camera stands still while the house grows", () => {
    for (const which of WHICH) {
      for (const lesson of houses[which].slice(0, 200)) {
        const whole = JSON.stringify(extentOf(worldPicture(lesson.steps[0].before)));
        for (const step of lesson.steps) {
          expect(JSON.stringify(extentOf(worldPicture(step.before))), `${which} seed ${lesson.seed} ${step.kind}`).toBe(whole);
          expect(JSON.stringify(extentOf(worldPicture(step.after))), `${which} seed ${lesson.seed} ${step.kind}`).toBe(whole);
        }
      }
    }
  });

  it("show the windows in the rows of the walls as blocks of their own material, and the flowers and the tiles as what they are", () => {
    for (const which of WHICH) {
      for (const lesson of houses[which].slice(0, 100)) {
        const plan = PLANS[which][lesson.tasks[0].numbers.plan];
        const kinds = (kind: PartKind) => growing(lesson.steps[PART_KINDS.indexOf(kind)].after).map((i) => (i.kind === "block" ? i.material : i.kind));
        const hw = (plan.width - 1) / 2;
        expect(kinds("back").filter((m) => m === "window")).toHaveLength(sizeOf(which, plan, "back").c > 0 ? 1 + 2 * (plan.depth % 2 === 1 ? 1 : 2) : 0);
        expect(kinds("front").filter((m) => m === "window")).toHaveLength(hw >= 2 ? 2 : 0);
        expect(new Set(kinds("path"))).toEqual(new Set(["slab"]));
        expect(new Set(kinds("garden"))).toEqual(new Set(["flower"]));
        expect(new Set(kinds("small"))).toEqual(new Set(["flower"]));
        expect(new Set(kinds("roof"))).toEqual(new Set([MATERIALS[which].roof]));
      }
    }
  });

  it("show the dots of the hint as the rows of the part: r rows of c, all dotted", () => {
    for (const which of WHICH) {
      for (const lesson of houses[which].slice(0, 100)) {
        for (const step of lesson.steps) {
          const { r, c, total } = lesson.tasks[step.taskIndex].numbers;
          expect(step.hintDots, `${which} ${step.kind}`).toEqual([{ rows: r, cols: c, filled: total }]);
        }
      }
    }
  });

  it("use only the world's word build", () => {
    const words = new Set(houses.a.slice(0, 50).flatMap((l) => l.steps.flatMap((s) => [...s.before, ...s.after].map((i) => i.word))));
    expect([...words].sort()).toEqual(["build"]);
  });
});

describe("The village and the finale of the houses of multiplication", () => {
  const blocksIn = (picture: WorldPicture) => sceneOf(picture).items.filter((i) => NUMBERED.includes(i.kind));

  it("give the village the whole house of the lesson with its lamps and its fence and a gate, no night, every part standing with no number and no growing", () => {
    for (const which of WHICH) {
      for (const seed of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 99, 777]) {
        const lesson = buildLesson(houseSpecOf(which), seed);
        const village = sceneOf(houseParts(which, seed));
        const plan = PLANS[which][lesson.tasks[0].numbers.plan];
        const everything = floorOf(which, plan).length + lesson.tasks.reduce((sum, t) => sum + t.numbers.total, 0);
        expect(houseParts_(village.items), `${which} seed ${seed}`).toHaveLength(everything);
        expect(village.items.every((i) => numOf(i) === undefined && orderOf(i) === undefined), `${which} seed ${seed}`).toBe(true);
        expect(village.night).toBe(false);
        expect(countItems(village, "lamp")).toBe(2);
        expect(countItems(village, "reward")).toBe(0);
        const posts = village.items.filter((i) => i.kind === "post");
        expect(posts.some((p) => p.at[0] === 0)).toBe(false);
        expect(posts.length).toBeGreaterThan(10);
        expect(village.items.filter((i) => i.kind === "rail").length).toBeGreaterThanOrEqual(4);
        // it is the house the lesson ended with, with what stands with its parts
        const last = scene(lesson.steps[6].after).items;
        expect(keysOf(last)).toEqual(keysOf(village.items.filter((i) => !["lamp", "post", "rail"].includes(i.kind))));
      }
    }
  });

  it("give the finale the same house with the lamps and the fence growing in, the cat of the reward on the path, and the night", () => {
    for (const which of WHICH) {
      for (const seed of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 99, 777]) {
        const finale = sceneOf(houseFinale(which, seed));
        expect(finale.night).toBe(true);
        expect(countItems(finale, "reward")).toBe(1);
        expect(countItems(finale, "lamp")).toBe(2);
        expect(finale.items.every((i) => numOf(i) === undefined)).toBe(true);
        expect(keysOf(blocksIn(houseFinale(which, seed)))).toEqual(keysOf(blocksIn(houseParts(which, seed))));
        expect(finale.items.some((i) => i.kind === "post" && orderOf(i) !== undefined)).toBe(true);
      }
    }
  });

  it("give the village the ground a house needs: the whole yard in whole blocks, the most of the plans when no seed is named, and always inside the place of the lesson", () => {
    for (const which of WHICH) {
      const [wide, deep] = houseSize(which);
      expect(wide).toBeLessThanOrEqual(ACTION_ZONE.x1 - ACTION_ZONE.x0);
      expect(deep).toBeLessThanOrEqual(ACTION_ZONE.z1 - ACTION_ZONE.z0);
      for (const seed of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
        const box = extentOf(houseFinale(which, seed));
        const [w, d] = houseSize(which, seed);
        expect(box).not.toBeNull();
        if (!box) continue;
        expect(w).toBe(Math.ceil(Math.round((box.x[1] - box.x[0]) * 1e6) / 1e6));
        expect(d).toBe(Math.ceil(Math.round((box.z[1] - box.z[0]) * 1e6) / 1e6));
        expect(w).toBeLessThanOrEqual(wide);
        expect(d).toBeLessThanOrEqual(deep);
      }
      expect(PLANS[which].some((_, index) => houses[which].some((l) => l.tasks[0].numbers.plan === index && houseSize(which, l.seed)[0] === wide))).toBe(true);
    }
  });

  it("put the cat on the path and the lamps by the door of every plan, and the gate of the fence in the middle of the path", () => {
    for (const which of WHICH) {
      for (const plan of PLANS[which]) {
        const yard = yardFor(plan);
        expect(yard.fence.gate).toBe(0);
        expect(yard.lamps.map((l) => l[0])).toEqual([-1.4, 1.4]);
        expect(yard.cat[0]).toBe(0);
        const tiles = partOf(which, plan, "path").rows.flat().flatMap((t) => (t.kind === "slab" ? [t.at[2]] : []));
        expect(yard.cat[1]).toBeGreaterThanOrEqual(Math.min(...tiles));
        expect(yard.cat[1]).toBeLessThanOrEqual(Math.max(...tiles));
      }
    }
  });
});

describe("The homework of the houses of multiplication: a house made of a list of examples", () => {
  it("is the very house of the seed when made of its list: the same plan, the same numbers, the same answers, and the code of the list is one the engine reads back", () => {
    for (const which of WHICH) {
      const spec = houseSpecOf(which);
      for (const lesson of houses[which]) {
        const code = encodeTasks(lesson);
        const names = decodeTasks(spec, code);
        expect(names, `${which} seed ${lesson.seed}`).toEqual(lesson.ids);
        const again = buildLesson(spec, 0, names ?? []);
        expect(again.tasks.map((t) => t.numbers), `${which} seed ${lesson.seed}`).toEqual(lesson.tasks.map((t) => t.numbers));
        expect(again.steps.map((s) => s.answer)).toEqual(lesson.steps.map((s) => s.answer));
        expect(JSON.stringify(again.steps.map((s) => [s.before, s.after, s.entry]))).toBe(JSON.stringify(lesson.steps.map((s) => [s.before, s.after, s.entry])));
      }
    }
  });

  it("gives the village and the finale the same house from the list as from the seed", () => {
    for (const which of WHICH) {
      for (const lesson of houses[which].slice(0, 200)) {
        const names = decodeTasks(houseSpecOf(which), encodeTasks(lesson)) ?? [];
        expect(JSON.stringify(houseParts(which, 0, names)), `${which} seed ${lesson.seed}`).toBe(JSON.stringify(houseParts(which, lesson.seed)));
        expect(JSON.stringify(houseFinale(which, 0, names))).toBe(JSON.stringify(houseFinale(which, lesson.seed)));
        expect(houseSize(which, 0, names)).toEqual(houseSize(which, lesson.seed));
      }
    }
  });

  it("gives the house of a lesson that the account chose from the list of its examples, not from the seed", () => {
    for (const which of WHICH) {
      const spec = houseSpecOf(which);
      let account: Account = emptyAccount();
      for (let n = 0; n < 40; n++) {
        const lesson = buildLesson(spec, n, account);
        const plan = lesson.tasks[0].numbers.plan;
        const pair = lesson.tasks[6].numbers.pair;
        const code = decodeTasks(spec, encodeTasks(lesson));
        expect(code, `${which} lesson ${n}`).toEqual(lesson.ids);
        const picture = sceneOf(houseParts(which, 0, lesson.ids));
        const { parts } = builtOf(which, PLANS[which][plan], PART_KINDS, pair);
        expect(houseParts_(picture.items), `${which} lesson ${n}`).toHaveLength(parts.length);
        account = learn(account, lesson, { ...start(lesson), step: lesson.steps.length, phase: "finished" });
      }
    }
  });
});

describe("What the child does in a house of multiplication", () => {
  const viewAt = (lesson: Lesson, run: ReturnType<typeof start>) => viewOf(lesson, run) as StepView;

  it("changes nothing of the picture when the answer is wrong or empty, and says almost, then points to the hint", () => {
    for (const which of WHICH) {
      for (const lesson of houses[which].slice(0, 100)) {
        const run = start(lesson);
        const before = JSON.stringify(viewAt(lesson, run).picture);
        const total = lesson.steps[0].answer;
        const wrong = submit(lesson, run, String(total + 1));
        expect(viewAt(lesson, wrong).feedback).toBe("almost");
        expect(JSON.stringify(viewAt(lesson, wrong).picture)).toBe(before);
        expect(viewAt(lesson, submit(lesson, wrong, String(total - 1))).feedback).toBe("advice");
        const empty = submit(lesson, run, "  ");
        expect(empty.wrong).toBe(0);
        expect(viewAt(lesson, empty).feedback).toBe("number");
        expect(JSON.stringify(viewAt(lesson, empty).picture)).toBe(before);
      }
    }
  });

  it("opens the dots of the hint, which writes the sum in full with no dots of omission, and shows no answer in the hint or in the view before the answer", () => {
    for (const which of WHICH) {
      for (const lesson of houses[which].slice(0, 100)) {
        for (const step of lesson.steps) {
          const run = askHint(lesson, { ...start(lesson), step: step.index });
          const view = viewAt(lesson, run);
          const { r, c, total } = lesson.tasks[step.taskIndex].numbers;
          expect(view.hint?.dots).toEqual([{ rows: r, cols: c, filled: total }]);
          expect(Object.keys(view.hint!.text.values ?? {})).toEqual(["r", "c"]);
          expect(view.summary).toBeNull();
          for (const lang of APPROVED_LANGUAGES) {
            const written = fillLine(texts[which][lang][view.hint!.text.id], view.hint!.text.values);
            expect(written, `${lang} ${which}`).not.toContain("…");
            expect(written.endsWith(Array(r).fill(c).join(" + ")), `${lang} ${written}`).toBe(true);
          }
        }
      }
    }
  });

  it("puts the part up row after row on a right answer, writes the entry with the answer in its place, and writes the sum with a term for every row", () => {
    for (const which of WHICH) {
      for (const lesson of houses[which].slice(0, 100)) {
        for (const step of lesson.steps) {
          const { r, c, total } = lesson.tasks[step.taskIndex].numbers;
          const solved = submit(lesson, { ...start(lesson), step: step.index }, String(step.answer));
          const view = viewAt(lesson, solved);
          expect(view.phase).toBe("solved");
          expect(growing(view.picture)).toHaveLength(total);
          expect(entryText(view.entry!)).toBe(`${r} · ${c} = ${total}`);
          expect(view.summary).toEqual({ id: `summary.${r}`, values: { r, c, total } });
          for (const lang of APPROVED_LANGUAGES) {
            const written = fillLine(texts[which][lang][view.summary!.id], view.summary!.values);
            expect(written, `${lang} ${which}`).toBe(`${r} · ${c} = ${Array(r).fill(c).join(" + ")} = ${total}`);
          }
        }
      }
    }
  });

  it("goes through the seven parts to the end and the finale, a right answer and a press of next each time", () => {
    for (const which of WHICH) {
      for (const lesson of houses[which].slice(0, 60)) {
        let run = start(lesson);
        let blocks = floorOf(which, PLANS[which][lesson.tasks[0].numbers.plan]).length;
        for (const step of lesson.steps) {
          expect(viewAt(lesson, run).position.task).toBe(step.taskIndex + 1);
          expect(placed(scene(viewAt(lesson, run).picture).items)).toHaveLength(blocks);
          run = submit(lesson, run, String(step.answer));
          blocks += step.answer;
          expect(placed(scene(viewAt(lesson, run).picture).items)).toHaveLength(blocks);
          run = next(lesson, run);
        }
        expect(run.phase).toBe("finished");
        expect(viewOf(lesson, run).phase).toBe("finished");
      }
    }
  });
});

describe("The entry, the condition and the question of a step say one thing (E13, E16)", () => {
  it("name one number in the entry, which is the number the question asks for, and the same two factors in the entry, the condition and the hint, in all four languages", () => {
    for (const which of WHICH) {
      for (const lesson of houses[which].slice(0, 200)) {
        for (const step of lesson.steps) {
          const { r, c } = lesson.tasks[step.taskIndex].numbers;
          expect(entryText(step.entry!), `${which} ${step.kind}`).toBe(`${r} · ${c} = ?`);
          expect(entryText(step.entry!).split("?").length - 1).toBe(1);
          expect(step.entry).toEqual({ left: r, op: "·", right: c, result: "?" });
          expect(step.asks).toBe("total");
          expect(step.condition.values).toEqual({ r, c });
          for (const lang of APPROVED_LANGUAGES) expect(fillLine(texts[which][lang][step.record.id], step.record.values), `${lang} ${step.kind}`).toBe(`${r} · ${c} = ?`);
        }
      }
    }
  });

  it("name in the condition and in the question what the part is made of: tiles for the path, flowers for the gardens, and blocks for everything of mixed or one material", () => {
    for (const which of WHICH) {
      for (const lesson of houses[which].slice(0, 200)) {
        for (const step of lesson.steps) {
          const items = growing(step.after);
          const unit = items.every((i) => i.kind === "slab") ? "tiles" : items.every((i) => i.kind === "flower") ? "flowers" : "blocks";
          expect(items.every((i) => i.kind === "block") || unit !== "blocks", `${step.kind}`).toBe(true);
          const words = { ru: { tiles: "Плиток", flowers: "Цветов", blocks: "Блоков" }, en: { tiles: "Tiles", flowers: "Flowers", blocks: "Blocks" } };
          const questions = { ru: { tiles: "плиток", flowers: "цветов", blocks: "блоков" }, en: { tiles: "tiles", flowers: "flowers", blocks: "blocks" } };
          for (const lang of ["ru", "en"] as const) {
            const condition = fillLine(texts[which][lang][step.condition.id], step.condition.values);
            const question = fillLine(texts[which][lang][step.question.id], step.question.values);
            expect(condition, `${lang} ${step.kind}`).toContain(`${words[lang][unit]}`);
            for (const other of ["tiles", "flowers", "blocks"] as const) if (other !== unit) {
              expect(condition, `${lang} ${step.kind}`).not.toContain(words[lang][other]);
              expect(question, `${lang} ${step.kind}`).not.toContain(questions[lang][other]);
            }
            expect(question, `${lang} ${step.kind}`).toContain(questions[lang][unit]);
          }
        }
      }
    }
  });

  it("say of a wall made of stone or plaster, logs and windows only blocks, never the name of a material", () => {
    for (const which of WHICH) {
      for (const lang of APPROVED_LANGUAGES) {
        for (const kind of PART_KINDS) {
          const line = texts[which][lang][`condition.${kind}`];
          expect(line, `${lang} ${kind}`).not.toMatch(/камен|штукатур|бревн|дерев|stone|plaster|log|wood|돌|나무|pierre|plâtre|bois|bûche/i);
        }
      }
    }
  });
});

describe("The texts of the houses of multiplication", () => {
  const task = readFileSync("docs/story-pack-k1/32-house-mult.md", "utf8");
  const addendum = readFileSync("docs/story-pack-k1-addendum-1/02-ADDENDUM-1.md", "utf8");
  const braces = (line: string) => line.replace(/\{\{(\w+)\}\}/g, "{$1}");

  it("are whole in the four languages, use every line, and have no line the houses do not use", () => {
    for (const which of WHICH) {
      const files = Object.fromEntries(APPROVED_LANGUAGES.map((code) => [code, { lines: texts[which][code] }]));
      expect(approvedTextProblems(files, idsOf(houseSpecOf(which), 300)), which).toEqual([]);
    }
  });

  it("are the same for the house at the lesson and the house for home, in every language, in every line both have; each has the rows of its own plans", () => {
    for (const lang of APPROVED_LANGUAGES) {
      for (const [id, line] of Object.entries(texts.a[lang])) if (id in texts.b[lang]) expect(texts.b[lang][id], `${lang} ${id}`).toBe(line);
    }
    // the hints and the sums are there for the numbers of rows a house has: the lines of 6 and 9 rows are the roofs of the house for home, those of 7 rows the roofs of the house at the lesson
    expect(Object.keys(texts.a.ru).filter((id) => id.startsWith("hint.")).sort()).toEqual(["hint.2", "hint.3", "hint.5", "hint.7"]);
    expect(Object.keys(texts.b.ru).filter((id) => id.startsWith("hint.")).sort()).toEqual(["hint.2", "hint.3", "hint.5", "hint.6", "hint.9"]);
  });

  it("have the same places of values in every language", () => {
    for (const which of WHICH) {
      for (const [id, line] of Object.entries(texts[which].ru)) {
        for (const lang of ["en", "ko", "fr"]) expect(placesIn(texts[which][lang][id]).sort(), `${lang} ${id}`).toEqual(placesIn(line).sort());
      }
    }
  });

  it("give every condition and question numbers that stand with their names, in all languages", () => {
    for (const which of WHICH) {
      for (const lesson of houses[which].slice(0, 100)) {
        for (const step of lesson.steps) {
          for (const lang of APPROVED_LANGUAGES) {
            for (const ref of [step.condition, step.question]) {
              expect(unnamedNumbers(fillLine(texts[which][lang][ref.id], ref.values)), `${lang} ${ref.id}`).toEqual([]);
            }
          }
        }
      }
    }
  });

  it("are the task's own words in Russian, word for word: the conditions with the names of the parts, the questions, the hint and the record", () => {
    const ru = texts.a.ru;
    const names: Record<PartKind, string> = { back: "Задняя и боковые стены", front: "Передняя стена", roof: "Нижний слой крыши", top: "Верхний слой крыши", path: "Дорожка", garden: "Большой садик", small: "Маленький садик" };
    const unit = (kind: PartKind) => (kind === "path" ? "Плиток" : isGarden(kind) ? "Цветов" : "Блоков");
    // the condition is two lines (F3-PAGES.md, item 5): what is built and how it will stand, then the numbers
    const pages = readFileSync("docs/story-pack-k1/F3-PAGES.md", "utf8");
    expect(pages).toContain("«Строим: {часть}. Блоки встанут одинаковыми рядами. / Рядов: {r}. Блоков в каждом ряду: {c}.»");
    expect(pages).toContain("«Плитки лягут одинаковыми рядами»");
    expect(pages).toContain("«Плиток в каждом ряду»");
    expect(pages).toContain("«Цветы встанут одинаковыми рядами»");
    expect(pages).toContain("«Цветов в каждом ряду»");
    const lays = (kind: PartKind) => (kind === "path" ? "Плитки лягут" : isGarden(kind) ? "Цветы встанут" : "Блоки встанут");
    for (const kind of PART_KINDS) {
      expect(braces(ru[`condition.${kind}`]), kind).toBe(`Строим: ${names[kind].toLowerCase()}. ${lays(kind)} одинаковыми рядами.\nРядов: {r}. ${unit(kind)} в каждом ряду: {c}.`);
      // what is built is the name of the part in small letters
      expect(ru[`part.${kind}`], kind).toBe(names[kind].toLowerCase());
    }
    // the words of the task and of the addendum
    expect(task).toContain("Сколько блоков нужно всего?");
    expect(task).toContain("Сколько цветов нужно всего?");
    expect(task).toContain("Рядов: {r}. В каждом ряду блоков: {c}. Прибавь {c} столько раз, сколько рядов: {c} + {c} + …");
    expect(task).toContain("{r} · {c} читается так: {r} ряда по {c}");
    expect(task).toContain("{r} · {c} читается так: {r} рядов по {c}");
    expect(ru["note.few"]).toBe("{{r}} · {{c}} читается так: {{r}} ряда по {{c}}");
    expect(ru["note.many"]).toBe("{{r}} · {{c}} читается так: {{r}} рядов по {{c}}");
    expect(addendum).toContain("| 6 | Большой садик | 2 | 6, 8 или 9 цветов |");
    expect(addendum).toContain("| 7 | Маленький садик | 3 | 3 или 4 цветка |");
    expect(addendum).toContain("| 5 | Дорожка | 2 | 3 плитки |");
    expect(ru["condition.path"]).toBe("Строим: дорожка. Плитки лягут одинаковыми рядами.\nРядов: {{r}}. Плиток в каждом ряду: {{c}}.");
    expect(ru.question).toBe("Сколько блоков нужно всего?");
    expect(ru["question.path"]).toBe("Сколько плиток нужно всего?");
    expect(ru["question.garden"]).toBe("Сколько цветов нужно всего?");
    expect(ru.record).toBe("{{r}} · {{c}} = ?");
    for (const [id, line] of Object.entries(ru).filter(([key]) => key.startsWith("hint."))) {
      const rows = Number(id.slice("hint.".length));
      expect(braces(line), id).toBe(`Рядов: {r}. В каждом ряду блоков: {c}. Прибавь {c} столько раз, сколько рядов: ${Array(rows).fill("{c}").join(" + ")}`);
    }
  });

  it("write the sum of the task's summary in full, with as many terms as there are rows, and the hint as well", () => {
    const template = "{r} · {c} = {c} + {c} + … = {r·c}";
    expect(task).toContain(template);
    for (const which of WHICH) {
      for (const [id, line] of Object.entries(texts[which].ru).filter(([key]) => key.startsWith("summary."))) {
        const rows = Number(id.slice("summary.".length));
        expect(braces(line), id).toBe(template.replace("{c} + {c} + …", Array(rows).fill("{c}").join(" + ")).replace("{r·c}", "{total}"));
      }
      for (const lang of APPROVED_LANGUAGES) {
        for (const [id, line] of Object.entries(texts[which][lang]).filter(([key]) => key.startsWith("hint.") || key.startsWith("summary."))) expect(line, `${lang} ${id}`).not.toContain("…");
      }
    }
  });

  it("hold no long dash and no letters of another language", () => {
    const script: Record<string, RegExp> = { ru: /\p{Script=Latin}|\p{Script=Hangul}/u, en: /\p{Script=Cyrillic}|\p{Script=Hangul}/u, ko: /\p{Script=Cyrillic}|\p{Script=Latin}/u, fr: /\p{Script=Cyrillic}|\p{Script=Hangul}/u };
    for (const which of WHICH) {
      for (const [lang, lines] of Object.entries(texts[which])) {
        for (const [id, line] of Object.entries(lines)) {
          expect(line, `${lang} ${id}`).not.toMatch(/[–—]/);
          expect(line.replace(/\{\{\w+\}\}/g, ""), `${lang} ${id}`).not.toMatch(script[lang]);
        }
      }
    }
  });
});
