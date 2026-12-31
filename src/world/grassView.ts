import * as THREE from "three";
import { CARD_H, CARD_KINDS, CARD_W, CARDS_PER_TILE, GRASS, GRASS_NEW, TRIANGLES_PER_CARD, TUFT_SIDE, cardPixels, cardsFor, grassMask, mostTiles, tileDistance, tilesOf, tuftPixels, type GrassMask, type Tile } from "./grass";
import { lookMode } from "../look/mode";
import type { Rect } from "./guest";
import { createMeadow } from "./meadowView";
import * as P from "./palette";
import { channels } from "./palette";
import { Holding, lone, pixelTexture } from "./shared";
import { MAP_NEVER } from "./topmap";
import { GROUND_TOP } from "./vocabulary";
import { WIND, WIND_GLSL } from "./wind";
import { windUniforms } from "./windView";

/**
 * the blades of grass of the world, drawn (grass.ts has the numbers and the rules): one shape of a card of four points, copied in every tile that is near and seen, the place, height,
 * turn, lean and tint of each copy counted by the shader from its number and its tile. all the tiles are one call to the screen. the grass is never in the small map's picture (`MAP_NEVER`),
 * and nothing of it is ever met by a tap.
 */

export type GrassField = {
  object: THREE.Group;
  /** where grass grows: the lawns, less the bare ground and, when the picture has them, the beds of the village; the picture of it is made again only when this is called */
  setGround(lawns: readonly Rect[], bare: readonly Rect[], beds?: boolean): void;
  /** before a drawing: the tiles near the camera and seen by it, each with the cards of its distance; `quality` is the share of the cards (0 none) */
  update(camera: THREE.Camera, quality: number): void;
  /** the calls to the screen and the triangles the grass asked for in the last drawing */
  stats(): { draws: number; triangles: number };
  dispose(): void;
};

/** the numbers of a sequence that lays any first part of it evenly over a square (the plastic number's), so a tile's first cards are spread over it however few are drawn */
const EVEN = [0.7548776662, 0.5698402910] as const;
/** how soft the edge of the share is: a card goes out over this part of the ranks, shrinking, not at once */
const SHARE_EDGE = 0.05;
/** a clump's turn from the camera and a card's own (radians, either way), and the lean a clump has of itself (blocks for a block of height) */
const CLUMP_TURN = 0.9;
const OWN_TURN = 0.5;
const CLUMP_LEAN = 0.12;
/** how much lighter or darker a card is than its clump: from 1 - this / 2 to 1 + this / 2 */
const OWN_LIGHT = 0.2;
/** the blades where the grass is thinnest are this much of the height of the blades of the thickest */
const THIN_LOW = 0.7;

const f = (n: number): string => n.toFixed(5);

/** the most tiles a camera draws: the length of the table of tiles the shader reads */
const MOST_TILES = mostTiles();

const VERTEX_HEAD = /* glsl */ `
uniform vec4 grassTiles[${MOST_TILES}];
uniform int grassTileCount;
uniform sampler2D grassMask;
uniform vec4 grassArea;
uniform float grassQuality;
uniform vec3 grassCool;
uniform vec3 grassWarm;
varying vec3 vBladeTint;
${WIND_GLSL}
float grassHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float grassShare(float d) {
  if (d <= ${f(GRASS.near)}) return 1.0;
  float edge = ${f(GRASS.reach - GRASS.fade)};
  if (d <= edge) return 1.0 - ${f(1 - GRASS.far)} * (d - ${f(GRASS.near)}) / (edge - ${f(GRASS.near)});
  if (d >= ${f(GRASS.reach)}) return 0.0;
  return ${f(GRASS.far)} * (${f(GRASS.reach)} - d) / ${f(GRASS.fade)};
}
`;

