import { describe, expect, it } from "vitest";
import { textsOf } from "@/explain/texts";
import type { Picture } from "@/world/vocabulary";
import { ANNEX_IDS, STAGE_IDS } from "../ids";
import { loadRoom } from "../rooms/registry";
import { COVERED, stateAt } from "./access";
import { layersFor, roomPlace } from "./place";
import { advance, createSession, goBy } from "./session";
import { COVER_IN, COVER_OUT } from "./tuning";
import { NO_INTENT } from "./walker";
import { worldPlace } from "./world";

/**
 * the castle's entrance from the court (the owner's word of 22.12.2026): the hero is not taken in by walking into the doorway any more. standing in it, the line of the key of action says
 * "enter the castle" (WalkView.tsx, `actOf`), and the key takes it in, with the cover of a long passage (the dusk of the loading screen) and not the quick fog of a door. the doors of the
 * rooms are walked through as before. the class this closes: a door that takes the hero in by itself when it only came near.
 */

const EMPTY: Picture = [{ word: "plot", at: [-8, 6], size: [11, 11], id: "a", state: "empty" }];
const ALL = stateAt(STAGE_IDS.length, [...ANNEX_IDS], true);
const STEP = 1 / 60;

describe("The castle's entrance from the court", () => {
  const world = worldPlace({ picture: EMPTY, state: ALL });
  const door = world.doors.find((d) => d.id === "entry");

  it("is the one door of the world, open, and gone through with the key", () => {
    expect(world.doors).toHaveLength(1);
    expect(door).toMatchObject({ to: "vestibule", state: "open", key: true });
  });

  it("does not take in the hero that walks into its doorway and stands there", () => {
    if (!door) throw new Error("no door");
    const s = createSession(world, "village");
    s.walker.x = (door.zone.x0 + door.zone.x1) / 2;
    s.walker.z = (door.zone.z0 + door.zone.z1) / 2;
    s.walker.floor = door.floor;
    for (let n = 0; n < 120; n++) advance(s, NO_INTENT, STEP, false);
    expect(s.going).toBeNull();
    expect(s.phase).toBe("walk");
    expect(s.fog).toBe(0);
  });

  it("stops the hero that walks on into the leaf of the door: it stays before the leaf and does not go through it into the castle", () => {
    if (!door) throw new Error("no door");
    const s = createSession(world, "village");
    s.walker.x = (door.zone.x0 + door.zone.x1) / 2;
    s.walker.z = door.zone.z1 - STEP;
    s.walker.floor = door.floor;
    s.walker.yaw = Math.PI;
    s.walker.facing = Math.PI;
    for (let n = 0; n < 240; n++) advance(s, { ...NO_INTENT, forward: 1 }, STEP, false);
    expect(s.going).toBeNull();
    expect(s.walker.z).toBeGreaterThan(door.zone.z0);
  });

  it("takes the hero in with the key, with the cover, which comes and goes in its own time", () => {
    const s = createSession(world, "village");
    expect(goBy(s, "entry", false)).toBe(true);
    expect(s.going).toEqual({ to: "vestibule", door: "entry" });
    expect(s.cover).toBe(true);
    let frames = 0;
    for (; frames < 120 && s.phase === "in"; frames++) advance(s, NO_INTENT, STEP, false);
    expect(s.phase).toBe("wait");
    expect(frames).toBeGreaterThanOrEqual(Math.floor(COVER_IN / STEP));
    expect(COVER_OUT).toBe(COVER_IN);
    // with less motion the cover is whole at once
    const still = createSession(world, "village");
    expect(goBy(still, "entry", true)).toBe(true);
    expect(still.fog).toBe(1);
  });

  it("is not there before the vestibule is built: the key takes no one in", () => {
    const bare = worldPlace({ picture: EMPTY, state: stateAt(0, [], false) });
    expect(bare.doors[0]?.state).toBe("absent");
    expect(goBy(createSession(bare, "village"), "entry", false)).toBe(false);
  });

  it("is left by walking out of the vestibule's entrance, as before, with the same cover", async () => {
    const vestibule = await loadRoom("vestibule");
    const hall = roomPlace(vestibule, layersFor(vestibule.data, ALL), ALL);
    const out = hall.doors.find((d) => d.id === "entry");
    if (!out) throw new Error("no entrance");
    expect(out.key).toBeUndefined();
    const s = createSession(hall, "portal");
    s.walker.x = (out.zone.x0 + out.zone.x1) / 2;
    s.walker.z = (out.zone.z0 + out.zone.z1) / 2;
    advance(s, NO_INTENT, STEP, false);
    expect(s.going).toEqual({ to: "world", door: "entry" });
    expect(s.cover).toBe(true);
    expect(COVERED).toEqual(["entry", "gallery-nest"]);
  });

  it("has its line in the approved texts of the walk, in the four languages", () => {
    for (const lang of ["ru", "en", "fr", "ko"] as const) expect(textsOf("castle/walk", lang)?.lines["walk.to.castle"]?.trim(), lang).toBeTruthy();
    expect(textsOf("castle/walk", "ru")?.lines["walk.to.castle"]).toBe("Войти в замок");
  });
});
