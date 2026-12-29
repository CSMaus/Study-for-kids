import * as THREE from "three";
import { css, oval, seeded, type Ink } from "./faces";

/**
 * the ground of the new look: one painted picture of a meadow four blocks wide (tufts, patches of clover, small flowers, soft light and dark spots, a faint joint between blocks), laid by
 * the place in the world and not by the block, so neighbours do not repeat one another, and a broad change of tone over it, so a wide field is not one flat green.
 */

const BLOCKS = 4;
const SIDE = 1024;
const GRASS = 0x8ed95b;
const CLOVER = 0x57b856;
const CLOVER_DEEP = 0x3f9a4a;
const CLOVER_PALE = 0xa8e48a;
const PETALS = [0xffffff, 0xffd9ec, 0xfff3a6];
const HEART = 0xffcf4a;
const SPOTS = 70;
const TUFTS = 330;
const PATCHES = 9;
const FLOWERS = 26;

function paint(g: Ink): void {
  const rnd = seeded(8191);
  // everything that crosses an edge comes back on the other side, so the picture has no edge
  const around = (x: number, y: number, reach: number, draw: () => void): void => {
    for (const ox of [-BLOCKS, 0, BLOCKS])
      for (const oy of [-BLOCKS, 0, BLOCKS]) {
        if (x + ox < -reach || x + ox > BLOCKS + reach || y + oy < -reach || y + oy > BLOCKS + reach) continue;
        g.save();
        g.translate(x + ox, y + oy);
        draw();
        g.restore();
      }
  };
  g.fillStyle = css(GRASS);
  g.fillRect(0, 0, BLOCKS, BLOCKS);
  for (let i = 0; i < SPOTS; i++) {
    const [rx, ry, rot] = [0.14 + rnd() * 0.36, 0.1 + rnd() * 0.2, rnd() * 3];
    g.globalAlpha = 0.34;
    g.fillStyle = css(GRASS, i % 2 ? 0.18 : -0.1);
    around(rnd() * BLOCKS, rnd() * BLOCKS, 0.6, () => {
      oval(g, 0, 0, rx, ry, rot);
      g.fill();
    });
  }
  // the joint between two blocks: a hair, so the ground is still of blocks
  g.globalAlpha = 0.16;
  g.fillStyle = css(GRASS, -0.5);
  for (let k = 0; k < BLOCKS; k++) {
    g.fillRect(k - 0.008, 0, 0.016, BLOCKS);
    g.fillRect(0, k - 0.008, BLOCKS, 0.016);
  }
  g.lineCap = "round";
  for (let i = 0; i < TUFTS; i++) {
    const lens = [0, 1, 2].map(() => 0.05 + rnd() * 0.05);
    const tone = rnd() < 0.5 ? 0.36 : -0.22;
    around(rnd() * BLOCKS, rnd() * BLOCKS, 0.2, () => {
      g.globalAlpha = 0.9;
      g.strokeStyle = css(GRASS, tone);
      g.lineWidth = 0.014;
      [-0.036, 0, 0.036].forEach((lean, k) => {
        g.beginPath();
        g.moveTo(lean * 0.3, 0);
        g.quadraticCurveTo(lean * 0.5, -lens[k] * 0.6, lean, -lens[k]);
        g.stroke();
      });
    });
  }
  g.globalAlpha = 1;
  for (let i = 0; i < PATCHES; i++) {
    const leaves = Array.from({ length: 12 + Math.floor(rnd() * 8) }, () => ({ a: rnd() * 6.28, far: Math.sqrt(rnd()) * 0.32, r: 0.03 + rnd() * 0.018, turn: rnd() * 6 }));
    around(rnd() * BLOCKS, rnd() * BLOCKS, 0.5, () => {
      for (const l of leaves) {
        const [x, y] = [Math.cos(l.a) * l.far, Math.sin(l.a) * l.far * 0.8];
        for (let k = 0; k < 3; k++) {
          const t = l.turn + (k / 3) * Math.PI * 2;
          const [lx, ly] = [x + Math.cos(t) * l.r * 0.8, y + Math.sin(t) * l.r * 0.8];
          g.fillStyle = css(CLOVER_DEEP);
          oval(g, lx, ly + 0.008, l.r, l.r * 0.86, t);
          g.fill();
          g.fillStyle = css(CLOVER);
          oval(g, lx, ly, l.r, l.r * 0.86, t);
          g.fill();
          g.fillStyle = css(CLOVER_PALE);
          oval(g, lx, ly, l.r * 0.42, l.r * 0.26, t);
          g.fill();
        }
      }
    });
  }
  for (let i = 0; i < FLOWERS; i++) {
    const petal = PETALS[i % PETALS.length];
    around(rnd() * BLOCKS, rnd() * BLOCKS, 0.1, () => {
      g.fillStyle = css(petal);
      for (let k = 0; k < 5; k++) {
        oval(g, Math.cos(k * 1.257) * 0.024, Math.sin(k * 1.257) * 0.024, 0.017, 0.017);
        g.fill();
      }
      g.fillStyle = css(HEART);
      oval(g, 0, 0, 0.013, 0.013);
      g.fill();
    });
  }
}

let kept: THREE.CanvasTexture | null = null;
/** the picture of the meadow, made once for the page */
function meadowPicture(): THREE.CanvasTexture | null {
  if (kept) return kept;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIDE;
  const g = canvas.getContext("2d");
  if (!g) return null;
  g.scale(SIDE / BLOCKS, SIDE / BLOCKS);
  paint(g);
  kept = new THREE.CanvasTexture(canvas);
  kept.colorSpace = THREE.SRGBColorSpace;
  kept.wrapS = kept.wrapT = THREE.RepeatWrapping;
  kept.anisotropy = 8;
  return kept;
}

/** a material that is the ground of the meadow: the picture is laid by the place in the world, for a plain mesh and for instances alike */
export function meadowGround(o: THREE.MeshLambertMaterialParameters = {}): THREE.MeshLambertMaterial | null {
  const map = meadowPicture();
  if (!map) return null;
  const material = new THREE.MeshLambertMaterial({ ...o, map });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vMeadow;").replace(
      "#include <uv_vertex>",
      /* glsl */ `#include <uv_vertex>
vec4 meadowAt = vec4(position, 1.0);
#ifdef USE_INSTANCING
meadowAt = instanceMatrix * meadowAt;
#endif
vMeadow = (modelMatrix * meadowAt).xz;
vMapUv = (vMeadow + 0.5) / ${BLOCKS.toFixed(1)};`,
    );
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vMeadow;").replace(
      "#include <map_fragment>",
      /* glsl */ `#include <map_fragment>
float broad = sin(vMeadow.x * 0.31 + 1.7 * sin(vMeadow.y * 0.13)) * sin(vMeadow.y * 0.27 + 1.3 * sin(vMeadow.x * 0.17));
diffuseColor.rgb *= mix(vec3(0.93, 0.965, 0.95), vec3(1.05, 1.02, 0.97), broad * 0.5 + 0.5);`,
    );
  };
  material.customProgramCacheKey = () => "look-meadow";
  return material;
}
