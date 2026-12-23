import * as THREE from "three";
import { instancesMoved } from "@/world/bounds";
import { GRASS as GRASS_WORLD, type GrassGround } from "@/world/grass";
import type { Guest, Rect, Tick } from "@/world/guest";
import { cellsOf, mergeBoxes, neighbourTable, underFloor, type Laid } from "@/world/merge";
import { GROUND_TOP } from "@/world/vocabulary";
import { CASTLE_AT } from "../place";
import * as P from "../palette";
import { castleOf, type Castle } from "./assemble";
import type { Blade } from "./build-court";
import { createWater } from "../water";
import { FLAG, FOOTPRINTS, GRASS, GROW_SECONDS, GROW_SPREAD, MOAT_WATER, NIGHT_LIGHTS, PART_IDS, SMOKE, TY, growSeconds, type PartId } from "./data";
import { focusOf, type Focus } from "./focus";
import { FLAT, createMaterials, type Materials } from "./materials";
import type { MatId, Piece } from "./plan";

/**
 * the castle seen from outside, as a guest of the world (src/world/guest.ts): a group of blocks that stands in the world's scene, drawn by the world's one loop. every material
 * is one instanced mesh, so the whole castle is a few dozen calls to the screen however many blocks it has. a part (a stage or an annex) is built when it is told so: its blocks
 * stand up from their feet, row by row, in three to five seconds, and at once when less motion is asked for. the flags sway, the smoke of the kitchen rises, the lamps shine by night.
 */

/** how a block rises: from nothing to its height, easing out */
const ease = (a: number): number => 1 - (1 - a) * (1 - a);
const HIDDEN = 0;
/** the material that carries the batch of every flat colour: white, so the colour of a block is its own */
const FLAT_BATCH: MatId = "white";
const TRIANGLES_OF_A_BOX = 12;
const CORNERS_OF_A_TRIANGLE = 3;
/** the ground in the castle's own blocks: a face that looks down from it or from lower is under the ground, where no camera goes */
const GROUND_LEVEL = 0;
/** the faces of a block */
const FACES = 6;
/** the stage that lays the moat */
const MOAT_PART: PartId = "moat";
/** the grass is drawn while the camera is within this of the middle of the castle: the distance the camera sees blades at, and the half-width of the ground they cover */
const GRASS_VISIBLE = GRASS.seen + GRASS.x / 2;
/** the three torches and the greenhouse's lamp shine this much more than the prototype's intensities say: three.js now counts a light in its own units, and the prototype's wash of warm light on the front by night is the picture (sheet "night-front") */
const NIGHT_LIGHT_GAIN = 12;
/** a piece narrower than this both ways (a stem, a flower, a post of a lamp) keeps no ground from the world's grass: the grass grows round it */
const GRASS_THIN = 0.3;
/** a piece whose foot is lower than the top of the terrace covers the ground under it from the world's grass: the terrace's blocks stand on its edge a block above the ground, the bridge's planks lie over it */
const GRASS_UNDER = TY;
const FLAG_POLE = { height: 3, thick: 0.14, flag: [2.2, 1.1, 0.1], rise: 2.4, reach: 1.15, small: [0.9, 0.6, 0.1], smallReach: 2.6 } as const;

/** a block of a part: the instanced mesh it rises in while its part grows (none when the part stands whole or is not built), and where its foot is in the rise of its part (0 to 1) */
type Slot = { mesh: THREE.InstancedMesh | null; index: number; piece: Piece; f: number };
type Built = { slots: Slot[]; progress: number; built: boolean; growing: boolean; seconds: number; meshes: THREE.InstancedMesh[] };

export type OuterCastle = Guest & {
  /** the parts that stand now; with `animate` the ones that are new grow from their feet, and without it they stand at once */
  setBuilt(parts: readonly PartId[], animate?: boolean): void;
  built(): readonly PartId[];
  /** the part that is growing now, the first one, or null */
  growing(): PartId | null;
  /** where each part is and how large, in the world's blocks, for the camera to turn to */
  focus(part: PartId): Focus | null;
  /** how many calls to the screen and how many triangles the castle asks for now */
  stats(): { draws: number; triangles: number };
};

