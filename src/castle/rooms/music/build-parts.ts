import * as THREE from "three";
import { dataTexture, raw } from "../../kit/library";
import { paintTexture } from "../../kit/paint";
import { GOLD_PLAIN, GOLD_SPECULAR, RED_DARK, SPECULAR_DIM } from "../../palette";
import type { Body, Live, Vec3 } from "../../types";
import * as C from "./palette";
import { TEXTURES } from "./pictures";

/**
 * the things of the music room that the builder has no word for, because they are tilted, turned a quarter of the way, or hang still while the kit's cloth
 * sways: the lid of the grand piano propped up on its stick, the two music stands with their slanted rests, the drum (two squares laid one across the other
 * to make an eight-sided drum), and the tapestry with the lyre. each makes what it draws with and frees it when the room goes.
 */

/** the lid of the piano: where its hinge is (on the east edge of the body, above its top), how far it is tilted about z, and the pieces of it */
export const LID = {
  hinge: [-3, 1.9, 0] as Vec3,
  tilt: -0.5,
  thick: 0.07,
  edge: [0.04, 0.09] as const,
  /** the z of the middle of each piece, how deep it is across z, and how long it reaches from the hinge to the west */
  pieces: [[-3.9, 1, 3], [-4.8, 0.8, 2.4], [-5.55, 0.7, 1.8], [-6.15, 0.5, 1.2]] as const,
};
/** the tilted lid is kept in the box it fills: above the head of a walker, resting on the top of the piano */
export const LID_BODY: Body = { shape: "box", min: [-5.67, 1.86, -6.41], max: [-2.98, 3.39, -3.39] };

/** a music stand's rest: its middle's height, how far it is tilted about x, and its sheet and its lip */
export const STAND = { height: 2.3, tilt: -0.35, plate: [0.8, 0.56, 0.04] as Vec3, sheet: [0.6, 0.44, 0.02] as Vec3, sheetAt: 0.035, lip: [0.84, 0.05, 0.12] as Vec3, lipAt: [-0.28, 0.05] as const };
/** the box a tilted rest fills, from the middle of its pole: across x, up from the middle's height, along z */
export const STAND_BODY = { across: 0.42, down: 0.29, up: 0.28, back: 0.12, front: 0.21 } as const;

/** the drum: its size, the height of its middle, the rims and the skin, the feet */
export const DRUM = {
  body: [1.3, 0.95, 1.3] as Vec3,
  middle: 0.6,
  rim: [1.36, 0.08, 1.36] as Vec3,
  rimsAt: [0.14, 1.06] as const,
  skin: [1.22, 0.04, 1.22] as Vec3,
  skinAt: 1.1,
  foot: [0.12, 0.14, 0.12] as Vec3,
  feet: [[-0.3, -0.3], [0.3, -0.3], [0, 0.36]] as const,
  turns: [0, Math.PI / 4] as const,
  /** the round body the drum is for the walker: the circle round the corners of its two squares, a little in */
  radius: 0.9,
  height: 1.1,
};

/** the tapestry: the size of the cloth, how high its foot is, and its shininess */
export const CLOTH = { width: 1.6, height: 3.7, foot: 3.68, shininess: 14, alphaTest: 0.5 } as const;

const gold = (): THREE.MeshPhongMaterial => new THREE.MeshPhongMaterial({ color: raw(GOLD_PLAIN), shininess: 90, specular: raw(GOLD_SPECULAR) });

/** a box of the given size at a place, turned about the vertical or not, put into a group */
function put(group: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material, size: Vec3, at: Vec3, turn = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.scale.set(...size);
  mesh.position.set(...at);
  mesh.rotation.y = turn;
  group.add(mesh);
  return mesh;
}

/** what a part frees when the room goes */
const freeing = (...things: { dispose(): void }[]) => (): void => {
  for (const t of things) t.dispose();
};

