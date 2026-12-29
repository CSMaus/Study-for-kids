import * as THREE from "three";
import { bushMeshes, createBushLook } from "@/world/bushView";
import { SEA } from "@/world/far";
import { GRASS, type GrassGround } from "@/world/grass";
import type { Guest, Rect, Tick } from "@/world/guest";
import { treeBlocks } from "@/world/layout";
import * as W from "@/world/palette";
import { GROUND_TOP, PLATE_MIDDLE, PLATE_SIZE } from "@/world/vocabulary";
import { SOFT } from "../../kit/effects";
import { Library } from "../../kit/library";
import * as C from "../../palette";
import type { PartId } from "../castle/data";
import { CASTLE_AT } from "../place";
import { createWater } from "../water";
import { crownMaterial, crownsGeometry } from "@/look/crown";
import { lookMode } from "@/look/mode";
import { fitTo, hasModel, model, stand, type Stood } from "@/look/models";
import { timberGeometry, timberMaterial } from "@/look/timber";

/** the models of the trees of the new look, where the foot of a tree is in the blocks of the site, how much of a tree stands over the last block of its trunk, how wide it may be and how the trees are turned from one another */
// (the light models: a wood of the full ones, 13 and 47 thousand triangles a tree, is too dear for the screen)
const TREE_MODEL = { leaves: "tree-round-leafy", blossom: "tree-blossom-leafy" } as const;
/** the models of the lantern of the path and of the flowers of the wood; the part of a lantern that shines has this in the name of its stuff */
const LANTERN_MODEL = "lantern-far";
const LANTERN_LIGHT = "Glow";
const FLOWER_MODELS = ["flower-0-far", "flower-1-far", "flower-2-far"] as const;
const FLOWER_SIZE = 1.5;
const TREE_FOOT = 0.5;
const TREE_OVER = 3.3;
const TREE_WIDE = 4.6;
const TREE_TURN = 2.399;
/** the grass of the banks goes this far into the beach, where the sand lies in patches */
const BEACH_GRASS = 2;
import { BRIDGES, FOOTPRINT, GRASS_LAWN, LANTERN, LAWN, LEAVE_SECONDS, LIFTED_BY, LOZENGE, RIVER, RIVER_BEYOND, SHINE, SIGN, SIGN_GOES, TERRACE_TOP, type Vec3 } from "./data";
import { DRAGONS, ROADSIDES, ROADS_TO, dragonsHere } from "../dragons/plan";
import { createDragons } from "../dragons/view";
import { fenceOf } from "./fence";
import { createFenceView } from "./fenceView";
import { cut, moatInWorld, riverGround } from "./river";
import { createMaterials, sidedBox, type SiteMaterials } from "./materials";
import { diamondAt, marksOf, type Mark, type MarkMat } from "./marks";
import * as P from "./palette";
import { sitePlan, type SitePlan } from "./scatter";
import { stumpOf } from "./stump";
import { createStumpView, type StumpEvent, type StumpHero, type StumpState } from "./stumpView";

/**
 * the place the castle will stand on, as a guest of the world (src/world/guest.ts): the lawn laid beyond the village's platform, the path of tiles, the little wood with its benches and
 * lanterns, the ring of trees and flowers round the castle, and what marks the castle out: the kerb, the pegs and rope, the posts of the gate and the sign with its diamond. every kind of thing is
 * one instanced mesh. the marks go as the castle is built (marks.ts says which mark goes with which part) and are lifted onto the terrace when it is laid. the ground it gives the world
 * keeps the world's trees, bushes, animals and clouds off it, so the clouds do not pass over the site and the castle, and the world's trees do not stand in the wood or on the path.
 */

