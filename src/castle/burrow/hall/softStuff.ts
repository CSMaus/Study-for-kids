import type * as THREE from "three";
import { raw } from "../../kit/library";
import { BEAM_SPOT, RIVER, RIVER_ZONE } from "./data";
import { glowInto } from "./glow";
import * as P from "./palette";
import { PATHS } from "./pebbles";
import { SOFT_BLOCKS, SOFT_RELIEF, SOFT_UNIT, softMaps, type HallSoft } from "./softHall";

/**
 * the stuff of every face of the hall that has a soft sheet (softHall.ts): the sheet's colour, its relief and how matt it is, lit as the sample page the owner said yes to lights
 * it (.local/textures/show.ts, «пещера»): a turquoise light from below and a warm one from above, so every stone of a wall has a turquoise under side and a warm upper one, and a
 * dark side between them. the lamps of three.js light it too (the beam, the root one goes up by, the lantern), its even light is turned down.
 *
 * the turquoise light is the river, and it is no lamp of three.js: it is counted here, from a point of the river across from the face and half way along to the eye, so a glint
 * on a stone goes along with the one who walks. the warm light is what the slit of the vault lets in, scattered: it has a way and no place, and by night it is silver and weaker
 */

/** the relief of the hall's sheets: one for all */
const RELIEF = SOFT_RELIEF;
/**
 * the light: how much of the even light of the lamps of three.js is left (`fill`), how strong the river's light is on a face turned to it (`river`), its glint (`glint`) and how
 * fast it fades with the distance (`fade`), how strong the warm light from above is (`warm`), how far round a stone it goes (`wrap`: a face that stands has a little of it), how much of it a floor has (`floor`) and by night (`night`, of that); the river's light is taken `low` over the water
 * for a wall (so it comes from below) and `high` for a floor (so it comes over the bank's edge); how sharp a glint is on the mattest and on the smoothest place
 */
const LIGHT = { fill: 0.7, river: 0.85, glint: 1.4, fade: 0.007, warm: 1.15, wrap: 0.3, floor: 0.4, night: 0.5, low: 0.3, high: 3, sharp: [6, 70] } as const;
/** far from the beam the warm light is weak: `least` of it is everywhere, the rest fades with the square of the distance from the patch of the beam (by `fade`) */
const WARM_FAR = { least: 0.14, fade: 0.05 } as const;
/**
 * the light that goes along the walls and draws their shape (no lamp: it has a way and no place). the cold one is the river's and goes up the walls: a face has it by how much it
 * looks down (none at `faces[0]` of looking down, all of it at `faces[1]`), so the under side of a bed's step, of a swell, of a stone is turquoise and a face that stands has
 * a little of it, by its fine relief; it is weaker with the square of the height over the water (`up` a block) and by `aside` a block away from the river, and comes to the far walls as a faint light. the warm one is the slit's and
 * comes down: a face has it by how much it looks up (`tops`), a floor has none of it (a floor is a face that looks up more than `floor`)
 */
const SKIM = { cold: 2, faces: [-0.2, 0.62], up: 0.12, aside: 0.05, warm: 0.9, tops: [0.08, 0.7], floor: 0.9 } as const;
/** the way the warm light comes from: from above, a little from the east and the south, where the slit is */
const WARM_WAY = [0.22, 1, 0.16] as const;
/**
 * the twin of a sheet (the same earth out of another seed) lies over it by a slow wave of the place in the hall: where the wave is high the twin is seen, and at the edge of the
 * wave the higher of the two wins, so a stone of either is whole. `sway`: how far the wave goes over the difference of two heights, `edge`: how wide the change is (in height);
 * the twin is laid from another place of its sheet
 */
const TWIN = { sway: 0.9, edge: 0.06, from: [0.37, 0.61] } as const;
/** the wet earth of a bank at the water: within `wet` blocks of it (from all of it to none), its edge wavy, and not higher than `high` */
const WET = { wet: [1, 1.7], high: 2 } as const;
/** over the water the earth of a wall is damp `reach` blocks up: darker by `dark`, and as smooth as `rough` says */
const DAMP = { reach: 1.5, dark: 0.4, rough: 0.3 } as const;
/** how much of the river's light of every stuff of the hall (glow.ts) this stuff has: it has the river's light of its own too */
const GLOW_RIVER = 0.45;
/** what stands in the beam's shadow (life.ts: the lamp of the beam throws it) has this much less of the warm light of the slit, and this much less of the even light */
const SHADOW = { warm: 0.85, even: 0.45 } as const;
const glsl = (n: number): string => n.toFixed(3);

