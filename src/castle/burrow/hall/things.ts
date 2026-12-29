import type { Body, Vec3 } from "../../types";
import { BANK, EDGE, RIVER_ZONE } from "./data";
import type { RootBlock } from "./roots";

/**
 * the things of the hall as numbers (.local/labyrinth/v2/rooms/01-stump-and-bridge.md, section 14; pieces/03-hall.md): what is left of the bridge (two poles over the little river with
 * seven pairs of notches, a post by the first notch with 7 cut in it), the five boards that lie in the beam on the near bank, the mushroom lantern and the arch of two roots on the far
 * bank, the ledge with the chest. nothing here moves and nothing is taken in the hand yet: this is where each thing is and how large. nothing here draws.
 */

/** a cell of the bridge is 2 blocks: a step of the hero */
export const CELL = 2;

/* ---------- the poles and the notches ---------- */

/**
 * the two poles lie from the near bank to the far one: thin (a fifth of a block), too thin to be stood on, their tops (`seat`) the thickness of a board under the far floor. a board is
 * as wide as from the middle of one pole to the middle of the other and lies on them, its top level with the far floor (`top`: the deck of the bridge is at 0). between two cells a thin
 * dark vine goes from pole to pole (`tie` is its thickness), so each cell is a window of its own over the water, and the seven are counted by eye. without boards the river is not crossed
 */
/** (they are 13 to 15 blocks from the west wall, not the 10 to 12 of the piece: there the platform hid their near half from one who has just come in) */
export const POLES = { west: -2, east: 0, thick: 0.2, top: 0, seat: -0.3, tie: 0.08, cells: 7 } as const;
/** the notches of a pole: the middle of each along the river's width, the first at the near bank */
export const NOTCHES: readonly number[] = Array.from({ length: POLES.cells }, (_, k) => RIVER_ZONE.z1 - CELL * (k + 0.5));
/** the ties: the middle of each across the river (the first and the last lie against the banks) */
export const TIES: readonly number[] = Array.from({ length: POLES.cells + 1 }, (_, k) => Math.min(RIVER_ZONE.z1 - POLES.tie / 2, Math.max(RIVER_ZONE.z0 + POLES.tie / 2, RIVER_ZONE.z1 - CELL * k)));
/**
 * the post by the first notch, on the near bank west of the west pole: 1.6 blocks high, 0.6 thick. the two faces of it that one who walks along the bank comes to (east and west) are
 * planed light, and 7 is cut in each, 0.6 of a block high
 */
export const POST = { x0: POLES.west - 1.35, x1: POLES.west - 0.75, z0: RIVER_ZONE.z1 + 0.05, z1: RIVER_ZONE.z1 + 0.65, y0: BANK.top, y1: BANK.top + 1.6, face: { low: 0.62, high: 1.5, inset: 0.05 }, figure: 0.6 } as const;

/**
 * the poles as boxes with bark (life.ts, `rootGeometry`). only the faces that are seen are drawn: a pole's ends are against the banks. the under side and the outer side of each are
 * plain wood (`poleBlocks`); its top and its inner side are drawn apart, a piece to a cell (`notchBlocks`), since the water lights them from below while the cell is free
 */
export function poleBlocks(): RootBlock[] {
  const half = POLES.thick / 2;
  return ([[POLES.west, -1], [POLES.east, 1]] as const).map(([x, outer]): RootBlock => ({ min: [x - half, POLES.seat - POLES.thick, RIVER_ZONE.z0], max: [x + half, POLES.seat, RIVER_ZONE.z1], grain: 2, only: [[1, -1], [0, outer]] }));
}
/** the top and the inner side of each pole by each cell, the first cell at the near bank, the west pole before the east one: two faces to a block, four to a cell */
export function notchBlocks(): RootBlock[] {
  const half = POLES.thick / 2;
  return Array.from({ length: POLES.cells }, (_, k) =>
    ([[POLES.west, 1], [POLES.east, -1]] as const).map(([x, inner]): RootBlock => ({ min: [x - half, POLES.seat - POLES.thick, RIVER_ZONE.z1 - (k + 1) * CELL], max: [x + half, POLES.seat, RIVER_ZONE.z1 - k * CELL], grain: 2, only: [[0, inner], [1, 1]] })),
  ).flat();
}

