import { describe, expect, it } from "vitest";
import { stateAt } from "@/castle/walk/access";
import { canStand, cellOf, settle, type Stand } from "@/castle/walk/grid";
import { NO_INTENT, stepWalker, walkerAt } from "@/castle/walk/walker";
import { worldPlace } from "@/castle/walk/world";
import { parseSave } from "@/game/save";
import { emptyProgress } from "@/lessons/engine";
import budgets from "@/world/budgets.json";
import { faceTextures, type MaterialId } from "@/world/materials";
import { costOf, layStanding, standingOf } from "@/world/standing";
import { GROUND_TOP, describe as itemsOf } from "@/world/vocabulary";
import { BUILT_AS, PLOT, builtWords, cellPlace, walkVillage } from "@/lib/sandboxYard";
import { BUILD_PLOTS, woodTrees } from "@/lib/villageMap";
import { PLOT_SPECS } from "./ground";
import { BUILD_MATERIALS, PLOT_HIGH, place, type Block, type Built } from "./plots";
import { SHAPE_SHEETS, shapeOf } from "./shapes";

/** the calls to the screen the seven earned materials may add to the village, all of them built (.local/tasks/village-build.md, item 11) */
const STEP_TWO_DRAWS = 2;

/**
 * what the child built stands in the village (28.12.2026: nothing built stays unseen in the world itself): it is in the picture the walk and the view from above draw, in
 * the batches of the village's own materials, and it is a body as all the village is (it stops the hero, is jumped onto and stood on). and the plots that grew took no save down: the
 * hero of an old save that stood where a plot lies now stands there still
 */

const progress = emptyProgress();
const first = BUILD_PLOTS[0];
const spec = PLOT_SPECS[0];
const put = (blocks: readonly Block[], x: number, y: number, z: number, material: Block["material"]): readonly Block[] => place(spec, blocks, { x, y, z, material })!;
/** one block alone, and beside it (a cell between) a column of two */
const ALONE = { x: 5, y: 0, z: 5 };
const COLUMN = { x: 7, z: 5 };
const built: Built = { [spec.name]: put(put(put([], ALONE.x, 0, ALONE.z, "cobble"), COLUMN.x, 0, COLUMN.z, "planks"), COLUMN.x, 1, COLUMN.z, "turf") };
const picture = walkVillage(progress, false, false, built);
const world = worldPlace({ picture, state: stateAt(0, [], false) });
const c = world.cells;
const NEAR = 0.01;

