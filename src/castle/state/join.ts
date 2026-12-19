import { ANNEX_IDS, CHEST_ROOMS, DOOR_IDS, STAGE_IDS } from "../ids";
import type { CastleState } from "../types";
import { CASTLE_VERSION, DRAGON_PLACES, isNewerRecord, parseCastle, settled } from "./shape";

/**
 * how two states of the castle become one: the two tabs of a device, a save put with the device, a save put in place of it. what is built, open or found only grows, so a join keeps every
 * member of either; it is the union of the sets, which does not depend on the order of the two or on how many times it is done. the dragon is where the further of the two has it (it goes
 * from away to the nest and from the nest to the meadow and not back), and is away if the dragon is not built.
 */

const either = <T extends string>(all: readonly T[], a: readonly T[], b: readonly T[]): T[] => all.filter((id) => a.includes(id) || b.includes(id));

const further = (a: CastleState["dragonAt"], b: CastleState["dragonAt"]): CastleState["dragonAt"] => (DRAGON_PLACES.indexOf(a) >= DRAGON_PLACES.indexOf(b) ? a : b);

export function joinCastle(a: CastleState, b: CastleState): CastleState {
  return settled({
    version: CASTLE_VERSION,
    built: either(STAGE_IDS, a.built, b.built),
    annexes: either(ANNEX_IDS, a.annexes, b.annexes),
    unsealed: either(DOOR_IDS, a.unsealed, b.unsealed),
    chests: either(CHEST_ROOMS, a.chests, b.chests),
    finds: either(CHEST_ROOMS, a.finds, b.finds),
    dragonAt: further(a.dragonAt, b.dragonAt),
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
