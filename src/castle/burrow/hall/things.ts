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
 * the two poles lie from the near bank to the far one, their tops level with the far floor (the deck of the bridge is at 0). a board is as wide as from the middle of one pole to the
 * middle of the other, so its ends lie on the inner halves of the poles: there each pole is cut down by the thickness of a board, a notch to a cell. between two cells a dark tie lies
 * from pole to pole, so each pair of notches is a window of its own over the water, and the seven are counted by eye
 */
/** (they are 13 to 15 blocks from the west wall, not the 10 to 12 of the piece: there the platform hid their near half from one who has just come in) */
export const POLES = { west: -2, east: 0, thick: 0.5, top: 0, seat: -0.3, tie: 0.3, cells: 7 } as const;
/** the notches of a pole: the middle of each along the river's width, the first at the near bank */
export const NOTCHES: readonly number[] = Array.from({ length: POLES.cells }, (_, k) => RIVER_ZONE.z1 - CELL * (k + 0.5));
/** the ties: the middle of each across the river (the first and the last lie against the banks) */
export const TIES: readonly number[] = Array.from({ length: POLES.cells + 1 }, (_, k) => Math.min(RIVER_ZONE.z1 - POLES.tie / 2, Math.max(RIVER_ZONE.z0 + POLES.tie / 2, RIVER_ZONE.z1 - CELL * k)));
/**
 * the post by the first notch, on the near bank west of the west pole: 1.6 blocks high, 0.6 thick. the two faces of it that one who walks along the bank comes to (east and west) are
 * planed light, and 7 is cut in each, 0.6 of a block high
 */
export const POST = { x0: POLES.west - 1.35, x1: POLES.west - 0.75, z0: RIVER_ZONE.z1 + 0.05, z1: RIVER_ZONE.z1 + 0.65, y0: BANK.top, y1: BANK.top + 1.6, face: { low: 0.62, high: 1.5, inset: 0.05 }, figure: 0.6 } as const;

/** the poles as boxes with bark (life.ts, `rootGeometry`): each under its notches, and its outer half up to its top */
export function poleBlocks(): RootBlock[] {
  const out: RootBlock[] = [];
  const [z0, z1, half] = [RIVER_ZONE.z0, RIVER_ZONE.z1, POLES.thick / 2];
  for (const [x, inner] of [[POLES.west, 1], [POLES.east, -1]] as const) {
    out.push({ min: [x - half, POLES.top - POLES.thick, z0], max: [x + half, POLES.seat, z1], grain: 2 });
    out.push({ min: [Math.min(x, x - inner * half), POLES.seat, z0], max: [Math.max(x, x - inner * half), POLES.top, z1], grain: 2 });
  }
  return out;
}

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
  { n: 1, at: [5.1, GROUND, 9.95], yaw: 6, roll: 0, knot: [0.7, 0.3] },
  { n: 3, at: [9.4, GROUND, 9.95], yaw: 1.5, roll: 0, knot: [0.55, 0.7], chipEast: true },
  { n: 4, at: [10.4, GROUND, 11.95], yaw: -1, roll: 0, knot: [0.4, 0.25] },
  { n: 2, at: [10.5, GROUND + BOARD.thick, 9.9], yaw: -4, roll: 0, knot: [0.75, 0.6], moss: true },
  { n: 2, at: [12.2, GROUND + BOARD.thick + 0.15, 11.5], yaw: 3, roll: 8.6, knot: [0.6, 0.35], chipEast: true },
];

/** a board is stood on: a low step (its box is the one that holds it, not turned) */
export function boardBodies(): Body[] {
  return BOARDS.map((b): Body => {
    const [hx, hz] = [(b.n * CELL) / 2, BOARD.wide / 2];
    const top = b.at[1] + BOARD.thick + (b.roll ? 0.15 : 0);
    return { shape: "box", min: [b.at[0] - hx, GROUND, Math.max(RIVER_ZONE.z1 - 0.1, b.at[2] - hz)], max: [b.at[0] + hx, top, Math.min(EDGE.south, b.at[2] + hz)], step: true };
  });
}

/* ---------- the far bank: the ledge with the chest, the arch, the mushroom lantern ---------- */

const N = EDGE.north;
/** the ledge west of the arch, a shelf 4 blocks over the far floor; a root lies under its edge and two stand under its ends */
export const LEDGE = { x0: -7, x1: 0, z0: N, z1: N + 3, top: 4, lip: 0.45 } as const;
/** the chest on the edge of the ledge (it does not open yet): 1.2 by 0.8, 0.9 high with its round lid */
export const CHEST = { x: -1.4, z: LEDGE.z1 - 0.6, wide: 1.2, deep: 0.8, body: 0.55, lid: 0.35 } as const;

