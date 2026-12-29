import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { lookMode } from "@/look/mode";
import type { Tick } from "@/world/guest";
import { raw } from "../../kit/library";
import { M } from "../../kit/materials";
import { hs } from "../../kit/hash";
import { WHITE } from "../../palette";
import type { Live, Wall } from "../../types";
import { data } from "./data";
import * as C from "./palette";
import { MAT, type PlantKey } from "./pictures";
import { hold, type Held } from "./session";
import { softGarden, softVines } from "./softPlants";

/**
 * the things of the greenhouse that are not boxes: the pool with its fountain, the glass walls, the vines, the plants on crossed squares, the tea table, the
 * kettle, the glass bell over the flower, the sundial. the builder cannot name round things or alpha-cut planes, so each is made here when the room is drawn.
 * what has many parts is merged by material, so a thing is a few draws, not forty. every one of them is a `Live`: it gives back what it made when the room is left.
 */

/** the shine of the glow materials by night, as the kit gives it (kit/realize.ts) */
const NIGHT_GLOW = 0.35;
/** the height of the glass strip of a wall, where it begins, and how far from the middle of the wall cell the sky, its night copy and the glints stand */
const GLASS_HEIGHT = 7;
const GLASS_SILL = 2;
const SKY_SETBACK = 0.3;
const SKY_NIGHT_STEP = 0.01;
const GLINT_SETBACK = 0.33;
/** the pool is built in the prototype's units and scaled to this */
export const POOL_SCALE = 0.64;

type Add = (mat: THREE.Material, geo: THREE.BufferGeometry) => void;

/** a Live made of geometries given by material: the ones of one material are merged into one mesh */
function assemble(held: Held, fill: (add: Add) => void, frame?: (tick: Tick) => boolean): Live {
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  fill((mat, geo) => byMaterial.set(mat, [...(byMaterial.get(mat) ?? []), geo]));
  const group = new THREE.Group();
  const made: THREE.BufferGeometry[] = [];
  for (const [mat, list] of byMaterial) {
    const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
    if (!merged) throw new Error("the parts of the greenhouse do not fit into one geometry");
    if (list.length > 1) list.forEach((g) => g.dispose());
    made.push(merged);
    group.add(new THREE.Mesh(merged, mat));
  }
  return {
    object: group,
    ...(frame ? { frame } : {}),
    release() {
      made.forEach((g) => g.dispose());
      held.give();
    },
  };
}

/** a cylinder as the prototype's `cyl` makes it: the foot at y, the bottom radius r, the top radius rTop, h high */
function cylinder(r: number, h: number, rTop: number, segments: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTop, r, h, segments);
  g.translate(x, y + h / 2, z);
  return g;
}

/* ---------- the pool with its fountain ---------- */

/** the rim, the water, a pad of the pool: heights and radii in blocks, for the checks of faces (the same numbers the fountain is built from, scaled) */
export const POOL_FLATS = {
  rimTop: 0.65 * POOL_SCALE,
  rimRadius: 2.74 * POOL_SCALE,
  waterTop: 0.682 * POOL_SCALE,
  waterRadius: 2.34 * POOL_SCALE,
  bowlWaterTop: 2.314 * POOL_SCALE,
  bowlWaterRadius: 1.2 * POOL_SCALE,
  topWaterTop: 3.302 * POOL_SCALE,
  topWaterRadius: 0.62 * POOL_SCALE,
  padTop: 0.72 * POOL_SCALE,
  padRadius: 0.34 * POOL_SCALE,
} as const;
/** the lily pads on the water, as the pool's units give them: along x, along z */
export const PADS: readonly (readonly [number, number])[] = [
  [-1.6, 0.7],
  [-0.5, -1.7],
  [1.5, -1.2],
  [1.7, 0.9],
  [-0.1, 1.85],
];

