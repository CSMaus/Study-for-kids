import * as THREE from "three";
import { TX } from "../../kit/textures";
import { paintTexture } from "../../kit/paint";
import { dataTexture } from "../../kit/library";
import type { TextureSpec } from "../../types";
import * as P from "../palette";
import type { MatId } from "./plan";
import { TEX } from "./textures";

/**
 * the materials of the castle seen from outside. the world draws with Lambert's light, and so does the prototype, so these are Lambert's too: a stone has its colour and the normal map of
 * its relief (thin), a plain colour has none, a lamp shines by itself and shines more by night. colours are written as the world writes its own (converted from sRGB); the textures
 * of colour are marked as colour and the normal maps are not. a name is one material, and all the blocks that have it are one drawing call.
 */

const ANISOTROPY = 4;

/** how much a lamp shines by day and how much more by night (the prototype: glass .08 + .95 night, a lamp .1 + 1.1 night, a pane .5 night) */
export const SHINE = {
  glass: { day: 0.08, night: 0.95 },
  glow: { day: 0.1, night: 1.1 },
  pane: { day: 0, night: 0.5 },
} as const;

/**
 * the materials that are one flat colour and nothing else (no texture, no shine, no see-through): a block of any of them is drawn with one white material and its own colour (an instance colour),
 * so all of them are one drawing call and not one each. the colours are the palette's, converted as a material converts them
 */
export const FLAT: Readonly<Partial<Record<MatId, number>>> = {
  butter: P.BUTTER,
  terracotta: P.TERRACOTTA,
  purple: P.PURPLE,
  straw: P.STRAW,
  gold: P.GOLD,
  red: P.RED,
  pink: P.PINK,
  white: P.WHITE,
  dark: P.DARK,
  stem: P.STEM,
  navy: P.NAVY,
  lawn: P.LAWN,
};

export type Shining = { material: THREE.MeshLambertMaterial; day: number; night: number };

export type Materials = {
  get(id: MatId): THREE.MeshLambertMaterial;
  /** the materials that shine by themselves, to be set once a frame from the night */
  shining: readonly Shining[];
  /** the materials that are drawn after the others (water, panes of glass) */
  transparent: readonly MatId[];
  dispose(): void;
};

const textured = (spec: TextureSpec) => {
  const painted = paintTexture(spec);
  const options = { anisotropy: ANISOTROPY };
  const map = dataTexture(painted.color, painted.width, painted.height, options);
  map.colorSpace = THREE.SRGBColorSpace;
  const normal = painted.normal ? dataTexture(painted.normal, painted.width, painted.height, options) : null;
  return { map, normal };
};

/** `water` is the material of a block of water that stands above the ground: the one water of the world outside (outer/water.ts), let go of by whoever made it */
export function createMaterials(water: THREE.MeshLambertMaterial): Materials {
  const owned: { dispose(): void }[] = [];
  const shining: Shining[] = [];
  const made = new Map<MatId, THREE.MeshLambertMaterial>();
  const plain = (color: number, o: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial({ color: new THREE.Color(color), ...o });
  const stone = (spec: TextureSpec, o: THREE.MeshLambertMaterialParameters = {}) => {
    const t = textured(spec);
    owned.push(t.map);
    if (t.normal) owned.push(t.normal);
    return new THREE.MeshLambertMaterial({ map: t.map, ...(t.normal ? { normalMap: t.normal } : {}), ...o });
  };
  const lamp = (c: { body: number; shine: number }) => {
    const m = plain(c.body, { emissive: new THREE.Color(c.shine), emissiveIntensity: SHINE.glow.day });
    shining.push({ material: m, ...SHINE.glow });
    return m;
  };
  const glowing = (m: THREE.MeshLambertMaterial, c: { day: number; night: number }) => {
    shining.push({ material: m, ...c });
    return m;
  };
  const table: Record<MatId, () => THREE.MeshLambertMaterial> = {
    wall: () => stone(TEX.wall),
    base: () => stone(TEX.base),
    trim: () => stone(TEX.trim),
    pave: () => stone(TEX.pave),
    roofBlue: () => stone(TEX.roofBlue),
    roofTeal: () => stone(TEX.roofTeal),
    wood: () => stone(TEX.wood),
    plank: () => stone(TEX.plank),
    log: () => stone(TEX.log),
    leaf: () => stone(TEX.leaf),
    leafPink: () => stone(TEX.leafPink),
    hedge: () => stone(TEX.hedge),
    glass: () => glowing(stone(TEX.glass, { emissive: new THREE.Color(P.GLASS.shine), emissiveIntensity: SHINE.glass.day }), SHINE.glass),
    pane: () => glowing(stone(TEX.pane, { transparent: true, opacity: 0.62, depthWrite: false, emissive: new THREE.Color(P.PANE.shine), emissiveIntensity: SHINE.pane.day }), SHINE.pane),
    door: () => stone(TX.door),
    // the flat colours: the material of each is the plain colour (the batch of flat blocks is the white one, below, with the colour of each block on it)
    butter: () => plain(P.BUTTER),
    terracotta: () => plain(P.TERRACOTTA),
    purple: () => plain(P.PURPLE),
    straw: () => plain(P.STRAW),
    gold: () => plain(P.GOLD),
    red: () => plain(P.RED),
    pink: () => plain(P.PINK),
    white: () => plain(P.WHITE),
    dark: () => plain(P.DARK),
    stem: () => plain(P.STEM),
    navy: () => plain(P.NAVY),
    lawn: () => plain(P.LAWN),
    water: () => water,
    glow: () => lamp(P.GLOW),
    glowPink: () => lamp(P.GLOW_PINK),
    glowBlue: () => lamp(P.GLOW_BLUE),
  };
  return {
    get(id) {
      let m = made.get(id);
      if (!m) {
        m = table[id]();
        made.set(id, m);
        if (m !== water) owned.push(m);
      }
      return m;
    },
    shining,
    transparent: ["water", "pane"],
    dispose() {
      owned.forEach((o) => o.dispose());
      made.clear();
      shining.length = 0;
    },
  };
}
