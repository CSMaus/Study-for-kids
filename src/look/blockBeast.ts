import * as THREE from "three";
import { NO_SHADE, onlyInShade } from "./light";
import type { Model } from "./models";

/**
 * a great beast laid out of small blocks (the dragons of the settlement). its file does not hold triangles but blocks: a part of the model is one shape of a block, and a point of the
 * part is one block with its place, the side it looks to, its colour and its size (made by `beastBlocks` of .local/look/export.ts). here the blocks become instances, one call to the
 * screen for each shape, shared by all the beasts of one model.
 */

/** the cut edge of a block, as a share of its side */
const CUT = 0.13;
const HALF = 1 / 2;
type P3 = readonly [number, number, number];

/** flat faces; each is turned to look away from the middle of the block */
function shapeOf(faces: readonly (readonly P3[])[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const [a, b, c, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const f of faces)
    for (let k = 1; k + 1 < f.length; k++) {
      const [p, q, r] = [f[0], f[k], f[k + 1]];
      a.set(...p);
      n.crossVectors(b.set(...q).sub(a), c.set(...r).sub(a)).normalize();
      const out = n.dot(a) >= 0;
      for (const v of out ? [p, q, r] : [p, r, q]) {
        pos.push(...v);
        nor.push(n.x * (out ? 1 : -1), n.y * (out ? 1 : -1), n.z * (out ? 1 : -1));
      }
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return geo;
}

const ROUND = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
/** the side +y of a block with its cut edges; with `walls` also what is under them */
function lidFaces(walls: boolean): P3[][] {
  const inner = HALF - CUT;
  const faces: P3[][] = [ROUND.map(([x, z]): P3 => [x * inner, HALF, z * inner])];
  ROUND.forEach((p, i) => {
    const q = ROUND[(i + 1) % ROUND.length];
    faces.push([[p[0] * inner, HALF, p[1] * inner], [q[0] * inner, HALF, q[1] * inner], [q[0] * HALF, inner, q[1] * HALF], [p[0] * HALF, inner, p[1] * HALF]]);
    if (walls) faces.push([[p[0] * HALF, inner, p[1] * HALF], [q[0] * HALF, inner, q[1] * HALF], [q[0] * HALF, -HALF, q[1] * HALF], [p[0] * HALF, -HALF, p[1] * HALF]]);
  });
  return faces;
}
/** a whole block with every edge and corner cut */
function blockFaces(): P3[][] {
  const inner = HALF - CUT;
  const at = (axis: number, s: readonly number[]): P3 => [0, 1, 2].map((d) => s[d] * (d === axis ? HALF : inner)) as unknown as P3;
  const faces: P3[][] = [];
  for (let a = 0; a < 3; a++) {
    const [b, c] = [(a + 1) % 3, (a + 2) % 3];
    const sign = (sa: number, sb: number, sc: number): number[] => {
      const s = [0, 0, 0];
      [s[a], s[b], s[c]] = [sa, sb, sc];
      return s;
    };
    for (const sa of [-1, 1]) {
      faces.push(ROUND.map(([sb, sc]) => at(a, sign(sa, sb, sc))));
      for (const sb of [-1, 1]) faces.push([at(a, sign(sa, sb, -1)), at(a, sign(sa, sb, 1)), at(b, sign(sa, sb, 1)), at(b, sign(sa, sb, -1))]);
    }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) faces.push([0, 1, 2].map((d) => at(d, [x, y, z])));
  return faces;
}
const SHAPES: Record<string, () => P3[][]> = {
  block: blockFaces,
  ember: blockFaces,
  lid: () => lidFaces(false),
  hat: () => lidFaces(true),
  square: () => [ROUND.map(([x, z]): P3 => [x * HALF, HALF, z * HALF])],
};

/** a block with no cut edges */
function cubeFaces(): P3[][] {
  return [0, 1, 2].flatMap((a) =>
    [-1, 1].map((s) =>
      ROUND.map(([u, v]): P3 => {
        const p = [0, 0, 0];
        [p[a], p[(a + 1) % 3], p[(a + 2) % 3]] = [s * HALF, u * HALF, v * HALF];
        return p as unknown as P3;
      }),
    ),
  );
}
/** the same blocks from afar, where a cut edge is less than a point of the screen: a lid is one square (two triangles for ten), a block a plain cube (twelve for forty-four) */
const FAR_SHAPES: Record<string, () => P3[][]> = { lid: SHAPES.square, square: SHAPES.square };
/** how far from the camera that is, in blocks */
const FAR_FROM = 14;
/** farther still the lids that lie side by side in one cell of a coarser grid are one lid: how many times coarser, and from how many blocks. a joined lid is no more than about three
 * points of the screen there, so the round of the body and the rows of its scales are not lost where they can be seen */
const JOINED = [
  { times: 2, from: 42 },
  { times: 3, from: 90 },
  { times: 4, from: 120 },
  { times: 6, from: 180 },
] as const;
/** the form that throws the shadow of a beast, near and far: how many times coarser, and its size (a little less than the beast, so the skin does not lie in its own shadow) */
const SHADE = { times: 4, size: 0.97 } as const;
const FLAT = /^(lid|square)$/;
/** the blocks that are no lids (horns, claws, spikes, embers) are joined from this many times coarser on */
const CUBES_FROM = 3;

type Laid = { mats: Float32Array; cols: Float32Array; count: number };
/** the lids of a beast on a grid `times` coarser: those that lie on one side in one cell are one, as deep as the first of them and of their middle colour */
function joinedLids(from: Laid, times: number): Laid {
  type Cell = { many: number; mat: THREE.Matrix4; hue: THREE.Vector3 };
  const cells = new Map<string, Cell>();
  const [m, X, Y, Z, at, hue] = [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let grain = 0;
  for (let i = 0; i < from.count; i++) {
    m.fromArray(from.mats, i * 16).extractBasis(X, Y, Z);
    at.setFromMatrixPosition(m).addScaledVector(Y, HALF);
    grain ||= X.length() * times;
    const side = [Y.x, Y.y, Y.z].findIndex((v) => Math.abs(v) > Number.EPSILON);
    const way = Math.sign(Y.getComponent(side));
    // (its place on that side in the coarse grid, and how deep it lies, in the same coarse steps)
    const place = [at.x, at.y, at.z].map((v, k) => (k === side ? Math.round(v / grain) : Math.floor(v / grain)));
    const key = `${side}${way}/${place.join()}`;
    hue.fromArray(from.cols, i * 3);
    const cell = cells.get(key);
    if (cell) {
      cell.many++;
      cell.hue.add(hue);
      continue;
    }
    place.forEach((v, k) => void (k !== side && at.setComponent(k, (v + HALF) * grain)));
    at.addScaledVector(Y, -HALF);
    cells.set(key, { many: 1, mat: new THREE.Matrix4().makeBasis(X.clone().setLength(grain), Y, Z.clone().setLength(grain)).setPosition(at), hue: hue.clone() });
  }
  const out: Laid = { mats: new Float32Array(cells.size * 16), cols: new Float32Array(cells.size * 3), count: cells.size };
  [...cells.values()].forEach((cell, i) => {
    cell.mat.toArray(out.mats, i * 16);
    cell.hue.divideScalar(cell.many).toArray(out.cols, i * 3);
  });
  return out;
}

/** the blocks of a beast that fall in one cell of a grid `times` coarser are one block, as large as the box round them and of their middle colour */
function joinedCubes(from: Laid, times: number): Laid {
  type Cell = { many: number; box: THREE.Box3; hue: THREE.Vector3 };
  const cells = new Map<string, Cell>();
  const [m, at, size, hue] = [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const [X, Y, Z] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const one = new THREE.Box3();
  let grain = 0;
  for (let i = 0; i < from.count; i++) {
    m.fromArray(from.mats, i * 16).extractBasis(X, Y, Z);
    at.setFromMatrixPosition(m);
    // (a block lies along the axes, whichever of its sides is up)
    size.set(Math.abs(X.x) + Math.abs(Y.x) + Math.abs(Z.x), Math.abs(X.y) + Math.abs(Y.y) + Math.abs(Z.y), Math.abs(X.z) + Math.abs(Y.z) + Math.abs(Z.z));
    grain ||= Math.max(size.x, size.y, size.z) * times;
    one.setFromCenterAndSize(at, size);
    hue.fromArray(from.cols, i * 3);
    const key = [at.x, at.y, at.z].map((v) => Math.floor(v / grain)).join();
    const cell = cells.get(key);
    if (cell) {
      cell.many++;
      cell.box.union(one);
      cell.hue.add(hue);
    } else cells.set(key, { many: 1, box: one.clone(), hue: hue.clone() });
  }
  const out: Laid = { mats: new Float32Array(cells.size * 16), cols: new Float32Array(cells.size * 3), count: cells.size };
  const still = new THREE.Quaternion();
  [...cells.values()].forEach((cell, i) => {
    m.compose(cell.box.getCenter(at), still, cell.box.getSize(size)).toArray(out.mats, i * 16);
    cell.hue.divideScalar(cell.many).toArray(out.cols, i * 3);
  });
  return out;
}

/** how a beast lives where it sits: its neck turns the head from side to side, and it breathes. the neck begins at `from` (blocks of the model, up) and is the head's at `to`, about `x` */
export type Living = { from: number; to: number; x: number; turn: number; rate: number; breath: number };
export type BlockBeast = { object: THREE.Group; live(time: number, night: number): void };

/** `lighten` makes the next form for afar and gives it to every beast that stands; false when all are made (so no frame waits for all of them) */
export type BlockBeasts = { stand(at: P3, scale: number, turn: number, phase: number): BlockBeast; lighten(): boolean; dispose(): void };

/** `dress` may give the skin more than its colours (the light of fires, firelight.ts) */
export function blockBeasts(m: Model, living: Living, dress: (stuff: THREE.MeshLambertMaterial) => THREE.MeshLambertMaterial = (s) => s): BlockBeasts {
  const owned: { dispose(): void }[] = [];
  const matrix = new THREE.Matrix4();
  const [X, Y, Z] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const parts = m.parts.map(({ geometry, material }) => {
    const { position, normal, color } = geometry.attributes;
    const size = geometry.attributes._size;
    const mats = new Float32Array(position.count * 16);
    const cols = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      Y.fromBufferAttribute(normal, i).round();
      // (a lid is the same on its four sides: any turn that brings its top to the side will do)
      X.set(Math.abs(Y.x) > HALF ? 0 : 1, Math.abs(Y.x) > HALF ? 1 : 0, 0);
      Z.crossVectors(X, Y);
      for (const v of [X, Y, Z]) v.set(v.x * size.getX(i), v.y * size.getY(i), v.z * size.getZ(i));
      matrix.makeBasis(X, Y, Z).setPosition(position.getX(i), position.getY(i), position.getZ(i)).toArray(mats, i * 16);
      cols.set([color.getX(i), color.getY(i), color.getZ(i)], i * 3);
    }
    const shape = shapeOf((SHAPES[material.name] ?? blockFaces)());
    const far = shapeOf((FAR_SHAPES[material.name] ?? cubeFaces)());
    owned.push(shape, far);
    return { name: material.name, count: position.count, shape, far, mats: new THREE.InstancedBufferAttribute(mats, 16), cols: new THREE.InstancedBufferAttribute(cols, 3) };
  });
  const sphere = new THREE.Box3(m.min, m.max).getBoundingSphere(new THREE.Sphere());
  type Part = (typeof parts)[number];
  type Stuffs = { lod: THREE.LOD; skin: THREE.Material; ember: THREE.Material };
  const stood: Stuffs[] = [];
  /** one form of a beast: every part of it with the shape of its blocks */
  const addLevel = ({ lod, skin, ember }: Stuffs, list: readonly Part[], key: "shape" | "far", from: number): void => {
    const level = new THREE.Group();
    for (const p of list) {
      const mesh = new THREE.InstancedMesh(p[key], p.name === "ember" ? ember : skin, 1);
      mesh.instanceMatrix = p.mats;
      mesh.instanceColor = p.cols;
      mesh.count = p.count;
      mesh.boundingSphere = sphere.clone();
      mesh.name = `beast.${p.name}`;
      mesh.userData[NO_SHADE] = true;
      level.add(mesh);
      owned.push(mesh);
    }
    lod.addLevel(level, from, 0.05);
  };
  /** nothing of it is seen in the picture: it only throws the shadow (it has the skin of the beast and its colours, so the card is asked for no new program) */
  const addShade = ({ lod, skin }: Stuffs, list: readonly Part[]): void => {
    for (const p of list) {
      const mesh = new THREE.InstancedMesh(p.far, skin, 1);
      mesh.instanceMatrix = p.mats;
      mesh.instanceColor = p.cols;
      mesh.count = p.count;
      mesh.boundingSphere = sphere.clone();
      mesh.name = "beast.shade";
      mesh.scale.setScalar(SHADE.size);
      mesh.position.copy(sphere.center).multiplyScalar(1 - SHADE.size);
      onlyInShade(mesh);
      lod.add(mesh);
      owned.push(mesh);
    }
  };
  let made = 0;

  return {
    lighten() {
      const next = JOINED[made];
      if (!next) return false;
      made++;
      const list = parts.map((p): Part => {
        const flat = FLAT.test(p.name);
        if (!flat && next.times < CUBES_FROM) return p;
        const l = (flat ? joinedLids : joinedCubes)({ mats: p.mats.array as Float32Array, cols: p.cols.array as Float32Array, count: p.count }, next.times);
        return { ...p, count: l.count, mats: new THREE.InstancedBufferAttribute(l.mats, 16), cols: new THREE.InstancedBufferAttribute(l.cols, 3) };
      });
      for (const s of stood) {
        addLevel(s, list, "far", next.from);
        if (next.times === SHADE.times) addShade(s, list);
      }
      return true;
    },
    stand(at, scale, turn, phase) {
      const object = new THREE.Group();
      object.position.set(...at);
      object.rotation.y = turn;
      object.scale.setScalar(scale);
      const head = { value: 0 };
      const alive = (material: THREE.MeshLambertMaterial): THREE.MeshLambertMaterial => {
        material.onBeforeCompile = (shader) => {
          shader.uniforms.beastHead = head;
          shader.vertexShader = `uniform float beastHead;\n${shader.vertexShader}`.replace(
            "#include <project_vertex>",
            `vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
float beastOf = beastHead * smoothstep(${living.from.toFixed(2)}, ${living.to.toFixed(2)}, instanceMatrix[3].y) * smoothstep(${(living.x - 1).toFixed(2)}, ${living.x.toFixed(2)}, instanceMatrix[3].x);
mvPosition.xz = mat2(cos(beastOf), -sin(beastOf), sin(beastOf), cos(beastOf)) * (mvPosition.xz - vec2(${living.x.toFixed(2)}, 0.0)) + vec2(${living.x.toFixed(2)}, 0.0);
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,
          );
        };
        material.customProgramCacheKey = () => "block-beast";
        owned.push(material);
        return material;
      };
      const skin = dress(alive(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })));
      const ember = alive(new THREE.MeshLambertMaterial({ emissive: new THREE.Color("darkorange") }));
      const lod = new THREE.LOD();
      const own: Stuffs = { lod, skin, ember };
      stood.push(own);
      addLevel(own, parts, "shape", 0);
      addLevel(own, parts, "far", FAR_FROM);
      object.add(lod);
      return {
        object,
        live(time, night) {
          const t = time * living.rate + phase;
          // it looks one way for a while, then slowly the other
          head.value = living.turn * Math.max(-1, Math.min(1, 1.8 * Math.sin(t)));
          object.scale.y = scale * (1 + living.breath * Math.sin(time * 1.3 + phase));
          ember.emissiveIntensity = 0.5 + night;
        },
      };
    },
    dispose() {
      owned.forEach((o) => o.dispose());
    },
  };
}