export function makeFountain(x: number, z: number): Live {
  const held = hold();
  const lib = held.lib;
  const ivory = lib.material(M.ivoryPlain);
  const gold = lib.material(M.goldPlain);
  const water = lib.material(MAT.water);
  const fall = lib.keep(
    new THREE.MeshPhongMaterial({ color: raw(C.FALL), emissive: raw(C.FALL_SHINE), emissiveIntensity: 0.35, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false, shininess: 200, specular: raw(WHITE) }),
  );
  return assemble(held, (put) => {
    const add: Add = (mat, geo) => {
      geo.scale(POOL_SCALE, POOL_SCALE, POOL_SCALE);
      geo.translate(x, 0, z);
      put(mat, geo);
    };
    const cyl = (mat: THREE.Material, y: number, r: number, h: number, rTop: number, segments: number) => add(mat, cylinder(r, h, rTop, segments, 0, y, 0));
    // the basin: a wall, a gold band, a rim, and the water above the rim
    cyl(ivory, 0, 2.6, 0.55, 2.6, 24);
    cyl(gold, 0.24, 2.63, 0.07, 2.63, 24);
    cyl(ivory, 0.55, 2.74, 0.1, 2.74, 24);
    cyl(water, 0.652, 2.34, 0.03, 2.34, 24);
    // the column, the first bowl with its water, the second column, the second bowl with its water, the spout
    cyl(ivory, 0.684, 0.56, 0.5, 0.36, 12);
    cyl(gold, 1.186, 0.4, 0.07, 0.4, 12);
    cyl(ivory, 1.258, 0.24, 0.66, 0.3, 10);
    cyl(ivory, 1.92, 0.46, 0.32, 1.3, 16);
    cyl(gold, 2.242, 1.33, 0.05, 1.33, 16);
    cyl(water, 2.294, 1.2, 0.02, 1.2, 16);
    cyl(ivory, 2.316, 0.2, 0.68, 0.16, 10);
    cyl(ivory, 2.998, 0.24, 0.24, 0.7, 14);
    cyl(gold, 3.24, 0.73, 0.04, 0.73, 14);
    cyl(water, 3.282, 0.62, 0.02, 0.62, 14);
    cyl(gold, 3.304, 0.09, 0.44, 0.05, 8);
    const ball = new THREE.SphereGeometry(0.15, 10, 8);
    ball.translate(0, 3.86, 0);
    add(gold, ball);
    // the veils that fall from the bowls
    for (const [top, bottom, high, low] of [[0.72, 0.76, 3.26, 2.31], [1.34, 1.42, 2.26, 0.68]]) {
      const veil = new THREE.CylinderGeometry(top, bottom, high - low, 18, 1, true);
      veil.translate(0, (high + low) / 2, 0);
      add(fall, veil);
    }
    // the pads on the water, and a flower on every other one
    PADS.forEach(([px, pz], i) => {
      add(i % 2 ? lib.material(MAT.pad) : lib.material(MAT.padDark), cylinder(0.34, 0.03, 0.34, 10, px, 0.69, pz));
      if (i % 2) return;
      const cream = new THREE.BoxGeometry(0.24, 0.1, 0.24);
      cream.translate(px, 0.77, pz);
      add(lib.material(MAT.cream), cream);
      const bloom = new THREE.BoxGeometry(0.14, 0.14, 0.14);
      bloom.rotateY(0.78);
      bloom.translate(px, 0.86, pz);
      add(lib.material(MAT.blossom), bloom);
    });
  });
}

/* ---------- the glass walls ---------- */

export type GlassWall = {
  axis: "x" | "z";
  /** the middle of the wall cell along its own axis, and which way the room lies from it */
  pos: number;
  dir: 1 | -1;
  /** the middle of the glass along the wall, how wide it is, and where the sky outside begins */
  centre: number;
  width: number;
  shift: number;
  /** the side of the world the glass looks to (the room lies in the west of the castle, so its west wall looks to the meadow and its north and south walls to the court's sides) */
  faces?: Wall;
};

