import * as THREE from "three";
import { SKINS, TILE, TILES, rockTiles, type Skin } from "@/world/farRock";
import * as W from "@/world/palette";
import { GROUND_TOP } from "@/world/vocabulary";
import { WORLD_SEED } from "../site/data";
import * as P from "../site/palette";
import { LAND, MINE, MOUNTAIN_FRONT, PADS, SHAFT, fromWalked, hash, mountainHigh, noise, outside, rockAt, roofAt, walkedHigh } from "./mountain";
import { ROADS_TO, onRoad } from "./plan";

/**
 * the mountain of the dragons as it is drawn: columns of blocks with only the faces that are seen, painted as the far mountains of the world are (world/farRock.ts: the layers of the rock,
 * which lean, the dark gullies, the snow with its tongues, the wood of the foot, the fine picture of the stone on every face). near what is walked a column is one block wide, farther
 * two, then four, by the place and not by the camera, so the mountain does not change as one goes. the ways are paved with honey stones.
 */

/** a column is one block wide as far as `one` blocks from what is walked, two as far as `two`, four beyond; the mountain is drawn by pieces `piece` blocks wide */
const COLUMN = { one: 9, two: 26, most: 4, piece: 32 } as const;
const SNOW = { from: 31, tongue: 13, rough: 5, grain: 7, own: 0.8, side: 0.5, cliff: 9, shift: 40, warm: 30, higher: 6 } as const;
const LAYER = { high: 5, tilt: [0.22, 0.13] } as const;
/** a gully deeper than this is dark; the wood of the foot in patches; the grass and the earth of the foot */
const CLEFT = 0.42;
const FOOT = { wood: 14, grain: 9, part: 0.4, thin: 40, grass: 7, earth: 2.5 } as const;
/** a gully is darker than the rock beside it by this much at the most: one tone of the rock goes over into the other, and no dark post stands in a light wall */
const CLEFT_MOST = 0.5;
/** the frost: from so many blocks under the line of the snow the tops are white here and there, more of them with every block up; the bare cliffs over it are paler, at the least and at the most by so much, over `over` blocks */
const FROST = { under: 7, grain: 6, cliff: [0.3, 0.62], over: 16 } as const;
/**
 * the paving: which share of the blocks of a way over the rock has a stone, and how high a stone lies over the ground of the world. on the ground of the world a road is whole, only its
 * two edges miss a stone here and there (`edge` of them are there), and a yard is whole but for a few patches of grass (`grain` wide, where the noise is under `patch`)
 */
const PAVED = { share: 0.74, over: 0.05, edge: 0.62, grain: 4.5, patch: 0.24 } as const;
/** the patches of moss on the flat places */
const MOSS = { grain: 3, from: 0.68 } as const;
/** how light a side is by the way it looks, and the least piece of a side */
const LIGHT = { x: 0.94, z: 0.84 } as const;
const SLIVER = 0.3;
/** the middle of a byte is a point of the fine picture that leaves the colour as it is */
const ONE = 255 / 128;

type Painted = readonly [colour: number, skin: Skin];
type Lane = { u0: number; u1: number; z0: number; z1: number };
const lane = (u0: number, u1: number, z0: number, z1: number): Lane => ({ u0, u1, z0, z1 });
/** the paved lanes over the terraces, from stair to stair */
const LANES: readonly Lane[] = [lane(26, 38, -3, 3), lane(36, 38, -15, 16), lane(46, 60, -2.5, 2.5), lane(46, 48, -15, 16), lane(70, 82, -2.5, 2.5), lane(79, 81, 0, 13), lane(73, 76, -14, 0), lane(56, 59, 2, 20), lane(28, 34, -24, -3)];

