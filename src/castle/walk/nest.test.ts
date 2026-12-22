import { describe, expect, it } from "vitest";
import { textsOf } from "@/explain/texts";
import { zoneReached } from "@/test/walkCheck";
import { ANNEX_IDS, ROOM_STAGE, STAGE_IDS } from "../ids";
import { recordRoom } from "../kit/builder";
import { loadRoom } from "../rooms/registry";
import { RADIUS as NEST_RADIUS } from "../rooms/nest/data";
import { GALLERY, PEDESTAL, STATUETTE } from "../rooms/vestibule/data";
import type { CastleState, Vec3 } from "../types";
import { COVERED, roomOpen, shutWays, stateAt } from "./access";
import { canStand, cellOfNode, centreX, centreZ, reach, surfaceOfNode } from "./grid";
import { marksOf, shotAt } from "./minimap";
import { pick, targetsOf, type Ray } from "./pick";
import { inZone, layersFor, roomPlace, type Place } from "./place";
import { advance, arrive, createSession, goBy } from "./session";
import { COVER_IN, EYE, FOG_IN, RADIUS, TOUCH } from "./tuning";
import { NO_INTENT } from "./walker";
import type { WalkPose } from "./WalkView";

/**
 * the one way to the dragon's nest (the owner's word of 22.12.2026): no door and no emblem on the gallery of the vestibule any more; a pedestal in the middle of the compass star on the floor of
 * the hall with a still statuette of the red dragon on it, and the key of action at it takes the hero to the top of the dragon's tower; the door of the little tower there brings it back, and it
 * stands beside the pedestal. both ways go with the cover of a long passage. the class this closes: two ways to one place where the owner asked for one, and a way back that does not land
 * where the way there began. old saves stand where they stood: the link keeps its name.
 */

const vestibule = await loadRoom("vestibule");
const nest = await loadRoom("nest");
const NEST_STAGE = STAGE_IDS.indexOf(ROOM_STAGE.nest) + 1;
const BUILT = stateAt(STAGE_IDS.length, ANNEX_IDS, true);
const FIRST = stateAt(NEST_STAGE, ANNEX_IDS, false);
const BEFORE = stateAt(NEST_STAGE - 1, ANNEX_IDS, true);
const placeOf = (module: typeof vestibule, state: CastleState): Place => roomPlace(module, layersFor(module.data, state), state);
const doorOf = (place: Place, id: string) => place.doors.find((d) => d.id === id);
const parts = (place: Place): Set<string> => new Set(place.solids.map((s) => s.part));
const rayTo = (from: Vec3, to: Vec3): Ray => {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const length = Math.hypot(d[0], d[1], d[2]);
  return { origin: from, dir: [d[0] / length, d[1] / length, d[2] / length] };
};
const STATUETTE_AT: Vec3 = [PEDESTAL.x, STATUETTE.touch, PEDESTAL.z];
/** frames of the walk until the screen of the passage is whole */
const runIn = (s: ReturnType<typeof createSession>): number => {
  let n = 0;
  for (; n < 120 && s.phase === "in"; n++) advance(s, NO_INTENT, 1 / 60, false);
  return n;
};

