import { describe, expect, it } from "vitest";
import { textsOf } from "@/explain/texts";
import { zoneReached } from "@/test/walkCheck";
import { ANNEX_IDS, ROOM_STAGE, STAGE_IDS } from "../ids";
import { recordRoom } from "../kit/builder";
import { Raster } from "../kit/raster";
import { loadRoom } from "../rooms/registry";
import { RADIUS as NEST_RADIUS } from "../rooms/nest/data";
import { EMBLEM, GALLERY, NEST_X } from "../rooms/vestibule/data";
import { EMBLEM_SIZE, paintEmblem } from "../rooms/vestibule/pictures";
import type { CastleState, Door, PictureItem, Vec3 } from "../types";
import { doorState, roomOpen, sealDrawn, stateAt } from "./access";
import { canStand, cellOfNode, centreX, centreZ, reach, surfaceOfNode } from "./grid";
import { marksOf, shotAt } from "./minimap";
import { pick, targetsOf, type Ray } from "./pick";
import { inZone, layersFor, roomPlace, type Place } from "./place";
import { advance, arrive, createSession, goBy } from "./session";
import { EYE, RADIUS, TOUCH } from "./tuning";
import { NO_INTENT } from "./walker";

/**
 * the way to the dragon's nest (20-ROOMS.md, section 3: the gallery of the vestibule, the little tower with the stair, the nest; the door is there from stage 16). the class this closes:
 * a doorway that leads on drawn as a wall. the door of the nest begins open and has a wall in its place until the nest is built; the walk used to tell the picture of a room only about the
 * doors that begin sealed, so the wall stayed in the doorway for good, and the hero had to walk into a wall to come to the dragon. here: what is drawn and stood against in the doorway is
 * the wall before the nest is built and the doorway after; the emblem of the dragon on the gallery takes the one who touches it to the nest; the nest is walked round and left again.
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

describe("The door of the nest on the gallery of the vestibule", () => {
  it("is a wall before the nest is built and a doorway after: what the walk tells the picture to draw is what the hero is stopped by", () => {
    const door = vestibule.data.doors.find((d) => d.id === "gallery-nest") as Door;
    expect(door.sealed).toBe(false);
    for (const [state, open] of [[BEFORE, false], [FIRST, true], [BUILT, true]] as const) {
      expect(roomOpen("nest", state)).toBe(open);
      expect(doorState(door, state)).toBe(open ? "open" : "absent");
      // the picture: the parts `seal.gallery-nest` (the plug of wall blocks) are drawn when this is true, the parts `open.gallery-nest` (the frame, the fog, the emblem) when it is not
      expect(sealDrawn(door, state, undefined)).toBe(!open);
      // the bodies: the plug stops the hero only while it is drawn
      const place = placeOf(vestibule, state);
      expect(parts(place).has("seal.gallery-nest")).toBe(!open);
      expect(doorOf(place, "gallery-nest")?.state).toBe(open ? "open" : "absent");
    }
  });

  it("leaves the doors that begin sealed as their setting says, and puts no wall in a door that begins open and leads to a room that is there", () => {
    const niche = vestibule.data.doors.find((d) => d.id === "niche-west") as Door;
    expect(sealDrawn(niche, BUILT, true)).toBe(true);
    expect(sealDrawn(niche, BUILT, false)).toBe(false);
    expect(sealDrawn(niche, BUILT, undefined)).toBe(true);
    for (const d of vestibule.data.doors) if (!d.sealed) expect(sealDrawn(d, BUILT, undefined), d.id).toBe(false);
  });

  it("is walked to from the entrance and from the nest one comes back onto the gallery, clear of the doorway; before the nest is built no way leads there", () => {
    for (const state of [FIRST, BUILT]) {
      const hall = placeOf(vestibule, state);
      const door = doorOf(hall, "gallery-nest");
      expect(door && zoneReached(hall.cells, reach(hall.cells, hall.spawns.entry), door.zone, door.floor)).toBe(true);
      const back = hall.spawns["gallery-nest"];
      expect(back.floor).toBe(GALLERY);
      expect(canStand(hall.cells, back.x, back.z, back.floor)).toBe(true);
      expect(hall.doors.some((d) => inZone(d.zone, back.x, back.z) && Math.abs(d.floor - back.floor) <= 1)).toBe(false);
      // the nest: from where one comes in, its own door back is walked to, and from the gallery the entrance of the vestibule
      const top = placeOf(nest, state);
      const out = doorOf(top, "gallery-nest");
      expect(out?.state).toBe("open");
      expect(out && zoneReached(top.cells, reach(top.cells, top.spawns["gallery-nest"]), out.zone, out.floor)).toBe(true);
      const entry = doorOf(hall, "entry");
      expect(entry && zoneReached(hall.cells, reach(hall.cells, back), entry.zone, entry.floor)).toBe(true);
    }
    const hall = placeOf(vestibule, BEFORE);
    expect(hall.doors.filter((d) => d.state === "open").map((d) => d.to)).not.toContain("nest");
  });
});

describe("The emblem of the dragon on the gallery", () => {
  it("hangs on the north wall of the gallery, west of the big picture as the door is east of it, drawn with the open doorway and not with the wall", () => {
    const sign = vestibule.data.signs?.find((s) => s.id === "dragon");
    expect(sign?.door).toBe("gallery-nest");
    expect(sign?.at).toEqual([EMBLEM.x, EMBLEM.y, EMBLEM.z]);
    expect(EMBLEM.x).toBe(-NEST_X);
    const face = recordRoom(vestibule).items.find((i): i is PictureItem => i.kind === "picture" && i.id === "vestibule.emblem");
    expect(face?.part).toBe("open.gallery-nest");
    expect(face?.wall).toBe("n");
    expect(face?.at).toEqual(sign?.at);
    expect(face?.size).toEqual([EMBLEM.side, EMBLEM.side]);
    // at the height of the eyes of the one who stands on the gallery
    expect(Math.abs(EMBLEM.y - (GALLERY + EYE))).toBeLessThan(0.6);
  });

  it("is painted whole, with a gold line round its edge and the red of the dragon in it", () => {
    const r = new Raster(EMBLEM_SIZE[0], EMBLEM_SIZE[1]);
    paintEmblem(r);
    for (let i = 3; i < r.data.length; i += 4) expect(r.data[i]).toBe(255);
    const at = (x: number, y: number) => [r.data[(y * r.width + x) * 4], r.data[(y * r.width + x) * 4 + 1], r.data[(y * r.width + x) * 4 + 2]];
    expect(at(0, 0)).toEqual(at(31, 31));
    expect(at(0, 0)).not.toEqual(at(2, 2));
    const [red, green] = at(12, 15);
    expect(red).toBeGreaterThan(green * 3);
  });

  it("is touched from the gallery when the nest is built, and from nowhere before that or from the floor of the hall", () => {
    const hall = placeOf(vestibule, BUILT);
    expect(hall.signs?.map((s) => s.id)).toEqual(["dragon"]);
    expect(targetsOf(hall).filter((t) => t.kind === "sign")).toHaveLength(1);
    // the hero stands on the gallery in front of the emblem, reached on foot from the entrance, and looks at it
    const stand = { x: EMBLEM.x, z: EMBLEM.z + 1.6, floor: GALLERY };
    expect(canStand(hall.cells, stand.x, stand.z, stand.floor)).toBe(true);
    const seen = reach(hall.cells, hall.spawns.entry);
    expect([...seen].some((node) => Math.hypot(centreX(hall.cells, cellOfNode(node)) - stand.x, centreZ(hall.cells, cellOfNode(node)) - stand.z) < 0.3 && surfaceOfNode(hall.cells, node) === GALLERY)).toBe(true);
    const eye: Vec3 = [stand.x, stand.floor + EYE, stand.z];
    expect(pick(hall, stand, rayTo(eye, [EMBLEM.x, EMBLEM.y, EMBLEM.z]))?.kind).toBe("sign");
    // a look past it picks nothing
    expect(pick(hall, stand, rayTo(eye, [EMBLEM.x + 3, EMBLEM.y, EMBLEM.z]))).toBeNull();
    // from under the gallery it is out of the touch
    const under = { x: EMBLEM.x, z: EMBLEM.z + 1.6, floor: 0 };
    expect(EMBLEM.y - under.floor).toBeGreaterThan(TOUCH);
    expect(pick(hall, under, rayTo([under.x, EYE, under.z], [EMBLEM.x, EMBLEM.y, EMBLEM.z]))).toBeNull();
    // before the nest is built the wall is bare
    const before = placeOf(vestibule, BEFORE);
    expect(before.signs).toEqual([]);
    expect(targetsOf(before).filter((t) => t.kind === "sign")).toEqual([]);
  });

  it("takes the one who touches it to the nest by the door of the nest, with the fog of a door, and does nothing when the door is not there", () => {
    const hall = placeOf(vestibule, BUILT);
    const s = createSession(hall, "gallery-west");
    expect(goBy(s, "no-such-door", false)).toBe(false);
    expect(goBy(s, "gallery-nest", false)).toBe(true);
    expect(s.going).toEqual({ to: "nest", door: "gallery-nest" });
    expect(s.phase).toBe("in");
    // it does not go twice
    expect(goBy(s, "gallery-nest", false)).toBe(false);
    for (let n = 0; n < 60 && s.phase === "in"; n++) advance(s, NO_INTENT, 1 / 30, false);
    expect(s.phase).toBe("wait");
    const top = placeOf(nest, BUILT);
    arrive(s, top, "gallery-nest", false);
    expect(s.place.id).toBe("nest");
    expect([s.walker.x, s.walker.z, s.walker.floor]).toEqual([top.spawns["gallery-nest"].x, top.spawns["gallery-nest"].z, top.spawns["gallery-nest"].floor]);
    expect(s.going).toBeNull();
    // with less motion the fog is whole at once
    const still = createSession(hall, "gallery-west");
    expect(goBy(still, "gallery-nest", true)).toBe(true);
    expect(still.fog).toBe(1);
    // before the nest is built
    expect(goBy(createSession(placeOf(vestibule, BEFORE), "gallery-west"), "gallery-nest", false)).toBe(false);
  });

  it("has a dot on the small map of the gallery, as a way on, and none on the map of the floor under it", () => {
    const hall = placeOf(vestibule, BUILT);
    const on = marksOf(hall, shotAt("vestibule", { x: EMBLEM.x, z: -9.5, floor: GALLERY, yaw: 0 }), false);
    expect(on.find((m) => m.id === "sign-dragon")?.kind).toBe("door");
    const under = marksOf(hall, shotAt("vestibule", { x: EMBLEM.x, z: -9.5, floor: 0, yaw: 0 }), false);
    expect(under.find((m) => m.id === "sign-dragon")).toBeUndefined();
  });

  it("has its line in the approved texts of the walk, in the four languages", () => {
    const say = vestibule.data.signs?.[0].say as string;
    for (const lang of ["ru", "en", "ko", "fr"] as const) expect(textsOf("castle/walk", lang)?.lines[say]?.trim(), lang).toBeTruthy();
    expect(textsOf("castle/walk", "ru")?.lines[say]).toBe("К дракону");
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
