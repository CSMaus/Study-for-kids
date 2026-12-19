import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { Tick } from "@/world/guest";
import type { Item, Live, RoomModule, TextureSpec } from "../types";
import { Builder, solidsOf, solidsShown } from "./builder";
import { facesOf, flickering, entering, sharedArea, type Face } from "./faces";
import { BIG_PICTURE, hangPictureAcross, type Hanging } from "./furnish";
import { hs } from "./hash";
import { Library } from "./library";
import { M } from "./materials";
import { skyOutlook } from "./outlook";
import { forgetPainted, paintTexture, paintedCount } from "./paint";
import { Raster } from "./raster";
import { CELL, STEP_MOST, cellsOf, floorAt, floorHeight, isFree, pockets, reached, takenNear, touchable } from "./reach";
import { realizeRoom } from "./realize";
import { TX } from "./textures";
import { TX16 } from "./textures16";
import { archPts, archWindow } from "./window";

const GRID = { w: 12, h: 10, wallHeight: 8 };
const LOOK = { position: [0, 1, 0], target: [0, 0, 0] } as const;

/** a room of nothing: the numbers a module has to have, so a test can place things with a builder */
const stub = (build: RoomModule["build"]): RoomModule => ({
  data: {
    id: "bedroom",
    name: "room.test",
    set: null,
    third: "view.test",
    grid: GRID,
    floor: (gx, gy) => gx >= 1 && gy >= 1 && gx <= GRID.w - 2 && gy <= GRID.h - 2,
    doors: [],
    chests: [],
    seats: [],
    finds: [],
    spawn: {},
    views: { main: LOOK, door: LOOK, near: LOOK, top: LOOK },
    windows: [],
  },
  build,
});

describe("The textures of the kit", () => {
  it("are painted once for the life of the page, however many rooms and materials ask for them", () => {
    forgetPainted();
    const before = paintedCount();
    paintTexture(TX.wood);
    paintTexture(TX.wood);
    const lib = new Library();
    lib.texture(TX.wood);
    lib.material(M.wood);
    lib.material(M.plank);
    // the plank material has the wood's texture: one painting for the three asks
    expect(paintedCount() - before).toBe(1);
    lib.dispose();
    const other = new Library();
    other.texture(TX.wood);
    expect(paintedCount() - before).toBe(1);
    other.dispose();
  });

  it("are painted from their numbers alone: the same bytes every time, a normal map for each that has relief", () => {
    forgetPainted();
    const a = paintTexture(TX.carved);
    forgetPainted();
    const b = paintTexture(TX.carved);
    expect([...a.color]).toEqual([...b.color]);
    expect(a.normal).not.toBeNull();
    expect(a.width * a.height * 4).toBe(a.color.length);
    // the wall textures have no relief
    expect(paintTexture(TX16.wall).normal).toBeNull();
  });

  it("have colours inside the range of a byte and a normal that points out of the face", () => {
    for (const spec of Object.values(TX) as TextureSpec[]) {
      const p = paintTexture(spec);
      expect(p.color.length, spec.id).toBe(spec.width * spec.height * 4);
      if (p.normal) for (let i = 2; i < p.normal.length; i += 4) expect(p.normal[i], spec.id).toBeGreaterThanOrEqual(127);
    }
  });

  it("give the same number for the same pair, and a different one for a different pair", () => {
    expect(hs(3, 9)).toBe(hs(3, 9));
    expect(hs(3, 9)).not.toBe(hs(9, 3));
    for (let i = 0; i < 1000; i++) expect(hs(i, 7)).toBeLessThan(1);
  });
});

