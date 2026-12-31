import { WATER_DEPTH, WATER_DROP } from "../place";
import { DRAGON_TOWER, GATE, MOAT_WATER, TERRACE, TY, WH, WX, WZ } from "./data";
import { isLawn } from "./court";
import { doorLeaf, lantern } from "./fittings";
import { GLOWS, RING_OUT, bulb, tower } from "./shapes";
import { Plan, type Round } from "./plan";

/**
 * stages 1 to 6, and the gate: the moat with the terrace and the bridge, the walls with their teeth, the towers of the corners and of the gate. every number is the prototype's
 * (castle-outer.html, "замок"); what is added for the view from near (11-EXTERIOR.md, section 5) is the ledge under the teeth, the belt, the caps of the teeth, and the gate's leaves.
 */

const BELT_ROW = 3;
const BELT_UP = 0.15;
const BELT_HIGH = 0.7;
const LEDGE_UP = 0.28;
const LEDGE_HIGH = 0.25;
export const LEDGE_DEPTH = 0.25;
/** the foot of the belt of a wall above the terrace: a door in the outer face of the wall is as high as this */
export const BELT_FOOT = BELT_ROW + BELT_UP;
const CAP = { size: 1.2, high: 0.12 } as const;
const LEAF_THICK = 0.3;
const LEAF_CENTRE = 12.15;
const STEP_WIDTH = 4.8;
const STEP_HIGH = 0.5;
/** the height of a leaf of the ivy on the front wall */
const IVY_HIGH = 0.8;
/** where the middle of the bars of the gate's raised grille is: the bars are 0.12 thick and stand 0.02 before the face of the front wall */
const GRILLE_AT = WZ + 1.5 + 0.08;
/** the lanterns of the gate: how high above the terrace they hang (the grille begins 3.2 above it), and how far south of the middle of the front wall (the flank of a gate tower begins 1.5 south of it) */
const GATE_LANTERN = { up: 3, out: 1.6 } as const;
/** how high over the foot of a lamp of a garland its string goes */
const WIRE_UP = 0.27;
/** the banner on a tower of the gate: the height of its cloth and of its top bar (the bar ends under the sill of the tower's upper window, which it stood in), and how far before the blocks the round stone of the new look stands */
const BANNER = { foot: 6.3, cloth: 3.2, bar: 0.22, round: 0.24 } as const;

/** stage 1: the water of the moat, the terrace with its lawn and its pavement, the bridge and its posts */
export function buildMoat(plan: Plan): void {
  plan.into("moat").as("water");
  // the water lies in a channel cut a block into the ground, its top a little under the ground (outer/water.ts draws it so; the prototype's stood on the ground)
  for (const w of MOAT_WATER) plan.P("water", (w.x0 + w.x1) / 2, -WATER_DEPTH, (w.z0 + w.z1) / 2, w.x1 - w.x0, WATER_DEPTH - WATER_DROP, w.z1 - w.z0);
  plan.as("terrace");
  for (let x = -TERRACE.x; x <= TERRACE.x; x++) {
    for (let z = -TERRACE.z; z <= TERRACE.z; z++) {
      const edge = Math.abs(x) === TERRACE.x || Math.abs(z) === TERRACE.z;
      plan.P(edge ? "base" : isLawn(x, z) ? "lawn" : "pave", x, 1, z);
      if (edge) plan.P("base", x, 0, z);
    }
  }
  plan.as("bridge");
  for (let z = 18; z <= 23; z++) for (let x = -2; x <= 2; x++) plan.P("plank", x, 0.4, z, 1, 0.6, 1);
  // the bridge is a block above the ground and a block under the terrace: a step of half a block at each end (not in the prototype, which is not walked)
  plan.as("bridge.step");
  plan.P("plank", 0, 0, 24, STEP_WIDTH, STEP_HIGH, 1);
  plan.P("plank", 0, 1, 18, STEP_WIDTH, STEP_HIGH, 1);
  plan.as("bridge");
  for (const z of [18, 20, 22]) for (const x of [-2.6, 2.6]) plan.P("log", x, 0.4, z, 0.3, 1.8, 0.3);
  for (const x of [-2.6, 2.6]) plan.P("log", x, 1.7, 20, 0.16, 0.16, 4.4);
}

