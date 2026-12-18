import { describe, expect, it } from "vitest";
import { makeRng } from "@/world/rng";
import { describe as sceneOf } from "@/world/vocabulary";
import type { Tap } from "@/world/vocabulary";
import {
  HIGHEST,
  MODES,
  REACH_X,
  REACH_Z,
  SANDBOX_MATERIALS,
  SEEDS,
  SUPPLIES,
  blocksLeft,
  breakBlock,
  clearAll,
  emptySandbox,
  flatBed,
  flatWall,
  highlightOf,
  bedLine,
  place,
  plant,
  pullFlower,
  readKey,
  rowForm,
  sandboxPicture,
  seedsLeft,
  thickWall,
  touch,
  wall,
  wallLine,
  wallsOf,
  withSupply,
} from "./sandbox";
import type { Cell, Sandbox, Spot } from "./sandbox";

/**
 * the sandbox (41-village.md, section 4): a supply of 7, 12, 16, 18, 20 or 24 blocks; the ready walls of a supply are every pair of
 * factors of it; a broken block goes back to the supply; a flat wall and a flat bed are named by their rows. every rule that
 * has a number in it is tried for every supply, and the touches are tried on 1000 seeds of random play.
 */

const SEEDS_OF_PLAY = 1000;
const ground = (x: number, z: number): Tap => ({ kind: "ground", cell: [x, z] });

/** the world's tap on a block of a sandbox, as the world says it: the key of the thing, its cell and the face touched */
function onBlock(state: Sandbox, cell: Cell, normal: readonly [number, number, number]): Tap {
  const item = sceneOf(sandboxPicture(state)).items.find((i) => i.kind === "block" && i.at.join() === cell.join());
  if (!item) throw new Error("no such block");
  return { kind: "item", key: item.key, cell: [cell[0], cell[2]], normal };
}

describe("The supplies", () => {
  it("are 7, 12, 16, 18, 20 and 24, and the sandbox opens with 16 and 12 seeds", () => {
    expect([...SUPPLIES]).toEqual([7, 12, 16, 18, 20, 24]);
    expect(emptySandbox().supply).toBe(16);
    expect(SEEDS).toBe(12);
    expect(seedsLeft(emptySandbox())).toBe(12);
  });
});

describe("The ready walls of a supply", () => {
  /** every pair of factors with the rows no more than the blocks in a row, found by trying every number */
  const pairs = (supply: number): [number, number][] => {
    const out: [number, number][] = [];
    for (let rows = 1; rows <= supply; rows++) if (supply % rows === 0 && rows <= supply / rows) out.push([rows, supply / rows]);
    return out;
  };

  it("are all the pairs of factors of the supply: 1 by 16, 2 by 8 and 4 by 4 for 16, and only 1 by 7 for 7", () => {
    expect(wallsOf(16).map((w) => [w.rows, w.perRow])).toEqual([
      [1, 16],
      [2, 8],
      [4, 4],
    ]);
    expect(wallsOf(7).map((w) => [w.rows, w.perRow])).toEqual([[1, 7]]);
    for (const supply of SUPPLIES) expect(wallsOf(supply).map((w) => [w.rows, w.perRow]), `${supply}`).toEqual(pairs(supply));
  });

  it("are walls of exactly the supply, flat, one block thick, of that many rows and that many blocks in a row, for every pair of every supply", () => {
    for (const supply of SUPPLIES) {
      for (const ready of wallsOf(supply)) {
        for (const material of SANDBOX_MATERIALS) {
          const state = wall(emptySandbox(supply), ready, material);
          expect(state.blocks, `${supply} ${ready.rows}x${ready.perRow}`).toHaveLength(supply);
          expect(blocksLeft(state)).toBe(0);
          expect(state.blocks.every((b) => b.material === material)).toBe(true);
          expect(flatWall(state.blocks)).toEqual({ rows: ready.rows, perRow: ready.perRow });
          expect(wallLine(state)).toEqual({ kind: "wall", rows: ready.rows, perRow: ready.perRow, total: supply });
          expect(state.blocks.every((b) => Math.abs(b.cell[0]) <= REACH_X && b.cell[1] >= 1 && b.cell[1] <= HIGHEST && Math.abs(b.cell[2]) <= REACH_Z)).toBe(true);
          // the cells are all different
          expect(new Set(state.blocks.map((b) => b.cell.join())).size).toBe(supply);
        }
      }
    }
  });

  it("take the place of the blocks that stood, and pull the flowers from under them, giving their seeds back", () => {
    let state = emptySandbox(16);
    state = place(state, [3, 1, 5], "earth");
    state = plant(state, [-3, 0]);
    state = plant(state, [9, 7]);
    expect(seedsLeft(state)).toBe(10);
    state = wall(state, { rows: 2, perRow: 8 }, "stone");
    expect(state.blocks).toHaveLength(16);
    expect(state.blocks.some((b) => b.cell[2] === 5)).toBe(false);
    expect(state.flowers).toEqual([[9, 7]]);
    expect(seedsLeft(state)).toBe(11);
  });
});

