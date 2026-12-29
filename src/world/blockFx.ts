import * as THREE from "three";
import { isEye } from "../look/again";
import * as P from "./palette";
import type { Vec3 } from "./vocabulary";

/**
 * what lives round the blocks of ice and of heat (world/blocks.ts; the task: .local/sandbox/blocks-ice-fire.md, sections 4, 5 and 6б). all of it belongs to a group of blocks (a
 * column, a row), never to a block, and each kind is one batch with a most it never goes over: five hundred blocks cost what five cost (26.12.2026: a frame
 * may hold that many).
 *   - over the heat, real flame: tongues in the texels of the game that sway, tear off and go out, so the outline of a stone of heat is not a cube. high tongues only on the
 *     blocks with nothing over them; embers fly up in an arc and go out; a thin smoke rises; a warm light lies on the ground and wavers with the flame, strong at night; the
 *     ground under the stones is scorched;
 *   - from the ice a cold mist creeps over the ground, and the ground round it is white with frost;
 *   - where heat ate ice a puddle is left, and dries.
 * nothing here is random or timed by the clock of the machine: every place and moment is counted from the world's time and the number of the thing.
 */

/** the most of each kind at once; the cheap picture draws half */
export const FLAMES_MOST = 48;
export const EMBERS_MOST = 40;
export const PUFFS_MOST = 160;
/** the columns of steam at a time, the shreds of each, the seconds its shreds keep coming and the seconds a shred lives */
const STEAMS_MOST = 12;
const STEAM_EACH = 36;
const STEAM_COMES = 0.45;
const STEAM_LIFE = 1.2;
const MARKS_MOST = 12;
const PUDDLES_MOST = 8;
/** how many embers a fire throws at a time, the mist of a group of ice and the smoke of a fire, in puffs */
const EMBERS_EACH = 5;
const MIST_EACH = 16;
const SMOKE_EACH = 3;
/** the seconds an ember flies, a puff of mist creeps and a puff of smoke rises; the embers of a burst and their seconds */
const EMBER_LIFE = 1.5;
const MIST_LIFE = 3.4;
const SMOKE_LIFE = 2.8;
const BURST_EMBERS = 8;
const BURST_LIFE = 0.7;
/** the wind that carries the mist and the smoke: the way the grass of the world leans */
const WIND: Vec3 = [0.32, 0, 0.06];
/** the seconds a puddle lies before it begins to dry, and the seconds it dries */
const PUDDLE_LIES = 1.6;
const PUDDLE_DRIES = 3.2;
/** how much of the warm light is seen by day and at night */
const LIGHT_DAY = 0.3;
const LIGHT_NIGHT = 0.85;
/** and of the light of the treasure (amber, moonstone) */
const GEM_LIGHT_DAY = 0.3;
const GEM_LIGHT_NIGHT = 0.75;
/** where it lies from the gems, along x and z: away from the sun (the sun of the world stands at the left and behind the camera) */
const GEM_LIGHT_AWAY = [0.75, -0.3] as const;
/** the halo round a group of gems: how many there may be, and how strong by day and at night */
const HALOS_MOST = 8;
const HALO_DAY = 0.14;
const HALO_NIGHT = 0.6;

/** a group of blocks: its kind, the box it takes, and where its flames stand (the foot of each tongue, how wide and how many times as tall as wide) */
/**
 * a tongue of flame: where it stands now (the one who made it moves it with its block, frame by frame), how wide, how many times as tall, its own number (the same wherever it
 * stands, so it does not change its shape as its block moves), and whether it is drawn now
 */
export type Flame = { at: Vec3; size: number; tall: number; seed: number; seen: boolean };
/** a group of blocks; `bare` is a group of which only the flames are drawn (stones on their way out) */
export type FxGroup = { kind: "ice" | "heat" | "amber" | "moon";lo: Vec3; hi: Vec3; flames: readonly Flame[]; bare?: boolean };

