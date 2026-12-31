import * as THREE from "three";
import { TX } from "../../kit/textures";
import { paintTexture } from "../../kit/paint";
import { dataTexture } from "../../kit/library";
import type { TextureSpec } from "../../types";
import * as P from "../palette";
import type { MatId } from "./plan";
import { SOFT_RELIEF, softCourtAhead, softCourtLaid, softCourtMaps, softCourtReady, softCourtWhen, type CourtSoft } from "./softCourt";
import { TEX } from "./textures";
import { paintedTexture } from "../../../look/faces";
import { meadowGround } from "../../../look/meadow";
import { lookMode } from "../../../look/mode";

/** how sharp a painted picture of the new look stays at a slant */
const PAINTED_SHARP = 8;

/**
 * the materials of the castle seen from outside. the world draws with Lambert's light, and so does the prototype, so these are Lambert's too: a stone has its colour and the normal map of
 * its relief (thin), a plain colour has none, a lamp shines by itself and shines more by night. colours are written as the world writes its own (converted from sRGB); the textures
 * of colour are marked as colour and the normal maps are not. a name is one material, and all the blocks that have it are one drawing call.
 */

const ANISOTROPY = 4;
/**
 * the masonry of the walls and the lawn of the court wear their soft sheets (softCourt.ts: smooth, with a relief, laid by the place in the world); with `false` they wear the painted
 * sheets of 16 pixels to a block, as before
 */
export const SOFT_COURT = true;
/**
 * the colour a soft sheet is multiplied by, so that the wall and the lawn are as light by day as the painted ones were. (the soft lawn is far darker than its palette: the shade
 * between its blades is in its colour, its middle green is 87 of 255 where the palette's is 168; 3.2 times its light brings its middle to the painted lawn's)
 */
const SOFT_TINT: Readonly<Record<CourtSoft, number>> = { "castle-stone": 1, lawn: 3.2 };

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
  // the new look (src/look) has painted pictures for the stuffs of the castle; the old look keeps the pictures of pixels and the soft sheets
  const fresh = lookMode() === "new";
  const stone = (spec: TextureSpec, o: THREE.MeshLambertMaterialParameters = {}, face?: string) => {
    const painted = fresh && face ? paintedTexture(face, PAINTED_SHARP, true) : null;
    if (painted) {
      owned.push(painted);
      return new THREE.MeshLambertMaterial({ map: painted, ...o });
    }
    const t = textured(spec);
    owned.push(t.map);
    if (t.normal) owned.push(t.normal);
    return new THREE.MeshLambertMaterial({ map: t.map, ...(t.normal ? { normalMap: t.normal } : {}), ...o });
  };
  /** the calls that take a material off the list of those that wait for a soft sheet */
  const waits: (() => void)[] = [];
  const soften = (m: THREE.MeshLambertMaterial, kind: CourtSoft) => {
    const s = softCourtMaps(kind);
    owned.push(s.map, s.normalMap);
    m.map = s.map;
    m.normalMap = s.normalMap;
    m.normalScale.setScalar(SOFT_RELIEF);
    m.color.setScalar(SOFT_TINT[kind]);
    softCourtLaid(m, kind);
    m.needsUpdate = true;
  };
  /** a stone that wears a soft sheet: the painted one until the soft one is counted (it is counted ahead, in free moments of the page), the same material all the while */
  const soft = (spec: TextureSpec, kind: CourtSoft) => {
    const m = stone(spec);
    if (!SOFT_COURT) return m;
    if (softCourtReady(kind)) soften(m, kind);
    else waits.push(softCourtWhen(kind, () => soften(m, kind)));
    softCourtAhead();
    return m;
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
    wall: () => (fresh ? stone(TEX.wall, {}, "castle.wall") : soft(TEX.wall, "castle-stone")),
    base: () => stone(TEX.base, {}, "castle.base"),
    trim: () => stone(TEX.trim, {}, "castle.trim"),
    pave: () => stone(TEX.pave, {}, "castle.pave"),
    roofBlue: () => stone(TEX.roofBlue, {}, "castle.roofBlue"),
    roofTeal: () => stone(TEX.roofTeal, {}, "castle.roofTeal"),
    wood: () => stone(TEX.wood, {}, "castle.wood"),
    plank: () => stone(TEX.plank, {}, "castle.plank"),
    log: () => stone(TEX.log, {}, "castle.log"),
    leaf: () => stone(TEX.leaf, {}, "castle.leaf"),
    leafPink: () => stone(TEX.leafPink, {}, "castle.leafPink"),
    hedge: () => stone(TEX.hedge, {}, "castle.hedge"),
    // (in the new look a pane is plain and pale blue, as the panes of the round towers are)
    glass: () => glowing(fresh ? plain(P.PANE_BLUE, { emissive: new THREE.Color(P.GLASS.shine), emissiveIntensity: SHINE.glass.day }) : stone(TEX.glass, { emissive: new THREE.Color(P.GLASS.shine), emissiveIntensity: SHINE.glass.day }), SHINE.glass),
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
    // (the lawn is a sheet of grass, not one flat green: the owner's word of 26.12.2026)
    // (in the new look it is the meadow of the village, laid by the place in the world: src/look/meadow.ts)
    lawn: () => (fresh ? meadowGround() : null) ?? soft(TEX.lawn, "lawn"),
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
      waits.forEach((off) => off());
      waits.length = 0;
      owned.forEach((o) => o.dispose());
      made.clear();
      shining.length = 0;
    },
  };
}
