import * as THREE from "three";
import { byHeight } from "@/look/forms";
import { model, type Model } from "@/look/models";
import * as P from "./palette";
import { SEA_LEVEL, serpentNow, whaleNow, type Eye } from "./far";
import { sight } from "./sighted";

/**
 * the great beasts of the sea in the new look: the humpback whale and the sea serpent as they stand on the page of prototypes, exported as models (`whale`, `serpent`). they swim where
 * the boxes of the old look swam (far.ts tells the place, the way and the time). a model has its middle over the water at (0, 0), the water at height 0, and its head toward -x.
 */

/** how large each is against its model, and how far under its place it goes when it is down (blocks) */
const SIZE = { whale: 2.3, serpent: 2.7 } as const;
const UNDER = { whale: 14, serpent: 13 } as const;
/** half the length of the ring of foam round each, how narrow it is, and how far behind the head its middle is */
const RING = { whale: [12, 0.36, 0], serpent: [10.5, 0.3, 8] } as const;
/** the whale rolls a little as it lies on the water; the wave that goes along the serpent's body (in the measures of its model) */
const ROLL = { deep: 0.035, rate: 0.7, bob: 0.25 } as const;
const WAVE = { high: 0.2, along: 1.7, rate: 1.5 } as const;
/** the blow: its place on the model, its puffs, how high it goes and how wide it opens */
const BLOW = { at: [-2.55, 1.62, 0.75], puffs: 34, high: 5.6, wide: 1.9, size: [0.28, 0.85], rate: 0.45, opacity: 0.5 } as const;
/** the whale is known (its name is shown) from this near, in blocks, when no more of it than this is under */
const KNOWN = { within: 62, sunk: 0.15 } as const;
const GOLDEN = 2.39996;
const QUARTER = Math.PI / 2;
const NIGHT_MIST = 0.45;

export type Beasts = {
  object: THREE.Group;
  update(time: number, still: boolean, night: number, eye: Eye | null, rings: THREE.Vector4[], lies: THREE.Vector3[]): void;
  dispose(): void;
};

const glsl = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));
/** the serpent's stuffs: a wave goes along the body behind the neck, and the neck turns the head (`beastTurn`) about itself */
function alive(material: THREE.MeshLambertMaterial, uniforms: Record<string, { value: number }>): THREE.MeshLambertMaterial {
  const own = material.clone();
  own.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `uniform float beastTime;\nuniform float beastTurn;\n${shader.vertexShader}`
      .replace(
        "#include <beginnormal_vertex>",
        `#include <beginnormal_vertex>
float beastOf = beastTurn * smoothstep(0.2, 2.1, position.y) * (1.0 - smoothstep(1.7, 2.1, position.x));
mat2 beastTo = mat2(cos(beastOf), -sin(beastOf), sin(beastOf), cos(beastOf));
objectNormal.xz = beastTo * objectNormal.xz;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
transformed.xz = beastTo * (transformed.xz - vec2(1.0, -0.52)) + vec2(1.0, -0.52);
transformed.y += ${glsl(WAVE.high)} * sin(position.x * ${glsl(WAVE.along)} - beastTime * ${glsl(WAVE.rate)}) * smoothstep(1.4, 2.6, position.x);`,
      );
  };
  own.customProgramCacheKey = () => "beast-serpent";
  return own;
}