/** the little panes of glint, laid by the leaves of the lattice and not in a grid of blocks (the prototype's paneGlass) */
function paneGlass(rects: readonly (readonly [number, number, number, number])[]): THREE.BufferGeometry {
  const ps: number[] = [];
  const uv: number[] = [];
  const ix: number[] = [];
  const q = (x0: number, y0: number, x1: number, y1: number, k: number) => {
    const n = ps.length / 3;
    const ua = k === 2 ? 0.75 : k / 3;
    const ub = k === 2 ? 0.9 : (k + 1) / 3;
    ps.push(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0);
    uv.push(ua, k === 2 ? 0.4 : 0, ub, k === 2 ? 0.4 : 0, ub, k === 2 ? 0.6 : 1, ua, k === 2 ? 0.6 : 1);
    ix.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  for (const [xa, ya, xb, yb] of rects) {
    const s = Math.min(0.8, (xb - xa) * 0.5, (yb - ya) * 0.5);
    q(xa + 0.1, yb - 0.1 - s, xa + 0.1 + s, yb - 0.1, 0);
    if (yb - ya > 2 * s + 0.3) q(xb - 0.1 - s, ya + 0.1, xb - 0.1, ya + 0.1 + s, 1);
    q(xa, yb - 0.05, xb, yb, 2);
    q(xa, ya, xa + 0.05, yb - 0.05, 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(ix);
  return geo;
}

/**
 * a glass wall: the sky behind it (the kit's picture of sky and hills, a day plane and a night plane that fades in), and over it three rows of panes with
 * the glints of glass laid by the leaves of the lattice. the sky is drawn in the wall's own plane, 2 blocks to 9 high. it does not shift with the camera: a
 * thing of a room is not given the camera.
 */
export function makeGlass(w: GlassWall): Live {
  const held = hold();
  const group = new THREE.Group();
  const half = w.width / 2;
  const view = held.sky.view(
    { axis: w.axis, pos: w.pos + w.dir * (SKY_SETBACK - 0.02), dir: w.dir, centre: w.centre, sill: GLASS_SILL, size: [w.width, GLASS_HEIGHT], shift: w.shift, faces: w.faces ?? "n", room: "greenhouse", grid: data.grid },
    [
      [-half, 0],
      [-half, GLASS_HEIGHT],
      [half, GLASS_HEIGHT],
      [half, 0],
    ],
  );
  group.add(view);
  // the stub's night plane fades in with the evening; the deep view of the walk is told the night by the room's outlook each frame
  const nightMaterial = held.deep ? null : ((view.children[1] as THREE.Mesh).material as THREE.MeshBasicMaterial);
  const count = Math.round(w.width / 2);
  const rects: (readonly [number, number, number, number])[] = [];
  const mid = GLASS_HEIGHT / 2;
  for (let i = 0; i < count; i++) {
    const xa = -half + (i * w.width) / count + 0.12;
    const xb = -half + ((i + 1) * w.width) / count - 0.12;
    rects.push([xa, -mid, xb, -1.3], [xa, -1.18, xb, 1], [xa, 1.12, xb, mid]);
  }
  const geo = paneGlass(rects);
  const glassMaterial = held.glass();
  const panes = new THREE.Mesh(geo, glassMaterial);
  if (w.axis === "z") {
    if (w.dir < 0) panes.rotation.y = Math.PI;
    panes.position.set(w.centre, GLASS_SILL + mid, w.pos + w.dir * GLINT_SETBACK);
  } else {
    panes.rotation.y = (w.dir * Math.PI) / 2;
    panes.position.set(w.pos + w.dir * GLINT_SETBACK, GLASS_SILL + mid, w.centre);
  }
  group.add(panes);
  let seen = Number.NaN;
  return {
    object: group,
    frame(tick) {
      if (tick.night === seen) return false;
      seen = tick.night;
      if (nightMaterial) nightMaterial.opacity = tick.night;
      glassMaterial.opacity = 1 - 0.6 * tick.night;
      return true;
    },
    release() {
      geo.dispose();
      held.give();
    },
  };
}

/** where the sky, its night copy and the glints of a glass wall stand from the middle of the wall cell: for the checks of faces */
export const GLASS_LAYERS: readonly number[] = [SKY_SETBACK, SKY_SETBACK + SKY_NIGHT_STEP, GLINT_SETBACK];
export const GLASS_BOTTOM = GLASS_SILL;
export const GLASS_TOP = GLASS_SILL + GLASS_HEIGHT;

/* ---------- plants: crossed squares with holes ---------- */

export type Sprite = { key: PlantKey; x: number; y: number; z: number; width: number; height: number };
/** a square crown of leaves of a tree: its foot, its side, and how many times the leaf picture repeats on each face */
export type Crown = { x: number; y: number; z: number; size: number; repeat: number };
/** a flat leaf plane: the vine on a wall or on the arch, and where it looks */
export type Plane = { key: PlantKey; x: number; y: number; z: number; width: number; height: number; turn: number };

/** two squares crossed, standing on the ground, each with the picture on both faces; the prototype's `XG` */
function crossedSquares(): THREE.BufferGeometry {
  const a = 0.3536;
  const pos: number[] = [];
  const uv: number[] = [];
  const nr: number[] = [];
  const idx: number[] = [];
  [[-a, -a, a, a], [-a, a, a, -a]].forEach(([x0, z0, x1, z1], k) => {
    pos.push(x0, 0, z0, x1, 0, z1, x1, 1, z1, x0, 1, z0);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    for (let i = 0; i < 4; i++) nr.push(0, 1, 0);
    idx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nr, 3));
  g.setIndex(idx);
  return g;
}

/** how much wider a sprite is than its given width: the crossed squares are 0.707 across their diagonal */
const SPRITE_SPREAD = 1.42;
const TURN_MOST = 0.6;
const TURN_SEED = 7;

/**
 * the plants of a layer: every sprite is an instance of the crossed squares, turned a little by the hash of its place in the batch of its picture, one
 * batch (one draw) for each picture; the crowns of the trees are boxes of the leaf picture, repeated, merged into one mesh for each repeat. the material is
 * Lambert, the picture repeats, and what is not leaf is a hole.
 */
export function makeGarden(sprites: readonly Sprite[], crowns: readonly Crown[]): Live {
  if (lookMode() === "new") return softGarden(sprites, crowns);
  const held = hold();
  const group = new THREE.Group();
  const squares = crossedSquares();
  const own: THREE.BufferGeometry[] = [squares];
  const batches = new Map<PlantKey, Sprite[]>();
  for (const s of sprites) batches.set(s.key, [...(batches.get(s.key) ?? []), s]);
  const meshes: THREE.InstancedMesh[] = [];
  const m4 = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const q = new THREE.Quaternion();
  const at = new THREE.Vector3();
  const scale = new THREE.Vector3();
  for (const [key, list] of batches) {
    const mesh = new THREE.InstancedMesh(squares, held.plant(key), list.length);
    list.forEach((s, i) => {
      euler.set(0, hs(i, TURN_SEED) * TURN_MOST, 0);
      q.setFromEuler(euler);
      at.set(s.x, s.y, s.z);
      scale.set(s.width * SPRITE_SPREAD, s.height, s.width * SPRITE_SPREAD);
      m4.compose(at, q, scale);
      mesh.setMatrixAt(i, m4);
    });
    meshes.push(mesh);
    group.add(mesh);
  }
  const byRepeat = new Map<number, THREE.BufferGeometry[]>();
  for (const c of crowns) {
    const g = new THREE.BoxGeometry(c.size, c.size, c.size);
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * c.repeat, uv.getY(k) * c.repeat);
    g.translate(c.x, c.y + c.size / 2, c.z);
    byRepeat.set(c.repeat, [...(byRepeat.get(c.repeat) ?? []), g]);
  }
  for (const list of byRepeat.values()) {
    const merged = mergeGeometries(list, false);
    if (!merged) throw new Error("the crowns of the greenhouse do not fit into one geometry");
    list.forEach((g) => g.dispose());
    own.push(merged);
    group.add(new THREE.Mesh(merged, held.plant("leaf")));
  }
  return {
    object: group,
    release() {
      meshes.forEach((m) => m.dispose());
      own.forEach((g) => g.dispose());
      held.give();
    },
  };
}

/** flat leaf planes (the vines), merged into one mesh: each is a plane of a picture, turned about the vertical, seen from both sides */
export function makeVines(planes: readonly Plane[]): Live {
  if (lookMode() === "new") return softVines(planes);
  const held = hold();
  const key: PlantKey = "vine";
  const list = planes.map((p) => {
    const g = new THREE.PlaneGeometry(p.width, p.height);
    g.rotateY(p.turn);
    g.translate(p.x, p.y, p.z);
    return g;
  });
  const merged = mergeGeometries(list, false);
  if (!merged) throw new Error("the vines of the greenhouse do not fit into one geometry");
  list.forEach((g) => g.dispose());
  const group = new THREE.Group();
  group.add(new THREE.Mesh(merged, held.plant(key)));
  return {
    object: group,
    release() {
      merged.dispose();
      held.give();
    },
  };
}

/* ---------- the small round things on the ground and on the tables ---------- */

/** the tea table: a post and a round top of wood, two cups of cream on it */
export function makeTeaTable(x: number): Live {
  const held = hold();
  const wood = held.lib.material(MAT.wood);
  const cream = held.lib.material(MAT.cream);
  return assemble(held, (add) => {
    add(wood, cylinder(0.14, 0.9, 0.14, 8, x, 0, 0));
    add(wood, cylinder(0.8, 0.08, 0.8, 14, x, 0.9, 0));
    add(cream, cylinder(0.14, 0.2, 0.12, 8, x - 0.2, 0.98, 0.2));
    add(cream, cylinder(0.1, 0.12, 0.1, 8, x + 0.25, 0.98, -0.2));
  });
}

/** the copper kettle on the work table */
export function makeKettle(x: number, y: number, z: number): Live {
  const held = hold();
  const copper = held.lib.material(MAT.copper);
  return assemble(held, (add) => add(copper, cylinder(0.2, 0.36, 0.2, 10, x, y, z)));
}

/** the glass bell over the flower that is found, a gold knob on its top; it is glass, no body, and it stands inside the footprint of the pedestal */
export function makeBell(x: number, y: number, z: number): Live {
  const held = hold();
  const glass = held.lib.keep(new THREE.MeshPhongMaterial({ color: raw(C.BELL), transparent: true, opacity: 0.28, shininess: 200, specular: raw(WHITE) }));
  const gold = held.lib.material(M.goldPlain);
  return assemble(held, (add) => {
    const bell = new THREE.CylinderGeometry(0.34, 0.34, 0.9, 12);
    bell.translate(x, y + 0.45, z);
    add(glass, bell);
    const knob = new THREE.SphereGeometry(0.07, 8, 6);
    knob.translate(x, y + 0.96, z);
    add(gold, knob);
  });
}

/** the sundial: a stone plate, a gold disc on it, twelve ticks round the edge, every third of them shining, and a shine that grows by night */
export function makeSundial(x: number, y: number, z: number): Live {
  const held = hold();
  const stone = held.lib.material(M.stone);
  const gold = held.lib.material(M.goldPlain);
  const iron = held.lib.material(M.iron);
  const shine = held.lib.material(MAT.flowerGlow);
  let seen = Number.NaN;
  return assemble(
    held,
    (add) => {
      add(stone, cylinder(0.6, 0.1, 0.6, 14, x, y, z));
      add(gold, cylinder(0.5, 0.02, 0.5, 14, x, y + 0.103, z));
      for (let k = 0; k < 12; k++) {
        const an = (k / 12) * 6.283;
        const tick = new THREE.BoxGeometry(0.05, 0.03, 0.12);
        tick.rotateY(-an + Math.PI / 2);
        tick.translate(x + Math.cos(an) * 0.4, y + 0.135, z + Math.sin(an) * 0.4);
        add(k % 3 ? iron : shine, tick);
      }
    },
    (tick) => {
      if (tick.night === seen) return false;
      seen = tick.night;
      for (const g of held.lib.glows) g.material.emissiveIntensity = g.base * (1 + NIGHT_GLOW * tick.night);
      return true;
    },
  );
}
