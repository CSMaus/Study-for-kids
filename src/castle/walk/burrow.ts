import { fresh, railsOf, type Bridge } from "../burrow/hall/bridge";
import { plankBodies } from "../burrow/hall/bridgeStage";
import { railBodies } from "../burrow/hall/railing";
import { chestBodies, rampPoleBodies } from "../burrow/hall/things";
import { BURROW_FIRST, CAVE, WAY_OF } from "../burrow/ids";
import { asRoom, type BurrowModule } from "../burrow/types";
import { recordRoom, solidsShown } from "../kit/builder";
import { onFloorOf } from "../kit/check";
import { CELL, HIGH, LOW, cellsOf } from "../kit/reach";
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
/** the line of the key at the way out of the cave behind the mine */
const OUT_LINE = "walk.cave.out";

/** how far down (or up) the eye of one who stands at a point looks to see another, held to the most the look may be */
const pitchTo = (at: Vec3, look: Vec3): number => Math.max(-PITCH_MOST, Math.min(PITCH_MOST, Math.atan2(look[1] - (at[1] + EYE), Math.hypot(look[0] - at[0], look[2] - at[2]))));

/**
 * (`bridge`: the riddle of the hall's bridge as it stands. its boards are taken and carried, so they are no bodies of the drawing: they are made here from where the riddle has them, and
 * the place is made again after every move, hall/bridgeStage.ts. without it the hall has its boards as one finds them. `chest`: the chest on the ledge is open, so its lid stands behind it)
 */
export function burrowPlace(module: BurrowModule, radius: number = RADIUS, bridge: Bridge | null = module.data.id === BURROW_FIRST ? fresh() : null, chest = false): Place {
  const data = module.data;
  const room = asRoom(module);
  const solids: Solid[] = solidsShown(recordRoom(room).items, LAYERS);
  if (bridge && solids.length > 0) solids.push(...plankBodies(bridge).map((body): Solid => ({ body, layer: solids[0].layer, part: "boards" })), ...chestBodies(chest).map((body): Solid => ({ body, layer: solids[0].layer, part: "chest" })));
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
  // the railing of the built bridge stands over the river: it stops the one on the boards beside it, and the one in the water under it not at all. the grid was made before the floor of
  // the river was known (a thing over the water was judged from the far floor, 0), so the railing is put into it here, each cell by the floor it has now
  // (a post is thinner than the hero and a vine thinner still: no top of the railing is stood on, so it is no top for the jump either, and the one who jumps on the bridge is held by
  // it as the one who walks is. over the one in the water it is a roof)
  const heights = heightsOf(cells, solids, radius, onFloor);
  // (so are the poles of the ramp to the ledge: they lean, thinner than the hero, and no top of them is stood on or jumped onto: without boards the ramp is not climbed)
  const railing = bridge ? [...railBodies(railsOf(bridge)), ...rampPoleBodies()] : [];
  for (const b of railing) {
    if (b.shape !== "box") continue;
    for (let n = 0; n < wet.length; n++) {
      const [x, z] = [centreX(cells, n), centreZ(cells, n)];
      // (half a cell further than the hero is wide: the hero stands anywhere in its cell, and a vine is thin, so the body of one at the edge of the nearest free cell is clear of it)
      if (Math.hypot(Math.max(b.min[0] - x, 0, x - b.max[0]), Math.max(b.min[2] - z, 0, z - b.max[2])) >= radius + CELL / 2) continue;
      if (b.max[1] > cells.floor[n] + LOW && b.min[1] < cells.floor[n] + HIGH) cells.taken[n] = 1;
      else if (b.min[1] >= cells.floor[n] + HIGH) heights.roof[n] = Math.min(heights.roof[n], b.min[1]);
      if (cells.deck[n] > 0 && b.max[1] > cells.deck[n] + LOW && b.min[1] < cells.deck[n] + HIGH) cells.deckTaken[n] = 1;
    }
  }
  if (solids.length > 0) solids.push(...railing.map((body): Solid => ({ body, layer: solids[0].layer, part: "railing" })));
  // a floor laid over the water (the wood of a bridge) is a roof for the one under it: a jump out of the water is stopped by its under side, and does not go through what is drawn
  for (const s of solids) {
    const b = s.body;
    if (b.shape !== "box" || !b.deck) continue;
    for (let n = 0; n < wet.length; n++) {
      const [x, z] = [centreX(cells, n), centreZ(cells, n)];
      if (x < b.min[0] || x > b.max[0] || z < b.min[2] || z > b.max[2]) continue;
      heights.roof[n] = Math.min(heights.roof[n], b.min[1]);
      // (and a floor laid low over dry ground, the foot of the ramp to the ledge, leaves no room to walk under it: the ground under it is closed)
      if (!wet[n] && b.min[1] >= cells.floor[n] && b.min[1] < cells.floor[n] + HIGH) cells.taken[n] = 1;
    }
  }
  const up = data.up;
  const doors: DoorSpot[] = [{ id: WAY_OF[data.id], to: "world", at: up.at, zone: up.zone, floor: up.at[1], state: "open", key: true, say: data.id === CAVE ? OUT_LINE : UP_LINE }];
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
