import type * as THREE from "three";
import * as W from "@/world/palette";
import { qualityGiven } from "@/world/quality";
import { raw } from "../../kit/library";
import { PLATFORM_TOP, RIVER, RIVER_ZONE, ROOT } from "./data";
import * as P from "./palette";
import { MUSHROOM } from "./things";

/**
 * the light of the hall that no lamp gives (.local/tasks/hall-light.md): what glows in the hall lights what is round it, and what stands against something is darker where they meet.
 * it is counted in the stuff of a thing itself, after the lamps of three.js, and any lit stuff of three.js can be given it (`glowInto`): the soft earth and bark, the wood of the
 * boards and the poles, the painted things, the hero.
 *
 * the river lights with turquoise what is over it and beside it: the foot of a wall, the under side of a board, the legs of one who wades, a little of the vault; it breathes. the
 * lantern by the arch lights with amber what is within five blocks of it, the root one goes up by warms the platform. the veins of crystal and the dark of the joints are counted
 * once, when the hall is built (shade.ts), into a picture of the whole room in three ways: this stuff only reads it at the place of its face.
 */

/** the picture of a level of the hall: all of it, or without the map of shadows (the hero has the round shade under its feet then) */
export type HallQuality = "full" | "lite";
/** the level of the hall on a device that is not weak: the one place it is said */
export const HALL_QUALITY: HallQuality = "full";
/**
 * the level now: a device the game gave the low quality to (world/quality.ts: no grass that stands) has the light one. it is read each frame, so a change of the setting acts at
 * once
 */
export const hallQuality = (): HallQuality => (qualityGiven()?.blades === 0 ? "lite" : HALL_QUALITY);

/**
 * the dark of the joints: the picture of the room is read `off` blocks out of the face; how much of what is round that place is filled is nothing to the dark under `open` and all of
 * it at `shut`; a face is darker by `dark` at most
 */
export const JOINT = { off: 0.45, open: 0.17, shut: 0.52, dark: 0.45 } as const;
/**
 * what stands in the shadow of the beam (life.ts: the lamp of the beam throws it) has this much less of the light that is no lamp's and of the other lamps: three.js takes the shadow
 * off the beam's own light only, and a board in the beam is lit by much besides
 */
const SHADOW = { even: 0.7, lamps: 0.5 } as const;
/**
 * the air of the hall: what is far goes into its dark blue. nothing of it nearer than `from` blocks, then thicker by `thick` a block, and never more than `most` of it (a far wall
 * is still a wall). the water glows through it, and has `water` of it
 */
export const AIR = { from: 7, thick: 0.032, most: 0.62, water: 0.55 } as const;
/**
 * the curve every stuff of the hall is shown by (the hall is drawn straight to the screen, with no pass over it): the light is taken `gain` times, the bright has a soft shoulder
 * (what is `white` times the full light is the screen's white, and nothing under it is cut off flat), the dark is deeper (the power `toe`)
 */
export const TONE = { gain: 1.6, white: 2.2, toe: 1.1 } as const;
/** the air and the curve as a piece of a shader: `at` is the name of the place of the face in the hall, `air` of the colour of the air, `share` how much of the air this stuff has */
export const shown = (at: string, air: string, share: number): string => /* glsl */ `
{
  float hallAir = (1.0 - exp(-max(length(cameraPosition - ${at}) - ${glsl(AIR.from)}, 0.0) * ${glsl(AIR.thick)})) * ${glsl(AIR.most * share)};
  vec3 hallShown = mix(gl_FragColor.rgb, ${air}, hallAir) * ${glsl(TONE.gain)};
  hallShown = hallShown * (1.0 + hallShown / ${glsl(TONE.white * TONE.white)}) / (1.0 + hallShown);
  gl_FragColor.rgb = pow(hallShown, vec3(${glsl(TONE.toe)}));
}`;
/**
 * the river: how high over the water its light is on a wall (blocks), how far beyond its banks it goes, how much of it a face has that looks up, to the side and down (`faces`: the
 * share at up, and how much more at down), how much of it the vault has, how long its breath is (seconds) and how deep, how the breath goes along the river
 */
const RIVER_GLOW = { high: 4.5, beside: 2.5, faces: [0.52, 0.48], vault: 0.22, breath: 6, deep: 0.16, along: 0.35 } as const;
/** the lantern: where its light is (over its foot), how far it reaches, how far round a thing it goes, how strong it is */
const LANTERN = { high: 2, reach: 5.5, wrap: 0.45, strong: 1.1 } as const;
/** the root one goes up by: where its light is over the platform, how far it reaches, how strong */
const ROOT_GLOW = { high: 1.6, reach: 4.5, wrap: 0.5, strong: 0.36 } as const;
/** a vein of crystal: how strong its cold light is on the wall round it, and how deep its slow breath is */
const VEIN = { strong: 1.5, deep: 0.2 } as const;
const glsl = (n: number): string => n.toFixed(3);

