import type * as THREE from "three";
import type { Tick } from "@/world/guest";
import { ch } from "../../kit/color";
import type { Live } from "../../types";
import * as C from "./palette";

/**
 * the jewel in the top of the throne's back: a cut blue diamond in a gold setting, drawn as an octagon with a raised table, each facet a colour of its own,
 * with a soft halo behind it and a spark over it. it breathes and the spark twinkles; in the evening it shines more. it is moved by the frame the kit gives a
 * thing of a room's own (types.ts, `Live`): the world's time and the number of the evening, and it stands when the clock stands. it frees what it made when
 * the room goes.
 */

const SPRITE_SIZE = 64;
const HALF = SPRITE_SIZE / 2;
/** the half-width of the octagon, its half-height, and the size of the corner that is cut off it; the table is this much smaller and this high */
const OCT = { a: 0.17, b: 0.23, corner: 0.07, table: 0.46, rise: 0.085 } as const;
/** where the spark and the halo stand in front of the back of the throne, and how large they begin */
const HALO_SIZE = 1.3;
const SPARK_SIZE = 0.5;
const HALO_OPACITY = 0.3;
const SPARK_SPIN = 0.25;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** the bytes of a sprite 64 across: for each point, a colour and an opacity */
function bytesOf(paint: (x: number, y: number) => readonly [number, number, number, number]): Uint8Array {
  const out = new Uint8Array(SPRITE_SIZE * SPRITE_SIZE * 4);
  for (let y = 0; y < SPRITE_SIZE; y++) {
    for (let x = 0; x < SPRITE_SIZE; x++) {
      const [r, g, b, a] = paint(x, y);
      out.set([Math.round(r), Math.round(g), Math.round(b), Math.round(a * 255)], (y * SPRITE_SIZE + x) * 4);
    }
  }
  return out;
}

/** the halo: a blue glow that is strongest at the middle and goes to nothing at the edge */
function haloBytes(): Uint8Array {
  const stops = C.GEM_HALO.map((s) => ({ at: s.at, rgb: ch(s.color), alpha: s.alpha }));
  return bytesOf((x, y) => {
    const t = clamp01(Math.hypot(x + 0.5 - HALF, y + 0.5 - HALF) / HALF);
    let i = 0;
    while (i < stops.length - 2 && t > stops[i + 1].at) i++;
    const from = stops[i];
    const to = stops[i + 1];
    const k = clamp01((t - from.at) / (to.at - from.at));
    return [from.rgb[0] + (to.rgb[0] - from.rgb[0]) * k, from.rgb[1] + (to.rgb[1] - from.rgb[1]) * k, from.rgb[2] + (to.rgb[2] - from.rgb[2]) * k, from.alpha + (to.alpha - from.alpha) * k];
  });
}

/** the spark: two thin lines that cross, bright at their meeting and gone at their ends, and a round white heart */
function sparkBytes(): Uint8Array {
  const core = ch(C.GEM_SPARK.core);
  const edge = ch(C.GEM_SPARK.edge);
  const heart = 9;
  const reach = 30;
  const line = (across: number, along: number): number => clamp01(2 - Math.abs(across - HALF)) * clamp01(1 - Math.abs(along - HALF) / reach);
  return bytesOf((x, y) => {
    const cx = x + 0.5;
    const cy = y + 0.5;
    const bar = Math.max(line(cx, cy), line(cy, cx));
    const t = clamp01(Math.hypot(cx - HALF, cy - HALF) / heart);
    const blob = 1 - t;
    const a = blob + bar * (1 - blob);
    // the heart runs from white to its pale blue edge; the lines are white; the two are laid one over the other
    const mixed = (k: number): number => (a > 0 ? (((core[k] * (1 - t) + edge[k] * t) * blob) + core[k] * bar * (1 - blob)) / a : core[k]);
    return [mixed(0), mixed(1), mixed(2), a];
  });
}

