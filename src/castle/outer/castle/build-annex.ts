import { GREENHOUSE_LIGHT } from "../palette";
import { GX, GZ, TY, WH, WX } from "./data";
import { BELT_FOOT, LEDGE_DEPTH } from "./build-walls";
import { near } from "./court";
import { doorLeaf, windowFrame } from "./fittings";
import { BLOOM_SIZE, BUSH_SIZE, TREE_BLOCKS, bloom, bush, disc, GLOWS, ring, tree, treeSize } from "./shapes";
import { mirrored, type MatId, type Plan, type Put } from "./plan";

/**
 * the three annexes (11-EXTERIOR.md, "Три пристройки"): the two little gardens with fountains in the court, the greenhouse outside the west wall and the star tower on its islet
 * outside the east wall. the greenhouse and the tower were written in the prototype for the other side (`MIR = -1`, `OZ = -6`): here that is done to their numbers, with `mirrored`,
 * and the builder knows nothing of it. west is where the greenhouse stands and east is where the tower stands, as inside.
 */

const FULL_TURN = Math.PI * 2;

/** the annex "gardens": two round gardens, each with a fountain, a hedge with gaps, a ring of blooms and four little lamps */
export function buildGardens(plan: Plan): void {
  plan.into("gardens");
  const put: Put = (m, x, y, z, sx, sy, sz, body) => plan.P(m, x, y, z, sx, sy, sz, body);
  for (const cx of [-GX, GX]) {
    const cz = GZ;
    plan.as(cx < 0 ? "garden.west" : "garden.east");
    ring(put, "trim", cx, cz, 2.4, TY, TY + 1);
    plan.P("water", cx, TY, cz, 2.96, 0.7, 2.96);
    plan.P("trim", cx, TY + 0.02, cz, 0.6, 2.18, 0.6);
    plan.P("trim", cx, TY + 2.2, cz, 1.6, 0.2, 1.6);
    plan.P("water", cx, TY + 2.4, cz, 1.2, 0.16, 1.2);
    plan.P("glowBlue", cx, TY + 2.5, cz, 0.3, 0.5, 0.3, false);
    for (let a = 0; a < 16; a++) {
      if (a % 4 === 0) continue;
      const an = (a / 16) * FULL_TURN;
      const hx = cx + Math.cos(an) * 4.3;
      const hz = cz + Math.sin(an) * 4.3;
      if (!near(plan, Math.round(hx), Math.round(hz))) plan.P("hedge", hx, TY, hz, 1.1, 0.9, 1.1);
    }
    const heads: readonly MatId[] = ["pink", "white", "glowPink"];
    for (let a = 0; a < 12; a++) {
      const an = (a / 12) * FULL_TURN + 0.26;
      const [x, z] = [cx + Math.cos(an) * 3.4, cz + Math.sin(an) * 3.4];
      plan.green("bloom", [x, TY, z], BLOOM_SIZE, a % 3 !== 1, () => bloom(put, x, TY, z, heads[a % 3]));
    }
    for (const d of [[-3.8, -3.8], [3.8, -3.8], [-3.8, 3.8], [3.8, 3.8]]) {
      plan.P("trim", cx + d[0], TY, cz + d[1], 0.4, 1.7, 0.4);
      plan.P("glow", cx + d[0], TY + 1.7, cz + d[1], 0.44, 0.44, 0.44, false);
    }
  }
}