/**
 * the rail by the near end of the bridge, on the bank west of the post: a low slab of wood along the edge of the bank, its south face planed light. when the bridge is built, what it
 * was built of is burnt into that face ("3 + 4 = 7"), each sign `figure` high and `pitch` from the next. (it stands between the post and the moss under the stair, where no board can
 * be put down: east of the bridge it would take the only free ground by the poles)
 */
export const RAIL = { x0: POST.x0 - 1.6, x1: POST.x0 - 0.15, z0: RIVER_ZONE.z1 + 0.05, z1: RIVER_ZONE.z1 + 0.25, y0: BANK.top, y1: BANK.top + 0.85, face: { low: 0.3, high: 0.79, inset: 0.03 }, figure: 0.27, pitch: 0.2 } as const;

/* ---------- the boards ---------- */

/** a board: its number (its length in cells), the middle of its under side, how it is turned about the vertical and tipped about its length (degrees), its knot along it (0 to 1) and across, whether it has the strip of moss */
export type Board = { n: number; at: Vec3; yaw: number; roll: number; knot: readonly [number, number]; moss?: true; chipEast?: true };
export const BOARD = { wide: 2, thick: 0.3 } as const;
/**
 * the five boards lie in the beam east of the foot of the stair, not in a row: 4 along the south wall and 3 beside it on the ground, 1 by itself before the stair, the second 2 on the
 * 3, and the first 2 with one edge on the 4 and the other on the second 2. the number of each is at its west end, which nothing lies on
 */
const GROUND = BANK.top;
export const BOARDS: readonly Board[] = [
  // (no board is in the side of the stair, in the south wall or in the board beside it, and none hangs over the water by a tenth of a block: so the 1 and the 3 are turned little,
  // and the 4 lies straight against the wall)
  { n: 1, at: [5.1, GROUND, 9.96], yaw: 2, roll: 0, knot: [0.7, 0.3] },
  { n: 3, at: [9.4, GROUND, 9.95], yaw: 0.5, roll: 0, knot: [0.55, 0.7], chipEast: true },
  { n: 4, at: [10.4, GROUND, 12], yaw: 0, roll: 0, knot: [0.4, 0.25] },
  { n: 2, at: [10.5, GROUND + BOARD.thick, 10.05], yaw: -4, roll: 0, knot: [0.75, 0.6], moss: true },
  // (it leans from the south edge of the second 2 down to the top of the 4, a hair over both: it lies on them and is not in them)
  { n: 2, at: [12.2, GROUND + BOARD.thick + 0.24, 11.5], yaw: 3, roll: 12.9, knot: [0.6, 0.35], chipEast: true },
];

/**
 * a board is stood on: low steps that follow it as it lies. a body is a box that stands straight, and a board is turned and one is tipped, so a board is a row of such boxes, one to a
 * block of its length (and more across where it is turned much or tipped), each where that piece of the board is and as high: nowhere further from the wood than a few hundredths. (the edge of a board that hangs a quarter of a
 * block over the water is not stood on: the floor of a cell over the river is the river's, walk/burrow.ts)
 */
export const boardBodies = (): Body[] => BOARDS.flatMap(boardBody);
/** the steps of one board as it lies in the beam at first */
export function boardBody(b: Board): Body[] {
  const RAD = Math.PI / 180;
  {
    const [cy, sy, cr, sr] = [Math.cos(b.yaw * RAD), Math.sin(b.yaw * RAD), Math.cos(b.roll * RAD), Math.sin(b.roll * RAD)];
    const [long, strips] = [b.n * CELL, b.roll ? 4 : Math.abs(b.yaw) > 3 ? 2 : 1];
    const wide = BOARD.wide / strips;
    const out: Body[] = [];
    for (let i = 0; i < long; i++) {
      for (let j = 0; j < strips; j++) {
        const [l, a] = [i + 0.5 - long / 2, (j + 0.5) * wide - BOARD.wide / 2];
        const [x, z, low] = [b.at[0] + l * cy + a * sy * cr, b.at[2] - l * sy + a * cy * cr, b.at[1] - a * sr];
        out.push({ shape: "box", min: [x - 0.5, low, Math.max(RIVER_ZONE.z1, z - wide / 2)], max: [x + 0.5, low + BOARD.thick * cr, Math.min(EDGE.south, z + wide / 2)], step: true });
      }
    }
    return out;
  }
}