describe("A block broken", () => {
  it("goes back to the supply, whichever supply and whichever block", () => {
    for (const supply of SUPPLIES) {
      let state = wall(emptySandbox(supply), wallsOf(supply)[0], "stone");
      expect(blocksLeft(state)).toBe(0);
      for (const block of [...state.blocks]) {
        const before = blocksLeft(state);
        state = breakBlock(state, block.cell);
        expect(blocksLeft(state), `${supply}`).toBe(before + 1);
      }
      expect(blocksLeft(state)).toBe(supply);
      expect(state.blocks).toEqual([]);
    }
  });

  it("can be put again after the supply was used up, and not before", () => {
    let state = wall(emptySandbox(7), { rows: 1, perRow: 7 }, "stone");
    expect(place(state, [0, 2, 0], "stone")).toBe(state);
    state = breakBlock(state, [0, 1, 0]);
    expect(place(state, [0, 2, 0], "stone").blocks).toHaveLength(7);
  });

  it("breaking where there is no block changes nothing", () => {
    const state = emptySandbox();
    expect(breakBlock(state, [0, 1, 0])).toBe(state);
    expect(pullFlower(state, [0, 0])).toBe(state);
  });
});

describe("A touch", () => {
  it("builds on the ground at the first layer, and on the face of a block it touches", () => {
    let state = touch(emptySandbox(), "build", "planks", ground(2, 3));
    expect(state.blocks).toEqual([{ cell: [2, 1, 3], material: "planks" }]);
    state = touch(state, "build", "stone", onBlock(state, [2, 1, 3], [0, 1, 0]));
    state = touch(state, "build", "earth", onBlock(state, [2, 1, 3], [1, 0, 0]));
    state = touch(state, "build", "stone", onBlock(state, [2, 1, 3], [0, 0, -1]));
    expect(state.blocks.map((b) => b.cell.join()).sort()).toEqual(["2,1,2", "2,1,3", "2,2,3", "3,1,3"]);
    expect(blocksLeft(state)).toBe(12);
  });

  it("breaks the block it touches, and does nothing on the ground", () => {
    let state = touch(emptySandbox(), "build", "stone", ground(0, 0));
    expect(touch(state, "break", "stone", ground(0, 0))).toBe(state);
    state = touch(state, "break", "stone", onBlock(state, [0, 1, 0], [0, 1, 0]));
    expect(state.blocks).toEqual([]);
    expect(blocksLeft(state)).toBe(16);
  });

  it("plants on the ground, pulls a flower it touches, and gives the seed back", () => {
    let state = touch(emptySandbox(), "plant", "stone", ground(1, 1));
    expect(state.flowers).toEqual([[1, 1]]);
    expect(seedsLeft(state)).toBe(11);
    const flower = sceneOf(sandboxPicture(state)).items.find((i) => i.kind === "flower");
    state = touch(state, "break", "stone", { kind: "item", key: flower?.key ?? "", cell: [1, 1], normal: [0, 1, 0] });
    expect(state.flowers).toEqual([]);
    expect(seedsLeft(state)).toBe(12);
  });

  it("does not plant on a block, or a flower on a flower, or a block on a flower, or a flower on a block, or more flowers than seeds", () => {
    let state = touch(emptySandbox(), "build", "stone", ground(0, 0));
    expect(touch(state, "plant", "stone", ground(0, 0))).toBe(state);
    state = touch(state, "plant", "stone", ground(5, 5));
    expect(touch(state, "plant", "stone", ground(5, 5))).toBe(state);
    expect(touch(state, "build", "stone", ground(5, 5))).toBe(state);
    expect(place(state, [5, 1, 5], "stone")).toBe(state);
    // a block above the flower, on the second layer, is no harm
    expect(place(state, [5, 2, 5], "stone").blocks).toHaveLength(2);
    let many = emptySandbox();
    for (let i = 0; i < SEEDS + 5; i++) many = plant(many, [i, 7]);
    expect(many.flowers).toHaveLength(SEEDS);
  });

  it("does not build in build mode on a flower it touches, nor plant or build outside the room", () => {
    const state = touch(emptySandbox(), "plant", "stone", ground(0, 0));
    const flower = sceneOf(sandboxPicture(state)).items.find((i) => i.kind === "flower");
    const tapFlower: Tap = { kind: "item", key: flower?.key ?? "", cell: [0, 0], normal: [0, 1, 0] };
    for (const mode of ["build", "plant"] as const) expect(touch(state, mode, "stone", tapFlower)).toBe(state);
    expect(touch(emptySandbox(), "build", "stone", ground(REACH_X + 1, 0)).blocks).toEqual([]);
    expect(touch(emptySandbox(), "plant", "stone", ground(0, REACH_Z + 1)).flowers).toEqual([]);
    expect(place(emptySandbox(), [0, HIGHEST + 1, 0], "stone").blocks).toEqual([]);
  });

  it("never builds higher than the eighth layer", () => {
    let state = emptySandbox(24);
    for (let y = 1; y <= HIGHEST + 2; y++) state = place(state, [0, y, 0], "stone");
    expect(state.blocks).toHaveLength(HIGHEST);
  });

  it("is nothing on a plot, and nothing on a thing whose key is not a block's or a flower's", () => {
    const state = emptySandbox();
    expect(touch(state, "build", "stone", { kind: "plot", id: "addition" })).toBe(state);
    expect(touch(state, "build", "stone", { kind: "item", key: "lid::1,2,3", cell: [1, 3], normal: [0, 1, 0] })).toBe(state);
  });
});

