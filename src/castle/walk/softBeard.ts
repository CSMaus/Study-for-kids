import type * as THREE from "three";
import { beardOfLocks } from "@/look/beard";
import { beardShape, lengthAt } from "./facial";

/** the beard and the moustache the player chose, on the round face of the new look: the numbers of hero.json (facial.ts) given to the locks of hair (src/look/beard.ts); null when there is none */
export function softBeard(beard: string | undefined, moustache: string | undefined, length: string | undefined): THREE.BufferGeometry | null {
  const at = lengthAt(length);
  const shape = beardShape(beard);
  return beardOfLocks(shape && { ...shape, drop: shape.drop[Math.min(at, shape.drop.length - 1)] }, moustache, at);
}
