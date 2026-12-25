import { describe, expect, it } from "vitest";
import { buildLesson, decodeTasks, emptyAccount, parseAnswer } from "@/lessons/engine";
import type { Account, LessonSpec } from "@/lessons/engine";
import { additionLesson } from "@/lessons/topics/addition/lesson";
import { trialHouse } from "@/lessons/topics/trial/lesson";
import { seedSearch } from "@/lib/search";
import {
  CODE_LENGTH,
  ISSUED_MAX,
  TASKS_PARAM,
  absoluteLink,
  checkCode,
  choose,
  emptyHomework,
  finishCode,
  finished,
  gatePassed,
  gateQuestion,
  handOut,
  homeworkLink,
  homeworkTasks,
  isListed,
  lessonOf,
  makeAssignment,
  normalCode,
  occasionOf,
  parseHomework,
  registryHouses,
  sameAssignment,
  sourceOf,
  specOfOccasion,
  tasksOfCode,
  tasksOfLesson,
} from "./homework";
import type { Assignment, Houses, Which } from "./homework";
import { encodeTasks, isCodeOf, type Lesson } from "@/lessons/engine";
import { houseOf } from "@/lessons/topics";

describe("A link of homework made for the house of six tasks, before the houses grew (23.12.2026)", () => {
  it("still opens a house, the same on every device, and a damaged one opens none", () => {
    for (const topic of ["addition", "multiplication"]) {
      for (const which of ["a", "b"] as const) {
        const spec = houseOf(topic, which)!;
        // a code of the older plan: six places, and the check over the name of the house
        const code = encodeTasks({ id: spec.id, picks: [3, 17, 5, 40, 2, 9] } as unknown as Lesson);
        expect(code).toHaveLength(14);
        expect(isCodeOf(spec, code)).toBe(true);
        const names = tasksOfCode(spec, code);
        expect(names, `${topic} ${which}`).not.toBeNull();
        expect(tasksOfCode(spec, code)).toEqual(names);
        expect(buildLesson(spec, 0, names!).steps).toHaveLength(spec.plan.length);
        const damaged = code.slice(0, 3) + (code[3] === "A" ? "B" : "A") + code.slice(4);
        expect(tasksOfCode(spec, damaged)).toBeNull();
        // a code of the house of now names its very examples
        const lesson = buildLesson(spec, 12);
        expect(tasksOfCode(spec, encodeTasks(lesson))).toEqual(lesson.ids);
      }
    }
  });
});

const SEEDS = 1000;

/** two houses, standing in for those of the topics: the lesson of addition and the trial house are descriptions the engine builds like any other */
const specs: Record<string, Record<Which, LessonSpec>> = { addition: { a: trialHouse, b: additionLesson }, trial: { a: trialHouse, b: trialHouse } };
const houses: Houses = {
  topics: () => Object.keys(specs),
  houseOf: (topic, which) => specs[topic]?.[which] ?? null,
};

/**
 * what the device of the child does with an address: reads the house and the list of examples (or the seed of an address
 * of the earlier kind) from it, as the page of the house does, and builds the lesson from them with no account of its own
 */
function childSide(link: string, from: Houses = houses) {
  const url = new URL(link, "https://child.example");
  const named = /^\/topics\/([^/]+)\/house\/([ab])$/.exec(url.pathname);
  if (!named) throw new Error(`${link} is not the address of a house`);
  const spec = from.houseOf(named[1], named[2] as Which);
  if (!spec) throw new Error(`${link} names no house`);
  const code = url.searchParams.get(TASKS_PARAM);
  if (code !== null) {
    const names = decodeTasks(spec, code);
    if (!names) throw new Error(`${link} holds a code that is not a list of this house`);
    return buildLesson(spec, 0, names);
  }
  const { seed } = seedSearch(Object.fromEntries(url.searchParams));
  if (seed === undefined) throw new Error(`${link} has no seed and no list`);
  return buildLesson(spec, seed);
}