describe("The library of materials", () => {
  it("makes one material for a name and one clone for a pattern and its repeat", () => {
    const lib = new Library();
    const a = lib.material(M.door);
    expect(lib.material(M.door)).toBe(a);
    const r1 = lib.repeated(M.door, 3, 4);
    expect(lib.repeated(M.door, 3, 4)).toBe(r1);
    const r2 = lib.repeated(M.door, 1, 4);
    expect(r2).not.toBe(r1);
    expect(lib.cloneCount).toBe(2);
    expect(lib.materialCount).toBe(1);
    lib.dispose();
  });

  it("writes colours as they are written: the library does not convert them", () => {
    const lib = new Library();
    const m = lib.material(M.goldPlain) as unknown as { color: { r: number; g: number; b: number } };
    // 0xe8b840: 232 of 255 in red, written as it is and not converted to linear light
    expect(m.color.r).toBeCloseTo(232 / 255, 4);
    lib.dispose();
  });

  it("registers the glow materials, which shine by themselves, once", () => {
    const lib = new Library();
    lib.material(M.glass);
    lib.material(M.glass);
    lib.material(M.crystal);
    expect(lib.glows).toHaveLength(2);
    lib.dispose();
  });
});

describe("The raster", () => {
  it("draws a rectangle, mixes what is drawn with part of its opacity, and leaves what is outside", () => {
    const r = new Raster(4, 4);
    r.rect(1, 1, 2, 2, 0xff0000);
    expect([...r.data.slice(((1 * 4) + 1) * 4, ((1 * 4) + 1) * 4 + 4)]).toEqual([255, 0, 0, 255]);
    r.rect(1, 1, 1, 1, 0x0000ff, 0.5);
    expect(r.data[(1 * 4 + 1) * 4 + 2]).toBeGreaterThan(100);
    r.rect(-5, -5, 3, 3, 0x00ff00);
    r.rect(3, 3, 9, 9, 0x00ff00);
    expect(r.data[3]).toBe(0);
  });
});

describe("The builder", () => {
  it("records every box with its layer, its wall and the thing it belongs to, and makes a solid of it", () => {
    const b = new Builder(GRID);
    b.into("set", "e").as("lamp");
    b.box(M.gold, 1, 0, 2, 0.5, 2, 0.5);
    const [item] = b.items as Extract<Item, { kind: "box" }>[];
    expect(item).toMatchObject({ layer: "set", wall: "e", part: "lamp", body: true });
    expect(solidsOf(b.items)[0]).toMatchObject({ layer: "set", part: "lamp", body: { shape: "box", min: [0.75, 0, 1.75], max: [1.25, 2, 2.25] } });
  });

  it("raises what is placed, and lets a box say it is no solid", () => {
    const b = new Builder(GRID);
    b.raise(0.5).box(M.gold, 0, 0, 0, 1, 1, 1, { body: false });
    expect(b.items[0]).toMatchObject({ at: [0, 0.5, 0], body: false });
    expect(solidsOf(b.items)).toEqual([]);
  });

  it("makes a solid of a chest, turned with it, and of a thing of its own that names its bodies, and none of what is flat", () => {
    const b = new Builder(GRID);
    b.chest(0, 0, false, 0);
    b.chest(3, 0, true, 1);
    b.carpet(TX.carpet, 2, 2, 0, 0.03, 0);
    b.fog(0, 1, 0, 1, 1, 0, 1);
    b.custom(() => {
      throw new Error("not made when a room is only recorded");
    }, [{ shape: "round", at: [2, 0, 2], radius: 0.5, height: 1 }]);
    b.custom(() => {
      throw new Error("not made");
    }, "none");
    const solids = solidsOf(b.items);
    expect(solids).toHaveLength(3);
    const [plain, turned] = solids.map((s) => s.body) as unknown as { shape: "box"; min: number[]; max: number[] }[];
    expect(plain.max[0] - plain.min[0]).toBeCloseTo(1.8);
    expect(turned.max[0] - turned.min[0]).toBeCloseTo(1);
    expect(turned.max[2] - turned.min[2]).toBeCloseTo(1.8);
  });

  it("gives the solids of the layers that are shown, no more", () => {
    const b = new Builder(GRID);
    b.into("always").box(M.gold, 0, 0, 0);
    b.into("set").box(M.gold, 2, 0, 0);
    b.into("finds").box(M.gold, 4, 0, 0);
    expect(solidsShown(b.items, ["always"])).toHaveLength(1);
    expect(solidsShown(b.items, ["always", "set"])).toHaveLength(2);
    expect(solidsShown(b.items, ["always", "set", "finds"])).toHaveLength(3);
  });

  it("measures the grid from the middle of the room, as the prototype's X and Z", () => {
    const b = new Builder({ w: 16, h: 12, wallHeight: 8 });
    expect(b.X(7.5)).toBe(0);
    expect(b.Z(5.5)).toBe(0);
    expect(b.X(0)).toBe(-7.5);
  });

  it("places the frame of a window with the builder and records its glass", () => {
    const b = new Builder(GRID);
    archWindow(b, { axis: "z", pos: -5, dir: 1, centre: 0, sill: 1.5, width: 2.6, height: 5, spot: "n", shift: 0 });
    expect(b.items.some((i) => i.kind === "window")).toBe(true);
    expect(b.items.filter((i) => i.kind === "box").length).toBeGreaterThan(20);
    const pts = archPts(2.6, 5);
    expect(pts[0]).toEqual([-1.3, 0]);
    expect(pts[pts.length - 1]).toEqual([1.3, 0]);
    expect(Math.max(...pts.map((p) => p[1]))).toBe(5);
  });
});

