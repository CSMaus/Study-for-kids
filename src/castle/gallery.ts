import { ROOM_IDS, type RoomId } from "./ids";
import { VIEW_NAMES, type ViewName } from "./types";

/**
 * what the castle's gallery page asks of its address, for the sheets that are looked at: the room, the view of the fly-round, the evening, which layers,
 * whether the picture is still, whether the camera goes round. the gallery is a tool of development, so its names are plain ids and not texts of the app.
 * every part is kept when it is one of the known ones and dropped when it is not, so any address gives a picture.
 */

export const GALLERY = {
  title: "castle",
  rooms: "rooms",
  views: "views",
  light: "light",
  layers: "layers",
  day: "day",
  evening: "evening",
  set: "set",
  finds: "finds",
  still: "still",
  spin: "spin",
} as const;

export type GallerySearch = { room: RoomId; view: ViewName; evening: boolean; set: boolean; finds: boolean; still: boolean; spin: boolean };

const flag = (value: unknown, fallback: boolean): boolean => {
  if (value === true || value === "true" || value === "1" || value === 1) return true;
  if (value === false || value === "false" || value === "0" || value === 0) return false;
  return fallback;
};

export function gallerySearch(search: Record<string, unknown>, first: RoomId = ROOM_IDS[0]): GallerySearch {
  return {
    room: ROOM_IDS.find((id) => id === search.room) ?? first,
    view: VIEW_NAMES.find((name) => name === search.view) ?? VIEW_NAMES[0],
    evening: flag(search.evening, false),
    set: flag(search.set, true),
    finds: flag(search.finds, true),
    still: flag(search.still, false),
    spin: flag(search.spin, false),
  };
}
