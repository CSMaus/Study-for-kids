import { DRAGON_TOWER, TY } from "./data";
import { RING_OUT, SIDES, disc, ring } from "./shapes";
import type { Plan, Put } from "./plan";

/**
 * the dragon's tower (stages 15 and 16): the widest tower, at the back in the middle, with no roof. its shaft rises to the platform (15); the platform has its rim and
 * teeth, the nest of logs and straw, the breach toward the court, and four braziers (16). the dragon sits in the nest (data.ts, DRAGON_PERCH); stage 20 is its own.
 */

const BRAZIERS: readonly (readonly [number, number])[] = [[-4.55, -1.5], [4.55, -1.5], [-3.4, 3.6], [3.4, 3.6]];

/** stage 15: the shaft, with its slits and its belts, up to the foot of the platform */
export function buildDragonShaft(plan: Plan): void {
  const { x: cx, z: cz } = DRAGON_TOWER;
  const put: Put = (m, x, y, z, sx, sy, sz, body) => plan.P(m, x, y, z, sx, sy, sz, body);
  plan.into("dragon-shaft").as("dragon-tower");
  // (the new look draws the shaft round: src/look/masonry.ts. a window is where nothing of the hall stands before it)
  const half = Math.floor(DRAGON_TOWER.radius + RING_OUT) + 1 / 2;
  const windows = SIDES.flatMap((way) => [4, 10, 16, 22].map((k) => ({ way, y: TY + k }))).filter(({ way, y }) => ![0, 1].some((up) => plan.isSolid(cx + way[0] * (half + 1 / 2), y + up, cz + way[1] * (half + 1 / 2))));
  plan.towers.push({ part: "dragon-shaft", name: "dragon-tower", x: cx, z: cz, radius: Math.hypot(half, 1.5), y0: TY, high: 25, windows, roof: null });
  ring(put, "wall", cx, cz, DRAGON_TOWER.radius, TY, TY + 25, (x, y, z) => {
    const k = y - TY;
    if ((x === 0 || z === 0) && k > 3 && (k - 4) % 6 < 2) return "glass";
    if (k % 6 === 3 && k > 3) return "trim";
    return null;
  });
}

/** stage 16: the three flaring discs that carry the platform, the rim with its teeth and its breach, the nest and its straw, and the braziers */
export function buildDragonTop(plan: Plan): void {
  const { x: cx, z: cz, floor } = DRAGON_TOWER;
  const put: Put = (m, x, y, z, sx, sy, sz, body) => plan.P(m, x, y, z, sx, sy, sz, body);
  plan.into("dragon-top").as("dragon-tower.platform");
  disc(put, "trim", cx, cz, 4, TY + 25);
  disc(put, "wall", cx, cz, 5, TY + 26);
  disc(put, "pave", cx, cz, 6, TY + 27);
  for (let x = -7; x <= 7; x++) {
    for (let z = -7; z <= 7; z++) {
      const d = Math.hypot(x, z);
      if (d <= 6.35 && d > 5.3) {
        if (z > 3 && Math.abs(x) <= 2) continue;
        plan.as("dragon-tower.platform");
        plan.P("wall", cx + x, floor, cz + z);
        if (((x + z) & 1) === 0) plan.as("dragon-tower.crenel").P("wall", cx + x, floor + 1, cz + z);
      } else if (d <= 4.4 && d > 3.3) plan.as("nest").P("log", cx + x, floor, cz + z, 1, 0.7, 1);
      else if (d <= 3.3) plan.as("nest.straw").P("straw", cx + x, floor, cz + z, 1, 0.25, 1);
    }
  }
  plan.as("brazier");
  for (const q of BRAZIERS) {
    plan.P("dark", cx + q[0], floor, cz + q[1], 0.2, 1.1, 0.2);
    plan.P("glow", cx + q[0], floor + 1.1, cz + q[1], 0.6, 0.45, 0.6, false);
  }
}
