import { makeStatuette, warmStatuette } from "../../dragon/statuette";
import type { DoorId } from "../../ids";
import type { Builder } from "../../kit/builder";
import { RUGS } from "../../kit/furnish";
import { M } from "../../kit/materials";
import { DOME, STAR, makeDome, makeEntrance, makeStar } from "./build-round";
import { PEDESTAL, STATUETTE, data } from "./data";
import * as C from "./palette";

/**
 * what stands and hangs in the vestibule besides its shell and its gallery, placed with the builder: the two arches of the niches (a pair of fluted pilasters
 * and a beam with a pink glow in it), the two suits of armour at the portal, the two vases at the entrance, the great chandelier under the dome, the two rugs, the
 * compass star on the floor, the dome with its stars, the sky in the entrance, and the four lights of the room. everything here is there at once.
 */

/** the arches of the niches: the x of each (the east one stands where the prototype puts it, a block into the niche), and the rows of its two pilasters */
const ARCHES: readonly (readonly [string, number])[] = [["west", 4.5], ["east", 25.5]];
const PILASTER_ROWS = [10.75, 16.25];
const ARMOUR_X = [-2.2, 2.2];
const VASES: readonly (readonly [number, number])[] = [[12.2, 21.4], [16.8, 21.4]];
/** the flowers of a vase: where each stands round its middle, and how high */
const FLOWERS: readonly (readonly [number, number, number])[] = [[0.34, 1.55, 0.28], [-0.34, 1.6, -0.22], [0.05, 1.95, 0.05], [-0.28, 1.5, 0.34], [0.3, 1.75, -0.3]];
/** the chandelier hangs from a chain of twelve links over a ring of sixteen candles; the whole of it is lifted this high */
const CHANDELIER = { lift: 3.4, row: 14.2, links: 12, candles: 16, turn: 6.283, near: 1.4, far: 2.05 } as const;
/** the doorway of the entrance: where its sky hangs (a block and a half past the wall cell's middle) */
const SKY_ROW = 23;
const SKY_OUT = 0.45;
/** the link the statuette takes one by: the one sign of the room */
const STATUETTE_LINK: DoorId = data.signs?.[0]?.door ?? "gallery-nest";
/**
 * the tiers of the pedestal, from the floor up: the material, the foot and the height as parts of the pedestal's height, the side as a part of its side: a stone foot, an ivory shaft with
 * a gold band near its top, a gold slab and an ivory cap the statuette stands on
 */
const PEDESTAL_TIERS: readonly (readonly ["stone" | "ivory" | "goldPlain" | "gold" | "ivoryPlain", number, number, number])[] = [
  ["stone", 0, 0.16, 1],
  ["ivory", 0.16, 0.64, 0.72],
  ["goldPlain", 0.68, 0.07, 0.78],
  ["gold", 0.8, 0.08, 0.92],
  ["ivoryPlain", 0.88, 0.12, 0.84],
];
/** the statuette shows its side to the one who comes in from the entrance, its head a little toward the entrance and to the east */
const STATUETTE_TURN = -Math.PI / 6;

