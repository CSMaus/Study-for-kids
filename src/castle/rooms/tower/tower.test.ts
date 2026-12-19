import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { textsOf } from "@/explain/texts";
import type { Tick } from "@/world/guest";
import { LINKS } from "../../ids";
import { recordRoom } from "../../kit/builder";
import { onFloorOf, solidsIn, walkReport } from "../../kit/check";
import { Library } from "../../kit/library";
import { skyOutlook } from "../../kit/outlook";
import { paintTexture } from "../../kit/paint";
import { Raster } from "../../kit/raster";
import { WALKER, cellsOf, reached } from "../../kit/reach";
import { realizeRoom } from "../../kit/realize";
import { LAYERS, type Layer } from "../../types";
import { ENTERING } from "./allowed";
import { CHEST } from "./build-always";
import { makeFallenStar, makeLanterns, LANTERNS } from "./build-extras";
import { makeGlobe, makeOrrery } from "./build-parts";
import { MURAL_OFF, muralFlats, muralQuads, sideOf } from "./build-walls";
import { room } from "./index";
import { DOME_SIZE, GLOBE_SIZE, MOON_BALLS, MOON_SIZE, MURAL_SIZE, PICTURE_SIZE, STAR_MAP_SIZE, TEXTURES, paintDome, paintGlobe, paintMoon, paintMural, paintOrbits, paintPhases, paintStarMap } from "./pictures";

const data = room.data;
const items = recordRoom(room).items;
const partsOf = (layer: Layer): Set<string> => new Set(items.filter((i) => i.layer === layer).map((i) => i.part));
const tick = (o: Partial<Tick> = {}): Tick => ({ time: 3, dt: 0.05, still: false, night: 0, ...o });

