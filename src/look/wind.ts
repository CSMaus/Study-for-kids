import * as THREE from "three";

/**
 * the same shape with no side of a triangle longer than `most` along x or y, so a cloth can bend: with points at its corners alone it swung as a board, and what is painted on it sank in it.
 * a side is always cut in its middle, whichever triangle asks, so no gap opens between two of them. what lies wholly before `from` along x (the pole) does not bend and is left as it was
 */
export function finer(g: THREE.BufferGeometry, most: number, from = -Infinity): THREE.BufferGeometry {
  const names = Object.keys(g.attributes);
  const values = names.map((name) => {
    const a = g.attributes[name];
    return Array.from({ length: a.count }, (_, i) => Array.from({ length: a.itemSize }, (_none, k) => a.getComponent(i, k)));
  });
  const place = values[names.indexOf("position")];
  const halves = new Map<string, number>();
  const between = (a: number, b: number): number => {
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    const had = halves.get(key);
    if (had !== undefined) return had;
    const made = place.length;
    for (const list of values) list.push(list[a].map((v, k) => (v + list[b][k]) / 2));
    halves.set(key, made);
    return made;
  };
  const long = (a: number, b: number): number => Math.max(Math.abs(place[a][0] - place[b][0]), Math.abs(place[a][1] - place[b][1]));
  const corners = Array.from({ length: g.index?.count ?? place.length }, (_, i) => g.index?.getX(i) ?? i);
  const left: [number, number, number][] = [];
  for (let i = 0; i < corners.length; i += 3) left.push([corners[i], corners[i + 1], corners[i + 2]]);
  const done: number[] = [];
  for (let t = left.pop(); t; t = left.pop()) {
    const sides = [long(t[0], t[1]), long(t[1], t[2]), long(t[2], t[0])];
    const k = sides.indexOf(Math.max(...sides));
    if (sides[k] <= most || t.every((p) => place[p][0] <= from)) {
      done.push(...t);
      continue;
    }
    const [a, b, c] = [t[k], t[(k + 1) % 3], t[(k + 2) % 3]];
    const middle = between(a, b);
    left.push([a, middle, c], [middle, b, c]);
  }
  const out = new THREE.BufferGeometry();
  names.forEach((name, n) => out.setAttribute(name, new THREE.Float32BufferAttribute(values[n].flat(), g.attributes[name].itemSize)));
  out.setIndex(done);
  return out;
}

/** a cloth on a pole that waves in the wind: how far it swings, how fast, how many waves lie along it. it begins at the pole (`from`, along x of the model) and swings the more the farther */
export type Cloth = { from: number; swing: number; rate: number; waves: number };

const glsl = (n: number): string => n.toFixed(3);
/** the stuff of flags: every point past the pole swings aside as the wave comes to it, each flag of a batch in its own time */
export function inWind<M extends THREE.Material>(material: M, time: { value: number }, cloth: Cloth): M {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.windTime = time;
    shader.vertexShader = `uniform float windTime;\n${shader.vertexShader}`.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
{
  float out_ = max(0.0, position.x - ${glsl(cloth.from)});
  float own = 0.0;
  #ifdef USE_INSTANCING
  own = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 1.3;
  #endif
  float wave = windTime * ${glsl(cloth.rate)} + own - position.x * ${glsl(cloth.waves)};
  transformed.z += out_ * ${glsl(cloth.swing)} * (sin(wave) + 0.4 * sin(wave * 1.7 + position.y * 2.0));
  transformed.y -= out_ * 0.05 * (1.0 + sin(wave * 0.6));
}`,
    );
  };
  material.customProgramCacheKey = () => `${key}|wind`;
  return material;
}