const face = (o: Partial<Face>): Face => ({ axis: "y", dir: 1, at: 0, a: [0, 1], b: [0, 1], part: "a", layer: "always", what: "box", ...o });

describe("The check of faces that shimmer", () => {
  it("finds two faces that look one way, lie in one plane and share an area", () => {
    const pairs = flickering([face({ part: "table" }), face({ part: "cloth", at: 0.005 })]);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].area).toBeCloseTo(1);
  });

  it("lets faces that look the other way, that are 0.01 apart, or that share too little pass", () => {
    expect(flickering([face({}), face({ dir: -1 })])).toEqual([]);
    expect(flickering([face({}), face({ at: 0.0101 })])).toEqual([]);
    expect(flickering([face({}), face({ a: [0.99, 2], b: [0.9, 2] })])).toEqual([]);
    expect(flickering([face({}), face({ axis: "x" })])).toEqual([]);
  });

  it("sees what the world's check does not: a round top lying on a round rim, a rug on a ring, a ring beside a rectangle", () => {
    const disc = face({ part: "soup", what: "flat", a: [-1, 1], b: [-1, 1], round: { ca: 0, cb: 0, radius: 1, inner: 0 } });
    const rim = face({ part: "pot", what: "flat", a: [-1.2, 1.2], b: [-1.2, 1.2], round: { ca: 0, cb: 0, radius: 1.2, inner: 0.9 } });
    expect(flickering([disc, face({ part: "pot", at: 0, a: [-1.2, 1.2], b: [-1.2, 1.2], round: { ca: 0, cb: 0, radius: 1.2, inner: 0 } })])).toHaveLength(1);
    // a ring (the rim of the pot) and a disc inside its hole share nothing
    expect(sharedArea(rim, face({ a: [-0.8, 0.8], b: [-0.8, 0.8], round: { ca: 0, cb: 0, radius: 0.8, inner: 0 } }))).toBeCloseTo(0, 1);
    // a disc of radius 1 is about pi in area, a rectangle that covers it shares all of that
    expect(sharedArea(disc, face({ a: [-2, 2], b: [-2, 2] }))).toBeCloseTo(Math.PI, 1);
  });

  it("finds a rug that lies on the top of a box and a window's glass in the plane of a frame", () => {
    const b = new Builder(GRID);
    b.as("table").box(M.wood, 0, 0, 0, 2, 1, 2);
    b.as("rug").carpet(TX.carpet, 2, 2, 0, 1, 0);
    expect(flickering(facesOf(b.items))).toHaveLength(1);
  });

  it("finds two solids of different things that enter one another, and lets the same thing and the named pairs be", () => {
    const b = new Builder(GRID);
    b.as("table").box(M.wood, 0, 0, 0, 2, 1, 2);
    b.as("chair").box(M.wood, 0.5, 0, 0, 2, 1, 2);
    b.as("table").box(M.wood, 0.2, 0.5, 0, 1, 1, 1);
    expect(entering(solidsOf(b.items))).toHaveLength(2);
    expect(entering(solidsOf(b.items), new Set(["chair|table"]))).toEqual([]);
    const touching = new Builder(GRID);
    touching.as("a").box(M.wood, 0, 0, 0, 1, 1, 1);
    touching.as("b").box(M.wood, 1.01, 0, 0, 1, 1, 1);
    expect(entering(solidsOf(touching.items))).toEqual([]);
  });
});

