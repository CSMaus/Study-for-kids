import * as THREE from "three";
import { M } from "../../kit/materials";
import { Library, raw } from "../../kit/library";
import * as C from "./palette";
import { MAT, SKY, TRACE, paintSky, paintTrace } from "./pictures";
import { data, RADIUS, RIM, TOWER } from "./data";
import { deepOutlook } from "../../kit/outlook";
import { createSurround, type Surround } from "../../surround/surround";
import { SPOTS } from "../../surround/spots";

/**
 * the things of the nest that are not boxes: the round floor and the trunk of the tower, the straw, the roof of the little tower, the marks of fire and claws, the
 * crystal and the two gems, the barrels, the trough with its bucket, the sky round the tower, the ground and the village far below. the room's builder cannot
 * name round things, so each is made here when the room is drawn. what they are drawn with is held by a library of the nest's own, one for the page (the textures
 * are painted once, by name, as the kit's are).
 */

const lib = new Library(4);
const ARC = Math.PI / 2;
const SEGMENTS = 64;

const geometries = new Map<string, THREE.BufferGeometry>();
function geometry(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geometries.get(key);
  if (!g) {
    g = make();
    geometries.set(key, g);
  }
  return g;
}

const basic = (o: THREE.MeshBasicMaterialParameters): THREE.MeshBasicMaterial => lib.keep(new THREE.MeshBasicMaterial(o));

/** the floor: one round plate of large slabs (a pattern of 14 by 14 over the whole disc) */
export function makeFloor(): THREE.Object3D {
  const m = new THREE.Mesh(geometry("floor", () => new THREE.CircleGeometry(RADIUS + 1.3, SEGMENTS)), lib.repeated(MAT.flag, 14, 14));
  m.rotation.x = -ARC;
  return m;
}

/** the trunk of the tower goes down from the floor, seen from outside only */
export function makeTrunk(): THREE.Object3D {
  const m = new THREE.Mesh(geometry("trunk", () => new THREE.CylinderGeometry(RADIUS + 1.3, RADIUS + 1.3, 60.3, 56, 1, true)), lib.repeated(M.stone, 36, 22));
  m.position.y = -30.17;
  return m;
}

/** the straw of the nest: an oval a little inside the rim */
export function makeStraw(): THREE.Object3D {
  const m = new THREE.Mesh(geometry("straw", () => new THREE.CircleGeometry(1, 48)), lib.repeated(MAT.straw, 9, 8));
  m.rotation.x = -ARC;
  m.scale.set(RIM.rx - 0.6, RIM.rz - 0.6, 1);
  m.position.set(RIM.x, 0.04, 0);
  return m;
}

/** the roof and the finial of the little tower */
export function makeRoof(): THREE.Object3D {
  const g = new THREE.Group();
  const roof = new THREE.Mesh(geometry("roof", () => new THREE.ConeGeometry(3.9, 3.4, 4)), lib.material(MAT.roof));
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1, 1, 0.82);
  roof.position.set(TOWER.x, 7.8, TOWER.z);
  const fin = new THREE.Mesh(geometry("fin", () => new THREE.OctahedronGeometry(0.3)), lib.material(M.goldPlain));
  fin.position.set(TOWER.x, 9.7, TOWER.z);
  g.add(roof, fin);
  return g;
}

/** the soot and the claw marks at the gap: a picture on the floor, drawn over it and lighting nothing */
export function makeTrace(): THREE.Object3D {
  const map = lib.picture(TRACE.id, TRACE.size, TRACE.size, paintTrace, { clamp: true, smooth: true, mipmaps: false });
  const m = new THREE.Mesh(geometry("trace", () => new THREE.PlaneGeometry(9, 9)), basic({ map, transparent: true, depthWrite: false }));
  m.rotation.x = -ARC;
  m.position.set(22, 0.02, 0);
  return m;
}

/** the crystal over the pedestal: it shines and turns (the room turns it) */
export function makeCrystal(): THREE.Object3D {
  const m = new THREE.Mesh(geometry("crystal", () => new THREE.OctahedronGeometry(0.5)), lib.material(MAT.ember));
  m.scale.set(1, 1.5, 1);
  m.position.set(20.6, 2.2, 11.6);
  return m;
}

/** two gems lying in the gleam: one pink and one blue, both shining */
export function makeGems(): THREE.Object3D {
  const g = new THREE.Group();
  const spot: readonly (readonly [number, number, THREE.Material])[] = [
    [-0.9, 0.2, lib.material(M.pinkGlow)],
    [0.9, -0.9, lib.material(M.crystal)],
  ];
  for (const [x, z, m] of spot) {
    const gem = new THREE.Mesh(geometry("gem", () => new THREE.OctahedronGeometry(0.26)), m);
    gem.position.set(4 + x, 0.3, -11.8 + z);
    gem.rotation.set(0.5, 0.7, 0.2);
    g.add(gem);
  }
  return g;
}

