import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * the beard and the moustache on the round face of the new look: locks of hair, as the beard of the sample (.local/look/folk.ts `beard`), laid along the jaw. how wide a beard is, whether
 * it goes up the sides, how far it hangs, whether it is sparse or cut straight, is told by the numbers of the beard of boxes (castle/walk/hero.json), so any choice of the player has its
 * own. the measures are those of the joint of the head: the neck at 0, the mouth at 0.225.
 */

/** a beard in the measures of the hero of boxes: half its width, its height over the chin, its depth, how high it goes at the sides, how far it hangs, and how narrow its end is (1: straight) */
export type BeardForm = { half: number; top: number; depth: number; side: number; drop: number; taper: number; sparse?: boolean };

/** the round head: its middle, the half of its flat part and the radius of its corners (.local/look/heroParts.ts: 0.84 by 0.76 by 0.78 with corners of 0.3, times 0.92) */
const HEAD = { y: 0.331, x: 0.11, up: 0.074, z: 0.083, r: 0.276 } as const;
const JAW = 0.375;
/** how far out of the middle of the head the face is at a place */
function faceAt(x: number, y: number): number {
  const dx = Math.max(0, Math.abs(x) - HEAD.x);
  const dy = Math.max(0, Math.abs(y - HEAD.y) - HEAD.up);
  return HEAD.z + Math.sqrt(Math.max(0, HEAD.r * HEAD.r - dx * dx - dy * dy));
}

const RINGS = 8;
const SIDES = 8;
/** a lock: it hangs from 0 to -1, flat, round at its root, pointed at its tip (`blunt`: as wide at its tip); `bend` carries the tip forward */
function lockShape(blunt: boolean, bend: number): THREE.BufferGeometry {
  const points = Array.from({ length: RINGS + 1 }, (_, i) => {
    const t = 1 - i / RINGS;
    return new THREE.Vector2(0.5 * Math.pow(Math.sin(Math.PI * t), blunt ? 0.3 : 0.6) * (blunt ? 1 : 1 - 0.45 * t) + 0.0001, -t);
  });
  const g = new THREE.LatheGeometry(points, SIDES);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * 0.45 + bend * p.getY(i) * p.getY(i));
  g.computeVertexNormals();
  return g;
}

type Lock = { x: number; y: number; wide: number; long: number; /** how the lock is turned in the plane of the face, and its tip forward */ lean: number; out?: number; blunt?: boolean; bend?: number; ahead?: number };

function laid(l: Lock): THREE.BufferGeometry {
  const side = Math.max(-1, Math.min(1, l.x / JAW));
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(l.x, l.y, faceAt(l.x, l.y) - 0.01 + (l.ahead ?? 0)),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-(l.out ?? 0.12), side * Math.abs(side) * 1.25, l.lean, "YXZ")),
    new THREE.Vector3(l.wide, l.long, Math.min(l.wide, 0.13)),
  );
  return lockShape(l.blunt ?? false, l.bend ?? 0).applyMatrix4(m);
}

const CHIN_Y = 0.1;
const LIP_Y = 0.178;
const STEP = 0.085;
function beardLocks(shape: BeardForm): Lock[] {
  const half = Math.min(JAW, shape.half * 1.65);
  const blunt = shape.taper >= 1;
  // a beard that is only a line along the jaw has no hair under the lip
  const line = shape.top < 0.05;
  const out: Lock[] = [];
  const row = (y: number, wideTo: number, long: number, shift: number, ahead: number): void => {
    const n = Math.max(1, Math.round((wideTo * 2) / STEP)) + shift;
    for (let i = 0; i <= n; i++) {
      if (shape.sparse && i % 2 === 1) continue;
      const x = -wideTo + (2 * wideTo * i) / n;
      const share = Math.abs(x) / JAW;
      // round the jaw the hair begins higher and is shorter to the sides, unless it is cut straight
      out.push({ x, y: y + share * share * 0.07, wide: shape.sparse ? 0.06 : 0.135, long: long * (blunt ? 1 : 1 - share * (1 - shape.taper)), lean: x * 0.6, blunt, bend: blunt ? 0 : -0.12, ahead });
    }
  };
  row(CHIN_Y, half * 0.9, 0.13 + shape.drop * 1.1, 0, 0);
  if (!line) row(LIP_Y, half, 0.13 + shape.depth * 0.8, 1, 0.012);
  if (shape.side > 0)
    for (const s of [-1, 1])
      for (let y = CHIN_Y + 0.08, k = 0; y < 0.12 + shape.side * 0.95; y += 0.075, k++)
        if (!shape.sparse || k % 2 === 0) out.push({ x: s * (JAW + 0.004), y: y + 0.08, wide: line ? 0.08 : shape.sparse ? 0.06 : 0.14, long: 0.17, lean: 0 });
  return out;
}

const MOUSTACHE_Y = 0.262;
/** `length`: 0 short, 1 medium, 2 long */
function moustacheLocks(moustache: string | undefined, length: number): Lock[] {
  const more = length * 0.035;
  /** a pair of locks from the middle to the sides: `down` is how far below the level its tip goes (radians) */
  const pair = (wide: number, long: number, down: number): Lock[] =>
    [-1, 1].map((s) => ({ x: s * 0.008, y: MOUSTACHE_Y, wide, long, lean: s * (Math.PI / 2 - down), ahead: 0.02, out: 0 }));
  switch (moustache) {
    case "thin":
      return pair(0.05, 0.13 + more, 0.14);
    case "pencil":
      return pair(0.026, 0.12 + more, 0.08);
    case "brush":
      return [-2, -1, 0, 1, 2].map((k) => ({ x: k * 0.036, y: MOUSTACHE_Y + 0.012, wide: 0.07, long: 0.062 + more * 0.5, lean: k * 0.1, blunt: true, ahead: 0.016 }));
    case "handlebar":
      return [...pair(0.075, 0.17, 0.16), ...[-1, 1].map((s) => ({ x: s * 0.14, y: MOUSTACHE_Y - 0.04, wide: 0.055, long: 0.085 + more * 0.4, lean: s * 2.2, ahead: 0.035, out: 0 }))];
    case "droopy":
      return [...pair(0.075, 0.14, 0.3), ...[-1, 1].map((s) => ({ x: s * 0.1, y: MOUSTACHE_Y - 0.012, wide: 0.06, long: 0.13 + more * 1.6, lean: s * 0.12, ahead: 0.02, out: 0.05 }))];
    default:
      return [];
  }
}

/** the beard and the moustache as one shape on the joint of the head; null when there is neither */
export function beardOfLocks(beard: BeardForm | undefined, moustache: string | undefined, length: number): THREE.BufferGeometry | null {
  const locks = [...(beard ? beardLocks(beard) : []), ...moustacheLocks(moustache, length)];
  return locks.length > 0 ? mergeGeometries(locks.map(laid)) : null;
}
