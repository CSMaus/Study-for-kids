import { describe, expect, it } from "vitest";
import { makeRng } from "@/world/rng";
import { ANNEX_IDS, CHEST_ROOMS, DOOR_IDS, LINKS, ROOM_IDS, ROOM_STAGE, STAGE_IDS, type DoorId, type RoomId } from "../ids";
import { walkReport, type WalkReport } from "../kit/check";
import { PLAN, STEPS } from "../plan/plan";
import { REVEALS, apply, cursorOf, seriesOf } from "../plan/series";
import { settingOf } from "../plan/setting";
import type { CastleState, Layer, RoomModule } from "../types";
import { roomOpen, sealedIn } from "../walk/access";
import { joinCastle, joinRecords, replaceRecord } from "./join";
import { MAP_COLUMNS, MAP_LINKS, MAP_PLACES, MAP_ROWS, centreOf, linksOf, mapOf } from "./map";
import { RAIL_PAIRS, built, fresh, keep, kept as readBridge, lay, layRamp, putDown, railsOf, rampBuilt, rampOf, record, setRail, take, type Bridge } from "../burrow/hall/bridge";
import { OPENINGS, SEALED_DOORS, bridgeOf, burrowChestOpen, chestShut, doorPassable, doorSealed, findIn, isOpen, layersOf, open, openBurrowChest, openChest, roomBuilt, unsealDoor, withBridge } from "./rules";
import { CASTLE_VERSION, DRAGON_PLACES, castleOf, emptyCastle, isEmptyCastle, isNewerRecord, parseCastle, settled } from "./shape";

/**
 * the state of the castle: how it is read and kept, how two are joined, what each opening does and what it leaves whole (the rooms can still be walked in every state of the layers, in any order
 * of the openings), what the small map shows for it, and what a change of the number of steps leaves of it. the random cases are made from seeds, a thousand of them.
 */

const SEEDS = 1000;
const rooms = import.meta.glob<{ room: RoomModule }>("../rooms/*/index.ts", { eager: true });
const MODULES = Object.fromEntries(Object.entries(rooms).map(([path, m]) => [path.split("/")[2], m.room])) as Record<RoomId, RoomModule>;

const pick = <T>(rng: () => number, list: readonly T[]): T => list[Math.floor(rng() * list.length)];
const some = <T extends string>(rng: () => number, all: readonly T[]): T[] => all.filter(() => rng() < 0.5);

/** a state of the castle that is made of a seed in any way at all: any stages, annexes, openings and place of the dragon, a chest in a room that is not built, a dragon that is built and away */
function wildState(seed: number): CastleState {
  const rng = makeRng(seed);
  return {
    version: CASTLE_VERSION,
    built: some(rng, STAGE_IDS),
    annexes: some(rng, ANNEX_IDS),
    unsealed: some(rng, DOOR_IDS),
    chests: some(rng, CHEST_ROOMS),
    finds: some(rng, CHEST_ROOMS),
    dragonAt: pick(rng, DRAGON_PLACES),
  };
}

/** a state of the castle made of a seed that the game can make: any stages, annexes and place of the dragon, and openings only where their rooms are built */
const randomState = (seed: number): CastleState => settled(wildState(seed));

/** whether a state is one that a child can have made, by the rules of the item as they are written (and not by the code that settles): the checks of a thousand seeds below hold every state to it */
function reachable(state: CastleState): string[] {
  const bad: string[] = [];
  const staged = (room: RoomId): boolean => state.built.includes(ROOM_STAGE[room]);
  for (const room of state.chests) if (!staged(room)) bad.push(`chest of ${room}, which is not built`);
  for (const room of state.finds) if (!staged(room)) bad.push(`finds of ${room}, which is not built`);
  for (const door of state.unsealed) {
    const { from, to } = LINKS[door];
    if (!LINKS[door].sealed) bad.push(`seal off the door ${door}, which has none`);
    if (!staged(to) || (from !== "outside" && !staged(from))) bad.push(`seal off the door ${door}, before its stage`);
  }
  if (state.built.includes("dragon") && state.dragonAt === "away") bad.push("the dragon is built and away");
  if (!state.built.includes("dragon") && state.dragonAt !== "away") bad.push("the dragon is away from nowhere");
  return bad;
}

const seeds = Array.from({ length: SEEDS }, (_, i) => i + 1);
const BUILT_ALL: CastleState = { ...emptyCastle(), built: [...STAGE_IDS], dragonAt: "nest" };
const OPEN_ALL: CastleState = { ...BUILT_ALL, annexes: [...ANNEX_IDS], unsealed: [...SEALED_DOORS], chests: [...CHEST_ROOMS], finds: [...CHEST_ROOMS] };

const layerNames = (state: CastleState, room: RoomId): Layer[] => (["always", "set", "finds"] as const).filter((layer) => layersOf(state, room)[layer]);

