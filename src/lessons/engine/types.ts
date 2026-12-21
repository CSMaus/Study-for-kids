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
  readonly question: TextRef;
  readonly hint: TextRef;
  /** the picture before the answer */
  readonly before: Picture;
  /** the picture a hint adds, or null when the hint is words only */
  readonly hintPicture: Picture | null;
  /** frames of dots shown in the hint, if any */
  readonly hintDots?: readonly DotFrame[];
  /** the picture after a right answer: the check */
  readonly after: Picture;
  /** the line under the record after a right answer: the way of working, written down */
  readonly summary: TextRef;
};

export type StepBuilder = (task: Task) => StepSpec;

/** a kind of task: its generator, and for each level the steps its task goes through */
export type KindSpec = {
  readonly generator: Generator;
  readonly steps: Readonly<Partial<Record<Level, readonly StepBuilder[]>>>;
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
};

/** what the child is told after an attempt: `number` asks for a number, `almost` a first slip, `advice` points to the hint, `right` */
export type Feedback = "number" | "almost" | "advice" | "right";

/** where a child is in a lesson: everything that must survive a reload, and nothing else */
export type Run = {
  readonly seed: number;
  /** the index of the step in hand; the number of steps once the lesson is over */
  readonly step: number;
  readonly phase: "asking" | "solved" | "finished";
  /** wrong answers on this step, for the feedback only: it lies in a run that is still open and is cleared at the next step, the child is never shown it, and what is kept of it afterwards is only the step in `slipped` */
  readonly wrong: number;
  readonly hintShown: boolean;
  /** the steps on which the hint was asked for, in order of steps */
  readonly hinted: readonly number[];
  /** the steps on which a wrong number was given, in order of steps: a second try was needed */
  readonly slipped: readonly number[];
  /** the names (`Lesson.ids`) of the examples of the lesson, in order of tasks: a lesson goes on from them after a reload, not from a choice made anew */
  readonly tasks: readonly string[];
  readonly feedback: Feedback | null;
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
  readonly hint: { readonly text: TextRef; readonly dots: readonly DotFrame[] } | null;
  /** after a right answer: the way of working, written down */
  readonly summary: TextRef | null;
  readonly feedback: Feedback | null;
};

/** what is left of a lesson when it is over: how much was done, which examples, where the hint was needed */
export type Summary = {
  readonly passed: number;
  /** each example: its place, the key it is told by, the line of its way of working, the part of a house it built, and whether the hint was asked for */
  readonly examples: readonly { readonly task: number; readonly key: string; readonly record: TextRef; readonly part: TextRef | null; readonly hinted: boolean }[];
};

export type FinishedView = { readonly phase: "finished"; readonly form: Form; readonly seed: number; readonly summary: Summary };

export type View = StepView | FinishedView;
