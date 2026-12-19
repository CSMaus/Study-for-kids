import type { Builder } from "../../kit/builder";
import type { Layer } from "../../types";
import { buildFinds } from "./build-finds";
import { buildFurniture } from "./build-furniture";
import { buildSet } from "./build-set";
import { buildShell } from "./build-shell";
import { buildStove } from "./build-stove";
import { TABLE } from "./data";
import * as C from "./palette";

/**
 * the kitchen, placed with the builder (the prototype's "кухня"): a hall with two niches in its north wall, the stove with its fire, the hood and the cauldron in
 * the west niche, the sink under a window in the east one; a chopping table, shelves of dishes and of jars, a big table with six chairs, barrels, three cats, the
 * chest. the set of the chest ("Трапезная"): a rug, a cloth, candles, a buffet, herbs, a bench, a basket with a rabbit, a forged chandelier. the finds: golden scales
 * and a pie with stars. the layers are the prototype's own groups. the prototype's numbers are kept; the names of the things are new.
 */

export function build(b: Builder): void {
  buildShell(b);
  buildStove(b);
  buildFurniture(b);
  buildSet(b);
  buildFinds(b);

  /* ---------- the lights of the room: the fire's, the one over the room and the one over the sink at once; the chandelier's with the set ---------- */
  const lamp = (layer: Layer, x: number, y: number, z: number, color: number, reach: number, weight: number) => {
    b.into(layer).as("lights");
    b.light(x, y, z, color, reach, weight);
  };
  lamp("always", -6, 1.2, -6.2, C.LAMP_FIRE, 13, 0.7);
  lamp("always", 0, 5.6, 1, C.LAMP_ROOM, 20, 0.55);
  lamp("always", 5, 4.5, -6.6, C.LAMP_ROOM, 12, 0.35);
  lamp("set", TABLE.x, 6.4, TABLE.z, C.LAMP_CHANDELIER, 22, 0.9);
}