const reports = new Map<string, WalkReport>();
function walked(room: RoomId, layers: readonly Layer[]): WalkReport {
  const key = `${room} ${layers.join()}`;
  let report = reports.get(key);
  if (!report) {
    report = walkReport(MODULES[room], layers);
    reports.set(key, report);
  }
  return report;
}

/** every room can still be walked in the state: a way from where one comes in to every seat, chest, find and door, no pocket, nothing on the place where one comes in */
function passage(state: CastleState): string[] {
  const bad: string[] = [];
  for (const room of ROOM_IDS) {
    const report = walked(room, layerNames(state, room));
    if (report.solids === 0) bad.push(`${room}: no solids`);
    for (const spawn of report.spawns) if (spawn.taken !== 0 || spawn.reached === 0) bad.push(`${room}: the place of ${spawn.door} is taken or shut in`);
    for (const lost of report.unreachable) bad.push(`${room}: ${lost}`);
    if (report.pockets !== 0) bad.push(`${room}: pockets`);
  }
  return bad;
}

describe("The record of the castle", () => {
  it("reads back as it was written, in the one order of its lists", () => {
    for (const seed of seeds) {
      const state = randomState(seed);
      const text = JSON.stringify(state);
      expect(parseCastle(JSON.parse(text))).toEqual(state);
      expect(JSON.stringify(parseCastle(JSON.parse(text)))).toBe(text);
    }
  });

  it("reads a record that is not one as no castle, and never throws", () => {
    const wrong: unknown[] = [undefined, null, 0, 1, "", "castle", [], [1], {}, { version: 1 }, { version: 2 }, { version: "1" }, { ...emptyCastle(), version: 0 }, { ...emptyCastle(), built: "moat" }, { ...emptyCastle(), chests: { library: true } }, { ...emptyCastle(), finds: null }, { ...emptyCastle(), annexes: 3 }, { ...emptyCastle(), unsealed: undefined }];
    for (const raw of wrong) expect(parseCastle(raw), JSON.stringify(raw)).toBeNull();
  });

  it("drops an id it does not know, makes the dragon away until it is built, and reads the rest", () => {
    const read = parseCastle({ ...emptyCastle(), built: ["walls", "moat", "no-such-stage", 7, null, "vestibule", "library"], chests: ["library", "library", "vestibule", "attic"], dragonAt: "meadow" });
    expect(read?.built).toEqual(["moat", "walls", "vestibule", "library"]);
    expect(read?.chests).toEqual(["library"]);
    expect(read?.dragonAt).toBe("away");
    // a dragon that is built and put nowhere, or away, is at the nest, where the game puts it when its stage is built
    expect(parseCastle({ ...emptyCastle(), built: ["dragon"], dragonAt: "sky" })?.dragonAt).toBe("nest");
    expect(parseCastle({ ...emptyCastle(), built: ["dragon"], dragonAt: "away" })?.dragonAt).toBe("nest");
    expect(parseCastle({ ...emptyCastle(), built: ["dragon"], dragonAt: "meadow" })?.dragonAt).toBe("meadow");
  });

  it("is a state that the game can make after a read and after a join, whatever was in the record or the two records (a thousand seeds)", () => {
    for (const seed of seeds) {
      const raw = wildState(seed);
      const read = parseCastle(JSON.parse(JSON.stringify(raw))) as CastleState;
      expect(reachable(read), `read ${seed}`).toEqual([]);
      const other = parseCastle(wildState(seed + SEEDS)) as CastleState;
      for (const joined of [joinCastle(read, other), joinCastle(raw, wildState(seed + 2 * SEEDS)), joinRecords(raw, wildState(seed + 3 * SEEDS)) as CastleState]) {
        expect(reachable(joined), `joined ${seed}`).toEqual([]);
        // settling a state that is settled changes nothing, and gives it back as it is
        expect(settled(joined)).toBe(joined);
      }
      // what is kept of a record is a state the join can take: its chests, finds and seals are those of rooms that its own stages built
      expect(parseCastle(read)).toEqual(read);
    }
  });

  it("takes a chest, finds or a seal off that stand in a room that is not built, and keeps those that stand in one that is", () => {
    const read = parseCastle({ ...emptyCastle(), built: ["moat", "vestibule", "library"], chests: ["library", "kitchen"], finds: ["throne", "library"], unsealed: ["niche-east", "niche-west", "entry"] });
    expect(read?.chests).toEqual(["library"]);
    expect(read?.finds).toEqual(["library"]);
    expect(read?.unsealed).toEqual(["niche-east"]);
  });

  it("says a record of a later version is newer, and not an older one, and not a broken one", () => {
    expect(isNewerRecord({ version: CASTLE_VERSION + 1 })).toBe(true);
    expect(isNewerRecord(emptyCastle())).toBe(false);
    expect(isNewerRecord("x")).toBe(false);
    expect(isNewerRecord(null)).toBe(false);
  });

  it("holds nothing of the child: only the version, the lists of ids and the place of the dragon", () => {
    expect(Object.keys(randomState(7)).sort()).toEqual(["annexes", "built", "chests", "dragonAt", "finds", "unsealed", "version"]);
    expect(isEmptyCastle(emptyCastle())).toBe(true);
    expect(isEmptyCastle(openChest(emptyCastle(), "library"))).toBe(false);
  });
});

