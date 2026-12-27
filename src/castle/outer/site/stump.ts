import type { Rect } from "@/world/guest";
import { makeRng } from "@/world/rng";
import { STUMP, type Vec2, type Vec3 } from "./data";
import type { STUMP as TONES } from "./palette";
import type { Box } from "./route";

/**
 * the old stump by the river, as boxes (.local/labyrinth/v2/pieces/01-stump.md, section 3), with no three.js: a trunk three blocks by three and two high, broken aslant (its upper
 * half is half a block narrower on the north and on the west, with two splinters on that corner), four roots that step down from its corners, and on its east side a slit from the
 * ground to its top with five rootlets across it. the bark is furrowed strips in three tones, the cut has five rings and a crack, moss lies on the north and the west. the slit, the
 * crack of the cut and the cracks of the bark shine with the amber of the sandbox. round it: three mushrooms by the south root, two molehills, a trodden way from the slit to the bank,
 * a grey board with a worn watering can on the south side, and thicker grass at the slit. everything here stands still.
 *
 * the boxes are written from the middle of the trunk (x to the east, z to the south, y up from the ground) and given in the blocks of the world.
 */

export type StumpTone = Exclude<keyof typeof TONES, "spot">;
/** the lights of the stump, from the brightest: the heart of the slit, its light, its amber, its depth */
export type StumpGlow = "core" | "light" | "amber" | "deep";
/** a box by its middle and its size */
export type StumpPart = { name: string; tone: StumpTone; at: Vec3; size: Vec3 };
/** a box that shines: `strength` is how much of the light's colour it has (the rest is the dark of the bark), so a crack of the bark is half the slit */
export type StumpLight = { name: string; glow: StumpGlow; strength: number; at: Vec3; size: Vec3 };
/** a blade of the thick grass at the slit: its foot, its height, the way it leans (to the slit) and how far, and whether it is of the lighter green */
export type StumpBlade = { at: Vec3; height: number; toward: Vec2; lean: number; light: boolean };
/** a body the walk meets: a box from the ground; a `step` is stood on */
export type StumpBody = { name: string; min: Vec3; max: Vec3; step: boolean };
export type StumpMushroom = { at: Vec2; high: number; wide: number };
/** a whole block of bark of the trunk or of a root: a box the painted sheet of bark lies on */
export type StumpBlock = { name: string; at: Vec3; size: Vec3 };
export type Stump = {
  /** the trunk, the swellings of its foot and the steps of its roots: boxes of painted bark */
  blocks: StumpBlock[];
  /** the inside of the slit, which the view shades from its bright floor to the dark of its top: from its back to its mouth, between its walls, to its height */
  hollow: { x0: number; x1: number; z0: number; z1: number; high: number };
  parts: StumpPart[];
  lights: StumpLight[];
  /** the pale spots of the mushrooms' caps, which shine a little by night */
  spots: StumpPart[];
  /** the stalks and caps of the mushrooms (their names begin `mushroom.<n>.`, as their spots' do), and each mushroom: its foot, its height, the width of its cap */
  caps: StumpPart[];
  mushrooms: StumpMushroom[];
  /** the middles of the molehills */
  hills: Vec2[];
  blades: StumpBlade[];
  /** the trunk on the ground (the glade is kept round it) and what lies round it (roots, mushrooms, molehills, the trodden way) */
  trunk: Box;
  nook: Box[];
  /** the ground no grass of the world grows on */
  bare: Rect[];
  bodies: StumpBody[];
  /** the middle of the mouth of the slit on the ground, and the way it looks */
  slit: { at: Vec2; facing: Vec2 };
};

