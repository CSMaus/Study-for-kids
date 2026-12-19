import { describe, expect, it } from "vitest";
import { ANNEX_IDS } from "../ids";
import { STATES } from "../kit/check";
import { builtRooms, loadRoom } from "../rooms/registry";
import { stateAt } from "./access";
import { arrive, createSession, advance } from "./session";
import { doorAt } from "./session";
import { NO_INTENT } from "./walker";
import { layerList, roomPlace } from "./place";
import { worldPlace } from "./world";

/**
 * a child who is put at a place where one comes in is not in the doorway of any door (or it would go through at once), and the walk through a door is the frame of the fog: it goes in at the
 * doorway, waits for the next place, and comes out at the paired door. (the file's name is the name of a first, short check; it is kept)
 */

const DONE = stateAt(20, ANNEX_IDS, true);

describe("The places where one comes in", () => {
  it("are in no doorway, in every room and every state of its layers, and in the world", async () => {
    for (const id of builtRooms()) {
      const module = await loadRoom(id);
      for (const { layers } of STATES) {
        const place = roomPlace(module, layers, DONE);
        for (const [name, s] of Object.entries(place.spawns)) expect(doorAt(place, s), `${id} ${name}`).toBeNull();
      }
    }
    const world = worldPlace({ picture: [], state: DONE });
    for (const [name, s] of Object.entries(world.spawns)) expect(doorAt(world, s), `world ${name}`).toBeNull();
  });
});

describe("A door", () => {
  it("is gone into when one walks into its doorway: the fog thickens in 0.3 of a second, the next place is waited for, and one comes out at the paired door with the fog clearing", async () => {
    const module = await loadRoom("vestibule");
    const layers = layerList({ always: true, set: true, finds: true });
    const hall = roomPlace(module, layers, DONE);
    const session = createSession(hall, "entry");
    const portal = hall.doors.find((d) => d.id === "portal");
    expect(portal?.state).toBe("open");
    // put the child in the doorway of the portal, as walking there does
    const z = portal ? (portal.zone.z0 + portal.zone.z1) / 2 : 0;
    session.walker.x = 0;
    session.walker.z = z;
    session.walker.floor = 0;
    advance(session, NO_INTENT, 0.016, false);
    expect(session.phase).toBe("in");
    expect(session.going).toEqual({ to: "throne", door: "portal" });
    for (let k = 0; k < 40; k++) advance(session, NO_INTENT, 0.016, false);
    expect(session.phase).toBe("wait");
    expect(session.fog).toBe(1);
    const throne = roomPlace(await loadRoom("throne"), layers, DONE);
    arrive(session, throne, "portal", false);
    expect(session.phase).toBe("out");
    for (let k = 0; k < 40; k++) advance(session, NO_INTENT, 0.016, false);
    expect(session.phase).toBe("walk");
    expect(session.fog).toBe(0);
    expect(session.place.id).toBe("throne");
  });

  it("is gone into at once and the fog is whole at once when the motion is less", async () => {
    const module = await loadRoom("vestibule");
    const hall = roomPlace(module, layerList({ always: true, set: true, finds: true }), DONE);
    const session = createSession(hall, "entry");
    const portal = hall.doors.find((d) => d.id === "portal");
    session.walker.z = portal ? (portal.zone.z0 + portal.zone.z1) / 2 : 0;
    session.walker.x = 0;
    advance(session, NO_INTENT, 0.016, true);
    expect(session.fog).toBe(1);
    arrive(session, hall, "entry", true);
    expect(session.phase).toBe("walk");
    expect(session.fog).toBe(0);
  });

  it("does not open when it is sealed: the child is told so once, and the picture over it is named", async () => {
    const module = await loadRoom("vestibule");
    const sealed = stateAt(20, ANNEX_IDS, false);
    const hall = roomPlace(module, layerList({ always: true, set: true, finds: true }), sealed);
    const door = hall.doors.find((d) => d.id === "niche-west");
    expect(door?.state).toBe("sealed");
    const session = createSession(hall, "entry");
    session.walker.x = door ? (door.zone.x0 + door.zone.x1) / 2 : 0;
    session.walker.z = door ? (door.zone.z0 + door.zone.z1) / 2 : 0;
    session.walker.floor = 0;
    advance(session, NO_INTENT, 0.016, false);
    expect(session.phase).toBe("walk");
    expect(session.said).toMatchObject({ id: "walk.sealed", picture: "kitchen-rabbits" });
    const left = session.said?.left;
    advance(session, NO_INTENT, 0.016, false);
    expect(session.said?.left).toBeLessThan(left ?? 0);
  });
});
