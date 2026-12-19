import type * as THREE from "three";
import type { Tick } from "@/world/guest";
import { dataTexture, raw } from "../../kit/library";
import { M } from "../../kit/materials";
import { Raster } from "../../kit/raster";
import { SPECULAR_DIM, WHITE } from "../../palette";
import type { Body, Live } from "../../types";
import { MOON_BALLS, MOON_SIZE, MAT, paintMoon } from "./pictures";
import { workshop } from "./workshop";

/**
 * the things of the set "Обсерватория" and of the finds that the builder has no word for: the arc of the sextant, the seven balls of the model of the phases of
 * the moon, the four star lanterns (an octahedron that turns, and a smaller one that stands inside it), the fallen star with its spinning core, and the
 * golden astrolabe. each makes what it draws with, frees it when the room goes, and what moves stands when the world's clock stands.
 */

/* ---------- the sextant on its tripod, on the platform ---------- */

export const SEXTANT = { x: -1.9, z: -6.4, top: 2.0 } as const;

export function makeSextantArc(T: typeof THREE): Live {
  const w = workshop(T);
  const arc = w.mesh(new T.TorusGeometry(0.5, 0.03, 5, 16, Math.PI / 3), w.lib.material(MAT.brass), [SEXTANT.x, 2.05, SEXTANT.z]);
  arc.rotation.set(0, 0, -Math.PI * 0.66);
  return w.finish();
}

/* ---------- the model of the phases of the moon over the door ---------- */

export const MOON_MODEL = { x: -8.3, first: -3, low: 7.2, rise: 1.1, radius: 0.3 } as const;

/** the height of the ball k of seven: the balls lie on an arch, the thin sickle and the last at the ends, the full moon at the top */
export const moonHeight = (k: number): number => MOON_MODEL.low + MOON_MODEL.rise * Math.sin((k / (MOON_BALLS - 1)) * Math.PI);

export function makeMoonPhases(T: typeof THREE): Live {
  const w = workshop(T);
  for (let k = 0; k < MOON_BALLS; k++) {
    const r = new Raster(MOON_SIZE[0], MOON_SIZE[1]);
    paintMoon(r, k);
    const map = w.own(dataTexture(r.data, r.width, r.height, { clamp: true }));
    const material = w.own(new T.MeshPhongMaterial({ map, emissive: raw(WHITE), emissiveMap: map, emissiveIntensity: 0.5, shininess: 30, specular: raw(SPECULAR_DIM) }));
    w.mesh(new T.SphereGeometry(MOON_MODEL.radius, 14, 10), material, [MOON_MODEL.x, moonHeight(k), MOON_MODEL.first + k]);
  }
  return w.finish();
}

/* ---------- the star lanterns ---------- */

/** where each hangs, and how far its chain reaches down from the ceiling's height */
export const LANTERNS: readonly (readonly [number, number])[] = [[-4.2, -3.6], [4, -4.2], [-3.6, 5.2], [3.4, 5]];
export const LANTERN = { low: 8.6, drop: 0.8, ceiling: 12, radius: 0.34, rate: 0.3, inner: 0.7 } as const;
/** the height of the top of the lantern i: they hang at two heights, alternately */
export const lanternTop = (i: number): number => LANTERN.low + (i % 2) * LANTERN.drop;

export function makeLanterns(T: typeof THREE): Live {
  const w = workshop(T);
  const glow = w.lib.material(MAT.starGlow);
  const turning: { mesh: THREE.Mesh; rate: number }[] = [];
  LANTERNS.forEach(([x, z], i) => {
    const y = lanternTop(i) - LANTERN.radius;
    const outer = w.mesh(new T.OctahedronGeometry(LANTERN.radius), glow, [x, y, z]);
    turning.push({ mesh: outer, rate: LANTERN.rate * (i % 2 ? 1 : -1) });
    const inner = w.mesh(new T.OctahedronGeometry(LANTERN.radius), glow, [x, y, z]);
    inner.rotation.set(0.78, 0.78, 0);
    inner.scale.setScalar(LANTERN.inner);
  });
  const frame = (tick: Tick): boolean => {
    w.shine(tick.night);
    if (tick.still) return false;
    for (const t of turning) t.mesh.rotation.y += tick.dt * t.rate;
    return true;
  };
  return w.finish(frame);
}

/* ---------- the fallen star on its pedestal ---------- */

export const FALLEN = { x: -5.6, z: -4.3 } as const;

export function makeFallenStar(T: typeof THREE): Live {
  const w = workshop(T);
  const rock = w.mesh(new T.DodecahedronGeometry(0.36), w.lib.material(MAT.rock), [FALLEN.x, 1.46, FALLEN.z]);
  rock.rotation.set(0.4, 0.6, 0.2);
  const core = w.mesh(new T.OctahedronGeometry(0.3), w.lib.material(M.pinkGlow), [FALLEN.x, 1.5, FALLEN.z]);
  core.rotation.set(0.3, 0.9, 0.5);
  const frame = (tick: Tick): boolean => {
    w.shine(tick.night);
    if (tick.still) return false;
    core.rotation.y += tick.dt * 0.5;
    return true;
  };
  return w.finish(frame);
}

/* ---------- the astrolabe on its pedestal ---------- */

export const ASTROLABE = { x: 4.6, z: 5.4, y: 1.98 } as const;
/** the solid of the astrolabe's disc and its rings: the box they fill, above the brass stem */
export const ASTROLABE_BODY: Body = { shape: "box", min: [ASTROLABE.x - 0.5, 1.48, ASTROLABE.z - 0.04], max: [ASTROLABE.x + 0.5, 2.7, ASTROLABE.z + 0.1] };

export function makeAstrolabe(T: typeof THREE): Live {
  const w = workshop(T);
  const brass = w.lib.material(MAT.brass);
  const dark = w.lib.material(MAT.brassDark);
  const gold = w.lib.material(M.goldPlain);
  const { x, z, y } = ASTROLABE;
  const disc = w.mesh(new T.CylinderGeometry(0.5, 0.5, 0.05, 24), brass, [x, y, z]);
  disc.rotation.x = Math.PI / 2;
  [0.5, 0.36, 0.2].forEach((r, i) => w.mesh(new T.TorusGeometry(r, 0.03, 5, 24), i % 2 ? dark : gold, [x, y, z + 0.04]));
  const hand = w.slab(dark, [0.9, 0.06, 0.03], [x, y, z + 0.06]);
  hand.rotation.z = 0.7;
  w.mesh(new T.TorusGeometry(0.1, 0.025, 5, 12), brass, [x, 2.56, z]);
  return w.finish();
}
