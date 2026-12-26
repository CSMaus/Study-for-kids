import { describe, expect, it } from "vitest";
import { answer, buildLesson, chipPiece, chippableOf, frameBlocksOf, next, start, stepOf, viewOf } from "@/lessons/engine";
import type { Lesson, LessonSpec, StepView } from "@/lessons/engine";
import { HOUSES } from "@/lessons/topics";
import { builtBlocks, chippedKeys, growingBlockKeys, markBlocks, worldPicture } from "@/lib/picture";
import { frameChippable, frameParts } from "@/lessons/topics/big-house/plan";
import { buildingKeys, describe as describeScene, partKeys, yardsOf } from "@/world/vocabulary";
import { cellsOutside, YARD_MARGIN } from "@/world/wander";
import { FRAME_CHIP_KEYS, chipOrderOf, chipQueueOf, chipSightOf, handReachOf, houseTouchOf, NOSE_AT, OUT_ALONG, OUT_BY, OUT_UP } from "./houseDragon";

/**
 * what the dragon by the field of a house touches (houseDragon.ts): the things of the building, its point nearest the dragon's nose, and a block of a finished part the camera sees that
 * may come half a cell out into a free cell
 */
const steps = buildLesson(HOUSES.addition.a, 12).steps;

describe("What the dragon touches of a house", () => {
  it("names the things of the building and its point nearest the nose, and no block to nudge before a part is finished", () => {
    const picture = worldPicture(steps[0].before);
    const touch = houseTouchOf(picture, []);
    expect(touch.keys).toEqual(buildingKeys(picture));
    expect(touch.keys.length).toBeGreaterThan(0);
    expect(touch.rock).not.toBeNull();
    expect(touch.loose).toBeNull();
    expect(touch.from).toEqual([NOSE_AT[0], NOSE_AT[2]]);
  });

  // 25.12.2026 (work A, task 4.9): the block is of any finished part, one the camera sees, and comes out half a cell toward the camera, a little toward the dragon and a little up; before,
  // it was of the last part and came straight out half a cell, level
  for (const [name, spec] of [
    ["addition", HOUSES.addition.a],
    ["multiplication", HOUSES.multiplication.a],
  ] as const) {
    it(`nudges a block of a finished part of the house of ${name} the camera sees, never one of the part in hand, out of its front or right side into a free cell`, () => {
      const lesson = buildLesson(spec, 12);
      let found = 0;
      for (let task = 1; task < lesson.tasks.length; task++) {
        const step = lesson.steps.find((s) => s.taskIndex === task)!;
        const picture = worldPicture(step.before);
        const finished = builtBlocks(lesson, task).flat();
        const inHand = growingBlockKeys(worldPicture(step.after));
        const touch = houseTouchOf(picture, finished);
        // (none before a part is finished, nor while the finished parts are walls the camera does not see the outside of)
        if (touch.loose === null) {
          expect(task, `task ${task}`).toBeLessThan(lesson.tasks.length / 2);
          continue;
        }
        found++;
        expect(finished).toContain(touch.loose!.key);
        expect(inHand).not.toContain(touch.loose!.key);
        const [x, y, z] = touch.loose!.out;
        expect(y).toBe(OUT_UP);
        // out of the front (+z) or the right (+x), the sides the camera of the house sees, and along it toward the dragon (to the left, or to the front)
        const front = Math.abs(z - OUT_BY) < 1e-9;
        const right = Math.abs(x - OUT_BY) < 1e-9;
        expect(front || right).toBe(true);
        if (front) expect(Math.abs(x)).toBe(OUT_ALONG);
        if (right) expect(Math.abs(z)).toBe(OUT_ALONG);
        // the cell it comes out into is free
        const at = touch.loose!.at;
        const cell = [at[0] + (front ? 0 : 1), at[1], at[2] + (front ? 1 : 0)];
        const near = describeScene(picture).items.filter((i) => (i.kind === "block" || i.kind === "box") && i.at.every((v, k) => Math.abs(v - cell[k]) < 0.25));
        expect(near).toEqual([]);
        // out of the building, not into the house: the front side of a block in the front half, the right side of one in the right half
        if (front) expect(at[2]).toBeGreaterThan(0);
        if (right) expect(at[0]).toBeGreaterThan(0);
      }
      expect(found).toBeGreaterThan(lesson.tasks.length / 2);
    });
  }

  it("takes the nearest seen block of all the finished parts, not only of the last", () => {
    const lesson = buildLesson(HOUSES.addition.a, 12);
    const task = lesson.tasks.length - 1;
    const parts = builtBlocks(lesson, task);
    const touch = houseTouchOf(worldPicture(lesson.steps.find((s) => s.taskIndex === task)!.before), parts.flat());
    const far = (p: readonly number[]) => Math.hypot(p[0] - NOSE_AT[0], p[1] - NOSE_AT[1], p[2] - NOSE_AT[2]);
    const lastOnly = houseTouchOf(worldPicture(lesson.steps.find((s) => s.taskIndex === task)!.before), parts[parts.length - 1]);
    expect(touch.loose).not.toBeNull();
    if (lastOnly.loose) expect(far(touch.loose!.at)).toBeLessThanOrEqual(far(lastOnly.loose.at));
  });
});

