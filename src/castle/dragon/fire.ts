import * as THREE from "three";
import * as P from "./palette";

/**
 * the flame: blocks fly out of the mouth along the way the head points, grow, go from light yellow through orange and red to dark ash and are gone in a second.
 * a block stays where it was breathed out, so when the head turns the stream drags a trail. all the blocks are one batch (at most 240) and one orange light burns
 * at the mouth while the breath lasts. the number of blocks a second is set by time, not by frames. the flame sets nothing alight and meets nothing.
 */

export const FLAME_MAX = 240;
export const FLAME_RATE = 130;
const MOST_A_FRAME = 14;
const SPEED_LOW = 17;
const SPEED_SPAN = 5;
const SCATTER = 2.4;
const LIFE_LOW = 0.8;
const LIFE_SPAN = 0.3;
const DRAG = 1.5;
const DRAG_MOST = 0.9;
const RISE = 4;
const SIZE_LOW = 0.3;
const SIZE_GROW = 1.35;
const SIZE_VARY_LOW = 0.7;
const SIZE_VARY_SPAN = 0.6;
const FADE_FROM = 0.75;
const LIGHT_LEVEL = 1.5;
const LIGHT_FLICKER = 0.3;
const LIGHT_EASE = 8;
const LIGHT_REACH = 46;
const LIGHT_AHEAD = 5;
const LIGHT_DECAY = 0.5;
const LIGHT_GAIN = 0.5;
const LIGHT_MID = 2;
const RAMP_STEPS = 4;
/** the order of drawing of a flame drawn over the walls: after the solid things */
const FLAME_OVER_ORDER = 10;

type Spark = { l: number; p: THREE.Vector3; v: THREE.Vector3; r: number };

export class Flame {
  readonly mesh: THREE.InstancedMesh;
  readonly light: THREE.PointLight;
  /** how many blocks have been breathed out since the beginning (a test counts them against time) */
  launched = 0;
  private readonly sparks: Spark[] = [];
  private cursor = 0;
  private owed = 0;
  private readonly matrix = new THREE.Matrix4();
  private readonly colour = new THREE.Color();
  private readonly turn = new THREE.Quaternion();
  private readonly size = new THREE.Vector3();
  private readonly none = new THREE.Vector3();
  private readonly space: THREE.ColorSpace;
  private readonly geometry = new THREE.BoxGeometry(1, 1, 1);
  private readonly material: THREE.MeshBasicMaterial;