/**
 * what the hall tells every stuff that has this light, each frame: whether the hero is in the hall (its stuff is the same everywhere: outside the hall it has none of this light),
 * the time of the hall, how bright the lantern and the root are, the picture of the room (shade.ts), where it begins and how big it is
 */
export const hallGlow: {
  hero: { value: number };
  time: { value: number };
  lantern: { value: number };
  root: { value: number };
  field: { value: THREE.Data3DTexture | null };
  from: { value: readonly [number, number, number] };
  size: { value: readonly [number, number, number] };
  /** something that throws a shadow has moved since the map of shadows was last made (a board, the railing): the one who draws the things says so, the one who has the lamp makes it anew */
  stale: boolean;
} = { hero: { value: 0 }, time: { value: 0 }, lantern: { value: 1 }, root: { value: 1 }, field: { value: null }, from: { value: [0, 0, 0] }, size: { value: [1, 1, 1] }, stale: true };

/** what of a group throws a shadow and has shadows on it: every thing of a lit stuff that is not clear (`still`: it only has them on it, as a wall has) */
export function shadowed(group: THREE.Object3D, still: readonly string[] = []): void {
  group.traverse((thing) => {
    const material = (thing as THREE.Mesh).material as THREE.Material | undefined;
    if (!material || Array.isArray(material) || material.transparent || !LIT_KINDS.includes(material.type)) return;
    thing.receiveShadow = true;
    thing.castShadow = !still.includes(thing.name);
  });
}
const LIT_KINDS: readonly string[] = ["MeshStandardMaterial", "MeshPhongMaterial", "MeshLambertMaterial"];

const ALWAYS = { value: 1 };
/** the colours as a stuff counts them: a stuff of the hall writes numbers as they are (`raw`), the hero's counts in the world's way (they are made linear) */
const colours = (linear: boolean): Record<string, { value: unknown }> => {
  const one = (hex: number): { value: THREE.Color } => ({ value: linear ? raw(hex).convertSRGBToLinear() : raw(hex) });
  return { uGlowRiver: one(P.RIVER_LIGHT), uGlowAmber: one(P.MUSHROOM.light), uGlowRoot: one(W.BLOCK_AMBER_LIGHT), uGlowVein: one(P.CRYSTAL_GLOW), uGlowAir: one(P.AIR) };
};
const SETS: { raw?: Record<string, { value: unknown }>; linear?: Record<string, { value: unknown }> } = {};

/**
 * what is asked of the light for one stuff: `field`, it reads the picture of the room (the dark of the joints, the veins); `river`, how much of the river's light it has (the soft
 * stuff has the river's light of its own already: softStuff.ts); `hero`, it is the hero's (its colours are the world's, and outside the hall it has nothing of this)
 */
export type GlowAsk = { field?: boolean; river?: number; hero?: boolean; shadow?: boolean };

/** the shadow of the beam on a stuff that does not count it itself (`shadow`): taken once more, for the light that is no lamp's and for the other lamps */
const SHADED = /* glsl */ `
#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
  if (receiveShadow) {
    float glowShadow = 1.0 - getShadow(spotShadowMap[0], spotLightShadows[0].shadowMapSize, spotLightShadows[0].shadowIntensity, spotLightShadows[0].shadowBias, spotLightShadows[0].shadowRadius, vSpotLightCoord[0]);
    reflectedLight.indirectDiffuse *= 1.0 - ${glsl(SHADOW.even)} * glowShadow;
    reflectedLight.directDiffuse *= 1.0 - ${glsl(SHADOW.lamps)} * glowShadow;
    reflectedLight.directSpecular *= 1.0 - glowShadow;
  }
#endif`;

const HEAD = (field: boolean): string => /* glsl */ `
varying vec3 vGlowAt;
varying vec3 vGlowN;
uniform float uGlowOn;
uniform float uGlowTime;
uniform float uGlowLantern;
uniform float uGlowRootLevel;
uniform float uGlowRiverShare;
uniform vec3 uGlowRiver;
uniform vec3 uGlowAmber;
uniform vec3 uGlowRoot;
uniform vec3 uGlowVein;
uniform vec3 uGlowAir;${field ? "\nuniform sampler3D uGlowField;\nuniform vec3 uGlowFrom;\nuniform vec3 uGlowSize;" : ""}`;

