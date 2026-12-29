import type { Builder } from "../../kit/builder";
import { M } from "../../kit/materials";
import { WHITE_RABBIT, roundAnimals } from "../../kit/roundAnimals";
import type { Layer } from "../../types";
import { lookMode } from "@/look/mode";
import { buildHall } from "./build-hall";
import { buildSet } from "./build-set";
import { buildShell } from "./build-shell";
import { buildThrone } from "./build-throne";
import * as C from "./palette";

/**
 * the throne room, placed with the builder (the prototype's "тронный зал"): a narrow end with the throne on its dais, a cross hall with two side halls, a nave
 * to the south with the portal. there at once: the shell, the throne, the columns and beams, the braziers, the chest, the carpet. the set of the chest
 * ("Парадный зал"): benches, armchairs, chandeliers, plants, tapestries. the finds, one in each side hall: a white rabbit and a cluster of crystals, each
 * on a pedestal. the prototype's numbers are kept; the names of the things are new.
 */

export function build(b: Builder): void {
  buildShell(b);
  buildThrone(b);
  buildHall(b);
  buildSet(b);
  buildFinds(b);

  /* ---------- the lights of the room: two at the braziers at once, one over each chandelier with the set (four a place at most: src/castle/q1-lights.test.ts) ----------
     (the weak light over the throne, a fifth, is gone: the braziers beside the throne reach a little further and shine a little more in its stead) */
  const lamp = (layer: Layer, x: number, y: number, z: number, color: number, reach: number, weight: number) => {
    b.into(layer).as("lights");
    b.light(x, y, z, color, reach, weight);
  };
  lamp("always", b.X(16.4), 2.8, b.Z(7.2), C.LAMP_BRAZIER, 15, 0.65);
  lamp("always", b.X(22.6), 2.8, b.Z(7.2), C.LAMP_BRAZIER, 15, 0.65);
  lamp("set", 0, 8.6, b.Z(14), C.LAMP_CHANDELIER, 26, 1);
  lamp("set", 0, 8.6, b.Z(22.5), C.LAMP_CHANDELIER, 26, 1);
}

/** the finds: a white rabbit on a pedestal in the west hall, a cluster of crystals on a pedestal in the east hall */
function buildFinds(b: Builder): void {
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  const z = b.Z(14);
  b.into("finds");
  const pedestal = (x: number) => {
    P(M.stone, x, 0, z, 1.4, 0.3, 1.4);
    B(M.flute, x, 0.3, z, 1.1, 0.5, 1.1, 1, 1);
    B(M.gold, x, 0.8, z, 1.2, 0.14, 1.2, 2, 1);
  };
  b.as("rabbit");
  {
    const x = b.X(7);
    pedestal(x);
    if (lookMode() === "new") {
      // (the round statue stands in the body the one of boxes had, so nobody steps into it)
      const rabbit = { ...WHITE_RABBIT, trim: { sort: "bow", colour: C.STATUE_BOW, knot: C.STATUE_KNOT }, at: [x, 0.94, z - 0.1], turn: 0, scale: 1.2 } as const;
      b.custom(() => roundAnimals([rabbit]), [{ shape: "box", min: [x - 0.35, 0.94, z - 0.4], max: [x + 0.35, 2.36, z + 0.4] }]);
    } else {
      P(M.ceramic, x, 0.94, z, 0.7, 0.7, 0.6);
      P(M.ceramic, x, 1.64, z + 0.05, 0.6, 0.5, 0.5);
      P(M.pink, x - 0.22, 2.14, z + 0.05, 0.16, 0.22, 0.16);
      P(M.pink, x + 0.22, 2.14, z + 0.05, 0.16, 0.22, 0.16);
      P(M.dark, x - 0.14, 1.86, z + 0.31, 0.08, 0.1, 0.04);
      P(M.dark, x + 0.14, 1.86, z + 0.31, 0.08, 0.1, 0.04);
      P(M.pink, x, 1.74, z + 0.31, 0.1, 0.08, 0.04);
      P(M.ceramic, x + 0.45, 0.94, z - 0.2, 0.14, 0.7, 0.14);
      P(M.goldPlain, x, 1.58, z + 0.06, 0.64, 0.08, 0.54);
    }
  }
  b.as("crystals");
  {
    const x = b.X(32);
    pedestal(x);
    P(M.goldPlain, x, 0.94, z, 0.5, 0.2, 0.5);
    P(M.crystal, x, 1.14, z, 0.5, 0.9, 0.5);
    P(M.crystal, x + 0.3, 1.14, z + 0.1, 0.3, 0.5, 0.3);
    P(M.crystal, x - 0.3, 1.14, z - 0.1, 0.26, 0.6, 0.26);
    P(M.crystal, x, 2.04, z, 0.26, 0.4, 0.26);
  }
}
