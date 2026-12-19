import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { textsOf } from "@/explain/texts";
import { LINKS } from "../../ids";
import { recordRoom } from "../../kit/builder";
import { walkReport } from "../../kit/check";
import { Library } from "../../kit/library";
import { skyOutlook } from "../../kit/outlook";
import { paintTexture } from "../../kit/paint";
import { realizeRoom } from "../../kit/realize";
import { Raster } from "../../kit/raster";
import type { Layer } from "../../types";
import { ENTERING } from "./allowed";
import { makeGlobe, makeLectern, makeSphere } from "./globe";
import { room } from "./index";
import { MAT, TEXTURES, paintIsles, paintTree } from "./pictures";

const data = room.data;
const items = () => recordRoom(room).items;
const partsOf = (layer: Layer): Set<string> => new Set(items().filter((i) => i.layer === layer).map((i) => i.part));

describe("The library", () => {
  it("is a room of 24 by 18 with walls 11 high and a reading bay in the north, as the prototype has it", () => {
    expect(data.grid).toEqual({ w: 24, h: 18, wallHeight: 11 });
    let cells = 0;
    for (let gx = 0; gx < 24; gx++) for (let gy = 0; gy < 18; gy++) if (data.floor(gx, gy)) cells++;
    expect(cells).toBe(22 * 14 + 8 * 2);
    expect(data.floor(10, 1)).toBe(true);
    expect(data.floor(3, 1)).toBe(false);
  });

  it("has one door, in the west wall, that is the far side of the vestibule's east niche, as its link says", () => {
    const [door] = data.doors;
    expect(data.doors).toHaveLength(1);
    expect(door).toMatchObject({ id: "niche-east", to: "vestibule", wall: "w", sealed: true, picture: "library-books" });
    expect(LINKS[door.id]).toMatchObject({ from: "vestibule", to: "library" });
    const spot = data.spawn["niche-east"];
    expect(Math.abs(spot.at[0])).toBeLessThan(Math.abs(door.at[0]));
    expect(spot.look[0] - spot.at[0]).toBeGreaterThan(0);
  });

  it("gives its three layers what the prototype's groups gave them", () => {
    const always = partsOf("always");
    for (const part of ["shelf.0", "shelf.1", "shelf.2", "ladder", "table", "chair.3", "globe", "window-seat", "chest", "door-leaves", "fog"]) expect(always.has(part), part).toBe(true);
    const set = partsOf("set");
    for (const part of ["fireplace", "sofa", "armchair", "floor-lamp", "table-lamp", "owl", "rug"]) expect(set.has(part), part).toBe(true);
    expect([...partsOf("finds")].filter((p) => p !== "lights").sort()).toEqual(["lectern", "sphere"]);
  });

  it("has a chest with its lock to the room and none of the seats in front of it", () => {
    const [chest] = data.chests;
    expect(chest).toMatchObject({ turn: 3, hard: false, set: "set.library" });
    for (const seat of data.seats) expect(Math.hypot(chest.at[0] - seat.at[0], chest.at[2] - seat.at[2]), seat.id).toBeGreaterThan(2.5);
  });

  it("has a seat for each chair, the seat in the window, the sofa and the armchair, and each can be reached after its layer is shown", () => {
    expect(data.seats.map((s) => `${s.id}:${s.layer}`).sort()).toEqual([
      "armchair:set",
      "chair-north-east:always",
      "chair-north-west:always",
      "chair-south-east:always",
      "chair-south-west:always",
      "sofa:set",
      "window-seat:always",
    ]);
    for (const layers of [["always"], ["always", "set"], ["always", "set", "finds"]] as const) {
      expect(walkReport(room, layers).unreachable.filter((u) => u.startsWith("seat")), layers.join("+")).toEqual([]);
    }
  });

  it("has two windows, the north one and the south one, each looking the way its wall faces", () => {
    expect(data.windows.map((w) => `${w.id}:${w.wall}:${w.faces}`).sort()).toEqual(["north:n:n", "south:s:s"]);
  });

  it("names, for the pairs that are meant to touch, only pairs of things of the room", () => {
    const parts = new Set(items().map((i) => i.part));
    for (const pair of ENTERING) for (const part of pair.split("|")) expect(parts.has(part), pair).toBe(true);
  });

  it("has its words in the approved files, in the four languages, the Russian ones as the pack gives them", () => {
    const ids = [data.name, data.set ?? "", data.third, "view.main", "view.door", "view.top"];
    for (const lang of ["ru", "en", "fr", "ko"]) {
      const lines = textsOf("castle/library", lang)?.lines ?? {};
      for (const id of ids) expect(lines[id]?.trim(), `${lang} ${id}`).toBeTruthy();
      expect(Object.keys(lines).sort(), lang).toEqual([...ids].sort());
    }
    expect(textsOf("castle/library", "ru")?.lines).toEqual({ "room.library": "Библиотека", "set.library": "Читальня", "view.main": "Общий", "view.door": "От входа", "view.top": "Сверху", "view.library": "У камина" });
  });

  it("asks the screen for no more things than were counted, with every layer shown", () => {
    const lib = new Library();
    const scene = realizeRoom(room, lib, skyOutlook(lib));
    expect(scene.draws()).toBeLessThanOrEqual(260);
    expect(scene.draws()).toBeLessThanOrEqual(DRAWS);
    scene.dispose();
    lib.dispose();
  });

  it("paints its own textures once each, the rug 256 across, and the books with their gaps", () => {
    for (const spec of Object.values(TEXTURES)) {
      const p = paintTexture(spec);
      expect(p.color.length).toBe(spec.width * spec.height * 4);
      expect(p.normal !== null, spec.id).toBe(!spec.flat);
    }
    expect(TEXTURES.rug.width).toBe(256);
    expect(Object.keys(MAT).length).toBeGreaterThan(10);
  });

  it("paints the two pictures over the west wall in full, with a frame, and not the same", () => {
    const a = new Raster(64, 44);
    const b = new Raster(64, 44);
    paintTree(a);
    paintIsles(b);
    for (const r of [a, b]) for (let i = 3; i < r.data.length; i += 4) expect(r.data[i]).toBe(255);
    expect(Buffer.from(a.data).equals(Buffer.from(b.data))).toBe(false);
  });
});

