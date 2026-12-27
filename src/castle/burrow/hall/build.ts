import type { Builder } from "../../kit/builder";
import type { MaterialSpec, TextureSpec } from "../../types";
import { BANK, CUSHION, EDGE, HALL, LEVELS, RIVER, RIVER_ZONE } from "./data";
import { hallLife } from "./life";
import * as P from "./palette";
import { pillarBodies, rootUpBody } from "./roots";
import * as S from "./sheets";
import { boardBodies, bridgeBodies, farBodies } from "./things";
import { thingsLife } from "./thingsLife";

/**
 * the hall of the burrow, placed with the builder (.local/labyrinth/v2/pieces/03-hall.md): a hall under the ground one stands in and looks. its shell is whole boxes, each with a sheet
 * painted by code over its face (sheets.ts): dark earth woven with roots, three veins of crystal, a green bloom at the water; the banks are trodden earth with moss and pebbles; the
 * platform and the stair are one living root. what has a shape of its own is large: the ribs of the vault, the two great roots of the far corners (roots.ts). the water, its light on
 * the walls, the beam and the lamps are one thing that lives (life.ts). each piece of the floor is a step of the kit (its top is the floor over it), so the floor the walk reads is the
 * floor that is drawn; the bed of the river and its water are no solids, and the walk makes the floor of the water itself (walk/burrow.ts).
 */

const painted = (id: string, texture: TextureSpec): MaterialSpec => ({ id, kind: "phong", texture, shininess: 4, specular: P.EARTH_SPECULAR });
const BED: MaterialSpec = { id: "burrow.bed", kind: "phong", color: P.BED, shininess: 4, specular: P.EARTH_SPECULAR };
const TREAD = painted("burrow.tread", S.TREAD);
const FLOORS: Record<string, MaterialSpec> = { bank: painted("burrow.floor.near", S.NEAR_BANK), platform: painted("burrow.platform", S.PLATFORM_TOP_SHEET) };
const OUT_STEP = painted("burrow.out-step", S.OUT_STEP);
const CUSHION_MOSS = painted("burrow.cushion", S.CUSHION);
const CUSHION_HEAP = painted("burrow.cushion-heap", S.CUSHION_HEAP);

/** how thick the walls, the vault and the ground under the river are */
const SHELL = 1;
/** the facing of a bank's side over the water: how thick it is, and how far under the top of the water it goes */
const FACING = { thick: 0.06, wet: 0.5 } as const;

export function build(b: Builder): void {
  const flat = { body: false };
  const [wide, deep] = [EDGE.east - EDGE.west, EDGE.south - EDGE.north];
  const foot = RIVER.bed - SHELL;
  const high = HALL.vault - foot;

  /* ---------- the shell: four walls from under the bed of the river to the vault, the vault, the ground under the river ---------- */
  b.into("always").as("wall.north");
  b.box(painted("burrow.earth.north", S.NORTH_WALL), 0, foot, EDGE.north - SHELL / 2, wide + SHELL * 2, high, SHELL);
  b.as("wall.south");
  b.box(painted("burrow.earth.south", S.SOUTH_WALL), 0, foot, EDGE.south + SHELL / 2, wide + SHELL * 2, high, SHELL);
  b.as("wall.west");
  b.box(painted("burrow.earth.west", S.WEST_WALL), EDGE.west - SHELL / 2, foot, 0, SHELL, high, deep);
  b.as("wall.east");
  b.box(painted("burrow.earth.east", S.EAST_WALL), EDGE.east + SHELL / 2, foot, 0, SHELL, high, deep);
  b.as("vault");
  b.box(painted("burrow.vault", S.VAULT), 0, HALL.vault, 0, wide + SHELL * 2, SHELL, deep + SHELL * 2, flat);
  b.as("bed");
  b.box(BED, 0, foot, (RIVER_ZONE.z0 + RIVER_ZONE.z1) / 2, wide, SHELL, RIVER_ZONE.z1 - RIVER_ZONE.z0, flat);

  /* ---------- the far bank at 0, and every piece of the floor that is higher or lower: each stands on the ground under the river ---------- */
  b.as("far-bank");
  b.box(painted("burrow.floor.far", S.FAR_BANK), 0, foot, (EDGE.north + RIVER_ZONE.z0) / 2, wide, -foot, RIVER_ZONE.z0 - EDGE.north, { step: true });
  for (const l of LEVELS) {
    b.as(`floor.${l.name}`);
    b.box(FLOORS[l.name] ?? (l.name.startsWith("shoal") ? BED : l.name.startsWith("out.") ? OUT_STEP : TREAD),(l.x0 + l.x1) / 2, foot, (l.z0 + l.z1) / 2, l.x1 - l.x0, l.top - foot, l.z1 - l.z0, { step: true });
  }

  /* ---------- the sides of the banks over the water, each a thin facing with a sheet of its own; the cushion of moss under the stair ---------- */
  b.as("bank-sides");
  const nearHigh = BANK.top - RIVER.top + FACING.wet;
  b.box(painted("burrow.side.near", S.bankSide("side.near", 829, nearHigh, FACING.wet)), 0, RIVER.top - FACING.wet, RIVER_ZONE.z1 - FACING.thick / 2, wide, nearHigh, FACING.thick, flat);
  const farHigh = -RIVER.top + FACING.wet;
  b.box(painted("burrow.side.far", S.bankSide("side.far", 431, farHigh, FACING.wet)), 0, RIVER.top - FACING.wet, RIVER_ZONE.z0 + FACING.thick / 2, wide, farHigh, FACING.thick, flat);
  b.as("cushion");
  const [cx, cz, cw, cd] = [(CUSHION.x0 + CUSHION.x1) / 2, (CUSHION.z0 + CUSHION.z1) / 2, CUSHION.x1 - CUSHION.x0, CUSHION.z1 - CUSHION.z0];
  b.box(CUSHION_MOSS, cx, BANK.top, cz, cw, CUSHION.high * 0.55, cd, flat);
  // (the heap on it is 2 blocks by 1, as its sheet is: one size of a pixel everywhere)
  b.box(CUSHION_HEAP, cx - 0.2, BANK.top, cz + 0.2, cw - 1, CUSHION.high, cd - 1, flat);

  /* ---------- what lives: the big roots, the root one goes up by, the water and its light, the beam, the lamps ---------- */
  b.as("life");
  // (the lamps of the kit burn brighter by night, `b.light`: the burrow has its own light, the same whatever the hour above but for its beam, so its lamps are made there)
  b.custom((three) => hallLife(three), [rootUpBody(), ...pillarBodies()]);

  /* ---------- the things: what is left of the bridge, the boards in the beam, the lantern and the arch, the ledge with the chest ---------- */
  b.as("things");
  b.custom((three) => thingsLife(three), [...bridgeBodies(), ...boardBodies(), ...farBodies()]);
}