const PARTS = {
  wet: /* glsl */ `
  float hallEdge = min(abs(vHallAt.z - uRiver.x), abs(vHallAt.z - uRiver.y)) + sin(vHallAt.x * 1.9) * 0.18 + sin(vHallAt.x * 5.3 + 1.7) * 0.07;
  float hallOver = (1.0 - smoothstep(${glsl(WET.wet[0])}, ${glsl(WET.wet[1])}, hallEdge)) * step(vHallAt.y, ${glsl(WET.high)});
  sampledDiffuseColor = mix(sampledDiffuseColor, texture2D(uOverMap, vMapUv), hallOver);
  hallRelief = mix(hallRelief, texture2D(uOverNormal, vNormalMapUv), hallOver);`,
  damp: /* glsl */ `
  float hallDamp = vHallAt.z > uRiver.x && vHallAt.z < uRiver.y ? 1.0 - clamp((vHallAt.y - uRiver.z) / ${glsl(DAMP.reach)}, 0.0, 1.0) : 0.0;
  sampledDiffuseColor.rgb *= 1.0 - ${glsl(DAMP.dark)} * hallDamp;
  sampledDiffuseColor.a = mix(sampledDiffuseColor.a, ${glsl(DAMP.rough)}, hallDamp);`,
  twin: /* glsl */ `
  vec4 hallTwin = texture2D(uTwinMap, vHallTwinUv);
  vec4 hallTwinRelief = texture2D(uTwinNormal, vHallTwinUv);
  float hallWhich = sin(dot(vHallAt, vec3(0.61, 0.47, 0.53)) + 1.7 * sin(dot(vHallAt, vec3(-0.23, 0.31, 0.29))));
  float hallPick = smoothstep(-${glsl(TWIN.edge)}, ${glsl(TWIN.edge)}, hallTwinRelief.a - hallRelief.a + hallWhich * ${glsl(TWIN.sway)});
  sampledDiffuseColor = mix(sampledDiffuseColor, hallTwin, hallPick);
  hallRelief = mix(hallRelief, hallTwinRelief, hallPick);`,
} as const;

/** a trodden path of a bank (pebbles.ts, `PATHS`): darker by `dark` and its relief weaker by `smooth`, its edge `edge` wide and a little wavy */
const PATH = { dark: 0.2, smooth: 0.7, edge: 0.7, wave: 0.15 } as const;
/** the paths as a piece of the stuff of a bank: how far a place is from the nearest of them, and what a path does to its colour and its relief */
const pathPart = (): string => {
  const far = PATHS.map((p) => {
    const [dx, dz] = [p.to[0] - p.from[0], p.to[1] - p.from[1]];
    const from = `vec2(${glsl(p.from[0])}, ${glsl(p.from[1])})`;
    const way = `vec2(${glsl(dx)}, ${glsl(dz)})`;
    return `length(vHallAt.xz - ${from} - ${way} * clamp(dot(vHallAt.xz - ${from}, ${way}) / ${glsl(dx * dx + dz * dz)}, 0.0, 1.0)) - ${glsl(p.half)}`;
  });
  return /* glsl */ `
  float hallPathFar = min(${far.join(", ")}) + sin(vHallAt.x * 2.3 + vHallAt.z * 1.7) * ${glsl(PATH.wave)};
  float hallPath = 1.0 - smoothstep(0.0, ${glsl(PATH.edge)}, hallPathFar);
  sampledDiffuseColor.rgb *= 1.0 - ${glsl(PATH.dark)} * hallPath;
  hallRelief.xy = mix(hallRelief.xy, vec2(0.5), ${glsl(PATH.smooth)} * hallPath);`;
};