const BODY = (field: boolean, shadow: boolean): string => /* glsl */ `
{
  vec3 glowN = normalize(vGlowN);
  vec3 glowAdd = vec3(0.0);${shadow ? SHADED : ""}
  ${
    field
      ? `vec2 glowField = texture(uGlowField, (vGlowAt + glowN * ${glsl(JOINT.off)} - uGlowFrom) / uGlowSize).rg;
  float glowOpen = 1.0 - ${glsl(JOINT.dark)} * smoothstep(${glsl(JOINT.open)}, ${glsl(JOINT.shut)}, glowField.r);
  reflectedLight.directDiffuse *= glowOpen;
  reflectedLight.indirectDiffuse *= glowOpen;
  reflectedLight.directSpecular *= glowOpen;
  reflectedLight.indirectSpecular *= glowOpen;
  glowAdd += uGlowVein * (glowField.g * ${glsl(VEIN.strong)} * (1.0 - ${glsl(VEIN.deep)} * (0.5 + 0.5 * sin(uGlowTime * 1.2 + vGlowAt.y * 0.9 + vGlowAt.x * 0.4))));`
      : ""
  }
  float glowBeside = 1.0 - smoothstep(0.0, ${glsl(RIVER_GLOW.beside)}, max(${glsl(RIVER_ZONE.z0)} - vGlowAt.z, vGlowAt.z - ${glsl(RIVER_ZONE.z1)}));
  float glowLow = 1.0 - smoothstep(0.0, ${glsl(RIVER_GLOW.high)}, vGlowAt.y - ${glsl(RIVER.top)});
  float glowBreath = 1.0 - ${glsl(RIVER_GLOW.deep)} * (0.5 + 0.5 * sin(uGlowTime * ${glsl((Math.PI * 2) / RIVER_GLOW.breath)} + vGlowAt.x * ${glsl(RIVER_GLOW.along)}));
  glowAdd += uGlowRiver * (uGlowRiverShare * glowBeside * glowBreath * (${glsl(RIVER_GLOW.faces[0])} - ${glsl(RIVER_GLOW.faces[1])} * glowN.y) * (glowLow * glowLow + ${glsl(RIVER_GLOW.vault)} * max(-glowN.y, 0.0)));
  vec3 glowTo = vec3(${glsl(MUSHROOM.x)}, ${glsl(LANTERN.high)}, ${glsl(MUSHROOM.z)}) - vGlowAt;
  float glowNear = 1.0 - smoothstep(0.0, ${glsl(LANTERN.reach)}, length(glowTo));
  glowAdd += uGlowAmber * (uGlowLantern * ${glsl(LANTERN.strong)} * glowNear * glowNear * max((dot(glowN, normalize(glowTo)) + ${glsl(LANTERN.wrap)}) / ${glsl(1 + LANTERN.wrap)}, 0.0));
  glowTo = vec3(${glsl(ROOT.x)}, ${glsl(PLATFORM_TOP + ROOT_GLOW.high)}, ${glsl(ROOT.z)}) - vGlowAt;
  glowNear = 1.0 - smoothstep(0.0, ${glsl(ROOT_GLOW.reach)}, length(glowTo));
  glowAdd += uGlowRoot * (uGlowRootLevel * ${glsl(ROOT_GLOW.strong)} * glowNear * glowNear * max((dot(glowN, normalize(glowTo)) + ${glsl(ROOT_GLOW.wrap)}) / ${glsl(1 + ROOT_GLOW.wrap)}, 0.0));
  reflectedLight.directDiffuse += glowAdd * diffuseColor.rgb * uGlowOn;
}`;

/** gives a lit stuff of three.js (phong, lambert, standard) the light of the hall; what the stuff itself puts into its shader stays, and is put in first */
export function glowInto<M extends THREE.Material>(material: M, ask: GlowAsk = {}): M {
  const field = ask.field ?? !ask.hero;
  // (the name of the program the stuff had till now is taken before its shader is wrapped: three.js names a stuff with no name of its own by the text of what it puts in)
  const [before, keyBefore] = [material.onBeforeCompile, material.customProgramCacheKey.call(material)];
  const linear = ask.hero === true;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    const set = linear ? (SETS.linear ??= colours(true)) : (SETS.raw ??= colours(false));
    Object.assign(shader.uniforms, set, {
      uGlowOn: ask.hero ? hallGlow.hero : ALWAYS,
      uGlowTime: hallGlow.time,
      uGlowLantern: hallGlow.lantern,
      uGlowRootLevel: hallGlow.root,
      uGlowRiverShare: { value: ask.river ?? 1 },
    });
    if (field) Object.assign(shader.uniforms, { uGlowField: hallGlow.field, uGlowFrom: hallGlow.from, uGlowSize: hallGlow.size });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGlowAt;\nvarying vec3 vGlowN;")
      .replace("#include <project_vertex>", "#include <project_vertex>\n  vGlowAt = (modelMatrix * vec4(transformed, 1.0)).xyz;\n  vGlowN = normalize(mat3(modelMatrix) * objectNormal);");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>${HEAD(field)}`).replace("#include <aomap_fragment>", `${BODY(field, ask.shadow === true)}\n#include <aomap_fragment>`);
    // (the air and the curve of the hall: the hero is the same in every place, and has its own way to the screen: walk/heroBody.ts)
    if (!linear) shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `#include <opaque_fragment>${shown("vGlowAt", "uGlowAir", 1)}`);
  };
  material.customProgramCacheKey = () => `${keyBefore}-glow-${field ? "field" : "bare"}-${linear ? "hero" : "hall"}-${ask.shadow ? "shaded" : "plain"}`;
  return material;
}
