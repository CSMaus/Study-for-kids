import * as THREE from "three";

/**
 * the light of open fires on what stands round them, counted at the points of the things and not as lamps of the scene: a lamp is paid for by every stuff of the world, this only by the
 * stuffs that are given it. a fire is its place and how far it reaches (`w`); `power` is one for all of them and may flicker.
 */
export type Fires = { at: readonly THREE.Vector4[]; colour: THREE.Color; power: { value: number } };

/** how much of the light falls on a side that looks away from the fire */
const ROUND = 0.3;

/** the same stuff, lit by the fires too (what the stuff already does to its shader is kept) */
export function warmed<M extends THREE.MeshLambertMaterial>(material: M, fires: Fires): M {
  if (fires.at.length === 0) return material;
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.fireAt = { value: fires.at };
    shader.uniforms.fireColour = { value: fires.colour };
    shader.uniforms.firePower = fires.power;
    shader.vertexShader = `uniform vec4 fireAt[${fires.at.length}];\nvarying float vFire;\n${shader.vertexShader}`.replace(
      "#include <fog_vertex>",
      `#include <fog_vertex>
vec4 firePlace = vec4(transformed, 1.0);
vec3 fireFace = objectNormal;
#ifdef USE_INSTANCING
firePlace = instanceMatrix * firePlace;
fireFace = mat3(instanceMatrix) * fireFace;
#endif
firePlace = modelMatrix * firePlace;
fireFace = normalize(mat3(modelMatrix) * fireFace);
vFire = 0.0;
for (int i = 0; i < ${fires.at.length}; i++) {
  vec3 fireTo = fireAt[i].xyz - firePlace.xyz;
  float fireOff = length(fireTo);
  float fireNear = max(0.0, 1.0 - fireOff / fireAt[i].w);
  vFire += fireNear * fireNear * (${ROUND.toFixed(2)} + ${(1 - ROUND).toFixed(2)} * max(0.0, dot(fireFace, fireTo) / max(fireOff, 0.01)));
}`,
    );
    shader.fragmentShader = `uniform vec3 fireColour;\nuniform float firePower;\nvarying float vFire;\n${shader.fragmentShader}`.replace(
      "#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * fireColour * vFire * firePower;",
    );
  };
  material.customProgramCacheKey = () => `${key}|fires${fires.at.length}`;
  return material;
}
