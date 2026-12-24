import * as THREE from "three";
import { workNow } from "../frames";
import * as P from "../palette";
import { handOver, type TravelBaton } from "./handoff";
import type { TravelAsk, TravelEvent, TravelPort, TravelTint } from "./link";
import { ALL_CAP, PACES, PLACE_CAP, VOICES_MOST, WHIRL, hash4, landingsOf, noteOf, orderOf, passed, tearsOf, timingOf, type Timing } from "./plan";
import { BACK_FRAGMENT, BACK_VERTEX, BLOCK_FRAGMENT, BLOCK_VERTEX, RUNE_FRAGMENT, RUNE_VERTEX, SPARK_FRAGMENT, SPARK_VERTEX } from "./shaders";
import { addRows, beginVoxels, createVoxels, endVoxels, type HeroBody, type Look, type Voxels } from "./voxels";

/**
 * the passage of cubes in the world's one loop (plan.ts has its motion, shaders.ts its programs): the place shown is made into blocks at the press, from its own frame (a small picture of
 * where each pixel lies, drawn once, and the frame itself made small; both read back a frame or two later, without the page waiting for the card), its blocks fly into a whirl, and when the
 * page says the next place is in the world its first frame is drawn out of sight, made into blocks the same way, and put together; then the real place is shown under the blocks, which fade.
 *
 * one instanced mesh holds both sets and the sparks are drawn from the same numbers; the programs are made once, when the engine is made, and warmed with the first frame of the world.
 * the view asks the engine each frame whether the world is drawn under it and whether the scene shown is to be made into blocks, and lets it draw over (view.ts).
 */

export type TravelEngine = TravelPort & {
  /** something of the passage is on the screen (its blocks, the fade, the fireflies that stay a while) */
  active(): boolean;
  /** the world is drawn under the passage in this frame */
  wantsWorld(): boolean;
  /** the scene shown in this frame is to be made into blocks (it is drawn to the screen first, and covered after when the world is not to be seen) */
  wantsCapture(): boolean;
  /** the scene was just drawn to the screen: it is made into blocks (read back later). `hide` are things of the scene that have no place of their own (the blades of grass) */
  /** `reach`: how far from the camera blocks are read (at least the walk's own reach); the view from above, far from what it looks at, reads further */
  capture(scene: THREE.Scene, camera: THREE.PerspectiveCamera, hide: readonly THREE.Object3D[], reach?: number): void;
  /** the programs are made and the reading of a scene is tried once, so no press makes them */
  warm(scene: THREE.Scene, camera: THREE.PerspectiveCamera, hide: readonly THREE.Object3D[]): void;
  advance(dt: number): void;
  draw(world: boolean, night: number): void;
  /** a passage handed over from another world (handoff.ts) is played here from its first frame: the blocks it brought (or its still picture, laid before `camera`) fall apart into the whirl */
  receive(b: TravelBaton, camera: THREE.PerspectiveCamera): void;
  /** a passage handed over waits for the place of this world to be ready (then the view says `arrive`) */
  awaiting(): boolean;
  /** this engine, as the giver of the blocks it hands over (a world does not take back what it gave) */
  readonly token: object;
  /** the numbers of the last passage, for the checks of development */
  stats(): TravelStats;
  dispose(): void;
};

export type TravelStats = { blocks: [number, number]; heroes: [number, number]; full: [boolean, boolean]; readMs: number[]; phase: string; g: number; startB: number; endB: number; mode: string };

/** the numbers of one instance: its middle and size, its colour and flags, its key, scatter and seeds */
const STRIDE = 12;
/** the small picture is this share of the page's size, each way (measured 23.12.2026: 1/4 keeps every step under 5 ms on a slowed processor) */
const CAPTURE_DIV = 4;
/** a block is about this many pixels of the page across on a page this tall, and nothing farther than the radius is made into blocks */
const BLOCK_PX = 20;
const PAGE_HEIGHT = 735;
const RADIUS = 46;
/** the rows of the small picture made into blocks in one frame: as many as this many milliseconds allow, at least this many */
const ROWS_MS = 5;
const ROWS_LEAST = 8;
/** the reading is given up after this many frames of waiting for the card (the frame is read all the same then) */
const FENCE_MOST = 8;
/** the blocks come over the picture of the place, before they fly, in this long; the passage with less motion fades out and in, each in this long */
const COVER = 0.06;
const FADE = 0.25;
/** the last blocks finish their click; then the real place is shown under the blocks, which fade in this long; the fireflies stay this long after the last block */
const POP_TAIL = 0.06;
const SETTLE = 0.22;
const FIRE = 2.4;
/** the whirl is heard again every this many seconds while the next place is made */
const WHIRL_EVERY = 0.55;
/** the size of a block in the whirl, in blocks, for a whirl of the sample's size */
const CUBE = 0.42;
/** the wave of light runs out from the hero over the place in the last of the putting together, this fast (blocks a second), for this long */
const WAVE_SPEED = 45;
const WAVE_TIME = 0.5;
/** the size of the rune, for a whirl of the sample's size */
const RUNE = 12;
/** the sky left stands behind the blocks as it was for this share of the wave, then dissolves into the whirl until the swap of the sets is half done */
const SKY_HOLD = 0.6;
/** a still picture handed over (the menu's) is laid as a wall this far before the camera, facing it (the face +z of the reading) */
const PICTURE_DEPTH = 12;
const PICTURE_FACE = 5;
/** the blocks of a still picture are this many times the size of a place's (a whole screen of picture goes into PLACE_CAP blocks) */
const PICTURE_COARSE = 2.6;
/** how deep the darkest pixels of the picture lie behind its brightest (blocks of the world) */
const PICTURE_RELIEF = 2.4;
/** a spark is this many pixels across at distance one, for a page this tall */
const SPARK_PX = 0.3;
/** the fireflies by night are this much brighter */
const NIGHT_GLOW = 0.9;
const NONE = new THREE.Color(0, 0, 0);

const TINTS: Record<TravelTint, number> = { wood: P.TRAVEL_WOOD, moon: P.TRAVEL_MOON, gold: P.TRAVEL_GOLD, rose: P.TRAVEL_ROSE };

type Phase = "idle" | "capA" | "readA" | "cover" | "fly" | "settle" | "fire" | "fadeOut" | "hold" | "fadeIn";
type CapB = "none" | "asked" | "want" | "reading" | "done";