/** one wall of the prototype's `seg`: the blocks from x0 to x1 and z0 to z1, belts every four rows, and teeth on the outer blocks; the gate's doorway is left open */
function seg(plan: Plan, name: string, x0: number, x1: number, z0: number, z1: number, gate: boolean): void {
  plan.as(name);
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) {
      const inGate = gate && x >= -2 && x <= 2;
      for (let y = TY; y < TY + WH; y++) {
        if (inGate) {
          const k = y - TY;
          if (k < 5 || (k === 5 && Math.abs(x) < 2)) continue;
        }
        plan.P((y - TY) % 4 === 3 ? "trim" : "wall", x, y, z);
      }
      const outer = (z === z1 && z1 > 0) || (z === z0 && z0 < 0) || (x === x1 && x1 > 0 && z0 !== z1) || (x === x0 && x0 < 0 && z0 !== z1);
      if (outer && ((x + z) & 1) === 0) {
        plan.P("wall", x, TY + WH, z);
        // (the cap of a tooth lies only outside the towers that rise through the walls: a cap reached a tenth of a block into the stone of each tower beside it)
        plan.as(`${name}.cap`).cutBy(TOWERS, "trim", x, TY + WH + 1, z, CAP.size, CAP.high, CAP.size, false);
        plan.as(name);
      }
    }
  }
}

/**
 * the ledge under the teeth and the belt of each outer face of a wall: a long thin box that stands out a quarter of a block. `gap` leaves the gate's doorway free
 * of the belt (the ledge is above it).
 */
function ledges(plan: Plan, name: string, face: "s" | "n" | "w" | "e", from: number, to: number, gap = 0, towers: readonly (readonly [number, number])[] = []): void {
  plan.as(`${name}.ledge`);
  const out = face === "s" ? WZ + 1.5 : face === "n" ? -WZ - 1.5 : face === "w" ? -WX - 1.5 : WX + 1.5;
  const sign = face === "s" || face === "e" ? 1 : -1;
  const at = out + (sign * LEDGE_DEPTH) / 2;
  const put = (y: number, h: number, a: number, b: number) => {
    if (b <= a) return;
    if (face === "s" || face === "n") plan.P("trim", (a + b) / 2, y, at, b - a, h, LEDGE_DEPTH, false);
    else plan.P("trim", at, y, (a + b) / 2, LEDGE_DEPTH, h, b - a, false);
  };
  // a run of the ledge from `from` to `to` with the spans of `holes` left out (they are given from the least to the greatest)
  const run = (y: number, h: number, holes: readonly (readonly [number, number])[]) => {
    const end = holes.reduce((a, hole) => {
      put(y, h, a, hole[0]);
      return Math.max(a, hole[1]);
    }, from);
    put(y, h, end, to);
  };
  // (the ledge and the belt end at the flank of a tower that stands on the wall and do not run through its stone; the face of the end looks into the tower and the flank out of it)
  run(TY + WH - LEDGE_UP, LEDGE_HIGH, towers);
  run(TY + BELT_ROW + BELT_UP, BELT_HIGH, gap > 0 ? [...towers, [-gap, gap] as const].sort((a, b) => a[0] - b[0]) : towers);
}

