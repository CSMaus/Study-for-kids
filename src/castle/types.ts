import type * as THREE from "three";
import type { Tick } from "@/world/guest";
import type { AnnexId, DoorId, PictureId, RoomId, StageId } from "./ids";
import type { Builder } from "./kit/builder";
import type { Raster } from "./kit/raster";

/**
 * the types every task of the castle shares: a room as data, what the builder records of it, the solids that stop a walker, and
 * the state the child's progress is. nothing here draws; the room's drawing is made from what is recorded (kit/realize.ts).
 */

export type Vec3 = readonly [number, number, number];
export type Vec2 = readonly [number, number];
/** a wall of a room, or the side of the world a window looks to: n is -z, s is +z, w is -x, e is +x */
export type Wall = "n" | "s" | "w" | "e";
/** what is there at once (always), what the chest gives (set), what is found (finds) */
export type Layer = "always" | "set" | "finds";
export const LAYERS: readonly Layer[] = ["always", "set", "finds"];

export type ViewName = "main" | "door" | "near" | "top";
export const VIEW_NAMES: readonly ViewName[] = ["main", "door", "near", "top"];
/** a camera of the fly-round: where it stands and what it looks at */
export type View = { position: Vec3; target: Vec3 };

export type Door = {
  id: DoorId;
  to: RoomId | "outside";
  wall: Wall;
  /** the middle of the doorway on the floor */
  at: Vec3;
  /** width and height of the doorway */
  size: Vec2;
  sealed: boolean;
  picture?: PictureId;
};

export type ChestSpot = {
  id: string;
  /** the middle of the chest on the floor */
  at: Vec3;
  /** quarter turns about the vertical, 0 is the lock toward -z */
  turn: 0 | 1 | 2 | 3;
  hard: boolean;
  /** the id of the text that names the set the chest gives */
  set: string;
};

export type Seat = {
  id: string;
  /** the middle of the seat, on the floor under it */
  at: Vec3;
  /** how high the sitting surface is above the floor */
  height: number;
  /** the point the one who sits looks at */
  look: Vec3;
  layer: Layer;
};

export type FindSpot = { id: string; at: Vec3; layer: "finds" };
export type SpawnSpot = { at: Vec3; look: Vec3 };
/**
 * a thing that takes the one who touches it (with the key of action) by a link of the castle to the room at the other end of that link, where one comes out by that link's door (the
 * statuette of the dragon in the vestibule, which takes one to the top of the dragon's tower): the middle of the thing, the link, and the id of the line that says where it takes one. the
 * link has no doorway in this room: the one who comes back by it stands where the room's `spawn` under the link's id says. it is there, and what is drawn with it (the parts
 * `open.<link>`), only while the room it leads to is open
 */
export type SignSpot = { id: string; door: DoorId; at: Vec3; say: string };

/** a window: the wall it is in, where, how large, and the side of the world it looks to (40-WALK.md, section 5) */
export type WindowSpot = {
  id: string;
  wall: Wall;
  /** the middle of the window along its wall, in room coordinates */
  centre: number;
  /** the height of the sill */
  sill: number;
  size: Vec2;
  faces: Wall;
  layer: Layer;
};

export type RoomData = {
  id: RoomId;
  /** the id of the text that names the room, of the set, of the third view */
  name: string;
  set: string | null;
  third: string;
  grid: { w: number; h: number; wallHeight: number };
  /** the place has all its light of its own, and the lamps of the stage (kit/roomStage.ts: the even one, the sun, the moon) do not burn in it: a hall under the ground */
  ownLight?: true;
  /** the mask of the floor, as the prototype's inA: whether the grid cell has floor */
  floor: (gx: number, gy: number) => boolean;
  doors: readonly Door[];
  chests: readonly ChestSpot[];
  seats: readonly Seat[];
  finds: readonly FindSpot[];
  /** the signs that take one through a door when they are touched; a room that has none leaves this out */
  signs?: readonly SignSpot[];
  spawn: Readonly<Record<string, SpawnSpot>>;
  views: Readonly<Record<ViewName, View>>;
  windows: readonly WindowSpot[];
  /** the coordinate of the camera past which a wall of the fly-round hides, when it is not just inside the edge of the grid (the prototype's zs): s and e show while the camera is below it, n and w while it is above */
  cuts?: Partial<Record<Wall, number>>;
};