/** the annex "greenhouse": a glass house with a bevelled far end, a stone wall with a door on the castle's side, plants inside, lamps that hang, and its own platform (light from inside by night) */
export function buildGreenhouse(plan: Plan): void {
  plan.into("greenhouse").as("greenhouse");
  const put = mirrored(plan, -1, -6);
  const x0 = 21;
  const x1 = 30;
  const z0 = -5;
  const z1 = 5;
  const inG = (x: number, z: number, zl: number) => x >= x0 && x <= x1 && Math.abs(z) <= zl && x1 - x + (zl - Math.abs(z)) >= 2;
  const bd = (x: number, z: number, zl: number) => inG(x, z, zl) && !(inG(x + 1, z, zl) && inG(x - 1, z, zl) && inG(x, z + 1, zl) && inG(x, z - 1, zl));
  plan.as("greenhouse.platform");
  for (let x = 25; x <= 32; x++) {
    for (let z = -7; z <= 7; z++) {
      const e = x === 32 || Math.abs(z) === 7;
      put(e ? "base" : "pave", x, 1, z);
      if (e) put("base", x, 0, z);
    }
  }
  plan.as("greenhouse");
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) {
      if (!bd(x, z, 5)) continue;
      const st = x === x0;
      put("trim", x, TY, z);
      for (let y = TY + 1; y < TY + 5; y++) put(st ? (z === 0 && y < TY + 4 ? "wood" : "wall") : (x + z) % 3 === 0 || (x === x0 && Math.abs(z) === 5) ? "trim" : "pane", x, y, z);
      put("trim", x, TY + 5, z);
    }
  }
  for (let k = 0; k < 6; k++) {
    const zl = 5 - k;
    for (let x = x0; x <= x1; x++) {
      for (let z = -zl; z <= zl; z++) {
        if (!bd(x, z, zl)) continue;
        put(x === x0 ? "wall" : (x - x0) % 3 === 0 && Math.abs(z) === zl ? "trim" : "pane", x, TY + 6 + k, z);
      }
    }
  }
  put("gold", x0, TY + 12, 0, 0.4, 1.4, 0.4, false);
  put("gold", x1 - 2, TY + 12, 0, 0.4, 1.4, 0.4, false);
  plan.as("greenhouse.plant");
  for (let x = x0 + 1; x < x1; x++) {
    for (let z = z0 + 1; z < z1; z++) {
      if (z === 0 || !inG(x, z, 4) || x1 - 1 - x + (4 - Math.abs(z)) < 2) continue;
      if ((x + z) % 2 === 0) {
        put("leaf", x, TY, z, 0.8, 0.7, 0.8);
        put((x * z) % 3 ? "pink" : "white", x, TY + 0.7, z, 0.4, 0.4, 0.4, false);
      }
    }
  }
  // (the numbers of the house are mirrored and shifted by `put`; the place of a tree as a whole is the castle's)
  for (const z of [-2, 2]) plan.green("tree", [3 - x1, TY, z - 6], treeSize(2, TREE_BLOCKS), true, () => tree(put, x1 - 3, z, 2, "leafPink", TY));
  plan.as("greenhouse.door");
  // (the leaf is as high as the foot of the belt of the wall it stands on: it stood 0.2 in the belt)
  doorLeaf(put, { axis: "x", at: WX + 1.62, centre: 0, floor: TY, w: 2, h: BELT_FOOT, thick: 0.2, dir: 1 });
  put("trim", WX + 1.67, TY + 4, 0, 0.3, 0.6, 3, false);
  plan.as("greenhouse.lamp");
  for (let x = x0 + 1; x < x1 - 2; x += 2) {
    put("dark", x + 0.5, TY + 9.5, 0, 0.08, 1.5, 0.08, false);
    put(x % 4 === 2 ? "glowPink" : "glow", x + 0.5, TY + 8.8, 0, 0.6, 0.7, 0.6, false);
  }
  for (let x = x0; x <= x1 - 2; x++) {
    put(GLOWS[(x + 9) % 3], x, TY + 5.4, z1 + 0.58, 0.22, 0.22, 0.14, false);
    put(GLOWS[(x + 10) % 3], x, TY + 5.4, z0 - 0.58, 0.22, 0.22, 0.14, false);
  }
  for (let z = -3; z <= 3; z++) put(GLOWS[(z + 9) % 3], x1 + 0.58, TY + 5.4, z, 0.14, 0.22, 0.22, false);
  for (const q of [[x0 + 2, z0 + 2], [x0 + 2, z1 - 2], [x1 - 4, z0 + 2], [x1 - 4, z1 - 2]]) {
    put("trim", q[0] + 0.5, TY, q[1] + 0.5, 0.3, 1.5, 0.3);
    put("glowPink", q[0] + 0.5, TY + 1.5, q[1] + 0.5, 0.4, 0.4, 0.4, false);
  }
  // the light inside, by night: one point light in the middle of the glass (the prototype's ghLight, at the middle of the west end of the house)
  plan.light([-25.5, 7, -6], GREENHOUSE_LIGHT, 30, 1.1);
}

