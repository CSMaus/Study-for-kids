import { describe, expect, it } from "vitest";
import {
  ACCOUNT_VERSION,
  LessonError,
  RECENT,
  askHint,
  auditBalance,
  auditSpec,
  buildLesson,
  decodeTasks,
  emptyAccount,
  encodeTasks,
  entryProblem,
  entryText,
  exprText,
  factOf,
  fillEntry,
  fromCandidates,
  hardClash,
  keep,
  learn,
  next,
  occasionKey,
  parseAccount,
  parseProgress,
  resume,
  softClash,
  solveEntry,
  start,
  submit,
  summaryOf,
  tallyOf,
  viewOf,
  weightOf,
} from "@/lessons/engine";
import type { Account, Entry, Group, KindSpec, LessonSpec, Numbers, StepBuilder, StepSpec, StepView } from "@/lessons/engine";
import { joinGroup, moreGroup, trialHouse, trialKinds, trialLesson } from "./lesson";
import { trialHouseTexts, trialLessonTexts } from "./texts";

const SEEDS = 1000;
const seeds = Array.from({ length: SEEDS }, (_, i) => i * 7919 + 3);

/** a lesson played to its end, answering every step right the first time, or with a slip or the hint on the steps named */
function play(spec: LessonSpec, seed: number, account?: Account, help: { hint?: number[]; slip?: number[] } = {}) {
  const lesson = buildLesson(spec, seed, account);
  let run = start(lesson);
  for (const step of lesson.steps) {
    if (help.hint?.includes(step.index)) run = askHint(lesson, run);
    if (help.slip?.includes(step.index)) run = submit(lesson, run, String(step.answer + 1));
    run = next(lesson, submit(lesson, run, String(step.answer)));
  }
  return { lesson, run };
}