/* ---------- what the builder records ---------- */

/** colour and height of a texel of a painted texture: red, green, blue, relief 0..1, and an opacity 0..1 when the texture has holes */
export type Texel = readonly [number, number, number, number, number?];

/** a texture painted by code: colour and relief together, the normal map made from the relief; it has a name, and a name is painted once */
export type TextureSpec = {
  id: string;
  width: number;
  height: number;
  texel: (x: number, y: number) => Texel;
  /** how steep the relief is, and how much noise is on the colour */
  strength?: number;
  noise?: number;
  /** no relief: the colour only, no normal map */
  flat?: boolean;
  /** the edges are not repeated (a banner) */
  clamp?: boolean;
};

/** a material, as a name and what it is made of; the same name is the same material */
export type MaterialSpec = {
  id: string;
  /** a glow material shines by itself and shines more in the evening; a basic one is lit by nothing */
  kind: "phong" | "glow" | "basic";
  texture?: TextureSpec;
  color?: number;
  shininess?: number;
  specular?: number;
  /** the colour a material shines with and how strongly by day */
  shine?: number;
  strength?: number;
  alphaTest?: number;
  double?: boolean;
  transparent?: boolean;
  opacity?: number;
};

/**
 * a solid for the walker: a box (low corner and high corner) or a round post. a box with `step` is a step or a dais: it does not stop the walker, who climbs
 * it when it is no more than STEP_MOST higher than the floor beside it, and its top is the height of the floor over its foot (kit/reach.ts, `floorHeight`).
 * it is a solid for the checks of faces and of entering, as any other. a step with `deck` is a floor laid over a floor (the gallery over the portal): the ground under it stays a
 * floor of its own that is walked on, and the walker on the deck is on the deck. it is a second level in a cell: `Cells.deck` (kit/reach.ts), and it raises no ground.
 */
export type Body = { shape: "box"; min: Vec3; max: Vec3; step?: true; deck?: true } | { shape: "round"; at: Vec3; radius: number; height: number };

/** the place of a thing in the room: its layer, the wall it hides with, the height of the camera above which it hides, and the name of the thing it belongs to */
export type Slot = { layer: Layer; wall?: Wall; above?: number; part: string };
export type Solid = { body: Body; layer: Layer; part: string; wall?: Wall };

/**
 * a flat thing that is no body: a rug, a picture, a patch of light, fog, glass. a rect lies in the plane `axis = at`; `facing` says which of its two sides are seen.
 * `adds` says it is laid on what is behind it by addition and writes no depth (a patch of light): two such planes in one place do not shimmer one against the other
 */
export type FlatShape =
  | { shape: "rect"; axis: "x" | "y" | "z"; facing: readonly (1 | -1)[]; at: number; a: readonly [number, number]; b: readonly [number, number]; adds?: true }
  | { shape: "disc"; at: Vec3; radius: number; inner: number; facing: readonly (1 | -1)[]; adds?: true };
export type Flat = FlatShape & { layer: Layer; part: string };

/** `body: false` is no solid (a trim, a flat thing); `step` is a solid that is climbed (a step of a dais, a low stair) */
export type PlaceOptions = { body?: boolean; step?: boolean; deck?: boolean };

