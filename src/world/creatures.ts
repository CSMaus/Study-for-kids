import * as THREE from "three";
import type { CatPose } from "./cat";
import * as P from "./palette";
import { cssOf } from "./palette";
import { GROUND_LIFT } from "./wander";

/**
 * the cats of the world, made of boxes with parts that move: legs that swing in diagonal pairs, a tail, a head, eyes that
 * open and shut, and the letters over a sleeper. and the reward cat, a different animal with its own shape (a big head,
 * big eyes with glints, blushing cheeks, a bow, a crown, a fluffy tail, a heart over it) that is not the cat made larger.
 * a pose says what to do at a time; with less motion nothing swings, floats or sways.
 */

const SLEEP_DROP = 0.2;
const SLEEP_HEAD = 0.56;
const AWAKE_HEAD = 0.72;
const ZZZ_HEIGHT = 1.35;
const ZZZ_FLOAT = 0.08;
const ZZZ_RATE = 1.7;
const LEG_SWING = 0.75;
const LEG_TUCK = 1.45;
const LEG_JUMP = 0.9;
const TAIL_SWING = 0.35;
const WASH_DIP = 0.6;
const WASH_NOD = 0.25;
const TAIL_RATE = { walk: 15, idle: 2.4, sleep: 0.7 } as const;
const ZZZ_CANVAS = [160, 80] as const;

export type CatRig = {
  group: THREE.Group;
  head: THREE.Group;
  tail: THREE.Group;
  legs: THREE.Group[];
  eyesOpen: THREE.Mesh[];
  eyesShut: THREE.Mesh[];
  zzz: THREE.Sprite;
};

export type RewardRig = { group: THREE.Group; head: THREE.Group; tail: THREE.Group; heart: THREE.Group };

export type Creatures = {
  makeCat(): CatRig;
  makeReward(coat?: number): RewardRig;
  poseCat(rig: CatRig, pose: CatPose, time: number, still: boolean): void;
  moveReward(rig: RewardRig, time: number, still: boolean): void;
  dispose(): void;
};

