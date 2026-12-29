import { describe, expect, it } from "vitest";
import { textsOf } from "@/explain/texts";
import { APPROVED_LANGUAGES, approvedTextProblems, type Approved } from "@/test/approved";
import { SIGHTED } from "@/world/sighted";
import { ANNEX_IDS, STAGE_IDS } from "../ids";
import { chestShut } from "../state/rules";
import { stateAt } from "./access";
import { MAP_FLOOR_STEP, MAP_RADIUS_ROOM, MAP_RADIUS_WORLD, MAP_SLACK, MAP_SPAN, bearing, frameOf, goalOf, groundAt, isStale, marksOf, onSheet, shotAt } from "./minimap";
import { GROUND_NAMES, type Place } from "./place";

/** the small map of the walk, as numbers (docs/story-pack-k2-cas-fix/30-GAME-SCREEN.md, section 4) */

const stood = (x: number, z: number, yaw = 0, floor = 0) => ({ x, z, floor, yaw });

/** a place made by hand: only what the map reads of it */
const placeOf = (id: Place["id"], parts: Partial<Pick<Place, "seats" | "chests" | "doors">>): Place => ({ id, seats: [], chests: [], doors: [], ...parts }) as unknown as Place;

describe("The small map of the walk", () => {
  it("takes a picture anew when there is none, in another place, at the side of it and on another floor, and not for a step", () => {
    const shot = shotAt("world", stood(10, -4));
    expect(shot.radius).toBe(MAP_RADIUS_WORLD);
    expect(shotAt("library", stood(0, 0)).radius).toBe(MAP_RADIUS_ROOM);
    expect(isStale(null, "world", stood(10, -4))).toBe(true);
    expect(isStale(shot, "world", stood(10, -4))).toBe(false);
    expect(isStale(shot, "world", stood(11, -5))).toBe(false);
    expect(isStale(shot, "library", stood(10, -4))).toBe(true);
    expect(isStale(shot, "world", stood(10 + MAP_RADIUS_WORLD * MAP_SLACK + 0.1, -4))).toBe(true);
    expect(isStale(shot, "world", stood(10, -4 - MAP_RADIUS_WORLD * MAP_SLACK - 0.1))).toBe(true);
    expect(isStale(shot, "world", stood(10, -4, 0, MAP_FLOOR_STEP + 0.1))).toBe(true);
  });

  it("keeps the round window on the picture for as long as the picture is kept", () => {
    const shot = shotAt("world", stood(0, 0));
    const most = shot.radius * (MAP_SPAN - 1) * MAP_SLACK;
    for (const [x, z] of [[most, most], [-most, most], [most, -most], [-most, -most]] as const) {
      expect(isStale(shot, "world", stood(x, z))).toBe(false);
      for (const [dx, dz] of [[shot.radius, 0], [-shot.radius, 0], [0, shot.radius], [0, -shot.radius]] as const) {
        const p = onSheet(shot, x + dx, z + dz);
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(1);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThanOrEqual(1);
      }
    }
  });

  it("lays the sheet so that the hero is under the middle of the window", () => {
    const shot = shotAt("library", stood(3, 5));
    // the sheet is MAP_SPAN windows wide; its own middle under the middle of the window is half a window less half a sheet
    const middle = (50 / MAP_SPAN - 50);
    const still = frameOf(shot, "library", stood(3, 5), null, []);
    expect(still.x).toBeCloseTo(middle);
    expect(still.y).toBeCloseTo(middle);
    expect(still.taken).toBe(true);
    // a step to the east moves the sheet to the west, a step to the south moves it up, by the same share of the window
    const window = shot.radius * 2;
    const east = frameOf(shot, "library", stood(4, 5), null, []);
    expect(((middle - east.x) / 100) * MAP_SPAN).toBeCloseTo(1 / window);
    const south = frameOf(shot, "library", stood(3, 6), null, []);
    expect(((middle - south.y) / 100) * MAP_SPAN).toBeCloseTo(1 / window);
    expect(frameOf(null, "library", stood(3, 5), null, []).taken).toBe(false);
  });

  it("has north up: the arrow and the mark of the goal are turned clockwise from north", () => {
    const shot = shotAt("world", stood(0, 0));
    const turn = (yaw: number) => ((frameOf(shot, "world", stood(0, 0, yaw), null, []).turn % 360) + 360) % 360;
    // the walker looks to +z (south) at 0, to +x (east) at a quarter turn, to -z (north) at a half
    expect(turn(Math.PI)).toBeCloseTo(0);
    expect(turn(Math.PI / 2)).toBeCloseTo(90);
    expect(turn(0)).toBeCloseTo(180);
    expect(turn(-Math.PI / 2)).toBeCloseTo(270);
    expect(bearing(0, -1)).toBeCloseTo(0);
    expect(bearing(1, 0)).toBeCloseTo(90);
    expect(bearing(0, 1)).toBeCloseTo(180);
    expect(bearing(-1, 0)).toBeCloseTo(-90);
    const led = frameOf(shot, "world", stood(0, 0), { room: "throne", at: [5, 0] }, []);
    expect(led.goal).toBeCloseTo(90);
    expect(led.room).toBe("throne");
    // a goal with no point here is named and not pointed at
    expect(frameOf(shot, "world", stood(0, 0), { room: "throne", at: null }, []).goal).toBeNull();
  });

  it("marks the seats, the chests and the doors that are there, on the floor of the hero and on the sheet", () => {
    const place = placeOf("library", {
      seats: [{ id: "chair", at: [1, 0, 1] }, { id: "loft", at: [1, 6, 1] }, { id: "far", at: [100, 0, 0] }] as unknown as Place["seats"],
      chests: [{ id: "chest", at: [-2, 0, 3] }] as unknown as Place["chests"],
      doors: [
        { id: "niche-east", at: [0, 0, 7], state: "open" },
        { id: "sealed", at: [7, 0, 0], state: "sealed" },
        { id: "gone", at: [-7, 0, 0], state: "absent" },
      ] as unknown as Place["doors"],
    });
    const shot = shotAt("library", stood(0, 0));
    const marks = marksOf(place, shot, false);
    expect(marks.map((m) => `${m.kind}:${m.id}`)).toEqual(["seat:seat-chair", "chest:chest-chest", "door:door-niche-east", "sealed:door-sealed"]);
    const chair = marks[0];
    expect(chair).toMatchObject(onSheet(shot, 1, 1));
    expect(marksOf(place, shot, true).find((m) => m.id === "chest-chest")?.kind).toBe("opened");
  });

  it("leads to the nearest room whose chest is shut: the room one is in first, else by the door on the way, and nowhere when none is left", () => {
    const all = stateAt(STAGE_IDS.length, [...ANNEX_IDS], false);
    const open = { ...all, unsealed: stateAt(STAGE_IDS.length, [...ANNEX_IDS], true).unsealed };
    // from outside: through the door of the vestibule
    const world = placeOf("world", { doors: [{ id: "entry", to: "vestibule", at: [4, 0, -30], state: "open" }] as unknown as Place["doors"] });
    const out = goalOf(open, world);
    expect(out).not.toBeNull();
    expect(chestShut(open, out!.room)).toBe(true);
    expect(out!.at).toEqual([4, -30]);
    // in a room with a shut chest: the chest
    const library = placeOf("library", { chests: [{ id: "c", at: [2, 0, 3] }] as unknown as Place["chests"], doors: [{ id: "niche-east", to: "vestibule", at: [0, 0, 7], state: "open" }] as unknown as Place["doors"] });
    expect(goalOf(open, library)).toEqual({ room: "library", at: [2, 3] });
    // the chest here is open: the way goes by the door
    const next = goalOf({ ...open, chests: ["library"] }, library);
    expect(next?.room).not.toBe("library");
    expect(next?.at).toEqual([0, 7]);
    // a sealed door is not a way: with every seal on, the library is not led to from outside
    const sealed = goalOf(all, world);
    expect(sealed === null || !["library", "kitchen", "greenhouse", "tower"].includes(sealed.room)).toBe(true);
    // every chest is open, or nothing is built: there is no goal
    expect(goalOf(stateAt(STAGE_IDS.length, [...ANNEX_IDS], true), world)).toBeNull();
    expect(goalOf(stateAt(0, [], false), world)).toBeNull();
  });

  it("names the ground the hero stands on: the first of the place's grounds that holds the point, and none in a place that has no grounds", () => {
    const grounds: Place["grounds"] = [
      { name: "sandbox", zone: { x0: 2, x1: 4, z0: 2, z1: 4 } },
      { name: "village", zone: { x0: 0, x1: 10, z0: 0, z1: 10 } },
    ];
    expect(groundAt({ grounds }, 3, 3)).toBe("sandbox");
    expect(groundAt({ grounds }, 4, 4)).toBe("sandbox");
    expect(groundAt({ grounds }, 5, 3)).toBe("village");
    expect(groundAt({ grounds }, 11, 3)).toBeNull();
    expect(groundAt({}, 3, 3)).toBeNull();
    const shot = shotAt("world", stood(3, 3));
    expect(frameOf(shot, "world", stood(3, 3), null, [], groundAt({ grounds }, 3, 3)).ground).toBe("sandbox");
    expect(frameOf(shot, "world", stood(3, 3), null, []).ground).toBeNull();
  });

  it("has its words in the approved files, in every language", () => {
    const ids = ["map.open", "map.north", "place.world", ...[...GROUND_NAMES, ...SIGHTED].map((name) => `place.${name}`), "time.day", "time.night", "goal.chest.here", "goal.chest.room"];
    const files: Approved = Object.fromEntries(APPROVED_LANGUAGES.map((code) => [code, textsOf("castle/hud", code) ?? undefined]));
    expect(approvedTextProblems(files, ids)).toEqual([]);
  });
});
