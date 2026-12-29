import * as THREE from "three";

/**
 * the grass that hangs over the edge of the ground where it is cut (the banks of the river and of the moat), as on the page of prototypes (.local/look/kit.ts `fringe`): teeth and tongues of
 * different length side by side, and a soft lip of grass over the edge. all the banks are one shape of flat pieces, so they are one call to the screen.
 */

/** a stretch of the edge from (x0, z0) to (x1, z1), and the way the open side looks */
export type Edge = { x0: number; z0: number; x1: number; z1: number; facing: readonly [number, number] };

const GRASS = 0x86d052;
/** how wide a tooth is, how far it hangs, how far the lip stands out of the edge, how far it lies back over the ground and how high it is there */
const TOOTH = { wide: [0.1, 0.24], long: [0.06, 0.19] } as const;
const LIP = { out: 0.045, back: 0.16, high: 0.035, low: 0.004 } as const;
/** the outline of a tongue: across (a share of its half) and down (a share of its length) */
const TONGUE = [[-1, 0], [-0.86, 0.5], [-0.5, 0.86], [0, 1], [0.5, 0.86], [0.86, 0.5], [1, 0]] as const;
const TIP_DARK = 0.3;

/** a number from 0 to 1 that is always the same for a place */
const hash = (x: number, z: number, n: number): number => {
  const v = Math.sin(x * 127.1 + z * 311.7 + n * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

/** `coarse`: for afar, where a tooth is less than two points of the screen: teeth so many times wider, with fewer points to a tongue */
export function fringeGeometry(edges: readonly Edge[], coarse = 1): THREE.BufferGeometry {
  const widths = TOOTH.wide.map((w) => w * coarse);
  const outline = coarse > 1 ? TONGUE.filter(([, down]) => down === 0 || down === 1) : TONGUE;
  const [pos, nor, col, idx]: number[][] = [[], [], [], []];
  const grass = new THREE.Color(GRASS);
  for (const e of edges) {
    const long = Math.hypot(e.x1 - e.x0, e.z1 - e.z0);
    const [ax, az] = [(e.x1 - e.x0) / long, (e.z1 - e.z0) / long];
    const [fx, fz] = e.facing;
    const slope = new THREE.Vector3(fx, 1.3, fz).normalize();
    const point = (t: number, y: number, out: number, light: number, up = false): number => {
      pos.push(e.x0 + ax * t + fx * out, y, e.z0 + az * t + fz * out);
      nor.push(...(up ? [0, 1, 0] : [slope.x, slope.y, slope.z]));
      col.push(grass.r * light, grass.g * light, grass.b * light);
      return pos.length / 3 - 1;
    };
    // seen from the open side the edge goes to the right or to the left: the pieces are turned to look out
    const right = ax * fz - az * fx > 0;
    const face = (a: number, b: number, c: number): void => void (right ? idx.push(a, b, c) : idx.push(a, c, b));
    for (let t = 0, n = 0; t < long - 0.001; n++) {
      const luck = (k: number): number => hash(e.x0 + ax * t, e.z0 + az * t, n + k * 17);
      const left = long - t;
      const pick = widths[0] + (widths[1] - widths[0]) * luck(1);
      const wide = left < widths[0] * 1.5 ? left : Math.min(left, pick);
      const deep = TOOTH.long[0] + (TOOTH.long[1] - TOOTH.long[0]) * luck(2) * luck(3);
      const tone = 0.94 + 0.12 * luck(4);
      const mid = t + wide / 2;
      const top = point(mid, LIP.high * 0.7, LIP.out, tone);
      const rim = outline.map(([across, down]) => point(mid + (across * wide) / 2, down === 0 ? 0 : -deep * down, LIP.out, tone * (1 - TIP_DARK * down)));
      for (let k = 0; k + 1 < rim.length; k++) face(top, rim[k], rim[k + 1]);
      // the lip: from the top of the tooth back over the ground, where it goes into the lawn
      const [a, b] = [point(t, LIP.high * 0.7, LIP.out, tone), point(t + wide, LIP.high * 0.7, LIP.out, tone)];
      const [c, d] = [point(t, LIP.high, 0, tone, true), point(t + wide, LIP.high, 0, tone, true)];
      const [g, h] = [point(t, LIP.low, -LIP.back, tone, true), point(t + wide, LIP.low, -LIP.back, tone, true)];
      face(rim[0], top, a);
      face(top, rim[rim.length - 1], b);
      face(a, b, d);
      face(a, d, c);
      face(c, d, h);
      face(c, h, g);
      t += wide;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geometry.setIndex(idx);
  return geometry;
}

/** (both sides are drawn: from the far bank one looks at it from under as well) */
export const fringeMaterial = (): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