/* ---------- the far bank: the ledge with the chest, the arch, the mushroom lantern ---------- */

const N = EDGE.north;
/** the ledge west of the arch, a shelf 4 blocks over the far floor; a root lies under its edge and two stand under its ends */
export const LEDGE = { x0: -7, x1: 0, z0: N, z1: N + 3, top: 4, lip: 0.45 } as const;
/** the chest on the edge of the ledge: 1.2 by 0.8, 0.9 high with its round lid, which is thrown back on its hinge (`CHEST_HINGE`) */
export const CHEST = { x: -1.4, z: LEDGE.z1 - 0.6, wide: 1.2, deep: 0.8, body: 0.55, lid: 0.35 } as const;

/* ---------- the ramp to the ledge ---------- */

/** how steep the ramp is: the sine of its slope (so that 5 cells of boards on the poles come from the floor to the top of the ledge's edge) */
const RAMP_SIN = 0.3593;
const RAMP_COS = Math.sqrt(1 - RAMP_SIN * RAMP_SIN);
/**
 * the ramp to the ledge (.local/tasks/hall-chest.md): two poles lean from the far floor up to the west end of the ledge, along its face and clear of the roots under it, with five
 * pairs of notches as the poles of the bridge have. the boards the built bridge left over are laid into them from the foot up, and are 5 cells together: then the ramp is a gangway with
 * cross cleats, walked up to the ledge. `top` is where the top of its boards ends (along the wall, up): level with the root on the ledge's edge; `z0` its side by the ledge. a place on
 * it is told by how far up the slope it is from the foot of the poles and how far over their under side (`rampAt`); `steps` cleats to a cell, each a step of its body
 */
/** (it rises east, to the end of the ledge the chest stands at: its foot is west of the ledge, off the way from the bridge to the arch, and the one who comes over the bridge walks under it) */
export const RAMP = { cells: 5, steps: 4, top: [LEDGE.x1, LEDGE.top + 0.06], z0: LEDGE.z1 + 0.55, sin: RAMP_SIN, cos: RAMP_COS, pole: POLES.thick, deep: POLES.thick + BOARD.thick, long: 5 * CELL } as const;
/** the foot of the poles (the lower corner of their end): along the wall, up */
export const RAMP_FOOT_AT: readonly [number, number] = [RAMP.top[0] - RAMP.long * RAMP.cos + RAMP.deep * RAMP.sin, RAMP.top[1] - RAMP.long * RAMP.sin - RAMP.deep * RAMP.cos];
/** the middle of the ramp across */
export const RAMP_MID = RAMP.z0 + BOARD.wide / 2;
/** a place of the ramp: so far up the slope from the foot, so far over the under side of the poles */
export const rampAt = (d: number, h: number): readonly [number, number] => [RAMP_FOOT_AT[0] + d * RAMP.cos - h * RAMP.sin, RAMP_FOOT_AT[1] + d * RAMP.sin + h * RAMP.cos];
/** where the top of the boards begins at the foot (along the wall), and how high the top of the boards is over a place along the wall */
export const RAMP_LOW = RAMP.top[0] - RAMP.long * RAMP.cos;
export const rampTop = (x: number): number => RAMP.top[1] - ((RAMP.top[0] - x) * RAMP.sin) / RAMP.cos;
/** how far along the wall a step of the ramp's body goes */
const RAMP_RUN = (RAMP.long * RAMP.cos) / (RAMP.cells * RAMP.steps);
/** a step of the body of the ramp's boards, 0 at the foot: a box from cleat to cleat, as high as the board is at its middle (nowhere a tenth of a block from the wood) */
export function rampStep(k: number): Body {
  const [x0, x1] = [RAMP_LOW + k * RAMP_RUN, RAMP_LOW + (k + 1) * RAMP_RUN];
  const top = rampTop((x0 + x1) / 2);
  return { shape: "box", min: [x0, top - BOARD.thick, RAMP.z0], max: [x1, top, RAMP.z0 + BOARD.wide], step: true, deck: true };
}
/** the bodies of the poles of the ramp: each pole a row of boxes along its slope, that stop the hero and are stood on by no one (walk/burrow.ts puts them in the grid as the railing) */
export function rampPoleBodies(): Body[] {
  const end = rampAt(0, RAMP.pole)[0];
  return Array.from({ length: RAMP.cells * RAMP.steps }, (_, k) => {
    const [x0, x1] = [Math.max(end, RAMP_LOW + k * RAMP_RUN), RAMP_LOW + (k + 1) * RAMP_RUN];
    const top = rampTop((x0 + x1) / 2) - BOARD.thick / RAMP.cos;
    return [RAMP.z0, RAMP.z0 + BOARD.wide].map((z): Body => ({ shape: "box", min: [x0, top - RAMP.pole / RAMP.cos, z - RAMP.pole / 2], max: [x1, top, z + RAMP.pole / 2] }));
  }).flat();
}
/** the knee of root before the foot of the ramp: a low step onto its first board */
export const RAMP_KNEE: RootBlock = { min: [RAMP_LOW - 0.6, 0, RAMP.z0], max: [RAMP_LOW - 0.02, 0.25, RAMP.z0 + BOARD.wide], grain: 0 };
/** the sill at the top of the ramp: a piece of root between the north pole and the root on the ledge's edge, level with both, that one steps over onto the ledge (its side against that root is not drawn) */
export const RAMP_SILL: RootBlock = { min: [LEDGE.x1 - 1.4, LEDGE.top - 0.38, LEDGE.z1 + 0.22], max: [LEDGE.x1, LEDGE.top + 0.06, RAMP.z0 - RAMP.pole / 2 - 0.01], grain: 0, only: [[0, -1], [0, 1], [1, -1], [1, 1], [2, 1]] };
/**
 * the wood of the ramp as it is drawn, in the ramp's own measures (along the slope from the foot, over the under side of the poles, across from its middle; thingsLife.ts turns it
 * into the hall): the poles (their under side, outer side and ends), the notches (the top and the inner side of each pole by each cell, the first cell at the foot, two faces to a
 * block and four to a cell, as `notchBlocks`), the vines between the cells, and the cleats of the whole ramp (on the boards, their under side not drawn)
 */
