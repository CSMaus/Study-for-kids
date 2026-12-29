import * as THREE from "three";

/**
 * the heart of the new look: one round, full heart in place of the two flat ones of boxes. it is as large as they are (0.75 wide), its point at 0, and it looks along z.
 * a ball is pushed up at its sides, so it has the two humps and the point of a heart and no edge anywhere
 */
export function heartShape(): THREE.BufferGeometry {
  const WIDE = 0.375;
  const THICK = 0.19;
  const g = new THREE.SphereGeometry(1, 28, 20);
  const p = g.attributes.position;
  let low = Infinity;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = (p.getY(i) + 0.72 * Math.pow(Math.abs(x), 0.75)) * WIDE * 0.92;
    low = Math.min(low, y);
    p.setXYZ(i, x * WIDE, y, p.getZ(i) * THICK);
  }
  g.translate(0, -low, 0);
  g.computeVertexNormals();
  return g;
}

/** how a heart is turned as it rises: half aside, so it is a heart both to the one who looks from behind and to the one who looks from the side, and it sways a little */
export const heartTurn = (rise: number): number => Math.PI / 4 + Math.sin(rise * 5) * 0.35;
