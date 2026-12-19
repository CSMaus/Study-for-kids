import { ANNEX_IDS, CHEST_ROOMS, DOOR_IDS, STAGE_IDS, type AnnexId, type DoorId, type RoomId, type StageId } from "../ids";
import data from "./plan.json";

/**
 * the plan of the building as data (12-BUILD.md, section 2): how many steps the building has, the twenty stages in their order, the pairs of neighbours that are joined into one step
 * when there are fewer steps than stages, and the tasks that open a step (none yet). the plan is a file of data, plan.json, and this file reads it: no step knows what opens it, so
 * a task is put to a step by writing its file in `tasks` and the number of steps is changed by writing `steps`, and no code of the building changes.
 */

/** the least and the most steps the building has: with fewer the castle is not built in steps the child can follow, and the twenty stages are the most there are */
export const STEPS = { least: 10, most: 20 } as const;

export type Plan = {
  steps: number;
  stages: readonly StageId[];
  /** the pairs of stages that are joined, in the order they are joined: with `steps` = 20 minus k, the first k are */
  merge: readonly (readonly [StageId, StageId])[];
  /** the task that opens a step: the key is a stage, or an opening of the castle (`taskKey`), the value is the name of the task's file */
  tasks: Readonly<Record<string, string>>;
};

/** a step of the building: its number from 1 and the stages it builds one after the other */
export type Step = { n: number; stages: readonly StageId[] };

/** the keys of an opening of the castle that is not a stage, as the plan's `tasks` names them */
export const taskKey = {
  annex: (id: AnnexId): string => `annex:${id}`,
  door: (id: DoorId): string => `door:${id}`,
  chest: (room: RoomId): string => `chest:${room}`,
  finds: (room: RoomId): string => `finds:${room}`,
};

/** every key a task may be put to */
export const TASK_KEYS: readonly string[] = [...STAGE_IDS, ...ANNEX_IDS.map(taskKey.annex), ...DOOR_IDS.map(taskKey.door), ...CHEST_ROOMS.map(taskKey.chest), ...CHEST_ROOMS.map(taskKey.finds)];

const isStage = (value: unknown): value is StageId => typeof value === "string" && (STAGE_IDS as readonly string[]).includes(value);

/** the groups of stages when the first `count` of the pairs are joined: each pair joins the two steps its stages are in, and a step that was joined before goes as a whole */
export function groupsOf(stages: readonly StageId[], merge: readonly (readonly [StageId, StageId])[], count: number): StageId[][] {
  let groups: StageId[][] = stages.map((stage) => [stage]);
  for (const [a, b] of merge.slice(0, count)) {
    const ia = groups.findIndex((group) => group.includes(a));
    const ib = groups.findIndex((group) => group.includes(b));
    if (ia < 0 || ib < 0 || Math.abs(ia - ib) !== 1) throw new Error(`the pair ${a} and ${b} does not join two steps that stand side by side`);
    const low = Math.min(ia, ib);
    groups = [...groups.slice(0, low), [...groups[low], ...groups[low + 1]], ...groups.slice(low + 2)];
  }
  return groups;
}

/** the steps of the plan when it has `steps` of them: the stages of the first `stages - steps` pairs are joined; the last step is always the dragon */
export function stepsOf(plan: Plan, steps: number = plan.steps): Step[] {
  return groupsOf(plan.stages, plan.merge, plan.stages.length - steps).map((stages, i) => ({ n: i + 1, stages }));
}

/** the plan a file of data holds, or what is wrong with it: a plan with a number of steps outside the range is read with the most steps and says so, a plan whose parts are wrong is no plan */
export function readPlan(input: unknown): { plan: Plan | null; problems: string[] } {
  const problems: string[] = [];
  const fail = (why: string) => ({ plan: null, problems: [...problems, why] });
  if (typeof input !== "object" || input === null) return fail("the plan is not an object");
  const { steps, stages, merge, tasks } = input as Record<string, unknown>;
  if (!Array.isArray(stages) || stages.length !== STAGE_IDS.length || stages.some((stage, i) => stage !== STAGE_IDS[i])) return fail("the stages of the plan are not the twenty stages in their order");
  if (!Array.isArray(merge) || merge.some((pair) => !Array.isArray(pair) || pair.length !== 2 || !isStage(pair[0]) || !isStage(pair[1]))) return fail("the pairs to join are not pairs of stages");
  const pairs = merge as [StageId, StageId][];
  if (pairs.some((pair) => pair.includes("dragon"))) return fail("the dragon is the last step and is joined to none");
  if (typeof tasks !== "object" || tasks === null || Array.isArray(tasks)) return fail("the tasks of the plan are not a table");
  for (const [key, file] of Object.entries(tasks)) {
    if (!TASK_KEYS.includes(key)) return fail(`the task of ${key} is put to something that is no stage and no opening`);
    if (typeof file !== "string" || !file.endsWith(".json")) return fail(`the task of ${key} has no file of tasks as its value`);
  }
  try {
    // every pair joins two steps that stand side by side, whatever the number of steps
    groupsOf(STAGE_IDS, pairs, pairs.length);
  } catch (error) {
    return fail((error as Error).message);
  }
  let count = typeof steps === "number" ? steps : Number.NaN;
  if (!Number.isInteger(count) || count < STEPS.least || count > STEPS.most) {
    problems.push(`the number of steps ${String(steps)} is outside ${STEPS.least} to ${STEPS.most}; ${STEPS.most} is taken`);
    count = STEPS.most;
  }
  if (STAGE_IDS.length - pairs.length > STEPS.least) return fail("the pairs do not join the stages into as few steps as the least number of steps");
  return { plan: { steps: count, stages: STAGE_IDS, merge: pairs, tasks: tasks as Record<string, string> }, problems };
}

/** the plan that is taken when plan.json cannot be read: the twenty stages one to a step, no pair joined and no task, so the page of the castle still stands and the lessons are not touched */
export const DEFAULT_PLAN: Plan = { steps: STEPS.most, stages: STAGE_IDS, merge: [], tasks: {} };

/** the fewest steps the plan can be shown in: the stages less the pairs it joins (a plan with no pairs is shown in the most steps only) */
export const leastStepsOf = (plan: Plan): number => Math.max(STEPS.least, plan.stages.length - plan.merge.length);

/** the plan a file of data gives the page: the plan itself, or the default plan when the file is no plan; with what was wrong and whether the default stands in its place. it never throws */
export function loadPlan(input: unknown): { plan: Plan; problems: string[]; broken: boolean } {
  const read = readPlan(input);
  return { plan: read.plan ?? DEFAULT_PLAN, problems: read.problems, broken: read.plan === null };
}

const loaded = loadPlan(data);

/** the plan of the app, from plan.json; the default plan when the file is wrong. nothing here throws: a wrong file is told to the grown-up on the page of the castle and stops nothing else */
export const PLAN: Plan = loaded.plan;
/** what was wrong with plan.json when it was read (the number of steps was out of range and the most was taken, or the file is no plan); empty when nothing was */
export const PLAN_PROBLEMS: readonly string[] = loaded.problems;
/** whether plan.json could not be read and the default plan stands in its place */
export const PLAN_BROKEN: boolean = loaded.broken;