const RAMP_SIDES = [[-BOARD.wide / 2, 1], [BOARD.wide / 2, -1]] as const;
export function rampPoleBlocks(): RootBlock[] {
  return RAMP_SIDES.map(([z, inner]): RootBlock => ({ min: [0, 0, z - RAMP.pole / 2], max: [RAMP.long, RAMP.pole, z + RAMP.pole / 2], grain: 2, only: [[1, -1], [2, -inner as 1 | -1], [0, -1], [0, 1]] }));
}
export function rampNotchBlocks(): RootBlock[] {
  return Array.from({ length: RAMP.cells }, (_, k) => RAMP_SIDES.map(([z, inner]): RootBlock => ({ min: [k * CELL, 0, z - RAMP.pole / 2], max: [(k + 1) * CELL, RAMP.pole, z + RAMP.pole / 2], grain: 2, only: [[2, inner], [1, 1]] }))).flat();
}
/** (a vine of the ramp is a stub on each pole, a quarter of a block toward the other: the hero walks between the bare poles, and a vine from pole to pole would hang in its way with no body) */
export function rampTieBlocks(): RootBlock[] {
  const [inside, stub] = [BOARD.wide / 2 - RAMP.pole / 2, 0.25];
  return Array.from({ length: RAMP.cells + 1 }, (_, k) => {
    const d = Math.min(RAMP.long - POLES.tie / 2, Math.max(POLES.tie / 2, k * CELL));
    return RAMP_SIDES.map(([, inner]): RootBlock => ({ min: [d - POLES.tie / 2, 0.06, inner > 0 ? -inside : inside - stub], max: [d + POLES.tie / 2, 0.06 + POLES.tie, inner > 0 ? -inside + stub : inside], grain: 2, only: [[0, -1], [0, 1], [1, -1], [1, 1], [2, inner]] }));
  }).flat();
}
export const RAMP_CLEAT = { wide: 0.1, high: 0.06, inset: 0.1 } as const;
export function rampCleatBlocks(): RootBlock[] {
  const every = RAMP.long / (RAMP.cells * RAMP.steps);
  return Array.from({ length: RAMP.cells * RAMP.steps - 1 }, (_, k): RootBlock => {
    const d = (k + 1) * every;
    return { min: [d - RAMP_CLEAT.wide / 2, RAMP.deep, -BOARD.wide / 2 + RAMP_CLEAT.inset], max: [d + RAMP_CLEAT.wide / 2, RAMP.deep + RAMP_CLEAT.high, BOARD.wide / 2 - RAMP_CLEAT.inset], grain: 2, only: [[0, -1], [0, 1], [1, 1], [2, -1], [2, 1]] };
  });
}

