import { ANNEX_IDS, CHEST_ROOMS, DOOR_IDS, LINKS, STAGE_IDS, type AnnexId, type DoorId, type RoomId, type StageId } from "../ids";
import type { CastleState } from "../types";
import { taskKey, stepsOf, type Plan } from "./plan";

/**
 * the whole series of the view (12-BUILD.md, section 3): the steps of the building, then the openings in a row (the gardens, the greenhouse with the seal of its door, the star
 * tower with the seal of its door, the two doors of the vestibule, and for each room with a chest the chest and then the finds). an item is one press of "next". each item changes
 * the state of the castle in a way that can be taken back, and the series is read from the state and never the other way: the state keeps stages and openings, not numbers of steps, so
 * a change of the number of steps leaves what is built built.
 */

export type Item =
  | { kind: "step"; n: number; stages: readonly StageId[] }
  /** an annex stands, and when its door is in the throne room the seal of that door is off */
  | { kind: "annex"; id: AnnexId; door?: DoorId }
  /** the seal of a door of the vestibule is off */
  | { kind: "door"; id: DoorId }
  | { kind: "chest"; room: RoomId }
  | { kind: "finds"; room: RoomId };

/** the door a hall of the throne room has to an annex, from the links of the castle */
const doorOfAnnex = (id: AnnexId): DoorId | undefined => DOOR_IDS.find((door) => LINKS[door].annex === id);

/** the doors that are sealed at first and lead to no annex: the two doors of the niches of the vestibule */
const NICHE_DOORS: readonly DoorId[] = DOOR_IDS.filter((door) => LINKS[door].sealed && LINKS[door].annex === undefined);

/** the openings that follow the building, in their order: nineteen */
export const REVEALS: readonly Item[] = [
  ...ANNEX_IDS.map((id): Item => ({ kind: "annex", id, door: doorOfAnnex(id) })),
  ...NICHE_DOORS.map((id): Item => ({ kind: "door", id })),
  ...CHEST_ROOMS.flatMap((room): Item[] => [
    { kind: "chest", room },
    { kind: "finds", room },
  ]),
];

/** the series for a number of steps: the steps and then the openings */
export function seriesOf(plan: Plan, steps: number = plan.steps): Item[] {
  return [...stepsOf(plan, steps).map((step): Item => ({ kind: "step", n: step.n, stages: step.stages })), ...REVEALS];
}

/** the keys by which the plan may put a task to an item: a step has the keys of all its stages, an opening its own */
export function keysOf(item: Item): string[] {
  switch (item.kind) {
    case "step":
      return [...item.stages];
    case "annex":
      return [taskKey.annex(item.id)];
    case "door":
      return [taskKey.door(item.id)];
    case "chest":
      return [taskKey.chest(item.room)];
    case "finds":
      return [taskKey.finds(item.room)];
  }
}

export function emptyState(): CastleState {
  return { version: 1, built: [], annexes: [], unsealed: [], chests: [], finds: [], dragonAt: "away" };
}

/** a list with one more member, in the order of the list of all, and not twice */
const added = <T>(all: readonly T[], list: readonly T[], more: readonly T[]): T[] => all.filter((x) => list.includes(x) || more.includes(x));
const removed = <T>(list: readonly T[], less: readonly T[]): T[] => list.filter((x) => !less.includes(x));

/** what an item puts into the state, as the lists of the state: the same for the item done and the item taken back */
type Effect = { built: readonly StageId[]; annexes: readonly AnnexId[]; unsealed: readonly DoorId[]; chests: readonly RoomId[]; finds: readonly RoomId[] };

function effectOf(item: Item): Effect {
  const none: Effect = { built: [], annexes: [], unsealed: [], chests: [], finds: [] };
  switch (item.kind) {
    case "step":
      return { ...none, built: item.stages };
    case "annex":
      return { ...none, annexes: [item.id], unsealed: item.door ? [item.door] : [] };
    case "door":
      return { ...none, unsealed: [item.id] };
    case "chest":
      return { ...none, chests: [item.room] };
    case "finds":
      return { ...none, finds: [item.room] };
  }
}