const flat = (u: number, z: number): boolean => PADS.some((p) => outside(p, u, z) < 0);
const onGround = (u: number, z: number): boolean => PADS.some((p) => p.high === 0 && outside(p, u, z) < 0);
/** whether a stone of the paving lies on a block of what is walked */
function paved(u: number, z: number): boolean {
  if (onGround(u, z)) return walkedHigh(u, z) !== null && noise(Math.floor(u) / PAVED.grain, Math.floor(z) / PAVED.grain) > PAVED.patch;
  if (hash(Math.floor(u), Math.floor(z), 4) >= PAVED.share || walkedHigh(u, z) === null) return false;
  return !flat(u, z) || LANES.some((l) => u > l.u0 && u < l.u1 && z > l.z0 && z < l.z1);
}
const either = (u: number, z: number): 0 | 1 => (hash(Math.floor(u), Math.floor(z), 8) < 1 / 2 ? 0 : 1);
const stoneOf = (a: number, b: number): Painted => [P.DRAGON_PAVING[Math.floor(hash(Math.floor(a), Math.floor(b), 5) * P.DRAGON_PAVING.length)], SKINS.top];
/** 1 beside what is walked, 0 from `warm` blocks off: the walls of the yard are bare, the snow of the peaks comes down no gully to them */
const warmAt = (u: number, z: number): number => Math.max(0, 1 - Math.max(0, fromWalked(u, z)) / SNOW.warm);
const snowAt = (u: number, z: number, cut: number): number => SNOW.from + SNOW.higher * warmAt(u, z) - SNOW.tongue * cut * (1 - warmAt(u, z)) + (noise(u / SNOW.grain + SNOW.shift, z / SNOW.grain) - 1 / 2) * SNOW.rough + (hash(Math.floor(u), Math.floor(z), 9) - 1 / 2) * SNOW.own;
/** where the first patches of snow lie: they are some blocks wide, no white square lies alone on the rock */
const frostAt = (u: number, z: number, cut: number): number => snowAt(u, z, cut) - FROST.under * noise(u / FROST.grain, z / FROST.grain + SNOW.shift);
const leanOf =(u: number, z: number): number => -u * LAYER.tilt[0] + z * LAYER.tilt[1];
const [one, other] = [new THREE.Color(), new THREE.Color()];
/** a colour that goes over into another by a share */
const between = (from: number, to: number, share: number): number => (share <= 0 ? from : one.setHex(from).lerp(other.setHex(to), Math.min(1, share)).getHex());
/** the rock in a gully: darker the deeper it is, never all at once */
const inGully = (colour: number, cleft: number, cut: number): number => between(colour, cleft, (Math.max(0, cut - CLEFT) / (1 - CLEFT)) * CLEFT_MOST);

function paintTop(u: number, z: number, y: number, cut: number): Painted {
  const tone = either(u, z);
  if (paved(u, z)) return stoneOf(u, z);
  // (moss lies on a stone here and there, in patches, and not on every one)
  if (walkedHigh(u, z) !== null) return [W.PEAK_SHELF[tone], noise(u / MOSS.grain, z / MOSS.grain) > MOSS.from ? SKINS.ledge : SKINS.top];
  // (the snow begins by patches, more of them the higher it is)
  if (y > frostAt(u, z, cut)) return [W.MOUNTAIN_SNOW, SKINS.snow];
  if (y < FOOT.wood && noise(u / FOOT.grain, z / FOOT.grain) > FOOT.part + y / FOOT.thin) return [W.PEAK_WOOD[tone], SKINS.green];
  if (y < FOOT.grass) return [W.MOUNTAIN_HILL[tone], SKINS.green];
  return [inGully(W.PEAK_SHELF[tone], W.PEAK_CLEFT[tone], cut), SKINS.top];
}
function paintSide(u: number, z: number, y: number, drop: number, cut: number): Painted {
  const tone = either(u, z);
  // (the edge of a stone of the paving is of its own colour)
  if (y < PAVED.over) return stoneOf(u, z);
  // (a cliff too steep for snow shows the layers of the rock)
  const over = y - snowAt(u, z, cut) - SNOW.side;
  if (over > 0 && drop <= SNOW.cliff) return [W.PEAK_SNOW_SHADE[tone], SKINS.snow];
  const walked = walkedHigh(u, z) !== null;
  if (y < FOOT.earth && !walked) return [W.PEAK_EARTH[tone], SKINS.side];
  const many = W.PEAK_LAYERS.length;
  const layer = W.PEAK_LAYERS[((Math.floor((y + leanOf(u, z)) / LAYER.high) % many) + many) % many];
  const rock = walked ? layer : inGully(layer, W.PEAK_CLEFT[tone], cut);
  if (over <= 0) return [rock, SKINS.side];
  // (over the line of the snow the bare cliff has rime on it, thicker the higher it is)
  return [between(rock, W.PEAK_SNOW_SHADE[tone], FROST.cliff[0] + (FROST.cliff[1] - FROST.cliff[0]) * Math.min(1, over / FROST.over)), SKINS.side];
}

/* ---------- the shape ---------- */