const HALF = STUMP.side / 2;
const TOP = STUMP.height;
/** the trunk narrows upward: its lower row is this high, and the upper one is half a block narrower on the north and on the west (the break) and a quarter on the south and on the east */
const LOW = 1.25;
const INSET = HALF - 0.5;
const UP = HALF - 0.25;
/** the slit: half its width at the ground, how deep it goes into the trunk, how high it is, and how it narrows upward (from this height, this half width) */
const SLIT = { half: 0.5, deep: 1, high: 2, narrows: [[LOW, 0.35], [1.7, 0.2]] as readonly Vec2[] } as const;
/** the broken wood along the edge of the cut: a tooth each quarter of a block */
const BARK = { pitch: 0.25 } as const;
/** a crack of light cut into the bark: a pixel of the bark's painting wide, flush with it */
const CRACK = { wide: 0.07, out: 0.004, strength: 1 } as const;
/** the rim of light on the bark round the slit: how wide it is, and how far it stands out of the bark */
const RIM = { wide: 0.1, out: 0.006 } as const;
/** a root: the length of a step, the height and the width of each step from the trunk, how far each is set aside, and where its middle line is from the middle of the trunk */
const ROOT = { step: 0.375, high: [1, 0.75, 0.5, 0.25] as readonly number[], wide: [0.75, 0.65, 0.55, 0.45] as readonly number[], aside: [0, 0, 0.06, 0.14] as readonly number[], line: 1.1 } as const;

/** the watering can on the board, from the top, a pixel a sixteenth of a block: H the arc of the handle and S the three pixels of the spout (dark), b what is left of its body (faint) */
const CAN: readonly string[] = [
  "............",
  "..HHH.....S.",
  ".H...H...SS.",
  ".H.bbbbbSS..",
  "..Hbbbbbb...",
  "...bbbbbb...",
  "...bbbbbb...",
  "............",
];
/** a pixel of the board's carving, in blocks: the board is a block wide, so the can is known from four blocks away on the narrow screen */
const CARVED = 0.085;