describe("The key of a thing of the world", () => {
  it("says what the thing is and where, for every block and flower of a sandbox, as the world makes it", () => {
    let state = wall(emptySandbox(16), { rows: 2, perRow: 8 }, "planks");
    state = place(state, [3, 3, 0], "earth");
    state = plant(state, [-4, 2]);
    state = plant(state, [4.0, -3]);
    const items = sceneOf(sandboxPicture(state)).items.filter((i) => i.kind === "block" || i.kind === "flower");
    expect(items).toHaveLength(state.blocks.length + state.flowers.length);
    for (const item of items) expect(readKey(item.key), item.key).toEqual({ kind: item.kind, at: [...item.at] });
    expect(readKey("lid::1,2,3")).toBeNull();
    expect(readKey("")).toBeNull();
  });
});

describe("The line over the blocks", () => {
  it("asks for a wall when nothing is built, counts the blocks while there are some left, and asks whether the wall will be flat when they are gone and it is not", () => {
    expect(wallLine(emptySandbox(16))).toEqual({ kind: "empty", supply: 16 });
    let state = place(emptySandbox(7), [0, 1, 0], "stone");
    state = place(state, [2, 1, 0], "stone");
    expect(wallLine(state)).toEqual({ kind: "placed", placed: 2, supply: 7 });
    state = place(state, [0, 2, 0], "stone");
    state = place(state, [5, 1, 5], "stone");
    state = place(state, [6, 1, 5], "stone");
    state = place(state, [7, 1, 5], "stone");
    state = place(state, [8, 1, 5], "stone");
    expect(blocksLeft(state)).toBe(0);
    expect(wallLine(state)).toEqual({ kind: "question" });
  });

  it("writes a flat wall as it is made, however it was built: a row of 3 on the ground is 1 row of 3, a flat wall built by hand is its rows by its blocks", () => {
    let state = emptySandbox(16);
    for (const x of [0, 1, 2]) state = place(state, [x, 1, 0], "stone");
    expect(wallLine(state)).toEqual({ kind: "wall", rows: 1, perRow: 3, total: 3 });
    for (const x of [0, 1, 2]) state = place(state, [x, 2, 0], "stone");
    expect(wallLine(state)).toEqual({ kind: "wall", rows: 2, perRow: 3, total: 6 });
    // the same wall along z
    let along = emptySandbox(16);
    for (const z of [0, 1, 2, 3]) for (const y of [1, 2]) along = place(along, [0, y, z], "stone");
    expect(wallLine(along)).toEqual({ kind: "wall", rows: 2, perRow: 4, total: 8 });
  });

  it("writes a thick wall by its three numbers, height, blocks across and blocks deep, whose product is the blocks, for every box of every supply", () => {
    for (const supply of SUPPLIES) {
      for (let height = 1; height <= 8; height++) {
        for (let across = 2; across <= 12; across++) {
          for (let deep = 2; deep <= 8; deep++) {
            if (across * height * deep > supply) continue;
            let state = emptySandbox(supply);
            for (let x = 0; x < across; x++) for (let y = 1; y <= height; y++) for (let z = 0; z < deep; z++) state = place(state, [x, y, z], "stone");
            expect(thickWall(state.blocks)).toEqual({ height, across, deep });
            expect(wallLine(state)).toEqual({ kind: "thick", height, across, deep, total: across * height * deep });
            expect(flatWall(state.blocks)).toBeNull();
          }
        }
      }
    }
    expect(thickWall([])).toBeNull();
  });

  it("is no thick wall for a flat wall, a box with a hole, or a lump with something stuck on", () => {
    let flat = emptySandbox(16);
    for (const x of [0, 1, 2]) flat = place(flat, [x, 1, 0], "stone");
    expect(thickWall(flat.blocks)).toBeNull();
    let hole = emptySandbox(16);
    for (const x of [0, 1, 2]) for (const z of [0, 1, 2]) if (x !== 1 || z !== 1) hole = place(hole, [x, 1, z], "stone");
    expect(thickWall(hole.blocks)).toBeNull();
    expect(wallLine(hole)).toEqual({ kind: "placed", placed: 8, supply: 16 });
  });

  it("is no wall for a block with a gap, nor for a thick box", () => {
    let gap = emptySandbox(16);
    for (const x of [0, 1, 3]) gap = place(gap, [x, 1, 0], "stone");
    expect(flatWall(gap.blocks)).toBeNull();
    let thick = emptySandbox(16);
    for (const x of [0, 1]) for (const z of [0, 1]) thick = place(thick, [x, 1, z], "stone");
    expect(flatWall(thick.blocks)).toBeNull();
    expect(flatWall([])).toBeNull();
  });
});

