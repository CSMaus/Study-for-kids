import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Tick } from "@/world/guest";
import { dataTexture, raw } from "../../kit/library";
import { deepOutlook, type Outlook } from "../../kit/outlook";
import { Raster } from "../../kit/raster";
import { GOLD_PLAIN, GOLD_SPECULAR, WHITE } from "../../palette";
import type { Live } from "../../types";
import { data } from "./data";
import * as C from "./palette";
import { COFFER_SIZE, DOME_SIZE, SKY_SIZE, STAR_SIZE, paintCoffer, paintDome, paintSky, paintStar } from "./pictures";

/**
 * the three things of the vestibule that the builder has no word for: the compass star on the floor (a plane with a picture, cut out round its edge), the
 * dome with its stars (a half sphere seen from inside, with a gold ring at its foot), and the sky seen through the open entrance (two planes, a day one and a
 * night one that fades in with the evening). each makes what it draws with and frees it when the room goes.
 */

/** the compass star: its size on the floor, how high above the floor it lies, and how strongly it shines by itself */
export const STAR = { size: 9.6, lift: 0.025, shine: 0.22, shininess: 60 } as const;
/** the dome: the radius of the half sphere and the height of its foot, the ring at its foot, and how fine the sphere is cut */
export const DOME = { radius: 6.4, height: 12.6, ring: 0.22, across: 72, up: 16, ringAcross: 6, ringAround: 36 } as const;
/** the sky in the entrance: the size of the doorway, how far outside the wall it hangs (the middle of the south wall cell), how far the night plane is in front of the day one, and where the sky picture begins */
export const ENTRANCE = { width: 2, height: 7, middle: 3.5, gap: 0.01, from: 0.5, span: 9 } as const;

const picture = (r: Raster, options: Parameters<typeof dataTexture>[3]): THREE.DataTexture => dataTexture(r.data, r.width, r.height, options);

/** the compass star at (x, z) on the floor */
export function makeStar(x: number, z: number): Live {
  const r = new Raster(STAR_SIZE, STAR_SIZE);
  paintStar(r);
  const map = picture(r, { clamp: true, mipmaps: false });
  const geometry = new THREE.PlaneGeometry(STAR.size, STAR.size);
  const material = new THREE.MeshPhongMaterial({ map, emissive: raw(WHITE), emissiveMap: map, emissiveIntensity: STAR.shine, transparent: true, alphaTest: 0.5, shininess: STAR.shininess, specular: raw(C.STAR.specular) });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, STAR.lift, z);
  return {
    object: mesh,
    release: () => {
      geometry.dispose();
      material.dispose();
      map.dispose();
    },
  };
}

/**
 * what makes the half sphere a dome and not a hole with the sky in it (the owner, 29.12.2026): twelve gold ribs that run up its inside and meet in a boss at the top, two gold hoops round it,
 * a shade by each rib and toward the top, a stepped cornice round its foot, and the ceiling of the hall it stands on. the chain of the chandelier goes up to the boss
 */
const RIBS = { n: 12, thick: 0.1, in: 0.03, steps: 18, sides: 6 } as const;
/** the hoops: how high up the dome each is (radians over its foot), and how thick */
const HOOPS = { at: [0.5, 1.02], thick: 0.07 } as const;
const BOSS = { radius: 0.95, flat: 0.4, pin: 0.3 } as const;
/** the shade of the inside: how dark it is by a rib, and at the top */
const SHADE = { rib: 0.55, top: 0.72 } as const;
/** the cornice, from its outer edge on the ceiling to its inner one: how far out of the middle and how far under the foot of the dome; and the gold studs under it */
const CORNICE: readonly (readonly [number, number])[] = [
  [7.45, 0],
  [7.45, -0.16],
  [7.15, -0.16],
  [7.15, -0.3],
  [6.66, -0.3],
  [6.66, 0],
];
const STUDS = { n: 36, out: 6.9, under: -0.32, size: 0.1 } as const;
/** the ceiling: the outline of the hall, its two niches and the bay of the entrance, half a block into the walls; a coffer of its picture is this many blocks wide */
const CEILING: readonly (readonly [number, number])[] = [
  [-10.5, -11.5],
  [10.5, -11.5],
  [10.5, -1.5],
  [14.5, -1.5],
  [14.5, 5.5],
  [10.5, 5.5],
  [10.5, 8.5],
  [4.5, 8.5],
  [4.5, 11.5],
  [-4.5, 11.5],
  [-4.5, 8.5],
  [-10.5, 8.5],
  [-10.5, 5.5],
  [-14.5, 5.5],
  [-14.5, -1.5],
  [-10.5, -1.5],
];
const COFFER = 2;
/** the chain from the chandelier's own one up to the boss: where it begins, and the length of a link */
const CHAIN = { from: 13.36, step: 0.24, long: 0.2, wide: 0.16, thin: 0.1 } as const;

