import type * as THREE from "three";
import type { Tick } from "@/world/guest";
import { dataTexture, raw } from "../../kit/library";
import { M } from "../../kit/materials";
import { Raster } from "../../kit/raster";
import { WHITE } from "../../palette";
import type { Body, FlatShape, Live, Vec3 } from "../../types";
import * as C from "./palette";
import { DOME_SIZE, GLOBE_SIZE, MAT, STAR_MAP_SIZE, paintDome, paintGlobe, paintStarMap } from "./pictures";
import { workshop } from "./workshop";

/**
 * the things of the tower that the builder has no word for and that are there at once: the model of the planets (a glowing sun, five planets on brass arms
 * that go slowly round it), the telescope on its fork, the star globe that turns, the two rolls on the table, the map of the stars on the floor, and the dome
 * over the room. each makes what it draws with and frees it when the room goes; what moves is given the world's tick and stands when the clock stands.
 */

/* ---------- the model of the planets, at the middle of the room ---------- */

export const ORRERY = { base: 1.2, baseHeight: 0.48, baseFoot: 0.03, sunY: 2.95, sunRadius: 0.46 } as const;
/** a planet: how far from the sun, how large, its colour (an index), and how fast its arm goes round (the prototype's rate for it, times the model's own 0.35) */
const PLANETS: readonly { reach: number; size: number; colour: number; rate: number }[] = [
  { reach: 0.95, size: 0.14, colour: 0, rate: 1.1 },
  { reach: 1.4, size: 0.19, colour: 1, rate: 0.8 },
  { reach: 1.9, size: 0.22, colour: 2, rate: 0.6 },
  { reach: 2.4, size: 0.17, colour: 3, rate: 0.45 },
  { reach: 2.95, size: 0.34, colour: 4, rate: 0.28 },
];
const ARM_RATE = 0.35;
const ARM_STEP = 1.9;
const ARM_FIRST = 2.55;
const ARM_DROP = 0.14;

/** the solid of the model: its stone and brass foot; the arms are over a walker's head */
export const ORRERY_BODY: Body = { shape: "round", at: [0, ORRERY.baseFoot, 0], radius: ORRERY.base, height: ORRERY.baseHeight };
/** the round tops of the foot, named for the check of the planes: the stone and the brass on it */
export const ORRERY_FLATS: readonly FlatShape[] = [
  { shape: "disc", at: [0, 0.43, 0], radius: 1.2, inner: 0, facing: [1] },
  { shape: "disc", at: [0, 0.51, 0], radius: 0.9, inner: 0, facing: [1] },
];

export function makeOrrery(T: typeof THREE): Live {
  const w = workshop(T);
  const wood = w.lib.material(MAT.smooth);
  const brass = w.lib.material(MAT.brass);
  const dark = w.lib.material(MAT.brassDark);
  const cream = w.lib.material(MAT.cream);
  const sun = w.lib.material(MAT.sun);
  w.cylinder(wood, 0, 0.03, 0, 1.1, 0.4, 1.2, 16);
  w.cylinder(brass, 0, 0.43, 0, 0.9, 0.08, 0.9, 16);
  w.cylinder(brass, 0, 0.51, 0, 0.16, 1.9, 0.12, 10);
  w.ball(sun, 0, ORRERY.sunY, 0, ORRERY.sunRadius);
  const arms: { arm: THREE.Group; rate: number }[] = [];
  PLANETS.forEach((p, i) => {
    const y = ARM_FIRST - i * ARM_DROP;
    const up = ORRERY.sunY - y;
    const ring = w.mesh(new T.TorusGeometry(p.reach, 0.018, 5, 40), dark, [0, ORRERY.sunY, 0]);
    ring.rotation.x = Math.PI / 2;
    const arm = new T.Group();
    arm.position.set(0, y, 0);
    arm.rotation.y = i * ARM_STEP;
    w.slab(brass, [p.reach, 0.04, 0.04], [p.reach / 2, 0, 0], arm);
    w.slab(brass, [0.04, up, 0.04], [p.reach, up / 2, 0], arm);
    const colour = raw(C.PLANET_COLOURS[p.colour]);
    const planet = w.mesh(new T.SphereGeometry(p.size, 12, 9), w.own(new T.MeshPhongMaterial({ color: colour, shininess: 40, specular: raw(C.PLANET_SPECULAR), emissive: colour, emissiveIntensity: 0.18 })), [p.reach, up, 0], arm);
    if (i === 2) w.mesh(new T.SphereGeometry(0.07, 8, 6), cream, [planet.position.x + 0.34, up + 0.1, 0], arm);
    if (i === 4) {
      const band = w.mesh(new T.TorusGeometry(0.52, 0.05, 4, 24), brass, [p.reach, up, 0], arm);
      band.rotation.x = 1.2;
    }
    w.group.add(arm);
    arms.push({ arm, rate: p.rate * ARM_RATE });
  });
  const frame = (tick: Tick): boolean => {
    w.shine(tick.night);
    if (tick.still) return false;
    for (const a of arms) a.arm.rotation.y += tick.dt * a.rate;
    return true;
  };
  return w.finish(frame);
}

