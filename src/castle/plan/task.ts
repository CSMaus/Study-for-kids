/**
 * the file of a task that opens a step (12-BUILD.md, section 5), as the plan names it: a story, the question, the numbers, the answer, the hints and the way of working. the file holds
 * ids of lines of texts and not texts. this file only reads and checks the shape; showing the task and checking an answer are the tasks' own pack's, and the one function that
 * takes a task on is `src/lib/castleTasks.ts`.
 */

export const METHODS = ["add", "sub", "mul", "div"] as const;
export type Method = (typeof METHODS)[number];

export type Task = {
  id: string;
  story: readonly string[];
  asks: string;
  /** the numbers of the story and the answer, written down: the task is a story and is not made; or the name of a generator of the engine that makes them from a seed */
  numbers?: { a: number; b: number };
  answer?: number;
  generator?: string;
  hint: readonly string[];
  /** counted by the engine to know how often an example of a kind is met */
  method: Method;
};

const isLines = (value: unknown): value is string[] => Array.isArray(value) && value.every((line) => typeof line === "string" && line.trim() !== "");
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** the task a file holds, or what is wrong with it */
export function readTask(input: unknown): { task: Task | null; problems: string[] } {
  const problems: string[] = [];
  if (typeof input !== "object" || input === null || Array.isArray(input)) return { task: null, problems: ["the task is not an object"] };
  const { id, story, asks, numbers, answer, generator, hint, method } = input as Record<string, unknown>;
  if (typeof id !== "string" || id.trim() === "") problems.push("the task has no id");
  if (!isLines(story) || story.length === 0) problems.push("the story is not a list of ids of lines");
  if (typeof asks !== "string" || asks.trim() === "") problems.push("the task asks nothing: asks is no id of a line");
  if (!isLines(hint)) problems.push("the hints are not a list of ids of lines");
  if (!METHODS.includes(method as Method)) problems.push(`the method is none of ${METHODS.join(", ")}`);
  const given = numbers !== undefined || answer !== undefined;
  if (generator !== undefined && given) problems.push("the task has numbers and a generator both");
  if (generator !== undefined) {
    if (typeof generator !== "string" || generator.trim() === "") problems.push("the generator is no name");
  } else {
    const pair = numbers as { a?: unknown; b?: unknown } | undefined;
    if (typeof pair !== "object" || pair === null || !isNumber(pair.a) || !isNumber(pair.b)) problems.push("the numbers are not a and b");
    if (!isNumber(answer)) problems.push("the answer is no number");
  }
  if (problems.length > 0) return { task: null, problems };
  const task: Task = {
    id: id as string,
    story: story as string[],
    asks: asks as string,
    hint: hint as string[],
    method: method as Method,
    ...(generator !== undefined ? { generator: generator as string } : { numbers: numbers as { a: number; b: number }, answer: answer as number }),
  };
  return { task, problems };
}
