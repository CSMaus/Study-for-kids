import * as THREE from "three";
import { glowInto } from "../burrow/hall/glow";
import type { Vec3 } from "../types";
import { facialBoxes } from "./facial";
import data from "./hero.json";
import { BODY_HEIGHT } from "./tuning";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { lookMode } from "@/look/mode";
import { model, type Model } from "@/look/models";
import { FIXED, HERO_PARTS, SOFT_JOINTS, onChest, partsOf } from "./softHero";
import { softBeard } from "./softBeard";

const WHITE = "white";

/** the soft edge of a part of the body in the new look: a share of its thinnest side, and how many steps round it */
const SOFT_EDGE = 0.36;
const SOFT_STEPS = 3;
import type { Gait } from "./walker";

/**
 * the body of the hero that is drawn (docs/story-pack-k2-cas-fix/21-CONTROLS.md): a child of boxes, the project's own, made from the file of data hero.json (the joints, the boxes, the
 * colours, the numbers of its gait). it is one group that the walk puts in the scene of the world or of a room and moves each frame: it stands, walks, runs, jumps, sits down, sits,
 * stands up and lifts its hand to a thing. it has no rules of its own: where it is and how it goes is the walker's (walker.ts). how it looks (the colours of the hair, the skin, the top
 * and the trousers, the hairstyle, the beard and the moustache, the picture on the top) is given to it (`HeroLook`, the player's choice made by the page); given nothing, it is the hero as it always was.
 */

type Joint = { id: string; parent: string | null; at: number[] };
export type HeroBox = { joint: string; at: number[]; size: number[]; colour: string };
/** how the hero looks: the colours of its parts, its hairstyle (a key of `hair` in hero.json), its beard and moustache with their length (facial.ts) and the picture on its top in rows of cells; what is left out is as it always was */
export type HeroLook = { colours?: Partial<Record<"hair" | "skin" | "shirt" | "trousers" | "ink" | "beard", string>>; style?: string; beard?: string; moustache?: string; beardLength?: string; print?: readonly string[] };
type Gaits = { rate: number; leg: number; knee: number; arm: number; lean: number; bob: number };
const HERO = data as unknown as {
  height: number;
  colours: Record<string, string>;
  joints: Joint[];
  boxes: HeroBox[];
  hair: Record<string, HeroBox[]>;
  print: { joint: string; middle: number; top: number; front: number; cell: number; depth: number; inks: Record<string, string> };
  start: { style: string; print: string[] };
  motion: { walk: Gaits; run: Gaits; jump: { leg: number; knee: number; arm: number }; sit: { hips: number; thigh: number; knee: number; arm: number }; act: { arm: number; seconds: number }; blend: number; shadow: { radius: number; opacity: number; above: number; colour: string } };
};

const HALF = 0.5;
const EMPTY = ".";

/** the colour of the hero each mark of the picture on the top is drawn in (P the dark lines, N the pink, S the gold, O the ginger, C the colour the player chose for the picture) */
export const PRINT_INKS: Readonly<Record<string, string>> = HERO.print.inks;

/** every colour of the hero by its name: those of hero.json, with the four of the look over them */
export function heroColours(look: HeroLook = {}): Record<string, string> {
  return { ...HERO.colours, ...look.colours };
}

/** the picture on the top as boxes: each run of one mark in a row is one box, the rows from the top down, the cells from the left as the hero is looked at; the picture, of any width, stands in the middle */
function printBoxes(rows: readonly string[]): HeroBox[] {
  const p = HERO.print;
  const left = p.middle - Math.max(0, ...rows.map((row) => row.length)) * p.cell * HALF;
  return rows.flatMap((row, y) => {
    const out: HeroBox[] = [];
    for (let x = 0; x < row.length; ) {
      const mark = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === mark) end++;
      if (mark !== EMPTY && PRINT_INKS[mark]) out.push({ joint: p.joint, at: [left + (x + (end - x) * HALF) * p.cell, p.top - y * p.cell, p.front], size: [(end - x) * p.cell, p.cell, p.depth], colour: PRINT_INKS[mark] });
      x = end;
    }
    return out;
  });
}

