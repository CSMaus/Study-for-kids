import * as THREE from "three";
import { CUE_SECONDS, cueAt, cueOver } from "./cue";
import * as P from "./palette";
import type { Vec3 } from "./vocabulary";

/**
 * the drawing of the call before the building (cue.ts): over the place where a part is about to stand its shape is drawn in light, block by block from the ground up, sparks fly to it
 * from all round, and two rings run out over the ground. it is drawn by whoever has a frame loop (the world's view, the view of the castle, the stage of a room) and starts none.
 */

export type CueBox = { at: Vec3; size: Vec3 };

export type BuildCue = {
  object: THREE.Group;
  /** the call begins over these boxes; `shape` false draws no shape, only the sparks and the rings (a thing whose blocks are not known); none ends it at once */
  show(boxes: readonly CueBox[], shape?: boolean): void;
  /** moves it by the frame; true while there is something of it to draw. with less motion the shape stands lit, with no sparks, until it is ended */
  advance(dt: number, still: boolean): boolean;
  active(): boolean;
  dispose(): void;
};

const SPARKS = 90;
const RINGS = 2;
/** over the building, its glass and the glow of a chosen part */
const ORDER = 4;
/** the turns a spark makes on its way in, and the share of the climb a spark flies */
const TURNS = 0.55;
const FLIGHT = 0.5;

