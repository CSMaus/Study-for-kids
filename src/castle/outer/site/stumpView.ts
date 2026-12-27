import * as THREE from "three";
import type { Tick } from "@/world/guest";
import * as W from "@/world/palette";
import { makeRng } from "@/world/rng";
import { pixelTexture } from "@/world/shared";
import { GROUND_TOP } from "@/world/vocabulary";
import { STUMP } from "./data";
import * as P from "./palette";
import { stumpOf, type Stump, type StumpBlock, type StumpGlow, type StumpPart } from "./stump";
import { BARK_BLOCKS, BARK_SIDE, barkPixels } from "./stumpBark";

/**
 * the old stump drawn, and what it does (.local/labyrinth/v2/pieces/01-stump.md, section 4). its boxes are one batch of the tinted material (each box has its tone), its lights one batch
 * that the sun does not shade, its mushrooms and their spots two more, the thick grass one; and soft pictures of light laid by addition: the glow before the slit, the light behind the
 * trunk by night, two patches on the grass to the east.
 *
 * it lives by the frames of the world only (`advance`: the time of the frame, no clock of its own): its light breathes; when the hero comes near, its mushrooms turn their caps to it
 * one after another; at three blocks before the slit the rootlets part one by one and the light grows, and they close again when the hero is far; a mushroom stepped on springs; a push
 * against the trunk shakes crumbs of bark off it; a look into the open slit sends sparks out of it. each of these says what is heard (`heard`), and the walk passes it on.
 * with less motion the light is even, the slit is open or shut at once, the mushrooms stand, and what is heard is still said.
 */

/** where the hero is on the ground of the world, and how high its feet are above the ground */
export type StumpHero = { x: number; z: number; y: number };
/** what is heard of the stump (the events of .local/sound/labyrinth-sounds.md, numbers 1 to 13): `n` is which mushroom or which rootlet, `near` how near the hero is (0 far to 1 at the stump) */
export type StumpSound = "breath" | "note" | "squash" | "creak" | "open" | "draw" | "sparkle" | "knock" | "dust" | "peek" | "close" | "molehill";
export type StumpEvent = { what: StumpSound; n?: number; near?: number };
export type StumpState = { level: number; open: number; yaw: number[]; press: number[]; crumbs: number; sparks: number; mouth: boolean };

export type StumpView = {
  object: THREE.Group;
  /** one frame: the night and the time of the frame, and where the hero is (null when no hero walks the world). true while something of the stump moves */
  advance(tick: Pick<Tick, "dt" | "still" | "night">, hero: StumpHero | null): boolean;
  /** what was heard since it was last asked */
  heard(): StumpEvent[];
  /** whether the hero stands in the mouth of the open slit: the key of action looks into it */
  mouth(): boolean;
  /** whether the hero stands before the slit, where it opens for it (within three blocks of it, on its side): what the stump does there comes before a bench that is near */
  front(): boolean;
  /** the look into the slit: sparks fly out of it. false when the hero does not stand in its open mouth */
  peek(): boolean;
  state(): StumpState;
  dispose(): void;
};

/** the colours of the stump's light are the amber of the sandbox (world/palette.ts): the stump and the dragon's hoard are of one nature */
const GLOW: Record<StumpGlow, number> = { core: W.BLOCK_AMBER_GLOW, light: W.BLOCK_AMBER_LIGHT, amber: W.BLOCK_AMBER, deep: W.BLOCK_AMBER_DEEP };
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp = (v: number): number => Math.min(1, Math.max(0, v));
/** a motion that starts and ends softly */
const ease = (t: number): number => t * t * (3 - 2 * t);
/** the rootlets part from the middle one to the outer ones, one after another */
const PARTING: readonly number[] = [2, 1, 3, 0, 4];
const BLADE_WIDE = 0.05;
/** how far a blade of the thick grass lies down toward the open slit */
const BLADE_DRAWN = 0.5;
/** the pull on a crumb of bark and on a spark, blocks a second a second */
const CRUMB_PULL = 9;
const SPARK_PULL = -0.6;
const SPARK_SIZE = 0.08;
const HIDDEN = 0.0001;

type Mote = { at: [number, number, number]; speed: [number, number, number]; age: number; tone: number; size: number; lain?: number };

