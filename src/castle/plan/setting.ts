import { CHEST_ROOMS, type DoorId } from "../ids";
import type { CastleState, Layers, RoomData } from "../types";
import type { RoomEffect } from "./aim";

/**
 * what a room shows for a state of the castle: which of its layers are there (what is there at once, what the chest gave, what was found) and which of its sealed doors are still sealed.
 * the page shows a room the way it was before an item and then as it is after it, so the change happens before the eyes: `before` is the setting with the item's effect left out.
 */

export type Setting = { layers: Layers; sealed: Readonly<Partial<Record<DoorId, boolean>>> };

/** the setting of a room for a state: a room with no chest has all of its set and finds at once */
export function settingOf(state: CastleState, data: RoomData): Setting {
  const chest = CHEST_ROOMS.includes(data.id);
  return {
    layers: { always: true, set: !chest || state.chests.includes(data.id), finds: !chest || state.finds.includes(data.id) },
    sealed: Object.fromEntries(data.doors.filter((door) => door.sealed).map((door) => [door.id, !state.unsealed.includes(door.id)])),
  };
}

/** the setting with the effect of an item put in (`on`) or left out */
export function withEffect(setting: Setting, effect: RoomEffect, on: boolean): Setting {
  if ("door" in effect) return { ...setting, sealed: { ...setting.sealed, [effect.door]: !on } };
  return { ...setting, layers: { ...setting.layers, [effect.layer]: on } };
}