/** the white z, z, Z with a pink outline, drawn on a small canvas; the outline keeps them readable on a light sky and a dark one */
function zzzTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = ZZZ_CANVAS[0];
  canvas.height = ZZZ_CANVAS[1];
  const g = canvas.getContext("2d");
  if (g) {
    g.lineJoin = "round";
    g.textBaseline = "middle";
    const letters: readonly [string, number, number, number][] = [
      ["z", 22, 14, 56],
      ["z", 30, 52, 44],
      ["Z", 44, 96, 28],
    ];
    for (const [letter, size, x, y] of letters) {
      g.font = `bold ${size}px monospace`;
      g.lineWidth = 7;
      g.strokeStyle = cssOf(P.PINK_DEEP);
      g.strokeText(letter, x, y);
      g.fillStyle = cssOf(P.WHITE);
      g.fillText(letter, x, y);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createCreatures(): Creatures {
  const materials = new Map<number, THREE.MeshLambertMaterial>();
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const owned: { dispose(): void }[] = [BOX];
  const flat = (colour: number): THREE.MeshLambertMaterial => {
    let m = materials.get(colour);
    if (!m) {
      m = new THREE.MeshLambertMaterial({ color: colour });
      materials.set(colour, m);
    }
    return m;
  };
  const box = (w: number, h: number, d: number, colour: number, x: number, y: number, z: number): THREE.Mesh => {
    const mesh = new THREE.Mesh(BOX, flat(colour));
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    return mesh;
  };
  const legPivot = (x: number, z: number, fur: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.28, z);
    pivot.add(box(0.12, 0.28, 0.12, fur, 0, -0.14, 0), box(0.12, 0.05, 0.12, P.PINK, 0, -0.27, 0));
    return pivot;
  };
  let zzzMap: THREE.CanvasTexture | null = null;

  function makeCat(): CatRig {
    const group = new THREE.Group();
    const head = new THREE.Group();
    const tail = new THREE.Group();
    group.add(box(0.4, 0.38, 0.9, P.WHITE, 0, 0.46, 0), box(0.22, 0.02, 0.3, P.PINK, 0, 0.66, -0.1), box(0.3, 0.2, 0.1, P.WHITE, 0, 0.42, 0.47));
    head.position.set(0, AWAKE_HEAD, 0.52);
    head.add(box(0.46, 0.4, 0.4, P.WHITE, 0, 0, 0));
    for (const x of [-0.15, 0.15]) head.add(box(0.14, 0.16, 0.1, P.WHITE, x, 0.26, 0), box(0.08, 0.1, 0.02, P.PINK, x, 0.25, 0.055));
    head.add(box(0.08, 0.06, 0.04, P.PINK_DEEP, 0, -0.04, 0.22), box(0.1, 0.05, 0.02, P.PINK, -0.17, -0.07, 0.205), box(0.1, 0.05, 0.02, P.PINK, 0.17, -0.07, 0.205));
    const eyesOpen = [box(0.07, 0.09, 0.03, P.INK, -0.11, 0.06, 0.205), box(0.07, 0.09, 0.03, P.INK, 0.11, 0.06, 0.205)];
    const eyesShut = [box(0.1, 0.025, 0.03, P.INK, -0.11, 0.04, 0.205), box(0.1, 0.025, 0.03, P.INK, 0.11, 0.04, 0.205)];
    eyesShut.forEach((e) => (e.visible = false));
    head.add(...eyesOpen, ...eyesShut);
    group.add(head);
    const legs = [legPivot(-0.13, 0.3, P.WHITE), legPivot(0.13, 0.3, P.WHITE), legPivot(-0.13, -0.3, P.WHITE), legPivot(0.13, -0.3, P.WHITE)];
    legs.forEach((l) => group.add(l));
    tail.position.set(0, 0.6, -0.45);
    const stem = box(0.1, 0.1, 0.5, P.WHITE, 0, 0.16, -0.16);
    stem.rotation.x = 0.9;
    tail.add(stem, box(0.12, 0.14, 0.12, P.PINK, 0, 0.38, -0.33));
    group.add(tail);
    zzzMap ??= zzzTexture();
    const zzz = new THREE.Sprite(new THREE.SpriteMaterial({ map: zzzMap, depthTest: false, fog: false, transparent: true }));
    zzz.scale.set(1.3, 0.65, 1);
    zzz.position.set(0.35, ZZZ_HEIGHT, 0.4);
    zzz.visible = false;
    group.add(zzz);
    owned.push(zzz.material);
    return { group, head, tail, legs, eyesOpen, eyesShut, zzz };
  }

  function makeReward(coat = 0): RewardRig {
    // the coats: white, black, ginger, and white with ginger patches (a patch on the head, one on the back, and the tail)
    const kind = ((coat % 4) + 4) % 4;
    const fur = kind === 1 ? P.REWARD_FUR_BLACK : kind === 2 ? P.REWARD_FUR_GINGER : P.REWARD_FUR;
    const tailFur = kind === 3 ? P.REWARD_FUR_GINGER : fur;
    // dark eyes are not seen on black fur: a black cat has bright ones
    const eye = kind === 1 ? P.REWARD_EYE_BRIGHT : P.INK;
    const group = new THREE.Group();
    const head = new THREE.Group();
    const tail = new THREE.Group();
    const heart = new THREE.Group();
    // a seated body, round and small, with a pale chest and the front paws side by side
    // seated: wide haunches on the ground and a narrower chest over them, so the cat reads as sitting up and not as a cube
    group.add(box(0.66, 0.34, 0.6, fur, 0, 0.21, -0.02), box(0.5, 0.32, 0.46, fur, 0, 0.49, 0.03), box(0.4, 0.36, 0.12, P.WHITE, 0, 0.42, 0.3), box(0.14, 0.12, 0.02, P.PINK, 0, 0.34, 0.365));
    for (const s of [-1, 1]) {
      group.add(box(0.2, 0.14, 0.3, fur, s * 0.24, 0.07, 0.2), box(0.2, 0.05, 0.06, P.PINK, s * 0.24, 0.04, 0.36), box(0.14, 0.34, 0.14, fur, s * 0.14, 0.17, 0.36), box(0.14, 0.05, 0.04, P.PINK, s * 0.14, 0.03, 0.44));
      // the bow: two loops, two ends and a knot. it sits under the chin and in front of the chest, clear of both: its front
      // face lay in the plane of the head's front face and its ends in the plane of the chest's, and the head, which tilts,
      // made those shared planes flicker. no face of the bow lies in a plane of the head, the chest or another piece of the bow
      group.add(box(0.2, 0.13, 0.07, P.PINK_DEEP, s * 0.165, 0.565, 0.385), box(0.07, 0.15, 0.03, P.PINK_DEEP, s * 0.08, 0.44, 0.395));
    }
    group.add(box(0.11, 0.11, 0.09, P.PINK, 0, 0.56, 0.4));
    // the head is wide and large for the body: cheeks, ears with pink insides, big eyes with two glints, blush, a tiny nose and mouth, and a crown
    head.position.set(0, 0.98, 0.08);
    head.add(box(0.78, 0.62, 0.6, fur, 0, 0, 0));
    for (const s of [-1, 1]) {
      head.add(box(0.16, 0.22, 0.3, fur, s * 0.44, -0.12, 0.05), box(0.22, 0.22, 0.12, fur, s * 0.26, 0.4, 0), box(0.14, 0.12, 0.12, fur, s * 0.26, 0.56, 0), box(0.12, 0.16, 0.02, P.PINK, s * 0.26, 0.4, 0.065));
      head.add(box(0.13, 0.17, 0.03, eye, s * 0.19, 0.02, 0.305), box(0.05, 0.06, 0.01, P.WHITE, s * 0.19 - 0.03, 0.07, 0.325), box(0.03, 0.03, 0.01, P.WHITE, s * 0.19 + 0.03, -0.03, 0.325));
      head.add(box(0.13, 0.07, 0.02, P.REWARD_BLUSH, s * 0.31, -0.12, 0.305), box(0.06, 0.02, 0.02, P.INK, s * 0.04, -0.15, 0.305));
    }
    head.add(box(0.07, 0.05, 0.04, P.PINK_DEEP, 0, -0.07, 0.31), box(0.02, 0.05, 0.02, P.INK, 0, -0.12, 0.305));
    head.add(box(0.34, 0.08, 0.34, P.YELLOW, 0, 0.35, 0), box(0.07, 0.07, 0.03, P.PINK_DEEP, 0, 0.36, 0.175));
    for (const [x, z] of [[-0.12, 0.12], [0, 0.12], [0.12, 0.12], [-0.12, -0.12], [0.12, -0.12]]) head.add(box(0.08, 0.13, 0.08, P.YELLOW, x, 0.45, z));
    if (kind === 3) {
      // the patches stand a little out of the fur they lie on, so that no face of a patch lies in a plane of the head or of the body
      head.add(box(0.32, 0.24, 0.62, P.REWARD_FUR_GINGER, -0.24, 0.2, 0));
      group.add(box(0.3, 0.2, 0.3, P.REWARD_FUR_GINGER, 0.19, 0.29, -0.18));
    }
    group.add(head);
    // a fluffy tail with a pink tip, wholly behind the body: it stood inside the body and the neck before, and as it swung its
    // faces crossed theirs and flickered. it rises behind the back and leans away from it, and swings from side to side only
    tail.position.set(0, 0.08, -0.42);
    tail.add(box(0.14, 0.44, 0.14, tailFur, 0, 0.22, 0), box(0.14, 0.14, 0.2, tailFur, 0, 0.5, -0.05), box(0.16, 0.16, 0.16, P.PINK, 0, 0.6, -0.14));
    group.add(tail);
    // a heart of small boxes over the head
    for (const [x, y] of [[-0.12, 0.36], [0.12, 0.36], [-0.24, 0.24], [-0.12, 0.24], [0, 0.24], [0.12, 0.24], [0.24, 0.24], [-0.12, 0.12], [0, 0.12], [0.12, 0.12], [0, 0]]) heart.add(box(0.12, 0.12, 0.12, P.PINK_DEEP, x, y, 0));
    heart.position.set(0, 1.95, 0);
    group.add(heart);
    return { group, head, tail, heart };
  }

  function poseCat(rig: CatRig, pose: CatPose, time: number, still: boolean): void {
    const asleep = pose.mode === "sleep";
    rig.group.position.set(pose.x, GROUND_LIFT + pose.y - (asleep ? SLEEP_DROP : 0), pose.z);
    rig.group.rotation.y = pose.heading;
    rig.eyesOpen.forEach((e) => (e.visible = !asleep));
    rig.eyesShut.forEach((e) => (e.visible = asleep));
    rig.head.position.y = asleep ? SLEEP_HEAD : AWAKE_HEAD;
    // washing: the head goes down and nods; playing: the legs are tucked at the top of each hop
    rig.head.rotation.x = pose.mode === "wash" && !still ? WASH_DIP + Math.sin(pose.phase) * WASH_NOD : 0;
    rig.zzz.visible = asleep;
    rig.zzz.position.y = ZZZ_HEIGHT + (still ? 0 : Math.sin(time * ZZZ_RATE * 2) * ZZZ_FLOAT);
    rig.legs.forEach((leg, i) => {
      // the legs swing in diagonal pairs: front left with back right, front right with back left
      const diagonal = i === 0 || i === 3 ? 0 : Math.PI;
      leg.rotation.x = still ? (asleep ? (i < 2 ? -LEG_TUCK : LEG_TUCK) : 0) : pose.mode === "walk" ? Math.sin(pose.phase + diagonal) * LEG_SWING : asleep ? (i < 2 ? -LEG_TUCK : LEG_TUCK) : pose.mode === "jump" || (pose.mode === "play" && pose.y > 0) ? (i < 2 ? -LEG_JUMP : LEG_JUMP) : 0;
    });
    const rate = pose.mode === "walk" ? TAIL_RATE.walk : asleep ? TAIL_RATE.sleep : TAIL_RATE.idle;
    rig.tail.rotation.z = still ? 0 : Math.sin(time * rate) * TAIL_SWING;
  }

  function moveReward(rig: RewardRig, time: number, still: boolean): void {
    rig.head.rotation.z = still ? 0 : Math.sin(time * 1.1) * 0.1;
    // a slow sway that keeps the tail clear of the body: it turns about its foot behind the back
    rig.tail.rotation.z = still ? 0 : Math.sin(time * 1.6) * 0.22;
    rig.heart.position.y = 1.95 + (still ? 0 : Math.sin(time * 2) * 0.08);
    rig.heart.rotation.y = still ? 0 : time * 0.7;
  }

  return {
    makeCat,
    makeReward,
    poseCat,
    moveReward,
    dispose() {
      owned.forEach((o) => o.dispose());
      materials.forEach((m) => m.dispose());
      zzzMap?.dispose();
    },
  };
}
