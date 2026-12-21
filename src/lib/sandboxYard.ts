import type { Progress } from "@/lessons/engine";
import { villagePicture } from "@/lessons/topics/plots";
import { GROUND_TOP, type BuildPart, type Picture, type Vec2, type Word } from "@/world/vocabulary";
import { emptySandbox, place, plant, sandboxPicture, type Sandbox, type SandboxMaterial } from "./sandbox";
import { campYard } from "./campYard";

/**
 * the yard of the sandbox in the village, as the walk of the castle sees it: the place where blocks are tried out and flowers are sown (the page /sandbox) stands in the village as a
 * place, so the village one walks through is the village of the rabbits, the cats and the sandbox. it is a bed of sand in a rim of planks with a wall begun on it, and south of it a bed
 * of earth with flowers, and two cats sit by it. the wall and the flowers are a state of the sandbox itself, made by its own rules (a block is put from the supply, a flower from the
 * twelve seeds) and drawn as its page draws them (`sandboxPicture`); the sand, the rim and the earth are parts of the world's own words. nothing here is a page: the village's own page
 * and the pages of the lessons do not show it.
 */

/** the yard: the whole blocks it takes in the north-east corner of the village's platform, off the plots of the themes, off the path and off the round where the dragon alights */
export const SANDBOX_YARD = { x: [13, 16] as Vec2, z: [-17, -13] as Vec2 } as const;
/** the bed of sand: how many blocks across and deep (from the yard's north-west corner), and how high the sand and its rim of planks are; the rim is this thick */
const SAND = { across: 4, deep: 3, high: 0.14, rim: 0.26, thick: 0.16 } as const;
/** the bed of earth for the flowers, south of the sand and as wide: how high it is */
const BED = { high: 0.1 } as const;
/** the wall begun on the sand: a row along its north side and the beginning of a second, and two blocks that lie loose, one of each other material */
const WALL: readonly { cell: readonly [number, number, number]; material: SandboxMaterial }[] = [
  { cell: [0, 1, 0], material: "stone" },
  { cell: [1, 1, 0], material: "stone" },
  { cell: [2, 1, 0], material: "stone" },
  { cell: [3, 1, 0], material: "stone" },
  { cell: [0, 2, 0], material: "stone" },
  { cell: [1, 2, 0], material: "stone" },
  { cell: [3, 1, 2], material: "planks" },
  { cell: [0, 1, 2], material: "earth" },
];
/** how many of the twelve seeds are sown: two rows of four */
const SOWN = { rows: 2, perRow: 4 } as const;
/** where the two cats sit, from the yard's north-west corner: one on the sand, between the wall and the loose blocks, and one beside the flowers, east of them */
const CATS: readonly Vec2[] = [
  [1.5, 1.2],
  [4.1, 3.4],
];

/** the state of the sandbox that the yard shows, made by the sandbox's own rules: every block is put from the supply and every flower from the seeds */
export function yardSandbox(): Sandbox {
  let state = emptySandbox();
  for (const b of WALL) state = place(state, b.cell, b.material);
  for (let row = 0; row < SOWN.rows; row++) for (let n = 0; n < SOWN.perRow; n++) state = plant(state, [n, SAND.deep + row]);
  return state;
}

/** a word of the sandbox's picture moved to the yard: its blocks to their cells there, its flowers with it, standing at once */
function moved(word: Word, dx: number, dz: number): Word {
  if (word.word === "blocks") return { ...word, list: word.list.map((b) => ({ ...b, cell: [b.cell[0] + dx, b.cell[1], b.cell[2] + dz] })) };
  if (word.word === "decor") return { ...word, at: [(word.at?.[0] ?? 0) + dx, (word.at?.[1] ?? 0) + dz], standing: true };
  return word;
}

/** the yard as words of the world: the sand in its rim and the earth of the flower bed, the sandbox's own picture on them, and the two cats, by day and by night */
export function sandboxYard(): Picture {
  const [x0, z0] = [SANDBOX_YARD.x[0], SANDBOX_YARD.z[0]];
  const parts: BuildPart[] = [];
  for (let x = 0; x < SAND.across; x++) for (let z = 0; z < SAND.deep; z++) parts.push({ kind: "box", material: "sand", at: [x0 + x, GROUND_TOP + SAND.high / 2, z0 + z], size: [1, SAND.high, 1] });
  // the rim: a plank along each side of each block of the edge of the sand, outside it
  const rimY = GROUND_TOP + SAND.rim / 2;
  const out = (1 + SAND.thick) / 2;
  for (let x = 0; x < SAND.across; x++) {
    for (const z of [-out, SAND.deep - 1 + out]) parts.push({ kind: "box", material: "planks", at: [x0 + x, rimY, z0 + z], size: [1, SAND.rim, SAND.thick] });
  }
  for (let z = 0; z < SAND.deep; z++) {
    for (const x of [-out, SAND.across - 1 + out]) parts.push({ kind: "box", material: "planks", at: [x0 + x, rimY, z0 + z], size: [SAND.thick, SAND.rim, 1] });
  }
  for (let x = 0; x < SOWN.perRow; x++) for (let z = 0; z < SOWN.rows; z++) parts.push({ kind: "box", material: "earth", at: [x0 + x, GROUND_TOP + BED.high / 2, z0 + SAND.deep + z], size: [1, BED.high, 1] });
  return [
    { word: "build", parts, placed: parts.length, building: 0 },
    ...sandboxPicture(yardSandbox()).map((word) => moved(word, x0, z0)),
    ...CATS.map((cat): Word => ({ word: "finale", cat: [x0 + cat[0], z0 + cat[1]], night: false })),
  ];
}

/** the village as the walk of the castle is given it: the village of the child's progress (`villagePicture`, which the village's own page shows), and the yard of the sandbox in it */
export function walkVillage(progress: Progress, night: boolean): Picture {
  // the training camp north of the river stands in the same picture (src/lib/campYard.ts)
  return [...villagePicture(progress, undefined, night), ...sandboxYard(), ...campYard()];
}
