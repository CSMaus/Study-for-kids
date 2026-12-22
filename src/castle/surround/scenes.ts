import { boxesOf } from "@/world/solids";
import { skyBodyAt, mountains } from "@/world/sky";
import { treeBlocks } from "@/world/layout";
import { GROUND_TOP, describe, type Picture } from "@/world/vocabulary";
import { hs } from "../kit/hash";
import { ch, mix, type Rgb } from "../kit/color";
import type { AnnexId } from "../ids";
import { CASTLE_AT } from "../outer/place";
import { WORLD_SEED } from "../outer/site/data";
import { pathCells } from "../outer/site/route";
import { sitePlan } from "../outer/site/scatter";
import type { Wall } from "../types";
import { Mesher, type Away, type Tinted } from "./mesher";
import * as P from "./palette";
import { CONE, CONE_PLUS, NEAREST, SKY_AT, SKY_WIDTH, SPOTS } from "./spots";
import type { RoomId } from "../ids";

/**
 * the view out of one side of one room, made of real layers at their real depths (40-WALK.md, section 5): the sky with its sun, moon, stars and clouds at the back, the far mountains of the world
 * and a ring of hills, the middle plan (the court and the gate to the south, the wood and the village beyond; the hills to the north; the greenhouse to the west and the star tower to the east,
 * when they are built; the meadow), and the near plan (the teeth of the wall and the banners to the south, branches to the north, the tower and ivy to the west, the little bridge and the tower to the
 * east). every layer is geometry, so a step to the side moves the near layer much more than the far, and one who comes up to the window looks sideways and down. the numbers of the castle are in its
 * own blocks and are moved to the room's by the spot the room stands at: the same place, whatever room looks at it.
 */

export type SurroundWorld = { picture: Picture; annexes: readonly AnnexId[] };

const SKY_BANDS = 10;
const SKY_HEIGHT = 520;
const SKY_BELOW = 40;
const HILL_RING = 16;
const CLOUDS = 12;
const STARS = 140;
const STAR_SIZE = 2.2;
const FAR_GROUND = [40, 130, 420] as const;
const WALL_HEIGHT = 8;
const TERRACE_TOP = 2;
const TEETH_EVERY = 2;
const SAMPLE_HOUSES = 14;
/** the floor from which a room is a high one (the bedroom and the music room are at 14), and the length each side of the near row reaches and how far apart its things stand */
const HIGH_FLOOR = 10;
const NEAR_SPAN = 60;
const NEAR_EVERY = 6;

type Frame = { x: (u: number, v: number) => number; z: (u: number, v: number) => number; shiftX: number; shiftZ: number; u: (cx: number, cz: number) => number; v: (cx: number, cz: number) => number };

/** the frame of one side: where `u` (out from the wall) and `v` (along it) are in the room, and where a point of the castle falls in the room */
function frameOf(dir: Wall, room: RoomId, w: number, h: number, scaled?: number): Frame {
  const s = SPOTS[room];
  const k = scaled ?? s.scale ?? 1;
  // a point of the castle falls in the room at `k` times its place, moved so that the outer face of the room lies at the wall of the grid; `u` and `v` are in the room's blocks
  const [x0, z0] = [-k * s.x, -k * s.z];
  switch (dir) {
    case "s":
      return { x: (_u, v) => v, z: (u) => h / 2 + u, shiftX: x0, shiftZ: h / 2 - k * s.out.s + z0, u: (_x, z) => k * (z - s.z - s.out.s), v: (x) => k * (x - s.x) };
    case "n":
      return { x: (_u, v) => v, z: (u) => -h / 2 - u, shiftX: x0, shiftZ: -h / 2 + k * s.out.n + z0, u: (_x, z) => -k * (z - s.z) - k * s.out.n, v: (x) => k * (x - s.x) };
    case "e":
      return { x: (u) => w / 2 + u, z: (_u, v) => v, shiftX: w / 2 - k * s.out.e + x0, shiftZ: z0, u: (x) => k * (x - s.x - s.out.e), v: (_x, z) => k * (z - s.z) };
    default:
      return { x: (u) => -w / 2 - u, z: (_u, v) => v, shiftX: -w / 2 + k * s.out.w + x0, shiftZ: z0, u: (x) => -k * (x - s.x) - k * s.out.w, v: (_x, z) => k * (z - s.z) };
  }
}

