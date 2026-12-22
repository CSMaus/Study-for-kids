import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { ROOM_IDS, type RoomId } from "../ids";
import { STATES, WIDE_WAY, enteringIn, flickerIn, flickerSummary, onFloorOf, solidsIn, summary, walkReport } from "../kit/check";
import { recordRoom } from "../kit/builder";
import { Library } from "../kit/library";
import { skyOutlook } from "../kit/outlook";
import { realizeRoom } from "../kit/realize";
import { VIEW_NAMES, type RoomModule } from "../types";
import { ROOM_DATA, builtRooms, loadRoom } from "./registry";

/**
 * what every room of the castle is held to, and what the registry finds by itself: a room that has a folder is checked here with no line added. a room
 * names the pairs of things that are meant to touch in `allowed.ts` of its folder, as "a|b" in any order; the list is short.
 */

const rooms = import.meta.glob<{ room: RoomModule }>("./*/index.ts", { eager: true });
const allowedFiles = import.meta.glob<{ ENTERING: readonly string[] }>("./*/allowed.ts", { eager: true });

const idOf = (path: string): string => path.split("/")[1];
const modules = Object.entries(rooms).map(([path, m]) => ({ id: idOf(path), module: m.room }));
const allowed = (id: string): ReadonlySet<string> => new Set(allowedFiles[`./${id}/allowed.ts`]?.ENTERING ?? []);

/** the most things the screen is asked to draw for a room (90-ACCEPTANCE.md, section 7) */
const MOST_DRAWS = 260;
/** how near two places are called one, in blocks: a number that was worked out and the same number that was written differ by the last digit */
const NEAR = 0.001;

describe("The registry of rooms", () => {
  it("lists the folders that are rooms, by the names of the pack", () => {
    expect(modules.length).toBeGreaterThan(0);
    for (const { id } of modules) expect(ROOM_IDS as readonly string[], id).toContain(id);
    expect(builtRooms().map(String).sort()).toEqual(modules.map((m) => m.id).sort());
  });

  it("loads a room's drawing when it is asked for, and says so when there is none", async () => {
    for (const id of builtRooms()) expect((await loadRoom(id)).data).toBe(ROOM_DATA[id]);
    // a name with no folder is refused, whichever rooms are built
    await expect(loadRoom("no-such-room" as RoomId)).rejects.toThrow();
  });
});