describe("The entry of a step (E13)", () => {
  it("solves the four forms and the others with the mark in another place", () => {
    expect(solveEntry({ left: 8, op: "+", right: "?", result: 10 })).toBe(2);
    expect(solveEntry({ left: 8, op: "+", right: 5, result: "?" })).toBe(13);
    expect(solveEntry({ left: 11, op: "−", right: 7, result: "?" })).toBe(4);
    expect(solveEntry({ left: 3, op: "·", right: 4, result: "?" })).toBe(12);
    expect(solveEntry({ left: "?", op: "+", right: 3, result: 10 })).toBe(7);
    expect(solveEntry({ left: "?", op: "−", right: 3, result: 4 })).toBe(7);
    expect(solveEntry({ left: 11, op: "−", right: "?", result: 4 })).toBe(7);
    expect(solveEntry({ left: "?", op: "·", right: 4, result: 12 })).toBe(3);
    expect(solveEntry({ left: 3, op: "·", right: "?", result: 12 })).toBe(4);
  });

  it("has no answer when the entry has no mark, more than one, or a mark that no whole number fills", () => {
    expect(solveEntry({ left: 1, op: "+", right: 2, result: 3 })).toBeNull();
    expect(solveEntry({ left: "?", op: "+", right: "?", result: 3 })).toBeNull();
    expect(solveEntry({ left: "?", op: "·", right: 4, result: 13 })).toBeNull();
    expect(solveEntry({ left: "?", op: "·", right: 0, result: 0 })).toBeNull();
  });

  it("writes the entry as a line, with the number in the place of the mark once it is filled, and the example as a small line", () => {
    const entry: Entry = { left: 11, op: "−", right: 7, result: "?" };
    expect(entryText(entry)).toBe("11 − 7 = ?");
    expect(entryText(fillEntry(entry, 4))).toBe("11 − 7 = 4");
    expect(exprText({ a: 8, op: "+", b: 5 })).toBe("8 + 5");
  });

  it("names what is wrong with an entry that does not give the answer of the step", () => {
    expect(entryProblem({ left: 11, op: "−", right: 7, result: "?" }, 4)).toBeNull();
    expect(entryProblem({ left: 11, op: "−", right: 7, result: 4 }, 4)).toMatch(/no question mark/);
    expect(entryProblem({ left: "?", op: "−", right: "?", result: 4 }, 4)).toMatch(/more than one/);
    expect(entryProblem({ left: 17, op: "−", right: 8, result: "?" }, 1)).toMatch(/takes 9, and the step asks for 1/);
    expect(entryProblem({ left: 1.5, op: "+", right: 1, result: "?" }, 2.5)).toMatch(/not a whole number/);
  });

  /** the trial lesson with the entry of the first step of a kind changed */
  const withEntry = (kind: "plusone" | "join", change: (made: StepSpec) => Partial<StepSpec>): LessonSpec => {
    const wrap =
      (build: StepBuilder): StepBuilder =>
      (task) => {
        const made = build(task);
        return { ...made, ...change(made) };
      };
    const own = trialKinds[kind];
    const steps = Object.fromEntries(Object.entries(own.steps).map(([level, list]) => [level, list.map((build, i) => (i === 0 ? wrap(build) : build))])) as KindSpec["steps"];
    return { ...trialLesson, kinds: { ...trialKinds, [kind]: { ...own, steps } } };
  };

  it("makes the engine refuse to build a step whose entry has no mark, two marks, or the wrong place for the mark", () => {
    expect(() => buildLesson(withEntry("plusone", () => ({ entry: { left: 3, op: "+", right: 1, result: 4 } })), 1)).toThrow(LessonError);
    expect(() => buildLesson(withEntry("plusone", () => ({ entry: { left: "?", op: "+", right: 1, result: "?" } })), 1)).toThrow(/more than one question mark/);
    expect(() => buildLesson(withEntry("plusone", (made) => ({ entry: { left: "?", op: "+", right: 1, result: made.entry ? 99 : 5 } })), 1)).toThrow(/the step asks for/);
    expect(() => buildLesson(withEntry("join", () => ({ entry: { left: 2, op: "+", right: 2, result: "?" } })), 1)).toThrow(/takes 4/);
  });

  it("holds on 1000 seeds: one mark, the right answer in its place is a true equality, the record reads as the entry, in both languages", () => {
    expect(auditSpec(trialLesson, { seeds: SEEDS, texts: trialLessonTexts, requireEntry: true })).toEqual([]);
    expect(auditSpec(trialHouse, { seeds: SEEDS, texts: trialHouseTexts, requireEntry: true })).toEqual([]);
    for (const seed of seeds) {
      for (const step of buildLesson(trialLesson, seed).steps) {
        expect(step.entry, `seed ${seed}`).toBeDefined();
        expect(solveEntry(step.entry!), `seed ${seed}`).toBe(step.answer);
        expect(entryText(step.entry!).split("?").length - 1, `seed ${seed}`).toBe(1);
      }
    }
  });

  it("is found missing when a lesson must have entries and a step has none", () => {
    const spec = withEntry("plusone", () => ({ entry: undefined }));
    expect(auditSpec(spec, { seeds: 20, texts: trialLessonTexts }).join("\n")).toBe("");
    expect(auditSpec(spec, { seeds: 20, texts: trialLessonTexts, requireEntry: true }).join("\n")).toContain("the step has no entry");
  });

  it("is found wrong when the line of the record does not read as the entry, or the example holds a number the task has not", () => {
    const changed = { ...trialLessonTexts, ru: { ...trialLessonTexts.ru, "plusone.record": "{{n}} + 2 = ?" } };
    expect(auditSpec(trialLesson, { seeds: 20, texts: changed }).join("\n")).toContain("the record plusone.record reads");
    const strange = withEntry("join", () => ({ example: { a: 100, op: "+", b: 1 } }));
    expect(auditSpec(strange, { seeds: 20, texts: trialLessonTexts }).join("\n")).toContain("holds a number that the task does not have");
    const lonely = withEntry("plusone", () => ({ entry: undefined, example: { a: 3, op: "+", b: 4 } }));
    expect(auditSpec(lonely, { seeds: 20, texts: trialLessonTexts }).join("\n")).toContain("an example line and no entry");
  });

  it("shows in the view the mark until the answer, the number after it, and the example line only before it", () => {
    const lesson = buildLesson(trialLesson, 9);
    let run = start(lesson);
    // the join step 1 of the lesson is the second task: go to it
    while (lesson.steps[run.step].kind !== "join") run = next(lesson, submit(lesson, run, String(lesson.steps[run.step].answer)));
    const step = lesson.steps[run.step];
    const { a, b } = lesson.tasks[step.taskIndex].numbers;
    const asking = viewOf(lesson, run) as StepView;
    expect(entryText(asking.entry!)).toBe(`${a} + ${b} = ?`);
    expect(asking.example).toEqual({ a, op: "+", b });
    expect(JSON.stringify(asking)).not.toContain(`= ${step.answer}`);
    const solved = viewOf(lesson, submit(lesson, run, String(step.answer))) as StepView;
    expect(entryText(solved.entry!)).toBe(`${a} + ${b} = ${step.answer}`);
    expect(solved.example).toBeNull();
  });
});

