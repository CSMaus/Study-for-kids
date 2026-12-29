import { built, railsOf, rampBuilt } from "../burrow/hall/bridge";
import { ANNEX_IDS, CHEST_ROOMS, DOOR_IDS, STAGE_IDS } from "../ids";
import type { CastleState } from "../types";
import { CASTLE_VERSION, DRAGON_PLACES, isNewerRecord, parseCastle, riddleOf, settled } from "./shape";

/**
 * how two states of the castle become one: the two tabs of a device, a save put with the device, a save put in place of it. what is built, open or found only grows, so a join keeps every
 * member of either; it is the union of the sets, which does not depend on the order of the two or on how many times it is done. the dragon is where the further of the two has it (it goes
 * from away to the nest and from the nest to the meadow and not back), and is away if the dragon is not built. the riddle of the burrow's bridge is the one thing that is not a set
 * (`laterBurrow`): until its bridge is built the second of the two stands, so there the order matters.
 */

const either = <T extends string>(all: readonly T[], a: readonly T[], b: readonly T[]): T[] => all.filter((id) => a.includes(id) || b.includes(id));

const further = (a: CastleState["dragonAt"], b: CastleState["dragonAt"]): CastleState["dragonAt"] => (DRAGON_PLACES.indexOf(a) >= DRAGON_PLACES.indexOf(b) ? a : b);

/**
 * the riddle of the burrow's bridge of two states. it is no set and does not only grow (a board laid is taken off again), so it is not a union. a side that has none says nothing, and the
 * other's stands. a bridge that is built stays built: it is pegged, so the built one of the two stands (of two that are built, the one whose text is the greater, whatever the order).
 * of two that are not built the second stands: it is the one of this tab, which the child has just moved, or the one of the save that is put with the device.
 */
function laterBurrow(a: CastleState["burrow"], b: CastleState["burrow"]): CastleState["burrow"] {
  if (!a || !b) return b ?? a;
  const [ra, rb] = [riddleOf(a), riddleOf(b)];
  const [doneA, doneB] = [built(ra), built(rb)];
  // (the railing of a built bridge only grows: of two built ones the one with more of it stands)
  const [railsA, railsB] = [railsOf(ra), railsOf(rb)];
  if (doneA && doneB && railsA !== railsB) return railsA > railsB ? a : b;
  // (the ramp to the ledge is as the bridge was: whole, it stays whole; till then a board of it is taken off again, so of two that are not whole the second stands)
  if (doneA && doneB && rampBuilt(ra) !== rampBuilt(rb)) return rampBuilt(ra) ? a : b;
  if (doneA && doneB && !rampBuilt(ra) && (a.ramp || b.ramp)) return b;
  if (doneA && doneB) return JSON.stringify(a) > JSON.stringify(b) ? a : b;
  return doneA ? a : b;
}

export function joinCastle(a: CastleState, b: CastleState): CastleState {
  const later = laterBurrow(a.burrow, b.burrow);
  // (the chest on the ledge only opens: open in either of the two, it is open)
  const chest = a.burrow?.chest ?? b.burrow?.chest;
  const burrow = later && chest ? { ...later, chest } : later;
  // (a riddle of the rune gate that is solved stays solved: the larger count of the two)
  const runes = (a.runes?.solved ?? 0) >= (b.runes?.solved ?? 0) ? a.runes : b.runes;
  return settled({
    version: CASTLE_VERSION,
    built: either(STAGE_IDS, a.built, b.built),
    annexes: either(ANNEX_IDS, a.annexes, b.annexes),
    unsealed: either(DOOR_IDS, a.unsealed, b.unsealed),
    chests: either(CHEST_ROOMS, a.chests, b.chests),
    finds: either(CHEST_ROOMS, a.finds, b.finds),
    dragonAt: further(a.dragonAt, b.dragonAt),
    ...(burrow ? { burrow } : {}),
    ...(runes ? { runes } : {}),
  });
}

/**
 * the join of two records as the store takes it (`registerJoin`): the record that is in the browser and the one of this tab. a record that cannot be read gives way to the one that can; a
 * record of a later version than this app knows is kept as it is and never written over, so an older tab does not undo a newer one.
 */
export function joinRecords(stored: unknown, mine: unknown): unknown {
  if (isNewerRecord(stored)) return stored;
  const there = parseCastle(stored);
  const here = parseCastle(mine);
  // a result that is the very text of one of the two records is that record, itself, whatever came of the reading: a write of something else (a lesson, in this tab or another) is then not a change of the castle
  const itself = (result: CastleState): unknown => {
    const text = JSON.stringify(result);
    return JSON.stringify(mine) === text ? mine : JSON.stringify(stored) === text ? stored : result;
  };
  if (there && here) return itself(joinCastle(there, here));
  const one = here ?? there;
  return one ? itself(one) : mine;
}

/** the record that stands after a save is put in place of the device: the save's state, except that a record of a later version on the device is kept */
export function replaceRecord(stored: unknown, theirs: CastleState): unknown {
  return isNewerRecord(stored) ? stored : theirs;
}
