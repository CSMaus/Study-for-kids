import type { Builder } from "../../kit/builder";
import { edgeOf, hangPicture, sconce } from "../../kit/furnish";
import { M } from "../../kit/materials";
import type { Raster } from "../../kit/raster";
import type { FlatShape } from "../../types";
import { data } from "./data";
import { GRID_H, GRID_W, isDoorCell, isGlassCell, rimSide, type Rim } from "./layout";
import * as C from "./palette";
import { GLASS_BOTTOM, GLASS_LAYERS, GLASS_TOP, makeGlass, makeVines, type GlassWall, type Plane } from "./parts";
import { paintMoths, paintSunflower } from "./pictures";

/**
 * the shell of the greenhouse, placed with the builder (the prototype's walls): a base of stone and white blocks all round, glass above it on the north, south
 * and west sides (a lattice of white bars in front of the sky, vines on the glass), a stone east wall with the door, its two leaves open into the room, the
 * stone over it, two candlesticks, the fog of the doorway and the two small pictures; and the white rafters of the glass roof, which hide when the camera is above.
 */

const { wallHeight: WH } = data.grid;
const SIDES: readonly Rim[] = ["n", "s", "w", "e"];
/** the doorway is 5 blocks high, and the glass is the blocks from the second to the eighth */
const DOOR_HEIGHT = 5;
const GLASS_FIRST = 2;
const GLASS_LAST = 8;
/** the camera height above which the rafters hide (the prototype's 12.4) */
const ROOF_HIDES = 12.4;
/** the height the middle of the two pictures over the east wall hangs at */
const PICTURE_HEIGHT = 6.35;
const PICTURE_PIXELS: readonly [number, number] = [64, 44];
const PICTURE_SIZE: readonly [number, number] = [2.9, 2];

/** a flat leaf plane as a flat thing for the checks of faces: both its sides are seen */
function planeFlat(p: Plane): FlatShape {
  const turned = Math.abs(Math.sin(p.turn)) > 0.5;
  return turned
    ? { shape: "rect", axis: "x", facing: [1, -1], at: p.x, a: [p.y - p.height / 2, p.y + p.height / 2], b: [p.z - p.width / 2, p.z + p.width / 2] }
    : { shape: "rect", axis: "z", facing: [1, -1], at: p.z, a: [p.x - p.width / 2, p.x + p.width / 2], b: [p.y - p.height / 2, p.y + p.height / 2] };
}

/** the layers of a glass wall (sky, its night copy, the glints) as flat things for the checks of faces; they look into the room */
function glassFlats(w: GlassWall): FlatShape[] {
  return GLASS_LAYERS.map((off): FlatShape => {
    const at = w.pos + w.dir * off;
    const along: readonly [number, number] = [w.centre - w.width / 2, w.centre + w.width / 2];
    const up: readonly [number, number] = [GLASS_BOTTOM, GLASS_TOP];
    return w.axis === "z" ? { shape: "rect", axis: "z", facing: [w.dir], at, a: along, b: up } : { shape: "rect", axis: "x", facing: [w.dir], at, a: up, b: along };
  });
}

