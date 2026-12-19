import { TORCH } from "../palette";
import { makeRng } from "@/world/rng";
import { buildGardens, buildGreenhouse, buildStarTower } from "./build-annex";
import { bladesOf, buildYard, ivyPlaces, type Blade } from "./build-court";
import { buildDragonShaft, buildDragonTop } from "./build-dragon";
import { buildHallRoof, buildHallWalls, buildKeepLights, buildKitchen, buildLibrary, buildPassages, buildRoomTowers, buildVestibule } from "./build-keep";
import { buildCorners, buildFrontWall, buildGate, buildGateLanterns, buildGateTowers, buildMoat, buildOtherWalls, buildWallLights } from "./build-walls";
import { SEEDS } from "./data";
import { Plan } from "./plan";

/**
 * the castle seen from outside, whole: every part placed in the order of the prototype (so what a part looks at when it is placed, the towers' sills looking at the walls and
 * the bushes at the blocks, is what the prototype saw), each into the part that builds it. the same seed gives the same castle.
 */

export type Castle = { plan: Plan; blades: Blade[]; seed: number };

/** the torches of the night: at the gate's two sides on the bridge and in the court, where the prototype had them */
const TORCHES: readonly (readonly [number, number, number])[] = [[-7, 9, 19], [7, 9, 19], [0, 12, 4]];
const TORCH_REACH = 34;
const TORCH_WEIGHT = 0.85;

export function assemble(seed: number = SEEDS.court): Castle {
  const plan = new Plan();
  const rng = makeRng(seed);
  buildMoat(plan);
  buildFrontWall(plan);
  buildOtherWalls(plan);
  buildCorners(plan, false);
  buildCorners(plan, true);
  buildGateTowers(plan);
  buildHallWalls(plan);
  buildHallRoof(plan);
  buildVestibule(plan);
  buildDragonShaft(plan);
  buildDragonTop(plan);
  buildRoomTowers(plan, "bedroom");
  buildRoomTowers(plan, "music");
  buildPassages(plan);
  buildKitchen(plan);
  buildLibrary(plan);
  buildYard(plan, rng);
  buildGardens(plan);
  buildGreenhouse(plan);
  buildStarTower(plan);
  buildGate(plan, ivyPlaces(rng));
  buildGateLanterns(plan);
  buildWallLights(plan);
  buildKeepLights(plan);
  plan.into("lights");
  for (const t of TORCHES) plan.light(t, TORCH, TORCH_REACH, TORCH_WEIGHT);
  return { plan, blades: bladesOf(plan, makeRng(seed + SEEDS.grass)), seed };
}

let whole: Castle | null = null;

/** the castle of the usual seed, made once for the life of the page */
export function castleOf(): Castle {
  whole ??= assemble();
  return whole;
}