describe("The join of two states", () => {
  it("is the union of what each holds, whatever the order and however many times", () => {
    for (const seed of seeds) {
      const a = randomState(seed);
      const b = randomState(seed + SEEDS);
      const c = randomState(seed + 2 * SEEDS);
      const ab = joinCastle(a, b);
      expect(ab).toEqual(joinCastle(b, a));
      expect(joinCastle(ab, ab)).toEqual(ab);
      expect(joinCastle(a, a)).toEqual(a);
      expect(joinCastle(joinCastle(a, b), c)).toEqual(joinCastle(a, joinCastle(b, c)));
      for (const list of ["built", "annexes", "unsealed", "chests", "finds"] as const) {
        for (const id of [...a[list], ...b[list]]) expect((ab[list] as readonly string[]).includes(id), `${list} ${id}`).toBe(true);
        expect(ab[list].length).toBeLessThanOrEqual(a[list].length + b[list].length);
      }
      expect(parseCastle(ab)).toEqual(ab);
    }
  });

  it("does not close what is open nor unbuild what is built: the join of a state with any other holds all of it", () => {
    for (const seed of seeds) {
      const a = randomState(seed);
      const joined = joinCastle(a, randomState(seed * 3));
      expect(a.built.every((id) => joined.built.includes(id))).toBe(true);
      expect(OPENINGS.filter((opening) => isOpen(a, opening)).every((opening) => isOpen(joined, opening))).toBe(true);
    }
  });

  it("puts the dragon where the further of the two has it, and away when it is not built", () => {
    const built = { ...emptyCastle(), built: ["dragon" as const] };
    const nest = { ...built, dragonAt: "nest" as const };
    const meadow = { ...built, dragonAt: "meadow" as const };
    expect(joinCastle(nest, meadow).dragonAt).toBe("meadow");
    expect(joinCastle(meadow, nest).dragonAt).toBe("meadow");
    expect(joinCastle(nest, built).dragonAt).toBe("nest");
    // the stage that holds the dragon is in neither: the dragon is away
    expect(joinCastle(emptyCastle(), emptyCastle()).dragonAt).toBe("away");
  });

  it("joins two records as the store does: a record that cannot be read gives way, and a newer one is kept as it is", () => {
    const a = openChest({ ...emptyCastle(), built: ["moat", "vestibule", "library"] }, "library");
    const b = findIn({ ...emptyCastle(), built: ["moat", "hall-roof"] }, "throne");
    expect(joinRecords(a, b)).toEqual(joinCastle(a, b));
    expect(joinRecords("broken", b)).toEqual(b);
    expect(joinRecords(a, { version: 9 })).toEqual(a);
    expect(joinRecords(undefined, b)).toEqual(b);
    const newer = { version: CASTLE_VERSION + 1, built: ["everything"] };
    expect(joinRecords(newer, b)).toBe(newer);
    expect(replaceRecord(newer, b)).toBe(newer);
    expect(replaceRecord(a, b)).toBe(b);
    expect(joinRecords(5, "also broken")).toBe("also broken");
  });
});