describe("The way to the nest in the vestibule", () => {
  it("has no door of the nest on the gallery: the vestibule's doors lead elsewhere, and the nest's own door leads back to the vestibule", () => {
    expect(vestibule.data.doors.map((d) => d.id)).not.toContain("gallery-nest");
    expect(vestibule.data.doors.map((d) => d.to)).not.toContain("nest");
    for (const state of [FIRST, BUILT]) {
      const hall = placeOf(vestibule, state);
      expect(hall.doors.map((d) => d.to)).not.toContain("nest");
      const top = placeOf(nest, state);
      expect(doorOf(top, "gallery-nest")).toMatchObject({ to: "vestibule", state: "open" });
    }
  });

  it("has one sign, the statuette in the middle of the star, there with the nest and bare before it is built", () => {
    expect(vestibule.data.signs).toEqual([{ id: "dragon", door: "gallery-nest", at: STATUETTE_AT, say: "walk.to.dragon" }]);
    for (const [state, open] of [[BEFORE, false], [FIRST, true], [BUILT, true]] as const) {
      expect(roomOpen("nest", state)).toBe(open);
      const hall = placeOf(vestibule, state);
      expect(hall.signs?.map((s) => [s.id, s.to])).toEqual(open ? [["dragon", "nest"]] : []);
      expect(targetsOf(hall).filter((t) => t.kind === "sign")).toHaveLength(open ? 1 : 0);
      // the pedestal stops the hero only while it is drawn, and the picture is told to draw it with the nest
      expect(parts(hall).has("open.gallery-nest")).toBe(open);
      expect(new Map(shutWays(vestibule.data, state, {})).get("gallery-nest")).toBe(!open);
    }
  });

  it("is touched from the floor of the hall, reached on foot from the entrance, and not from the gallery over it", () => {
    const hall = placeOf(vestibule, BUILT);
    // the hero stands on the floor in front of the pedestal, reached on foot from the entrance, and looks at the statuette
    const stand = { x: PEDESTAL.x, z: PEDESTAL.z + PEDESTAL.side, floor: 0 };
    expect(canStand(hall.cells, stand.x, stand.z, stand.floor)).toBe(true);
    const seen = reach(hall.cells, hall.spawns.entry);
    expect([...seen].some((node) => Math.hypot(centreX(hall.cells, cellOfNode(node)) - stand.x, centreZ(hall.cells, cellOfNode(node)) - stand.z) < 0.3 && surfaceOfNode(hall.cells, node) === 0)).toBe(true);
    const eye: Vec3 = [stand.x, stand.floor + EYE, stand.z];
    expect(pick(hall, stand, rayTo(eye, STATUETTE_AT))?.kind).toBe("sign");
    // a look past it picks nothing
    expect(pick(hall, stand, rayTo(eye, [STATUETTE_AT[0] + 3, STATUETTE_AT[1], STATUETTE_AT[2]]))).toBeNull();
    // the pedestal itself is a body: no one stands in the middle of the star
    expect(canStand(hall.cells, PEDESTAL.x, PEDESTAL.z, 0)).toBe(false);
    // from the gallery it is out of the touch
    expect(GALLERY - STATUETTE.touch).toBeGreaterThan(TOUCH);
  });

  it("takes the one who presses the key to the nest with the cover of a long passage, and the door of the tower brings it back beside the statuette", () => {
    const hall = placeOf(vestibule, BUILT);
    const s = createSession(hall, "entry");
    expect(goBy(s, "no-such-way", false)).toBe(false);
    expect(goBy(s, "gallery-nest", false)).toBe(true);
    expect(s.going).toEqual({ to: "nest", door: "gallery-nest" });
    expect(s.cover).toBe(true);
    expect(COVERED).toContain("gallery-nest");
    // it does not go twice
    expect(goBy(s, "gallery-nest", false)).toBe(false);
    // the cover comes in its own time, longer than the fog of a door
    expect(COVER_IN).toBeGreaterThan(FOG_IN);
    const frames = runIn(s);
    expect(s.phase).toBe("wait");
    expect(frames).toBeGreaterThanOrEqual(Math.floor(COVER_IN * 60));
    const top = placeOf(nest, BUILT);
    arrive(s, top, "gallery-nest", false);
    expect(s.place.id).toBe("nest");
    expect([s.walker.x, s.walker.z, s.walker.floor]).toEqual([top.spawns["gallery-nest"].x, top.spawns["gallery-nest"].z, top.spawns["gallery-nest"].floor]);
    expect(s.going).toBeNull();
    for (let n = 0; n < 120 && s.phase !== "walk"; n++) advance(s, NO_INTENT, 1 / 60, false);
    // back: the hero walks into the doorway of the little tower and is taken to the vestibule, with the cover again
    const out = doorOf(top, "gallery-nest");
    expect(out && zoneReached(top.cells, reach(top.cells, top.spawns["gallery-nest"]), out.zone, out.floor)).toBe(true);
    if (!out) return;
    s.walker.x = (out.zone.x0 + out.zone.x1) / 2;
    s.walker.z = (out.zone.z0 + out.zone.z1) / 2;
    advance(s, NO_INTENT, 1 / 60, false);
    expect(s.going).toEqual({ to: "vestibule", door: "gallery-nest" });
    expect(s.cover).toBe(true);
    runIn(s);
    arrive(s, hall, "gallery-nest", false);
    const back = hall.spawns["gallery-nest"];
    expect([s.walker.x, s.walker.z, s.walker.floor]).toEqual([back.x, back.z, back.floor]);
    // beside the pedestal, on the floor, free, in no doorway, the statuette within the touch, and the whole hall walked to from there
    expect(back.floor).toBe(0);
    expect(Math.hypot(back.x - PEDESTAL.x, back.z - PEDESTAL.z)).toBeLessThan(TOUCH);
    expect(canStand(hall.cells, back.x, back.z, back.floor)).toBe(true);
    expect(hall.doors.some((d) => inZone(d.zone, back.x, back.z) && Math.abs(d.floor - back.floor) <= 1)).toBe(false);
    const entry = doorOf(hall, "entry");
    expect(entry && zoneReached(hall.cells, reach(hall.cells, back), entry.zone, entry.floor)).toBe(true);
  });

  it("goes at once with less motion, and not at all before the nest is built or while the hero sits", () => {
    const still = createSession(placeOf(vestibule, BUILT), "entry");
    expect(goBy(still, "gallery-nest", true)).toBe(true);
    expect(still.fog).toBe(1);
    advance(still, NO_INTENT, 1 / 60, true);
    expect(still.phase).toBe("wait");
    expect(goBy(createSession(placeOf(vestibule, BEFORE), "entry"), "gallery-nest", false)).toBe(false);
  });

  it("keeps the fog of a door for the other doors of the vestibule", () => {
    const hall = placeOf(vestibule, BUILT);
    const s = createSession(hall, "entry");
    const portal = doorOf(hall, "portal");
    if (!portal) throw new Error("no portal");
    s.walker.x = (portal.zone.x0 + portal.zone.x1) / 2;
    s.walker.z = (portal.zone.z0 + portal.zone.z1) / 2;
    advance(s, NO_INTENT, 1 / 60, false);
    expect(s.going).toEqual({ to: "throne", door: "portal" });
    expect(s.cover).toBe(false);
  });

  it("has a dot on the small map of the floor of the hall, as a way on, and none on the map of the gallery", () => {
    const hall = placeOf(vestibule, BUILT);
    const on = marksOf(hall, shotAt("vestibule", { x: PEDESTAL.x, z: PEDESTAL.z, floor: 0, yaw: 0 }), false);
    expect(on.find((m) => m.id === "sign-dragon")?.kind).toBe("door");
    const over = marksOf(hall, shotAt("vestibule", { x: PEDESTAL.x, z: -9.5, floor: GALLERY, yaw: 0 }), false);
    expect(over.find((m) => m.id === "sign-dragon")).toBeUndefined();
  });

  it("has its line in the approved texts of the walk, in the four languages", () => {
    const say = vestibule.data.signs?.[0].say as string;
    for (const lang of ["ru", "en", "ko", "fr"] as const) expect(textsOf("castle/walk", lang)?.lines[say]?.trim(), lang).toBeTruthy();
    expect(textsOf("castle/walk", "ru")?.lines[say]).toBe("К дракону");
  });

  it("is a custom thing of the vestibule with no frame of its own: the statuette does not move", () => {
    const statuette = recordRoom(vestibule).items.filter((i) => i.kind === "custom" && i.part === "open.gallery-nest");
    expect(statuette).toHaveLength(1);
    const item = statuette[0];
    expect(item.kind === "custom" && item.spin).toBeFalsy();
  });
});