export function createOuterCastle(castle: Castle = castleOf()): OuterCastle {
  const { plan } = castle;
  // the water of the world outside is one (outer/water.ts): the moat lies in a channel cut into the ground, the fountains' stands in their basins
  const water = createWater();
  const materials: Materials = createMaterials(water.block);
  const root = new THREE.Group();
  root.position.set(CASTLE_AT.x, GROUND_TOP, CASTLE_AT.z);
  const moat = water.channel(MOAT_WATER);
  root.add(moat.object);
  /** a piece of water that lies under the ground is the moat's: the channel draws it, and no block does */
  const inChannel = (p: Piece): boolean => p.mat === "water" && p.at[1] < 0;
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const owned: { dispose(): void }[] = [BOX];

  /* ---------- the blocks. the parts that stand whole are one shape for each material, laid once when what stands changes, with the faces two whole blocks press together left out (world/merge.ts);
     a part that is growing is one instanced mesh for each of its materials while it grows, each block rising by itself; a part that is not built is not drawn at all ---------- */
  const parts = new Map<PartId, Built>(PART_IDS.map((id) => [id, { slots: [], progress: 0, built: false, growing: false, seconds: GROW_SECONDS.least, meshes: [] }]));
  // the flat colours are one batch (the white material, a colour on each block); every other material is a batch of its own
  const batchOf = (p: Piece): MatId => (FLAT[p.mat] === undefined ? p.mat : FLAT_BATCH);
  const pieces = plan.pieces.filter((p) => !inChannel(p));
  const batches = [...new Set(pieces.map(batchOf))];
  for (const piece of pieces) (parts.get(piece.part) as Built).slots.push({ mesh: null, index: 0, piece, f: 0 });
  for (const part of parts.values()) {
    const bottoms = part.slots.map((s) => s.piece.at[1]);
    const lo = Math.min(...bottoms);
    const range = Math.max(...bottoms) - lo || 1;
    part.slots.forEach((s) => (s.f = (s.piece.at[1] - lo) / range));
    part.seconds = growSeconds(part.slots.length);
  }
  const tint = new THREE.Color();
  // the flat batch laid as one shape has its colours on its corners: the same white material, reading them
  const flatLaid = materials.get(FLAT_BATCH).clone();
  flatLaid.vertexColors = true;
  owned.push(flatLaid);
  const laidMaterial = (id: MatId): THREE.Material => (id === FLAT_BATCH ? flatLaid : materials.get(id));
  /** every block as it is laid: its middle, its size, and its colour (linear, as an instance's colour is) when it is of the flat batch */
  const boxes: Laid[] = pieces.map((p) => ({ at: [p.at[0], p.at[1] + p.size[1] / 2, p.at[2]], size: p.size, colour: FLAT[p.mat] === undefined ? undefined : new THREE.Color(FLAT[p.mat] as number) }));
  const partOf = pieces.map((p) => PART_IDS.indexOf(p.part));
  const pieceIndex = new Map<Piece, number>(pieces.map((p, i) => [p, i]));
  const byBatch = new Map<MatId, number[]>(batches.map((id) => [id, []]));
  pieces.forEach((p, i) => (byBatch.get(batchOf(p)) as number[]).push(i));
  /** for each face of each block, the block of the same size that lies against it and is not seen through (-1 for none): found once, as the plan does not change */
  let against: Int32Array | null = null;
  const againstOf = (): Int32Array => {
    if (against) return against;
    against = neighbourTable(boxes, cellsOf(boxes, (i) => !materials.transparent.includes(pieces[i].mat)));
    return against;
  };

  /** the shapes of what stands whole, one for each material, and the parts they were laid for */
  const standing = new THREE.Group();
  root.add(standing);
  let laidFor = "";
  const layStanding = () => {
    const whole = PART_IDS.map((id) => {
      const part = parts.get(id) as Built;
      return part.built && !part.growing;
    });
    const key = whole.join(",");
    if (key === laidFor) return;
    laidFor = key;
    standing.children.forEach((m) => (m as THREE.Mesh).geometry.dispose());
    standing.clear();
    const next = againstOf();
    for (const id of batches) {
      const list = (byBatch.get(id) as number[]).filter((i) => whole[partOf[i]]);
      if (list.length === 0) continue;
      // a face is left out when it looks down from the ground, or when a block that stands whole lies against it
      const hidden = (b: number, face: number): boolean => {
        const i = list[b];
        const n = next[i * FACES + face];
        return underFloor(boxes[i], face, GROUND_LEVEL) || (n >= 0 && whole[partOf[n]]);
      };
      const laid = mergeBoxes(
        list.map((i) => boxes[i]),
        hidden,
        undefined,
        id === FLAT_BATCH,
      );
      const mesh = new THREE.Mesh(laid.geometry, laidMaterial(id));
      if (materials.transparent.includes(id)) mesh.renderOrder = 2;
      standing.add(mesh);
    }
  };

  const m4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const place = (s: Slot, t: number) => {
    if (!s.mesh) return;
    const [sx, sy, sz] = s.piece.size;
    if (t <= HIDDEN) scl.set(0, 0, 0);
    else scl.set(sx, sy * t, sz);
    pos.set(s.piece.at[0], s.piece.at[1] + (sy * t) / 2, s.piece.at[2]);
    m4.compose(pos, quat, scl);
    s.mesh.setMatrixAt(s.index, m4);
  };
  /** the instanced meshes of a part that grows: one for each of its materials, made when it begins to grow */
  const growMeshes = (part: Built) => {
    if (part.meshes.length > 0) return;
    for (const id of batches) {
      const slots = part.slots.filter((s) => batchOf(s.piece) === id);
      if (slots.length === 0) continue;
      const mesh = new THREE.InstancedMesh(BOX, materials.get(id), slots.length);
      if (materials.transparent.includes(id)) mesh.renderOrder = 2;
      slots.forEach((s, index) => {
        s.mesh = mesh;
        s.index = index;
        const c = boxes[pieceIndex.get(s.piece) as number].colour;
        if (c) mesh.setColorAt(index, tint.copy(c));
        place(s, 1);
      });
      // a block rises from its foot to its whole height, so the part laid whole holds it at every step of the rise: the bounds the batch is culled by are counted once from the whole part, and
      // stay while it grows. no block goes out of the picture while it rises, and nothing is counted again in a frame
      mesh.computeBoundingSphere();
      mesh.computeBoundingBox();
      part.meshes.push(mesh);
      root.add(mesh);
    }
  };
  const dropMeshes = (part: Built) => {
    part.meshes.forEach((m) => {
      m.removeFromParent();
      m.dispose();
    });
    part.meshes = [];
    part.slots.forEach((s) => (s.mesh = null));
  };
  /** the blocks of a part at the progress it has: a block begins to rise when the rise has reached its foot, and takes the rest of the time to rise. a part that stands whole is laid with the others */
  const apply = (part: Built) => {
    if (!part.built || !part.growing) {
      dropMeshes(part);
      return;
    }
    growMeshes(part);
    for (const s of part.slots) place(s, part.progress >= 1 ? 1 : ease(Math.min(1, Math.max(0, (part.progress - s.f * GROW_SPREAD) / (1 - GROW_SPREAD)))));
    part.meshes.forEach((m) => (m.instanceMatrix.needsUpdate = true));
  };

  /* ---------- what moves: the flags (a pole, a flag and its little tail, each flag with its own colour and its own turn) and the smoke of the kitchen (white blocks that rise slowly and melt away),
   all of them one batch with a colour on each, so they are one call to the screen ---------- */
  const flagMaterial = new THREE.MeshLambertMaterial({ color: new THREE.Color(P.WHITE) });
  owned.push(flagMaterial);
  const flagCount = plan.flags.length;
  const puffCount = SMOKE.puffs * Math.max(1, plan.smoke.length);
  const movers = new THREE.InstancedMesh(BOX, flagMaterial, flagCount * 3 + puffCount);
  root.add(movers);
  const POLES = 0;
  const CLOTHS = flagCount;
  const TAILS = flagCount * 2;
  const PUFFS = flagCount * 3;
  plan.flags.forEach((f, i) => {
    const colour = new THREE.Color(f.color === "pink" ? P.PINK : P.RED);
    movers.setColorAt(POLES + i, tint.set(P.DARK));
    movers.setColorAt(CLOTHS + i, colour);
    movers.setColorAt(TAILS + i, colour);
  });
  for (let k = 0; k < puffCount; k++) movers.setColorAt(PUFFS + k, tint.set(P.WHITE));
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const local = new THREE.Vector3();
  const flagAt = (time: number) => {
    plan.flags.forEach((f, i) => {
      const shown = (parts.get(f.part) as Built).built;
      turn.setFromAxisAngle(up, Math.sin(time * FLAG.rate + f.phase) * FLAG.turn);
      const put = (slot: number, dx: number, dy: number, s: readonly [number, number, number]) => {
        local.set(dx, dy, 0).applyQuaternion(turn);
        pos.set(f.at[0] + local.x, f.at[1] + local.y, f.at[2] + local.z);
        if (shown) scl.set(s[0], s[1], s[2]);
        else scl.set(0, 0, 0);
        m4.compose(pos, turn, scl);
        movers.setMatrixAt(slot + i, m4);
      };
      put(POLES, 0, FLAG_POLE.height / 2, [FLAG_POLE.thick, FLAG_POLE.height, FLAG_POLE.thick]);
      put(CLOTHS, FLAG_POLE.reach, FLAG_POLE.rise, FLAG_POLE.flag);
      put(TAILS, FLAG_POLE.smallReach, FLAG_POLE.rise, FLAG_POLE.small);
    });
    instancesMoved(movers);
  };
  if (movers.instanceColor) movers.instanceColor.needsUpdate = true;

  /* ---------- the smoke of the kitchen ---------- */
  const smokeAt = (time: number) => {
    let i = PUFFS;
    for (const s of plan.smoke) {
      const shown = (parts.get(s.part) as Built).built;
      for (let k = 0; k < SMOKE.puffs; k++) {
        const p = (time / SMOKE.life + k / SMOKE.puffs) % 1;
        const melt = p > 0.7 ? (1 - p) / 0.3 : 1;
        const size = s.size * (0.5 + p) * melt * (shown ? 1 : 0);
        pos.set(s.at[0] + Math.sin(p * 5 + k) * 0.25, s.at[1] + p * SMOKE.rise, s.at[2] + Math.cos(p * 4 + k) * 0.15);
        scl.set(size, size * 0.7, size);
        m4.compose(pos, quat, scl);
        movers.setMatrixAt(i++, m4);
      }
    }
    instancesMoved(movers);
  };

  /* ---------- the grass: one batch of blades for the court and one for the ground round the castle, each drawn only when the camera is near ---------- */
  const bladeMaterial = new THREE.MeshLambertMaterial({ color: new THREE.Color(P.WHITE) });
  owned.push(bladeMaterial);
  const grassOf = (list: readonly Blade[], part: PartId): { lod: THREE.LOD; part: PartId } => {
    const mesh = new THREE.InstancedMesh(BOX, bladeMaterial, Math.max(1, list.length));
    const euler = new THREE.Euler();
    const colour = new THREE.Color();
    list.forEach((b, i) => {
      euler.set(b.lean[0], b.lean[1], b.lean[2]);
      quat.setFromEuler(euler);
      pos.set(b.at[0], b.at[1] + b.height / 2 - 0.03, b.at[2]);
      scl.set(0.15, b.height, 0.06);
      m4.compose(pos, quat, scl);
      mesh.setMatrixAt(i, m4);
      colour.setRGB(P.BLADE.low[0] + b.shade * P.BLADE.rise[0], P.BLADE.low[1] + b.shade * P.BLADE.rise[1], P.BLADE.low[2] + b.shade * P.BLADE.rise[2], THREE.SRGBColorSpace);
      mesh.setColorAt(i, colour);
    });
    mesh.count = list.length;
    quat.identity();
    const lod = new THREE.LOD();
    lod.addLevel(mesh, 0);
    lod.addLevel(new THREE.Object3D(), GRASS_VISIBLE);
    root.add(lod);
    return { lod, part };
  };
  // the blades round the castle on the ground (`castle.blades` after the court's) are the world's grass now (world/grass.ts), which grows on the site's lawn up to what the castle lays
  // down (`grassGround` below); the court's lawn stands on the terrace and keeps its own
  const grass = [grassOf(castle.blades.slice(0, GRASS.court), "yard")];

  /* ---------- the lights of the night: the torches and the greenhouse's lamp, at most four ---------- */
  const lamps = plan.lights.slice(0, NIGHT_LIGHTS).map((l) => {
    const light = new THREE.PointLight(new THREE.Color(l.color), 0, l.reach, 1);
    light.position.set(l.at[0], l.at[1], l.at[2]);
    root.add(light);
    return { light, spec: l };
  });

  /* ---------- the guest ---------- */
  let night = 0;
  let clock = 0;
  let still = true;
  const growingList = () => PART_IDS.filter((id) => (parts.get(id) as Built).growing);
  const refresh = () => {
    flagAt(still ? 0 : clock);
    smokeAt(still ? 0 : clock);
    for (const g of grass) g.lod.visible = (parts.get(g.part) as Built).built;
  };
  /** the moat is there when its stage is built: the channel is cut and filled at once, as the ground is laid */
  const flood = () => {
    moat.object.visible = (parts.get(MOAT_PART) as Built).built;
  };
  flood();
  const shine = () => {
    for (const s of materials.shining) s.material.emissiveIntensity = s.day + s.night * night;
    for (const l of lamps) l.light.intensity = (parts.get(l.spec.part) as Built).built ? l.spec.weight * Math.PI * NIGHT_LIGHT_GAIN * night : 0;
  };
  refresh();
  shine();

  // the ground the castle stands on is named whether a part is built yet or not: the world reads it when the guest is handed to it, which a page does before it tells the castle what is built,
  // and a castle that said none then let the clouds of the world pass through its gate, its court and its towers
  const ground: readonly Rect[] = FOOTPRINTS.map((r) => ({ x0: CASTLE_AT.x + r.x0, x1: CASTLE_AT.x + r.x1, z0: CASTLE_AT.z + r.z0, z1: CASTLE_AT.z + r.z1 }));
  const footprints = (): readonly Rect[] => ground;
  const focus = focusOf(plan);

  /* the ground each part lays down, where the world's grass does not grow (world/grass.ts): its pieces whose foot is on the ground or under it, a thin stem or a flower left out, and the moat's water */
  const inWorld = (x0: number, x1: number, z0: number, z1: number): Rect => ({ x0: CASTLE_AT.x + x0 - GRASS_WORLD.margin, x1: CASTLE_AT.x + x1 + GRASS_WORLD.margin, z0: CASTLE_AT.z + z0 - GRASS_WORLD.margin, z1: CASTLE_AT.z + z1 + GRASS_WORLD.margin });
  const laysDown = new Map<PartId, Rect[]>();
  for (const p of plan.pieces) {
    if (p.at[1] >= GRASS_UNDER || (p.size[0] < GRASS_THIN && p.size[2] < GRASS_THIN)) continue;
    const list = laysDown.get(p.part) ?? [];
    list.push(inWorld(p.at[0] - p.size[0] / 2, p.at[0] + p.size[0] / 2, p.at[2] - p.size[2] / 2, p.at[2] + p.size[2] / 2));
    laysDown.set(p.part, list);
  }
  const moatGround = MOAT_WATER.map((r) => inWorld(r.x0, r.x1, r.z0, r.z1));
  let grassGround: GrassGround = { lawns: [], bare: [] };
  const followGround = () => {
    const bare = PART_IDS.filter((id) => (parts.get(id) as Built).built).flatMap((id) => laysDown.get(id) ?? []);
    const moated = (parts.get(MOAT_PART) as Built).built;
    const next = moated ? [...bare, ...moatGround] : bare;
    // the same ground is the same object, so the world does not make its picture of the grass again
    if (next.length !== grassGround.bare.length || next.some((r, i) => r !== grassGround.bare[i])) grassGround = { lawns: [], bare: next };
  };
  followGround();

  const guest: OuterCastle = {
    id: "castle-outer",
    object: root,
    get footprints() {
      return footprints();
    },
    grass: () => grassGround,
    setBuilt(list, animate = false) {
      for (const id of PART_IDS) {
        const part = parts.get(id) as Built;
        const wanted = list.includes(id);
        if (wanted && !part.built) {
          part.built = true;
          part.growing = animate;
          part.progress = animate ? 0 : 1;
          apply(part);
        } else if (!wanted && part.built) {
          part.built = false;
          part.growing = false;
          part.progress = 0;
          apply(part);
        }
      }
      layStanding();
      refresh();
      flood();
      shine();
      followGround();
    },
    built: () => PART_IDS.filter((id) => (parts.get(id) as Built).built),
    growing: () => growingList()[0] ?? null,
    focus: (part) => focus.get(part) ?? null,
    stats() {
      let draws = 0;
      let triangles = 0;
      root.traverseVisible((o) => {
        const mesh = o as THREE.InstancedMesh;
        if (!mesh.isMesh) return;
        if (mesh.parent === moat.object) return;
        draws++;
        // a batch of blocks is twelve triangles a block; a shape laid from blocks is as many as it has
        const laid = mesh.isInstancedMesh ? null : mesh.geometry.getIndex();
        triangles += laid ? laid.count / CORNERS_OF_A_TRIANGLE : TRIANGLES_OF_A_BOX * (mesh.isInstancedMesh ? mesh.count : 1);
      });
      if (moat.object.visible) {
        draws += moat.draws;
        triangles += moat.triangles;
      }
      return { draws, triangles };
    },
    advance(tick: Tick) {
      night = tick.night;
      clock = tick.time;
      still = tick.still;
      let moving = false;
      let whole = false;
      for (const id of growingList()) {
        const part = parts.get(id) as Built;
        part.progress = tick.still ? 1 : Math.min(1, part.progress + tick.dt / part.seconds);
        if (part.progress >= 1) {
          part.growing = false;
          whole = true;
        }
        apply(part);
        moving = true;
      }
      // a part that has finished growing stands with the others: what stands is laid again
      if (whole) layStanding();
      shine();
      if (!tick.still) {
        refresh();
        moving = moving || plan.flags.length > 0;
      }
      // the water shimmers by the time of the loop, and stands when nothing is to move; there is none before the moat is laid (the fountains stand on its terrace)
      if (moat.object.visible && water.advance(tick)) moving = true;
      return moving;
    },
    dispose() {
      root.removeFromParent();
      parts.forEach(dropMeshes);
      standing.children.forEach((m) => (m as THREE.Mesh).geometry.dispose());
      standing.clear();
      movers.dispose();
      grass.forEach((g) => g.lod.levels.forEach((l) => (l.object as THREE.InstancedMesh).dispose?.()));
      lamps.forEach((l) => l.light.dispose());
      materials.dispose();
      moat.dispose();
      water.dispose();
      owned.forEach((o) => o.dispose());
    },
  };
  return guest;
}
