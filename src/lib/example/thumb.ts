import { FOOD_SCALE, modelParts } from "@/world/example/models";
import { colourOfTone } from "@/world/example/stuff";
import { sizeOf, type Look, type Thing } from "@/world/example/scene";

/**
 * a small flat picture of a scene, for the cards of the ways and the buttons of the things (the owner, 23.12.2026: a name like "scales" says nothing to a child who has not seen
 * them). the same things the scene is made of, seen from the front as squares of their colours, or from above when the scene lies flat (a floor, a number line). pure data: the page
 * draws each square, and a test can count them
 */

/** one square of the picture: its corner and size in blocks (y going down), and its colour */
export type Square = { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly colour: number; readonly faint?: true; /** a part of an animal or of a food: round in the new look */ readonly soft?: true };
export type Thumb = { readonly width: number; readonly height: number; readonly squares: readonly Square[] };

/** a cube is drawn a little smaller than its place, so the cubes of a wall are told apart */
const GAP = 0.12;
/** a scene no higher than this lies flat, and is seen from above */
const FLAT = 1.3;
/** the room round the picture, in blocks */
const PAD = 0.4;

const isModel = (look: Look) => look === "bunny" || look === "cat" || look === "carrot" || look === "apple" || look === "fish";

/** the half size of a thing across and up, as it is turned toward the viewer */
function halfOf(thing: Thing): [number, number, number] {
  const [w, h, d] = sizeOf(thing);
  const spin = thing.spin ?? 0;
  const c = Math.abs(Math.cos(spin));
  const s = Math.abs(Math.sin(spin));
  return [(w * c + h * s) / 2, (w * s + h * c) / 2, d / 2];
}

/** the picture of the things of a scene */
export function thumbOf(things: readonly Thing[], way: string | null = null): Thumb {
  if (things.length === 0) return { width: 1, height: 1, squares: [] };
  let lo = [Infinity, Infinity, Infinity];
  let hi = [-Infinity, -Infinity, -Infinity];
  for (const t of things) {
    const half = halfOf(t);
    lo = lo.map((v, i) => Math.min(v, t.at[i] - half[i]));
    hi = hi.map((v, i) => Math.max(v, t.at[i] + half[i]));
  }
  // the animal that hops a number line stands higher than the line, and the line still lies flat (the card of "Числовая дорожка" was an empty square: a thin strip seen from the front)
  const ground = things.filter((t) => !isModel(t.look));
  const gy = ground.length ? [Math.min(...ground.map((t) => t.at[1] - halfOf(t)[1])), Math.max(...ground.map((t) => t.at[1] + halfOf(t)[1]))] : [lo[1], hi[1]];
  // (an animal or an apple by itself lies on nothing: it is always seen from the front, else its button showed a plain bar)
  const flat = ground.length > 0 && gy[1] - gy[0] <= FLAT && hi[2] - lo[2] > gy[1] - gy[0];
  // across is x; down is the height turned over (the front), or z (from above)
  const down = flat ? 2 : 1;
  const top = flat ? lo[2] : -hi[1];
  const squares: { s: Square; depth: number }[] = [];
  for (const t of things) {
    const half = halfOf(t);
    // the colours of the picture of a way are those of the stuff its blocks are made of in the scene (world/example/stuff.ts)
    const colour = colourOfTone(way, t.tone);
    const faint = t.look === "ghost" || t.tone === "ghost" ? ({ faint: true } as const) : {};
    const parts = isModel(t.look) ? modelParts(t.look, t.tone) : null;
    if (parts && !flat) {
      // a model: its boxes from the front, its feet on the ground of its place
      const scale = t.look === "bunny" || t.look === "cat" ? 1 : FOOD_SCALE;
      const foot = t.at[1] - sizeOf(t)[1] / 2;
      for (const [w, h, d, x, y, z, c] of parts) {
        squares.push({ s: { x: t.at[0] + (x - w / 2) * scale - lo[0] + PAD, y: -(foot + (y + h / 2) * scale) - top + PAD, w: w * scale, h: h * scale, colour: c, soft: true }, depth: t.at[2] + (z + d / 2) * scale });
      }
      continue;
    }
    const colourOf = parts ? (parts.reduce((big, p) => (p[0] * p[1] > big[0] * big[1] ? p : big), parts[0])[6] ?? colour) : colour;
    const cube = t.look === "cube" || t.look === "ghost" || t.look === "ten" || t.look === "hundred";
    const gap = cube ? GAP : 0;
    const x = t.at[0] - half[0] - lo[0] + PAD + gap / 2;
    const y = (flat ? t.at[2] - half[2] : -(t.at[1] + half[1])) - top + PAD + gap / 2;
    const w = half[0] * 2 - gap;
    const h = half[down] * 2 - gap;
    squares.push({ s: { x, y, w: Math.max(w, 0.1), h: Math.max(h, 0.1), colour: colourOf, ...faint }, depth: flat ? t.at[1] : t.at[2] });
  }
  // what is nearer the viewer is drawn over what is farther
  squares.sort((p, q) => p.depth - q.depth);
  const width = hi[0] - lo[0] + PAD * 2;
  const height = (flat ? hi[2] - lo[2] : hi[1] - lo[1]) + PAD * 2;
  const all = squares.map((q) => q.s);
  if (width <= height * WIDEST) return { width, height, squares: all };
  // a long line in a small square is a thread: the picture shows a window of it, about the animal on it, else its middle
  const models = things.filter((t) => isModel(t.look));
  const centre = models.length ? models.reduce((s, t) => s + t.at[0], 0) / models.length - lo[0] + PAD : width / 2;
  const w = height * WIDEST;
  const left = Math.min(Math.max(centre - w / 2, 0), width - w);
  const cut = all
    .filter((s) => s.x + s.w > left && s.x < left + w)
    .map((s) => {
      const x = Math.max(s.x, left);
      return { ...s, x: x - left, w: Math.min(s.x + s.w, left + w) - x };
    });
  return { width: w, height, squares: cut };
}

/** a picture no wider than this many times its height, so it reads in a square card */
const WIDEST = 2.5;
