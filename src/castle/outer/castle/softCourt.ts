import * as THREE from "three";
import { pageClock } from "../../kit/clock";
import { softSheets, type SoftKind } from "../../kit/soft";
import * as P from "../palette";

/**
 * the soft sheets of the castle seen from outside (kit/soft.ts): the masonry of its walls and the lawn of its court, each smooth (no pixel is seen) and with its map of normals, as
 * the sheets of the hall of the burrow are (burrow/hall/softHall.ts). a sheet is counted once in a session and kept as bytes (counting one takes a tenth of a second or two): they
 * are counted ahead, one in a free moment of the page, from when the materials of the castle are first made, and a material wears its painted sheet until its soft one is counted.
 * a soft sheet is laid by the place of a point in the world, not anew on each block: a stone of the wall is wider than a block, and the rows of the masonry run on round a corner
 */

export type CourtSoft = Extract<SoftKind, "castle-stone" | "lawn">;
/** how strong the relief of a soft sheet of the castle is (the owner, 27.12.2026: 2.4 of the sample page) */
export const SOFT_RELIEF = 2.4;
/** how many blocks a sheet covers: the lawn 4 (a clover is not seen twice in a step), the masonry 2 */
export const SOFT_BLOCKS: Readonly<Record<CourtSoft, number>> = { "castle-stone": 2, lawn: 4 };
/** the side of each sheet in pixels */
const SIZE = 512;
const MOST_ANISOTROPY = 4;
/** the edge of a block lies half a block off a whole place of the world (a block stands with its middle on a whole place, and the ground's top is half a block up) */
const EDGE = 0.5;

/** each sheet: its seed and its colours (the palette's: the warm white of the wall with its darker seam, the greens of the painted lawn) */
const PLANS: Readonly<Record<CourtSoft, { seed: number; colors: Readonly<Record<string, number>> }>> = {
  "castle-stone": { seed: 83, colors: { ...P.WALL } },
  lawn: { seed: 97, colors: { ...P.LAWN_SHEET } },
};
export const COURT_SOFT = Object.keys(PLANS) as CourtSoft[];

/** a counted sheet: its colour (sRGB) and its normals, four bytes to a pixel, row 0 is v = 0 */
type Counted = { size: number; color: Uint8Array; normal: Uint8Array };
const COUNTED = new Map<CourtSoft, Counted>();
/** who waits for a sheet to be counted */
const WAITING = new Map<CourtSoft, Set<() => void>>(COURT_SOFT.map((kind) => [kind, new Set()]));

export const softCourtReady = (kind: CourtSoft): boolean => COUNTED.has(kind);

function count(kind: CourtSoft): Counted {
  const known = COUNTED.get(kind);
  if (known) return known;
  const plan = PLANS[kind];
  const s = softSheets(kind, plan.colors, plan.seed, SIZE);
  const counted: Counted = { size: s.size, color: new Uint8Array(s.color.buffer), normal: new Uint8Array(s.normal.buffer) };
  COUNTED.set(kind, counted);
  return counted;
}

/** `run` once when the sheet is counted (not called if it is counted already); the function given back calls it off */
export function softCourtWhen(kind: CourtSoft, run: () => void): () => void {
  const waiting = WAITING.get(kind) as Set<() => void>;
  waiting.add(run);
  return () => {
    waiting.delete(run);
  };
}

/** counting ahead: how long after a sheet the next is begun, in milliseconds (so the page has its frames between two), and whether it was asked for already */
const AHEAD = { every: 350, asked: false };
/**
 * the sheets are counted ahead, one in a free moment of the page and a pause before each (so none is counted in the frame the castle is made in). asked for once in a session; who
 * waits for a sheet is told when it is counted
 */
export function softCourtAhead(): void {
  if (AHEAD.asked) return;
  AHEAD.asked = true;
  const left = COURT_SOFT.filter((kind) => !COUNTED.has(kind));
  const asks = globalThis as unknown as { requestIdleCallback?: (run: () => void, o?: { timeout: number }) => number };
  const turn = (): void => {
    const kind = left.shift();
    if (kind === undefined) return;
    count(kind);
    const waiting = WAITING.get(kind) as Set<() => void>;
    [...waiting].forEach((run) => run());
    waiting.clear();
    if (left.length > 0) wait();
  };
  const free = (): void => {
    if (typeof asks.requestIdleCallback === "function") asks.requestIdleCallback(turn, { timeout: AHEAD.every });
    else turn();
  };
  const wait = (): void => {
    pageClock().later(free, AHEAD.every);
  };
  wait();
}

export type CourtMaps = { map: THREE.DataTexture; normalMap: THREE.DataTexture };

/** how a soft sheet lies: smooth near and far, repeated */
function lay(t: THREE.DataTexture): THREE.DataTexture {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = MOST_ANISOTROPY;
  t.needsUpdate = true;
  return t;
}

/**
 * the two textures of a counted soft sheet, the caller's to let go of. the colour is marked as colour, as every painted sheet of the castle seen from outside is (materials.ts), so a
 * soft wall is as light as the painted one was
 */
export function softCourtMaps(kind: CourtSoft): CourtMaps {
  const c = count(kind);
  const map = lay(new THREE.DataTexture(c.color, c.size, c.size, THREE.RGBAFormat));
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, normalMap: lay(new THREE.DataTexture(c.normal, c.size, c.size, THREE.RGBAFormat)) };
}

const UV_CHUNK = "#include <uv_vertex>";
/**
 * the place on the sheet out of the place in the world (of a block that is an instance, with its own matrix): a face that looks up or down is laid by x and z, a face that looks
 * along x by z and the height, a face that looks along z by x and the height, so the rows of the masonry lie level and go on from a wall to a tower. (the relief needs no more: the
 * light finds the two ways of a sheet on a face from how its places change across the picture, so it is right on a face where the sheet is mirrored too)
 */
const laidByWorld = (blocks: number): string => `
  vec4 softAt = vec4( position, 1.0 );
  #ifdef USE_INSTANCING
    softAt = instanceMatrix * softAt;
  #endif
  softAt = modelMatrix * softAt;
  vec3 softFace = abs( normal );
  vec2 softUv = softFace.y > 0.5 ? softAt.xz : ( softFace.x > 0.5 ? softAt.zy : softAt.xy );
  softUv = ( softUv + ${EDGE.toFixed(1)} ) / ${blocks.toFixed(1)};
  #ifdef USE_MAP
    vMapUv = softUv;
  #endif
  #ifdef USE_NORMALMAP
    vNormalMapUv = softUv;
  #endif
`;

/** the material is made to lay its sheets by the place in the world (its own program, one for each kind) */
export function softCourtLaid(material: THREE.MeshLambertMaterial, kind: CourtSoft): void {
  const chunk = UV_CHUNK + laidByWorld(SOFT_BLOCKS[kind]);
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(UV_CHUNK, chunk);
  };
  material.customProgramCacheKey = () => `soft-court-${kind}`;
}