/** the towers of the gate: how far from the middle each stands, its radius, its height, and the half of its width in whole blocks (the flanks the ledge of the front wall ends at) */
const GATE_TOWER = { x: 5, radius: 2.5, high: 14, half: 2.5 } as const;
/** the towers of the corners: the middle of each (the front ones are the first two), their radius, and the height of the front ones and of the back ones */
const CORNERS: readonly (readonly [number, number])[] = [[-WX - 0.5, WZ + 0.5], [WX + 0.5, WZ + 0.5], [-WX - 0.5, -WZ - 0.5], [WX + 0.5, -WZ - 0.5]];
const CORNER = { radius: 3.5, front: 17, back: 20 } as const;
/** the towers that rise through the walls, as the caps of the walls' teeth meet them: the four of the corners, the two of the gate, the dragon's */
const TOWERS: readonly Round[] = [
  ...CORNERS.map((p, i) => ({ x: p[0], z: p[1], reach: CORNER.radius + RING_OUT, y0: 0, y1: i > 1 ? CORNER.back : CORNER.front })),
  ...[-GATE_TOWER.x, GATE_TOWER.x].map((x) => ({ x, z: WZ + 0.5, reach: GATE_TOWER.radius + RING_OUT, y0: 0, y1: GATE_TOWER.high })),
  { x: DRAGON_TOWER.x, z: DRAGON_TOWER.z, reach: DRAGON_TOWER.radius + RING_OUT, y0: TY, y1: DRAGON_TOWER.floor },
];

/** stage 2: the front wall with the gate's doorway */
export function buildFrontWall(plan: Plan): void {
  plan.into("wall-front");
  seg(plan, "wall.front", -WX, WX, WZ, WZ + 1, true);
  ledges(plan, "wall.front", "s", -15, 15, 2.6, [-1, 1].map((s) => [s * GATE_TOWER.x - GATE_TOWER.half, s * GATE_TOWER.x + GATE_TOWER.half] as const));
}

/** stage 3: the back wall and the two side walls */
export function buildOtherWalls(plan: Plan): void {
  plan.into("walls");
  seg(plan, "wall.back", -WX, WX, -WZ - 1, -WZ, false);
  seg(plan, "wall.west", -WX - 1, -WX, -WZ + 1, WZ - 1, false);
  seg(plan, "wall.east", WX, WX + 1, -WZ + 1, WZ - 1, false);
  ledges(plan, "wall.back", "n", -15, 15);
  ledges(plan, "wall.west", "w", -9, 9);
  ledges(plan, "wall.east", "e", -9, 9);
}

/** stages 4 and 5: the four towers of the corners; the front ones are the first two, the back ones are taller */
export function buildCorners(plan: Plan, back: boolean): void {
  CORNERS.forEach((p, i) => {
    if ((i > 1) !== back) return;
    tower(plan, p[0], p[1], CORNER.radius, 0, i > 1 ? CORNER.back : CORNER.front, 10, { roof: "roofBlue", flag: i % 2 ? "pink" : "red", phase: i * 1.7, body: back ? "towers-back" : "towers-front", lights: "lights", name: `tower.corner.${i}` });
  });
}

/** stage 6: the two towers of the gate */
export function buildGateTowers(plan: Plan): void {
  [-GATE_TOWER.x, GATE_TOWER.x].forEach((x, i) => tower(plan, x, WZ + 0.5, GATE_TOWER.radius, 0, GATE_TOWER.high, 7, { roof: "roofTeal", flag: "red", phase: 0.9 + i * 2.3, body: "gate-towers", lights: "lights", name: `tower.gate.${i}` }));
}

/**
 * stage 18: the gate's two leaves of carved panels and its raised grille, the gold crest, the banners on the towers of the gate, and the ivy and flowers on the front wall.
 * `ivy` lists the places (x, row, with a flower or not) the scatter chose.
 */