/* ---------- the telescope on the platform at the north window ---------- */

const TELESCOPE_AT = { x: 0, z: -7.1, floor: 0.6 } as const;
/**
 * the bodies of the telescope: its round foot and column, and the back end of its tilted tube, which is the only part of the tube within a walker's reach (the
 * rest of it climbs to the window over a walker's head, 2.4 over the platform)
 */
export const TELESCOPE_BODIES: readonly Body[] = [
  { shape: "round", at: [0, 0.6, -7.1], radius: 0.5, height: 0.16 },
  { shape: "round", at: [0, 0.76, -7.1], radius: 0.16, height: 2.3 },
  { shape: "box", min: [-0.12, 2.0, -6.0], max: [0.12, 2.6, -5.6] },
];
export const TELESCOPE_FLATS: readonly FlatShape[] = [{ shape: "disc", at: [0, 0.76, -7.1], radius: 0.5, inner: 0, facing: [1] }];

export function makeTelescope(T: typeof THREE): Live {
  const w = workshop(T);
  const wood = w.lib.material(MAT.smooth);
  const brass = w.lib.material(MAT.brass);
  const blue = w.lib.material(MAT.blue);
  const { x, z, floor } = TELESCOPE_AT;
  w.cylinder(wood, x, floor, z, 0.5, 0.16, 0.5, 12);
  w.cylinder(brass, x, floor + 0.16, z, 0.16, 2.3, 0.12, 10);
  for (const e of [-0.34, 0.34]) w.tube(brass, [x, 2.9, z], [e, 3.5, z], 0.07, 0.06, 8);
  const a: Vec3 = [0, 2.3, -5.9];
  const b: Vec3 = [0, 4.9, -8.4];
  const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  const at = (t: number): Vec3 => [a[0] + d.x * t, a[1] + d.y * t, a[2] + d.z * t];
  w.tube(blue, at(0.5), b, 0.22, 0.32, 16);
  w.tube(brass, a, at(0.52), 0.12, 0.2, 12);
  w.tube(brass, at(-0.3), a, 0.07, 0.1, 10);
  [1.1, 2.2, 3.5].forEach((t, i) => w.tube(brass, at(t), at(t + 0.12), 0.27 + i * 0.03, 0.275 + i * 0.03, 16));
  w.tube(brass, b, [b[0] + d.x * 0.08, b[1] + d.y * 0.08, b[2] + d.z * 0.08], 0.34, 0.34, 16);
  w.tube(brass, [0.36, 2.9, -6.3], [0.36, 3.75, -7.12], 0.06, 0.07, 8);
  return w.finish();
}

/* ---------- the star globe that turns, on its stand ---------- */

export const GLOBE = { x: -5.2, z: 4.6, y: 1.9, radius: 0.74, ring: 0.88, tilt: 0.4, rate: 0.2 } as const;
/** the solid of the globe: the round its ring makes, from the floor up through its column */
export const GLOBE_BODY: Body = { shape: "round", at: [GLOBE.x, 0, GLOBE.z], radius: GLOBE.ring, height: 2.8 };
export const GLOBE_FLATS: readonly FlatShape[] = [{ shape: "disc", at: [GLOBE.x, 0.1, GLOBE.z], radius: 0.56, inner: 0, facing: [1] }];