export function createBeasts(seed: number): Beasts {
  const object = new THREE.Group();
  object.name = "far.beasts";
  const [whale, serpent] = [new THREE.Group(), new THREE.Group()];
  whale.rotation.order = serpent.rotation.order = "YZX";
  whale.scale.setScalar(SIZE.whale);
  serpent.scale.setScalar(SIZE.serpent);
  object.add(whale, serpent);
  const moves = { beastTime: { value: 0 }, beastTurn: { value: 0 } };
  const owned: { dispose(): void }[] = [];
  let gone = false;
  const fill = (into: THREE.Group, m: Model, dress: (s: THREE.MeshLambertMaterial) => THREE.MeshLambertMaterial): void => {
    if (gone) return;
    for (const part of m.parts) {
      const material = dress(part.material);
      if (material !== part.material) owned.push(material);
      into.add(new THREE.Mesh(part.geometry, material));
    }
  };
  // (from afar each is drawn in a lighter form, by how tall it is on the screen)
  const lighten = (of: THREE.Group, m: Model, scale: number): void => of.children.forEach((c) => c instanceof THREE.Mesh && byHeight(c, m, scale, { body: true }));
  // the whale that lies on the water in the picture of the walk, near enough, is told to the page (a part out of the picture is not drawn, so it says nothing; the map from above has a flat camera)
  let up = false;
  const told = (_r: THREE.WebGLRenderer, _s: THREE.Scene, camera: THREE.Camera): void => {
    if (up && camera instanceof THREE.PerspectiveCamera && Math.hypot(camera.position.x - whale.position.x, camera.position.z - whale.position.z) < KNOWN.within) sight("whale");
  };
  model("whale", (m) => {
    fill(whale, m, (s) => s);
    whale.children.forEach((c) => (c.onBeforeRender = told));
    lighten(whale, m, SIZE.whale);
  });
  model("serpent", (m) => {
    fill(serpent, m, (s) => alive(s, moves));
    lighten(serpent, m, SIZE.serpent);
  });

  // the blow: soft puffs that rise from the head one after another, open out and fade
  const puff = new THREE.IcosahedronGeometry(1, 1);
  const mist = new THREE.MeshBasicMaterial({ color: P.FAR_FOAM, transparent: true, opacity: BLOW.opacity, depthWrite: false });
  const blow = new THREE.InstancedMesh(puff, mist, BLOW.puffs);
  blow.name = "far.blow";
  owned.push(puff, mist);
  object.add(blow);
  const head = new THREE.Vector3();
  const dummy = new THREE.Object3D();
  const white = new THREE.Color(P.FAR_FOAM);

  return {
    object,
    update(time, still, night, eye, rings, lies) {
      const now = still ? 0 : time;
      const w = whaleNow(seed, time, still);
      whale.visible = w.sunk < 1;
      up = w.sunk < KNOWN.sunk;
      whale.position.set(w.x, SEA_LEVEL - w.sunk * UNDER.whale + ROLL.bob * Math.sin(now * ROLL.rate), w.z);
      whale.rotation.set(ROLL.deep * Math.sin(now * ROLL.rate * 1.3), w.yaw + QUARTER, w.nose);
      const s = serpentNow(time, still, eye);
      serpent.visible = s.up > 0;
      serpent.position.set(s.x, SEA_LEVEL - s.sunk * UNDER.serpent, s.z);
      serpent.rotation.set(0, s.yaw + QUARTER, 0);
      moves.beastTime.value = now;
      moves.beastTurn.value = s.turn;
      ([[w, RING.whale], [s, RING.serpent]] as const).forEach(([b, [half, narrow, behind]], i) => {
        const [fx, fz] = [Math.sin(b.yaw), Math.cos(b.yaw)];
        rings[i].set(b.x - fx * behind, b.z - fz * behind, half, b.up * (1 - Math.min(1, b.sunk)));
        lies[i].set(fx, fz, narrow);
      });

      blow.visible = whale.visible && w.spout > 0;
      if (!blow.visible) return;
      whale.updateMatrixWorld(true);
      head.set(BLOW.at[0], BLOW.at[1], BLOW.at[2]);
      whale.localToWorld(head);
      mist.color.copy(white).multiplyScalar(1 - night * NIGHT_MIST);
      for (let i = 0; i < BLOW.puffs; i++) {
        const life = (i / BLOW.puffs + now * BLOW.rate) % 1;
        const out = BLOW.wide * life * life * (0.35 + 0.65 * ((i * 7) % 5) / 4);
        dummy.position.set(head.x + Math.cos(i * GOLDEN) * out, head.y + BLOW.high * w.spout * (1.7 * life - 0.7 * life * life), head.z + Math.sin(i * GOLDEN) * out);
        dummy.scale.setScalar(Math.max(0.001, w.spout * (BLOW.size[0] + (BLOW.size[1] - BLOW.size[0]) * life) * Math.min(1, (1 - life) * 3)));
        dummy.updateMatrix();
        blow.setMatrixAt(i, dummy.matrix);
      }
      blow.instanceMatrix.needsUpdate = true;
      blow.boundingSphere = new THREE.Sphere(head.clone(), BLOW.high * 2);
    },
    dispose() {
      gone = true;
      owned.forEach((o) => o.dispose());
      blow.dispose();
    },
  };
}