describe("The star tower", () => {
  it("is a room of 20 by 20 with walls 12 high, as the prototype has it", () => {
    expect(data.grid).toEqual({ w: 20, h: 20, wallHeight: 12 });
  });

  it("has an octagon of floor: the square 1 to 18 with its four corners cut at a distance of 12 across and along", () => {
    let cells = 0;
    for (let gx = 0; gx < 20; gx++) for (let gy = 0; gy < 20; gy++) if (data.floor(gx, gy)) cells++;
    expect(cells).toBe(264);
    // the sides are flat: eight cells on the north and south edges, eight on the west and east edges
    expect([6, 7, 12, 13].map((gx) => data.floor(gx, 1))).toEqual([true, true, true, true]);
    expect([5, 14].map((gx) => data.floor(gx, 1))).toEqual([false, false]);
    expect([data.floor(1, 6), data.floor(1, 13), data.floor(1, 5), data.floor(1, 14)]).toEqual([true, true, false, false]);
    // and the corners are cut
    expect([data.floor(1, 1), data.floor(18, 1), data.floor(1, 18), data.floor(18, 18)]).toEqual([false, false, false, false]);
    expect(data.floor(0, 9)).toBe(false);
    expect(data.floor(19, 9)).toBe(false);
  });

  it("gives every cell outside the floor that touches it one side of the room, so no wall is left bare", () => {
    for (let gx = 0; gx < 20; gx++) {
      for (let gy = 0; gy < 20; gy++) {
        if (data.floor(gx, gy)) continue;
        const touches = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].some(([dx, dy]) => data.floor(gx + dx, gy + dy));
        if (touches) expect(sideOf(gx, gy), `${gx},${gy}`).not.toBeNull();
      }
    }
  });

  it("has one door, in the west wall, that leads to the east side hall of the throne room and begins sealed", () => {
    expect(data.doors).toHaveLength(1);
    const [door] = data.doors;
    expect(door).toMatchObject({ id: "hall-east", to: "throne", wall: "w", sealed: true, size: [2, 5] });
    expect(LINKS[door.id]).toMatchObject({ from: "throne", to: "tower", sealed: true });
  });

  it("puts the one who comes in from the throne room just inside the door, facing into the room", () => {
    const spot = data.spawn["hall-east"];
    const [door] = data.doors;
    expect(spot.at[0]).toBeGreaterThan(door.at[0]);
    expect(spot.look[0] - spot.at[0]).toBeGreaterThan(0);
    expect(Math.abs(spot.at[2] - door.at[2])).toBeLessThan(door.size[0] / 2);
  });

  it("gives its three layers what the prototype's groups gave them", () => {
    const always = partsOf("always");
    for (const part of ["platform", "stool", "rack", "table", "chair", "armchair", "orrery", "telescope", "globe", "star-map", "scrolls", "chest", "dome", "mural"]) expect(always.has(part), part).toBe(true);
    const set = partsOf("set");
    for (const part of ["sextant", "ladder", "moon-model", "lanterns", "rug"]) expect(set.has(part), part).toBe(true);
    expect([...partsOf("finds")].sort()).toEqual(["astrolabe", "fallen-star"]);
  });

  it("has a chest with its lock to the room, not in front of a seat, and the set it opens", () => {
    const [chest] = data.chests;
    expect(chest).toMatchObject({ turn: CHEST.turn, hard: false, set: "set.tower" });
    // a chest turned three quarters has its lock to +x, and the chest stands against the west wall: the lock looks into the room
    expect(chest.turn).toBe(3);
    expect(chest.at[0]).toBeLessThan(0);
    for (const seat of data.seats) expect(Math.hypot(chest.at[0] - seat.at[0], chest.at[2] - seat.at[2]), seat.id).toBeGreaterThan(2.5);
  });

  it("has a seat for the observer's stool, the armchair and the chair, and each can be reached in every state of the layers", () => {
    expect(data.seats.map((s) => `${s.id}:${s.layer}`).sort()).toEqual(["armchair:always", "chair:always", "stool:always"]);
    for (const layers of [["always"], ["always", "set"], LAYERS] as const) {
      const report = walkReport(room, layers);
      expect(report.unreachable.filter((u) => u.startsWith("seat"))).toEqual([]);
      for (const wide of [0.45]) expect(walkReport(room, layers, wide).unreachable).toEqual([]);
    }
  });

  it("lets a walker climb to the platform of the telescope by the step in front of it, which are steps of the kit", () => {
    const steps = solidsIn(room, ["always"]).filter((s) => s.part === "platform" && s.body.shape === "box" && s.body.step);
    expect(steps).toHaveLength(2);
    const tops = steps.map((s) => (s.body.shape === "box" ? s.body.max[1] : 0)).sort();
    expect(tops).toEqual([0.3, 0.6]);
    const half: readonly [number, number] = [data.grid.w / 2, data.grid.h / 2];
    const cells = cellsOf(half, solidsIn(room, ["always"]), WALKER, onFloorOf(data));
    const seen = reached(cells, data.spawn["hall-east"].at);
    // some cell that is reached stands on the platform, and some on the step
    const heights = new Set([...seen].map((n) => cells.floor[n].toFixed(2)));
    expect(heights.has("0.60")).toBe(true);
    expect(heights.has("0.30")).toBe(true);
  });

  it("has two windows, one in the north wall and one in the south wall, one looking each way", () => {
    expect(data.windows.map((w) => `${w.id}:${w.wall}:${w.faces}`).sort()).toEqual(["north:n:n", "south:s:s"]);
    for (const w of data.windows) expect(w.size).toEqual([3.2, 7.6]);
  });

  it("lays the map of the stars on the floor as a named disc of 3.9, and the rug of the set clear of it and a hair above the floor", () => {
    const stars = items.find((i) => i.kind === "custom" && i.part === "star-map");
    const disc = stars?.kind === "custom" ? stars.flats.find((f) => f.shape === "disc") : undefined;
    expect(disc).toMatchObject({ shape: "disc", radius: 3.9, at: [0, 0.02, 0] });
    const rug = items.find((i) => i.kind === "carpet");
    expect(rug?.kind === "carpet" && rug.at[1]).toBe(0.03);
    // the nearest point of the rug to the middle is farther from it than the disc reaches
    if (rug?.kind !== "carpet") throw new Error("no rug");
    const nearest = Math.hypot(Math.max(Math.abs(rug.at[0]) - rug.size[0] / 2, 0), Math.max(Math.abs(rug.at[2]) - rug.size[1] / 2, 0));
    expect(nearest).toBeGreaterThan(3.9);
  });

  it("names the round tops of its things as discs, for the check of the planes", () => {
    const discs = items.flatMap((i) => (i.kind === "custom" ? i.flats.filter((f) => f.shape === "disc").map((f) => `${i.part}:${f.shape === "disc" ? f.at[1] : 0}`) : []));
    expect(discs.sort()).toEqual(["globe:0.1", "orrery:0.43", "orrery:0.51", "star-map:0.02", "telescope:0.76"]);
  });

  it("lays the painted sky 0.012 in front of the blue blocks, on every wall, and as a flat face seen from the room", () => {
    expect(MURAL_OFF - 0.5).toBeGreaterThanOrEqual(0.01);
    for (const side of ["n", "s", "w", "e"] as const) {
      const quads = muralQuads(side);
      expect(quads.length, side).toBeGreaterThan(0);
      const flats = muralFlats(side);
      expect(flats).toHaveLength(quads.length);
      for (const f of flats) expect(f.shape === "rect" && f.facing.length, side).toBe(1);
    }
    // over the doorway the painting begins higher, over the lintel
    const west = muralQuads("w").filter((q) => q.foot > 4);
    expect(west.map((q) => q.foot)).toEqual([5.42, 5.42]);
  });

  it("hangs the dome so that it hides when the camera is above its foot, and the two small pictures with their tops on one line", () => {
    const dome = items.find((i) => i.kind === "custom" && i.part === "dome");
    expect(dome?.above).toBe(12.4);
    const top = (part: string): number => Math.max(...items.filter((i) => i.kind === "box" && i.part === part).map((i) => (i.kind === "box" ? i.at[1] + i.size[1] : 0)));
    expect(top("picture.orbits")).toBeCloseTo(top("picture.phases"), 9);
  });

  it("has fog in the doorway and a gold line that stops at the windows and the door, none of it over the glass", () => {
    expect(items.some((i) => i.kind === "fog" && i.part === "fog")).toBe(true);
    const glass = items.filter((i) => i.kind === "window");
    expect(glass).toHaveLength(2);
    const ribbon = items.filter((i) => i.kind === "box" && i.part === "wall" && i.size[1] === 0.06);
    // no piece of ribbon reaches over the glass of a window: along the wall, it stays outside the window's width
    for (const r of ribbon) {
      if (r.kind !== "box") continue;
      const width = 3.2;
      const low = r.at[1] < 5;
      if (low && Math.abs(r.at[2]) > 8) expect(Math.abs(r.at[0]) - r.size[0] / 2, "ribbon").toBeGreaterThanOrEqual(width / 2);
    }
  });

  it("has solids in each state, more as the set and the finds come, and the place where one comes in is free of them", () => {
    const counts = [["always"], ["always", "set"], ["always", "set", "finds"]].map((l) => solidsIn(room, l as Layer[]).length);
    expect(counts[0]).toBeGreaterThan(0);
    expect(counts[1]).toBeGreaterThan(counts[0]);
    expect(counts[2]).toBeGreaterThan(counts[1]);
    for (const layers of [["always"], ["always", "set"], LAYERS] as const) for (const s of walkReport(room, layers).spawns) expect(s.taken).toBe(0);
  });

  it("names, for the pairs that are meant to touch, only pairs of things of the room", () => {
    const parts = new Set(items.map((i) => i.part));
    for (const pair of ENTERING) for (const part of pair.split("|")) expect(parts.has(part), pair).toBe(true);
  });

  it("has its words in the approved files, in the four languages, the Russian ones as the pack gives them", () => {
    const ids = [data.name, data.set ?? "", data.third, "view.main", "view.door", "view.top"];
    for (const lang of ["ru", "en", "fr", "ko"]) {
      const lines = textsOf("castle/tower", lang)?.lines ?? {};
      for (const id of ids) expect(lines[id]?.trim(), `${lang} ${id}`).toBeTruthy();
      expect(Object.keys(lines).sort(), lang).toEqual([...ids].sort());
    }
    const ru = textsOf("castle/tower", "ru")?.lines;
    expect(ru).toEqual({ "room.tower": "Башня звездочёта", "set.tower": "Обсерватория", "view.main": "Общий", "view.door": "От входа", "view.top": "Сверху", "view.tower": "У телескопа" });
  });
});

