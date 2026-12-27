import { describe, expect, it } from "vitest";
import { ANNEX_IDS, ROOM_IDS, STAGE_IDS, type RoomId } from "../ids";
import { builtRooms, loadRoom } from "../rooms/registry";
import type { CastleState, RoomModule } from "../types";
import { zoneReached } from "@/test/walkCheck";
import { roomOpen, stateAt } from "./access";
import { layersFor, roomPlace, type Place, type PlaceId } from "./place";
import { cellOfNode, centreX, centreZ, reach, surfaceOfNode } from "./grid";
import { TOUCH } from "./tuning";
import { worldPlace } from "./world";

/**
 * the way through (40-WALK.md, section 3, "a through way"): from the village to every open room and back, by the chain of places and doors, in each state of the building where a room is first
 * open. the child's question: from the bedroom to the telescope, by the door of the bedroom, the gallery, the stair, the portal, the throne hall, the east side hall and the door of the tower.
 * every hop is one that the walk can make: the door's doorway is reached on foot from where one comes in, and the place where the next door brings one in is there.
 */

const modules = new Map<RoomId, RoomModule>(await Promise.all(builtRooms().map(async (id) => [id, await loadRoom(id)] as const)));

const placeOf = (id: PlaceId, state: CastleState): Place => {
  if (id === "world") return worldPlace({ picture: [], state });
  const module = modules.get(id as RoomId) as RoomModule;
  return roomPlace(module, layersFor(module.data, state), state);
};

/** a sign is used from within this of it, on the floor it stands over (the touch of the key of action, `TOUCH` in tuning.ts) */
const SIGN_REACH = TOUCH;

/** the places that can be walked to from a place by the doors that are open and by the signs that take one on (the statuette of the dragon), with the way each was come by */
function walkFrom(state: CastleState, first: PlaceId, spawn: string): Map<PlaceId, string[]> {
  const places = new Map<PlaceId, Place>();
  const get = (id: PlaceId): Place => {
    if (!places.has(id)) places.set(id, placeOf(id, state));
    return places.get(id) as Place;
  };
  const found = new Map<PlaceId, string[]>([[first, [first]]]);
  const queue: { id: PlaceId; spawn: string }[] = [{ id: first, spawn }];
  while (queue.length > 0) {
    const here = queue.shift() as { id: PlaceId; spawn: string };
    const place = get(here.id);
    const seen = reach(place.cells, place.spawns[here.spawn]);
    const ways = [
      ...place.doors.filter((d) => d.state === "open" && zoneReached(place.cells, seen, d.zone, d.floor)).map((d) => ({ id: d.id, to: d.to })),
      ...(place.signs ?? []).filter((s) => [...seen].some((node) => surfaceOfNode(place.cells, node) === 0 && Math.hypot(centreX(place.cells, cellOfNode(node)) - s.at[0], centreZ(place.cells, cellOfNode(node)) - s.at[2]) < SIGN_REACH)).map((s) => ({ id: s.door, to: s.to })),
    ];
    for (const d of ways) {
      if (found.has(d.to)) continue;
      const by = d.to === "world" ? "entry" : d.id;
      if (!get(d.to).spawns[by]) continue;
      found.set(d.to, [...(found.get(here.id) as string[]), `${d.id}>${d.to}`]);
      queue.push({ id: d.to, spawn: by });
    }
  }
  return found;
}

/** the states where the way is held: the vestibule is first open, the passages, the nest, and the yard built */
const POINTS = [9, 12, 16, 20];
const stateOf = (stages: number): CastleState => stateAt(stages, stages >= 12 ? ANNEX_IDS : [], true);

describe.each(POINTS)("The way through with %i stages built", (stages) => {
  const state = stateOf(stages);
  const open = ROOM_IDS.filter((r) => roomOpen(r, state));
  const there = walkFrom(state, "world", "village");

  it("goes from the village to every open room", () => {
    expect([...there.keys()].filter((p) => p !== "world").sort()).toEqual([...open].sort());
  });

  it("goes back from each room to the village", () => {
    for (const room of open) {
      const module = modules.get(room) as RoomModule;
      // one comes into a room by its first door; the way back goes by the doors it has
      const first = Object.keys(placeOf(room, state).spawns)[0];
      expect([...walkFrom(state, room, first).keys()], room).toContain("world");
      expect(module.data.id).toBe(room);
    }
  });
});

describe("The child's question", () => {
  it("is answered for the bedroom and the telescope: the way goes by the gallery, the stair, the portal, the hall and the east side hall to the star tower, each hop a way on foot", () => {
    const state = stateOf(12);
    const way = walkFrom(state, "bedroom", Object.keys(placeOf("bedroom", state).spawns)[0]).get("tower");
    expect(way).toEqual(["bedroom", "gallery-west>vestibule", "portal>throne", "hall-east>tower"]);
  });
});

describe("The fountain", () => {
  it("leaves the way from the gate to the vestibule's door open once the yard is built: the way in is by the door of the vestibule", () => {
    const state = stateAt(STAGE_IDS.length, ANNEX_IDS, true);
    expect(walkFrom(state, "world", "village").get("vestibule")).toEqual(["world", "entry>vestibule"]);
  });
});
