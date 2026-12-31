import * as THREE from "three";
import { inBed } from "../look/beds";
import { model } from "../look/models";
import { grassMask, thicknessOf } from "./grass";
import type { GrassField } from "./grassView";
import { makeRng, seedOf } from "./rng";
import { Holding } from "./shared";
import { MAP_NEVER } from "./topmap";
import { GROUND_TOP } from "./vocabulary";
import { WIND_GLSL } from "./wind";
import { windUniforms } from "./windView";

/**
 * the grass of the new look: tufts of real blades and small flowers of the meadow, the models of the page of prototypes (src/assets/look/tuft-*.glb, flower-*-far.glb), stood over the
 * lawns by the same picture of where grass grows as the old blades (grass.ts, `grassMask`): thick at the feet of things, thinner in the open. what is near the camera is copied into a
 * few batches when the camera has gone some way, so the whole meadow is a call for each model; at the edge of what is drawn a tuft shrinks away and does not pop.
 */

/** what stands on the meadow: the model, how many chances a cell has, how likely each is (`open` in the thinnest grass, up to `thick`), its size, and whether it is lit as flat ground is */
type Plant = { name: string; chances: number; open: number; thick: number; size: readonly [number, number]; blade: boolean };
const PLANTS: readonly Plant[] = [
  ...[0, 1, 2].map((k): Plant => ({ name: `tuft-${k}`, chances: 1, open: 0.4, thick: 0.95, size: [1.1, 2.1], blade: true })),
  ...[0, 1, 2].map((k): Plant => ({ name: `flower-${k}-far`, chances: 1, open: 0.04, thick: 0.04, size: [0.85, 1.2], blade: false })),
];
/** how far from the camera the meadow is drawn, where it begins to shrink, how far the camera goes before the batches are laid anew, and the most copies of one model */
const REACH = 30;
const SHRINK = 23;
const STEP = 3;
const MOST = 2800;
const BED_MARGIN = 0.1;
const CELL = 8;

/** four numbers to a plant: x, z, turn, size */
type Spots = Map<string, number[]>;
type Row = { plant: Plant; spots: Spots; mesh: THREE.InstancedMesh | null; triangles: number };

/** the names of the tufts of the meadow, the sizes they stand in, and how far from the camera one is drawn: for a lawn that is not the world's (the court of the castle, on its terrace) */
export const TUFTS = { names: PLANTS.filter((p) => p.blade).map((p) => p.name), size: PLANTS[0].size, reach: REACH } as const;

/** the stuff of a plant of the meadow: it sways in the wind of the grass and shrinks away at the edge of what is drawn, by its place in the world (a group of plants may stand anywhere, not turned) */
export function meadowStuff(from: THREE.MeshLambertMaterial, wind: ReturnType<typeof windUniforms>, blade: boolean): THREE.MeshLambertMaterial {
  const m = from.clone();
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, wind);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${WIND_GLSL}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvec2 plantAt = (modelMatrix * instanceMatrix[3]).xz;\ntransformed *= 1.0 - smoothstep(${SHRINK.toFixed(1)}, ${(REACH - STEP).toFixed(1)}, distance(cameraPosition.xz, plantAt));`)
      .replace(
        "#include <project_vertex>",
        /* glsl */ `vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
float rise = mvPosition.y - instanceMatrix[3].y;
mvPosition.xz += windWay * windLean(plantAt) * rise * ${blade ? "0.9" : "0.35"};
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,
      );
    // a blade is lit the same from both sides, as the ground under it
    if (blade) shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;");
  };
  m.customProgramCacheKey = () => (blade ? "meadow-blade" : "meadow-flower");
  return m;
}

