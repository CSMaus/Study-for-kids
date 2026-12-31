import { DRAGON_TOWER, TY, WH, WZ } from "./data";
import { doorLeaf, lantern, windowFrame } from "./fittings";
import { GLOWS, LAMP_POST, RING_OUT, bulb, tower } from "./shapes";
import type { MatId, Plan } from "./plan";

/**
 * the middle of the castle: the throne hall (stages 7 and 8), the vestibule (9), the two little towers (10, 11), the passages (12), the kitchen (13) and the library (14).
 * the numbers are the prototype's; windows get a frame and doors a leaf of carved panels for the view from near (11-EXTERIOR.md, section 5).
 */

const HALL: { x0: number; x1: number; z0: number; z1: number; top: number } = { x0: -8, x1: 8, z0: -11, z1: -1, top: TY + 15 };
const WINDOW_SILL = TY + 6;
const WINDOW_HIGH = 6;
/** the sill of the frame of a back window of the hall: the top of the back wall of the castle and the height of the frame's own gold sill, which lies on it */
const BACK_SILL = TY + WH + 0.2;
/** the window of each side of the hall that has a frame */
const SIDE_WINDOW = -9;
/** the glowing rose on the front of the hall: the foot of its middle row, the step from a piece to the next, and the size of a piece. its lowest row begins a hair over the dome's back (TY + 12) */
const ROSE = { foot: TY + 12.82, step: 0.8, size: 0.7 } as const;
/** the round dome of the vestibule: its middle to the south of the hall, its radius and its height */
const DOME = { z: 2.55, radius: 2.7, high: 3.1 } as const;
/** where the ridge of the hall's roof runs */
const RIDGE = -6;

/** stage 7: the hall's walls with their windows, up to the eaves; the glowing rose on the front */
export function buildHallWalls(plan: Plan): void {
  const { x0, x1, z0, z1, top } = HALL;
  plan.into("hall-walls").as("hall");
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) {
      if (!(x === x0 || x === x1 || z === z0 || z === z1)) continue;
      for (let y = TY; y < top; y++) {
        const k = y - TY;
        let m: MatId = "wall";
        if (k < 3) m = "base";
        else if (k === 3 || k === top - TY - 1) m = "trim";
        const front = z === z1;
        const side = x === x0 || x === x1;
        if (front && Math.abs(x) <= 1 && k >= 4 && k < 9) m = "wood";
        else if (front && Math.abs(x) <= 2 && k === 9) m = "trim";
        else if (((front || z === z0) && Math.abs(x) > 2 && Math.abs(x) % 3 === 2 && Math.abs(x) < 8) || (side && (z - z0) % 3 === 2 && z < z1)) {
          if (k >= 6 && k < 12) m = "glass";
          else if (k === 12 || k === 5) m = "trim";
        }
        plan.P(m, x, y, z);
      }
    }
  }
  // the frames of the windows that are seen: the back's two, and the far one of each side (the middle one is inside the passage, and the near one is behind the stone of the little tower
  // that stands at the corner: its frame stood in that stone). the back wall of the castle stands against the back of the hall up to its top, so the frame of a back window begins
  // on the top of that wall, its sill lying on it, and frames what is seen over it
  for (const x of [-5, 5]) windowFrame(plan, plan.P.bind(plan), { axis: "z", face: z0 - 0.5, dir: -1, centre: x, sill: BACK_SILL, w: 1, h: WINDOW_SILL + WINDOW_HIGH - BACK_SILL });
  for (const s of [-1, 1]) windowFrame(plan, plan.P.bind(plan), { axis: "x", face: s * (x1 + 0.5), dir: s as 1 | -1, centre: SIDE_WINDOW, sill: WINDOW_SILL, w: 1, h: WINDOW_HIGH });
  // (in the new look the other windows of the hall that are seen have a frame as well: the middle one of each side, over the roof of the passage, and the two of the front, over the vestibule)
  for (const s of [-1, 1] as const) {
    plan.trim({ kind: "window", at: [s * (x1 + 0.5), WINDOW_SILL, RIDGE], high: WINDOW_HIGH, wide: 1, mat: "trim", way: [s, 0] });
    plan.trim({ kind: "window", at: [s * 5, TY + 9.3, z1 + 0.5], high: WINDOW_SILL + WINDOW_HIGH - TY - 9.3, wide: 1, mat: "trim", way: [0, 1] });
  }
  plan.as("hall.rose");
  const rose: readonly (readonly [number, number, MatId])[] = [[0, 0, "glow"], [1, 0, "glowPink"], [-1, 0, "glowPink"], [0, 1, "glowBlue"], [0, -1, "glowBlue"], [1, 1, "glow"], [-1, 1, "glow"], [1, -1, "glow"], [-1, -1, "glow"]];
  // (the rose is over the dome of the vestibule and under the lamps of the eaves: its two lower rows stood in the back of the dome and were not seen once the vestibule was built)
  for (const o of rose) plan.P(o[2], o[0] * ROSE.step, ROSE.foot + o[1] * ROSE.step, z1 + 0.58, ROSE.size, ROSE.size, 0.14, false);
}

