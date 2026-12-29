import { lookMode } from "@/look/mode";
import { makeRng } from "@/world/rng";
import { EDGE } from "./data";
import { VEINS, type VeinWall } from "./veins";

/**
 * the druses of the veins of crystal as shapes (.local/scene-quality.md: a crystal is its cut form, of one clean colour, and it glows): at each druse a few six-sided prisms
 * with pointed tips grow out of one place of the wall, the first straight out and the others leaning aside, each of its own length. every face of a prism has its own tone (a
 * cut face catches the light or does not), and the stuff they are drawn with gives light by itself (life.ts). a prism stands on the wall (its foot is cut by the wall's plane, a
 * hair before it) and nowhere stands out of it as far as a third of a block: so it has no body. nothing here draws.
 */

export type CrystalSkin = { position: number[]; colour: number[]; index: number[] };
type V = readonly [number, number, number];

/**
 * a druse: how many prisms (least and most), the sides of one, how long the one that stands straight is and the ones that lean (least and most), how thick (least and most, a
 * share of the length), how far a prism leans (least and most, radians), where its tip begins (a share of its length), how far out of the wall it may stand, how far before the
 * wall its foot is, the tones of its faces (from the darkest to the lightest) and of its tip, its seed
 */
const DRUSE = { count: [3, 5], sides: 6, straight: 0.27, long: [0.26, 0.44], thick: [0.2, 0.3], lean: [0.65, 1], tip: 0.62, most: 0.29, off: 0.004, tone: [0.5, 1.05], tipTone: 1.25, stray: 0.25, aside: 0.07, seed: 7700 } as const;
const TURN = Math.PI * 2;
const FRESH = lookMode() === "new";
/** how light a crystal of the new look is at its foot, at its shoulder and at its tip */
const FADE = { foot: 0.6, shoulder: 1.08, tip: 1.3 } as const;

const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V): V => {
  const long = Math.hypot(...a) || 1;
  return [a[0] / long, a[1] / long, a[2] / long];
};
const UP: V = [0, 1, 0];
const EVEN: V = [1, 1, 1];

/** a wall of a vein: the way out of it into the hall, the way along it, and the point of it at a place along it and a height */
const WALLS: Record<VeinWall, { n: V; a: V; at: (along: number, y: number) => V }> = {
  n: { n: [0, 0, 1], a: [1, 0, 0], at: (a, y) => [a, y, EDGE.north] },
  w: { n: [1, 0, 0], a: [0, 0, 1], at: (a, y) => [EDGE.west, y, a] },
  e: { n: [-1, 0, 0], a: [0, 0, 1], at: (a, y) => [EDGE.east, y, a] },
};

export function druseSkin(): CrystalSkin {
  const s: CrystalSkin = { position: [], colour: [], index: [] };
  /** a piece of three corners of one tone (each face has corners of its own: it is cut, not round), turned to look the way of `n` */
  /** (`fade`: in the new look the tone of each corner is this share more, so the light runs up a crystal from its foot to its tip) */
  const piece = (a: V, b: V, c: V, n: V, tone: number, fade: V = EVEN): void => {
    const first = s.position.length / 3;
    const facing = dot(cross(add(b, a, -1), add(c, a, -1)), n) >= 0;
    const corners = [[a, fade[0]], [b, fade[1]], [c, fade[2]]] as const;
    for (const [p, share] of facing ? corners : [corners[0], corners[2], corners[1]]) {
      const t = FRESH ? tone * share : tone;
      s.position.push(...p);
      s.colour.push(t, t, t);
    }
    s.index.push(first, first + 1, first + 2);
  };
  VEINS.forEach((v, vein) => {
    const w = WALLS[v.wall];
    v.druses.forEach(([along, high], n) => {
      const rng = makeRng(DRUSE.seed + vein * 31 + n * 7);
      const root = add(w.at(along, high), w.n, DRUSE.off);
      const count = DRUSE.count[0] + Math.floor(rng() * (DRUSE.count[1] - DRUSE.count[0] + 1));
      for (let k = 0; k < count; k++) {
        // the first stands straight out; the others lean aside, each its own way round (the ways are spread, none two the same)
        const lean = k === 0 ? 0 : DRUSE.lean[0] + rng() * (DRUSE.lean[1] - DRUSE.lean[0]);
        const round = ((k + rng() * DRUSE.stray) / Math.max(1, count - 1)) * TURN;
        const aside = add([w.a[0] * Math.cos(round), 0, w.a[2] * Math.cos(round)], UP, Math.sin(round));
        const axis = unit(add([w.n[0] * Math.cos(lean), 0, w.n[2] * Math.cos(lean)], aside, Math.sin(lean)));
        const wish = k === 0 ? DRUSE.straight : DRUSE.long[0] + rng() * (DRUSE.long[1] - DRUSE.long[0]);
        const share = DRUSE.thick[0] + rng() * (DRUSE.thick[1] - DRUSE.thick[0]);
        // (no longer than what keeps it, with its thickness, under a third of a block out of the wall)
        const long = Math.min(wish, DRUSE.most / (Math.cos(lean) + (share / 2) * Math.sin(lean)));
        const girth = (long * share) / 2;
        const e1 = unit(cross(axis, Math.abs(axis[1]) < 0.9 ? UP : w.a));
        const e2 = cross(axis, e1);
        // (one that leans stands beside the straight one, further aside than the two are thick: no prism is in another)
        const from = k === 0 ? root : add(root, aside, DRUSE.aside + girth * 2);
        const ring = (far: number): V[] =>
          Array.from({ length: DRUSE.sides }, (_, i) => {
            const turn = (i / DRUSE.sides) * TURN;
            return add(add(add(from, axis, far), e1, Math.cos(turn) * girth), e2, Math.sin(turn) * girth);
          });
        // its foot is where each of its edges meets the plane of the wall (a hair before it): the prism is cut by the wall and is not in it
        const foot = ring(0).map((p) => add(p, axis, -dot(add(p, root, -1), w.n) / dot(axis, w.n)));
        const shoulder = ring(long * DRUSE.tip);
        const tip = add(from, axis, long);
        for (let i = 0; i < DRUSE.sides; i++) {
          const j = (i + 1) % DRUSE.sides;
          const turn = ((i + 0.5) / DRUSE.sides) * TURN;
          const out = add([e1[0] * Math.cos(turn), e1[1] * Math.cos(turn), e1[2] * Math.cos(turn)], e2, Math.sin(turn));
          // (a face that looks up is the lightest, one that looks down the darkest; every other is a step of its own)
          const tone = DRUSE.tone[0] + (DRUSE.tone[1] - DRUSE.tone[0]) * (0.5 + 0.5 * out[1]) * (0.8 + 0.2 * ((i * 2) % 3) / 2);
          piece(foot[i], foot[j], shoulder[j], out, tone, [FADE.foot, FADE.foot, FADE.shoulder]);
          piece(foot[i], shoulder[j], shoulder[i], out, tone, [FADE.foot, FADE.shoulder, FADE.shoulder]);
          piece(shoulder[i], shoulder[j], tip, out, tone * DRUSE.tipTone, [1, 1, FADE.tip]);
        }
      }
    });
  });
  return s;
}