/** the two lights of the hall that are no lamps, counted after the lamps of three.js */
const LIT = /* glsl */ `
{
  // (the shadow of the beam is taken once more for the lights that are no lamps: with no map of shadows there is none)
  float hallShadow = 1.0;
#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
  if (receiveShadow) hallShadow = getShadow(spotShadowMap[0], spotLightShadows[0].shadowMapSize, spotLightShadows[0].shadowIntensity, spotLightShadows[0].shadowBias, spotLightShadows[0].shadowRadius, vSpotLightCoord[0]);
#endif
  reflectedLight.indirectDiffuse *= ${glsl(LIGHT.fill)} * (1.0 - ${glsl(SHADOW.even)} * (1.0 - hallShadow));
  vec3 hallUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float hallFloor = step(0.7, dot(hallFace, hallUp));
  vec3 riverAt = vec3(mix(vHallAt.x, cameraPosition.x, 0.5), uRiver.z + mix(${glsl(LIGHT.low)}, ${glsl(LIGHT.high)}, hallFloor), clamp(vHallAt.z, uRiver.x + 3.0, uRiver.y - 3.0));
  vec3 toRiver = riverAt - vHallAt;
  float riverNear = 1.0 / (1.0 + dot(toRiver, toRiver) * ${glsl(LIGHT.fade)});
  vec3 riverDir = normalize((viewMatrix * vec4(toRiver, 0.0)).xyz);
  float riverFaces = max(dot(normal, riverDir), 0.0);
  float hallGloss = 1.0 - roughnessFactor;
  float riverGlint = pow(max(dot(normal, normalize(riverDir + normalize(vViewPosition))), 0.0), mix(${glsl(LIGHT.sharp[0])}, ${glsl(LIGHT.sharp[1])}, hallGloss)) * hallGloss * step(0.0001, riverFaces);
  reflectedLight.directSpecular += uRiverColour * (riverGlint * riverNear * ${glsl(LIGHT.glint)});
  reflectedLight.directDiffuse += uRiverColour * material.diffuseColor * (riverFaces * riverNear * ${glsl(LIGHT.river)});
  vec3 warmDir = normalize((viewMatrix * vec4(uWarmWay, 0.0)).xyz);
  // (a floor looks straight at it and would be all light: it has a share of it, and its stones are lit by the river over the bank's edge)
  // (the warm light is the slit's: it is strong round the beam and all but gone far from it, where the hall is dark)
  vec2 hallFromBeam = vHallAt.xz - vec2(${glsl((BEAM_SPOT.x0 + BEAM_SPOT.x1) / 2)}, ${glsl((BEAM_SPOT.z0 + BEAM_SPOT.z1) / 2)});
  float hallByBeam = ${glsl(WARM_FAR.least)} + ${glsl(1 - WARM_FAR.least)} / (1.0 + dot(hallFromBeam, hallFromBeam) * ${glsl(WARM_FAR.fade)});
  reflectedLight.directDiffuse += uWarm * material.diffuseColor * (hallByBeam * max((dot(normal, warmDir) + ${glsl(LIGHT.wrap)}) / (1.0 + ${glsl(LIGHT.wrap)}), 0.0) * mix(1.0, ${glsl(LIGHT.floor)}, hallFloor) * (1.0 - ${glsl(SHADOW.warm)} * (1.0 - hallShadow)));
  // the light along the walls (SKIM): the river's goes up them, the slit's comes down them; a face has them by the way it looks, with its relief
  float skimUp = dot(normal, hallUp);
  float skimAside = max(max(uRiver.x - vHallAt.z, vHallAt.z - uRiver.y), 0.0);
  float skimHigh = max(vHallAt.y - uRiver.z, 0.0) * ${glsl(SKIM.up)};
  float skimNear = 1.0 / ((1.0 + skimHigh * skimHigh) * (1.0 + skimAside * ${glsl(SKIM.aside)}));
  reflectedLight.directDiffuse += uRiverColour * material.diffuseColor * (smoothstep(${glsl(SKIM.faces[0])}, ${glsl(SKIM.faces[1])}, -skimUp) * skimNear * ${glsl(SKIM.cold)});
  reflectedLight.directDiffuse += uWarm * material.diffuseColor * (smoothstep(${glsl(SKIM.tops[0])}, ${glsl(SKIM.tops[1])}, skimUp) * (1.0 - step(${glsl(SKIM.floor)}, dot(hallFace, hallUp))) * ${glsl(SKIM.warm)} * (1.0 - ${glsl(SHADOW.warm)} * (1.0 - hallShadow)));
}`;

/** a stone of a wall (stones.ts): how matt it is, and its fine grain: so many grains to a block (a fine one and a broad one), and how much lighter and darker a grain is */
const STONE = { rough: 0.82, fine: 23, broad: 6.5, deep: 0.3 } as const;
/** a grain with no sheet: by the place in the hall, so a cut face of a stone has it whichever way it looks */
const GRAIN = /* glsl */ `
float hallHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float hallGrain(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hallHash(i), hallHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hallHash(i + vec3(0.0, 1.0, 0.0)), hallHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(hallHash(i + vec3(0.0, 0.0, 1.0)), hallHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hallHash(i + vec3(0.0, 1.0, 1.0)), hallHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z);
}`;