// 25.12.2026 (work A, task 6.5, the orchestrator): on the house of addition the blocks chipped were often behind the front wall; the parts keep their order, and within a part the seen come first
describe("The order the dragon chips the blocks of a house in", () => {
  for (const [name, spec] of [
    ["addition", HOUSES.addition.a],
    ["multiplication", HOUSES.multiplication.a],
  ] as const) {
    it(`keeps the parts of the house of ${name} and their blocks, the part in hand never among them, and puts the blocks the camera sees last in each part (they go first), each group as laid`, () => {
      const lesson = buildLesson(spec, 12);
      let seenFirst = 0;
      for (let task = 1; task < lesson.tasks.length; task++) {
        const step = lesson.steps.find((s) => s.taskIndex === task)!;
        const picture = worldPicture(step.before);
        const parts = builtBlocks(lesson, task);
        const ordered = chipOrderOf(picture, parts);
        const inHand = growingBlockKeys(worldPicture(step.after));
        expect(ordered.map((p) => p.length)).toEqual(parts.map((p) => p.length));
        ordered.forEach((p, i) => {
          expect([...p].sort()).toEqual([...parts[i]].sort());
          for (const k of p) expect(inHand).not.toContain(k);
          // each group keeps the order it was laid in: the part is the blocks it hid, then those it shows
          const backs = p.filter((k, j) => j > 0 && parts[i].indexOf(k) < parts[i].indexOf(p[j - 1])).length;
          expect(backs).toBeLessThanOrEqual(1);
        });
        // a chip of three (the most of one) takes other blocks than the laid order would: seen ones in place of hidden ones
        if (chippedKeys(ordered, 3).join() !== chippedKeys(parts, 3).join()) seenFirst++;
      }
      // (on some part a hidden block was among the last laid, and a seen one goes before it now)
      if (name === "addition") expect(seenFirst).toBeGreaterThan(0);
    });
  }
});

/** the chips the engine cuts, as the places in the queue where each begins and its size: the parts' blocks from the last back, then the frame three at a time */
function chipsOf(lesson: Lesson, task: number, total: number): { from: number; size: number }[] {
  const sizes = builtBlocks(lesson, task).map((p) => p.length);
  const out: { from: number; size: number }[] = [];
  for (let from = 0; from < total; ) {
    const size = chipPiece(sizes, from, frameBlocksOf(lesson));
    if (size === 0) break;
    out.push({ from, size });
    from += size;
  }
  return out;
}