/** the arch of two roots that have grown into one over the way on: where its opening is on the north wall, and how far the roots stand out of the wall */
export const ARCH = { x0: 3.6, x1: 6, high: 3.5, out: 0.6 } as const;
/** the feet of the arch: a knee of root on the floor at each side of the way, which the root stands on */
export const ARCH_FEET: readonly [RootBlock, RootBlock] = [
  { min: [ARCH.x0 - 1.25, 0, N], max: [ARCH.x0 - 0.25, 0.5, N + 0.95], grain: 0 },
  { min: [ARCH.x1 + 0.2, 0, N], max: [ARCH.x1 + 1.1, 0.4, N + 0.85], grain: 0 },
];
const ARCH_MID = (ARCH.x0 + ARCH.x1) / 2;
/**
 * the root of the arch on the wall, as the points it goes by (along the wall, up) and its thickness at each: it stands on the west foot, leans over the way, and comes down thinner on
 * the east foot. it is one root from foot to foot, drawn as one skin that bends at each point (thingsLife.ts): two roots that crossed over the way would be one in the other
 */
export const ARCH_WAY: readonly { at: readonly [number, number]; thick: number }[] = [
  { at: [ARCH.x0 - 0.65, 0.5], thick: 0.7 },
  { at: [ARCH.x0 - 0.5, 1.2], thick: 0.66 },
  { at: [ARCH.x0 - 0.3, 2.3], thick: 0.62 },
  { at: [ARCH.x0 + 0.15, 3.2], thick: 0.58 },
  { at: [ARCH.x0 + 0.8, 3.75], thick: 0.53 },
  { at: [ARCH_MID + 0.1, 3.95], thick: 0.49 },
  { at: [ARCH.x1 - 0.5, 3.7], thick: 0.45 },
  { at: [ARCH.x1 - 0.1, 3.35], thick: 0.47 },
  { at: [ARCH.x1 + 0.3, 2.5], thick: 0.5 },
  { at: [ARCH.x1 + 0.4, 1.3], thick: 0.55 },
  { at: [ARCH.x1 + 0.57, 0.4], thick: 0.6 },
];
/** how far the root of the arch stands out of the wall where it is so thick */
export const archOut = (thick: number): number => ARCH.out * (0.75 + thick * 0.5);

/** the two roots under the ends of the ledge: the west one stands against its face, the east one goes round its corner (a piece before the face and a piece beside the end) */
const LEDGE_ROOTS: readonly RootBlock[] = [
  { min: [LEDGE.x0 + 0.2, 0, LEDGE.z1], max: [LEDGE.x0 + 0.75, LEDGE.top - LEDGE.lip, LEDGE.z1 + 0.35], grain: 1 },
  { min: [LEDGE.x1 - 0.5, 0, LEDGE.z1], max: [LEDGE.x1 + 0.2, LEDGE.top - LEDGE.lip, LEDGE.z1 + 0.4], grain: 1 },
  { min: [LEDGE.x1, 0, LEDGE.z1 - 0.2], max: [LEDGE.x1 + 0.2, LEDGE.top - LEDGE.lip, LEDGE.z1], grain: 1 },
];

/** the wood that is neither a pole nor the arch: the post, the root under the edge of the ledge and the two under its ends, the feet of the arch. none stands in another or in the ledge */
export function woodBlocks(): RootBlock[] {
  return [
    { min: [POST.x0, POST.y0, POST.z0], max: [POST.x1, POST.y1, POST.z1], grain: 1 },
    { min: [RAIL.x0, RAIL.y0, RAIL.z0], max: [RAIL.x1, RAIL.y1, RAIL.z1], grain: 0 },
    { min: [LEDGE.x0 - 0.15, LEDGE.top - LEDGE.lip, LEDGE.z1], max: [LEDGE.x1 + 0.15, LEDGE.top + 0.06, LEDGE.z1 + 0.22], grain: 0 },
    ...LEDGE_ROOTS,
    ...ARCH_FEET,
    RAMP_KNEE,
    RAMP_SILL,
  ];
}