/** stage 8: the gable roof with its eaves, and the gold points along the ridge */
export function buildHallRoof(plan: Plan): void {
  const { x0, x1, z0, z1, top } = HALL;
  plan.into("hall-roof").as("hall.roof");
  // (the slope of the new look goes a hair over the corners of the blocks of the gable wall)
  plan.trim({ kind: "gable", at: [0, top - 0.35, RIDGE], high: 6.9, wide: x1 - x0 + 3.2, mat: "roofBlue", ends: [RIDGE - 6.9, RIDGE + 6.9] }, () => {
    for (let k = 0; k < 7; k++) {
      const [a, b] = [z0 - 1 + k, z1 + 1 - k];
      for (let x = x0 - 1; x <= x1 + 1; x++) {
        plan.P("roofBlue", x, top + k, a);
        if (b !== a) plan.P("roofBlue", x, top + k, b);
      }
    }
  });
  for (let k = 0; k < 7; k++) {
    for (let z = z0 + k; z < z1 + 1 - k; z++) {
      plan.P("wall", x0, top + k, z);
      plan.P("wall", x1, top + k, z);
    }
  }
  // (no point stands where the shaft of the dragon's tower goes up through the ridge: the two middle ones stood whole in its stone)
  for (let x = x0 - 1; x <= x1 + 1; x += 2) {
    if (Math.hypot(x - DRAGON_TOWER.x, RIDGE - DRAGON_TOWER.z) <= DRAGON_TOWER.radius + RING_OUT) continue;
    plan.trim({ kind: "finial", at: [x, top + 6.9, RIDGE], high: 1, wide: 0.42, mat: "gold" }, () => plan.P("gold", x, top + 6.9, RIDGE, 0.3, 0.7, 0.3, false));
  }
}

