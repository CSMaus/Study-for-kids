import * as THREE from "three";
import { add, DARK, FRESH, GOLDEN, head, LEAF, Shape, TURN, unit, way, type Cut, type Hues, type P3 } from "../../kit/foliage";
import { hs } from "../../kit/hash";
import type { Live } from "../../types";
import type { Crown, Plane, Sprite } from "./parts";
import * as C from "./palette";
import type { PlantKey } from "./pictures";

/**
 * the plants of the greenhouse in the new look: each kind is one shape laid of real folded leaves, and stands where the crossed pictures of the old look stand, as large as they are. a shape
 * is told in a box of one block: x and z from −1/2 to 1/2, y from the foot (0) to the top (1). one batch of instances for each kind, no picture and no holes.
 */

const BLADE: Cut = { wide: 0.12, fold: 0.03, hang: 0.18 };
const FINGER: Cut = { wide: 0.26, fold: 0.05, hang: 0.25 };

/** a frond: a stem that rises, bends over and hangs, with fingers of leaf on both its sides */
function frond(s: Shape, foot: P3, turn: number, o: { reach: number; rise: number; fall: number; fingers: number; long: number; thick: number }, hues: Hues): void {
  const at = (t: number): P3 => add(foot, [Math.cos(turn) * o.reach * t, o.rise * Math.sin(t * Math.PI * 0.62) - o.fall * t * t, Math.sin(turn) * o.reach * t]);
  const BENDS = 4;
  for (let k = 0; k < BENDS; k++) s.stem(at(k / BENDS), at((k + 1) / BENDS), o.thick * (1 - k / (BENDS + 1)), C.LEAF.deep);
  for (let k = 1; k <= o.fingers; k++) {
    const t = k / o.fingers;
    const along = unit(add(at(Math.min(1, t + 0.05)), at(t - 0.05), -1));
    const across: P3 = [-Math.sin(turn), 0, Math.cos(turn)];
    // (the fingers are longest a little before the middle, and the last one goes on along the stem)
    const long = o.long * (0.45 + 0.75 * Math.sin(Math.min(1, t * 1.05) * Math.PI * 0.85));
    if (k === o.fingers) s.leaf(at(t), along, long, FINGER, hues, [0, 1, 0]);
    else for (const side of [-1, 1]) s.leaf(at(t), unit(add(add([0, -0.12, 0], along, 0.75), across, side)), long, FINGER, hues, unit([across[0] * side * 0.4, 1, across[2] * side * 0.4]));
  }
}

/** a stalk with a flower on it and two leaves */
function flowers(s: Shape, petals: number, heart: number): void {
  for (let n = 0; n < 4; n++) {
    const foot: P3 = [Math.cos(n * GOLDEN) * 0.1, 0, Math.sin(n * GOLDEN) * 0.1];
    const top: P3 = [Math.cos(n * GOLDEN) * 0.32, 0.62 + 0.24 * hs(n, 3), Math.sin(n * GOLDEN) * 0.32];
    s.stem(foot, top, 0.014, C.LEAF.mid);
    for (const [k, t] of [0.25, 0.5].entries()) {
      const at = add(foot, add(top, foot, -1), t);
      s.leaf(at, way(n * GOLDEN + k * 2.4 + 0.8, 0.45), 0.26, LEAF, FRESH, [0, 1, 0]);
    }
    s.bloom(top, unit([Math.cos(n * GOLDEN) * 0.6, 1, Math.sin(n * GOLDEN) * 0.6]), 0.15, petals, heart);
  }
}

