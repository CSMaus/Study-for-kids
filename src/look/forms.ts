import * as THREE from "three";
import { askAgain, isEye, wear } from "./again";
import { NO_SHADE, onlyInShade } from "./light";
import type { Model } from "./models";

/**
 * the lighter forms of a thing, made by code from its own shape, and chosen by how tall the thing is on the screen. nothing has numbers of its own: a form is a grid whose cell is a share
 * of the thing, set so that a cell is never more than about two points of the screen, so the change of form is not seen (at four it was).
 */

/** the whole shape while the thing is taller than the first number (points of the screen), then the forms; a thing smaller than the last is not drawn */
const FORMS = [
  { cell: 0, taller: 170 },
  { cell: 1 / 80, taller: 72 },
  { cell: 1 / 34, taller: 26 },
  { cell: 1 / 12, taller: 11 },
  { cell: 1 / 5, taller: 2 },
] as const;
/** a form is left only when the thing is this much past its bound, so it does not change to and fro */
const HOLD = 1.08;
/** a shape laid of loose pieces (leaves, dots) is known by its points, about as many as its triangles, or by its surface: joined, it would keep less than this share of it (`keep`: the
 *  share a part of an animal must keep) */
const LOOSE = { points: 0.9, surface: 0.55, weld: 0.02, keep: 0.8 } as const;
/** such a shape keeps one piece of so many (by the cell), each larger, so it stays as full as it was; while the cell is under
 *  `seen`, at least `leave` pieces are left, and a tuft of a few blades stays whole: each is seen there */
const THIN = { by: 160, least: 2, most: 12, grow: 0.85, leave: 40, seen: 1 / 10 } as const;
/** a piece is two triangles that follow one another, as a leaf is */
const PIECE = 6;

const pointOf = (g: THREE.BufferGeometry, k: number): number => (g.index ? g.index.getX(k) : k);
const cornersOf = (g: THREE.BufferGeometry): number => g.index?.count ?? g.attributes.position.count;

function surface(g: THREE.BufferGeometry): number {
  const { position } = g.attributes;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let sum = 0;
  for (let t = 0; t < cornersOf(g); t += 3) {
    a.fromBufferAttribute(position, pointOf(g, t));
    b.fromBufferAttribute(position, pointOf(g, t + 1)).sub(a);
    c.fromBufferAttribute(position, pointOf(g, t + 2)).sub(a);
    sum += b.cross(c).length();
  }
  return sum;
}

/** the cell of a grid each point falls in, as one number (at most `ROW` cells along a side of a shape) */
const ROW = 8192;
function gridOf(position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, cell: number): (i: number) => number {
  const low = [Infinity, Infinity, Infinity];
  for (let i = 0; i < position.count; i++) for (let k = 0; k < 3; k++) low[k] = Math.min(low[k], position.getComponent(i, k));
  const [x, y, z] = low.map((v) => Math.round(v / cell));
  return (i) => ((Math.round(position.getX(i) / cell) - x) * ROW + Math.round(position.getY(i) / cell) - y) * ROW + Math.round(position.getZ(i) / cell) - z;
}

/**
 * two points of one cell lie on one side of an edge when their normals are no farther apart than this (the cosine): `fine` for the smallest cells, less by `by` of the cell's share of the
 * shape (a round thing turns more in a larger cell), never under `least`
 */
const SAME_SIDE = { fine: 0.97, by: 1.5, least: 0.7 } as const;
/**
 * the points that fall in one cell of a grid come to one place, in the middle of them; a triangle whose corners have met is dropped. the sides of a sharp edge keep each its own normal
 * and colour, those of the whole shape: with one normal for both, a cut stone was seen to turn from smooth to cut in one frame when its form changed
 */
