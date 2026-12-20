import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import * as P from "../palette";
import type { ChestItem, MaterialSpec } from "../types";
import { raw, type Library } from "./library";
import { M } from "./materials";
import { SOFT } from "./effects";

/**
 * the chest of the prototype: dark wood with light panels, thin gold lines on its edges and round the lock, a hollow body with velvet, coins, a scroll and a
 * stone, a lid that lifts. over a chest that is not yet open a lozenge floats (gold, and red over a hard one) with a glow, and the seam under its lid shines.
 * the boxes of the chest are merged by material, so a chest is a few draws, not sixty.
 */

const OPEN_FOR = 2.4;
const LID_ANGLE = 1.15;
const LID_RATE = 3.5;
const MARK_RATE = 4;
const MARK_FLOOR = 0.05;
const MARK_MIN = 0.01;
const MARK_HEIGHT = 2.15;

type Piece = { mat: THREE.Material; x: number; y: number; z: number; sx: number; sy: number; sz: number };

export type ChestRig = {
  group: THREE.Group;
  lid: THREE.Group;
  mark: THREE.Group;
  glow: THREE.Sprite;
  seam: THREE.Mesh;
  aura: THREE.Sprite;
  gold: THREE.MeshPhongMaterial;
  phase: number;
  /** how open the lid is, 0 to 1, and how much of the mark is still there, 1 to 0 */
  opened: number;
  marked: number;
  /** the time the chest was told to open, or null */
  pulse: number | null;
};

const mergedBy = (pieces: readonly Piece[], into: THREE.Group): void => {
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const p of pieces) {
    const g = new THREE.BoxGeometry(p.sx, p.sy, p.sz);
    g.translate(p.x, p.y + p.sy / 2, p.z);
    byMaterial.set(p.mat, [...(byMaterial.get(p.mat) ?? []), g]);
  }
  for (const [mat, list] of byMaterial) {
    const merged = mergeGeometries(list, false);
    list.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(merged, mat);
    mesh.frustumCulled = false;
    into.add(mesh);
  }
};

