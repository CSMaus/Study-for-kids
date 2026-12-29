import * as THREE from "three";
import { instancesMoved } from "@/world/bounds";
import { GRASS as GRASS_WORLD, type GrassGround } from "@/world/grass";
import type { Guest, Rect, Tick } from "@/world/guest";
import { NO_SHADE, onlyInShade } from "@/look/light";
import { BELT, BRICKS, Faces, STONES, STOREY, blockFace, layArch, layBar, layIvy, layTower, sunkShade, towerShade } from "@/look/masonry";
import { lookMode } from "@/look/mode";
import { fitTo, hasModel, model, stand } from "@/look/models";
import { piecesNearAndFar } from "@/look/pieces";
import { timberGeometry, timberMaterial } from "@/look/timber";
import { TUFTS, meadowStuff } from "@/world/meadowView";
import { Holding } from "@/world/shared";
import { windUniforms } from "@/world/windView";
import { FACE_STEPS, cellsOf, mergeBoxes, neighbourTable, underFloor, type Laid } from "@/world/merge";
import { GROUND_TOP, type Box3 } from "@/world/vocabulary";
import { CASTLE_AT } from "../place";
import * as P from "../palette";
import { castleOf, type Castle } from "./assemble";
import type { Blade } from "./build-court";
import { createWater } from "../water";
import { FLAG, FOOTPRINTS, GRASS, GROW_SECONDS, GROW_SPREAD, MOAT_WATER, NIGHT_LIGHTS, PART_IDS, SMOKE, TY, WH, WX, WZ, growSeconds, type PartId } from "./data";
import { focusOf, type Focus } from "./focus";
import { FLAT, SHINE, createMaterials, type Materials } from "./materials";
import { ofTower, type GreenPiece, type MatId, type Piece, type TowerPiece } from "./plan";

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
/** how far the water of the moat goes to the north and to the south */
const MOAT_FAR = Math.max(...MOAT_WATER.map((r) => r.z1));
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

