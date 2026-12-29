import * as THREE from "three";
import { WHITE } from "@/world/palette";
import { pixelTexture } from "@/world/shared";
import { GROUND_TOP } from "@/world/vocabulary";
import { FENCE } from "./data";
import * as P from "./palette";
import { treeFaces, type Fence } from "./fence";
import { crownMaterial, crownsGeometry } from "@/look/crown";
import { lookMode } from "@/look/mode";
import { fitTo, hasModel, model, stand } from "@/look/models";

/** the light model of a tree of the edge in the new look, how much of a tree stands over the last block of its trunk, how wide it may be and how the trees are turned from one another */
const EDGE_TREE = "tree-round-leafy";
const EDGE_OVER = 3.3;
const EDGE_WIDE = 4.6;
/** (a tree with a taller trunk than this is as many times wider as it is taller) */
const EDGE_TALL = 4;
const EDGE_TURN = 2.399;
import { SHEET, STAKE_CUT, STAKE_HIGH, STAKE_WIDE, sheetPixels, stakePixels } from "./fencePaint";

/**
 * the wattle fence of the world's edge drawn (fence.ts), in three calls to the screen and two more for its wood: everything solid is one shape with the colour of each thing on its
 * corners (the stakes and posts with the painted wood on them, each of its tone; every box: the caps, the jars, the birds' houses, the stones and roots of the arches, the flowers,
 * painted with the white of the same picture); the woven sheets between the posts and the ivy are one flat shape, seen through where nothing is painted; what shines (the fireflies,
 * the water under an arch) is one batch laid by addition, faint by day and warm by night. the trees before and behind the fence are two shapes of the world's own log and leaves, only the faces that are seen.
 */

export type FenceView = {
  object: THREE.Object3D;
  /** the night, 0 to 1: the fireflies and the water under the arches shine by it */
  shine(night: number): void;
  /** the wicket gate opens before the hero and shuts behind it (`hero` null: no one walks here); whether anything moved */
  advance(tick: { dt: number; still: boolean }, hero: { x: number; z: number } | null): boolean;
  /** what the wicket gate has done since it was asked last */
  heard(): ("open" | "shut")[];
  dispose(): void;
};

const HALF_TURN = Math.PI / 2;
/** the gate is let go when the hero is this much farther than where it opened, so it does not flap at the edge */
const LET_GO = 1.2;
const smooth = (t: number): number => t * t * (3 - 2 * t);

const CORNERS = 3;
/** how much lower the low edge of a stake's top is, of its height (a stake two blocks high is cut by FENCE.stake.cut) */
const CUT = FENCE.stake.cut / FENCE.high;

/** a stake a block wide and a block high standing on its foot: four sides and a top cut aslant, no foot. each side has its own strip of the painted wood, the top a little square of the cut */
function stakeGeometry(): THREE.BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const quad = (corners: readonly (readonly [number, number, number])[], n: readonly [number, number, number], uvs: readonly (readonly [number, number])[]): void => {
    const first = position.length / CORNERS;
    corners.forEach((c, i) => {
      position.push(...c);
      normal.push(...n);
      uv.push(...uvs[i]);
    });
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  // the top is high at +x and low at -x
  const top = (x: number): number => (x > 0 ? 1 : 1 - CUT);
  const sideTop = 1 - STAKE_CUT / STAKE_HIGH;
  const strip = 4 / STAKE_WIDE;
  const sides: readonly (readonly [readonly [number, number], readonly [number, number], readonly [number, number, number]])[] = [
    [[0.5, 0.5], [0.5, -0.5], [1, 0, 0]],
    [[0.5, -0.5], [-0.5, -0.5], [0, 0, -1]],
    [[-0.5, -0.5], [-0.5, 0.5], [-1, 0, 0]],
    [[-0.5, 0.5], [0.5, 0.5], [0, 0, 1]],
  ];
  sides.forEach(([a, b, n], f) => {
    const [u0, u1] = [f * strip, (f + 1) * strip];
    quad([[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], top(b[0]), b[1]], [a[0], top(a[0]), a[1]]], n, [[u0, 0], [u1, 0], [u1, sideTop * top(b[0]) * WOOD_PART], [u0, sideTop * top(a[0]) * WOOD_PART]]);
  });
  const lift = Math.hypot(1, CUT);
  quad([[-0.5, top(-1), 0.5], [0.5, top(1), 0.5], [0.5, top(1), -0.5], [-0.5, top(-1), -0.5]], [-CUT / lift, 1 / lift, 0], [[0, (1 - strip / 3) * WOOD_PART], [strip, (1 - strip / 3) * WOOD_PART], [strip, WOOD_PART], [0, WOOD_PART]]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, CORNERS));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, CORNERS));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

