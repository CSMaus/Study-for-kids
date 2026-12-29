import * as THREE from "three";
import * as P from "@/world/palette";
import { CARROT_PIECES, type Food } from "@/world/pets";
import { HEART_GLOW, heartDrawing } from "@/world/petsView";
import { lookMode } from "@/look/mode";
import type { TreatLook } from "./carrot";
import { FISH, foodShape } from "./foodView";
import type { HeroBody } from "./heroBody";

/**
 * the food of the walk, drawn (carrot.ts says what is): the small fish, or the carrot, in the right hand of the hero, of three thirds and two leaves, lying along the outer side of the hand with its thin end
 * beyond the fist, so an arm held out points it at the one it is for; the small flame the dragon roasts it with (three boxes that flicker beside it, and the carrot browns); the
 * roasted carrot that flies from the hand into the mouth of the dragon; and the hearts that rise over the head of a dragon that is glad. all of it is the hero's: it is in the scene
 * the hero is in (the world, a room) and is lit as the hero is. the carrot at the mouth of a rabbit is the rabbit's (world/petsView.ts).
 */

/**
 * the carrot in the hand, in the measures of the arm (hero.json: the arm hangs down from its joint, the hand ends at -0.56 and its outer side is at -0.055): the thirds from the thick
 * end at the fist to the thin one (how thick), how long a third is, where the thick end begins, how far out of the middle of the arm it lies (along the outer side of the hand, clear
 * of it: so it is seen from behind the hero, where the camera of the walk is), and the leaves over the thick end (their size, and how far each is aside and forward)
 */
export const HAND_CARROT = { thick: [0.17, 0.14, 0.1], long: 0.17, top: -0.44, side: -0.16, leaf: [0.085, 0.15, 0.085], leaves: [[-0.0425, 0.01], [0.0425, -0.01]] } as const;
/** the small flame: its three boxes beside the thin end of the carrot (aside, forward of the carrot's middle), their size, how much they glow, how fast and how far they flicker */
const FLAME = { at: [[-0.14, 0], [0.01, -0.14], [0, 0.14]], size: [0.09, 0.24, 0.09], glow: 1.4, rate: 19, flick: 0.45, along: 1.5 } as const;
/** the flight into the mouth: how high its arc is over the straight way (blocks), how many turns the carrot makes, and from what share of the way it grows small (it is swallowed) */
const FLIGHT = { arc: 0.7, turns: 1.5, gulp: 0.8 } as const;
/** the hearts of the dragon: how many may be in the air at once */
const HEARTS = { most: 3 } as const;
const SEGMENT_COLOURS: readonly number[] = [P.PET_CARROT, P.PET_CARROT, P.PET_CARROT_TIP];
const LEAF_COLOURS: readonly number[] = [P.PET_CARROT_LEAF, P.PET_CARROT_LEAF_DARK];

/** the small fish in the hand, held by its tail in the place of the carrot (the same thirds, from the tail end to the head): how high and how thin each is, and its two fins of the tail */
export const HAND_FISH = { high: [0.1, 0.19, 0.15], flat: [0.06, 0.1, 0.09], colours: [P.PET_FISH, P.PET_FISH_SIDE, P.PET_FISH], fin: [0.05, 0.13, 0.08], fins: [-0.05, 0.05], eye: 0.03 } as const;

export type CarrotShow = {
  /** what the hand holds; null when it is empty (what flies to the dragon is what the hand held last) */
  food: Food | null;
  /** the thirds of the carrot in the hand (none: the hand is empty) */
  pieces: number;
  /** what the dragon does with the hero now, or null */
  look: TreatLook | null;
  /** where the mouth of that dragon is, in the scene the hero is in */
  mouth: readonly [number, number, number] | null;
  /** where the hearts of that dragon begin (before its face, toward the hero), in the same scene, and how large they are beside those of a cat */
  glad: { at: readonly [number, number, number]; size: number } | null;
};

export type CarrotView = { update(show: CarrotShow, dt: number): void; dispose(): void };