// 26.12.2026 (the owner: «разрушение проходит один раз и все!! … где починка??», «дом до основания может быть разрушен неправильными ответами!!»; run 9): the dragon may take the whole
// house down to its foot, a chip at every slip. whatever is off, the next chip takes a block the camera sees at that moment (the back wall shows once the front one is gone), and never a
// block of the part in hand, of the foot (the floor and the lowest row of the frame), a flower or a block the rabbits laid. before, six blocks at most were off
describe("The ruin of a house down to its foot", () => {
  const footKeys = new Set(
    (["a", "b"] as const).flatMap((which) => partKeys({ word: "build", parts: frameParts(which), placed: 0, building: 0 })).filter((k) => !FRAME_CHIP_KEYS.has(k)),
  );

  it("may take the frame above its foot, of both houses: the posts, the lintel, the belt and the gables, 71 blocks; the floor and the row on the ground stay", () => {
    for (const which of ["a", "b"] as const) {
      const all = frameParts(which);
      const may = frameChippable(which);
      expect(may.length).toBe(71);
      expect(may.every((p) => p.kind === "block" && p.at[1] > 1)).toBe(true);
      expect(all.filter((p) => !may.includes(p)).every((p) => p.kind === "box" || p.at[1] === 1)).toBe(true);
    }
  });

  for (const [name, spec] of [
    ["addition", HOUSES.addition.a],
    ["multiplication", HOUSES.multiplication.a],
  ] as const) {
    it(`goes on the house of ${name} (seeds 1 to 39, the second and fifth parts) as far as the engine lets it, each chip with a block seen at its moment, never the part in hand, the foot, a flower or the rabbits'`, () => {
      let fromFrame = 0;
      let backShown = 0;
      for (let seed = 1; seed < 40; seed++) {
        const lesson = buildLesson(spec, seed);
        for (const task of [1, 4]) {
          const step = lesson.steps.find((s) => s.taskIndex === task)!;
          const picture = worldPicture(step.before);
          const parts = builtBlocks(lesson, task);
          const queue = chipQueueOf(picture, parts, handReachOf(spec, lesson, task, parts));
          const where0 = `seed ${seed}, part ${task + 1}`;
          // as many as the engine may have off, each once: every block of the finished parts and of the frame above its foot
          expect(queue.length, where0).toBe(chippableOf(lesson, task));
          expect(new Set(queue).size, where0).toBe(queue.length);
          const frameHere = describeScene(picture).items.filter((i) => i.kind === "block" && FRAME_CHIP_KEYS.has(i.key)).map((i) => i.key);
          expect([...queue].sort(), where0).toEqual([...parts.flat(), ...frameHere].sort());
          // the part in hand: every block of the word that grows after the answer, those already there (the rabbits' of this example) and those it adds
          const after = worldPicture(step.after);
          const inHand = new Set(after.flatMap((w) => (w.word === "build" && w.building > 0 ? partKeys(w) : [])));
          const kinds = new Map(describeScene(picture).items.map((i) => [i.key, i.kind] as const));
          const finished = new Set(parts.flat());
          for (const k of queue) {
            expect(inHand.has(k), `${where0}: ${k} in hand`).toBe(false);
            expect(footKeys.has(k), `${where0}: ${k} of the foot`).toBe(false);
            expect(kinds.get(k), `${where0}: ${k} a block`).toBe("block");
            // of a finished part or of the frame: so no block the rabbits laid (they are in neither) and no flower
            expect(finished.has(k) || FRAME_CHIP_KEYS.has(k), `${where0}: ${k} finished or frame`).toBe(true);
          }
          // every chip the engine cuts, from the first to the last, takes a block seen with all before it off
          // (the blocks seen with all standing)
          const front = new Set(queue.filter(chipSightOf(picture)));
          for (const { from, size } of chipsOf(lesson, task, queue.length)) {
            const off = queue.slice(0, from);
            const seen = chipSightOf(markBlocks(picture, { chipped: off }));
            const piece = queue.slice(from, from + size);
            expect(piece.some(seen), `${where0}, ${from} off: the chip ${piece.join(" ")} has a block seen`).toBe(true);
            if (piece.some((k) => seen(k) && !front.has(k))) backShown++;
            if (piece.some((k) => FRAME_CHIP_KEYS.has(k))) fromFrame++;
          }
          // the blocks off are not in the picture; with all off only the foot of the frame stands of the house, with the part in hand and what is no part
          const ruined = new Set(describeScene(markBlocks(picture, { chipped: queue })).items.map((i) => i.key));
          for (const k of queue) expect(ruined.has(k), `${where0}: ${k} off`).toBe(false);
          for (const k of footKeys) if (kinds.has(k)) expect(ruined.has(k), `${where0}: ${k} of the foot stands`).toBe(true);
        }
      }
      expect(fromFrame).toBeGreaterThan(0);
      // (a block hidden at first is seen once those before it are off, and goes)
      expect(backShown).toBeGreaterThan(0);
    });
  }

  it("is the same from the same picture (a reload with blocks off shows the same holes), and begins at the house of addition (seed 8, the second part) with blocks the camera sees", () => {
    const lesson = buildLesson(HOUSES.addition.a, 8);
    const picture = () => worldPicture(lesson.steps.find((s) => s.taskIndex === 1)!.before);
    const reach = () => handReachOf(HOUSES.addition.a, lesson, 1, builtBlocks(lesson, 1));
    const queue = chipQueueOf(picture(), builtBlocks(lesson, 1), reach());
    expect(chipQueueOf(picture(), builtBlocks(lesson, 1), reach())).toEqual(queue);
    const seen = chipSightOf(picture());
    // (the first part of seed 8 is all behind the front wall: run 8 showed six of its blocks off and the owner saw no chip)
    expect(seen(queue[0])).toBe(true);
    expect(builtBlocks(lesson, 1)[0].filter(seen)).toEqual([]);
  });
});

