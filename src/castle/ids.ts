/**
 * the names of the castle's rooms, stages of the building, annexes, doors and pictures over doors. they are fixed here
 * once, for every task of the pack (docs/story-pack-k2-cas/): a task that needs a new name asks the owner of this file.
 */

export const ROOM_IDS = ["throne", "bedroom", "vestibule", "music", "library", "kitchen", "greenhouse", "tower", "nest"] as const;
export type RoomId = (typeof ROOM_IDS)[number];

/** the twenty stages of the building, in the order they are built (11-EXTERIOR.md, section 3) */
export const STAGE_IDS = [
  "moat",
  "wall-front",
  "walls",
  "towers-front",
  "towers-back",
  "gate-towers",
  "hall-walls",
  "hall-roof",
  "vestibule",
  "tower-bedroom",
  "tower-music",
  "passages",
  "kitchen",
  "library",
  "dragon-shaft",
  "dragon-top",
  "yard",
  "gates",
  "lights",
  "dragon",
] as const;
export type StageId = (typeof STAGE_IDS)[number];

export const ANNEX_IDS = ["gardens", "greenhouse", "tower"] as const;
export type AnnexId = (typeof ANNEX_IDS)[number];

/** a door is named by the link it makes, the same on both of its sides (20-ROOMS.md, section 3) */
export const DOOR_IDS = ["entry", "portal", "gallery-west", "gallery-east", "niche-west", "niche-east", "hall-west", "hall-east", "gallery-nest"] as const;
export type DoorId = (typeof DOOR_IDS)[number];

/** the pictures over the sealed doors: what the examples that open the door are about */
export const PICTURE_IDS = ["kitchen-rabbits", "library-books", "greenhouse-dusk", "tower-stars"] as const;
export type PictureId = (typeof PICTURE_IDS)[number];

export type Link = { from: RoomId | "outside"; to: RoomId; sealed: boolean; picture?: PictureId; annex?: AnnexId };

/** where each door leads and whether it begins sealed; the stage that makes its two sides (11-EXTERIOR.md, "the room is open from inside when its part is built") is the room's own */
export const LINKS: Record<DoorId, Link> = {
  entry: { from: "outside", to: "vestibule", sealed: false },
  portal: { from: "vestibule", to: "throne", sealed: false },
  "gallery-west": { from: "vestibule", to: "bedroom", sealed: false },
  "gallery-east": { from: "vestibule", to: "music", sealed: false },
  "niche-west": { from: "vestibule", to: "kitchen", sealed: true, picture: "kitchen-rabbits" },
  "niche-east": { from: "vestibule", to: "library", sealed: true, picture: "library-books" },
  "hall-west": { from: "throne", to: "greenhouse", sealed: true, picture: "greenhouse-dusk", annex: "greenhouse" },
  "hall-east": { from: "throne", to: "tower", sealed: true, picture: "tower-stars", annex: "tower" },
  "gallery-nest": { from: "vestibule", to: "nest", sealed: false },
};

/** the stage after which each room can be entered from inside; before it the door does not exist */
export const ROOM_STAGE: Record<RoomId, StageId> = {
  throne: "hall-roof",
  vestibule: "vestibule",
  bedroom: "tower-bedroom",
  music: "tower-music",
  kitchen: "kitchen",
  library: "library",
  nest: "dragon-top",
  greenhouse: "passages",
  tower: "passages",
};

/** the rooms that have a chest, a set and finds (the vestibule and the nest have all of theirs at once) */
export const CHEST_ROOMS: readonly RoomId[] = ["throne", "bedroom", "music", "library", "kitchen", "greenhouse", "tower"];