/** the boxes of the hero with a look: the body, the hairstyle, the beard and the moustache (none to begin with) and the picture on the top; their colours are names of `heroColours` */
export function heroBoxes(look: HeroLook = {}): HeroBox[] {
  const facial = facialBoxes(look.beard, look.moustache, look.beardLength);
  return [...HERO.boxes, ...(HERO.hair[look.style ?? HERO.start.style] ?? HERO.hair[HERO.start.style]), ...facial, ...printBoxes(look.print ?? HERO.start.print)];
}

export type HeroPose = {
  /** the point under the feet (the top of the seat when it sits), in the heights of the scene */
  at: Vec3;
  /** the floor under the hero, for its shadow */
  ground: number;
  facing: number;
  gait: Gait;
  /** it is in the air */
  air: boolean;
  /** it sits */
  sits: boolean;
  /** it is drawn (not in the first person) */
  shown: boolean;
};

export type HeroBody = {
  object: THREE.Group;
  update(pose: HeroPose, dt: number, still: boolean): void;
  /** the hand is lifted to a thing, once */
  act(): void;
  /** it bends down and strokes a small animal before it, back and forth, once; `high`, it does not bend and strokes a tall one (the dragon) with its hand lifted */
  stroke(high?: boolean): void;
  /** it carries a thing in its right hand (a carrot): the hand is held a little before it and swings less */
  carry(on: boolean): void;
  /** it holds out what is in its right hand, once: down to a small animal, or up (`high`) to the dragon */
  offer(high?: boolean): void;
  /** a joint of the body by its name (hero.json), in the measures of the body: a thing held is put into it (carrotView.ts) */
  joint(id: string): THREE.Object3D;
  /** a material for a thing the hero holds: lit as the hero is, in the world and in a room; `glow` makes it shine of its own (a flame, a heart). let go of with the hero */
  material(colour: number, glow?: number): THREE.MeshLambertMaterial;
  /** the hero is in a scene made in the old way of three.js (a room): its material turns its colours to the screen's itself and lights them by HERO_ROOM_GAIN more; or in the world's */
  setRaw(on: boolean): void;
  /** the hero is drawn as it looks now: its colours, its hairstyle and the picture on its top */
  setLook(look: HeroLook): void;
  /** called once when the round parts of the new look have come and the hero is drawn anew (never, if they are here already): a picture that is drawn only when something changes asks for it */
  onReady(call: () => void): void;
  dispose(): void;
};

const SHADOW_SEGMENTS = 20;

/**
 * the hero in a room (q1-lights, docs/KIDS-WORLD.md): a room is drawn in the old way of three.js (`stage.raw`, kit/library.ts `raw`): the numbers of its colours are written to the screen as
 * they are, times the light. the boxes of a room were chosen so, but the colours of the hero were chosen in the editor and are seen in the village, both drawn in the way of the world (the colour
 * made linear, lit, and turned back to the screen's at the end). a colour of the hero times the light of a room as numbers came out dark and grey (a pink top as a dull mauve, a mint one as
 * grey green: hsl saturation 81 to 23, lightness 81 to 54, measured by scripts/browser/hero-colours.mjs). so in a room the hero alone is drawn in the way of the world: its colour is made
 * linear as in the village, lit by the room's own lights, and turned to the screen's colour by its own material at the end. the room itself is drawn as before.
 * the day light of a room is weaker than the village's (ambient 0.46 to 0.72, sun 0.42 to 0.62; kit/roomStage.ts, world/daylight.ts): the hero is lit by this much more in a room, so that a
 * colour reads as it does in the village (heroLight.test.ts holds both to each other); the evening of the room dims it as it dims the room.
 */
export const HERO_ROOM_GAIN = 1.5;
/** the code put into the material of the hero: after the colour is made the screen's (in a room: nothing, the room writes numbers as they are), the gain of the room and the screen's curve */
const ROOM_UNIFORMS = "uniform float heroGain;\nuniform float heroEncode;\n";
const ROOM_FRAGMENT = "#include <colorspace_fragment>\n\tgl_FragColor.rgb *= heroGain;\n\tif ( heroEncode > 0.5 ) gl_FragColor = sRGBTransferOETF( gl_FragColor );";
const ROOM_KEY = "hero-room";
const toward = (from: number, to: number, share: number): number => from + (to - from) * share;
/** the stroke of a small animal: how long it lasts, how far the body bends and the arm goes forward (radians), and the back and forth of the hand (how far, how fast) */
const STROKE = { seconds: 1.4, bend: 0.5, arm: -0.75, sway: 0.28, rate: 11, high: -1.75 } as const;
/** a thing carried in the right hand: where the arm is held (radians) and how much of its swing is left */
const CARRY = { arm: -0.55, swing: 0.35 } as const;
/** a thing held out: how long, how far the arm goes to a small animal and up to the dragon, how far the body bends to the small one, and how soon the arm is there and back (a share of the time) */
const OFFER = { seconds: 1.5, low: -1.05, high: -1.7, bend: 0.32, ease: 5 } as const;