/** the jewel with its halo and its spark, standing at (x, y, z) in the room */
export function makeGem(T: typeof THREE, x: number, y: number, z: number, haloAt: number, sparkAt: readonly [number, number, number]): Live {
  const group = new T.Group();
  const raw = (hex: number): THREE.Color => new T.Color().setHex(hex, T.LinearSRGBColorSpace);
  const { a, b, corner, table, rise } = OCT;
  const rim: readonly (readonly [number, number])[] = [[a, -(b - corner)], [a, b - corner], [a - corner, b], [-(a - corner), b], [-a, b - corner], [-a, -(b - corner)], [-(a - corner), -b], [a - corner, -b]];
  const positions: number[] = [];
  const colours: number[] = [];
  const triangle = (p: readonly number[], q: readonly number[], r: readonly number[], hex: number): void => {
    const c = raw(hex);
    for (const v of [p, q, r]) {
      positions.push(v[0], v[1], v[2]);
      colours.push(c.r, c.g, c.b);
    }
  };
  for (let n = 0; n < rim.length; n++) {
    const m = (n + 1) % rim.length;
    const o0 = [rim[n][0], rim[n][1], 0];
    const o1 = [rim[m][0], rim[m][1], 0];
    const t0 = [rim[n][0] * table, rim[n][1] * table, rise];
    const t1 = [rim[m][0] * table, rim[m][1] * table, rise];
    triangle(o0, o1, t1, C.GEM_FACETS[n]);
    triangle(o0, t1, t0, C.GEM_FACETS[n]);
    triangle([0, 0, rise], t0, t1, C.GEM_TOP[n % 2]);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  const material = new T.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 240, specular: raw(C.GEM_SPECULAR), emissive: raw(C.GEM_SHINE), emissiveIntensity: 0.3 });
  const gem = new T.Mesh(geometry, material);
  gem.position.set(x, y, z);
  group.add(gem);

  const sprite = (bytes: Uint8Array, size: number): THREE.Sprite => {
    const map = new T.DataTexture(bytes, SPRITE_SIZE, SPRITE_SIZE, T.RGBAFormat);
    map.magFilter = T.LinearFilter;
    map.minFilter = T.LinearFilter;
    map.needsUpdate = true;
    const s = new T.Sprite(new T.SpriteMaterial({ map, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: HALO_OPACITY }));
    s.scale.set(size, size, 1);
    group.add(s);
    return s;
  };
  const halo = sprite(haloBytes(), HALO_SIZE);
  halo.position.set(x, y, haloAt);
  const spark = sprite(sparkBytes(), SPARK_SIZE);
  spark.position.set(sparkAt[0], sparkAt[1], sparkAt[2]);

  // the jewel breathes, the spark twinkles and turns, and in the evening both shine more. the time is the world's clock, which stands when the story stands
  // or the motion is to be less; the evening is the number the world gives
  let clock = 0;
  const frame = (tick: Tick): boolean => {
    // when the clock stands or the motion is to be less, the jewel keeps the pose it had (the quiet pose, when it never moved)
    if (!tick.still) clock = tick.time;
    const t = clock;
    const eve = tick.night;
    const breath = 0.5 + 0.5 * Math.sin(t * 1.1);
    const twinkle = Math.pow(Math.max(0, Math.sin(t * 0.9 + 1)), 6);
    material.emissiveIntensity = 0.26 + 0.12 * breath + 0.3 * eve;
    halo.material.opacity = 0.16 + 0.08 * breath + 0.26 * eve;
    spark.material.opacity = 0.15 + 0.75 * twinkle;
    const size = 0.3 + 0.5 * twinkle;
    spark.scale.set(size, size, 1);
    spark.material.rotation = t * SPARK_SPIN;
    return !tick.still;
  };
  const release = (): void => {
    geometry.dispose();
    material.dispose();
    for (const s of [halo, spark]) {
      s.material.map?.dispose();
      s.material.dispose();
    }
  };
  return { object: group, frame, release };
}