/** the new look: the stones laid of bricks and their tones, the colours of the roofs of the towers, and how far the banners of the gate stand out */
const MASONRY: Readonly<Partial<Record<MatId, readonly THREE.Color[]>>> = { wall: BRICKS, trim: BELT, base: STONES };
/** a piece of masonry longer than this is a bar: the picture of one block is not drawn over it */
const BAR_LONG = 1.5;
const ROOFS: Readonly<Partial<Record<MatId, number>>> = { roofBlue: P.SCALES.blue, roofTeal: P.SCALES.teal, navy: P.SCALES.navy, purple: P.PURPLE };
const BANNER_OUT = 0.24;
/** the arch over the gate: the top of its line above the terrace, half its width and its rise, and how far it stands before the wall (the bars of the grille hang behind it) */
const ARCH = { top: 5.9, half: 2.2, rise: 0.8, out: 0.16 } as const;
/** the models the plants of the castle stand as (the light ones of the village; a bush of the pink kind is the one with berries), how they are turned from one another, and the piece of ground that is one batch */
const PLANT_MODELS = { tree: ["tree-blossom-leafy"], bush: ["bush-leafy", "bush-berry-leafy"], bloom: ["flower-0-far", "flower-1-far", "flower-2-far"] } as const;
const PLANT_TURN = 2.399;
const PLANT_CELL = 200;
/** a tuft stands at one of so many blades, and how far the corner of the court is from the middle of the castle */
const BLADES_TO_A_TUFT = 3;
const COURT_REACH = 24;
/** the four walls as boxes with no opening in them, in the blocks of the world, from the ground to their top without the teeth, each with the part that builds it; the front one is two, on both sides of the gate */
const wallBox = (x0: number, x1: number, z0: number, z1: number): Box3 => ({ x: [CASTLE_AT.x + x0, CASTLE_AT.x + x1], y: [GROUND_TOP, GROUND_TOP + TY + WH], z: [CASTLE_AT.z + z0, CASTLE_AT.z + z1] });
const HALF = 1 / 2;
const GATE_HALF = 3;
export const WALL_BOXES: readonly (readonly [PartId, Box3])[] = [
  ["wall-front", wallBox(-WX - HALF, -GATE_HALF, WZ - HALF, WZ + 1 + HALF)],
  ["wall-front", wallBox(GATE_HALF, WX + HALF, WZ - HALF, WZ + 1 + HALF)],
  ["walls", wallBox(-WX - HALF, WX + HALF, -WZ - 1 - HALF, -WZ + HALF)],
  ["walls", wallBox(-WX - 1 - HALF, -WX + HALF, -WZ + 1 - HALF, WZ - 1 + HALF)],
  ["walls", wallBox(WX - HALF, WX + 1 + HALF, -WZ + 1 - HALF, WZ - 1 + HALF)],
];
/** the masonry is drawn by pieces of the ground this wide, so the walls behind the camera are left out */
const STONE_CELL = 12;
/** from how many blocks a piece of the masonry is drawn with no bevels on its bricks, and how near one comes for them to be back */
const STONE_FAR = { far: 16, near: 14 } as const;
/** the four upright faces of a block, and for each the faces toward the block to its left, to its right, under it and over it, as one looks at it */
const UPRIGHT = [0, 1, 4, 5] as const;
const BRICK_SIDES: Readonly<Record<number, readonly number[]>> = { 0: [4, 5, 3, 2], 1: [5, 4, 3, 2], 4: [1, 0, 3, 2], 5: [0, 1, 3, 2] };
/** whether a face of a block is wholly inside the stone of a round tower, where no one sees it */
const sunk = (t: TowerPiece, p: Piece, n: readonly [number, number, number]): boolean => {
  if (p.at[1] < t.y0 || p.at[1] + p.size[1] > t.y0 + t.high) return false;
  const [x, z] = [p.at[0] + n[0] / 2 - t.x, p.at[2] + n[2] / 2 - t.z];
  return [-1, 1].every((s) => Math.hypot(x + (n[2] * s) / 2, z + (n[0] * s) / 2) < t.radius - 0.1);
};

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
  // (the ground round the moat is lawn; within it is the stone of the terrace)
  const moat = water.channel(MOAT_WATER, (x, z) => !MOAT_WATER.some((r) => Math.abs(x) < r.x1 && Math.abs(z) < MOAT_FAR));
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
  /** the new look: the blocks a round tower stands instead of, and the tones of the bricks of every whole block of stone */
  const fresh = lookMode() === "new";
  const inTower = pieces.map((p) => fresh && plan.towers.some((t) => ofTower(t, p)));
  /** the boards and the posts of the castle (the bridge, the nest, the trunks of the court) are laid as wood with cut edges (src/look/timber.ts) */
  /** the trees, the bushes and the flowers stand as the models of the village (their blocks are not laid) */
  const planted = fresh && [...Object.values(PLANT_MODELS).flat(), ...TUFTS.names].every(hasModel);
  const plantBlocks = new Set(planted ? plan.greens.flatMap((g) => g.pieces) : []);
  const inPlant = pieces.map((p) => plantBlocks.has(p));
  const wooden = pieces.map((p, i) => fresh && !inPlant[i] && (p.mat === "plank" || p.mat === "log"));
  const timber = fresh ? timberMaterial() : null;
  if (timber) owned.push(timber);
  if (timber?.map) owned.push(timber.map);
  const ivy = pieces.map((p) => fresh && p.name === "ivy" && p.mat === "leaf");
  /** the panes of the round towers: pale blue by day, and they shine by night as the other panes do */
  const paneLaid = new THREE.MeshLambertMaterial({ color: new THREE.Color(P.PANE_BLUE), emissive: new THREE.Color(P.GLASS.shine), emissiveIntensity: SHINE.glass.day });
  owned.push(paneLaid);
  /** the stuff of a shape that only throws a shadow: nothing of it is seen in the picture */
  const shadeOnly = new THREE.MeshLambertMaterial({ colorWrite: false, depthWrite: false });
  owned.push(shadeOnly);
  const masonry = pieces.map((p) => (fresh && p.size.every((s) => s === 1) ? MASONRY[p.mat] : undefined));
  // (the round stone of a tower of the gate stands out a little past its blocks: its banner hangs before it)
  if (fresh) pieces.forEach((p, i) => p.name === "banner" && (boxes[i] = { ...boxes[i], at: [boxes[i].at[0], boxes[i].at[1], boxes[i].at[2] + BANNER_OUT] }));
  /** the long bars of the same stuffs (belts, cornices, kerbs), which are laid of stones as well */
  const bars = pieces.map((p, i) => (fresh && masonry[i] === undefined && !inPlant[i] && Math.max(...p.size) > BAR_LONG ? MASONRY[p.mat] : undefined));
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
  const plants = new THREE.Group();
  root.add(plants);
  const dropPlants = () => {
    plants.children.forEach((m) => (m as THREE.InstancedMesh).dispose());
    plants.clear();
  };
  let gone = false;
  let laidFor = "";
  /** the plants of the parts that stand whole: one batch for each stuff of each model (the shape and the stuff are the model's, only the places are the castle's) */
  const standPlants = (whole: readonly boolean[]) => {
    dropPlants();
    if (!planted) return;
    const key = laidFor;
    const places = new Map<string, GreenPiece[]>();
    plan.greens.forEach((g, n) => {
      if (!whole[PART_IDS.indexOf(g.part)]) return;
      const names = g.kind === "bush" ? [PLANT_MODELS.bush[g.pink ? 1 : 0]] : PLANT_MODELS[g.kind];
      const name = names[n % names.length];
      places.set(name, [...(places.get(name) ?? []), g]);
    });
    for (const [name, list] of places) {
      model(name, (m) => {
        // (a model that comes late, when other parts stand already or the castle is gone, is not stood)
        if (gone || key !== laidFor) return;
        const stood = list.map((g, n) => ({ at: g.at, scale: fitTo(m, g.high, g.wide), turn: n * PLANT_TURN }));
        for (const mesh of stand(m, stood, PLANT_CELL)) plants.add(mesh);
      });
    }
  };
  const layStanding = () => {
    const whole = PART_IDS.map((id) => {
      const part = parts.get(id) as Built;
      return part.built && !part.growing;
    });
    const key = whole.join(",");
    if (key === laidFor) return;
    laidFor = key;
    standPlants(whole);
    standing.children.forEach((m) => (m as THREE.Mesh).geometry.dispose());
    standing.clear();
    const next = againstOf();
    const stands = (i: number): boolean => i >= 0 && whole[partOf[i]] && !inTower[i] && !ivy[i] && !wooden[i] && !inPlant[i];
    const covered = (i: number, face: number): boolean => underFloor(boxes[i], face, GROUND_LEVEL) || stands(next[i * FACES + face]);
    // in the new look the upright faces of the walls are laid of bricks, and the round towers are round (src/look/masonry.ts)
    const towers = fresh ? plan.towers.filter((t) => whole[PART_IDS.indexOf(t.part)]) : [];
    const bricked = (i: number, face: number): boolean => stands(i) && masonry[i] !== undefined && BRICK_SIDES[face] !== undefined && !covered(i, face);
    if (fresh) {
      const [stone, panes] = [new Faces(), new Faces()];
      pieces.forEach((p, i) => {
        if (masonry[i] === undefined || !stands(i)) return;
        for (const side of UPRIGHT) {
          if (!bricked(i, side) || towers.some((t) => sunk(t, p, FACE_STEPS[side]))) continue;
          const beside = (BRICK_SIDES[side] as readonly number[]).map((way) => bricked(next[i * FACES + way], side)) as [boolean, boolean, boolean, boolean];
          blockFace(stone, boxes[i].at, FACE_STEPS[side], masonry[i] as readonly THREE.Color[], beside);
        }
      });
      for (const t of towers) layTower(stone, panes, { ...t, roof: t.roof && { colour: ROOFS[t.roof.mat] ?? P.NAVY, spire: t.roof.spire } });
      const laidBars = pieces.map((_, i) => i).filter((i) => bars[i] !== undefined && stands(i));
      for (const i of laidBars) layBar(stone, boxes[i].at, pieces[i].size, bars[i] as readonly THREE.Color[]);
      pieces.forEach((p, i) => ivy[i] && whole[partOf[i]] && layIvy(stone, boxes[i].at, p.size));
      if (whole[PART_IDS.indexOf("wall-front")]) layArch(stone, [0, TY + ARCH.top, WZ + 1.5 + ARCH.out], ARCH.half, ARCH.rise);
      const boards = pieces.flatMap((p, i) => (wooden[i] && whole[partOf[i]] ? [{ at: boxes[i].at, size: p.size, dark: p.mat === "log" }] : []));
      if (boards.length > 0 && timber) standing.add(new THREE.Mesh(timberGeometry(boards), timber));
      for (const [faces, material] of [[stone, flatLaid], [panes, paneLaid]] as const) if (faces.count > 0) for (const mesh of piecesNearAndFar(faces.geometry(), faces.farIndex(), STONE_CELL, material, STONE_FAR, STOREY)) {
        mesh.userData[NO_SHADE] = true;
        standing.add(mesh);
      }
      // the shadow of the masonry is thrown by plain walls and cylinders: the sun sees no bricks, and they are fifteen times fewer triangles
      const stones = pieces.map((_, i) => i).filter((i) => masonry[i] !== undefined && stands(i));
      const plain = [sunkShade(mergeBoxes(stones.map((i) => boxes[i]), (b, face) => !bricked(stones[b], face)).geometry), mergeBoxes(laidBars.map((i) => boxes[i]), () => false).geometry, ...towers.flatMap((t) => towerShade({ ...t, roof: t.roof && { colour: 0, spire: t.roof.spire } }))];
      for (const g of plain) {
        if ((g.index?.count ?? 0) === 0) continue;
        const mesh = new THREE.Mesh(g, shadeOnly);
        onlyInShade(mesh);
        standing.add(mesh);
      }
    }
    for (const id of batches) {
      const list = (byBatch.get(id) as number[]).filter((i) => stands(i) && bars[i] === undefined);
      if (list.length === 0) continue;
      // a face is left out when it looks down from the ground, when a block that stands whole lies against it, or when it is laid of bricks
      const hidden = (b: number, face: number): boolean => covered(list[b], face) || bricked(list[b], face);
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
  /** the court's lawn in the new look: the tufts of the village's meadow (world/meadowView.ts) at the places of some of the blades, swaying in the same wind */
  const holding = new Holding();
  const tuftsOf = (list: readonly Blade[], part: PartId): { lod: THREE.LOD; part: PartId } => {
    const near = new THREE.Group();
    const wind = windUniforms(holding);
    TUFTS.names.forEach((name, kind) =>
      model(name, (m) => {
        if (gone) return;
        const places = list.flatMap((b, i) => (i % (TUFTS.names.length * BLADES_TO_A_TUFT) === kind ? [{ at: b.at, scale: TUFTS.size[0] + (TUFTS.size[1] - TUFTS.size[0]) * b.shade, turn: b.lean[1] * 2 }] : []));
        const stuff = meadowStuff(m.parts[0].material, wind, true);
        owned.push(stuff);
        for (const mesh of stand({ ...m, parts: [{ geometry: m.parts[0].geometry, material: stuff }] }, places, PLANT_CELL)) {
          mesh.receiveShadow = true;
          mesh.userData[NO_SHADE] = true;
          owned.push(mesh);
          near.add(mesh);
        }
      }),
    );
    const lod = new THREE.LOD();
    lod.addLevel(near, 0);
    lod.addLevel(new THREE.Object3D(), TUFTS.reach + COURT_REACH);
    root.add(lod);
    return { lod, part };
  };
  const court = castle.blades.slice(0, GRASS.court);
  const grass = [planted ? tuftsOf(court, "yard") : grassOf(court, "yard")];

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
    paneLaid.emissiveIntensity = SHINE.glass.day + SHINE.glass.night * night;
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
    walls: () => WALL_BOXES.filter(([id]) => (parts.get(id) as Built).built && !(parts.get(id) as Built).growing).map(([, box]) => box),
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
        const laid = mesh.geometry.getIndex();
        const each = laid ? laid.count / CORNERS_OF_A_TRIANGLE : TRIANGLES_OF_A_BOX;
        triangles += each * (mesh.isInstancedMesh ? mesh.count : 1);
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
      gone = true;
      root.removeFromParent();
      dropPlants();
      holding.release();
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