function joined(g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  const { position, normal } = g.attributes;
  const count = position.count;
  const cells = new Map<number, number>();
  /** the cell of each point, and its side in that cell */
  const of = new Uint32Array(count);
  const sideOf = new Uint32Array(count);
  /** the sides of each cell; the cell, the number of points and the first normal of each side */
  const sides: number[][] = [];
  const cellOfSide: number[] = [];
  const many: number[] = [];
  const firsts: THREE.Vector3[] = [];
  const cellOf = gridOf(position, cell);
  const way = new THREE.Vector3();
  if (!g.boundingSphere) g.computeBoundingSphere();
  const alike = Math.max(SAME_SIDE.least, SAME_SIDE.fine - (SAME_SIDE.by * cell) / Math.max(cell, 2 * (g.boundingSphere?.radius ?? 0)));
  for (let i = 0; i < count; i++) {
    const key = cellOf(i);
    const n = cells.get(key) ?? cells.size;
    cells.set(key, n);
    of[i] = n;
    if (normal) way.fromBufferAttribute(normal, i).normalize();
    const there = (sides[n] ??= []);
    let side = there.find((s) => !normal || firsts[s].dot(way) >= alike);
    if (side === undefined) {
      side = many.length;
      there.push(side);
      cellOfSide.push(n);
      many.push(0);
      firsts.push(way.clone());
    }
    sideOf[i] = side;
    many[side]++;
  }
  const corners: number[] = [];
  const seen = new Set<number>();
  for (let t = 0; t < cornersOf(g); t += 3) {
    const points = [pointOf(g, t), pointOf(g, t + 1), pointOf(g, t + 2)];
    const [a, b, c] = points.map((i) => of[i]);
    if (a === b || b === c || a === c) continue;
    const [low, high] = [Math.min(a, b, c), Math.max(a, b, c)];
    const key = (low * cells.size + (a + b + c - low - high)) * cells.size + high;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const i of points) corners.push(sideOf[i]);
  }
  const out = new THREE.BufferGeometry();
  for (const [name, from] of Object.entries(g.attributes)) {
    const sums = new Float32Array(many.length * from.itemSize);
    for (let i = 0; i < count; i++) for (let k = 0; k < from.itemSize; k++) sums[sideOf[i] * from.itemSize + k] += from.getComponent(i, k) / many[sideOf[i]];
    out.setAttribute(name, new THREE.BufferAttribute(sums, from.itemSize));
  }
  // (the place is one for all the sides of a cell, so no gap opens between them)
  const places = new Float32Array(cells.size * 3);
  const points = new Uint32Array(cells.size);
  for (let i = 0; i < count; i++) {
    points[of[i]]++;
    for (let k = 0; k < 3; k++) places[of[i] * 3 + k] += position.getComponent(i, k);
  }
  const at = out.attributes.position;
  cellOfSide.forEach((n, side) => at.setXYZ(side, places[n * 3] / points[n], places[n * 3 + 1] / points[n], places[n * 3 + 2] / points[n]));
  out.setIndex(corners);
  if (normal) out.normalizeNormals();
  else out.computeVertexNormals();
  return out;
}

/** one piece of every `rare` is left, larger about its middle */
function thinned(g: THREE.BufferGeometry, rare: number): THREE.BufferGeometry {
  const grow = Math.sqrt(rare) * THIN.grow;
  const kept: number[] = [];
  for (let t = 0; t + PIECE <= cornersOf(g); t += PIECE * rare) for (let k = 0; k < PIECE; k++) kept.push(pointOf(g, t + k));
  const out = new THREE.BufferGeometry();
  for (const [name, from] of Object.entries(g.attributes)) {
    const values = new Float32Array(kept.length * from.itemSize);
    kept.forEach((i, n) => {
      for (let k = 0; k < from.itemSize; k++) values[n * from.itemSize + k] = from.getComponent(i, k);
    });
    if (name === "position")
      for (let n = 0; n < kept.length; n += PIECE)
        for (let k = 0; k < 3; k++) {
          let middle = 0;
          for (let p = 0; p < PIECE; p++) middle += values[(n + p) * 3 + k] / PIECE;
          for (let p = 0; p < PIECE; p++) values[(n + p) * 3 + k] = middle + (values[(n + p) * 3 + k] - middle) * grow;
        }
    out.setAttribute(name, new THREE.BufferAttribute(values, from.itemSize));
  }
  return out;
}

/** a lighter form of any shape: `share` is the cell of the grid against the size of the thing */
export function lighter(g: THREE.BufferGeometry, share: number, size: number): THREE.BufferGeometry {
  const cell = share * size;
  const { position } = g.attributes;
  const loose = new Set<number>();
  const welded = gridOf(position, cell * LOOSE.weld);
  for (let i = 0; i < position.count; i++) loose.add(welded(i));
  if (loose.size <= LOOSE.points * (cornersOf(g) / 3)) {
    const out = joined(g, cell);
    if (surface(out) > LOOSE.surface * surface(g)) return out;
  }
  const most = share < THIN.seen ? Math.floor(cornersOf(g) / PIECE / THIN.leave) : THIN.most;
  const rare = Math.min(most, Math.max(THIN.least, Math.round(THIN.by * share)));
  return rare < THIN.least ? g : thinned(g, Math.min(THIN.most, rare));
}

/** a lighter form of a small shape that must stay itself (a part of an animal): null when it would lose its look, or would save less than `LESS` of what it is drawn with */
const LESS = 0.6;
export function plainer(g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry | null {
  const out = joined(g, cell);
  if (cornersOf(out) > LESS * cornersOf(g) || out.attributes.position.count > g.attributes.position.count) return null;
  return surface(out) > LOOSE.keep * surface(g) ? out : null;
}

const kept = new WeakMap<THREE.BufferGeometry, (THREE.BufferGeometry | undefined)[]>();
/** a shape of nothing: what a thing smaller than a few points of the screen is drawn as */
const NOTHING = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3)).setAttribute("normal", new THREE.BufferAttribute(new Float32Array(9), 3));

