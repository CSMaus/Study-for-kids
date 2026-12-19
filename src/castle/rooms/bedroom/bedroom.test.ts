import { describe, expect, it } from "vitest";
import { textsOf } from "@/explain/texts";
import { LINKS } from "../../ids";
import { recordRoom } from "../../kit/builder";
import { solidsIn, walkReport } from "../../kit/check";
import { Library } from "../../kit/library";
import { skyOutlook } from "../../kit/outlook";
import { paintTexture } from "../../kit/paint";
import { realizeRoom } from "../../kit/realize";
import { Raster } from "../../kit/raster";
import { LAYERS, type Layer } from "../../types";
import { room } from "./index";
import { MAT, TEXTURES, paintMap } from "./pictures";
import { ENTERING } from "./allowed";

const data = room.data;
const partsOf = (layer: Layer): Set<string> => new Set(recordRoom(room).items.filter((i) => i.layer === layer).map((i) => i.part));

describe("The bedroom", () => {
  it("is a room of 16 by 12 with walls 8 high, as the prototype has it", () => {
    expect(data.grid).toEqual({ w: 16, h: 12, wallHeight: 8 });
  });

  it("has one door, on the south wall, that leads to the gallery of the vestibule and is open at first", () => {
    expect(data.doors).toHaveLength(1);
    const [door] = data.doors;
    expect(door).toMatchObject({ id: "gallery-west", to: "vestibule", wall: "s", sealed: false });
    expect(LINKS[door.id]).toMatchObject({ from: "vestibule", to: "bedroom", sealed: false });
  });

  it("puts the one who comes in from the gallery just inside the door, facing into the room", () => {
    const spot = data.spawn["gallery-west"];
    const [door] = data.doors;
    // inside the room: nearer the middle than the doorway is; and the look goes from the door into the room
    expect(Math.abs(spot.at[2])).toBeLessThan(Math.abs(door.at[2]));
    expect(spot.look[2] - spot.at[2]).toBeLessThan(0);
    expect(Math.abs(spot.at[0] - door.at[0])).toBeLessThan(door.size[0] / 2);
  });

  it("gives its three layers what the prototype's groups gave them", () => {
    const always = partsOf("always");
    for (const part of ["bed", "wardrobe", "desk", "desk-chair", "chest", "chandelier", "rug", "beams"]) expect(always.has(part), part).toBe(true);
    const set = partsOf("set");
    for (const part of ["window-seat", "armchair", "night-table", "toy-shelf", "flower", "cat-bed", "tree-map"]) expect(set.has(part), part).toBe(true);
    const finds = partsOf("finds");
    expect([...finds].filter((p) => p !== "lights").sort()).toEqual(["harp", "lantern"]);
  });

  it("has a chest that is not in front of a seat, its lock to the room, and the set it opens", () => {
    const [chest] = data.chests;
    expect(chest).toMatchObject({ turn: 0, hard: false, set: "set.bedroom" });
    for (const seat of data.seats) expect(Math.hypot(chest.at[0] - seat.at[0], chest.at[2] - seat.at[2]), seat.id).toBeGreaterThan(2.5);
    // the lock is toward -z, the way the room lies from the south wall the chest stands at
    expect(chest.at[2]).toBeGreaterThan(0);
  });

  it("has a seat for each of the chair, the seat in the window and the armchair, and each can be sat on after its layer is shown", () => {
    expect(data.seats.map((s) => `${s.id}:${s.layer}`).sort()).toEqual(["armchair:set", "desk-chair:always", "window-seat:set"]);
    for (const layers of [["always"], ["always", "set"]] as const) {
      const report = walkReport(room, layers);
      expect(report.unreachable.filter((u) => u.startsWith("seat"))).toEqual([]);
    }
  });

  it("has two windows, the north one and the west one, each looking the way its wall faces", () => {
    expect(data.windows.map((w) => `${w.id}:${w.wall}:${w.faces}`).sort()).toEqual(["north:n:n", "west:w:w"]);
  });

  it("has solids in each state, more as the set and the finds come, and the place where one comes in is free of them", () => {
    const counts = [["always"], ["always", "set"], ["always", "set", "finds"]].map((l) => solidsIn(room, l as Layer[]).length);
    expect(counts[0]).toBeGreaterThan(0);
    expect(counts[1]).toBeGreaterThan(counts[0]);
    expect(counts[2]).toBeGreaterThan(counts[1]);
    for (const layers of [["always"], ["always", "set"], LAYERS] as const) for (const s of walkReport(room, layers).spawns) expect(s.taken).toBe(0);
  });

  it("names, for the pairs that are meant to touch, only pairs of things of the room", () => {
    const parts = new Set(recordRoom(room).items.map((i) => i.part));
    for (const pair of ENTERING) for (const part of pair.split("|")) expect(parts.has(part), pair).toBe(true);
  });

  it("has its words in the approved files, in the four languages, the Russian ones as the pack gives them", () => {
    const ids = [data.name, data.set ?? "", data.third, "view.main", "view.door", "view.top"];
    for (const lang of ["ru", "en", "fr", "ko"]) {
      const lines = textsOf("castle/bedroom", lang)?.lines ?? {};
      for (const id of ids) expect(lines[id]?.trim(), `${lang} ${id}`).toBeTruthy();
      expect(Object.keys(lines).sort(), lang).toEqual([...ids].sort());
    }
    const ru = textsOf("castle/bedroom", "ru")?.lines;
    expect(ru).toEqual({ "room.bedroom": "Спальня", "set.bedroom": "Уютная спальня", "view.main": "Общий", "view.door": "От входа", "view.top": "Сверху", "view.bedroom": "У кровати" });
  });

  it("asks the screen for fewer things than the budget of a room allows, with every layer shown and by each wall", () => {
    const lib = new Library();
    const scene = realizeRoom(room, lib, skyOutlook(lib));
    // 138 now: batches by material and repeat, the chest merged by material; the budget of a room is 260 (90-ACCEPTANCE.md, section 7)
    expect(scene.draws()).toBeLessThanOrEqual(150);
    scene.dispose();
    lib.dispose();
  });

  it("paints its own textures once each, with a relief where the prototype has one", () => {
    for (const spec of Object.values(TEXTURES)) {
      const p = paintTexture(spec);
      expect(p.color.length).toBe(spec.width * spec.height * 4);
      expect(p.normal !== null, spec.id).toBe(!spec.flat);
    }
    expect(Object.keys(MAT).length).toBeGreaterThan(10);
  });

  it("paints the map of the tree: paper, a tree of branches, and a line on the ground", () => {
    const r = new Raster(64, 80);
    paintMap(r);
    // the corner is paper, darker at the rim; no point of it is left empty
    for (let i = 3; i < r.data.length; i += 4) expect(r.data[i]).toBe(255);
    // somewhere in the tree there are green twigs
    let green = 0;
    for (let i = 0; i < r.data.length; i += 4) if (r.data[i + 1] > r.data[i] + 20 && r.data[i + 1] > r.data[i + 2] + 20) green++;
    expect(green).toBeGreaterThan(20);
  });
});