/** stage 9: the vestibule in front of the hall: walls, the door with its leaf, the starry dome, the porch and the little stars of the dome */
export function buildVestibule(plan: Plan): void {
  const z1 = HALL.z1;
  const a = z1 + 1;
  const b = z1 + 5;
  const vh = 8;
  const y0 = TY;
  plan.into("vestibule").as("vestibule");
  for (let x = -5; x <= 5; x++) {
    for (let z = a; z <= b; z++) {
      if (!(Math.abs(x) === 5 || z === b)) continue;
      for (let k = 0; k < vh; k++) {
        let m: MatId = k < 2 ? "base" : k === vh - 1 ? "trim" : "wall";
        if (z === b && Math.abs(x) <= 1 && k < 5) continue; // the doorway: the leaf stands in it
        else if (z === b && Math.abs(x) <= 2 && k === 5) m = "trim";
        else if (z === b && Math.abs(x) === 3 && k >= 3 && k <= 5) m = "glass";
        else if (Math.abs(x) === 5 && z === a + 2 && k >= 3 && k <= 5) m = "glass";
        plan.P(m, x, y0 + k, z);
      }
    }
  }
  doorLeaf(plan, plan.P.bind(plan), { axis: "z", at: b + 0.1, centre: 0, floor: y0, w: 3, h: 5, thick: 0.3, dir: 1 });
  for (const x of [-3, 3]) windowFrame(plan, plan.P.bind(plan), { axis: "z", face: b + 0.5, dir: 1, centre: x, sill: y0 + 3, w: 1, h: 3 });
  for (const s of [-1, 1]) windowFrame(plan, plan.P.bind(plan), { axis: "x", face: s * 5.5, dir: s as 1 | -1, centre: a + 2, sill: y0 + 3, w: 1, h: 3 });
  for (let x = -6; x <= 6; x++) for (let z = a; z <= b + 1; z++) plan.P("trim", x, y0 + vh, z);
  // (the round dome of the new look stands whole on the roof of the vestibule, clear of the front of the hall)
  plan.trim({ kind: "dome", at: [0, y0 + vh + 1, DOME.z], high: DOME.high, wide: DOME.radius * 2, mat: "navy" }, () => {
    for (let k = 0; k < 4; k++) {
      const rr = Math.sqrt(Math.max(0, 10.2 - k * k * 0.95));
      for (let x = -4; x <= 4; x++) {
        for (let z = -4; z <= 4; z++) {
          const d = Math.hypot(x, z);
          if (d <= rr + 0.3 && (k > 2 || d > rr - 1.3)) plan.P(k === 0 ? "gold" : "navy", x, y0 + vh + 1 + k, a + 2 + z);
        }
      }
    }
    const stars: readonly (readonly [number, number])[] = [[2, 1], [-2, -1], [1, -2], [-1, 2], [3, 0], [0, 3], [-3, 0]];
    for (const q of stars) plan.P("glow", q[0] * 0.82, y0 + vh + 2.3 + (Math.abs(q[0] + q[1]) % 2) * 0.9, a + 2 + q[1] * 0.82, 0.3, 0.3, 0.3, false);
  });
  plan.trim({ kind: "finial", at: [0, y0 + vh + 1 + DOME.high + 0.1, DOME.z], high: 1.5, wide: 0.6, mat: "gold" }, () => {
    plan.P("gold", 0, y0 + vh + 5, a + 2, 0.4, 1, 0.4);
    plan.P("glowPink", 0, y0 + vh + 6, a + 2, 0.5, 0.5, 0.5, false);
  });
  plan.as("vestibule.porch");
  plan.P("trim", 0, y0, b + 1, 7, 0.4, 1);
  plan.P("pave", 0, y0, b + 2, 5, 0.2, 1);
  plan.trim({ kind: "shield", at: [0, y0 + 6.75, b + 0.5], high: 1.3, wide: 1.2, mat: "gold", way: [0, 1] }, () => plan.P("gold", 0, y0 + 6.2, b + 0.56, 1.6, 1, 0.14, false));
  plan.as("lantern.vestibule");
  for (const s of [-1, 1]) lantern(plan, s * 1.9, y0 + 3.6, b + 0.5, 0, 1);
  plan.occupy(-8, -1, 2.9);
  plan.occupy(8, -1, 2.9);
}

/** stage 19's part of the hall and the vestibule: the little lamps along the eaves and the porch, and the two lamp posts before the vestibule */
export function buildKeepLights(plan: Plan): void {
  const { x0, x1, z1, top } = HALL;
  plan.into("lights").as("garland.hall");
  for (let x = x0; x <= x1; x++) bulb(plan, GLOWS[(x + 20) % 3], [x, top - 0.6, z1 + 0.6], [0.24, 0.24, 0.14]);
  const b = z1 + 5;
  for (let x = -5; x <= 5; x++) bulb(plan, GLOWS[(x + 20) % 3], [x, TY + 8 - 0.6, b + 0.6], [0.24, 0.24, 0.14]);
  plan.as("lamp-post");
  for (const p of [[-7, 3, 0], [7, 3, 0]]) {
    plan.green("lamp", [p[0], TY + p[2], p[1]], LAMP_POST, false, () => {
      plan.P("trim", p[0], TY + p[2], p[1], 0.7, 2.4, 0.7);
      plan.P("glow", p[0], TY + p[2] + 2.4, p[1], 0.6, 0.6, 0.6, false);
      plan.P("gold", p[0], TY + p[2] + 3, p[1], 0.8, 0.14, 0.8, false);
    });
  }
}