const torus = (r: number, tube: number, a: number, b: number, mat: THREE.Material, y: number, x = 0, z = 0, arc = Math.PI * 2): THREE.Mesh => {
  const m = new THREE.Mesh(geometry(`torus.${r}.${tube}.${a}.${b}.${arc}`, () => new THREE.TorusGeometry(r, tube, a, b, arc)), mat);
  m.rotation.x = ARC;
  m.position.set(x, y, z);
  return m;
};

const cylinder = (mat: THREE.Material, rt: number, rb: number, h: number, y: number, x: number, z: number, segments: number): THREE.Mesh => {
  const m = new THREE.Mesh(geometry(`cylinder.${rt}.${rb}.${h}.${segments}`, () => new THREE.CylinderGeometry(rt, rb, h, segments)), mat);
  m.position.set(x, y + h / 2, z);
  return m;
};

/** a barrel: staves, a belly, two iron hoops and a lid */
export function makeBarrel(x: number, z: number): THREE.Object3D {
  const g = new THREE.Group();
  const stave = lib.repeated(MAT.stave, 4, 1);
  const body = new THREE.Mesh(geometry("barrel", () => new THREE.CylinderGeometry(0.74, 0.74, 1.9, 14)), stave);
  body.position.set(x, 0.95, z);
  const belly = new THREE.Mesh(geometry("belly", () => new THREE.CylinderGeometry(0.84, 0.84, 0.9, 14)), stave);
  belly.position.set(x, 0.95, z);
  g.add(body, belly);
  for (const y of [0.3, 1.6]) g.add(torus(0.78, 0.05, 5, 18, lib.material(M.iron), y, x, z));
  const lid = new THREE.Mesh(geometry("lid", () => new THREE.CylinderGeometry(0.66, 0.66, 0.04, 14)), lib.material(MAT.crate));
  lid.position.set(x, 1.9, z);
  g.add(lid);
  return g;
}

const trough = { x: 20.6, z: -4.8 };

/** the trough: a stone plate, a fluted foot, a wide bowl with a stone lip and two gold rings, the water with its ripples, and the wooden bucket by it */
export function makeTrough(): THREE.Object3D {
  const g = new THREE.Group();
  const { x, z } = trough;
  const stone = lib.material(M.stone);
  const gold = lib.material(M.goldPlain);
  g.add(cylinder(stone, 2.9, 2.9, 0.22, 0, x, z, 8));
  g.add(cylinder(lib.repeated(M.flute, 10, 1), 1.5, 1.9, 0.5, 0.22, x, z, 24));
  g.add(cylinder(stone, 2.6, 1.5, 0.7, 0.72, x, z, 24));
  g.add(torus(2.5, 0.17, 6, 32, stone, 1.46, x, z));
  const upper = torus(2.66, 0.07, 6, 32, gold, 1.52, x, z);
  upper.scale.setScalar(1.015);
  g.add(upper);
  g.add(torus(1.92, 0.06, 6, 28, gold, 0.72, x, z));
  g.add(cylinder(lib.material(MAT.water), 2.4, 2.4, 0.05, 1.43, x, z, 24));
  const ring = basic({ color: raw(C.RING_MARK), transparent: true, opacity: 0.45 });
  for (const [r, dx, dz] of [
    [0.7, 0.2, -0.3],
    [1.4, -0.3, 0.2],
  ])
    g.add(torus(r, 0.03, 4, 24, ring, 1.49, x + dx, z + dz));
  const bx = x + 1.2;
  const bz = z - 3.4;
  g.add(cylinder(lib.material(MAT.stave), 0.52, 0.44, 0.8, 0, bx, bz, 12));
  g.add(cylinder(lib.material(MAT.water), 0.44, 0.44, 0.03, 0.7, bx, bz, 12));
  for (const y of [0.15, 0.62]) g.add(torus(0.5, 0.035, 4, 14, lib.material(M.iron), y, bx, bz));
  const handle = new THREE.Mesh(geometry("handle", () => new THREE.TorusGeometry(0.46, 0.03, 4, 14, Math.PI)), lib.material(M.iron));
  handle.position.set(bx, 0.8, bz);
  g.add(handle);
  return g;
}
export const TROUGH = trough;

/** the hemisphere light of the nest, which the driver sets by the evening */
export function makeHemisphere(): THREE.HemisphereLight {
  return new THREE.HemisphereLight(raw(C.HEMI_SKY), raw(C.HEMI_GROUND), 0);
}

/* ---------- the sky round the tower, the ground far below, the village ---------- */

