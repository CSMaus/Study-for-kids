import type { Builder } from "../../kit/builder";
import type { Layer } from "../../types";
import { buildAlways } from "./build-always";
import { buildFinds } from "./build-finds";
import { buildSet } from "./build-set";
import { buildShell } from "./build-shell";
import * as C from "./palette";

/**
 * the star tower, placed with the builder (the prototype's "башня звездочёта"): an octagonal room under a dome of stars, with a sky painted round its wall.
 * the shell (planks, walnut board, the blue wall, two windows, the doorway in the west wall, two small pictures, the dome), what is there at once (the platform
 * with the telescope, the model of the planets, the star globe, the scroll rack, the table with the map of the sky, two seats, the chest), the set of the chest
 * ("Обсерватория": the sextant, a ladder, the model of the phases of the moon, four star lanterns, a rug), and the finds (a fallen star, an astrolabe). the
 * prototype's numbers are kept; the names of the things are new.
 */
export function build(b: Builder): void {
  buildShell(b);
  buildAlways(b);
  buildSet(b);
  buildFinds(b);

  /* ---------- the lights of the room: a warm one over the model of the planets and a cool one over the telescope at once, a soft one with the set ---------- */
  const lamp = (layer: Layer, x: number, y: number, z: number, color: number, reach: number, weight: number) => {
    b.into(layer).as("lights");
    b.light(x, y, z, color, reach, weight);
  };
  lamp("always", 0, 3.2, 0, C.LAMP_SUN, 16, 0.8);
  lamp("always", 0, 6.5, -4, C.LAMP_MOON, 22, 0.5);
  lamp("set", 0, 7.6, 1, C.LAMP_SET, 24, 0.8);
}
