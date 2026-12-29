import * as THREE from "three";
import { raw } from "../../kit/library";
import type { Tick } from "@/world/guest";
import { ENDS, GATE, middleAt } from "./data";
import * as P from "./palette";
import { runeSlab, runeTurn, type SlabCell } from "./runes";

/**
 * the rune gate at the blocked end of the cave: two leaves of cut stone between pillars, a riddle burning on them in lava, a crystal lamp for each riddle that was solved, and behind the leaves
 * the heart of the mountain: a cluster of crystals that is seen when all the lamps burn and the leaves have sunk into the ground. what it shows comes from runes.ts.
 */

/** the leaves and the frame: how wide the opening is, how high, how thick a leaf, how long the leaves sink */
const LEAF = { half: 1.28, high: 2.62, thick: 0.26, sink: 2.6 } as const;
const PILLAR = { wide: 0.46, deep: 0.62, high: 2.78 } as const;
const LINTEL = { high: 0.42, deep: 0.7 } as const;
/** the riddle on the leaves: the plane it is painted on (in blocks), its sheet (in pixels), how high its middle is */
const SHEET = { w: 2.44, h: 1.5, px: 896, py: 551, at: 1.78, over: 0.03 } as const;
/** the lamps: along the lintel, how large, how far apart */
const LAMP = { size: 0.1, step: 0.27, up: 0.02 } as const;

type Block = (at: readonly [number, number, number], size: readonly [number, number, number], turn: readonly [number, number, number], paint: { lit: number; dark: number; vein: number }, tone: number, cut?: number) => void;

const SLAB = { ...P.GATE, vein: 0 };
const FRAME = { ...P.GATE, vein: 0.9 };

/** the middle of the gate: it stands across the end of the way */
export const gateAt = (): readonly [number, number, number] => [middleAt(GATE.z).x, 0, GATE.z];

/** the frame, which never moves: it goes into the one shape of the rock */
export function layFrame(block: Block): void {
  const [x, , z] = gateAt();
  for (const side of [-1, 1]) {
    // three stones to a pillar, each a little turned
    for (let n = 0; n < 3; n++) block([x + side * (LEAF.half + PILLAR.wide / 2), (PILLAR.high / 3) * (n + 0.5), z], [PILLAR.wide, PILLAR.high / 3 - 0.02, PILLAR.deep], [0, side * (n - 1) * 0.03, 0], FRAME, 0.35 + 0.2 * n, 0.05);
  }
  block([x, PILLAR.high + LINTEL.high / 2, z], [2 * (LEAF.half + PILLAR.wide) + 0.2, LINTEL.high, LINTEL.deep], [0, 0, 0], FRAME, 0.7, 0.07);
  // the sill the leaves sink behind
  block([x, 0.05, z + 0.3], [LEAF.half * 2, 0.16, 0.24], [0, 0, 0], SLAB, 0.6, 0.04);
}
/** the two leaves, laid round the middle of the gate at the height of the ground */
export function layLeaves(block: Block): void {
  for (const side of [-1, 1]) block([side * (LEAF.half / 2), LEAF.high / 2, 0], [LEAF.half - 0.02, LEAF.high, LEAF.thick], [0, 0, 0], SLAB, 0.55 + side * 0.1, 0.05);
}

/** how wide each kind of cell is on the sheet, as a share of the height of its line */
const WIDE: Record<SlabCell["kind"], (text: string) => number> = { number: (t) => 0.34 + 0.52 * t.length, sign: () => 0.86, empty: () => 0.86, bracket: () => 0.42, equals: () => 0.8 };
const FACE = '"Alegreya", "Palatino Linotype", Palatino, Georgia, serif';

