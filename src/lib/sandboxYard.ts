import type { Progress } from "@/lessons/engine";
import { villagePicture } from "@/lessons/topics/plots";
import { isShutLeaf } from "@/world/houseShell";
import { GROUND_TOP, type BuildPart, type Picture, type Vec2, type Vec3, type Word } from "@/world/vocabulary";
import { NOTHING_BUILT, type Built } from "./build/plots";
import { shapeOf } from "./build/shapes";
import { campYard } from "./campYard";
import { BUILD_PLOTS, villageDressing } from "./villageMap";

/**
 * the plots of sand of the village (the owner's decisions of 22.12.2026, docs/KIDS-TRAINING.md 2.1): the sandbox is a kind of game, a place to build freely, and the village of the rabbits
 * is it. the six plots where the child builds houses and gardens (src/lib/villageMap.ts, `BUILD_PLOTS`) are beds of sand in a rim of planks, with a bed of earth for a garden along their
 * south side, and a sign by the road of the south where the key of action (or a press in the view from above) opens the page of the sandbox. the plots are empty: the wall, the loose
 * blocks, the flowers and the two cats that the old yard of the sandbox had in the corner of the village, and that stood on the first plot after it, were a picture made by hand and never
 * anything a child built (the app keeps no sandbox of its own, docs/KIDS-SAVE.md), and the owner asked for them to go (22.12.2026).
 */

/** the box of all the plots of sand, in blocks of the world: the ground of the sandbox */
export const SANDBOX_YARD = {
  x: [Math.min(...BUILD_PLOTS.map((p) => p.x[0])), Math.max(...BUILD_PLOTS.map((p) => p.x[1]))] as Vec2,
  z: [Math.min(...BUILD_PLOTS.map((p) => p.z[0])), Math.max(...BUILD_PLOTS.map((p) => p.z[1]))] as Vec2,
} as const;
/**
 * a plot: how many of its last rows (the south) are earth, the rest sand; how high the sand, the earth and the rim of planks are, and how thick the rim is. the earth is as high as the sand
 * (28.12.2026): what the child builds stands on either, on one level
 */
export const PLOT = { earth: 2, high: 0.14, bed: 0.14, rim: 0.26, thick: 0.16 } as const;
/** the sign of the sandbox: where it stands (by the road of the south, beside the first plot), its post, and its board, which faces the road (+x) with a square of sand on it */
export const SANDBOX_SIGN: Vec2 = [-2, 37.5];
/**
 * where the hero stands at the sign of the sandbox (the owner's word of 24.12.2026: the sandbox is a place of the world, and the atlas and the way back from its page both bring the hero to
 * its sign): on the road of the south, in front of the board, near enough for the line of its key. `toSign` looks at the board (the atlas sets the hero down so, the sign and its line in
 * sight at once); `fromSign` looks away from it, over the road (the way back from the page of the sandbox). the walk looks along (sin, cos) of its yaw
 */
export const SANDBOX_STAND = { x: SANDBOX_SIGN[0] + 1.8, z: SANDBOX_SIGN[1], toSign: -Math.PI / 2, fromSign: Math.PI / 2 } as const;
const SIGN_POST = { size: [0.16, 1.2, 0.16] } as const;
const SIGN_BOARD = { size: [0.08, 0.7, 1.1], high: 1.25, sand: [0.04, 0.4, 0.4] } as const;

/** a plot of sand as a building of the world: the sand and the earth, a box for each cell, and the rim of planks round them outside */
function plotWord(plot: (typeof BUILD_PLOTS)[number]): Word {
  const [x0, x1] = plot.x;
  const [z0, z1] = plot.z;
  const parts: BuildPart[] = [];
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) {
      const earth = z1 - z < PLOT.earth;
      const high = earth ? PLOT.bed : PLOT.high;
      parts.push({ kind: "box", material: earth ? "earth" : "sand", at: [x, GROUND_TOP + high / 2, z], size: [1, high, 1] });
    }
  }
  // the rim: a plank along each side of each cell of the edge, outside it
  const rimY = GROUND_TOP + PLOT.rim / 2;
  const out = (1 + PLOT.thick) / 2;
  for (let x = x0; x <= x1; x++) for (const z of [z0 - out, z1 + out]) parts.push({ kind: "box", material: "planks", at: [x, rimY, z], size: [1, PLOT.rim, PLOT.thick] });
  for (let z = z0; z <= z1; z++) for (const x of [x0 - out, x1 + out]) parts.push({ kind: "box", material: "planks", at: [x, rimY, z], size: [PLOT.thick, PLOT.rim, 1] });
  return { word: "build", parts, placed: parts.length, building: 0 };
}