describe("The grid of a walker", () => {
  const room = stub((b) => {
    b.into("always").as("wall");
    // a wall across the middle of the room with a gap, and a table in the corner
    for (let gx = 0; gx < GRID.w; gx++) if (gx !== 3 && gx !== 4) b.box(M.stone, b.X(gx), 0, 0, 1, 3, 1);
    b.as("table").box(M.wood, -3, 0, -3, 1, 1, 1);
  });

  const recorded = () => {
    const b = new Builder(GRID);
    room.build(b);
    return solidsShown(b.items, ["always"]);
  };

  it("takes the cells near a solid between 0.3 and 1.8, and frees the rest", () => {
    const cells = cellsOf([6, 5], recorded(), 0.35, () => true);
    expect(isFree(cells, 3, 3)).toBe(true);
    expect(isFree(cells, -3, -3)).toBe(false);
    expect(isFree(cells, -3.4, -3)).toBe(false);
    expect(isFree(cells, -4, -3)).toBe(true);
  });

  it("reaches through a gap that is wide enough and not through one that is too narrow", () => {
    const solids = recorded();
    // the gap in the wall is 2 blocks wide: a walker of 0.35 passes it, and one that wants a way of 1.9 does not
    const narrow = cellsOf([6, 5], solids, 0.35, () => true);
    expect(touchable(narrow, reached(narrow, [0, 0, 3]), [-2, 0, -3], 0.5)).toBe(true);
    const wide = cellsOf([6, 5], solids, 0.95, () => true);
    expect(touchable(wide, reached(wide, [0, 0, 3]), [-2, 0, -3], 0.5)).toBe(false);
  });

  it("takes a floor that is not there for taken", () => {
    const cells = cellsOf([6, 5], [], 0.35, (x) => x < 0);
    expect(isFree(cells, -1, 0)).toBe(true);
    expect(isFree(cells, 1, 0)).toBe(false);
  });

  it("counts the taken cells round a point, and the pockets that cannot be reached", () => {
    const b = new Builder(GRID);
    b.as("wall");
    for (let gx = 0; gx < GRID.w; gx++) for (const gy of [0, GRID.h - 1]) b.box(M.stone, b.X(gx), 0, b.Z(gy), 1, 3, 1);
    for (let gy = 0; gy < GRID.h; gy++) for (const gx of [0, GRID.w - 1]) b.box(M.stone, b.X(gx), 0, b.Z(gy), 1, 3, 1);
    // a closed square in the middle: a pocket
    for (const [x, z] of [[-1.5, -1.5], [-0.5, -1.5], [0.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [-0.5, 1.5], [0.5, 1.5], [1.5, 1.5], [-1.5, -0.5], [-1.5, 0.5], [1.5, -0.5], [1.5, 0.5]]) b.box(M.stone, x, 0, z, 1, 3, 1);
    const cells = cellsOf([6, 5], solidsShown(b.items, ["always"]), 0.1, () => true);
    const seen = reached(cells, [3, 0, 3]);
    expect(seen.size).toBeGreaterThan(0);
    expect(pockets(cells, seen)).toBe(1);
    expect(takenNear(cells, [-1.5, 0, -1.5], 0.4)).toBeGreaterThan(0);
    expect(takenNear(cells, [3, 0, 3], 0.4)).toBe(0);
    expect(CELL).toBe(0.25);
  });
});

describe("The planes that add light", () => {
  const patch = (o: Partial<Face>): Face => face({ what: "daylight", adds: true, ...o });
  const glass = (axis: "x" | "z", centre: number): Omit<Extract<Item, { kind: "window" }>, "kind" | "layer" | "part"> => ({ axis, pos: -5, dir: 1, centre, sill: 0.5, size: [4, 5], shift: 0, spot: `w${axis}` });

  it("do not shimmer one against the other: two patches in one plane are green, as the patches of two windows in walls across each other", () => {
    expect(flickering([patch({ part: "a" }), patch({ part: "b", at: 0.005 })])).toEqual([]);
    const b = new Builder(GRID);
    b.as("window.n").windowGlass(glass("z", -2));
    b.as("window.w").windowGlass(glass("x", -3));
    const faces = facesOf(b.items);
    const patches = faces.filter((f) => f.what === "daylight");
    expect(patches).toHaveLength(2);
    // the patches overlap by more than the pack's 0.05, and they are marked by how the window places them, not by a name
    expect(sharedArea(patches[0], patches[1])).toBeGreaterThan(1);
    for (const p of patches) expect(p.adds).toBe(true);
    expect(flickering(faces)).toEqual([]);
  });

  it("are checked against a face that writes depth as any other: a patch in the plane of a rug or of a floor is red", () => {
    expect(flickering([patch({ part: "a" }), face({ part: "floor", at: 0.005 })])).toHaveLength(1);
    expect(flickering([face({ part: "floor", at: 0.005 }), patch({ part: "a" })])).toHaveLength(1);
    const b = new Builder(GRID);
    b.as("window.n").windowGlass(glass("z", -2));
    b.as("rug").carpet(TX.carpet, 2, 2, -2, 0.012, -3);
    expect(flickering(facesOf(b.items)).map((f) => f.first + f.second).join()).toContain("rug/carpet");
  });

  it("are a mark of the way a flat thing of its own is placed: `adds` on its shape, and a flat without it is checked as before", () => {
    const rect = (adds: boolean) => ({ shape: "rect" as const, axis: "y" as const, facing: [1 as const], at: 0.5, a: [0, 2] as const, b: [0, 2] as const, ...(adds ? { adds: true as const } : {}) });
    const placed = (one: boolean, two: boolean) => {
      const b = new Builder(GRID);
      b.as("one").custom(() => new THREE.Group(), "none", { flats: [rect(one)] });
      b.as("two").custom(() => new THREE.Group(), "none", { flats: [rect(two)] });
      return flickering(facesOf(b.items));
    };
    expect(placed(true, true)).toEqual([]);
    expect(placed(true, false)).toHaveLength(1);
    expect(placed(false, false)).toHaveLength(1);
  });
});

describe("The steps", () => {
  const stairs = () => {
    const b = new Builder(GRID);
    b.as("dais");
    // two steps of 0.5 in a row along x, and by themselves a block of 1 high that is a step too, with nothing leading up to it
    b.box(M.stone, 1, 0, 0, 2, 0.5, 4, { step: true });
    b.box(M.stone, 3, 0.5, 0, 2, 0.5, 4, { step: true });
    b.as("tall").box(M.stone, -3, 0, 0, 2, 1, 2, { step: true });
    return solidsShown(b.items, ["always"]);
  };

  it("are recorded as solids of their own kind: a box with `step` is a body, and the body says it is a step", () => {
    const b = new Builder(GRID);
    b.box(M.stone, 0, 0, 0, 1, 0.5, 1, { step: true });
    b.box(M.stone, 2, 0, 0, 1, 0.5, 1);
    expect(b.items[0]).toMatchObject({ body: true, step: true });
    expect(b.items[1]).not.toHaveProperty("step");
    const [one, two] = solidsOf(b.items).map((s) => s.body);
    expect(one).toMatchObject({ shape: "box", step: true });
    expect(two).not.toHaveProperty("step");
  });

  it("give the height of the floor at a point: the top of the highest step that covers it, and 0 elsewhere", () => {
    const solids = stairs();
    expect(floorHeight(solids, 1, 0)).toBe(0.5);
    expect(floorHeight(solids, 3, 0)).toBe(1);
    expect(floorHeight(solids, -3, 0)).toBe(1);
    expect(floorHeight(solids, 0, 0)).toBe(0.5);
    expect(floorHeight(solids, 5.5, 0)).toBe(0);
    expect(floorHeight(solids, 1, 3)).toBe(0);
  });

  it("are climbed when they rise 0.5 or less above the floor beside them, and are a wall when they rise more", () => {
    const cells = cellsOf([6, 5], stairs(), 0.35, () => true);
    const seen = reached(cells, [-0.8, 0, 3]);
    // the way from the floor up the two steps is open, and the heights are those of the steps
    expect(isFree(cells, 1, 0)).toBe(true);
    expect(floorAt(cells, 1, 0)).toBe(0.5);
    expect(floorAt(cells, 3, 0)).toBe(1);
    expect(touchable(cells, seen, [1, 0.5, 0], 0.3)).toBe(true);
    expect(touchable(cells, seen, [3, 1, 0], 0.3)).toBe(true);
    // the block that is 1 high from the floor cannot be climbed: its top is not reached, though nothing is on it
    expect(isFree(cells, -3, 0)).toBe(true);
    expect(touchable(cells, seen, [-3, 1, 0], 0.3)).toBe(false);
    expect(STEP_MOST).toBe(0.5);
  });

  it("stop what stands on them by the floor of the cell: a solid that stands on a step stops the walker, and one that begins 1.8 above the floor of the step does not", () => {
    const b = new Builder(GRID);
    b.as("dais").box(M.stone, 0, 0, 0, 4, 0.5, 4, { step: true });
    b.as("low").box(M.wood, -1, 0.5, 0, 1, 1, 1);
    b.as("high").box(M.wood, 1, 0.5 + 1.85, 0, 1, 1, 1);
    const cells = cellsOf([6, 5], solidsShown(b.items, ["always"]), 0.1, () => true);
    expect(isFree(cells, -1, 0)).toBe(false);
    expect(isFree(cells, 1, 0)).toBe(true);
  });

  it("take part in the check of entering: a thing that stands in a step is found", () => {
    const b = new Builder(GRID);
    b.as("dais").box(M.stone, 0, 0, 0, 4, 0.5, 4, { step: true });
    b.as("chair").box(M.wood, 0, 0.2, 0, 1, 1, 1);
    b.as("lamp").box(M.wood, 1, 0.5, 0, 1, 1, 1);
    expect(entering(solidsOf(b.items)).map((e) => [e.first, e.second].sort().join("|"))).toEqual(["chair|dais"]);
  });

  it("take part in the check of faces as every box does", () => {
    const b = new Builder(GRID);
    b.as("dais").box(M.stone, 0, 0, 0, 4, 0.5, 4, { step: true });
    b.as("rug").carpet(TX.carpet, 2, 2, 0, 0.5, 0);
    expect(flickering(facesOf(b.items))).toHaveLength(1);
  });
});

describe("The glow of a picture", () => {
  const hung = (hanging?: Hanging) => {
    const b = new Builder(GRID);
    b.as("kingdom");
    hangPictureAcross(b, { id: "test.big", zi: -4.5, d: 1, xc: 0, y: 5, paint: () => {}, canvas: [96, 60], size: [5.6, 3.5], ...(hanging ? { hanging } : {}) });
    return b.items;
  };

  it("is a thing the big pictures have and the small ones have not: the glow is on the picture, the same by day and by night", () => {
    const lib = new Library();
    const draw = (items: readonly Item[]) => {
      const scene = realizeRoom(stub((b) => b.items.push(...items)), lib, skyOutlook(lib));
      const planes: THREE.Mesh[] = [];
      scene.root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry instanceof THREE.PlaneGeometry) planes.push(o as THREE.Mesh);
      });
      expect(planes).toHaveLength(1);
      return { scene, picture: planes[0].material as THREE.MeshPhongMaterial };
    };
    const big = draw(hung(BIG_PICTURE));
    expect(big.picture.emissiveIntensity).toBeCloseTo(0.18);
    expect(big.picture.emissiveMap).toBe(big.picture.map);
    const day = big.picture.emissiveIntensity;
    big.scene.update({ time: 1, dt: 0.016, still: false, night: 1 }, new THREE.PerspectiveCamera());
    expect(big.picture.emissiveIntensity).toBe(day);
    const small = draw(hung());
    expect(small.picture.emissiveIntensity).toBe(1);
    expect(small.picture.emissiveMap).toBeNull();
    expect(small.picture.emissive.getHex()).toBe(0);
  });

  it("hangs the big picture as the prototype's bigPic does: a frame 0.44 wider, 0.07 off the wall, the face 0.14 off it, and none of it a solid", () => {
    const items = hung(BIG_PICTURE);
    const frame = items.find((i): i is Extract<Item, { kind: "box" }> => i.kind === "box");
    expect(frame).toMatchObject({ size: [6.04, 3.94, 0.12], body: false });
    expect(frame?.at[2]).toBeCloseTo(-4.43);
    expect(frame?.at[1]).toBeCloseTo(5 - 1.97);
    const picture = items.find((i): i is Extract<Item, { kind: "picture" }> => i.kind === "picture");
    expect(picture).toMatchObject({ glow: 0.18, turn: 0 });
    expect(picture?.at[2]).toBeCloseTo(-4.36);
    expect(solidsOf(items)).toEqual([]);
    expect(flickering(facesOf(items))).toEqual([]);
  });
});

