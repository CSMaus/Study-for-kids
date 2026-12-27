import * as THREE from "three";
import { faceCode, type BlockKind } from "../blocks";
import * as P from "../palette";
import type { Vec3 } from "../vocabulary";
import * as C from "./palette";
import { MARKER, SNOW_LOOKS, TEN, capAlong, headOf, markerAt, onMarker, sizeOf, type Thing, type Tone } from "./scene";

/**
 * the numbers of the examples, as a part of the blocks (the owner, 26.12.2026: "сделать нормальными числа!! как часть кубиков", "но числа должны быть читабельны!!!", "она часть
 * блока и часть игры", "пиксельный шрифт не очень читабелен даже для взрослых", "они не выглядят как часть игры"). a number is not painted over its block and has no outline and
 * no halo: it is a shape of the block. the figure is cut into the block or stands out of it, in steps on a grid four times finer than the texels of the block; its walls are lit
 * by the sun of the scene as it falls on that face, and its floor lies in the shadow of its wall. inside the figure is the block's own texture in another state:
 *   - ice: the same lattice of ice, finer and denser, white and matte (frost), standing a little out; the ice round it is darker and clearer;
 *   - fire: the crust round the figure has cooled and is dark, and the figure is a crack in it where the same lava is seen, brighter, and moves;
 *   - a toy block, a stone, the sand: cut in, the floor darker, the same grain;
 *   - snow: pressed in, a blue shadow on the floor; wood: burnt in, dark, with its grain;
 *   - the answer: the same figure, standing out and lit with gold from inside.
 * the figures themselves are large, round and thick (a stroke a fifth of the height), their own outlines below, and take nearly the whole face.
 *
 * a number turns, falls and squashes with its block: a plate on a face stands in the block's own place, and is hidden by what stands in front of it. all the numbers of a scene
 * are one call to the screen: one batch of flat plates, one picture of all the numbers drawn so far (the atlas: for each number, how far each point is from the outline of the
 * figure) and one strip of the textures of the blocks.
 */

/** the picture of the numbers: so many numbers along its side, each on a square of so many pixels; the distance is kept up to SPREAD pixels each way from the outline */
const CELLS = 16;
const CELL = 128;
const SIDE = CELLS * CELL;
const SPREAD = 24;
/** the grid the figure is cut on, to a face: four steps to a texel of the block (16 to a face) */
const GRID = 64;
const TEXELS = 16;
/** a figure is drawn in a box 1 wide and 1.6 high, a unit this many pixels, with a round stroke this thick; a number of two or three figures has them narrower */
// the stroke is a fifth of the height of a figure (the owner, 26.12.2026: thick, round, read at a glance); the whole number with the band round it stays inside its square
const UNIT = 54;
const STROKE = 0.34;
const HIGH = 1.6;
const NARROW = [1, 0.7, 0.45] as const;
const BETWEEN = 4;
/** how much of the side of its plate a figure takes, top to bottom */
export const DIGIT_SHARE = ((HIGH - 0.2 + STROKE) * UNIT) / CELL;

type Pen = Pick<CanvasRenderingContext2D, "moveTo" | "lineTo" | "arc" | "ellipse" | "bezierCurveTo">;
const PI = Math.PI;
/** the outlines of the figures, each a stroke of a round pen: open shapes, so 1 and 7, 6 and 9, 3 and 8 are told apart at a glance */
const FIGURES: readonly ((g: Pen) => void)[] = [
  (g) => g.ellipse(0.5, 0.8, 0.4, 0.7, 0, 0, 2 * PI),
  (g) => {
    g.moveTo(0.2, 0.5);
    g.lineTo(0.58, 0.1);
    g.lineTo(0.58, 1.5);
  },
  (g) => {
    g.arc(0.5, 0.5, 0.4, 1.05 * PI, 2.22 * PI);
    g.lineTo(0.1, 1.5);
    g.lineTo(0.9, 1.5);
  },
  (g) => {
    g.arc(0.47, 0.44, 0.34, 1.15 * PI, 2.5 * PI);
    g.arc(0.47, 1.14, 0.36, 1.5 * PI, 2.85 * PI);
  },
  (g) => {
    g.moveTo(0.72, 1.5);
    g.lineTo(0.72, 0.1);
    g.lineTo(0.1, 1.06);
    g.lineTo(0.92, 1.06);
  },
  (g) => {
    g.moveTo(0.84, 0.1);
    g.lineTo(0.24, 0.1);
    g.lineTo(0.16, 0.74);
    g.arc(0.48, 1.08, 0.4, 1.22 * PI, 2.82 * PI);
  },
  (g) => {
    g.moveTo(0.76, 0.12);
    g.bezierCurveTo(0.42, 0.2, 0.1, 0.62, 0.1, 1.1);
    g.arc(0.5, 1.1, 0.4, PI, 3 * PI);
  },
  (g) => {
    g.moveTo(0.1, 0.1);
    g.lineTo(0.9, 0.1);
    g.lineTo(0.42, 1.5);
  },
  (g) => {
    g.arc(0.5, 0.43, 0.33, 0.5 * PI, 2.5 * PI);
    g.arc(0.5, 1.14, 0.38, 1.5 * PI, 3.5 * PI);
  },
  (g) => {
    g.arc(0.5, 0.5, 0.4, 0, 2 * PI);
    g.bezierCurveTo(0.9, 0.98, 0.58, 1.4, 0.24, 1.48);
  },
];