export type BlockFx = {
  object: THREE.Group;
  /** the groups there are now, and the height of the ground they stand on */
  set(groups: readonly FxGroup[], ground: number): void;
  /** a sheaf of embers at a point (a stone of heat that lands, that is touched) */
  sparks(at: Vec3): void;
  /** the flames jump for a moment (a stone that lands presses them, then they stand higher) */
  flare(): void;
  /** a column of steam from a point (heat eats ice there) */
  steam(at: Vec3): void;
  /** a puddle on the ground at a point (ice that heat ate) */
  puddle(at: Vec3): void;
  /** moves all of it to the time; `waver` is how the fire flickers now (1 is its middle). true while anything moves */
  advance(time: number, night: number, still: boolean, waver: number, cheap: boolean): boolean;
  /** how many of each are drawn now (for a check of the cost) */
  counts(): { flames: number; embers: number; puffs: number; marks: number };
  dispose(): void;
};

/** a number from two numbers, the same each time */
const chance = (a: number, b: number): number => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** a ragged round stain in the texels of the game: all in its middle, in specks at its rim */
function stainTexture(): THREE.DataTexture {
  const side = 24;
  const data = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const r = Math.hypot((x + 0.5) / side - 0.5, (y + 0.5) / side - 0.5) * 2;
      const seen = r < 0.62 + 0.14 * chance(x * 0.37, y * 0.61) ? 1 : r < 0.98 && chance(x, y) > 0.35 + r * 0.55 ? 1 : 0;
      data.set([255, 255, 255, seen * 255], (y * side + x) * 4);
    }
  }
  const t = new THREE.DataTexture(data, side, side, THREE.RGBAFormat);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

