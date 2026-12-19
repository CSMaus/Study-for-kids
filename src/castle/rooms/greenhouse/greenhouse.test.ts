import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { textsOf } from "@/explain/texts";
import { LINKS } from "../../ids";
import { recordRoom, solidsOf } from "../../kit/builder";
import { solidsIn, walkReport } from "../../kit/check";
import { Library } from "../../kit/library";
import { skyOutlook } from "../../kit/outlook";
import { paintTexture } from "../../kit/paint";
import { realizeRoom } from "../../kit/realize";
import { Raster } from "../../kit/raster";
import { LAYERS, type Layer } from "../../types";
import { ENTERING } from "./allowed";
import { data as roomData, onFloor } from "./data";
import { room } from "./index";
import { groundOf, isGlassCell, onIsland, pathDistance, rimSide } from "./layout";
import { PADS, POOL_FLATS, makeGarden, makeGlass, makeVines } from "./parts";
import { MAT, PLANTS, TEXTURES, paintMoths, paintSunflower, type PlantKey } from "./pictures";
import { hold } from "./session";

const data = room.data;
const partsOf = (layer: Layer): Set<string> => new Set(recordRoom(room).items.filter((i) => i.layer === layer).map((i) => i.part));

describe("The greenhouse", () => {
  it("is a room of 26 by 16 with walls 10 high, as the prototype has it, and the west corners cut off in steps", () => {
    expect(data.grid).toEqual({ w: 26, h: 16, wallHeight: 10 });
    expect(onFloor(1, 1)).toBe(false);
    expect(onFloor(4, 1)).toBe(false);
    expect(onFloor(5, 1)).toBe(true);
    expect(onFloor(1, 4)).toBe(false);
    expect(onFloor(1, 5)).toBe(true);
    expect(onFloor(24, 1)).toBe(true);
    expect(onFloor(24, 14)).toBe(true);
    expect(onFloor(25, 7)).toBe(false);
  });

  it("has one door, in the east wall, to the west side hall of the throne room, sealed at first as its link says", () => {
    expect(data.doors).toHaveLength(1);
    const [door] = data.doors;
    expect(door).toMatchObject({ id: "hall-west", to: "throne", wall: "e", sealed: true });
    expect(LINKS[door.id]).toMatchObject({ from: "throne", to: "greenhouse" });
  });

  it("puts the one who comes in from the throne room in the aisle by the door, facing into the room, with nothing within 0.6 of the place", () => {
    const spot = data.spawn["hall-west"];
    const [door] = data.doors;
    expect(spot.at[0]).toBeLessThan(door.at[0]);
    expect(spot.look[0] - spot.at[0]).toBeLessThan(0);
    expect(Math.abs(spot.at[2] - door.at[2])).toBeLessThan(door.size[0] / 2);
    for (const layers of [["always"], ["always", "set"], LAYERS] as const) for (const s of walkReport(room, layers).spawns) expect(s.taken).toBe(0);
  });

  it("gives its three layers what the prototype's groups gave them", () => {
    const always = partsOf("always");
    for (const part of ["floor", "bed", "pool", "palm", "tree", "bench.0", "bench.1", "work-table", "pots", "sack", "chest", "plants", "glass", "vines", "wall", "roof"]) expect(always.has(part), part).toBe(true);
    const set = partsOf("set");
    for (const part of ["tea-table", "chair.0", "chair.1", "arch", "lantern.0", "lantern.3", "basket.0", "basket.2", "rabbit.0", "rabbit.1"]) expect(set.has(part), part).toBe(true);
    const finds = partsOf("finds");
    expect([...finds].sort()).toEqual(["flower", "sundial"]);
  });

  it("has a chest by the east wall, its lock to the room (a quarter turn), no seat within 2.5 of it, and the set it opens", () => {
    const [chest] = data.chests;
    expect(chest).toMatchObject({ turn: 1, hard: false, set: "set.greenhouse" });
    // the lock is toward -z at no turn, and a quarter turn takes it toward -x: the room lies west of a chest that is in the east
    expect(chest.at[0]).toBeGreaterThan(0);
    for (const seat of data.seats) expect(Math.hypot(chest.at[0] - seat.at[0], chest.at[2] - seat.at[2]), seat.id).toBeGreaterThan(2.5);
  });

  it("has a seat for each bench and each chair of the tea table, and each can be reached after its layer is shown", () => {
    expect(data.seats.map((s) => `${s.id}:${s.layer}`).sort()).toEqual(["bench-north:always", "bench-south:always", "chair-north:set", "chair-south:set"]);
    for (const layers of [["always"], ["always", "set"]] as const) expect(walkReport(room, layers).unreachable.filter((u) => u.startsWith("seat"))).toEqual([]);
    for (const seat of data.seats) expect(seat.look[1]).toBeGreaterThan(0);
  });

  it("has no windows of the kit: the glass walls are drawn by the room itself", () => {
    expect(data.windows).toEqual([]);
    expect(recordRoom(room).items.filter((i) => i.kind === "window")).toEqual([]);
  });

  it("has two point lights, one at once and one with the set, no more than the four a place may have", () => {
    const lights = recordRoom(room).items.filter((i) => i.kind === "light");
    expect(lights.map((l) => l.layer).sort()).toEqual(["always", "set"]);
    expect(lights.length).toBeLessThanOrEqual(4);
  });

  it("has solids in each state, more as the set and the finds come", () => {
    const counts = [["always"], ["always", "set"], ["always", "set", "finds"]].map((l) => solidsIn(room, l as Layer[]).length);
    expect(counts[0]).toBeGreaterThan(0);
    expect(counts[1]).toBeGreaterThan(counts[0]);
    expect(counts[2]).toBeGreaterThan(counts[1]);
  });

  it("names, for the pairs that are meant to touch, only pairs of things of the room", () => {
    const parts = new Set(recordRoom(room).items.map((i) => i.part));
    for (const pair of ENTERING) for (const part of pair.split("|")) expect(parts.has(part), pair).toBe(true);
  });

  it("has its words in the approved files, in the four languages, the Russian ones as the pack gives them", () => {
    const ids = [data.name, data.set ?? "", data.third, "view.main", "view.door", "view.top"];
    for (const lang of ["ru", "en", "fr", "ko"]) {
      const lines = textsOf("castle/greenhouse", lang)?.lines ?? {};
      for (const id of ids) expect(lines[id]?.trim(), `${lang} ${id}`).toBeTruthy();
      expect(Object.keys(lines).sort(), lang).toEqual([...ids].sort());
    }
    expect(textsOf("castle/greenhouse", "ru")?.lines).toEqual({ "room.greenhouse": "Оранжерея", "set.greenhouse": "Зимний сад", "view.main": "Общий", "view.door": "От входа", "view.top": "Сверху", "view.greenhouse": "У бассейна" });
  });
});