describe("The groups, the account and the weight of an example", () => {
  it("counts the examples of each group by going through it (E18)", () => {
    expect(moreGroup.list()).toHaveLength(6);
    expect(joinGroup.list()).toHaveLength(9);
    expect(auditBalance(trialLesson, [{ group: moreGroup, expected: 6 }, { group: joinGroup, expected: 9 }], { seeds: 200 })).toEqual([]);
    const wrong = auditBalance(trialLesson, [{ group: moreGroup, expected: 7 }, { group: joinGroup, expected: 9 }], { seeds: 20 });
    expect(wrong.join("\n")).toContain("going through the group gives 6 examples, and the count of the author is 7");
  });

  it("finds a group whose examples repeat, and a lesson whose kind has examples the group does not have", () => {
    const doubled: Group = { ...joinGroup, list: () => [...joinGroup.list(), joinGroup.list()[0]] };
    expect(auditBalance(trialLesson, [{ group: moreGroup, expected: 6 }, { group: doubled, expected: 9 }], { seeds: 5 }).join("\n")).toContain("only 9 keys");
    const smaller: Group = { ...joinGroup, list: () => joinGroup.list().slice(0, 5) };
    expect(auditBalance(trialLesson, [{ group: moreGroup, expected: 6 }, { group: smaller, expected: 5 }], { seeds: 5 }).join("\n")).toContain("is not an example of the group by going through it");
    expect(auditBalance(trialLesson, [{ group: moreGroup, expected: 6 }], { seeds: 5 }).join("\n")).toContain("which the check was not given");
  });

  it("gives an example that has never come the largest weight, one over the eighth power of one more than the times it came", () => {
    const fact = factOf(moreGroup, { n: 3, m: 4 });
    let account = emptyAccount();
    const weights = [weightOf(account, fact)];
    for (let i = 0; i < 4; i++) {
      account = { ...account, facts: { [fact.id]: { seen: i + 1, helped: 0, last: i + 1, recent: [false, false, false] } } };
      weights.push(weightOf(account, fact));
    }
    // the power was the square at first; the eighth power was settled when the square did not keep 30 lessons even (the ledger of the pack)
    expect(weights).toEqual([1, 1 / 2 ** 8, 1 / 3 ** 8, 1 / 4 ** 8, 1 / 5 ** 8]);
  });

  it("doubles the weight when help was needed in one of the last three meetings, and not when it was longer ago", () => {
    const fact = factOf(moreGroup, { n: 3, m: 4 });
    const tally = (recent: boolean[]) => ({ ...emptyAccount(), facts: { [fact.id]: { seen: recent.length + 2, helped: 1, last: 9, recent } } });
    expect(weightOf(tally([false, true, false]), fact)).toBe(2 / (1 + 5) ** 8);
    expect(weightOf(tally([false, false, false]), fact)).toBe(1 / (1 + 5) ** 8);
    // the fourth meeting back is no longer remembered
    const learned = learn(
      { ...emptyAccount(), facts: { [fact.id]: { seen: 3, helped: 1, last: 3, recent: [true, false, false] } } },
      { ...buildLesson(trialLesson, 1), tasks: [{ kind: "plusone", numbers: { n: 3, m: 4 }, key: "plusone:3", fact }], steps: [] },
      start(buildLesson(trialLesson, 1)),
    );
    expect(learned.facts[fact.id].recent).toEqual([false, false, false]);
    expect(RECENT).toBe(3);
  });

  it("counts a finished lesson in: every example once more, the hint or a wrong number noted, the lesson counted, and the splits as well", () => {
    const { lesson, run } = play(trialLesson, 12, undefined, { hint: [0], slip: [3] });
    const account = learn(emptyAccount(), lesson, run);
    expect(account.version).toBe(ACCOUNT_VERSION);
    expect(account.lessons).toBe(1);
    expect(Object.keys(account.facts).sort()).toEqual(lesson.tasks.map((t) => t.fact!.id).sort());
    const helped = lesson.tasks.filter((_, i) => lesson.steps.filter((s) => s.taskIndex === i).some((s) => s.index === 0 || s.index === 3));
    for (const task of lesson.tasks) {
      expect(account.facts[task.fact!.id]).toMatchObject({ seen: 1, last: 1, helped: helped.includes(task) ? 1 : 0, recent: [helped.includes(task)] });
    }
    const joins = lesson.tasks.filter((t) => t.kind === "join");
    expect(Object.keys(account.splits).sort()).toEqual(joins.map((t) => `${t.numbers.sum}=${Math.min(t.numbers.a, t.numbers.b)}+${Math.max(t.numbers.a, t.numbers.b)}`).sort());
    const again = learn(account, lesson, run);
    expect(again.lessons).toBe(2);
    expect(tallyOf(again, lesson.tasks[0].fact!.id)).toMatchObject({ seen: 2, last: 2 });
  });

  it("notes a hint or a wrong number on any step of an example, and a number that is no number on none", () => {
    const lesson = buildLesson(trialLesson, 12);
    let run = start(lesson);
    run = submit(lesson, run, "abc");
    expect(run.slipped).toEqual([]);
    run = submit(lesson, run, String(lesson.steps[0].answer + 5));
    expect(run.slipped).toEqual([0]);
    run = submit(lesson, run, String(lesson.steps[0].answer + 5));
    expect(run.slipped).toEqual([0]);
  });

  it("reads a record that is not an account, another version, or broken in part, as empty or as the part that is", () => {
    for (const bad of [null, 5, "x", [], {}, { version: 2, lessons: 0, facts: {}, splits: {} }, { version: 1, lessons: -1, facts: {}, splits: {} }, { version: 1, lessons: 1.5 }]) {
      expect(parseAccount(bad)).toEqual(emptyAccount());
    }
    const good = { seen: 2, helped: 1, last: 4, recent: [true, false] };
    const read = parseAccount({ version: 1, lessons: 4, facts: { a: good, b: { seen: "x" }, c: { ...good, recent: [1] }, d: { ...good, recent: [true, true, true, true] } }, splits: { "5=2+3": good, e: 7 } });
    expect(Object.keys(read.facts)).toEqual(["a"]);
    expect(Object.keys(read.splits)).toEqual(["5=2+3"]);
    expect(parseAccount(JSON.parse(JSON.stringify(read)))).toEqual(read);
  });

  it("takes a rare example more often than a common one: with one example seen ten times, it comes least, over 1000 seeds", () => {
    const common = moreGroup.list()[2];
    const id = factOf(moreGroup, common).id;
    const account: Account = { ...emptyAccount(), lessons: 10, facts: { [id]: { seen: 10, helped: 0, last: 10, recent: [false, false, false] } } };
    let withIt = 0;
    let without = 0;
    for (const seed of seeds) {
      const lesson = buildLesson(trialLesson, seed, account);
      if (lesson.tasks.some((t) => t.fact?.id === id)) withIt++;
      const clean = buildLesson(trialLesson, seed);
      if (clean.tasks.some((t) => t.fact?.id === id)) without++;
    }
    expect(withIt).toBeLessThan(without / 3);
  });

  it("does not let the account change a lesson that was begun: the examples are kept in the run, and a reload takes them from it", () => {
    const lesson = buildLesson(trialLesson, 5);
    const run = start(lesson);
    expect(run.tasks).toEqual(lesson.ids);
    const kept = keep(parseProgress({ version: 1, open: {}, done: {} }), "k", lesson, next(lesson, submit(lesson, run, String(lesson.steps[0].answer))));
    // an account in which every example of the lesson has been seen often would choose differently now
    const heavy: Account = { ...emptyAccount(), facts: Object.fromEntries(lesson.tasks.map((t) => [t.fact!.id, { seen: 50, helped: 0, last: 1, recent: [] }])) };
    expect(buildLesson(trialLesson, 5, heavy).ids).not.toEqual(lesson.ids);
    const again = resume(parseProgress(JSON.parse(JSON.stringify(kept))), "k", trialLesson, { freshSeed: 99, account: heavy });
    expect(again.lesson).toEqual(lesson);
    expect(again.run.step).toBe(1);
  });

  it("takes a lesson without an address seed from the account, and with one from the seed alone, the same on any device", () => {
    const heavy: Account = { ...emptyAccount(), facts: Object.fromEntries(moreGroup.list().map((n) => [factOf(moreGroup, n).id, { seen: 9, helped: 0, last: 1, recent: [] }])) };
    const fromAccount = resume(parseProgress(null), "k", trialLesson, { freshSeed: 7, account: heavy });
    expect(fromAccount.lesson.ids).toEqual(buildLesson(trialLesson, 7, heavy).ids);
    const fromAddress = resume(parseProgress(null), "k", trialLesson, { seed: 7, freshSeed: 99, account: heavy });
    expect(fromAddress.lesson).toEqual(buildLesson(trialLesson, 7));
  });

  it("goes on from the run of an older record, which has neither the examples nor the second tries", () => {
    const lesson = buildLesson(trialLesson, 5);
    const old = { seed: 5, step: 2, phase: "asking", wrong: 0, hintShown: false, hinted: [0], feedback: null };
    const read = resume(parseProgress({ version: 1, open: { k: old }, done: {} }), "k", trialLesson, { freshSeed: 99 });
    expect(read.lesson).toEqual(lesson);
    expect(read.run).toMatchObject({ step: 2, hinted: [0], slipped: [], tasks: lesson.ids });
  });
});

