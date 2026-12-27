import { fresh, type Bridge } from "../burrow/hall/bridge";
import { plankBodies } from "../burrow/hall/bridgeStage";
import { BURROW_FIRST, BURROW_WAY } from "../burrow/ids";
import { asRoom, type BurrowModule } from "../burrow/types";
import { recordRoom, solidsShown } from "../kit/builder";
import { onFloorOf } from "../kit/check";
import { cellsOf } from "../kit/reach";
import { LAYERS, type Solid, type Vec3 } from "../types";
import { centreX, centreZ } from "./grid";
import { closeLow, heightsOf, outOfDoorways, spawnOn, type DoorSpot, type Place } from "./place";
import { CAMERA_LOW, CAMERA_UNDER_TOP, EYE, PITCH_MOST, RADIUS, SWIM_SINK } from "./tuning";

/**
 * the walking place of a place of the burrow (.local/labyrinth/v2/pieces/02-descent.md): its grid from what its drawing placed, as a room's is (place.ts, `roomPlace`), with three things a
 * room of the castle has not. its floor is not flat: what is over 0 is the steps of the kit (a bank, a platform, a stair), and where the ground is under 0 the floor is taken from the
 * place's own ground (the bed of its river, a shoal, the steps out of the water). its water is gone into and swum in, as the river of the world is. and the edge of a floor is no wall
 * (`drop`): the one who walks off a stair or a platform falls to the floor under it, unharmed. it knows nothing of the castle: no state, no seals, no layers but all of them.
 */

/** the line of the key of action at the way up */
export const UP_LINE = "walk.burrow.up";

/** how far down (or up) the eye of one who stands at a point looks to see another, held to the most the look may be */
const pitchTo = (at: Vec3, look: Vec3): number => Math.max(-PITCH_MOST, Math.min(PITCH_MOST, Math.atan2(look[1] - (at[1] + EYE), Math.hypot(look[0] - at[0], look[2] - at[2]))));

/**
 * (`bridge`: the riddle of the hall's bridge as it stands. its boards are taken and carried, so they are no bodies of the drawing: they are made here from where the riddle has them, and
 * the place is made again after every move, hall/bridgeStage.ts. without it the hall has its boards as one finds them)
 */
export function burrowPlace(module: BurrowModule, radius: number = RADIUS, bridge: Bridge | null = module.data.id === BURROW_FIRST ? fresh() : null): Place {
  const data = module.data;
  const room = asRoom(module);
  const solids: Solid[] = solidsShown(recordRoom(room).items, LAYERS);
  if (bridge && solids.length > 0) solids.push(...plankBodies(bridge).map((body): Solid => ({ body, layer: solids[0].layer, part: "boards" })));
  const onFloor = onFloorOf(room.data);
  const cells = cellsOf([data.grid.w / 2, data.grid.h / 2], solids, radius, onFloor);
  closeLow(cells, solids, radius);
  // the ground under 0: the floor of the one in the water is the bed where it is shallower than the hero swims in, else the depth it swims at (as in the world, world.ts)
  const wet = new Uint8Array(cells.w * cells.h);
  const water = data.water;
  const swim = water ? Math.max(water.bed, water.top - SWIM_SINK) : 0;
  for (let n = 0; n < wet.length; n++) {
    const ground = data.ground(centreX(cells, n), centreZ(cells, n));
    if (ground >= 0) continue;
    cells.floor[n] = water ? Math.max(ground, swim) : ground;
    if (water && cells.floor[n] < water.top) wet[n] = 1;
  }
  // a floor laid over the water (the wood of a bridge) is a roof for the one under it: a jump out of the water is stopped by its under side, and does not go through what is drawn
  const heights = heightsOf(cells, solids, radius, onFloor);
  for (const s of solids) {
    const b = s.body;
    if (b.shape !== "box" || !b.deck) continue;
    for (let n = 0; n < wet.length; n++) {
      const [x, z] = [centreX(cells, n), centreZ(cells, n)];
      if (x >= b.min[0] && x <= b.max[0] && z >= b.min[2] && z <= b.max[2]) heights.roof[n] = Math.min(heights.roof[n], b.min[1]);
    }
  }
  const up = data.up;
  const doors: DoorSpot[] = [{ id: BURROW_WAY, to: "world", at: up.at, zone: up.zone, floor: up.at[1], state: "open", key: true, say: UP_LINE }];
  return {
    id: data.id,
    cells,
    radius,
    // the camera stays over the water (and over the far floor at 0 where the place has no water)
    shell: { inside: onFloor, top: data.grid.wallHeight - CAMERA_UNDER_TOP, ...(water ? { low: water.top + CAMERA_LOW } : {}) },
    heights,
    // one who comes in looks at the point the place names, down as well as round: the first view is made by where one stands and looks (the camera is the child's)
    spawns: Object.fromEntries(Object.entries(data.spawn).map(([by, s]) => [by, { ...outOfDoorways(cells, doors, spawnOn(cells, s.at, s.look)), pitch: pitchTo(s.at, s.look) }])),
    doors,
    seats: [],
    chests: [],
    finds: [],
    solids,
    ...(water ? { water: { cells: wet, top: water.top } } : {}),
    drop: true,
  };
}