/** the sides and the top of a box, by where they stand: each a way out, and the two ways along it */
const FACES: readonly { out: readonly [number, number, number]; u: readonly [number, number, number]; v: readonly [number, number, number] }[] = [
  { out: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  { out: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { out: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { out: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
  { out: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
];
/**
 * the blocks of bark as one shape. the sheet of bark lies on every face by the place of the face in the world: across a side by x or by z (the east and the west sides begin on a whole
 * block, the north and the south ones half a block on, where the trunk's corners are), up it by the height; on a top by x and z. so a block of the world is a tile of the sheet
 */
function barkGeometry(blocks: readonly StumpBlock[]): THREE.BufferGeometry {
  const [position, normal, uv, index]: number[][] = [[], [], [], []];
  for (const b of blocks) {
    FACES.forEach((f, side) => {
      const first = position.length / 3;
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = [0, 1, 2].map((k) => b.at[k] + (f.out[k] * b.size[k]) / 2 + (f.u[k] * su * b.size[k]) / 2 + (f.v[k] * sv * b.size[k]) / 2);
        position.push(p[0], p[1], p[2]);
        normal.push(...f.out);
        // each side has the sheet from another place of it, so no two sides of the trunk are the same painting
        const across = side < 2 ? p[2] + side * 2 : side < 4 ? p[0] + 0.5 + (side - 2) * 2 + 1 : p[0] + 0.5;
        const up = side < 4 ? p[1] : -p[2];
        uv.push(across / BARK_BLOCKS, up / BARK_BLOCKS);
      }
      index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

/** the light of the slit at a height (0 the floor, 1 its top): bright amber at the floor, deep amber a third up, the dark of the hollow from two thirds */
function glowAt(t: number, into: THREE.Color): THREE.Color {
  const stops: readonly (readonly [number, number])[] = [[0, W.BLOCK_AMBER_LIGHT], [0.14, W.BLOCK_AMBER], [0.36, W.BLOCK_AMBER_DEEP], [0.68, P.STUMP.hollow], [1, P.STUMP.hollow]];
  const k = Math.max(1, stops.findIndex(([at]) => at >= t));
  const [a, b] = [stops[k - 1], stops[k]];
  return into.set(a[1]).lerp(new THREE.Color(b[1]), (t - a[0]) / (b[0] - a[0] || 1));
}
const HOLLOW_ROWS = 10;
type HollowBox = { at: [number, number, number]; size: [number, number, number]; colour: THREE.Color };
/**
 * the walls, the back, the floor and the top of the slit's inside as thin boxes, a row of them to each tenth of its height, each of the light of its height: the back is the dark of
 * the hollow but for a low glow, so it is not seen. they are drawn with the stump's lights, in their batch
 */
function hollowBoxes(h: Stump["hollow"]): HollowBox[] {
  const out: HollowBox[] = [];
  const dark = new THREE.Color(P.STUMP.hollow);
  const THIN = 0.012;
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, colour: THREE.Color): void => void out.push({ at: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], size: [x1 - x0, y1 - y0, z1 - z0], colour });
  for (let r = 0; r < HOLLOW_ROWS; r++) {
    const [y0, y1] = [(h.high * r) / HOLLOW_ROWS, (h.high * (r + 1)) / HOLLOW_ROWS];
    const t = (r + 0.5) / HOLLOW_ROWS;
    const wall = glowAt(t, new THREE.Color());
    // the back takes the light of the floor only at its foot, and is the dark of the hollow above a quarter of its height
    box(h.x0, h.x0 + THIN, y0, y1, h.z0, h.z1, glowAt(t, new THREE.Color()).lerp(dark, Math.min(1, 0.35 + t * 2.6)));
    box(h.x0, h.x1, y0, y1, h.z0, h.z0 + THIN, wall);
    box(h.x0, h.x1, y0, y1, h.z1 - THIN, h.z1, wall);
  }
  // the floor is the light itself: brightest deep inside, amber at the mouth
  const middle = (h.x0 + h.x1) / 2;
  box(h.x0, middle, 0.02, 0.02 + THIN, h.z0, h.z1, new THREE.Color(W.BLOCK_AMBER_GLOW));
  box(middle, h.x1, 0.02, 0.02 + THIN, h.z0, h.z1, new THREE.Color(W.BLOCK_AMBER_LIGHT));
  box(h.x0, h.x1, h.high - THIN, h.high, h.z0, h.z1, dark);
  return out;
}

export function createStumpView(tinted: THREE.Material, soft: THREE.Texture, stump: Stump = stumpOf()): StumpView {
  const root = new THREE.Group();
  root.name = "stump";
  root.position.y = GROUND_TOP;
  const owned: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(thing: T): T => {
    owned.push(thing);
    return thing;
  };
  const BOX = keep(new THREE.BoxGeometry(1, 1, 1));
  const dummy = new THREE.Object3D();
  const colour = new THREE.Color();
  const dark = new THREE.Color(P.STUMP.furrow);
  const rng = makeRng(STUMP.seed + 1);

  const batch = (name: string, material: THREE.Material, count: number, each: (n: number) => void): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(BOX, material, Math.max(1, count));
    mesh.name = name;
    for (let n = 0; n < count; n++) {
      each(n);
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      mesh.setColorAt(n, colour);
    }
    mesh.count = count;
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
    root.add(mesh);
    return mesh;
  };
  const boxed = (p: { at: readonly [number, number, number]; size: readonly [number, number, number] }): void => {
    dummy.rotation.set(0, 0, 0);
    dummy.position.set(...p.at);
    dummy.scale.set(...p.size);
  };

  /* the trunk and the roots: whole blocks of bark, one shape, with the painted sheet of bark laid over them by where they stand (a block of the world to a tile of the sheet), so the
     painting goes on from box to box as the logs of a tree go on up its trunk */
  const barkMap = keep(pixelTexture(barkPixels(), BARK_SIDE, BARK_SIDE, { srgb: true, anisotropy: 4 }));
  const barkMaterial = keep(new THREE.MeshLambertMaterial({ map: barkMap }));
  const bark = new THREE.Mesh(keep(barkGeometry(stump.blocks)), barkMaterial);
  bark.name = "stump.bark";
  root.add(bark);
  // the thick grass: thin blades that lean to the slit, and lie down toward it when it opens
  const bladeAt = (n: number, drawn: number): void => {
    const b = stump.blades[n];
    const lean = b.lean + BLADE_DRAWN * drawn;
    // the blade turns about its foot: its own x looks away from the slit, and it is tipped about its own z, so its top goes toward the slit
    dummy.rotation.set(0, Math.atan2(b.toward[1], -b.toward[0]), lean, "YXZ");
    const reach = (Math.sin(lean) * b.height) / 2;
    dummy.position.set(b.at[0] + b.toward[0] * reach, (Math.cos(lean) * b.height) / 2, b.at[2] + b.toward[1] * reach);
    dummy.scale.set(BLADE_WIDE, b.height, BLADE_WIDE);
  };
  // the boxes of the stump and the blades of its thick grass are one batch (the blades after the boxes): one call to the screen
  const wood = batch("stump.wood", tinted, stump.parts.length + stump.blades.length, (n) => {
    if (n >= stump.parts.length) {
      const b = stump.blades[n - stump.parts.length];
      bladeAt(n - stump.parts.length, 0);
      colour.set(b.light ? P.STUMP.bladeLight : P.STUMP.blade);
      return;
    }
    boxed(stump.parts[n]);
    colour.set(P.STUMP[stump.parts[n].tone]);
  });
  // the lights are not shaded by the sun or the night: a crack of the bark has part of the light's colour, the rest is the dark of the furrow.
  // the inside of the slit is of the same batch (after the lights): dark walls that the light from below reaches less and less upward, and a back that is not seen
  const inner = hollowBoxes(stump.hollow);
  const glowMaterial = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(W.WHITE) }));
  batch("stump.light", glowMaterial, stump.lights.length + inner.length, (n) => {
    if (n >= stump.lights.length) {
      boxed(inner[n - stump.lights.length]);
      colour.copy(inner[n - stump.lights.length].colour);
      return;
    }
    boxed(stump.lights[n]);
    colour.set(dark).lerp(new THREE.Color(GLOW[stump.lights[n].glow]), stump.lights[n].strength);
  });
  // the mushrooms are dark by night, and only the spots of their caps shine then
  const capMaterial = keep(new THREE.MeshLambertMaterial({ color: new THREE.Color(W.WHITE) }));
  const caps = batch("stump.mushrooms", capMaterial, stump.caps.length, (n) => {
    boxed(stump.caps[n]);
    colour.set(P.STUMP[stump.caps[n].tone]);
  });
  // (the board with the carved can is of this batch too: neither the sun nor the night shades it, so it is lighter than the bark at any hour)
  const spotMaterial = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(W.WHITE) }));
  const spotGlow = new THREE.Color(W.BLOCK_AMBER_GLOW);
  let spotNight = -1;
  const spots = batch("stump.spots", spotMaterial, stump.spots.length, (n) => {
    boxed(stump.spots[n]);
    colour.set(P.STUMP[stump.spots[n].tone]);
  });
  // the crumbs of bark a push shakes off, and the sparks a look into the slit sends out: a few small boxes each, there only while they fly
  const motes = (name: string, material: THREE.Material, count: number): THREE.InstancedMesh => {
    const mesh = batch(name, material, count, () => {
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(stump.slit.at[0], 1, stump.slit.at[1]);
      dummy.scale.setScalar(HIDDEN);
      colour.set(W.WHITE);
    });
    mesh.visible = false;
    mesh.frustumCulled = false;
    return mesh;
  };
  const crumbMesh = motes("stump.crumbs", tinted, STUMP.knock.crumbs);
  const sparkMaterial = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(W.BLOCK_AMBER_GLOW), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const sparkMesh = motes("stump.sparks", sparkMaterial, STUMP.peek.count);
  sparkMesh.renderOrder = 3;
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1, 1, 1);

  /* the light that leaves the slit: a soft glow before its mouth, and on the ground a round patch at the threshold and a long one to the east */
  const added = (): THREE.MeshBasicMaterial => keep(new THREE.MeshBasicMaterial({ map: soft, color: new THREE.Color(W.BLOCK_AMBER_LIGHT), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  const FLAT = keep(new THREE.PlaneGeometry(1, 1));
  FLAT.rotateX(-Math.PI / 2);
  const [sx, sz] = stump.slit.at;
  const LIFT = 0.04;
  const nearMaterial = added();
  const near = new THREE.Mesh(FLAT, nearMaterial);
  near.name = "stump.patch.near";
  near.position.set(sx + 0.55, LIFT, sz);
  near.scale.set(2, 1, 1.7);
  const farMaterial = added();
  const far = new THREE.Mesh(FLAT, farMaterial);
  far.name = "stump.patch.far";
  for (const patch of [near, far]) {
    patch.renderOrder = 2;
    root.add(patch);
  }
  const haloMaterial = keep(new THREE.SpriteMaterial({ map: soft, color: new THREE.Color(W.BLOCK_AMBER_LIGHT), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  const halo = new THREE.Sprite(haloMaterial);
  halo.name = "stump.halo";
  halo.position.set(sx + 0.12, 1, sz);
  halo.renderOrder = 2;
  root.add(halo);
  // the light behind the trunk by night: it stands in the middle of the trunk, which hides its heart, so only its rim is seen round the dark shape
  const auraMaterial = keep(new THREE.SpriteMaterial({ map: soft, color: new THREE.Color(W.BLOCK_AMBER), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  const aura = new THREE.Sprite(auraMaterial);
  aura.name = "stump.aura";
  aura.position.set(STUMP.at[0], STUMP.height * 0.5, STUMP.at[1]);
  aura.scale.set(STUMP.aura.size, STUMP.aura.size, 1);
  aura.renderOrder = 1;
  root.add(aura);

  /* ---------- what the stump does ---------- */
  const said: StumpEvent[] = [];
  /** the breath of the light: where it is in its round (0 to 1), and how bright the light is now */
  let phase = 0;
  let level: number = STUMP.breath.even;
  /** the slit: the seconds of its opening that have gone (0 shut to `open`), and whether it is opening */
  let parted = 0;
  let opening = false;
  let drawnWas = -1;
  /** the mushrooms: the hero was greeted, the seconds since; each cap's turn, the turn it began from, and the seconds of its spring (less than 0: none) */
  let greeted = false;
  let greeting = 0;
  const yaw = stump.mushrooms.map(() => 0);
  const yawFrom = stump.mushrooms.map(() => 0);
  const noted = stump.mushrooms.map(() => false);
  const spring = stump.mushrooms.map(() => -1);
  const stoodOn = stump.mushrooms.map(() => false);
  const onHill = stump.hills.map(() => false);
  /** the push: whether the hero touched the trunk in the last frame, the seconds until it may be pushed again, the flinch of the light, the seconds until the crumbs are heard */
  let touched = false;
  let again = 0;
  let flinch = 0;
  let dust = -1;
  const crumbs: Mote[] = [];
  const sparks: Mote[] = [];
  let inMouth = false;
  let inFront = false;
  let night = 0;

  const rootlets = stump.parts.flatMap((p, index) => {
    const m = /^rootlet\.(\d)\.(\d)$/.exec(p.name);
    return m ? [{ index, vine: Number(m[1]), piece: Number(m[2]), part: p }] : [];
  });
  /** how far a rootlet has parted, 0 to 1 */
  const partedOf = (vine: number): number => ease(clamp((parted - PARTING.indexOf(vine) * STUMP.slit.each) / STUMP.slit.part));
  const placeRootlets = (): void => {
    for (const r of rootlets) {
      const p = partedOf(r.vine);
      const side = r.piece < 2 ? -1 : 1;
      const inner = r.piece === 1 || r.piece === 2;
      // a rootlet draws back to its side of the slit: its inner piece slides onto its outer one, and both shrink and droop
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(r.part.at[0], r.part.at[1] - 0.12 * p * (inner ? 1 : 0.4), r.part.at[2] + side * (inner ? r.part.size[2] : 0.1) * p);
      dummy.scale.set(r.part.size[0], r.part.size[1], r.part.size[2] * (1 - 0.6 * p));
      dummy.updateMatrix();
      wood.setMatrixAt(r.index, dummy.matrix);
    }
    wood.instanceMatrix.needsUpdate = true;
  };
  const placeBlades = (drawn: number): void => {
    for (let n = 0; n < stump.blades.length; n++) {
      bladeAt(n, drawn);
      dummy.updateMatrix();
      wood.setMatrixAt(stump.parts.length + n, dummy.matrix);
    }
    wood.instanceMatrix.needsUpdate = true;
  };
  /** a mushroom's boxes turned about its stalk and pressed down */
  const placeMushroom = (m: number): void => {
    const foot = stump.mushrooms[m].at;
    const press = spring[m] < 0 ? 0 : STUMP.mushrooms.press * Math.sin((Math.PI * spring[m]) / STUMP.mushrooms.spring);
    const [cos, sin] = [Math.cos(yaw[m]), Math.sin(yaw[m])];
    const each = (list: readonly StumpPart[], mesh: THREE.InstancedMesh): void => {
      list.forEach((p, n) => {
        if (!p.name.startsWith(`mushroom.${m}.`)) return;
        const [dx, dz] = [p.at[0] - foot[0], p.at[2] - foot[1]];
        dummy.rotation.set(0, yaw[m], 0);
        dummy.position.set(foot[0] + dx * cos + dz * sin, p.at[1] * (1 - press), foot[1] - dx * sin + dz * cos);
        dummy.scale.set(p.size[0], p.size[1] * (1 - press), p.size[2]);
        dummy.updateMatrix();
        mesh.setMatrixAt(n, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    each(stump.caps, caps);
    each(stump.spots, spots);
  };
  const placeMotes = (mesh: THREE.InstancedMesh, list: readonly Mote[], life: number, shrink: number): void => {
    mesh.visible = list.length > 0;
    for (let n = 0; n < mesh.count; n++) {
      const mote = list[n];
      dummy.rotation.set(0, 0, 0);
      if (mote) {
        dummy.position.set(...mote.at);
        dummy.scale.setScalar(Math.max(HIDDEN, mote.size * (1 - shrink * (mote.age / life))));
      } else dummy.scale.setScalar(HIDDEN);
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      if (mote) mesh.setColorAt(n, colour.set(mote.tone));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };
  /** `rest`: the seconds a mote lies on the ground where it fell before it is gone (a crumb of bark); none: it is gone when its life is over or it is at the ground (a spark) */
  const fly = (list: Mote[], dt: number, pull: number, life: number, rest = 0): void => {
    for (let n = list.length - 1; n >= 0; n--) {
      const mote = list[n];
      mote.age += dt;
      if (mote.lain !== undefined) {
        mote.lain += dt;
        if (mote.lain >= rest) list.splice(n, 1);
        continue;
      }
      mote.speed[1] -= pull * dt;
      for (const axis of [0, 1, 2] as const) mote.at[axis] += mote.speed[axis] * dt;
      if (rest > 0) {
        if (mote.at[1] <= mote.size / 2) {
          mote.at[1] = mote.size / 2;
          mote.lain = 0;
        }
      } else if (mote.age >= life || mote.at[1] <= 0.02) list.splice(n, 1);
    }
  };

  /** the light of every kind for how bright it is now (`bright`: the breath, the open slit, the flinch) and the night */
  const light = (bright: number): void => {
    const k = clamp(night);
    glowMaterial.color.setScalar(mix(STUMP.shine.day, STUMP.shine.night, k) * bright);
    capMaterial.color.setScalar(mix(STUMP.caps.day, STUMP.caps.night, k));
    // the spots of the caps and the board are not shaded: by night a spot is the stump's light, and the board is its own colours in that light
    if (Math.abs(k - spotNight) > 0.004) {
      spotNight = k;
      stump.spots.forEach((p, n) => {
        colour.set(P.STUMP[p.tone]);
        if (p.name.startsWith("mushroom.")) colour.lerp(spotGlow, k * STUMP.spots.night);
        else colour.lerp(spotGlow.clone().multiply(colour).multiplyScalar(STUMP.board.night), k);
        spots.setColorAt(n, colour);
      });
      if (spots.instanceColor) spots.instanceColor.needsUpdate = true;
    }
    haloMaterial.opacity = Math.min(1, mix(STUMP.halo.day, STUMP.halo.night, k) * bright);
    auraMaterial.opacity = mix(STUMP.aura.day, STUMP.aura.night, k) * bright;
    aura.visible = auraMaterial.opacity > 0.01;
    const size = mix(STUMP.halo.size[0], STUMP.halo.size[1], k);
    halo.scale.set(size, size, 1);
    const opacity = Math.min(1, mix(STUMP.patch.day, STUMP.patch.night, k) * bright);
    nearMaterial.opacity = opacity;
    farMaterial.opacity = opacity * 0.8;
    // the long patch begins at the mouth of the slit and reaches farther east by night
    const long = mix(STUMP.patch.long[0], STUMP.patch.long[1], k);
    far.scale.set(long + 1, 1, mix(STUMP.patch.wide[0], STUMP.patch.wide[1], k));
    far.position.set(sx + long / 2 - 0.5, LIFT + 0.005, sz);
  };
  const brightNow = (): number => level * mix(1, STUMP.slit.bright, clamp(parted / STUMP.slit.open)) * (1 - STUMP.knock.flinch * flinch);
  light(brightNow());

  const trunk = stump.trunk;
  const advance: StumpView["advance"] = (tick, hero) => {
    night = tick.night;
    const dt = tick.still ? 0 : tick.dt;
    const fromStump = hero ? Math.hypot(hero.x - STUMP.at[0], hero.z - STUMP.at[1]) : Infinity;
    const fromSlit = hero ? Math.hypot(hero.x - sx, hero.z - sz) : Infinity;

    /* the breath of the light: quicker when the hero is near; each breath in is heard within hearing */
    if (tick.still) level = STUMP.breath.even;
    else {
      const was = phase;
      phase = (phase + dt / (fromStump <= STUMP.breath.near ? STUMP.breath.fast : STUMP.breath.slow)) % 1;
      level = mix(STUMP.breath.low, 1, 0.5 - 0.5 * Math.cos(phase * Math.PI * 2));
      if (phase < was && fromStump <= STUMP.breath.heard) said.push({ what: "breath", near: clamp(1 - fromStump / STUMP.breath.heard) });
    }

    /* the slit: it opens when the hero is near it on its side, and closes when the hero is far from the stump */
    if (hero && !opening && fromSlit <= STUMP.slit.near && hero.x > sx) {
      opening = true;
      said.push({ what: "open" });
    } else if (opening && fromStump > STUMP.slit.far) {
      opening = false;
      said.push({ what: "close" });
    }
    const before = parted;
    if (tick.still) parted = opening ? STUMP.slit.open : 0;
    else parted = opening ? Math.min(STUMP.slit.open, parted + dt) : Math.max(0, parted - (dt * STUMP.slit.open) / STUMP.slit.close);
    if (parted > before) {
      // each rootlet cracks as it begins to part; the light sparkles as it grows; the air is drawn in when the slit is open
      PARTING.forEach((_, rank) => {
        const at = rank * STUMP.slit.each;
        if (before <= at && parted > at) said.push({ what: "creak", n: rank });
      });
      if (before < STUMP.slit.sparkle && parted >= STUMP.slit.sparkle) said.push({ what: "sparkle" });
      if (before < STUMP.slit.open && parted >= STUMP.slit.open) said.push({ what: "draw" });
    }
    if (parted !== before) placeRootlets();
    const drawn = ease(clamp(parted / STUMP.slit.open));
    if (drawn !== drawnWas) {
      drawnWas = drawn;
      placeBlades(drawn);
    }
    inFront = hero !== null && fromSlit <= STUMP.slit.near && hero.x > sx;
    inMouth = hero !== null && parted >= STUMP.slit.open && hero.x > sx && hero.x <= sx + STUMP.slit.mouth && Math.abs(hero.z - sz) <= STUMP.slit.mouth / 2;

    /* the mushrooms: they turn to the hero one after another when it comes near, and follow it after; one stepped on springs */
    if (hero && fromStump <= STUMP.mushrooms.near && !greeted) {
      greeted = true;
      greeting = 0;
      yaw.forEach((y, m) => {
        yawFrom[m] = y;
        noted[m] = false;
      });
    } else if (fromStump > STUMP.mushrooms.near + 1) greeted = false;
    stump.mushrooms.forEach((mushroom, m) => {
      let moved = false;
      const away = hero ? Math.hypot(hero.x - mushroom.at[0], hero.z - mushroom.at[1]) : Infinity;
      if (!greeted && yaw[m] !== 0 && !tick.still) {
        // the hero is gone: the cap turns back to where it grew, by the shorter way
        const rest = Math.atan2(Math.sin(yaw[m]), Math.cos(yaw[m]));
        yaw[m] = Math.abs(rest) < 0.01 ? 0 : rest * Math.max(0, 1 - dt * 3);
        moved = true;
      }
      // (a hero that stands on the mushroom is not turned to: there is no way to it then)
      if (hero && greeted && !tick.still && (away > mushroom.wide || greeting < (m + 1) * STUMP.mushrooms.turn)) {
        const to = away > mushroom.wide ? Math.atan2(-(hero.z - mushroom.at[1]), hero.x - mushroom.at[0]) : yaw[m];
        const t = (greeting - m * STUMP.mushrooms.turn) / STUMP.mushrooms.turn;
        if (t >= 0 && !noted[m]) {
          noted[m] = true;
          said.push({ what: "note", n: m });
        }
        // the shorter way round
        const turn = (from: number): number => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));
        const next = t < 0 ? yaw[m] : t < 1 ? mix(yawFrom[m], turn(yawFrom[m]), ease(t)) : mix(yaw[m], turn(yaw[m]), Math.min(1, dt * 6));
        moved = next !== yaw[m];
        yaw[m] = next;
      }
      const on = hero !== null && hero.y < mushroom.high + 0.3 && Math.hypot(hero.x - mushroom.at[0], hero.z - mushroom.at[1]) <= mushroom.wide / 2 + STUMP.mushrooms.reach;
      if (on && !stoodOn[m]) {
        said.push({ what: "note", n: m }, { what: "squash", n: m });
        if (!tick.still) spring[m] = 0;
      }
      stoodOn[m] = on;
      if (spring[m] >= 0) {
        spring[m] += dt;
        if (spring[m] >= STUMP.mushrooms.spring || tick.still) spring[m] = -1;
        moved = true;
      }
      if (moved) placeMushroom(m);
    });
    if (greeted) greeting += dt;
    stump.hills.forEach((hill, h) => {
      const on = hero !== null && hero.y < 0.5 && Math.hypot(hero.x - hill[0], hero.z - hill[1]) <= 0.45;
      if (on && !onHill[h]) said.push({ what: "molehill", n: h });
      onHill[h] = on;
    });

    /* a push of the body against the trunk: a knock, the light flinches, crumbs of bark fall from where it was pushed */
    again = Math.max(0, again - tick.dt);
    const [px, pz] = hero ? [Math.min(trunk.x1, Math.max(trunk.x0, hero.x)), Math.min(trunk.z1, Math.max(trunk.z0, hero.z))] : [0, 0];
    const touching = hero !== null && hero.y < STUMP.height && Math.hypot(hero.x - px, hero.z - pz) <= STUMP.knock.touch;
    if (hero && touching && !touched && again === 0) {
      again = STUMP.knock.again;
      said.push({ what: "knock" });
      dust = STUMP.knock.dust;
      if (!tick.still) {
        flinch = 1;
        const [ox, oz] = [hero.x - px, hero.z - pz];
        const off = Math.hypot(ox, oz) || 1;
        for (let n = 0; n < STUMP.knock.crumbs; n++) {
          // crumbs of bark, of the bark's own colours, from along the side that was pushed and from several heights of it
          // (two tones of the bark in turn, and one light splinter of the wood under it)
          const tone = n === 0 ? P.STUMP.wood : n % 2 === 1 ? P.STUMP.bark : P.STUMP.furrow;
          const along = (rng() - 0.5) * 1.3;
          const [high, up] = [1 + rng() * 0.9, 1.5 + rng()];
          // each flies an arc: up a little, and out from the trunk as far as `STUMP.knock.arc` says by the time it is on the ground
          const time = (up + Math.sqrt(up * up + 2 * CRUMB_PULL * high)) / CRUMB_PULL;
          const out = (STUMP.knock.arc[0] + rng() * (STUMP.knock.arc[1] - STUMP.knock.arc[0])) / time;
          const aside = (rng() - 0.5) * 0.5;
          crumbs.push({ at: [px + (ox / off) * 0.1 + along * Math.abs(oz / off), high, pz + (oz / off) * 0.1 + along * Math.abs(ox / off)], speed: [(ox / off) * out + (oz / off) * aside, up, (oz / off) * out - (ox / off) * aside], age: 0, tone, size: STUMP.knock.size[0] + rng() * (STUMP.knock.size[1] - STUMP.knock.size[0]) });
        }
      }
    }
    touched = touching;
    if (dust >= 0) {
      dust -= tick.dt;
      if (dust < 0) said.push({ what: "dust" });
    }
    flinch = Math.max(0, flinch - dt / 0.3);
    const flying = crumbs.length > 0 || sparks.length > 0;
    if (flying) {
      fly(crumbs, dt, CRUMB_PULL, STUMP.knock.fall, STUMP.knock.lie);
      fly(sparks, dt, SPARK_PULL, STUMP.peek.sparks);
      if (tick.still) crumbs.length = sparks.length = 0;
      placeMotes(crumbMesh, crumbs, STUMP.knock.fall, 0);
      placeMotes(sparkMesh, sparks, STUMP.peek.sparks, 0.7);
    }
    light(brightNow());
    // the stump asks for the frames only while a hero walks the world: before the walk its light breathes with the frames the water asks for
    return hero !== null && !tick.still;
  };

  return {
    object: root,
    advance,
    heard: () => said.splice(0),
    mouth: () => inMouth,
    front: () => inFront || inMouth,
    peek() {
      if (!inMouth) return false;
      said.push({ what: "peek" });
      sparks.length = 0;
      for (let n = 0; n < STUMP.peek.count; n++) sparks.push({ at: [sx - 0.3, 0.4 + rng() * 1, sz + (rng() - 0.5) * 0.6], speed: [0.7 + rng() * 0.9, 0.2 + rng() * 0.5, (rng() - 0.5) * 0.5], age: 0, tone: rng() < 0.5 ? W.BLOCK_AMBER_GLOW : W.BLOCK_AMBER_LIGHT, size: SPARK_SIZE });
      placeMotes(sparkMesh, sparks, STUMP.peek.sparks, 0.7);
      return true;
    },
    state: () => ({ level, open: parted / STUMP.slit.open, yaw: [...yaw], press: spring.map((s) => (s < 0 ? 0 : STUMP.mushrooms.press * Math.sin((Math.PI * s) / STUMP.mushrooms.spring))), crumbs: crumbs.length, sparks: sparks.length, mouth: inMouth }),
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