/** stages 10 and 11: the little tower of the bedroom under its blue roof and the little tower of the music room under its blueberry one (a glowing ball on each point) */
export function buildRoomTowers(plan: Plan, which: "bedroom" | "music"): void {
  const bedroom = which === "bedroom";
  tower(plan, bedroom ? -8 : 8, -1, 1.9, TY, 20, 7, { roof: bedroom ? "navy" : "purple", noflag: true, body: bedroom ? "tower-bedroom" : "tower-music", lights: bedroom ? "tower-bedroom" : "tower-music", name: `tower.${which}` });
}

/** stage 12: the two low roofed passages from the hall to the walls, with their windows; the greenhouse and the star tower are reached by them */
export function buildPassages(plan: Plan): void {
  plan.into("passages");
  for (const sg of [-1, 1]) {
    plan.as(sg < 0 ? "passage.west" : "passage.east");
    for (let x = 9; x <= 17; x++) {
      for (let k = 0; k < 4; k++) {
        const gl = (k === 1 || k === 2) && x % 2 === 0 && x > 9 && x < 17;
        const m: MatId = gl ? "glass" : k === 0 ? "base" : "wall";
        plan.P(m, sg * x, TY + k, -7);
        plan.P(m, sg * x, TY + k, -5);
      }
      // (in the new look each pane of the passage has a frame)
      if (x % 2 === 0 && x > 9 && x < 17) for (const s of [-1, 1] as const) plan.trim({ kind: "window", at: [sg * x, TY + 1, -6 + s * 1.5], high: 2, wide: 1, mat: "trim", way: [0, s] });
    }
    plan.trim({ kind: "gable", at: [sg * 13, TY + 4 - 0.1, -6], high: 1.4, wide: 9, mat: "roofTeal", ends: [-7.95, -4.05] }, () => {
      for (let x = 9; x <= 17; x++) {
        plan.P("roofTeal", sg * x, TY + 4, -6, 1, 0.6, 3.6);
        plan.P("trim", sg * x, TY + 4.6, -6, 1, 0.3, 1);
      }
    });
    plan.occupy(sg * 11, -6, 2);
    plan.occupy(sg * 14, -6, 2);
    plan.occupy(sg * 16, -6, 2);
  }
}

/** the roof of a house at the back wall (the kitchen, the library): where its ridge runs, how far the eaves of the lower course reach from the ridge, and how deep the upper course is */
const BACK_ROOF = { ridge: -10, eaves: 2.1, top: 1.6 } as const;
/** the face of the back wall that looks into the court: the roofs of the houses that stand against it end there */
const BACK_FACE = -WZ + 0.5;

/**
 * one block's width of the roof of a house at the back wall, in two courses. the lower course ends at the face of the wall behind the house and does not lie in its stone
 * (it reached 0.6 of a block into the wall); toward the court its eaves hang as they did
 */
function backRoof(plan: Plan, mat: MatId, x0: number, x1: number, y: number): void {
  const front = BACK_ROOF.ridge + BACK_ROOF.eaves;
  plan.trim({ kind: "gable", at: [(x0 + x1) / 2, y - 0.1, BACK_ROOF.ridge], high: 2.3, wide: x1 - x0 + 1.2, mat, ends: [BACK_FACE, BACK_ROOF.ridge + 2.3] }, () => {
    for (let x = x0; x <= x1; x++) {
      plan.P(mat, x, y, (BACK_FACE + front) / 2, 1, 1, front - BACK_FACE);
      plan.P(mat, x, y + 1, BACK_ROOF.ridge, 1, 1, BACK_ROOF.top);
    }
  });
}

/** where the kitchen's chimney stands along its roof */
const CHIMNEY_X = -14;

