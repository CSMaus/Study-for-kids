import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Tick } from "@/world/guest";
import { M } from "../../kit/materials";
import type { Live } from "../../types";
import { TABLE as TABLE_AT } from "./data";
import { BARREL, BARRELS, CATS, CAULDRON, CLOTH_REPEAT, CLOTH_SIZE, CLOTH_Y, FIRE, KETTLE, LID, PAN_HANDLE, PAN_LINE, PAN_THICK, PAN_Z, PANS, PIE, PIE_CAKE, PIE_HONEY, PIE_STAR, PIE_STARS, POT, RING, SOUP, SPOON, SPOUT, type Cylinder } from "./layout";
import { MAT } from "./pictures";
import { hold, type Held } from "./session";

/**
 * the things of the kitchen that are not boxes: the cauldron with its soup, the pot and the kettle on the plate of the stove, the three tongues of the fire
 * that breathe, the pans on the rail, the two barrels, the three cats, the iron ring of the chandelier, the cloth of the big table, the pie. the builder cannot
 * name round things or turned ones, so each is made here when the room is drawn. what has many parts is merged by material, so a thing is a few draws, not forty.
 * every one of them is a `Live`: it gives back what it made when the room is left.
 */

type Add = (mat: THREE.Material, geo: THREE.BufferGeometry) => void;

/** a Live made of geometries given by material: the ones of one material are merged into one mesh */
function assemble(held: Held, fill: (add: Add) => void, frame?: (tick: Tick) => boolean): Live {
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  fill((mat, geo) => byMaterial.set(mat, [...(byMaterial.get(mat) ?? []), geo]));
  const group = new THREE.Group();
  const made: THREE.BufferGeometry[] = [];
  for (const [mat, list] of byMaterial) {
    const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
    if (!merged) throw new Error("the parts of the kitchen do not fit into one geometry");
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

/** a cylinder as the prototype's `cyl` makes it: the foot at y, the radius at the foot r, the radius at the top rTop, h high */
function cylinderOf(c: Cylinder): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(c.rTop, c.r, c.h, c.segments);
  g.translate(c.x, c.y + c.h / 2, c.z);
  return g;
}

/** a bar between two points, `thick` across (the prototype's `bar`) */
function barOf(from: readonly [number, number, number], to: readonly [number, number, number], thick: number): THREE.BufferGeometry {
  const a = new THREE.Vector3(...from);
  const d = new THREE.Vector3(...to).sub(a);
  const g = new THREE.BoxGeometry(thick, d.length(), thick);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  g.translate(a.x + d.x / 2, a.y + d.y / 2, a.z + d.z / 2);
  return g;
}

/** a box of this size with the middle of its foot at (x, y, z), turned about the vertical */
function boxOf(size: readonly [number, number, number], x: number, y: number, z: number, turn = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(size[0], size[1], size[2]);
  g.translate(0, size[1] / 2, 0);
  g.rotateY(turn);
  g.translate(x, y, z);
  return g;
}

/* ---------- the cookware on the stove ---------- */

export function makeCookware(): Live {
  const held = hold();
  const iron = held.lib.material(M.iron);
  const copper = held.lib.material(MAT.copper);
  const soup = held.lib.material(MAT.carrot);
  const wood = held.lib.material(MAT.wood);
  return assemble(held, (add) => {
    add(iron, cylinderOf(CAULDRON));
    add(soup, cylinderOf(SOUP));
    add(copper, cylinderOf(POT));
    add(copper, cylinderOf(KETTLE));
    add(copper, cylinderOf(LID));
    add(copper, barOf(SPOUT.from, SPOUT.to, SPOUT.thick));
    add(wood, barOf(SPOON.from, SPOON.to, SPOON.thick));
  });
}

/* ---------- the fire in the stove: three tongues of three colours that breathe slowly ---------- */

const BREATH = 0.08;

export function makeFire(): Live {
  const held = hold();
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const tongues = FIRE.map((t) => {
    const geo = new THREE.BoxGeometry(t.size[0], t.size[1], t.size[2]);
    geo.translate(0, t.size[1] / 2, 0);
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, held.lib.material(t.mat));
    // a tongue grows and shrinks by its scale: the bounds it is culled by go with the scale, so it never goes out while seen
    mesh.position.set(t.at[0], t.at[1], t.at[2]);
    group.add(mesh);
    return { mesh, rate: t.rate, phase: t.phase };
  });
  let still = true;
  const frame = (tick: Tick): boolean => {
    // the fire is laid a little higher or lower over its foot, slowly; when the clock stands or the motion is to be less it keeps its quiet height
    if (tick.still) {
      if (!still) for (const t of tongues) t.mesh.scale.y = 1;
      still = true;
      return false;
    }
    still = false;
    for (const t of tongues) t.mesh.scale.y = 1 + BREATH * Math.sin(tick.time * t.rate + t.phase);
    return true;
  };
  return {
    object: group,
    frame,
    release() {
      geometries.forEach((g) => g.dispose());
      held.give();
    },
  };
}

/* ---------- the pans on the rail ---------- */

export function makePans(): Live {
  const held = hold();
  const copper = held.lib.material(MAT.copper);
  return assemble(held, (add) => {
    for (const [x, r] of PANS) {
      const disc = new THREE.CylinderGeometry(r, r, PAN_THICK, 14);
      disc.rotateX(Math.PI / 2);
      disc.translate(x, PAN_LINE - r, PAN_Z);
      add(copper, disc);
      add(copper, boxOf([PAN_HANDLE.wide, PAN_HANDLE.tall, PAN_HANDLE.deep], x, PAN_HANDLE.y - PAN_HANDLE.tall / 2, PAN_Z));
    }
  });
}

