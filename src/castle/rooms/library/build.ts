import type { Builder } from "../../kit/builder";
import { M } from "../../kit/materials";
import type { Layer } from "../../types";
import { buildFurniture } from "./build-furniture";
import { buildSet } from "./build-set";
import { buildShell } from "./build-shell";
import { makeLectern, makeSphere } from "./globe";
import * as C from "./palette";
import { MAT } from "./pictures";

/**
 * the library, placed with the builder (the prototype's "библиотека"): a hall of long planks with a reading bay in the north, red cloth over pale boards,
 * three tall shelves of books, a table with four chairs, a globe, a seat in the bay window and the chest. the set of the chest ("Читальня"): a fireplace, a
 * sofa, an armchair, lamps, an owl, a rug. the finds: a lit book on a lectern and a golden sphere on a stone. the prototype's numbers are kept.
 */

export function build(b: Builder): void {
  buildShell(b);
  buildFurniture(b);
  buildLadder(b);
  buildSet(b);
  buildFinds(b);

  /* ---------- the lights of the room: two at once (over the table, in the bay), two more with the set (the fire, the table lamp; the floor lamp with its shade was taken away, as no thing of a fairy tale) ---------- */
  const lamp = (layer: Layer, x: number, y: number, z: number, color: number, reach: number, weight: number) => {
    b.into(layer).as("lights");
    b.light(x, y, z, color, reach, weight);
  };
  lamp("always", 0, 5.4, 0.6, C.LAMP_CEILING, 20, 0.6);
  lamp("always", 0, 4.4, -6.6, C.LAMP_CEILING, 12, 0.4);
  lamp("set", -9.8, 1.6, 4.6, C.LAMP_FIRE, 14, 0.8);
  lamp("set", 0, 2.8, 0.6, C.LAMP_WARM, 9, 0.5);
}

/** the ladder against the north-west shelf: two rails and eight gold rungs; it is a solid as the box it leans in (its foot to its top) */
function buildLadder(b: Builder): void {
  b.into("always").as("ladder");
  for (const o of [-0.4, 0.4]) b.bar(MAT.wood, [-8.2 + o, 0, -3.9], [-8.2 + o, 6.6, -5.02], 0.12);
  for (let i = 1; i < 9; i++) {
    const t = i / 9.2;
    b.bar(M.goldPlain, [-8.6, 6.6 * t, -3.9 - 1.12 * t], [-7.8, 6.6 * t, -3.9 - 1.12 * t], 0.07);
  }
  b.custom((three) => new three.Group(), [{ shape: "box", min: [-8.66, 0, -5.02], max: [-7.74, 6.6, -3.84] }]);
}

/** the finds: the lectern with its lit book and the stone with its golden sphere */
function buildFinds(b: Builder): void {
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  b.into("finds").as("lectern");
  const x = -5.1;
  const z = -4.2;
  P(MAT.wood, x, 0, z, 0.8, 0.12, 0.8);
  B(M.carved, x, 0.12, z, 0.26, 1.5, 0.26, 1, 3);
  P(M.goldPlain, x, 1.62, z, 0.4, 0.06, 0.4);
  b.halo(x, 2.3, z + 0.1);
  b.halo(x - 0.2, 2.7, z + 0.1);
  b.halo(x + 0.25, 2.55, z + 0.1);
  b.custom((three) => makeLectern(three, x, 1.86, z), "none");
  b.as("sphere");
  const ax = 8.4;
  const az = 6.9;
  P(M.stone, ax, 0, az, 0.9, 0.2, 0.9);
  B(M.flute, ax, 0.2, az, 0.6, 0.9, 0.6, 1, 1);
  B(M.gold, ax, 1.1, az, 0.8, 0.12, 0.8, 2, 1);
  P(M.goldPlain, ax, 1.22, az, 0.1, 0.3, 0.1);
  b.custom((three) => makeSphere(three, ax, 2.2, az), "none");
}