describe("What the child built, in the village", () => {
  it("is in the picture of the walk and of the view from above as boxes of the village's own materials, standing on the sand, and a child who built nothing has the picture as it was", () => {
    const words = builtWords(built);
    expect(words.length).toBe(1);
    const boxes = itemsOf(words).items.flatMap((item) => (item.kind === "box" ? [item] : []));
    expect(boxes.map((b) => b.material)).toEqual(["stone", "planks", "grass"]);
    expect(boxes[0].at).toEqual(cellPlace(first, ALONE));
    expect(boxes[0].at[1] - boxes[0].size[1] / 2).toBeCloseTo(GROUND_TOP + PLOT.high);
    // the second block of the column stands on the first: nothing is in anything
    expect(boxes[2].at[1] - boxes[2].size[1] / 2).toBeCloseTo(boxes[1].at[1] + boxes[1].size[1] / 2);
    for (const leaves of [true, false]) {
      const empty = walkVillage(progress, false, leaves);
      expect(walkVillage(progress, false, leaves, {})).toEqual(empty);
      expect(walkVillage(progress, false, leaves, built).slice(0, empty.length)).toEqual(empty);
    }
    expect(walkVillage(progress, true, true, built).slice(-1)).toEqual(words);
    expect(Object.keys(BUILT_AS)).toEqual(BUILD_MATERIALS.map((m) => m.id));
  });

  it("is drawn in the batches of its materials: a plot built full of all four asks for no more than four calls over the empty village, within the village's budget", () => {
    const free = BUILD_MATERIALS.filter((m) => m.free);
    const filled = (materials: readonly { id: Block["material"]; bare: boolean }[]): Built => {
      // those nothing is put on (a lantern, flowers) stand on the top row only
      const solid = materials.filter((m) => !m.bare);
      let blocks: readonly Block[] = [];
      for (let y = 0; y < PLOT_HIGH; y++) for (let z = 0; z < spec.deep; z += 3) for (let x = 0; x < spec.wide; x += 2) blocks = put(blocks, x, y, z, (y < PLOT_HIGH - 1 ? solid : materials)[(x + z + y) % (y < PLOT_HIGH - 1 ? solid : materials).length].id);
      return Object.fromEntries(PLOT_SPECS.map((p) => [p.name, blocks]));
    };
    const cost = (b: Built) => costOf(layStanding(standingOf(itemsOf(walkVillage(progress, false, true, b)).items), GROUND_TOP));
    const [before, after, all] = [cost({}), cost(filled(free)), cost(filled(BUILD_MATERIALS))];
    expect(after.draws - before.draws).toBeLessThanOrEqual(free.length);
    // the village with nothing built keeps its own budget (world/budgets.json); what is built may add its four calls to it
    expect(before.draws).toBeLessThanOrEqual(budgets.village.draws);
    expect(after.draws).toBeLessThanOrEqual(budgets.village.draws + free.length);
    expect(before.triangles).toBeLessThanOrEqual(budgets.village.triangles);
    // step 2: every material built, the seven earned ones among them, takes no more than two calls over the four free ones (amber and moonstone have sheets of their own; the rest
    // are drawn with sheets the village draws already)
    // counted as the picture draws it (src/world/view.ts, `groupsBy`): the faces of a block that are of one sheet are one call, whichever of them are seen
    const asDrawn = (material: MaterialId) => {
      const f = faceTextures(material);
      const sheets = [f.side, f.side, f.top, f.bottom, f.side, f.side];
      return (face: number): number => sheets.indexOf(sheets[face]);
    };
    const drawn = (b: Built) => costOf(layStanding(standingOf(itemsOf(walkVillage(progress, false, true, b)).items), GROUND_TOP, asDrawn)).draws;
    const [none, four, eleven] = [drawn({}), drawn(filled(free)), drawn(filled(BUILD_MATERIALS))];
    expect(eleven - four).toBeLessThanOrEqual(STEP_TWO_DRAWS);
    console.info(`village draws as the picture draws them: empty ${none}, the four free materials ${four}, all eleven ${eleven}; counted by sides, top and bottom apart: ${before.draws}, ${after.draws}, ${all.draws}`);
  });

  it("draws a lantern as a foot, a pane that shines as the windows do and a little roof, and a bed of flowers half a cell high, each standing on what is under it", () => {
    const blocks = put(put(put([], 2, 0, 2, "brick"), 2, 1, 2, "lantern"), 4, 0, 2, "flowers");
    const boxes = itemsOf(builtWords({ [spec.name]: blocks })).items.flatMap((item) => (item.kind === "box" ? [item] : []));
    expect(boxes.map((b) => b.material)).toEqual(["brick", "flowerBox", "stone", "window", "roofPink"]);
    const [brick, flowers, foot, pane, roof] = boxes;
    const [low, high] = [(b: (typeof boxes)[number]) => b.at[1] - b.size[1] / 2, (b: (typeof boxes)[number]) => b.at[1] + b.size[1] / 2];
    expect(low(flowers)).toBeCloseTo(GROUND_TOP + PLOT.high);
    expect(flowers.size[1]).toBeCloseTo(0.5);
    expect(low(foot)).toBeCloseTo(high(brick));
    expect(low(pane)).toBeCloseTo(high(foot));
    expect(low(roof)).toBeCloseTo(high(pane));
    expect(high(roof)).toBeLessThanOrEqual(high(brick) + 1);
    // every sheet a block is drawn with is one of the list the plot in hand makes its batches from
    for (const { id } of BUILD_MATERIALS) for (const part of shapeOf(id)) expect(SHAPE_SHEETS).toContain(part.as);
  });

  it("is a body: the hero is stopped by a block, jumps onto it and stands on it, and the top of a column is a top as well", () => {
    const [bx, , bz] = cellPlace(first, ALONE);
    const top = PLOT.high + 1;
    expect(canStand(c, bx, bz, 0)).toBe(false);
    expect(world.heights?.perch[cellOf(c, bx, bz)]).toBeCloseTo(top);
    const [tx, , tz] = cellPlace(first, { ...COLUMN, y: 0 });
    expect(world.heights?.perch[cellOf(c, tx, tz)]).toBeCloseTo(top + 1);
    const DT = 1 / 60;
    const walk = (jump: boolean) => {
      const from = settle(c, bx, bz - 1.2, 0, 0.3) as Stand;
      expect(from).not.toBeNull();
      const w = walkerAt({ ...from, yaw: 0 });
      let stood = false;
      for (let t = 0; t < 0.8; t += DT) {
        stepWalker(world, w, { ...NO_INTENT, forward: 1, jump: jump && t < 0.2 }, DT, false);
        stood ||= w.perched && Math.abs(w.floor - top) < NEAR && Math.abs(w.x - bx) < 0.5 && Math.abs(w.z - bz) < 0.5;
      }
      return { w, stood };
    };
    // on foot the block stops the hero before its side
    const afoot = walk(false);
    expect(afoot.w.z).toBeLessThan(bz - 0.5);
    expect(afoot.stood).toBe(false);
    // with a jump it is stood on
    expect(walk(true).stood).toBe(true);
  });
});