/* ---------- the barrels ---------- */

export function makeBarrels(): Live {
  const held = hold();
  const wood = held.lib.material(MAT.wood);
  const iron = held.lib.material(M.iron);
  const lid = held.lib.material(MAT.top);
  return assemble(held, (add) => {
    for (const [x, z] of BARRELS) {
      const { half, segments } = BARREL;
      add(wood, cylinderOf({ x, y: 0, z, r: BARREL.lowerR, h: half, rTop: BARREL.lowerTop, segments }));
      add(wood, cylinderOf({ x, y: half, z, r: BARREL.upperR, h: half, rTop: BARREL.upperTop, segments }));
      for (const y of BARREL.hoopHeights) {
        const r = y === half ? BARREL.hoopWide : BARREL.hoop;
        add(iron, cylinderOf({ x, y: y - BARREL.hoopLower, z, r, h: BARREL.hoopTall, rTop: r, segments }));
      }
      add(lid, cylinderOf({ x, y: BARREL.lidAt, z, r: BARREL.lid, h: BARREL.lidTall, rTop: BARREL.lid, segments }));
    }
  });
}

/* ---------- the cats ---------- */

type Piece = { coat: "body" | "pink" | "dark"; at: readonly [number, number, number]; size: readonly [number, number, number] };

/** the boxes of a cat, as the prototype's `cat` places them: the middle of each box, in the cat's own frame (it looks along +x), its feet at y = 0 */
function catPieces(sits: boolean): Piece[] {
  const out: Piece[] = [];
  const put = (coat: Piece["coat"], px: number, py: number, pz: number, sx: number, sy: number, sz: number) => out.push({ coat, at: [px, py, pz], size: [sx, sy, sz] });
  let hx: number;
  let hy: number;
  if (sits) {
    put("body", 0, 0.25, 0, 0.36, 0.5, 0.4);
    put("body", 0.16, 0.1, -0.12, 0.1, 0.2, 0.1);
    put("body", 0.16, 0.1, 0.12, 0.1, 0.2, 0.1);
    hx = 0.12;
    hy = 0.665;
    put("body", -0.3, 0.06, 0.12, 0.3, 0.1, 0.1);
  } else {
    put("body", 0, 0.18, 0, 0.7, 0.36, 0.44);
    hx = 0.47;
    hy = 0.36;
    put("body", -0.42, 0.08, 0.14, 0.3, 0.1, 0.1);
    put("body", -0.56, 0.14, 0.14, 0.1, 0.2, 0.1);
  }
  put("body", hx, hy, 0, 0.3, 0.3, 0.34);
  for (const e of [-0.11, 0.11]) {
    put("body", hx, hy + 0.2, e, 0.1, 0.1, 0.08);
    put("pink", hx + 0.052, hy + 0.19, e, 0.01, 0.06, 0.05);
    put("dark", hx + 0.152, hy + 0.03, e * 0.8, 0.01, 0.05, 0.05);
  }
  put("pink", hx + 0.152, hy - 0.05, 0, 0.01, 0.04, 0.06);
  return out;
}

export function makeCats(): Live {
  const held = hold();
  const coats = { white: held.lib.material(M.white), cream: held.lib.material(MAT.cream), pink: held.lib.material(M.pink), dark: held.lib.material(M.dark) } as const;
  return assemble(held, (add) => {
    for (const cat of CATS) {
      for (const p of catPieces(cat.sits)) {
        const g = new THREE.BoxGeometry(p.size[0], p.size[1], p.size[2]);
        g.translate(p.at[0], p.at[1], p.at[2]);
        g.rotateY(cat.turn);
        g.translate(cat.x, cat.y, cat.z);
        add(p.coat === "body" ? coats[cat.coat] : coats[p.coat], g);
      }
    }
  });
}

/* ---------- the set: the ring of the chandelier, the cloth of the big table ---------- */

export function makeRing(): Live {
  const held = hold();
  return assemble(held, (add) => {
    const ring = new THREE.TorusGeometry(RING.r, RING.tube, RING.radial, RING.tubular);
    ring.rotateX(Math.PI / 2);
    ring.translate(TABLE_AT.x, RING.y, TABLE_AT.z);
    add(held.lib.material(M.iron), ring);
  });
}

export function makeCloth(): Live {
  const held = hold();
  return assemble(held, (add) => {
    const plane = new THREE.PlaneGeometry(CLOTH_SIZE[0], CLOTH_SIZE[1]);
    const uv = plane.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * CLOTH_REPEAT);
    plane.rotateX(-Math.PI / 2);
    plane.translate(TABLE_AT.x, CLOTH_Y, TABLE_AT.z);
    add(held.lib.material(MAT.cloth), plane);
  });
}

/* ---------- the finds: the pie with its honey and its four stars ---------- */

export function makePie(): Live {
  const held = hold();
  const bread = held.lib.material(MAT.bread);
  const honey = held.lib.material(MAT.honey);
  const jam = held.lib.material(MAT.jam);
  return assemble(held, (add) => {
    add(bread, cylinderOf(PIE_CAKE));
    add(honey, cylinderOf(PIE_HONEY));
    for (const [dx, dz] of PIE_STARS) add(jam, boxOf(PIE_STAR.size, PIE.x + dx, PIE_STAR.y - PIE_STAR.size[1] / 2, PIE.z + dz, PIE_STAR.turn));
  });
}