describe("The plan of the greenhouse", () => {
  it("has the pool in paving, round which an island of beds lies, and a ring path round the island", () => {
    expect(groundOf(13, 7)).toBe("path");
    expect(groundOf(11, 7)).toBe("path");
    // the island: beds west and east of the paved ring that holds the pool
    expect(groundOf(7, 7)).toBe("bed");
    expect(onIsland(7, 7)).toBe(true);
    // the ring path north and south of the island
    expect(groundOf(13, 4)).toBe("path");
    expect(groundOf(13, 11)).toBe("path");
    expect(onIsland(13, 4)).toBe(false);
    // beds beyond the ring, by the glass
    expect(groundOf(13, 1)).toBe("bed");
    expect(pathDistance(13, 1)).toBeGreaterThanOrEqual(3);
  });

  it("has glass in the north and south walls from the fifth cell and in the west wall from the sixth to the eleventh, and a rim wall for every cell next to the floor", () => {
    expect(isGlassCell(5, 0)).toBe(true);
    expect(isGlassCell(4, 0)).toBe(false);
    expect(isGlassCell(10, 15)).toBe(true);
    expect(isGlassCell(0, 5)).toBe(true);
    expect(isGlassCell(0, 4)).toBe(false);
    expect(rimSide(13, 0)).toBe("n");
    expect(rimSide(13, 15)).toBe("s");
    expect(rimSide(0, 7)).toBe("w");
    expect(rimSide(25, 7)).toBe("e");
    expect(rimSide(13, 7)).toBe(null);
  });

  it("lays the beds as steps the walker climbs, so no bed is a wall and none is a pocket", () => {
    const beds = solidsIn(room, ["always"]).filter((s) => s.part === "bed");
    expect(beds.length).toBeGreaterThan(100);
    for (const s of beds) expect(s.body.shape === "box" && s.body.step, s.part).toBe(true);
  });
});