describe("The openings", () => {
  it("are eighteen: four seals, seven chests, seven finds", () => {
    expect(OPENINGS).toHaveLength(SEALED_DOORS.length + 2 * CHEST_ROOMS.length);
    expect(SEALED_DOORS).toEqual(["niche-west", "niche-east", "hall-west", "hall-east"]);
    expect(OPENINGS).toHaveLength(18);
  });

  it("each open by themselves, and repeated or in another order give the same state: each changes its own list and no other", () => {
    for (const opening of OPENINGS) {
      const once = open(emptyCastle(), opening);
      expect(isOpen(once, opening)).toBe(true);
      expect(open(once, opening)).toEqual(once);
      for (const other of OPENINGS) if (other !== opening) expect(isOpen(once, other), `${JSON.stringify(opening)} opens ${JSON.stringify(other)}`).toBe(false);
      const lists = (["built", "annexes", "unsealed", "chests", "finds"] as const).filter((list) => once[list].length > 0);
      expect(lists).toEqual([opening.kind === "door" ? "unsealed" : opening.kind === "chest" ? "chests" : "finds"]);
    }
  });

  it("do not need each other: the finds without the chest, the chest without the finds, a seal with nothing built", () => {
    expect(layersOf(findIn(emptyCastle(), "library"), "library")).toEqual({ always: true, set: false, finds: true });
    expect(layersOf(openChest(emptyCastle(), "library"), "library")).toEqual({ always: true, set: true, finds: false });
    expect(doorSealed(unsealDoor(emptyCastle(), "niche-west"), "niche-west")).toBe(false);
  });

  it("leave a room with no chest, and a door that was never sealed, as they are", () => {
    for (const room of ["vestibule", "nest"] as const) {
      expect(openChest(emptyCastle(), room)).toEqual(emptyCastle());
      expect(findIn(emptyCastle(), room)).toEqual(emptyCastle());
      expect(layersOf(emptyCastle(), room)).toEqual({ always: true, set: true, finds: true });
      expect(chestShut(emptyCastle(), room)).toBe(false);
    }
    for (const door of DOOR_IDS.filter((id) => !LINKS[id].sealed)) expect(unsealDoor(emptyCastle(), door)).toEqual(emptyCastle());
  });

  it("show a diamond over each chest that is shut, and none over a chest that is open", () => {
    for (const room of CHEST_ROOMS) {
      expect(chestShut(emptyCastle(), room)).toBe(true);
      expect(chestShut(openChest(emptyCastle(), room), room)).toBe(false);
    }
  });

  it("leave every room walkable in every state of its layers, found without the set too, in any order of the openings (a thousand orders)", () => {
    // the four combinations of the layers of each room, including the finds with no set, which the checks of a room do not take
    expect(passage(emptyCastle())).toEqual([]);
    expect(passage(OPEN_ALL)).toEqual([]);
    for (const room of CHEST_ROOMS) {
      for (const layers of [["always"], ["always", "set"], ["always", "finds"], ["always", "set", "finds"]] as const) {
        const report = walked(room, layers);
        expect(report.unreachable, `${room} ${layers.join()}`).toEqual([]);
        expect(report.pockets, `${room} ${layers.join()}`).toBe(0);
      }
    }
    for (const seed of seeds) {
      const rng = makeRng(seed);
      const order = [...OPENINGS].sort(() => rng() - 0.5);
      let state = randomState(seed);
      for (const opening of order) {
        const before = state;
        state = open(state, opening);
        // a thing that was open stays open, and the opening made is made
        expect(isOpen(state, opening)).toBe(true);
        expect(OPENINGS.filter((o) => isOpen(before, o)).every((o) => isOpen(state, o))).toBe(true);
        expect(passage(state), `seed ${seed}`).toEqual([]);
      }
      expect(OPENINGS.every((opening) => isOpen(state, opening))).toBe(true);
      // the end is the same in every order
      expect(state.unsealed).toEqual(joinCastle(state, OPEN_ALL).unsealed);
      expect(state.chests).toEqual([...CHEST_ROOMS]);
      expect(state.finds).toEqual([...CHEST_ROOMS]);
    }
  });
});

describe("What a state says of the rooms and the doors", () => {
  it("agrees with what the page of the building and the walk already say, for every state and room", () => {
    for (const seed of seeds) {
      const state = randomState(seed);
      for (const room of ROOM_IDS) {
        expect(roomBuilt(state, room), `${room}`).toBe(roomOpen(room, state));
        const modules = MODULES[room];
        const setting = settingOf(state, modules.data);
        expect(layersOf(state, room), `${room}`).toEqual(setting.layers);
        for (const door of modules.data.doors) if (door.sealed) expect(setting.sealed[door.id], `${room} ${door.id}`).toBe(doorSealed(state, door.id));
      }
      for (const door of DOOR_IDS) expect(doorSealed(state, door)).toBe(sealedIn(door, state));
    }
  });

  it("lets a door be walked through only when both its sides are built and its seal is not on", () => {
    for (const seed of seeds) {
      const state = randomState(seed);
      for (const door of DOOR_IDS) {
        const { from, to } = LINKS[door];
        const sides = (from === "outside" || roomBuilt(state, from)) && roomBuilt(state, to);
        expect(doorPassable(state, door), `${door}`).toBe(sides && !(LINKS[door].sealed && !state.unsealed.includes(door)));
      }
    }
    // a sealed door is shut when both sides stand, and opens with its seal; a seal off does not open a door whose room is not there
    expect(doorPassable(BUILT_ALL, "niche-west")).toBe(false);
    expect(doorPassable(unsealDoor(BUILT_ALL, "niche-west"), "niche-west")).toBe(true);
    expect(doorPassable(unsealDoor(emptyCastle(), "niche-west"), "niche-west")).toBe(false);
    expect(doorPassable(BUILT_ALL, "gallery-west")).toBe(true);
  });

  it("opens the doors of the two annexes in the throne room with their annexes, as the series does", () => {
    for (const annex of ANNEX_IDS.filter((id) => id !== "gardens")) {
      const door = DOOR_IDS.find((id) => LINKS[id].annex === annex) as DoorId;
      expect(doorPassable(BUILT_ALL, door)).toBe(false);
      const item = REVEALS.find((reveal) => reveal.kind === "annex" && reveal.id === annex);
      expect(item).toBeDefined();
      expect(doorPassable(apply(BUILT_ALL, item!), door)).toBe(true);
    }
  });
});