/** paints the riddle: the example on the upper line, "=" and the result on the lower one */
function paint(ink: CanvasRenderingContext2D, cells: readonly SlabCell[]): void {
  ink.clearRect(0, 0, SHEET.px, SHEET.py);
  if (cells.length === 0) return;
  const split = cells.findIndex((c) => c.kind === "equals");
  const lines = [cells.slice(0, split), cells.slice(split)];
  ink.textAlign = "center";
  ink.textBaseline = "middle";
  lines.forEach((line, row) => {
    const wide = line.reduce((sum, c) => sum + WIDE[c.kind](c.text), 0);
    const high = Math.min(SHEET.py * 0.42, (SHEET.px * 0.94) / wide);
    const y = SHEET.py * (row === 0 ? 0.28 : 0.76);
    let x = (SHEET.px - wide * high) / 2;
    for (const cell of line) {
      const w = WIDE[cell.kind](cell.text) * high;
      const mid = x + w / 2;
      x += w;
      if (cell.kind === "empty" || cell.kind === "sign") {
        // the place of a stone: a carved hollow, and the stone that was put into it
        const r = high * 0.38;
        ink.beginPath();
        ink.roundRect(mid - r, y - r, r * 2, r * 2, r * 0.35);
        ink.fillStyle = cell.kind === "empty" ? P.RUNE.hollow : P.RUNE.stone;
        ink.fill();
        ink.lineWidth = high * 0.045;
        ink.strokeStyle = cell.kind === "empty" ? P.RUNE.rim : P.RUNE.body;
        ink.stroke();
        if (cell.kind === "empty") continue;
      }
      ink.font = `700 ${Math.round(high * (cell.kind === "sign" ? 0.7 : 0.92))}px ${FACE}`;
      // the figure is cut into the stone: a dark edge, a wide glow, the body, the heart
      ink.lineJoin = "round";
      ink.lineWidth = high * 0.12;
      ink.strokeStyle = P.RUNE.cut;
      ink.strokeText(cell.text, mid, y);
      ink.shadowColor = P.RUNE.rim;
      ink.shadowBlur = high * 0.22;
      ink.fillStyle = P.RUNE.body;
      ink.fillText(cell.text, mid, y);
      ink.shadowBlur = 0;
      const fill = ink.createLinearGradient(0, y - high * 0.4, 0, y + high * 0.4);
      fill.addColorStop(0, P.RUNE.heart);
      fill.addColorStop(1, P.RUNE.body);
      ink.fillStyle = fill;
      ink.fillText(cell.text, mid, y);
    }
  });
}