/** a number drawn on a square of CELL pixels: how much of each pixel the figure covers, 0 to 255 (the first row is the top); null where there is no canvas to draw on (a test) */
function drawNumber(n: number, canvas: HTMLCanvasElement | null): Uint8ClampedArray | null {
  const g = canvas?.getContext("2d", { willReadFrequently: true });
  if (!g || typeof g.getImageData !== "function") return null;
  const text = String(Math.abs(Math.round(n))).slice(-3);
  const narrow = NARROW[text.length - 1];
  const wide = (1 + STROKE) * UNIT * narrow;
  const all = text.length * wide + (text.length - 1) * BETWEEN;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, CELL, CELL);
  g.strokeStyle = "black";
  g.lineCap = "round";
  g.lineJoin = "round";
  [...text].forEach((figure, k) => {
    const left = (CELL - all) / 2 + k * (wide + BETWEEN) + (STROKE / 2) * UNIT * narrow;
    g.setTransform(UNIT * narrow, 0, 0, UNIT, left, (CELL - HIGH * UNIT) / 2);
    g.lineWidth = STROKE;
    g.beginPath();
    FIGURES[Number(figure)](g);
    g.stroke();
  });
  g.setTransform(1, 0, 0, 1, 0, 0);
  const image = g.getImageData(0, 0, CELL, CELL).data;
  const cover = new Uint8ClampedArray(CELL * CELL);
  for (let i = 0; i < cover.length; i++) cover[i] = image[i * 4 + 3];
  return cover;
}

/** how far each pixel is from the nearest pixel where `inside` is not what it is here, in pixels (two passes over the square, a step 1 and a diagonal 1.41) */
function distances(inside: Uint8Array, want: number): Float32Array {
  const far = 1e6;
  const d = new Float32Array(CELL * CELL);
  for (let i = 0; i < d.length; i++) d[i] = inside[i] === want ? far : 0;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= CELL || y >= CELL ? far : d[y * CELL + x]);
  for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) d[y * CELL + x] = Math.min(d[y * CELL + x], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414);
  for (let y = CELL - 1; y >= 0; y--) for (let x = CELL - 1; x >= 0; x--) d[y * CELL + x] = Math.min(d[y * CELL + x], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414);
  return d;
}

export type DigitAtlas = {
  texture: THREE.DataTexture;
  /** the place of a number in the picture; a number not drawn yet is drawn now */
  cellOf(n: number): number;
  dispose(): void;
};

/** the picture of the numbers: at each point, how deep inside the figure it is (over a half) or how far outside (under a half), SPREAD pixels to a half */
export function createDigitAtlas(): DigitAtlas {
  const data = new Uint8Array(SIDE * SIDE);
  const texture = new THREE.DataTexture(data, SIDE, SIDE, THREE.RedFormat);
  // read at the middles of the steps of the grid: no smaller copies of it are asked for
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  const cells = new Map<number, number>();
  let next = 0;
  let canvas: HTMLCanvasElement | null = null;
  const paint = (n: number, cell: number) => {
    if (!canvas && typeof document !== "undefined") {
      canvas = document.createElement("canvas");
      canvas.width = canvas.height = CELL;
    }
    const cover = drawNumber(n, canvas);
    if (!cover) return;
    const inside = new Uint8Array(CELL * CELL);
    for (let i = 0; i < inside.length; i++) inside[i] = cover[i] >= 128 ? 1 : 0;
    const within = distances(inside, 1);
    const without = distances(inside, 0);
    const cx = (cell % CELLS) * CELL;
    const cy = Math.floor(cell / CELLS) * CELL;
    for (let y = 0; y < CELL; y++) {
      for (let x = 0; x < CELL; x++) {
        const i = y * CELL + x;
        // a pixel the outline goes through says by its cover where in it the outline is
        const edge = cover[i] > 0 && cover[i] < 255;
        const deep = edge ? cover[i] / 255 - 0.5 : inside[i] ? within[i] - 0.5 : 0.5 - without[i];
        // the first row of the picture is the foot of the face
        data[(cy + CELL - 1 - y) * SIDE + cx + x] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + deep / (2 * SPREAD))));
      }
    }
    texture.needsUpdate = true;
  };
  return {
    texture,
    cellOf(n) {
      const had = cells.get(n);
      if (had !== undefined) return had;
      const cell = next % (CELLS * CELLS);
      next++;
      // the picture is full: the oldest number gives its place (no scene has so many numbers at once)
      for (const [k, v] of cells) if (v === cell) cells.delete(k);
      cells.set(n, cell);
      paint(n, cell);
      return cell;
    },
    dispose: () => texture.dispose(),
  };
}