describe("What moves in the star tower", () => {
  const arms = (object: THREE.Object3D) => object.children.filter((c) => c.type === "Group").map((c) => c.rotation.y);

  it("goes round the planets slowly on their arms, and they stand still when the clock stands or the motion is less", () => {
    const orrery = makeOrrery(THREE);
    const start = arms(orrery.object);
    expect(start).toHaveLength(5);
    expect(orrery.frame?.(tick({ still: true }))).toBe(false);
    expect(arms(orrery.object)).toEqual(start);
    expect(orrery.frame?.(tick())).toBe(true);
    const after = arms(orrery.object);
    // each arm turns by its own rate, the nearest the fastest, and none is faster than a turn in ten seconds
    const turned = after.map((a, i) => a - start[i]);
    for (const t of turned) expect(t).toBeGreaterThan(0);
    for (let i = 1; i < turned.length; i++) expect(turned[i]).toBeLessThan(turned[i - 1]);
    expect(turned[0] / 0.05).toBeLessThan((Math.PI * 2) / 10);
    orrery.release?.();
  });

  it("draws the thin ring of each planet's orbit round the sun, lying flat at the height of the sun, one for each reach (the prototype's five), none on an arm", () => {
    const orrery = makeOrrery(THREE);
    const rings: THREE.Mesh[] = [];
    for (const c of orrery.object.children) if (c.type === "Mesh" && (c as THREE.Mesh).geometry.type === "TorusGeometry") rings.push(c as THREE.Mesh);
    expect(rings).toHaveLength(5);
    const radii = rings.map((r) => (r.geometry as THREE.TorusGeometry).parameters.radius).sort((p, q) => p - q);
    expect(radii).toEqual([0.95, 1.4, 1.9, 2.4, 2.95]);
    for (const r of rings) {
      expect(r.position.y).toBeCloseTo(2.95, 9);
      expect(r.rotation.x).toBeCloseTo(Math.PI / 2, 9);
      expect((r.geometry as THREE.TorusGeometry).parameters.tube).toBeCloseTo(0.018, 9);
    }
    orrery.release?.();
  });

  it("makes the sun shine more in the evening, and the globe, the lanterns and the fallen star turn only while the clock goes", () => {
    const orrery = makeOrrery(THREE);
    const sun = (): number => {
      let k = 0;
      orrery.object.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshPhongMaterial | undefined;
        if (m && m.emissiveIntensity > 0.85) k = Math.max(k, m.emissiveIntensity);
      });
      return k;
    };
    orrery.frame?.(tick({ night: 0, still: true }));
    const day = sun();
    orrery.frame?.(tick({ night: 1, still: true }));
    expect(sun()).toBeGreaterThan(day);
    orrery.release?.();
    for (const make of [makeGlobe, makeLanterns, makeFallenStar]) {
      const live = make(THREE);
      const pose = (): string => {
        const out: number[][] = [];
        live.object.traverse((o) => out.push([o.rotation.x, o.rotation.y, o.rotation.z]));
        return JSON.stringify(out);
      };
      const before = pose();
      expect(live.frame?.(tick({ still: true }))).toBe(false);
      expect(pose()).toBe(before);
      expect(live.frame?.(tick())).toBe(true);
      expect(pose()).not.toBe(before);
      live.release?.();
    }
  });

  it("turns four lanterns the way the prototype has them: alternately to the left and to the right", () => {
    const live = makeLanterns(THREE);
    const octas = live.object.children.filter((c) => c.scale.x === 1);
    expect(octas).toHaveLength(LANTERNS.length);
    live.frame?.(tick());
    expect(octas.map((o) => Math.sign(o.rotation.y))).toEqual([-1, 1, -1, 1]);
    live.release?.();
  });

  it("gives the room's frame the motion of its things, and none while the clock stands", () => {
    const lib = new Library();
    const scene = realizeRoom(room, lib, skyOutlook(lib));
    scene.setLayers({ always: true, set: true, finds: true });
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 10, 0);
    expect(scene.update(tick({ still: true }), camera)).toBe(false);
    expect(scene.update(tick(), camera)).toBe(true);
    // the dome is drawn from inside and goes when the camera is above it
    const drawsInside = scene.draws();
    camera.position.set(0, 20, 0);
    scene.update(tick({ still: true }), camera);
    expect(scene.draws()).toBeLessThan(drawsInside);
    scene.dispose();
    lib.dispose();
  });

  it("asks the screen for fewer things than the budget of a room allows, with every layer shown, and frees what its own things made", () => {
    const lib = new Library();
    const scene = realizeRoom(room, lib, skyOutlook(lib));
    scene.setLayers({ always: true, set: true, finds: true });
    expect(scene.draws()).toBeLessThanOrEqual(260);
    expect(() => scene.dispose()).not.toThrow();
    lib.dispose();
  });
});