/**
 * the wood that is a shape (wood.ts, tubes.ts): how much the tint of the bark of a root is lifted (`bark`), how matt the wood is; and the one or two plain veins of a board: so many to a block across it, how far one sways and over what length,
 * half its width, how much darker it is
 */
const WOOD = { bark: 1.4, rough: 0.86, veins: 1.6, sway: 0.05, swayLong: 1.3, half: 0.035, dark: 0.16 } as const;

type Three = typeof THREE;
type Keep = <T extends { dispose(): void }>(thing: T) => T;
/** the lights of the soft stuff: `night` sets how much of the night is above (0 the day, 1 the night) */
export type SoftLights = { uniforms: Record<string, { value: unknown }>; night(share: number): void };

export function softLights(three: Three): SoftLights {
  const [day, night] = [raw(P.LIGHT.beamDay), raw(P.LIGHT.beamNight)];
  const warm = { value: day.clone().multiplyScalar(LIGHT.warm) };
  return {
    uniforms: {
      uRiver: { value: new three.Vector3(RIVER_ZONE.z0, RIVER_ZONE.z1, RIVER.top) },
      uRiverColour: { value: raw(P.WATER.bright) },
      uWarm: warm,
      uWarmWay: { value: new three.Vector3(...WARM_WAY).normalize() },
    },
    night(share) {
      warm.value.copy(day).lerp(night, share).multiplyScalar(LIGHT.warm * (1 - (1 - LIGHT.night) * share));
    },
  };
}

/**
 * the stuff of a face: `twin`, the same earth out of another seed laid over it; `wet`, the wet earth laid over it at the water (a bank); `damp`, it is damp over the water (a
 * wall); `tone`, it gives back this share of the light; `cut`, its shape is cut and not smooth (the relief of the walls and the vault)
 */
export type SoftAsk = { vertexColors?: boolean; twin?: HallSoft; wet?: HallSoft; damp?: boolean; tone?: number; cut?: boolean; path?: boolean };