/**
 * the shape of the grass of a look: the old one has single cards spread evenly; the new one (src/look) has tufts of `tuft` cards within `spread` blocks of the tuft's middle, the cards
 * of a tuft turned across one another (`ownTurn`), wider and lower, lit more evenly (`ownLight`)
 */
type Shape = { tuft: number; spread: number; width: number; height: readonly [number, number]; ownTurn: number; ownLight: number };
const OLD_SHAPE: Shape = { tuft: 1, spread: 0, width: GRASS.width, height: GRASS.height, ownTurn: OWN_TURN, ownLight: OWN_LIGHT };
const NEW_SHAPE: Shape = { tuft: GRASS_NEW.tuft, spread: GRASS_NEW.spread, width: GRASS_NEW.width, height: GRASS_NEW.height, ownTurn: 2.2, ownLight: 0.12 };

const vertexBlade = (o: Shape): string => /* glsl */ `
float bladeCopy = float(gl_InstanceID);
vec4 bladeTile = grassTiles[0];
for (int k = 1; k < ${MOST_TILES}; k++) {
  if (k < grassTileCount && bladeCopy >= grassTiles[k].z) bladeTile = grassTiles[k];
}
vec3 tileAt = vec3(bladeTile.x, modelMatrix[3].y, bladeTile.y);
float bladeCard = bladeCopy - bladeTile.z;
float bladeId = floor(bladeCard / ${f(o.tuft)});
float bladeOf = bladeCard - bladeId * ${f(o.tuft)};
vec2 tileSeed = vec2(grassHash(tileAt.xz * 0.173 + 3.1), grassHash(tileAt.zx * 0.291 + 7.7));
vec2 bladeLocal = fract(tileSeed + bladeId * vec2(${f(EVEN[0])}, ${f(EVEN[1])})) * ${f(GRASS.tile)};
vec2 tuftXz = tileAt.xz + bladeLocal;
vec2 bladeXz = tuftXz + (vec2(grassHash(tuftXz * 9.1 + bladeOf * 3.3), grassHash(tuftXz.yx * 6.7 + bladeOf * 5.9)) - 0.5) * ${f(2 * o.spread)};
vec2 clumpCell = floor(tuftXz /${f(GRASS.clump)});
float clumpTall = grassHash(clumpCell + 0.5);
float clumpTurn = grassHash(clumpCell * 1.7 + 19.3);
float clumpTint = grassHash(clumpCell * 2.3 + 41.1);
float ownTall = grassHash(bladeXz * 3.7 + 1.3);
float ownTurn = grassHash(bladeXz * 5.1 + 8.9);
float ownKind = grassHash(bladeXz * 7.9 + 4.2);
vec2 maskAt = (tuftXz - grassArea.xy) * grassArea.zw;
vec2 grows = (maskAt.x >= 0.0 && maskAt.y >= 0.0 && maskAt.x < 1.0 && maskAt.y < 1.0) ? texture(grassMask, maskAt).rg : vec2(0.0);
float bladeDistance = distance(cameraPosition, vec3(bladeXz.x, tileAt.y, bladeXz.y));
float bladeRank = (bladeId * ${f(o.tuft)} + 0.5) / ${f(CARDS_PER_TILE)};
float bladeKeep = clamp((grassShare(bladeDistance) * grassQuality * grows.r - bladeRank) / ${f(SHARE_EDGE)}, 0.0, 1.0) * step(${f(0.5 / 255)}, grows.r);
float bladeHeight = mix(${f(o.height[0])}, ${f(o.height[1])}, clumpTall * 0.65 + ownTall * 0.35) * mix(${f(GRASS.low)}, 1.0, grows.g) * mix(${f(THIN_LOW)}, 1.0, grows.r) * bladeKeep;
vec2 toCamera = cameraPosition.xz - bladeXz;
toCamera = dot(toCamera, toCamera) > 0.000001 ? normalize(toCamera) : vec2(0.0, 1.0);
float bladeTurn = (clumpTurn - 0.5) * ${f(CLUMP_TURN)} + (ownTurn - 0.5) * ${f(o.ownTurn)};
vec2 facing = vec2(cos(bladeTurn) * toCamera.x - sin(bladeTurn) * toCamera.y, sin(bladeTurn) * toCamera.x + cos(bladeTurn) * toCamera.y);
vec2 bladeRight = vec2(facing.y, -facing.x);
float rise = position.y * position.y * bladeHeight;
float bladeLean = floor((windLean(bladeXz) + (clumpTurn - 0.5) * ${f(CLUMP_LEAN)}) * rise * ${f(WIND.pixel)} + 0.5) / ${f(WIND.pixel)};
vec3 bladePosition = vec3(bladeXz.x, 0.0, bladeXz.y)
  + vec3(bladeRight.x, 0.0, bladeRight.y) * position.x * ${f(o.width)} * bladeKeep
  + vec3(0.0, position.y * bladeHeight, 0.0)
  + vec3(windWay.x, 0.0, windWay.y) * bladeLean;
vBladeTint = mix(grassCool, grassWarm, clumpTint) * (${f(1 - o.ownLight / 2)} + ${f(o.ownLight)} * ownTall);
float bladeKind = floor(ownKind * ${f(CARD_KINDS)});
float bladeU = ownTurn < 0.5 ? uv.x : 1.0 - uv.x;
`;