type Piece = { position: number[]; normal: number[]; colour: number[]; uv: number[]; index: number[] };
/** half a point of the fine picture: a face takes its tile without the edges of the ones beside */
const INSET = 1 / 2 / TILE;

/** the faces of the mountain and of the road to it, by pieces of the ground */
function pieces(): Map<string, Piece> {
  const out = new Map<string, Piece>();
  const c = new THREE.Color();
  let into: Piece = { position: [], normal: [], colour: [], uv: [], index: [] };
  const open = (x: number, z: number): void => {
    const key = `${Math.floor(x / COLUMN.piece)}:${Math.floor(z / COLUMN.piece)}`;
    into = out.get(key) ?? { position: [], normal: [], colour: [], uv: [], index: [] };
    out.set(key, into);
  };
  /** a face by its four corners (against the clock as it is seen); `luck` chooses the tile of its kind */
  const face = (corners: readonly number[], n: readonly number[], [hex, skin]: Painted, light: number, tall: number, luck: number): void => {
    const first = into.position.length / 3;
    const tile = skin[0] + Math.min(skin[1] - 1, Math.floor(luck * skin[1]));
    c.setHex(hex).multiplyScalar(light);
    into.position.push(...corners);
    for (let k = 0; k < corners.length; k += 3) {
      into.normal.push(...n);
      into.colour.push(c.r, c.g, c.b);
    }
    const [a, b] = [(tile + INSET) / TILES, (tile + 1 - INSET) / TILES];
    into.uv.push(a, 0, b, 0, b, tall, a, tall);
    into.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  const topFace = (x0: number, z0: number, wide: number, y: number, painted: Painted): void =>
    face([x0, y, z0 + wide, x0 + wide, y, z0 + wide, x0 + wide, y, z0, x0, y, z0], [0, 1, 0], painted, 1, 1, hash(x0, z0, 12));

  // the columns are told by their whole blocks: i from the front into the mountain, j along it from its north side. the grids of 4, 2 and 1 lie one in another
  const [deep, wide] = [LAND.deep, LAND.half * 2];
  const sizes = new Uint8Array(deep * wide);
  const tops = new Float32Array(deep * wide);
  const firsts: (readonly [i: number, j: number, size: number])[] = [];
  const settle = (i: number, j: number, size: number): void => {
    const [u, z] = [i + size / 2, j - LAND.half + size / 2];
    if (size > 1 && fromWalked(u, z) <= (size === COLUMN.most ? COLUMN.two : COLUMN.one)) {
      for (const di of [0, size / 2]) for (const dj of [0, size / 2]) settle(i + di, j + dj, size / 2);
      return;
    }
    // (on the ground of the world only the stones of the paving are drawn: the grass of the world lies there)
    const high = mountainHigh(u, z);
    const top = high === 0 && size === 1 && paved(u, z) ? PAVED.over : high;
    firsts.push([i, j, size]);
    for (let a = i; a < i + size; a++) {
      sizes.fill(size, a * wide + j, a * wide + j + size);
      tops.fill(top, a * wide + j, a * wide + j + size);
    }
  };
  for (let i = 0; i < deep; i += COLUMN.most) for (let j = 0; j < wide; j += COLUMN.most) settle(i, j, COLUMN.most);
  const topAt = (i: number, j: number): number => (i < 0 || j < 0 || i >= deep || j >= wide ? 0 : tops[i * wide + j]);

  for (const [i, j, size] of firsts) {
    const top = tops[i * wide + j];
    if (top === 0) continue;
    const [u, z] = [i + size / 2, j - LAND.half + size / 2];
    const { cut } = rockAt(u, z);
    const [x0, x1, z0, z1] = [MOUNTAIN_FRONT - i - size, MOUNTAIN_FRONT - i, j - LAND.half, j - LAND.half + size];
    open(x0, z0);
    topFace(x0, z0, size, GROUND_TOP + top, paintTop(u, z, top, cut));
    // a side is cut where the snow begins and at the layers of the rock
    const lean = leanOf(u, z);
    const cuts = [snowAt(u, z, cut) + SNOW.side];
    for (let y = Math.ceil(lean / LAYER.high) * LAYER.high - lean; y < top; y += LAYER.high) cuts.push(y);
    cuts.sort((a, b) => a - b);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      // the columns beside may be smaller: the side is laid in runs, each down to the top of what stands beside it (k goes along x or z of the world)
      const beside = (k: number): number => (dx !== 0 ? topAt(dx > 0 ? i - 1 : i + size, j + k) : topAt(i + size - 1 - k, dz > 0 ? j + size : j - 1));
      for (let from = 0; from < size; ) {
        const low = beside(from);
        let to = from + 1;
        while (to < size && beside(to) === low) to++;
        const [a, b] = [from, to];
        from = to;
        if (low >= top) continue;
        let foot = low;
        for (const head of [...cuts.filter((y) => y > low + SLIVER && y < top - SLIVER), top]) {
          const [f, h] = [GROUND_TOP + foot, GROUND_TOP + head];
          const corners =
            dx > 0
              ? [x1, f, z0 + b, x1, f, z0 + a, x1, h, z0 + a, x1, h, z0 + b]
              : dx < 0
                ? [x0, f, z0 + a, x0, f, z0 + b, x0, h, z0 + b, x0, h, z0 + a]
                : dz > 0
                  ? [x0 + a, f, z1, x0 + b, f, z1, x0 + b, h, z1, x0 + a, h, z1]
                  : [x0 + b, f, z0, x0 + a, f, z0, x0 + a, h, z0, x0 + b, h, z0];
          face(corners, [dx, 0, dz], paintSide(u, z, (foot + head) / 2, top - low, cut), dx !== 0 ? LIGHT.x : LIGHT.z, (head - foot) / size, hash(i + dx * 7 + a, j + dz * 13, 14 + foot));
          foot = head;
        }
      }
    }
  }

  // the rock over the shaft of the mine: its front, its top, its foot over the head, and a side where it stands over what is beside it
  for (let i = Math.floor(MINE.u - SHAFT.half); i < MINE.u + SHAFT.half; i++)
    for (let z0 = SHAFT.back; z0 < SHAFT.front; z0++) {
      const [u, z] = [i + 1 / 2, z0 + 1 / 2];
      const roof = roofAt(u, z);
      if (!roof) continue;
      const [x0, x1, z1] = [MOUNTAIN_FRONT - i - 1, MOUNTAIN_FRONT - i, z0 + 1];
      const [foot, top] = [GROUND_TOP + roof.from, GROUND_TOP + roof.to];
      const { cut } = rockAt(u, z);
      const side = paintSide(u, z, (roof.from + roof.to) / 2, 0, 0);
      open(x0, z0);
      topFace(x0, z0, 1, top, [W.PEAK_SHELF[either(u, z)], SKINS.top]);
      face([x0, foot, z0, x1, foot, z0, x1, foot, z1, x0, foot, z1], [0, -1, 0], [W.PEAK_CLEFT[either(u, z)], SKINS.side], LIGHT.z, 1, cut);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const beside = roofAt(u - dx, z + dz)?.to ?? (dz > 0 && z1 === SHAFT.front ? 0 : mountainHigh(u - dx, z + dz));
        const from = GROUND_TOP + Math.max(roof.from, beside);
        if (from >= top) continue;
        const corners = dx > 0 ? [x1, from, z1, x1, from, z0, x1, top, z0, x1, top, z1] : dx < 0 ? [x0, from, z0, x0, from, z1, x0, top, z1, x0, top, z0] : dz > 0 ? [x0, from, z1, x1, from, z1, x1, top, z1, x0, top, z1] : [x1, from, z0, x0, from, z0, x0, top, z0, x1, top, z0];
        face(corners, [dx, 0, dz], side, dx !== 0 ? LIGHT.x : LIGHT.z, top - from, hash(i, z0, 15));
      }
    }

  // the road from the village to the gate, of the same stones
  for (const r of ROADS_TO)
    for (let x = r.x0; x < r.x1; x++)
      for (let z = r.z0; z < r.z1; z++) {
        // (the road is whole; only its two edges miss a stone here and there)
        const edge = [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dx, dz]) => !onRoad(x + dx + 1 / 2, z + dz + 1 / 2));
        if (edge && hash(x, z, 4) >= PAVED.edge) continue;
        open(x, z);
        topFace(x, z, 1, GROUND_TOP + PAVED.over, stoneOf(x, z));
      }
  return out;
}