export type BoxItem = Slot & { kind: "box"; mat: MaterialSpec; at: Vec3; size: Vec3; repeat?: Vec2; body: boolean; step?: true; deck?: true };
export type BarItem = Slot & { kind: "bar"; mat: MaterialSpec; from: Vec3; to: Vec3; thick: number };
export type HaloItem = Slot & { kind: "halo"; at: Vec3 };
export type CarpetItem = Slot & { kind: "carpet"; texture: TextureSpec; size: Vec2; at: Vec3; offset: number };
export type PictureItem = Slot & {
  kind: "picture";
  /** the name of the picture: the same name is drawn once */
  id: string;
  /** its size in pixels, the size on the wall, and the function that paints it on a raster of that size (no canvas: a test paints it too) */
  canvas: Vec2;
  size: Vec2;
  paint: (g: Raster) => void;
  /** the middle of the picture and the turn of its face about the vertical, in radians */
  at: Vec3;
  turn: number;
  /** the picture shines by itself with its own colours, by this much (the prototype's big pictures: 0.18); the same by day and by night. none when it is not given */
  glow?: number;
};
export type FogItem = Slot & { kind: "fog"; at: Vec3; size: Vec2; turn: number; tint: number };
export type WindowItem = Slot & {
  kind: "window";
  /** the axis of the wall the window is in, the position of the wall, which way the room is from it, the middle along the wall, the sill, the size */
  axis: "x" | "z";
  pos: number;
  dir: 1 | -1;
  centre: number;
  sill: number;
  size: Vec2;
  /** where the view outside begins, as the prototype's u0 */
  shift: number;
  /** the id of the window in the room's data */
  spot: string;
};
export type ClothItem = Slot & { kind: "cloth"; mat: MaterialSpec; size: Vec2; at: Vec3; turn: number };
export type ChestItem = Slot & { kind: "chest"; at: Vec3; turn: 0 | 1 | 2 | 3; hard: boolean };
export type LightItem = Slot & { kind: "light"; at: Vec3; color: number; reach: number; weight: number };
/**
 * a thing of its own that moves or holds what it must give back: the object, the call made each frame, and the call made when the room goes. `frame` is given
 * the tick of the world's one clock (time, dt, `still` when the clock stands or the motion is to be less, `night` from 0 by day to 1 by night) and the camera the room
 * is seen with (the sky behind glass moves with it, the eyes of a dragon follow it), and answers whether something moved; while `still` it moves nothing and answers
 * false. `release` frees what the thing made (geometries, materials, textures).
 */
export type Live = { object: THREE.Object3D; frame?: (tick: Tick, camera?: THREE.Camera) => boolean; release?: () => void };

/** a thing the kit has no word for: it is made when the room is drawn, and it names its solids or says it has none */
export type CustomItem = Slot & {
  kind: "custom";
  make: (three: typeof THREE) => THREE.Object3D | Live;
  /** what may be made ahead of `make`, a part at each step (a room made ahead of time is made a little in each free moment, kit/prepare.ts): `make` then finds it made */
  warm?: () => Iterator<void, void, void>;
  /** the object turns about the vertical with time, as the prototype's SPINS: radians a second */
  spin?: number;
  bodies: readonly Body[] | "none";
  flats: readonly FlatShape[];
};
export type Item = BoxItem | BarItem | HaloItem | CarpetItem | PictureItem | FogItem | WindowItem | ClothItem | ChestItem | LightItem | CustomItem;

/** a room the registry lists: its data, and the function that places its things with a builder */
export type RoomModule = { data: RoomData; build: (b: Builder) => void };

/* ---------- the progress of the castle ---------- */

export type CastleState = {
  version: 1;
  /** the stages that are built */
  built: StageId[];
  annexes: AnnexId[];
  /** the doors the seal is off */
  unsealed: DoorId[];
  /** the rooms where the chest is open */
  chests: RoomId[];
  /** the rooms where the finds are found */
  finds: RoomId[];
  dragonAt: "away" | "nest" | "meadow";
  /**
   * the burrow under the old stump: the riddle of the bridge in its hall, as the riddle itself writes it (burrow/hall/bridge.ts, `keep`), with a number of version of its own. it is left
   * out while the riddle is as one finds it, so a state with no burrow is written as it always was
   */
  /** (`ramp`: the boards laid into the ramp to the ledge of the hall, from its foot up, a part of its own with its own number of version; left out while there are none, so a burrow kept before there was a ramp is read as one with none) */
  /** (`chest`: the chest on that ledge is open; left out while it is shut, so an older burrow is read as one with a shut chest) */
  burrow?: { version: 1; bridge: string; ramp?: { version: 1; laid: readonly number[] }; chest?: { version: 1; open: true } };
  /** how many riddles of the rune gate in the cave behind the mine are solved, with a number of version of its own; left out while there are none, so an older record is read as one with none */
  runes?: { version: 1; solved: number };
};

/** which layers of a room are shown */
export type Layers = Readonly<Record<Layer, boolean>>;
