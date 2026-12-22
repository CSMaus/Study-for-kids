import * as THREE from "three";
import type { Vec3 } from "../types";
import { facialBoxes } from "./facial";
import data from "./hero.json";
import { BODY_HEIGHT } from "./tuning";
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
  /** the hero is in a scene made in the old way of three.js (a room): its material turns its colours to the screen's itself and lights them by HERO_ROOM_GAIN more; or in the world's */
  setRaw(on: boolean): void;
  /** the hero is drawn as it looks now: its colours, its hairstyle and the picture on its top */
  setLook(look: HeroLook): void;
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
  let colours = heroColours(first);
  // the colours are always the world's (made linear from the screen's); in a room the material turns them back to the screen's itself (HERO_ROOM_GAIN)
  const room = { heroGain: { value: 1 }, heroEncode: { value: 0 } };
  const materials = new Map<string, THREE.MeshLambertMaterial>();
  for (const [name, hex] of Object.entries(colours)) {
    const material = new THREE.MeshLambertMaterial({ color: new THREE.Color(hex) });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, room);
      shader.fragmentShader = ROOM_UNIFORMS + shader.fragmentShader.replace("#include <colorspace_fragment>", ROOM_FRAGMENT);
    };
    material.customProgramCacheKey = () => ROOM_KEY;
    materials.set(name, material);
  }
  const paint = () => {
    for (const [name, hex] of Object.entries(colours)) materials.get(name)?.color.setStyle(hex, THREE.SRGBColorSpace);
  };
  /** the boxes of the body as it looks now: made again when the look changes */
  let meshes: THREE.Mesh[] = [];
  let built = "";
  const build = (look: HeroLook) => {
    const boxes = heroBoxes(look);
    const key = JSON.stringify(boxes);
    if (key === built) return;
    built = key;
    for (const mesh of meshes) mesh.removeFromParent();
    meshes = boxes.map((b) => {
      const mesh = new THREE.Mesh(unit, materials.get(b.colour));
      mesh.position.set(b.at[0], b.at[1], b.at[2]);
      mesh.scale.set(b.size[0], b.size[1], b.size[2]);
      joints.get(b.joint)?.add(mesh);
      return mesh;
    });
  };
  build(first);
  const shade = HERO.motion.shadow;
  const shadowMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(shade.colour), transparent: true, opacity: shade.opacity, depthWrite: false });
  const shadowShape = new THREE.CircleGeometry(shade.radius * scale, SHADOW_SEGMENTS);
  const shadow = new THREE.Mesh(shadowShape, shadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 1;
  object.add(shadow);

  const part = (id: string): THREE.Group => joints.get(id) as THREE.Group;
  const hips = part("hips");
  const hipsAt = hips.position.y;
  const state = { phase: 0, move: 0, run: 0, air: 0, sat: 0, act: 0 };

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
      part("arm.right").rotation.x = toward(-swing * g.arm + m.jump.arm * state.air + m.sit.arm * state.sat, m.act.arm, Math.sin(Math.min(1, state.act) * Math.PI));
      part("torso").rotation.x = g.lean * state.move * stand;
      hips.position.y = toward(hipsAt, m.sit.hips, state.sat) + Math.abs(Math.sin(state.phase)) * g.bob * state.move * stand;
      object.visible = pose.shown;
      object.position.set(pose.at[0], pose.at[1], pose.at[2]);
      figure.rotation.y = pose.facing;
      shadow.position.y = pose.ground - pose.at[1] + shade.above;
      shadow.visible = !pose.sits;
    },
    act() {
      state.act = 1;
    },
    setRaw(on) {
      room.heroGain.value = on ? HERO_ROOM_GAIN : 1;
      room.heroEncode.value = on ? 1 : 0;
    },
    setLook(look) {
      colours = heroColours(look);
      paint();
      build(look);
    },
    dispose() {
      object.removeFromParent();
      unit.dispose();
      shadowShape.dispose();
      shadowMaterial.dispose();
      for (const material of materials.values()) material.dispose();
    },
  };
}