describe("The small map", () => {
  const hard = (room: RoomId): boolean => room === "tower";

  it("shows no room when nothing is built", () => {
    expect(mapOf(emptyCastle(), null, hard)).toEqual([]);
    expect(linksOf(mapOf(emptyCastle(), null, hard))).toEqual([]);
  });

  it("shows every room when all is built and nothing is opened: the four sealed ones shut with a lock, the rest open, a diamond over each chest that can be reached", () => {
    const map = mapOf(BUILT_ALL, null, hard);
    expect(map.map((r) => r.room).sort()).toEqual([...ROOM_IDS].sort());
    expect(map.filter((r) => r.status === "locked").map((r) => r.room).sort()).toEqual(["greenhouse", "kitchen", "library", "tower"]);
    const marks = Object.fromEntries(map.map((r) => [r.room, r.chest]));
    expect(marks).toEqual({ throne: "shut", bedroom: "shut", music: "shut", vestibule: "none", nest: "none", library: "none", kitchen: "none", greenhouse: "none", tower: "none" });
    expect(map.some((r) => r.found)).toBe(false);
    expect(linksOf(map)).toHaveLength(MAP_LINKS.length);
  });

  it("shows a hard chest as hard, a chest that is open as done, and the finds that are found", () => {
    const state = { ...OPEN_ALL, chests: ["library" as const, "throne" as const], finds: ["kitchen" as const] };
    const map = Object.fromEntries(mapOf(state, "library", hard).map((r) => [r.room, r]));
    expect(map.library.chest).toBe("done");
    expect(map.throne.chest).toBe("done");
    expect(map.tower.chest).toBe("hard");
    expect(map.music.chest).toBe("shut");
    expect(map.kitchen.found).toBe(true);
    expect(map.library.found).toBe(false);
    expect(Object.values(map).filter((r) => r.here).map((r) => r.room)).toEqual(["library"]);
  });

  it("shows every chest and find done when all is opened, and every room open", () => {
    const map = mapOf(OPEN_ALL, "throne", hard);
    expect(map.every((r) => r.status === "open")).toBe(true);
    for (const r of map) {
      expect(r.chest).toBe(CHEST_ROOMS.includes(r.room) ? "done" : "none");
      expect(r.found).toBe(CHEST_ROOMS.includes(r.room));
    }
  });

  it("shows a room only once its stage is built, and draws a door only between two rooms that are shown", () => {
    for (const seed of seeds) {
      const state = randomState(seed);
      const map = mapOf(state, null, hard);
      expect(map.map((r) => r.room).sort()).toEqual(ROOM_IDS.filter((room) => state.built.includes(ROOM_STAGE[room])).sort());
      for (const link of linksOf(map)) {
        expect(map.some((r) => r.room === link.from)).toBe(true);
        expect(map.some((r) => r.room === link.to)).toBe(true);
      }
    }
  });

  it("shows the library with a mark of its open chest after the chest is opened, written and read again (the question of the task)", () => {
    const written = JSON.stringify(openChest(BUILT_ALL, "library"));
    const read = parseCastle(JSON.parse(written)) as CastleState;
    expect(layersOf(read, "library")).toEqual({ always: true, set: true, finds: false });
    expect(chestShut(read, "library")).toBe(false);
    const library = mapOf(read, null, hard).find((r) => r.room === "library");
    // the room is still shut by its seal: the mark of the chest is on open rooms, so it comes when the seal is off
    expect(library?.status).toBe("locked");
    const opened = mapOf(unsealDoor(read, "niche-east"), null, hard).find((r) => r.room === "library");
    expect(opened?.status).toBe("open");
    expect(opened?.chest).toBe("done");
  });

  it("places each room once, on the grid, with no two on the same cells, and the links are between the rooms of the plan", () => {
    expect(MAP_PLACES.map((p) => p.room).sort()).toEqual([...ROOM_IDS].sort());
    const taken = new Set<string>();
    for (const place of MAP_PLACES) {
      expect(place.col).toBeGreaterThanOrEqual(1);
      expect(place.col + place.span - 1).toBeLessThanOrEqual(MAP_COLUMNS.length);
      expect(place.row).toBeGreaterThanOrEqual(1);
      expect(place.row).toBeLessThanOrEqual(MAP_ROWS);
      for (let col = place.col; col < place.col + place.span; col++) {
        expect(taken.has(`${col} ${place.row}`), place.room).toBe(false);
        taken.add(`${col} ${place.row}`);
      }
      const centre = centreOf(place);
      expect(centre.x).toBeGreaterThan(0);
      expect(centre.x).toBeLessThan(1);
      expect(centre.y).toBeGreaterThan(0);
      expect(centre.y).toBeLessThan(1);
    }
    // the sides of the world are those of the castle: the greenhouse west of the throne room, the star tower east of it, the gate side below
    const at = (room: RoomId) => centreOf(MAP_PLACES.find((p) => p.room === room)!);
    expect(at("greenhouse").x).toBeLessThan(at("throne").x);
    expect(at("tower").x).toBeGreaterThan(at("throne").x);
    expect(at("kitchen").x).toBeLessThan(at("vestibule").x);
    expect(at("library").x).toBeGreaterThan(at("vestibule").x);
    expect(at("throne").y).toBeLessThan(at("vestibule").y);
    expect(at("bedroom").x).toBeLessThan(at("music").x);
    expect(MAP_LINKS).toHaveLength(Object.values(LINKS).filter((l) => l.from !== "outside").length);
  });
});

