import type * as THREE from "three";

/**
 * a thing so large that it is seen from the far side of the world (the mountain of the dragons and all that stands on it) would go white in the haze long before the mountains painted behind
 * it, which the haze takes as if they stood `CLEAR` of their way off (world/farView.ts, BACK_LOOK.haze). a stuff given this is taken by the haze as they are
 */
const CLEAR = 0.3;
const given = new WeakSet<THREE.Material>();

export function clearOfHaze<M extends THREE.Material>(material: M): M {
  // (a stuff of a model is one for ever: it is given this once, however often the world is made)
  if (given.has(material)) return material;
  given.add(material);
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace("#include <fog_vertex>", `#include <fog_vertex>\n#ifdef USE_FOG\nvFogDepth *= ${CLEAR.toFixed(2)};\n#endif`);
  };
  material.customProgramCacheKey = () => `${key}|clear`;
  return material;
}