/** the gold of the dome as one shape round its middle: the ring at its foot, the ribs, the hoops, the boss, the studs of the cornice and the chain */
function domeGold(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0): void => void parts.push(g.translate(x, y, z));
  const lying = (radius: number, thick: number): THREE.BufferGeometry => new THREE.TorusGeometry(radius, thick, DOME.ringAcross, DOME.ringAround * 2).rotateX(Math.PI / 2);
  add(lying(DOME.radius, DOME.ring));
  for (const a of HOOPS.at) add(lying((DOME.radius - RIBS.in) * Math.cos(a), HOOPS.thick), 0, DOME.radius * Math.sin(a));
  const inner = DOME.radius - RIBS.in;
  const arc = new THREE.CatmullRomCurve3(
    Array.from({ length: RIBS.steps + 1 }, (_, i) => {
      const a = (i / RIBS.steps) * (Math.PI / 2);
      return new THREE.Vector3(inner * Math.cos(a), inner * Math.sin(a), 0);
    }),
  );
  for (let k = 0; k < RIBS.n; k++) add(new THREE.TubeGeometry(arc, RIBS.steps, RIBS.thick, RIBS.sides).rotateY((k / RIBS.n) * Math.PI * 2));
  add(new THREE.SphereGeometry(BOSS.radius, 24, 8).scale(1, BOSS.flat, 1), 0, DOME.radius);
  add(new THREE.SphereGeometry(BOSS.pin, 12, 8), 0, DOME.radius - BOSS.radius * BOSS.flat);
  for (let k = 0; k < STUDS.n; k++) {
    const a = ((k + 1 / 2) / STUDS.n) * Math.PI * 2;
    add(new THREE.SphereGeometry(STUDS.size, 8, 5), Math.cos(a) * STUDS.out, STUDS.under, Math.sin(a) * STUDS.out);
  }
  const top = DOME.radius - BOSS.radius * BOSS.flat - BOSS.pin;
  for (let y = CHAIN.from - DOME.height, k = 0; y < top; y += CHAIN.step, k++) add(new THREE.BoxGeometry(k % 2 ? CHAIN.thin : CHAIN.wide, CHAIN.long, k % 2 ? CHAIN.wide : CHAIN.thin), 0, y + CHAIN.long / 2, 0);
  const whole = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return whole;
}