/** stage 13: the kitchen at the west of the back wall: light plaster, a roof of terracotta tiles, the chimney with its glow; the smoke is made by the scene */
export function buildKitchen(plan: Plan): void {
  plan.into("kitchen").as("kitchen");
  for (let x = -16; x <= -11; x++) {
    for (let z = -11; z <= -9; z++) {
      const edge = x === -16 || x === -11 || z === -9;
      for (let k = 0; k < 5; k++) {
        if (!edge && k < 4) continue;
        let m: MatId = k === 0 ? "base" : "butter";
        if (z === -9 && x === -13 && k < 3 && k > 0) continue; // the doorway: the leaf stands in it
        else if (z === -9 && (x === -15 || x === -12) && k === 2) m = "glass";
        plan.P(m, x, TY + k, z);
      }
    }
  }
  doorLeaf(plan, plan.P.bind(plan), { axis: "z", at: -8.75, centre: -13, floor: TY + 1, w: 1, h: 2, thick: 0.3, dir: 1 });
  for (const x of [-15, -12]) windowFrame(plan, plan.P.bind(plan), { axis: "z", face: -8.5, dir: 1, centre: x, sill: TY + 2, w: 1, h: 1 });
  backRoof(plan, "terracotta", -17, -10, TY + 5);
  // (the chimney stands clear of the corner tower behind the kitchen: the tower's wall comes to x = -15 there, and the cap of the chimney, 1.3 wide, is a third of a block east of it.
  // at x = -15 the chimney stood half in the stone of the tower)
  plan.as("kitchen.chimney");
  plan.P("wall", CHIMNEY_X, TY + 5, -10.6, 1, 3.4, 1);
  plan.P("dark", CHIMNEY_X, TY + 8.4, -10.6, 1.3, 0.3, 1.3);
  plan.P("glow", CHIMNEY_X, TY + 8.1, -10.6, 0.6, 0.3, 0.6, false);
  plan.puff([CHIMNEY_X, TY + 9.2, -10.6], 0.8);
  plan.as("lantern.kitchen");
  lantern(plan, -14, TY + 2.6, -8.5, 0, 1);
}

/** stage 14: the library at the east of the back wall: taller than the kitchen, under a tiled roof, with its large window and a gold plate */
export function buildLibrary(plan: Plan): void {
  plan.into("library").as("library");
  for (let x = 11; x <= 16; x++) {
    for (let z = -11; z <= -9; z++) {
      const edge = x === 11 || x === 16 || z === -9;
      for (let k = 0; k < 7; k++) {
        if (!edge && k < 6) continue;
        let m: MatId = k === 0 ? "base" : k === 6 ? "trim" : "wall";
        if (z === -9 && (x === 13 || x === 14) && k >= 2 && k <= 4) m = "glass";
        else if (z === -9 && x === 12 && k > 0 && k < 3) continue; // the doorway: the leaf stands in it
        plan.P(m, x, TY + k, z);
      }
    }
  }
  doorLeaf(plan, plan.P.bind(plan), { axis: "z", at: -8.75, centre: 12, floor: TY + 1, w: 1, h: 2, thick: 0.3, dir: 1 });
  windowFrame(plan, plan.P.bind(plan), { axis: "z", face: -8.5, dir: 1, centre: 13.5, sill: TY + 2, w: 2, h: 3 });
  // (the roof stands a hair above the back wall's top, so the top of its lower course and the top of the wall behind it do not lie in one plane)
  backRoof(plan, "roofBlue", 10, 17, TY + 7 + 0.02);
  plan.P("gold", 13.5, TY + 5.2, -8.44, 2.3, 0.2, 0.14, false);
  plan.trim({ kind: "bulb", at: [13.5, TY + 9.4, -10], high: 0.6, wide: 0.6, mat: "glowBlue" }, () => plan.P("glowBlue", 13.5, TY + 9.1, -10, 0.5, 0.5, 0.5, false));
  plan.as("lantern.library");
  lantern(plan, 11, TY + 2.6, -8.5, 0, 1);
}
