import type { RoomId } from "@/castle/ids";
import { ROOM_DATA } from "@/castle/rooms/registry";
import type { MapRoom } from "@/castle/state/map";
import { mapLine as say, roomName } from "@/castle/state/notice";

/**
 * what the plan of the rooms and the strip of the rooms of the view both say of a room, in one place: whether its chest is a hard one, and the room in words for a reader of the screen.
 */

/** whether the chest of a room is a hard one, by the data of the room */
export const isHard = (room: RoomId): boolean => ROOM_DATA[room]?.chests.some((chest) => chest.hard) ?? false;

/** what a room is in words: its name, whether the child is in it, shut or open, the chest and the finds */
export function spokenOf(room: MapRoom): string {
  const chest = room.chest === "shut" ? say("map.chest") : room.chest === "hard" ? say("map.chestHard") : room.chest === "done" ? say("map.chestOpen") : "";
  return [roomName(room.room), room.here ? say("map.here") : "", room.status === "locked" ? say("map.locked") : say("map.open"), chest, room.found ? say("map.finds") : ""].filter(Boolean).join(". ");
}