/** a box of a thing that is painted a colour to a face, with the name of its colour */
export type ToneBox = { min: Vec3; max: Vec3; tone: "wood" | "dark" | "band" | "rim" | "lock" | "stem" | "foot" };
/** how far the gold of the chest stands out of its wood */
export const CHEST_PROUD = 0.03;
const PROUD = CHEST_PROUD;
const CHEST_LID: readonly (readonly [number, number, number])[] = [
  [0, CHEST.lid * 0.46, 1],
  [CHEST.lid * 0.46, CHEST.lid * 0.8, 0.84],
  [CHEST.lid * 0.8, CHEST.lid, 0.56],
];
/** the chest is hollow: how thick its walls and its floor are */
export const CHEST_WALL = 0.07;
/** the hinge of the lid: the outer edge of the rim at the back of the chest, along the ledge's depth and up. the open lid stands straight up on it */
export const CHEST_HINGE = { z: CHEST.z - CHEST.deep / 2 - PROUD, y: LEDGE.top + CHEST.body } as const;
/** where the wood and the gold of the chest take turns along it, from its middle: wood, gold, wood, gold, wood (every second length is gold) */
const CHEST_CUTS = ((w: number): readonly number[] => [-w, -0.72 * w - 0.07, -0.72 * w + 0.07, 0.72 * w - 0.07, 0.72 * w + 0.07, w])(CHEST.wide / 2);
/**
 * the body of the chest as boxes that stand on and beside one another, none in another: four walls round a floor, the long ones cut along into wood and gold (the gold of a band is a
 * piece of its own, a little larger than the wood beside it, and no hoop put round the wood); a rim of lighter gold lies on the walls; the lock is before it
 */
export function chestBoxes(): ToneBox[] {
  const [cx, cy, cz, cw, cd, wall] = [CHEST.x, LEDGE.top, CHEST.z, CHEST.wide / 2, CHEST.deep / 2, CHEST_WALL];
  const lidFoot = cy + CHEST.body;
  const rimFoot = lidFoot - 0.07;
  const out: ToneBox[] = [];
  const along = (side: 1 | -1, from: number, to: number): readonly [number, number] => (side > 0 ? [cz + from, cz + to] : [cz - to, cz - from]);
  for (const side of [1, -1] as const) {
    CHEST_CUTS.slice(1).forEach((x1, k) => {
      const gold = k % 2 === 1;
      const [z0, z1] = along(side, cd - wall, cd + (gold ? PROUD : 0));
      out.push({ min: [cx + CHEST_CUTS[k], cy, z0], max: [cx + x1, rimFoot, z1], tone: gold ? "band" : "wood" });
    });
    const [z0, z1] = along(side, cd - wall, cd + PROUD);
    out.push({ min: [cx - cw - PROUD, rimFoot, z0], max: [cx + cw + PROUD, lidFoot, z1], tone: "rim" });
    const [x0, x1, x2] = side > 0 ? [cx + cw - wall, cx + cw, cx + cw + PROUD] : [cx - cw, cx - cw + wall, cx - cw + wall];
    out.push({ min: [x0, cy, cz - cd + wall], max: [x1, rimFoot, cz + cd - wall], tone: "wood" });
    out.push({ min: [side > 0 ? x0 : x0 - PROUD, rimFoot, cz - cd + wall], max: [x2, lidFoot, cz + cd - wall], tone: "rim" });
  }
  out.push({ min: [cx - cw + wall, cy, cz - cd + wall], max: [cx + cw - wall, cy + wall, cz + cd - wall], tone: "dark" });
  out.push({ min: [cx - 0.13, lidFoot - 0.3, cz + cd + PROUD], max: [cx + 0.13, lidFoot, cz + cd + 0.1], tone: "lock" });
  return out;
}
/** the lid as it lies shut, of three layers cut as the body is, with the tongue of the lock; its places are told from the hinge (across from the middle of the chest), for it turns there */
export function chestLidBoxes(): ToneBox[] {
  const middle = CHEST.deep / 2 + PROUD;
  const out: ToneBox[] = [];
  CHEST_LID.forEach(([from, to, share], layer) =>
    CHEST_CUTS.slice(1).forEach((x1, k) => {
      const gold = k % 2 === 1;
      const half = (CHEST.deep / 2) * share + (gold ? PROUD : 0);
      out.push({ min: [CHEST_CUTS[k], from + (gold && layer ? PROUD : 0), middle - half], max: [x1, to + (gold ? PROUD : 0), middle + half], tone: gold ? "band" : "dark" });
    }),
  );
  // (it lies against the wood of the lid's front, and as far out as the lock under it)
  out.push({ min: [-0.13, 0, CHEST.deep + PROUD], max: [0.13, 0.05, CHEST.deep + PROUD + 0.1], tone: "lock" });
  return out;
}
/**
 * the bodies of the chest, shut or open. shut it is one box and the layers of its lid; open it is its walls and its floor, with the lid standing on its hinge behind it (each layer of the
 * lid turned a quarter: what was up is north, what was south is up)
 */