describe.each(modules)("The room $id", ({ id, module }) => {
  const data = module.data;

  it("is the room its folder says, with a name, the cameras of the fly-round, and a place to stand for each door and for each link of a sign that has no doorway here", () => {
    expect(data.id).toBe(id);
    expect(data.name).toBe(`room.${id}`);
    expect(data.third).toBe(`view.${id}`);
    for (const view of VIEW_NAMES) expect(data.views[view], view).toBeDefined();
    for (const door of data.doors) expect(data.spawn[door.id], door.id).toBeDefined();
    const ways = new Set([...data.doors.map((d) => d.id), ...(data.signs ?? []).map((s) => s.door)]);
    expect(Object.keys(data.spawn).sort()).toEqual([...ways].sort());
  });

  it("has a set named by its chest, and no chest when it has no set", () => {
    expect(data.chests.length > 0).toBe(data.set !== null);
    for (const c of data.chests) expect(c.set).toBe(data.set);
  });

  it("has its seats, its chest, its finds, its doors and the place where one comes in on the floor", () => {
    const on = onFloorOf(data);
    for (const s of data.seats) expect(on(s.at[0], s.at[2]), `seat ${s.id}`).toBe(true);
    for (const c of data.chests) expect(on(c.at[0], c.at[2]), `chest ${c.id}`).toBe(true);
    for (const f of data.finds) expect(on(f.at[0], f.at[2]), `find ${f.id}`).toBe(true);
    for (const [door, spot] of Object.entries(data.spawn)) expect(on(spot.at[0], spot.at[2]), `spawn ${door}`).toBe(true);
  });

  it("records the chests, the windows and the lights its data names, and nothing else of the kinds", () => {
    const items = recordRoom(module).items;
    const chests = items.filter((i) => i.kind === "chest");
    expect(chests).toHaveLength(data.chests.length);
    const near = (a: number, b: number) => Math.abs(a - b) < NEAR;
    for (const c of data.chests) expect(chests.some((i) => i.kind === "chest" && near(i.at[0], c.at[0]) && near(i.at[2], c.at[2]) && i.turn === c.turn && i.hard === c.hard), c.id).toBe(true);
    const glass = items.filter((i) => i.kind === "window");
    expect(glass.map((g) => (g.kind === "window" ? g.spot : "")).sort()).toEqual(data.windows.map((w) => w.id).sort());
    for (const w of data.windows) {
      const g = glass.find((i) => i.kind === "window" && i.spot === w.id);
      expect(g && g.kind === "window" && [g.size[0], g.size[1]], w.id).toEqual([...w.size]);
      expect(g && g.kind === "window" && g.sill, w.id).toBe(w.sill);
    }
  });

  it("puts every solid inside the room or on its walls, and every piece in a layer", () => {
    const { w, h } = data.grid;
    for (const s of solidsIn(module, ["always", "set", "finds"])) {
      if (s.body.shape !== "box") continue;
      expect(s.body.min[0], s.part).toBeGreaterThanOrEqual(-w / 2 - 0.01);
      expect(s.body.max[0], s.part).toBeLessThanOrEqual(w / 2 + 0.01);
      expect(s.body.min[2], s.part).toBeGreaterThanOrEqual(-h / 2 - 0.01);
      expect(s.body.max[2], s.part).toBeLessThanOrEqual(h / 2 + 0.01);
    }
  });

  describe.each(STATES)("in the state $name", ({ layers }) => {
    it("has solids, none of them on the place where one comes in, and a way from there to every seat, chest, find and door", () => {
      const report = walkReport(module, layers);
      expect(report.solids).toBeGreaterThan(0);
      for (const s of report.spawns) {
        expect(s.taken, `near the place of ${s.door}`).toBe(0);
        expect(s.reached, `from the place of ${s.door}`).toBeGreaterThan(0);
      }
      expect(report.unreachable).toEqual([]);
      expect(report.pockets).toBe(0);
    });

    it(`has a way of 0.9 to every seat, chest, find and door (a walker that is ${WIDE_WAY} wide each side)`, () => {
      const report = walkReport(module, layers, WIDE_WAY);
      expect(report.unreachable).toEqual([]);
      for (const s of report.spawns) expect(s.reached, s.door).toBeGreaterThan(0);
    });

    it("has no faces that shimmer: none look one way, lie within 0.01 of one plane and share more than 0.05 of area", () => {
      expect(flickerSummary(flickerIn(module, layers))).toEqual([]);
    });

    it("has no solids of different things that enter one another deeper than 0.02, but the pairs its folder names", () => {
      expect(summary(enteringIn(module, layers, allowed(id)))).toEqual([]);
    });
  });

  it("names only the pairs that do enter one another", () => {
    const meant = [...allowed(id)];
    const found = new Set<string>();
    for (const { layers } of STATES) for (const e of enteringIn(module, layers, new Set())) found.add(`${e.first}|${e.second}`).add(`${e.second}|${e.first}`);
    for (const pair of meant) expect(found.has(pair), pair).toBe(true);
  });

  describe("drawn", () => {
    it("is made into groups of the three layers, and asks the screen for no more than 260 things", () => {
      const lib = new Library();
      const scene = realizeRoom(module, lib, skyOutlook(lib));
      expect(scene.root.children.length).toBeGreaterThanOrEqual(3);
      expect(scene.draws()).toBeLessThanOrEqual(MOST_DRAWS);
      expect(scene.draws()).toBeGreaterThan(10);
      // the batches of boxes are few: one for each material and repeat, not one for each box
      let meshes = 0;
      scene.root.traverse((o) => {
        if ((o as THREE.InstancedMesh).isInstancedMesh) meshes++;
      });
      expect(meshes).toBeLessThan(recordRoom(module).items.length / 4);
      scene.dispose();
      lib.dispose();
    });

    it("shows and takes away its layers, hides the wall the camera is beyond, and shows every wall to a walker", () => {
      const lib = new Library();
      const scene = realizeRoom(module, lib, skyOutlook(lib));
      const camera = new THREE.PerspectiveCamera();
      const tick = { time: 0, dt: 0.016, still: false, night: 0 };
      scene.setLayers({ always: true, set: false, finds: false });
      const bare = scene.draws();
      scene.setLayers({ always: true, set: true, finds: true });
      const full = scene.draws();
      expect(full).toBeGreaterThanOrEqual(bare);
      const { w, h } = data.grid;
      // far to the south of the room: the south wall is hidden, the north wall is shown
      camera.position.set(0, 10, h);
      scene.update(tick, camera);
      const south = scene.draws();
      camera.position.set(0, 10, 0);
      scene.update(tick, camera);
      const middle = scene.draws();
      expect(south).toBeLessThan(middle);
      camera.position.set(w, 10, h);
      scene.update(tick, camera, { cut: false });
      expect(scene.draws()).toBe(middle);
      scene.dispose();
      lib.dispose();
    });
  });
});