export type Around = { update(eve: number): void };

/**
 * the four openings of the deep view: at the edge of the grid (28 from the middle), each a little longer than the side so that two meet with no seam, from far below the floor to far above it. an
 * opening is hidden by whatever of the room is in front of it (the parapet, the little tower), so it may be tall
 */
const EDGE = 28;
const OPEN_BELOW = -90;
const OPEN_ABOVE = 130;
const OPENINGS: readonly { axis: "x" | "z"; pos: number; dir: 1 | -1; faces: "n" | "e" | "s" | "w"; length: number }[] = [
  { axis: "z", pos: EDGE, dir: -1, faces: "s", length: 2 * EDGE + 1 },
  { axis: "z", pos: -EDGE, dir: 1, faces: "n", length: 2 * EDGE + 1 },
  { axis: "x", pos: EDGE, dir: -1, faces: "e", length: 2 * EDGE + 1 },
  { axis: "x", pos: -EDGE, dir: 1, faces: "w", length: 2 * EDGE + 1 },
];
const GROUND_RADIUS = 420;
const GROUND_UNDER = 0.3;
let own: Surround | null = null;
const NO_CAMERA = new THREE.PerspectiveCamera();
const NIGHT_SKY_ORDER = 1;

/** the deep views of the four openings made ahead, a part at each step, while the nest is made ahead of time with the walk's outlook lent (kit/realize.ts) */
export function* warmAround(): Generator<void, void, void> {
  for (const side of OPENINGS) {
    const deep = deepOutlook();
    if (!deep?.warm) return;
    yield* deep.warm("nest", side.faces, data.grid);
  }
}

/**
 * the sky as two cylinders (the night one fades in with the evening), and the castle's deep view all round (surround/): the court, the wood and the village far below
 */
export function makeAround(into: { around: Around | null }): THREE.Object3D {
  const g = new THREE.Group();
  const skyMaterials: THREE.MeshBasicMaterial[] = [];
  [false, true].forEach((night, i) => {
    const map = lib.picture(`nest.sky.${night ? "night" : "day"}`, SKY.width, SKY.height, (r) => paintSky(r, night), { clamp: false, mipmaps: false });
    const geo = new THREE.CylinderGeometry(120 - i, 120 - i, 200, 48, 1, true);
    const uv = geo.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * 3);
    lib.keep(geo);
    const m = lib.keep(new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, depthWrite: false, transparent: night, opacity: night ? 0 : 1 }));
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.y = 10;
    mesh.renderOrder = -10 + i;
    g.add(mesh);
    skyMaterials.push(m);
  });
  // in the walk the view all round is the castle's deep one (surround/): four openings in the sides of the grid, each looking to its side of the world, and the court, the wood and the village
  // lie far below in their places. the sky of the stub stays behind them, in the seams where two openings meet; the ground and the stub's village are not made
  // the nest is not walked into, so it is shown by the galleries and the dragon's page, which give no deep outlook: it makes the castle's own for itself (its views, made once, are the castle's)
  const deep = deepOutlook() ?? (own ??= createSurround(lib)).outlook;
  for (const side of OPENINGS) {
    const half = side.length / 2;
    g.add(
      deep.view(
        { axis: side.axis, pos: side.pos, dir: side.dir, centre: 0, sill: OPEN_BELOW, size: [side.length, OPEN_ABOVE - OPEN_BELOW], shift: 0, faces: side.faces, room: "nest", grid: data.grid },
        [
          [-half, 0],
          [-half, OPEN_ABOVE - OPEN_BELOW],
          [half, OPEN_ABOVE - OPEN_BELOW],
          [half, 0],
        ],
      ),
    );
  }
  // the ground under the tower, for one who looks from outside the openings (from above, or from afar over the flights): a wide disc at the level of the castle's ground, a little under it
  const dayGround = raw(C.GROUND_DAY);
  const eveGround = raw(C.GROUND_EVE);
  const groundMaterial = basic({ color: raw(C.GROUND_DAY) });
  const disc = new THREE.Mesh(geometry("ground", () => new THREE.CircleGeometry(GROUND_RADIUS, 64)), groundMaterial);
  disc.rotation.x = -ARC;
  disc.position.y = -SPOTS.nest.floor * (SPOTS.nest.scale ?? 1) - GROUND_UNDER;
  g.add(disc);
  into.around = {
    update(eve) {
      skyMaterials[NIGHT_SKY_ORDER].opacity = eve;
      groundMaterial.color.copy(dayGround).lerp(eveGround, eve);
      // the walk's surround is told the night by the walk; the nest's own, by the nest
      if (deep === own?.outlook) deep.update({ time: 0, dt: 0, still: true, night: eve }, NO_CAMERA, eve);
    },
  };
  return g;
}