describe("A change of the number of steps", () => {
  const first = (n: number): CastleState => ({ ...emptyCastle(), built: STAGE_IDS.slice(0, n) });

  it("leaves what is built built and makes the first step with a stage that is not built the current one, for every two numbers of steps", () => {
    for (let was = STEPS.least; was <= STEPS.most; was++) {
      const items = seriesOf(PLAN, was);
      let state = emptyCastle();
      for (let i = 0; i <= items.length; i++) {
        for (let now = STEPS.least; now <= STEPS.most; now++) {
          const other = seriesOf(PLAN, now);
          const at = cursorOf(other, state);
          const built = state.built.length;
          if (state.annexes.length === 0 && state.unsealed.length === 0 && state.chests.length === 0 && state.finds.length === 0 && built < STAGE_IDS.length) {
            const step = other[at];
            expect(step.kind, `${was} then ${now}, ${built} built`).toBe("step");
            if (step.kind === "step") {
              expect(step.stages, `${was} then ${now}, ${built} built`).toContain(STAGE_IDS[built]);
              for (const stage of other.slice(0, at).flatMap((item) => (item.kind === "step" ? item.stages : []))) expect(state.built).toContain(stage);
            }
          }
        }
        if (i < items.length) state = apply(state, items[i]);
      }
      expect(state.built).toEqual([...STAGE_IDS]);
    }
  });

  it("keeps six stages built when the plan of twenty steps is changed to twelve, and the current step is the one of the seventh stage", () => {
    const six = first(6);
    const twelve = seriesOf(PLAN, 12);
    const current = twelve[cursorOf(twelve, six)];
    expect(six.built).toEqual(["moat", "wall-front", "walls", "towers-front", "towers-back", "gate-towers"]);
    expect(current.kind).toBe("step");
    expect(current.kind === "step" && current.stages).toContain("hall-walls");
    // read again after being kept: the same six
    expect(parseCastle(JSON.parse(JSON.stringify(six)))?.built).toEqual(six.built);
  });
});