type Laid = { position: Float32Array; normal: Float32Array; colour: Float32Array; uv: Float32Array; index: Uint16Array | Uint32Array; ball: THREE.Sphere };
/** the numbers of the mountain once it was laid (an object kept, so that the file keeps no variable of its own) */
const kept: { laid: readonly Laid[] | null } = { laid: null };
const layOnce = (): readonly Laid[] =>
  (kept.laid ??= [...pieces().values()].map((p) => {
    const g = new THREE.BufferGeometry();
    const position = new Float32Array(p.position);
    g.setAttribute("position", new THREE.BufferAttribute(position, 3));
    g.setIndex(p.index);
    g.computeBoundingSphere();
    return { position, normal: new Float32Array(p.normal), colour: new Float32Array(p.colour), uv: new Float32Array(p.uv), index: (g.index as THREE.BufferAttribute).array as Uint16Array | Uint32Array, ball: g.boundingSphere as THREE.Sphere };
  }));

/**
 * the shapes of the mountain. it is the same in every world, so its numbers are counted once: the menu and the walk each laid it anew, and that held the start of the walk (30.12.2026).
 * the shapes themselves are new each time, as each world lets go of its own; they share the numbers, which nobody writes to
 */
export function rockGeometries(): THREE.BufferGeometry[] {
  return layOnce().map((p) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p.position, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(p.normal, 3));
    g.setAttribute("color", new THREE.BufferAttribute(p.colour, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(p.uv, 2));
    g.setIndex(new THREE.BufferAttribute(p.index, 1));
    g.boundingSphere = p.ball.clone();
    return g;
  });
}

