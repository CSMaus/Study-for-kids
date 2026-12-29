import * as THREE from "three";
import { askAgain, isEye } from "./again";
import { plainer } from "./forms";
import { NO_SHADE } from "./light";
import type { Model } from "./models";

/**
 * a great beast with a smooth skin and large scales (the dragons that sit in the settlement; made by .local/look/dragonSmooth.ts). its file has the skin with all that grows on it
 * (`skin`), the scales (`scales`: each point knows how far it stands off the skin, `_lift`) and the eyes (`eyes`).
 *
 * nothing in it changes at once as one walks away: the scales sink into the skin little by little, and are left out only when they lie under it.
 */

/** from how many blocks away the scales begin to sink, and where they are under the skin */
export const SINKS = { from: 45, to: 90 } as const;
/** from how many blocks away the skin is drawn in its lighter form, whose cell (a share of the beast) is about one point of the screen there; it is left when this much nearer */
export const PLAIN = { from: 130, hold: 6, cell: 1 / 80 } as const;
/** the eyes shine a little by day, more by night */
const EYES = { day: 0.35, night: 1.1 } as const;

/** how a beast lives where it sits. the neck begins at `from` (blocks of the model, up) and is the head's at `to`, it turns about `x`; the breast (`breast`: how high, how far up and down) swells by `breath` */
export type Living = { from: number; to: number; x: number; turn: number; rate: number; breath: number; breast: readonly [number, number] };
export type ScaleBeast = { object: THREE.Group; live(time: number, night: number): void };
export type ScaleBeasts = { stand(at: readonly [number, number, number], scale: number, turn: number, phase: number): ScaleBeast; dispose(): void };

const f = (x: number): string => x.toFixed(3);
/** how much of its scales a beast has lost at a distance: 0 none, 1 all */
export const sunkAt = (away: number): number => THREE.MathUtils.smoothstep(away, SINKS.from, SINKS.to);

/** `dress` may give the skin more than its colours (the light of fires, firelight.ts) */
export function scaleBeasts(m: Model, living: Living, dress: (stuff: THREE.MeshLambertMaterial) => THREE.MeshLambertMaterial = (s) => s): ScaleBeasts {
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(o: T): T => {
    owned.push(o);
    return o;
  };
  const size = Math.max(m.max.x - m.min.x, m.max.y - m.min.y, m.max.z - m.min.z);
  const parts = m.parts.map(({ geometry, material }) => {
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    // the head turns: nothing of it may be left out at the edge of the picture
    if (geometry.boundingSphere) geometry.boundingSphere.radius *= 1.1;
    // what is drawn when all of it is under the skin (it keeps the bounds, so it is asked again when one comes nearer)
    const none = own(new THREE.BufferGeometry());
    none.setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3));
    none.boundingSphere = geometry.boundingSphere?.clone() ?? null;
    const plain = material.name === "skin" ? plainer(geometry, PLAIN.cell * size) : null;
    if (plain) own(plain).boundingSphere = none.boundingSphere;
    return { name: material.name, geometry, none, plain };
  });

  return {
    stand(at, scale, turn, phase) {
      const object = new THREE.Group();
      object.position.set(...at);
      object.rotation.y = turn;
      object.scale.setScalar(scale);
      const told = { beastHead: { value: 0 }, beastBreath: { value: 0 }, beastSunk: { value: 0 } };
      const alive = (material: THREE.MeshLambertMaterial, scales: boolean): THREE.MeshLambertMaterial => {
        material.onBeforeCompile = (shader) => {
          Object.assign(shader.uniforms, told);
          shader.vertexShader = `uniform float beastHead;
uniform float beastBreath;
${scales ? "uniform float beastSunk;\nattribute vec3 _lift;" : ""}
mat2 beastTurn(vec3 p) {
  float a = beastHead * smoothstep(${f(living.from)}, ${f(living.to)}, p.y) * smoothstep(${f(living.x - 1)}, ${f(living.x)}, p.x);
  return mat2(cos(a), -sin(a), sin(a), cos(a));
}
${shader.vertexShader}`
            .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nobjectNormal.xz = beastTurn(position) * objectNormal.xz;")
            .replace(
              "#include <begin_vertex>",
              `#include <begin_vertex>
${scales ? "transformed -= _lift * beastSunk;" : ""}
transformed.xz *= 1.0 + beastBreath * exp(-pow((position.y - ${f(living.breast[0])}) / ${f(living.breast[1])}, 2.0));
transformed.xz = beastTurn(position) * (transformed.xz - vec2(${f(living.x)}, 0.0)) + vec2(${f(living.x)}, 0.0);`,
            );
        };
        material.customProgramCacheKey = () => `scale-beast${scales ? "-scales" : ""}`;
        return own(material);
      };
      const eye = alive(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color("darkorange") }), false);
      const middle = new THREE.Vector3();
      for (const part of parts) {
        const scales = part.name === "scales";
        const mesh = new THREE.Mesh(part.geometry, part.name === "eyes" ? eye : dress(alive(new THREE.MeshLambertMaterial({ vertexColors: true }), scales)));
        mesh.name = `beast.${part.name}`;
        if (part.name !== "skin") mesh.userData[NO_SHADE] = true;
        else mesh.castShadow = true;
        mesh.onBeforeRender = (_renderer, _scene, camera) => {
          if (!isEye(camera)) return;
          const away = middle.setFromMatrixPosition(mesh.matrixWorld).distanceTo(camera.position);
          let worn = part.geometry;
          if (scales) {
            told.beastSunk.value = sunkAt(away);
            if (told.beastSunk.value >= 1) worn = part.none;
          } else if (part.plain && away > PLAIN.from - (mesh.geometry === part.plain ? PLAIN.hold : 0)) worn = part.plain;
          if (worn === mesh.geometry) return;
          mesh.geometry = worn;
          askAgain();
        };
        object.add(mesh);
      }
      return {
        object,
        live(time, night) {
          // it looks one way for a while, then slowly the other
          told.beastHead.value = living.turn * Math.max(-1, Math.min(1, 1.8 * Math.sin(time * living.rate + phase)));
          told.beastBreath.value = living.breath * Math.sin(time * 1.3 + phase);
          eye.emissiveIntensity = EYES.day + (EYES.night - EYES.day) * night;
        },
      };
    },
    dispose() {
      owned.forEach((o) => o.dispose());
    },
  };
}