describe("The drawings of the star tower", () => {
  it("paints its own textures once each, with a relief where the prototype has one, the rug and the planks at their sizes", () => {
    for (const spec of Object.values(TEXTURES)) {
      const p = paintTexture(spec);
      expect(p.color.length).toBe(spec.width * spec.height * 4);
      expect(p.normal !== null, spec.id).toBe(!spec.flat);
      expect(paintTexture(spec), spec.id).toBe(p);
    }
    expect([TEXTURES.rug.width, TEXTURES.rug.height]).toEqual([256, 256]);
    expect(TEXTURES.wall.flat).toBe(true);
  });

  it("paints the sky of the wall, the dome, the map of the stars, the globe, the seven moons and the two pictures with no point left empty, and the same every time", () => {
    const cases: readonly (readonly [(g: Raster) => void, readonly [number, number]])[] = [
      [paintMural, MURAL_SIZE],
      [paintDome, DOME_SIZE],
      [paintGlobe, GLOBE_SIZE],
      [paintOrbits, PICTURE_SIZE],
      [paintPhases, PICTURE_SIZE],
    ];
    for (const [paint, size] of cases) {
      const a = new Raster(size[0], size[1]);
      const b = new Raster(size[0], size[1]);
      paint(a);
      paint(b);
      for (let i = 3; i < a.data.length; i += 4) expect(a.data[i]).toBe(255);
      expect(Array.from(a.data)).toEqual(Array.from(b.data));
    }
    for (let k = 0; k < MOON_BALLS; k++) {
      const r = new Raster(MOON_SIZE[0], MOON_SIZE[1]);
      paintMoon(r, k);
      for (let i = 3; i < r.data.length; i += 4) expect(r.data[i]).toBe(255);
    }
    // the map of the stars is a disc: the corner of its picture is empty and the middle is not
    const map = new Raster(STAR_MAP_SIZE, STAR_MAP_SIZE);
    paintStarMap(map);
    expect(map.data[3]).toBe(0);
    expect(map.data[((STAR_MAP_SIZE / 2) * STAR_MAP_SIZE + STAR_MAP_SIZE / 2) * 4 + 3]).toBe(255);
  });

  it("paints a sky that goes from a deep dark at the top to blue at the foot, with bright stars and gold in it", () => {
    const g = new Raster(MURAL_SIZE[0], MURAL_SIZE[1]);
    paintMural(g);
    const row = (y: number): number => {
      let sum = 0;
      for (let x = 0; x < MURAL_SIZE[0]; x++) sum += g.data[(y * MURAL_SIZE[0] + x) * 4 + 2];
      return sum / MURAL_SIZE[0];
    };
    expect(row(MURAL_SIZE[1] - 2)).toBeGreaterThan(row(2) + 20);
    let bright = 0;
    let gold = 0;
    for (let i = 0; i < g.data.length; i += 4) {
      if (g.data[i] > 230 && g.data[i + 1] > 230 && g.data[i + 2] > 230) bright++;
      if (g.data[i] > 240 && g.data[i + 1] > 200 && g.data[i + 2] < 160) gold++;
    }
    expect(bright).toBeGreaterThan(20);
    expect(gold).toBeGreaterThan(10);
  });
});