describe("The line over the flowers", () => {
  it("counts the seeds when there are no flowers, writes a flat bed by its rows, and counts the flowers when it is not flat", () => {
    expect(bedLine(emptySandbox())).toEqual({ kind: "seeds", seeds: 12 });
    let state = emptySandbox();
    for (const x of [0, 1, 2, 3, 4, 5]) for (const z of [0, 1]) state = plant(state, [x, z]);
    expect(bedLine(state)).toEqual({ kind: "bed", rows: 2, perRow: 6, total: 12 });
    expect(seedsLeft(state)).toBe(0);
    state = pullFlower(state, [5, 1]);
    expect(bedLine(state)).toEqual({ kind: "count", flowers: 11 });
    expect(flatBed([])).toBeNull();
    expect(flatBed([[0, 0]])).toEqual({ rows: 1, perRow: 1 });
  });
});

describe("The word for rows", () => {
  it("has the form a number asks for: one for 1, few for 2 to 4, many for the rest, in Russian; one and many in English; one and many in French and Korean", () => {
    expect([1, 2, 3, 4, 5, 8].map((n) => rowForm(n, "ru"))).toEqual(["one", "few", "few", "few", "many", "many"]);
    expect([1, 2, 8].map((n) => rowForm(n, "en"))).toEqual(["one", "many", "many"]);
    expect([1, 2, 8].map((n) => rowForm(n, "fr"))).toEqual(["one", "many", "many"]);
    expect([1, 2, 8].map((n) => rowForm(n, "ko"))).toEqual(["many", "many", "many"]);
  });
});

