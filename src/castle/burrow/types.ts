import type { Builder } from "../kit/builder";
import type { RoomData, RoomModule, Vec3 } from "../types";
import type { BurrowId } from "./ids";

/**
 * a place of the burrow, as a room is data and a drawing (types.ts, `RoomData`, `RoomModule`): the same grid, floor, places of coming in and views, placed with the same builder and
 * drawn by the same kit. its name is of the burrow's own list, so it is no room of the castle for the plan, the atlas or the state. it has no doors of the castle (`doors` is empty):
 * its way up is named by the walk (walk/burrow.ts)
 */
export type BurrowData = Omit<RoomData, "id"> & {
  id: BurrowId;
  /** the height of the ground at a point of the place: its floor is not flat, and where the ground is under 0 (the bed of a river, a shoal) the walk takes it from here */
  ground: (x: number, z: number) => number;
  /** the water one goes into: the height of its top and of its bed; null when the place has none */
  water: { top: number; bed: number } | null;
  /** the way up to the world: the thing the key of action is pressed at (its middle on the floor), and the ground one stands on to press it */
  up: { at: Vec3; zone: { x0: number; x1: number; z0: number; z1: number } };
};
export type BurrowModule = { data: BurrowData; build: (b: Builder) => void };

/**
 * a place of the burrow as the kit takes a room, to be drawn and to give its solids (kit/builder.ts, kit/realize.ts, kit/roomStage.ts). the kit reads the name of a room in two things
 * only, neither of which a place of the burrow has: the view out of a window (it has no windows) and the rooms next door by the castle's doors (it has none, so nothing is made ahead).
 * the kit's own types name a room of the castle; this is the one place where a place of the burrow is passed as one
 */
export const asRoom = (module: BurrowModule): RoomModule => module as unknown as RoomModule;
