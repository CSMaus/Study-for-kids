import { describe, expect, it } from "vitest";
import {
  ANOTHER_PER_TASK,
  answer,
  askHint,
  buildLesson,
  builtParts,
  chippableOf,
  frameBlocksOf,
  emptyAccount,
  isHard,
  learn,
  emptyProgress,
  keep,
  next,
  occasionKey,
  parseProgress,
  resume,
  start,
  stepOf,
  submit,
  viewOf,
} from "@/lessons/engine";
import type { DragonEvent, KindSpec, Lesson, LessonSpec, Run, StepView } from "@/lessons/engine";
import type { BuildWord } from "@/world/vocabulary";
import { frameChippable } from "./big-house/plan";
import { PIECES } from "./house-addsub/house";
import { LAST_PIECE, partOfKind } from "./house-mult";
import { TOPICS, houseOf } from "./index";

/**
 * the dragon by a house that is being built (.local/sandbox/spec-table-dragon.md, section 3; the owner, 25.12.2026): the steps of the slips on a part, the chips and their
 * mending, as the engine counts them. which blocks are chipped is for the picture; here only how many
 */

const ADD = houseOf("addition", "a")!;
const MULT = houseOf("multiplication", "a")!;
const SEEDS = [3, 12, 41, 77, 205];

type State = { lesson: Lesson; run: Run };

/** the house of a seed with the parts before `part` built by right answers at once */
function atPart(spec: LessonSpec, seed: number, part: number): State {
  let lesson = buildLesson(spec, seed);
  let run = start(lesson);
  for (let i = 0; i < part; i++) {
    ({ lesson, run } = answer(spec, lesson, run, String(stepOf(lesson, run)!.answer)));
    run = next(lesson, run);
  }
  return { lesson, run };
}

const right = (spec: LessonSpec, s: State): State => answer(spec, s.lesson, s.run, String(stepOf(s.lesson, s.run)!.answer));
const wrong = (spec: LessonSpec, s: State): State => answer(spec, s.lesson, s.run, String(stepOf(s.lesson, s.run)!.answer + 1));
const view = (s: State) => viewOf(s.lesson, s.run) as StepView;

/** the slips one after another on the part in hand: for each, whether the example it was made on was hard, what the dragon did and how many blocks were off after it */
function slips(spec: LessonSpec, s: State, count: number): { state: State; trail: { hard: boolean; dragon: DragonEvent | null; chipped: number }[] } {
  const trail = [];
  for (let i = 0; i < count; i++) {
    const hard = isHard(stepOf(s.lesson, s.run)!);
    s = wrong(spec, s);
    trail.push({ hard, dragon: view(s).dragon, chipped: view(s).chipped });
  }
  return { state: s, trail };
}

