import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeLook, type DragonLook } from "./look";
import * as P from "./palette";
import { JointedSkin, ballsOf, type Form } from "./skin";
import { BACK_LINK, FRONT_LINK, NSEG, bodyRad, frameOf, linkAt, spine, type Frame } from "./spine";
import { Atlas, chk, flatCol, G_CLAW, G_EMBER, G_EYE, G_SCALE, GLOW_KINDS, Grid, hsh, redCol, V, VS, type ColourFn } from "./voxel";

/**
 * the dragon's body made of blocks: 28 links of the trunk and tail, four legs of three or four bones, two wings (the open one in two parts, a hand that folds, and
 * the folded one that is shown in sleep), the head with its jaw and lids, the tip of the tail, the smoke from the nostrils and the glows. every number is in units of
 * the body, as the prototype wrote them (docs/story-pack-k2-cas/prototypes/castle-inner.html, "дракон"); the shape, the sizes and the colours are as they were.
 *
 * each part keeps its own joint (a group that the dragon turns), but the faces of all the parts are drawn together: one mesh for each material and each thing that is shown or hidden as a whole
 * (the body with its legs, head and tail; each open wing; each folded wing). a face follows its part's joint as a bone (a skinned mesh whose every corner has the one bone of its part), so the
 * dragon is a dozen drawings and not a hundred and twenty, and it moves as it did.
 */

export type LegRig = { front: boolean; j: THREE.Group[]; P: THREE.Vector3[]; len: number[]; r: number[] };

/**
 * the heel and the toe of a paw, from the pivot of its foot joint in the units of the body at rest: the paw lies flat on the ground at the height of the sole,
 * the front one a little over 2.5 long, the back one a little over 2.3. a paw touches the ground with the lower of the two (a back paw may stand on its toes).
 */
export const SOLE_FRONT: readonly (readonly [number, number, number])[] = [
  [-0.25, -0.8, 0],
  [2.55, -0.8, 0],
];
export const SOLE_BACK: readonly (readonly [number, number, number])[] = [
  [0, -0.55, 0],
  [2.35, -0.55, 0],
];
export type WingRig = { g: THREE.Group; s: number; hand: THREE.Group; axis: THREE.Vector3; sg: number; f: THREE.Group };

/**
 * the one claw of a finger on the right front paw (the right of a body that faces +x is +z), in the units of the body at rest: its root on the top of the paw over the middle of its toes, its
 * tip some 2.8 ahead and a little lower, a unit past the claws of the toes. shrunk to this share of its size it is hidden in its root (no dragon shows it but the one that pokes with it)
 */
export const TALON_ROOT = new THREE.Vector3(9.4, 0.78, 3.6);
export const TALON_TIP = new THREE.Vector3(12.2, 0.32, 3.6);
export const TALON_HIDDEN = 0.001;

export type Rig = {
  /** the whole dragon: what a place puts in the scene */
  root: THREE.Group;
  body: THREE.Group;
  links: THREE.Group[];
  legs: LegRig[];
  /** the one claw of a finger on the right front paw: a part that turns from its root (`TALON_ROOT`), hidden at the scale `TALON_HIDDEN` and put out to 1 */
  talon: THREE.Group;
  wings: WingRig[];
  tailTip: THREE.Group;
  headComp: THREE.Group;
  headYaw: THREE.Group;
  head: THREE.Group;
  jaw: THREE.Group;
  lids: THREE.Mesh[];
  smoke: THREE.Mesh[];
  halos: THREE.Sprite[];
  look: DragonLook;
  /** the joints of the parts as the bones of the drawn meshes, and the picture of the colours of the faces (the model's, shared by every copy) */
  skeleton: THREE.Skeleton;
  atlas: THREE.DataTexture;
  /** the geometry the grids made, for `dispose` */
  made: THREE.BufferGeometry[];
  dispose(): void;
};

/** what a part's grid made: its faces for each kind of glow (whole, then in the larger blocks of `AFAR`), the joint they follow, and the thing whose showing shows them */
type Piece = { bone: THREE.Object3D; show: THREE.Object3D; forms: (THREE.BufferGeometry | null)[][] };
/** how many times larger the blocks of the forms for afar are */
const AFAR: readonly number[] = [2, 4];
const BONES_PER_CORNER = 4;
/** the whole weight of a corner's one bone, as a byte read as a part of one */
const WHOLE_WEIGHT = 255;
/** the geometry is in whole blocks (voxel.ts): a bone's inverse of rest scales it to the units of the body, so a corner is where the joint puts it, as before */
const blockScale = (): THREE.Matrix4 => new THREE.Matrix4().makeScale(VS, VS, VS);

const RING_STEPS = 560;
const SCALE_EVERY = 18;
const SPIKE_EVERY = 13;
const BELLY_BAND = 8;
const HEAD_SCALE = 1.3;
const HEAD_REACH = 0.7;
/** how many of the rings of the trunk are filled between two pauses of the model made a step at a time */
const RINGS_PER_STEP = 3;
/** how many rows of a triangle of a wing's skin are filled between two pauses */
const TRI_ROWS = 48;