describe("The rule of different numbers and the balance, on the trial's groups (E14, E15)", () => {
  it("holds the three checks on 1000 seeds and 30 lessons on the lesson and on the house", () => {
    const groups = [{ group: moreGroup, expected: 6 }, { group: joinGroup, expected: 9 }];
    expect(auditBalance(trialLesson, groups)).toEqual([]);
    expect(auditBalance(trialHouse, groups)).toEqual([]);
  });

  it("gives, in a lesson, no example twice, no example with its turned round one, and no two with the same three numbers, over 1000 seeds", () => {
    for (const seed of seeds) {
      const facts = buildLesson(trialLesson, seed).tasks.map((t) => t.fact!);
      for (const [i, a] of facts.entries()) for (const b of facts.slice(i + 1)) expect(hardClash(a, b), `seed ${seed}`).toBe(false);
    }
  });

  it("tells the lessons that had to share a number with an earlier example, as many as they are", () => {
    let told = 0;
    for (const seed of seeds) {
      const lesson = buildLesson(trialLesson, seed);
      const counted = lesson.tasks.filter((t, i) => lesson.tasks.slice(0, i).some((o) => softClash(t.fact!, o.fact!))).length;
      expect(lesson.soft, `seed ${seed}`).toBe(counted);
      told += lesson.soft;
    }
    // the balance comes before different numbers (the owner, 2026-12-18): a shared number is told, and stays rarer than one a lesson
    expect(told).toBeLessThan(SEEDS);
  });

  it("meets both examples of a group of two in a lesson of one, by the weight of the account, and not more than three to one", () => {
    const pair: Group = { name: "pair", list: () => [{ n: 1 }, { n: 2 }], key: (x) => String(x.n), triple: (x) => String(x.n), operands: (x) => [x.n, x.n] };
    const kind: KindSpec = {
      generator: fromCandidates({ kind: "p", bounds: [{ name: "n", min: 1, max: 2, reason: "two examples" }], group: pair }),
      steps: { visible: [(task): StepSpec => ({ asks: "n", record: { id: "r" }, condition: { id: "c" }, question: { id: "q" }, hint: { id: "h" }, before: [], hintPicture: null, after: [], summary: { id: "s", values: { n: task.numbers.n } } })] },
    };
    const spec: LessonSpec = { id: "t/pair", form: "house", kinds: { p: kind }, plan: [{ kind: "p", level: "visible", part: "x" }] };
    expect(auditBalance(spec, [{ group: pair, expected: 2 }], { seeds: 50, runs: 2 })).toEqual([]);
  });
});