/** the forms that are asked for and not made yet: one is made at a time (`makeForm`), so no frame waits for all of them */
type Asked = { whole: THREE.BufferGeometry; n: number; size: number; body: boolean };
const asked: Asked[] = [];
/** the frame in which a form was made last */
let madeIn = -1;
/** makes one form that is asked for, one in a frame of the renderer */
function makeForm(frame: number): void {
  if (frame === madeIn) return;
  const next = asked.shift();
  if (!next) return;
  madeIn = frame;
  askAgain();
  const forms = kept.get(next.whole);
  // (a body that has no lighter form at this cell is drawn by the finer form before it, or whole)
  if (forms) forms[next.n] = next.body ? (plainer(next.whole, FORMS[next.n].cell * next.size) ?? undefined) : lighter(next.whole, FORMS[next.n].cell, next.size);
}

/** the form a small thing throws its shadow in: the last one, which every thing has (the ones before it may be left out, so that no petal is lost), or the nearest finer one that is made */
const SHADE_FORM = FORMS.length - 1;
/** a twin of a batch given to `byHeight`: it stands in the same places, is never seen in the picture, and throws the shadow in a light form; the batch itself throws none from now on */
export function shadeTwin(mesh: THREE.InstancedMesh): THREE.InstancedMesh {
  const forms = kept.get(mesh.geometry);
  const twin = new THREE.InstancedMesh(mesh.geometry, mesh.material, 1);
  twin.instanceMatrix = mesh.instanceMatrix;
  twin.count = mesh.count;
  twin.boundingSphere = mesh.boundingSphere?.clone() ?? null;
  twin.name = "bunch.shade";
  mesh.userData[NO_SHADE] = true;
  // (a form is made some frames later: the twin takes it for the next shadow)
  twin.onBeforeShadow = () => {
    let n: number = SHADE_FORM;
    while (n > 0 && !forms?.[n]) n--;
    wear(twin, forms?.[n] ?? twin.geometry);
  };
  onlyInShade(twin);
  return twin;
}

const middle = new THREE.Vector3();
const screen = new THREE.Vector2();
/**
 * a batch of copies of a model (or one thing of it) takes the form that suits the nearest edge of its bounds; `scale` is the largest of the copies. told while it is drawn, so the next frame
 * has it. `body` is a living body: no piece of it is ever left out (that is for leaves: the skin of a wing would be torn); "seen": no piece is left out while the pieces can be told apart
 * (flowers), only in the last form
 */
export function byHeight(mesh: THREE.Mesh, m: Model, scale: number, { body = false }: { body?: boolean | "seen" } = {}): void {
  const whole = mesh.geometry;
  if (!whole.boundingSphere) whole.computeBoundingSphere();
  const one = whole.boundingSphere;
  const batch = mesh as THREE.InstancedMesh;
  const before = mesh.onBeforeRender;
  const size = Math.max(m.max.x - m.min.x, m.max.y - m.min.y, m.max.z - m.min.z);
  if (!kept.has(whole)) {
    kept.set(whole, [whole]);
    for (let n = FORMS.length - 1; n > 0; n--) asked.push({ whole, n, size, body: body === "seen" ? n < FORMS.length - 1 : body });
  }
  const forms = kept.get(whole) ?? [whole];
  let now = 0;
  let worn = whole;
  mesh.onBeforeRender = function (this: THREE.Mesh, ...told) {
    before.apply(this, told);
    const [renderer, , camera] = told;
    if (!isEye(camera)) return;
    makeForm(renderer.info.render.frame);
    const ball = batch.isInstancedMesh ? batch.boundingSphere : one;
    if (!ball) return;
    middle.copy(ball.center).applyMatrix4(mesh.matrixWorld);
    const away = Math.max(1, middle.distanceTo(camera.position) - ball.radius * mesh.matrixWorld.getMaxScaleOnAxis());
    const tall = (size * scale * camera.projectionMatrix.elements[5] * renderer.getSize(screen).y) / 2 / away;
    let want = FORMS.findIndex((f, n) => tall > f.taller * (n >= now ? 1 / HOLD : HOLD));
    if (want < 0) want = FORMS.length;
    now = want;
    // (a form that is not made yet: the nearest one that is)
    let chosen = NOTHING;
    if (want < FORMS.length) {
      let n: number = want;
      while (!forms[n]) n--;
      chosen = forms[n] ?? whole;
    }
    // (a frame is asked for by the choice, not by what the mesh wears: `before` may have given it a shape of its own a moment ago)
    if (chosen !== worn) askAgain();
    worn = chosen;
    mesh.geometry = chosen;
  };
}
