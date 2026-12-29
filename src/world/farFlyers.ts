import * as THREE from "three";
import { byHeight } from "@/look/forms";
import { clearOfHaze } from "@/look/haze";
import { model } from "@/look/models";
import { DRAGONS, flyerNow } from "./far";
import * as P from "./palette";

/**
 * the pair of dragons that circle over the mountains in the new look, and now and then come down to a crag and sit there (far.ts, DRAGONS.home): one model by its joints
 * (`dragon-flyer`, made by .local/look/flyerParts.ts). they fly far apart, so each
 * has meshes of its own: it takes the form that suits its own distance (look/forms.ts), and is not drawn when it is behind the camera. where each flies, how its wings beat and when it
 * breathes a flame is told by far.ts, as for the boxes of the old look.
 */

type V3 = readonly [number, number, number];
/** a joint: the joint it hangs on and its place there, in the measures of the model */
const JOINTS: Readonly<Record<string, { on: string | null; at: V3 }>> = {
  body: { on: null, at: [0, 0, 0] },
  tail0: { on: "body", at: [0, 0, -2.3] },
  tail1: { on: "tail0", at: [0, 0, -2.4] },
  tail2: { on: "tail1", at: [0, 0, -2.3] },
  "wing.left": { on: "body", at: [0.75, 0.6, 0.9] },
  "wing.right": { on: "body", at: [-0.75, 0.6, 0.9] },
  "tip.left": { on: "wing.left", at: [3.7, 0, 1.4] },
  "tip.right": { on: "wing.right", at: [-3.7, 0, 1.4] },
};
const SWAY = { wide: 0.16, rate: 1.9, lag: 0.9 } as const;
/** the flame: how far before the middle it begins, how far its puffs go and how wide they open */
const FLAME = { puffs: 14, at: [0, 1.5, 7.2], far: 5.5, size: [0.25, 1.15], rate: 1.7, wide: 0.6 } as const;
const GOLDEN = 2.39996;
/** the ball that holds the rounds of all of them */
const AROUND = { at: [-300, 75, 0], radius: 115 } as const;

export type Flyers = { object: THREE.Group; update(time: number, still: boolean): void; dispose(): void };

export function createFlyers(): Flyers {
  const object = new THREE.Group();
  object.name = "far.flyers";
  const many = DRAGONS.home.length;
  const sphere = new THREE.Sphere(new THREE.Vector3(...AROUND.at), AROUND.radius);
  /** the meshes of each joint, one for each dragon */
  const meshes = new Map<string, THREE.Mesh[]>();
  let gone = false;
  let fresh = true;
  model("dragon-flyer", (m) => {
    if (gone) return;
    for (const part of m.parts) {
      const stuff = clearOfHaze(part.material);
      const own = DRAGONS.home.map(({ size: large }) => {
        const mesh = new THREE.Mesh(part.geometry, stuff);
        mesh.name = `far.flyer.${part.material.name}`;
        mesh.matrixAutoUpdate = false;
        byHeight(mesh, m, large, { body: true });
        return mesh;
      });
      meshes.set(part.material.name, own);
      object.add(...own);
    }
    fresh = true;
  });
  const puff = new THREE.IcosahedronGeometry(1, 1);
  const glow = new THREE.MeshBasicMaterial();
  const flame = new THREE.InstancedMesh(puff, glow, FLAME.puffs);
  flame.name = "far.flame";
  flame.boundingSphere = sphere;
  flame.visible = false;
  const hue = new THREE.Color();
  for (let i = 0; i < FLAME.puffs; i++) flame.setColorAt(i, hue.set(P.FAR_FIRE[Math.min(P.FAR_FIRE.length - 1, Math.floor((i * P.FAR_FIRE.length) / FLAME.puffs))]));
  object.add(flame);

  const placed = new Map<string, THREE.Matrix4>(Object.keys(JOINTS).map((id) => [id, new THREE.Matrix4()]));
  const [local, root, at, turn, way, size] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Vector3(), new THREE.Euler(0, 0, 0, "YXZ"), new THREE.Quaternion(), new THREE.Vector3()];
  const compose = (to: THREE.Matrix4, p: V3, rx: number, ry: number, rz: number, k: number): THREE.Matrix4 => to.compose(at.set(...p), way.setFromEuler(turn.set(rx, ry, rz)), size.setScalar(k));

  return {
    object,
    update(time, still) {
      // (with less motion they stand in the air: placed once)
      if (still && !fresh) return;
      fresh = !still;
      let burns = false;
      for (let n = 0; n < many; n++) {
        const f = flyerNow(n, time, still);
        compose(root, [f.x, f.y, f.z], -f.nose, f.yaw, f.lean, f.size);
        for (const [id, j] of Object.entries(JOINTS)) {
          const own = placed.get(id) as THREE.Matrix4;
          const tail = id.startsWith("tail") ? SWAY.wide * Math.sin((still ? 0 : time) * SWAY.rate - Number(id.slice(4)) * SWAY.lag + n) : 0;
          // (the tip hangs on the wing, so it is lifted by what it is lifted more)
          const lift = id.startsWith("wing") ? f.wing : id.startsWith("tip") ? f.tip - f.wing : 0;
          compose(local, j.at, 0, tail, id.endsWith("right") ? -lift : lift, 1);
          own.multiplyMatrices(j.on ? (placed.get(j.on) as THREE.Matrix4) : root, local);
          const mesh = meshes.get(id)?.[n];
          if (!mesh) continue;
          mesh.matrix.copy(own);
          mesh.matrixWorldNeedsUpdate = true;
        }
        if (f.flame === null) continue;
        burns = true;
        const strong = Math.sin(Math.PI * f.flame);
        for (let i = 0; i < FLAME.puffs; i++) {
          const life = (i / FLAME.puffs + time * FLAME.rate) % 1;
          const out = FLAME.wide * life;
          compose(local, [Math.cos(i * GOLDEN) * out, FLAME.at[1] + Math.sin(i * GOLDEN) * out, FLAME.at[2] + FLAME.far * life * strong], 0, 0, 0, Math.max(0.001, strong * (FLAME.size[0] + (FLAME.size[1] - FLAME.size[0]) * life) * Math.min(1, (1 - life) * 3)));
          flame.setMatrixAt(i, local.premultiply(placed.get("body") as THREE.Matrix4));
        }
        flame.instanceMatrix.needsUpdate = true;
      }
      flame.visible = burns;
    },
    dispose() {
      gone = true;
      puff.dispose();
      glow.dispose();
      flame.dispose();
    },
  };
}