export function createMeadow(): GrassField {
  const holding = new Holding();
  const object = new THREE.Group();
  object.name = "grass";
  object.userData[MAP_NEVER] = true;
  const wind = windUniforms(holding);
  const rows: Row[] = PLANTS.map((plant) => ({ plant, spots: new Map(), mesh: null, triangles: 0 }));
  const laidAt = new THREE.Vector2(Infinity, Infinity);
  let laidQuality = -1;
  let gone = false;

  for (const row of rows)
    model(row.plant.name, (m) => {
      if (gone) return;
      const part = m.parts[0];
      const mesh = new THREE.InstancedMesh(part.geometry, meadowStuff(part.material, wind, row.plant.blade), MOST);
      mesh.count = 0;
      // (the plants lie round the camera: the bounds are that circle, and move with it when the batches are laid)
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), REACH + STEP);
      mesh.receiveShadow = true;
      mesh.raycast = () => {};
      row.mesh = mesh;
      row.triangles = (part.geometry.index?.count ?? part.geometry.attributes.position.count) / 3;
      object.add(mesh);
      laidAt.set(Infinity, Infinity);
    });

  const eye = new THREE.Vector3();
  const dummy = new THREE.Object3D();
  const lay = (quality: number): void => {
    for (const row of rows) {
      const { mesh, spots } = row;
      if (!mesh) continue;
      let n = 0;
      const [cx, cz, span] = [Math.floor(eye.x / CELL), Math.floor(eye.z / CELL), Math.ceil(REACH / CELL)];
      for (let i = cx - span; i <= cx + span; i++)
        for (let k = cz - span; k <= cz + span; k++) {
          const list = spots.get(`${i}:${k}`);
          if (!list) continue;
          // (a lower quality draws the first share of every piece of ground)
          const end = Math.floor((list.length / 4) * Math.min(1, quality)) * 4;
          for (let p = 0; p < end && n < MOST; p += 4) {
            if (Math.hypot(list[p] - eye.x, list[p + 1] - eye.z) > REACH) continue;
            dummy.position.set(list[p], GROUND_TOP, list[p + 1]);
            dummy.rotation.set(0, list[p + 2], 0);
            dummy.scale.setScalar(list[p + 3]);
            dummy.updateMatrix();
            mesh.setMatrixAt(n++, dummy.matrix);
          }
        }
      mesh.count = n;
      mesh.boundingSphere?.center.set(eye.x, GROUND_TOP, eye.z);
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  };

  return {
    object,
    setGround(lawns, bare, beds = false) {
      const mask = grassMask(lawns, bare, undefined, true);
      const [x1, z1] = [mask.x0 + mask.width / mask.perBlock, mask.z0 + mask.height / mask.perBlock];
      rows.forEach((row, r) => {
        const rng = makeRng(seedOf(`meadow ${row.plant.name}`) + r);
        row.spots.clear();
        const { open, thick, size, chances } = row.plant;
        for (let x = Math.floor(mask.x0); x < x1; x++)
          for (let z = Math.floor(mask.z0); z < z1; z++)
            for (let c = 0; c < chances; c++) {
              // the same draws for every cell, whatever stands on it: what is laid on the ground moves no tuft elsewhere
              const [px, pz, chance, turn, big] = [x + rng(), z + rng(), rng(), rng() * Math.PI * 2, rng()];
              const grown = thicknessOf(mask, px, pz);
              if (grown === 0 || chance > open + (thick - open) * grown || (beds && inBed(px, pz, BED_MARGIN))) continue;
              const key = `${Math.floor(px / CELL)}:${Math.floor(pz / CELL)}`;
              const list = row.spots.get(key);
              const spot = [px, pz, turn, size[0] + (size[1] - size[0]) * big];
              if (list) list.push(...spot);
              else row.spots.set(key, spot);
            }
      });
      laidAt.set(Infinity, Infinity);
    },
    update(camera, quality) {
      camera.updateMatrixWorld();
      camera.getWorldPosition(eye);
      object.visible = quality > 0 && eye.y < REACH;
      if (!object.visible) return;
      if (quality === laidQuality && Math.hypot(eye.x - laidAt.x, eye.z - laidAt.y) < STEP) return;
      laidAt.set(eye.x, eye.z);
      laidQuality = quality;
      lay(quality);
    },
    stats() {
      if (!object.visible) return { draws: 0, triangles: 0 };
      const drawn = rows.filter((row) => row.mesh && row.mesh.count > 0);
      return { draws: drawn.length, triangles: drawn.reduce((sum, row) => sum + (row.mesh?.count ?? 0) * row.triangles, 0) };
    },
    dispose() {
      gone = true;
      object.removeFromParent();
      for (const { mesh } of rows) {
        (mesh?.material as THREE.Material | undefined)?.dispose();
        mesh?.dispose();
      }
      holding.release();
    },
  };
}