const SHAPES: Record<PlantKey, (s: Shape) => void> = {
  grass(s) {
    for (let n = 0; n < 16; n++) {
      const turn = n * GOLDEN;
      const from = 0.26 * Math.sqrt(hs(n, 1));
      s.leaf([Math.cos(turn) * from, 0, Math.sin(turn) * from], way(turn, 0.86 + 0.12 * hs(n, 2)), 0.6 + 0.45 * hs(n, 3), BLADE, hs(n, 4) > 0.4 ? FRESH : DARK, [0, 1, 0]);
    }
  },
  fern(s) {
    for (let n = 0; n < 9; n++) frond(s, [0, 0.02, 0], n * GOLDEN, { reach: 0.42 + 0.1 * hs(n, 5), rise: 0.62 + 0.38 * hs(n, 6), fall: 0.34, fingers: 7, long: 0.15, thick: 0.012 }, n % 2 ? FRESH : DARK);
  },
  seed(s) {
    s.stem([0, 0, 0], [0.02, 0.62, 0], 0.02, C.LEAF.mid);
    for (let n = 0; n < 6; n++) s.leaf([0, 0.24 + n * 0.08, 0], way(n * GOLDEN, 0.35 + n * 0.09), 0.36 - n * 0.025, LEAF, n % 2 ? FRESH : DARK, [0, 1, 0]);
  },
  pinkFlowers: (s) => flowers(s, C.BLOOM.pink, C.BLOOM.centre),
  whiteFlowers: (s) => flowers(s, C.BLOOM.white, C.BLOOM.heart),
  bush(s) {
    s.ball([0, 0.46, 0], [0.3, 0.34, 0.3], C.LEAF.deep);
    head(s, [0, 0.47, 0], [0.35, 0.4, 0.35], 112, 0.24, 11);
    for (let n = 0; n < 5; n++) {
      const out = way(n * GOLDEN * 1.7, 0.1 + 0.6 * hs(n, 14));
      s.bloom([out[0] * 0.46, 0.5 + out[1] * 0.46, out[2] * 0.46], out, 0.085, C.BLOOM.pink, C.BLOOM.centre);
    }
  },
  big(s) {
    // broad leaves on long stalks: each is a row of three folded pieces that bends over
    for (let n = 0; n < 9; n++) {
      const turn = n * GOLDEN;
      const [high, reach] = [0.42 + 0.44 * hs(n, 21), 0.12 + 0.16 * hs(n, 22)];
      const top: P3 = [Math.cos(turn) * reach, high, Math.sin(turn) * reach];
      s.stem([Math.cos(turn) * 0.04, 0, Math.sin(turn) * 0.04], top, 0.012, C.LEAF.mid);
      const light = unit([Math.cos(turn) * 0.4, 1, Math.sin(turn) * 0.4]);
      const dir = way(turn, 0.35);
      s.leaf(top, dir, 0.4, { wide: 0.62, fold: 0.05, hang: 0.35 }, n % 3 ? FRESH : DARK, light);
      for (const side of [-1, 1]) s.leaf(add(top, dir, 0.03), way(turn + side * 0.75, 0.2), 0.27, { wide: 0.5, fold: 0.05, hang: 0.3 }, n % 3 ? FRESH : DARK, light);
    }
  },
  vine(s) {
    // (on a wall: the plant lies in the plane of x and y about its middle, and its leaves come out along z)
    const at = (t: number): P3 => [0.13 * Math.sin(t * 13), t - 1 / 2, 0.03];
    const STEPS = 18;
    for (let k = 0; k < STEPS; k++) {
      s.stem(at(k / STEPS), at((k + 1) / STEPS), 0.012, C.LEAF.deep);
      const side = k % 2 ? 1 : -1;
      s.leaf(at((k + 1 / 2) / STEPS), unit([side, -0.25 - 0.3 * hs(k, 31), 0.45]), 0.2 + 0.06 * hs(k, 32), { ...LEAF, wide: 0.42 }, hs(k, 33) > 0.4 ? FRESH : DARK, [0, 0.3, 0.95]);
      if (k % 6 === 3) s.bloom(add(at(k / STEPS), [-side * 0.09, 0, 0.05]), [0, 0.2, 0.98], 0.09, C.BLOOM.white, C.BLOOM.heart);
    }
  },
  trail(s) {
    for (let n = 0; n < 8; n++) {
      const turn = n * GOLDEN;
      const [long, from] = [0.55 + 0.43 * hs(n, 41), 0.22 + 0.16 * hs(n, 42)];
      const at = (t: number): P3 => [Math.cos(turn) * (from + 0.05 * Math.sin(t * 5)), 1 - long * t, Math.sin(turn) * (from + 0.05 * Math.sin(t * 5))];
      const LEAVES = 8;
      for (let k = 0; k < LEAVES; k++) {
        s.stem(at(k / LEAVES), at((k + 1) / LEAVES), 0.01, C.LEAF.deep);
        s.leaf(at((k + 1 / 2) / LEAVES), way(turn + (k % 2 ? 1.1 : -1.1), -0.35), 0.14, LEAF, (n + k) % 3 ? FRESH : DARK, unit([Math.cos(turn), 0.6, Math.sin(turn)]));
      }
      if (n % 2 === 0) s.bloom(at(1), way(turn, -0.3), 0.07, C.BLOOM.pink, C.BLOOM.centre);
    }
  },
  palm(s) {
    for (let n = 0; n < 11; n++) frond(s, [0, 0.2, 0], n * GOLDEN, { reach: 0.44 + 0.08 * hs(n, 51), rise: 0.5 + 0.35 * hs(n, 52), fall: 0.42 + 0.2 * hs(n, 53), fingers: 11, long: 0.15, thick: 0.011 }, n % 2 ? FRESH : DARK);
  },
  /** the crown of a citrus tree, in the box of the old one (its foot is the bottom of the crown) */
  leaf(s) {
    s.ball([0, 0.5, 0], [0.4, 0.4, 0.4], C.LEAF.deep);
    head(s, [0, 0.5, 0], [0.46, 0.46, 0.46], 230, 0.2, 61);
    for (let n = 0; n < 11; n++) {
      const out = way(n * GOLDEN + 0.5, 0.75 - (1.5 * (n + 1 / 2)) / 11);
      s.ball([out[0] * 0.55, 0.5 + out[1] * 0.55, out[2] * 0.55], [0.055, 0.055, 0.055], n % 3 ? C.BLOOM.orange : C.BLOOM.orangeLight, 1);
    }
  },
};