/** the lid of the piano, black lacquer with a gold edge on each piece, tilted about its hinge */
export function makeLid(): Live {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const lacq = new THREE.MeshPhongMaterial({ color: raw(C.LACQ), shininess: 160, specular: raw(C.LACQ_SPECULAR) });
  const edge = gold();
  const pivot = new THREE.Group();
  pivot.position.set(...LID.hinge);
  pivot.rotation.z = LID.tilt;
  for (const [z, depth, length] of LID.pieces) {
    put(pivot, box, lacq, [length, LID.thick, depth], [-length / 2, 0, z]);
    put(pivot, box, edge, [LID.edge[0], LID.edge[1], depth], [-length, 0, z]);
  }
  return { object: pivot, release: freeing(box, lacq, edge) };
}

/** a music stand's rest at (x, z) on the pole's top: a gold plate with a sheet on it and a lip below, tilted back */
export function makeRest(x: number, z: number): Live {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const plate = gold();
  const paper = new THREE.MeshPhongMaterial({ color: raw(C.CREAM), shininess: 10, specular: raw(SPECULAR_DIM) });
  const pivot = new THREE.Group();
  pivot.position.set(x, STAND.height, z);
  pivot.rotation.x = STAND.tilt;
  put(pivot, box, plate, STAND.plate, [0, 0, 0]);
  put(pivot, box, paper, STAND.sheet, [0, 0, STAND.sheetAt]);
  put(pivot, box, plate, STAND.lip, [0, STAND.lipAt[0], STAND.lipAt[1]]);
  return { object: pivot, release: freeing(box, plate, paper) };
}

/** the box the rest fills, for the walker */
export function restBody(x: number, z: number): Body {
  const s = STAND_BODY;
  return { shape: "box", min: [x - s.across, STAND.height - s.down, z - s.back], max: [x + s.across, STAND.height + s.up, z + s.front] };
}

/** the drum at (x, z): the dark red body made of two squares turned a quarter of a square from one another, gold rims, a cream skin, three feet */
export function makeDrum(x: number, z: number): Live {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const red = new THREE.MeshPhongMaterial({ color: raw(RED_DARK), specular: raw(SPECULAR_DIM) });
  const rim = gold();
  const skin = new THREE.MeshPhongMaterial({ color: raw(C.CREAM), shininess: 10, specular: raw(SPECULAR_DIM) });
  const group = new THREE.Group();
  for (const turn of DRUM.turns) {
    put(group, box, red, DRUM.body, [x, DRUM.middle, z], turn);
    for (const y of DRUM.rimsAt) put(group, box, rim, DRUM.rim, [x, y, z], turn);
    put(group, box, skin, DRUM.skin, [x, DRUM.skinAt, z], turn);
  }
  for (const [dx, dz] of DRUM.feet) put(group, box, rim, DRUM.foot, [x + dx, DRUM.foot[1] / 2, z + dz]);
  return { object: group, release: freeing(box, red, rim, skin) };
}

/** the tapestry of the lyre hung from its rod at (x, z) on a wall that faces +x: it hangs still (a tapestry on a side wall does not sway) */
export function makeTapestry(x: number, z: number): Live {
  const painted = paintTexture(TEXTURES.tapestry);
  const options = { clamp: true };
  const map = dataTexture(painted.color, painted.width, painted.height, options);
  const normal = painted.normal ? dataTexture(painted.normal, painted.width, painted.height, options) : null;
  const geometry = new THREE.PlaneGeometry(CLOTH.width, CLOTH.height);
  const material = new THREE.MeshPhongMaterial({ map, shininess: CLOTH.shininess, side: THREE.DoubleSide, alphaTest: CLOTH.alphaTest, specular: raw(SPECULAR_DIM) });
  if (normal) material.normalMap = normal;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.y = Math.PI / 2;
  mesh.position.set(x, CLOTH.foot + CLOTH.height / 2, z);
  return { object: mesh, release: freeing(geometry, material, map, ...(normal ? [normal] : [])) };
}