export function chestBodies(open: boolean): Body[] {
  const box = (min: Vec3, max: Vec3): Body => ({ shape: "box", min, max });
  const [cx, cy, cz, cw, cd, wall] = [CHEST.x, LEDGE.top, CHEST.z, CHEST.wide / 2, CHEST.deep / 2, CHEST_WALL];
  const top = cy + CHEST.body;
  if (!open) return [box([cx - cw, cy, cz - cd], [cx + cw, top, cz + cd]), ...CHEST_LID.map(([from, to, deep]) => box([cx - cw, top + from, cz - cd * deep], [cx + cw, top + to, cz + cd * deep]))];
  const middle = top + cd + PROUD;
  return [
    box([cx - cw, cy, cz - cd], [cx + cw, top, cz - cd + wall]),
    box([cx - cw, cy, cz + cd - wall], [cx + cw, top, cz + cd]),
    box([cx - cw, cy, cz - cd + wall], [cx - cw + wall, top, cz + cd - wall]),
    box([cx + cw - wall, cy, cz - cd + wall], [cx + cw, top, cz + cd - wall]),
    box([cx - cw + wall, cy, cz - cd + wall], [cx + cw - wall, cy + wall, cz + cd - wall]),
    ...CHEST_LID.map(([from, to, deep]) => box([cx - cw, middle - cd * deep, CHEST_HINGE.z - to], [cx + cw, middle + cd * deep, CHEST_HINGE.z - from])),
  ];
}

/** the mushroom lantern east of the arch: taller than the hero, a bell of a cap 1.6 wide; it burns amber */
export const MUSHROOM = { x: 7.9, z: N + 1.7, high: 2.5, stem: 0.5, foot: 0.28 } as const;
/** the cap, from its rim up: the side of each layer and its height */
export const CAP: readonly (readonly [number, number])[] = [
  [1.6, 0.24],
  [1.5, 0.3],
  [1.24, 0.3],
  [0.9, 0.24],
  [0.5, 0.14],
];
/** the little mushrooms of the walls: dots that glow as the water does, weaker. each: the wall, the place along it, the height, the size */
export const SMALL: readonly (readonly ["n" | "w" | "e", number, number, number])[] = [
  ["n", -9.2, 2.1, 0.16],
  ["n", -8.9, 2.35, 0.12],
  ["n", 10.6, 3.2, 0.16],
  ["n", 10.9, 2.9, 0.12],
  ["n", 12.3, 5.4, 0.14],
  ["w", -9.2, 3.1, 0.16],
  ["w", -8.9, 3.4, 0.12],
  ["w", 1.5, 6.2, 0.14],
  ["e", -7.5, 2.6, 0.16],
  ["e", -7.2, 2.3, 0.12],
  ["e", 3.4, 5.1, 0.14],
  ["e", -1.2, 7.4, 0.12],
];

/** the height the cap of the lantern begins at */
export const CAP_FOOT = MUSHROOM.high - CAP.reduce((sum, [, high]) => sum + high, 0);
/** the layers of the cap as boxes, from its rim up, each on the one under it */
export function capBoxes(): { min: Vec3; max: Vec3 }[] {
  let foot = CAP_FOOT;
  return CAP.map(([side, high]) => {
    const box = { min: [MUSHROOM.x - side / 2, foot, MUSHROOM.z - side / 2] as Vec3, max: [MUSHROOM.x + side / 2, foot + high, MUSHROOM.z + side / 2] as Vec3 };
    foot += high;
    return box;
  });
}
/** the stem of the lantern on its wider foot: the foot on the floor, the stem on the foot and up to the cap */
export function stemBoxes(): ToneBox[] {
  const [x, z, half, wide] = [MUSHROOM.x, MUSHROOM.z, MUSHROOM.stem / 2, MUSHROOM.stem * 0.7];
  return [
    { min: [x - wide, 0, z - wide], max: [x + wide, MUSHROOM.foot, z + wide], tone: "foot" },
    { min: [x - half, MUSHROOM.foot, z - half], max: [x + half, CAP_FOOT, z + half], tone: "stem" },
  ];
}