/** flat pieces as one shape: each is its four corners (as they go round) and where of the painting each corner is */
class Flats {
  private position: number[] = [];
  private normal: number[] = [];
  private uv: number[] = [];
  private index: number[] = [];
  add(corners: readonly (readonly number[])[], uvs: readonly (readonly [number, number])[]): void {
    const first = this.position.length / CORNERS;
    const [a, b, c] = corners;
    const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize();
    corners.forEach((p, i) => {
      this.position.push(p[0], p[1], p[2]);
      this.normal.push(n.x, n.y, n.z);
      this.uv.push(...uvs[i]);
    });
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.position, CORNERS));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, CORNERS));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.index);
    return g;
  }
}

/** the rows of the picture of everything solid: the stake's wood below, over it a band of the cut's light wood again (so a stake's top has its own kind beside it) and a band of white for the boxes */
const GUARD = 8;
const BLANK = 8;
const SOLID_HIGH = STAKE_HIGH + GUARD + BLANK;
const CHANNELS = 4;
const FULL = 255;
/** where of the picture the wood of a stake ends (from its foot), and the point of the white band a box is painted with: its colour alone is seen */
const WOOD_PART = STAKE_HIGH / SOLID_HIGH;
const BLANK_AT: readonly [number, number] = [0.5, 1 - BLANK / 2 / SOLID_HIGH];

function solidPixels(): Uint8Array {
  const row = STAKE_WIDE * CHANNELS;
  const px = new Uint8Array(row * SOLID_HIGH).fill(FULL);
  const stake = stakePixels();
  px.set(stake.subarray(0, GUARD * row), BLANK * row);
  px.set(stake, (BLANK + GUARD) * row);
  return px;
}

/** a box whose every corner is the white point of the solid picture */
function blankBox(): THREE.BufferGeometry {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const uv = box.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, BLANK_AT[0], BLANK_AT[1]);
  return box;
}

/** many shapes as one, each put by its own matrix and painted with its own colour (the colour of every corner of it) */
class Solids {
  private position: number[] = [];
  private normal: number[] = [];
  private uv: number[] = [];
  private colour: number[] = [];
  private index: number[] = [];
  private point = new THREE.Vector3();
  private turn = new THREE.Matrix3();
  add(shape: THREE.BufferGeometry, matrix: THREE.Matrix4, colour: THREE.Color): void {
    const first = this.position.length / CORNERS;
    const [position, normal, uv] = [shape.getAttribute("position"), shape.getAttribute("normal"), shape.getAttribute("uv")];
    this.turn.getNormalMatrix(matrix);
    for (let i = 0; i < position.count; i++) {
      this.point.fromBufferAttribute(position, i).applyMatrix4(matrix);
      this.position.push(this.point.x, this.point.y, this.point.z);
      this.point.fromBufferAttribute(normal, i).applyMatrix3(this.turn).normalize();
      this.normal.push(this.point.x, this.point.y, this.point.z);
      this.uv.push(uv.getX(i), uv.getY(i));
      this.colour.push(colour.r, colour.g, colour.b);
    }
    const index = shape.getIndex() as THREE.BufferAttribute;
    for (let i = 0; i < index.count; i++) this.index.push(first + index.getX(i));
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.position, CORNERS));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, CORNERS));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.colour, CORNERS));
    g.setIndex(this.index);
    return g;
  }
}

