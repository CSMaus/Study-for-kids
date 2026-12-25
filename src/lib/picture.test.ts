import { describe, expect, it } from "vitest";
import { buildLesson, builtParts, chipPiece } from "@/lessons/engine";
import { HOUSES } from "@/lessons/topics";
import { LAID, roofOf, wallsWithFront } from "@/lessons/topics/house-addsub/house";
import { describe as describeScene, partKeys, type BuildWord, type Picture } from "@/world/vocabulary";
import { builtBlocks, chippedKeys, growingBlockKeys, markBlocks, worldPicture } from "./picture";

/**
 * the dragon's chips of a house, as the picture says them (.local/sandbox/spec-table-dragon.md 3, "Разрушение"; work A subtask 4): which blocks each finished part put up, which of them
 * a number of blocks off is (from the last part built back, the last laid first), and the picture with them marked in the words they stand in. never the part in hand, a flower, a thing
 * that grows with a part, the frame or the blocks the rabbits laid
 */

const blocksOf = (picture: Picture) => describeScene(picture).items.filter((i) => i.kind === "block");
const flowersOf = (picture: Picture) => describeScene(picture).items.filter((i) => i.kind === "flower").length;
const extrasOf = (picture: Picture) => describeScene(picture).items.filter((i) => "extra" in i && i.extra).length;
/** the keys of the first `n` parts of a chain of the house of addition: the blocks the rabbits lay with the frame */
const laidKeys = (parts: BuildWord["parts"], n: number) => partKeys({ word: "build", parts: parts.slice(0, n), placed: n, building: 0 });

describe("The chips of the house of addition", () => {
  const lesson = buildLesson(HOUSES.addition.a, 12);

  it("knows the blocks each finished part put up: as many as the engine counts for it, none before the first part is done", () => {
    expect(builtBlocks(lesson, 0)).toEqual([]);
    for (let task = 1; task < lesson.tasks.length; task++) {
      const parts = builtBlocks(lesson, task);
      expect(parts.map((p) => p.length)).toEqual(builtParts(lesson, task));
      expect(new Set(parts.flat()).size).toBe(parts.flat().length);
    }
  });

  it("never names a block the rabbits laid, nor one of the frame", () => {
    const laid = new Set([...laidKeys(wallsWithFront("a").parts, LAID[0]), ...laidKeys(roofOf("a").parts, LAID[1])]);
    const all = builtBlocks(lesson, lesson.tasks.length - 1).flat();
    expect(all.some((k) => laid.has(k))).toBe(false);
    expect(all.every((k) => k.startsWith("block:"))).toBe(true);
  });

  it("takes the blocks off from the last part back, the last laid first, as many as asked and never more than stand", () => {
    const parts = builtBlocks(lesson, 3);
    const last = parts[2];
    expect(chippedKeys(parts, 3)).toEqual([...last].reverse().slice(0, 3));
    expect(chippedKeys(parts, 0)).toEqual([]);
    expect(chippedKeys([[], ["a", "b"], []], 3)).toEqual(["b", "a"]);
    // a part with no block (a garden) is passed over
    expect(chippedKeys([["a", "b", "c"], []], 2)).toEqual(["c", "b"]);
  });

  it("marks the blocks off in the words they stand in, at every part and for every number the engine may take: they are gone, and nothing else is", () => {
    for (let task = 1; task < lesson.tasks.length; task++) {
      const step = lesson.steps.find((s) => s.taskIndex === task)!;
      const before = worldPicture(step.before);
      const parts = builtBlocks(lesson, task);
      // two chips of the engine, from nothing off
      const first = chipPiece(
        parts.map((p) => p.length),
        0,
      );
      const second = chipPiece(
        parts.map((p) => p.length),
        first,
      );
      for (const n of [first, first + second]) {
        const keys = chippedKeys(parts, n);
        expect(keys).toHaveLength(n);
        const marked = markBlocks(before, { chipped: keys });
        const left = blocksOf(marked).map((b) => b.key);
        expect(left).toHaveLength(blocksOf(before).length - n);
        expect(left.some((k) => keys.includes(k))).toBe(false);
        expect(flowersOf(marked)).toBe(flowersOf(before));
        expect(extrasOf(marked)).toBe(extrasOf(before));
        // the part in hand is the last word: never marked
        expect(marked[marked.length - 1]).toEqual(before[before.length - 1]);
        // they fall apart as they go
        expect([...(describeScene(marked).crumbles ?? [])].sort()).toEqual([...keys].sort());
      }
    }
  });

  it("takes the blocks of the last piece of the walls, not the roof's first blocks the rabbits laid, at the first piece of the roof", () => {
    const parts = builtBlocks(lesson, 4);
    const keys = chippedKeys(parts, 3);
    expect(keys.every((k) => parts[3].includes(k))).toBe(true);
  });

  it("never marks the blocks that grow in now (the part of the example in hand), nor what is not a block", () => {
    const step = lesson.steps[2];
    const after = worldPicture(step.after);
    const growing = growingBlockKeys(after);
    expect(growing.length).toBe(step.blocks);
    expect(markBlocks(after, { chipped: growing, charred: growing, mended: growing })).toEqual(after);
  });
});

describe("The chips of the house of multiplication", () => {
  const lesson = buildLesson(HOUSES.multiplication.a, 12);

  it("knows the blocks each finished part put up, as the engine counts them, and a garden puts up none", () => {
    for (let task = 1; task < lesson.tasks.length; task++) expect(builtBlocks(lesson, task).map((p) => p.length)).toEqual(builtParts(lesson, task));
    const all = builtBlocks(lesson, lesson.tasks.length - 1);
    // the big garden, the sixth part, is flowers
    expect(all[5]).toEqual([]);
  });

  it("passes a garden over and takes the blocks of the roof before it, at the small garden", () => {
    const task = lesson.tasks.length - 1;
    const parts = builtBlocks(lesson, task);
    const n = chipPiece(
      parts.map((p) => p.length),
      0,
    );
    expect(n).toBe(3);
    const keys = chippedKeys(parts, n);
    expect(keys.every((k) => parts[4].includes(k))).toBe(true);
    const before = worldPicture(lesson.steps.find((s) => s.taskIndex === task)!.before);
    const marked = markBlocks(before, { chipped: keys });
    expect(blocksOf(marked)).toHaveLength(blocksOf(before).length - n);
    expect(flowersOf(marked)).toBe(flowersOf(before));
  });

  it("marks at every part the blocks of the finished parts only, and the six at most two chips take", () => {
    for (let task = 1; task < lesson.tasks.length; task++) {
      const step = lesson.steps.find((s) => s.taskIndex === task)!;
      const before = worldPicture(step.before);
      const parts = builtBlocks(lesson, task);
      const sizes = parts.map((p) => p.length);
      const n = chipPiece(sizes, 0) + chipPiece(sizes, chipPiece(sizes, 0));
      expect(n).toBeLessThanOrEqual(6);
      const keys = chippedKeys(parts, n);
      expect(blocksOf(markBlocks(before, { chipped: keys }))).toHaveLength(blocksOf(before).length - n);
    }
  });
});
