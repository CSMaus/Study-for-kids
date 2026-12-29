import * as THREE from "three";
import { meadowGround } from "@/look/meadow";
import { lookMode } from "@/look/mode";
import { faceMaterial,faceTexture } from "@/world/faces";
import { faceTextures, type MaterialId } from "@/world/materials";
import { WHITE } from "@/world/palette";
import { Holding } from "@/world/shared";

/**
 * the materials of the site. what is a whole block of the world (the trunks and leaves of the trees, the tiles of the path) has the world's own textures and materials, taken from the one
 * shelf of the page (world/faces.ts), so the little wood is of the village's kinds. what is a long thin box (the kerb, the pegs, the beam, the bench) is one plain colour: a texture
 * on a box is stretched over the whole of its face, and a stone one block wide on a kerb eight blocks long would be a smear. all are Lambert's, as the world's are.
 */

/** the order three.js gives a box's faces in, and the order a sided box has them in: the four sides together, then the top, then the bottom */
const SIDED_ORDER = [0, 1, 4, 5, 2, 3] as const;

/**
 * a box whose faces are drawn in three groups, not six: the four sides (one material), the top and the bottom. three.js draws a box with an array of materials once for each group, and the world's
 * box has the same material on four of its faces; this one draws the same picture in half the calls. its materials are `faces(id)`: side, top, bottom.
 */
export function sidedBox(width: number, height: number, depth: number): THREE.BoxGeometry {
  const box = new THREE.BoxGeometry(width, height, depth);
  const index = box.getIndex() as THREE.BufferAttribute;
  const reordered = new Uint16Array(index.count);
  SIDED_ORDER.forEach((face, slot) => reordered.set(index.array.subarray(face * 6, face * 6 + 6), slot * 6));
  box.setIndex(new THREE.BufferAttribute(reordered, 1));
  box.clearGroups();
  box.addGroup(0, 24, 0);
  box.addGroup(24, 6, 1);
  box.addGroup(30, 6, 2);
  return box;
}

export type SiteMaterials = {
  /** the three materials of a sided box (`sidedBox`) of the world's material: the four sides, the top, the bottom */
  faces(id: MaterialId): THREE.Material[];
  /** the lawn: the world's grass laid over `w` by `h` blocks, its pattern going on from the platform's (the edges of the plane are between whole numbers, as the tiles' are) */
  lawn(w: number, h: number): THREE.MeshLambertMaterial;
  /** one plain colour, one material for a colour */
  plain(colour: number): THREE.MeshLambertMaterial;
  /** a plain material whose colour is on every instance (the pixels of the sign, the flowers' heads, the blades) */
  tinted(): THREE.MeshLambertMaterial;
  /** a lantern's bulb: it has its own light, a little by day and more by night */
  bulb: THREE.MeshLambertMaterial;
  dispose(): void;
};

export function createMaterials(colours: { bulb: number; shine: number }, anisotropy = 4): SiteMaterials {
  const holding = new Holding();
  const made: THREE.Material[] = [];
  const keep = <T extends THREE.Material>(m: T): T => {
    made.push(m);
    return m;
  };
  const get = (id: string): THREE.MeshLambertMaterial => faceMaterial(holding, id, anisotropy);
  const sets = new Map<MaterialId, THREE.Material[]>();
  const plains = new Map<number, THREE.MeshLambertMaterial>();
  const lawns: THREE.Texture[] = [];
  let tint: THREE.MeshLambertMaterial | null = null;
  const bulb = keep(new THREE.MeshLambertMaterial({ color: new THREE.Color(colours.bulb), emissive: new THREE.Color(colours.shine), emissiveIntensity: 0 }));
  return {
    faces(id) {
      let list = sets.get(id);
      if (!list) {
        const f = faceTextures(id);
        const side = get(f.side);
        list = [side, get(f.top), get(f.bottom)];
        sets.set(id, list);
      }
      return list;
    },
    lawn(w, h) {
      // (the new look has one meadow for the whole ground: src/look/meadow.ts)
      const meadow = lookMode() === "new" ? meadowGround() : null;
      if (meadow) return keep(meadow);
      // the texture is the world's own grass, repeated; each lawn has its own copy of it, so its repeat is its own
      const t = faceTexture(holding, "grass.top", anisotropy).clone();
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(w, h);
      t.needsUpdate = true;
      lawns.push(t);
      return keep(new THREE.MeshLambertMaterial({ map: t }));
    },
    plain(colour) {
      let m = plains.get(colour);
      if (!m) {
        m = keep(new THREE.MeshLambertMaterial({ color: new THREE.Color(colour) }));
        plains.set(colour, m);
      }
      return m;
    },
    tinted() {
      tint ??= keep(new THREE.MeshLambertMaterial({ color: new THREE.Color(WHITE) }));
      return tint;
    },
    bulb,
    dispose() {
      made.forEach((m) => m.dispose());
      lawns.forEach((t) => t.dispose());
      holding.release();
      sets.clear();
      plains.clear();
      made.length = 0;
    },
  };
}