describe("The riddle of the burrow's bridge in the record", () => {
  const laidOn = (b: Bridge, board: number): Bridge => (lay(take(b, board) as Bridge) as { next: Bridge }).next;
  const BRIDGE = laidOn(laidOn(laidOn(fresh(), 0), 4), 2);
  const again = (state: CastleState): CastleState => parseCastle(JSON.parse(JSON.stringify(state))) as CastleState;

  it("is the fresh one in a record that was written before the field was: the old record is read whole, and is written as it was", () => {
    const old = openChest({ ...emptyCastle(), built: ["moat", "vestibule", "library"] }, "library");
    const read = again(old);
    expect(read).toEqual(old);
    expect("burrow" in read).toBe(false);
    expect(bridgeOf(read)).toEqual(fresh());
    // the riddle as one finds it is not written: the state is the very same
    expect(withBridge(old, fresh())).toBe(old);
    expect(isEmptyCastle(withBridge(emptyCastle(), fresh()))).toBe(true);
  });

  it("is the fresh one when the field holds what is no riddle, and the rest of the record is read", () => {
    const base = openChest({ ...emptyCastle(), built: ["moat", "vestibule", "library"] }, "library");
    const half = keep(laidOn(fresh(), 1));
    const wrong: unknown[] = [null, 7, "bridge", [], {}, { version: 1 }, { version: 1, bridge: 5 }, { version: 1, bridge: "" }, { version: 1, bridge: "{}" }, { version: 1, bridge: "not json" }, { version: 2, bridge: half }, { version: 1, bridge: JSON.stringify({ held: null, laid: [0, 0, 1, 2, 3, 4], lying: {} }) }, { version: 1, bridge: JSON.stringify({ held: null, laid: [1, 2, 3], lying: { 0: { x: "a", z: 1, yaw: 0 }, 4: null } }) }];
    for (const burrow of wrong) {
      const read = parseCastle({ ...base, burrow });
      expect(read, JSON.stringify(burrow)).toEqual(base);
      expect(bridgeOf(read as CastleState)).toEqual(fresh());
    }
  });

  it("keeps a built bridge through a write and a read, and boards that were only moved too; a board left on the shoulder lies where it lay at first", () => {
    expect(built(BRIDGE)).toBe(true);
    const kept = again(withBridge(emptyCastle(), BRIDGE));
    expect(bridgeOf(kept)).toEqual(BRIDGE);
    expect(record(bridgeOf(kept))).toBe("1 + 2 + 4 = 7");
    expect(isEmptyCastle(kept)).toBe(false);
    // the same riddle is the same text, so a state read again is the state
    expect(JSON.stringify(again(kept))).toBe(JSON.stringify(kept));
    const moved = putDown(take(laidOn(fresh(), 1), 0) as Bridge, { x: 1, z: 10, yaw: 90 }) as Bridge;
    expect(bridgeOf(again(withBridge(emptyCastle(), moved)))).toEqual(moved);
    const carried = take(moved, 2) as Bridge;
    expect(bridgeOf(again(withBridge(emptyCastle(), carried)))).toEqual({ ...moved, held: null });
  });

  it("keeps the chest on the ledge as a part of its own: shut in every older record, open for good once it is opened, through a board moved, a save read again and a join of either order", () => {
    const again = (state: CastleState): CastleState => castleOf(JSON.parse(JSON.stringify(state)));
    const shut = withBridge(emptyCastle(), BRIDGE);
    expect([burrowChestOpen(emptyCastle()), burrowChestOpen(again(shut)), "chest" in (again(shut).burrow ?? {})]).toEqual([false, false, false]);
    for (const state of [emptyCastle(), shut]) {
      const open = openBurrowChest(state);
      expect(burrowChestOpen(open)).toBe(true);
      expect(again(open)).toEqual(open);
      expect(openBurrowChest(open)).toBe(open);
      expect(bridgeOf(open)).toEqual(bridgeOf(state));
      // a board moved after that, and all of them put back as they were found, leave it open
      for (const riddle of [BRIDGE, fresh()]) expect(burrowChestOpen(again(withBridge(open, riddle)))).toBe(true);
      for (const [x, y] of [[open, shut], [shut, open], [open, emptyCastle()], [emptyCastle(), open]]) expect(burrowChestOpen(joinCastle(x, y))).toBe(true);
    }
    for (const chest of [{ version: 2, open: true }, { version: 1, open: 1 }, { version: 1 }, true]) expect(burrowChestOpen(again({ ...shut, burrow: { ...shut.burrow, chest } } as unknown as CastleState)), JSON.stringify(chest)).toBe(false);
  });

  it("keeps the ramp to the ledge as a part of its own: a record written before there was a ramp is read as it was, with no ramp; the boards of the ramp are written and read; a part that is no ramp of these boards is no riddle; a whole ramp stands in a join", () => {
    const up = (b: Bridge, board: number): Bridge => (layRamp(take(b, board) as Bridge) as { next: Bridge }).next;
    // (a record written before there was a ramp: the very text it had, read as it was and written as it was)
    const oldText = JSON.stringify({ ...emptyCastle(), burrow: { version: 1, bridge: keep(BRIDGE) } });
    const old = parseCastle(JSON.parse(oldText)) as CastleState;
    expect(JSON.stringify(old)).toBe(oldText);
    expect([rampOf(bridgeOf(old)), built(bridgeOf(old)), "ramp" in (old.burrow ?? {})]).toEqual([[], true, false]);
    expect(withBridge(old, BRIDGE)).toBe(old);
    // one board in the ramp, then both: each written beside the text of the bridge, which has no ramp in it
    const [one, whole] = [up(BRIDGE, 1), up(up(BRIDGE, 1), 3)];
    expect(rampBuilt(whole)).toBe(true);
    for (const riddle of [one, whole]) {
      const state = again(withBridge(old, riddle));
      expect(state.burrow?.ramp).toEqual({ version: 1, laid: riddle.ramp });
      expect(state.burrow?.bridge.includes("ramp")).toBe(false);
      expect(bridgeOf(state)).toEqual(riddle);
      expect(JSON.stringify(again(state))).toBe(JSON.stringify(state));
      expect(withBridge(state, riddle)).toBe(state);
    }
    // the last board taken off again is written: the ramp's part is gone
    expect(again(withBridge(withBridge(old, one), BRIDGE))).toEqual(old);
    // a ramp of another number of version is no ramp: its boards are nowhere, so the riddle is the fresh one; so is one that is no row of these boards
    const kept = withBridge(old, one);
    for (const ramp of [{ version: 2, laid: [1] }, { version: 1, laid: [0] }, { version: 1, laid: "1" }, { version: 1 }, 5]) expect(bridgeOf(again({ ...kept, burrow: { ...kept.burrow, ramp } } as unknown as CastleState)), JSON.stringify(ramp)).toEqual(fresh());
    // a whole ramp stays whole whatever the order of a join; of two that are not whole the second stands
    const [a, b, bare] = [withBridge(old, whole), withBridge(old, one), old];
    for (const [x, y] of [[a, b], [b, a], [a, bare], [bare, a]]) expect(rampBuilt(bridgeOf(joinCastle(x, y)))).toBe(true);
    expect(rampOf(bridgeOf(joinCastle(b, bare)))).toEqual([]);
    expect(rampOf(bridgeOf(joinCastle(bare, b)))).toEqual([1]);
  });

  it("keeps the railing of the built bridge with it: how many pairs stand is written and read, a record with none of it is a bridge with no railing, what is no count is none, and of two built bridges the one with more railing stands", () => {
    const railed = (n: number): Bridge => Array.from({ length: n }).reduce<Bridge>((b) => setRail(b) as Bridge, BRIDGE);
    // (a record written before there was a railing: read as it was, and written as it was)
    const old = withBridge(emptyCastle(), BRIDGE);
    expect(old.burrow?.bridge.includes("rails")).toBe(false);
    expect(railsOf(bridgeOf(again(old)))).toBe(0);
    for (const n of [1, 3, RAIL_PAIRS]) {
      const back = again(withBridge(emptyCastle(), railed(n)));
      expect(railsOf(bridgeOf(back)), `${n} pairs`).toBe(n);
      expect(bridgeOf(back)).toEqual(railed(n));
      expect(JSON.stringify(again(back))).toBe(JSON.stringify(back));
    }
    // no pair is set past the last, and none on a bridge that is not built
    expect(setRail(railed(RAIL_PAIRS))).toBeNull();
    expect(setRail(laidOn(fresh(), 1))).toBeNull();
    // a count that is none: the bridge stands with no railing, or with as much as there can be
    const text = (rails: unknown): CastleState => again({ ...emptyCastle(), burrow: { version: 1, bridge: JSON.stringify({ ...BRIDGE, rails }) } });
    for (const rails of ["3", null, -2, Number.NaN]) expect(railsOf(bridgeOf(text(rails))), String(rails)).toBe(0);
    expect(railsOf(bridgeOf(text(99)))).toBe(RAIL_PAIRS);
    expect(railsOf(bridgeOf(text(2.7)))).toBe(2);
    expect(railsOf(readBridge(JSON.stringify({ ...laidOn(fresh(), 1), rails: 4 })))).toBe(0);
    // a board that is left is taken and put down, and the railing stands
    expect(railsOf(putDown(take(railed(3), 1) as Bridge, { x: 1, z: 10, yaw: 90 }) as Bridge)).toBe(3);
    // the join: the railing only grows, whatever the order
    const base = { ...emptyCastle(), built: ["moat" as const] };
    const [few, many, none] = [withBridge(base, railed(2)), withBridge(base, railed(5)), withBridge(base, BRIDGE)];
    for (const [a, b] of [[few, many], [many, few], [none, many], [many, none]]) expect(railsOf(bridgeOf(joinRecords(a, b) as CastleState))).toBe(5);
  });

  it("joins as the last one moved till the bridge is built, and as the built one after: a board taken off stays off, a built bridge is not unbuilt, and a side with no riddle says nothing", () => {
    const base = { ...emptyCastle(), built: ["moat" as const] };
    const [two, one, whole] = [withBridge(base, laidOn(laidOn(fresh(), 0), 4)), withBridge(base, laidOn(fresh(), 0)), withBridge(base, BRIDGE)];
    // the browser holds two boards laid and this tab took one off
    expect(bridgeOf(joinRecords(two, one) as CastleState).laid).toEqual([0]);
    expect(bridgeOf(joinRecords(one, two) as CastleState).laid).toEqual([0, 4]);
    for (const [a, b] of [[whole, one], [one, whole], [whole, base], [base, whole]]) expect(built(bridgeOf(joinCastle(a, b)))).toBe(true);
    expect(bridgeOf(joinCastle(one, base)).laid).toEqual([0]);
    // the rest of the join is the union it always was
    expect(joinCastle(whole, openChest({ ...emptyCastle(), built: ["vestibule", "library"] }, "library")).chests).toEqual(["library"]);
    expect(replaceRecord(whole, base)).toBe(base);
  });
});
