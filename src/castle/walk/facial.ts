import data from "./hero.json";
import type { HeroBox } from "./heroBody";

/**
 * the beard and the moustache of the hero as boxes (hero.json, `facial`): not drawn one by one for every pair, but built from a few numbers of each shape and the length chosen, so any
 * beard goes with any moustache at any length. a beard is a band on the chin, sideburns up the sides of the head for the shapes that have them, and a part that hangs under the chin as long
 * as the length (its lower half narrower, unless it is cut straight); a sparse beard keeps every second cell of each of them. a moustache is a few parts over the mouth, always a little in
 * front of the beard, so the two never lie in one plane. every box is on the head and in the colour `beard`.
 */

type Value = number | readonly number[];
type BeardShape = { half: number; top: number; depth: number; side: number; drop: readonly number[]; hang: number; taper: number; sparse?: boolean };
type MoustachePart = { half?: Value; x?: readonly Value[]; y: readonly Value[] };
const FACIAL = (data as unknown as {
  facial: {
    joint: string;
    face: number;
    chest: number;
    lengths: string[];
    sideburn: { inner: number; bottom: number; back: number; front: number };
    cell: number;
    split: number;
    beards: Record<string, BeardShape>;
    moustache: { depth: number; ahead: number };
    moustaches: Record<string, MoustachePart[]>;
  };
}).facial;

const COLOUR = "beard";
const HALF = 0.5;

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): HeroBox => ({
  joint: FACIAL.joint,
  at: [(x0 + x1) * HALF, (y0 + y1) * HALF, (z0 + z1) * HALF],
  size: [x1 - x0, y1 - y0, z1 - z0],
  colour: COLOUR,
});

/** a box cut into cells across the side that is seen (the front, or the side of a sideburn), every second cell kept as on a chessboard: the boxes of a sparse beard */
function sparse(b: HeroBox): HeroBox[] {
  const side = b.size[0] < b.size[2];
  const [u, v] = side ? [1, 2] : [0, 1];
  const nu = Math.max(1, Math.round(b.size[u] / FACIAL.cell));
  const nv = Math.max(1, Math.round(b.size[v] / FACIAL.cell));
  const out: HeroBox[] = [];
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      if ((i + j) % 2 !== 0) continue;
      const at = [...b.at];
      const size = [...b.size];
      size[u] = b.size[u] / nu;
      size[v] = b.size[v] / nv;
      at[u] = b.at[u] - b.size[u] * HALF + size[u] * (i + HALF);
      at[v] = b.at[v] - b.size[v] * HALF + size[v] * (j + HALF);
      out.push({ ...b, at, size });
    }
  }
  return out;
}

/** the place of a length in the list of the lengths; a length it does not know is the middle one */
export function lengthAt(length: string | undefined): number {
  const at = FACIAL.lengths.indexOf(length ?? "");
  return at < 0 ? Math.floor(FACIAL.lengths.length * HALF) : at;
}
const valueAt = (value: Value, at: number): number => (typeof value === "number" ? value : value[Math.min(at, value.length - 1)]);

/** the numbers of a beard (undefined: there is none), for the round face of the new look (softBeard.ts) */
export const beardShape = (beard: string | undefined): BeardShape | undefined => (beard ? FACIAL.beards[beard] : undefined);

/** where the front of the beard is (the face when there is none) */
function beardFront(beard: string | undefined): number {
  const shape = beard ? FACIAL.beards[beard] : undefined;
  return FACIAL.face + (shape?.depth ?? 0);
}

function beardBoxes(beard: string | undefined, at: number): HeroBox[] {
  const shape = beard ? FACIAL.beards[beard] : undefined;
  if (!shape) return [];
  const { face, chest, sideburn, split } = FACIAL;
  const front = beardFront(beard);
  const parts = [box(-shape.half, shape.half, 0, shape.top, face, front)];
  if (shape.side > 0) {
    parts.push(box(sideburn.inner, shape.half, sideburn.bottom, shape.side, sideburn.back, sideburn.front));
    parts.push(box(-shape.half, -sideburn.inner, sideburn.bottom, shape.side, sideburn.back, sideburn.front));
  }
  const drop = valueAt(shape.drop, at);
  const wide = shape.half * shape.hang;
  if (drop > split && shape.taper < 1) {
    parts.push(box(-wide, wide, -drop * HALF, 0, chest, front));
    parts.push(box(-wide * shape.taper, wide * shape.taper, -drop, -drop * HALF, chest, front));
  } else if (drop > 0) parts.push(box(-wide, wide, -drop, 0, chest, front));
  return shape.sparse ? parts.flatMap(sparse) : parts;
}

function moustacheBoxes(moustache: string | undefined, beard: string | undefined, at: number): HeroBox[] {
  const parts = moustache ? FACIAL.moustaches[moustache] : undefined;
  if (!parts) return [];
  const { face, moustache: m } = FACIAL;
  // in front of the beard, so the two are never in one plane
  const front = beard && FACIAL.beards[beard] ? beardFront(beard) + m.ahead : face + m.depth;
  return parts.flatMap((part) => {
    const y0 = valueAt(part.y[0], at);
    const y1 = valueAt(part.y[1], at);
    if (part.half !== undefined) {
      const half = valueAt(part.half, at);
      return [box(-half, half, y0, y1, face, front)];
    }
    const [x0, x1] = (part.x ?? [0, 0]).map((v) => valueAt(v, at));
    return [box(x0, x1, y0, y1, face, front), box(-x1, -x0, y0, y1, face, front)];
  });
}

/** the boxes of the beard and the moustache of a shape each (unknown or "none": none) at a length */
export function facialBoxes(beard: string | undefined, moustache: string | undefined, length: string | undefined): HeroBox[] {
  const at = lengthAt(length);
  return [...beardBoxes(beard, at), ...moustacheBoxes(moustache, beard, at)];
}

/** the shapes of beards and moustaches and the lengths the data knows */
export const FACIAL_SHAPES = { beards: Object.keys(FACIAL.beards), moustaches: Object.keys(FACIAL.moustaches), lengths: [...FACIAL.lengths] };
