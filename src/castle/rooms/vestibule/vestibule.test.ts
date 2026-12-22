import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { textsOf } from "@/explain/texts";
import { LINKS } from "../../ids";
import { recordRoom, solidsOf } from "../../kit/builder";
import { flickerSummary, onFloorOf, solidsIn, walkReport } from "../../kit/check";
import { facesOf, flickering } from "../../kit/faces";
import { Library } from "../../kit/library";
import { skyOutlook } from "../../kit/outlook";
import { cellsOf, floorHeight, reached, WALKER } from "../../kit/reach";
import { realizeRoom } from "../../kit/realize";
import { Raster } from "../../kit/raster";
import type { BoxItem, FogItem, Layer } from "../../types";
import { ENTERING } from "./allowed";
import { PERCH_MOST } from "../../walk/tuning";
import { STAR, makeEntrance } from "./build-round";
import { stairBodies } from "./build-stairs";
import { GALLERY, PEDESTAL, STATUETTE } from "./data";
import { room } from "./index";
import { paintBooks, paintDome, paintKingdom, paintShare, paintSky, paintStar } from "./pictures";

const data = room.data;
const items = () => recordRoom(room).items;
const partsOf = (layer: Layer): Set<string> => new Set(items().filter((i) => i.layer === layer).map((i) => i.part));
const free = () => cellsOf([data.grid.w / 2, data.grid.h / 2], solidsOf(items()), WALKER, onFloorOf(data));