// 26.12.2026 (run 10, «дыры не прыгают»): after every slip the part in hand comes with another example (`swapExample`), and with it the rabbits' blocks of the part are more or fewer.
// the holes the child has seen must not move to other blocks till they are mended: the queue of the chips is the same for every example a part may take. before (run 9) it was worked out
// of the whole picture, and about one new example in fifteen moved holes already made (scratchRuin.test.ts measured it)
describe("The holes of a house over the examples of a part", () => {
  /** every example a slip may bring at the part `task`: of its kind's list, all that fit the parts before, the loosest way the swap asks (`swapExample`, loose 3) */
  const examplesAt = (spec: LessonSpec, lesson: Lesson, task: number) => {
    const kind = spec.kinds[spec.plan[task].kind];
    const builder = kind.steps[spec.plan[task].level]![0];
    const before = lesson.tasks.slice(0, task);
    return (kind.generator.list?.() ?? []).filter((t) => !kind.fits || kind.fits(t, before, [], true)).map((t) => ({ key: t.key, picture: worldPicture(builder(t, before).before) }));
  };

  for (const [name, spec] of [
    ["addition", HOUSES.addition.a],
    ["multiplication", HOUSES.multiplication.a],
  ] as const) {
    it(`keep the same blocks off on the house of ${name} whatever example a slip brings (seeds 1 to 39, every part from the second, every example the part may take, every count off)`, () => {
      let examples = 0;
      let changed = 0;
      for (let seed = 1; seed < 40; seed++) {
        const lesson = buildLesson(spec, seed);
        for (let task = 1; task < lesson.tasks.length; task++) {
          const parts = builtBlocks(lesson, task);
          const reach = handReachOf(spec, lesson, task, parts);
          const queue = chipQueueOf(worldPicture(lesson.steps.find((s) => s.taskIndex === task)!.before), parts, reach);
          for (const ex of examplesAt(spec, lesson, task)) {
            examples++;
            const other = chipQueueOf(ex.picture, parts, reach);
            const where = `seed ${seed}, part ${task + 1}, example ${ex.key}`;
            expect(other.length, where).toBe(queue.length);
            // the first `chipped` blocks, for every count off from one to all the engine may take
            let moved = 0;
            for (let off = 1; off <= queue.length; off++) if (other[off - 1] !== queue[off - 1]) moved = moved || off;
            expect(moved, `${where}: the holes move at ${moved} off`).toBe(0);
            if (describeScene(ex.picture).items.length !== describeScene(worldPicture(lesson.steps.find((s) => s.taskIndex === task)!.before)).items.length) changed++;
          }
        }
      }
      // (the examples were many, and many of them had other blocks of the part in hand standing)
      expect(examples).toBeGreaterThan(name === "addition" ? 1000 : 500);
      expect(changed).toBeGreaterThan(name === "addition" ? 500 : 0);
    }, 300000);

    it(`still begin every chip with a block seen at its moment on the house of ${name}, with the rabbits' blocks of whatever example a slip brings standing (seeds 1 to 39, the second and fifth parts)`, () => {
      let checked = 0;
      for (let seed = 1; seed < 40; seed++) {
        const lesson = buildLesson(spec, seed);
        for (const task of [1, 4]) {
          const parts = builtBlocks(lesson, task);
          const queue = chipQueueOf(worldPicture(lesson.steps.find((s) => s.taskIndex === task)!.before), parts, handReachOf(spec, lesson, task, parts));
          const chips = chipsOf(lesson, task, queue.length);
          for (const ex of examplesAt(spec, lesson, task)) {
            for (const { from, size } of chips) {
              const seen = chipSightOf(markBlocks(ex.picture, { chipped: queue.slice(0, from) }));
              const piece = queue.slice(from, from + size);
              expect(piece.some(seen), `seed ${seed}, part ${task + 1}, example ${ex.key}, ${from} off: the chip ${piece.join(" ")} has a block seen`).toBe(true);
              checked++;
            }
          }
        }
      }
      expect(checked).toBeGreaterThan(1000);
    }, 600000);

    it(`stay the same on the house of ${name} through eight slips running, as the engine swaps the example (seeds 1 to 39, the second and fifth parts)`, () => {
      let swaps = 0;
      for (let seed = 1; seed < 40; seed++) {
        for (const part of [1, 4]) {
          let lesson = buildLesson(spec, seed);
          let run = start(lesson);
          for (let i = 0; i < part; i++) {
            ({ lesson, run } = answer(spec, lesson, run, String(stepOf(lesson, run)!.answer)));
            run = next(lesson, run);
          }
          const parts = builtBlocks(lesson, part);
          let was: string[] | null = null;
          for (let w = 0; w < 8; w++) {
            // as the page has it after each slip: the lesson of now, its reach worked out again
            const queue = chipQueueOf(worldPicture(stepOf(lesson, run)!.before), builtBlocks(lesson, part), handReachOf(spec, lesson, part, builtBlocks(lesson, part)));
            expect(builtBlocks(lesson, part)).toEqual(parts);
            const off = (viewOf(lesson, run) as StepView).chipped;
            if (was && off > 0) {
              swaps++;
              expect(queue.slice(0, off), `seed ${seed}, part ${part + 1}, slip ${w}`).toEqual(was.slice(0, off));
            }
            was = queue;
            ({ lesson, run } = answer(spec, lesson, run, String(stepOf(lesson, run)!.answer + 1)));
          }
        }
      }
      expect(swaps).toBeGreaterThan(100);
    }, 300000);
  }
});