/** the assignments a grown-up makes one after the other with the account growing, as the page makes them */
function issue(from: Houses, topic: string, which: Which, count: number) {
  let account: Account = emptyAccount();
  const out: { assignment: Assignment; link: string; account: Account }[] = [];
  for (let seed = 0; seed < count; seed++) {
    const made = makeAssignment(topic, which, from.houseOf(topic, which), seed, account);
    account = made.account;
    out.push({ assignment: made.assignment, link: homeworkLink(topic, which, sourceOf(made.assignment)), account });
  }
  return out;
}

describe("The link of an assignment", () => {
  it("is the address of the house with the seed, and nothing else", () => {
    expect(homeworkLink("addition", "b", 12)).toBe("/topics/addition/house/b?seed=12");
    expect(homeworkLink("multiplication", "a", 0)).toBe("/topics/multiplication/house/a?seed=0");
  });

  it("is refused for a house, a topic or a seed that cannot be in an address", () => {
    expect(() => homeworkLink("addition", "c" as Which, 1)).toThrow();
    expect(() => homeworkLink("a/b", "a", 1)).toThrow();
    expect(() => homeworkLink("", "a", 1)).toThrow();
    expect(() => homeworkLink("addition", "a", -1)).toThrow();
    expect(() => homeworkLink("addition", "a", 1.5)).toThrow();
    expect(() => homeworkLink("addition", "a", Number.NaN)).toThrow();
    expect(() => homeworkLink("addition", "a", 2 ** 53)).toThrow();
  });

  it("is sent with the origin and the base path of the site, with no doubled slash", () => {
    expect(absoluteLink("https://site.example", "/", "/topics/addition/house/b?seed=1")).toBe("https://site.example/topics/addition/house/b?seed=1");
    expect(absoluteLink("https://site.example", "", "/topics/addition/house/b?seed=1")).toBe("https://site.example/topics/addition/house/b?seed=1");
    expect(absoluteLink("https://site.example", "/Study-for-kids", "/topics/addition/house/b?seed=1")).toBe("https://site.example/Study-for-kids/topics/addition/house/b?seed=1");
    expect(absoluteLink("https://site.example", "/Study-for-kids/", "/x")).toBe("https://site.example/Study-for-kids/x");
  });

  it("gives the child's device the very tasks, in the very order, that the preview of the grown-up shows, on 1000 seeds", () => {
    for (const topic of ["addition", "trial"]) {
      for (const which of ["a", "b"] as const) {
        const spec = houses.houseOf(topic, which)!;
        for (let seed = 0; seed < SEEDS; seed++) {
          const lesson = childSide(homeworkLink(topic, which, seed));
          const preview = homeworkTasks(spec, seed);
          expect(preview.length, `${topic} ${which} ${seed}`).toBe(lesson.tasks.length);
          preview.forEach((task, index) => {
            const own = lesson.steps.filter((step) => step.taskIndex === index);
            expect(lesson.tasks[index], `${topic} ${which} ${seed}`).toEqual(buildLesson(spec, seed).tasks[index]);
            expect(task.record, `${topic} ${which} ${seed} task ${index + 1}`).toEqual(own[0].record);
            expect(task.part, `${topic} ${which} ${seed} task ${index + 1}`).toEqual(own[0].part);
            expect(task.answers, `${topic} ${which} ${seed} task ${index + 1}`).toEqual(own.map((step) => step.answer));
          });
        }
      }
    }
  });

  it("gives the child's device the very tasks, in the very order, that the preview of the grown-up shows, from a list of examples, on 1000 assignments", () => {
    for (const topic of ["addition", "trial"]) {
      for (const which of ["a", "b"] as const) {
        const spec = houses.houseOf(topic, which)!;
        expect(isListed(spec), `${topic} ${which} has lists`).toBe(true);
        issue(houses, topic, which, SEEDS).forEach(({ assignment, link }, index) => {
          expect(assignment.tasks, `${topic} ${which} ${index}`).toBeDefined();
          expect(link).toMatch(new RegExp(`^/topics/${topic}/house/${which}\\?${TASKS_PARAM}=[A-Za-z0-9_-]+$`));
          const lesson = childSide(link);
          const preview = homeworkTasks(spec, sourceOf(assignment));
          expect(lesson.tasks.length).toBe(spec.plan.length);
          expect(preview.length, `${topic} ${which} ${index}`).toBe(lesson.tasks.length);
          preview.forEach((task, at) => {
            const own = lesson.steps.filter((step) => step.taskIndex === at);
            expect(task.record, `${topic} ${which} ${index} task ${at + 1}`).toEqual(own[0].record);
            expect(task.part).toEqual(own[0].part);
            expect(task.answers, `${topic} ${which} ${index} task ${at + 1}`).toEqual(own.map((step) => step.answer));
          });
          expect(tasksOfLesson(lessonOf(spec, sourceOf(assignment))!)).toEqual(preview);
        });
      }
    }
  });

  it("gives the very tasks on 1000 assignments for the houses of the registry, by a list where the house has lists and by the seed where it has none", () => {
    expect(registryHouses.topics().length).toBeGreaterThanOrEqual(2);
    for (const topic of registryHouses.topics()) {
      for (const which of ["a", "b"] as const) {
        const spec = registryHouses.houseOf(topic, which)!;
        issue(registryHouses, topic, which, SEEDS).forEach(({ assignment, link }, index) => {
          expect(assignment.tasks !== undefined, `${topic} ${which} ${index}: a list exactly when the house has lists`).toBe(isListed(spec));
          const lesson = childSide(link, registryHouses);
          const preview = homeworkTasks(spec, sourceOf(assignment));
          expect(preview.length).toBe(lesson.tasks.length);
          preview.forEach((task, at) => {
            const own = lesson.steps.filter((step) => step.taskIndex === at);
            expect(task.record, `${topic} ${which} ${index} task ${at + 1}`).toEqual(own[0].record);
            expect(task.answers).toEqual(own.map((step) => step.answer));
          });
        });
      }
    }
  });

  it("counts every assignment of a house with lists into the account, once, and none of a house without", () => {
    const made = issue(houses, "trial", "b", 30);
    made.forEach(({ account }, index) => expect(account.lessons).toBe(index + 1));
    const seen = Object.values(made[made.length - 1].account.facts).reduce((sum, tally) => sum + tally.seen, 0);
    expect(seen).toBe(30 * trialHouse.plan.length);
    // a house with no list is handed out by its seed and leaves the account as it was
    const bare: LessonSpec = { ...trialHouse, kinds: { ...trialHouse.kinds, plusone: { ...trialHouse.kinds.plusone, generator: { ...trialHouse.kinds.plusone.generator, list: undefined } } } };
    const account: Account = { ...emptyAccount(), lessons: 4 };
    const unlisted = makeAssignment("trial", "b", bare, 77, account);
    expect(unlisted).toEqual({ assignment: { topic: "trial", which: "b", seed: 77 }, account });
    expect(makeAssignment("trial", "b", null, 77, account).assignment).toEqual({ topic: "trial", which: "b", seed: 77 });
  });

  it("chooses by the account of what was handed out: in 30 assignments of a house every example of its groups comes, and the next one differs from the last", () => {
    const made = issue(houses, "trial", "b", 30);
    const account = made[made.length - 1].account;
    const groups = new Map<string, Set<string>>();
    for (const task of Object.values(trialHouse.kinds).flatMap((kind) => kind.generator.list?.() ?? [])) {
      if (task.fact) groups.set(task.fact.group, (groups.get(task.fact.group) ?? new Set()).add(task.fact.id));
    }
    expect([...groups.keys()].sort()).toEqual(["trial-join", "trial-more"]);
    for (const [group, ids] of groups) for (const id of ids) expect(account.facts[id]?.seen ?? 0, `${group} ${id}`).toBeGreaterThan(0);
    for (let i = 1; i < made.length; i++) expect(made[i].assignment.tasks, `${i}`).not.toBe(made[i - 1].assignment.tasks);
  });

  it("builds a lesson from a code only for a list of its own house: a changed, a short, a foreign or a wrong code gives none", () => {
    const [{ assignment }] = issue(houses, "trial", "b", 1);
    const code = assignment.tasks!;
    expect(lessonOf(trialHouse, code)).not.toBeNull();
    expect(lessonOf(trialHouse, code.slice(0, -1))).toBeNull();
    expect(lessonOf(trialHouse, `${code}A`)).toBeNull();
    expect(lessonOf(trialHouse, `${code[0] === "A" ? "B" : "A"}${code.slice(1)}`)).toBeNull();
    expect(lessonOf(trialHouse, "")).toBeNull();
    expect(() => homeworkTasks(trialHouse, "xx")).toThrow();
    expect(() => homeworkLink("trial", "b", "a b")).toThrow();
    expect(() => homeworkLink("trial", "b", "ab")).toThrow();
  });

  it("holds no answer, no code of the end and no word of a child in a list link, on 1000 assignments", () => {
    for (const { assignment, link } of issue(houses, "addition", "b", SEEDS)) {
      expect(link).toMatch(/^\/topics\/[a-z-]+\/house\/[ab]\?tasks=[A-Za-z0-9_-]+$/);
      expect([...new URL(link, "https://x.example").searchParams.keys()]).toEqual([TASKS_PARAM]);
      expect(link.toUpperCase()).not.toContain(finishCode("addition", "b", sourceOf(assignment)));
      // the address alone is enough for the child's device, and nothing in it but signs of the alphabet of the code
      expect(childSide(link).steps.length).toBeGreaterThan(0);
    }
  });

  it("holds no answer, no code and no word of a child: only the topic, the house and the seed, on 1000 seeds", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const link = homeworkLink("addition", "b", seed);
      expect(link, `${seed}`).toMatch(/^\/topics\/[a-z-]+\/house\/[ab]\?seed=\d+$/);
      expect([...new URL(link, "https://x.example").searchParams.keys()]).toEqual(["seed"]);
      expect(link.toUpperCase()).not.toContain(finishCode("addition", "b", seed));
    }
  });
});

