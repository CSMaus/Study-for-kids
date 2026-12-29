import * as THREE from "three";
import type { Guest } from "@/world/guest";
import { TILE, faceTextures, paint, type MaterialId } from "@/world/materials";
import { sidedUnitBox } from "@/world/merge";
import { LAMP_LIGHT } from "@/world/palette";
import { pixelTexture } from "@/world/shared";
import { BUILT_AS, SHAPE_SHEETS, VOICE_OF, shapeOf } from "./shapes";
import type { Aim, PlotBox } from "./aim";
import { BUILD_MATERIALS, PLOT_HIGH, type Block, type BuildMaterial, type Cell } from "./plots";

/**
 * the plot the child builds on, while it builds (.local/tasks/village-build.md, items 4 and 5): a guest of the world that draws the blocks of that one plot as a batch of instances for
 * each material, so a move is a few numbers written and never the village laid again (the village and the grid of the walk take the plot back once, when the building is left). with
 * them the grid on the sand, the ghost of the block where the next would stand (red on the block the spade would take), and the weight of a move: the block falls and settles, dust of
 * its own colour flies from under it, a block taken hops and flies off to the belt. it starts no loop: the world's frames move it
 */

export type BuildSite = Guest & {
  /** the plot that is built on, with its blocks as they stand; null puts everything away */
  open(box: PlotBox | null, blocks: readonly Block[]): void;
  /** the blocks after a move, and the move, which is drawn with its weight */
  move(blocks: readonly Block[], aim: Aim): void;
  /** what a press would do now, shown as the ghost; null, nothing */
  aim(aim: Aim | null): void;
  /**
   * the building ended: the grid and the ghost go, the blocks stay as they stand until the village has laid the plot into its own picture (then `open(null)`). the guest's blocks are
   * drawn a hair nearer the eye than the village's, so the two do not flicker where they are in the same place for that moment
   */
  rest(): void;
  /** development: how many calls to the screen the plot takes now */
  draws(): number;
};

/** a block falls from this many cells above its place for this long, then is pressed down by this part of its height and comes back in this long (seconds) */
const FALL_HIGH = 2;
const FALL_TIME = 0.25;
const SQUASH = 0.15;
const SQUASH_TIME = 0.2;
/** the crumbs of dust of a landing: how many, how big, how fast they fly out and up, how they fall, how long they live */
const CRUMBS = 7;
const CRUMBS_MOST = 28;
const CRUMB_SIZE = 0.13;
const CRUMB_OUT = 2.2;
const CRUMB_UP = 1.8;
const CRUMB_FALL = 7;
const CRUMB_LIFE = 0.42;
/** a block taken hops this high and flies this far to the south (to the belt at the foot of the picture) in this long, growing small */
const HOP_HIGH = 1.4;
const HOP_FAR = 5;
const HOP_TIME = 0.32;
/** the ghost: how see-through it is, how much it breathes, how fast; the ghost of the spade is a little larger than the block it covers */
const GHOST_OPACITY = 0.5;
const GHOST_BREATH = 0.14;
const GHOST_RATE = 4;
const TAKE_SCALE = 1.04;
/** the grid lies this much over the sand, and is this faint */
const GRID_OVER = 0.012;
const GRID_OPACITY = 0.34;
/** how bright a pane shines at full night */
const PANE_GLOW = 0.85;
const INDICES = 6;
const SIDES = 4;
const HALF = 0.5;

type Fall = { cell: Cell; t: number; landed: boolean };
type Crumb = { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; colour: THREE.Color };
type Hop = { from: THREE.Vector3; material: BuildMaterial; t: number };

/** the mean colour of a painted tile: the colour of its dust */
/**
 * a thing of the plot in hand that is drawn whatever the camera sees (src/culling.test.ts names this file): its batches of blocks, its crumbs and its grid are written anew at every
 * move, a few hundred boxes over one plot the camera stands over, so bounds counted again at each move would cost more than the culling saves. one helper marks them all
 */
function drawnAlways<T extends THREE.Object3D>(thing: T): T {
  thing.frustumCulled = false;
  return thing;
}

function meanColour(pixels: Uint8Array): THREE.Color {
  const sum = [0, 0, 0];
  const count = pixels.length / 4;
  for (let n = 0; n < count; n++) for (let k = 0; k < 3; k++) sum[k] += pixels[n * 4 + k];
  return new THREE.Color().setRGB(sum[0] / count / 255, sum[1] / count / 255, sum[2] / count / 255, THREE.SRGBColorSpace);
}