/** two groups of the sums and the differences through ten, as the topics will have them: the lesson of the pack's size, to hold the balance to real numbers */
describe("The balance on groups as large as the pack's", () => {
  const sums: Group = {
    name: "sums",
    list: () => {
      const out: Numbers[] = [];
      for (let a = 9; a >= 6; a--) for (let b = 2; b <= a; b++) if (a + b >= 11) out.push({ a, b, sum: a + b });
      return out;
    },
    key: (n) => `${n.a}+${n.b}`,
    triple: (n) => [n.a, n.b, n.sum].sort((x, y) => x - y).join(","),
    operands: (n) => [n.a, n.b],
    split: (n) => ({ whole: n.b, parts: [10 - n.a, n.a + n.b - 10] }),
  };
  const diffs: Group = {
    name: "diffs",
    list: () => {
      const out: Numbers[] = [];
      for (let a = 11; a <= 18; a++) for (let b = a - 9; b <= 9; b++) out.push({ a, b, r: a - b });
      return out;
    },
    key: (n) => `${n.a}-${n.b}`,
    mirrors: (n) => [`${n.a}-${n.a - n.b}`],
    triple: (n) => [n.a, n.b, n.r].sort((x, y) => x - y).join(","),
    operands: (n) => [n.a, n.b],
  };
  const step =
    (asks: string, entry: (n: Numbers) => Entry): StepBuilder =>
    (task): StepSpec => ({ asks, record: { id: "r" }, entry: entry(task.numbers), condition: { id: "c" }, question: { id: "q" }, hint: { id: "h" }, before: [], hintPicture: null, after: [], summary: { id: "s" } });
  const kinds: Record<string, KindSpec> = {
    sum: {
      generator: fromCandidates({ kind: "sum", bounds: ["a", "b", "sum"].map((name) => ({ name, min: 2, max: 18, reason: "the sum through ten" })), group: sums }),
      steps: { visible: [step("sum", (n) => ({ left: n.a, op: "+", right: n.b, result: "?" }))] },
    },
    dif: {
      generator: fromCandidates({ kind: "dif", bounds: ["a", "b", "r"].map((name) => ({ name, min: 1, max: 18, reason: "the difference through ten" })), group: diffs }),
      steps: { visible: [step("r", (n) => ({ left: n.a, op: "−", right: n.b, result: "?" }))] },
    },
  };
  const house = (plan: string[]): LessonSpec => ({ id: "t/ten", form: "house", kinds, plan: plan.map((kind, i) => ({ kind, level: "visible" as const, part: `p${i}` })) });

  it("has the counts the pack gives: 20 sums and 36 differences", () => {
    expect(sums.list()).toHaveLength(20);
    expect(diffs.list()).toHaveLength(36);
    const found = auditBalance(house(["sum", "dif"]), [{ group: sums, expected: 21 }, { group: diffs, expected: 36 }], { seeds: 5 });
    expect(found.join("\n")).toContain("sums: going through the group gives 20 examples, and the count of the author is 21");
  });

  it("shares no three numbers between a sum and a difference in one lesson, so 9 + 2 and 11 − 2 never stand together", () => {
    const spec = house(["sum", "dif", "sum", "dif", "sum", "dif"]);
    for (const seed of seeds) {
      const facts = buildLesson(spec, seed).tasks.map((t) => t.fact!);
      expect(new Set(facts.map((f) => f.triple)).size, `seed ${seed}`).toBe(facts.length);
    }
  });

  /** how often each example of a group comes in 30 lessons of `spec`, with the account of the device kept, or with a clean one at every lesson */
  const counts = (spec: LessonSpec, group: Group, kept: boolean) => {
    const met = new Map<string, number>();
    let account = emptyAccount();
    for (let n = 0; n < 30; n++) {
      const lesson = buildLesson(spec, n, account);
      for (const task of lesson.tasks) met.set(task.fact!.id, (met.get(task.fact!.id) ?? 0) + 1);
      if (kept) account = learn(account, lesson, { ...start(lesson), step: lesson.steps.length, phase: "finished" });
    }
    return group.list().map((numbers) => met.get(factOf(group, numbers).id) ?? 0);
  };

  it("meets every difference in 30 lessons of four, and far more evenly than a choice with no account does", () => {
    const spec = house(["dif", "dif", "dif", "dif"]);
    const weighed = counts(spec, diffs, true);
    const evenly = counts(spec, diffs, false);
    expect(Math.min(...weighed)).toBeGreaterThan(0);
    expect(Math.max(...weighed) - Math.min(...weighed)).toBeLessThan(Math.max(...evenly) - Math.min(...evenly));
    expect(Math.max(...weighed)).toBeLessThanOrEqual(2 * Math.min(...weighed) + 3);
  });

  it("gives, with 4 differences in a lesson, a shared first or second number in fewer tasks than one a lesson", () => {
    const spec = house(["dif", "dif", "dif", "dif"]);
    let soft = 0;
    for (const seed of seeds) soft += buildLesson(spec, seed).soft;
    expect(soft).toBeLessThan(SEEDS);
  });

  it("keeps the balance of 4 sums in a lesson, though the larger addend has only four values: a repeated addend is allowed before an example is passed over", () => {
    // the first numbers of the sums are 6, 7, 8 and 9. were they always to differ, the two sums that start with 6 would come in every lesson
    const spec = house(["sum", "sum", "sum", "sum"]);
    const weighed = counts(spec, sums, true);
    const firstSix = sums.list().flatMap((n, i) => (n.a === 6 ? [weighed[i]] : []));
    expect(firstSix.reduce((a, b) => a + b, 0)).toBeLessThan(30);
    expect(auditBalance(spec, [{ group: sums, expected: 20 }])).toEqual([]);
  });
});

