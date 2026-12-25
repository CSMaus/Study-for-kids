// the shapes the engine speaks in. a topic describes itself with these and nothing else; the engine knows no topic.
// the engine holds no words and no pictures: a text is the id of a line and the numbers that fill it, a picture is a
// list of the world's words with their parameters, and what to say and what to draw is for the shell to decide.

/** how much the picture helps: `visible` the answer can be counted on the picture, `covered` what is asked is hidden, `numbers` all blocks are in chests */
export type Level = "visible" | "covered" | "numbers";

/** the three levels, in the order a lesson goes through them */
export const LEVELS: readonly Level[] = ["visible", "covered", "numbers"];

/** a lesson (a lesson of the topic, a house at the lesson) or a house to build at home */
export type Form = "lesson" | "house";

/** the numbers of a task, each under its own name; every number a text or a picture shows has its name here */
export type Numbers = Readonly<Record<string, number>>;

/** a line of the texts of the lesson: its id and the numbers that fill its places, each under the name the task gives it */
export type TextRef = { readonly id: string; readonly values?: Numbers };

/** a value that the world reads from a word's parameters */
export type Param = number | string | boolean | null | readonly Param[] | { readonly [key: string]: Param };

/**
 * one thing of a picture, named in the world's words (frame10, lid, chest, pile, rows, build, decor, finale).
 * `shown` lists the names of the task's numbers that a child could count or guess from this thing as it is drawn;
 * a thing that hides its blocks lists none. the tests of a lesson hold the covered and numbers levels to it.
 */
export type Item = { readonly word: string; readonly params?: { readonly [key: string]: Param }; readonly shown?: readonly string[] };

/** a picture is a list of things; the shell hands it to the world */
export type Picture = readonly Item[];

/** a frame of dots in a hint: rows by columns, the first `filled` dotted */
export type DotFrame = { readonly rows: number; readonly cols: number; readonly filled: number };

/** a sign of an operation as it is written: add, take away, times, divide (the colon of the Russian school) */
export type Op = "+" | "−" | "·" | ":";

/** a place of an entry: a number, or the one question mark */
export type Slot = number | "?";

/**
 * the entry of a step, the example written down in parts: `left op right = result`, with exactly one place holding
 * the question mark, and that place is where the answer of the step goes. `a + ? = c`, `a + b = ?`, `a − b = ?`,
 * `a · b = ?`, `a : b = ?` are the forms; the engine solves the entry from the numbers and refuses one that does not give the answer.
 */
export type Entry = { readonly left: Slot; readonly op: Op; readonly right: Slot; readonly result: Slot };

/** the larger example a step is a part of, written small under the entry: `a op b` */
export type Expr = { readonly a: number; readonly op: Op; readonly b: number };

/** a number and the two parts it was taken apart into (5 into 2 and 3) */
export type Split = { readonly whole: number; readonly parts: readonly [number, number] };

/**
 * what the balance of a lesson knows of an example: the group it is in and its place there (`id`), the ids of the
 * examples that are the same fact turned round, the three numbers it shares with its turned round examples, its two
 * numbers as written (the first and the second), and the split it carries
 */
export type Fact = {
  readonly group: string;
  readonly id: string;
  readonly mirrors: readonly string[];
  readonly triple: string;
  readonly operands: readonly [number, number];
  readonly split: Split | null;
};

/** one example: its kind, its named numbers, and the key by which a repeat is told, with numbers swapped as well; `fact` when it is in a group */
export type Task = { readonly kind: string; readonly numbers: Numbers; readonly key: string; readonly fact?: Fact };

/** a seeded source of numbers: the only one a generator may use */
export type Rng = {
  /** a number from 0 up to, not including, 1 */
  next: () => number;
  /** a whole number from min to max, both included */
  int: (min: number, max: number) => number;
  pick: <T>(items: readonly T[]) => T;
};

/** the bounds of one number of a kind of task, and why they are where they are */
export type Bound = { readonly name: string; readonly min: number; readonly max: number; readonly reason: string };

/** a pure function from the seed and the tasks already given in the lesson to a new task that is none of them */
export type Generator = {
  readonly kind: string;
  readonly bounds: readonly Bound[];
  readonly make: (rng: Rng, given: readonly Task[]) => Task;
  /**
   * every example of the kind, in a fixed order, when the generator is made from a list (`fromCandidates`). a
   * generator with a list takes part in the code of a list of examples and in the lesson made from a list, and,
   * when its examples have facts (they are in a group), in the balance of the lessons, which chooses from the list
   * and not by `make`; one that only has `make` does none of these.
   */
  readonly list?: () => readonly Task[];
};