export function createHeroBody(first: HeroLook = {}): HeroBody {
  const scale = BODY_HEIGHT / HERO.height;
  const object = new THREE.Group();
  object.name = "hero";
  const figure = new THREE.Group();
  figure.scale.setScalar(scale);
  object.add(figure);
  const joints = new Map<string, THREE.Group>();
  for (const j of HERO.joints) {
    const g = new THREE.Group();
    g.position.set(j.at[0], j.at[1], j.at[2]);
    joints.set(j.id, g);
    (j.parent ? joints.get(j.parent) ?? figure : figure).add(g);
  }
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const soft = lookMode() === "new";
  const softMade = new Map<string, THREE.BufferGeometry>();
  const softBox = (size: readonly number[]): THREE.BufferGeometry => {
    const key = size.join();
    if (!softMade.has(key)) softMade.set(key, new RoundedBoxGeometry(size[0], size[1], size[2], SOFT_STEPS, Math.min(size[0], size[1], size[2]) * SOFT_EDGE));
    return softMade.get(key) as THREE.BufferGeometry;
  };
  let colours = heroColours(first);
  /** the materials of the round parts: their points hold how much lighter or darker than the colour they are */
  const tinted = new Map<string, THREE.MeshLambertMaterial>();
  // the colours are always the world's (made linear from the screen's); in a room the material turns them back to the screen's itself (HERO_ROOM_GAIN)
  const room = { heroGain: { value: 1 }, heroEncode: { value: 0 } };
  const materials = new Map<string, THREE.MeshLambertMaterial>();
  /** the materials of the things the hero holds (`material`) */
  const held: THREE.MeshLambertMaterial[] = [];
  const lit = (color: THREE.Color): THREE.MeshLambertMaterial => {
    const material = new THREE.MeshLambertMaterial({ color });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, room);
      shader.fragmentShader = ROOM_UNIFORMS + shader.fragmentShader.replace("#include <colorspace_fragment>", ROOM_FRAGMENT);
    };
    material.customProgramCacheKey = () => ROOM_KEY;
    // in the hall of the burrow the hero is lit by what glows there (the river from below, the lantern): outside the hall it has nothing of that light (burrow/hall/glow.ts)
    glowInto(material, { hero: true });
    return material;
  };
  for (const [name, hex] of Object.entries(colours)) materials.set(name, lit(new THREE.Color(hex)));
  const paint = () => {
    for (const [name, hex] of Object.entries(colours)) for (const list of [materials, tinted]) list.get(name)?.color.setStyle(hex, THREE.SRGBColorSpace);
  };
  /** the boxes of the body as it looks now: made again when the look changes */
  let meshes: THREE.Mesh[] = [];
  let built = "";
  /** the round parts of the new look, when their file is here (softHero.ts); till then, and in the old look, the hero is of boxes */
  let round: Model | null = null;
  let beard: THREE.BufferGeometry | null = null;
  const tintOf = (name: string): THREE.MeshLambertMaterial => {
    const here = tinted.get(name);
    if (here) return here;
    const material = lit(new THREE.Color(name === FIXED ? WHITE : colours[name]));
    material.vertexColors = true;
    tinted.set(name, material);
    return material;
  };
  const buildRound = (file: Model, look: HeroLook) => {
    const boxes = onChest(printBoxes(look.print ?? HERO.start.print));
    const style = look.style ?? HERO.start.style;
    const key = [style, look.beard, look.moustache, look.beardLength, JSON.stringify(boxes)].join(" ");
    if (key === built) return;
    built = key;
    beard?.dispose();
    beard = softBeard(look.beard, look.moustache, look.beardLength);
    for (const mesh of meshes) mesh.removeFromParent();
    const put = (joint: string, mesh: THREE.Mesh): THREE.Mesh => {
      mesh.castShadow = true;
      joints.get(joint)?.add(mesh);
      return mesh;
    };
    meshes = [
      ...(beard ? [put("head", new THREE.Mesh(beard, materials.get("beard")))] : []),
      ...partsOf(file, style).map(({ joint, colour, part: p }) => put(joint, new THREE.Mesh(p.geometry, tintOf(colour)))),
      ...boxes.map((b) => {
        const mesh = new THREE.Mesh(softBox(b.size), materials.get(b.colour));
        mesh.position.set(b.at[0], b.at[1], b.at[2]);
        return put(b.joint, mesh);
      }),
    ];
  };
  const build = (look: HeroLook) => {
    if (round) return buildRound(round, look);
    const boxes = heroBoxes(look);
    const key = JSON.stringify(boxes);
    if (key === built) return;
    built = key;
    for (const mesh of meshes) mesh.removeFromParent();
    meshes = boxes.map((b) => {
      // in the new look (src/look) a part of the body is a box with soft round edges, of its own size (so its edges are round the same all over); the joints, the colours and the gait are the same
      const mesh = new THREE.Mesh(soft ? softBox(b.size) : unit, materials.get(b.colour));
      mesh.position.set(b.at[0], b.at[1], b.at[2]);
      if (!soft) mesh.scale.set(b.size[0], b.size[1], b.size[2]);
      // (where a lamp throws shadows, the hero throws one: so far only the beam of the burrow's hall does. it has none on itself: its own shadow lay on its back in stripes)
      mesh.castShadow = true;
      joints.get(b.joint)?.add(mesh);
      return mesh;
    });
  };
  build(first);
  let worn = first;
  let gone = false;
  const ready: (() => void)[] = [];
  const hips = joints.get("hips") as THREE.Group;
  let hipsAt = hips.position.y;
  if (soft)
    model(HERO_PARTS, (file) => {
      if (gone) return;
      round = file;
      for (const [id, at] of Object.entries(SOFT_JOINTS)) joints.get(id)?.position.set(at[0], at[1], at[2]);
      hipsAt = hips.position.y;
      build(worn);
      for (const call of ready) call();
    });
  const shade =HERO.motion.shadow;
  const shadowMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(shade.colour), transparent: true, opacity: shade.opacity, depthWrite: false });
  const shadowShape = new THREE.CircleGeometry(shade.radius * scale, SHADOW_SEGMENTS);
  const shadow = new THREE.Mesh(shadowShape, shadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 1;
  shadow.userData.blob = true;
  object.add(shadow);

  const part = (id: string): THREE.Group => joints.get(id) as THREE.Group;
  const state = { phase: 0, move: 0, run: 0, air: 0, sat: 0, act: 0, stroke: 0, high: false, carries: false, carry: 0, offer: 0, offerHigh: false };

  return {
    object,
    update(pose, dt, still) {
      const m = HERO.motion;
      const share = still ? 1 : 1 - Math.exp(-dt * m.blend);
      const moving = pose.gait !== "stand" && !pose.sits;
      state.move = toward(state.move, moving ? 1 : 0, share);
      state.run = toward(state.run, pose.gait === "run" ? 1 : 0, share);
      state.air = toward(state.air, pose.air ? 1 : 0, share);
      state.sat = toward(state.sat, pose.sits ? 1 : 0, share);
      state.act = Math.max(0, state.act - dt / m.act.seconds);
      const g: Gaits = { rate: toward(m.walk.rate, m.run.rate, state.run), leg: toward(m.walk.leg, m.run.leg, state.run), knee: toward(m.walk.knee, m.run.knee, state.run), arm: toward(m.walk.arm, m.run.arm, state.run), lean: toward(m.walk.lean, m.run.lean, state.run), bob: toward(m.walk.bob, m.run.bob, state.run) };
      if (moving) state.phase += dt * g.rate;
      const swing = Math.sin(state.phase) * state.move * (1 - state.air) * (1 - state.sat);
      const stand = (1 - state.sat) * (1 - state.air);
      const legs: readonly (readonly [string, string, number])[] = [["thigh.left", "shin.left", 1], ["thigh.right", "shin.right", -1]];
      for (const [thigh, shin, side] of legs) {
        const s = swing * side;
        // a leg swings from the hip, and its knee bends as it comes forward; in the air the legs are drawn up, on a seat the thighs lie forward and the shins hang
        part(thigh).rotation.x = -s * g.leg + m.jump.leg * state.air + m.sit.thigh * state.sat;
        part(shin).rotation.x = Math.max(0, -s) * g.knee * stand + m.jump.knee * state.air + m.sit.knee * state.sat;
      }
      part("arm.left").rotation.x = swing * g.arm + m.jump.arm * state.air + m.sit.arm * state.sat;
      // the right hand is the one that is lifted to a thing
      // (with a thing in it, it is held a little before the body and swings less)
      state.carry = toward(state.carry, state.carries ? 1 : 0, share);
      const free = -swing * g.arm + m.jump.arm * state.air + m.sit.arm * state.sat;
      part("arm.right").rotation.x = toward(toward(free, CARRY.arm - swing * g.arm * CARRY.swing, state.carry), m.act.arm, Math.sin(Math.min(1, state.act) * Math.PI));
      // stroking a small animal: the body bends to it and the right hand goes down before it and back and forth over its back; with less motion the hand is only held out
      state.stroke = Math.max(0, state.stroke - dt / STROKE.seconds);
      const bend = Math.sin(Math.min(1, state.stroke) * Math.PI);
      const over = still ? 0 : Math.sin((1 - state.stroke) * STROKE.seconds * STROKE.rate) * STROKE.sway;
      if (bend > 0) part("arm.right").rotation.x = toward(part("arm.right").rotation.x, (state.high ? STROKE.high : STROKE.arm) + over, bend);
      // holding a thing out: the arm goes to the one it is for and stays there, then comes back
      state.offer = Math.max(0, state.offer - dt / OFFER.seconds);
      const give = Math.max(0, Math.min(1, state.offer * OFFER.ease, (1 - state.offer) * OFFER.ease));
      if (give > 0) part("arm.right").rotation.x = toward(part("arm.right").rotation.x, state.offerHigh ? OFFER.high : OFFER.low, give);
      part("torso").rotation.x = g.lean * state.move * stand + (still ? 0 : (state.high ? 0 : STROKE.bend * bend) + (state.offerHigh ? 0 : OFFER.bend * give));
      hips.position.y = toward(hipsAt, m.sit.hips, state.sat) + Math.abs(Math.sin(state.phase)) * g.bob * state.move * stand;
      object.visible = pose.shown;
      object.position.set(pose.at[0], pose.at[1], pose.at[2]);
      figure.rotation.y = pose.facing;
      shadow.position.y = pose.ground - pose.at[1] + shade.above;
      // (where the sun of the new look throws the hero's true shadow, the picture of the world says so and the round spot is left out: world/view.ts `followSun`)
      shadow.visible = !pose.sits && shadow.userData.shaded !== true;
    },
    act() {
      state.act = 1;
    },
    stroke(high = false) {
      state.stroke = 1;
      state.high = high;
    },
    carry(on) {
      state.carries = on;
    },
    offer(high = false) {
      state.offer = 1;
      state.offerHigh = high;
    },
    joint: (id) => part(id),
    material(colour, glow = 0) {
      const material = lit(new THREE.Color(colour));
      if (glow > 0) {
        material.emissive.set(colour);
        material.emissiveIntensity = glow;
      }
      held.push(material);
      return material;
    },
    setRaw(on) {
      room.heroGain.value = on ? HERO_ROOM_GAIN : 1;
      room.heroEncode.value = on ? 1 : 0;
    },
    onReady(call) {
      if (soft && !round) ready.push(call);
    },
    setLook(look) {
      worn = look;
      colours = heroColours(look);
      paint();
      build(look);
    },
    dispose() {
      gone = true;
      beard?.dispose();
      object.removeFromParent();
      for (const material of tinted.values()) material.dispose();
      for (const shape of softMade.values()) shape.dispose();
      unit.dispose();
      shadowShape.dispose();
      shadowMaterial.dispose();
      for (const material of materials.values()) material.dispose();
      for (const material of held) material.dispose();
    },
  };
}
