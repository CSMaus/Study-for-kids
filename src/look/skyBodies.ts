/**
 * the sun and the moon of the new look: flat pictures of large points, as the painted sky of the page of prototypes has them (.local/look/far.ts): a round warm sun with its light round it
 * in two broken rings, and a round pale moon with two darker spots. where nothing is painted the sky is seen.
 */
import * as THREE from "three";

/** how large a point of the pictures is, in blocks */
const POINT = 2.4;
const SUN = { reach: 22, core: 6.5, rim: 9.5, near: 14, far: 21, tones: { core: 0xfffbe8, rim: 0xfff0b4, light: 0xffe8b8 } } as const;
const MOON = { reach: 9, core: 9.3, spots: [{ x: 3, y: -2, r: 2.6 }, { x: -4, y: 3, r: 1.8 }], tones: { body: 0xf8f4dc, spot: 0xd6d2b8 } } as const;

/** the colour of a point of the sun, `x` and `y` from its middle; null: the sky */
export function sunPoint(x: number, y: number): number | null {
  const d = Math.hypot(x, y);
  if (d < SUN.core) return SUN.tones.core;
  if (d < SUN.rim) return SUN.tones.rim;
  const broken = (d < SUN.near && ((x + y) & 1) === 1) || (d < SUN.far && (x & 1) === 0 && (y & 1) === 0);
  return broken ? SUN.tones.light : null;
}

/** the same of the moon */
export function moonPoint(x: number, y: number): number | null {
  if (Math.hypot(x, y) >= MOON.core) return null;
  return MOON.spots.some((s) => Math.hypot(x - s.x, y - s.y) < s.r) ? MOON.tones.spot : MOON.tones.body;
}

function body(reach: number, point: (x: number, y: number) => number | null): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  const side = reach * 2 + 1;
  const data = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const hex = point(x - reach, y - reach);
      if (hex !== null) data.set([(hex >> 16) & 255, (hex >> 8) & 255, hex & 255, 255], (y * side + x) * 4);
    }
  const map = new THREE.DataTexture(data, side, side);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  return new THREE.Mesh(new THREE.PlaneGeometry(side * POINT, side * POINT), new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, fog: false }));
}

/** both, each looking along +z */
export const skyBodies = () => ({ sun: body(SUN.reach, sunPoint), moon: body(MOON.reach, moonPoint) });
