import { GROUND, type Thing } from "@/world/example/scene";
import type { Vec3 } from "@/world/vocabulary";
import { answerOf, type Example } from "./example";
import { foodLook, groupSpot, groupWidth, plain, spacing, thing } from "./layout";
import type { Step, Things } from "./steps";

/**
 * division by packing: a pile of a things, and crates of b that come one after another while the pile has enough to fill one. the crates filled are the answer; what is left in the
 * pile and fills no crate is the remainder, lit apart. the ways "crates" and "remainder" are this, the one exact and the other not
 */
const IN_CRATE_ROW = 5;
const CRATES_ROW = 4;
const CRATE_PAD = 0.6;
const CRATE_GAP = 1;
const CRATE_HIGH = 0.2;
const PILE_ROW = 10;
/** the middle of the front row of the pile is this far behind the back of the first crates: 1.8 blocks of empty ground in front of a cube, 2 in front of a food (spread.ts) */
const PILE_GAP = 2.3;
/**
 * the rows of the pile and of a crate stand this much further apart than things side by side: a row right behind another had its numbers under the numbers of the row in front,
 * as the camera looks from above and in front (81 : 9 and 12 : 3, 24.12.2026)
 */
const ROW_DEEP = 1.9;

export function crateSteps(ex: Example, things: Things, key: string): Step[] {
  const [a, b] = ex.terms;
  const { value: q, rest: r } = answerOf(ex);
  const look = foodLook(things);
  const dz = spacing(look)[1] * ROW_DEEP;
  /** groupSpot with the rows ROW_DEEP apart */
  const spot = (i: number, x0: number, z0: number, perRow: number): Vec3 => {
    const [x, y] = groupSpot(i, look, x0, z0, perRow);
    return [x, y, z0 + Math.floor(i / perRow) * dz];
  };
  const inner = [groupWidth(b, look, IN_CRATE_ROW), Math.ceil(b / IN_CRATE_ROW) * dz];
  const crateW = inner[0] + CRATE_PAD;
  const crateD = inner[1] + CRATE_PAD;
  const across = Math.min(Math.max(q, 1), CRATES_ROW);
  const x0 = -(across * crateW + (across - 1) * CRATE_GAP) / 2;
  const crateAt = (k: number): [number, number] => [x0 + (k % CRATES_ROW) * (crateW + CRATE_GAP) + crateW / 2, Math.floor(k / CRATES_ROW) * (crateD + CRATE_GAP) + crateD / 2];
  const crate = (k: number): Thing => {
    const [x, z] = crateAt(k);
    return thing(`c${k}`, "plank", "wood", [x, GROUND + CRATE_HIGH / 2, z], { size: [crateW, CRATE_HIGH, crateD], num: k + 1 });
  };
  /** the place of the i-th thing in crate k: on its floor */
  const inCrate = (k: number, i: number): Vec3 => {
    const [x, z] = crateAt(k);
    const [gx, gy, gz] = spot(i, x - inner[0] / 2 + 0.5, z - inner[1] / 2 + dz / 2, IN_CRATE_ROW);
    return [gx, gy + CRATE_HIGH, gz];
  };
  // the pile begins where the row of crates begins, so the first crate stands right in front of it and each next one beside the one before (centred under a row of crates wider
  // than itself, the first crate stood 3 blocks off the pile along the slant, 20 : 5, 24.12.2026); a pile wider than the crates is centred over them
  const pileW = groupWidth(a, look, PILE_ROW);
  const cratesW = across * crateW + (across - 1) * CRATE_GAP;
  const pileX = (cratesW >= pileW ? x0 : -pileW / 2) + 0.5;
  /**
   * the pile in rows ten across, the first row nearest the crates and the next ones further back; the crates are filled from the end of the pile, so the back rows go first and
   * what is left stays in the front row, PILE_GAP from the crates (the pile filled from its back row left the front row's rest of it and the back row's apart, 4.1 blocks, 12 : 3,
   * 24.12.2026)
   */
  const pileAt = (i: number): Vec3 => {
    const [x, y] = groupSpot(i, look, pileX, 0, PILE_ROW);
    return [x, y, -PILE_GAP - Math.floor(i / PILE_ROW) * dz];
  };
  /** the numbers are only on the crate filled last and what is in it */
  const quiet = (list: readonly Thing[], k: number) => list.map((t) => (t.group !== undefined && t.group < k ? plain([t])[0] : t));
  let shown: Thing[] = Array.from({ length: a }, (_, i) => thing(`p${i}`, look, "b", pileAt(i)));
  const steps: Step[] = [{ things: shown, say: { key: `${key}.pile`, params: { a, b } } }];
  const crates: Thing[] = [];
  for (let k = 0; k < q; k++) {
    crates.push(crate(k));
    // the next b from the end of the pile, its back row first, go into the new crate, one after another: so what is left stays in front, near the crates (taken from the front,
    // the pile went back row by row and stood ten blocks behind them at the end, 81 : 9, 23.12.2026)
    const from = a - (k + 1) * b;
    shown = quiet(
      shown.map((t) => {
        const i = Number(t.id.slice(1));
        if (i < from || i >= from + b) return t;
        const j = i - from;
        return { ...t, at: inCrate(k, j), num: j + 1, order: j, group: k };
      }),
      k,
    );
    steps.push({ things: [...crates, ...shown], say: { key: `${key}.crate`, params: { k: k + 1 } } });
  }
  const packed = shown.map((t): Thing => (t.group !== undefined ? { ...plain([t])[0], answer: true } : t));
  if (r > 0) {
    let n = 0;
    const left = packed.map((t): Thing => (t.group === undefined ? { ...t, tone: "rest", rest: true, num: ++n } : t));
    steps.push({ things: [...crates, ...left], say: { key: `${key}.rest`, params: { r } } });
    steps.push({ things: [...crates, ...left], say: { key: `${key}.end`, params: { q, r, a, b } } });
    return steps;
  }
  steps.push({ things: [...crates, ...packed], say: { key: `${key}.end`, params: { q, a, b } } });
  return steps;
}