export function makeChest(lib: Library, item: ChestItem): ChestRig {
  const group = new THREE.Group();
  group.position.set(item.at[0], item.at[1], item.at[2]);
  group.rotation.y = (item.turn * Math.PI) / 2;
  // what the chest makes for itself (its gold, its lozenge, its glows, its merged boxes) is let go of by the room drawn it stands in, when that goes (kit/realize.ts): the library keeps only what it shares
  const gold = new THREE.MeshPhongMaterial({ color: raw(P.CHEST_GOLD), shininess: 200, specular: raw(P.CHEST_GOLD_SPECULAR), emissive: raw(P.CHEST_GOLD_SHINE), emissiveIntensity: 0 });
  const mat = (spec: MaterialSpec, ru = 0, rv = 0): THREE.Material => (ru ? lib.repeated(spec, ru, rv) : lib.material(spec));
  const body: Piece[] = [];
  const lidPieces: Piece[] = [];
  const bx = (into: Piece[], m: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) => into.push({ mat: m, x, y, z, sx, sy, sz });
  const wood = mat(M.wood);
  const wood21 = mat(M.wood, 2, 1);
  const wood11 = mat(M.wood, 1, 1);
  const ivory = mat(M.ivoryPlain);
  const hard = item.hard;
  for (const [x, z] of [[-0.75, -0.36], [0.75, -0.36], [-0.75, 0.36], [0.75, 0.36]]) bx(body, wood, x, 0, z, 0.18, 0.1, 0.18);
  bx(body, wood21, 0, 0.1, 0, 1.7, 0.07, 0.9);
  bx(body, wood21, 0, 0.17, -0.41, 1.7, 0.55, 0.08);
  bx(body, wood21, 0, 0.17, 0.41, 1.7, 0.55, 0.08);
  bx(body, wood11, -0.81, 0.17, 0, 0.08, 0.55, 0.74);
  bx(body, wood11, 0.81, 0.17, 0, 0.08, 0.55, 0.74);
  for (const o of [-0.42, 0.42]) {
    bx(body, ivory, o, 0.27, -0.456, 0.6, 0.34, 0.02);
    bx(body, ivory, o, 0.27, 0.456, 0.6, 0.34, 0.02);
  }
  for (const o of [-0.856, 0.856]) bx(body, ivory, o, 0.27, 0, 0.02, 0.34, 0.5);
  bx(body, gold, 0, 0.1, -0.46, 1.74, 0.05, 0.05);
  bx(body, gold, 0, 0.69, -0.46, 1.74, 0.05, 0.05);
  bx(body, gold, 0, 0.1, 0.46, 1.74, 0.05, 0.05);
  bx(body, gold, 0, 0.69, 0.46, 1.74, 0.05, 0.05);
  for (const o of [-0.86, 0.86]) {
    bx(body, gold, o, 0.1, 0, 0.05, 0.05, 0.94);
    bx(body, gold, o, 0.69, 0, 0.05, 0.05, 0.94);
    bx(body, gold, o, 0.1, -0.46, 0.05, 0.62, 0.05);
    bx(body, gold, o, 0.1, 0.46, 0.05, 0.62, 0.05);
  }
  // inside: velvet, coins, a scroll, a stone
  bx(body, mat(M.redDark), 0, 0.17, 0, 1.54, 0.05, 0.74);
  [[-0.5, -0.15], [-0.3, 0.1], [-0.42, 0.2], [-0.2, -0.2], [-0.55, 0.05]].forEach(([x, z], n) => bx(body, gold, x, 0.2 + (n % 2) * 0.04, z, 0.16, 0.04, 0.16));
  bx(body, ivory, 0.35, 0.2, -0.1, 0.5, 0.12, 0.12);
  bx(body, mat(M.ribbon), 0.35, 0.2, -0.1, 0.06, 0.13, 0.13);
  bx(body, mat(hard ? M.gemRed : M.gem), 0.45, 0.2, 0.18, 0.14, 0.14, 0.14);
  bx(body, mat(M.pink), 0.1, 0.2, 0.2, 0.3, 0.08, 0.2);
  // the lid: three steps, ivory on top, gold on the edges, turning on a hinge at the back
  const lid = new THREE.Group();
  lid.position.set(0, 0.72, 0.45);
  bx(lidPieces, wood21, 0, 0, -0.45, 1.72, 0.14, 0.94);
  bx(lidPieces, wood21, 0, 0.14, -0.45, 1.5, 0.12, 0.74);
  bx(lidPieces, wood21, 0, 0.26, -0.45, 1.2, 0.09, 0.5);
  bx(lidPieces, ivory, 0, 0.35, -0.45, 1.0, 0.02, 0.3);
  bx(lidPieces, mat(M.redDark), 0, -0.02, -0.45, 1.5, 0.02, 0.72);
  bx(lidPieces, gold, 0, 0, -0.925, 1.76, 0.05, 0.05);
  bx(lidPieces, gold, 0, 0, 0.025, 1.76, 0.05, 0.05);
  for (const o of [-0.865, 0.865]) bx(lidPieces, gold, o, 0, -0.45, 0.05, 0.05, 0.98);
  for (const o of [-0.51, 0.51]) bx(lidPieces, gold, o, 0.35, -0.45, 0.05, 0.05, 0.34);
  bx(lidPieces, gold, 0, 0.35, -0.29, 1.05, 0.05, 0.05);
  bx(lidPieces, gold, 0, 0.35, -0.61, 1.05, 0.05, 0.05);
  // the lock: a dark plate in a thin gold frame
  bx(body, mat(M.dark), 0, 0.36, -0.47, 0.24, 0.3, 0.05);
  [[0, 0.345, 0.28, 0.025], [0, 0.66, 0.28, 0.025]].forEach(([x, y, w, h]) => bx(body, gold, x, y, -0.49, w, h, 0.05));
  for (const o of [-0.13, 0.13]) bx(body, gold, o, 0.345, -0.49, 0.025, 0.34, 0.05);
  bx(body, gold, 0, 0.5, -0.5, 0.06, 0.06, 0.05);
  bx(body, gold, 0, 0.42, -0.5, 0.05, 0.1, 0.05);
  mergedBy(body, group);
  mergedBy(lidPieces, lid);
  group.add(lid);
  // the lozenge that floats over a chest that is not open: gold, or red for a hard one
  const col = hard ? P.CHEST_MARK_HARD : P.CHEST_MARK;
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const basic = (hex: number, extra: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color: raw(hex), ...extra });
  const mark = new THREE.Group();
  mark.position.set(0, MARK_HEIGHT, 0);
  group.add(mark);
  const d1 = new THREE.Mesh(BOX, basic(col));
  d1.scale.set(0.34, 0.34, 0.09);
  d1.rotation.z = Math.PI / 4;
  mark.add(d1);
  const d2 = new THREE.Mesh(BOX, basic(hard ? P.CHEST_MARK_CORE_HARD : P.CHEST_MARK_CORE));
  d2.scale.set(0.16, 0.16, 0.11);
  d2.rotation.z = Math.PI / 4;
  mark.add(d2);
  for (const sg of [-1, 1]) {
    const sm = new THREE.Mesh(BOX, basic(col));
    sm.scale.set(0.1, 0.1, 0.04);
    sm.rotation.z = Math.PI / 4;
    sm.position.set(sg * 0.42, -0.05, 0);
    mark.add(sm);
  }
  const soft = lib.picture(SOFT.id, SOFT.width, SOFT.height, SOFT.paint, { clamp: true, smooth: true });
  const sprite = (color: number, opacity: number) => new THREE.SpriteMaterial({ map: soft, color: raw(color), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity });
  const glow = new THREE.Sprite(sprite(col, 0.55));
  glow.scale.set(1.5, 1.5, 1);
  glow.position.set(0, MARK_HEIGHT, 0);
  group.add(glow);
  // while the chest is not open it shines a little: light in the seam under the lid and a soft glow round it
  const seam = new THREE.Mesh(BOX, basic(hard ? P.CHEST_SEAM_HARD : P.CHEST_SEAM, { transparent: true, opacity: 0.8 }));
  seam.scale.set(1.75, 0.035, 0.95);
  seam.position.set(0, 0.715, 0);
  group.add(seam);
  const aura = new THREE.Sprite(sprite(hard ? P.CHEST_AURA_HARD : P.CHEST_AURA, 0.2));
  aura.scale.set(3.4, 2.6, 1);
  aura.position.set(0, 0.6, 0);
  group.add(aura);
  return { group, lid, mark, glow, seam, aura, gold, phase: item.at[0], opened: 0, marked: 1, pulse: null };
}