/** the hero comes against a root of the arch up to this height (over it the root is over its head) */
const ARCH_BODY_HIGH = 2.2;

/**
 * the bodies of the far bank, each what is drawn and no more: the ledge to its own face, the roots under its ends, the chest (its body, and each layer of its lid), the stem of the
 * lantern and each layer of its cap (one does not walk under the rim of the cap), the feet of the arch, and the root of the arch where it comes down to them: a root leans, and a body
 * is a box that stands straight, so each length of it is two boxes one over the other, each where that half of the length is
 */
/** (`chest`: with the chest as it stands shut, for the light and the relief that are counted once; the walk makes the bodies of the chest itself, as it is now: walk/burrow.ts) */
export function farBodies(chest = true): Body[] {
  const box = (min: Vec3, max: Vec3): Body => ({ shape: "box", min, max });
  const arch: Body[] = [];
  ARCH_WAY.slice(1).forEach((to, k) => {
    const from = ARCH_WAY[k];
    if (Math.min(from.at[1], to.at[1]) >= ARCH_BODY_HIGH) return;
    const up = Math.abs(to.at[1] - from.at[1]) / Math.hypot(to.at[0] - from.at[0], to.at[1] - from.at[1]);
    for (const [t0, t1] of [[0, 0.5], [0.5, 1]] as const) {
      const at = (t: number): readonly [number, number, number] => [from.at[0] + (to.at[0] - from.at[0]) * t, from.at[1] + (to.at[1] - from.at[1]) * t, from.thick + (to.thick - from.thick) * t];
      const [a, b, m] = [at(t0), at(t1), at((t0 + t1) / 2)];
      const half = m[2] / 2 / up;
      arch.push(box([m[0] - half, Math.min(a[1], b[1]), N], [m[0] + half, Math.max(a[1], b[1]), N + archOut(m[2])]));
    }
  });
  return [
    box([LEDGE.x0, 0, LEDGE.z0], [LEDGE.x1, LEDGE.top, LEDGE.z1]),
    // (the top of the ledge is a floor for the one who came up the ramp; the sill before it, with the root on the ledge's edge behind it, is stepped over; the knee is the step onto the ramp)
    { shape: "box", min: [LEDGE.x0, LEDGE.top - BOARD.thick, LEDGE.z0], max: [LEDGE.x1, LEDGE.top, LEDGE.z1], step: true, deck: true },
    { shape: "box", min: [RAMP_SILL.min[0], RAMP_SILL.min[1], LEDGE.z1], max: [RAMP_SILL.max[0], RAMP_SILL.max[1], RAMP.z0], step: true, deck: true },
    // (the knee is a floor over the floor, and no rise of the ground: walk/burrow.ts closes the ground under it)
    { shape: "box", min: RAMP_KNEE.min, max: RAMP_KNEE.max, step: true, deck: true },
    ...LEDGE_ROOTS.map((r) => box(r.min, r.max)),
    ...(chest ? chestBodies(false) : []),
    box(stemBoxes()[1].min, stemBoxes()[1].max),
    ...capBoxes().map((c) => box(c.min, c.max)),
    ...ARCH_FEET.map((f) => box(f.min, f.max)),
    ...arch,
  ];
}

/**
 * the bodies of what is left of the bridge: the post and the rail beside it stop the hero. the poles and the vines between them have none: they are too thin to be stood on (a fifth of a block),
 * one falls between them into the water and wades under them. only a board laid on them is a floor over the river (bridgeStage.ts, `plankBodies`)
 */
export function bridgeBodies(): Body[] {
  return [
    { shape: "box", min: [POST.x0, POST.y0, POST.z0], max: [POST.x1, POST.y1, POST.z1] },
    { shape: "box", min: [RAIL.x0, RAIL.y0, RAIL.z0], max: [RAIL.x1, RAIL.y1, RAIL.z1] },
  ];
}