/** the inside of the dome: a half sphere whose corners are darker by the ribs and toward the top, so it is seen to be round */
function domeInside(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(DOME.radius, DOME.across, DOME.up, 0, Math.PI * 2, 0, Math.PI / 2);
  const at = g.attributes.uv;
  const colours = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    const across = Math.abs(((at.getX(i) * RIBS.n) % 1) - 1 / 2) * 2;
    const high = at.getY(i) * 2 - 1;
    const shade = (1 - (1 - SHADE.rib) * across ** 3) * (1 - (1 - SHADE.top) * Math.max(0, high));
    colours.fill(shade, i * 3, i * 3 + 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  return g;
}

/** the ceiling of the hall as a flat shape round the middle of the dome, which stands at (x, z), with the round opening of the dome in it, seen from below */
function ceilingShape(x: number, z: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(CEILING.map(([px, pz]) => new THREE.Vector2(px - x, pz - z)));
  const hole = new THREE.Path();
  hole.absarc(0, 0, DOME.radius + DOME.ring, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const g = new THREE.ShapeGeometry(shape, DOME.across);
  // the coffers go by the blocks of the room, the same on both sides of its middle
  const [at, uv] = [g.attributes.position, g.attributes.uv];
  for (let i = 0; i < at.count; i++) uv.setXY(i, (at.getX(i) + x) / COFFER, (at.getY(i) + z) / COFFER);
  return g.rotateX(Math.PI / 2);
}

/** the dome over the hall with its ribs, its cornice and the ceiling it stands on, whose middle is at (x, z) */
export function makeDome(x: number, z: number): Live {
  const r = new Raster(DOME_SIZE[0], DOME_SIZE[1]);
  paintDome(r);
  const map = picture(r, { mipmaps: false });
  const c = new Raster(COFFER_SIZE, COFFER_SIZE);
  paintCoffer(c);
  const coffers = picture(c, { clamp: false });
  const group = new THREE.Group();
  group.position.set(x, DOME.height, z);
  const shapes = [domeInside(), domeGold(), new THREE.LatheGeometry(CORNICE.map(([out, y]) => new THREE.Vector2(out, y)), DOME.across), ceilingShape(x, z)];
  const stuffs = [
    new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, vertexColors: true }),
    new THREE.MeshPhongMaterial({ color: raw(GOLD_PLAIN), shininess: 90, specular: raw(GOLD_SPECULAR) }),
    new THREE.MeshPhongMaterial({ color: raw(C.COFFER.face), side: THREE.DoubleSide, flatShading: true, shininess: 10 }),
    new THREE.MeshPhongMaterial({ map: coffers, shininess: 8 }),
  ];
  shapes.forEach((shape, i) => group.add(new THREE.Mesh(shape, stuffs[i])));
  return {
    object: group,
    release: () => {
      for (const t of [...shapes, ...stuffs, map, coffers]) t.dispose();
    },
  };
}

/**
 * the entrance in the walk: the doorway is a window of the castle's deep view, looking south to the court and the gate (the same view the windows of the hall show on that side). the view is
 * told the night and the camera by the room's outlook each frame, so this has no frame of its own; the room's outlook is the one that was lent while the room was made
 */
function deepEntrance(outlook: Outlook, z: number): Live {
  const half = ENTRANCE.width / 2;
  const object = outlook.view({ axis: "z", pos: z, dir: -1, centre: 0, sill: 0, size: [ENTRANCE.width, ENTRANCE.height], shift: 0, faces: "s", room: "vestibule", grid: data.grid }, [
    [-half, 0],
    [-half, ENTRANCE.height],
    [half, ENTRANCE.height],
    [half, 0],
  ]);
  return { object };
}

/** the sky in the entrance, at the south wall: the day plane, and in front of it the night plane that shows as much as the evening is deep */
export function makeEntrance(z: number): Live {
  const deep = deepOutlook();
  if (deep) return deepEntrance(deep, z);
  const day = new Raster(SKY_SIZE[0], SKY_SIZE[1]);
  const night = new Raster(SKY_SIZE[0], SKY_SIZE[1]);
  paintSky(day, false);
  paintSky(night, true);
  const maps = [picture(day, { clamp: false, mipmaps: false }), picture(night, { clamp: false, mipmaps: false })];
  const materials = [new THREE.MeshBasicMaterial({ map: maps[0] }), new THREE.MeshBasicMaterial({ map: maps[1], transparent: true, opacity: 0 })];
  const group = new THREE.Group();
  const geometries = materials.map((_, i) => {
    const geometry = new THREE.PlaneGeometry(ENTRANCE.width, ENTRANCE.height);
    const uv = geometry.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, ENTRANCE.from + (uv.getX(k) * ENTRANCE.width) / ENTRANCE.span);
    const mesh = new THREE.Mesh(geometry, materials[i]);
    mesh.rotation.y = Math.PI;
    mesh.position.set(0, ENTRANCE.middle, z - i * ENTRANCE.gap);
    group.add(mesh);
    return geometry;
  });
  const frame = (tick: Tick): boolean => {
    materials[1].opacity = tick.night;
    return false;
  };
  return {
    object: group,
    frame,
    release: () => {
      for (const t of [...geometries, ...materials, ...maps]) t.dispose();
    },
  };
}