export function createFenceView(fence: Fence, wood: { log: THREE.Material; leaves: THREE.Material }): FenceView {
  const root = new THREE.Group();
  root.name = "fence";
  root.position.y = GROUND_TOP;
  const owned: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(t: T): T => {
    owned.push(t);
    return t;
  };
  const dummy = new THREE.Object3D();
  const colour = new THREE.Color();

  /* ---------- everything solid: the stakes and the posts, and every box (the caps, the jars, the birds' houses, the stones and roots of the arches, the flowers) ---------- */
  const solidMap = keep(pixelTexture(solidPixels(), STAKE_WIDE, SOLID_HIGH, { srgb: true, anisotropy: 4, clamp: true }));
  const stake = stakeGeometry();
  const BOX = keep(new THREE.BoxGeometry(1, 1, 1));
  const blank = blankBox();
  const solids = new Solids();
  for (const s of fence.stakes) {
    dummy.position.set(s.at[0], 0, s.at[1]);
    dummy.rotation.set(s.lean[0], s.yaw, s.lean[1], "YXZ");
    dummy.scale.set(s.wide, s.high, s.wide);
    dummy.updateMatrix();
    solids.add(stake, dummy.matrix, colour.set(s.tone));
  }
  for (const p of fence.pieces) {
    dummy.position.set(...p.at);
    dummy.rotation.set(0, p.yaw, p.roll, "YXZ");
    dummy.scale.set(...p.size);
    dummy.updateMatrix();
    solids.add(blank, dummy.matrix, colour.set(p.colour));
  }
  const solidStuff = keep(new THREE.MeshLambertMaterial({ map: solidMap, vertexColors: true }));
  const solid = new THREE.Mesh(keep(solids.geometry()), solidStuff);
  solid.name = "fence.solid";
  root.add(solid);

  /* ---------- the two leaves of the wicket gate: pales on two rails with a brace, each turning about its hinge ---------- */
  const leaves: { mesh: THREE.Mesh; shut: number; way: number }[] = [];
  const { wicket } = fence;
  if (wicket) {
    const { leaf } = FENCE.wicket;
    const wide = wicket.long / leaf.pales;
    // (a leaf is made along its own x from the hinge)
    const leafOf = (side: number): THREE.BufferGeometry => {
      const made = new Solids();
      const put = (shape: THREE.BufferGeometry, at: readonly [number, number, number], size: readonly [number, number, number], tone: number, roll = 0): void => {
        dummy.position.set(...at);
        dummy.rotation.set(0, 0, roll, "YXZ");
        dummy.scale.set(...size);
        dummy.updateMatrix();
        made.add(shape, dummy.matrix, colour.set(tone));
      };
      for (let k = 0; k < leaf.pales; k++) {
        // the pales are higher toward the middle of the gate, so the two leaves make one soft arch
        const t = (k + 1 / 2) / leaf.pales;
        put(stake, [t * wicket.long, leaf.foot, 0], [wide * 0.8, leaf.high * (0.72 + 0.28 * Math.sin(t * HALF_TURN)) - leaf.foot, leaf.thick * 0.7], P.FENCE.tones[(k + (side > 0 ? 0 : 2)) % P.FENCE.tones.length]);
      }
      const back = leaf.thick * 0.6;
      const [low, high] = [leaf.foot + 0.24, leaf.high * 0.62];
      for (const y of [low, high]) put(blank, [wicket.long / 2, y, back], [wicket.long, 0.13, leaf.thick * 0.6], P.FENCE.knob);
      put(blank, [wicket.long / 2, (low + high) / 2, back], [Math.hypot(wicket.long - 0.2, high - low - 0.1), 0.11, leaf.thick * 0.5], P.FENCE.knob, Math.atan2(high - low - 0.1, wicket.long - 0.2));
      // a knob on the free end, on both its faces
      for (const s of [-1, 1]) put(blank, [wicket.long - wide / 2, leaf.high * 0.55, s * leaf.thick], [0.1, 0.1, leaf.thick], P.FENCE.stoneLight);
      return made.geometry();
    };
    wicket.hinges.forEach(([x, z], n) => {
      const side = n === 0 ? 1 : -1;
      const mesh = new THREE.Mesh(keep(leafOf(side)), solidStuff);
      mesh.name = "fence.wicket";
      mesh.position.set(x, 0, z);
      const [ax, az] = [wicket.along[0] * side, wicket.along[1] * side];
      const shut = Math.atan2(-az, ax);
      // it turns the way that brings its free end out of the village
      const way = Math.cos(shut + HALF_TURN) * wicket.out[0] - Math.sin(shut + HALF_TURN) * wicket.out[1] > 0 ? 1 : -1;
      mesh.rotation.y = shut;
      leaves.push({ mesh, shut, way });
      root.add(mesh);
    });
  }
  stake.dispose();
  blank.dispose();

  /* ---------- the woven sheets and the ivy ---------- */
  const half = 0.5;
  const edge = 0.5 / SHEET;
  const flats = new Flats();
  for (const s of fence.spans) {
    const long = s.periods / (SHEET / 16);
    flats.add([[s.a[0], 0, s.a[1]], [s.b[0], 0, s.b[1]], [s.b[0], FENCE.high, s.b[1]], [s.a[0], FENCE.high, s.a[1]]], [[0, half + edge], [long, half + edge], [long, 1 - edge], [0, 1 - edge]]);
  }
  for (const v of fence.ivy) {
    const long = Math.hypot(v.b[0] - v.a[0], v.b[1] - v.a[1]) / (SHEET / 16);
    const top = FENCE.high + 0.12;
    flats.add([[v.a[0], top - 2, v.a[1]], [v.b[0], top - 2, v.b[1]], [v.b[0], top, v.b[1]], [v.a[0], top, v.a[1]]], [[v.from, edge], [v.from + long, edge], [v.from + long, half - edge], [v.from, half - edge]]);
  }
  const sheetMap = keep(pixelTexture(sheetPixels(), SHEET, SHEET, { srgb: true, mipmaps: false }));
  // (the sheet keeps its sharp pixels far off too: made smaller by halves, its thin rods would melt into what is seen through)
  sheetMap.minFilter = THREE.NearestFilter;
  const sheets = new THREE.Mesh(keep(flats.geometry()), keep(new THREE.MeshLambertMaterial({ map: sheetMap, alphaTest: 0.5, side: THREE.DoubleSide })));
  sheets.name = "fence.sheets";
  root.add(sheets);

  /* ---------- what shines ---------- */
  const glowMaterial = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(WHITE), transparent: true, opacity: FENCE.shine.day, blending: THREE.AdditiveBlending, depthWrite: false }));
  const glows = new THREE.InstancedMesh(BOX, glowMaterial, Math.max(1, fence.glows.length));
  glows.name = "fence.glows";
  fence.glows.forEach((p, i) => {
    dummy.position.set(...p.at);
    dummy.rotation.set(0, p.yaw, p.roll, "YXZ");
    dummy.scale.set(...p.size);
    dummy.updateMatrix();
    glows.setMatrixAt(i, dummy.matrix);
    glows.setColorAt(i, colour.set(p.colour));
  });
  glows.count = fence.glows.length;
  root.add(glows);
  glows.renderOrder = 2;

  /* ---------- the wood of the edge ---------- */
  const edgeTrees = [...fence.trees.inner, ...fence.trees.outer];
  const faces = treeFaces(edgeTrees);
  // in the new look (src/look) the crowns of the edge are round heads of leaves inside the boxes of their blocks, as the crowns of the site are
  const round = lookMode() === "new";
  // with the file of the light model of a tree there (src/look/models.ts) a tree of the edge is that model, trunk and all, stood as instances
  const whole = round && hasModel(EDGE_TREE);
  if (whole)
    model(EDGE_TREE, (m) => {
      for (const mesh of stand(m, edgeTrees.map((t, n) => ({ at: [t.at[0], 0, t.at[1]] as const, scale: fitTo(m, t.height + EDGE_OVER, (EDGE_WIDE * Math.max(EDGE_TALL, t.height)) / EDGE_TALL), turn: n * EDGE_TURN })))) {
        mesh.name = "fence.wood.model";
        owned.push(mesh);
        root.add(mesh);
      }
    });
  for (const id of ["log", "leaves"] as const) {
    if (whole) continue;
    if (round && id === "leaves") {
      const crowns = crownsGeometry(edgeTrees);
      if (crowns) {
        const stuff = crownMaterial("leaves");
        owned.push(stuff);
        const mesh = new THREE.Mesh(keep(crowns), stuff);
        mesh.name = `fence.wood.${id}`;
        mesh.position.y = -GROUND_TOP;
        root.add(mesh);
      }
      continue;
    }
    const shape = new Flats();
    for (const f of faces) if (f.material === id) shape.add(f.corners, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    const mesh = new THREE.Mesh(keep(shape.geometry()), wood[id]);
    mesh.name = `fence.wood.${id}`;
    // (the faces are in the blocks of the world, whose ground is half a block up already)
    mesh.position.y = -GROUND_TOP;
    root.add(mesh);
  }
  for (const o of root.children) {
    const mesh = o as THREE.Mesh;
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) (mesh as THREE.InstancedMesh).computeBoundingSphere();
    else mesh.geometry.computeBoundingSphere();
  }
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1, 1, 1);

  /** how far the wicket gate is open, 0 to 1, whether it is to be open, and what it has done that no one has asked of yet */
  let open = 0;
  let wanted = false;
  let done: ("open" | "shut")[] = [];

  return {
    object: root,
    shine(night) {
      glowMaterial.opacity = FENCE.shine.day + (FENCE.shine.night - FENCE.shine.day) * night;
    },
    advance(tick, hero) {
      if (!wicket) return false;
      const [a, b] = wicket.posts;
      const away = hero ? Math.hypot(hero.x - (a[0] + b[0]) / 2, hero.z - (a[1] + b[1]) / 2) : Infinity;
      const want = away < FENCE.wicket.near + (wanted ? LET_GO : 0);
      if (want !== wanted) done.push(want ? "open" : "shut");
      wanted = want;
      const goal = want ? 1 : 0;
      if (open === goal) return false;
      const step = tick.still ? 1 : tick.dt / FENCE.wicket.seconds;
      open = goal > open ? Math.min(goal, open + step) : Math.max(goal, open - step);
      for (const { mesh, shut, way } of leaves) mesh.rotation.y = shut + way * HALF_TURN * smooth(open);
      return true;
    },
    heard() {
      const said = done;
      done = [];
      return said;
    },
    dispose() {
      root.removeFromParent();
      root.traverse((o) => {
        const mesh = o as THREE.InstancedMesh;
        if (mesh.isInstancedMesh) mesh.dispose();
      });
      owned.forEach((o) => o.dispose());
    },
  };
}