export function buildFittings(b: Builder): void {
  const X = (gx: number) => b.X(gx);
  const Z = (gy: number) => b.Z(gy);
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);

  /* ---------- the arches of the niches: two fluted pilasters with gold rings, and a beam over them with a gold line and a pink glow ---------- */
  b.into("always");
  for (const [name, gx] of ARCHES) {
    b.as(`arch.${name}`);
    const x = X(gx);
    for (const gy of PILASTER_ROWS) {
      const z = Z(gy);
      P(M.stone, x, 0, z, 1.1, 0.3, 0.9);
      B(M.gold, x, 0.3, z, 0.9, 0.16, 0.7, 2, 1);
      B(M.flute, x, 0.46, z, 0.7, 8, 0.5, 1, 1.6);
      B(M.gold, x, 8.46, z, 0.9, 0.16, 0.7, 2, 1);
    }
    B(M.ivory, x, 8.62, Z(13.5), 0.8, 0.7, 6.4, 6, 1);
    P(M.goldPlain, x, 8.58, Z(13.5), 0.84, 0.05, 6.4);
    P(M.pinkGlow, x, 8.84, Z(13.5), 0.86, 0.26, 0.26);
  }

  /* ---------- the armour at the portal: a stand, legs, a body with a gold belt, arms, a helmet with a plume, a halberd, a shield with a pink gem ---------- */
  ARMOUR_X.forEach((x, n) => {
    b.as(`armour.${n}`);
    const z = Z(1.2);
    const sg = x < 0 ? -1 : 1;
    P(M.stone, x, 0, z, 1, 0.3, 0.9);
    for (const o of [-0.18, 0.18]) P(M.iron, x + o, 0.3, z, 0.24, 0.9, 0.26);
    P(M.iron, x, 1.2, z, 0.7, 0.8, 0.4);
    P(M.goldPlain, x, 1.9, z, 0.74, 0.08, 0.44);
    P(M.iron, x - 0.48, 1.3, z, 0.2, 0.75, 0.26);
    P(M.iron, x + 0.48, 1.3, z, 0.2, 0.75, 0.26);
    P(M.iron, x, 2, z, 0.4, 0.42, 0.4);
    P(M.dark, x, 2.14, z + 0.2, 0.3, 0.08, 0.04);
    P(M.redDark, x, 2.42, z - 0.05, 0.12, 0.4, 0.3);
    P(M.goldPlain, x + sg * 0.7, 0.3, z + 0.1, 0.07, 3.1, 0.07);
    P(M.iron, x + sg * 0.7, 3.4, z + 0.1, 0.16, 0.34, 0.1);
    B(M.gold, x - sg * 0.5, 1.05, z + 0.26, 0.5, 0.7, 0.08, 1, 1);
    P(M.pinkGlow, x - sg * 0.5, 1.3, z + 0.31, 0.16, 0.16, 0.04);
  });

  /* ---------- the vases at the entrance: a gold foot, a white vase, leaves, five flowers ---------- */
  VASES.forEach(([gx, gy], n) => {
    b.as(`vase.${n}`);
    const x = X(gx);
    const z = Z(gy);
    P(M.goldPlain, x, 0, z, 0.5, 0.1, 0.5);
    P(M.ceramic, x, 0.1, z, 0.44, 0.2, 0.44);
    P(M.ceramic, x, 0.3, z, 0.76, 0.6, 0.76);
    P(M.ceramic, x, 0.9, z, 0.5, 0.2, 0.5);
    P(M.goldPlain, x, 1.1, z, 0.6, 0.08, 0.6);
    P(M.leaf, x, 1.18, z, 0.9, 0.45, 0.9);
    P(M.leaf, x + 0.1, 1.6, z, 0.55, 0.35, 0.55);
    FLOWERS.forEach(([fx, fy, fz], i) => {
      P(i % 2 ? M.pink : M.white, x + fx, fy, z + fz, 0.24, 0.24, 0.24);
      P(M.goldPlain, x + fx, fy + 0.24, z + fz, 0.08, 0.06, 0.08);
    });
  });

  /* ---------- the great chandelier under the dome: a chain, a gold boss, two crossed bars, sixteen candles in two rings, a pendant ---------- */
  b.as("chandelier");
  b.raise(CHANDELIER.lift);
  const cz = Z(CHANDELIER.row);
  for (let i = 0; i < CHANDELIER.links; i++) P(i % 2 ? M.goldPlain : M.iron, 0, 7.1 + i * 0.24, cz, i % 2 ? 0.1 : 0.16, 0.2, i % 2 ? 0.16 : 0.1);
  B(M.gold, 0, 6.86, cz, 0.7, 0.26, 0.7, 1, 1);
  // the second bar is 0.006 higher than the first, as the prototype has it, so that their tops are not in one plane
  B(M.gold, 0, 6.7, cz, 4.2, 0.14, 0.16, 7, 1);
  B(M.gold, 0, 6.706, cz, 0.16, 0.14, 4.2, 7, 1);
  for (let a = 0; a < CHANDELIER.candles; a++) {
    const an = (a / CHANDELIER.candles) * CHANDELIER.turn;
    const r = a % 2 ? CHANDELIER.far : CHANDELIER.near;
    const px = Math.cos(an) * r;
    const pz = cz + Math.sin(an) * r;
    P(M.goldPlain, px, 6.7, pz, 0.22, 0.12, 0.22);
    P(M.white, px, 6.82, pz, 0.12, 0.3, 0.12);
    P(M.candle, px, 7.12, pz, 0.12, 0.16, 0.12);
    if (a % 2 === 0) b.halo(px, 7.2, pz);
  }
  P(M.goldPlain, 0, 6.3, cz, 0.24, 0.4, 0.24);
  P(M.pinkGlow, 0, 6, cz, 0.24, 0.3, 0.24);
  b.raise(0);

  /* ---------- the rugs: one from the portal into the hall, one in the bay of the entrance ---------- */
  b.as("carpet");
  b.carpet(RUGS.carpet, 4, 8, 0, 0.03, Z(4.5), 0);
  b.carpet(RUGS.carpet, 4, 3, 0, 0.03, Z(21.5), 0);

  /* ---------- the compass star on the floor, and the dome over the hall (it hides when the camera is above its foot) ---------- */
  b.as("compass");
  b.custom(() => makeStar(0, cz), "none", { flats: [{ shape: "rect", axis: "y", facing: [1], at: STAR.lift, a: [-STAR.size / 2, STAR.size / 2], b: [cz - STAR.size / 2, cz + STAR.size / 2] }] });
  b.into("always", undefined, DOME.height - 0.2).as("dome");
  b.custom(() => makeDome(0, cz), "none");

  /* ---------- the pedestal in the middle of the star with the statuette of the dragon on it: the one way to the nest, there with the nest (the parts `open.<link>`) ---------- */
  b.into("always").as(`open.${STATUETTE_LINK}`);
  const { x: px, z: pz, side, height } = PEDESTAL;
  for (const [mat, y, h, s] of PEDESTAL_TIERS) P(M[mat], px, y * height, pz, s * side, h * height, s * side);
  // the statuette stands on the top of the pedestal, made from the dragon's own model, still; the pedestal under it is its body
  b.custom(() => makeStatuette([px, height, pz], STATUETTE.length, STATUETTE_TURN), "none", { warm: warmStatuette });

  /* ---------- the sky in the open entrance ---------- */
  b.into("always", "s").as("entrance-sky");
  b.custom(() => makeEntrance(Z(SKY_ROW) + SKY_OUT), "none", { flats: [{ shape: "rect", axis: "z", facing: [-1], at: Z(SKY_ROW) + SKY_OUT, a: [-1, 1], b: [0, 7] }] });

  /* ---------- the lights of the room: over the middle of the hall, over the gallery, one in each niche ---------- */
  b.into("always").as("lights");
  b.light(0, 8.6, cz, C.LAMP_MIDDLE, 30, 1);
  b.light(0, 9.5, Z(3), C.LAMP_GALLERY, 18, 0.35);
  b.light(X(2.5), 4, Z(13.5), C.LAMP_NICHE, 10, 0.4);
  b.light(X(26.5), 4, Z(13.5), C.LAMP_NICHE, 10, 0.4);
}
