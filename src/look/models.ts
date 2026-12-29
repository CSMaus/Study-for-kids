import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { askAgain, isEye } from "./again";
import { farShape } from "./farShape";
import { NO_SHADE, onlyInShade } from "./light";
import { MODELS_AHEAD, lookMode } from "./mode";

/**
 * the things of the new look as files: every thing the owner approved on the page of prototypes is exported from it as a model (src/assets/look/<name>.glb, made by
 * scripts/browser/look-export.mjs) and loaded here. the game does not build these things in code: it loads a model once and stands it in many places as instances,
 * one call to the screen for each stuff of the model. the engine and its bodies stay as they are: a model is only the picture of a thing.
 */

/** the files of the models that are there now, by name (the page is built with them; with no file a thing keeps its old picture) */
const FILES = import.meta.glob("../assets/look/*.glb", { query: "?url", import: "default", eager: true }) as Record<string, string>;
const nameOf = (path: string): string => path.slice(path.lastIndexOf("/") + 1, path.lastIndexOf("."));
const URLS: ReadonlyMap<string, string> = new Map(Object.entries(FILES).map(([path, url]) => [nameOf(path), url]));

export type ModelPart = { geometry: THREE.BufferGeometry; material: THREE.MeshLambertMaterial };
export type Model = { parts: ModelPart[]; min: THREE.Vector3; max: THREE.Vector3 };
/** where an instance of a model stands: its foot, how big it is against the model, how it is turned */
export type Stood = { at: readonly [number, number, number]; scale: number; turn: number };

/** the models that have a shape for afar (farShape.ts), the shape of each part, and how far a piece of the ground is from the camera when it takes it, and when it takes the full one again */
const PLANTS = /^(tree|bush)-.*leafy$|^bush-leafy$|^(bed|bunch)-/;
const FAR = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry[]>();
/** (the second is made of the first in the same way. nearer than these the change is seen as one walks: a tree fifty blocks off is still a hundred points of the screen high) */
const FAR_FROM = [90, 140] as const;
/** a crown of thousands of leaves throws its shadow in its shape for afar: as full, of a third of the leaves. the picture near is the full one as before */
const CROWNS = /^tree-.*leafy$/;
const SHADES = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/** a shape is left only when the piece is this much nearer than it was taken at */
const FAR_HOLD = 4;

/** a batch whose copies are far takes the far shape of its part, by the nearest edge of its bounds. told while it is drawn, so the next frame has it (one frame late is not seen) */
function farther(mesh: THREE.InstancedMesh): void {
  const near = mesh.geometry;
  const far = FAR.get(near);
  if (!far) return;
  const middle = new THREE.Vector3();
  let now = 0;
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    if (!mesh.boundingSphere || !isEye(camera)) return;
    middle.copy(mesh.boundingSphere.center).applyMatrix4(mesh.matrixWorld);
    const away = middle.distanceTo(camera.position) - mesh.boundingSphere.radius;
    const worn = now;
    while (now < far.length && away > FAR_FROM[now]) now++;
    while (now > 0 && away < FAR_FROM[now - 1] - FAR_HOLD) now--;
    if (now !== worn) askAgain();
    mesh.geometry = now === 0 ? near : far[now - 1];
  };
}

const loaded = new Map<string, Model>();
const waiting = new Map<string, ((m: Model) => void)[]>();

/** whether there is a file of this model */
export const hasModel = (name: string): boolean => URLS.has(name);

/** the stuff of a part as the world lights its things (Lambert), with the picture and the colours of the model */
function stuffOf(from: THREE.Material, coloured: boolean): THREE.MeshLambertMaterial {
  const m = from as THREE.MeshStandardMaterial;
  // (what the file says is kept: the picture, the colour, the colours of the points, how far it is seen through and where it is cut out, both sides, what glows. the light stays
  // Lambert's: a matt face of the prototypes takes the same light from it, and it is the cheaper)
  return new THREE.MeshLambertMaterial({
    name: m.name,
    userData: { ...m.userData },
    map: m.map ?? null,
    color: m.color?.clone() ?? new THREE.Color(),
    vertexColors: coloured || m.vertexColors,
    transparent: m.transparent,
    opacity: m.opacity,
    alphaTest: m.alphaTest,
    side: m.side,
    emissive: m.emissive?.clone() ?? new THREE.Color(0),
    emissiveMap: m.emissiveMap ?? null,
    emissiveIntensity: m.emissiveIntensity ?? 1,
  });
}

/**
 * the parts of a model that shine by night, as its file says (`glow`, how strongly, and `glowColor`: the panes of a house, the light of the lamp at its door), are made ready to shine.
 * gives what lights them, from 0 by day to 1 by night; by day such a part is as it was
 */