export function buildGate(plan: Plan, ivy: readonly (readonly [number, number, boolean])[]): void {
  plan.into("gates").as("gate");
  // the leaves stand open, each turned a quarter against the jamb of the doorway (x = 2.5 out from the middle) and reaching half a block into the court; the doorway is 4.4 wide between them
  for (const s of [-1, 1]) doorLeaf(plan, plan.P.bind(plan), { axis: "x", at: s * (GATE.half + 0.5 - LEAF_THICK / 2), centre: LEAF_CENTRE, floor: TY, w: 2.5, h: GATE.height, thick: LEAF_THICK, dir: -s as 1 | -1, body: true });
  // (the grille hangs before the face of the wall, a hair off it: its outer bars and its top bar stood 0.09 in the stone over the doorway)
  for (let x = -2; x <= 2; x++) plan.P("dark", x, TY + 3.2, GRILLE_AT, 0.12, 2.6, 0.12, false);
  plan.P("dark", 0, TY + 5.1, GRILLE_AT, 5, 0.14, 0.12, false);
  plan.trim({ kind: "shield", at: [0, TY + 6.95, WZ + 1.6], high: 1.7, wide: 1.5, mat: "gold", way: [0, 1] }, () => plan.P("gold", 0, TY + 6.2, WZ + 1.6, 1.4, 1.4, 0.2, false));
  plan.as("banner");
  for (const x of [-5, 5]) {
    plan.trim({ kind: "banner", at: [x, BANNER.foot, 15.05 + BANNER.round], high: BANNER.cloth, wide: 1.5, mat: "red", way: [0, 1] }, () => {
      plan.P("red", x, BANNER.foot, 15.07, 1.5, BANNER.cloth, 0.1, false);
      plan.P("gold", x, 6.2, 15.16, 1.6, 0.24, 0.1, false);
      plan.P("gold", x, BANNER.foot + BANNER.cloth, 15.1, 1.8, BANNER.bar, 0.14, false);
      plan.P("glowPink", x, 7.7, 15.17, 0.6, 0.6, 0.08, false);
    });
  }
  plan.as("ivy");
  for (const [vx, vy, flower] of ivy) {
    // (a leaf that is as high as the belt or the ledge of the wall lies on their face, not in them)
    const foot = vy + 0.1;
    const out = [TY + BELT_FOOT, TY + WH - LEDGE_UP].some((y, i) => foot < y + (i ? LEDGE_HIGH : BELT_HIGH) && foot + IVY_HIGH > y) ? LEDGE_DEPTH : 0;
    plan.P("leaf", vx, foot, WZ + 1.57 + out, 0.9, IVY_HIGH, 0.14, false);
    if (flower) plan.P("pink", vx + 0.2, vy + 0.5, WZ + 1.67 + out, 0.26, 0.26, 0.1, false);
  }
}

/** the lanterns by the gate, on the inner flanks of its two towers, facing the way in */
export function buildGateLanterns(plan: Plan): void {
  plan.into("lights").as("lantern.gate");
  // (the cap of a lantern is a little under the foot of the gate's grille, whose outer bars stood in it, and a little before the end of the gate's open leaf, which stood in it too)
  for (const s of [-1, 1]) lantern(plan, s * 2.5, TY + GATE_LANTERN.up, WZ + GATE_LANTERN.out, -s, 0);
}

/** stage 19: the strip of little lamps along the front wall, and the three strings of lamps between the towers of the gate and the towers of the corners */
export function buildWallLights(plan: Plan): void {
  plan.into("lights").as("garland.wall");
  for (let x = -15; x <= 15; x++) {
    if (Math.abs(x) < 8) continue;
    bulb(plan, GLOWS[(x + 40) % 3], [x, TY + WH - 0.62, WZ + 1.56], [0.24, 0.24, 0.14]);
  }
  plan.as("garland.string");
  const string = (a: readonly number[], b: readonly number[], sag: number, n: number) => {
    const hang = (i: number): readonly [number, number, number] => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n - Math.sin((Math.PI * i) / n) * sag, a[2] + ((b[2] - a[2]) * i) / n];
    for (let i = 0; i <= n; i++) {
      const [x, y, z] = hang(i);
      bulb(plan, GLOWS[i % 3], [x, y, z], [0.26, 0.26, 0.26]);
      // (the string the lamps hang on: it goes over their tops)
      if (i === n) continue;
      const [x1, y1, z1] = hang(i + 1);
      plan.trim({ kind: "wire", at: [x, y + WIRE_UP, z], to: [x1, y1 + WIRE_UP, z1], high: 0, wide: 0, mat: "dark" });
    }
  };
  string([-4, 13.6, 15.4], [4, 13.6, 15.4], 1.5, 12);
  string([-7.6, 13.6, 15.4], [-16, 16.6, 16.4], 2.2, 14);
  string([7.6, 13.6, 15.4], [16, 16.6, 16.4], 2.2, 14);
}