describe("The code of the end", () => {
  it("is four signs of an alphabet with no lookalikes, the same for the same assignment, on 1000 seeds", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const code = finishCode("addition", "b", seed);
      expect(code, `${seed}`).toMatch(/^[ACDEFHJKLMNPRTUVWXY3469]+$/);
      expect(code.length).toBe(CODE_LENGTH);
      expect(finishCode("addition", "b", seed)).toBe(code);
      // none of the signs that are taken for another
      expect(code).not.toMatch(/[IOQSZBG012578]/);
    }
  });

  it("changes with the seed, the topic and the house, so that the code of one assignment is not the code of another", () => {
    let seedsApart = 0;
    let housesApart = 0;
    let topicsApart = 0;
    for (let seed = 0; seed < SEEDS; seed++) {
      if (finishCode("addition", "b", seed) !== finishCode("addition", "b", seed + 1)) seedsApart++;
      if (finishCode("addition", "a", seed) !== finishCode("addition", "b", seed)) housesApart++;
      if (finishCode("addition", "b", seed) !== finishCode("multiplication", "b", seed)) topicsApart++;
    }
    // four signs of 23 give 279841 codes: two assignments share one now and then, and a thousand of them nearly never
    for (const apart of [seedsApart, housesApart, topicsApart]) expect(apart).toBeGreaterThanOrEqual(SEEDS - 5);
    expect(new Set(Array.from({ length: SEEDS }, (_, seed) => finishCode("addition", "b", seed))).size).toBeGreaterThan(SEEDS - 10);
  });

  it("is told right for its own assignment and for no other, on 1000 seeds", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const code = finishCode("addition", "b", seed);
      expect(checkCode("addition", "b", seed, code), `${seed}`).toBe(true);
      const other = finishCode("addition", "b", seed + 1);
      if (other !== code) expect(checkCode("addition", "b", seed, other), `${seed}`).toBe(false);
      expect(checkCode("addition", "b", seed, "")).toBe(false);
      expect(checkCode("addition", "b", seed, code.slice(0, 3))).toBe(false);
    }
  });

  it("is made of the list of examples as well: four signs, the same for the same list, told right for its own list only, on 1000 assignments", () => {
    const made = issue(houses, "addition", "b", SEEDS);
    const codes = made.map(({ assignment }) => finishCode("addition", "b", sourceOf(assignment)));
    made.forEach(({ assignment }, index) => {
      const code = codes[index];
      expect(code, `${index}`).toMatch(/^[ACDEFHJKLMNPRTUVWXY3469]{4}$/);
      expect(finishCode("addition", "b", sourceOf(assignment))).toBe(code);
      expect(checkCode("addition", "b", sourceOf(assignment), code.toLowerCase())).toBe(true);
      expect(checkCode("addition", "b", sourceOf(assignment), "")).toBe(false);
      // another list of the same house, and the same list of another house or topic
      const other = made[(index + 1) % made.length].assignment;
      if (finishCode("addition", "b", sourceOf(other)) !== code) expect(checkCode("addition", "b", sourceOf(other), code)).toBe(false);
      if (finishCode("addition", "a", sourceOf(assignment)) !== code) expect(checkCode("addition", "a", sourceOf(assignment), code)).toBe(false);
    });
    expect(new Set(codes).size).toBeGreaterThan(SEEDS - 20);
    // the code of a seed and the code of a list are two things, and a seed of the earlier kind still has its own
    expect(finishCode("addition", "b", 12)).toMatch(/^[ACDEFHJKLMNPRTUVWXY3469]{4}$/);
    expect(() => finishCode("addition", "b", "no good")).toThrow();
  });

  it("is read as it is typed by hand: any case, spaces and dashes, a Russian keyboard's lookalike letters", () => {
    expect(normalCode(" ac-d 3 ")).toBe("ACD3");
    expect(normalCode("АСЕТ")).toBe("ACET");
    expect(normalCode("ｘｙ３")).toBe("XY3");
    for (let seed = 0; seed < SEEDS; seed++) {
      const code = finishCode("addition", "b", seed);
      expect(checkCode("addition", "b", seed, ` ${code.toLowerCase().split("").join(" ")} `), `${seed}`).toBe(true);
    }
  });

  it("is not made for what cannot be an assignment", () => {
    expect(() => finishCode("addition", "c" as Which, 1)).toThrow();
    expect(() => finishCode("addition", "b", -1)).toThrow();
    expect(() => finishCode("Add Ition", "b", 1)).toThrow();
  });
});