/** a soft round light, for the warm light on the ground: dense in the middle and nothing at the edge */
function lightTexture(): THREE.DataTexture {
  const side = 32;
  const data = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const r = Math.min(1, Math.hypot((x + 0.5) / side - 0.5, (y + 0.5) / side - 0.5) * 2);
      const v = Math.round(255 * (1 - r) * (1 - r));
      data.set([v, v, v, 255], (y * side + x) * 4);
    }
  }
  const t = new THREE.DataTexture(data, side, side, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function createBlockFx(): BlockFx {
  const object = new THREE.Group();
  object.name = "block-fx";
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  // the flames: flat tongues that turn to the camera about the world's up, drawn in the texels of the game; each stands where its instance is, as wide as the instance is large
  const flameShape = new THREE.PlaneGeometry(1, 1);
  flameShape.translate(0, 0.5, 0);
  const flameTime = { value: 0 };
  const flameStuff = new THREE.ShaderMaterial({
    uniforms: { uTime: flameTime, uCore: { value: new THREE.Color(P.BLOCK_HEAT_CORE) }, uMid: { value: new THREE.Color(P.BLOCK_FIRE_LIGHT) }, uTip: { value: new THREE.Color(P.BLOCK_HEAT_LAVA) } },
    vertexShader: `
      varying vec2 vUv;
      varying float vSeed;
      void main() {
        vec3 foot = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float wide = length(instanceMatrix[0].xyz);
        float tall = length(instanceMatrix[1].xyz);
        vec3 toward = cameraPosition - foot;
        vec3 right = normalize(vec3(toward.z, 0.0, -toward.x));
        vec3 at = foot + right * position.x * wide + vec3(0.0, 1.0, 0.0) * position.y * tall;
        vUv = uv;
        // its own number is kept in the third size of the instance (a flat tongue has no depth)
        vSeed = fract(length(instanceMatrix[2].xyz));
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uCore;
      uniform vec3 uMid;
      uniform vec3 uTip;
      varying vec2 vUv;
      varying float vSeed;
      float fHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float fNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = p - i;
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(fHash(i), fHash(i + vec2(1.0, 0.0)), f.x), mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        // the texels of a tongue: eight across, twelve up
        vec2 u = (floor(vUv * vec2(8.0, 12.0)) + 0.5) / vec2(8.0, 12.0);
        float t = uTime * 2.4 + vSeed * 17.0;
        // it sways more the higher it is, narrows to its tip, and a noise that rises tears pieces off it
        float sway = (fNoise(vec2(u.y * 1.5 - t * 0.8, vSeed * 9.0)) - 0.5) * 0.55 * u.y;
        float across = abs(u.x - 0.5 - sway) * 2.0;
        float torn = fNoise(vec2(u.x * 3.0 + vSeed * 5.0, u.y * 4.0 - t * 1.7));
        float v = (1.0 - u.y) * 1.3 - across * (0.85 + 0.6 * u.y) - torn * 0.6 * (0.25 + u.y);
        if (v < 0.06) discard;
        vec3 c = v > 0.5 ? uCore : v > 0.24 ? uMid : uTip;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const flames = new THREE.InstancedMesh(flameShape, flameStuff, FLAMES_MOST);
  flames.name = "block-flames";
  // the embers: tiny bright blocks
  const bitShape = new THREE.BoxGeometry(1, 1, 1);
  const emberStuff = new THREE.MeshBasicMaterial({ color: P.BLOCK_HEAT_CORE });
  const embers = new THREE.InstancedMesh(bitShape, emberStuff, EMBERS_MOST);
  embers.name = "block-embers";
  // the puffs: soft blocks seen through, white for the mist of the ice and grey for the smoke
  const puffStuff = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.34, depthWrite: false });
  const puffs = new THREE.InstancedMesh(bitShape, puffStuff, PUFFS_MOST);
  puffs.name = "block-puffs";
  puffs.setColorAt(0, tint.set(P.BLOCK_ICE_EDGE));
  for (const mesh of [flames, embers, puffs]) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.raycast = () => {};
    object.add(mesh);
  }
  // what lies on the ground: the frost round the ice, the scorch under the heat, the puddles; and the warm light of each fire, added to what is under it
  const flat = new THREE.PlaneGeometry(1, 1);
  flat.rotateX(-Math.PI / 2);
  const stain = stainTexture();
  const light = lightTexture();
  const markOf = (colour: number, opacity: number, order: number): THREE.Mesh => {
    const m = new THREE.Mesh(flat, new THREE.MeshLambertMaterial({ map: stain, color: colour, transparent: true, opacity, alphaTest: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 - order, polygonOffsetUnits: -1 - order }));
    m.visible = false;
    m.raycast = () => {};
    object.add(m);
    return m;
  };
  const marks = Array.from({ length: MARKS_MOST }, (_, k) => markOf(P.BLOCK_ICE_EDGE, 0.85, k % 3));
  const puddles = Array.from({ length: PUDDLES_MOST }, () => markOf(P.BLOCK_ICE_SHADE, 0.55, 3));
  const lights = Array.from({ length: MARKS_MOST }, () => {
    const m = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: light, color: P.BLOCK_FIRE_LIGHT, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
    m.visible = false;
    m.raycast = () => {};
    object.add(m);
    return m;
  });

  const eye = new THREE.Vector3();
  const away = new THREE.Vector3();
  let eyeKnown = false;
  // the halo of the treasure: one soft light for a group of gems, which looks at the camera and is added to what is behind it; the gems themselves stand before its middle
  const halos = Array.from({ length: HALOS_MOST }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: light, color: P.BLOCK_AMBER_LIGHT, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    s.visible = false;
    s.raycast = () => {};
    // where the look comes from, as a halo is drawn: a halo stands behind its gems (see below)
    s.onBeforeRender = (_renderer, _scene, camera) => {
      if (!isEye(camera)) return;
      eye.setFromMatrixPosition(camera.matrixWorld);
      eyeKnown = true;
    };
    object.add(s);
    return s;
  });

  let groups: readonly FxGroup[] = [];
  let ground = 0;
  let now = 0;
  let flaredAt = -Infinity;
  let bursts: { at: Vec3; born: number }[] = [];
  let wet: { at: Vec3; born: number }[] = [];
  let steams: { at: Vec3; born: number }[] = [];
  const drawn = { flames: 0, embers: 0, puffs: 0, marks: 0 };

  return {
    object,
    set(next, level) {
      groups = next;
      ground = level;
      // the stains lie still: the frost round each group of ice, the scorch under each fire
      let k = 0;
      for (const g of groups) {
        if (g.bare || g.kind === "amber" || g.kind === "moon") continue;
        if (k >= MARKS_MOST) break;
        const m = marks[k++];
        const heat = g.kind === "heat";
        (m.material as THREE.MeshLambertMaterial).color.set(heat ? P.BLOCK_HEAT_CRUST : P.BLOCK_ICE_EDGE);
        (m.material as THREE.MeshLambertMaterial).opacity = heat ? 0.6 : 0.36;
        const room = heat ? 0.5 : 1.1;
        m.position.set((g.lo[0] + g.hi[0]) / 2, ground + 0.004, (g.lo[2] + g.hi[2]) / 2 + (heat ? 0 : 0.2));
        m.scale.set(g.hi[0] - g.lo[0] + room, 1, g.hi[2] - g.lo[2] + room);
        m.visible = true;
      }
      for (; k < MARKS_MOST; k++) marks[k].visible = false;
    },
    sparks(at) {
      bursts.push({ at, born: now });
    },
    flare() {
      flaredAt = now;
    },
    steam(at) {
      steams.push({ at, born: now });
      if (steams.length > STEAMS_MOST) steams.shift();
    },
    puddle(at) {
      wet.push({ at, born: now });
      if (wet.length > PUDDLES_MOST) wet.shift();
    },
    advance(time, night, still, waver, cheap) {
      now = time;
      const part = cheap ? 0.5 : 1;
      flameTime.value = still ? 0 : time;
      // a stone that lands presses the flames flat for a moment, and they stand higher after, and settle
      const since = time - flaredAt;
      const jump = still || since > 0.7 ? 1 : since < 0.1 ? 1 - 5 * since : 0.5 + 1.3 * Math.sin(((since - 0.1) / 0.6) * Math.PI) * (1 - (since - 0.1) / 0.6) + 0.5 * ((since - 0.1) / 0.6);
      let f = 0;
      let e = 0;
      let p = 0;
      let l = 0;
      const flamesMost = Math.floor(FLAMES_MOST * part);
      const heat = groups.filter((g) => g.kind === "heat" && !g.bare);
      const ice = groups.filter((g) => g.kind === "ice");
      // the flames: the high ones first, so when there are more than the most, the small ones are left out
      const spots = groups.filter((g) => g.kind === "heat").flatMap((g) => g.flames).filter((s) => s.seen).sort((a, b) => b.size * b.tall - a.size * a.tall);
      for (const s of spots) {
        if (f >= flamesMost) break;
        dummy.position.set(s.at[0], s.at[1], s.at[2]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(s.size, s.size * s.tall * jump, 1 + s.seed * 0.98);
        dummy.updateMatrix();
        flames.setMatrixAt(f++, dummy.matrix);
      }
      heat.forEach((g, gi) => {
        const top: Vec3 = g.flames.length ? g.flames[0].at : [(g.lo[0] + g.hi[0]) / 2, g.hi[1], (g.lo[2] + g.hi[2]) / 2];
        // the warm light on the ground under the fire: it wavers with the flame
        if (l < MARKS_MOST) {
          const m = lights[l++];
          (m.material as THREE.MeshBasicMaterial).color.setHex(P.BLOCK_FIRE_LIGHT);
          const wide = g.hi[0] - g.lo[0] + 4.2;
          m.position.set((g.lo[0] + g.hi[0]) / 2, ground + 0.008, (g.lo[2] + g.hi[2]) / 2 + 0.3);
          m.scale.set(wide * (0.96 + 0.04 * waver), 1, (g.hi[2] - g.lo[2] + 4.2) * (0.96 + 0.04 * waver));
          (m.material as THREE.MeshBasicMaterial).opacity = (LIGHT_DAY + (LIGHT_NIGHT - LIGHT_DAY) * night) * (0.8 + 0.2 * waver);
          m.visible = true;
        }
        if (still) return;
        // the embers: each flies up from a flame in an arc, carried by the wind, and goes out
        for (let k = 0; k < Math.ceil(EMBERS_EACH * part) && e < EMBERS_MOST; k++) {
          const phase = chance(gi + 1, k + 0.5);
          const turn = Math.floor(time / EMBER_LIFE + phase);
          const t = time / EMBER_LIFE + phase - turn;
          const from = g.flames.length ? g.flames[Math.floor(chance(turn, k + gi * 7) * g.flames.length)].at : top;
          if (g.flames.length && !g.flames.some((s) => s.seen)) continue;
          const out = (chance(turn + 3, k) - 0.5) * 1.1;
          dummy.position.set(from[0] + (out + WIND[0] * 1.5) * t, from[1] + 0.3 + 1.9 * t - 0.7 * t * t, from[2] + (chance(turn + 5, k) - 0.5) * 0.7 * t);
          dummy.rotation.set(t * 5, t * 3, 0);
          dummy.scale.setScalar(0.075 * (1 - t) * (t < 0.1 ? t * 10 : 1) + 0.0001);
          dummy.updateMatrix();
          embers.setMatrixAt(e++, dummy.matrix);
        }
        // a thin smoke over the fire
        for (let k = 0; k < Math.ceil(SMOKE_EACH * part) && p < PUFFS_MOST; k++) {
          const phase = chance(gi + 11, k + 0.3);
          const t = (time / SMOKE_LIFE + phase) % 1;
          dummy.position.set(top[0] + WIND[0] * 3 * t + Math.sin(time * 1.3 + k * 2.1) * 0.12, g.hi[1] + 0.75 + 1.9 * t, top[2] + WIND[2] * 3 * t);
          dummy.rotation.set(0, t * 2 + k, 0);
          dummy.scale.setScalar((0.14 + 0.24 * t) * Math.sin(Math.PI * t) + 0.0001);
          dummy.updateMatrix();
          puffs.setColorAt(p, tint.set(P.BLOCK_HEAT_ASH));
          puffs.setMatrixAt(p++, dummy.matrix);
        }
      });
      // the embers of the bursts
      bursts = bursts.filter((b) => time - b.born < BURST_LIFE && time >= b.born);
      if (!still) {
        bursts.forEach((b, bi) => {
          const t = (time - b.born) / BURST_LIFE;
          for (let k = 0; k < BURST_EMBERS && e < EMBERS_MOST; k++) {
            const a = chance(b.born + bi, k) * Math.PI * 2;
            const far = 0.5 + chance(b.born, k + 9) * 0.9;
            dummy.position.set(b.at[0] + Math.cos(a) * far * t, b.at[1] + (1.6 + chance(k, b.born) * 1.2) * t - 2.2 * t * t, b.at[2] + Math.sin(a) * far * t);
            dummy.rotation.set(t * 7, t * 4, 0);
            dummy.scale.setScalar(0.09 * (1 - t) + 0.0001);
            dummy.updateMatrix();
            embers.setMatrixAt(e++, dummy.matrix);
          }
        });
      }
      // the steam where heat eats ice: a column of small shreds seen through, white with a blue shade; each rises two or three blocks, widens, leans with the wind and melts to nothing,
      // so the floe that sinks and the stone that goes out are seen under it
      steams = steams.filter((s) => time - s.born < STEAM_COMES + STEAM_LIFE && time >= s.born);
      if (!still) {
        const each = Math.max(4, Math.min(Math.ceil(STEAM_EACH * part), Math.floor((PUFFS_MOST * 0.7) / Math.max(1, steams.length))));
        steams.forEach((s, si) => {
          for (let k = 0; k < each && p < PUFFS_MOST; k++) {
            const t = (time - s.born - (k / each) * STEAM_COMES) / STEAM_LIFE;
            if (t <= 0 || t >= 1) continue;
            const a = chance(s.born + si, k + 0.4) * Math.PI * 2;
            // it bursts up in the first fifth of its life, then widens, leans and melts; every third shred is the blue-grey under-side of the cloud, so it is read on grass and on sky
            const up = 1 - Math.pow(1 - t, 3);
            const out = (0.2 + 0.75 * t) * (0.35 + 0.65 * chance(k + 2, s.born + si));
            const under = k % 3 === 0;
            dummy.position.set(s.at[0] + Math.cos(a) * out + WIND[0] * 2.4 * t * t, s.at[1] + (under ? -0.1 : 0.1) + (1.5 + 1.3 * chance(k, si + 4)) * up, s.at[2] + Math.sin(a) * out * 0.6 + WIND[2] * 2.4 * t * t);
            dummy.rotation.set(t * 1.5 + k, t * 2, k);
            dummy.scale.setScalar((0.2 + 0.34 * t) * Math.min(1, t * 10) * (1 - t * t * t) + 0.0001);
            dummy.updateMatrix();
            puffs.setColorAt(p, tint.set(under ? P.BLOCK_STEAM_UNDER : P.BLOCK_ICE_FROST));
            puffs.setMatrixAt(p++, dummy.matrix);
          }
        });
      }
      // the cold mist of the ice: it comes from the foot of the group and creeps over the ground, low and wide, with the wind; with less motion it stands
      ice.forEach((g, gi) => {
        for (let k = 0; k < Math.ceil(MIST_EACH * part) && p < PUFFS_MOST; k++) {
          const phase = chance(gi + 21, k + 0.7);
          const turn = Math.floor(time / MIST_LIFE + phase);
          const t = still ? 0.25 + 0.5 * phase : time / MIST_LIFE + phase - turn;
          const along = chance(still ? k : turn, k + gi * 3);
          // many small shreds, each hardly seen: the mist is lighter than the ground only where they lie one over another
          const size = (0.13 + 0.2 * t + 0.08 * chance(k, gi + 2)) * Math.sin(Math.PI * Math.min(1, t * 1.1));
          dummy.position.set(g.lo[0] - 0.2 + along * (g.hi[0] - g.lo[0] + 0.4) + WIND[0] * 2 * t, ground + 0.07 + 0.05 * t, g.hi[2] + 0.34 + 0.8 * t);
          dummy.rotation.set(0, k + t, 0);
          dummy.scale.set(size * 1.6 + 0.0001, size * 0.3 + 0.0001, size * 1.2 + 0.0001);
          dummy.updateMatrix();
          puffs.setColorAt(p, tint.set(P.BLOCK_ICE_EDGE));
          puffs.setMatrixAt(p++, dummy.matrix);
        }
      });
      // the puddles: each lies, then dries from its rim inward
      wet = wet.filter((w) => time - w.born < PUDDLE_LIES + PUDDLE_DRIES);
      puddles.forEach((m, k) => {
        const w = wet[k];
        m.visible = w !== undefined;
        if (!w) return;
        const age = time - w.born;
        const size = Math.min(1, age / 0.3) * (age < PUDDLE_LIES ? 1 : 1 - (age - PUDDLE_LIES) / PUDDLE_DRIES);
        m.position.set(w.at[0], ground + 0.006, w.at[2]);
        m.scale.set(1.5 * size + 0.0001, 1, 1.3 * size + 0.0001);
      });
      // the treasure's own light on the ground: warm under the amber, blue under the moonstone, which breathes slowly; hardly seen by day, plain at night
      // (the light that went through a gem lies on the ground on the side away from the sun, in its colour, where a plain block has a grey shade; and a halo stands round it)
      let h = 0;
      for (const g of groups) {
        if ((g.kind !== "amber" && g.kind !== "moon") || l >= MARKS_MOST) continue;
        const m = lights[l++];
        const moon = g.kind === "moon";
        const breath = still ? 1 : 1 + 0.1 * Math.sin(time * 2.094 + g.lo[0] * 1.7);
        const basic = m.material as THREE.MeshBasicMaterial;
        basic.color.setHex(moon ? P.BLOCK_MOON_GLOW : P.BLOCK_AMBER);
        basic.opacity = (GEM_LIGHT_DAY + (GEM_LIGHT_NIGHT - GEM_LIGHT_DAY) * night) * breath * (moon ? 0.5 : 0.8);
        const tall = g.hi[1] - g.lo[1];
        m.position.set((g.lo[0] + g.hi[0]) / 2 + GEM_LIGHT_AWAY[0] * (0.6 + 0.25 * tall), ground + 0.008, (g.lo[2] + g.hi[2]) / 2 + GEM_LIGHT_AWAY[1] * (0.6 + 0.25 * tall));
        m.scale.set(g.hi[0] - g.lo[0] + 2.6 + 0.5 * tall, 1, g.hi[2] - g.lo[2] + 2.6 + 0.5 * tall);
        m.visible = true;
        if (h >= HALOS_MOST) continue;
        const halo = halos[h++];
        halo.material.color.setHex(moon ? P.BLOCK_MOON_NIGHT : P.BLOCK_AMBER_LIGHT);
        // (the amber is the sun of the pair, warm and bright; the moonstone is its moon, quiet and cold: its halo is half as wide and half as strong, and by day it has none)
        halo.material.opacity = moon ? HALO_NIGHT * night * breath * 0.5 : (HALO_DAY + (HALO_NIGHT - HALO_DAY) * night) * breath;
        halo.position.set((g.lo[0] + g.hi[0]) / 2, (g.lo[1] + g.hi[1]) / 2, (g.lo[2] + g.hi[2]) / 2);
        // (it stands behind the whole group, on the side away from the look: in the middle of the group it cut through the gems, and a beam of ten was lit below a slanting
        // line and dark above it)
        if (eyeKnown) away.set(halo.position.x - eye.x, 0, halo.position.z - eye.z).normalize();
        else away.set(0, 0, -1);
        halo.position.addScaledVector(away, Math.hypot(g.hi[0] - g.lo[0], g.hi[2] - g.lo[2]) / 2 + 0.4);
        // (the light is dense in its middle and nothing at its edge: to stand half a block out of the gems where it is still seen, it is twice as wide as they are and more)
        const out = moon ? 0.8 : 1.6;
        halo.scale.set((g.hi[0] - g.lo[0]) * 1.5 + out, tall * 1.5 + out, 1);
        halo.visible = true;
      }
      for (; h < HALOS_MOST; h++) halos[h].visible = false;
      for (; l < MARKS_MOST; l++) lights[l].visible = false;
      flames.count = f;
      embers.count = e;
      puffs.count = p;
      for (const mesh of [flames, embers, puffs]) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.boundingSphere = null;
      }
      if (puffs.instanceColor) puffs.instanceColor.needsUpdate = true;
      drawn.flames = f;
      drawn.embers = e;
      drawn.puffs = p;
      drawn.marks = marks.filter((m) => m.visible).length + wet.length + heat.length;
      return (!still && groups.length > 0) || wet.length > 0 || bursts.length > 0 || steams.length > 0;
    },
    counts: () => ({ ...drawn }),
    dispose() {
      flameShape.dispose();
      flameStuff.dispose();
      bitShape.dispose();
      emberStuff.dispose();
      puffStuff.dispose();
      flat.dispose();
      stain.dispose();
      light.dispose();
      for (const m of [...marks, ...puddles, ...lights]) (m.material as THREE.Material).dispose();
      for (const s of halos) s.material.dispose();
      flames.dispose();
      embers.dispose();
      puffs.dispose();
    },
  };
}