describe("Old saves on the old way to the nest", () => {
  // a save made before the change: the hero stood on the gallery by the old door of the nest (it came in by that door), or in the nest
  const onGallery: WalkPose = { place: "vestibule", by: "gallery-nest", x: 8.55, z: -9.4, floor: GALLERY, yaw: 0.5, pitch: 0 };
  const inNest: WalkPose = { place: "nest", by: "gallery-nest", x: -13.5, z: -15.5, floor: 0, yaw: 0, pitch: 0 };

  it("still load where the hero stood: the place has a place to come in by that door, and the saved point can be stood on", () => {
    for (const state of [FIRST, BUILT]) {
      const hall = placeOf(vestibule, state);
      expect(hall.spawns[onGallery.by]).toBeDefined();
      expect(canStand(hall.cells, onGallery.x, onGallery.z, onGallery.floor)).toBe(true);
      // from there the stairs lead down to the hall and the statuette
      const seen = reach(hall.cells, { x: onGallery.x, z: onGallery.z, floor: onGallery.floor });
      const entry = doorOf(hall, "entry");
      expect(entry && zoneReached(hall.cells, seen, entry.zone, entry.floor)).toBe(true);
      const top = placeOf(nest, state);
      expect(top.spawns[inNest.by]).toBeDefined();
      expect(canStand(top.cells, inNest.x, inNest.z, inNest.floor)).toBe(true);
    }
  });

  it("put a hero whose saved point cannot be stood on at the place of its door: beside the statuette in the vestibule", () => {
    const hall = placeOf(vestibule, BUILT);
    const s = createSession(hall, onGallery.by);
    const back = hall.spawns["gallery-nest"];
    expect([s.walker.x, s.walker.z, s.walker.floor]).toEqual([back.x, back.z, back.floor]);
    expect(Math.hypot(back.x - PEDESTAL.x, back.z - PEDESTAL.z)).toBeLessThan(TOUCH);
  });

  it("before the nest is built, still come into the vestibule: the place to come in by the link of the nest is there", () => {
    const hall = placeOf(vestibule, BEFORE);
    const s = createSession(hall, onGallery.by);
    expect(canStand(hall.cells, s.walker.x, s.walker.z, s.walker.floor)).toBe(true);
  });
});