/** a number from 0 to 1 by its place, the same each time */
const chance = (a: number, b: number): number => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** `raw`: for a scene whose colours are drawn as they are written (a room of the castle) */
export function createBuildCue(raw = false): BuildCue {
  const colour = (hex: number) => new THREE.Color().setHex(hex, raw ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace);
  const object = new THREE.Group();
  object.name = "build-cue";
  object.visible = false;
  const box = new THREE.BoxGeometry(1, 1, 1);

  const uniforms = { uGold: { value: colour(P.GLASS_GLOW) }, uLight: { value: colour(P.GLOW) }, uFront: { value: 0 }, uBand: { value: 1 }, uLevel: { value: 0 } };
  const vertexShader = `
    varying vec2 vUv;
    varying float vY;
    void main() {
      vec4 at = modelMatrix * instanceMatrix * vec4(position, 1.0);
      vUv = uv;
      vY = at.y;
      gl_Position = projectionMatrix * viewMatrix * at;
    }`;
  // the shape is laid into the depth first and then lit once: the boxes inside it are not seen through one another
  const mask = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader: `
      uniform float uFront;
      varying float vY;
      void main() {
        if (vY > uFront) discard;
        gl_FragColor = vec4(0.0);
      }`,
    colorWrite: false,
    transparent: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  const skin = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader: `
      uniform vec3 uGold;
      uniform vec3 uLight;
      uniform float uFront;
      uniform float uBand;
      uniform float uLevel;
      varying vec2 vUv;
      varying float vY;
      void main() {
        if (vY > uFront) discard;
        // the edges of each block are drawn as lines, and the front of the light is the brightest
        vec2 near = min(vUv, 1.0 - vUv) / max(fwidth(vUv), vec2(0.0001));
        float edge = 1.0 - smoothstep(0.8, 2.2, min(near.x, near.y));
        float front = 1.0 - smoothstep(0.0, uBand, uFront - vY);
        gl_FragColor = vec4(mix(uGold, uLight, max(edge, front)), uLevel * min(1.0, 0.5 + 0.4 * edge + 0.45 * front));
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });

  const sparkStuff = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false });
  const sparks = new THREE.InstancedMesh(box, sparkStuff, SPARKS);
  const tints = [colour(P.GLOW), colour(P.GLASS_GLOW), colour(P.HIGHLIGHT_WARN), colour(P.HIGHLIGHT_SOFT)];
  for (let i = 0; i < SPARKS; i++) sparks.setColorAt(i, tints[i % tints.length]);
  sparks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sparks.frustumCulled = false;
  sparks.renderOrder = ORDER + 1;
  object.add(sparks);

  const round = new THREE.RingGeometry(0.93, 1, 48);
  round.rotateX(-Math.PI / 2);
  const rings = Array.from({ length: RINGS }, () => {
    const ring = new THREE.Mesh(round, new THREE.MeshBasicMaterial({ color: colour(P.GLOW), transparent: true, opacity: 0, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    ring.renderOrder = ORDER;
    object.add(ring);
    return ring;
  });

  let shape: THREE.InstancedMesh[] = [];
  let boxes: readonly CueBox[] = [];
  let low: Vec3 = [0, 0, 0];
  let high: Vec3 = [0, 0, 0];
  let age = 0;
  let on = false;
  const dummy = new THREE.Object3D();

  const drop = () => {
    shape.forEach((mesh) => {
      mesh.removeFromParent();
      mesh.dispose();
    });
    shape = [];
    boxes = [];
    on = false;
    object.visible = false;
  };

  return {
    object,
    show(next, shaped = true) {
      drop();
      if (next.length === 0) return;
      boxes = next;
      age = 0;
      on = true;
      object.visible = true;
      const edge = (k: number, side: 1 | -1) => (side < 0 ? Math.min : Math.max)(...next.map((b) => b.at[k] + (side * b.size[k]) / 2));
      low = [edge(0, -1), edge(1, -1), edge(2, -1)];
      high = [edge(0, 1), edge(1, 1), edge(2, 1)];
      uniforms.uLevel.value = 0;
      uniforms.uFront.value = low[1];
      uniforms.uBand.value = Math.max(0.35, (high[1] - low[1]) * 0.16);
      if (!shaped) return;
      shape = [mask, skin].map((stuff, k) => {
        const mesh = new THREE.InstancedMesh(box, stuff, next.length);
        next.forEach((b, i) => {
          dummy.position.set(...b.at);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(...b.size);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        });
        mesh.renderOrder = ORDER - 1 + k * 0.5;
        mesh.raycast = () => {};
        object.add(mesh);
        return mesh;
      });
    },
    active: () => on,
    advance(dt, still) {
      if (!on) return false;
      if (still) {
        uniforms.uLevel.value = 1;
        uniforms.uFront.value = high[1] + 1;
        sparks.count = 0;
        rings.forEach((ring) => (ring.visible = false));
        return false;
      }
      age += dt;
      if (cueOver(age)) {
        drop();
        return true;
      }
      const { climb, level } = cueAt(age);
      const tall = high[1] - low[1];
      uniforms.uLevel.value = level;
      // (past the top by the width of the bright front, so the front leaves the shape and the whole of it is seen)
      uniforms.uFront.value = low[1] + (tall + uniforms.uBand.value) * climb + 0.01;
      const middle = [(low[0] + high[0]) / 2, (low[2] + high[2]) / 2];
      const reach = Math.max(1, Math.hypot(high[0] - low[0], high[2] - low[2]) / 2);
      const grain = Math.min(0.55, Math.max(0.09, reach * 0.05));
      const flown = (age - CUE_SECONDS.wait) / CUE_SECONDS.rise;
      let count = 0;
      for (let i = 0; i < SPARKS; i++) {
        // each sets out in its turn and flies in a narrowing curl to its own block of the shape
        const t = (flown - chance(i, 1) * (1 - FLIGHT)) / FLIGHT;
        if (t <= 0 || t >= 1) continue;
        const goal = boxes[Math.floor(chance(i, 2) * boxes.length)];
        const to = [0, 1, 2].map((k) => goal.at[k] + (chance(i, 3 + k) - 0.5) * goal.size[k]);
        const from = Math.atan2(to[2] - middle[1], to[0] - middle[0]) + (chance(i, 6) - 0.5) * 2;
        const out = (1 - t) * (1 - t) * (reach * 0.9 + 1.6);
        const turn = from + (1 - t) * TURNS * Math.PI * 2;
        dummy.position.set(to[0] + Math.cos(turn) * out, to[1] + Math.sin(t * Math.PI) * (0.6 + tall * 0.2) * chance(i, 7), to[2] + Math.sin(turn) * out);
        dummy.rotation.set(t * 6 + i, t * 5, 0);
        dummy.scale.setScalar(grain * (0.6 + 0.8 * chance(i, 8)) * Math.min(1, t * 6, (1 - t) * 5));
        dummy.updateMatrix();
        sparks.setMatrixAt(count, dummy.matrix);
        sparks.setColorAt(count++, tints[i % tints.length]);
      }
      sparks.count = count;
      sparks.instanceMatrix.needsUpdate = true;
      if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
      rings.forEach((ring, k) => {
        const t = (flown - k * 0.35) / 0.6;
        ring.visible = t > 0 && t < 1;
        if (!ring.visible) return;
        const wide = reach * (0.5 + 1.1 * (1 - (1 - t) * (1 - t)));
        ring.position.set(middle[0], low[1] + 0.05, middle[1]);
        ring.scale.set(wide, 1, wide);
        (ring.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - t);
      });
      return true;
    },
    dispose() {
      drop();
      object.removeFromParent();
      sparks.dispose();
      box.dispose();
      round.dispose();
      mask.dispose();
      skin.dispose();
      sparkStuff.dispose();
      rings.forEach((ring) => (ring.material as THREE.Material).dispose());
    },
  };
}