export type Site = Guest & {
  /** the parts of the castle that are built now; a mark whose part is built goes (shrinking away when `animate`, else at once) */
  setBuilt(parts: readonly PartId[], animate?: boolean): void;
  /** the names of the marks that are drawn now */
  standing(): string[];
  /** how many calls to the screen and how many triangles the site asks for now */
  stats(): { draws: number; triangles: number };
  readonly plan: SitePlan;
  /**
   * the old stump by the river: the walk tells it where the hero is each frame (`lead`; null when the hero is not in the world), takes what is heard of it, asks whether the hero stands in
   * the mouth of its open slit, and looks into it (`peek`: sparks fly out; false when the hero does not stand there)
   */
  readonly stump: { lead(at: StumpHero | null): void; heard(): StumpEvent[]; mouth(): boolean; front(): boolean; peek(): boolean; state(): StumpState };
  /** what the wicket gate of the village has done since it was asked last (fenceView.ts): it opens by itself before the hero that `stump.lead` tells of */
  wicket(): ("open" | "shut")[];
};

const TRIANGLES_OF_A_BOX = 12;
const CORNERS_OF_A_TRIANGLE = 3;
const HALF_A_BLOCK = 0.5;

/**
 * the lawns with the water cut out of them: flat pieces that lie side by side, as one shape and one call to the screen. the picture of the grass lies once on each whole block (the edges
 * of the lawns are between whole numbers, as the platform's tiles are), so its pattern goes on across the pieces and on from the platform's
 */
function lawnGeometry(lawns: readonly Rect[], holes: readonly Rect[]): THREE.BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (const p of lawns.flatMap((whole) => cut(whole, holes))) {
    const first = position.length / CORNERS_OF_A_TRIANGLE;
    for (const [x, z] of [[p.x0, p.z0], [p.x0, p.z1], [p.x1, p.z1], [p.x1, p.z0]]) {
      position.push(x, 0, z);
      normal.push(0, 1, 0);
      uv.push(x + HALF_A_BLOCK, HALF_A_BLOCK - z);
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, CORNERS_OF_A_TRIANGLE));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, CORNERS_OF_A_TRIANGLE));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}
const HIDDEN = 0.0001;
/** a mark shrinks away as it goes: it eases in */
const ease = (a: number): number => a * a;

type Placed = { at: Vec3; size: Vec3; colour?: number };
type Slot = { mesh: THREE.InstancedMesh; index: number; mark: Mark };

