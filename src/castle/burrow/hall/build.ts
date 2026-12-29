import type { Builder } from "../../kit/builder";
import type { Body } from "../../types";
import { EDGE, HALL, RIVER } from "./data";
import { groundBodies } from "./ground";
import { SHELL, hallLife } from "./life";
import { pillarBodies, rootUpBody } from "./roots";
import { reliefWarm } from "./relief";
import { softWarm } from "./softHall";
import { stoneWarm } from "./stones";
import { bridgeBodies, farBodies } from "./things";
import { thingsLife } from "./thingsLife";
import { rootBodies } from "./tubes";

/**
 * the hall of the burrow, placed with the builder (.local/labyrinth/v2/pieces/03-hall.md): a hall under the ground one stands in and looks. its shell is whole boxes, each with a sheet
 * painted by code over its face (sheets.ts): dark earth woven with roots, three veins of crystal, a green bloom at the water; the banks are trodden earth with moss and pebbles; the
 * platform and the stair are one living root. what has a shape of its own is large: the ribs of the vault, the two great roots of the far corners (roots.ts). the water, its light on
 * the walls, the beam and the lamps are one thing that lives (life.ts). the ground is one skin with no face in another (ground.ts), drawn there too; each piece of the floor is a step
 * (its top is the floor over it), so the floor the walk reads is the floor that is drawn; the bed of the river and its water are no solids, and the walk makes the floor of the water
 * itself (walk/burrow.ts).
 */

/**
 * the shell: four walls from under the bed of the river to the vault. each is drawn as one face with its sheet, its relief and its gloss by what lives in the hall (life.ts: the stuff
 * of a box of the kit has no gloss and no shine of the river); here are their bodies, the boxes the walls fill. the vault is over every head and has none
 */
function shellBodies(): Body[] {
  const [foot, top] = [RIVER.bed - SHELL, HALL.vault];
  return [
    { shape: "box", min: [EDGE.west - SHELL, foot, EDGE.north - SHELL], max: [EDGE.east + SHELL, top, EDGE.north] },
    { shape: "box", min: [EDGE.west - SHELL, foot, EDGE.south], max: [EDGE.east + SHELL, top, EDGE.south + SHELL] },
    { shape: "box", min: [EDGE.west - SHELL, foot, EDGE.north], max: [EDGE.west, top, EDGE.south] },
    { shape: "box", min: [EDGE.east, foot, EDGE.north], max: [EDGE.east + SHELL, top, EDGE.south] },
  ];
}

/** what the hall counts before it is made, in steps: its soft sheets, the relief of its walls, and the stones that lie on the relief */
function* hallWarm(): Generator<void, void, void> {
  yield* softWarm();
  yield* reliefWarm();
  yield* stoneWarm();
}

export function build(b: Builder): void {
  /* ---------- what lives: the ground, the cushion of moss under the stair, the big roots, the root one goes up by, the water and its light, the beam, the lamps ---------- */
  b.into("always").as("life");
  // (the lamps of the kit burn brighter by night, `b.light`: the burrow has its own light, the same whatever the hour above but for its beam, so its lamps are made there)
  // (the soft sheets of the hall are counted ahead, one at a step: softHall.ts)
  b.custom((three) => hallLife(three), [...shellBodies(), ...groundBodies(), rootUpBody(), ...pillarBodies(), ...rootBodies()], { warm: hallWarm });

  /* ---------- the things: what is left of the bridge, the boards in the beam, the lantern and the arch, the ledge with the chest ---------- */
  b.as("things");
  // (the boards are taken and carried: their bodies are made from where the riddle has them, walk/burrow.ts)
  b.custom((three) => thingsLife(three), [...bridgeBodies(), ...farBodies(false)]);
}