// 26.12.2026 (the owner: «разрушение проходит один раз и все!! … где починка??», «дом до основания может быть разрушен неправильными ответами!!»): every slip from the second on a
// simple example (the fourth on a hard one) chips, while anything above the foot of the house stands; before, two chips a part and six blocks in all, and the slips after cost nothing
describe("The steps of the slips on a part of a house", () => {
  it("are, in the house of addition (every example hard): the first three cost nothing, every one from the fourth chips", () => {
    for (const seed of SEEDS) {
      const s = atPart(ADD, seed, 1);
      const { trail } = slips(ADD, s, 8);
      expect(trail.every((t) => t.hard), `${seed}`).toBe(true);
      expect(trail.map((t) => t.dragon), `${seed}`).toEqual(["shake", "shake", "shake", "chip", "chip", "chip", "chip", "chip"]);
      const off = trail.map((t) => t.chipped);
      expect(off.slice(0, 3)).toEqual([0, 0, 0]);
      for (let i = 3; i < off.length; i++) expect(off[i], `${seed} slip ${i + 1}`).toBeGreaterThan(off[i - 1]);
      // the first chip is a piece of the part that stands, max(1, min(3, floor(size / 2)))
      const [first] = builtParts(s.lesson, 1);
      const piece = Math.max(1, Math.min(3, Math.floor(first / 2)));
      expect(off[3]).toBe(Math.min(piece, first));
    }
  });

  it("are, in the house of multiplication on simple examples: the first costs nothing, every one from the second chips", () => {
    for (const seed of SEEDS) {
      // the second piece of the walls: rows of five, simple whatever example comes in
      const s = atPart(MULT, seed, 1);
      const { trail } = slips(MULT, s, 6);
      expect(trail.every((t) => !t.hard), `${seed}`).toBe(true);
      expect(trail.map((t) => t.dragon), `${seed}`).toEqual(["shake", "chip", "chip", "chip", "chip", "chip"]);
      for (let i = 1; i < trail.length; i++) expect(trail[i].chipped).toBeGreaterThan(trail[i - 1].chipped);
    }
  });

  it("are told by each house how many blocks of its frame may go, from the very function the picture takes them from; a lesson has none", () => {
    for (const which of ["a", "b"] as const) {
      for (const topic of ["addition", "multiplication"] as const) {
        const lesson = buildLesson(houseOf(topic, which)!, 12);
        expect(frameBlocksOf(lesson), `${topic} ${which}`).toBe(frameChippable(which).length);
        expect(frameBlocksOf(lesson)).toBe(71);
      }
    }
    expect(frameBlocksOf(buildLesson(TOPICS.addition.lesson, 7))).toBe(0);
  });

  // (before 26.12.2026 nothing was chipped on the first part, as only the parts the child built could go; the frame above its foot may go now, and it stands from the first part)
  it("chip the frame above its foot on the first part, where no part stands yet", () => {
    for (const spec of [ADD, MULT]) {
      const s = atPart(spec, 12, 0);
      const hard = isHard(stepOf(s.lesson, s.run)!);
      const { trail } = slips(spec, s, 6);
      const from = hard ? 3 : 1;
      expect(trail.map((t) => t.dragon)).toEqual([...Array(from).fill("shake"), ...Array(6 - from).fill("chip")]);
      expect(trail[5].chipped).toBeLessThanOrEqual(frameBlocksOf(s.lesson));
      // the chips of the frame take three blocks each
      expect(trail[from].chipped).toBe(3);
    }
  });

  it("chip on every slip from the second on a simple example up to all that stands above the foot, then only nudge; a right answer mends it all, and the slips after it chip again", () => {
    for (const seed of SEEDS) {
      let s = atPart(MULT, seed, 1);
      const most = chippableOf(s.lesson, 1);
      expect(most).toBe(builtParts(s.lesson, 1)[0] + frameChippable("a").length);
      let was = 0;
      let reached = -1;
      for (let i = 0; i < Math.max(30, most + 5); i++) {
        s = wrong(MULT, s);
        const v = view(s);
        if (i === 0) {
          expect(v.dragon).toBe("shake");
          expect(v.chipped).toBe(0);
        } else if (was < most) {
          expect(v.dragon, `${seed} slip ${i + 1}`).toBe("chip");
          expect(v.chipped, `${seed} slip ${i + 1}`).toBeGreaterThan(was);
          expect(v.chipped).toBeLessThanOrEqual(most);
        } else {
          if (reached < 0) reached = i;
          expect(v.dragon, `${seed} slip ${i + 1}`).toBe("shake");
          expect(v.chipped).toBe(most);
        }
        was = v.chipped;
      }
      expect(reached, `${seed}: the whole house came down`).toBeGreaterThan(0);
      // the mending: all of it back at one right answer
      s = right(MULT, s);
      expect(view(s).dragon).toBe("repair");
      expect(view(s).chipped).toBe(0);
      expect(s.run.feedback).toBe("repaired");
      // the next slip chips again (the slips of the part are not counted afresh), and the right answer then mends and builds
      s = wrong(MULT, s);
      expect(view(s).dragon).toBe("chip");
      expect(view(s).chipped).toBeGreaterThan(0);
      s = right(MULT, s);
      expect(s.run.phase).toBe("solved");
      expect(view(s).chipped).toBe(0);
      // the next part: the same again
      s = { lesson: s.lesson, run: next(s.lesson, s.run) };
      s = wrong(MULT, s);
      expect(view(s).dragon).toBe("shake");
      s = wrong(MULT, s);
      expect(view(s).dragon).toBe("chip");
      s = right(MULT, s);
      expect(view(s).chipped).toBe(0);
      expect(s.run.feedback).toBe("repaired");
      s = wrong(MULT, s);
      expect(view(s).dragon).toBe("chip");
      s = right(MULT, s);
      expect(view(s).chipped).toBe(0);
      expect(s.run.phase).toBe("solved");
    }
  });

  it("keep the hint, 'almost', 'advice' and 'another' as they were", () => {
    const s = atPart(ADD, 12, 1);
    const trail: (string | null)[] = [];
    let now = s;
    for (let i = 0; i < 5; i++) {
      const was = now.lesson.ids[1];
      now = wrong(ADD, now);
      trail.push(now.run.feedback);
      // (26.12.2026) every slip brings another example, the fourth and fifth too: they used to leave it as it was
      expect(now.lesson.ids[1], `slip ${i + 1}`).not.toBe(was);
    }
    // three slips told that another example came, then the slips are told as in a lesson (the hint pointed to), the example replaced all the same
    expect(trail).toEqual([...Array(ANOTHER_PER_TASK).fill("another"), "advice", "advice"]);
    // the feedback is what submit tells, the example replaced or not
    const plain = submit(now.lesson, now.run, String(stepOf(now.lesson, now.run)!.answer + 1));
    expect(wrong(ADD, now).run.feedback).toBe(plain.feedback);
    const hinted = askHint(now.lesson, now.run);
    expect((viewOf(now.lesson, hinted) as StepView).hint).not.toBeNull();
    expect(hinted.dragon).toBeUndefined();
    expect(hinted.chipped).toBe(now.run.chipped);
  });

  it("count as what may be chipped only the blocks a part put up: the blocks that grow at its answer, none of a garden, none the rabbits laid", () => {
    let gardens = 0;
    for (const spec of [ADD, houseOf("addition", "b")!, MULT, houseOf("multiplication", "b")!]) {
      for (const seed of SEEDS) {
        const lesson = buildLesson(spec, seed);
        for (const step of lesson.steps) {
          const grown = step.after[step.after.length - 1].params as unknown as BuildWord;
          const own = grown.parts.slice(grown.placed, grown.placed + grown.building);
          expect(step.blocks, `${spec.id} ${seed} ${step.index}`).toBe(own.filter((part) => part.kind === "block").length);
          if (spec.form === "house" && lesson.tasks[step.taskIndex].numbers.d !== undefined) expect(step.blocks).toBe(lesson.tasks[step.taskIndex].numbers.d);
          if (step.blocks === 0) gardens++;
        }
        expect(builtParts(lesson, lesson.tasks.length)).toEqual(lesson.steps.map((step) => step.blocks));
      }
    }
    // the gardens of the houses of multiplication put up flowers only
    expect(gardens).toBeGreaterThan(0);
  });

  it("take every house one step a part, so that the slips of a step are the slips of its part", () => {
    for (const spec of [ADD, houseOf("addition", "b")!, MULT, houseOf("multiplication", "b")!]) {
      for (const seed of SEEDS) {
        const lesson = buildLesson(spec, seed);
        expect(lesson.steps.length, spec.id).toBe(lesson.tasks.length);
        expect(lesson.steps.map((step) => step.taskIndex)).toEqual(lesson.tasks.map((_, i) => i));
      }
    }
  });
});