export function shell(b: Builder): void {
  const X = (gx: number) => b.X(gx);
  const Z = (gy: number) => b.Z(gy);
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  const IVORY = M.ivoryPlain;
  const GOLD = M.goldPlain;
  const STONE = M.stone;

  /** the white bars of a glass wall: uprights every two blocks, two rails across, the ends set in a little */
  const lattice = (axis: "x" | "z", pos: number, d: 1 | -1, c0: number, c1: number) => {
    const n = Math.round((c1 - c0) / 2);
    const at = pos + d * 0.4;
    const place = (along: number, y: number, length: number, thick: number, high: number) => (axis === "z" ? P(IVORY, along, y, at, length, high, thick) : P(IVORY, at, y, along, thick, high, length));
    for (let i = 0; i <= n; i++) {
      const c = c0 + ((c1 - c0) * i) / n;
      const shift = i === 0 ? 0.1 : i === n ? -0.1 : 0;
      place(c + shift, 2, 0.2, 0.14, 7);
    }
    for (const y of [4.2, 6.5]) {
      for (let i = 0; i < n; i++) {
        const a = c0 + ((c1 - c0) * i) / n + 0.2 + (i === 0 ? 0.1 : 0);
        const e = c0 + ((c1 - c0) * (i + 1)) / n - 0.1 - (i === n - 1 ? 0.1 : 0);
        place((a + e) / 2 - 0.05, y, e - a - 0.1, 0.1, 0.12);
      }
    }
  };

  const glass: Record<"n" | "s" | "w", GlassWall> = {
    n: { axis: "z", pos: Z(0), dir: 1, centre: 2, width: 20, shift: 0.15, faces: "n" },
    s: { axis: "z", pos: Z(GRID_H - 1), dir: -1, centre: 2, width: 20, shift: 0.6, faces: "s" },
    w: { axis: "x", pos: X(0), dir: 1, centre: 0, width: 6, shift: 0.4, faces: "w" },
  };

  for (const side of SIDES) {
    b.into("always", side).as("wall");
    for (let gx = 0; gx < GRID_W; gx++) {
      for (let gy = 0; gy < GRID_H; gy++) {
        if (rimSide(gx, gy) !== side) continue;
        const clear = isGlassCell(gx, gy);
        for (let y = 0; y < WH; y++) {
          if (isDoorCell(gx, gy) && y < DOOR_HEIGHT) continue;
          if (clear && y >= GLASS_FIRST && y <= GLASS_LAST) continue;
          const top = y === WH - 1;
          const mat = side === "e" ? (y === 0 ? STONE : top ? IVORY : M.wall16) : y === 0 ? STONE : clear && y === 1 ? M.trim16 : IVORY;
          P(mat, X(gx), y, Z(gy));
        }
      }
    }
    if (side === "n") lattice("z", Z(0), 1, -8, 12);
    if (side === "s") lattice("z", Z(GRID_H - 1), -1, -8, 12);
    if (side === "w") lattice("x", X(0), 1, -3, 3);
    if (side === "n" || side === "s") {
      b.as("glass");
      const wall = glass[side];
      b.custom(() => makeGlass(wall), "none", { flats: glassFlats(wall) });
      // vines hang on the glass, three of them with a second above the first, the middle one with none
      const dv = side === "n" ? 1 : -1;
      const zv = wall.pos + dv * 0.5;
      const planes: Plane[] = [];
      [-6, 2, 10].forEach((x, i) => {
        planes.push({ key: "vine", x, y: 3.5, z: zv, width: 1.5, height: 3, turn: dv > 0 ? 0 : Math.PI });
        if (i !== 1) planes.push({ key: "vine", x: x + 0.1, y: 6.5, z: zv, width: 1.5, height: 3, turn: dv > 0 ? 0 : Math.PI });
      });
      b.as("vines");
      b.custom(() => makeVines(planes), "none", { flats: planes.map(planeFlat) });
    }
    if (side === "w") {
      b.as("glass");
      const wall = glass.w;
      b.custom(() => makeGlass(wall), "none", { flats: glassFlats(wall) });
    }
    if (side === "e") east(b);
  }

  /* ---------- the rafters of the glass roof: white bars from the top of the walls to the ridge ---------- */
  b.into("always", undefined, ROOF_HIDES).as("roof");
  for (const x of [-6, -1, 4, 9]) {
    b.bar(IVORY, [x, 10, -7.2], [x, 13, 0], 0.16);
    b.bar(IVORY, [x, 10, 7.2], [x, 13, 0], 0.16);
  }
  b.bar(IVORY, [-9, 13, 0], [12, 13, 0], 0.2);

  function east(builder: Builder): void {
    const xe = X(GRID_W - 1) - 0.5;
    // the stone over the doorway hangs 0.1 lower than the blocks above it, so their undersides are not in one plane
    P(STONE, xe - 0.11, 4.9, 0, 0.22, 0.5, 3.2);
    builder.as("door-leaves");
    for (const [leaf, handle] of [[-0.95, -0.82], [0.95, 0.82]]) {
      B(M.door, xe - 0.45, 0, leaf, 1, 4.9, 0.18, 1, 5);
      P(GOLD, xe - 0.8, 2.4, handle, 0.2, 0.3, 0.1);
    }
    builder.as("sconce");
    sconce(builder, xe, 4.6, -1.9, -1, 0);
    sconce(builder, xe, 4.6, 1.9, -1, 0);
    // the open doorway shows a light fog: the side hall of the throne room is beyond it
    builder.as("fog");
    builder.fog(X(GRID_W - 1) + 0.45, 2.5, 0, 2, DOOR_HEIGHT, -Math.PI / 2, C.FOG_TINT);
    // the two small pictures on the stone, a sunflower and moths
    const hang = (id: string, zc: number, paint: (g: Raster) => void) =>
      hangPicture(builder, {
        id,
        xi: xe,
        d: -1,
        zc,
        y: PICTURE_HEIGHT,
        paint: (g) => {
          paint(g);
          edgeOf(g, PICTURE_PIXELS[0], PICTURE_PIXELS[1]);
        },
        canvas: PICTURE_PIXELS,
        size: PICTURE_SIZE,
      });
    builder.as("sunflower");
    hang("greenhouse.sunflower", -4.4, paintSunflower);
    builder.as("moths");
    hang("greenhouse.moths", 4.4, paintMoths);
    // vines on the stone, two on each side of the door
    const planes: Plane[] = [[-6.4, 2.5], [-6.2, 5.5], [6.4, 2.5], [6.3, 5.5]].map(([z, y]) => ({ key: "vine", x: xe - 0.03, y, z, width: 1.5, height: 3, turn: -Math.PI / 2 }));
    builder.as("vines");
    builder.custom(() => makeVines(planes), "none", { flats: planes.map(planeFlat) });
  }
}