export function stumpOf(): Stump {
  const [cx, cz] = STUMP.at;
  const rng = makeRng(STUMP.seed);
  const parts: StumpPart[] = [];
  const lights: StumpLight[] = [];
  const spots: StumpPart[] = [];
  const nook: Box[] = [];
  const bodies: StumpBody[] = [];
  const middle = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): { at: Vec3; size: Vec3 } => ({ at: [cx + (x0 + x1) / 2, (y0 + y1) / 2, cz + (z0 + z1) / 2], size: [x1 - x0, y1 - y0, z1 - z0] });
  const put = (name: string, tone: StumpTone, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void => void parts.push({ name, tone, ...middle(x0, x1, y0, y1, z0, z1) });
  const blocks: StumpBlock[] = [];
  const block = (name: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void => void blocks.push({ name, ...middle(x0, x1, y0, y1, z0, z1) });
  const lit = (name: string, glow: StumpGlow, strength: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void => void lights.push({ name, glow, strength, ...middle(x0, x1, y0, y1, z0, z1) });
  const ground = (x0: number, x1: number, z0: number, z1: number): Box => ({ x0: cx + x0, x1: cx + x1, z0: cz + z0, z1: cz + z1 });
  const body = (name: string, step: boolean, x0: number, x1: number, y1: number, z0: number, z1: number): void => void bodies.push({ name, min: [cx + x0, 0, cz + z0], max: [cx + x1, y1, cz + z1], step });

  /* ---------- the trunk: the dark wood the furrows show, with the slit cut out of its east side ---------- */
  /* the trunk and the roots are whole blocks of bark (`blocks`): the view lays one painted sheet of bark over them by where they stand, a block of the world to a tile of the sheet, as the
     trunks of the wood's trees have their logs. the volume is in large shapes only: the lower row, the narrower upper one, the swellings of the foot, the steps of the roots */
  block("trunk.low.west", -HALF, HALF - SLIT.deep, 0, LOW, -HALF, HALF);
  block("trunk.low.north", HALF - SLIT.deep, HALF, 0, LOW, -HALF, -SLIT.half);
  block("trunk.low.south", HALF - SLIT.deep, HALF, 0, LOW, SLIT.half, HALF);
  block("trunk.high.west", -INSET, HALF - SLIT.deep, LOW, TOP, -INSET, UP);
  block("trunk.high.north", HALF - SLIT.deep, UP, LOW, TOP, -INSET, -SLIT.half);
  block("trunk.high.south", HALF - SLIT.deep, UP, LOW, TOP, SLIT.half, UP);
  block("trunk.high.lintel", HALF - SLIT.deep, UP, SLIT.high, TOP, -SLIT.half, SLIT.half);
  // the slit narrows upward: its jambs lean in, so it is a crack and not a doorway
  SLIT.narrows.forEach(([from, half], n) => {
    const to = SLIT.narrows[n + 1]?.[0] ?? SLIT.high;
    block(`slit.jamb.north.${n}`, HALF - SLIT.deep + 0.1, UP, from, to, -SLIT.half, -half);
    block(`slit.jamb.south.${n}`, HALF - SLIT.deep + 0.1, UP, from, to, half, SLIT.half);
  });

  /* ---------- the slit is a depth: its walls are dark and the light comes from below (the view shades them from the bright floor to the dark of the top, and its back is not seen);
     two or three rootlets on its walls shine ---------- */
  const back = HALF - SLIT.deep;
  lit("slit.rootlet.north.0", "light", 0.9, back + 0.3, back + 0.62, 0.52, 0.57, -SLIT.half, -SLIT.half + 0.03);
  lit("slit.rootlet.north.1", "light", 0.9, back + 0.56, back + 0.82, 0.46, 0.51, -SLIT.half, -SLIT.half + 0.03);
  lit("slit.rootlet.south.0", "amber", 0.9, back + 0.22, back + 0.5, 0.98, 1.03, SLIT.half - 0.03, SLIT.half);
  lit("slit.rootlet.south.1", "amber", 0.9, back + 0.46, back + 0.74, 0.9, 0.95, SLIT.half - 0.03, SLIT.half);
  lit("slit.rootlet.north.2", "deep", 0.9, back + 0.4, back + 0.7, 1.42, 1.46, -SLIT.half, -SLIT.half + 0.03);

  /* ---------- the edges of the slit are lit from within: a rim of light on the bark round the opening, and the inner faces of the jambs and of the lintel, which the light touches as it
     leaves; the depth behind them stays dark. this is what is seen from the path by day ---------- */
  const profile: readonly (readonly [number, number, number, number])[] = [[0, LOW, SLIT.half, HALF], ...SLIT.narrows.map(([from, half], n): [number, number, number, number] => [from, SLIT.narrows[n + 1]?.[0] ?? SLIT.high, half, UP])];
  profile.forEach(([from, to, half, face], n) => {
    lit(`slit.rim.north.${n}`, "light", 1, face - 0.02, face + RIM.out, from, to, -half - RIM.wide, -half);
    lit(`slit.rim.south.${n}`, "light", 1, face - 0.02, face + RIM.out, from, to, half, half + RIM.wide);
    // the ledge where the slit narrows: the light lies on its under side too
    const wider = profile[n - 1];
    if (wider) {
      lit(`slit.rim.north.${n}.ledge`, "light", 1, face - 0.02, face + RIM.out, from - RIM.wide, from, -wider[2] - RIM.wide, -half);
      lit(`slit.rim.south.${n}.ledge`, "light", 1, face - 0.02, face + RIM.out, from - RIM.wide, from, half, wider[2] + RIM.wide);
    }
    if (n > 0) {
      lit(`slit.cheek.north.${n}`, "amber", 1, back + 0.1, face, from, to, -half - 0.012, -half + 0.006);
      lit(`slit.cheek.south.${n}`, "amber", 1, back + 0.1, face, from, to, half - 0.006, half + 0.012);
    }
  });
  const narrow = profile[profile.length - 1][2];
  lit("slit.rim.top", "light", 1, UP - 0.02, UP + RIM.out, SLIT.high, SLIT.high + RIM.wide, -narrow - RIM.wide, narrow + RIM.wide);
  lit("slit.cheek.top", "amber", 1, back + 0.1, UP, SLIT.high - 0.006, SLIT.high + 0.012, -narrow, narrow);

  /* ---------- five thin cracks of light cut into the bark: two on the east side (one over the slit), one on each other side; each turns aside once ---------- */
  type Crack = { name: string; axis: "x" | "z"; plane: number; out: 1 | -1; at: number; y0: number; y1: number };
  const cracks: readonly Crack[] = [
    { name: "east.over", axis: "x", plane: UP, out: 1, at: 0.03, y0: SLIT.high + 0.02, y1: TOP - 0.05 },
    { name: "east.south", axis: "x", plane: HALF, out: 1, at: 0.97, y0: 0.35, y1: 1.1 },
    { name: "south", axis: "z", plane: UP, out: 1, at: -0.4, y0: 1.4, y1: 2.3 },
    { name: "north", axis: "z", plane: -HALF, out: -1, at: 0.55, y0: 0.4, y1: 1.15 },
    { name: "west", axis: "x", plane: -INSET, out: -1, at: 0.1, y0: 1.45, y1: 2.3 },
  ];
  for (const s of cracks) {
    const along = (a: number, b: number, y0: number, y1: number): [number, number, number, number, number, number] => {
      const [p0, p1] = s.out === 1 ? [s.plane - 0.02, s.plane + CRACK.out] : [s.plane - CRACK.out, s.plane + 0.02];
      return s.axis === "x" ? [p0, p1, y0, y1, a, b] : [a, b, y0, y1, p0, p1];
    };
    const turn = s.y0 + (s.y1 - s.y0) * 0.55;
    lit(`crack.${s.name}.low`, "light", CRACK.strength, ...along(s.at - CRACK.wide / 2, s.at + CRACK.wide / 2, s.y0, turn + CRACK.wide / 2));
    lit(`crack.${s.name}.high`, "light", CRACK.strength, ...along(s.at + CRACK.wide / 2, s.at + CRACK.wide * 1.5, turn - CRACK.wide / 2, s.y1));
  }

  /* ---------- the break: splinters of several heights on the north-west corner, the tallest a block over the cut; broken wood along the edge of the cut ---------- */
  put("splinter.tall.foot", "wood", -HALF + 0.04, -HALF + 0.48, LOW, 2.7, -HALF + 0.04, -HALF + 0.48);
  put("splinter.tall", "wood", -HALF + 0.1, -HALF + 0.4, 2.7, 3.2, -HALF + 0.1, -HALF + 0.4);
  put("splinter.tall.tip", "wood", -HALF + 0.14, -HALF + 0.32, 3.2, 3.5, -HALF + 0.2, -HALF + 0.38);
  put("splinter.second", "wood", -0.95, -0.6, LOW, 2.9, -HALF + 0.06, -HALF + 0.4);
  put("splinter.second.tip", "ring", -0.88, -0.7, 2.9, 3.08, -HALF + 0.12, -HALF + 0.3);
  put("splinter.third", "wood", -HALF + 0.08, -HALF + 0.4, LOW, 2.2, -0.9, -0.55);
  put("splinter.fourth", "ring", -0.5, -0.22, LOW, 1.85, -HALF + 0.1, -HALF + 0.36);
  put("splinter.stub", "heart", -HALF + 0.1, -HALF + 0.35, LOW, 1.5, -0.3, 0);
  for (let u = -INSET, n = 0; u < UP - 0.01; u += BARK.pitch, n++) {
    const [a, b] = [rng(), rng()];
    if (a > 0.25) put(`tooth.north.${n}`, a > 0.7 ? "wood" : "ring", u + 0.02, u + BARK.pitch - 0.02, TOP, TOP + 0.08 + a * 0.5, -INSET + 0.01, -INSET + 0.2);
    if (b > 0.35 && u < UP - 0.3) put(`tooth.west.${n}`, b > 0.75 ? "wood" : "ring", -INSET + 0.01, -INSET + 0.2, TOP, TOP + 0.06 + b * 0.4, u + 0.22, u + BARK.pitch + 0.18);
  }

  /* ---------- the cut: light wood, five darker rings round its heart, and the crack from the heart to the east edge, over the slit ---------- */
  put("cut", "wood", -INSET + 0.01, UP - 0.01, TOP, TOP + 0.02, -INSET + 0.01, UP - 0.01);
  const HEART: Vec2 = [(UP - INSET) / 2, (UP - INSET) / 2 - 0.125];
  const RINGS = 5;
  for (let k = 0; k < RINGS * 2; k++) {
    const half = 0.95 - 0.092 * k;
    put(`cut.ring.${k}`, k % 2 === 0 ? "ring" : "wood", HEART[0] - half, HEART[0] + half, TOP, TOP + 0.02 + 0.012 * (k + 1), HEART[1] - half, HEART[1] + half);
  }
  put("cut.heart", "heart", HEART[0] - 0.06, HEART[0] + 0.06, TOP, TOP + 0.02 + 0.012 * (RINGS * 2 + 1), HEART[1] - 0.06, HEART[1] + 0.06);
  const over = TOP + 0.02 + 0.012 * (RINGS * 2 + 1) + 0.006;
  lit("cut.crack.west", "light", 0.9, HEART[0] + 0.06, 0.7, TOP, over, HEART[1] - 0.09, HEART[1]);
  lit("cut.crack.east", "light", 0.9, 0.7, UP, TOP, over, HEART[1] - 0.02, HEART[1] + 0.075);

  /* ---------- the moss: on the north and the west from the ground to half the height, on the ledge of the break, a cap on each splinter ---------- */
  // (the moss of the sides is in the painting of the bark; what lies on the ledge of the break and on the splinters are cushions of it)
  const mossLedge: readonly (readonly [number, number, number, number, number])[] = [[-1.5, -0.45, -1.5, -1.05, 0.07], [-0.3, 0.35, -1.45, -1.12, 0.05], [0.7, 1.3, -1.5, -1.08, 0.06], [-1.5, -1.06, -0.9, -0.35, 0.06], [-1.46, -1.1, 0.15, 1.1, 0.07], [-1.38, -1.12, 1.2, 1.5, 0.04]];
  mossLedge.forEach(([x0, x1, z0, z1, high], n) => put(`moss.ledge.${n}`, n % 2 === 0 ? "mossLight" : "moss", x0, x1, LOW, LOW + high, z0, z1));
  put("moss.splinter.tall", "moss", -HALF + 0.01, -HALF + 0.52, 2.7, 2.78, -HALF + 0.01, -HALF + 0.52);
  put("moss.splinter.third", "mossLight", -HALF + 0.05, -HALF + 0.43, 2.2, 2.28, -0.93, -0.52);
  put("moss.splinter.fourth", "moss", -0.53, -0.19, 1.85, 1.92, -HALF + 0.07, -HALF + 0.39);

  /* ---------- the four roots: each steps down from a corner; the two east ones hold the slit between them ---------- */
  const roots: readonly { name: string; axis: "x" | "z"; way: 1 | -1; line: number; aside: 1 | -1 }[] = [
    { name: "north-east", axis: "x", way: 1, line: -ROOT.line, aside: -1 },
    { name: "south-east", axis: "x", way: 1, line: ROOT.line, aside: 1 },
    { name: "north-west", axis: "x", way: -1, line: -ROOT.line, aside: -1 },
    { name: "south-west", axis: "z", way: 1, line: -ROOT.line, aside: -1 },
  ];
  for (const r of roots) {
    ROOT.high.forEach((high, n) => {
      const [a, b] = [HALF + n * ROOT.step, HALF + (n + 1) * ROOT.step].map((v) => v * r.way).sort((p, q) => p - q);
      const line = r.line + r.aside * ROOT.aside[n];
      const [l0, l1] = [line - ROOT.wide[n] / 2, line + ROOT.wide[n] / 2];
      const [x0, x1, z0, z1] = r.axis === "x" ? [a, b, l0, l1] : [l0, l1, a, b];
      block(`root.${r.name}.${n}`, x0, x1, 0, high, z0, z1);
      nook.push(ground(x0, x1, z0, z1));
      // the highest step of a root is a thing (a jump lands on it, and from it the top of the trunk is still out of reach); the lower ones are steps the hero walks up
      body(`root.${r.name}.${n}`, high < 1, x0, x1, high, z0, z1);
    });
  }
  // the foot of the trunk swells between the roots, so the stump does not stand on the grass as a crate does: a lip at each side of the slit, a swelling on each other side
  block("foot.slit.north", HALF, HALF + 0.32, 0, 0.55, -0.76, -SLIT.half);
  block("foot.slit.south", HALF, HALF + 0.32, 0, 0.5, SLIT.half, 0.76);
  block("foot.slit.north.low", HALF + 0.32, HALF + 0.58, 0, 0.24, -0.72, -SLIT.half - 0.02);
  block("foot.slit.south.low", HALF + 0.32, HALF + 0.6, 0, 0.2, SLIT.half + 0.02, 0.72);
  block("foot.south", -0.45, 0.18, 0, 0.5, HALF, HALF + 0.3);
  block("foot.south.low", -0.3, 0.12, 0, 0.22, HALF + 0.3, HALF + 0.55);
  block("foot.north", -0.6, 0.3, 0, 0.45, -HALF - 0.28, -HALF);
  put("foot.north.moss", "mossLight", -0.64, 0.2, 0.45, 0.51, -HALF - 0.3, -HALF - 0.02);
  block("foot.west", -HALF - 0.28, -HALF, 0, 0.5, -0.65, 0.1);
  put("foot.west.moss", "moss", -HALF - 0.3, -HALF - 0.02, 0.5, 0.56, -0.6, 0.02);
  put("moss.root.north-west", "moss", -HALF - 0.36, -HALF - 0.02, 1, 1.06, -ROOT.line - 0.3, -ROOT.line + 0.05);
  put("moss.root.north-west.low", "mossLight", -HALF - 0.74, -HALF - 0.42, 0.75, 0.8, -ROOT.line - 0.1, -ROOT.line + 0.26);

  /* ---------- the five rootlets across the slit: each from one side to the other, sagging; they veil two thirds of it ---------- */
  const VINE = { thick: 0.1, from: -0.62, piece: 0.31 } as const;
  const vines: readonly (readonly number[])[] = [
    [0.3, 0.22, 0.22, 0.34],
    [0.62, 0.52, 0.48, 0.56],
    [0.8, 0.86, 0.95, 1.06],
    [1.42, 1.33, 1.31, 1.4],
    [1.72, 1.64, 1.57, 1.54],
  ];
  vines.forEach((heights, v) => {
    // every other rootlet lies a little deeper, so no two faces of theirs lie in one plane; the two upper ones lie on the upper row of the trunk, which is set back
    const face = (heights[0] >= LOW ? UP : HALF) - (v % 2 === 0 ? 0 : 0.035);
    heights.forEach((y, n) => put(`rootlet.${v}.${n}`, (v + n) % 3 === 0 ? "rootletLight" : "rootlet", face, face + VINE.thick, y, y + VINE.thick, VINE.from + n * VINE.piece, VINE.from + (n + 1) * VINE.piece));
  });
  put("rootlet.hang.0", "rootlet", UP + 0.01, UP + 0.07, 1.66, 1.98, -0.12, -0.06);
  put("rootlet.hang.1", "rootletLight", HALF + 0.015, HALF + 0.065, 0.92, 1.1, 0.2, 0.25);

  /* ---------- the grey board grown into the south side, with what is left of a watering can ---------- */
  /* the board is of light old wood, lighter than the bark by day and by night, and the can is carved into it dark with a thin light edge. its boxes are with the spots of the mushrooms
     (`spots`): the view draws them unshaded, so by night the board is seen in the amber light of the stump while the bark round it is dark */
  const BOARD = { x0: 0.3, y0: 0.62, thick: 0.13 } as const;
  const [bw, bh] = [CAN[0].length * CARVED, CAN.length * CARVED];
  const sign = (name: string, tone: StumpTone, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void => void spots.push({ name, tone, ...middle(x0, x1, y0, y1, z0, z1) });
  sign("board", "plank", BOARD.x0, BOARD.x0 + bw, BOARD.y0, BOARD.y0 + bh, HALF, HALF + BOARD.thick);
  // a darker frame round it, so its edge is seen against the bark
  sign("board.frame", "plankDark", BOARD.x0 - 0.03, BOARD.x0 + bw + 0.03, BOARD.y0 - 0.03, BOARD.y0 + bh + 0.03, HALF, HALF + BOARD.thick - 0.02);
  // the bark has grown over two of its corners
  block("board.grown.0", BOARD.x0 - 0.06, BOARD.x0 + 0.12, BOARD.y0 - 0.05, BOARD.y0 + 0.2, HALF, HALF + BOARD.thick + 0.03);
  block("board.grown.1", BOARD.x0 + bw - 0.1, BOARD.x0 + bw + 0.07, BOARD.y0 + bh - 0.16, BOARD.y0 + bh + 0.06, HALF, HALF + BOARD.thick + 0.035);
  CAN.forEach((row, j) => {
    [...row].forEach((letter, i) => {
      if (letter === ".") return;
      const [x, y] = [BOARD.x0 + i * CARVED, BOARD.y0 + bh - (j + 1) * CARVED];
      const edge = CARVED * 0.3;
      // the light edge of the carving lies under the dark of it, a third of a pixel wider on every side
      sign(`board.edge.${i}.${j}`, "inkEdge", x - edge, x + CARVED + edge, y - edge, y + CARVED + edge, HALF + BOARD.thick, HALF + BOARD.thick + 0.006);
      sign(`board.can.${i}.${j}`, "ink", x, x + CARVED, y, y + CARVED, HALF + BOARD.thick, HALF + BOARD.thick + 0.014);
    });
  });

  /* ---------- three mushrooms by the south root, of three heights: a pale stalk, a red cap in two layers, three pale spots ---------- */
  const caps: StumpPart[] = [];
  const mushrooms: StumpMushroom[] = [];
  const grown: readonly (readonly [number, number, number])[] = [[0.15, 2.2, 1], [0.8, 2.62, 0.75], [-0.35, 2.8, 0.5]];
  grown.forEach(([x, z, high], m) => {
    const wide = 0.5 + 0.2 * high;
    const [brim, crown] = [high - 0.26, high - 0.1];
    const cap = (name: string, tone: StumpTone, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void => void caps.push({ name, tone, ...middle(x0, x1, y0, y1, z0, z1) });
    cap(`mushroom.${m}.stalk`, "stalk", x - 0.08, x + 0.08, 0, brim, z - 0.08, z + 0.08);
    cap(`mushroom.${m}.gills`, "stalk", x - wide / 2 + 0.06, x + wide / 2 - 0.06, brim - 0.03, brim, z - wide / 2 + 0.06, z + wide / 2 - 0.06);
    cap(`mushroom.${m}.brim`, "capDark", x - wide / 2, x + wide / 2, brim, crown, z - wide / 2, z + wide / 2);
    cap(`mushroom.${m}.crown`, "cap", x - wide * 0.32, x + wide * 0.32, crown, high, z - wide * 0.32, z + wide * 0.32);
    mushrooms.push({ at: [cx + x, cz + z], high, wide });
    const dot = 0.1;
    spots.push({ name: `mushroom.${m}.spot.top`, tone: "stalk", ...middle(x - 0.02, x - 0.02 + dot, high, high + 0.015, z - 0.07, z - 0.07 + dot) });
    spots.push({ name: `mushroom.${m}.spot.east`, tone: "stalk", ...middle(x + wide / 2, x + wide / 2 + 0.015, brim + 0.03, brim + 0.03 + dot, z - 0.14, z - 0.14 + dot) });
    spots.push({ name: `mushroom.${m}.spot.brim`, tone: "stalk", ...middle(x + wide * 0.34, x + wide * 0.34 + dot, crown, crown + 0.015, z + 0.1, z + 0.1 + dot) });
    nook.push(ground(x - wide / 2, x + wide / 2, z - wide / 2, z + wide / 2));
  });

  /* ---------- two molehills north of the stump: little heaps of dark earth ---------- */
  const hills: readonly Vec2[] = [[2.35, -1.9], [-0.25, -2.0]];
  hills.forEach(([x, z], h) => {
    put(`molehill.${h}.0`, "earth", x - 0.375, x + 0.375, 0, 0.1, z - 0.375, z + 0.375);
    put(`molehill.${h}.1`, "earthLight", x - 0.27, x + 0.25, 0.1, 0.19, z - 0.25, z + 0.27);
    put(`molehill.${h}.2`, "earth", x - 0.14, x + 0.12, 0.19, 0.25, z - 0.12, z + 0.14);
    put(`molehill.${h}.crumb`, "earthLight", x + 0.42, x + 0.52, 0, 0.06, z + 0.1, z + 0.2);
    nook.push(ground(x - 0.375, x + 0.375, z - 0.375, z + 0.375));
  });

  /* ---------- the trodden way, a block wide, from the slit east and then north to the bank: bare dark earth in patches, thickest in its middle ---------- */
  const way: readonly (readonly [number, number, number, number])[] = [
    [HALF, 4, -0.5, 0.5],
    [3, 4, -3, -0.5],
  ];
  const TRODDEN = 0.25;
  way.forEach(([x0, x1, z0, z1], w) => {
    nook.push(ground(x0, x1, z0, z1));
    for (let x = x0; x < x1 - 0.01; x += TRODDEN) {
      for (let z = z0; z < z1 - 0.01; z += TRODDEN) {
        const [chance, tone] = [rng(), rng()];
        // the edge of the way is thinner than its middle, and the ground before the slit is trodden bare
        const across = w === 0 ? Math.abs(z + TRODDEN / 2) : Math.abs(x + TRODDEN / 2 - (x0 + x1) / 2);
        const share = w === 0 && x < HALF + 1 ? 0.95 : across < 0.3 ? 0.85 : 0.5;
        if (chance < share) put(`way.${w}.${x}.${z}`, tone < 0.55 ? "earth" : "earthLight", x + 0.01, x + TRODDEN - 0.01, 0, 0.018 + tone * 0.012, z + 0.01, z + TRODDEN - 0.01);
      }
    }
  });

  /* ---------- the thick grass at the slit: on the block round its mouth, each blade leaning to the slit ---------- */
  const blades: StumpBlade[] = [];
  const mouth: Vec2 = [HALF, 0];
  const onRoot = (x: number, z: number): boolean => x < HALF + ROOT.step * ROOT.high.length + 0.05 && Math.abs(z) > ROOT.line - 0.5 && Math.abs(z) < ROOT.line + 0.5;
  for (let n = 0; n < 900 && blades.length < 110; n++) {
    const [x, z] = [HALF + 0.05 + rng() * 2.1, (rng() * 2 - 1) * 2.1];
    const [height, lean, light, thin] = [0.28 + rng() * 0.4, 0.18 + rng() * 0.3, rng() < 0.4, rng()];
    if (onRoot(x, z)) continue;
    // on the trodden way only a blade here and there
    if (Math.abs(z) < 0.5 && thin > 0.12) continue;
    const [dx, dz] = [mouth[0] - x, mouth[1] - z];
    const far = Math.hypot(dx, dz) || 1;
    blades.push({ at: [cx + x, 0, cz + z], height, toward: [dx / far, dz / far], lean, light });
  }

  const trunk = ground(-HALF, HALF, -HALF, HALF);
  // the whole trunk is one body two blocks high: the hero does not go into the slit, and its top is over a jump
  body("trunk", false, -HALF, HALF, TOP, -HALF, HALF);
  // the splinters of the break stand over the cut on the north-west corner: a body to their tips, so the camera is held outside them as it is outside the trunk
  body("splinters", false, -HALF, -0.5, 3.5, -HALF, -0.5);
  const hollow = { x0: cx + HALF - SLIT.deep, x1: cx + HALF, z0: cz - SLIT.half, z1: cz + SLIT.half, high: SLIT.high };
  return { blocks, hollow, parts, lights, spots, caps, mushrooms, hills: hills.map(([x, z]): Vec2 => [cx + x, cz + z]), blades, trunk, nook, bare: [trunk, ...nook], bodies, slit: { at: [cx + HALF, cz], facing: [1, 0] } };
}