const skyAt = (t: number, night: boolean): Rgb => mix(ch(night ? P.SKY.nightLow : P.SKY.dayLow), ch(night ? P.SKY.nightTop : P.SKY.dayTop), t);

const colourOf = (material: string): number => (material in P.HOUSE ? P.HOUSE[material as keyof typeof P.HOUSE] : material === "roofPink" ? P.HOUSE.roofPink : material === "window" ? P.HOUSE.plaster : P.HOUSE.stone);

/** how many trees of the wood and how many things of the village are made between two pauses of a view made a step at a time */
const TREES_PER_STEP = 12;
const ITEMS_PER_STEP = 40;

/** the side of the room a view lies on, for the faces of its blocks that are turned away from the room (mesher.ts) */
function awayOf(dir: Wall, grid: { w: number; h: number }): Away {
  if (dir === "s" || dir === "n") return { axis: 2, sign: dir === "s" ? 1 : -1, beyond: grid.h / 2 + NEAREST };
  return { axis: 0, sign: dir === "e" ? 1 : -1, beyond: grid.w / 2 + NEAREST };
}

/** the view out of the `dir` wall of a room, for a world: one geometry, coloured by day and by night */
export function backdropOf(room: RoomId, dir: Wall, grid: { w: number; h: number }, world: SurroundWorld): Tinted {
  const steps = backdropSteps(room, dir, grid, world);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** the same view made a part at a time: each `next` makes a part of it (the sky, the ground, the castle, some trees, some houses) and the last gives the view (a view made ahead, surround.ts) */
export function* backdropSteps(room: RoomId, dir: Wall, grid: { w: number; h: number }, world: SurroundWorld): Generator<void, Tinted, void> {
  const spot = SPOTS[room];
  const f = frameOf(dir, room, grid.w, grid.h);
  const m = new Mesher(awayOf(dir, grid));
  /** the blocks of the room that are one block of the castle (1 for every room but the nest) */
  const scale = spot.scale ?? 1;
  const ground = -spot.floor * scale;

  /** a block of the castle's blocks (the middle of its foot at x, y, z), shown when it is beyond the wall and within the cone of the window; `fr` is the frame it falls in and `kk` its size in the room's blocks */
  const placer =
    (fr: Frame, kk: number) =>
    (cx: number, y: number, cz: number, sx: number, sy: number, sz: number, day: number, night: number): void => {
      const u = fr.u(cx, cz);
      // the whole of the block is beyond the wall: its near face is no nearer than the nearest thing may be
      const reach = (kk * (dir === "n" || dir === "s" ? sz : sx)) / 2;
      if (u - reach >= NEAREST && Math.abs(fr.v(cx, cz)) <= u * CONE + CONE_PLUS) m.box(kk * cx + fr.shiftX, ground + kk * y, kk * cz + fr.shiftZ, kk * sx, kk * sy, kk * sz, day, night);
    };
  const put = placer(f, scale);
  /** the far mountains keep the size and the distance they have from a room of the castle's size, whatever the room: a tower that is drawn large does not make the mountains of the world large */
  const putFar = scale === 1 ? put : placer(frameOf(dir, room, grid.w, grid.h, 1), 1);
  const world3 = (x: number, z: number): readonly [number, number] => [x - CASTLE_AT.x, z - CASTLE_AT.z];

  /* ---------- the back: the sky in bands, the sun and the moon, the stars, the clouds ---------- */
  const [sx0, sx1] = [-SKY_WIDTH / 2, SKY_WIDTH / 2];
  const edge = (v: number): [number, number] => [f.x(SKY_AT, v), f.z(SKY_AT, v)];
  for (let k = 0; k < SKY_BANDS; k++) {
    const [t0, t1] = [k / SKY_BANDS, (k + 1) / SKY_BANDS];
    const y0 = ground - SKY_BELOW + t0 * SKY_HEIGHT;
    const y1 = ground - SKY_BELOW + t1 * SKY_HEIGHT;
    const [a, b] = [edge(sx0), edge(sx1)];
    m.quad([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], [skyAt(t0, false), skyAt(t0, false), skyAt(t1, false), skyAt(t1, false)], [skyAt(t0, true), skyAt(t0, true), skyAt(t1, true), skyAt(t1, true)]);
  }
  const body = skyBodyAt();
  const reach = SKY_AT - 20;
  const along = (bx: number, bz: number) => (dir === "s" ? bz : dir === "n" ? -bz : dir === "e" ? bx : -bx);
  if (along(body[0], body[2]) > 0) {
    const k = reach / Math.hypot(body[0], body[1], body[2]);
    m.box(body[0] * k, body[1] * k + ground, body[2] * k, 40, 40, 4, P.SKY.sun, P.SKY.moon);
  }
  for (let i = 0; i < STARS; i++) {
    const v = (hs(i, 11) - 0.5) * 700;
    const y = ground + 30 + hs(i, 12) * 320;
    const [px, pz] = edge(v);
    const t = (y - (ground - SKY_BELOW)) / SKY_HEIGHT;
    const day = skyAt(t, false);
    const star = ch(hs(i, 13) > 0.6 ? P.SKY.starWhite : P.SKY.starPale);
    m.quad([[px, y, pz], [px + (dir === "e" || dir === "w" ? 0 : STAR_SIZE), y, pz + (dir === "e" || dir === "w" ? STAR_SIZE : 0)], [px + (dir === "e" || dir === "w" ? 0 : STAR_SIZE), y + STAR_SIZE, pz + (dir === "e" || dir === "w" ? STAR_SIZE : 0)], [px, y + STAR_SIZE, pz]], Array(4).fill(day), Array(4).fill(star));
  }
  for (let i = 0; i < CLOUDS; i++) {
    const u = 120 + hs(i, 21) * 220;
    const v = (hs(i, 22) - 0.5) * u * 2;
    const y = ground + 70 + hs(i, 23) * 60;
    m.box(f.x(u, v), y, f.z(u, v), 22 + hs(i, 24) * 24, 5, 10 + hs(i, 25) * 8, P.CLOUD.day, P.CLOUD.night);
  }
  yield;

  /* ---------- the ground: the meadow near, the hills farther, the haze at the end ---------- */
  const strips: readonly [number, number, number, number][] = [
    [0, FAR_GROUND[0], P.MEADOW.day, P.MEADOW.night],
    [FAR_GROUND[0], FAR_GROUND[1], P.HILL.day, P.HILL.night],
    [FAR_GROUND[1], FAR_GROUND[2], P.HILL.farDay, P.HILL.farNight],
  ];
  for (const [u0, u1, day, night] of strips) {
    const [a, b] = [f.x(u0, sx0) + 0, f.z(u0, sx0) + 0];
    const corners: [number, number, number][] = [[a, ground, b], [f.x(u0, sx1), ground, f.z(u0, sx1)], [f.x(u1, sx1), ground, f.z(u1, sx1)], [f.x(u1, sx0), ground, f.z(u1, sx0)]];
    m.quad(corners, Array(4).fill(ch(day)), Array(4).fill(ch(night)));
  }
  for (let i = 0; i < HILL_RING; i++) {
    const u = 70 + hs(i, 31) * 90;
    const v = (hs(i, 32) - 0.5) * u * 2.4;
    m.box(f.x(u, v), ground, f.z(u, v), 26 + hs(i, 33) * 30, 6 + hs(i, 34) * 12, 20 + hs(i, 35) * 20, P.HILL.day, P.HILL.night);
  }

  /* ---------- the far: the mountains of the world, where they really stand ---------- */
  for (const s of mountains(WORLD_SEED)) {
    const [cx, cz] = world3(s.x, s.z);
    putFar(cx, s.y - s.h / 2, cz, s.w, s.h, s.d, s.tone === "snow" ? P.MOUNTAIN.snow : P.MOUNTAIN.rock, s.tone === "snow" ? P.MOUNTAIN.snowNight : P.MOUNTAIN.rockNight);
  }
  yield;

  /* ---------- the middle: the castle's court and walls, the moat and the bridge, the wood, the path, the village, the annexes ---------- */
  /** a flat piece of ground at a height, the rectangle of the castle's blocks cut where it would come into the room */
  const plate = (cx0: number, cz0: number, cx1: number, cz1: number, y: number, day: number, night: number): void => {
    let [x0, x1, z0, z1] = [scale * cx0 + f.shiftX, scale * cx1 + f.shiftX, scale * cz0 + f.shiftZ, scale * cz1 + f.shiftZ];
    if (dir === "s") z0 = Math.max(z0, grid.h / 2 + NEAREST);
    else if (dir === "n") z1 = Math.min(z1, -grid.h / 2 - NEAREST);
    else if (dir === "e") x0 = Math.max(x0, grid.w / 2 + NEAREST);
    else x1 = Math.min(x1, -grid.w / 2 - NEAREST);
    if (x1 <= x0 || z1 <= z0) return;
    const yy = ground + scale * y;
    m.quad([[x0, yy, z0], [x1, yy, z0], [x1, yy, z1], [x0, yy, z1]], Array(4).fill(ch(day)), Array(4).fill(ch(night)));
  };
  plate(-24, -17, 24, 17, TERRACE_TOP, P.GROUND.pave, P.WATER.night);
  plate(-23, -16, 23, 16, TERRACE_TOP + 0.02, P.GROUND.lawn, P.MEADOW.night);
  for (const [x0, z0, x1, z1] of [[-29, 17, 29, 22], [-29, -22, 29, -17], [-29, -17, -24, 17], [24, -17, 29, 17]] as const) plate(x0, z0, x1, z1, 0.15, P.WATER.day, P.WATER.night);
  plate(-2, 17, 2, 23.5, 1, P.WALL.planks, P.WALL.log);
  const wall = (cx: number, cz: number, sx: number, sz: number) => put(cx, TERRACE_TOP, cz, sx, WALL_HEIGHT, sz, P.WALL.stone, P.WALL.seam);
  wall(-10.5, 12.5, 15, 2);
  wall(10.5, 12.5, 15, 2);
  wall(0, -12.5, 38, 2);
  wall(-18.5, 0, 2, 24);
  wall(18.5, 0, 2, 24);
  for (let x = -17; x <= 17; x += TEETH_EVERY) {
    if (Math.abs(x) > 2) put(x, TERRACE_TOP + WALL_HEIGHT, 12.5, 1.1, 1, 1.1, P.WALL.light, P.WALL.seam);
    put(x, TERRACE_TOP + WALL_HEIGHT, -12.5, 1.1, 1, 1.1, P.WALL.light, P.WALL.seam);
  }
  for (const sg of [-1, 1]) {
    put(sg * 5, TERRACE_TOP, 12.5, 5, 14, 5, P.WALL.stone, P.WALL.seam);
    put(sg * 5, TERRACE_TOP + 14, 12.5, 6, 3, 6, P.HOUSE.roofBlue, P.WATER.night);
    put(sg * 5, 5.5, 15.2, 1.5, 3.4, 0.2, P.WALL.banner, P.WALL.seam);
    for (const sz of [-1, 1]) put(sg * 18.5, TERRACE_TOP, sz * 12.5, 7, 17 + (sz < 0 ? 3 : 0), 7, P.WALL.stone, P.WALL.seam);
  }
  put(0, TERRACE_TOP, -6, 18, 12, 12, P.WALL.light, P.WALL.seam);
  put(0, TERRACE_TOP, 3, 10, 8, 4, P.WALL.light, P.WALL.seam);
  put(-8, TERRACE_TOP, -1, 3.8, 20, 3.8, P.WALL.stone, P.WALL.seam);
  put(8, TERRACE_TOP, -1, 3.8, 20, 3.8, P.WALL.stone, P.WALL.seam);
  put(0, TERRACE_TOP, -9, 6, 30, 6, P.WALL.stone, P.WALL.seam);
  put(-13.5, TERRACE_TOP, -10, 6, 5, 3, P.HOUSE.plaster, P.WALL.seam);
  put(13.5, TERRACE_TOP, -10, 6, 5, 3, P.HOUSE.plaster, P.WALL.seam);
  if (world.annexes.includes("greenhouse")) put(-25.5, TERRACE_TOP, -6, 9, 7, 10, P.GLASSHOUSE.day, P.GLASSHOUSE.lit);
  if (world.annexes.includes("tower")) {
    put(32, TERRACE_TOP, -6, 5, 30, 5, P.WALL.stone, P.WALL.seam);
    put(32, TERRACE_TOP + 30, -6, 6, 4, 6, P.HOUSE.roofBlue, P.WATER.night);
  }
  yield;
  let made = 0;
  for (const t of sitePlan().trees) {
    for (const b of treeBlocks(t)) {
      const [cx, cz] = world3(b.at[0], b.at[2]);
      put(cx, b.at[1] - 1, cz, 1, 1, 1, b.material === "log" ? P.TREE.trunkDay : b.material === "blossom" ? P.TREE.pink : P.TREE.day, b.material === "log" ? P.TREE.trunkNight : P.TREE.night);
    }
    if (++made % TREES_PER_STEP === 0) yield;
  }
  for (const [x, z] of pathCells()) {
    const [cx, cz] = world3(x, z);
    put(cx, 0, cz, 1, 0.05, 1, P.GROUND.path, P.MEADOW.night);
  }
  yield;
  made = 0;
  for (const item of describe(world.picture).items) {
    if (item.kind !== "block" && item.kind !== "box") continue;
    if (++made % ITEMS_PER_STEP === 0) yield;
    const material = item.material;
    const lit = material === "window";
    for (const b of boxesOf(item)) {
      const [cx, cz] = world3((b.min[0] + b.max[0]) / 2, (b.min[2] + b.max[2]) / 2);
      put(cx, b.min[1] - GROUND_TOP, cz, b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2], colourOf(material), lit ? P.HOUSE.lit : P.WALL.seam);
    }
  }

  // the nest is shown by pages that know no child's village (the galleries, the dragon's): when the world has no house, the nest has the prototype's, a scatter of small houses where the village begins (the path's first point)
  if (scale !== 1 && !describe(world.picture).items.some((item) => item.kind === "block" || item.kind === "box")) {
    for (let i = 0; i < SAMPLE_HOUSES; i++) {
      const [cx, cz] = world3(-30 + hs(i, 71) * 44, -30 + hs(i, 72) * 26);
      const [w, d, h] = [3 + hs(i, 73) * 2.5, 3 + hs(i, 74) * 2.5, 2 + hs(i, 75) * 1.5];
      put(cx, 0, cz, w, h, d, hs(i, 76) > 0.5 ? P.HOUSE.plaster : P.HOUSE.brick, P.WALL.seam);
      put(cx, h, cz, w + 0.5, 1.2, d + 0.5, hs(i, 77) > 0.5 ? P.HOUSE.roofPink : P.HOUSE.roofBlue, P.WATER.night);
    }
  }

  /* ---------- the near: what is close to the window on each side ---------- */
  const near = (u: number, v: number, y: number, sx: number, sy: number, sz: number, day: number, night: number) => m.box(f.x(u, v), y + ground, f.z(u, v), sx, sy, sz, day, night);
  // the nest has the castle itself far below it, and none of the near things of a room on the ground
  if (scale !== 1) return m.build();
  // along the whole length of the side, so that every window of the side has something near it, whatever its place on the wall: bushes and a low hedge at the foot of a low room, and small clouds at
  // the height of the window of a high one (a window of a tower has nothing at its own height but sky); each stands 9 to 20 blocks out
  const high = spot.floor >= HIGH_FLOOR;
  for (let i = 0; i * NEAR_EVERY <= 2 * NEAR_SPAN; i++) {
    const v = -NEAR_SPAN + i * NEAR_EVERY + (hs(i, 51) - 0.5) * 3;
    const u = 9 + hs(i, 52) * 11;
    if (high) m.box(f.x(u, v), 1 + hs(i, 53) * 7, f.z(u, v), 5 + hs(i, 54) * 4, 1.6, 3 + hs(i, 55) * 2, P.CLOUD.day, P.CLOUD.night);
    else near(u, v, 0, 3 + hs(i, 54) * 2, 1.4 + hs(i, 53) * 1.8, 1.8, hs(i, 55) > 0.7 ? P.TREE.pink : P.TREE.day, P.TREE.night);
  }
  if (dir === "n") {
    for (let i = 0; i < 6; i++) near(4 + hs(i, 41) * 4, (hs(i, 42) - 0.5) * 14, 6 + hs(i, 43) * 6, 5, 1.2, 1.2, P.IVY.day, P.IVY.night);
  } else if (dir === "w") {
    near(6, 7, 0, 4, 20, 4, P.WALL.stone, P.WALL.seam);
    for (let i = 0; i < 6; i++) near(4.2, 7 + (hs(i, 44) - 0.5) * 3, 3 + i * 2.5, 0.6, 1.6, 0.9, P.IVY.day, P.IVY.night);
  } else if (dir === "e") {
    near(5, 0, 5, 7, 0.4, 2, P.WALL.planks, P.WALL.log);
    near(7, -8, 0, 4, 18, 4, P.WALL.stone, P.WALL.seam);
  } else {
    for (let i = -3; i <= 3; i++) near(6, i * 3, 4, 1.2, 1.2, 1.2, P.WALL.light, P.WALL.seam);
    near(5.5, -5, 3, 0.2, 3.4, 1.6, P.WALL.banner, P.WALL.seam);
  }
  return m.build();
}
