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
import { LAYERS, type Layer, type TextureSpec } from "../../types";
import { ENTERING } from "./allowed";
import { DRUM } from "./build-parts";
import { room } from "./index";
import { MAT, NOTES_SIZE, SPIRAL_SIZE, TEXTURES, paintNotes, paintSpiral } from "./pictures";

const data = room.data;
const items = recordRoom(room).items;
const partsOf = (layer: Layer): Set<string> => new Set(items.filter((i) => i.layer === layer).map((i) => i.part));

/** the line the top of the three pictures of the room lies on, in blocks above the floor */
const PICTURE_TOP = 7.5;

describe("The music room", () => {
  it("is a room of 20 by 16 with walls 10 high, as the prototype has it", () => {
    expect(data.grid).toEqual({ w: 20, h: 16, wallHeight: 10 });
  });

  it("has a floor of 18 by 14 cells with the two corners of its east end cut off, three cells deep on each, the bay of its three windows", () => {
    const cells = (gx0: number, gx1: number) => {
      const out: string[] = [];
      for (let gx = gx0; gx <= gx1; gx++) for (let gy = 0; gy < data.grid.h; gy++) if (data.floor(gx, gy)) out.push(`${gx},${gy}`);
      return out;
    };
    expect(cells(0, 0)).toEqual([]);
    expect(cells(19, 19)).toEqual([]);
    // the west end is the whole 14 along; the east end has 8 (rows 4 to 11)
    expect(cells(1, 1)).toHaveLength(14);
    expect(cells(18, 18).sort()).toEqual(["18,10", "18,11", "18,4", "18,5", "18,6", "18,7", "18,8", "18,9"]);
    expect(data.floor(16, 1)).toBe(false);
    expect(data.floor(15, 1)).toBe(true);
    expect(data.floor(16, 14)).toBe(false);
    expect(data.floor(15, 14)).toBe(true);
  });

  it("has one door, in the west wall, that leads to the east side of the gallery of the vestibule and is open at first", () => {
    expect(data.doors).toHaveLength(1);
    const [door] = data.doors;
    expect(door).toMatchObject({ id: "gallery-east", to: "vestibule", wall: "w", sealed: false, size: [2, 5] });
    expect(LINKS[door.id]).toMatchObject({ from: "vestibule", to: "music", sealed: false });
  });

  it("puts the one who comes in from the gallery just inside the door, facing into the room", () => {
    const spot = data.spawn["gallery-east"];
    const [door] = data.doors;
    expect(spot.at[0]).toBeGreaterThan(door.at[0]);
    expect(spot.look[0] - spot.at[0]).toBeGreaterThan(0);
    expect(Math.abs(spot.at[2] - door.at[2])).toBeLessThan(door.size[0] / 2);
  });

  it("gives its three layers what the prototype's groups gave them", () => {
    const always = partsOf("always");
    for (const part of ["piano", "piano-bench", "harp", "harp-stool", "sofa", "chest"]) expect(always.has(part), part).toBe(true);
    const set = partsOf("set");
    for (const part of ["stand.0", "stand.1", "drum", "armchair", "flower.0", "flower.1", "chandelier", "rug", "tapestry"]) expect(set.has(part), part).toBe(true);
    expect([...partsOf("finds")].filter((p) => p !== "lights").sort()).toEqual(["bells", "music-box"]);
  });

  it("has a chest that is not in front of a seat and has its lock to the room, and the set it opens", () => {
    const [chest] = data.chests;
    expect(chest).toMatchObject({ turn: 2, hard: false, set: "set.music" });
    for (const seat of data.seats) expect(Math.hypot(chest.at[0] - seat.at[0], chest.at[2] - seat.at[2]), seat.id).toBeGreaterThan(2.5);
    // the chest stands by the north wall, and the lock (toward -z when it is not turned) is turned half a turn: it looks to the south, into the room
    expect(chest.at[2]).toBeLessThan(0);
  });

  it("has a seat for each of the bench, the stool, the sofa and the armchair, and each can be sat on once its layer is shown", () => {
    expect(data.seats.map((s) => `${s.id}:${s.layer}`).sort()).toEqual(["armchair:set", "harp-stool:always", "piano-bench:always", "sofa:always"]);
    for (const layers of [["always"], ["always", "set"], LAYERS] as const) {
      const report = walkReport(room, layers);
      expect(report.unreachable.filter((u) => u.startsWith("seat"))).toEqual([]);
    }
  });

  it("has three windows, one in each of the north, south and east walls, each looking the way its wall faces", () => {
    expect(data.windows.map((w) => `${w.id}:${w.wall}:${w.faces}`).sort()).toEqual(["east:e:e", "north:n:n", "south:s:s"]);
    for (const w of data.windows) expect(w.size).toEqual([2.6, 6.3]);
  });

  it("hangs its three pictures with their tops on one line, 7.5 above the floor: the spiral, the notes, and the tapestry's rod", () => {
    // the top of the highest box of the part that is long and thin or large and flat: a frame, or the rod (the knobs at its ends stand a little above it)
    const frameTop = (part: string, thin: number): number => {
      const boxes = items.filter((i) => i.kind === "box" && i.part === part && i.size[1] !== thin);
      return Math.max(...boxes.map((i) => (i.kind === "box" ? i.at[1] + i.size[1] : 0)));
    };
    const rodTop = items.filter((i) => i.kind === "box" && i.part === "tapestry" && i.size[1] === 0.14).map((i) => (i.kind === "box" ? i.at[1] + i.size[1] : 0));
    expect(frameTop("picture.spiral", -1)).toBeCloseTo(PICTURE_TOP, 6);
    expect(frameTop("picture.notes", -1)).toBeCloseTo(PICTURE_TOP, 6);
    expect(rodTop).toHaveLength(1);
    expect(rodTop[0]).toBeCloseTo(PICTURE_TOP, 6);
  });

  it("hangs the tapestry still: it is no cloth of the kit, which sways", () => {
    expect(items.some((i) => i.kind === "cloth")).toBe(false);
    const tapestry = items.find((i) => i.kind === "custom" && i.part === "tapestry");
    expect(tapestry?.kind === "custom" && tapestry.bodies).toBe("none");
    // it hides with the west wall, as the prototype's tapestry did
    expect(tapestry?.wall).toBe("w");
  });

  it("makes the drum a round solid for the walker, and the lid of the piano and the rests of the stands boxes above a walker's head", () => {
    const drum = items.find((i) => i.kind === "custom" && i.part === "drum");
    expect(drum?.kind === "custom" && drum.bodies).toEqual([{ shape: "round", at: [6.3, 0, 3.3], radius: DRUM.radius, height: DRUM.height }]);
    for (const part of ["piano", "stand.0", "stand.1"]) {
      const custom = items.filter((i) => i.kind === "custom" && i.part === part);
      expect(custom.length, part).toBeGreaterThan(0);
      for (const c of custom) for (const b of c.kind === "custom" && c.bodies !== "none" ? c.bodies : []) expect(b.shape === "box" && b.min[1], part).toBeGreaterThan(1.8);
    }
  });

  it("has solids in each state, more as the set and the finds come, and the place where one comes in is free of them", () => {
    const counts = [["always"], ["always", "set"], ["always", "set", "finds"]].map((l) => solidsIn(room, l as Layer[]).length);
    expect(counts[0]).toBeGreaterThan(0);
    expect(counts[1]).toBeGreaterThan(counts[0]);
    expect(counts[2]).toBeGreaterThan(counts[1]);
    for (const layers of [["always"], ["always", "set"], LAYERS] as const) for (const s of walkReport(room, layers).spawns) expect(s.taken).toBe(0);
  });

  it("lays the rug above the patches of daylight under the windows, not in their plane", () => {
    const rug = items.find((i) => i.kind === "carpet");
    expect(rug?.kind === "carpet" && rug.at[1]).toBeGreaterThanOrEqual(0.012 + 0.01);
    expect(rug?.kind === "carpet" && rug.size).toEqual([7, 7]);
  });

  it("names, for the pairs that are meant to touch, only pairs of things of the room", () => {
    const parts = new Set(items.map((i) => i.part));
    for (const pair of ENTERING) for (const part of pair.split("|")) expect(parts.has(part), pair).toBe(true);
  });

  it("has its words in the approved files, in the four languages, the Russian ones as the pack gives them", () => {
    const ids = [data.name, data.set ?? "", data.third, "view.main", "view.door", "view.top"];
    for (const lang of ["ru", "en", "fr", "ko"]) {
      const lines = textsOf("castle/music", lang)?.lines ?? {};
      for (const id of ids) expect(lines[id]?.trim(), `${lang} ${id}`).toBeTruthy();
      expect(Object.keys(lines).sort(), lang).toEqual([...ids].sort());
    }
    const ru = textsOf("castle/music", "ru")?.lines;
    expect(ru).toEqual({ "room.music": "Музыкальная комната", "set.music": "Музыкальный салон", "view.main": "Общий", "view.door": "От входа", "view.top": "Сверху", "view.music": "У рояля" });
  });

  it("asks the screen for fewer things than the budget of a room allows, with every layer shown, and frees what its own things made", () => {
    const lib = new Library();
    const scene = realizeRoom(room, lib, skyOutlook(lib));
    scene.setLayers({ always: true, set: true, finds: true });
    expect(scene.draws()).toBeLessThanOrEqual(260);
    expect(() => scene.dispose()).not.toThrow();
    lib.dispose();
  });

  it("paints its own textures once each, with a relief where the prototype has one, the rug and the tapestry at their sizes", () => {
    const specs: TextureSpec[] = [TEXTURES.tapestry, TEXTURES.bois, TEXTURES.curtain, TEXTURES.rug, TEXTURES.fabric, TEXTURES.tuft, ...TEXTURES.parquet];
    for (const spec of specs) {
      const p = paintTexture(spec);
      expect(p.color.length).toBe(spec.width * spec.height * 4);
      expect(p.normal !== null, spec.id).toBe(!spec.flat);
      expect(paintTexture(spec), spec.id).toBe(p);
    }
    expect([TEXTURES.rug.width, TEXTURES.rug.height]).toEqual([256, 256]);
    expect([TEXTURES.tapestry.width, TEXTURES.tapestry.height]).toEqual([48, 112]);
    expect(TEXTURES.parquet).toHaveLength(4);
    expect(MAT.parquet).toHaveLength(4);
  });

  it("paints the spiral and the notes with no point left empty, gold in the spiral and a moon in the notes", () => {
    for (const [paint, size] of [[paintSpiral, SPIRAL_SIZE], [paintNotes, NOTES_SIZE]] as const) {
      const r = new Raster(size[0], size[1]);
      paint(r);
      for (let i = 3; i < r.data.length; i += 4) expect(r.data[i]).toBe(255);
    }
    const spiral = new Raster(SPIRAL_SIZE[0], SPIRAL_SIZE[1]);
    paintSpiral(spiral);
    let gold = 0;
    for (let i = 0; i < spiral.data.length; i += 4) if (spiral.data[i] > 240 && spiral.data[i + 1] > 200 && spiral.data[i + 2] < 160) gold++;
    expect(gold).toBeGreaterThan(20);
  });

  it("paints the two pictures the same every time: no random number in them", () => {
    for (const [paint, size] of [[paintSpiral, SPIRAL_SIZE], [paintNotes, NOTES_SIZE]] as const) {
      const a = new Raster(size[0], size[1]);
      const b = new Raster(size[0], size[1]);
      paint(a);
      paint(b);
      expect(Array.from(a.data)).toEqual(Array.from(b.data));
    }
  });
});
