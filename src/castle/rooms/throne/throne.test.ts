import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { textsOf } from "@/explain/texts";
import { LINKS } from "../../ids";
import { recordRoom } from "../../kit/builder";
import { solidsIn, walkReport } from "../../kit/check";
import { Library } from "../../kit/library";
import { skyOutlook } from "../../kit/outlook";
import { paintTexture } from "../../kit/paint";
import { floorHeight } from "../../kit/reach";
import { realizeRoom } from "../../kit/realize";
import { Raster } from "../../kit/raster";
import { LAYERS, type BoxItem, type FogItem, type Layer } from "../../types";
import { ENTERING } from "./allowed";
import { makeGem } from "./gem";
import { room } from "./index";
import { MAT, TEXTURES, paintDusk, paintStars } from "./pictures";

const data = room.data;
const items = () => recordRoom(room).items;
const boxes = (part: string): BoxItem[] => items().filter((i): i is BoxItem => i.kind === "box" && i.part === part);
const partsOf = (layer: Layer): Set<string> => new Set(items().filter((i) => i.layer === layer).map((i) => i.part));

describe("The throne room", () => {
  it("is a room of 40 by 38 with walls 13 high, as the prototype has it", () => {
    expect(data.grid).toEqual({ w: 40, h: 38, wallHeight: 13 });
  });

  it("has the floor of the prototype: a narrow end, a cross hall with its side halls, a nave, and nothing round them", () => {
    let cells = 0;
    for (let gx = 0; gx < 40; gx++) for (let gy = 0; gy < 38; gy++) if (data.floor(gx, gy)) cells++;
    expect(cells).toBe(14 * 8 + 36 * 11 + 22 * 6);
    // the throne's end, the side halls, the nave, and the walls that cut them
    expect(data.floor(19, 1)).toBe(true);
    expect(data.floor(2, 14)).toBe(true);
    expect(data.floor(37, 14)).toBe(true);
    expect(data.floor(19, 25)).toBe(true);
    expect(data.floor(1, 14)).toBe(false);
    expect(data.floor(5, 3)).toBe(false);
    expect(data.floor(5, 22)).toBe(false);
    expect(data.floor(19, 26)).toBe(false);
  });

  it("has three doors: the portal, open, to the vestibule; the sealed ones of the side halls, to the greenhouse in the west and the tower in the east", () => {
    expect(data.doors.map((d) => `${d.id}:${d.wall}:${d.to}:${d.sealed}`).sort()).toEqual(["hall-east:e:tower:true", "hall-west:w:greenhouse:true", "portal:s:vestibule:false"]);
    for (const door of data.doors) {
      const link = LINKS[door.id];
      // the portal links the vestibule to this room, so its far side is the vestibule; the others lead out of this room
      expect(link, door.id).toMatchObject({ sealed: door.sealed });
      expect(door.id === "portal" ? [link.to, link.from] : [link.from, link.to], door.id).toEqual(["throne", door.to]);
      expect(door.picture, door.id).toBe(link.picture);
    }
    // the west side is the greenhouse, the east side the tower, as outside the castle
    expect(data.doors.find((d) => d.id === "hall-west")?.at[0]).toBeLessThan(0);
    expect(data.doors.find((d) => d.id === "hall-east")?.at[0]).toBeGreaterThan(0);
  });

  it("puts the one who comes in just inside the door, facing the room, on the floor, for each door", () => {
    for (const door of data.doors) {
      const spot = data.spawn[door.id];
      const along = door.wall === "s" ? 2 : 0;
      const across = door.wall === "s" ? 0 : 2;
      // nearer the middle of the room than the doorway is, and looking from the door into the room
      expect(Math.abs(spot.at[along]), door.id).toBeLessThan(Math.abs(door.at[along]));
      expect(Math.sign(spot.look[along] - spot.at[along]), door.id).toBe(Math.sign(-door.at[along]));
      expect(Math.abs(spot.at[across] - door.at[across]), door.id).toBeLessThan(door.size[0] / 2);
    }
  });

  it("gives its three layers what the prototype's groups gave them", () => {
    const always = partsOf("always");
    for (const part of ["floor", "wall", "dais", "throne", "jewel", "carpet", "beams", "column.0", "column.7", "brazier.0", "brazier.1", "chest", "door-leaves", "fog"]) expect(always.has(part), part).toBe(true);
    for (const part of ["seal.hall-west", "seal.hall-east", "open.hall-west", "open.hall-east", "picture.hall-west", "picture.hall-east"]) expect(always.has(part), part).toBe(true);
    const set = partsOf("set");
    for (const part of ["bench.0", "bench.5", "armchair.0", "armchair.1", "chandelier.0", "chandelier.1", "plant.0", "plant.5", "tapestry.0", "tapestry.1"]) expect(set.has(part), part).toBe(true);
    expect([...partsOf("finds")].filter((p) => p !== "lights").sort()).toEqual(["crystals", "rabbit"]);
  });

  it("has a chest that is not in front of a bench, with its lock to the room and room in front of it to open it", () => {
    const [chest] = data.chests;
    expect(chest).toMatchObject({ turn: 2, hard: false, set: "set.throne" });
    for (const seat of data.seats) expect(Math.hypot(chest.at[0] - seat.at[0], chest.at[2] - seat.at[2]), seat.id).toBeGreaterThan(2.5);
    // the lock looks to +z when the chest is turned twice; the cells a step in front of it are floor
    const ahead = [chest.at[0], chest.at[2] + 1.5] as const;
    expect(data.floor(Math.round(ahead[0] + 19.5), Math.round(ahead[1] + 18.5))).toBe(true);
    expect(recordRoom(room).items.filter((i) => i.kind === "chest")).toHaveLength(1);
  });

  it("has a seat for the throne, each armchair and each bench, and each can be sat on after its layer is shown", () => {
    expect(data.seats.map((s) => `${s.id}:${s.layer}`).sort()).toEqual([
      "bench-east-north:set",
      "bench-east-south:set",
      "bench-south-east:set",
      "bench-south-west:set",
      "bench-west-north:set",
      "bench-west-south:set",
      "chair-east:set",
      "chair-west:set",
      "throne:always",
    ]);
    for (const layers of [["always"], ["always", "set"], ["always", "set", "finds"]] as const) {
      const report = walkReport(room, layers);
      expect(report.unreachable.filter((u) => u.startsWith("seat")), layers.join("+")).toEqual([]);
    }
    // the throne is higher than the benches and the chairs: it stands on its dais
    const high = (id: string) => data.seats.find((s) => s.id === id)?.height ?? 0;
    expect(high("throne")).toBeGreaterThan(high("chair-west"));
    expect(high("chair-west")).toBeGreaterThan(high("bench-south-west"));
  });

  it("has eight windows, each looking the way its wall faces", () => {
    expect(data.windows.map((w) => `${w.id}:${w.wall}:${w.faces}`).sort()).toEqual([
      "back-east:n:n",
      "back-west:n:n",
      "hall-south-east:s:s",
      "hall-south-west:s:s",
      "nave-east:e:e",
      "nave-west:w:w",
      "transept-north-east:n:n",
      "transept-north-west:n:n",
    ]);
  });

  it("has solids in each state, more as the set and the finds come, and the places where one comes in are free of them", () => {
    const counts = [["always"], ["always", "set"], ["always", "set", "finds"]].map((l) => solidsIn(room, l as Layer[]).length);
    expect(counts[0]).toBeGreaterThan(0);
    expect(counts[1]).toBeGreaterThan(counts[0]);
    expect(counts[2]).toBeGreaterThan(counts[1]);
    for (const layers of [["always"], ["always", "set"], LAYERS] as const) for (const s of walkReport(room, layers).spawns) expect(s.taken).toBe(0);
  });

  it("has a doorway in the walls where each door is: 2 across, 7 high for the portal and 4 high for the sealed ones, with a stone block over it", () => {
    const walls = boxes("wall");
    // the portal: no block of the wall in the 2 across the doorway, below 7, in the row of the south wall it is in
    expect(walls.filter((i) => Math.abs(i.at[0]) < 0.99 && Math.abs(i.at[2] - 7.5) < 0.01 && i.at[1] < 7)).toEqual([]);
    // the side doors: the middle cell of the wall is open below 4, and the cells beside it are cut half through
    for (const x of [-18.5, 18.5]) {
      const cells = walls.filter((i) => Math.abs(i.at[0] - x) < 0.01 && i.at[2] > -6.1 && i.at[2] < -2.9 && i.at[1] < 4);
      expect(cells.filter((i) => Math.abs(i.at[2] + 4.5) < 0.3)).toEqual([]);
      expect(cells.length).toBeGreaterThan(0);
      for (const c of cells) expect(c.size[2], "a half block beside the door").toBe(0.5);
    }
    // a block of the wall over each doorway: the lintel of the portal hangs over it
    expect(boxes("wall").some((i) => Math.abs(i.at[0]) < 0.01 && i.size[0] === 3.2 && i.at[1] < 7)).toBe(true);
  });

  it("has sealed doors that give way to an open doorway: the seal and the open doorway are parts of their own, and the picture over each stays", () => {
    const all = items();
    for (const door of ["hall-west", "hall-east"]) {
      expect(all.filter((i) => i.part === `seal.${door}`).length, `seal.${door}`).toBeGreaterThan(5);
      expect(all.filter((i) => i.part === `open.${door}`).some((i) => i.kind === "fog"), `open.${door}`).toBe(true);
      expect(all.filter((i) => i.part === `picture.${door}`).some((i) => i.kind === "picture"), `picture.${door}`).toBe(true);
    }
    // the portal is never sealed
    expect(all.some((i) => i.part.endsWith(".portal"))).toBe(false);
    // the fog of each doorway lies in the wall, between the room and the open air
    const fogs = all.filter((i): i is FogItem => i.kind === "fog" && i.part.startsWith("open."));
    expect(fogs).toHaveLength(2);
    for (const f of fogs) expect(Math.abs(f.at[0])).toBeGreaterThan(18);
  });

  it("has dais steps that are steps of the kit, half a block high each, three steps for the 1.5 of the throne's seat to stand on, and none of them is a 'no solid'", () => {
    const steps = boxes("dais").filter((i) => i.mat.id === "kit.stone");
    expect(steps.length).toBeGreaterThan(30);
    for (const s of steps) expect(s).toMatchObject({ body: true, step: true });
    expect(boxes("dais").filter((i) => i.body && !i.step)).toEqual([]);
    // the floor is 1.5 over the top step, and the one who comes in from the nave climbs to the throne
    const solids = solidsIn(room, ["always"]);
    expect(floorHeight(solids, 0, -17.5)).toBe(1.5);
    expect(floorHeight(solids, 0, 0)).toBe(0);
    const tops = new Set(steps.map((s) => +(s.at[1] + s.size[1]).toFixed(2)));
    expect([...tops].sort()).toEqual([0.5, 1, 1.5]);
    // the throne's seat stands on the top step: its cushion is 0.5 + 1.59 + 0.2 above the floor
    expect(data.seats.find((s) => s.id === "throne")?.height).toBeCloseTo(2.29, 2);
  });

  it("names, for the pairs that are meant to touch, only pairs of things of the room", () => {
    const parts = new Set(items().map((i) => i.part));
    for (const pair of ENTERING) for (const part of pair.split("|")) expect(parts.has(part), pair).toBe(true);
  });

  it("has its words in the approved files, in the four languages, the Russian ones as the pack gives them", () => {
    const ids = [data.name, data.set ?? "", data.third, "view.main", "view.door", "view.top"];
    for (const lang of ["ru", "en", "fr", "ko"]) {
      const lines = textsOf("castle/throne", lang)?.lines ?? {};
      for (const id of ids) expect(lines[id]?.trim(), `${lang} ${id}`).toBeTruthy();
      expect(Object.keys(lines).sort(), lang).toEqual([...ids].sort());
    }
    const ru = textsOf("castle/throne", "ru")?.lines;
    expect(ru).toEqual({ "room.throne": "Тронный зал", "set.throne": "Парадный зал", "view.main": "Общий", "view.door": "От входа", "view.top": "Сверху", "view.throne": "У трона" });
  });

  it("asks the screen for fewer things than the budget of a room allows, with every layer shown", () => {
    const lib = new Library();
    const scene = realizeRoom(room, lib, skyOutlook(lib));
    // the budget of a room is 260 (90-ACCEPTANCE.md, section 7)
    expect(scene.draws()).toBeLessThanOrEqual(260);
    expect(scene.draws()).toBeLessThanOrEqual(DRAWS);
    scene.dispose();
    lib.dispose();
  });

  it("shows the seal of a door or its open doorway, and not both", () => {
    const lib = new Library();
    const scene = realizeRoom(room, lib, skyOutlook(lib));
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 20, 0);
    const tick = { time: 0, dt: 0.016, still: false, night: 0 };
    scene.setSealed("hall-west", true);
    scene.update(tick, camera, { cut: false });
    const sealed = scene.draws();
    scene.setSealed("hall-west", false);
    scene.update(tick, camera, { cut: false });
    const open = scene.draws();
    // the seal is a good few things to draw (a leaf, a frame, chains, a lock, candlesticks); the open doorway is fog and candlesticks
    expect(open).toBeLessThan(sealed);
    scene.dispose();
    lib.dispose();
  });

  it("paints its own textures once each, with a relief where the prototype has one", () => {
    for (const spec of Object.values(TEXTURES)) {
      const p = paintTexture(spec);
      expect(p.color.length).toBe(spec.width * spec.height * 4);
      expect(p.normal !== null, spec.id).toBe(!spec.flat);
    }
    expect(Object.keys(MAT)).toEqual(["panel", "plaster", "rail"]);
  });

  it("paints the two pictures over the doors in full, with a frame, and with the glow the pack asks of them: stars and lit windows", () => {
    for (const paint of [paintDusk, paintStars]) {
      const r = new Raster(64, 44);
      paint(r);
      for (let i = 3; i < r.data.length; i += 4) expect(r.data[i]).toBe(255);
      // the frame of the picture is the same gold line at the corners of both
      const at = (x: number, y: number) => [...r.data.slice((y * 64 + x) * 4, (y * 64 + x) * 4 + 3)];
      expect(at(1, 1)).toEqual(at(62, 42));
      // there are bright points in it: stars, glass, windows
      let bright = 0;
      for (let i = 0; i < r.data.length; i += 4) if (r.data[i] > 240 && r.data[i + 1] > 220) bright++;
      expect(bright, paint.name).toBeGreaterThan(20);
    }
    // the two are not the same picture
    const a = new Raster(64, 44);
    const b = new Raster(64, 44);
    paintDusk(a);
    paintStars(b);
    expect(Buffer.from(a.data).equals(Buffer.from(b.data))).toBe(false);
  });
});