/** one question put to the child, the same step at every level but with its own condition and pictures */
export type StepSpec = {
  /** the name, among the task's numbers, of the number the child is asked for */
  readonly asks: string;
  /** the example written down, as a line of the texts: stands where a list of examples is made, and is the entry as text */
  readonly record: TextRef;
  /**
   * the big line over the picture, in parts: exactly one question mark, where the answer goes. after a right answer
   * the mark is replaced by the number. the line `record` must read the same as the entry with its mark.
   */
  readonly entry?: Entry;
  /** the larger example this step is a part of, written small under the entry before the answer */
  readonly example?: Expr;
  /**
   * a small line under the entry, before the answer and after it ("3 · 5 reads: 3 rows of 5"). it explains how the
   * entry is read, so it may name the given numbers and never the number asked for; the rule that a number has a name
   * before it is not held against it.
   */
  readonly note?: TextRef;
  readonly condition: TextRef;
  /**
   * the condition while the picture shows what `before` hides (the picture of a hint or of a slip, the check after the answer): "the blocks are taken out of the chests" in place
   * of "all the blocks are in chests" (the owner, 23.12.2026: the words say what is drawn). left out, the condition stays
   */
  readonly opened?: TextRef;
  /**
   * the answer of the other question a child may take this one for, on the same numbers (the difference for "how many times as many", the times for "how many more"): it
   * stands among the answers to choose from, and a child who chooses it is told the slip `op`
   */
  readonly confused?: number;
  readonly question: TextRef;
  readonly hint: TextRef;
  /** the picture before the answer */
  readonly before: Picture;
  /** the picture a hint adds, or null when the hint is words only */
  readonly hintPicture: Picture | null;
  /** frames of dots shown in the hint, if any */
  readonly hintDots?: readonly DotFrame[];
  /** the levels of the hint after the first (`hint`), in order: none when the hint has one level */
  readonly hints?: readonly HintLevel[];
  /** what a wrong answer of a known kind is told at this step; a slip of a kind the step does not name is told the common "almost" */
  readonly slips?: Readonly<Partial<Record<SlipKind, SlipSpec>>>;
  /** the picture after a right answer: the check */
  readonly after: Picture;
  /**
   * a part of a house: how many blocks its right answer puts up (the blocks only, not the flowers of a garden, nor what the rabbits laid), which the dragon may chip off once
   * the part stands; left out, none. the engine counts with it and draws nothing
   */
  readonly blocks?: number;
  /** the line under the record after a right answer: the way of working, written down */
  readonly summary: TextRef;
};

/**
 * a further level of a hint: each press of the hint button opens the next level, and a level tells only the next step of
 * the way of working (the owner, 23.12.2026: the first hints do not solve the example). its picture, when it has one,
 * stands in place of the pictures of the levels before it
 */
export type HintLevel = { readonly text: TextRef; readonly picture?: Picture | null; readonly dots?: readonly DotFrame[] };

/**
 * the kinds of slip a wrong answer is told by (engine/choices.ts, `slipOf`): `count` one too many or too few, `ten` a
 * ten too many or too few, `cross` the answer of a child who did not go across ten (8 + 5 as 3, 15 − 7 as 12), `turned`
 * the figures written the other way round (13 as 31); of a product: `row` a row too many or too few (3 · 4 as 16 or 8, or 3 · 5), `sum` the factors added (3 · 4 as 7); `op` the
 * answer of the other question on the same numbers (the difference given for "how many times", the times for "how many more")
 */
export type SlipKind = "turned" | "cross" | "ten" | "count" | "row" | "sum" | "op";
export const SLIP_KINDS: readonly SlipKind[] = ["turned", "cross", "ten", "count", "row", "sum", "op"];

/** what a step says to a slip of one kind: the line that names the step where it went wrong, and that step drawn again */
export type SlipSpec = { readonly text: TextRef; readonly picture?: Picture };

/** the steps of a task, from the task and the tasks before it in the lesson (a part of a house stands where the parts before it ended) */
export type StepBuilder = (task: Task, before?: readonly Task[]) => StepSpec;

/** a kind of task: its generator, and for each level the steps its task goes through */
export type KindSpec = {
  readonly generator: Generator;
  readonly steps: Readonly<Partial<Record<Level, readonly StepBuilder[]>>>;
  /**
   * whether an example may stand at its place after the tasks before it (`given`, in order), and beside the examples a slip put out of the lesson (`avoid`): what a
   * topic asks of a lesson as a whole (the parts of a house that must close a wall), which the engine does not know. read when a lesson is chosen, made of a list, or an
   * example is replaced after a slip. a kind without it takes any example. `loose`: a replacement that found nothing under the rules of a whole lesson asks again, and the
   * example may then share what the topic keeps apart with the examples that stand (never with those a slip put out)
   */
  readonly fits?: (task: Task, given: readonly Task[], avoid: readonly Task[], loose?: boolean) => boolean;
  /** an example of the list that only stands in for another after a slip (the rows of a part the rabbits have laid already) and is never chosen for a new lesson */
  readonly spare?: (task: Task) => boolean;
  /** how near an example stands to the one it replaces after a slip, the least first (more blocks already there before fewer, another answer before the same); left out, all are as near */
  readonly rank?: (from: Task, to: Task) => number;
};