/** the annex "tower" (the star tower): a tower on an islet outside the east wall, a bridge from the wall's top, a dome with a telescope toward the north and a great window toward the south */
export function buildStarTower(plan: Plan): void {
  plan.into("tower").as("star-tower");
  const put = mirrored(plan, -1, 0);
  const cx = -32;
  const cz = -6;
  disc(put, "base", cx, cz, 5, 0);
  disc(put, "base", cx, cz, 4.4, 1);
  // (the new look draws its wall round, src/look/masonry.ts; the great window takes the place of the highest window of the south)
  const windows = SIDES.flatMap((way) => [4, 11, 18, 25].filter((k) => !(k === 25 && way[1] === 1)).map((k) => ({ way: [way[0], way[1]] as const, y: TY + k })));
  plan.towers.push({ part: "tower", name: "star-tower", x: -cx, z: cz, radius: 2.52, y0: TY, high: 30, windows, roof: null });
  ring(put, "wall", cx, cz, 2.4, TY, TY + 30, (x, y, z) => {
    const k = y - TY;
    if ((x === 0 || z === 0) && k > 3 && (k - 4) % 7 < 2) return "glass";
    if (k % 7 === 3) return "trim";
    return null;
  });
  ring(put, "trim", cx, cz, 3.6, TY + 30, TY + 31);
  disc(put, "pave", cx, cz, 3.4, TY + 30);
  ring(put, "trim", cx, cz, 3.6, TY + 31, TY + 32);
  plan.as("star-tower.dome");
  for (let k = 0; k < 5; k++) {
    const rr = Math.sqrt(Math.max(0, 9.6 - k * k * 0.42));
    const R = 4;
    for (let x = -R; x <= R; x++) {
      for (let z = -R; z <= R; z++) {
        const d = Math.hypot(x, z);
        if (d <= rr + 0.3 && (k > 3 || d > rr - 1.4) && !(z < 0 && Math.abs(x) < 1 && k > 0)) put(k === 0 ? "gold" : "navy", cx + x, TY + 31 + k, cz + z);
      }
    }
  }
  plan.as("star-tower.telescope");
  put("dark", cx, TY + 33.2, cz - 2.6, 0.7, 0.7, 4.2);
  // the cradle the telescope lies in, on the dome's first row (added: in the prototype the tube hangs in the slit)
  put("dark", cx, TY + 32, cz - 2, 0.3, 1.2, 0.3);
  put("gold", cx, TY + 33.1, cz - 4.8, 0.9, 0.9, 0.4, false);
  plan.as("star-tower.window");
  put("trim", cx, TY + 24.6, cz + 2.6, 2.2, 0.3, 0.3, false);
  put("glass", cx, TY + 24.9, cz + 2.62, 1.7, 3.6, 0.16, false);
  put("glass", cx, TY + 28.5, cz + 2.62, 1.1, 0.5, 0.16, false);
  put("gold", cx, TY + 29, cz + 2.64, 0.5, 0.3, 0.14, false);
  windowFrame(put, { axis: "z", face: cz + 2.7, dir: 1, centre: cx, sill: TY + 24.9, w: 1.7, h: 3.6 });
  plan.as("star-tower");
  SIDES.forEach((d, j) => {
    const a = d[1] === 0;
    for (let k = 4; k < 28; k += 7) {
      const wx = cx + d[0] * 2.67;
      const wz = cz + d[1] * 2.67;
      put("trim", wx, TY + k - 0.25, wz, a ? 0.34 : 1.1, 0.25, a ? 1.1 : 0.34, false);
      put("glowBlue", wx, TY + k, wz, a ? 0.24 : 0.8, 0.2, a ? 0.8 : 0.24, false);
      put("gold", cx + d[0] * 2.57, TY + k + 2, cz + d[1] * 2.57, a ? 0.14 : 1.1, 0.18, a ? 1.1 : 0.14, false);
    }
    put("dark", cx + d[0] * 4.3, TY + 30.4, cz + d[1] * 4.3, a ? 1.5 : 0.12, 0.12, a ? 0.12 : 1.5, false);
    put(GLOWS[j % 3], cx + d[0] * 5.45, TY + 30.1, cz + d[1] * 5.45, 0.7, 0.7, 0.7, false);
    put("gold", cx + d[0] * 5.45, TY + 30.35, cz + d[1] * 5.45, a ? 0.1 : 1.2, 0.1, a ? 1.2 : 0.1, false);
  });
  plan.as("star-tower.spiral");
  for (let i = 0; i < 74; i++) {
    const an = i * 0.42;
    const yy = TY + 2.2 + i * 0.37;
    if (yy > TY + 14.4 && yy < TY + 17.5) continue;
    put(GLOWS[i % 3], cx + Math.cos(an) * 3.15, yy, cz + Math.sin(an) * 3.15, 0.22, 0.22, 0.22, false);
  }
  plan.as("star-tower.balcony");
  ring(put, "trim", cx, cz, 3.6, TY + 15, TY + 16);
  for (let x = -4; x <= 4; x++) {
    for (let z = -4; z <= 4; z++) {
      const d = Math.hypot(x, z);
      if (d <= 3.95 && d > 2.75) {
        if (((x + z) & 1) === 0) put("trim", cx + x, TY + 16, cz + z, 0.3, 0.8, 0.3);
        put("gold", cx + x, TY + 16.8, cz + z, 1, 0.12, 1, false);
        if (x === 0 || z === 0) put(GLOWS[(x + z + 9) % 3], cx + x, TY + 16.92, cz + z, 0.4, 0.4, 0.4, false);
      }
    }
  }
  plan.as("star-tower.banner");
  put("navy", cx, TY + 20.6, cz + 2.57, 1.4, 3.6, 0.1, false);
  put("gold", cx, TY + 22.2, cz + 2.65, 0.9, 0.3, 0.06, false);
  put("gold", cx, TY + 21.9, cz + 2.67, 0.3, 0.9, 0.06, false);
  put("navy", cx - 2.57, TY + 20.6, cz, 0.1, 3.6, 1.4, false);
  put("gold", cx - 2.65, TY + 22.2, cz, 0.06, 0.3, 0.9, false);
  put("gold", cx - 2.67, TY + 21.9, cz, 0.06, 0.9, 0.3, false);
  put("glowBlue", cx, TY + 33.3, cz - 5.04, 0.6, 0.6, 0.06, false);
  put("glow", cx, TY + 39.2, cz, 0.4, 0.4, 0.4, false);
  plan.as("star-tower.post");
  for (const q of [[-2.8, -2.8], [2.8, -2.8], [-2.8, 2.8], [2.8, 2.8]]) {
    put("trim", cx + q[0], TY, cz + q[1], 0.4, 1.7, 0.4);
    put("glowBlue", cx + q[0], TY + 1.7, cz + q[1], 0.44, 0.44, 0.44, false);
  }
  plan.as("star-tower.bush");
  for (const [x, z, leaf, flower] of [[cx - 3.8, cz, "hedge", "white"], [cx, cz - 3.8, "leafPink", "white"], [cx, cz + 3.8, "hedge", "pink"]] as const) {
    plan.green("bush", [-x, TY, z], BUSH_SIZE, leaf === "leafPink", () => bush(put, x, TY, z, leaf, flower));
  }
  plan.as("star-tower.bridge");
  for (let x = cx + 3; x <= -WX - 2; x++) {
    // (the last block of the bridge ends at the ledge of the wall and does not lie in it)
    if (x === -WX - 2) put("pave", x - LEDGE_DEPTH / 2, TY + WH - 1, cz, 1 - LEDGE_DEPTH, 1, 2);
    else put("pave", x, TY + WH - 1, cz, 1, 1, 2);
    if ((x - cx) % 3 === 0 && x < -25 && x > cx + 3) for (let y = 0; y < TY + WH - 1; y++) put("base", x, y, cz);
    put("trim", x, TY + WH, cz - 0.9, 1, 0.5, 0.2);
    put("trim", x, TY + WH, cz + 0.9, 1, 0.5, 0.2);
  }
  plan.flag([-cx, TY + 36.2, cz], "pink", 4.1);
}

const SIDES: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