/** the state after an item is done */
export function apply(state: CastleState, item: Item): CastleState {
  const e = effectOf(item);
  const built = added(STAGE_IDS, state.built, e.built);
  // the dragon comes to the nest with its stage
  const dragonAt = e.built.includes("dragon") && state.dragonAt === "away" ? "nest" : state.dragonAt;
  return {
    ...state,
    built,
    annexes: added(ANNEX_IDS, state.annexes, e.annexes),
    unsealed: added(DOOR_IDS, state.unsealed, e.unsealed),
    chests: added(CHEST_ROOMS, state.chests, e.chests),
    finds: added(CHEST_ROOMS, state.finds, e.finds),
    dragonAt,
  };
}

/** the state after an item is taken back */
export function revert(state: CastleState, item: Item): CastleState {
  const e = effectOf(item);
  return {
    ...state,
    built: removed(state.built, e.built),
    annexes: removed(state.annexes, e.annexes),
    unsealed: removed(state.unsealed, e.unsealed),
    chests: removed(state.chests, e.chests),
    finds: removed(state.finds, e.finds),
    // the dragon goes with its stage
    dragonAt: e.built.includes("dragon") ? "away" : state.dragonAt,
  };
}

/** every part of an item is in the state */
export function isDone(state: CastleState, item: Item): boolean {
  const e = effectOf(item);
  return e.built.every((x) => state.built.includes(x)) && e.annexes.every((x) => state.annexes.includes(x)) && e.unsealed.every((x) => state.unsealed.includes(x)) && e.chests.every((x) => state.chests.includes(x)) && e.finds.every((x) => state.finds.includes(x));
}

/** some part of an item is in the state (a step of several stages that is half built is touched and not done) */
export function isTouched(state: CastleState, item: Item): boolean {
  const e = effectOf(item);
  return e.built.some((x) => state.built.includes(x)) || e.annexes.some((x) => state.annexes.includes(x)) || e.unsealed.some((x) => state.unsealed.includes(x)) || e.chests.some((x) => state.chests.includes(x)) || e.finds.some((x) => state.finds.includes(x));
}

/** the item "next" does: the first that is not done yet (a step the child has half built is finished), or the length of the series when all is done */
export function cursorOf(items: readonly Item[], state: CastleState): number {
  const at = items.findIndex((item) => !isDone(state, item));
  return at < 0 ? items.length : at;
}

/** the item "back" takes back: the last that has any part in the state, or -1 when none has */
export function touchedOf(items: readonly Item[], state: CastleState): number {
  for (let i = items.length - 1; i >= 0; i--) if (isTouched(state, items[i])) return i;
  return -1;
}

/** the state after "next", and the item it did; the same state and null when all is done */
export function next(items: readonly Item[], state: CastleState): { state: CastleState; item: Item | null } {
  const item = items[cursorOf(items, state)] ?? null;
  return item ? { state: apply(state, item), item } : { state, item: null };
}

/** the state of a series that is begun partway: `count` items done from nothing (an address of development, `at`) */
export function startOf(items: readonly Item[], count: number): CastleState {
  let made = emptyState();
  for (let i = 0; i < count; i++) made = next(items, made).state;
  return made;
}

/** the state with the dragon sitting where it is told; no place told, or the dragon not built yet, is the same state */
export function dragonSetAt(state: CastleState, where: "nest" | "meadow" | undefined): CastleState {
  return where && state.built.includes("dragon") ? { ...state, dragonAt: where } : state;
}

/** the state after "back", and the item it took back; the same state and null when nothing is built */
export function back(items: readonly Item[], state: CastleState): { state: CastleState; item: Item | null } {
  const item = items[touchedOf(items, state)] ?? null;
  return item ? { state: revert(state, item), item } : { state, item: null };
}