describe("The plants of the greenhouse", () => {
  const sample: Parameters<typeof makeGarden>[0] = [
    { key: "grass", x: 0, y: 0.25, z: 0, width: 0.8, height: 0.6 },
    { key: "grass", x: 1, y: 0.25, z: 0, width: 0.8, height: 0.6 },
    { key: "palm", x: 2, y: 3, z: 0, width: 3.4, height: 1.8 },
  ];

  it("are crossed squares with holes, not boxes: eight points and two squares, one batch of instances for each picture", () => {
    const live = makeGarden(sample, []);
    const batches = live.object.children as THREE.InstancedMesh[];
    expect(batches).toHaveLength(2);
    for (const mesh of batches) {
      expect(mesh.isInstancedMesh).toBe(true);
      expect(mesh.geometry.attributes.position.count).toBe(8);
      expect(mesh.geometry.index?.count).toBe(12);
    }
    expect(batches.map((m) => m.count).sort()).toEqual([1, 2]);
    live.release?.();
  });

  it("are Lambert, cut by alpha, seen from both sides, and their pictures repeat with sharp pixels (a clamped edge gives stripes)", () => {
    const held = hold();
    for (const key of Object.keys(PLANTS) as PlantKey[]) {
      const m = held.plant(key);
      expect(m.isMeshLambertMaterial, key).toBe(true);
      expect(m.alphaTest, key).toBe(0.5);
      expect(m.side, key).toBe(THREE.DoubleSide);
      expect(m.map?.wrapS, key).toBe(THREE.RepeatWrapping);
      expect(m.map?.wrapT, key).toBe(THREE.RepeatWrapping);
      expect(m.map?.magFilter, key).toBe(THREE.NearestFilter);
    }
    held.give();
  });

  it("have holes: every picture has points that are no leaf, and points that are", () => {
    for (const [key, p] of Object.entries(PLANTS)) {
      const r = new Raster(p.width, p.height);
      p.paint(r);
      let solid = 0;
      for (let i = 3; i < r.data.length; i += 4) if (r.data[i] === 255) solid++;
      expect(solid, key).toBeGreaterThan(5);
      expect(solid, key).toBeLessThan(p.width * p.height);
    }
  });

  it("make the crowns of the trees from boxes of the leaf picture repeated, merged into one mesh for each repeat", () => {
    const live = makeGarden([], [
      { x: 0, y: 2.1, z: 0, size: 1.5, repeat: 2 },
      { x: 3, y: 2.1, z: 0, size: 1.5, repeat: 2 },
      { x: 0, y: 3.2, z: 0, size: 1, repeat: 1.4 },
    ]);
    expect(live.object.children).toHaveLength(2);
    live.release?.();
  });

  it("hang as vines on the glass in one mesh, and give back what they made when the room is left", () => {
    const live = makeVines([
      { key: "vine", x: 0, y: 3.5, z: 0, width: 1.5, height: 3, turn: 0 },
      { key: "vine", x: 2, y: 3.5, z: 0, width: 1.5, height: 3, turn: Math.PI },
    ]);
    expect(live.object.children).toHaveLength(1);
    live.release?.();
    // the library is let go with the last of them: the next one to ask is given a new one
    const a = hold();
    a.give();
    expect(hold().lib).not.toBe(a.lib);
  });

  it("are all in the always layer or in the set (the baskets), and none is a body", () => {
    const items = recordRoom(room).items.filter((i) => i.kind === "custom" && (i.part === "plants" || i.part === "basket-plants"));
    expect(items.map((i) => `${i.part}:${i.layer}`).sort()).toEqual(["basket-plants:set", "plants:always"]);
    for (const i of items) expect(i.kind === "custom" && i.bodies).toBe("none");
  });
});