/** what is known of one set: how many blocks, the camera it was seen with, the middle of its place, its sky */
type SetOf = { count: number; heroes: number; full: boolean; view: THREE.Matrix4; proj: THREE.Matrix4; origin: THREE.Vector3; top: THREE.Color; low: THREE.Color; sky: boolean };
/** a reading that is waited for: of which set, the fence, the frames waited, the next row to make into blocks, how it is read */
type Reading = { set: 0 | 1; fence: WebGLSync | null; frames: number; row: number; look: Look; w: number; h: number; began: number; /** the colours were read as the scene counts them (`redraw`), not as the screen shows them */ linear: boolean };

type Run = {
  ask: TravelAsk;
  t: Timing;
  mode: "cubes" | "fade";
  phase: Phase;
  /** the time within the phase (the cover, the settle, the fades), and the clock of the flight from the first block that tears off */
  clock: number;
  g: number;
  arrived: boolean;
  capB: CapB;
  readyB: number;
  startB: number;
  endB: number;
  tearFrom: number;
  landFrom: number;
  whirlNext: number;
  told: boolean;
  /** the passage was handed over from another world: it began with the blocks it brought, and waits for this world's place */
  handed: boolean;
};

/** a smooth step from a to b; before a moment that is not yet known (infinite) it is 0 */
const smooth = (a: number, b: number, x: number): number => {
  if (!Number.isFinite(a)) return 0;
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
/** a colour as the scene counts it, as the screen shows it (the curve of sRGB) */
const toScreen = (c: number): number => (c <= SRGB_KNEE ? c * SRGB_LOW : SRGB_SCALE * Math.pow(c, 1 / SRGB_GAMMA) - SRGB_LIFT);
const SRGB_KNEE = 0.0031308;
const SRGB_LOW = 12.92;
const SRGB_SCALE = 1.055;
const SRGB_GAMMA = 2.4;
const SRGB_LIFT = 0.055;
/** a moment far past any passage, for a set whose moment is not yet known */
const NEVER = 1e6;

export function createTravelEngine(renderer: THREE.WebGLRenderer): TravelEngine {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const floats = renderer.extensions.has("EXT_color_buffer_float");
  if (floats) renderer.extensions.get("EXT_color_buffer_float");

  /* ---------- the one mesh, the sparks, the ground behind, the rune ---------- */
  const data = new Float32Array(ALL_CAP * STRIDE);
  const buffer = new THREE.InstancedInterleavedBuffer(data, STRIDE);
  buffer.setUsage(THREE.DynamicDrawUsage);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const cubes = new THREE.InstancedBufferGeometry();
  cubes.setIndex(box.getIndex());
  cubes.setAttribute("position", box.getAttribute("position"));
  cubes.setAttribute("normal", box.getAttribute("normal"));
  const points = new THREE.InstancedBufferGeometry();
  points.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0], 3));
  for (const g of [cubes, points]) {
    g.setAttribute("iA", new THREE.InterleavedBufferAttribute(buffer, 4, 0));
    g.setAttribute("iB", new THREE.InterleavedBufferAttribute(buffer, 4, 4));
    g.setAttribute("iC", new THREE.InterleavedBufferAttribute(buffer, 4, 8));
    g.instanceCount = 0;
  }
  const motion = {
    uView0: { value: new THREE.Matrix4() },
    uView1: { value: new THREE.Matrix4() },
    uProj0: { value: new THREE.Matrix4() },
    uProj1: { value: new THREE.Matrix4() },
    uOrigin0: { value: new THREE.Vector3() },
    uOrigin1: { value: new THREE.Vector3() },
    uLocal0: { value: 0 },
    uLocal1: { value: 0 },
    uVis0: { value: 1 },
    uVis1: { value: 0 },
    uLand1: { value: 0 },
    uG: { value: 0 },
    uW: { value: 0 },
    uJ: { value: 0 },
    uD: { value: 1 },
    uArc: { value: 0 },
    uVH: { value: 0 },
    uVR: { value: 0 },
    uVD: { value: WHIRL.depth as number },
    /** the breath before the falling apart, 0 to 1 (the warm light, the motes that rise) */
    uBreath: { value: 0 },
    uGold: { value: new THREE.Color(P.TRAVEL_GOLD) },
  };
  const tint = { value: new THREE.Color(P.TRAVEL_WOOD) };
  /** how much it is night (0 to 1): the deep of the whirl, and the rim of light on the blocks in the air (they are not dark by night) */
  const nightness = { value: 0 };
  const blockMaterial = new THREE.ShaderMaterial({
    uniforms: { ...motion, uSpin: { value: 0 }, uCube: { value: CUBE }, uWave: { value: -1 }, uPop: { value: 1 }, uTint: tint, uAlpha: { value: 1 }, uNight: nightness },
    vertexShader: BLOCK_VERTEX,
    fragmentShader: BLOCK_FRAGMENT,
    transparent: true,
    depthTest: true,
    depthWrite: true,
  });
  const sparkMaterial = new THREE.ShaderMaterial({
    uniforms: { ...motion, uPx: { value: 1 }, uFire: { value: FIRE }, uNightGlow: { value: 1 }, uSpark: { value: new THREE.Color(P.TRAVEL_SPARK) }, uWarm: { value: new THREE.Color(P.TRAVEL_SPARK_WARM) }, uTint: tint },
    vertexShader: SPARK_VERTEX,
    fragmentShader: SPARK_FRAGMENT,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  /** the sky of each set as it was seen: a copy of the small frame, and a mask of where it was sky (made as the frame is read) */
  const skies = [0, 1].map(() => ({ rt: null as THREE.WebGLRenderTarget | null, mask: new Uint8Array(1), tex: new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat), has: false, lin: false }));
  const back = {
    uTopA: { value: new THREE.Color() },
    uLowA: { value: new THREE.Color() },
    uTopB: { value: new THREE.Color() },
    uLowB: { value: new THREE.Color() },
    uTop: { value: new THREE.Color() },
    uLow: { value: new THREE.Color() },
    uTint: tint,
    uHeart: { value: new THREE.Vector2(0.5, 0.6) },
    uAspect: { value: 1 },
    uInto: { value: 0 },
    uOut: { value: 0 },
    uNight: nightness,
    uAlpha: { value: 1 },
    uHasA: { value: 0 },
    uHasB: { value: 0 },
    uLinA: { value: 0 },
    uLinB: { value: 0 },
    uFrameA: { value: null as THREE.Texture | null },
    uMaskA: { value: skies[0].tex as THREE.Texture },
    uFrameB: { value: null as THREE.Texture | null },
    uMaskB: { value: skies[1].tex as THREE.Texture },
    uG: motion.uG,
    uGold: motion.uGold,
  };
  const backMaterial = new THREE.ShaderMaterial({ uniforms: back, vertexShader: BACK_VERTEX, fragmentShader: BACK_FRAGMENT, transparent: true, depthTest: false, depthWrite: false });
  const runeMaterial = new THREE.ShaderMaterial({
    uniforms: { uProjR: { value: new THREE.Matrix4() }, uVH: motion.uVH, uVD: motion.uVD, uSize: { value: RUNE }, uTint: tint, uA: { value: 0 }, uG: motion.uG, uRise: { value: 1 }, uGold: motion.uGold, uFeet: { value: new THREE.Vector3(0, -1.55, -4.2) }, uViewR: { value: new THREE.Matrix4() } },
    vertexShader: RUNE_VERTEX,
    fragmentShader: RUNE_FRAGMENT,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const cubeMesh = new THREE.Mesh(cubes, blockMaterial);
  const sparkPoints = new THREE.Points(points, sparkMaterial);
  const plane = new THREE.PlaneGeometry(2, 2);
  const backMesh = new THREE.Mesh(plane, backMaterial);
  const runeMesh = new THREE.Mesh(plane, runeMaterial);
  backMesh.renderOrder = -2;
  runeMesh.renderOrder = -1;
  sparkPoints.renderOrder = 1;
  const stage = new THREE.Scene();
  for (const o of [backMesh, runeMesh, cubeMesh, sparkPoints]) {
    o.frustumCulled = false;
    stage.add(o);
  }
  const eye = new THREE.Camera();

  /* ---------- the reading of a frame ---------- */
  const posMaterial = new THREE.ShaderMaterial({
    uniforms: { uRot: { value: new THREE.Matrix3() } },
    vertexShader: [
      "#include <common>",
      "#include <batching_pars_vertex>",
      "#include <skinning_pars_vertex>",
      "varying vec3 vView;",
      "void main() {",
      "#include <batching_vertex>",
      "#include <skinbase_vertex>",
      "#include <begin_vertex>",
      "#include <skinning_vertex>",
      "#include <project_vertex>",
      "  vView = mvPosition.xyz;",
      "}",
    ].join("\n"),
    fragmentShader: [
      "uniform mat3 uRot;",
      "varying vec3 vView;",
      "void main() {",
      "  vec3 n = normalize(cross(dFdx(vView), dFdy(vView)));",
      "  vec3 w = uRot * n;",
      "  vec3 a = abs(w);",
      "  float f;",
      "  if (a.x >= a.y && a.x >= a.z) f = w.x > 0.0 ? 1.0 : 2.0; else if (a.y >= a.z) f = w.y > 0.0 ? 3.0 : 4.0; else f = w.z > 0.0 ? 5.0 : 6.0;",
      "  gl_FragColor = vec4(vView, f);",
      "}",
    ].join("\n"),
    side: THREE.DoubleSide,
  });
  const targets = { w: 0, h: 0, fw: 0, fh: 0, pos: null as THREE.WebGLRenderTarget | null, col: null as THREE.WebGLRenderTarget | null };
  /**
   * the frame on the screen is made one picture first (a screen drawn smoothed has several points to a pixel), into a buffer of the very kind the screen has (a card refuses to resolve
   * into another kind), then small. which kind that is is tried once (`warm`); a card that refuses both draws the scene again into the small target instead (`redraw`)
   */
  const resolve = { mode: "untried" as "untried" | "blit" | "redraw", kind: 0, fbo: gl.createFramebuffer(), rb: gl.createRenderbuffer() };
  const reads = { pos: new Float32Array(0), col: new Uint8Array(0), pboPos: gl.createBuffer(), pboCol: gl.createBuffer() };
  const voxels: Voxels = createVoxels(PLACE_CAP);
  const sets: [SetOf, SetOf] = [0, 1].map(() => ({ count: 0, heroes: 0, full: false, view: new THREE.Matrix4(), proj: new THREE.Matrix4(), origin: new THREE.Vector3(), top: new THREE.Color(), low: new THREE.Color(), sky: false })) as [SetOf, SetOf];
  const tears = new Float32Array(PLACE_CAP);
  const lands = new Float32Array(PLACE_CAP);
  const size = new THREE.Vector2();
  const clear = new THREE.Color();
  const heart = new THREE.Vector3();
  const colours = { deep: new THREE.Color(), top: new THREE.Color(), low: new THREE.Color(), whirlTop: new THREE.Color(), whirlLow: new THREE.Color() };
  const readMs: number[] = [];
  let reading: Reading | null = null;
  let run: Run | null = null;
  let warmed = false;
  let lastStats: TravelStats = { blocks: [0, 0], heroes: [0, 0], full: [false, false], readMs, phase: "idle", g: 0, startB: 0, endB: 0, mode: "" };

  const fbo = (rt: THREE.WebGLRenderTarget): WebGLFramebuffer => (renderer.properties.get(rt) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer;

  /** the targets for the size of the page now: made again only when it changed */
  const fit = () => {
    const canvas = renderer.domElement;
    const w = Math.max(1, Math.round(canvas.clientWidth / CAPTURE_DIV));
    const h = Math.max(1, Math.round(canvas.clientHeight / CAPTURE_DIV));
    renderer.getDrawingBufferSize(size);
    const fw = Math.max(1, size.x);
    const fh = Math.max(1, size.y);
    if (w !== targets.w || h !== targets.h) {
      targets.pos?.dispose();
      targets.col?.dispose();
      targets.pos = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: true, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
      targets.col = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, depthBuffer: false });
      renderer.initRenderTarget(targets.pos);
      renderer.initRenderTarget(targets.col);
      reads.pos = new Float32Array(w * h * 4);
      reads.col = new Uint8Array(w * h * 4);
      for (const s of skies) {
        s.rt?.dispose();
        s.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, depthBuffer: false });
        renderer.initRenderTarget(s.rt);
        s.tex.dispose();
        s.mask = new Uint8Array(w * h);
        s.tex = new THREE.DataTexture(s.mask, w, h, THREE.RedFormat);
        // read with no blending: its two marks (sky, and a pixel kept as seen) never mix into a third
        s.tex.magFilter = THREE.NearestFilter;
        s.tex.minFilter = THREE.NearestFilter;
        s.has = false;
      }
      back.uMaskA.value = skies[0].tex;
      back.uMaskB.value = skies[1].tex;
      back.uFrameA.value = skies[0].rt?.texture ?? null;
      back.uFrameB.value = skies[1].rt?.texture ?? null;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, reads.pboPos);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, reads.pos.byteLength, gl.STREAM_READ);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, reads.pboCol);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, reads.col.byteLength, gl.STREAM_READ);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      targets.w = w;
      targets.h = h;
    }
    if ((fw !== targets.fw || fh !== targets.fh) && resolve.kind !== 0) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, resolve.rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, resolve.kind, fw, fh);
      gl.bindRenderbuffer(gl.RENDERBUFFER, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, resolve.fbo);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, resolve.rb);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      renderer.resetState();
      targets.fw = fw;
      targets.fh = fh;
    }
  };

  /** the frame on the screen into the small target, by the two blits; true when the card took them */
  const blitScreen = (): boolean => {
    const col = targets.col;
    if (!col) return false;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolve.fbo);
    gl.blitFramebuffer(0, 0, targets.fw, targets.fh, 0, 0, targets.fw, targets.fh, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, resolve.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fbo(col));
    gl.blitFramebuffer(0, 0, targets.fw, targets.fh, 0, 0, targets.w, targets.h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    renderer.resetState();
    return true;
  };

  /** which kind of buffer the screen resolves into: tried once, the kind the screen says it has first; with neither, the scene is drawn again into the small target */
  const tryResolve = () => {
    if (resolve.mode !== "untried") return;
    const alpha = gl.getContextAttributes()?.alpha === true;
    for (const kind of alpha ? [gl.RGBA8, gl.RGB8] : [gl.RGB8, gl.RGBA8]) {
      resolve.kind = kind;
      targets.fw = 0;
      fit();
      while (gl.getError() !== gl.NO_ERROR) {
        /* the errors of before are let go of */
      }
      blitScreen();
      if (gl.getError() === gl.NO_ERROR) {
        resolve.mode = "blit";
        return;
      }
    }
    resolve.mode = "redraw";
  };

  const hidden: THREE.Object3D[] = [];
  /** the scene drawn as where each pixel lies, into the small target: what has no place of its own is left out (points, lines, sprites, what is seen through) */
  const drawPositions = (scene: THREE.Scene, camera: THREE.PerspectiveCamera, hide: readonly THREE.Object3D[]) => {
    const pos = targets.pos;
    if (!pos) return;
    for (const o of hide) {
      if (o.visible) {
        hidden.push(o);
        o.visible = false;
      }
    }
    scene.traverseVisible((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      const first = Array.isArray(m) ? m[0] : m;
      if ((o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite || (first && ((first.transparent && first.opacity < 0.6) || first.depthWrite === false))) hidden.push(o);
    });
    for (const o of hidden) o.visible = false;
    const bg = scene.background;
    const fog = scene.fog;
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    posMaterial.uniforms.uRot.value.setFromMatrix4(camera.matrixWorld);
    scene.overrideMaterial = posMaterial;
    scene.background = null;
    scene.fog = null;
    renderer.setRenderTarget(pos);
    renderer.setClearColor(NONE, 0);
    renderer.clear(true, true, true);
    renderer.render(scene, camera);
    scene.overrideMaterial = null;
    scene.background = bg;
    scene.fog = fog;
    renderer.setRenderTarget(null);
    renderer.setClearColor(clear, alpha);
    for (const o of hidden) o.visible = true;
    hidden.length = 0;
  };

  /** how the frame is read into blocks: the camera's place, the pixels of the small picture for a block at distance one, the size of a block, the hero */
  const lookOf = (camera: THREE.PerspectiveCamera, hero: HeroBody | null, reach: number): Look => {
    const fov = (camera.fov * Math.PI) / 180;
    const page = renderer.domElement.clientHeight || PAGE_HEIGHT;
    return { M: camera.matrixWorld.elements.slice(), focal: targets.h / 2 / Math.tan(fov / 2), R: Math.max(RADIUS, reach), px: (BLOCK_PX * (page / PAGE_HEIGHT)) / CAPTURE_DIV, hero };
  };

  const capture = (scene: THREE.Scene, camera: THREE.PerspectiveCamera, hide: readonly THREE.Object3D[], reach = 0) => {
    if (!run) return;
    const set: 0 | 1 = run.phase === "capA" ? 0 : 1;
    tryResolve();
    fit();
    const { pos, col } = targets;
    if (!pos || !col) return;
    // the frame on the screen, made one picture and then small; a card that refuses draws the scene again into the small target, its colours then as the scene counts them
    if (resolve.mode === "blit") blitScreen();
    else {
      renderer.setRenderTarget(col);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
    }
    // the small frame is kept for the ground behind the blocks (the sky as it was)
    const keep = skies[set].rt;
    if (keep) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo(col));
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fbo(keep));
      gl.blitFramebuffer(0, 0, targets.w, targets.h, 0, 0, targets.w, targets.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      renderer.resetState();
      skies[set].lin = resolve.mode === "redraw" && renderer.outputColorSpace === THREE.SRGBColorSpace;
    }
    drawPositions(scene, camera, hide);
    // both read into buffers of the card; the page takes them when the fence says they are there
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo(pos));
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, reads.pboPos);
    gl.readPixels(0, 0, targets.w, targets.h, gl.RGBA, gl.FLOAT, 0);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo(col));
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, reads.pboCol);
    gl.readPixels(0, 0, targets.w, targets.h, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    renderer.resetState();
    const s = sets[set];
    camera.updateMatrixWorld();
    s.view.copy(camera.matrixWorldInverse);
    s.proj.copy(camera.projectionMatrix);
    const hero = run.ask.hero();
    if (hero) s.origin.set(hero.x, hero.y0, hero.z);
    else s.origin.set(camera.position.x, camera.position.y, camera.position.z);
    reading = { set, fence, frames: 0, row: 0, look: lookOf(camera, hero, reach), w: targets.w, h: targets.h, began: workNow(), linear: resolve.mode === "redraw" && renderer.outputColorSpace === THREE.SRGBColorSpace };
    if (set === 0) run.phase = "readA";
    else run.capB = "reading";
  };

  /** the reading, a frame at a time: wait for the fence, take the pictures, make the rows into blocks a band at a time; true when the set is whole */
  const read = (): boolean => {
    const r = reading;
    if (!r || !run) return false;
    if (r.fence) {
      r.frames++;
      const state = gl.clientWaitSync(r.fence, 0, 0);
      if (state !== gl.ALREADY_SIGNALED && state !== gl.CONDITION_SATISFIED && r.frames < FENCE_MOST) return false;
      gl.deleteSync(r.fence);
      r.fence = null;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, reads.pboPos);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, reads.pos);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, reads.pboCol);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, reads.col);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      beginVoxels(voxels);
      return false;
    }
    const began = workNow();
    // the rows from the bottom: the ground near the hero first
    while (r.row < r.h) {
      const to = Math.min(r.h, r.row + ROWS_LEAST);
      addRows(voxels, reads.pos, reads.col, r.w, r.h, r.row, to, r.look, skies[r.set].mask.length === r.w * r.h ? skies[r.set].mask : null);
      r.row = to;
      if (workNow() - began > ROWS_MS) break;
    }
    if (r.row < r.h) return false;
    endVoxels(voxels, r.look.hero);
    if (skies[r.set].mask.length === r.w * r.h) {
      skies[r.set].tex.needsUpdate = true;
      skies[r.set].has = true;
    }
    if (r.linear) {
      for (let i = 0; i < voxels.count; i++) {
        voxels.r[i] = toScreen(voxels.r[i]);
        voxels.g[i] = toScreen(voxels.g[i]);
        voxels.b[i] = toScreen(voxels.b[i]);
      }
      for (let i = 0; i < voxels.sky.length; i++) {
        voxels.sky[i] = toScreen(voxels.sky[i]);
        voxels.whole[i] = toScreen(voxels.whole[i]);
      }
    }
    place(r.set, run);
    readMs.push(Math.round(workNow() - r.began));
    reading = null;
    return true;
  };

  /** the blocks of a set written into the one buffer: set 0 from the first instance, set 1 after the most of a place */
  const place = (set: 0 | 1, now: Run) => {
    const s = sets[set];
    const base = set === 0 ? 0 : PLACE_CAP;
    const n = voxels.count;
    const origin: [number, number, number] = [s.origin.x, s.origin.y, s.origin.z];
    const { heroes } = orderOf(voxels, origin, now.ask.seed + set, data, STRIDE, base * STRIDE + 8);
    for (let i = 0; i < n; i++) {
      const k = (base + i) * STRIDE;
      data[k] = voxels.x[i];
      data[k + 1] = voxels.y[i];
      data[k + 2] = voxels.z[i];
      data[k + 3] = voxels.s[i];
      data[k + 4] = voxels.r[i];
      data[k + 5] = voxels.g[i];
      data[k + 6] = voxels.b[i];
      data[k + 7] = set * 16 + voxels.hero[i] * 8 + voxels.face[i];
    }
    s.count = n;
    s.heroes = heroes;
    s.full = voxels.full;
    // the ground behind the blocks: the sky of the frame where nothing stands; where there is none (a room: its ceiling and walls) the mean colour of that part of the frame
    s.sky = voxels.skyCount[0] + voxels.skyCount[1] > 0;
    const from = (k: number) => (voxels.skyCount[k] > 0 ? voxels.sky : voxels.whole);
    s.top.setRGB(from(0)[0], from(0)[1], from(0)[2]);
    s.low.setRGB(from(1)[3], from(1)[4], from(1)[5]);
    buffer.clearUpdateRanges();
    buffer.addUpdateRange(base * STRIDE, Math.max(1, n) * STRIDE);
    buffer.needsUpdate = true;
    if (set === 0) {
      cubes.instanceCount = n;
      points.instanceCount = n;
      tearsOf(data, STRIDE, 8, n, now.t, tears);
    } else {
      cubes.instanceCount = PLACE_CAP + n;
      points.instanceCount = PLACE_CAP + n;
      // the set before held its blocks past its own count: those left are made nothing
      for (let i = sets[0].count; i < PLACE_CAP; i++) data[i * STRIDE + 3] = 0;
      buffer.addUpdateRange(sets[0].count * STRIDE, (PLACE_CAP - sets[0].count) * STRIDE);
    }
  };

  const say = (what: TravelEvent["what"], n = 0, step = 0, pan = 0) => run?.ask.event?.({ what, n, step, pan });

  const begin = (ask: TravelAsk): boolean => {
    if (run && run.phase !== "fire") return false;
    const t = timingOf(PACES[ask.pace]);
    const cubesOk = floats && !ask.still;
    // a passage that goes on in another world with less motion needs no blocks: the page goes on at once, and the world that comes fades in
    if (ask.handOff && !cubesOk) {
      handOver({ pace: ask.pace, tint: ask.tint, seed: ask.seed, still: true, to: ask.handOff, set: null, picture: null, event: ask.event, done: ask.done }, token);
      ask.captured();
      return true;
    }
    run = { ask, t, mode: cubesOk ? "cubes" : "fade", phase: cubesOk ? "capA" : "fadeOut", clock: 0, g: 0, arrived: false, capB: "none", readyB: Infinity, startB: Infinity, endB: Infinity, tearFrom: 0, landFrom: 0, whirlNext: 0, told: false, handed: false };
    readMs.length = 0;
    sets[0].count = 0;
    sets[1].count = 0;
    cubes.instanceCount = 0;
    points.instanceCount = 0;
    tint.value.setHex(TINTS[ask.tint]);
    motion.uW.value = t.W;
    motion.uJ.value = t.J;
    motion.uD.value = t.D;
    motion.uArc.value = t.arc;
    motion.uVR.value = t.width;
    motion.uVH.value = WHIRL.lift * t.height;
    motion.uVD.value = WHIRL.depth * PACES[ask.pace].size;
    blockMaterial.uniforms.uSpin.value = t.spin;
    blockMaterial.uniforms.uCube.value = CUBE * PACES[ask.pace].size;
    runeMaterial.uniforms.uSize.value = RUNE * PACES[ask.pace].size;
    if (run.mode === "fade") say("fade");
    return true;
  };

  /** the place is in blocks: they are handed over to the world that comes (handoff.ts), and this world lets the passage go */
  const token = {};
  const handOn = (now: Run) => {
    const s = sets[0];
    const n = s.count;
    const ask = now.ask;
    handOver({
      pace: ask.pace,
      tint: ask.tint,
      seed: ask.seed,
      still: false,
      to: ask.handOff ?? "new",
      picture: null,
      event: ask.event,
      done: ask.done,
      set: {
        data: data.slice(0, n * STRIDE),
        count: n,
        heroes: s.heroes,
        view: Float32Array.from(s.view.elements),
        proj: Float32Array.from(s.proj.elements),
        origin: [s.origin.x, s.origin.y, s.origin.z],
        top: [s.top.r, s.top.g, s.top.b],
        low: [s.low.r, s.low.g, s.low.b],
        col: skies[0].has ? reads.col.slice() : null,
        mask: skies[0].has ? skies[0].mask.slice() : null,
        w: targets.w,
        h: targets.h,
        lin: skies[0].lin,
      },
    }, token);
    run = null;
    cubes.instanceCount = 0;
    points.instanceCount = 0;
    ask.captured();
  };

  /** the small frame and the mask of the sky a passage handed over brought: the ground behind its blocks */
  const handSky = { frame: null as THREE.DataTexture | null, mask: null as THREE.DataTexture | null };
  const picture = { canvas: null as HTMLCanvasElement | null };
  const IDENTITY = new THREE.Matrix4();

  /** a still picture laid as a wall of blocks before the camera: where each pixel lies on a plane at this depth, and its colour, read as a frame is read */
  const layPicture = (b: TravelBaton, camera: THREE.PerspectiveCamera) => {
    const p = b.picture;
    if (!p) return;
    fit();
    const { w, h } = targets;
    picture.canvas ??= document.createElement("canvas");
    const c = picture.canvas;
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(p.source, 0, 0, w, h);
    const img = ctx.getImageData(0, 0, w, h).data;
    const fov = (camera.fov * Math.PI) / 180;
    const up = Math.tan(fov / 2) * PICTURE_DEPTH;
    const across = up * camera.aspect;
    for (let py = 0; py < h; py++) {
      // the frame is read from the bottom row, as the card reads it; the picture's rows go from the top
      const from = (h - 1 - py) * w * 4;
      for (let x = 0; x < w; x++) {
        const i = (py * w + x) * 4;
        reads.col[i] = img[from + x * 4];
        reads.col[i + 1] = img[from + x * 4 + 1];
        reads.col[i + 2] = img[from + x * 4 + 2];
        reads.col[i + 3] = img[from + x * 4 + 3];
        // a little relief: the darker a pixel, the deeper it lies (still where it was on the screen), so the wall is of cubes with sides and not flat cards
        const lum = (img[from + x * 4] * 0.3 + img[from + x * 4 + 1] * 0.55 + img[from + x * 4 + 2] * 0.15) / 255;
        const deep = PICTURE_DEPTH + PICTURE_RELIEF * (1 - lum);
        reads.pos[i] = (((x + 0.5) / w) * 2 - 1) * across * (deep / PICTURE_DEPTH);
        reads.pos[i + 1] = (((py + 0.5) / h) * 2 - 1) * up * (deep / PICTURE_DEPTH);
        reads.pos[i + 2] = -deep;
        reads.pos[i + 3] = PICTURE_FACE;
      }
    }
    const s = sets[0];
    s.view.copy(IDENTITY);
    s.proj.copy(camera.projectionMatrix);
    s.origin.set(0, 0, -PICTURE_DEPTH);
    beginVoxels(voxels);
    const focal = h / 2 / Math.tan(fov / 2);
    const page = renderer.domElement.clientHeight || PAGE_HEIGHT;
    // the picture fills the whole screen with no sky: its blocks are coarser, so all of it goes into the blocks a place may have
    addRows(voxels, reads.pos, reads.col, w, h, 0, h, { M: IDENTITY.elements, focal, R: PICTURE_DEPTH * 2, px: (PICTURE_COARSE * BLOCK_PX * (page / PAGE_HEIGHT)) / CAPTURE_DIV, hero: null });
    endVoxels(voxels, null);
    skies[0].has = false;
  };

  const receive = (b: TravelBaton, camera: THREE.PerspectiveCamera) => {
    const t = timingOf(PACES[b.pace]);
    const ask: TravelAsk = { pace: b.pace, still: b.still, tint: b.tint, seed: b.seed, hero: () => null, captured: () => {}, done: () => b.done?.(), event: b.event };
    // with neither blocks nor a picture (a world that comes beside the one left, the camp's training) only the putting together is played, out of the whirl
    const cubesOk = floats && !b.still;
    run = { ask, t, mode: cubesOk ? "cubes" : "fade", phase: cubesOk ? "fly" : "hold", clock: 0, g: 0, arrived: false, capB: "none", readyB: Infinity, startB: Infinity, endB: Infinity, tearFrom: 0, landFrom: 0, whirlNext: 0, told: false, handed: true };
    readMs.length = 0;
    sets[1].count = 0;
    tint.value.setHex(TINTS[b.tint]);
    motion.uW.value = t.W;
    motion.uJ.value = t.J;
    motion.uD.value = t.D;
    motion.uArc.value = t.arc;
    motion.uVR.value = t.width;
    motion.uVH.value = WHIRL.lift * t.height;
    motion.uVD.value = WHIRL.depth * PACES[b.pace].size;
    blockMaterial.uniforms.uSpin.value = t.spin;
    blockMaterial.uniforms.uCube.value = CUBE * PACES[b.pace].size;
    runeMaterial.uniforms.uSize.value = RUNE * PACES[b.pace].size;
    if (!cubesOk) {
      cubes.instanceCount = 0;
      points.instanceCount = 0;
      return;
    }
    fit();
    if (b.set) {
      const h = b.set;
      const s = sets[0];
      data.set(h.data.subarray(0, Math.min(h.count, PLACE_CAP) * STRIDE), 0);
      s.count = Math.min(h.count, PLACE_CAP);
      s.heroes = h.heroes;
      s.full = false;
      s.view.fromArray(h.view);
      s.proj.fromArray(h.proj);
      s.origin.set(...h.origin);
      s.top.setRGB(...h.top);
      s.low.setRGB(...h.low);
      handSky.frame?.dispose();
      handSky.mask?.dispose();
      handSky.frame = null;
      handSky.mask = null;
      skies[0].has = false;
      if (h.col && h.mask) {
        handSky.frame = new THREE.DataTexture(h.col, h.w, h.h, THREE.RGBAFormat);
        handSky.mask = new THREE.DataTexture(h.mask, h.w, h.h, THREE.RedFormat);
        for (const tex of [handSky.frame, handSky.mask]) {
          tex.magFilter = tex === handSky.mask ? THREE.NearestFilter : THREE.LinearFilter;
          tex.minFilter = tex.magFilter;
          tex.needsUpdate = true;
        }
        back.uFrameA.value = handSky.frame;
        back.uMaskA.value = handSky.mask;
        skies[0].has = true;
        skies[0].lin = h.lin;
      }
      buffer.clearUpdateRanges();
      buffer.addUpdateRange(0, Math.max(1, s.count) * STRIDE);
      buffer.needsUpdate = true;
      cubes.instanceCount = s.count;
      points.instanceCount = s.count;
      tearsOf(data, STRIDE, 8, s.count, t, tears);
    } else if (b.picture) {
      layPicture(b, camera);
      place(0, run);
    } else {
      sets[0].count = 0;
      skies[0].has = false;
      colours.deep.setHex(P.TRAVEL_DEEP_DAY);
      sets[0].top.copy(colours.deep).lerp(tint.value, 0.22);
      sets[0].low.copy(colours.deep).lerp(tint.value, 0.4);
      cubes.instanceCount = 0;
      points.instanceCount = 0;
      // the whirl is there from the first frame
      run.g = run.t.swap;
    }
    if (sets[0].count > 0) say("crumble", sets[0].count);
  };

  const finish = () => {
    const ask = run?.ask;
    if (run) run.told = true;
    ask?.done();
  };

  /** one frame of the flight: the clock, the crossing of the sets, the putting together, and what is heard */
  const fly = (now: Run, dt: number) => {
    const t = now.t;
    const was = now.g;
    now.g += dt;
    const g = now.g;
    // the blocks that tore off in this frame: a crackle, heard from where they are
    const from = now.tearFrom;
    now.tearFrom = passed(tears, sets[0].count, from, g);
    if (now.tearFrom > from) say("tear", now.tearFrom - from, 0, hash4(from, now.tearFrom, 0, now.ask.seed) * 2 - 1);
    // the whirl, again and again while the next place is not yet put together
    if (g >= now.whirlNext && g < now.startB + t.T * 0.5 && g > t.W) {
      say("whirl", 0, 0, Math.sin(g * 2.1) * 0.6);
      now.whirlNext = g + WHIRL_EVERY;
    }
    if (now.capB === "done" && now.startB < Infinity) {
      const lf = now.landFrom;
      now.landFrom = passed(lands, sets[1].count, lf, g);
      const n = now.landFrom - lf;
      if (n > 0) {
        const note = noteOf(lf / Math.max(1, sets[1].count));
        say("click", Math.min(n, VOICES_MOST), note.step, hash4(lf, n, 1, now.ask.seed) * 1.4 - 0.7);
      }
      if (was < now.endB && g >= now.endB) say("done", 0, 0, 0);
      if (g >= now.endB + POP_TAIL) {
        now.phase = "settle";
        // the out breath: a gust goes over the place whole again
        say("gust");
        now.clock = 0;
      }
    }
  };

  const advanceRun = (now: Run, dt: number) => {
    if (now.capB === "asked") now.capB = "want";
    if (now.capB === "reading" && read()) {
      now.capB = "done";
      // the next place is in the whirl from now (or from the swap, when it came early), and is put together half a crossing later
      now.readyB = Math.max(now.g, now.t.swap);
      now.startB = Math.max(now.t.start, now.readyB + now.t.cross / 2);
      landingsOf(data, STRIDE, PLACE_CAP * STRIDE + 8, sets[1].count, now.startB, now.t, lands);
      now.endB = sets[1].count > 0 ? lands[sets[1].count - 1] : now.startB;
      now.landFrom = 0;
    }
    switch (now.phase) {
      case "readA":
        if (!read()) return;
        // the breath: the place holds still in warm light before it falls apart (the blocks lie over it as it was seen)
        now.phase = "cover";
        now.clock = 0;
        say("breath");
        return;
      case "cover":
        now.clock += dt;
        if (now.clock >= Math.max(COVER, now.t.breath) && now.ask.handOff) {
          handOn(now);
          return;
        }
        if (now.clock >= Math.max(COVER, now.t.breath)) {
          now.phase = "fly";
          now.g = 0;
          say("crumble", sets[0].count);
          now.ask.captured();
        }
        return;
      case "fly":
        fly(now, dt);
        return;
      case "settle":
        now.g += dt;
        now.clock += dt;
        if (now.clock >= SETTLE) {
          now.phase = "fire";
          finish();
        }
        return;
      case "fire":
        now.g += dt;
        if (now.g > now.endB + FIRE) run = null;
        return;
      case "fadeOut":
        now.clock += dt;
        if (now.clock >= FADE) {
          now.phase = "hold";
          now.clock = 0;
          now.ask.captured();
        }
        return;
      case "hold":
        if (now.arrived) {
          now.phase = "fadeIn";
          now.clock = 0;
          say("clear");
        }
        return;
      case "fadeIn":
        now.clock += dt;
        if (now.clock >= FADE) {
          finish();
          run = null;
        }
        return;
      default:
        return;
    }
  };

  /** the uniforms of the frame: the clocks of both sets, how much each is seen, the colours behind, the rune */
  const dress = (now: Run, night: number) => {
    const t = now.t;
    const g = now.g;
    colours.deep.setHex(P.TRAVEL_DEEP_DAY).lerp(clear.setHex(P.TRAVEL_DEEP_NIGHT), night);
    back.uAspect.value = renderer.domElement.clientWidth / Math.max(1, renderer.domElement.clientHeight);
    back.uNight.value = night;
    if (now.mode === "fade") {
      back.uTop.value.copy(colours.deep).lerp(tint.value, 0.18);
      back.uLow.value.copy(colours.deep).lerp(tint.value, 0.32);
      back.uInto.value = 1;
      back.uOut.value = 0;
      back.uAlpha.value = now.phase === "fadeOut" ? smooth(0, FADE, now.clock) : now.phase === "fadeIn" ? 1 - smooth(0, FADE, now.clock) : 1;
      runeMaterial.uniforms.uA.value = 0;
      return;
    }
    const shown = now.readyB;
    motion.uG.value = g;
    motion.uLocal0.value = g;
    motion.uLocal1.value = now.startB < Infinity ? t.T - (g - now.startB) : t.T + 1;
    motion.uVis0.value = 1 - smooth(shown, shown + t.cross, g);
    motion.uVis1.value = now.capB === "done" ? smooth(shown, shown + t.cross, g) : 0;
    motion.uLand1.value = Math.min(NEVER, now.startB + t.T);
    motion.uView0.value.copy(sets[0].view);
    motion.uProj0.value.copy(sets[0].proj);
    motion.uOrigin0.value.copy(sets[0].origin);
    motion.uView1.value.copy(sets[1].view);
    motion.uProj1.value.copy(sets[1].proj);
    motion.uOrigin1.value.copy(sets[1].origin);
    // the blocks come over the picture at first, and fade over the real place at the end
    blockMaterial.uniforms.uAlpha.value = now.phase === "cover" ? smooth(0, COVER, now.clock) : now.phase === "settle" ? 1 - smooth(0, SETTLE, now.clock) : now.phase === "fire" ? 0 : 1;
    cubeMesh.visible = now.phase !== "fire" && now.phase !== "readA" && now.phase !== "capA";
    sparkPoints.visible = now.phase === "cover" || now.phase === "fly" || now.phase === "settle" || now.phase === "fire";
    // the breath: it grows over the cover, and lets go as the first blocks tear off
    const breathing = now.phase === "cover" ? smooth(0, Math.max(COVER, t.breath), now.clock) : now.phase === "fly" ? 1 - smooth(0, t.W * 1.5 + 0.001, g) : 0;
    // blocks handed over are not warmed again (the page left warmed its own picture: game-backdrop.css); warmed twice they came out pale
    motion.uBreath.value = now.phase === "cover" || (now.phase === "fly" && !now.handed) ? breathing : 0;
    const waveFrom = now.endB - WAVE_TIME;
    blockMaterial.uniforms.uWave.value = now.capB === "done" && g > waveFrom ? (g - waveFrom) * WAVE_SPEED : -1;
    sparkMaterial.uniforms.uPx.value = (SPARK_PX * renderer.domElement.clientHeight * renderer.getPixelRatio()) / 2;
    sparkMaterial.uniforms.uNightGlow.value = 1 + NIGHT_GLOW * night;
    // behind: the sky left as it was seen, kept while the first blocks tear off and dissolving into the deep of the whirl (in the light of the place gone to), then the sky come to
    const into = smooth(t.W * SKY_HOLD, t.swap + t.cross / 2, g);
    // the sky come to (a small soft picture: far trees and hills in it are blurred patches) comes late, when most blocks have landed in front of it
    const out = now.startB < Infinity ? smooth(now.startB + t.T * 0.6, now.endB, g) : 0;
    back.uTop.value.copy(colours.deep).lerp(tint.value, 0.22);
    back.uLow.value.copy(colours.deep).lerp(tint.value, 0.4);
    back.uTopA.value.copy(sets[0].top);
    back.uLowA.value.copy(sets[0].low);
    back.uTopB.value.copy(sets[1].top);
    back.uLowB.value.copy(sets[1].low);
    back.uHasA.value = skies[0].has ? 1 : 0;
    back.uHasB.value = skies[1].has && now.capB === "done" ? 1 : 0;
    back.uLinA.value = skies[0].lin ? 1 : 0;
    back.uLinB.value = skies[1].lin ? 1 : 0;
    back.uInto.value = into;
    back.uOut.value = out;
    back.uAlpha.value = 1;
    // the circle lies on the ground in the breath, rises into the heart of the whirl as the place falls apart, and stands there till the place come to is put together
    const rise = now.phase === "cover" ? 0 : smooth(0, t.swap, g);
    runeMaterial.uniforms.uRise.value = rise;
    runeMaterial.uniforms.uA.value = (now.phase === "cover" ? breathing : Math.max(smooth(t.W, t.swap, g), now.handed ? 0 : 1 - rise)) * (1 - out);
    const proj = now.capB === "done" ? sets[1].proj : sets[0].proj;
    runeMaterial.uniforms.uProjR.value.copy(proj);
    heart.set(0, motion.uVH.value, -motion.uVD.value).applyMatrix4(proj);
    back.uHeart.value.set(heart.x * 0.5 + 0.5, heart.y * 0.5 + 0.5);
  };

  const stats = (): TravelStats => {
    if (run) lastStats = { blocks: [sets[0].count, sets[1].count], heroes: [sets[0].heroes, sets[1].heroes], full: [sets[0].full, sets[1].full], readMs: readMs.slice(), phase: run.phase, g: run.g, startB: run.startB, endB: run.endB, mode: run.mode };
    else lastStats = { ...lastStats, phase: "idle" };
    return lastStats;
  };

  return {
    depart: begin,
    arrive() {
      if (!run) return;
      run.arrived = true;
      if (run.mode === "cubes" && run.capB === "none") run.capB = "asked";
    },
    busy: () => run !== null && run.phase !== "fire",
    active: () => run !== null,
    receive,
    awaiting: () => run !== null && run.handed && !run.arrived,
    token,
    wantsWorld() {
      if (!run) return true;
      const p = run.phase;
      return p === "capA" || p === "readA" || p === "cover" || p === "settle" || p === "fire" || p === "fadeOut" || p === "fadeIn";
    },
    wantsCapture: () => run !== null && (run.phase === "capA" || run.capB === "want"),
    capture,
    warm(scene, camera, hide) {
      if (warmed) return;
      warmed = true;
      renderer.compile(stage, eye);
      if (!floats) return;
      // the frame just drawn is on the screen: the blits are tried on it, and the scene is drawn once as where its pixels lie (the programs of the reading are made now)
      tryResolve();
      fit();
      drawPositions(scene, camera, hide);
    },
    advance(dt) {
      if (run) advanceRun(run, dt);
    },
    draw(world, night) {
      if (!run) return;
      dress(run, night);
      const fade = run.mode === "fade";
      backMesh.visible = fade ? run.phase !== "fadeIn" || back.uAlpha.value > 0 : !world;
      // in the breath the circle of runes kindles on the ground over the place still seen
      runeMesh.visible = !fade && (!world || run.phase === "cover");
      // on the ground it is drawn over the blocks of the place (they are the place itself then), behind them once it stands in the whirl
      runeMesh.renderOrder = run.phase === "cover" ? 10 : -1;
      // it lies on the ground round the hero's feet (in the world, seen by the place's own camera), or before the eye when there is no hero
      const feet = runeMaterial.uniforms.uFeet.value as THREE.Vector3;
      const viewR = runeMaterial.uniforms.uViewR.value as THREE.Matrix4;
      if (sets[0].heroes > 0) {
        feet.copy(sets[0].origin);
        viewR.copy(sets[0].view);
      } else {
        feet.set(0, -1.55, -4.2);
        viewR.identity();
      }
      if (fade) {
        cubeMesh.visible = false;
        sparkPoints.visible = false;
      }
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      if (world) renderer.clearDepth();
      else renderer.clear(true, true, true);
      renderer.render(stage, eye);
      renderer.autoClear = auto;
    },
    stats,
    dispose() {
      if (reading?.fence) gl.deleteSync(reading.fence);
      gl.deleteBuffer(reads.pboPos);
      gl.deleteBuffer(reads.pboCol);
      targets.pos?.dispose();
      targets.col?.dispose();
      gl.deleteFramebuffer(resolve.fbo);
      gl.deleteRenderbuffer(resolve.rb);
      for (const d of [box, cubes, points, plane, blockMaterial, sparkMaterial, backMaterial, runeMaterial, posMaterial]) d.dispose();
      for (const s of skies) {
        s.rt?.dispose();
        s.tex.dispose();
      }
      handSky.frame?.dispose();
      handSky.mask?.dispose();
    },
  };
}
