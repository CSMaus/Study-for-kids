import * as THREE from "three";
import type { Vec3 } from "../types";
import data from "./hero.json";
import { BODY_HEIGHT } from "./tuning";
import type { Gait } from "./walker";

/**
 * the body of the hero that is drawn (docs/story-pack-k2-cas-fix/21-CONTROLS.md): a child of boxes, the project's own, made from the file of data hero.json (the joints, the boxes, the
 * colours, the numbers of its gait). it is one group that the walk puts in the scene of the world or of a room and moves each frame: it stands, walks, runs, jumps, sits down, sits,
 * stands up and lifts its hand to a thing. it has no rules of its own: where it is and how it goes is the walker's (walker.ts).
 */

type Joint = { id: string; parent: string | null; at: number[] };
type Box = { joint: string; at: number[]; size: number[]; colour: string };
type Gaits = { rate: number; leg: number; knee: number; arm: number; lean: number; bob: number };
const HERO = data as unknown as {
  height: number;
  colours: Record<string, string>;
  joints: Joint[];
  boxes: Box[];
  motion: { walk: Gaits; run: Gaits; jump: { leg: number; knee: number; arm: number }; sit: { hips: number; thigh: number; knee: number; arm: number }; act: { arm: number; seconds: number }; blend: number; shadow: { radius: number; opacity: number; above: number; colour: string } };
};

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
  /** the colours as a scene made in the old way of three.js takes them (a room), or as the world does */
  setRaw(on: boolean): void;
  dispose(): void;
};

const SHADOW_SEGMENTS = 20;
const toward = (from: number, to: number, share: number): number => from + (to - from) * share;

export function createHeroBody(): HeroBody {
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
  const materials = new Map<string, THREE.MeshLambertMaterial>();
  for (const [name, hex] of Object.entries(HERO.colours)) materials.set(name, new THREE.MeshLambertMaterial({ color: new THREE.Color(hex) }));
  for (const b of HERO.boxes) {
    const mesh = new THREE.Mesh(unit, materials.get(b.colour));
    mesh.position.set(b.at[0], b.at[1], b.at[2]);
    mesh.scale.set(b.size[0], b.size[1], b.size[2]);
    joints.get(b.joint)?.add(mesh);
  }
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
      for (const [name, hex] of Object.entries(HERO.colours)) materials.get(name)?.color.setStyle(hex, on ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace);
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
