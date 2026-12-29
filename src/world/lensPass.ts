import * as THREE from "three";
import { mostOf, type Lens } from "./lens";

/**
 * the pass that draws the picture through a lens (lens.ts). the world's scene is drawn to a target with its colour and its depth; a second, smaller drawing gathers for every point the
 * colours round it, each neighbour counted only as far as its own blur reaches (so what is sharp does not bleed into what is blurred behind it, and the castle has no halo against the sky);
 * a third lays the two on the screen: the sharp picture where the blur is none, the gathered one where it is wide. the world's view owns the renderer and calls `begin` before its one
 * drawing of the scene and `end` after it; a view that was given no lens never makes this pass.
 */
export type LensPass = {
  /** the scene is to be drawn to the pass's target from now; false when the pass cannot be made here (the scene is then drawn to the screen as ever) */
  begin(): boolean;
  /** the picture is laid on the screen, sharp at the lens's point */
  end(camera: THREE.PerspectiveCamera, lens: Lens): void;
  dispose(): void;
};

/** the points of the target drawn for one point of the screen, for smooth edges, as the canvas itself has them */
const SAMPLES = 4;
/** the gathering is done at this share of the picture's width and height */
const GATHER_SHARE = 0.5;
/** how many neighbours a point gathers, whatever the width of the blur: they lie on a spiral from the point out to the widest blur */
const TAPS = 48;
/** the turn of the spiral from one neighbour to the next, in radians (the golden angle) */
const TURN = 2.39996323;
/** the share of the widest blur at which the gathered picture has wholly taken the place of the sharp one */
const WHOLLY = 0.3;

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** the blur of a depth, as lens.ts counts it (`blurOf`), in points of the full picture */
const BLUR = /* glsl */ `
#include <packing>
uniform sampler2D tDepth;
uniform float uNear;
uniform float uFar;
uniform float uSharp;
uniform float uBand;
uniform float uNearRange;
uniform float uFarRange;
uniform float uFarShare;
uniform float uMost;
float depthAt(vec2 uv) {
  return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar);
}
float blurOf(float depth) {
  float off = abs(depth - uSharp) - uBand;
  if (off <= 0.0) return 0.0;
  return (depth < uSharp ? min(1.0, off / uNearRange) : min(1.0, off / uFarRange) * uFarShare) * uMost;
}`;

const GATHER = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tColour;
uniform vec2 uPoint;
${BLUR}
void main() {
  float depth = depthAt(vUv);
  float own = blurOf(depth);
  vec3 sum = texture2D(tColour, vUv).rgb;
  float wide = own;
  float count = 1.0;
  float pace = max(1.0, uMost * uMost / (2.0 * float(${TAPS})));
  float radius = sqrt(pace);
  float turn = 0.0;
  for (int i = 0; i < ${TAPS}; i++) {
    if (radius >= uMost) break;
    vec2 at = vUv + vec2(cos(turn), sin(turn)) * uPoint * radius;
    float theirs = depthAt(at);
    float reach = blurOf(theirs);
    // what lies behind this point is blurred over it no wider than this point is blurred itself: a sharp wall takes nothing from the sky behind it
    if (theirs > depth) reach = min(reach, own * 2.0);
    float share = smoothstep(radius - 0.5, radius + 0.5, reach);
    sum += mix(sum / count, texture2D(tColour, at).rgb, share);
    wide += mix(wide / count, reach, share);
    count += 1.0;
    radius += pace / radius;
    turn += ${TURN};
  }
  gl_FragColor = vec4(sum / count, uMost > 0.0 ? wide / count / uMost : 0.0);
}`;

const LAY = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tColour;
uniform sampler2D tGathered;
${BLUR}
void main() {
  vec4 sharp = texture2D(tColour, vUv);
  vec4 soft = texture2D(tGathered, vUv);
  float own = uMost > 0.0 ? blurOf(depthAt(vUv)) / uMost : 0.0;
  float share = smoothstep(0.0, ${WHOLLY}, max(own, soft.a));
  gl_FragColor = vec4(mix(sharp.rgb, soft.rgb, share), 1.0);
  // (the curve of the new look, when the picture has one: the scene itself was drawn to the pass without it. with no curve this line is nothing)
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createLensPass(renderer: THREE.WebGLRenderer): LensPass {
  // a target that keeps colours as the scene counts them needs the float colours of the browser; without them there is no pass
  const able = renderer.capabilities.isWebGL2 !== false && (renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float"));
  if (!able) return { begin: () => false, end: () => {}, dispose: () => {} };

  const depth = new THREE.DepthTexture(1, 1);
  depth.type = THREE.UnsignedIntType;
  depth.minFilter = THREE.NearestFilter;
  depth.magFilter = THREE.NearestFilter;
  const picture = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: SAMPLES, depthTexture: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const gathered = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });

  const lensUniforms = () => ({
    tDepth: { value: depth },
    uNear: { value: 1 },
    uFar: { value: 1 },
    uSharp: { value: 0 },
    uBand: { value: 0 },
    uNearRange: { value: 1 },
    uFarRange: { value: 1 },
    uFarShare: { value: 1 },
    uMost: { value: 0 },
  });
  const gather = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: GATHER, uniforms: { ...lensUniforms(), tColour: { value: picture.texture }, uPoint: { value: new THREE.Vector2(1, 1) } }, depthTest: false, depthWrite: false });
  const lay = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: LAY, uniforms: { ...lensUniforms(), tColour: { value: picture.texture }, tGathered: { value: gathered.texture } }, depthTest: false, depthWrite: false });
  const sheet = new THREE.PlaneGeometry(2, 2);
  const mesh = new THREE.Mesh(sheet, gather);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new THREE.Vector2();
  const forward = new THREE.Vector3();
  const to = new THREE.Vector3();
  let width = 0;
  let height = 0;

  return {
    begin() {
      renderer.getDrawingBufferSize(size);
      if (size.x < 1 || size.y < 1) return false;
      if (size.x !== width || size.y !== height) {
        width = size.x;
        height = size.y;
        picture.setSize(width, height);
        gathered.setSize(Math.max(1, Math.round(width * GATHER_SHARE)), Math.max(1, Math.round(height * GATHER_SHARE)));
      }
      renderer.setRenderTarget(picture);
      return true;
    },
    end(camera, lens) {
      camera.getWorldDirection(forward);
      const sharp = to.set(lens.at[0], lens.at[1], lens.at[2]).sub(camera.position).dot(forward);
      const most = mostOf(lens, height);
      for (const material of [gather, lay]) {
        const u = material.uniforms;
        u.uNear.value = camera.near;
        u.uFar.value = camera.far;
        u.uSharp.value = sharp;
        u.uBand.value = lens.band;
        u.uNearRange.value = lens.near;
        u.uFarRange.value = lens.far;
        u.uFarShare.value = lens.farShare;
        u.uMost.value = most;
      }
      (gather.uniforms.uPoint.value as THREE.Vector2).set(1 / width, 1 / height);
      mesh.material = gather;
      renderer.setRenderTarget(gathered);
      renderer.render(scene, eye);
      mesh.material = lay;
      renderer.setRenderTarget(null);
      renderer.render(scene, eye);
    },
    dispose() {
      picture.dispose();
      gathered.dispose();
      depth.dispose();
      gather.dispose();
      lay.dispose();
      sheet.dispose();
    },
  };
}