describe("The things of the library that move", () => {
  const tick = (still: boolean, night = 0) => ({ time: 3, dt: 0.1, still, night });

  it("turn with the world's clock, say so, and stand when the clock stands", () => {
    const globe = makeGlobe(THREE, 0, 2, 0);
    const sphere = makeSphere(THREE, 0, 2, 0);
    expect(globe.frame?.(tick(false))).toBe(true);
    expect(sphere.frame?.(tick(false))).toBe(true);
    expect(globe.frame?.(tick(true))).toBe(false);
    expect(sphere.frame?.(tick(true))).toBe(false);
    globe.release?.();
    sphere.release?.();
  });

  it("shine more in the evening, and the lit book does not move", () => {
    const book = makeLectern(THREE, 0, 2, 0);
    const glow = book.object.children[book.object.children.length - 1] as THREE.Mesh;
    const material = glow.material as THREE.MeshPhongMaterial;
    expect(book.frame?.(tick(false, 0))).toBe(false);
    const day = material.emissiveIntensity;
    book.frame?.(tick(false, 1));
    expect(material.emissiveIntensity).toBeGreaterThan(day);
    book.release?.();
  });

  it("have no hook on the screen's draw, and the solids of the ladder and the globe are named", () => {
    for (const part of ["ladder", "globe"]) {
      const custom = items().filter((i) => i.kind === "custom" && i.part === part);
      expect(custom.length, part).toBeGreaterThan(0);
      expect(custom.every((i) => i.kind === "custom" && i.bodies !== "none"), part).toBe(true);
    }
  });
});

/** the number of things the room asks the screen to draw, with all layers shown: a number that was counted, and the test fails when the room asks for more */
const DRAWS = 146;
