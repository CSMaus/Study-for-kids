import { fresh, keep, kept, rampOf, unramped, type Bridge } from "../burrow/hall/bridge";
import { ANNEX_IDS, CHEST_ROOMS, DOOR_IDS, LINKS, ROOM_STAGE, STAGE_IDS, type RoomId } from "../ids";
import type { CastleState } from "../types";

/**
 * the state of the castle as a record that is kept: what it is called in the store, its number of version, the empty one, and the reading of a record that is not known to be right.
 * the state is made of sets (a list of the ids that are built, open, found), always written in the one order of their lists of all, so that two records of the same set are the same text.
 * it holds nothing of the child: no time of an opening, no count of tries (50-UNLOCK.md, section 5).
 */

/** the name under which the record is kept in the progress of the store, beside `lessons` and `tally` */
export const CASTLE_NAME = "castle";
export const CASTLE_VERSION = 1;

/** where the dragon can be; it is `away` until its stage is built, and goes only forward from the nest to the meadow */
export const DRAGON_PLACES = ["away", "nest", "meadow"] as const;

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

export function emptyCastle(): CastleState {
  return { version: CASTLE_VERSION, built: [], annexes: [], unsealed: [], chests: [], finds: [], dragonAt: "away" };
}

/** nothing is built, open or found, and no board of the burrow's bridge was moved */
export const isEmptyCastle = (state: CastleState): boolean =>
  state.built.length === 0 && state.annexes.length === 0 && state.unsealed.length === 0 && state.chests.length === 0 && state.finds.length === 0 && state.dragonAt === "away" && !state.burrow && !state.runes;

/** the number of version of the field of the rune gate, its own */
export const RUNES_VERSION = 1;
/** the field of the rune gate that a record holds, or none: when it is not there, cannot be read, or says that nothing is solved */
export function runesOf(raw: unknown): CastleState["runes"] {
  if (!isRecord(raw) || raw.version !== RUNES_VERSION || typeof raw.solved !== "number" || !Number.isSafeInteger(raw.solved) || raw.solved < 1) return undefined;
  return { version: RUNES_VERSION, solved: raw.solved };
}

/** the number of version of the field of the burrow, which is its own: the record of the castle stays of its version, and a record with no such field is read as it always was */
export const BURROW_VERSION = 1;

/**
 * the field of the burrow that a record holds, or none: when it is not there, is not a record, is of another number of version, holds no riddle of these boards, or holds the riddle as one
 * finds it (which is not written). the riddle is read and written again by its own reading (`kept`), so a board that was on the shoulder lies on the ground and the same riddle is the
 * same text. it never throws.
 */
export function burrowOf(raw: unknown): CastleState["burrow"] {
  if (!isRecord(raw) || raw.version !== BURROW_VERSION || typeof raw.bridge !== "string") return undefined;
  // (the ramp is a part of its own: one of another number of version, or none, is no ramp, and the bridge is read as it always was)
  const up = isRecord(raw.ramp) && raw.ramp.version === RAMP_VERSION ? raw.ramp.laid : [];
  const whole = kept(raw.bridge, up);
  const [bridge, laid] = [keep(unramped(whole)), rampOf(whole)];
  // (so is the chest on the ledge: once open it stays open, whatever the boards do)
  const chest = isRecord(raw.chest) && raw.chest.version === BURROW_CHEST_VERSION && raw.chest.open === true ? { chest: { version: BURROW_CHEST_VERSION, open: true } as const } : {};
  if (laid.length > 0) return { version: BURROW_VERSION, bridge, ramp: { version: RAMP_VERSION, laid: [...laid] }, ...chest };
  return bridge === keep(fresh()) && !("chest" in chest) ? undefined : { version: BURROW_VERSION, bridge, ...chest };
}
/** the number of version of the part of the chest on the ledge */
export const BURROW_CHEST_VERSION = 1;
/** the number of version of the ramp's part of the field of the burrow */
export const RAMP_VERSION = 1;
/** the riddle a field of the burrow holds, with its ramp: the fresh one when there is none */
export const riddleOf = (burrow: CastleState["burrow"]): Bridge => kept(burrow?.bridge ?? null, burrow?.ramp?.laid ?? []);

/**
 * the state as a child can have made it, which is the only kind of state that is kept: a record that is read, or two that are joined, can say what the game never does, and this puts it right
 * on both sides. a chest or the finds are of a room whose stage is built; a seal is off only on a door that has a seal and whose two sides are staged; the dragon is away until its stage is built
 * and at the nest, not away, once it is. every condition grows with what is built, so the join of two such states is such a state, and settling one twice changes nothing. a state that is
 * so already is given back as it is.
 */
export function settled(state: CastleState): CastleState {
  const staged = (room: RoomId): boolean => state.built.includes(ROOM_STAGE[room]);
  const unsealed = state.unsealed.filter((id) => LINKS[id].sealed && staged(LINKS[id].to) && (LINKS[id].from === "outside" || staged(LINKS[id].from as RoomId)));
  const chests = state.chests.filter(staged);
  const finds = state.finds.filter(staged);
  const dragonAt = state.built.includes("dragon") ? (state.dragonAt === "away" ? "nest" : state.dragonAt) : "away";
  const same = unsealed.length === state.unsealed.length && chests.length === state.chests.length && finds.length === state.finds.length && dragonAt === state.dragonAt;
  return same ? state : { ...state, unsealed, chests, finds, dragonAt };
}

/** whether a record is of a version that a later app wrote: this app does not read it, and does not write over it */
export const isNewerRecord = (raw: unknown): boolean => isRecord(raw) && typeof raw.version === "number" && raw.version > CASTLE_VERSION;

/** the members of a list that stand in the list of all, in its order, once each; null when the record has no list there */
const membersOf = <T extends string>(all: readonly T[], raw: unknown): T[] | null => (Array.isArray(raw) ? all.filter((id) => raw.includes(id)) : null);

/**
 * the state a record holds, or null when there is none to read: not a record, of another number of version, or with a list that is not a list. an id that this app does not know is dropped
 * from its list and the rest is read; the dragon that the record puts anywhere but in its three places, or anywhere before its stage is built, is away. a record with no field of the
 * burrow, or with one that cannot be read, is read whole with the riddle of the bridge as one finds it. it never throws.
 */
export function parseCastle(raw: unknown): CastleState | null {
  if (!isRecord(raw) || raw.version !== CASTLE_VERSION) return null;
  const built = membersOf(STAGE_IDS, raw.built);
  const annexes = membersOf(ANNEX_IDS, raw.annexes);
  const unsealed = membersOf(DOOR_IDS, raw.unsealed);
  const chests = membersOf(CHEST_ROOMS, raw.chests);
  const finds = membersOf(CHEST_ROOMS, raw.finds);
  if (!built || !annexes || !unsealed || !chests || !finds) return null;
  const dragonAt = DRAGON_PLACES.find((place) => place === raw.dragonAt) ?? "away";
  const burrow = burrowOf(raw.burrow);
  const runes = runesOf(raw.runes);
  return settled({ version: CASTLE_VERSION, built, annexes, unsealed, chests, finds, dragonAt, ...(burrow ? { burrow } : {}), ...(runes ? { runes } : {}) });
}

/** the state of a record, or the empty one when there is none to read */
export const castleOf = (raw: unknown): CastleState => parseCastle(raw) ?? emptyCastle();