describe("The code of a list of examples", () => {
  it("makes the same lesson back from the code of a lesson, on 1000 seeds, for the lesson and the house", () => {
    for (const spec of [trialLesson, trialHouse]) {
      for (const seed of seeds) {
        const lesson = buildLesson(spec, seed);
        const code = encodeTasks(lesson);
        expect(code, `seed ${seed}`).toMatch(/^[A-Za-z0-9_-]+$/);
        const ids = decodeTasks(spec, code);
        expect(ids, `seed ${seed}`).toEqual(lesson.ids);
        expect(buildLesson(spec, seed, ids!), `seed ${seed}`).toEqual(lesson);
      }
    }
  });

  it("is short, has no answer in it, and has no seed in it", () => {
    const lesson = buildLesson(trialLesson, 123456789);
    const code = encodeTasks(lesson);
    expect(code).toHaveLength(lesson.tasks.length * 2 + 2);
    expect(code).not.toContain("123456789");
  });

  it("makes a lesson from a list with another seed than the one it was made with: the examples are the lesson, the seed only its name", () => {
    const lesson = buildLesson(trialLesson, 31);
    const again = buildLesson(trialLesson, 0, lesson.ids);
    expect(again.tasks).toEqual(lesson.tasks);
    expect(again.steps).toEqual(lesson.steps);
    expect(again.seed).toBe(0);
  });

  it("refuses a code with a sign changed, two signs swapped, a sign missing or added, or another alphabet, never reading it as another lesson", () => {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    for (const seed of seeds.slice(0, 120)) {
      const code = encodeTasks(buildLesson(trialLesson, seed));
      for (let i = 0; i < code.length; i++) {
        const other = alphabet[(alphabet.indexOf(code[i]) + 1 + (seed % 62)) % 64];
        expect(decodeTasks(trialLesson, code.slice(0, i) + other + code.slice(i + 1)), `${code} at ${i}`).toBeNull();
        if (i + 1 < code.length && code[i] !== code[i + 1]) expect(decodeTasks(trialLesson, code.slice(0, i) + code[i + 1] + code[i] + code.slice(i + 2)), `${code} swap ${i}`).toBeNull();
      }
      expect(decodeTasks(trialLesson, code.slice(1))).toBeNull();
      expect(decodeTasks(trialLesson, `${code}A`)).toBeNull();
      expect(decodeTasks(trialLesson, `${code.slice(0, 3)}!${code.slice(4)}`)).toBeNull();
    }
    for (const bad of ["", "AAAA", "????????????", " ", "A".repeat(40)]) expect(decodeTasks(trialLesson, bad)).toBeNull();
  });

  it("refuses the code of another lesson", () => {
    let accepted = 0;
    for (const seed of seeds.slice(0, 200)) if (decodeTasks(trialHouse, encodeTasks(buildLesson(trialLesson, seed)))) accepted++;
    // the two lessons have different plans, so their codes differ in length
    expect(accepted).toBe(0);
  });

  it("refuses a list that is not of the lesson, with a clear error", () => {
    expect(() => buildLesson(trialLesson, 1, ["plusone:3"])).toThrow(/the list has 1 examples/);
    expect(() => buildLesson(trialLesson, 1, ["x", "x", "x", "x", "x"])).toThrow(/is not one of the kind/);
    const lesson = buildLesson(trialLesson, 1);
    expect(() => buildLesson(trialLesson, 1, [...lesson.ids.slice(0, 4), lesson.ids[0]])).toThrow(LessonError);
  });

  it("counts a lesson from a list into the summary and the record with the names of its examples, so a page can make it again", () => {
    const { lesson, run } = play(trialLesson, 4);
    const progress = keep(parseProgress(null), occasionKey("trial/lesson"), lesson, run, "2026-12-17");
    const done = progress.done[occasionKey("trial/lesson")];
    expect(done.examples?.map((e) => e.key)).toEqual(lesson.ids);
    expect(buildLesson(trialLesson, done.seed, done.examples!.map((e) => e.key))).toEqual(lesson);
    expect(summaryOf(lesson, run).examples.map((e) => e.key)).toEqual(lesson.ids);
  });
});