describe("The mending of a house the dragon chipped", () => {
  it("is the first right answer on the part: told 'repaired', the part not built, another example of the same part, the blocks back, the slips and the chips of the part kept", () => {
    for (const seed of SEEDS) {
      const { state } = slips(ADD, atPart(ADD, seed, 1), 5);
      const before = state;
      const mended = right(ADD, before);
      const v = view(mended);
      expect(v.feedback).toBe("repaired");
      expect(v.phase).toBe("asking");
      expect(v.dragon).toBe("repair");
      expect(v.chipped).toBe(0);
      expect(v.mended).toBe(true);
      expect(mended.run.step).toBe(1);
      expect(mended.lesson.ids[1]).not.toBe(before.lesson.ids[1]);
      expect(mended.lesson.ids[0]).toBe(before.lesson.ids[0]);
      // a replacement at each of the five slips (26.12.2026: there were three, the example then stayed); the mending does not count them
      expect((before.run.swapped ?? []).length).toBe(5);
      expect(mended.run.swapped).toEqual(before.run.swapped);
      expect(mended.run.mendedOut).toEqual([expect.objectContaining({ step: 1, key: before.lesson.ids[1] })]);
      expect(mended.run.wrong).toBe(before.run.wrong);
      expect(mended.run.chips).toBe(2);
      expect(mended.run.origin).toEqual(buildLesson(ADD, seed).ids);
      // the next right answer builds the part
      const built = right(ADD, mended);
      expect(built.run.phase).toBe("solved");
      expect(built.run.feedback).toBe("right");
      expect(view(built).dragon).toBeNull();
      // and the next step starts clean
      const on = next(built.lesson, built.run);
      expect(on.chips).toBeUndefined();
      expect(on.mended).toBeUndefined();
      expect(on.wrong).toBe(0);
    }
  });

  // (before 26.12.2026 a slip after the mending chipped no more once two chips were made; now every slip past the step chips, the mending as often as it comes)
  it("mends as often as it comes: a slip after it chips again, and the right answer after it mends and builds", () => {
    // the scenario of the description: a hard example on the third part, six slips, right, a slip, right; then the house goes on to its end
    let mendedAlone = 0;
    for (const seed of SEEDS) {
      let s = slips(ADD, atPart(ADD, seed, 2), 6).state;
      expect(view(s).chipped).toBeGreaterThan(0);
      s = right(ADD, s);
      expect(view(s).dragon).toBe("repair");
      expect(view(s).chipped).toBe(0);
      if (s.run.feedback === "repaired") {
        mendedAlone++;
        s = wrong(ADD, s);
        expect(view(s).dragon).toBe("chip");
        expect(view(s).chipped).toBeGreaterThan(0);
        s = right(ADD, s);
        expect(view(s).dragon).toBe("repair");
        expect(view(s).chipped).toBe(0);
      } else {
        // only where no other example at all can come does the right answer mend and build at once. a piece held to one whole by the pieces round it (seed 3: 17 and 15
        // built, the last at most 14, so 11) takes an example of 11 that was asked before once the fresh ones are used up (26.12.2026), so this is rare
        expect(s.run.feedback, `${seed}`).toBe("right");
      }
      expect(s.run.phase).toBe("solved");
      expect(s.run.step).toBe(2);
      s = { lesson: s.lesson, run: next(s.lesson, s.run) };
      while (s.run.phase !== "finished") {
        s = right(ADD, s);
        s = { lesson: s.lesson, run: next(s.lesson, s.run) };
      }
      expect(s.run.step).toBe(s.lesson.steps.length);
    }
    expect(mendedAlone).toBeGreaterThanOrEqual(3);
  });

  it("mends and builds at once on the second right answer when blocks are off again after the mending", () => {
    // four slips on a hard example: one chip; mended; a fifth slip chips again; the right answer then mends and builds
    let s = slips(ADD, atPart(ADD, 12, 2), 4).state;
    expect(s.run.chips).toBe(1);
    s = right(ADD, s);
    expect(s.run.feedback).toBe("repaired");
    s = wrong(ADD, s);
    expect(view(s).dragon).toBe("chip");
    expect(view(s).chipped).toBeGreaterThan(0);
    s = right(ADD, s);
    expect(s.run.phase).toBe("solved");
    expect(view(s).dragon).toBe("repair");
    expect(view(s).chipped).toBe(0);
  });

  it("mends and builds at once when no other example can come for the part", () => {
    // a house whose examples never stand in for another: no slip replaces one, nor does the mending
    const kinds: Record<string, KindSpec> = {};
    for (const [name, kind] of Object.entries(ADD.kinds)) kinds[name] = { ...kind, fits: (task, given, avoid, loose) => avoid.length === 0 && (kind.fits?.(task, given, avoid, loose) ?? true) };
    const fixed: LessonSpec = { ...ADD, kinds };
    let s = slips(fixed, atPart(fixed, 12, 1), 5).state;
    expect(s.run.swapped).toBeUndefined();
    expect(view(s).chipped).toBeGreaterThan(0);
    s = right(fixed, s);
    expect(s.run.phase).toBe("solved");
    expect(s.run.feedback).toBe("right");
    expect(view(s).dragon).toBe("repair");
    expect(view(s).chipped).toBe(0);
    expect(s.run.mendedOut).toBeUndefined();
  });

  it("counts the example that went at the mending as met with no help, and the examples a slip put out as helped", () => {
    let s = slips(ADD, atPart(ADD, 12, 1), 4).state;
    const out = s.lesson.tasks[1].fact!;
    s = right(ADD, s);
    expect(s.run.mendedOut?.[0].fact).toBe(out.id);
    s = right(ADD, s);
    s = { lesson: s.lesson, run: next(s.lesson, s.run) };
    while (s.run.phase !== "finished") {
      s = right(ADD, s);
      s = { lesson: s.lesson, run: next(s.lesson, s.run) };
    }
    const account = learn(emptyAccount(), s.lesson, s.run);
    expect(account.facts[out.id]).toMatchObject({ seen: 1, helped: 0, recent: [false] });
    for (const swap of s.run.swapped ?? []) expect(account.facts[swap.fact!].helped).toBeGreaterThan(0);
    // every example met: the eight that stand, the four a slip put out (one at each slip, 26.12.2026: there were three, the fourth slip left the example) and the one that went
    // at the mending
    const seen = Object.values(account.facts).reduce((sum, tally) => sum + tally.seen, 0);
    expect(seen).toBe(s.lesson.tasks.length + 4 + 1);
  });
});