/** the sign of the sandbox: a post of logs and a board of planks with a square of sand on its face */
function signWord(): Word {
  const [x, z] = SANDBOX_SIGN;
  const bx = SIGN_BOARD.size[0];
  const parts: BuildPart[] = [
    { kind: "box", material: "log", at: [x, GROUND_TOP + SIGN_POST.size[1] / 2, z], size: [...SIGN_POST.size] },
    { kind: "box", material: "planks", at: [x + SIGN_POST.size[0] / 2 + bx / 2, GROUND_TOP + SIGN_BOARD.high, z], size: [...SIGN_BOARD.size] },
    { kind: "box", material: "sand", at: [x + SIGN_POST.size[0] / 2 + bx + SIGN_BOARD.sand[0] / 2, GROUND_TOP + SIGN_BOARD.high, z], size: [...SIGN_BOARD.sand] },
  ];
  return { word: "build", parts, placed: parts.length, building: 0 };
}

/** the plots of sand as words of the world, each a word of its own, and the sign of the sandbox */
export function sandboxYard(): Picture {
  return [...BUILD_PLOTS.map(plotWord), signWord()];
}

/** the material of the world each material of building is drawn with and is a body of: the painted sheets of the village's own blocks (src/world/materials.ts) */
export { BUILT_AS } from "./build/shapes";

/** a block the child put is a whole cell */
const BLOCK = 1;
/** where a cell of a plot is in the world: the middle of the block that stands in it, on the sand */
export function cellPlace(plot: (typeof BUILD_PLOTS)[number], cell: { x: number; y: number; z: number }): Vec3 {
  return [plot.x[0] + cell.x, GROUND_TOP + PLOT.high + cell.y + BLOCK / 2, plot.z[0] + cell.z];
}

/**
 * what the child built on the plots (src/lib/build/plots.ts), as words of the world: a building for each plot that has a block on it, each block a box of its material standing on the
 * sand or on the block under it. so it is drawn with the village (in the batches of its materials, by day and by night as the village is), and is a body as all the village is: the hero
 * is stopped by it, jumps onto it and stands on it
 */
export function builtWords(built: Built): Picture {
  return BUILD_PLOTS.flatMap((plot): Word[] => {
    const blocks = built[plot.plot] ?? [];
    if (blocks.length === 0) return [];
    // a block is the boxes of its shape (src/lib/build/shapes.ts): most are one whole cell, a lantern is three small boxes, a bed of flowers is half a cell high
    const parts: BuildPart[] = blocks.flatMap((b) => {
      const [x, y, z] = cellPlace(plot, b);
      return shapeOf(b.material).map((p): BuildPart => ({ kind: "box", material: p.as, at: [x, y - BLOCK / 2 + p.lift * BLOCK, z], size: [p.size[0] * BLOCK, p.size[1] * BLOCK, p.size[2] * BLOCK] }));
    });
    return [{ word: "build", parts, placed: parts.length, building: 0 }];
  });
}

/**
 * the village as the walk of the castle is given it: the village of the child's progress (`villagePicture`, which the village's own page shows) with its roads, houses and wood, the
 * plots of sand, and what the child built on them (`built`; last, so the picture of a child who built nothing is as it was). `leaves`: the doors of the houses stand shut in the picture;
 * the walk leaves them out and draws them itself (src/lib/villageMap.ts, `villageDressing`)
 */
export function walkVillage(progress: Progress, night: boolean, leaves = true, built: Built = NOTHING_BUILT): Picture {
  // the houses the child built have their doors shut as well: the walk draws those leaves too (`villageGates`)
  const village = leaves ? villagePicture(progress, undefined, night) : villagePicture(progress, undefined, night).map(withoutLeaf);
  // the training camp north of the river stands in the same picture (src/lib/campYard.ts)
  return [...village, ...villageDressing(progress, leaves), ...sandboxYard(), ...campYard(), ...builtWords(built)];
}

/** a word with the shut leaf of a door left out (src/world/houseShell.ts, `isShutLeaf`) */
function withoutLeaf(word: Word): Word {
  if (word.word !== "build" || !(word.parts.some(isShutLeaf) || word.extras?.some((extra) => isShutLeaf(extra.part)))) return word;
  // in a house the child built the leaf is a thing that grows with the last block of the walls; in a house of the square it is a part
  const extras = word.extras?.filter((extra) => !isShutLeaf(extra.part));
  const parts = word.parts.filter((part) => !isShutLeaf(part));
  return { ...word, parts, placed: Math.min(word.placed, parts.length), ...(extras ? { extras } : {}) };
}
