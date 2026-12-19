import type { Builder } from "../../kit/builder";
import type { Layer } from "../../types";
import { buildAlways } from "./build-always";
import { buildFinds } from "./build-finds";
import { buildSet } from "./build-set";
import { buildShell } from "./build-shell";
import * as C from "./palette";

/**
 * the music room, placed with the builder (the prototype's "музыкальная комната"): a room in a tower, light, with a bay of three windows at its east end.
 * the shell (parquet, bilberry panels, windows, the doorway, the two pictures), what is there at once (a grand piano and its bench, a harp and its stool, a
 * sofa, the chest), the set of the chest ("Музыкальный салон": music stands, a drum, an armchair, flowers, a chandelier, a rug, the tapestry of the lyre), and
 * the finds (a music box, a shelf of three bells). the prototype's numbers are kept; the names of the things are new.
 */
export function build(b: Builder): void {
  buildShell(b);
  buildAlways(b);
  buildSet(b);
  buildFinds(b);

  /* ---------- the lights of the room: the chandelier's comes with the set, and two soft ones over the piano and the harp are there at once ---------- */
  const lamp = (layer: Layer, x: number, y: number, z: number, color: number, reach: number, weight: number) => {
    b.into(layer).as("lights");
    b.light(x, y, z, color, reach, weight);
  };
  lamp("set", 0.6, 6.4, 0.8, C.LAMP_CHANDELIER, 22, 1);
  lamp("always", -4.5, 4.2, -2.5, C.LAMP_SIDE, 14, 0.5);
  lamp("always", 5.6, 4.2, 0, C.LAMP_SIDE, 14, 0.5);
}
