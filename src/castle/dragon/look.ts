import * as THREE from "three";
import * as P from "./palette";
import { CELL_GAIN, type Look } from "./voxel";

/**
 * what the dragon is drawn with: the material of the coloured blocks (it shines faintly red by night, tinted by the colour of each block), the four materials that
 * shine by themselves, the picture of the edge of a block and the glow around the eyes. the pictures are made of numbers, with no canvas.
 */

const EDGE_SIZE = 8;
const HALO_SIZE = 64;
const HALO_HALF = 32;
const EDGE_LOW = 0.16;
const BYTE = 255;
const ANISOTROPY = 4;
const HALO_OPACITY = 0.6;

export type DragonLook = {
  look: Look;
  /** the body's own material: its glow by night is set each frame */
  body: THREE.MeshLambertMaterial;
  glows: THREE.MeshLambertMaterial[];
  haloMap: THREE.Texture;
  /** the one material of every glow: they all breathe together */
  haloMaterial: THREE.SpriteMaterial;
  /** the picture of the colours of the faces the body's material reads (voxel.ts, `Atlas`): the model's, set when it is made */
  cells: { value: THREE.Texture | null };
  colour: (hex: number) => THREE.Color;
  dispose(): void;
};

/** a block is white with a dark right and lower edge, as the prototype drew it on a canvas of 8 by 8 (the first row of a data texture is the lowest) */
function edgeTexture(): THREE.DataTexture {
  const data = new Uint8Array(EDGE_SIZE * EDGE_SIZE * 4);
  const [er, eg, eb] = P.EDGE_SHADE;
  for (let y = 0; y < EDGE_SIZE; y++)
    for (let x = 0; x < EDGE_SIZE; x++) {
      const low = y === 0;
      const right = x === EDGE_SIZE - 1;
      let r = BYTE;
      let g = BYTE;
      let b = BYTE;
      for (let n = 0; n < Number(low) + Number(right); n++) {
        r = r * (1 - EDGE_LOW) + er * EDGE_LOW;
        g = g * (1 - EDGE_LOW) + eg * EDGE_LOW;
        b = b * (1 - EDGE_LOW) + eb * EDGE_LOW;
      }
      data.set([Math.round(r), Math.round(g), Math.round(b), BYTE], (y * EDGE_SIZE + x) * 4);
    }
  const t = new THREE.DataTexture(data, EDGE_SIZE, EDGE_SIZE, THREE.RGBAFormat);
  // a rectangle of faces is so many blocks along each way: the picture repeats once for each block
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = ANISOTROPY;
  t.needsUpdate = true;
  return t;
}

/** the round glow: the three stops of the gradient laid out from the middle outward */
function haloTexture(): THREE.DataTexture {
  const data = new Uint8Array(HALO_SIZE * HALO_SIZE * 4);
  const stops = P.HALO_STOPS;
  for (let y = 0; y < HALO_SIZE; y++)
    for (let x = 0; x < HALO_SIZE; x++) {
      const d = Math.min(1, Math.hypot(x + 0.5 - HALO_HALF, y + 0.5 - HALO_HALF) / HALO_HALF);
      let n = 1;
      while (n < stops.length - 1 && d > stops[n][0]) n++;
      const a = stops[n - 1];
      const b = stops[n];
      const f = (d - a[0]) / (b[0] - a[0]);
      data.set(
        [1, 2, 3].map((c) => Math.round(a[c] + (b[c] - a[c]) * f)),
        (y * HALO_SIZE + x) * 4,
      );
      data[(y * HALO_SIZE + x) * 4 + 3] = Math.round(BYTE * (a[4] + (b[4] - a[4]) * f));
    }
  const t = new THREE.DataTexture(data, HALO_SIZE, HALO_SIZE, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/**
 * the body's material reads the colour of a block's face from the picture of the colours (voxel.ts, `Atlas`): a rectangle of faces carries the first point of its run and its width and height
 * (`cells`), and its pixel the block it is in (the coordinate of the edge's picture, one unit for each block). the colour tints the light and the glow by night, as the colour of the corners did.
 */
const CELL_VERTEX = `#include <common>
attribute vec3 cells;
varying vec3 vCells;`;
const CELL_VERTEX_MAIN = `#include <begin_vertex>
vCells = cells;`;
const CELL_FRAGMENT = `#include <common>
uniform highp sampler2D cellColours;
varying vec3 vCells;`;
const CELL_READ = `#include <map_pars_fragment>
vec3 cellColour() {
  int base = int(vCells.x + 0.5);
  int w = int(vCells.y + 0.5);
  int h = int(vCells.z + 0.5);
  int x = clamp(int(floor(vMapUv.x)), 0, w - 1);
  int y = clamp(int(floor(vMapUv.y)), 0, h - 1);
  int at = base + x + y * w;
  int across = textureSize(cellColours, 0).x;
  return texelFetch(cellColours, ivec2(at % across, at / across), 0).rgb * ${CELL_GAIN.toFixed(6)};
}`;
const CELL_TINT = `vec3 cellTint = cellColour();
vec3 totalEmissiveRadiance = emissive * cellTint;`;

export function makeLook(raw: boolean): DragonLook {
  const space = raw ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace;
  const colour = (hex: number): THREE.Color => new THREE.Color().setHex(hex, space);
  const edge = edgeTexture();
  const haloMap = haloTexture();
  const cells: { value: THREE.Texture | null } = { value: null };
  const body = new THREE.MeshLambertMaterial({ color: colour(P.FIRE_WHITE), map: edge, emissive: colour(P.BODY_EMISSIVE), emissiveIntensity: 0 });
  body.onBeforeCompile = (shader) => {
    shader.uniforms.cellColours = cells;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", CELL_VERTEX).replace("#include <begin_vertex>", CELL_VERTEX_MAIN);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", CELL_FRAGMENT)
      .replace("#include <map_pars_fragment>", CELL_READ)
      .replace("vec3 totalEmissiveRadiance = emissive;", CELL_TINT)
      .replace("#include <color_fragment>", "diffuseColor.rgb *= cellTint;");
  };
  const glows = P.GLOW_PARTS.map(([color, emissive, base]) => {
    const m = new THREE.MeshLambertMaterial({ color: colour(color), emissive: colour(emissive), emissiveIntensity: base });
    m.userData.base = base;
    return m;
  });
  const haloMaterial = new THREE.SpriteMaterial({ map: haloMap, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: HALO_OPACITY });
  return {
    look: { raw, vox: body, glow: [null, ...glows] },
    body,
    glows,
    haloMap,
    haloMaterial,
    cells,
    colour,
    dispose() {
      edge.dispose();
      haloMap.dispose();
      body.dispose();
      glows.forEach((m) => m.dispose());
      haloMaterial.dispose();
    },
  };
}
