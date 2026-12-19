import { c } from "../palette";
import type { RoomId } from "../ids";

/**
 * the colours of the small map: the fill of an open room is the leading tone of the room itself (the pink of the bedroom, the bilberry of the music room, the red of the library, the
 * terracotta of the kitchen, the green of the greenhouse, the deep blue of the star tower, the red carpet of the throne room, the stone of the vestibule, the straw of the nest). the marks
 * are those of the diamond over a chest in the rooms: gold, and red for a hard chest.
 */

export const MAP_FILL: Readonly<Record<RoomId, number>> = {
  throne: c(224, 112, 122),
  bedroom: c(255, 156, 194),
  vestibule: c(184, 186, 198),
  music: c(150, 156, 228),
  library: c(214, 110, 116),
  kitchen: c(232, 160, 116),
  greenhouse: c(126, 198, 98),
  tower: c(122, 150, 226),
  nest: c(226, 190, 112),
};

/** the colour of the line of a door, of the outline of a room, and of the ink of the name on a fill */
export const MAP_LINE = 0x4a4258;
export const MAP_INK = 0x2a2233;
export const MAP_STAR = 0xffd24a;