describe("The vestibule", () => {
  it("is a room of 30 by 24 with walls 13 high, as the prototype has it", () => {
    expect(data.grid).toEqual({ w: 30, h: 24, wallHeight: 13 });
  });

  it("has the floor of the prototype: a hall with its south corners cut, a niche each side, a bay of the entrance, and nothing round them", () => {
    let cells = 0;
    for (let gx = 0; gx < 30; gx++) for (let gy = 0; gy < 24; gy++) if (data.floor(gx, gy)) cells++;
    expect(cells).toBe(20 * 19 - 2 * 6 + 2 * 4 * 6 + 8 * 3);
    // the hall, the corners that are cut, the niches, the bay, and the walls round them
    expect(data.floor(14, 10)).toBe(true);
    expect(data.floor(5, 19)).toBe(false);
    expect(data.floor(6, 18)).toBe(false);
    expect(data.floor(7, 18)).toBe(true);
    expect(data.floor(24, 19)).toBe(false);
    expect(data.floor(1, 11)).toBe(true);
    expect(data.floor(28, 16)).toBe(true);
    expect(data.floor(0, 13)).toBe(false);
    expect(data.floor(14, 21)).toBe(true);
    expect(data.floor(10, 21)).toBe(false);
    expect(data.floor(14, 0)).toBe(false);
    expect(data.floor(14, 23)).toBe(false);
  });

  it("has six doors: the entrance and the portal open, the two of the gallery open, the two of the niches sealed with their pictures; no door of the nest", () => {
    expect(data.doors.map((d) => `${d.id}:${d.wall}:${d.to}:${d.sealed}`).sort()).toEqual([
      "entry:s:outside:false",
      "gallery-east:e:music:false",
      "gallery-west:w:bedroom:false",
      "niche-east:e:library:true",
      "niche-west:w:kitchen:true",
      "portal:n:throne:false",
    ]);
    for (const door of data.doors) {
      const link = LINKS[door.id];
      expect(link, door.id).toMatchObject({ sealed: door.sealed });
      // the entrance comes from outside; the rest lead out of this room
      expect(door.id === "entry" ? [link.to, link.from] : [link.from, link.to], door.id).toEqual(["vestibule", door.to]);
      expect(door.picture, door.id).toBe(link.picture);
    }
    // the west side is the kitchen and the bedroom, the east side the library and the music room, as outside the castle
    for (const id of ["gallery-west", "niche-west"]) expect(data.doors.find((d) => d.id === id)?.at[0], id).toBeLessThan(0);
    for (const id of ["gallery-east", "niche-east"]) expect(data.doors.find((d) => d.id === id)?.at[0], id).toBeGreaterThan(0);
    // the doors of the gallery stand on the gallery floor
    for (const id of ["gallery-west", "gallery-east"]) expect(data.doors.find((d) => d.id === id)?.at[1], id).toBe(GALLERY);
  });

  it("puts the one who comes in just inside the door, facing the room, on the floor, the one who comes from the entrance first", () => {
    expect(Object.keys(data.spawn)[0]).toBe("entry");
    for (const door of data.doors) {
      const spot = data.spawn[door.id];
      const [x, , z] = door.at;
      // nearer the middle of the room than the doorway is, and looking from the door into the room
      expect(Math.abs(spot.at[0]) + Math.abs(spot.at[2]), door.id).toBeLessThan(Math.abs(x) + Math.abs(z));
      expect(Math.hypot(spot.look[0] - x, spot.look[2] - z), door.id).toBeGreaterThan(Math.hypot(spot.at[0] - x, spot.at[2] - z));
      expect(Math.hypot(spot.at[0] - x, spot.at[2] - z), door.id).toBeLessThan(4);
    }
    // on the gallery one stands on the gallery's floor
    for (const id of ["gallery-west", "gallery-east"]) expect(data.spawn[id].at[1], id).toBe(GALLERY);
    // the one who comes back from the nest stands on the floor of the hall beside the pedestal, on the side of the entrance, looking at the statuette
    const back = data.spawn["gallery-nest"];
    expect(back.at[1]).toBe(0);
    expect(back.at[2]).toBeGreaterThan(PEDESTAL.z);
    expect(Math.hypot(back.at[0] - PEDESTAL.x, back.at[2] - PEDESTAL.z)).toBeLessThan(3);
    expect(back.look).toEqual([PEDESTAL.x, STATUETTE.touch, PEDESTAL.z]);
  });

  it("has everything there at once: no chest, no set, no finds, no seats, every thing in the layer `always`", () => {
    expect(data.set).toBeNull();
    expect(data.chests).toEqual([]);
    expect(data.finds).toEqual([]);
    expect(data.seats).toEqual([]);
    expect(items().filter((i) => i.kind === "chest")).toEqual([]);
    expect([...partsOf("set")]).toEqual([]);
    expect([...partsOf("finds")]).toEqual([]);
    const always = partsOf("always");
    for (const part of ["floor", "wall", "gallery", "balustrade", "gallery-column.0", "gallery-column.3", "stair.west", "stair.east", "arch.west", "arch.east", "armour.0", "armour.1", "vase.0", "vase.1", "chandelier", "carpet", "compass", "dome", "entrance-sky", "fog", "door-leaves"]) {
      expect(always.has(part), part).toBe(true);
    }
    for (const part of ["seal.niche-west", "seal.niche-east", "open.niche-west", "open.niche-east", "picture.niche-west", "picture.niche-east", "picture.kingdom", "open.gallery-nest"]) expect(always.has(part), part).toBe(true);
    // the way to the nest has no seal of wall blocks any more: there is no doorway to shut
    expect(always.has("seal.gallery-nest")).toBe(false);
  });

  it("has six windows, all in south walls, each looking south, and none in the layers that do not exist here", () => {
    expect(data.windows.map((w) => `${w.id}:${w.wall}:${w.faces}:${w.layer}`).sort()).toEqual([
      "entry-east:s:s:always",
      "entry-west:s:s:always",
      "hall-east:s:s:always",
      "hall-west:s:s:always",
      "niche-south-east:s:s:always",
      "niche-south-west:s:s:always",
    ]);
  });

  it("has a way from the entrance up the stairs to both ends of the gallery and to the place beside the statuette, and the stairs rise by 0.5 at a time", () => {
    const cells = free();
    const seen = reached(cells, data.spawn.entry.at);
    const cellOf = (x: number, z: number) => Math.floor((z - cells.z0) / 0.25) * cells.w + Math.floor((x - cells.x0) / 0.25);
    for (const [id, floor] of [["gallery-west", GALLERY], ["gallery-east", GALLERY], ["gallery-nest", 0]] as const) {
      const at = data.spawn[id].at;
      expect(seen.has(cellOf(at[0], at[2])), id).toBe(true);
      expect(cells.floor[cellOf(at[0], at[2])], id).toBe(floor);
    }
    // the reached cells at the height of the gallery: the middle of the gallery over the portal is not one of them, and the front of it is shut by the balustrade
    // except where the stairs come up (more than 7 from the middle)
    seen.forEach((n) => {
      if (cells.floor[n] !== GALLERY) return;
      const x = cells.x0 + ((n % cells.w) + 0.5) * 0.25;
      const z = cells.z0 + (Math.floor(n / cells.w) + 0.5) * 0.25;
      if (z >= -8) expect(Math.abs(x), `${x}, ${z}`).toBeGreaterThanOrEqual(7);
      expect(Math.abs(x) > 1 || z > -8, `${x}, ${z}`).toBe(true);
    });
    // each stair has thirteen steps and the floor under a walker rises by half a block from one to the next, from the open floor to the gallery
    for (const sx of [1, -1] as const) {
      const solids = solidsOf(items()).filter((s) => s.part === (sx > 0 ? "stair.west" : "stair.east"));
      const tops = new Set<number>();
      for (const body of stairBodies(sx)) {
        expect(body.shape).toBe("box");
        if (body.shape === "box") tops.add(body.max[1]);
      }
      expect([...tops].sort((a, b) => a - b)).toEqual(Array.from({ length: 13 }, (_, i) => (i + 1) * 0.5));
      expect(floorHeight(solids, sx * -4.9, -4.4)).toBe(0.5);
      expect(Math.max(...solids.map((s) => (s.body.shape === "box" && s.body.step ? s.body.max[1] : 0)))).toBe(GALLERY);
    }
    // the reached cells have every height from the floor to the gallery in steps of half a block: one climbs, and does not jump
    const levels = new Set<number>();
    seen.forEach((n) => levels.add(cells.floor[n]));
    expect([...levels].sort((a, b) => a - b)).toEqual(Array.from({ length: 14 }, (_, i) => i * 0.5));
  });

  it("has the gallery over the portal and the way to the portal under it: the cells in front of the portal are reached from the entrance at the height of the floor", () => {
    const cells = free();
    const seen = reached(cells, data.spawn.entry.at);
    const cellOf = (x: number, z: number) => Math.floor((z - cells.z0) / 0.25) * cells.w + Math.floor((x - cells.x0) / 0.25);
    for (const z of [-10, -9, -8.5]) {
      expect(seen.has(cellOf(0.125, z)), String(z)).toBe(true);
      expect(cells.floor[cellOf(0.125, z)], String(z)).toBe(0);
    }
    expect(solidsIn(room, ["always"]).length).toBeGreaterThan(1000);
    for (const id of ["portal", "entry", "niche-west", "niche-east"]) expect(walkReport(room, ["always"]).unreachable, id).toEqual([]);
  });

  it("has the north wall of the gallery whole, with no doorway, no fog and no picture but the big one, and the pedestal with the statuette in the middle of the star", () => {
    const recorded = items();
    // no hole, no fog and no picture on the gallery's north wall but the kingdom (the emblem of the dragon is gone, owner's word of 22.12.2026)
    expect(recorded.filter((i) => i.kind === "fog" && i.at[2] < -10.5 && i.at[1] > GALLERY)).toEqual([]);
    expect(recorded.filter((i) => i.kind === "picture" && i.wall === "n").map((i) => (i.kind === "picture" ? i.id : ""))).toEqual(["vestibule.kingdom"]);
    // the wall over the gallery is wall from end to end: no block of the north wall over the gallery floor is cut for a doorway
    const north = recorded.filter((i): i is BoxItem => i.kind === "box" && i.part === "wall" && i.wall === "n" && i.at[1] >= GALLERY && i.at[2] < -11);
    expect(north.length).toBeGreaterThan(40);
    for (const p of north) expect(p.size, `${p.at}`).toEqual([1, 1, 1]);
    // the pedestal stands in the middle of the star, under the chandelier, and is there with the nest (the parts of the way to the nest)
    const pedestal = recorded.filter((i): i is BoxItem => i.kind === "box" && i.part === "open.gallery-nest");
    expect(pedestal.length).toBeGreaterThanOrEqual(3);
    for (const p of pedestal) {
      expect(p.at[0]).toBe(PEDESTAL.x);
      expect(p.at[2]).toBe(PEDESTAL.z);
      expect(p.body).toBe(true);
    }
    expect(Math.max(...pedestal.map((p) => p.at[1] + p.size[1]))).toBeCloseTo(PEDESTAL.height, 9);
    // higher than a hero jumps onto: no one stands on the statuette
    expect(PEDESTAL.height).toBeGreaterThan(PERCH_MOST);
    const star = recorded.find((i) => i.part === "compass");
    expect(star?.kind === "custom" ? star.flats[0] : null).toMatchObject({ b: [PEDESTAL.z - STAR.size / 2, PEDESTAL.z + STAR.size / 2] });
    expect(recorded.filter((i) => i.kind === "custom" && i.part === "open.gallery-nest")).toHaveLength(1);
    // the niche doors: the fog and the candlesticks of the open door, the leaf, the chains and the candlesticks of the sealed one
    expect(recorded.filter((i): i is FogItem => i.kind === "fog" && i.part === "open.niche-west")).toHaveLength(1);
    expect(recorded.filter((i) => i.part === "seal.niche-west").some((i) => i.kind === "bar")).toBe(true);
  });

  it("hides the dome when the camera is above its foot, and the sky of the entrance with the south wall", () => {
    const dome = items().filter((i) => i.part === "dome");
    expect(dome.length).toBeGreaterThan(0);
    for (const i of dome) expect(i.above).toBe(12.4);
    for (const i of items().filter((j) => j.part === "entrance-sky")) expect(i.wall).toBe("s");
  });

  it("has a sky in the entrance that shows the night as much as the evening is deep, and lets go of what it made", () => {
    const sky = makeEntrance(11.95);
    const group = sky.object as THREE.Group;
    expect(group.children).toHaveLength(2);
    const night = (group.children[1] as THREE.Mesh).material as THREE.MeshBasicMaterial;
    expect(night.opacity).toBe(0);
    for (const level of [0.25, 1, 0]) {
      expect(sky.frame?.({ time: 3, dt: 0.016, still: false, night: level })).toBe(false);
      expect(night.opacity).toBe(level);
    }
    sky.release?.();
  });

  it("paints its pictures whole: the kingdom, the rabbits and the books with no point left empty and a gold line round the edge, the dome and the sky the same", () => {
    const whole = (paint: (r: Raster) => void, w: number, h: number): Raster => {
      const r = new Raster(w, h);
      paint(r);
      for (let i = 3; i < r.data.length; i += 4) expect(r.data[i]).toBe(255);
      return r;
    };
    const kingdom = whole(paintKingdom, 96, 60);
    whole(paintShare, 64, 44);
    whole(paintBooks, 64, 44);
    whole(paintDome, 256, 96);
    whole((r) => paintSky(r, true), 256, 128);
    whole((r) => paintSky(r, false), 256, 128);
    // the frame of the big picture is the gold line at its edge
    const at = (r: Raster, x: number, y: number) => [r.data[(y * r.width + x) * 4], r.data[(y * r.width + x) * 4 + 1], r.data[(y * r.width + x) * 4 + 2]];
    expect(at(kingdom, 0, 0)).toEqual([0x8a, 0x6a, 0x2a]);
    expect(at(kingdom, 95, 59)).toEqual([0x8a, 0x6a, 0x2a]);
  });

  it("paints the compass star as a disc with a pink heart and gold rays, and leaves its corners clear", () => {
    const r = new Raster(96, 96);
    paintStar(r);
    const alpha = (x: number, y: number) => r.data[(y * 96 + x) * 4 + 3];
    expect(alpha(0, 0)).toBe(0);
    expect(alpha(95, 95)).toBe(0);
    expect(alpha(47, 47)).toBe(255);
    // the heart is paler in the middle, and a long ray lies along each axis
    const red = (x: number, y: number) => r.data[(y * 96 + x) * 4];
    expect(red(47, 47)).toBe(255);
    for (const [x, y] of [[47, 20], [47, 75], [20, 47], [75, 47]]) expect(alpha(x, y), `${x},${y}`).toBe(255);
  });

  it("has its words in the approved files, in the four languages, the Russian ones as the pack gives them", () => {
    const ids = [data.name, data.third, "view.main", "view.door", "view.top"];
    for (const lang of ["ru", "en", "fr", "ko"]) {
      const lines = textsOf("castle/vestibule", lang)?.lines ?? {};
      for (const id of ids) expect(lines[id]?.trim(), `${lang} ${id}`).toBeTruthy();
      expect(Object.keys(lines).sort(), lang).toEqual([...ids].sort());
    }
    const ru = textsOf("castle/vestibule", "ru")?.lines;
    expect(ru).toEqual({ "room.vestibule": "Вестибюль", "view.main": "Общий", "view.door": "От входа", "view.top": "Сверху", "view.vestibule": "С галереи" });
  });

  it("names, for the pairs that are meant to touch, only pairs of things of the room", () => {
    const parts = new Set(items().map((i) => i.part));
    for (const pair of ENTERING) for (const part of pair.split("|")) expect(parts.has(part), pair).toBe(true);
  });

  it("has in the gallery, its balustrade and its stairs no two faces that look one way, lie within 0.01 of one plane and share even 0.0005 of area (the rails are looked at from a block away)", () => {
    const faces = facesOf(recordRoom(room).items).filter((f) => /gallery|balustrade|stair/.test(f.part));
    expect(flickerSummary(flickering(faces, 0.0005))).toEqual([]);
  });

  it("lays the slabs of the gallery side by side with no gap and none over another: the 20 by 3 blocks are filled exactly, the top of each at the height of the floor of the gallery", () => {
    const slabs = solidsOf(items()).filter((s) => s.part === "gallery" && s.body.shape === "box" && Math.abs(s.body.max[1] - s.body.min[1] - 0.4) < 1e-9);
    expect(slabs).toHaveLength(60);
    let area = 0;
    for (const s of slabs) {
      const b = s.body as { min: readonly number[]; max: readonly number[] };
      expect(b.max[1]).toBeCloseTo(GALLERY, 9);
      area += (b.max[0] - b.min[0]) * (b.max[2] - b.min[2]);
    }
    expect(area).toBeCloseTo(60, 9);
    const edges = new Set(slabs.map((s) => `${(s.body as { min: readonly number[] }).min[0].toFixed(6)}|${(s.body as { min: readonly number[] }).min[2].toFixed(6)}`));
    expect(edges.size).toBe(60);
  });

  it("ends the rails of the balustrade at the faces of its newels, so no end of a rail lies in a plane of a newel", () => {
    const boxes = items().filter((i): i is BoxItem => i.kind === "box" && i.part === "balustrade");
    const newels = boxes.filter((b) => b.size[0] === 0.2 && b.size[1] === 1.2);
    expect(newels).toHaveLength(2);
    const rails = boxes.filter((b) => b.size[0] > 10);
    expect(rails).toHaveLength(2);
    for (const r of rails) {
      expect(r.at[0] - r.size[0] / 2).toBeCloseTo(-7.1, 9);
      expect(r.at[0] + r.size[0] / 2).toBeCloseTo(7.1, 9);
    }
  });

  it("asks the screen for fewer things than the budget of a room allows, with every layer shown and by each wall", () => {
    const lib = new Library();
    const scene = realizeRoom(room, lib, skyOutlook(lib));
    const draws = scene.draws();
    expect(draws).toBeGreaterThan(40);
    // 224 now: the fog of six doorways and the six windows are three things each, the stairs eight batches, the pedestal five and the statuette of the dragon twelve (five meshes and
    // seven glows); the budget of a room is 260 (90-ACCEPTANCE.md, section 7)
    expect(draws).toBeLessThanOrEqual(230);
    // the layers that are not there are shown and taken away with no change in what is drawn
    scene.setLayers({ always: true, set: false, finds: false });
    expect(scene.draws()).toBe(draws);
    scene.dispose();
    lib.dispose();
  });
});
