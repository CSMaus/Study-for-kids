import { lineText } from "@/explain/texts";
import type { RoomId } from "../ids";
import { ROOM_DATA } from "../rooms/registry";
import type { CastleState } from "../types";

/**
 * the words for what is new in a state of the castle, from the approved file of the map (`castle/map`): the set a chest gave, the finds that appeared, a door that was sealed and is open. one line,
 * the first of these that is new, and none when nothing was added (a taking back is not told).
 */

export const mapLine = (id: string, values?: Record<string, string | number>): string => lineText("castle/map", id, values);

/** the name of a room, from its own approved file */
export const roomName = (room: RoomId): string => lineText(`castle/${room}`, `room.${room}`);

export function noticeOf(before: CastleState, after: CastleState): string {
  const room = after.chests.find((id) => !before.chests.includes(id));
  if (room) return mapLine("unlock.chest", { name: lineText(`castle/${room}`, ROOM_DATA[room]?.set ?? "") });
  if (after.finds.some((id) => !before.finds.includes(id))) return mapLine("unlock.finds");
  if (after.unsealed.some((id) => !before.unsealed.includes(id))) return mapLine("unlock.door");
  return "";
}