// 26.12.2026 (work A, run 5, Ф3): the world made the ways of the animals again at every part that grew (a long frame, 75 ms with the processor slowed 4 times), for the cells the part
// took; those cells are inside the yard of the house, which the animals keep off anyway, so the ground the ways are made for (view.ts, `groundKey`) is the same through the whole house
describe("The ground the animals keep off on a house's page", () => {
  for (const [name, spec] of [
    ["addition", HOUSES.addition.a],
    ["multiplication", HOUSES.multiplication.a],
  ] as const) {
    for (const seed of [4, 12, 31]) {
      it(`is the same from the first picture to the last of the house of ${name} (seed ${seed}), with every part that grows and every block chipped off: the ways are made once`, () => {
        const lesson = buildLesson(spec, seed);
        const keys = new Set<string>();
        let cellsChanged = 0;
        let cellsWere = "";
        const take = (picture: ReturnType<typeof worldPicture>) => {
          // as the world takes it (view.ts, `setPicture`): the cells of what stands, but the kerb and the turf, and the yards with their margin
          const cells = new Set(
            describeScene(picture)
              .items.filter((i) => i.kind !== "kerb" && i.kind !== "turf")
              .map((i) => `${Math.round(i.at[0])},${Math.round(i.at[2])}`),
          );
          const yards = yardsOf(picture, YARD_MARGIN);
          keys.add(cellsOutside(cells, yards).sort().join(";") + JSON.stringify(yards));
          const all = [...cells].sort().join(";");
          if (all !== cellsWere) cellsChanged++;
          cellsWere = all;
        };
        lesson.steps.forEach((step) => {
          take(worldPicture(step.before));
          take(worldPicture(step.after));
          // the dragon's chips: six off the finished parts, and the whole house down to its foot (26.12.2026)
          const parts = builtBlocks(lesson, step.taskIndex);
          if (parts.flat().length > 0) take(markBlocks(worldPicture(step.before), { chipped: chippedKeys(parts, 6) }));
          take(markBlocks(worldPicture(step.before), { chipped: chipQueueOf(worldPicture(step.before), parts) }));
        });
        expect(keys.size).toBe(1);
        // (the cells the things stand on do change: the parts grow on new ground)
        expect(cellsChanged).toBeGreaterThan(2);
      });
    }
  }
});