export function createCarrotView(hero: HeroBody): CarrotView {
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const fresh = SEGMENT_COLOURS.map((c) => new THREE.Color(c));
  const roasted = new THREE.Color(P.PET_CARROT_ROAST);
  const flesh = SEGMENT_COLOURS.map((c) => hero.material(c));
  const leaf = LEAF_COLOURS.map((c) => hero.material(c));
  const fire = [hero.material(P.PET_FLAME, FLAME.glow), hero.material(P.PET_FLAME_CORE, FLAME.glow), hero.material(P.PET_FLAME, FLAME.glow)];
  const heart = hero.material(P.PET_HEART, HEART_GLOW);

  /** a carrot of boxes along -y from its thick end at the height 0: its thirds, then (over the thick end) its leaves */
  const carrot = (): { group: THREE.Group; thirds: THREE.Mesh[] } => {
    const c = HAND_CARROT;
    const group = new THREE.Group();
    const thirds = c.thick.map((thick, i) => {
      const mesh = new THREE.Mesh(unit, flesh[i]);
      mesh.position.set(0, -(i + 1 / 2) * c.long, 0);
      mesh.scale.set(thick, c.long, thick);
      group.add(mesh);
      return mesh;
    });
    c.leaves.forEach(([x, z], k) => {
      const mesh = new THREE.Mesh(unit, leaf[k]);
      mesh.position.set(x, c.leaf[1] / 2, z);
      mesh.scale.set(c.leaf[0], c.leaf[1], c.leaf[2]);
      group.add(mesh);
    });
    return { group, thirds };
  };

  const scales = HAND_FISH.colours.map((c) => new THREE.Color(c));
  const skin = HAND_FISH.colours.map((c) => hero.material(c));
  const fin = hero.material(P.PET_FISH_FIN);
  const eye = hero.material(P.INK);
  const whole = lookMode() === "new" ? foodShape("fish", true) : null;
  const painted = hero.material(P.WHITE);
  painted.vertexColors = true;
  const plain = new THREE.Color(P.WHITE);
  /** a fish of boxes in the same place as the carrot: along -y from its tail end, its two fins over it, an eye on each side of its head */
  const fish = (): THREE.Group => {
    const f = HAND_FISH;
    const { long } = HAND_CARROT;
    const group = new THREE.Group();
    if (whole) {
      // in the new look it is the round fish of the baskets, as long as the carrot
      const size = (long * CARROT_PIECES) / FISH.long;
      const mesh = new THREE.Mesh(whole, painted);
      mesh.scale.setScalar(size);
      mesh.position.y = -(long * CARROT_PIECES) / 2;
      group.add(mesh);
      return group;
    }
    const add = (material: THREE.Material, at: readonly [number, number, number], size: readonly [number, number, number], turn = 0): void => {
      const mesh = new THREE.Mesh(unit, material);
      mesh.position.set(...at);
      mesh.scale.set(...size);
      mesh.rotation.x = turn;
      group.add(mesh);
    };
    f.high.forEach((high, i) => add(skin[i], [0, -(i + 1 / 2) * long, 0], [f.flat[i], long, high]));
    for (const z of f.fins) add(fin, [0, f.fin[1] / 2 - 0.01, z], f.fin, Math.sign(z) * 0.5);
    for (const side of [-1, 1]) add(eye, [side * (f.flat[2] / 2), -2.6 * long, 0.02], [0.02, f.eye, f.eye]);
    return group;
  };
  /** a carrot and a fish in one place, of which one is seen */
  const both = () => {
    const made = carrot();
    const other = fish();
    const group = new THREE.Group();
    group.add(made.group, other);
    const show = (food: Food): void => {
      made.group.visible = food === "carrot";
      other.visible = food === "fish";
    };
    show("carrot");
    return { group, thirds: made.thirds, show };
  };

  // in the hand
  const arm = hero.joint("arm.right");
  const inHand = both();
  inHand.group.position.set(HAND_CARROT.side, HAND_CARROT.top, 0);
  inHand.group.visible = false;
  arm.add(inHand.group);
  const flames = FLAME.at.map(([x, z], k) => {
    const mesh = new THREE.Mesh(unit, fire[k]);
    mesh.position.set(x, -HAND_CARROT.long * CARROT_PIECES + FLAME.size[1] / 2, z);
    mesh.visible = false;
    inHand.group.add(mesh);
    return mesh;
  });
  // in the air, and the hearts: beside the hero, in the scene it is in
  const flying = both();
  flying.group.visible = false;
  const drawing = heartDrawing();
  const hearts = new THREE.InstancedMesh(drawing.shape, heart, HEARTS.most * drawing.cells.length);
  hearts.name = "dragon-hearts";
  hearts.count = 0;
  hero.object.add(flying.group, hearts);

  const from = new THREE.Vector3();
  const base = new THREE.Vector3();
  const to = new THREE.Vector3();
  const root = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const state = { clock: 0, flew: false };

  return {
    update(show, dt) {
      state.clock += dt;
      const look = show.look;
      const roast = look?.roast ?? 0;
      flesh.forEach((material, i) => material.color.lerpColors(fresh[i], roasted, roast));
      skin.forEach((material, i) => material.color.lerpColors(scales[i], roasted, roast));
      painted.color.lerpColors(plain, roasted, roast);
      if (show.food) for (const held of [inHand, flying]) held.show(show.food);
      hero.carry(show.pieces > 0);
      inHand.group.visible = show.pieces > 0;
      inHand.thirds.forEach((mesh, i) => {
        mesh.visible = i < show.pieces;
      });
      flames.forEach((mesh, k) => {
        mesh.visible = show.pieces > 0 && look?.flame === true;
        const tall = 1 + Math.sin(state.clock * FLAME.rate + k * FLAME.along) * FLAME.flick;
        mesh.scale.set(FLAME.size[0], FLAME.size[1] * tall, FLAME.size[2]);
      });
      // the flight: from where the hand was when it began, over an arc, into the mouth; small at the end
      const fly = look?.fly ?? null;
      const mouth = show.mouth;
      if (fly === null || !mouth) {
        flying.group.visible = false;
        state.flew = false;
      } else {
        hero.object.getWorldPosition(base);
        if (!state.flew) {
          state.flew = true;
          inHand.group.getWorldPosition(from).sub(base);
        }
        to.set(mouth[0], mouth[1], mouth[2]).sub(base);
        flying.group.visible = true;
        flying.group.position.lerpVectors(from, to, fly);
        flying.group.position.y += Math.sin(fly * Math.PI) * FLIGHT.arc;
        flying.group.rotation.x = fly * FLIGHT.turns * Math.PI * 2;
        flying.group.scale.setScalar(fly < FLIGHT.gulp ? 1 : (1 - fly) / (1 - FLIGHT.gulp));
      }
      // the hearts over the head of the dragon
      const glad = show.glad;
      const list = look && glad ? look.hearts.slice(0, HEARTS.most) : [];
      if (glad && list.length > 0) hero.object.getWorldPosition(base);
      list.forEach((h, n) => {
        if (!glad) return;
        root.compose(at.set(glad.at[0] - base.x + h.aside * glad.size, glad.at[1] - base.y + h.rise * glad.size, glad.at[2] - base.z), turn.setFromEuler(euler.set(0, drawing.turn(h.rise), h.lean)), size.setScalar(h.size * glad.size));
        drawing.cells.forEach(([cx, cy, cz], k) => {
          local.compose(at.set(cx, cy, cz).multiplyScalar(drawing.size), turn.identity(), size.setScalar(drawing.size));
          hearts.setMatrixAt(n * drawing.cells.length + k, local.premultiply(root));
        });
      });
      hearts.count = list.length * drawing.cells.length;
      hearts.instanceMatrix.needsUpdate = true;
      // the hearts rise: the ball round them, which says whether they are in the picture, is found again
      if (list.length > 0) hearts.computeBoundingSphere();
    },
    dispose() {
      inHand.group.removeFromParent();
      flying.group.removeFromParent();
      hearts.removeFromParent();
      hearts.dispose();
      drawing.shape.dispose();
      unit.dispose();
      whole?.dispose();
    },
  };
}