describe("An old save, after the plots grew", () => {
  // where the hero of an old save could stand on grass that is a plot of sand now: between and behind the plots as they were
  const NOW_PLOTS: readonly [number, number][] = [
    [-10, 44],
    [10, 44],
    [-20, 40],
    [20, 45],
    [-6, 53],
    [6, 56],
    [-12, 37],
    [12.4, 46.4],
  ];
  const putBack = (cells: typeof c, at: Stand, spawn: Stand): Stand => (canStand(cells, at.x, at.z, at.floor) ? at : spawn);

  it("puts the hero that stood where a plot lies now on that very point: the sand and its rim are walked over", () => {
    const empty = worldPlace({ picture: walkVillage(progress, false, false), state: stateAt(0, [], false) });
    for (const [x, z] of NOW_PLOTS) {
      expect(BUILD_PLOTS.some((p) => x >= p.x[0] - 0.5 && x <= p.x[1] + 0.5 && z >= p.z[0] - 0.5 && z <= p.z[1] + 0.5), `${x},${z}`).toBe(true);
      const hero = parseSave({ version: 1, hero: { place: "world", by: "village", x, z, floor: 0, yaw: 0, pitch: 0 } }).hero!;
      expect(putBack(empty.cells, hero, empty.spawns.village), `${x},${z}`).toBe(hero);
    }
  });

  it("never puts the hero into a block: a saved point a block stands on now gives a point that can be stood on, beside the block when the hero stood on the sand by it", () => {
    const [bx, , bz] = cellPlace(first, ALONE);
    const inBlock = parseSave({ version: 1, hero: { place: "world", by: "village", x: bx, z: bz, floor: 0, yaw: 0, pitch: 0 } }).hero!;
    const at = putBack(c, inBlock, world.spawns.village);
    expect(at).not.toBe(inBlock);
    expect(canStand(c, at.x, at.z, at.floor)).toBe(true);
    // a cell away from the block the hero stands where it stood
    const beside = parseSave({ version: 1, hero: { place: "world", by: "village", x: bx, z: bz - 1.2, floor: 0, yaw: 0, pitch: 0 } }).hero!;
    expect(putBack(c, beside, world.spawns.village)).toBe(beside);
  });

  it("keeps the wood: no tree stands on a plot or within its clear ground, and the wood is still a wood", () => {
    const trees = woodTrees(progress);
    expect(trees.length).toBeGreaterThan(90);
    for (const t of trees) for (const p of BUILD_PLOTS) expect(t.at[0] > p.x[0] - 4 && t.at[0] < p.x[1] + 4 && t.at[1] > p.z[0] - 4 && t.at[1] < p.z[1] + 4, `${t.at}`).toBe(false);
  });
});