describe("The jewel of the throne", () => {
  const made = () => {
    const live = makeGem(THREE, 0, 7, -17.8, -17.7, [0.05, 7.07, -17.7]);
    const gem = live.object.children.find((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh);
    const sprites = live.object.children.filter((c): c is THREE.Sprite => (c as THREE.Sprite).isSprite);
    if (!gem) throw new Error("no jewel");
    /** one frame of the world's clock; the shine of the stone, the opacity of the halo and of the spark, and the size of the spark after it */
    const draw = (time: number, night: number, still = false) => {
      const moved = live.frame?.({ time, dt: 1 / 60, still, night });
      const [halo, spark] = sprites;
      return { moved, shine: (gem.material as THREE.MeshPhongMaterial).emissiveIntensity, halo: halo.material.opacity, spark: spark.material.opacity, size: spark.scale.x, turn: spark.material.rotation };
    };
    return { live, gem, sprites, draw };
  };

  it("is a cut stone of eight facets with a halo and a spark, and is no solid", () => {
    const { gem, sprites } = made();
    expect(sprites).toHaveLength(2);
    // eight facets of three triangles
    expect(gem.geometry.getAttribute("position").count).toBe(8 * 3 * 3);
    const jewel = items().filter((i) => i.kind === "custom" && i.part === "jewel");
    expect(jewel).toHaveLength(1);
    expect(jewel[0].kind === "custom" && jewel[0].bodies).toBe("none");
  });

  it("shines more in the evening than by day, as the number of the evening the world gives goes from 0 to 1", () => {
    const { draw } = made();
    const day = draw(1, 0).shine;
    const evening = draw(1, 1).shine;
    expect(evening).toBeGreaterThan(day + 0.25);
    expect(day).toBeGreaterThan(0.26);
  });

  it("breathes with the time of the world's clock, and says it moved", () => {
    const { draw } = made();
    const values = new Set([0, 1, 2, 3, 4].map((time) => draw(time, 0).shine.toFixed(3)));
    expect(values.size).toBeGreaterThan(2);
    expect(draw(5, 0).moved).toBe(true);
  });

  it("stands when the clock stands or the motion is to be less: the same pose whatever the time, and it says nothing moved", () => {
    const { draw } = made();
    const first = draw(7, 0.5, true);
    expect(first.moved).toBe(false);
    for (const time of [0, 3.3, 99]) expect(draw(time, 0.5, true)).toEqual(first);
    // the evening still reaches a jewel that stands
    expect(draw(7, 1, true).shine).toBeGreaterThan(first.shine);
  });

  it("frees what it made when the room goes, and the room does not touch the screen's hooks: no `onBeforeRender` on any part of it", () => {
    const { live, gem, sprites } = made();
    let freed = 0;
    for (const t of [gem.geometry, gem.material as THREE.Material, ...sprites.map((s) => s.material), ...sprites.map((s) => s.material.map as THREE.Texture)]) t.addEventListener("dispose", () => freed++);
    live.release?.();
    expect(freed).toBe(6);
    live.object.traverse((o) => expect(Object.prototype.hasOwnProperty.call(o, "onBeforeRender")).toBe(false));
  });
});

/** the number of things the room asks the screen to draw, with all layers shown: a number that was counted, and the test fails when the room asks for more */
const DRAWS = 230;