export function makeGlobe(T: typeof THREE): Live {
  const w = workshop(T);
  const wood = w.lib.material(MAT.smooth);
  const brass = w.lib.material(MAT.brass);
  w.cylinder(wood, GLOBE.x, 0, GLOBE.z, 0.5, 0.1, 0.56, 12);
  w.cylinder(brass, GLOBE.x, 0.1, GLOBE.z, 0.1, 1, 0.08, 8);
  const r = new Raster(GLOBE_SIZE[0], GLOBE_SIZE[1]);
  paintGlobe(r);
  const map = w.own(dataTexture(r.data, r.width, r.height, { clamp: true }));
  const sea = w.own(new T.MeshPhongMaterial({ map, emissive: raw(WHITE), emissiveMap: map, emissiveIntensity: 0.3, shininess: 60, specular: raw(C.GLOBE.specular) }));
  const pivot = new T.Group();
  pivot.position.set(GLOBE.x, GLOBE.y, GLOBE.z);
  pivot.rotation.z = GLOBE.tilt;
  const sphere = w.mesh(new T.SphereGeometry(GLOBE.radius, 20, 14), sea, [0, 0, 0], pivot);
  w.group.add(pivot);
  const ring = w.mesh(new T.TorusGeometry(GLOBE.ring, 0.04, 6, 28), brass, [GLOBE.x, GLOBE.y, GLOBE.z]);
  ring.rotation.z = GLOBE.tilt;
  const flat = w.mesh(new T.TorusGeometry(GLOBE.ring, 0.04, 6, 28), brass, [GLOBE.x, GLOBE.y, GLOBE.z]);
  flat.rotation.x = Math.PI / 2;
  const frame = (tick: Tick): boolean => {
    if (tick.still) return false;
    sphere.rotation.y += tick.dt * GLOBE.rate;
    return true;
  };
  return w.finish(frame);
}

/* ---------- the two rolls on the table ---------- */

export function makeScrolls(T: typeof THREE, x: number): Live {
  const w = workshop(T);
  const cream = w.lib.material(MAT.cream);
  w.tube(cream, [x + 0.2, 1.46, 1.5], [x - 0.5, 1.46, 1.56], 0.07, 0.07, 8);
  w.tube(cream, [x + 0.3, 1.46, -0.95], [x - 0.3, 1.46, -0.85], 0.06, 0.06, 8);
  return w.finish();
}

/* ---------- the map of the stars on the floor under the model ---------- */

export const STAR_MAP = { radius: 3.9, lift: 0.02, shine: 0.16 } as const;
export const STAR_MAP_FLATS: readonly FlatShape[] = [{ shape: "disc", at: [0, STAR_MAP.lift, 0], radius: STAR_MAP.radius, inner: 0, facing: [1] }];

export function makeStarMap(T: typeof THREE): Live {
  const w = workshop(T);
  const r = new Raster(STAR_MAP_SIZE, STAR_MAP_SIZE);
  paintStarMap(r);
  const map = w.own(dataTexture(r.data, r.width, r.height, { clamp: true }));
  const material = w.own(new T.MeshPhongMaterial({ map, emissive: raw(WHITE), emissiveMap: map, emissiveIntensity: STAR_MAP.shine, shininess: 50, specular: raw(C.STAR_MAP.specular) }));
  const disc = w.mesh(new T.CircleGeometry(STAR_MAP.radius, 40), material, [0, STAR_MAP.lift, 0]);
  disc.rotation.x = -Math.PI / 2;
  return w.finish();
}

/* ---------- the dome over the room ---------- */

export const DOME = { radius: 9.4, height: 12.25, rim: 0.2, across: 28, up: 10, ringAcross: 6, ringAround: 40 } as const;

/** the dome seen from inside, with its stars and constellations, and the gold ring at its foot; it hides when the camera is above it */
export function makeDome(T: typeof THREE): Live {
  const w = workshop(T);
  const r = new Raster(DOME_SIZE[0], DOME_SIZE[1]);
  paintDome(r);
  const map = w.own(dataTexture(r.data, r.width, r.height));
  const sky = w.own(new T.MeshBasicMaterial({ map, side: T.BackSide }));
  w.mesh(new T.SphereGeometry(DOME.radius, DOME.across, DOME.up, 0, Math.PI * 2, 0, Math.PI / 2), sky, [0, DOME.height, 0]);
  const rim = w.mesh(new T.TorusGeometry(DOME.radius, DOME.rim, DOME.ringAcross, DOME.ringAround), w.lib.material(M.goldPlain), [0, DOME.height, 0]);
  rim.rotation.x = Math.PI / 2;
  return w.finish();
}