/** the arch of two roots that have grown into one over the way on: where its opening is on the north wall, and how far the roots stand out of the wall */
export const ARCH = { x0: 3.6, x1: 6, high: 3.5, out: 0.6 } as const;
/** a length of a root of the arch, on the wall: from a point to a point (along the wall, up), and its thickness */
export type ArchLimb = { from: readonly [number, number]; to: readonly [number, number]; thick: number };
function archRoot(way: readonly (readonly [number, number])[], thick: readonly [number, number]): ArchLimb[] {
  return way.slice(1).map((to, k) => ({ from: way[k], to, thick: thick[0] + ((thick[1] - thick[0]) * k) / (way.length - 2) }));
}
const ARCH_MID = (ARCH.x0 + ARCH.x1) / 2;
export const ARCH_LIMBS: readonly ArchLimb[] = [
  // the west root: it leans over the way and goes on down the other side
  ...archRoot([[ARCH.x0 - 0.75, 0], [ARCH.x0 - 0.5, 1.2], [ARCH.x0 - 0.3, 2.3], [ARCH.x0 + 0.15, 3.2], [ARCH.x0 + 0.8, 3.75], [ARCH_MID + 0.1, 3.95], [ARCH.x1 - 0.5, 3.7]], [0.7, 0.45]),
  // the east root, thinner: it comes up under the first and has grown into it
  ...archRoot([[ARCH.x1 + 0.65, 0], [ARCH.x1 + 0.4, 1.3], [ARCH.x1 + 0.3, 2.5], [ARCH.x1 - 0.1, 3.35], [ARCH.x1 - 0.85, 3.95], [ARCH_MID - 0.3, 4.3]], [0.6, 0.4]),
];

/** the wood that is neither a pole nor the arch: the post, the root under the edge of the ledge and the two under its ends, the feet of the arch */
export function woodBlocks(): RootBlock[] {
  return [
    { min: [POST.x0, POST.y0, POST.z0], max: [POST.x1, POST.y1, POST.z1], grain: 1 },
    { min: [LEDGE.x0 - 0.15, LEDGE.top - LEDGE.lip, LEDGE.z1], max: [LEDGE.x1 + 0.15, LEDGE.top + 0.06, LEDGE.z1 + 0.22], grain: 0 },
    { min: [LEDGE.x0 + 0.2, 0, LEDGE.z1], max: [LEDGE.x0 + 0.75, LEDGE.top - LEDGE.lip, LEDGE.z1 + 0.35], grain: 1 },
    { min: [LEDGE.x1 - 0.5, 0, LEDGE.z1 - 0.2], max: [LEDGE.x1 + 0.2, LEDGE.top - LEDGE.lip, LEDGE.z1 + 0.4], grain: 1 },
    { min: [ARCH.x0 - 1.25, 0, N], max: [ARCH.x0 - 0.25, 0.5, N + 0.95], grain: 0 },
    { min: [ARCH.x1 + 0.2, 0, N], max: [ARCH.x1 + 1.1, 0.4, N + 0.85], grain: 0 },
  ];
}

/** the mushroom lantern east of the arch: taller than the hero, a bell of a cap 1.6 wide; it burns amber */
export const MUSHROOM = { x: 7.9, z: N + 1.7, high: 2.5, stem: 0.5, body: 0.4 } as const;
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

export function farBodies(): Body[] {
  const box = (min: Vec3, max: Vec3): Body => ({ shape: "box", min, max });
  return [
    box([LEDGE.x0, 0, LEDGE.z0], [LEDGE.x1, LEDGE.top, LEDGE.z1 + 0.2]),
    box([CHEST.x - CHEST.wide / 2, LEDGE.top, CHEST.z - CHEST.deep / 2], [CHEST.x + CHEST.wide / 2, LEDGE.top + CHEST.body + CHEST.lid, CHEST.z + CHEST.deep / 2]),
    { shape: "round", at: [MUSHROOM.x, 0, MUSHROOM.z], radius: MUSHROOM.body, height: MUSHROOM.high },
    // the feet of the two roots of the arch
    box([ARCH.x0 - 1.1, 0, N], [ARCH.x0, 3, N + ARCH.out]),
    box([ARCH.x1, 0, N], [ARCH.x1 + 1, 3, N + ARCH.out]),
  ];
}

/** what stops the hero at the bridge: the post; the poles are over the head of one who wades under them, and are bodies all the same */
export function bridgeBodies(): Body[] {
  const half = POLES.thick / 2;
  return [
    { shape: "box", min: [POST.x0, POST.y0, POST.z0], max: [POST.x1, POST.y1, POST.z1] },
    ...[POLES.west, POLES.east].map((x): Body => ({ shape: "box", min: [x - half, POLES.top - POLES.thick, RIVER_ZONE.z0], max: [x + half, POLES.top, RIVER_ZONE.z1] })),
  ];
}