export function createGrassField(): GrassField {
  // the new look has a meadow of real tufts and flowers, not cards (meadowView.ts)
  if (lookMode() === "new") return createMeadow();
  const holding = new Holding();
  const object = new THREE.Group();
  object.name = "grass";
  object.userData[MAP_NEVER] = true;

  /* the one card: four points, its foot at the middle of its lower edge, facing +z */
  const base = new THREE.BufferGeometry();
  base.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3));
  base.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  base.setIndex([0, 1, 2, 2, 1, 3]);

  /* the new look (src/look) has its own picture, shape and tints of the grass, and a picture of the ground where the grass gathers at the feet of things */
  const fresh = lookMode() === "new";
  const cards = holding.take(fresh ? "world.grass.tufts" : "world.grass.cards", () =>
    fresh
      ? lone(pixelTexture(tuftPixels(channels(P.TUFT_DARK), channels(P.TUFT_BASE), channels(P.TUFT_LIGHT)), TUFT_SIDE * CARD_KINDS, TUFT_SIDE, { clamp: true, mipmaps: false, smooth: true, srgb: true }))
      : lone(pixelTexture(cardPixels(channels(P.BLADE_FOOT), channels(P.BLADE_BODY), channels(P.BLADE_LIGHT), channels(P.BLADE_TIP)), CARD_W * CARD_KINDS, CARD_H, { clamp: true, mipmaps: false, srgb: true })),
  );
  let maskTexture: THREE.DataTexture | null = null;
  const uniforms = {
    ...windUniforms(holding),
    grassTiles: { value: Array.from({ length: MOST_TILES }, () => new THREE.Vector4()) },
    grassTileCount: { value: 0 },
    grassMask: { value: null as THREE.Texture | null },
    grassArea: { value: new THREE.Vector4() },
    grassQuality: { value: 1 },
    grassCool: { value: new THREE.Color(fresh ? P.TUFT_TINT_COOL : P.BLADE_TINT_COOL) },
    grassWarm: { value: new THREE.Color(fresh ? P.TUFT_TINT_WARM : P.BLADE_TINT_WARM) },
  };
  const material = new THREE.MeshLambertMaterial({ map: cards, alphaTest: 0.5 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_HEAD}`)
      .replace("#include <uv_vertex>", `${vertexBlade(fresh ? NEW_SHAPE : OLD_SHAPE)}\n#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = vec2((bladeU + bladeKind) / ${f(CARD_KINDS)}, uv.y);\n#endif`)
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = vec3(0.0, 1.0, 0.0);")
      .replace("#include <begin_vertex>", "vec3 transformed = bladePosition;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vBladeTint;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= vBladeTint;");
  };
  material.customProgramCacheKey = () => (fresh ? "world-grass-new" : "world-grass");

  /*
   * all the tiles in one call: one mesh with the copies of every tile drawn one after another; the table of tiles (`grassTiles`: the corner of each, and the number of its first copy)
   * tells the shader which tile a copy is of
   */
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", base.getAttribute("position"));
  geometry.setAttribute("uv", base.getAttribute("uv"));
  geometry.setIndex(base.getIndex());
  geometry.instanceCount = 0;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(0, GROUND_TOP, 0);
  // the tiles are culled here, by the box of each, so three.js does not cull them by a sphere of the one card
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  object.add(mesh);
  const table = uniforms.grassTiles.value;

  let mask: GrassMask = grassMask([], []);
  let tiles: Tile[] = [];
  let shown = { draws: 0, triangles: 0 };
  const frustum = new THREE.Frustum();
  const seen = new THREE.Matrix4();
  const box = new THREE.Box3();
  const at = new THREE.Vector3();
  /** the most a card reaches above the ground: its height and its lean */
  const TOP = GRASS.height[1] * (1 + WIND.calm + WIND.gust);

  return {
    object,
    setGround(lawns, bare) {
      mask = grassMask(lawns, bare, GRASS.maskPerBlock, fresh);
      tiles = tilesOf(mask);
      maskTexture?.dispose();
      // two numbers to a point: how thick the grass is (r) and how tall (g)
      const pair = new Uint8Array(mask.data.length * 2);
      for (let n = 0; n < mask.data.length; n++) {
        pair[2 * n] = mask.data[n];
        pair[2 * n + 1] = mask.tall[n];
      }
      maskTexture = new THREE.DataTexture(pair, mask.width, mask.height, THREE.RGFormat, THREE.UnsignedByteType);
      maskTexture.unpackAlignment = 1;
      maskTexture.magFilter = maskTexture.minFilter = THREE.NearestFilter;
      maskTexture.wrapS = maskTexture.wrapT = THREE.ClampToEdgeWrapping;
      maskTexture.generateMipmaps = false;
      maskTexture.flipY = false;
      maskTexture.needsUpdate = true;
      uniforms.grassMask.value = maskTexture;
      uniforms.grassArea.value.set(mask.x0, mask.z0, mask.perBlock / mask.width, mask.perBlock / mask.height);
    },
    update(camera, quality) {
      uniforms.grassQuality.value = quality;
      let used = 0;
      let copies = 0;
      if (quality > 0 && tiles.length > 0) {
        camera.updateMatrixWorld();
        seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        frustum.setFromProjectionMatrix(seen);
        camera.getWorldPosition(at);
        const eye: [number, number, number] = [at.x, at.y, at.z];
        for (const tile of tiles) {
          if (used >= MOST_TILES) break;
          const count = cardsFor(tileDistance(tile, eye), quality, tile.fill);
          if (count === 0) continue;
          box.min.set(tile.x - TOP, GROUND_TOP, tile.z - TOP);
          box.max.set(tile.x + GRASS.tile + TOP, GROUND_TOP + TOP, tile.z + GRASS.tile + TOP);
          if (!frustum.intersectsBox(box)) continue;
          table[used++].set(tile.x, tile.z, copies, 0);
          copies += count;
        }
      }
      uniforms.grassTileCount.value = used;
      geometry.instanceCount = copies;
      mesh.visible = object.visible = copies > 0;
      shown = { draws: copies > 0 ? 1 : 0, triangles: copies * TRIANGLES_PER_CARD };
    },
    stats: () => shown,
    dispose() {
      object.removeFromParent();
      geometry.dispose();
      base.dispose();
      material.dispose();
      maskTexture?.dispose();
      holding.release();
    },
  };
}