describe("The example of a house after a slip (the owner, 26.12.2026: always renewed, whole, with its answers)", () => {
  const HOUSES4 = [ADD, houseOf("addition", "b")!, MULT, houseOf("multiplication", "b")!];
  /** a wrong number of the choices shown, a place that moves on with `turn`; the state after it, and the place pressed */
  const pressWrong = (spec: LessonSpec, s: State, turn: number): { state: State; at: number } => {
    const shown = view(s).choices;
    const answerNow = stepOf(s.lesson, s.run)!.answer;
    const wrongs = shown.map((value, i) => (value === answerNow ? -1 : i)).filter((i) => i >= 0);
    const at = wrongs[turn % wrongs.length];
    return { state: answer(spec, s.lesson, s.run, String(shown[at])), at };
  };

  it("is replaced at every slip, twelve running, on every part of the four houses: never the one in hand, of the same kind, the parts before it as they were, the choices those of the new example, its right answer not where the wrong one was pressed", () => {
    for (const spec of HOUSES4) {
      for (const seed of [3, 12, 41]) {
        const lesson = buildLesson(spec, seed);
        for (let part = 0; part < lesson.tasks.length; part++) {
          let s = atPart(spec, seed, part);
          const where = `${spec.id} seed ${seed} part ${part + 1}`;
          for (let i = 0; i < 12; i++) {
            const was = s;
            const { state, at } = pressWrong(spec, s, i);
            s = state;
            const step = stepOf(s.lesson, s.run)!;
            expect(s.run.step, where).toBe(part);
            expect(s.lesson.ids[part], `${where} slip ${i + 1}`).not.toBe(was.lesson.ids[part]);
            expect(s.lesson.tasks[part].kind, where).toBe(was.lesson.tasks[part].kind);
            expect(s.lesson.ids.slice(0, part), where).toEqual(was.lesson.ids.slice(0, part));
            expect(s.run.wrong, where).toBe(i + 1);
            const v = view(s);
            expect(v.choices, where).toContain(step.answer);
            expect(new Set(v.choices).size, where).toBe(v.choices.length);
            expect(v.choices[at], `${where} slip ${i + 1}: the right answer at the place pressed`).not.toBe(step.answer);
            expect(v.feedback, where).toBe(i < ANOTHER_PER_TASK ? "another" : "advice");
          }
        }
      }
    }
  });

  it("keeps the whole of a piece the pieces before it fix (the last of a chain), and takes an example asked before, never the one in hand, when no fresh one is left", () => {
    // the house of addition: the fourth and the eighth pieces close their chains, so their whole is fixed (seed 3: 11); the house of multiplication: the second piece of a
    // family takes the rows left, and only how many the rabbits laid changes
    let again = 0;
    for (const spec of [ADD, MULT]) {
      for (const seed of SEEDS) {
        const lesson = buildLesson(spec, seed);
        for (let part = 1; part < lesson.tasks.length; part++) {
          let s = atPart(spec, seed, part);
          const first = s.lesson.tasks[part];
          // the whole that is fixed: the blocks of the piece (addition), the rows of the piece (multiplication)
          const size = spec === ADD ? "n" : "all";
          const own = partOfKind(first.kind);
          const fixed = spec === ADD ? part % PIECES === PIECES - 1 : own !== undefined && LAST_PIECE[own] !== undefined;
          const seen = new Set<string>([s.lesson.ids[part]]);
          for (let i = 0; i < 10; i++) {
            const was = s.lesson.ids[part];
            s = wrong(spec, s);
            const now = s.lesson.tasks[part];
            expect(s.lesson.ids[part], `${spec.id} ${seed} part ${part + 1} slip ${i + 1}`).not.toBe(was);
            if (fixed) expect(now.numbers[size], `${spec.id} ${seed} part ${part + 1}`).toBe(first.numbers[size]);
            if (seen.has(s.lesson.ids[part])) again++;
            seen.add(s.lesson.ids[part]);
          }
        }
      }
    }
    // the pieces with few examples came back to one asked before
    expect(again).toBeGreaterThan(0);
  });

  it("puts the right answer of the new example away from the place pressed after a reload too, and lets the choices of a lesson be as they were", () => {
    const s = atPart(ADD, 12, 2);
    const { state, at } = pressWrong(ADD, s, 0);
    expect(state.run.missedAt).toBe(at);
    // kept and read back: the same choices in the same order
    const key = occasionKey("addition/house/a", 12);
    const back = resume(parseProgress(JSON.parse(JSON.stringify(keep(emptyProgress(), key, state.lesson, state.run)))), key, ADD, { seed: 12, freshSeed: 1 });
    expect(view(back).choices).toEqual(view(state).choices);
    // a right answer, then the next part: no place kept
    const built = right(ADD, state);
    expect(view(built).choices).toEqual(view(state).choices);
    expect(next(built.lesson, built.run).missedAt).toBeUndefined();
    // the mending brings another example and no place
    const chipped = slips(ADD, atPart(ADD, 12, 2), 4).state;
    const mended = right(ADD, chipped);
    expect(mended.run.feedback).toBe("repaired");
    expect(mended.run.missedAt).toBeUndefined();
    // a lesson: no place is ever kept
    const lessonSpec = TOPICS.addition.lesson;
    const l = buildLesson(lessonSpec, 7);
    const r = start(l);
    const after = answer(lessonSpec, l, r, String(stepOf(l, r)!.answer + 1));
    expect(after.run).not.toHaveProperty("missedAt");
  });
});

describe("A lesson with the dragon of the houses in the engine", () => {
  it("is as it was: an answer is what submit gives, with nothing of the dragon in the run or the view", () => {
    let checked = 0;
    for (const spec of Object.values(TOPICS).map((topic) => topic.lesson)) {
      expect(spec.form).toBe("lesson");
      const lesson = buildLesson(spec, 7);
      let run = start(lesson);
      for (let i = 0; i < 8 && run.phase !== "finished"; i++) {
        const step = stepOf(lesson, run)!;
        for (let w = 0; w < 6; w++) {
          const after = answer(spec, lesson, run, String(step.answer + 1 + w));
          expect(after.lesson).toBe(lesson);
          expect(after.run).toEqual(submit(lesson, run, String(step.answer + 1 + w)));
          run = after.run;
        }
        const done = answer(spec, lesson, run, String(step.answer));
        expect(done.run).toEqual(submit(lesson, run, String(step.answer)));
        for (const key of ["chips", "chipped", "mended", "mendedOut", "dragon"]) expect(done.run, key).not.toHaveProperty(key);
        const v = viewOf(lesson, done.run) as StepView;
        expect([v.chipped, v.dragon, v.mended]).toEqual([0, null, false]);
        run = next(lesson, done.run);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(20);
  });
});