/** one task of a lesson: its kind, the level it is at, and for a house the id of the line that names the part being built */
export type PlanEntry = { readonly kind: string; readonly level: Level; readonly part?: string };

/** a lesson or a house as a topic describes it */
export type LessonSpec = {
  /** the name of the texts file, "<topic>/<lesson>": src/explain/<topic>/<lesson>.<lang>.json */
  readonly id: string;
  readonly form: Form;
  readonly kinds: Readonly<Record<string, KindSpec>>;
  readonly plan: readonly PlanEntry[];
  /**
   * the plans the lesson had before, the latest first: a run begun under one of them goes on in it after a reload (the
   * same examples, the same step), and the next lesson is of the plan of now. a lesson's plan grew on 23.12.2026
   */
  readonly older?: readonly (readonly PlanEntry[])[];
  /**
   * a house: how many blocks of its frame the dragon may chip off, all above the foot (big-house/plan.ts, `frameChippable`; the owner, 26.12.2026). the engine knows no picture,
   * so the topic tells it; left out, none
   */
  readonly frameBlocks?: number;
};

/** a step of a built lesson: the spec, where it stands, and the answer, which only the engine reads */
export type Step = StepSpec & {
  readonly index: number;
  readonly taskIndex: number;
  readonly kind: string;
  readonly level: Level;
  readonly part: TextRef | null;
  readonly answer: number;
};

/**
 * the picture a topic gives for the end of its lesson: a ready picture, or a function from the lesson that was played
 * (its last example, say) to the picture
 */
export type EndPicture = Picture | ((lesson: Lesson) => Picture);

/** a lesson built from a spec and a seed: the same seed always gives the same lesson */
export type Lesson = {
  readonly id: string;
  readonly form: Form;
  readonly seed: number;
  readonly tasks: readonly Task[];
  readonly steps: readonly Step[];
  /** for each task, its place in the list of its generator, or -1 when the generator has no list */
  readonly picks: readonly number[];
  /** for each task, the name a list of examples knows it by: its key, or the key with `#n` when other examples of its kind have the same key (a sum and the same sum with its addends swapped) */
  readonly ids: readonly string[];
  /** how many tasks had to share a first or a second number with an earlier one, because no other example was left */
  readonly soft: number;
  /** a house: the blocks of its frame the dragon may chip off, as its spec says (`LessonSpec.frameBlocks`); left out, none */
  readonly frameBlocks?: number;
};

/**
 * what the child is told after an attempt: `number` asks for a number, `almost` a first slip, `advice` points to the hint, `another` a slip after which the example was replaced,
 * `right`, `repaired` a right answer in a house that only mended the blocks the dragon chipped off, the part not built yet and another example brought for it
 */
export type Feedback = "number" | "almost" | "advice" | "another" | "right" | "repaired";

/**
 * what the dragon by a house does at the answer just given: `shake` a slip that costs nothing (the first step, the house nudged), `chip` a slip that chipped blocks off, `repair`
 * a right answer that mended them (alone, `repaired`, or with the part built when it was mended once on the part or no other example could come)
 */
export type DragonEvent = "shake" | "chip" | "repair";

/** an example a slip put out of a lesson: the step it was asked at, its name (`Lesson.ids`), and the ids of its fact and its split for the account, when it had them */
export type Swap = { readonly step: number; readonly key: string; readonly fact?: string; readonly split?: string };