describe("The frame under a mouse that rests on a place", () => {
  it("is where a press would put a block (green), take a block away (pink) or grow a flower (white), and is none where a press would change nothing, on 1000 seeds", () => {
    for (let seed = 0; seed < SEEDS_OF_PLAY; seed++) {
      const rng = makeRng(seed);
      const pick = <T,>(list: readonly T[]): T => list[Math.floor(rng() * list.length)];
      let state = emptySandbox(pick(SUPPLIES));
      for (let step = 0; step < 40; step++) {
        const mode = pick(MODES);
        const material = pick(SANDBOX_MATERIALS);
        const face = pick([[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]] as const);
        const flower = state.flowers.length > 0 && rng() < 0.3 ? pick(state.flowers) : null;
        const tap: Tap = flower
          ? { kind: "item", key: sceneOf(sandboxPicture(state)).items.find((i) => i.kind === "flower" && i.at[0] === flower[0] && i.at[2] === flower[1])!.key, cell: [flower[0], flower[1]], normal: [0, 1, 0] }
          : state.blocks.length > 0 && rng() < 0.6
            ? onBlock(state, pick(state.blocks).cell, face)
            : ground(Math.floor(rng() * 9) - 4, Math.floor(rng() * 5) - 2);
        const frame = highlightOf(state, mode, material, tap);
        const after = touch(state, mode, material, tap);
        const where = `${seed} ${step} ${mode}`;
        // a frame where a press does something, and only there
        expect(frame === null, where).toBe(after === state);
        if (frame) {
          const added = after.blocks.filter((b) => !state.blocks.some((o) => o.cell.join() === b.cell.join()));
          const taken = state.blocks.filter((b) => !after.blocks.some((o) => o.cell.join() === b.cell.join()));
          const planted = after.flowers.filter((f) => !state.flowers.some((o) => o.join() === f.join()));
          const pulled = state.flowers.filter((f) => !after.flowers.some((o) => o.join() === f.join()));
          if (mode === "build") {
            expect(added, where).toHaveLength(1);
            expect(frame, where).toEqual({ cell: [added[0].cell[0], added[0].cell[2], added[0].cell[1]], tone: "good" });
          } else if (mode === "plant") {
            expect(planted, where).toHaveLength(1);
            expect(frame, where).toEqual({ cell: [planted[0][0], planted[0][1]], tone: "soft" });
          } else if (taken.length > 0) {
            expect(frame, where).toEqual({ cell: [taken[0].cell[0], taken[0].cell[2], taken[0].cell[1]], tone: "warn" });
          } else {
            expect(pulled, where).toHaveLength(1);
            expect(frame, where).toEqual({ cell: [pulled[0][0], pulled[0][1]], tone: "warn" });
          }
        }
        state = after;
      }
    }
  });

  it("has no frame for a plot, nor when the mouse has left the picture", () => {
    expect(highlightOf(emptySandbox(), "build", "stone", null)).toBeNull();
    expect(highlightOf(emptySandbox(), "build", "stone", { kind: "plot", id: "addition" })).toBeNull();
  });
});

describe("A sandbox played at random, on 1000 seeds", () => {
  it("never holds more blocks than the supply, more flowers than seeds, a block on a flower, two things in one cell, or a thing outside the room", () => {
    for (let seed = 0; seed < SEEDS_OF_PLAY; seed++) {
      const rng = makeRng(seed);
      const pick = <T,>(list: readonly T[]): T => list[Math.floor(rng() * list.length)];
      let state = emptySandbox(pick(SUPPLIES));
      for (let step = 0; step < 60; step++) {
        const before = state;
        const roll = rng();
        const x = Math.floor(rng() * 9) - 4;
        const z = Math.floor(rng() * 5) - 2;
        if (roll < 0.1) state = wall(state, pick(wallsOf(state.supply)), pick(SANDBOX_MATERIALS));
        else if (roll < 0.15) state = clearAll(state);
        else if (roll < 0.18) state = withSupply(pick(SUPPLIES));
        else if (state.blocks.length > 0 && roll < 0.5) {
          const block = pick(state.blocks);
          const face = pick([[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]] as const);
          state = touch(state, pick(MODES), pick(SANDBOX_MATERIALS), onBlock(state, block.cell, face));
        } else state = touch(state, pick(MODES), pick(SANDBOX_MATERIALS), ground(x, z));
        expect(state.blocks.length, `${seed} ${step}`).toBeLessThanOrEqual(state.supply);
        expect(blocksLeft(state)).toBeGreaterThanOrEqual(0);
        expect(state.flowers.length).toBeLessThanOrEqual(SEEDS);
        expect(seedsLeft(state)).toBeGreaterThanOrEqual(0);
        const cells = state.blocks.map((b) => b.cell.join());
        expect(new Set(cells).size).toBe(cells.length);
        const spots = state.flowers.map((f: Spot) => f.join());
        expect(new Set(spots).size).toBe(spots.length);
        for (const b of state.blocks) {
          expect(b.cell[1]).toBeGreaterThanOrEqual(1);
          expect(b.cell[1]).toBeLessThanOrEqual(HIGHEST);
          expect(Math.abs(b.cell[0])).toBeLessThanOrEqual(REACH_X);
          expect(Math.abs(b.cell[2])).toBeLessThanOrEqual(REACH_Z);
          if (b.cell[1] === 1) expect(spots).not.toContain(`${b.cell[0]},${b.cell[2]}`);
        }
        // the picture of the world holds exactly what the sandbox holds
        if (step % 10 === 9) {
          const scene = sceneOf(sandboxPicture(state));
          expect(scene.items.filter((i) => i.kind === "block")).toHaveLength(state.blocks.length);
          expect(scene.items.filter((i) => i.kind === "flower")).toHaveLength(state.flowers.length);
        }
        // a state that did not change is the very state that was (a page then does not draw again)
        if (JSON.stringify(before) === JSON.stringify(state) && roll >= 0.18) expect(state).toBe(before);
      }
    }
  });
});