describe("A thing of a room's own that moves", () => {
  const room = (live: Live) => stub((b) => b.custom(() => live, "none"));
  const made = (live: Live) => {
    const lib = new Library();
    return realizeRoom(room(live), lib, skyOutlook(lib));
  };
  const tick = (o: Partial<Tick>): Tick => ({ time: 1, dt: 1 / 60, still: false, night: 0, ...o });

  it("is given the tick of the world's clock each frame, and its answer is the answer of the room", () => {
    const seen: Tick[] = [];
    const scene = made({ object: new THREE.Group(), frame: (t) => (seen.push(t), !t.still) });
    expect(scene.update(tick({ time: 2, night: 0.4 }), new THREE.PerspectiveCamera())).toBe(true);
    expect(seen).toEqual([tick({ time: 2, night: 0.4 })]);
    // the clock stands, or the motion is less: the thing is still told, and answers that nothing moved
    expect(scene.update(tick({ still: true }), new THREE.PerspectiveCamera())).toBe(false);
    expect(seen).toHaveLength(2);
  });

  it("is a room that does not move when it has no frame, and the object of a thing that has none is drawn as before", () => {
    const scene = made({ object: new THREE.Group() });
    expect(scene.update(tick({}), new THREE.PerspectiveCamera())).toBe(false);
    const plain = realizeRoom(stub((b) => b.custom(() => new THREE.Group(), "none")), new Library(), skyOutlook(new Library()));
    expect(plain.update(tick({}), new THREE.PerspectiveCamera())).toBe(false);
  });

  it("is freed when the room goes, once", () => {
    let freed = 0;
    const scene = made({ object: new THREE.Group(), release: () => freed++ });
    expect(freed).toBe(0);
    scene.dispose();
    expect(freed).toBe(1);
  });
});