describe("The question at the door", () => {
  it("is a product of two numbers of two digits, which only its answer passes, on 1000 seeds", () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < SEEDS; seed++) {
      const gate = gateQuestion(seed);
      expect(gateQuestion(seed)).toEqual(gate);
      for (const n of [gate.a, gate.b]) expect(n, `${seed}`).toBeGreaterThanOrEqual(10);
      for (const n of [gate.a, gate.b]) expect(n, `${seed}`).toBeLessThanOrEqual(99);
      seen.add(`${gate.a}x${gate.b}`);
      const answer = gate.a * gate.b;
      expect(gatePassed(gate, String(answer)), `${seed}`).toBe(true);
      expect(gatePassed(gate, ` ${answer} `)).toBe(true);
      expect(gatePassed(gate, String(answer + 1))).toBe(false);
      expect(gatePassed(gate, String(gate.a + gate.b))).toBe(false);
      expect(gatePassed(gate, "")).toBe(false);
      expect(gatePassed(gate, "abc")).toBe(false);
      expect(parseAnswer(String(answer))).toBe(answer);
    }
    // the questions are not one and the same
    expect(seen.size).toBeGreaterThan(20);
  });
});

describe("The record of assignments", () => {
  const first: Assignment = { topic: "addition", which: "b", seed: 1 };
  const second: Assignment = { topic: "multiplication", which: "b", seed: 2 };

  it("reads whatever the store holds without failing, keeping what is whole", () => {
    expect(parseHomework(undefined)).toEqual(emptyHomework());
    expect(parseHomework("text")).toEqual(emptyHomework());
    expect(parseHomework([1, 2])).toEqual(emptyHomework());
    expect(parseHomework({ current: { topic: "addition", which: "z", seed: 1 }, issued: "no" })).toEqual(emptyHomework());
    expect(parseHomework({ current: first, issued: [second, { topic: "x", which: "a" }, null, { topic: "Bad Name", which: "a", seed: 1 }] })).toEqual({ current: first, issued: [second], account: emptyAccount() });
  });

  it("reads an assignment made of a list code as well as one with a seed, and not one with both, neither, or a code that is no code", () => {
    const listed: Assignment = { topic: "addition", which: "b", tasks: "AAABAC12" };
    expect(parseHomework({ current: listed, issued: [listed, first] })).toEqual({ current: listed, issued: [listed, first], account: emptyAccount() });
    for (const bad of [{ ...listed, seed: 3 }, { topic: "addition", which: "b" }, { ...listed, tasks: "a b" }, { ...listed, tasks: "x" }, { ...listed, tasks: 5 }]) {
      expect(parseHomework({ current: bad, issued: [bad] }), JSON.stringify(bad)).toEqual(emptyHomework());
    }
    expect(sameAssignment(listed, { ...listed })).toBe(true);
    expect(sameAssignment(listed, { ...listed, tasks: "AAABAC13" })).toBe(false);
    expect(sameAssignment(listed, { topic: "addition", which: "b", seed: 1 })).toBe(false);
  });

  it("keeps the account of the assignments made beside them, reads it back, and drops one that is not an account", () => {
    const account = { ...emptyAccount(), lessons: 3 };
    const record = handOut(choose(emptyHomework(), first, account), second);
    expect(record.account).toEqual(account);
    expect(parseHomework(JSON.parse(JSON.stringify(record)))).toEqual(record);
    expect(parseHomework({ current: first, issued: [], account: "no" }).account).toEqual(emptyAccount());
    expect(parseHomework({ current: first, issued: [], account: { version: 7, lessons: 2, facts: {}, splits: {} } }).account).toEqual(emptyAccount());
  });

  it("makes an assignment the current one, and hands it out once, newest first, the newest twenty", () => {
    expect(choose(emptyHomework(), first)).toEqual({ current: first, issued: [], account: emptyAccount() });
    const twice = handOut(handOut(emptyHomework(), first), first);
    expect(twice).toEqual({ current: first, issued: [first], account: emptyAccount() });
    expect(handOut(twice, second).issued).toEqual([second, first]);
    let record = emptyHomework();
    for (let seed = 0; seed < ISSUED_MAX + 5; seed++) record = handOut(record, { topic: "addition", which: "b", seed });
    expect(record.issued.length).toBe(ISSUED_MAX);
    expect(record.issued[0].seed).toBe(ISSUED_MAX + 4);
    expect(sameAssignment(first, { ...first })).toBe(true);
    expect(sameAssignment(first, second)).toBe(false);
    expect(sameAssignment(null, null)).toBe(true);
    expect(sameAssignment(first, null)).toBe(false);
  });

  it("finds the assignment a code finishes among the current one and those handed out, and none for another code, on 1000 seeds", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const mine: Assignment = { topic: "addition", which: "b", seed };
      const earlier: Assignment = { topic: "multiplication", which: "b", seed: seed + 7 };
      const record = handOut(choose(emptyHomework(), mine), earlier);
      expect(finished(record, finishCode(earlier.topic, earlier.which, earlier.seed)), `${seed}`).toEqual(earlier);
      expect(finished(choose(record, mine), finishCode(mine.topic, mine.which, mine.seed))).toEqual(mine);
      expect(finished(record, "")).toBeNull();
    }
    expect(finished(emptyHomework(), finishCode("addition", "b", 1))).toBeNull();
  });
});

describe("The occasions of the progress", () => {
  it("are told as a lesson of a topic or a house of a topic, with or without the seed after it", () => {
    expect(occasionOf("addition/lesson")).toEqual({ topic: "addition", form: "lesson" });
    expect(occasionOf("addition/house/b?12")).toEqual({ topic: "addition", form: "house", which: "b" });
    expect(occasionOf("multiplication/house/a")).toEqual({ topic: "multiplication", form: "house", which: "a" });
    for (const key of ["", "addition", "addition/house", "addition/house/c", "addition/lesson/x", "Add/lesson", "/lesson"]) expect(occasionOf(key), key).toBeNull();
  });

  it("name the description of a lesson or a house, and none when the app has not got it", () => {
    expect(specOfOccasion({ topic: "addition", form: "lesson" }, houses)?.id).toBe("addition/lesson");
    expect(specOfOccasion({ topic: "addition", form: "house", which: "b" }, houses)).toBe(additionLesson);
    expect(specOfOccasion({ topic: "nowhere", form: "house", which: "b" }, houses)).toBeNull();
    expect(specOfOccasion({ topic: "nowhere", form: "lesson" }, houses)).toBeNull();
  });
});