  constructor(
    private readonly rng: () => number,
    raw: boolean,
  ) {
    this.space = raw ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace;
    this.material = new THREE.MeshBasicMaterial({ color: new THREE.Color().setHex(P.FIRE_WHITE, this.space) });
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, FLAME_MAX);
    // the flames fly free of the dragon, every frame anew: they are drawn wherever the camera looks
    this.mesh.name = "dragon.fire";
    this.mesh.frustumCulled = false;
    this.light = new THREE.PointLight(new THREE.Color().setHex(P.FIRE_LIGHT, this.space), 0, LIGHT_REACH, LIGHT_DECAY);
    for (let n = 0; n < FLAME_MAX; n++) {
      this.sparks.push({ l: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), r: rng() });
      this.matrix.compose(this.none, this.turn, this.none);
      this.mesh.setMatrixAt(n, this.matrix);
      this.mesh.setColorAt(n, this.colour);
    }
  }

  /** the blocks that are alight now */
  alive(): number {
    let n = 0;
    for (const s of this.sparks) if (s.l < 1) n++;
    return n;
  }

  /**
   * the flame drawn over what stands between it and the camera (true), or hidden by it (false, as it always is on the tower): the short fire of the dragon by a house's field goes at
   * blocks behind the walls, and is seen on them. only a state of drawing changes, not the shader
   */
  over(on: boolean): void {
    if (this.material.depthTest === !on) return;
    this.material.depthTest = !on;
    this.mesh.renderOrder = on ? FLAME_OVER_ORDER : 0;
  }

  /** all out at once, with no light */
  clear(): void {
    for (let i = 0; i < FLAME_MAX; i++) {
      this.sparks[i].l = 1;
      this.size.set(0, 0, 0);
      this.matrix.compose(this.none, this.turn, this.size);
      this.mesh.setMatrixAt(i, this.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.light.intensity = 0;
    this.owed = 0;
  }

  /** the strength of a light of the prototype's kind in this version of three.js (its fall is of another law) */
  private strength(base: number, reach: number): number {
    return base * Math.PI * LIGHT_GAIN * Math.pow(reach / LIGHT_MID, LIGHT_DECAY);
  }

  /**
   * one frame. `mouth` and `ahead` are in the space of the mesh (the dragon's own units): where the breath leaves and the way it goes (a unit vector);
   * `scale` is the size of the dragon in the world, which the reach of the light follows. `speed` is how fast the new blocks fly, as a share of their own speed (the short fire of the
   * dragon by a house's field flies as far as the blocks it chips; 1 on the tower), and `big` how big its new blocks grow, as a share of their own size
   */
  step(dt: number, on: boolean, mouth: THREE.Vector3, ahead: THREE.Vector3, scale: number, speed = 1, big = 1): void {
    const rng = this.rng;
    if (on) {
      this.owed += dt * FLAME_RATE;
      const count = Math.min(MOST_A_FRAME, Math.floor(this.owed));
      this.owed -= count;
      for (let n = 0; n < count; n++) {
        const o = this.sparks[this.cursor];
        this.cursor = (this.cursor + 1) % FLAME_MAX;
        o.l = 0;
        this.launched++;
        o.p.copy(mouth).addScaledVector(ahead, (n / count) * SPEED_LOW * speed * dt);
        o.v.copy(ahead).multiplyScalar((SPEED_LOW + rng() * SPEED_SPAN) * speed);
        o.v.x += (rng() - 0.5) * SCATTER;
        o.v.y += (rng() - 0.5) * SCATTER;
        o.v.z += (rng() - 0.5) * SCATTER;
      }
      this.light.position.copy(mouth).addScaledVector(ahead, LIGHT_AHEAD);
    } else this.owed = 0;
    const reach = LIGHT_REACH * scale;
    this.light.distance = reach;
    const want = on ? LIGHT_LEVEL + LIGHT_FLICKER * rng() : 0;
    const level = this.light.intensity / this.strength(1, reach);
    this.light.intensity = this.strength(level + (want - level) * Math.min(1, dt * LIGHT_EASE), reach);
    for (let i = 0; i < FLAME_MAX; i++) {
      const o = this.sparks[i];
      if (o.l >= 1) continue;
      o.l += dt / (LIFE_LOW + o.r * LIFE_SPAN);
      o.p.addScaledVector(o.v, dt);
      o.v.multiplyScalar(1 - Math.min(DRAG_MOST, dt * DRAG));
      o.v.y += RISE * dt;
      const l = Math.min(1, o.l);
      const sz = l >= 1 ? 0 : big * (SIZE_LOW + SIZE_GROW * l) * (SIZE_VARY_LOW + SIZE_VARY_SPAN * o.r) * (l > FADE_FROM ? (1 - l) / (1 - FADE_FROM) : 1);
      const x = l * RAMP_STEPS;
      const k = Math.min(RAMP_STEPS - 1, Math.floor(x));
      const f = x - k;
      const a = P.FIRE_RAMP[k];
      const b = P.FIRE_RAMP[k + 1];
      this.size.set(sz, sz, sz);
      this.matrix.compose(o.p, this.turn, this.size);
      this.mesh.setMatrixAt(i, this.matrix);
      this.colour.setRGB(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, this.space);
      this.mesh.setColorAt(i, this.colour);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
    this.light.dispose();
  }
}
