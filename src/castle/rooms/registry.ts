import { ROOM_IDS, type RoomId } from "../ids";
import type { RoomData, RoomModule } from "../types";

/**
 * the list of the rooms, made from the folders: a room is a folder `rooms/<id>/` with `data.ts` (its numbers, read at once for the map and the doors)
 * and `index.ts` (its drawing, loaded when it is entered). nothing here names a room, so a room is added by adding its folder.
 */

const datas = import.meta.glob<{ data: RoomData }>("./*/data.ts", { eager: true });
const modules = import.meta.glob<{ room: RoomModule }>("./*/index.ts");

const idOf = (path: string): string => path.split("/")[1];

/** the data of each room that has a folder */
export const ROOM_DATA: Readonly<Partial<Record<RoomId, RoomData>>> = Object.fromEntries(Object.entries(datas).map(([path, m]) => [idOf(path), m.data]));

/** the ids of the rooms that have a folder, in the order of the castle's list */
export function builtRooms(): RoomId[] {
  return ROOM_IDS.filter((id) => ROOM_DATA[id] !== undefined);
}

/** a room's drawing, loaded now (the room's code comes in a file of its own when it is first asked for) */
export async function loadRoom(id: RoomId): Promise<RoomModule> {
  const load = modules[`./${id}/index.ts`];
  if (!load) throw new Error(`the castle has no room ${id}`);
  return (await load()).room;
}