describe("The nest as a place that is walked", () => {
  it("keeps the hero on its floor: nothing reached on foot from where one comes in is past the edge of the floor, and the gap of the parapet in the east is shut", () => {
    const top = placeOf(nest, BUILT);
    const seen = reach(top.cells, top.spawns["gallery-nest"]);
    expect(seen.size).toBeGreaterThan(5000);
    let farthest = 0;
    let where = "";
    let east = -Infinity;
    for (const node of seen) {
      const n = cellOfNode(node);
      const [x, z] = [centreX(top.cells, n), centreZ(top.cells, n)];
      if (Math.hypot(x, z) > farthest) {
        farthest = Math.hypot(x, z);
        where = `${x.toFixed(2)}, ${z.toFixed(2)}`;
      }
      if (Math.abs(z) < 3) east = Math.max(east, x);
      // every point stood on is on a block of the floor
      expect(nest.data.floor(Math.round(x + 27.5), Math.round(z + 27.5)), `${x}, ${z}`).toBe(true);
    }
    // the floor is made of whole blocks whose middles are within the radius: a point of such a block is no farther than half its diagonal past it
    expect(farthest, where).toBeLessThanOrEqual(NEST_RADIUS + Math.SQRT1_2);
    // at the gap the hero is stopped by the body that lies along the line of the parapet (rooms/nest/build.ts: it begins at 26), by its own radius before it
    expect(east).toBeLessThanOrEqual(26 - RADIUS);
    expect(east).toBeGreaterThan(18);
  });
});