/** how much lighter or darker a plant is than the next one of its kind */
const TONE = { from: 0.9, spread: 0.2 } as const;
type Stood = { at: P3; size: P3; turn: number };

/** a live thing of batches, one for each kind */
function batches(kinds: ReadonlyMap<PlantKey, readonly Stood[]>): Live {
  const group = new THREE.Group();
  const stuff = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const meshes: THREE.InstancedMesh[] = [];
  const dummy = new THREE.Object3D();
  const tone = new THREE.Color();
  for (const [key, list] of kinds) {
    const shape = new Shape();
    SHAPES[key](shape);
    const mesh = new THREE.InstancedMesh(shape.geometry(), stuff, list.length);
    mesh.name = `plant.${key}`;
    list.forEach((p, i) => {
      dummy.position.set(...p.at);
      dummy.rotation.set(0, p.turn, 0);
      dummy.scale.set(...p.size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tone.setScalar(TONE.from + TONE.spread * hs(i, 71)));
    });
    meshes.push(mesh);
    group.add(mesh);
  }
  return {
    object: group,
    release() {
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.dispose();
      }
      stuff.dispose();
    },
  };
}

/** the plants and the crowns of a layer (parts.ts, `makeGarden`) */
export function softGarden(sprites: readonly Sprite[], crowns: readonly Crown[]): Live {
  const kinds = new Map<PlantKey, Stood[]>();
  const put = (key: PlantKey, p: Stood): void => void kinds.set(key, [...(kinds.get(key) ?? []), p]);
  sprites.forEach((p, i) => put(p.key, { at: [p.x, p.y, p.z], size: [p.width, p.height, p.width], turn: hs(i, 72) * TURN }));
  crowns.forEach((c, i) => put("leaf", { at: [c.x, c.y, c.z], size: [c.size, c.size, c.size], turn: i * GOLDEN }));
  return batches(kinds);
}

/** the vines on the walls and on the arch (parts.ts, `makeVines`) */
export const softVines = (planes: readonly Plane[]): Live => batches(new Map([["vine", planes.map((p): Stood => ({ at: [p.x, p.y, p.z], size: [p.width, p.height, p.width], turn: p.turn }))]]));