/** the box of a block as two calls to the screen: its four sides, and its top (the bottom is never seen) */
function blockBox(): THREE.BoxGeometry {
  const box = sidedUnitBox();
  box.clearGroups();
  box.addGroup(0, INDICES * SIDES, 0);
  box.addGroup(INDICES * SIDES, INDICES, 1);
  box.setDrawRange(0, INDICES * (SIDES + 1));
  return box;
}

export function createBuildSite(heard: (what: string) => void = () => {}): BuildSite {
  const group = new THREE.Group();
  group.visible = false;
  const box = blockBox();
  const made: { dispose(): void }[] = [box];
  const own = <T extends { dispose(): void }>(x: T): T => {
    made.push(x);
    return x;
  };
  // a batch for each painted sheet the blocks are drawn with (shapes.ts): a block is one box of a sheet, or a few (a lantern)
  const dust = new Map<BuildMaterial, THREE.Color>();
  const sides = new Map<MaterialId, THREE.Texture>();
  const batches = new Map<MaterialId, THREE.InstancedMesh>();
  const skins = new Map<MaterialId, THREE.MeshLambertMaterial[]>();
  for (const sheet of SHAPE_SHEETS) {
    const faces = faceTextures(sheet);
    const side = own(pixelTexture(paint(faces.side), TILE, TILE, { srgb: true }));
    const top = faces.top === faces.side ? side : own(pixelTexture(paint(faces.top), TILE, TILE, { srgb: true }));
    sides.set(sheet, side);
    const near = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };
    const skin = [own(new THREE.MeshLambertMaterial({ map: side, ...near })), own(new THREE.MeshLambertMaterial({ map: top, ...near }))];
    skins.set(sheet, skin);
    const batch = new THREE.InstancedMesh(box, skin, 1);
    batch.count = 0;
    drawnAlways(batch);
    batches.set(sheet, batch);
    group.add(batch);
  }
  for (const { id } of BUILD_MATERIALS) dust.set(id, meanColour(paint(faceTextures(BUILT_AS[id]).top)));
  // a pane shines by night, as the windows of the village do: the glass, and the light of a lantern
  const panes = skins.get("window") ?? [];
  for (const pane of panes) {
    pane.emissive.set(LAMP_LIGHT);
    pane.emissiveMap = pane.map;
    pane.emissiveIntensity = 0;
  }
  const ghostSkin = own(new THREE.MeshLambertMaterial({ transparent: true, opacity: GHOST_OPACITY, depthWrite: false }));
  const ghost = new THREE.Mesh(own(new THREE.BoxGeometry(1, 1, 1)), ghostSkin);
  ghost.visible = false;
  ghost.renderOrder = 2;
  const hopper = new THREE.Mesh<THREE.BufferGeometry, THREE.Material[]>(box, skins.get(BUILT_AS[BUILD_MATERIALS[0].id])!);
  hopper.visible = false;
  const crumbSkin = own(new THREE.MeshLambertMaterial());
  const crumbs = new THREE.InstancedMesh(own(new THREE.BoxGeometry(CRUMB_SIZE, CRUMB_SIZE, CRUMB_SIZE)), crumbSkin, CRUMBS_MOST);
  crumbs.count = 0;
  drawnAlways(crumbs);
  const gridSkin = own(new THREE.LineBasicMaterial({ transparent: true, opacity: GRID_OPACITY, depthWrite: false }));
  const grid = new THREE.LineSegments(own(new THREE.BufferGeometry()), gridSkin);
  drawnAlways(grid);
  group.add(ghost, hopper, crumbs, grid);

  const at = { box: null as PlotBox | null, blocks: [] as readonly Block[], aim: null as Aim | null, falls: [] as Fall[], crumbs: [] as Crumb[], hop: null as Hop | null, dirty: false, time: 0 };
  const dummy = new THREE.Object3D();
  const middle = (b: PlotBox, c: Cell): THREE.Vector3 => new THREE.Vector3(b.x0 + c.x + HALF, b.base + c.y + HALF, b.z0 + c.z + HALF);

  /** the instances of every material are written again: all the blocks where they stand, the falling ones where they are now */
  const lay = (): void => {
    const b = at.box;
    if (!b) return;
    const counts = new Map<MaterialId, number>();
    for (const block of at.blocks) {
      const fall = at.falls.find((f) => f.cell.x === block.x && f.cell.y === block.y && f.cell.z === block.z);
      // the whole block falls, and is pressed toward its foot when it lands
      const drop = fall && fall.t < FALL_TIME ? FALL_HIGH * (1 - (fall.t / FALL_TIME) ** 2) : 0;
      const press = fall && fall.t >= FALL_TIME ? SQUASH * Math.sin((Math.PI * (fall.t - FALL_TIME)) / SQUASH_TIME) : 0;
      for (const part of shapeOf(block.material)) {
        const batch = batches.get(part.as);
        if (!batch) continue;
        const n = counts.get(part.as) ?? 0;
        counts.set(part.as, n + 1);
        dummy.position.set(b.x0 + block.x + HALF, b.base + block.y + part.lift * (1 - press) + drop, b.z0 + block.z + HALF);
        dummy.scale.set(part.size[0] * (1 + press / 2), part.size[1] * (1 - press), part.size[2] * (1 + press / 2));
        dummy.updateMatrix();
        batch.setMatrixAt(n, dummy.matrix);
      }
    }
    for (const [id, batch] of batches) {
      batch.count = counts.get(id) ?? 0;
      batch.visible = batch.count > 0;
      batch.instanceMatrix.needsUpdate = true;
    }
  };

  /** room for every cell of the plot in each batch (made when a plot is opened: the plots are of one size, so once) */
  const room = (b: PlotBox): void => {
    const most = b.wide * b.deep * PLOT_HIGH;
    for (const [id, batch] of batches) {
      if (batch.instanceMatrix.count >= most) continue;
      group.remove(batch);
      batch.dispose();
      const next = new THREE.InstancedMesh(box, skins.get(id)!, most);
      next.count = 0;
      drawnAlways(next);
      batches.set(id, next);
      group.add(next);
    }
    const lines: number[] = [];
    const y = b.base + GRID_OVER;
    for (let x = 0; x <= b.wide; x++) lines.push(b.x0 + x, y, b.z0, b.x0 + x, y, b.z0 + b.deep);
    for (let z = 0; z <= b.deep; z++) lines.push(b.x0, y, b.z0 + z, b.x0 + b.wide, y, b.z0 + z);
    grid.geometry.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
  };

  const showGhost = (): void => {
    const b = at.box;
    const aim = at.aim;
    ghost.visible = b !== null && aim !== null;
    if (!b || !aim) return;
    ghost.position.copy(middle(b, aim.cell));
    const take = aim.kind === "take";
    ghost.scale.setScalar(take ? TAKE_SCALE : 1);
    const had = ghostSkin.map !== null;
    ghostSkin.map = sides.get(BUILT_AS[aim.material]) ?? null;
    // the spade's ghost is reddish: this block will go
    if (take) ghostSkin.color.setRGB(1, 0.32, 0.26);
    else ghostSkin.color.setRGB(1, 1, 1);
    // (the shader is looked for again only when a picture came or went, not on every move of the mouse)
    if (had !== (ghostSkin.map !== null)) ghostSkin.needsUpdate = true;
  };

  const burst = (b: PlotBox, cell: Cell, material: BuildMaterial): void => {
    const colour = dust.get(material) ?? new THREE.Color(1, 1, 1);
    const from = middle(b, cell);
    for (let n = 0; n < CRUMBS; n++) {
      const turn = ((n + (cell.x + cell.z) / CRUMBS) / CRUMBS) * Math.PI * 2;
      const out = CRUMB_OUT * (1 - (n % 3) / 6);
      at.crumbs.push({ x: from.x + Math.cos(turn) * HALF, y: from.y - HALF + CRUMB_SIZE, z: from.z + Math.sin(turn) * HALF, vx: Math.cos(turn) * out, vy: CRUMB_UP * (1 + (n % 2) / 2), vz: Math.sin(turn) * out, t: 0, colour });
    }
    if (at.crumbs.length > CRUMBS_MOST) at.crumbs.splice(0, at.crumbs.length - CRUMBS_MOST);
  };

  const layCrumbs = (): void => {
    at.crumbs.forEach((c, n) => {
      dummy.position.set(c.x, c.y, c.z);
      dummy.scale.setScalar(Math.max(0, 1 - c.t / CRUMB_LIFE));
      dummy.updateMatrix();
      crumbs.setMatrixAt(n, dummy.matrix);
      crumbs.setColorAt(n, c.colour);
    });
    crumbs.count = at.crumbs.length;
    crumbs.visible = crumbs.count > 0;
    crumbs.instanceMatrix.needsUpdate = true;
    if (crumbs.instanceColor) crumbs.instanceColor.needsUpdate = true;
  };

  return {
    id: "build-site",
    object: group,
    footprints: [],
    open(b, blocks) {
      at.box = b;
      at.blocks = blocks;
      at.aim = null;
      at.falls = [];
      at.crumbs = [];
      at.hop = null;
      hopper.visible = false;
      group.visible = b !== null;
      grid.visible = true;
      if (b) room(b);
      lay();
      layCrumbs();
      showGhost();
      at.dirty = true;
    },
    move(blocks, aim) {
      at.blocks = blocks;
      const b = at.box;
      if (b && aim.kind === "put") at.falls.push({ cell: aim.cell, t: 0, landed: false });
      if (b && aim.kind === "take") {
        at.hop = { from: middle(b, aim.cell), material: aim.material, t: 0 };
        heard("take");
      }
      lay();
      at.dirty = true;
    },
    aim(aim) {
      at.aim = aim;
      showGhost();
      at.dirty = true;
    },
    rest() {
      at.aim = null;
      showGhost();
      grid.visible = false;
      at.dirty = true;
    },
    draws: () => (group.visible ? [...batches.values()].filter((m) => m.visible).length * 2 + [ghost, hopper, crumbs, grid].filter((m) => m.visible).length + (hopper.visible ? 1 : 0) : 0),
    advance(tick) {
      const b = at.box;
      if (!b) return false;
      const moving = at.dirty || at.falls.length > 0 || at.crumbs.length > 0 || at.hop !== null;
      at.dirty = false;
      at.time += tick.dt;
      for (const pane of panes) pane.emissiveIntensity = tick.night * PANE_GLOW;
      for (const fall of at.falls) {
        // with less motion the block is there at once, with its sound
        fall.t = tick.still ? FALL_TIME + SQUASH_TIME : fall.t + tick.dt;
        if (!fall.landed && fall.t >= FALL_TIME) {
          fall.landed = true;
          const block = at.blocks.find((x) => x.x === fall.cell.x && x.y === fall.cell.y && x.z === fall.cell.z);
          if (block) {
            heard(VOICE_OF[block.material]);
            if (!tick.still) burst(b, fall.cell, block.material);
          }
        }
      }
      if (at.falls.length > 0) {
        lay();
        at.falls = at.falls.filter((f) => f.t < FALL_TIME + SQUASH_TIME);
        if (at.falls.length === 0) lay();
      }
      if (at.crumbs.length > 0) {
        for (const c of at.crumbs) {
          c.t += tick.still ? CRUMB_LIFE : tick.dt;
          c.vy -= CRUMB_FALL * tick.dt;
          c.x += c.vx * tick.dt;
          c.y = Math.max(b.base + CRUMB_SIZE / 2, c.y + c.vy * tick.dt);
          c.z += c.vz * tick.dt;
        }
        at.crumbs = at.crumbs.filter((c) => c.t < CRUMB_LIFE);
        layCrumbs();
      }
      const hop = at.hop;
      if (hop) {
        hop.t += tick.still ? HOP_TIME : tick.dt;
        const k = Math.min(1, hop.t / HOP_TIME);
        hopper.visible = k < 1;
        hopper.material = skins.get(BUILT_AS[hop.material]) ?? hopper.material;
        hopper.position.set(hop.from.x, hop.from.y + HOP_HIGH * Math.sin(Math.PI * Math.min(1, k * 1.4)), hop.from.z + HOP_FAR * k * k);
        hopper.scale.setScalar(1 - k * k);
        if (k >= 1) at.hop = null;
      }
      // the ghost breathes, so the child sees where the block will stand
      if (ghost.visible && !tick.still) ghostSkin.opacity = GHOST_OPACITY + GHOST_BREATH * Math.sin(at.time * GHOST_RATE);
      return moving || (ghost.visible && !tick.still);
    },
    dispose() {
      for (const batch of batches.values()) batch.dispose();
      crumbs.dispose();
      for (const x of made) x.dispose();
    },
  };
}