export function nightShine(m: Model): (night: number) => void {
  const shining = m.parts.flatMap(({ material }) => {
    const { glow, glowColor } = material.userData as { glow?: number; glowColor?: number };
    if (!glow || glowColor === undefined || !(material instanceof THREE.MeshLambertMaterial)) return [];
    material.emissive.set(glowColor);
    return [{ material, glow }];
  });
  return (night) => shining.forEach(({ material, glow }) => (material.emissiveIntensity = glow * night));
}

function read(scene: THREE.Object3D): Model {
  const parts: ModelPart[] = [];
  const box = new THREE.Box3();
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    geometry.computeBoundingBox();
    if (geometry.boundingBox) box.union(geometry.boundingBox);
    const from = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    parts.push({ geometry, material: stuffOf(from, Boolean(geometry.attributes.color)) });
  });
  return { parts, min: box.min.clone(), max: box.max.clone() };
}

/** gives the model when it is loaded: at once when it is here already. a name with no file is never given */
export function model(name: string, then: (m: Model) => void): void {
  const here = loaded.get(name);
  if (here) return then(here);
  const url = URLS.get(name);
  if (!url) return;
  const asked = waiting.get(name);
  if (asked) {
    asked.push(then);
    return;
  }
  waiting.set(name, [then]);
  new GLTFLoader().load(url, (file) => {
    const made = read(file.scene);
    loaded.set(name, made);
    if (PLANTS.test(name))
      for (const { geometry } of made.parts) {
        const far: THREE.BufferGeometry[] = [];
        for (let next = farShape(geometry); next && far.length < FAR_FROM.length; next = farShape(next)) far.push(next);
        if (far.length > 0) FAR.set(geometry, far);
        if (far.length > 0 && CROWNS.test(name)) SHADES.set(geometry, far[0]);
      }
    for (const call of waiting.get(name) ?? []) call(made);
    waiting.delete(name);
  });
}

/** the model if it is loaded already, else null (and it is asked for, so it is here the next time): for what must draw at once and has an old picture to fall back on */
export function modelNow(name: string): Model | null {
  const here = loaded.get(name);
  if (!here) model(name, () => {});
  return here ?? null;
}

/** asks for these models ahead, so they are here when the world is made */
export function modelsAhead(names: readonly string[]): void {
  for (const name of names) model(name, () => {});
}

// the page of the new look asks for its models as soon as this file is read, so they are here before the world is made
if (lookMode() === "new") modelsAhead(MODELS_AHEAD);

/** the word in the `userData` of a mesh that stands still and has a true `boundingBox`: such a one may be left out of the picture when it is behind a wall (world/hidden.ts) */
export const STANDS = "stands";
/** how wide a piece of the ground is whose copies of a model are one thing, in blocks */
export const STAND_CELL = 24;

/**
 * a model stood in many places: the places are told apart by the piece of ground they stand on (`cell` blocks wide), and each piece has one instanced mesh for each part of the model,
 * with its bounds counted. so a piece is culled as one thing: what is behind the camera is not drawn, and the shadow of the sun (world/view.ts) draws only the pieces it reaches, not
 * every tree of the world
 */
export function stand(m: Model, places: readonly Stood[], cell: number = STAND_CELL): THREE.InstancedMesh[] {
  const pieces = new Map<string, Stood[]>();
  for (const p of places) {
    const key = `${Math.floor(p.at[0] / cell)}:${Math.floor(p.at[2] / cell)}`;
    const list = pieces.get(key);
    if (list) list.push(p);
    else pieces.set(key, [p]);
  }
  return [...pieces.values()].flatMap((list) => standPiece(m, list));
}

function standPiece(m: Model, places: readonly Stood[]): THREE.InstancedMesh[] {
  const dummy = new THREE.Object3D();
  return m.parts.flatMap((part) => {
    const mesh = new THREE.InstancedMesh(part.geometry, part.material, places.length);
    places.forEach((p, i) => {
      dummy.position.set(p.at[0], p.at[1], p.at[2]);
      dummy.rotation.set(0, p.turn, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
    mesh.userData[STANDS] = true;
    farther(mesh);
    const light = SHADES.get(part.geometry);
    if (!light) return [mesh];
    // (a twin in the same places, never seen in the picture)
    const twin = new THREE.InstancedMesh(light, part.material, places.length);
    twin.instanceMatrix = mesh.instanceMatrix;
    twin.boundingSphere = mesh.boundingSphere?.clone() ?? null;
    mesh.userData[NO_SHADE] = true;
    onlyInShade(twin);
    return [mesh, twin];
  });
}

/** how big a model must be to be `high` high and no wider than `wide` */
export function fitTo(m: Model, high: number, wide: number): number {
  const [h, w] = [m.max.y - m.min.y, Math.max(m.max.x - m.min.x, m.max.z - m.min.z)];
  return Math.min(high / Math.max(h, Number.EPSILON), wide / Math.max(w, Number.EPSILON));
}
