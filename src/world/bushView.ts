import * as THREE from "three";
import { LEAF_SHEET, bushShape, leafSheet, type DotKind } from "./bush";
import * as P from "./palette";
import { channels } from "./palette";
import { Holding, lone, pixelTexture } from "./shared";
import { GROUND_TOP, type Vec2 } from "./vocabulary";
import { WIND, WIND_GLSL } from "./wind";
import { windUniforms } from "./windView";
import { lookMode } from "../look/mode";
import { modelNow, stand } from "../look/models";

/**
 * the light models of the bushes of the new look, how many times the model a bush is (the model is 0.73 high: a bush is to the hero's waist, the hero two blocks), how much bigger
 * a tall bush is (to the hero's shoulder), and how the bushes are turned from one another
 */
const BUSH_MODEL = { plain: "bush-leafy", berry: "bush-berry-leafy" } as const;
const BUSH_SIZE = 1.35;
const BUSH_TALL = 1.45;
const BUSH_TURN = 2.399;

/**
 * the bushes of the world, drawn (bush.ts has their shape): every cluster of leaves of all the bushes given is one instanced batch with the grey picture of leaves, each cluster in
 * its own shade, and every flower and berry another; two calls to the screen however many bushes. a cluster sways a little in the wind of the grass (wind.ts), the higher the more, in
 * steps of a point of the world, so a bush stays a bush of blocks. the village, the world's edges and the site of the castle draw their bushes so.
 */

/** the materials of the bushes: one for the clusters, one for the flowers and berries */
export type BushLook = { leaves: THREE.MeshLambertMaterial; dots: THREE.MeshLambertMaterial; box: THREE.BoxGeometry; dispose(): void };

/** a bush as its place gives it */
export type BushSpot = { at: Vec2; tall: boolean; pink: boolean };

const DOT_COLOUR: Record<DotKind, number> = { white: P.WHITE, pink: P.PINK_DEEP, yellow: P.YELLOW, berry: P.BERRY };
/** a cluster sways by the height of its middle over the ground, no more than this high counted */
const SWAY_REACH = 2;

const f = (n: number): string => n.toFixed(5);

/** the place of a cluster, moved by the wind: the whole cluster at once, by the wind at the middle of its bush... */
const SWAY = /* glsl */ `
vec4 mvPosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
mvPosition = instanceMatrix * mvPosition;
vec4 bushMiddle = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
#else
vec4 bushMiddle = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
#endif
vec4 bushWorld = modelMatrix * mvPosition;
float bushRise = clamp(bushMiddle.y - ${f(GROUND_TOP)}, 0.0, ${f(SWAY_REACH)});
float bushSway = floor(windLean(floor(bushMiddle.xz)) * bushRise * ${f(WIND.bush)} * ${f(WIND.pixel)} + 0.5) / ${f(WIND.pixel)};
bushWorld.xz += windWay * bushSway;
mvPosition = viewMatrix * bushWorld;
gl_Position = projectionMatrix * mvPosition;
`;

function swaying(material: THREE.MeshLambertMaterial, uniforms: ReturnType<typeof windUniforms>, key: string): THREE.MeshLambertMaterial {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\n${WIND_GLSL}`).replace("#include <project_vertex>", SWAY);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

export function createBushLook(): BushLook {
  const holding = new Holding();
  const sheet = P.BUSH_LEAF_SHEET;
  const map = holding.take("world.bush.leaves", () =>
    lone(pixelTexture(leafSheet(channels(sheet.base)[0], channels(sheet.light)[0], channels(sheet.dark)[0]), LEAF_SHEET, LEAF_SHEET, { srgb: true })),
  );
  const uniforms = windUniforms(holding);
  const leaves = swaying(new THREE.MeshLambertMaterial({ map }), uniforms, "world-bush-leaves");
  const dots = swaying(new THREE.MeshLambertMaterial(), uniforms, "world-bush-dots");
  const box = new THREE.BoxGeometry(1, 1, 1);
  return {
    leaves,
    dots,
    box,
    dispose() {
      leaves.dispose();
      dots.dispose();
      box.dispose();
      holding.release();
    },
  };
}

/** the two batches of a list of bushes standing on the ground at `foot`: the clusters, and the flowers and berries; none when the list is empty */
export function bushMeshes(list: readonly BushSpot[], look: BushLook, foot: number = GROUND_TOP): THREE.InstancedMesh[] {
  // in the new look a bush is the light model of a bush from a file (src/look/models.ts), a berry bush where the old one bloomed pink; until the files are here the old bushes stand
  if (lookMode() === "new" && list.length > 0) {
    const [plain, berry] = [modelNow(BUSH_MODEL.plain), modelNow(BUSH_MODEL.berry)];
    if (plain && berry) {
      const stood = (pink: boolean) => list.filter((b) => b.pink === pink).map((b, n) => ({ at: [b.at[0], foot, b.at[1]] as const, scale: BUSH_SIZE * (b.tall ? BUSH_TALL : 1), turn: n * BUSH_TURN }));
      return [...(stood(false).length > 0 ? stand(plain, stood(false)) : []), ...(stood(true).length > 0 ? stand(berry, stood(true)) : [])];
    }
  }
  const dummy = new THREE.Object3D();
  const colour = new THREE.Color();
  const shapes = list.map((b) => ({ b, shape: bushShape(b.at, b.tall, b.pink) }));
  const lumps = shapes.flatMap(({ b, shape }) => shape.leaves.map((l) => ({ b, l })));
  const dots = shapes.flatMap(({ b, shape }) => shape.dots.map((d) => ({ b, d })));
  const out: THREE.InstancedMesh[] = [];
  if (lumps.length > 0) {
    const mesh = new THREE.InstancedMesh(look.box, look.leaves, lumps.length);
    lumps.forEach(({ b, l }, i) => {
      dummy.position.set(b.at[0] + l.at[0], foot + l.at[1], b.at[1] + l.at[2]);
      dummy.scale.set(...l.size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, colour.set((b.pink ? P.BUSH_PINK : P.BUSH_GREEN)[l.tone]));
    });
    mesh.name = "bushes";
    out.push(mesh);
  }
  if (dots.length > 0) {
    const mesh = new THREE.InstancedMesh(look.box, look.dots, dots.length);
    dots.forEach(({ b, d }, i) => {
      dummy.position.set(b.at[0] + d.at[0], foot + d.at[1], b.at[1] + d.at[2]);
      dummy.scale.setScalar(d.size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, colour.set(DOT_COLOUR[d.kind]));
    });
    mesh.name = "bush-flowers";
    out.push(mesh);
  }
  for (const mesh of out) {
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
  }
  return out;
}