/** one frame of a chest: the lid goes toward open for a moment after it was told, the mark goes toward there when the chest is closed and gone when it is open */
export function moveChest(rig: ChestRig, time: number, dt: number, closed: boolean, night: number, still: boolean): void {
  const open = rig.pulse !== null && !still && time - rig.pulse < OPEN_FOR ? 1 : 0;
  rig.opened = still ? 0 : rig.opened + (open - rig.opened) * Math.min(1, dt * LID_RATE);
  rig.lid.rotation.x = rig.opened * LID_ANGLE;
  const want = closed ? 1 : 0;
  rig.marked = still ? want : rig.marked + (want - rig.marked) * Math.min(1, dt * MARK_RATE);
  const shown = rig.marked > MARK_FLOOR;
  rig.mark.visible = rig.glow.visible = rig.seam.visible = rig.aura.visible = shown;
  const t = time;
  const ph = rig.phase;
  rig.mark.position.y = MARK_HEIGHT + Math.sin(t * 1.6 + ph) * 0.12;
  rig.glow.position.y = rig.mark.position.y;
  rig.mark.rotation.y = t * 1.2;
  rig.mark.scale.setScalar(Math.max(MARK_MIN, rig.marked));
  (rig.glow.material as THREE.SpriteMaterial).opacity = (0.4 + 0.15 * Math.sin(t * 2.2 + ph)) * rig.marked;
  const gl = 0.75 + 0.25 * Math.sin(t * 1.4 + ph);
  (rig.seam.material as THREE.MeshBasicMaterial).opacity = 0.85 * rig.marked * gl;
  (rig.aura.material as THREE.SpriteMaterial).opacity = (0.16 + 0.1 * night) * rig.marked * gl;
  rig.gold.emissiveIntensity = 0.34 * rig.marked * gl;
}