/** where a child is in a lesson: everything that must survive a reload, and nothing else */
export type Run = {
  readonly seed: number;
  /** the index of the step in hand; the number of steps once the lesson is over */
  readonly step: number;
  readonly phase: "asking" | "solved" | "finished";
  /** wrong answers on this step, for the feedback only: it lies in a run that is still open and is cleared at the next step, the child is never shown it, and what is kept of it afterwards is only the step in `slipped` */
  readonly wrong: number;
  readonly hintShown: boolean;
  /** how many levels of the hint of this step are open, from 1; left out, one when the hint is shown (a run kept before hints had levels) */
  readonly hintLevel?: number;
  /** the kind of the last wrong answer on this step, when the step has words for it; cleared at the next step */
  readonly slip?: SlipKind;
  /** the steps on which the hint was asked for, in order of steps */
  readonly hinted: readonly number[];
  /** the steps on which a wrong number was given, in order of steps: a second try was needed */
  readonly slipped: readonly number[];
  /** the names (`Lesson.ids`) of the examples of the lesson, in order of tasks: a lesson goes on from them after a reload, not from a choice made anew */
  readonly tasks: readonly string[];
  readonly feedback: Feedback | null;
  /** the examples a slip put out of the lesson, in order; none when there was no slip, and in a run kept before examples were replaced */
  readonly swapped?: readonly Swap[];
  /** the names of the examples the lesson began with, kept once an example was replaced: a link of homework is told by them, and not by `tasks` */
  readonly origin?: readonly string[];
  /** how many tasks were done in a house of an older plan, before the run was carried over to the new one: the examples of those are made anew and not counted */
  readonly carried?: number;
  /** a house: the chips the dragon made on the part in hand (any number, 26.12.2026); left out, none. cleared at the next step only */
  readonly chips?: number;
  /** a house: the blocks off what stands above its foot (never more than the finished parts put up and the frame's `frameBlocks`); left out, none. a right answer mends them, a reload does not */
  readonly chipped?: number;
  /** a house: a right answer on the part in hand has mended the house once already, so the next right one builds; cleared at the next step only */
  readonly mended?: boolean;
  /** a house: the examples that went when a right answer mended the house, in order: kept out of the lesson, and counted as met with no help */
  readonly mendedOut?: readonly Swap[];
  /** a house: what the dragon does at the last answer; not kept over a reload, cleared at the hint and the next step */
  readonly dragon?: DragonEvent;
  /**
   * a house: the place among the choices of the number a slip was given at, when the slip brought another example; the right answer of that example is not put at that place
   * (the owner, 26.12.2026). left out, none; cleared when another example comes for any other reason and at the next step
   */
  readonly missedAt?: number;
};

/** where the child stands in the lesson, counted from 1 */
export type Position = { readonly step: number; readonly steps: number; readonly task: number; readonly tasks: number };

/** what the shell shows of a step in hand; the answer is not in it */
export type StepView = {
  readonly phase: "asking" | "solved";
  readonly form: Form;
  readonly position: Position;
  readonly part: TextRef | null;
  readonly record: TextRef;
  /** the entry of the step: its question mark until the step is solved, then the answer in its place; null when the step has no entry */
  readonly entry: Entry | null;
  /** the larger example, small under the entry, before the answer; null when there is none or the step is solved */
  readonly example: Expr | null;
  /** the small line under the entry, before the answer and after it; null when the step has none */
  readonly note: TextRef | null;
  readonly condition: TextRef;
  readonly question: TextRef;
  /** before the answer, or the check after it; the hint's picture while the hint is up and has one */
  readonly picture: Picture;
  /**
   * the hint while it is open: `text` and `dots` of the level opened last, `lines` the text of every level opened so far in
   * order, `level` how many are open and `levels` how many the step has (the button opens the next while there is one)
   */
  readonly hint: { readonly text: TextRef; readonly dots: readonly DotFrame[]; readonly lines: readonly TextRef[]; readonly level: number; readonly levels: number } | null;
  /** what the last wrong answer is told, when the step has words for its kind of slip; null otherwise */
  readonly slip: { readonly kind: SlipKind; readonly text: TextRef } | null;
  /** after a right answer: the way of working, written down */
  readonly summary: TextRef | null;
  readonly feedback: Feedback | null;
  /** the answers to choose from, the right one among them at a place of the seed: every step has them, the child picks one and types none (the owner, 23.12.2026) */
  readonly choices: readonly number[];
  /** a house: the blocks the dragon has chipped off the parts that stand, 0 when none (always 0 in a lesson) */
  readonly chipped: number;
  /** a house: what the dragon does at the last answer, or null (always null in a lesson) */
  readonly dragon: DragonEvent | null;
  /** a house: the house was mended once on this part, so the next right answer builds it (always false in a lesson) */
  readonly mended: boolean;
};

/** what is left of a lesson when it is over: how much was done, which examples, where the hint was needed */
export type Summary = {
  readonly passed: number;
  /** each example: its place, the key it is told by, the line of its way of working, the part of a house it built, and whether the hint was asked for */
  readonly examples: readonly { readonly task: number; readonly key: string; readonly record: TextRef; readonly part: TextRef | null; readonly hinted: boolean }[];
};

export type FinishedView = { readonly phase: "finished"; readonly form: Form; readonly seed: number; readonly summary: Summary };

export type View = StepView | FinishedView;