describe("The pool of the greenhouse", () => {
  it("has its water above the rim of its basin, not at its level, and the pads above the water", () => {
    expect(POOL_FLATS.waterTop - POOL_FLATS.rimTop).toBeGreaterThanOrEqual(0.01);
    expect(POOL_FLATS.padTop - POOL_FLATS.waterTop).toBeGreaterThanOrEqual(0.01);
    expect(PADS).toHaveLength(5);
  });

  it("names its flat tops for the checks of faces, and its basin as a round body", () => {
    const pool = recordRoom(room).items.find((i) => i.kind === "custom" && i.part === "pool");
    expect(pool?.kind === "custom" && pool.flats.length).toBe(4 + PADS.length);
    expect(pool?.kind === "custom" && pool.flats.every((f) => f.shape === "disc")).toBe(true);
    const body = solidsOf(recordRoom(room).items).find((s) => s.part === "pool")?.body;
    expect(body).toMatchObject({ shape: "round" });
    expect(roomData.id).toBe("greenhouse");
  });
});

describe("The glass walls of the greenhouse", () => {
  it("name their sky, its night copy and their glints as flat things that look into the room, and put vines in front of them", () => {
    const items = recordRoom(room).items;
    const glass = items.filter((i) => i.kind === "custom" && i.part === "glass");
    expect(glass).toHaveLength(3);
    for (const g of glass) {
      expect(g.kind === "custom" && g.flats).toHaveLength(3);
      expect(g.kind === "custom" && g.bodies).toBe("none");
    }
    expect(items.filter((i) => i.kind === "custom" && i.part === "vines").length).toBeGreaterThanOrEqual(3);
  });

  it("show the sky by day and bring up the night one, and the glints dim, as the evening comes", () => {
    const live = makeGlass({ axis: "z", pos: -7.5, dir: 1, centre: 2, width: 20, shift: 0.15 });
    const tick = (night: number) => ({ time: 0, dt: 0.016, still: false, night });
    expect(live.frame?.(tick(0))).toBe(true);
    // nothing changed since: no frame is asked for
    expect(live.frame?.(tick(0))).toBe(false);
    expect(live.frame?.(tick(1))).toBe(true);
    const sky = live.object.children[0];
    const night = (sky.children[1] as THREE.Mesh).material as THREE.MeshBasicMaterial;
    expect(night.opacity).toBe(1);
    live.release?.();
  });
});

describe("The drawings of the greenhouse", () => {
  it("paint the textures once each, with a relief where the prototype has one", () => {
    for (const spec of Object.values(TEXTURES)) {
      const p = paintTexture(spec);
      expect(p.color.length).toBe(spec.width * spec.height * 4);
      expect(p.normal !== null, spec.id).toBe(!spec.flat);
    }
    expect(Object.keys(MAT).length).toBeGreaterThan(10);
  });

  it("paint the two pictures over the door: no point left empty, a sunflower with a ring of petals, moths with their wings", () => {
    for (const paint of [paintSunflower, paintMoths]) {
      const r = new Raster(64, 44);
      paint(r);
      for (let i = 3; i < r.data.length; i += 4) expect(r.data[i]).toBe(255);
    }
    const flower = new Raster(64, 44);
    paintSunflower(flower);
    // the centre of the flower is the dark disc
    const at = (32 + 20 * 64) * 4;
    expect(flower.data[at]).toBeLessThan(120);
  });

  it("ask the screen for fewer things than the budget of a room allows, with every layer shown, by each wall, and by the roof", () => {
    const lib = new Library();
    const scene = realizeRoom(room, lib, skyOutlook(lib));
    scene.setLayers({ always: true, set: false, finds: false });
    const bare = scene.draws();
    scene.setLayers({ always: true, set: true, finds: true });
    // 96 at once and 127 with the set and the finds now; the budget of a room is 260 (90-ACCEPTANCE.md, section 7)
    expect(bare).toBeLessThanOrEqual(110);
    expect(scene.draws()).toBeLessThanOrEqual(140);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 17, 24);
    scene.update({ time: 0, dt: 0.016, still: false, night: 0 }, camera);
    const high = scene.draws();
    camera.position.set(0, 5, 0);
    scene.update({ time: 0, dt: 0.016, still: false, night: 0 }, camera);
    // below the roof's height the rafters are drawn: nine bars more
    expect(scene.draws()).toBeGreaterThan(high);
    scene.dispose();
    lib.dispose();
  });
});