export function softStuff(three: Three, keep: Keep, lights: SoftLights, kind: HallSoft, ask: SoftAsk = {}): THREE.MeshStandardMaterial {
  const maps = softMaps(three, kind, keep);
  const material = keep(new three.MeshStandardMaterial({ map: maps.map, normalMap: maps.normalMap, normalScale: new three.Vector2(RELIEF, RELIEF), roughness: 1, metalness: 0, vertexColors: ask.vertexColors ?? false }));
  if (ask.tone !== undefined) material.color.setScalar(ask.tone);
  // (`cut`: every piece of the shape looks its own way, so the edge of a step of the earth is a sharp break and no soft pillow)
  material.flatShading = ask.cut === true;
  const twin = ask.twin ? { maps: softMaps(three, ask.twin, keep), scale: SOFT_UNIT / SOFT_BLOCKS[ask.twin] } : null;
  const wet = ask.wet ? softMaps(three, ask.wet, keep) : null;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lights.uniforms);
    if (twin) Object.assign(shader.uniforms, { uTwinMap: { value: twin.maps.map }, uTwinNormal: { value: twin.maps.normalMap } });
    if (wet) Object.assign(shader.uniforms, { uOverMap: { value: wet.map }, uOverNormal: { value: wet.normalMap } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vHallAt;${twin ? "\nvarying vec2 vHallTwinUv;" : ""}`)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>\nvHallAt = (modelMatrix * vec4(transformed, 1.0)).xyz;${twin ? `\nvHallTwinUv = uv * ${glsl(twin.scale)} + vec2(${glsl(TWIN.from[0])}, ${glsl(TWIN.from[1])});` : ""}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec3 vHallAt;\nuniform vec3 uRiver;\nuniform vec3 uRiverColour;\nuniform vec3 uWarm;\nuniform vec3 uWarmWay;${twin ? "\nuniform sampler2D uTwinMap;\nuniform sampler2D uTwinNormal;\nvarying vec2 vHallTwinUv;" : ""}${wet ? "\nuniform sampler2D uOverMap;\nuniform sampler2D uOverNormal;" : ""}`,
      )
      // (the colour and the relief of a place are taken together: where two sheets lie over one another, both are of the one that is seen there)
      .replace(
        "#include <map_fragment>",
        `vec4 sampledDiffuseColor = texture2D(map, vMapUv);\n  vec4 hallRelief = texture2D(normalMap, vNormalMapUv);${twin ? PARTS.twin : ""}${wet ? PARTS.wet : ""}${ask.damp ? PARTS.damp : ""}${ask.path ? pathPart() : ""}\n  diffuseColor.rgb *= sampledDiffuseColor.rgb;`,
      )
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = roughness * sampledDiffuseColor.a;")
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n  vec3 hallFace = normal;")
      .replace("#include <normal_fragment_maps>", "vec3 hallBump = hallRelief.xyz * 2.0 - 1.0;\n  hallBump.xy *= normalScale;\n  normal = normalize(tbn * hallBump);")
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\n${LIT}`);
  };
  // (three.js takes two stuffs with one text of `onBeforeCompile` for one program: each kind of this stuff says which it is)
  material.customProgramCacheKey = () => `hall-soft-${ask.twin ?? "one"}-${ask.wet ?? "dry"}-${ask.damp ? "damp" : "plain"}-${ask.cut ? "cut" : "smooth"}-${ask.path ? "path" : "bare"}`;
  // the dark of the joints and the light of what glows (glow.ts): the river's own light is counted above, so of the one there it has a share
  return glowInto(material, { river: GLOW_RIVER });
}

/**
 * the stuff of the wood that is a shape (the roots, the swelling sides of the great roots, the boards of a deck): no sheet and no grain. it is one clean colour, each corner
 * with its tone (soft from the back of a swell to a fold), lit as the earth is; `veins`: a board has a plain darker vein or two along it (its `uv` is its place along and across
 * its fibres, in blocks)
 */
export function woodStuff(three: Three, keep: Keep, lights: SoftLights, colour: number, veins = false, bark: THREE.Texture | null = null): THREE.MeshStandardMaterial {
  const material = keep(new three.MeshStandardMaterial({ color: raw(colour), vertexColors: true, roughness: WOOD.rough, metalness: 0, map: bark }));
  // (`bark`: the roots have a painted sheet of bark, bark.ts; `colour` is then the tint the sheet is seen through, lifted by `WOOD.bark` so the cold light of the hall leaves it warm)
  if (bark) material.color.multiplyScalar(WOOD.bark);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lights.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vHallAt;\nvarying vec2 vHallLay;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHallAt = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvHallLay = uv;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vHallAt;\nvarying vec2 vHallLay;\nuniform vec3 uRiver;\nuniform vec3 uRiverColour;\nuniform vec3 uWarm;\nuniform vec3 uWarmWay;")
      .replace(
        "#include <map_fragment>",
        veins
          ? `float hallVein = abs(fract(vHallLay.y * ${glsl(WOOD.veins)} + ${glsl(WOOD.sway)} * sin(vHallLay.x * ${glsl(WOOD.swayLong)})) - 0.5);\n  diffuseColor.rgb *= 1.0 - ${glsl(WOOD.dark)} * (1.0 - smoothstep(0.0, ${glsl(WOOD.half)}, hallVein));`
          : bark
            ? "diffuseColor.rgb *= texture2D(map, vMapUv).rgb;"
            : "",
      )
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n  vec3 hallFace = normal;")
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\n${LIT}`);
  };
  material.customProgramCacheKey = () => `hall-wood-${veins ? "veined" : bark ? "bark" : "plain"}`;
  return glowInto(material, { river: GLOW_RIVER });
}

/**
 * the stuff of the stones of the walls (stones.ts): no sheet at all. a stone is its cut shape, each corner with its tone; this gives it only a fine grain, and the same lights as
 * the earth it lies in has (the river from below, the slit from above, what glows, the dark of the joints, the shadow of the beam)
 */
export function stoneStuff(three: Three, keep: Keep, lights: SoftLights): THREE.MeshStandardMaterial {
  const material = keep(new three.MeshStandardMaterial({ vertexColors: true, roughness: STONE.rough, metalness: 0 }));
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lights.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vHallAt;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHallAt = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vHallAt;\nuniform vec3 uRiver;\nuniform vec3 uRiverColour;\nuniform vec3 uWarm;\nuniform vec3 uWarmWay;${GRAIN}`)
      .replace(
        "#include <map_fragment>",
        `diffuseColor.rgb *= 1.0 + ${glsl(STONE.deep)} * (0.6 * hallGrain(vHallAt * ${glsl(STONE.fine)}) + 0.4 * hallGrain(vHallAt * ${glsl(STONE.broad)}) - 0.5);`,
      )
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n  vec3 hallFace = normal;")
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\n${LIT}`);
  };
  material.customProgramCacheKey = () => "hall-stone";
  return glowInto(material, { river: GLOW_RIVER });
}