/**
 * the model is made once for the page (for each way of writing colours) and kept: every dragon after the first (the nest's, the statuette of the vestibule, the dragon of the world) is a copy
 * of it, with the same geometry and materials of its own (each dragon's glows breathe by itself), and nothing is filled block by block again. the first may be made ahead a part at a time
 * (`warmRig`), so a room made ahead never makes it in one long step.
 */
const models = new Map<boolean, Rig>();
const begun = new Map<boolean, Generator<void, Rig, void>>();
let modelsMade = 0;

/** how many models were made from their blocks since the page began (for the checks: one for each way of writing colours) */
export const rigsMade = (): number => modelsMade;

/** the model made ahead, a part at each step; nothing when it is made */
export function* warmRig(raw: boolean): Generator<void, void, void> {
  while (!models.has(raw)) {
    let steps = begun.get(raw);
    if (!steps) {
      steps = rigSteps(raw);
      begun.set(raw, steps);
    }
    const step = steps.next();
    if (step.done) {
      begun.delete(raw);
      // the one that made it keeps it: a second that made parts of the same finds it kept
      if (step.value) keepModel(raw, step.value);
      return;
    }
    yield;
  }
}

function keepModel(raw: boolean, rig: Rig): void {
  modelsMade++;
  // the geometry is the page's: a room that lets go of a dragon does not let go of it (kit/realize.ts)
  for (const g of rig.made) g.userData.shared = true;
  models.set(raw, rig);
}

/** a dragon's rig: a copy of the model, made at once if it was not made before */
export function buildRig(raw: boolean): Rig {
  const warm = warmRig(raw);
  while (!warm.next().done);
  return copyRig(models.get(raw) as Rig);
}

/** a copy of the model: its groups and meshes again (the same geometry), the materials of a look of its own, the lids' and the smoke's materials copied */
function copyRig(m: Rig): Rig {
  const look = makeLook(m.look.look.raw);
  const swap = new Map<THREE.Material, THREE.Material>([
    [m.look.body, look.body],
    [m.look.haloMaterial, look.haloMaterial],
    ...m.look.glows.map((g, i): [THREE.Material, THREE.Material] => [g, look.glows[i]]),
  ]);
  const own: THREE.Material[] = [];
  const materialOf = (from: THREE.Material): THREE.Material => {
    let to = swap.get(from);
    if (!to) {
      to = from.clone();
      swap.set(from, to);
      own.push(to);
    }
    return to;
  };
  const root = m.root.clone(true);
  const twin = new Map<THREE.Object3D, THREE.Object3D>();
  const pair = (a: THREE.Object3D, b: THREE.Object3D): void => {
    twin.set(a, b);
    a.children.forEach((c, i) => pair(c, b.children[i]));
  };
  pair(m.root, root);
  root.traverse((o) => {
    const drawn = o as THREE.Mesh | THREE.Sprite;
    if (drawn.material && !Array.isArray(drawn.material)) drawn.material = materialOf(drawn.material) as never;
  });
  const of = <T extends THREE.Object3D>(o: T): T => twin.get(o) as T;
  // the copy's meshes follow the copy's joints
  const skeleton = new THREE.Skeleton(
    m.skeleton.bones.map((b) => of(b)),
    m.skeleton.bones.map(() => blockScale()),
  );
  root.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) (o as THREE.SkinnedMesh).bind(skeleton, new THREE.Matrix4());
  });
  look.cells.value = m.atlas;
  return {
    root,
    body: of(m.body),
    links: m.links.map(of),
    legs: m.legs.map((L) => ({ front: L.front, j: L.j.map(of), P: L.P.map((p) => p.clone()), len: [...L.len], r: [...L.r] })),
    talon: of(m.talon),
    wings: m.wings.map((w) => ({ g: of(w.g), s: w.s, hand: of(w.hand), axis: w.axis.clone(), sg: w.sg, f: of(w.f) })),
    tailTip: of(m.tailTip),
    headComp: of(m.headComp),
    headYaw: of(m.headYaw),
    head: of(m.head),
    jaw: of(m.jaw),
    lids: m.lids.map(of),
    smoke: m.smoke.map(of),
    halos: m.halos.map(of),
    look,
    skeleton,
    atlas: m.atlas,
    made: [],
    dispose() {
      look.dispose();
      own.forEach((x) => x.dispose());
      skeleton.dispose();
    },
  };
}