const glsl = (hex: number): string => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};
/** the light of the open sky on the rock, by day and by night: its face looks east and lies in the shade for the most of the day, and the mountains painted beside it are never dark */
const SKY_FILL = { day: 0.42, night: 0.1 } as const;
export type RockStuff = { material: THREE.MeshLambertMaterial; /** how much night it is, 0 to 1 */ shine(night: number): void };
/** the stuff of the rock: the colours of its faces under the fine picture of the stone (a point of it tells how much lighter or darker the face is there, and whether moss lies on it) */
export function rockMaterial(): RockStuff {
  const fill = { value: SKY_FILL.day as number };
  const map = new THREE.DataTexture(rockTiles(WORLD_SEED), TILES * TILE, TILE, THREE.RGBAFormat);
  map.magFilter = THREE.NearestFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.wrapT = THREE.RepeatWrapping;
  map.needsUpdate = true;
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, map });
  const [dark, light] = W.FAR_ROCK_MOSS.map(glsl);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rockFill = fill;
    // (near, the picture is read with a seam one point of the screen wide between its points: read point by point, the points sprang from place to place while the hero crept. farther, where
    // a point of it is less than one of the screen, the smaller copies of the picture are read)
    shader.fragmentShader = `uniform float rockFill;
${shader.fragmentShader}`
      .replace(
        "#include <map_pars_fragment>",
        `#include <map_pars_fragment>
vec3 rockOf(vec4 fine, vec3 own) { return mix(own, fine.a > 0.75 ? ${dark} : ${light}, step(0.25, fine.a)) * fine.r * ${ONE.toFixed(4)}; }
vec3 rockSeen(vec3 own) {
  vec2 p = vMapUv * vec2(${(TILES * TILE).toFixed(1)}, ${TILE.toFixed(1)});
  vec2 wide = max(fwidth(p), vec2(0.0001));
  int first = int(floor(p.x / ${TILE.toFixed(1)})) * ${TILE};
  vec2 low = floor(p - 0.5);
  vec2 f = clamp((p - 1.0 - low) / wide + 0.5, 0.0, 1.0);
  vec3 sum = vec3(0.0);
  for (int n = 0; n < 4; n++) {
    ivec2 aside = ivec2(n & 1, n >> 1);
    ivec2 at = ivec2(low) + aside;
    at.x = clamp(at.x, first, first + ${TILE - 1});
    at.y = ((at.y % ${TILE}) + ${TILE}) % ${TILE};
    sum += rockOf(texelFetch(map, at, 0), own) * (aside.x == 1 ? f.x : 1.0 - f.x) * (aside.y == 1 ? f.y : 1.0 - f.y);
  }
  return mix(sum, rockOf(texture2D(map, vMapUv), own), smoothstep(0.7, 1.3, max(wide.x, wide.y)));
}`,
      )
      .replace("#include <map_fragment>", "diffuseColor.rgb = rockSeen(diffuseColor.rgb);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * rockFill;");
  };
  material.customProgramCacheKey = () => "dragon-rock";
  return { material, shine: (night) => void (fill.value = SKY_FILL.day + (SKY_FILL.night - SKY_FILL.day) * night) };
}