export function createSite(plan: SitePlan = sitePlan()): Site {
  const root = new THREE.Group();
  const materials: SiteMaterials = createMaterials({ bulb: P.BULB.body, shine: P.BULB.shine });
  const library = new Library(1);
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  /** a block of the world's material: its sides are one group of faces, so it is three calls to the screen and not six */
  const SIDED = sidedBox(1, 1, 1);
  const owned: { dispose(): void }[] = [BOX, SIDED];
  const dummy = new THREE.Object3D();
  const colour = new THREE.Color();

  /** one instanced mesh of unit boxes: each is a middle, a size and perhaps a colour of its own */
  const boxes = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], list: readonly Placed[]): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, list.length));
    list.forEach((p, i) => {
      dummy.position.set(...p.at);
      dummy.scale.set(...p.size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (p.colour !== undefined) mesh.setColorAt(i, colour.set(p.colour));
    });
    dummy.scale.set(1, 1, 1);
    mesh.count = list.length;
    // the bounds the batch is culled by are counted here, from every block at its whole size: a mark only shrinks from it as the castle is built, so they hold it at every step
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
    parent.add(mesh);
    return mesh;
  };

  /* ---------- the lawn beyond the platform, and the tiles of the path ---------- */
  // the lawn is laid round the water: the channel of the river is cut out of it, and the channel of the moat too once the moat is laid (the two shapes are made once, and the one that fits is shown)
  const lawns = { dry: lawnGeometry(LAWN, RIVER), moated: lawnGeometry(LAWN, [...RIVER, ...moatInWorld()]) };
  const lawn = new THREE.Mesh(lawns.dry, materials.lawn(1, 1));
  lawn.position.y = GROUND_TOP;
  root.add(lawn);
  owned.push(lawns.dry, lawns.moated);
  /* the river: the one water of the world outside (outer/water.ts), in its channel */
  const water = createWater();
  // (its banks are lawn up to where the sand of the beach begins, and not under a bridge)
  const river = water.channel([...RIVER, ...RIVER_BEYOND], (x, z) => x < SEA.west - SEA.beach + BEACH_GRASS && !BRIDGES.some((b) => x > b.x[0] - 1 / 2 && x < b.x[1] + 1 / 2 && z > b.z[0] - 1 && z < b.z[1] + 1));
  river.object.position.y = GROUND_TOP;
  root.add(river.object);
  const plate = sidedBox(...PLATE_SIZE);
  owned.push(plate);
  boxes(root, plate, materials.faces("pathTile"), plan.cells.map(([x, z]) => ({ at: [x, PLATE_MIDDLE, z], size: [1, 1, 1] })));

  /* ---------- the trees, the bushes, the flowers ---------- */
  const blocks = plan.trees.flatMap(treeBlocks);
  // in the new look (src/look) a crown is a round head of leaves inside the box of its blocks, one shape for all the trees of a kind; the trunks stay blocks
  const round = lookMode() === "new";
  // with the files of the models of the trees there (src/look/models.ts) a tree is a model, trunk and all, stood as instances; its blocks are not laid
  const whole = round && hasModel(TREE_MODEL.leaves) && hasModel(TREE_MODEL.blossom);
  if (whole)
    for (const kind of ["leaves", "blossom"] as const) {
      const trees = plan.trees.filter((t) => Boolean(t.pink) === (kind === "blossom"));
      if (trees.length === 0) continue;
      model(TREE_MODEL[kind], (m) => {
        for (const mesh of stand(m, trees.map((t, n) => ({ at: [t.at[0], TREE_FOOT, t.at[1]] as const, scale: fitTo(m, t.height + TREE_OVER, TREE_WIDE), turn: n * TREE_TURN })))) {
          owned.push(mesh);
          root.add(mesh);
        }
      });
    }
  for (const id of ["log", "leaves", "blossom"] as const) {
    if (whole) continue;
    if (round && id !== "log") {
      const crowns = crownsGeometry(plan.trees.filter((t) => Boolean(t.pink) === (id === "blossom")));
      if (!crowns) continue;
      const stuff = crownMaterial(id);
      owned.push(crowns, stuff);
      root.add(new THREE.Mesh(crowns, stuff));
      continue;
    }
    const at = blocks.filter((b) => b.material === id).map((b): Placed => ({ at: b.at, size: [1, 1, 1] }));
    if (at.length === 0) continue;
    // a block that has one face on all its sides (the leaves, the blossom) is one call and not three
    const faces = materials.faces(id);
    if (faces.every((f) => f === faces[0])) boxes(root, BOX, faces[0], at);
    else boxes(root, SIDED, faces, at);
  }
  // the bushes of the wood are the world's (world/bushView.ts): clusters of leaves in three shades with flowers or berries, swaying a little in the wind of the grass
  const bushLook = createBushLook();
  owned.push(bushLook);
  for (const mesh of bushMeshes(plan.bushes, bushLook)) root.add(mesh);
  /* a flower is a thin stem and a head: the prototype's bloom */
  // (the stems and the heads, and the wood of the benches below, are one batch of the tinted material: each box has its plain colour on it, so all of them are one call)
  const tinted: Placed[] = [
    ...plan.blooms.map((b): Placed => ({ at: [b.at[0], GROUND_TOP + 0.2, b.at[1]], size: [0.1, 0.4, 0.1], colour: P.BLOOM.stem })),
    ...plan.blooms.map((b): Placed => ({ at: [b.at[0], GROUND_TOP + 0.55, b.at[1]], size: [0.34, 0.3, 0.34], colour: P.BLOOM.heads[b.head] })),
  ];

  /* ---------- the benches and the lanterns ---------- */
  for (const b of plan.benches) {
    for (const p of b.pieces) tinted.push({ at: [p.at[0], GROUND_TOP + p.at[1] + p.size[1] / 2, p.at[2]], size: p.size, colour: p.mat === "plank" ? W.PLANKS : W.LOG });
  }
  for (const l of plan.lanterns) tinted.push({ at: [l.at[0], GROUND_TOP + LANTERN.post[1] / 2, l.at[1]], size: LANTERN.post, colour: W.LOG });
  // the bridges over the river are of the benches' wood: their boards and posts go into the same batch
  for (const b of plan.bridges) {
    for (const p of b.pieces) tinted.push({ at: [p.at[0], GROUND_TOP + p.at[1] + p.size[1] / 2, p.at[2]], size: p.size, colour: p.mat === "plank" ? W.PLANKS : W.LOG });
  }
  const bulbs = plan.lanterns.map((l): Placed => ({ at: [l.at[0], GROUND_TOP + LANTERN.post[1] + LANTERN.bulb / 2, l.at[1]], size: [LANTERN.bulb, LANTERN.bulb, LANTERN.bulb] }));
  // the new look: the wood is boards with cut edges and a grain (src/look/timber.ts), a flower and a lantern are the models of the village's
  const dressed = round && [LANTERN_MODEL, ...FLOWER_MODELS].every(hasModel);
  if (dressed) {
    const timber = timberGeometry([...plan.benches, ...plan.bridges].flatMap((b) => b.pieces.map((p) => ({ at: [p.at[0], GROUND_TOP + p.at[1] + p.size[1] / 2, p.at[2]] as const, size: p.size, dark: p.mat !== "plank" }))));
    const wood = timberMaterial();
    owned.push(timber, wood);
    if (wood.map) owned.push(wood.map);
    root.add(new THREE.Mesh(timber, wood));
    const standAll = (name: string, places: readonly Stood[], light?: THREE.MeshLambertMaterial) =>
      model(name, (m) => {
        const lit = light ? { ...m, parts: m.parts.map((p) => (p.material.name.includes(LANTERN_LIGHT) ? { geometry: p.geometry, material: light } : p)) } : m;
        for (const mesh of stand(lit, places)) {
          owned.push(mesh);
          root.add(mesh);
        }
      });
    FLOWER_MODELS.forEach((name, kind) => {
      const places = plan.blooms.flatMap((b, n): Stood[] => (b.head % FLOWER_MODELS.length === kind ? [{ at: [b.at[0], GROUND_TOP, b.at[1]], scale: FLOWER_SIZE, turn: n * TREE_TURN }] : []));
      if (places.length > 0) standAll(name, places);
    });
    standAll(LANTERN_MODEL, plan.lanterns.map((l): Stood => ({ at: [l.at[0], GROUND_TOP, l.at[1]], scale: 1, turn: 0 })), materials.bulb);
  } else {
    if (tinted.length > 0) boxes(root, BOX, materials.tinted(), tinted);
    boxes(root, BOX, materials.bulb, bulbs);
  }
  // the glow round a bulb, added to what is behind it, there by night only: a larger block of light, and in the new look a soft round spot
  const shining = { color: new THREE.Color(P.BULB.halo), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false } as const;
  const haloMaterial = dressed
    ? new THREE.PointsMaterial({ ...shining, size: LANTERN.spot.size, map: library.picture(SOFT.id, SOFT.width, SOFT.height, SOFT.paint, { clamp: true, smooth: true }) })
    : new THREE.MeshBasicMaterial(shining);
  owned.push(haloMaterial);
  let halo: THREE.Object3D;
  if (dressed) {
    const spots = new THREE.BufferGeometry().setFromPoints(plan.lanterns.map((l) => new THREE.Vector3(l.at[0], GROUND_TOP + LANTERN.spot.high, l.at[1])));
    owned.push(spots);
    halo = new THREE.Points(spots, haloMaterial);
    root.add(halo);
  } else halo = boxes(root, BOX, haloMaterial, bulbs.map((b): Placed => ({ at: b.at, size: [LANTERN.halo, LANTERN.halo, LANTERN.halo] })));
  halo.renderOrder = 2;
  halo.visible = false;

  /* ---------- the wattle fence of the world's edge, with its wood before and behind it (fence.ts, fenceView.ts) ---------- */
  const fence = createFenceView(fenceOf(plan.trees), { log: materials.faces("log")[0], leaves: materials.faces("leaves")[0] });

  /* ---------- the settlement of the dragons in the west, behind the passage in the fence (outer/dragons): the new look only ---------- */
  const dragons = dragonsHere() ? createDragons() : null;
  const dragonGround: Rect[] = dragons ? [DRAGONS, ...ROADS_TO] : [];

  /* ---------- the old stump by the river, with the light in its slit (stump.ts, stumpView.ts) ---------- */
  const stumpPlan = stumpOf();
  const stump = createStumpView(materials.tinted(), library.picture(SOFT.id, SOFT.width, SOFT.height, SOFT.paint, { clamp: true, smooth: true }), stumpPlan);

  /* ---------- the grass of the lawn: the world's blades (world/grass.ts) grow on it, but not on the path, the river, the bridges, the benches and the stump ---------- */
  const grown = (r: Rect): Rect => ({ x0: r.x0 - GRASS.margin, x1: r.x1 + GRASS.margin, z0: r.z0 - GRASS.margin, z1: r.z1 + GRASS.margin });
  const fixedBare: Rect[] = [
    ...RIVER,
    ...RIVER_BEYOND,
    ...plan.cells.map(([x, z]): Rect => ({ x0: x - HALF_A_BLOCK, x1: x + HALF_A_BLOCK, z0: z - HALF_A_BLOCK, z1: z + HALF_A_BLOCK })),
    ...plan.bridges.map((b) => b.deck),
    ...plan.benches.flatMap((b) => b.pieces.map((p): Rect => ({ x0: p.at[0] - p.size[0] / 2, x1: p.at[0] + p.size[0] / 2, z0: p.at[2] - p.size[2] / 2, z1: p.at[2] + p.size[2] / 2 }))),
    ...stumpPlan.bare,
    ...dragonGround,
    // the beach of the sea of the east and the sea itself (world/far.ts): sand and water, no grass
    { x0: SEA.west - SEA.beach, x1: SEA.far, z0: SEA.north - SEA.sand, z1: SEA.south },
  ].map(grown);
  const grassDry: GrassGround = { lawns: [GRASS_LAWN], bare: fixedBare };
  const grassMoated: GrassGround = { lawns: [GRASS_LAWN], bare: [...fixedBare, ...moatInWorld().map(grown)] };

  /* ---------- the marks: in the castle's own blocks, so the group stands where the castle will ---------- */
  const marks = marksOf();
  const markRoot = new THREE.Group();
  markRoot.position.set(CASTLE_AT.x, GROUND_TOP, CASTLE_AT.z);
  root.add(markRoot);
  const colours: Record<MarkMat, () => THREE.Material> = {
    stone: () => materials.plain(W.STONE),
    log: () => materials.plain(W.LOG),
    plank: () => materials.plain(P.BOARD),
    rope: () => materials.plain(P.ROPE),
    pixel: () => materials.tinted(),
  };
  const slots: Slot[] = [];
  const meshes: THREE.InstancedMesh[] = [];
  for (const mat of Object.keys(colours) as MarkMat[]) {
    const list = marks.filter((m) => m.mat === mat);
    const mesh = boxes(markRoot, BOX, colours[mat](), list.map((m): Placed => ({ at: [m.at[0], m.at[1] + m.size[1] / 2, m.at[2]], size: m.size, colour: m.colour ? P.SIGN_PIXEL[m.colour] : undefined })));
    meshes.push(mesh);
    list.forEach((mark, index) => slots.push({ mesh, index, mark }));
  }

  /* the diamond over the sign: the chest's lozenge (a gold diamond with a lighter heart and two small ones, and a soft glow), larger so that it is seen from the village */
  const basic = (hex: number, extra: THREE.MeshBasicMaterialParameters = {}) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex), ...extra });
    owned.push(m);
    return m;
  };
  const diamond = new THREE.Group();
  const [dx, dy, dz] = diamondAt();
  diamond.position.set(dx, dy, dz);
  diamond.scale.setScalar(SIGN.diamondScale);
  const lozenge = new THREE.Group();
  diamond.add(lozenge);
  const stones: readonly (readonly [number, number, number, number, number])[] = [
    [0.34, 0.34, 0.09, 0, 0],
    [0.16, 0.16, 0.11, 0, 0],
    [0.1, 0.1, 0.04, -0.42, -0.05],
    [0.1, 0.1, 0.04, 0.42, -0.05],
  ];
  stones.forEach(([w, h, d, x, y], i) => {
    const mesh = new THREE.Mesh(BOX, basic(i === 1 ? C.CHEST_MARK_CORE : C.CHEST_MARK));
    mesh.scale.set(w, h, d);
    mesh.rotation.z = Math.PI / 4;
    mesh.position.set(x, y, 0);
    lozenge.add(mesh);
  });
  const softTexture = library.picture(SOFT.id, SOFT.width, SOFT.height, SOFT.paint, { clamp: true, smooth: true });
  const glowMaterial = new THREE.SpriteMaterial({ map: softTexture, color: new THREE.Color(C.CHEST_MARK), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: LOZENGE.glow });
  owned.push(glowMaterial);
  const glow = new THREE.Sprite(glowMaterial);
  glow.scale.set(LOZENGE.glowSize, LOZENGE.glowSize, 1);
  diamond.add(glow);
  markRoot.add(diamond);
  // the stump is added after the marks, so the first soft light of the site is still the diamond's
  root.add(stump.object);
  root.add(fence.object);
  if (dragons) root.add(dragons.object);

  /* ---------- what is built, what is going, the night ---------- */
  let built: readonly PartId[] = [];
  /** how much of a mark is still there, from 1 to 0, by the part whose being built takes it away */
  const standingBy = new Map<PartId, number>();
  const going = new Set<PartId>();
  for (const m of marks) standingBy.set(m.until, 1);
  let night = 0;
  let clock = 0;
  let still = true;
  const bobbed = diamond.position.y;

  const place = (s: Slot) => {
    const f = ease(standingBy.get(s.mark.until) ?? 1);
    const [sx, sy, sz] = s.mark.size;
    dummy.position.set(s.mark.at[0], s.mark.at[1] + (sy * f) / 2, s.mark.at[2]);
    dummy.scale.set(Math.max(HIDDEN, sx * f), Math.max(HIDDEN, sy * f), Math.max(HIDDEN, sz * f));
    dummy.updateMatrix();
    s.mesh.setMatrixAt(s.index, dummy.matrix);
  };
  const applyMarks = () => {
    for (const s of slots) place(s);
    meshes.forEach((m) => (m.instanceMatrix.needsUpdate = true));
    const f = standingBy.get(SIGN_GOES) ?? 1;
    diamond.visible = f > 0.02;
    lozenge.scale.setScalar(ease(f));
    markRoot.position.y = GROUND_TOP + (built.includes(LIFTED_BY) ? TERRACE_TOP : 0);
    // the stage that lays the terrace digs the moat: the lawn has its channel from then on
    lawn.geometry = built.includes(LIFTED_BY) ? lawns.moated : lawns.dry;
  };
  const shine = () => {
    materials.bulb.emissiveIntensity = SHINE.day + SHINE.night * night;
    halo.visible = night > 0.02;
    haloMaterial.opacity = SHINE.halo * night;
    fence.shine(night);
  };
  /** where the hero of the walk is, told by the walk each frame (null: no hero walks here) */
  let hero: StumpHero | null = null;
  const sway = () => {
    const t = still ? 0 : clock;
    lozenge.rotation.y = t * LOZENGE.turn;
    diamond.position.y = bobbed + Math.sin(t * LOZENGE.bobRate) * LOZENGE.bob * SIGN.diamondScale;
    glowMaterial.opacity = LOZENGE.glow + LOZENGE.glowSwing * Math.sin(t * LOZENGE.glowRate);
  };
  applyMarks();
  shine();
  sway();

  const guest: Site = {
    id: "castle-site",
    object: root,
    footprints: [FOOTPRINT, ...riverGround(), ...(dragons ? [DRAGONS, ...ROADSIDES] : [])] as readonly Rect[],
    grass: () => (built.includes(LIFTED_BY) ? grassMoated : grassDry),
    plan,
    stump: {
      lead: (at) => void (hero = at),
      heard: () => stump.heard(),
      mouth: () => stump.mouth(),
      front: () => stump.front(),
      peek: () => stump.peek(),
      state: () => stump.state(),
    },
    wicket: () => fence.heard(),
    setBuilt(list, animate = false) {
      built = list;
      for (const part of standingBy.keys()) {
        const gone = list.includes(part);
        if (gone && (standingBy.get(part) ?? 0) > 0) {
          if (animate && !still) going.add(part);
          else {
            standingBy.set(part, 0);
            going.delete(part);
          }
        } else if (!gone) {
          standingBy.set(part, 1);
          going.delete(part);
        }
      }
      applyMarks();
    },
    standing() {
      return marks.filter((m) => (standingBy.get(m.until) ?? 1) > 0).map((m) => m.name);
    },
    stats() {
      let draws = 0;
      let triangles = 0;
      root.traverseVisible((o) => {
        const mesh = o as THREE.InstancedMesh;
        if (!mesh.isMesh) return;
        draws += Array.isArray(mesh.material) ? mesh.material.length : 1;
        // a batch of blocks is twelve triangles a block; a flat shape made here (the lawn, the water) is as many as it has
        const flat = mesh.isInstancedMesh ? null : mesh.geometry.getIndex();
        triangles += flat ? flat.count / CORNERS_OF_A_TRIANGLE : TRIANGLES_OF_A_BOX * (mesh.isInstancedMesh ? mesh.count : 1);
      });
      return { draws, triangles };
    },
    advance(tick: Tick) {
      night = tick.night;
      clock = tick.time;
      still = tick.still;
      let moving = false;
      for (const part of [...going]) {
        const f = Math.max(0, (standingBy.get(part) ?? 0) - (tick.still ? 1 : tick.dt / LEAVE_SECONDS));
        standingBy.set(part, f);
        if (f === 0) going.delete(part);
        moving = true;
      }
      if (moving) applyMarks();
      shine();
      sway();
      // the water shimmers by the time of the loop, and stands when nothing is to move
      const flowed = water.advance(tick);
      // the old stump lives by the same frames: its light breathes, and it answers the hero
      const stirred = stump.advance(tick, hero);
      const sparked = dragons?.advance(tick) ?? false;
      const swung = fence.advance(tick, hero);
      return swung || moving || flowed || stirred || sparked || (!tick.still && diamond.visible);
    },
    dispose() {
      stump.dispose();
      fence.dispose();
      dragons?.dispose();
      root.removeFromParent();
      root.traverse((o) => {
        const mesh = o as THREE.InstancedMesh;
        if (mesh.isInstancedMesh) mesh.dispose();
      });
      materials.dispose();
      river.dispose();
      water.dispose();
      library.dispose();
      owned.forEach((o) => o.dispose());
    },
  };
  return guest;
}