const SHEET_FRAGMENT = /* glsl */ `
uniform sampler2D uSheet;
uniform float uGlow;
uniform vec3 uTint;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(uSheet, vUv);
  if (c.a < 0.01) discard;
  gl_FragColor = vec4(c.rgb * uGlow + uTint * c.a * dot(c.rgb, vec3(0.4)), c.a);
}`;
const PLAIN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/** the crystals behind the gate: where each stands across and back, how high, how it leans, which of the two colours. they stand close to the sill, so what stops the hero is seen */
const CRYSTALS = [
  { x: 0, z: -0.5, high: 2.2, lean: 0, turn: 0.2, warm: true },
  { x: -0.52, z: -0.42, high: 1.5, lean: 0.24, turn: 0.9, warm: false },
  { x: 0.55, z: -0.45, high: 1.65, lean: -0.26, turn: 0.5, warm: false },
  { x: -0.95, z: -0.5, high: 1.05, lean: 0.42, turn: 0.1, warm: true },
  { x: 0.98, z: -0.5, high: 0.95, lean: -0.44, turn: 1.2, warm: true },
  { x: -0.28, z: -0.24, high: 0.7, lean: 0.3, turn: 0.4, warm: true },
  { x: 0.3, z: -0.24, high: 0.6, lean: -0.32, turn: 0.8, warm: false },
] as const;
const CRYSTAL_FRAGMENT = /* glsl */ `
uniform vec3 uDeep;
uniform vec3 uTop;
uniform float uGlow;
varying vec3 vFace;
varying float vUp;
void main() {
  float side = 0.62 + 0.38 * dot(normalize(vFace), normalize(vec3(0.4, 0.5, 0.75)));
  gl_FragColor = vec4(mix(uDeep, uTop, vUp) * side * uGlow, 1.0);
}`;
const CRYSTAL_VERTEX = /* glsl */ `
varying vec3 vFace;
varying float vUp;
void main() { vFace = normalize(mat3(modelMatrix) * normal); vUp = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const BURST = { many: 60, long: 1.5 } as const;
const spread = (n: number, k: number): number => {
  const s = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

export type RuneGate = { object: THREE.Object3D; frame(tick: Tick): boolean; release(): void };

export function createGate(leaves: THREE.BufferGeometry, stuff: THREE.Material): RuneGate {
  const object = new THREE.Group();
  object.name = "cave.gate";
  object.position.set(...gateAt());

  const doors = new THREE.Group();
  doors.add(new THREE.Mesh(leaves, stuff));
  object.add(doors);

  const sheet = document.createElement("canvas");
  [sheet.width, sheet.height] = [SHEET.px, SHEET.py];
  const ink = sheet.getContext("2d");
  const texture = new THREE.CanvasTexture(sheet);
  texture.anisotropy = 4;
  const glow = { value: 1 };
  const tint = { value: new THREE.Color(0, 0, 0) };
  const sheetShape = new THREE.PlaneGeometry(SHEET.w, SHEET.h);
  const sheetStuff = new THREE.ShaderMaterial({ vertexShader: PLAIN_VERTEX, fragmentShader: SHEET_FRAGMENT, transparent: true, depthWrite: false, uniforms: { uSheet: { value: texture }, uGlow: glow, uTint: tint } });
  const riddle = new THREE.Mesh(sheetShape, sheetStuff);
  riddle.position.set(0, SHEET.at, LEAF.thick / 2 + SHEET.over);
  doors.add(riddle);

  const lampShape = new THREE.OctahedronGeometry(1).scale(1, 1.35, 0.8);
  const lampStuff = new THREE.MeshBasicMaterial({ toneMapped: false });
  const lamps = new THREE.InstancedMesh(lampShape, lampStuff, GATE.lamps);
  lamps.frustumCulled = false;
  object.add(lamps);
  const [dark, burning] = [raw(P.RUNE.lampOff), raw(P.RUNE.lampOn)];
  /** how much each lamp burns, 0 to 1 */
  const burns = new Float32Array(GATE.lamps);

  const crystalShape = new THREE.CylinderGeometry(0.62, 1, 0.78, 6).translate(0, 0.39, 0).toNonIndexed();
  const tip = new THREE.ConeGeometry(0.62, 0.22, 6).translate(0, 0.89, 0).toNonIndexed();
  for (const g of [crystalShape, tip]) g.computeVertexNormals();
  const heart = { value: 1 };
  const crystalStuffs = [P.CRYSTAL.warm, P.CRYSTAL.cool].map((c) => new THREE.ShaderMaterial({ vertexShader: CRYSTAL_VERTEX, fragmentShader: CRYSTAL_FRAGMENT, uniforms: { uDeep: { value: raw(c.deep) }, uTop: { value: raw(c.top) }, uGlow: heart } }));
  const crystals = new THREE.Group();
  for (const c of CRYSTALS) {
    const one = new THREE.Group();
    for (const shape of [crystalShape, tip]) one.add(new THREE.Mesh(shape, crystalStuffs[c.warm ? 0 : 1]));
    one.position.set(c.x, -0.04, c.z);
    one.rotation.set(0, c.turn, c.lean);
    one.scale.set(c.high * 0.15, c.high, c.high * 0.15);
    crystals.add(one);
  }
  object.add(crystals);

  const sparkShape = new THREE.OctahedronGeometry(1);
  const sparkStuff = new THREE.MeshBasicMaterial({ color: raw(P.LAVA.heart), toneMapped: false });
  const sparks = new THREE.InstancedMesh(sparkShape, sparkStuff, BURST.many);
  sparks.frustumCulled = false;
  sparks.visible = false;
  object.add(sparks);

  const dummy = new THREE.Object3D();
  const colour = new THREE.Color();
  let seen = -1;
  let mood = runeSlab().mood;
  /** the time since the mood came, and since the leaves began to sink; the leaves of a gate that was open when one came in are down already */
  let since = 9;
  let down = runeSlab().solved >= GATE.lamps ? 1 : 0;

  const lightLamps = (dt: number, still: boolean): boolean => {
    let moves = false;
    const lit = Math.min(GATE.lamps, runeSlab().solved);
    for (let n = 0; n < GATE.lamps; n++) {
      const goal = n < lit ? 1 : 0;
      if (burns[n] !== goal) {
        burns[n] = still ? goal : goal > burns[n] ? Math.min(1, burns[n] + dt / 0.7) : 0;
        moves = true;
      }
      // a lamp that catches fire swells past its size and settles
      const swell = 1 + 0.9 * Math.sin(Math.PI * burns[n]) * (goal === 1 ? 1 : 0);
      dummy.position.set((n - (GATE.lamps - 1) / 2) * LAMP.step, PILLAR.high + LINTEL.high / 2 + LAMP.up, LINTEL.deep / 2 + LAMP.size * 0.8 + 0.01);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(LAMP.size * swell);
      dummy.updateMatrix();
      lamps.setMatrixAt(n, dummy.matrix);
      lamps.setColorAt(n, colour.copy(dark).lerp(burning, burns[n]));
    }
    lamps.instanceMatrix.needsUpdate = true;
    if (lamps.instanceColor) lamps.instanceColor.needsUpdate = true;
    return moves;
  };
  const place = (): void => {
    // the leaves tremble first, then go down slowly
    const go = Math.max(0, (down - 0.12) / 0.88);
    const ease = go * go * (3 - 2 * go);
    const shiver = down > 0 && down < 1 ? Math.sin(down * 190) * 0.012 * (1 - go) : 0;
    doors.position.set(shiver, -ease * (LEAF.high + 0.12), 0);
    doors.visible = down < 1;
  };
  lightLamps(0, true);
  place();

  return {
    object,
    frame(tick) {
      const slab = runeSlab();
      let moves = false;
      if (seen !== runeTurn()) {
        seen = runeTurn();
        if (ink) paint(ink, slab.cells);
        texture.needsUpdate = true;
        if (slab.mood !== mood) {
          mood = slab.mood;
          since = 0;
        }
        moves = true;
      }
      const { dt, still } = tick;
      since += dt;
      if (lightLamps(dt, still)) moves = true;
      if (slab.solved >= GATE.lamps && down < 1) {
        down = still ? 1 : Math.min(1, down + dt / LEAF.sink);
        place();
        moves = true;
      }
      // the figures breathe as the lava does; a right filling flares up, a wrong one goes dim and red for a moment
      const flare = Math.exp(-since * 2.2);
      const breath = still ? 1 : 1 + 0.08 * Math.sin(tick.time * 2.1);
      glow.value = breath * (mood === "right" ? 1 + 1.3 * flare : mood === "wrong" ? 1 - 0.45 * flare : 1);
      tint.value.setRGB(mood === "wrong" ? 0.7 * flare : 0, 0, 0);
      heart.value = (still ? 1 : 1 + 0.1 * Math.sin(tick.time * 1.3)) + (mood === "right" ? 0.8 * flare : 0);
      const bursts = !still && mood === "right" && since < BURST.long;
      sparks.visible = bursts;
      if (bursts) {
        const t = since / BURST.long;
        for (let n = 0; n < BURST.many; n++) {
          const [a, fast] = [Math.PI * 2 * spread(n, 1), 0.6 + spread(n, 2)];
          dummy.position.set((spread(n, 3) - 0.5) * SHEET.w + Math.cos(a) * fast * t, SHEET.at + Math.sin(a) * fast * t + 0.7 * t - 1.6 * t * t, LEAF.thick / 2 + 0.12 + fast * 0.9 * t);
          dummy.scale.setScalar(Math.max(0.0001, 0.05 * Math.min(1, t * 10) * (1 - t)));
          dummy.rotation.set(a, t * 6, 0);
          dummy.updateMatrix();
          sparks.setMatrixAt(n, dummy.matrix);
        }
        sparks.instanceMatrix.needsUpdate = true;
      }
      return moves || !still;
    },
    release() {
      for (const o of [leaves, texture, sheetShape, sheetStuff, lampShape, lampStuff, lamps, crystalShape, tip, ...crystalStuffs, sparkShape, sparkStuff, sparks]) o.dispose();
    },
  };
}

/** (the depth of the gate and of what is behind it, for the checks: all of it stands between the hero and the end of the rock) */
export const GATE_ROOM = { front: GATE.z + LINTEL.deep / 2 + LAMP.size * 2, back: ENDS.north } as const;