/** the model made from its blocks, a part at each step (the trunk a few rings at a time, a leg, a wing, the head) */
function* rigSteps(raw: boolean): Generator<void, Rig, void> {
  const look = makeLook(raw);
  const made: THREE.BufferGeometry[] = [];
  const atlas = new Atlas();
  const pieces: Piece[] = [];
  // (the dragon of a room is always near: it has no forms for afar)
  const afar = raw ? [] : AFAR;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const halos: THREE.Sprite[] = [];
  const BACK = P.BACK;
  const SIDE = P.SIDE;
  const BELLY = P.BELLY;
  const claw = flatCol(0, G_CLAW);
  const back1 = flatCol(BACK[1]);
  const red = (y: number): ColourFn => redCol(y, BACK, SIDE);
  const boneC: ColourFn = (_x, _y, _z, i, j, k) => [SIDE[chk(i, j, k)], 0];
  const fingC: ColourFn = (_x, _y, _z, i, j, k) => [BACK[chk(i, j, k)], 0];
  /** the faces of a grid, a part at each step, kept to be drawn following the joint `into`, shown with `show` (the body by default) */
  function* put(g: Grid, into: THREE.Object3D, show: THREE.Object3D = body): Generator<void, void, void> {
    const forms = [yield* g.geometrySteps(raw, atlas)];
    for (const times of afar) forms.push(yield* (yield* g.coarser(times)).geometrySteps(raw, atlas));
    pieces.push({ bone: into, show, forms });
  }

  function halo(parent: THREE.Object3D, x: number, y: number, z: number, s: number): void {
    const sp = new THREE.Sprite(look.haloMaterial);
    sp.position.set(x, y, z);
    sp.scale.set(s, s, s);
    sp.userData.s = s;
    parent.add(sp);
    halos.push(sp);
  }

  /* ---------- the links of the trunk and tail, the crest, the glowing scales ---------- */
  const tailTip = new THREE.Group();
  const tailF = frameOf(spine, 0);
  const grids: Grid[] = Array.from({ length: NSEG }, () => new Grid());
  const gridFor = (t: number): Grid => grids[Math.max(0, Math.min(NSEG - 1, Math.floor(t * NSEG)))];
  {
    let f: Frame | null = null;
    const d = new THREE.Vector3();
    for (let n = 0; n <= RING_STEPS; n++) {
      const t = n / RING_STEPS;
      f = frameOf(spine, t, f);
      const r = bodyRad(t);
      const R = r[0] + VS;
      const p = f.p;
      const band = Math.floor(n / BELLY_BAND);
      const line = n % BELLY_BAND === 0;
      const gg = gridFor(t);
      const i0 = Math.floor((p.x - R) / VS);
      const i1 = Math.floor((p.x + R) / VS);
      const j0 = Math.floor((p.y - R) / VS);
      const j1 = Math.floor((p.y + R) / VS);
      const k0 = Math.floor((p.z - R) / VS);
      const k1 = Math.floor((p.z + R) / VS);
      for (let i = i0; i <= i1; i++)
        for (let j = j0; j <= j1; j++)
          for (let k = k0; k <= k1; k++) {
            // the thin slice of the ring is asked first: most cells of the box are out of it, and asking the grid is the long part
            d.set((i + 0.5) * VS - p.x, (j + 0.5) * VS - p.y, (k + 0.5) * VS - p.z);
            if (Math.abs(d.dot(f.T)) > VS * 0.6) continue;
            if (gg.has(i, j, k)) continue;
            const u = d.dot(f.L) / r[0];
            const w = d.dot(f.D) / r[1];
            if (u * u + w * w > 1) continue;
            const a = Math.abs(Math.atan2(u, w)) / Math.PI;
            const nz = hsh(i, j, k);
            let col: number;
            if (a < 0.3 + (nz - 0.5) * 0.09) col = BACK[chk(i, j, k)];
            else if (a < 0.69 + (nz - 0.5) * 0.07) col = SIDE[chk(i, j, k)];
            else col = line ? P.BELLY_LINE : BELLY[band & 1];
            gg.set(i, j, k, col, 0);
          }
      if (n % RINGS_PER_STEP === 0) yield;
    }
    // the glowing scales along the sides of the back
    f = null;
    for (let n = 0; n <= RING_STEPS; n++) {
      const t = n / RING_STEPS;
      f = frameOf(spine, t, f);
      if (n % SCALE_EVERY !== 0 || t < 0.07 || t > 0.975) continue;
      const r = bodyRad(t);
      for (const s of [1, -1]) {
        const a = 0.62 * s;
        const q = f.p.clone().addScaledVector(f.D, Math.cos(a) * r[1] * 0.98).addScaledVector(f.L, Math.sin(a) * r[0] * 0.98);
        gridFor(t).at(q, 0, G_SCALE);
        if (r[0] > 1) gridFor(t).at(q.addScaledVector(f.T, VS), 0, G_SCALE);
      }
    }
    yield;
    // the crest of spikes
    f = null;
    let si = 0;
    for (let n = 0; n <= RING_STEPS; n++) {
      const t = n / RING_STEPS;
      f = frameOf(spine, t, f);
      if (n % SPIKE_EVERY !== 0 || t > 0.985 || t < 0.02) continue;
      const r = bodyRad(t);
      const h = r[0] * 0.8 + 0.35;
      const m = Math.ceil(h / VS);
      si++;
      for (let j = 0; j < m; j++) {
        const c = f.p.clone().addScaledVector(f.D, r[1] - VS + j * VS).addScaledVector(f.T, -j * VS * 0.5);
        const w = (r[0] * 0.2 + 0.06) * (1 - j / m);
        const tip = j === m - 1;
        for (let a = -w; a <= w + 1e-6; a += VS * 0.5) {
          const q = c.clone().addScaledVector(f.L, a);
          gridFor(t).at(q, tip && si % 2 === 0 ? 0 : tip ? P.SPIKE_TIP : BACK[1], tip && si % 2 === 0 ? G_EMBER : 0);
          if (j < m * 0.6) gridFor(t).at(q.addScaledVector(f.T, VS), BACK[1], 0);
        }
      }
    }
  }

  /* ---------- the legs: each has its own bones and joints, and its own grid ---------- */
  const legF = new THREE.Group();
  const legB = new THREE.Group();
  const legs: LegRig[] = [];
  let talon: THREE.Group | null = null;
  const V0 = V(0, 0, 0);
  /** a bone of a leg: its blocks filled, a pause, its faces made a part at a time */
  function* part(par: THREE.Object3D, piv: THREE.Vector3, parPiv: THREE.Vector3, make: (g: Grid) => void): Generator<void, THREE.Group, void> {
    const g = new THREE.Group();
    g.position.copy(piv).sub(parPiv);
    par.add(g);
    const h = new THREE.Group();
    h.position.copy(piv).multiplyScalar(-1);
    g.add(h);
    const grid = new Grid();
    make(grid);
    yield;
    yield* put(grid, h);
    return g;
  }
  const paw = (c: THREE.Vector3, G: Grid): void => {
    G.ell(c, V(1.05, 0.62, 1.1), red(c.y + 0.25));
    for (const o of [-0.72, -0.24, 0.24, 0.72]) {
      const a = V(c.x + 0.6, 0.42, c.z + o);
      const b = V(c.x + 1.75, 0.38, c.z + o * 1.35);
      G.cap(a, b, 0.34, 0.28, red(0.62));
      G.ell(V(b.x - 0.2, 0.62, b.z), V(0.3, 0.2, 0.3), flatCol(BACK[0]));
      G.cap(V(b.x + 0.1, 0.42, b.z), V(b.x + 1.0, 0.12, b.z + o * 0.15), 0.22, 0.07, claw);
    }
  };
  for (const s of [1, -1]) {
    const S = V(3.6, 3.3, 2.8 * s);
    const E = V(5.1, 1.6, 3.7 * s);
    const W = V(7.8, 0.8, 3.6 * s);
    const upper = yield* part(legF, S, V0, (G) => {
      G.ell(V(3.5, 3.5, 2.5 * s), V(2.0, 2.1, 1.5), red(4.2));
      G.cap(V(3.7, 3.2, 3 * s), E, 1.35, 1.05, red(3.6));
      G.cap(V(4.9, 1.9, 3.9 * s), V(3.8, 2.5, 4.5 * s), 0.34, 0.08, back1);
    });
    yield;
    const fore = yield* part(upper, E, S, (G) => {
      G.cap(E, W, 1.05, 0.72, red(1.9));
      G.ell(V(6, 1.55, 3.75 * s), V(1.2, 1.0, 1.05), red(2.1));
    });
    yield;
    const hand = yield* part(fore, W, E, (G) => paw(V(8.6, 0.5, 3.6 * s), G));
    legs.push({ front: true, j: [upper, fore, hand], P: [S, E, W], len: [], r: [] });
    if (s === 1) {
      // the one claw of a finger on the right front paw (25.12.2026): over the middle of its toes, longer than theirs, of their colour.
      // it is a part of its own that turns from its root on the top of the paw, and is shrunk into that root until a gesture puts it out (dragon.ts)
      talon = yield* part(hand, TALON_ROOT, W, (G) => G.cap(TALON_ROOT, TALON_TIP, 0.36, 0.08, claw));
      talon.scale.setScalar(TALON_HIDDEN);
    }
    yield;
    const H = V(-3.3, 2.8, 3.0 * s);
    const K = V(-0.7, 2.0, 4.4 * s);
    const A = V(-3.5, 0.9, 4.8 * s);
    const Fp = V(-1.7, 0.55, 4.9 * s);
    const thigh = yield* part(legB, H, V0, (G) => {
      G.ell(V(-3.1, 2.8, 2.9 * s), V(2.5, 2.35, 1.7), red(3.6));
      G.cap(V(-3.4, 2.7, 3.2 * s), K, 1.6, 1.2, red(3.1));
      G.cap(V(-0.5, 2.3, 4.6 * s), V(0.5, 3.0, 5.2 * s), 0.3, 0.08, back1);
    });
    yield;
    const shin = yield* part(thigh, K, H, (G) => G.cap(K, A, 1.1, 0.7, red(2.3)));
    const meta = yield* part(shin, A, K, (G) => G.cap(A, Fp, 0.66, 0.6, red(1.2)));
    yield;
    const foot = yield* part(meta, Fp, A, (G) => paw(V(-1.1, 0.5, 4.9 * s), G));
    legs.push({ front: false, j: [thigh, shin, meta, foot], P: [H, K, A, Fp], len: [], r: [] });
    yield;
  }
  // the lengths of the bones and their angles at rest, in the plane of forward and up
  for (const L of legs) {
    for (let i = 0; i < L.P.length - 1; i++) {
      const dx = L.P[i + 1].x - L.P[i].x;
      const dy = L.P[i + 1].y - L.P[i].y;
      L.len.push(Math.hypot(dx, dy));
      L.r.push(Math.atan2(dy, dx));
    }
    if (!L.front && L.r[1] > 0) L.r[1] -= Math.PI * 2;
  }

  /* ---------- the links, on which the legs, the wings and the tail's tip are hung ---------- */
  const links: THREE.Group[] = [];
  const linkP: THREE.Vector3[] = [];
  for (let k = 0; k < grids.length; k++) {
    const fr = frameOf(spine, linkAt(k));
    const g = new THREE.Group();
    g.position.copy(fr.p);
    body.add(g);
    const h = new THREE.Group();
    h.position.copy(fr.p).multiplyScalar(-1);
    g.add(h);
    yield* put(grids[k], h);
    links.push(g);
    linkP.push(fr.p.clone());
    yield;
  }
  links[FRONT_LINK].children[0].add(legF);
  links[BACK_LINK].children[0].add(legB);
  {
    // the tip of the tail is a part of its own, so it can sway
    const H = new Grid();
    for (let a = -6; a <= 6; a++)
      for (let b = 0; b <= 11; b++) {
        const w = b < 4 ? b * 1.5 : (11 - b) * 0.86;
        if (Math.abs(a) <= w) H.set(a, 0, b, 0, G_EMBER);
      }
    for (let a = -1; a <= 1; a++)
      for (let b = -3; b < 1; b++) {
        H.set(a, 0, b, BACK[1], 0);
        H.set(a, 1, b, BACK[1], 0);
      }
    tailTip.position.copy(tailF.p).addScaledVector(tailF.T, -0.3);
    tailTip.rotation.y = Math.atan2(-tailF.T.x, -tailF.T.z);
    yield* put(H, tailTip);
    halo(tailTip, 0, 0.1, 1.4, 3.4);
    links[0].add(tailTip);
    tailTip.position.sub(linkP[0]);
  }

  /* ---------- the wings: the shoulder with the inner skin, the hand with three fingers that folds, and the folded wing for sleep ---------- */
  const wings: WingRig[] = [];
  /** a triangle of skin, a pause after every TRI_ROWS rows of it */
  function* tri(G: Grid, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ka: number, kb: number, kc: number): Generator<void, void, void> {
    const n = Math.ceil(Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) / (VS * 0.5));
    const p = new THREE.Vector3();
    for (let i = 0; i <= n; i++) {
      if (i % TRI_ROWS === TRI_ROWS - 1) yield;
      for (let j = 0; j <= n - i; j++) {
        const u = i / n;
        const v = j / n;
        const w = 1 - u - v;
        p.set(a.x * w + b.x * u + c.x * v, a.y * w + b.y * u + c.y * v, a.z * w + b.z * u + c.z * v);
        const kk = ka * w + kb * u + kc * v;
        const ix = Math.floor(p.x / VS);
        const iy = Math.floor(p.y / VS);
        const iz = Math.floor(p.z / VS);
        const q = kk * 3.2 + (hsh(ix, iy, iz) - 0.5) * 0.9;
        G.set(ix, iy, iz, P.MEMBRANE[Math.max(0, Math.min(3, Math.round(q)))], 0, true);
      }
    }
  }
  /** the skin between two bones, in seven triangles, with a pause after each (it is the long part of a wing) */
  function* panel(G: Grid, c: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, sag: number): Generator<void, void, void> {
    const n = 7;
    let prev = a;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const p = a.clone().lerp(b, t);
      p.lerp(c, Math.sin(Math.PI * t) * sag);
      yield* tri(G, c, prev, p, 0, 1, 1);
      prev = p;
      yield;
    }
  }
  const ws = links[FRONT_LINK];
  for (const s of [1, -1]) {
    const g = new THREE.Group();
    const wroot = V(2.9, 5.7, 1.5 * s);
    g.position.copy(wroot).sub(linkP[FRONT_LINK]);
    ws.add(g);
    const Gi = new Grid();
    const Go = new Grid();
    const R = (x: number, y: number, z: number): THREE.Vector3 => V(x - wroot.x, y - wroot.y, z * s - wroot.z);
    const o = V(0, 0, 0);
    const el = R(0.6, 10.6, 5.4);
    const wr = R(4.3, 14.4, 9.6);
    const f = [R(8.8, 15.6, 12.6), R(2.8, 16.8, 18), R(-3.8, 13.6, 19), R(-8.6, 8.8, 15.8)];
    const anc = R(-4.4, 4.9, 2.2);
    // the shoulder: the bones of the arm and the inner part of the skin
    Gi.cap(o, el, 0.75, 0.5, boneC);
    Gi.cap(el, wr, 0.5, 0.36, boneC);
    Gi.ell(wr, V(0.5, 0.5, 0.5), boneC);
    Gi.cap(wr.clone().add(V(0.2, 0.3, 0)), wr.clone().add(V(1.0, 1.5, 0)), 0.24, 0.07, claw);
    Gi.cap(wr, f[3], 0.3, 0.12, fingC);
    {
      const dir = f[3].clone().sub(wr).normalize();
      Gi.cap(f[3], f[3].clone().addScaledVector(dir, 0.6), 0.13, 0.06, claw);
    }
    yield;
    yield* panel(Gi, el, f[3], anc, 0.16);
    yield* tri(Gi, el, wr, f[3], 0.1, 0, 1);
    yield;
    yield* tri(Gi, o, el, anc, 0, 0.1, 0.8);
    yield;
    yield* put(Gi, g, g);
    yield;
    // the hand: three fingers and the skin between them, from the wrist
    const hand = new THREE.Group();
    hand.position.copy(wr);
    g.add(hand);
    const z0 = V(0, 0, 0);
    const h = f.map((p) => p.clone().sub(wr));
    for (const n of [0, 1, 2]) {
      const p = h[n];
      Go.cap(z0, p, 0.3, 0.12, fingC);
      const dir = p.clone().normalize();
      Go.cap(p, p.clone().addScaledVector(dir, 0.6), 0.13, 0.06, claw);
      for (let q = 1; q < 6; q++) {
        const pt = p.clone().multiplyScalar(q / 6.3);
        Go.at(pt.clone().add(V(0, 0, VS * s)), 0, G_SCALE);
        Go.at(pt.clone().add(V(0, 0, -VS * s)), 0, G_SCALE);
      }
      yield;
    }
    yield;
    yield* panel(Go, z0, h[0], h[1], 0.2);
    yield* panel(Go, z0, h[1], h[2], 0.2);
    yield* panel(Go, z0, h[2], h[3], 0.2);
    yield* put(Go, hand, g);
    yield;
    // the hand folds about the last finger; which way is down depends on the side
    const axis = h[3].clone().normalize();
    const test = h[1].clone().applyAxisAngle(axis, 0.3);
    const sg = test.y < h[1].y ? 1 : -1;
    // the folded wing: the shoulder, the elbow and the fingers gathered along the side
    const fg = new THREE.Group();
    fg.position.copy(g.position);
    ws.add(fg);
    const Gf = new Grid();
    const fe = V(-5, 1.3, 1.1 * s);
    const fw = V(-0.6, 1.9, 1.9 * s);
    const ft = [V(-9.2, 0.6, 3.4 * s), V(-9.8, -0.6, 3.5 * s), V(-9.3, -1.8, 3.5 * s)];
    Gf.cap(o, fe, 0.7, 0.5, boneC);
    Gf.cap(fe, fw, 0.5, 0.36, boneC);
    Gf.ell(fw, V(0.5, 0.5, 0.5), boneC);
    Gf.cap(fw.clone().add(V(0.2, 0.3, 0)), fw.clone().add(V(1.1, 1.2, 0)), 0.24, 0.07, claw);
    for (const q of ft) {
      Gf.cap(fw, q, 0.3, 0.12, fingC);
      const dir = q.clone().sub(fw).normalize();
      Gf.cap(q, q.clone().addScaledVector(dir, 0.6), 0.13, 0.06, claw);
    }
    yield;
    yield* tri(Gf, fw, ft[0], ft[1], 0, 1, 1);
    yield* tri(Gf, fw, ft[1], ft[2], 0, 1, 1);
    yield;
    yield* tri(Gf, fe, fw, ft[0], 0.2, 0, 1);
    yield* tri(Gf, o, fe, fw, 0, 0.3, 0.5);
    yield;
    yield* put(Gf, fg, fg);
    fg.visible = false;
    wings.push({ g, s, hand, axis, sg, f: fg });
    yield;
  }

  /* ---------- the head: shorter and fuller, the eyes look forward from under the brows ---------- */
  const headComp = new THREE.Group();
  const headYaw = new THREE.Group();
  const head = new THREE.Group();
  const jaw = new THREE.Group();
  const lids: THREE.Mesh[] = [];
  {
    const f = frameOf(spine, 1);
    const K = HEAD_SCALE;
    const G = new Grid();
    headComp.position.copy(f.p).addScaledVector(f.T, HEAD_REACH);
    body.add(headComp);
    headComp.add(headYaw);
    headYaw.add(head);
    const k = (x: number, y: number, z: number): THREE.Vector3 => V(x * K, y * K, z * K);
    const hc = red(0.95 * K);
    // the shape of the head is given in slices: a wedge on top (the broad skull narrows to the nose), a step at the eyes
    const PX = [-1.6, -1.0, 0, 0.95, 1.05, 1.6, 2.3, 2.8, 3.05];
    const PW = [1.1, 1.5, 1.72, 1.72, 1.1, 1.02, 0.92, 0.8, 0.5];
    const PT = [0.9, 1.25, 1.3, 1.0, 0.7, 0.5, 0.38, 0.3, 0.1];
    const PB = [-0.95, -1.2, -1.25, -1.2, -1.12, -1.08, -1.02, -0.95, -0.75];
    const pr = (A: readonly number[], x: number): number => {
      if (x <= PX[0]) return A[0];
      for (let n = 1; n < PX.length; n++)
        if (x <= PX[n]) {
          const t = (x - PX[n - 1]) / (PX[n] - PX[n - 1]);
          return A[n - 1] + (A[n] - A[n - 1]) * t;
        }
      return A[A.length - 1];
    };
    G.fill(
      k(-1.6, -1.3, -1.75),
      k(3.05, 1.35, 1.75),
      (x0, y0, z0) => {
        const x = x0 / K;
        const y = y0 / K;
        const z = z0 / K;
        const w = pr(PW, x);
        const t = pr(PT, x);
        const b = pr(PB, x);
        const c = (t + b) / 2;
        const h = (t - b) / 2;
        return Math.pow(Math.abs(z) / w, 2.6) + Math.pow(Math.abs(y - c) / h, 2.6) <= 1;
      },
      hc,
    );
    yield;
    // the ridge of the nose is coloured only
    for (const v of [...G.m.values()]) {
      const x = ((v[0] + 0.5) * VS) / K;
      const y = ((v[1] + 0.5) * VS) / K;
      const z = Math.abs(((v[2] + 0.5) * VS) / K);
      if (x > 1.1 && x < 2.85 && z < 0.32 && y > pr(PT, x) - 0.22) G.m.set(G.key(v[0], v[1], v[2]), [v[0], v[1], v[2], BACK[chk(v[0], v[1], v[2])], v[4]]);
    }
    const Z0 = Math.ceil((1.05 * K) / VS) + 1;
    const Y0 = 0;
    for (const s of [1, -1]) {
      const kz = (c: number): number => (s > 0 ? Z0 + c : -Z0 - c - 1);
      // an eye on a step looking forward: 3 cells by 3, the pupil a slit in the middle
      const CE = [
        [0, 0, 1],
        [0, 1, 2],
        [0, 2, 1],
        [1, 0, 1],
        [1, 1, 2],
        [1, 2, 1],
      ];
      let ex = 99;
      for (let c = 0; c <= 2; c++)
        for (let j = Y0; j <= Y0 + 1; j++)
          for (let i = 60; i > -20; i--)
            if (G.has(i, j, kz(c))) {
              ex = Math.min(ex, i);
              break;
            }
      for (let c = 0; c <= 2; c++)
        for (let j = Y0; j <= Y0 + 1; j++) {
          for (let i = ex + 1; i < ex + 16; i++) G.m.delete(G.key(i, j, kz(c)));
          for (let i = ex; i > ex - 4; i--) G.set(i, j, kz(c), SIDE[chk(i, j, c)], 0, true);
        }
      for (const e of CE) G.set(ex, Y0 + e[0], kz(e[1]), e[2] === 2 ? P.DARK_EYE : 0, e[2] === 2 ? 0 : G_EYE);
      for (let c = -1; c <= 3; c++) G.set(ex, Y0 - 1, kz(c), BACK[1], 0);
      halo(head, (ex + 2) * VS, (Y0 + 1) * VS, (s > 0 ? Z0 + 1.5 : -Z0 - 1.5) * VS, 1.4);
      // the brow runs along the edge of the skull
      G.cap(k(1.15, 0.5, 1.05 * s), k(0.4, 0.78, 1.68 * s), 0.17 * K, 0.17 * K, back1);
      {
        // the nostril
        const i = Math.floor((2.75 * K) / VS);
        const kk = Math.round((0.32 * K * s) / VS - 0.5);
        for (let j = 40; j > -20; j--)
          if (G.has(i, j, kk)) {
            G.set(i, j, kk, BACK[1], 0);
            break;
          }
      }
      const horn = (pts: THREE.Vector3[], r0: number, r1: number): void => {
        const cv = new THREE.CatmullRomCurve3(pts);
        const N = 14;
        let prev = cv.getPoint(0);
        for (let n = 1; n <= N; n++) {
          const t0 = (n - 1) / N;
          const t1 = n / N;
          const next = cv.getPoint(t1);
          G.cap(prev, next, r0 + (r1 - r0) * t0, r0 + (r1 - r0) * t1, (_x, _y, _z, i, j, kk, tt) => {
            const t = t0 + (t1 - t0) * tt;
            const nz = hsh(i, j, kk);
            if (t > 0.66 + (nz - 0.5) * 0.06) return [0, G_EMBER];
            return [t < 0.3 + (nz - 0.5) * 0.15 ? P.BONE[0] : t < 0.5 + (nz - 0.5) * 0.12 ? P.BONE[1] : P.BONE[2], 0];
          });
          prev = next;
        }
        const tip = pts[pts.length - 1];
        halo(head, tip.x, tip.y, tip.z, 1.7);
      };
      yield;
      horn([k(-0.5, 1.05, 0.85 * s), k(-2.0, 1.8, 1.4 * s), k(-3.5, 2.1, 1.65 * s), k(-4.8, 3.1, 1.4 * s), k(-5.5, 4.6, 1.0 * s)], 0.52 * K, 0.09);
      yield;
      horn([k(-0.8, 0.1, 1.5 * s), k(-2.0, 0.1, 2.25 * s), k(-3.2, 0.7, 2.5 * s)], 0.33 * K, 0.09);
      G.cap(k(-0.7, -0.85, 1.4 * s), k(-2.0, -0.95, 1.95 * s), 0.26 * K, 0.07, back1);
      // the upper teeth along the lower edge of the muzzle
      const jr = Math.floor((-0.85 * K) / VS);
      for (let i = Math.floor((1.15 * K) / VS); i <= Math.floor((2.85 * K) / VS); i++) {
        const x = (i * VS) / K;
        if (i % 2) continue;
        for (let c = 40; c > 0; c--) {
          const kk = s > 0 ? c : -c - 1;
          if (G.has(i, jr, kk)) {
            const fang = x > 2.15 && x < 2.45;
            let jj = jr;
            while (G.has(i, jj, kk)) jj--;
            G.set(i, jj + 1, kk, P.TOOTH, 0);
            if (fang) G.set(i, jj, kk, P.TOOTH, 0);
            break;
          }
        }
      }
      yield;
    }
    yield* put(G, head);
    yield;
    // the lower jaw
    const J = new Grid();
    J.fill(
      k(0, -0.5, -1.6),
      k(3.35, 0.12, 1.6),
      (x0, y0, z0) => {
        const x = x0 / K;
        const y = y0 / K;
        const z = z0 / K;
        const hx = x - 0.6;
        if (hx > 2.55) return false;
        const w = pr(PW, hx) * 0.62;
        const t = 0.04;
        const b = -0.42 + Math.max(0, hx - 1) * 0.1;
        const c = (t + b) / 2;
        const h = (t - b) / 2;
        return Math.pow(Math.abs(z) / w, 2.6) + Math.pow(Math.abs(y - c) / h, 2.6) <= 1;
      },
      (_x, y, _z, i, j, kk) => [y < -0.12 * K ? BELLY[chk(i, j, kk)] : SIDE[chk(i, j, kk)], 0],
    );
    jaw.position.copy(k(-0.6, -1.12, 0));
    yield* put(J, jaw);
    head.add(jaw);
    const lidMaterial = new THREE.MeshLambertMaterial({ color: look.colour(P.LID) });
    const lidGeometry = new THREE.BoxGeometry(VS * 1.2, VS * 2.1, VS * 3.1);
    made.push(lidGeometry);
    for (const s of [1, -1]) {
      const lid = new THREE.Mesh(lidGeometry, lidMaterial);
      lid.position.set(Math.floor((1.0 * K) / VS + 0.2) * VS, (Y0 + 1) * VS, (s > 0 ? Z0 + 1.5 : -Z0 - 1.5) * VS);
      lid.visible = false;
      head.add(lid);
      lids.push(lid);
    }
  }

  /* ---------- the smoke from the nostrils: white blocks ---------- */
  const smoke: THREE.Mesh[] = [];
  const smokeGeometry = new THREE.BoxGeometry(VS, VS, VS);
  made.push(smokeGeometry);
  const smokeMaterials: THREE.Material[] = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.MeshBasicMaterial({ color: look.colour(P.SMOKE), transparent: true, opacity: 0.2, depthWrite: false });
    smokeMaterials.push(m);
    const s = new THREE.Mesh(smokeGeometry, m);
    s.userData.ph = i / 8;
    head.add(s);
    smoke.push(s);
  }

  /* ---------- the faces drawn together: one skinned mesh for each thing shown as a whole and each material, every corner on its part's joint ---------- */
  const bones = [...new Set(pieces.map((p) => p.bone))];
  const skeleton = new THREE.Skeleton(bones as THREE.Bone[], bones.map(() => blockScale()));
  for (const show of new Set(pieces.map((p) => p.show))) {
    for (let kind = 0; kind < GLOW_KINDS; kind++) {
      const material = kind ? look.look.glow[kind] : look.look.vox;
      if (!material) continue;
      const forms: Form[] = [];
      for (const [n, times] of [1, ...afar].entries()) {
        const list: THREE.BufferGeometry[] = [];
        for (const p of pieces) {
          const g = p.forms[n][kind];
          if (p.show !== show || !g) continue;
          const corners = g.getAttribute("position").count;
          const index = new Uint8Array(corners * BONES_PER_CORNER);
          const weight = new Uint8Array(corners * BONES_PER_CORNER);
          const bone = bones.indexOf(p.bone);
          for (let c = 0; c < corners; c++) {
            index[c * BONES_PER_CORNER] = bone;
            weight[c * BONES_PER_CORNER] = WHOLE_WEIGHT;
          }
          g.setAttribute("skinIndex", new THREE.Uint8BufferAttribute(index, BONES_PER_CORNER));
          g.setAttribute("skinWeight", new THREE.Uint8BufferAttribute(weight, BONES_PER_CORNER, true));
          list.push(g);
        }
        // (a kind of which no larger block is left keeps its finer form)
        if (list.length === 0) break;
        const merged = mergeGeometries(list, false);
        list.forEach((g) => g.dispose());
        made.push(merged);
        ballsOf(merged);
        forms.push({ times, geometry: merged });
        yield;
      }
      if (forms.length === 0) continue;
      const mesh = new JointedSkin(forms[0].geometry, material);
      mesh.forms = forms.length > 1 ? forms : [];
      show.add(mesh);
      mesh.bind(skeleton, new THREE.Matrix4());
    }
  }
  const atlasTexture = atlas.texture();
  look.cells.value = atlasTexture;

  const lidMaterials = lids.map((l) => l.material as THREE.Material);
  return {
    root,
    body,
    links,
    legs,
    talon: talon as unknown as THREE.Group,
    wings,
    tailTip,
    headComp,
    headYaw,
    head,
    jaw,
    lids,
    smoke,
    halos,
    look,
    skeleton,
    atlas: atlasTexture,
    made,
    dispose() {
      made.forEach((g) => g.dispose());
      atlasTexture.dispose();
      skeleton.dispose();
      look.dispose();
      smokeMaterials.forEach((m) => m.dispose());
      new Set(lidMaterials).forEach((m) => m.dispose());
    },
  };
}
