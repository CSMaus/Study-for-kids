import type { RoomData } from "../../types";

/**
 * the vestibule as numbers: the grid, the shape of the floor, the doors, where the one who comes in stands, the cameras of the fly-round, the windows.
 * the grid is 30 by 24 with walls 13 high; the middle of the room is (0, 0) and a cell (gx, gy) is at (gx - 14.5, gy - 11.5), as the prototype's X and Z give it.
 * the hall has its two south corners cut off, a niche on each side, and a bay with the entrance at the south; a gallery runs along the north wall at 6.5.
 * the vestibule has no chest, no set and no finds: all of it is there at once. it has no seats either.
 */

const WIDTH = 30;
const DEPTH = 24;
const WALL = 13;

/** the hall: its west, east, north and south cells, and how many cells are cut off each south corner */
const HALL = { west: 5, east: 24, north: 1, south: 19 } as const;
const CORNER = 3;
/** the niches: the rows they cover, and the west and east cells of each */
const NICHE = { north: 11, south: 16, west: [1, 4], east: [25, 28] } as const;
/** the bay of the entrance */
const BAY = { west: 11, east: 18, north: 20, south: 22 } as const;

/** the height of the floor of the gallery */
export const GALLERY = 6.5;
/** where the doors stand: the portal and the entrance at the middle of their walls, the gallery doors in the west and east walls, the niche doors */
const PORTAL_Z = -11.5;
const ENTRY_Z = 11.5;
const GALLERY_X = 10.5;
const GALLERY_Z = -9.5;
const NICHE_X = 14.5;
const NICHE_Z = 2;
/**
 * the one way to the top of the dragon's tower (the owner's word of 22.12.2026: no door on the gallery, no picture, only this): a pedestal in the middle of the compass star on the floor
 * (build-fittings.ts, the row of the chandelier and the star), with a still statuette of the red dragon on it, made from the dragon's own model. the key of action at it takes the one who
 * stands by it to the nest, and the one who comes back by the door of the little tower stands beside it, on the side of the entrance, facing it. the middle of the pedestal on the floor, its
 * side and height (it is higher than the hero jumps onto, so no one stands on it), the length of the statuette from the tip of its nose to the tip of its tail, and where its touch is
 */
export const PEDESTAL = { x: 0, z: 14.2 - 11.5, side: 1.3, height: 1.25 } as const;
export const STATUETTE = { length: 1.5, touch: PEDESTAL.height + 0.3 } as const;
/** where the one who comes back from the nest stands: this far from the middle of the pedestal toward the entrance */
const BESIDE = 2.2;

export const data: RoomData = {
  id: "vestibule",
  name: "room.vestibule",
  set: null,
  third: "view.vestibule",
  grid: { w: WIDTH, h: DEPTH, wallHeight: WALL },
  floor: (gx, gy) => {
    if (gx >= HALL.west && gx <= HALL.east && gy >= HALL.north && gy <= HALL.south) {
      return !((gx - HALL.west) + (HALL.south - gy) < CORNER || (HALL.east - gx) + (HALL.south - gy) < CORNER);
    }
    if (gy >= NICHE.north && gy <= NICHE.south && ((gx >= NICHE.west[0] && gx <= NICHE.west[1]) || (gx >= NICHE.east[0] && gx <= NICHE.east[1]))) return true;
    return gx >= BAY.west && gx <= BAY.east && gy >= BAY.north && gy <= BAY.south;
  },
  doors: [
    // the entrance is first: the one who comes from the yard is the one the walk starts from
    { id: "entry", to: "outside", wall: "s", at: [0, 0, ENTRY_Z], size: [2, 7], sealed: false },
    // the portal under the gallery, in the north wall
    { id: "portal", to: "throne", wall: "n", at: [0, 0, PORTAL_Z], size: [2, 6], sealed: false },
    // the doors of the gallery: the bedroom in the west wall, the music room in the east wall
    { id: "gallery-west", to: "bedroom", wall: "w", at: [-GALLERY_X, GALLERY, GALLERY_Z], size: [2.3, 4], sealed: false },
    { id: "gallery-east", to: "music", wall: "e", at: [GALLERY_X, GALLERY, GALLERY_Z], size: [2.3, 4], sealed: false },
    // the niches have a sealed door each, with a picture over it: the kitchen in the west, the library in the east
    { id: "niche-west", to: "kitchen", wall: "w", at: [-NICHE_X, 0, NICHE_Z], size: [2, 4], sealed: true, picture: "kitchen-rabbits" },
    { id: "niche-east", to: "library", wall: "e", at: [NICHE_X, 0, NICHE_Z], size: [2, 4], sealed: true, picture: "library-books" },
  ],
  chests: [],
  seats: [],
  finds: [],
  // the statuette of the dragon: the key of action at it takes one to the nest by the link of the nest, which has no doorway in this room
  signs: [{ id: "dragon", door: "gallery-nest", at: [PEDESTAL.x, STATUETTE.touch, PEDESTAL.z], say: "walk.to.dragon" }],
  // the one who comes in stands just inside the door, facing the room; on the gallery the one who comes in stands on its floor; the one who comes back from the nest stands by the statuette
  spawn: {
    entry: { at: [0, 0, 9.2], look: [0, 3, -6] },
    portal: { at: [0, 0, -9], look: [0, 3, 4] },
    "gallery-west": { at: [-8.9, GALLERY, GALLERY_Z], look: [4, 8, -4] },
    "gallery-east": { at: [8.9, GALLERY, GALLERY_Z], look: [-4, 8, -4] },
    "niche-west": { at: [-12.2, 0, NICHE_Z], look: [0, 3, NICHE_Z] },
    "niche-east": { at: [12.2, 0, NICHE_Z], look: [0, 3, NICHE_Z] },
    "gallery-nest": { at: [PEDESTAL.x, 0, PEDESTAL.z + BESIDE], look: [PEDESTAL.x, STATUETTE.touch, PEDESTAL.z] },
  },
  views: {
    main: { position: [0, 32, 34], target: [0, 3, 0] },
    door: { position: [0, 3.4, 9.6], target: [0, 5.6, -8] },
    near: { position: [0, 9, -9.6], target: [0, 1.5, 4] },
    top: { position: [0, 62, 0.1], target: [0, 0, 0] },
  },
  // six windows, as the prototype places them, all in south walls: one each side of the entrance, two in the south wall of the hall, one in the south wall of each niche
  windows: [
    { id: "entry-west", wall: "s", centre: -2.4, sill: 1, size: [1.5, 9.5], faces: "s", layer: "always" },
    { id: "entry-east", wall: "s", centre: 2.4, sill: 1, size: [1.5, 9.5], faces: "s", layer: "always" },
    { id: "hall-west", wall: "s", centre: -5.5, sill: 1, size: [2, 9.5], faces: "s", layer: "always" },
    { id: "hall-east", wall: "s", centre: 5.5, sill: 1, size: [2, 9.5], faces: "s", layer: "always" },
    { id: "niche-south-west", wall: "s", centre: -12, sill: 1, size: [2, 9.5], faces: "s", layer: "always" },
    { id: "niche-south-east", wall: "s", centre: 12, sill: 1, size: [2, 9.5], faces: "s", layer: "always" },
  ],
};