/** the textures of the blocks a number is made of, side by side on one strip, in this order; the snow is plain */
export const TILES = ["toy", "ice", "fire", "sand", "planks", "earth", "snow"] as const;
export type Tile = (typeof TILES)[number];

/** the strip of the textures of the blocks, from the textures the blocks themselves are drawn with (each TEXELS square); a texture not given is plain white */
export function createDigitTiles(given: Partial<Record<Tile, THREE.DataTexture>>): THREE.DataTexture {
  const data = new Uint8Array(TILES.length * TEXELS * TEXELS * 4).fill(255);
  TILES.forEach((name, k) => {
    const image = given[name]?.image as { data?: ArrayLike<number>; width?: number; height?: number } | undefined;
    if (!image?.data || image.width !== TEXELS || image.height !== TEXELS) return;
    for (let y = 0; y < TEXELS; y++) for (let x = 0; x < TEXELS; x++) for (let c = 0; c < 4; c++) data[(y * TILES.length * TEXELS + k * TEXELS + x) * 4 + c] = image.data[(y * TEXELS + x) * 4 + c];
  });
  const texture = new THREE.DataTexture(data, TILES.length * TEXELS, TEXELS, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/** how a number is made in its block: cut into it (a toy block, a stone, the sand, snow, wood), frost in ice, a crack of lava in a crust, gold from inside (the answer) */
export const KIND = { cut: 0, frost: 1, lava: 2, gold: 3, carve: 4, answer: 5 } as const;

/**
 * the stuff the plates are drawn with, lit as the blocks are. each plate says: aCell, its number of the picture; aFill, the colour of its block (its texture is multiplied by
 * it) and which texture of the strip it is; aEdge, the second colour of its make (the shade of the floor of a cut, the deep clear ice round frost, the cooled crust round lava)
 * and a number of its own for its pattern; aGlow, the colour of its own light and a second number of its own; aFx: how much of the number has come (0 to 1), how bright its
 * own light is, its relief (under 0 cut into the face, over 0 standing out of it) and its kind. the time (for the lava that moves) is the material's userData.time
 */
export function digitMaterial(atlas: DigitAtlas, tiles: THREE.DataTexture): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ map: atlas.texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const time = { value: 0 };
  material.userData.time = time;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTiles = { value: tiles };
    shader.uniforms.uTime = time;
    const given = "varying float vCell;\nvarying vec4 vFill;\nvarying vec4 vEdge;\nvarying vec4 vGlow;\nvarying vec4 vFx;\nvarying vec2 vDigitUv;\nvarying vec3 vAcross;\nvarying vec3 vUp;";
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nattribute float aCell;\nattribute vec4 aFill;\nattribute vec4 aEdge;\nattribute vec4 aGlow;\nattribute vec4 aFx;\n${given}`)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vCell = aCell;
        vFill = aFill;
        vEdge = aEdge;
        vGlow = aGlow;
        vFx = aFx;
        vDigitUv = uv;
        // the plate's own right and up as the camera sees them: the sun of the scene is laid on the face by them
        vAcross = normalize((modelViewMatrix * instanceMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
        vUp = normalize((modelViewMatrix * instanceMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <map_pars_fragment>",
        `#include <map_pars_fragment>
        ${given}
        uniform sampler2D uTiles;
        uniform float uTime;
        vec3 digitGlow;
        float digitHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        // how deep in the figure a point of the face is (over a half: inside)
        float digitDeep(vec2 cell, vec2 uv) { return texture2D(map, (cell + clamp(uv, 0.004, 0.996)) / ${CELLS}.0).r; }
        // whether a step of the grid is in the niche of a face: a square a texel in from the edge of the face with its corners cut, its edge worn by a step here and there
        // (by the number of its own of the block); it opens from the middle as the number comes
        float digitNiche(vec2 q, vec2 own, float come) {
          vec2 p = abs(q - 0.5);
          float worn = step(0.7, digitHash(floor(q * ${TEXELS}.0) + own * 53.0)) / ${GRID}.0;
          float half_ = (0.5 - 1.0 / ${TEXELS}.0 - worn) * min(1.0, 0.25 + come * 1.5);
          return step(max(p.x, p.y), half_) * step(p.x + p.y, 2.0 * half_ - 1.5 / ${TEXELS}.0) * step(0.001, come);
        }
        // a texel of a texture of the strip
        vec3 digitTile(float tile, vec2 uv) {
          vec2 t = (floor(fract(uv) * ${TEXELS}.0) + 0.5) / ${TEXELS}.0;
          return texture2D(uTiles, vec2((tile + t.x) / ${TILES.length}.0, t.y)).rgb;
        }`,
      )
      .replace(
        "#include <map_fragment>",
        `
        float dN = floor(vCell + 0.5);
        vec2 dCell = vec2(mod(dN, ${CELLS}.0), floor(dN / ${CELLS}.0));
        vec2 dOwn = vec2(vEdge.a, vGlow.a);
        float dE = 1.0 / ${GRID}.0;
        // the step of the grid this point is in: the figure is cut in steps, with no smoothing
        vec2 dG = floor(vDigitUv * ${GRID}.0);
        vec2 dQ = (dG + 0.5) * dE;
        float dCome = vFx.x;
        float dRag = digitHash(dG + dOwn * 91.0);
        // the number comes from the middle of its strokes outward, step by step, with a ragged edge that settles
        float dAt = mix(0.72, 0.5, dCome) + (dRag - 0.5) * 0.16 * (1.0 - dCome) * step(0.001, dCome);
        float dV = digitDeep(dCell, dQ);
        float dIn = step(dAt, dV) * step(0.001, dCome);
        vec2 dTo = vec2(step(dAt, digitDeep(dCell, dQ + vec2(dE, 0.0))) - step(dAt, digitDeep(dCell, dQ - vec2(dE, 0.0))), step(dAt, digitDeep(dCell, dQ + vec2(0.0, dE))) - step(dAt, digitDeep(dCell, dQ - vec2(0.0, dE))));
        float dWall = dIn * step(0.5, abs(dTo.x) + abs(dTo.y));
        // the sun of the scene as it falls along this face (from above and the left where the face is turned from it)
        vec2 dSun = vec2(-0.55, 0.83);
        #if NUM_DIR_LIGHTS > 0
          vec2 dFalls = vec2(dot(directionalLights[0].direction, vAcross), dot(directionalLights[0].direction, vUp));
          if (length(dFalls) > 0.2) dSun = dFalls;
        #endif
        dSun = normalize(dSun);
        // a wall of a cut is lit when it faces the sun across the cut; a wall of a figure that stands out, when it faces the sun outward
        float dLit = dWall * dot(normalize(dTo + vec2(0.0001)), dSun) * -sign(vFx.z) * abs(vFx.z);
        // the shadow: on the floor of a cut under the wall toward the sun; beside a figure that stands out, away from the sun
        float dSunward = step(dAt, digitDeep(dCell, dQ + dSun * 2.6 * dE));
        float dShade = (vFx.z < 0.0 ? dIn * (1.0 - dWall) * (1.0 - dSunward) : (1.0 - dIn) * dSunward) * step(0.001, dCome);
        vec3 dBase = digitTile(vFill.a, vDigitUv) * vFill.rgb;
        float dTexel = digitHash(floor(vDigitUv * ${TEXELS}.0) + dOwn * 37.0);
        vec3 dCol = dBase;
        float dAlpha = 0.0;
        float dShine = 0.0;
        if (vFx.w > 3.5) {
          // carved into the thing itself: the figure alone is the cut, of the colour told (burnt wood, the lit inside of an amber, the blue of a moonstone, the dark of
          // a stone); nothing is laid on the face round it. a shallow cut (burnt, or lit from inside) has a rim of its own colour all round it, one step wide
          float dRound = (1.0 - dIn) * step(0.5, abs(dTo.x) + abs(dTo.y)) * step(-0.9, vFx.z) * step(0.001, dCome);
          dCol = dIn > 0.5 ? vEdge.rgb * (1.0 - 0.25 * dShade) : vGlow.rgb;
          dAlpha = max(dIn, dRound);
          // (the figure gives the light of its stuff; in the number of an answer the rim gives the light and the figure is dark)
          dShine = vFx.w > 4.5 ? dRound : dIn;
          if (vFx.z > -0.9) dWall = 0.0;
        } else if (vFx.w > 1.5 && vFx.w < 2.5) {
          // lava: the crust round the figure has cooled (the same texture, dark), the figure is a crack where the same lava moves, brighter
          // the crust is of whole texels of the block, ragged, and grows with the figure
          float dFar = digitDeep(dCell, (floor(vDigitUv * ${TEXELS}.0) + 0.5) / ${TEXELS}.0);
          // the whole face is crust once the number has come (it spreads from the figure, texel by texel), dark red-brown with a rare glowing vein
          float dCrust = step(0.5 - (0.56 + 0.1 * dTexel) * dCome, dFar) * step(0.001, dCome);
          float dVein = step(0.93, dTexel);
          vec3 dLava = digitTile(vFill.a, vDigitUv + vec2(dOwn.x, dOwn.y - uTime * 0.22));
          // the brightest lava: a yellow-white core in the middle of the stroke, orange at its edge
          float dHeat = smoothstep(dAt, dAt + 0.1, dV) * (0.85 + 0.15 * digitHash(floor((vDigitUv + vec2(0.0, -uTime * 0.22)) * ${TEXELS}.0) + dOwn));
          dCol = dIn > 0.5 ? mix(mix(dLava, vGlow.rgb, 0.35), mix(vGlow.rgb, vec3(1.0), 0.55), dHeat) * (1.0 - 0.5 * dShade) : dBase * mix(vEdge.rgb * (0.75 + 0.5 * dTexel), vec3(0.6), dVein);
          dAlpha = max(dIn, dCrust);
          dShine = dIn * (0.7 + 0.8 * dHeat) * (1.0 - 0.6 * dShade) + (1.0 - dIn) * dCrust * dVein * 0.5;
        } else if (vFx.w > 0.5) {
          // frost: the same lattice of ice, finer and denser, white and matte; the ice round it darker and clearer, in steps
          vec3 dFrost = mix(digitTile(vFill.a, vDigitUv * 2.0 + dOwn), vec3(1.0), 0.66 + 0.2 * digitHash(floor(vDigitUv * ${TEXELS * 2}.0) + dOwn));
          // the ice of the whole face round the frost is clearer and darker, deepest by the figure, in steps of whole texels
          float dFar = digitDeep(dCell, (floor(vDigitUv * ${TEXELS}.0) + 0.5) / ${TEXELS}.0);
          float dNear = clamp((dFar - (0.5 - 0.5 * dCome)) / 0.5, 0.0, 1.0);
          float dRing = (0.45 + 0.4 * floor(dNear * 3.0 + 0.999) / 3.0) * step(0.5 - 0.62 * dCome, dFar) * step(0.001, dCome);
          dCol = dIn > 0.5 ? dFrost : dBase * vEdge.rgb;
          dAlpha = max(dIn, dRing);
          dShine = dIn * (0.75 + 0.35 * dTexel);
          // the frost stands out: a blue shadow under it, away from the sun
          if (dShade > 0.5) { dCol = dBase * vEdge.rgb * 0.45; dAlpha = 0.92; }
        } else {
          // a niche pressed into the face (its floor the same texture, darker; its edge a little worn, each block its own way), and the figure standing up from its floor in
          // the light of the block's own colour. the wall of the niche toward the sun shades the floor, the wall across from it is lit; the figure throws its shadow on the floor
          float dNiche = digitNiche(dQ, dOwn, dCome);
          float dUnder = dNiche * (1.0 - digitNiche(dQ + dSun * 2.6 * dE, dOwn, dCome));
          float dAcross = dNiche * (1.0 - digitNiche(dQ - dSun * 1.3 * dE, dOwn, dCome));
          vec3 dFloor = dBase * vEdge.rgb * (1.0 - 0.4 * dUnder) * (1.0 - 0.5 * dShade);
          dFloor = mix(dFloor, mix(dBase, vec3(1.0), 0.3), dAcross * 0.85);
          vec3 dRaised = mix(dBase, vec3(1.0), 0.58);
          // the answer: the same figure, lit with gold from inside
          if (vFx.w > 2.5) dRaised = mix(dRaised, vGlow.rgb, 0.4);
          dIn *= dNiche;
          dWall *= dNiche;
          dCol = dIn > 0.5 ? dRaised : dFloor;
          dAlpha = dNiche;
          dShine = dIn * (vFx.w > 2.5 ? 1.0 : 0.6);
        }
        // a wall toward the sun is light, a wall away from it dark (in frost: the deep blue of the ice)
        vec3 dDark = vFx.w > 0.5 && vFx.w < 1.5 ? dBase * vEdge.rgb * 0.8 : dCol * 0.3;
        if (dWall > 0.5) dCol = dLit > 0.0 ? mix(dCol, mix(dBase, vec3(1.0), 0.7), min(1.0, dLit * 1.15)) : mix(dCol, dDark, min(1.0, -dLit * 1.15));
        // the edge of a cut on the side of the sun catches the light: a thin light rim on the face itself
        float dRim = vFx.z < 0.0 ? (1.0 - dIn) * step(0.5, abs(dTo.x) + abs(dTo.y)) * max(0.0, -dot(normalize(dTo + vec2(0.0001)), dSun)) * step(0.001, dCome) : 0.0;
        if (dRim > 0.3 && dAlpha < 0.5) { dCol = mix(dBase, vec3(1.0), 0.6); dAlpha = 0.9; }
        if (dAlpha < 0.02) discard;
        diffuseColor = vec4(dCol, dAlpha * opacity);
        digitGlow = vGlow.rgb * vFx.y * dShine;
        `,
      )
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += digitGlow;");
  };
  material.customProgramCacheKey = () => "example-digits";
  return material;
}

/**
 * how a number is made in a thing: the texture of its block and the colour the texture is multiplied by, the second colour of its make (see digitMaterial), its own light (the
 * colour, how bright by day and how much more by night), its relief (under 0 cut in, over 0 standing out), its kind; whether its light flickers with the fire or breathes
 */
export type DigitStyle = { tile: Tile; tint: number; second: number; glow: number; bright: number; night: number; relief: number; kind: number; flicker?: true; pulse?: true };

const mix = (a: number, b: number, k: number): number => {
  const p = [(a >> 16) & 255, (a >> 8) & 255, a & 255];
  const q = [(b >> 16) & 255, (b >> 8) & 255, b & 255];
  const [r, g, bl] = p.map((v, i) => Math.round(v + (q[i] - v) * k));
  return (r << 16) | (g << 8) | bl;
};

/** the texture and the colour of the face a number of a thing is made in */
function faceOf(thing: Thing, tone: Tone, colour?: number): { tile: Tile; tint: number } {
  // (a face of a stuff of the world, or of a wood of its own, is of the colour told: a slab of stone, a board of a fence)
  if (colour !== undefined) return { tile: "toy", tint: colour };
  if (tone === "ice") return { tile: "ice", tint: C.DIGIT_LIGHT };
  if (tone === "fire") return { tile: "fire", tint: C.DIGIT_LIGHT };
  if (SNOW_LOOKS.has(thing.look) || tone === "snow") return { tile: "snow", tint: C.SNOW };
  if (tone === "wood") return { tile: "planks", tint: C.DIGIT_LIGHT };
  if (tone === "earth") return { tile: "earth", tint: C.DIGIT_LIGHT };
  if (onMarker(thing)) return { tile: "planks", tint: C.DIGIT_LIGHT };
  return { tile: "toy", tint: C.TONE_COLOUR[tone] };
}

/** the make of the number of a thing, by the stuff the thing is made of (`tone`: the stuff of the face, when it is not the thing's own: the cap of a bar of many colours) */
export function digitStyle(thing: Thing, tone: Tone = thing.tone, colour?: number, stuff?: BlockKind): DigitStyle {
  const face = faceOf(thing, tone, colour);
  // the answer: the figure itself gives a warm white light, the same on every stuff (as the number of an answer in a block of the world's stuff does, world/blocks.ts)
  // (carved into a thing it is the rim of the figure that gives the light, and the figure stays dark: a white figure on a light stone was not read, the coordinator, 27.12.2026)
  if (thing.answer === true && face.tile !== "ice" && face.tile !== "fire") return { ...face, second: mix(face.tint, C.DIGIT_DARK, 0.8), glow: C.DIGIT_WARM, bright: 0.75, night: 0.25, relief: -0.8, kind: KIND.answer, pulse: true };
  if (face.tile === "ice") return { ...face, second: C.DIGIT_ICE_DEEP, glow: C.DIGIT_ICE_LIGHT, bright: 0.3, night: 0.4, relief: 0.8, kind: KIND.frost };
  if (face.tile === "fire") return { ...face, second: C.DIGIT_CRUST, glow: C.FIRE_HOT, bright: 0.8, night: 0.2, relief: -0.8, kind: KIND.lava, flicker: true };
  if (face.tile === "snow") return { ...face, second: C.DIGIT_SNOW, glow: C.MOON_LIGHT, bright: 0, night: 0.25, relief: -1, kind: KIND.cut };
  // the number is carved into the thing itself, the figure alone, with no niche round it (the coordinator, 27.12.2026: the niche was a dark square laid on a slab).
  // in wood it is burnt, with a scorched ginger rim all round it
  if (face.tile === "planks" || face.tile === "earth") return { ...face, second: C.DIGIT_BURNT, glow: P.BLOCK_CRATE_SCORCH, bright: 0, night: 0, relief: -0.8, kind: KIND.carve };
  // in amber the light of the stone burns in the cut, with a rim of deep honey; in a moonstone the cut is full deep blue
  // (its rim is dark, burnt: a pale yellow figure on yellow was read worse than a dark one on grey)
  if (stuff === "amber") return { ...face, second: P.BLOCK_AMBER_GLOW, glow: mix(P.BLOCK_AMBER_DEEP, C.DIGIT_DARK, 0.6), bright: 0.5, night: 0.4, relief: -0.8, kind: KIND.carve };
  if (stuff === "moon") return { ...face, second: P.BLOCK_MOON_INK, glow: P.BLOCK_MOON_NIGHT, bright: 0, night: 0.5, relief: -1, kind: KIND.carve };
  // in a stone (and in a plain coloured block) the cut is dark, and its rim on the side of the sun catches the light
  return { ...face, second: mix(face.tint, C.DIGIT_DARK, 0.72), glow: mix(face.tint, C.DIGIT_LIGHT, 0.4), bright: 0, night: 0.1, relief: -1, kind: KIND.carve };
}

/** a plate of a number on a thing: its place in the thing (a unit plate set on a face), and how large it is, in blocks */
export type Plate = {
  local: THREE.Matrix4;
  size: number;
  /** the face of the box it is on and how the number is turned on it, as a block of the world's stuff is told (world/blocks.ts faceCode) */
  code: number;
  /** it is on the marker of the thing, which goes with the thing and does not turn with it */
  upright?: true;
  /** it keeps to the front of the thing as the thing rolls (a snowball) */
  unrolled?: true;
};

/** a toy cube is a little smaller than its place (guest.ts CUBE); the cells of a bar */
const CUBE = 0.97;
const CELL_HALF: Vec3 = [0.49, 0.45, 0.49];
/** how far a plate stands out of its face */
const OUT = 0.006;
/** the board of a post (a little sign of the world) */
export const BOARD: Vec3 = [0.84, 0.84, 0.16];
export const BOARD_Y = 0.23;
/** the face the number of a slab of a hundred is carved in: half the slab across, so its three figures are a third of the slab high */
const HUNDRED_FACE = 4.9;
/**
 * the tray of a crate (a low wide board of wood with a number, lib/example/crates.ts): a low rim of boards stands round it, so high and so thick, and a light tag hangs on
 * its front (how wide, how high, how far out), where its number is burnt. they are part of the look of the tray, not things of the scene
 */
export const TRAY_RIM = 0.3;
export const TRAY_WALL = 0.1;
export const TRAY_TAG: Vec3 = [0.8, 0.58, 0.05];
/** the middle of the tag over the middle of the board: it hangs from the top of the rim down to the ground */
export const TRAY_TAG_Y = 0.19;
export const isTray = (thing: Pick<Thing, "look" | "tone" | "num" | "size" | "spin">): boolean =>
  thing.look === "plank" && thing.tone === "wood" && thing.num !== undefined && !thing.spin && thing.size !== undefined && thing.size[1] <= 0.25 && thing.size[0] >= 1 && thing.size[2] >= 1;
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const BACK = new THREE.Vector3(0, 0, -1);

function plate(centre: Vec3, normal: THREE.Vector3, up: THREE.Vector3, size: number, out: number): Plate {
  const x = new THREE.Vector3().crossVectors(up, normal).multiplyScalar(size);
  const local = new THREE.Matrix4().makeBasis(x, up.clone().multiplyScalar(size), normal);
  local.setPosition(centre[0] + normal.x * out, centre[1] + normal.y * out, centre[2] + normal.z * out);
  return { local, size, code: faceCode(normal, x.clone().normalize()) };
}

/**
 * the plates on the faces of a box of a thing turned by `spin` about the axis toward the viewer: the front first, the back, and, when the box stands square to the world, its
 * sides and its top (the figure on the top is read from the front). `skip` leaves out a face by its direction. the number is drawn on one of them at a time: the one the camera
 * reads (guest.ts chooseFaces)
 */
function boxPlates(centre: Vec3, half: Vec3, size: number, spin: number, skip?: (n: THREE.Vector3) => boolean): Plate[] {
  const snap = (v: number) => (Math.abs(v) < 0.02 ? 0 : Math.abs(v) > 0.98 ? Math.sign(v) : v);
  // the world's up as the thing sees it
  const up = new THREE.Vector3(snap(Math.sin(spin)), snap(Math.cos(spin)), 0);
  const square = up.x === 0 || up.y === 0;
  const out: Plate[] = [];
  for (const n of [Z, BACK, ...(square ? [X, X.clone().negate(), Y, Y.clone().negate()] : [])]) {
    if (skip?.(n)) continue;
    const d = n.dot(up);
    if (d < -0.9) continue;
    const reach = Math.abs(n.x) * half[0] + Math.abs(n.y) * half[1] + Math.abs(n.z) * half[2];
    out.push(plate(centre, n, d > 0.9 ? BACK : up, size, reach + OUT));
  }
  return out;
}

/** the plates of the number of a thing, in the thing's own place (before it is turned and moved), the one that names it first; `cap` is the size of the cap of a bar that has one */
export function platesOf(thing: Thing, cap?: number): Plate[] {
  const [w, h, d] = sizeOf({ look: thing.look, size: thing.size });
  const spin = thing.spin ?? 0;
  switch (thing.look) {
    case "cube":
    case "ghost":
      return boxPlates([0, 0, 0], [CUBE / 2, CUBE / 2, CUBE / 2], CUBE, spin);
    case "ten": {
      // on its cap, or on the cell at its head: the top one as it stands, the right one as it lies
      const end = headOf(thing);
      if (cap) return boxPlates([0, capAlong(thing, cap), 0], [cap / 2, cap / 2, cap / 2], cap, spin, (n) => n.y === -end);
      return boxPlates([0, (end * (TEN - 1)) / 2, 0], CELL_HALF, 2 * CELL_HALF[1], spin, (n) => n.y === -end);
    }
    case "hundred":
      // in the middle of the slab, large: the figures a third of the slab high (on a strip at its head it was read as the number of one row)
      return boxPlates([0, 0, 0], [TEN / 2, TEN / 2, 0.49], HUNDRED_FACE, spin, (n) => n.z === 0);
    case "tile":
      return [plate([0, 0, 0], Y, BACK, Math.min(w, d) * 0.98, h / 2 + OUT)];
    case "post":
      return boxPlates([0, BOARD_Y, 0], [BOARD[0] / 2, BOARD[1] / 2, BOARD[2] / 2], BOARD[0], 0, (n) => n.z === 0);
    case "plank": {
      // the tray of a crate: its number is burnt into the light tag on its front
      if (isTray(thing)) return [plate([0, TRAY_TAG_Y, 0], Z, Y, TRAY_TAG[1], d / 2 + TRAY_TAG[2] + OUT)];
      const front = Math.min(w, h, 1.6);
      const top = Math.min(w, d, 1.6);
      const faces = boxPlates([0, 0, 0], [w / 2, h / 2, d / 2], front, spin, (n) => n.z === 0);
      const lid = [plate([0, 0, 0], Y, BACK, top, h / 2 + OUT)];
      if (front >= 0.6 && top >= 0.6 && !spin) return [...faces, ...lid];
      return front >= top || spin ? faces : lid;
    }
    case "snow":
    case "grass":
      return [plate([0, 0, 0], Y, BACK, Math.min(w, d) * 0.96, h / 2 + 0.03)];
    case "snowball":
      return [{ ...plate([0, 0, 0], Z, Y, 0.66, 0.5 + 0.015), unrolled: true }];
    case "bucket":
    case "drift":
    case "flag":
    case "nose":
    case "eyes":
    case "arms":
      return boxPlates([0, 0, 0], [w / 2, h / 2, d / 2], Math.min(w, h), 0, (n) => n.z === 0);
    default: {
      // an animal or a food: burnt into the board of the little wooden marker that stands behind it
      const at = markerAt(thing);
      return [Z, BACK].map((n) => ({ ...plate(at, n, Y, MARKER[0], MARKER[2] / 2 + OUT), upright: true as const }));
    }
  }
}

/** where the number of a thing at rest is read, in the world: the middle of its first plate (for the tests of the layout, and the camera) */
export function plateCentre(thing: Thing): Vec3 {
  const first = platesOf(thing)[0];
  const k = thing.scale ?? 1;
  const e = first.local.elements;
  const spin = first.upright ? 0 : (thing.spin ?? 0);
  const [x, y, z] = [e[12] * k, e[13] * k, e[14] * k];
  return [thing.at[0] + x * Math.cos(spin) - y * Math.sin(spin), thing.at[1] + x * Math.sin(spin) + y * Math.cos(spin), thing.at[2] + z];
}
