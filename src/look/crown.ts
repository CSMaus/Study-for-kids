import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { paintedTexture } from "./faces";

/**
 * the crown of a tree in the new look: a round lumpy head of leaves in place of the blocks of leaves, one shape for all the trees of a kind (one call to the screen).
 * a crown stays inside the box of the blocks it stands for (three blocks wide, three high, on the top of the trunk), so the body of the tree and its picture are one,
 * and no leaf lies in a roof that the blocks did not lie in.
 */

/** a tree as the world and the site of the castle know it: the middle of its trunk on the ground and how many blocks of trunk it has */
export type CrownOf = { at: readonly [number, number]; height: number };

/** the lumps of a crown, in blocks from the middle of its box: where, how wide, how high */
const LUMPS: readonly (readonly [number, number, number, number, number])[] = [
  [0, -0.55, 0, 1.38, 0.82],
  [0.5, 0.05, 0.35, 0.95, 0.8],
  [-0.48, 0.1, -0.3, 0.98, 0.82],
  [0.1, 0.72, -0.08, 0.8, 0.74],
];
const AROUND = 10;
const UP = 6;
/** the middle of the box of a crown over the last block of the trunk, and half its height */
const CROWN_MIDDLE = 2;
const CROWN_HALF = 1.5;
/** how dark the foot of a crown is and how light its top (the colour of the leaves is multiplied by it) */
const SHADE = { low: 0.62, high: 1.12 } as const;
/** the lumps of every tree are turned and pushed a little by its place, within the box */
const TURN = 2.399;
const PUSH = 0.04;
const SHARP = 8;
const LEAF: Record<"leaves" | "blossom", string> = { leaves: "leaves", blossom: "blossom" };

function lump(x: number, y: number, z: number, wide: number, high: number, foot: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, AROUND, UP);
  g.scale(wide, high, wide);
  g.translate(x, y, z);
  const at = g.attributes.position;
  const tones = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    const t = Math.min(1, Math.max(0, (at.getY(i) - foot) / (CROWN_HALF * 2)));
    const k = SHADE.low + (SHADE.high - SHADE.low) * t;
    tones.set([k, k, k], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(tones, 3));
  return g;
}

/** the crowns of the trees as one shape; null when there is no tree */
export function crownsGeometry(trees: readonly CrownOf[]): THREE.BufferGeometry | null {
  if (trees.length === 0) return null;
  const parts = trees.flatMap((t, n) => {
    const middle = t.height + CROWN_MIDDLE;
    const turn = n * TURN;
    const [dx, dz] = [Math.cos(turn) * PUSH, Math.sin(turn) * PUSH];
    return LUMPS.map(([x, y, z, wide, high], k) => {
      const [rx, rz] = [x * Math.cos(turn) - z * Math.sin(turn), x * Math.sin(turn) + z * Math.cos(turn)];
      return lump(t.at[0] + rx + (k ? dx : 0), middle + y, t.at[1] + rz + (k ? dz : 0), wide, high, middle - CROWN_HALF);
    });
  });
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

/** the stuff of the crowns of a kind: the painted leaves, lit as the world lights its blocks, darker below by the colours of the shape */
export function crownMaterial(kind: "leaves" | "blossom"): THREE.MeshLambertMaterial {
  const map = paintedTexture(LEAF[kind], SHARP, true);
  return new THREE.MeshLambertMaterial({ map, vertexColors: true });
}
