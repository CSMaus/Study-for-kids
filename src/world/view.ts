import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { instancesMoved } from "./bounds";
import { bushMeshes, createBushLook } from "./bushView";
import { PLATFORM_LAWN, bareOf, type GrassGround } from "./grass";
import { createGrassField } from "./grassView";
import { WIND_TIME } from "./wind";
import { FAR, FOV, NARROW_PAGE, NEAR, NO_BANDS, anchorSpots, cameraFor, makeProjector, pixelsPerBlock, sideOf, thinBoost, toolsReserve, withBands, type Bands, type CameraName, type CameraPose, type Side } from "./cameras";
import { TAP_PIXELS, actionOf, applyCommand, commandOf, gestureAt, groundAt, keysReach, type Gesture, type Point, type Pose } from "./cameraMove";
import { CROWN_RISE, catAt, catPlanSteps, previewCats, type CatPlan, type CatPose } from "./cat";
import { createCreatures, type CatRig, type RewardRig } from "./creatures";
import { hearCreature } from "./creatureEar";
import { MOON_FROM, doorLampAt, lightAt, moveNight, nightGiven } from "./daylight";
import { createFrameMeter, frameMeter, setFrameMeter, workNow } from "./frames";
import { qualityGiven, shareOf, type Quality } from "./quality";
import { lensAllowed, type Lens } from "./lens";
import { createLensPass, type LensPass } from "./lensPass";
import { BADGE, GROW, LEAVE_PAUSE, STAGGER, glowAt, opacityAt, planLabels, shownAt, stillTime, tagsOf, type Planned } from "./labels";
import { Hidden } from "./hidden";
import { awayFromRects, insideRects, overRects, touchesRects, unionBoxes, type Driver, type Guest, type Rect, type Stage, type Tick } from "./guest";
import { popScale, popping } from "./example/motion";
import { PLATFORM, plantFootprints, plants, treeBlocks, visiblePlants, wildflowers, type Bush, type Tree } from "./layout";
import { faceMaterial, faceTexture } from "./faces";
import { crownMaterial, crownsGeometry } from "../look/crown";
import { fountainStuff } from "../look/water";
import { lookMode } from "../look/mode";
import { NO_SHADE, SHADOW_MARGIN, SHADOW_PLACE_STEPS, SHADOW_STEP, SHADOW_TURN_STEPS, SUN_FROM, SUN_SHADOW, fadingSunShadow, lookLightAt, mixHex, onlyInShade } from "../look/light";
import { BED_MODELS, bedModel, bedStands, bunchModel, bunchStands, inBed, ofBeds } from "../look/beds";
import { takeAgain } from "../look/again";
import { byHeight, shadeTwin } from "../look/forms";
import { meadowGround } from "../look/meadow";
import { fitTo, hasModel, model, modelNow, nightShine, stand, type Model, type Stood } from "../look/models";
import { skyBodies } from "../look/skyBodies";
import { timberGeometry, timberMaterial } from "../look/timber";
import { treesOf } from "../look/trees";
import { lightAfar, postGeometry, wattleGeometry } from "../look/wattle";
import { builtHouses, houseOfPart, layPart, noteWalls, type BuiltHouse, type Part as HousePart } from "../look/builtHouse";
import { Faces } from "../look/masonry";
import { FOUNTAIN_MODEL, HOUSE_FAR, HOUSE_MODEL, fountainsIn, framePanes, houseTurn, housesIn, ofFountain, ofHouseShell, paleWalls } from "../look/houses";

/** the models of the trees of the new look (src/assets/look), how much of a tree stands over the last block of its trunk, how wide a tree may be, how the trees are turned from one another, and how far under the middle of its first block the foot of a tree is */
// (the light models: a wood of the full ones, 13 and 47 thousand triangles a tree, is too dear for the screen)
const TREE_MODEL = { leaves: "tree-round-leafy", blossom: "tree-blossom-leafy" } as const;
const TREE_OVER = 3.3;
const TREE_WIDE = 4.6;
const TREE_TURN = 2.399;
/** how deep a cat sits in the leaves of the top of a tree */
const SEAT_SINK = 0.35;
/** how high the earth of a bed of the new look lies over the ground, and how deep the stems of a bunch go into what it stands on */
const BED_SOIL = 0.14;
const BUNCH_IN = 0.06;
/** the beds and the bunches stand by pieces of the ground this wide */
const BED_PIECE = 7;
const BLOCK_FOOT = 0.5;
/** the light models of the wild flowers of the new look: `flower-0-far` … */
const FLOWER_MODEL = "flower-";
const FLOWER_LIGHT = "-far";
const FLOWER_MODELS = 3;
// a flower of the picture (a bed of the square, a yard) is this many times the model: the model is a flower of the meadow, the old flower of a bed is 0.8 high
const BED_FLOWER = 1.6;
// a wild flower of the lawn is this many times the model (the model is 0.3 to 0.38 high, its head 0.2 wide): its head is read from ten blocks
const WILD_FLOWER = 1.05;
// the lamp of the picture in the new look: the model of a lantern, its foot on the ground; the part of its light is the one whose stuff is named so in the file
const LANTERN_MODEL = "lantern-far";
const LANTERN_LIGHT = "Glow";
import { MATERIALS, faceTextures, type MaterialId } from "./materials";
import { Holding, pixelTexture } from "./shared";
import { WATER_TILE, waterFrame, waterFrameAt } from "./water";
import { PAINTINGS, atlas, type PaintingId } from "./paintings";
import { onBandChange } from "./band";
import { cellsOf, groupsBy, hiddenBy, mergeBoxes, sidedUnitBox, type Laid } from "./merge";
import { layStanding, standingOf, type Standing } from "./standing";
import { createBuildCue } from "./buildCue";
import * as P from "./palette";
import { cssOf } from "./palette";
import { ROUND, wearRound } from "../look/roundPets";
import { BUNNY, flowerParts, petParts, roundOf, wildParts, type Part } from "./shapes";
import { SKY_BODY_SIZE, clouds, drift, puffShare, skyBodyAt, stars } from "./sky";
import { createFar } from "./farView";
import { CHEST_BASE, CHEST_LOCK, CHEST_LOCK_FRONT, CHEST_LOCK_RISE, CHEST_TOP, CHEST_TOP_RISE, GLOW_GROWTH, KNOB_SIZE, LAMP_BULB_RISE, LAMP_BULB_SIZE, LAMP_POST_RISE, LAMP_POST_SIZE, POST_SIZE, SIGN_BOARD_SIZE, SIGN_POST, SLAB_SIZE, boxesOf, highlightBoxes, middleOf } from "./solids";
import { FLOWER_VARIETIES, GROUND_TOP, LID_KNOB_HEIGHT, PLATE_SIZE, SIGN_HEIGHT, describe, extentOf, leaveWaves, sameTap, yardOf, yardsOf, type Anchor, type AnchorSpot, type Footprint, type Highlight, type Item, type Picture, type PlotWord, type Scene, type Tap, type Vec3 } from "./vocabulary";
import { bunnyAt, bunnyPlanSteps, finish, type BunnyPlan } from "./roam";
import { makeRng, seedOf } from "./rng";
import { OUT_LASTS, outAt, swayAngle, swayAxis, type Touch } from "./touch";
import { createTravelEngine, type TravelEngine } from "./travel/engine";
import { handPending, takeAsked, takeBaton } from "./travel/handoff";
import type { TravelLink } from "./travel/link";
import { GROUND_LIFT, YARD_MARGIN, blockedBy, cellsOutside, evict, lift, spawnAnimals, type Animal, type Blocked } from "./wander";

/**
 * the picture of the world: a three.js scene made from the pure parts of this folder. blocks of one material are one
 * instanced mesh, so a wall of a hundred blocks is one draw. nothing here keeps time: the page's clock gives each
 * frame its time and its length, and with less motion nothing moves between frames.
 */

/** old light values were stated before three.js dropped its pi; the same numbers look the same with this */
const LIGHT_SCALE = Math.PI;
/** the body of the hero by its name (castle/walk/heroBody.ts): in the new look it throws the sun's shadow and takes none on itself */
const HERO_NAME = "hero";
/** the cats and the rabbits of the new look (petsView.ts) */
const SOFT_PETS_NAME = "pets-soft";
/** how wide the dark frame of a sign of the new look is */
const SIGN_FRAME = 0.07;
/** how much darker still the round clouds are by night */
const NIGHT_CLOUD = 0.62;
/** a body of a villager (castle/walk/villagersView.ts) */
const VILLAGER_NAME = "villager";
/** in the new look the sky two thirds of the way down is this far from the colour overhead to the colour at the horizon */
const SKY_MIDDLE_SHARE = 0.55;
const FOG_NEAR = 70;
const FOG_FAR = 260;
/** the haze at full night begins and ends farther than by day: thinner, so the castle seen from above stays clear */
const FOG_NEAR_NIGHT = 95;
const FOG_FAR_NIGHT = 340;
const SUN_AT = [8, 16, 6] as const;
const LAMP_AT = [0, 2.2, 3.2] as const;
const LAMP_REACH = 14;
const PIXEL_RATIO_MAX = 2;
const POLAR_MAX = 1.52;
const DAMPING = 0.08;
const FAR_PLANE = 2400;
/** the grass of the plain is moved half a block, so the edges of its blocks lie between whole numbers as the tiles' do (the plain is an even number of blocks across, centred on 0) */
const HALF_BLOCK_OFFSET = 0.5;
/** a picture on a wall stands off its wall by this much, so the two are never one depth */
const PAINTING_LIFT = 0.02;
/** the flat plain under the platform lies this far below the tiles of the ground, more than the depth buffer can mistake on the farthest camera (cameras.test.ts), and is pushed back by the card besides */
export const FAR_PLANE_DROP = 0.06;
const OFFSET_FACTOR = 1;
const OFFSET_UNITS = 1;
/** the longest frame a loop counts, in seconds, so a stalled frame does not jump the picture */
const FRAME_CAP = 0.05;
/**
 * a page that covers the whole window says so by this mark on the root of the document (the atlas on its desk, ui-kit castle-atlas.tsx `HOLD_MARK`): while it is there the picture under
 * it is neither moved nor drawn (the coordinator's word of 24.12.2026)
 */
/** a passage handed over to a world that has no link reads its place once the world has drawn it this many times */
const ARRIVE_AFTER = 2;
/** frames running with the same things in the scene before a world with no walk counts as whole */
const SETTLE_FRAMES = 3;
/** how far a world with no walk (the view from above) reads the blocks of a passage, at most (world units) */
const READ_FAR = 300;
/** the giver a world with no passage of its own yet is: none (it gave nothing) */
const NOBODY = {};
/**
 * the worlds whose passage of cubes goes now: while any does, the page is marked (`data-passage` on the root), and the prompts and hints over the picture step away (ui-kit game-menu.css)
 * from the breath to the end of the landing, and fade back after it
 */
const passing = new Set<object>();
function markPassage(who: object, on: boolean): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (on) {
    // said again every frame: a page that put the mark away while this passage goes (its own wait ran out) is answered at once
    passing.add(who);
    if (!root.hasAttribute("data-passage")) root.setAttribute("data-passage", "");
    return;
  }
  if (!passing.delete(who)) return;
  if (passing.size === 0) root.removeAttribute("data-passage");
}
const heldByPage = (): boolean => typeof document !== "undefined" && document.documentElement.hasAttribute("data-scene-held");
/** how fast the camera goes to its new home, as the share of the way it goes in a second (it takes about a second to arrive) */
const CAMERA_EASE = 4;
const CAMERA_ARRIVED = 0.02;
/** the fly-in of the camera when a training begins: it starts turned this far round what it looks at (radians), this many times as far from it, and eases home from there */
const FLY_IN = { turn: 0.9, back: 1.8 } as const;
const UP = new THREE.Vector3(0, 1, 0);
const STAR_SIZE = 3;
const BADGE_CANVAS = 128;
const BADGE_RADIUS = 58;
const BADGE_LINE = 7;
const BADGE_FONT = 80;
const BADGE_FONT_DROP = 5;
const BADGE_ORDER = 9;
const WORLD_SEED = 7;
const REWARD_DELAY = 0.7;
const REWARD_SCALE = 1.35;
const SKY_RADIUS = 520;
const SKY_CANVAS_HEIGHT = 256;
const MOON_SPOTS: readonly (readonly [number, number, number])[] = [
  [-0.18, 0.12, 0.22],
  [0.2, -0.16, 0.16],
  [0.05, 0.25, 0.12],
];
/** the size of a thing that is not there */
const GONE = 0.0001;
const LINEUP_Z = 5;
const LINEUP_STEP = 2;
const LINEUP_CATS = 7;
/** how fast the walking cat of the gallery's poses swings its legs, in radians a second */
const CAT_STEP_RATE = 13;

const vec3 = (v: THREE.Vector3): Vec3 => [v.x, v.y, v.z];

/** `walk` they live their day; `lineup` they stand side by side; `poses` the cats show a walk, a sleep and a seat in a tree (the gallery) */
/** (`away` the walk has its own cats and rabbits, which are stroked, petsView.ts: of the world's own only the first cat is there, the one that sleeps by a tree; it is not stroked) */
/** the camera at the place that is about to be built (`setCue`): the share of its way off it keeps, how far it stays at the least in sizes of the place, and how much of the way its look turns to it */
const CUE_NEAR = 0.66;
const CUE_ROOM = 1.7;
const CUE_TURN = 0.75;

export type AnimalMode ="walk" | "lineup" | "poses" | "away";
/** what the page hears from the world: a tap, and where its anchors are on the screen when the camera moves */
/** (`onMoved`: the player took the world's own camera from its home, or it is at home again) */
export type ViewHandlers = { onMoved?: (moved: boolean) => void; onTap?: (tap: Tap) => void; onHover?: (tap: Tap | null) => void; onAnchors?: (spots: AnchorSpot[]) => void };

/**
 * the view draws in its own frame loop: one drawing for each frame of the screen, and none when nothing changed and
 * nothing moves. the page tells it what to show and whether the story stands (less motion, a pause, a hidden tab), and the
 * time is counted here from the frames of the screen while the story is in motion.
 */
export type WorldView = {
  setHandlers(handlers: ViewHandlers): void;
  setAnchors(list: readonly Anchor[]): void;
  setPicture(picture: Picture): void;
  /** the picture about to be built: the place of what is new in it lights up and gathers sparks (cue.ts); null, and what was lit goes out by itself (at once with less motion) */
  setCue(picture: Picture | null): void;
  setCamera(name: CameraName, reset?: boolean): void;
  /** a new step of building: the camera glides back to what is built, keeping the side the player turned it to */
  nextStep(): void;
  /** the camera flies to its home from farther off and turned round it (a training begins); while another leads the camera it stays as it is */
  flyIn(): void;
  setNight(goal: boolean | null): void;
  setAnimals(mode: AnimalMode): void;
  setHighlight(highlight: Highlight | null): void;
  /** true when nothing is to move: blocks stand whole, animals and clouds stand still, day and night change at once */
  setStill(still: boolean): void;
  /** parts of the scene the world does not make: their ground is kept clear of plants, animals and clouds, and they are told each frame (guest.ts) */
  setGuests(list: readonly Guest[]): void;
  /** whoever leads the camera for a time; the controls of the world stand while there is one, and `null` gives the camera back */
  setDriver(driver: Driver | null): void;
  /** a scene of its own that the one frame loop draws in the place of the world's, with its own camera; `null` gives the world back */
  setStage(stage: Stage | null): void;
  /** the lens the world's own scene is drawn through (lens.ts): one point sharp, the rest blurred by its depth; `null`, as it is for every page that does not ask, draws the picture as it is */
  setLens(lens: Lens | null): void;
  /** the link a page asks for a passage of cubes through (travel/link.ts): the engine of the passage is made when the first link is given, and drawn in this loop; `null` lets go of the link */
  setTravel(link: TravelLink | null): void;
  /**
   * a touch of the building the picture shows (touch.ts): the things it names sway together at each new number of its sway, and its one loose block slides to where it is asked. which things
   * it names and which block is loose are taken when the picture is next set (they come with the picture they are of); a block out of its place stays drawn by itself till then
   */
  setTouch(touch: Touch | null): void;
  /**
   * the shaders of what the scene holds now are made ahead, as the browser can make them beside the page, and nothing is drawn until they are: the first drawing then does not make them
   * all in one long step (the title picture, which is made behind a kept image). a browser that cannot make them beside the page makes them at the first drawing, as before. `waits`: the page still makes what
   * the scene is to hold: nothing is drawn and no shader is made till this is called again without it
   */
  prepare(waits?: boolean): void;
  resize(width: number, height: number): void;
  dispose(): void;
};

/** the texture of a material, made the one way the world makes it (faces.ts) */
export { textureOf } from "./faces";

/* ---------- textures and materials ---------- */

type Kit = {
  /** the six materials of a box, in the order three.js gives a box's faces: right, left, top, bottom, front, back */
  faces: Record<MaterialId, THREE.Material[]>;
  /** what a box of a material is drawn with: its one material when its six faces are one (one call to the screen for a batch), else the six (three calls with a sided box) */
  drawn: Record<MaterialId, THREE.Material | THREE.Material[]>;
  window: THREE.MeshLambertMaterial;
  /** the grass of the ground, with no border on it; the top of a block of grass is another texture */
  ground: THREE.MeshLambertMaterial;
  /** paints the picture of the shimmer of the water that is shown (src/world/water.ts) */
  showWater(frame: number): void;
  /** the water of the new look at a time of the loop and a night (0 to 1) */
  flowWater(time: number, night: number): void;
  dispose(): void;
};

function makeKit(anisotropy: number): Kit {
  // the faces are on the one shelf of the page (shared.ts): the site of the castle and the doors of the houses that ask for a face of the same make get these very ones
  const holding = new Holding();
  const get = (id: string): THREE.MeshLambertMaterial => faceMaterial(holding, id, anisotropy);
  const faces = {} as Record<MaterialId, THREE.Material[]>;
  for (const id of MATERIALS) {
    const f = faceTextures(id);
    const side = get(f.side);
    faces[id] = [side, side, get(f.top), get(f.bottom), side, side];
  }
  const drawn = {} as Record<MaterialId, THREE.Material | THREE.Material[]>;
  for (const id of MATERIALS) drawn[id] = faces[id].every((m) => m === faces[id][0]) ? faces[id][0] : faces[id];
  // the panes of a window shine by night (faces.ts gives them their glow); water is seen through, and its picture is painted anew as the time goes (`showWater`)
  const pane = get("window");
  // (the water has no painted picture in the new look: its picture is of pixels in either, and it is painted anew as the time goes)
  const water = faceTexture(holding, faceTextures("water").side, anisotropy) as THREE.DataTexture;
  let waterShown = 0;
  // (the new look paints it by the shader of its one water: src/look/water.ts)
  const flow = lookMode() === "new" ? fountainStuff(get(faceTextures("water").side)) : null;
  return {
    faces,
    flowWater(time: number, night: number) {
      if (!flow) return;
      flow.lwTime.value = time;
      flow.lwNight.value = night;
    },
    drawn,
    window: pane,
    ground: get("grass.top"),
    showWater(frame: number) {
      if (frame === waterShown) return;
      waterShown = frame;
      const pixels = waterFrame(frame);
      const rows = water.image.data as Uint8Array;
      for (let y = 0; y < WATER_TILE; y++) rows.set(pixels.subarray(y * WATER_TILE * 4, (y + 1) * WATER_TILE * 4), (WATER_TILE - 1 - y) * WATER_TILE * 4);
      water.needsUpdate = true;
    },
    dispose: () => holding.release(),
  };
}

/* ---------- boxes, animals, flowers ---------- */

/** a model made of coloured boxes, as one geometry with a colour on every vertex */
function modelOf(parts: readonly Part[]): THREE.BufferGeometry {
  const pieces = parts.map(([w, h, d, x, y, z, colour, tilt = 0]) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (tilt) g.rotateX(tilt);
    g.translate(x, y, z);
    const c = new THREE.Color(colour);
    const colours = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colours.length; i += 3) colours.set([c.r, c.g, c.b], i);
    g.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    return g;
  });
  const merged = mergeGeometries(pieces, false);
  pieces.forEach((g) => g.dispose());
  return merged;
}

/* ---------- number badges ---------- */

function badgeTexture(n: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = BADGE_CANVAS;
  canvas.height = BADGE_CANVAS;
  const g = canvas.getContext("2d");
  if (g) {
    const mid = BADGE_CANVAS / 2;
    g.fillStyle = cssOf(P.NUMBER_FACE);
    g.strokeStyle = cssOf(P.NUMBER_INK);
    g.lineWidth = BADGE_LINE;
    g.beginPath();
    g.arc(mid, mid, BADGE_RADIUS, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = cssOf(P.NUMBER_INK);
    g.font = `bold ${BADGE_FONT}px monospace`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(String(n), mid, mid + BADGE_FONT_DROP);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/* ---------- the view ---------- */

/** one instance of a batch: where it stands, when it is to grow in, when it began to go, and the thing it is */
type Entry = { at: Vec3; born: number | null; done: boolean; gone?: number; item: Item };
/** a group of instances of one geometry */
type Batch = { mesh: THREE.InstancedMesh; entries: Entry[] };
/** the panes of a house of the child by day, in the new look */
const HOUSE_GLASS = 0xa9dcf2;
/** the things of one picture, drawn: batches of instances, single solids, and what they need to be let go of */
type Layer = { group: THREE.Group; batches: Batch[]; solids: THREE.Object3D[]; disposables: { dispose(): void }[]; since: number; sway: Sway | null; bits: Bit[] };
/**
 * a bit of a block the dragon chipped off (vocabulary.ts, `BuildWord.chipped`): each block falls apart into eight, which fly out a little from where they were in it, fall to the ground turning,
 * lie there and are gone. the instance of its batch, where it starts, its way and its turn
 */
type Bit = { mesh: THREE.InstancedMesh; index: number; from: Vec3; v: Vec3; spin: Vec3 };
/** how long the bits of a crumbled block last, the size of a bit (a block is two by two by two of them, a little smaller, so they part), how hard they fall, and the share of the time they shrink away in */
const CRUMBLE_LASTS = 0.95;
const BIT = 0.44;
const BIT_FALL = 16;
const BIT_FADE = 0.35;
/** how fast a bit flies out from the middle of its block and up, and how much each is given by chance */
const BIT_OUT = 1.4;
const BIT_UP = 2.2;
const BIT_SCATTER = 1.1;
const BIT_SPIN = 9;
/**
 * the building a touch names, drawn apart in a layer (touch.ts): its standing things laid in a group that tips about the middle of its foot (`pivot`, on the ground), and the block that may
 * slide drawn by itself in it, with its place
 */
type Sway = { group: THREE.Group; pivot: Vec3; loose: { mesh: THREE.Mesh; at: Vec3; key: string }[] };
const UNIT_SIZE: Vec3 = [1, 1, 1];

/** the whole number nearest a coordinate, as the cell of the ground it lies in */
const cellOf = (x: number, z: number): readonly [number, number] => [Math.round(x), Math.round(z)];

export function createWorldView(canvas: HTMLCanvasElement): WorldView {
  /** this world, as the set of the worlds in a passage knows it */
  const self = {};
  // a stencil buffer: the windows of the castle's rooms show a deep view through the opening of a mask (castle/surround)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true });
  // three asks for the errors of every new shader at its first use, and the page stands until the screen answers: by the door of the castle, where the shaders of its rooms are made ahead,
  // it held frames up to 70 ms. the errors are asked for only by the address `?shaders=1`
  renderer.debug.checkShaderErrors = new URLSearchParams(window.location.search).has("shaders");
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PIXEL_RATIO_MAX));
  // shadows are drawn for a lamp that is told to throw them, and only for it: so far the beam of the burrow's hall (castle/burrow/hall/life.ts). a scene with no such lamp is drawn
  // as before, with the same shaders and no pass more
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(P.HAZE_DAY, FOG_NEAR, FOG_FAR);
  const camera = new THREE.PerspectiveCamera(FOV, 1, NEAR, FAR);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.maxPolarAngle = POLAR_MAX;
  controls.dampingFactor = DAMPING;
  const kit = makeKit(renderer.capabilities.getMaxAnisotropy());
  const dummy = new THREE.Object3D();

  const ambient = new THREE.AmbientLight(P.WHITE, 1);
  const sun = new THREE.DirectionalLight(P.SUN, 1);
  sun.position.set(...SUN_AT);
  const lamp = new THREE.PointLight(P.LAMP_LIGHT, 0, LAMP_REACH, 1);
  lamp.position.set(...LAMP_AT);
  scene.add(ambient, sun, lamp);
  // the new look out of doors is lit as the page of prototypes is (look/light.ts): the sky as a half sphere of light in place of the even light, and a sun that throws a shadow about the
  // hero. its shadow is counted only when `followSun` says so, not on every frame
  const NEW_LOOK = lookMode() === "new";
  const hemi = new THREE.HemisphereLight(P.WHITE, P.WHITE, 0);
  if (NEW_LOOK) {
    fadingSunShadow();
    scene.add(hemi, sun.target);
    sun.shadow.mapSize.set(SUN_SHADOW.map, SUN_SHADOW.map);
    Object.assign(sun.shadow.camera, { left: -SUN_SHADOW.reach, right: SUN_SHADOW.reach, top: SUN_SHADOW.reach, bottom: -SUN_SHADOW.reach, near: SUN_SHADOW.near, far: SUN_SHADOW.far });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.radius = SUN_SHADOW.radius;
    sun.shadow.bias = SUN_SHADOW.bias;
    sun.shadow.normalBias = SUN_SHADOW.normalBias;
    sun.shadow.autoUpdate = false;
  }

  const BOX = new THREE.BoxGeometry(1, 1, 1);
  /** the box of the world's blocks: the six materials of a block ([side, side, top, bottom, side, side]) are three calls to the screen with it, not six (world/merge.ts) */
  const SIDED = sidedUnitBox();
  const disposables: { dispose(): void }[] = [BOX, SIDED, kit];
  /** the material of the pictures on the walls: all of them on one picture, made the first time a wall has one */
  let sheetMade: THREE.MeshLambertMaterial | null = null;
  const paintingSheet = (): THREE.MeshLambertMaterial => {
    if (sheetMade) return sheetMade;
    const sheetOf = (): THREE.DataTexture => {
      const { width, height, pixels } = atlas();
      return pixelTexture(pixels, width, height, { clamp: true, mipmaps: false, srgb: true });
    };
    const material = new THREE.MeshLambertMaterial({ map: sheetOf() });
    // another band of classes (band.ts) changes only the picture of all the pictures: their places on it are the same, so the faces on the walls stay as they are
    const stopWatching = onBandChange(() => {
      material.map?.dispose();
      material.map = sheetOf();
      dirty = true;
    });
    const letGoSheet = () => {
      stopWatching();
      material.map?.dispose();
    };
    disposables.push({ dispose: letGoSheet }, material);
    sheetMade = material;
    return sheetMade;
  };

  /* the guests: parts of the scene that others make; their ground is clear of plants, animals and clouds */
  const guestGroup = new THREE.Group();
  scene.add(guestGroup);
  let guestList: readonly Guest[] = [];
  let guestRects: readonly Rect[] = [];
  /** ground only the animals keep off (a guest's `keepOut`) */
  let guestKeep: readonly Rect[] = [];
  /** the ground of the guests as a text, so a plant is made again only when it changed */
  let guestsKey = "[][]";
  let guestsMoving = false;
  const inGuests = (x: number, z: number): boolean => insideRects(guestRects, x, z);
  const touchesGuests = (f: Rect): boolean => touchesRects(guestRects, f);
  /** a scene of its own and the one who leads the camera: while they are there the world's own scene and controls stand */
  let stage: Stage | null = null;
  let stageMoving = false;
  /** the quality that is given now (world/quality.ts), or null: the picture as it always was */
  let quality: Quality | null = null;
  /** the lens a page asked for (lens.ts) and the pass that draws through it, made when the first frame needs it; none for a page that did not ask */
  let lens: Lens | null = null;
  let lensPass: LensPass | null = null;
  /** the materials whose shaders are being made ahead (`prepare`): the loop does nothing but ask after them while there is one */
  const compiling = new Set<THREE.Material>();
  /** what the scene is to hold is still being made by the page (`prepare(true)`): the loop draws nothing till it is told to prepare what has come */
  let awaiting = false;
  /** the time of the frames, counted by the loop itself (world/frames.ts) */
  const meter = createFrameMeter();
  setFrameMeter(meter);
  let driver: Driver | null = null;
  let driven = "";
  /** the passage of cubes (travel/engine.ts), made when a page first gives a link, and the link it is bound to; it is warmed with the first frame drawn after it is made */
  let travel: TravelEngine | null = null;
  let travelLink: TravelLink | null = null;
  let travelWarm = false;
  /** the checks asked for the passage without its petals (scripts/browser/travel-look.mjs) */
  let travelCalm = false;
  /** when this world was made, and how many frames it has drawn since: a passage handed over from another world (travel/handoff.ts) goes to the world made after it */
  const born = workNow();
  let drawnFrames = 0;

  /* the ground: the platform of grass blocks, and the same grass flat on to the horizon */
  const half = PLATFORM / 2;
  const tile = new THREE.PlaneGeometry(1, 1);
  tile.rotateX(-Math.PI / 2);
  // (the new look lays one painted meadow over the whole ground by the place in the world: src/look/meadow.ts)
  const meadow = lookMode() === "new" ? meadowGround() : null;
  if (meadow) disposables.push(meadow);
  const ground = new THREE.InstancedMesh(tile, meadow ?? kit.ground, PLATFORM * PLATFORM);
  for (let x = 0; x < PLATFORM; x++) {
    for (let z = 0; z < PLATFORM; z++) {
      // a tile is centred on a whole number, as a block is, so a cell of the ground and a block of it are the same cell
      dummy.position.set(x - half, GROUND_TOP, z - half);
      dummy.updateMatrix();
      ground.setMatrixAt(x * PLATFORM + z, dummy.matrix);
    }
  }
  // the plain lies well below the tiles and its depth is pushed back, so the two are never one plane to the depth buffer. it has the grass of the tiles on it, once on every block and its
  // edges between whole numbers as theirs are (the owner, 23.12.2026: the ground of the village round the platform was one flat green); far off its small pictures give its mean colour
  const plainGrass = (kit.ground.map as THREE.Texture).clone();
  plainGrass.wrapS = plainGrass.wrapT = THREE.RepeatWrapping;
  plainGrass.repeat.set(FAR_PLANE, FAR_PLANE);
  plainGrass.offset.set(HALF_BLOCK_OFFSET, HALF_BLOCK_OFFSET);
  plainGrass.needsUpdate = true;
  const plain = new THREE.Mesh(
    new THREE.PlaneGeometry(FAR_PLANE, FAR_PLANE),
    (meadow && meadowGround({ polygonOffset: true, polygonOffsetFactor: OFFSET_FACTOR, polygonOffsetUnits: OFFSET_UNITS })) ??
      new THREE.MeshLambertMaterial({ map: plainGrass, polygonOffset: true, polygonOffsetFactor: OFFSET_FACTOR, polygonOffsetUnits: OFFSET_UNITS }),
  );
  plain.rotation.x = -Math.PI / 2;
  plain.position.y = GROUND_TOP - FAR_PLANE_DROP;
  scene.add(ground, plain);
  disposables.push(tile, plain.geometry, plain.material as THREE.Material, plainGrass, ground);

  /* the sky: a dome with the day's gradient, blue above and pale at the horizon, and the sun by day and the moon by night as flat blocks */
  const skyCanvas = document.createElement("canvas");
  skyCanvas.width = 4;
  skyCanvas.height = SKY_CANVAS_HEIGHT;
  const skyPaint = skyCanvas.getContext("2d");
  const paintSky = (top: number, middle: number, low: number, below: number) => {
    if (!skyPaint) return;
    const half = SKY_CANVAS_HEIGHT / 2;
    const gradient = skyPaint.createLinearGradient(0, 0, 0, half);
    gradient.addColorStop(0, cssOf(top));
    gradient.addColorStop(0.7, cssOf(middle));
    gradient.addColorStop(0.92, cssOf(low));
    gradient.addColorStop(1, cssOf(below));
    skyPaint.fillStyle = gradient;
    skyPaint.fillRect(0, 0, 4, half);
    skyPaint.fillStyle = cssOf(below);
    skyPaint.fillRect(0, half, 4, half);
  };
  paintSky(P.SKY_TOP, P.SKY_MIDDLE, P.SKY_LOW, P.SKY_BELOW);
  const skyTexture = new THREE.CanvasTexture(skyCanvas);
  skyTexture.colorSpace = THREE.SRGBColorSpace;
  const skyMaterial = new THREE.MeshBasicMaterial({ map: skyTexture, side: THREE.BackSide, fog: false, depthWrite: false });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(SKY_RADIUS, 24, 16), skyMaterial);
  skyDome.renderOrder = -1;
  scene.add(skyDome);
  const sunMaterial = new THREE.MeshBasicMaterial({ color: P.SUN_BODY, fog: false });
  const moonMaterial = new THREE.MeshBasicMaterial({ color: P.MOON_BODY, fog: false });
  const moonSpotMaterial = new THREE.MeshBasicMaterial({ color: P.MOON_SPOT, fog: false });
  // each is a group turned to face the middle of the world, so its face is flat to the cameras; the flat block is a child of it
  const sunBody = new THREE.Group();
  const moonBody = new THREE.Group();
  // (round ones in the new look, look/skyBodies.ts)
  const painted = lookMode() === "new" ? skyBodies() : null;
  if (painted) for (const { geometry, material } of [painted.sun, painted.moon]) disposables.push(geometry, material, ...(material.map ? [material.map] : []));
  for (const [body, material, round] of [[sunBody, sunMaterial, painted?.sun], [moonBody, moonMaterial, painted?.moon]] as const) {
    const face = round ?? new THREE.Mesh(BOX, material);
    if (!round) face.scale.set(SKY_BODY_SIZE, SKY_BODY_SIZE, 2);
    body.add(face);
    body.position.set(...skyBodyAt());
    body.lookAt(0, 0, 0);
    scene.add(body);
  }
  for (const [x, y, size] of painted ? [] : MOON_SPOTS) {
    const spot = new THREE.Mesh(BOX, moonSpotMaterial);
    spot.scale.set(size * SKY_BODY_SIZE, size * SKY_BODY_SIZE, 1);
    spot.position.set(x * SKY_BODY_SIZE, y * SKY_BODY_SIZE, 1.2);
    moonBody.add(spot);
  }
  moonBody.visible = false;
  disposables.push(skyDome.geometry, skyMaterial, skyTexture, sunMaterial, moonMaterial, moonSpotMaterial);

  /* the far hills, clouds and stars. the mountains are drawn with the far land, in its one geometry (farView.ts, farRock.ts): each a shape of columns on the foot sky.ts gives it, far taller than its steps */

  /* what the map of the atlas draws beyond the fence: the sea of the east with its whale and its serpent, the dragons over the mountains of the west (far.ts) */
  const far = createFar(WORLD_SEED);
  scene.add(far.object);
  disposables.push(far);

  const cloudList = clouds(WORLD_SEED);
  const cloudCount = cloudList.reduce((n, c) => n + c.boxes.length, 0);
  // in the new look a puff is round, larger than its box and a little darker from below, so the puffs of a cloud flow together
  const roundClouds = lookMode() === "new";
  const cloudShape = roundClouds ? new THREE.IcosahedronGeometry(1 / 2, 3) : BOX;
  if (roundClouds) {
    const at = cloudShape.getAttribute("position");
    const tone = new Float32Array(at.count * 3);
    for (let n = 0; n < at.count; n++) {
      const lit = Math.max(0, Math.min(1, at.getY(n) * 1.6 + 0.6));
      tone.set([0.8 + 0.2 * lit, 0.86 + 0.14 * lit, 0.94 + 0.06 * lit], n * 3);
    }
    cloudShape.setAttribute("color", new THREE.BufferAttribute(tone, 3));
    disposables.push(cloudShape);
  }
  const CLOUD_PUFF = roundClouds ? ([1.15, 1.5] as const) : ([1, 1] as const);
  const cloudMaterial = new THREE.MeshBasicMaterial({ color: P.CLOUD, fog: false, vertexColors: roundClouds });
  const cloudMesh = new THREE.InstancedMesh(cloudShape, cloudMaterial, cloudCount);
  // the clouds drift: the bounds three.js makes once from where they were at first would cull them as they come round
  cloudMesh.frustumCulled = false;
  scene.add(cloudMesh);
  disposables.push(cloudMesh, cloudMaterial);
  const placeClouds = (time: number) => {
    let i = 0;
    for (const c of cloudList) {
      const x = drift(c.x, time);
      for (const b of c.boxes) {
        dummy.position.set(x + b.dx, c.y + b.dy, c.z + b.dz);
        // a puff over the ground of a guest is not there: the cloud passes through a tower no more
        // (in the new look it melts little by little before that ground: a puff that went at once was seen to break off)
        const share = roundClouds ? puffShare(x, awayFromRects(guestRects, x + b.dx, c.z + b.dz, b.w * CLOUD_PUFF[0], b.d * CLOUD_PUFF[1])) : overRects(guestRects, x + b.dx, c.z + b.dz, b.w, b.d) ? 0 : 1;
        // (a round puff is nearly as high as it is wide, and the middle ones are the highest: a heap, not a sheet)
        const heap = roundClouds ? b.w * (0.5 + 0.35 * Math.max(0, 1 - Math.abs(b.dx) / 9)) : b.h;
        if (roundClouds) dummy.position.y += heap * 0.3;
        dummy.scale.set(Math.max(GONE, share * b.w * CLOUD_PUFF[0]), Math.max(GONE, share * heap), Math.max(GONE, share * b.d * CLOUD_PUFF[1]));
        dummy.updateMatrix();
        cloudMesh.setMatrixAt(i++, dummy.matrix);
      }
    }
    dummy.scale.set(1, 1, 1);
    cloudMesh.instanceMatrix.needsUpdate = true;
  };

  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute("position", new THREE.Float32BufferAttribute(stars(WORLD_SEED), 3));
  const starMaterial = new THREE.PointsMaterial({ color: P.STAR, size: STAR_SIZE, sizeAttenuation: false, fog: false, transparent: true, opacity: 0, depthWrite: false });
  scene.add(new THREE.Points(starGeometry, starMaterial));
  disposables.push(starGeometry, starMaterial);

  /* what the picture changes: a layer of blocks, lids, chests and the rest, the layers of what is going, and the badges */
  const badges = new THREE.Group();
  scene.add(badges);
  let current: Layer | null = null;
  let fading: Layer[] = [];
  /** the things of the picture now, and the plots it names, for taps */
  let shown: readonly Item[] = [];
  let plots: readonly PlotWord[] = [];
  let handlers: ViewHandlers = {};
  let anchorList: readonly Anchor[] = [];
  let anchorsSent = "";
  const badgeTextures = new Map<number, THREE.CanvasTexture>();
  disposables.push({ dispose: () => badgeTextures.forEach((t) => t.dispose()) });
  let plan: Planned[] = [];
  let sprites: THREE.Sprite[] = [];
  let known = new Set<string>();
  /** the touch of the building (touch.ts): the touch as last told, when its last sway began, how hard and from where, and the slide of its loose block (from where to where, since when, which block) */
  let touch: Touch | null = null;
  let swayN: number | null = null;
  let swayAt = -Infinity;
  let swayStrength = 0;
  let swayFrom: readonly [number, number] = [0, 0];
  let outFrom: Vec3 = [0, 0, 0];
  let outGoal: Vec3 = [0, 0, 0];
  let outSince = -Infinity;
  let outKey: string | null = null;
  let snapN: number | undefined = undefined;
  const swayTurn = new THREE.Vector3();
  let clockTime = 0;
  let stillNow = false;
  let night = 0;
  let nightGoal = 0;
  let nightFromPicture = false;
  let nightOverride: boolean | null = null;
  let lightKey = "";
  /** the reward cats of the picture: every one of them is seen and moves */
  let rewards: { mesh: THREE.Object3D; rig: RewardRig; born: number | null }[] = [];
  let occupied = new Set<string>();
  /** the glow round the blocks set just now, one shell to a box, and when each block was set */
  type Glow = { mesh: THREE.Mesh; born: number };
  let glows: Glow[] = [];
  const glowGroup = new THREE.Group();
  scene.add(glowGroup);
  /** the frame of a cell the page points at, and what is under the pointer */
  let highlighted: Highlight | null = null;
  const cue = createBuildCue();
  scene.add(cue.object);
  disposables.push(cue);
  const frameGroup = new THREE.Group();
  scene.add(frameGroup);
  const frameMaterial = new THREE.MeshBasicMaterial({ color: P.HIGHLIGHT_SOFT, transparent: true, opacity: 0.85, depthWrite: false, fog: false });
  const frameTones = { good: P.HIGHLIGHT_GOOD, warn: P.HIGHLIGHT_WARN, soft: P.HIGHLIGHT_SOFT } as const;
  const frameBars = Array.from({ length: 4 }, () => {
    const bar = new THREE.Mesh(BOX, frameMaterial);
    bar.visible = false;
    frameGroup.add(bar);
    return bar;
  });
  disposables.push(frameMaterial);
  /** the frame loop: dirty says the picture must be drawn again, `moving` says things are in motion and it must be drawn every frame */
  let dirty = true;
  let disposed = false;
  let frameId = 0;
  let lastNow: number | null = null;
  let hovered: Tap | null = null;
  let lampAt: Vec3 = LAMP_AT;
  /** how much thicker the thin things (flowers, rails) are drawn now, because the camera is far */
  let thinNow = 1;

  /* the plants are blocks too, set once */
  const dressing = plants(WORLD_SEED);
  /** the trees and bushes that are drawn now: those the picture's ground leaves free; they are made again when the picture names other ground */
  const dressingGroup = new THREE.Group();
  const plantGroup = new THREE.Group();
  // the stuff of the round crowns of the new look (src/look/crown.ts), made when the first crown asks for it
  const crownMade = new Map<"leaves" | "blossom", THREE.MeshLambertMaterial>();
  const crownStuff = (kind: "leaves" | "blossom"): THREE.MeshLambertMaterial => {
    if (!crownMade.has(kind)) crownMade.set(kind, crownMaterial(kind));
    return crownMade.get(kind)!;
  };
  dressingGroup.add(plantGroup);
  scene.add(dressingGroup);

  /* a bush is clusters of leaves in three shades with small flowers or berries on it (bush.ts): all the bushes of a list are two batches, and they sway a little in the wind */
  const bushLook = createBushLook();
  /** the material of the models made of coloured boxes: the colour is on every vertex */
  const modelMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  disposables.push(bushLook, modelMaterial);
  const makeBushes = (list: readonly Pick<Bush, "at" | "tall" | "pink">[], into: THREE.Group, keep: { dispose(): void }[]) => {
    for (const mesh of bushMeshes(list, bushLook)) {
      into.add(mesh);
      keep.push(mesh);
    }
  };

  /* the blades of grass on the lawns (grass.ts): the platform of the village and the lawns the guests lay, with none on what the picture and the guests lay on the ground */
  const grass = createGrassField();
  scene.add(grass.object);
  disposables.push(grass);
  /** the ground the picture lays down, and what each guest said of its ground when the picture of the grass was made last */
  let pictureBare: readonly Rect[] = [];
  let grassFrom: readonly (GrassGround | null)[] = [];
  let grassStale = true;
  /** whether the beds of the village are in the picture (the page of a building has no beds, and grass where they would be) */
  let bedsHere = false;
  const followGrass = () => {
    const said = guestList.map((g) => g.grass?.() ?? null);
    if (!grassStale && said.length === grassFrom.length && said.every((s, i) => s === grassFrom[i])) return;
    grassStale = false;
    grassFrom = said;
    const lawns = [PLATFORM_LAWN, ...said.flatMap((s) => s?.lawns ?? [])];
    // a guest that says nothing of its ground keeps the grass off the whole of it
    const bare = [...pictureBare, ...guestList.flatMap((g, i) => said[i]?.bare ?? g.footprints)];
    grass.setGround(lawns, bare, bedsHere);
  };

  /* the wild flowers of the lawn: rare, small, of three kinds, kept out of the yard of whatever the picture names */
  const wild = wildflowers(WORLD_SEED, dressing);
  const wildMeshes = FLOWER_VARIETIES.map((variety) => {
    const geometry = modelOf(wildParts(variety));
    const spots = wild.filter((w) => w.variety === variety);
    const mesh = new THREE.InstancedMesh(geometry, modelMaterial, Math.max(spots.length, 1));
    dressingGroup.add(mesh);
    disposables.push(geometry, mesh);
    return { mesh, spots };
  });
  // in the new look a wild flower is the light model of a flower from a file (src/look/models.ts): the same batch, the shape and the stuff of the model
  if (lookMode() === "new")
    wildMeshes.forEach(({ mesh }, n) => {
      const name = `${FLOWER_MODEL}${n % FLOWER_MODELS}${FLOWER_LIGHT}`;
      if (hasModel(name))
        model(name, (m) => {
          mesh.geometry = m.parts[0].geometry;
          mesh.material = m.parts[0].material;
        });
    });
  const placeWild = (yard: { x0: number; x1: number; z0: number; z1: number } | null) => {
    for (const { mesh, spots } of wildMeshes) {
      spots.forEach((w, i) => {
        const inside = (yard !== null && w.at[0] > yard.x0 && w.at[0] < yard.x1 && w.at[1] > yard.z0 && w.at[1] < yard.z1) || inGuests(w.at[0], w.at[1]);
        dummy.position.set(w.at[0], GROUND_TOP, w.at[1]);
        dummy.scale.setScalar(inside ? 0.0001 : thinNow * (NEW_LOOK ? WILD_FLOWER : 1));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      // a lower quality draws a share of them (world/quality.ts)
      mesh.count = shareOf(spots.length, quality?.wildflowers ?? 1);
      mesh.visible = mesh.count > 0;
      instancesMoved(mesh);
    }
    dummy.scale.set(1, 1, 1);
  };
  /** how many times the plants were made: a model that comes late is only stood for the last of them */
  let dressed = 0;
  /** the plants made for the ground a picture names: none with a block or a lump inside it, so no leaf lies in a roof */
  const dress = (named: Footprint | null) => {
    plantGroup.children.forEach((c) => (c instanceof THREE.InstancedMesh ? c.dispose() : (c as THREE.Mesh).geometry.dispose()));
    plantGroup.clear();
    // the ground of the guests is a second list of named ground: no tree and no bush has a block or a lump inside it
    const open = visiblePlants(dressing, named);
    const set = guestRects.length === 0 ? open : { trees: open.trees.filter((t) => !plantFootprints(t).some(touchesGuests)), bushes: open.bushes.filter((b) => !plantFootprints(b).some(touchesGuests)) };
    // the trees stand: their blocks are laid into one shape for each material, without the faces that lie against another block (world/merge.ts)
    const blocks = set.trees.flatMap(treeBlocks);
    const cells = cellsOf(blocks.map((b): Laid => ({ at: b.at, size: UNIT_SIZE })));
    // in the new look (src/look) a crown is a round head of leaves inside the box of its blocks, one shape for all the trees of a kind; the trunks stay blocks
    const round = lookMode() === "new";
    // with the files of the models of the trees there a tree is a model, trunk and all, as in the village; its blocks are not laid
    const whole = round && hasModel(TREE_MODEL.leaves) && hasModel(TREE_MODEL.blossom);
    const mine = ++dressed;
    if (whole)
      for (const kind of ["leaves", "blossom"] as const) {
        const trees = set.trees.filter((t) => Boolean(t.pink) === (kind === "blossom"));
        if (trees.length === 0) continue;
        model(TREE_MODEL[kind], (m) => {
          // (the plants were made again for other ground while the file was on its way)
          if (mine !== dressed) return;
          for (const mesh of stand(m, trees.map((t, n) => ({ at: [t.at[0], GROUND_TOP, t.at[1]] as const, scale: fitTo(m, t.height + TREE_OVER, TREE_WIDE), turn: n * TREE_TURN })))) plantGroup.add(mesh);
        });
      }
    for (const m of ["log", "leaves", "blossom"] as const) {
      if (whole) continue;
      if (round && m !== "log") {
        const crowns = crownsGeometry(set.trees.filter((t) => Boolean(t.pink) === (m === "blossom")));
        if (crowns) plantGroup.add(new THREE.Mesh(crowns, crownStuff(m)));
        continue;
      }
      const at = blocks.filter((b) => b.material === m).map((b): Laid => ({ at: b.at, size: UNIT_SIZE }));
      if (at.length === 0) continue;
      plantGroup.add(new THREE.Mesh(mergeBoxes(at, hiddenBy(at, cells, GROUND_TOP), groupsBy(kit.faces[m])).geometry, kit.faces[m]));
    }
    makeBushes(set.bushes, plantGroup, []);
  };
  let dressedFor = "null[][]";
  dress(null);

  /* the animals */
  const bunnyGeometry = modelOf(BUNNY);
  wearRound(bunnyGeometry, roundOf("bunny", "white", "none", "sit"));
  const flowerGeometry = FLOWER_VARIETIES.map((variety) => modelOf(flowerParts(variety)));
  const creatures = createCreatures();
  disposables.push(bunnyGeometry, ...flowerGeometry, creatures);
  // in the new look a flower of the picture is the model of a flower from a file, made bigger once (src/look/models.ts); a batch laid before the model came takes it when it comes
  type Bloom = { geometry: THREE.BufferGeometry; material: THREE.Material };
  const blooms: (Bloom | null)[] = FLOWER_VARIETIES.map(() => null);
  const bloomless: THREE.InstancedMesh[][] = FLOWER_VARIETIES.map(() => []);
  if (lookMode() === "new")
    FLOWER_VARIETIES.forEach((_, n) =>
      model(`${FLOWER_MODEL}${n % FLOWER_MODELS}${FLOWER_LIGHT}`, (m) => {
        const geometry = m.parts[0].geometry.clone().scale(BED_FLOWER, BED_FLOWER, BED_FLOWER);
        disposables.push(geometry);
        blooms[n] = { geometry, material: m.parts[0].material };
        for (const mesh of bloomless[n]) {
          mesh.geometry = geometry;
          mesh.material = m.parts[0].material;
        }
        bloomless[n] = [];
      }),
    );
  /** the cells things of the picture stand on, and the yard the picture names with a margin: animals keep off both */
  let yard: ReturnType<typeof yardOf> = null;
  /** the yards the animals keep out of: one for each thing of the picture with its own ground (a village of houses far apart has the open ground between them) */
  let yards: readonly Footprint[] = [];
  const free: Blocked = (x, z) => occupied.has(`${Math.round(x)},${Math.round(z)}`) || insideRects(yards, x, z) || inGuests(x, z) || insideRects(guestKeep, x, z);
  const walls = blockedBy(dressing, free);
  /** the rabbits hop about by their own steps; the cats follow a plan that is a function of the time */
  let animals: Animal[] = spawnAnimals(WORLD_SEED, walls).filter((a) => a.kind === "bunny");
  const animalMeshes = animals.map(() => {
    const mesh = new THREE.Mesh(bunnyGeometry, modelMaterial);
    mesh.userData[ROUND] = NEW_LOOK;
    scene.add(mesh);
    return mesh;
  });
  /** two cats live in the world; the gallery's poses need a third to sit in the tree */
  const WALKERS = 2;
  const CATS = 3;
  const cats: CatRig[] = Array.from({ length: CATS }, () => {
    const rig = creatures.makeCat();
    scene.add(rig.group);
    return rig;
  });
  let plans: CatPlan[] = [];
  let animalMode: AnimalMode = "walk";
  let bunnyPlans: BunnyPlan[] = [];
  /**
   * the plans are made again at the next frame, once, however many times they were asked for before it: a world that is made is given its picture and its guests in the same moment, and
   * each asked for the plans of the animals (some 60 ms each, the ways of every rabbit over the ground)
   */
  let plansDue = false;
  /** the ground of the picture the plans were last asked for (the cells its things stand on and its yards) */
  let plannedFor = "";
  const makePlans = () => {
    plansDue = true;
  };
  /**
   * the plans being made, a piece a frame (26.12.2026, work A, run 5, Ф3: made at once they were a frame of 60 to 75 ms with the processor slowed 4 times, at the end of a house, where the
   * cat of the finale widens the yard, and at "Start over"): the ways between the places are looked at a few thousand points a frame (roam.ts `graphSteps`), and the new plans are put in
   * all at once when all are made, so till then every animal goes on by the plan it had (which kept it off the ground of then). the first plans of a world are made at once (no animal
   * is there before them), and so are all with less motion (its frames are not all drawn)
   */
  let planning: Generator<void, void, void> | null = null;
  let planned = false;
  function* planSteps(): Generator<void, void, void> {
    // a cat goes from tree to tree among those that are drawn: a tree the picture's ground leaves out is not there to sit in
    const trees = visiblePlants(dressing, yard).trees.filter((t) => !plantFootprints(t).some(touchesGuests));
    const nextCats: CatPlan[] = [];
    for (let i = 0; i < Math.min(WALKERS, cats.length); i++) nextCats.push(yield* catPlanSteps(WORLD_SEED, i, trees, walls));
    const nextBunnies: BunnyPlan[] = [];
    for (let i = 0; i < animals.length; i++) nextBunnies.push(yield* bunnyPlanSteps(WORLD_SEED, i, walls));
    plans = nextCats;
    bunnyPlans = nextBunnies;
    planned = true;
  }
  const planNow = () => {
    if (plansDue) {
      plansDue = false;
      planning = planSteps();
    }
    if (planning === null) return;
    if (!planned || stillNow) {
      finish(planning);
      planning = null;
      return;
    }
    if (planning.next().done) planning = null;
  };
  const stillCat = (x: number, z: number): CatPose => ({ x, y: 0, z, heading: 0, mode: "stand", phase: 0 });
  /** a cat sits on the top of the crown that is drawn: a tree of the new look is a model fitted by its height and its width, and it is lower than the tree of blocks was */
  const seatOnTree = (t: Tree): number => {
    const m = NEW_LOOK ? modelNow(TREE_MODEL[t.pink ? "blossom" : "leaves"]) : null;
    return m ? m.max.y * fitTo(m, t.height + TREE_OVER, TREE_WIDE) - SEAT_SINK : t.height + CROWN_RISE;
  };
  const placeCats = (time: number, still: boolean) => {
    cats.forEach((rig, i) => {
      if (animalMode === "poses") {
        const shown = previewCats();
        const base = shown[i % shown.length];
        const pose: CatPose = base.mode === "walk" && !still ? { ...base, phase: base.phase + time * CAT_STEP_RATE } : base;
        creatures.poseCat(rig, pose, time, still);
        rig.group.visible = i < shown.length;
      } else if (animalMode === "lineup") {
        creatures.poseCat(rig, stillCat((i - (WALKERS - 1) / 2) * LINEUP_CATS, LINEUP_Z), time, still);
        rig.group.visible = i < WALKERS;
      } else {
        // (`away`, on the walk: the first cat alone lives its day, from tree to tree, asleep by one with its letters over it)
        const pose = (animalMode === "walk" ? i < WALKERS : i === 0) && plans[i] ? catAt(plans[i], time, still, seatOnTree) : null;
        rig.group.visible = pose !== null;
        if (pose) {
          creatures.poseCat(rig, pose, time, still);
          hearCreature("cat", i, pose.x, pose.z, pose.mode);
        }
      }
    });
  };

  /** the rabbits live by their plans in the world (each does a different thing at a different time); standing in a row, by their places */
  const placeAnimals = (time = clockTime) => {
    animals.forEach((a, i) => {
      animalMeshes[i].visible = animalMode !== "away";
      if (animalMode === "away") return;
      const pose = animalMode === "walk" && bunnyPlans[i] ? bunnyAt(bunnyPlans[i], time, stillNow) : null;
      if (pose) {
        animalMeshes[i].position.set(pose.x, GROUND_LIFT + pose.y, pose.z);
        animalMeshes[i].rotation.set(pose.pitch, pose.heading, 0, "YXZ");
        hearCreature("bunny", i, pose.x, pose.z, pose.mode);
        return;
      }
      animalMeshes[i].position.set(a.x, GROUND_LIFT + lift(a), a.z);
      animalMeshes[i].rotation.set(0, a.heading, 0);
    });
  };
  const lineUp = () => {
    animals = animals.map((a, i) => ({ ...a, x: (i - (animals.length - 1) / 2) * LINEUP_STEP, z: LINEUP_Z, tx: (i - (animals.length - 1) / 2) * LINEUP_STEP, tz: LINEUP_Z, heading: 0 }));
    placeAnimals();
  };

  /* ---------- light ---------- */
  /** what lights the windows and the door lamps of the houses of the new look, by the model of the house */
  const houseLights = new Map<string, (night: number) => void>();
  /** how many times farther than on the ground the haze is now (guest.ts, `DriverFrame.haze`) */
  let hazeOff = 1;
  const placeHaze = (value: number) => {
    const fog = scene.fog as THREE.Fog;
    fog.near = THREE.MathUtils.lerp(FOG_NEAR, FOG_NEAR_NIGHT, value) * hazeOff;
    fog.far = THREE.MathUtils.lerp(FOG_FAR, FOG_FAR_NIGHT, value) * hazeOff;
  };
  const applyLight = (value: number) => {
    const l = lightAt(value);
    (scene.background as THREE.Color).set(l.sky);
    const fog = scene.fog as THREE.Fog;
    fog.color.set(l.haze);
    // the haze of the night is thinner, so a place seen from high up is not lost in it
    placeHaze(value);
    skyMaterial.color.setRGB(l.tint[0], l.tint[1], l.tint[2]);
    sunBody.visible = value < MOON_FROM;
    moonBody.visible = value >= MOON_FROM;
    ambient.intensity = l.ambient * LIGHT_SCALE;
    ambient.color.set(l.ambientColour);
    sun.intensity = l.sun * LIGHT_SCALE;
    lamp.intensity = l.lamp * LIGHT_SCALE;
    kit.window.emissiveIntensity = l.glow;
    lampMaterial.emissiveIntensity = l.lampGlow;
    houseGlass.emissiveIntensity = l.glow;
    for (const shine of houseLights.values()) shine(value);
    starMaterial.opacity = l.stars;
    // (the round clouds of the new look are darker by night: white ones shone over the dark mountains)
    const veil = roundClouds ? 1 - NIGHT_CLOUD * night : 1;
    cloudMaterial.color.setRGB(l.cloud[0] * veil, l.cloud[1] * veil, l.cloud[2] * veil);
    if (!NEW_LOOK) return;
    // the new look: the sky's half sphere of light in place of the even light, the warm sun, and the sky and the haze in the colours of the page of prototypes (look/light.ts). its
    // things are lit as the prototypes' are: the numbers are the page's own, with no scale more (a lit face takes the strength over pi in both)
    const k = lookLightAt(value);
    ambient.intensity = 0;
    hemi.color.set(k.hemiSky);
    hemi.groundColor.set(k.hemiGround);
    hemi.intensity = k.hemi;
    sun.color.set(k.sun);
    sun.intensity = k.sunPower;
    (scene.background as THREE.Color).set(k.horizon);
    fog.color.set(k.horizon);
    paintSky(k.top, mixHex(k.top, k.horizon, SKY_MIDDLE_SHARE), k.horizon, k.horizon);
    skyTexture.needsUpdate = true;
    skyMaterial.color.set(P.WHITE);
  };

  /* ---------- the shadow of the sun (the new look) ---------- */
  /** what throws no shadow and takes none: the sky and its bodies, the far land, the clouds, the marks over the picture */
  const shadeless = new Set<THREE.Object3D>([skyDome, sunBody, moonBody, far.object, cloudMesh, badges, glowGroup, cue.object, frameGroup]);
  /** what takes a shadow and throws none: the blades of grass lean in the wind, which the shadow's own drawing does not know */
  // (and the flat ground: nothing lies under it for its shadow to fall on)
  const castless = new Set<THREE.Object3D>([grass.object, ground, plain]);
  const shaded = new WeakSet<THREE.Object3D>();
  /** the round spots under a hero that are left out while its true shadow is thrown */
  const spots = new Set<THREE.Object3D>();
  const sunTo = new THREE.Vector3(...SUN_FROM).normalize();
  const sunRight = new THREE.Vector3(0, 1, 0).cross(sunTo).normalize();
  const sunUp = sunTo.clone().cross(sunRight).normalize();
  const shadeAt = new THREE.Vector3(Infinity, Infinity, Infinity);
  const shadeGoal = new THREE.Vector3();
  let shadeMark = NaN;
  let shadeFresh = false;
  let shadeSum = 0;
  let shadeDraws = 0;
  /** how many times the sun has been moved to a new place: what a batch's sum was counted about */
  let shadeMoves = 0;
  /**
   * the mark of what moves counts a place in steps of this part of a block and a turn in steps of that part of a whole one: a thing that only breathes, blinks or wags in its place
   * (an animal that sits, a heart over it) does not ask for the shadow again, a thing that walks does
   */
  const placeStep = (v: number) => Math.round(v * SHADOW_PLACE_STEPS);
  const turnStep = (v: number) => Math.round(v * SHADOW_TURN_STEPS);
  const markOf = (e: ArrayLike<number>, o: number): number =>
    placeStep(e[o + 12]) * 1.9 + placeStep(e[o + 13]) * 2.9 + placeStep(e[o + 14]) * 3.1 + turnStep(e[o]) * 1.1 + turnStep(e[o + 1]) * 1.3 + turnStep(e[o + 4]) * 0.7 + turnStep(e[o + 5]) * 1.7 + turnStep(e[o + 8]) * 0.3 + turnStep(e[o + 9]) * 0.9 + turnStep(e[o + 10]) * 2.3;
  /** the sum of a batch's copies that stand near the hero, kept until the copies are written again or the sun is moved (a batch written on every frame is summed on every frame) */
  const NUMBERS_OF_A_MATRIX = 16;
  const batchSums = new WeakMap<THREE.InstancedMesh, { version: number; count: number; moves: number; sum: number }>();
  const batchSum = (mesh: THREE.InstancedMesh, near: number): number => {
    const kept = batchSums.get(mesh);
    const version = mesh.instanceMatrix.version;
    if (kept && kept.version === version && kept.count === mesh.count && kept.moves === shadeMoves) return kept.sum;
    const a = mesh.instanceMatrix.array;
    const e = mesh.matrixWorld.elements;
    let sum = mesh.id;
    for (let i = 0; i < mesh.count; i++) {
      const o = i * NUMBERS_OF_A_MATRIX;
      if (Math.abs(a[o + 12] + e[12] - shadeAt.x) < near && Math.abs(a[o + 14] + e[14] - shadeAt.z) < near) sum += markOf(a, o);
    }
    batchSums.set(mesh, { version, count: mesh.count, moves: shadeMoves, sum });
    return sum;
  };
  /** low quality has no shadow of the sun; the old look never has one */
  const sunShades = (): boolean => NEW_LOOK && lensAllowed(quality);
  const freeSpots = () => {
    for (const s of spots) s.userData.shaded = false;
    spots.clear();
  };
  /** a thing of the scene and what it holds: told once to throw and take the shadow, and counted into the mark of what moves near the hero */
  const shade = (o: THREE.Object3D, casts: boolean, takes: boolean) => {
    if (shadeless.has(o)) return;
    if (o.userData.blob === true) {
      o.userData.shaded = true;
      spots.add(o);
      return;
    }
    if (!o.visible) return;
    const cast = casts && !castless.has(o) && o.userData[NO_SHADE] !== true;
    // the hero takes no shadow on itself: its own lay on its back in stripes (walk/heroBody.ts), and its body goes into the rooms too
    // (nor do the round animals: their own shadow lay in stripes on their fur)
    const take = takes && o.name !== HERO_NAME && o.name !== SOFT_PETS_NAME && o.name !== VILLAGER_NAME && o.userData[ROUND] !== true;
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      if (!shaded.has(mesh)) {
        shaded.add(mesh);
        const stuff = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material & { isMeshLambertMaterial?: boolean; isMeshStandardMaterial?: boolean };
        const lit = stuff.isMeshLambertMaterial === true || stuff.isMeshStandardMaterial === true;
        // (a thing seen through, as water and glass, throws none)
        if (cast && lit && !(stuff.transparent && stuff.opacity < 1)) mesh.castShadow = true;
        if (take && lit) mesh.receiveShadow = true;
        shadeFresh = true;
      }
      if (mesh.castShadow) {
        const e = mesh.matrixWorld.elements;
        const near = SUN_SHADOW.reach + SHADOW_MARGIN;
        if ((mesh as THREE.InstancedMesh).isInstancedMesh === true) shadeSum += batchSum(mesh as THREE.InstancedMesh, near);
        else if (mesh.userData.movers instanceof Float32Array) {
          // (a batch of things that walk tells itself where each of them is: x, z, heading; petsView.ts)
          const at = mesh.userData.movers;
          shadeSum += mesh.id;
          for (let i = 0; i < at.length; i += 3) if (Math.abs(at[i] - shadeAt.x) < near && Math.abs(at[i + 1] - shadeAt.z) < near) shadeSum += placeStep(at[i]) * 1.9 + placeStep(at[i + 1]) * 3.1 + turnStep(at[i + 2]) * 1.1;
        } else if (Math.abs(e[12] - shadeAt.x) < near && Math.abs(e[14] - shadeAt.z) < near) shadeSum += mesh.id + markOf(e, 0);
      }
    }
    for (const child of o.children) shade(child, cast, take);
  };
  /**
   * before a drawing of the world in the new look: the sun stands by the hero (what the camera looks at), moved only when the hero has gone a block and then by whole points of its map,
   * so the edge of a shadow does not shiver; and its shadow is counted again only when it moved, when a thing came or went, or when a thing near the hero moved
   */
  const followSun = () => {
    const on = sunShades();
    if (sun.castShadow !== on) {
      sun.castShadow = on;
      shadeFresh = true;
    }
    if (!on) return freeSpots();
    scene.updateMatrixWorld();
    // about the hero where there is one (a guest of the walk, by its name); in a picture with no hero, about the ground a little way before the camera (what the camera looks at may
    // be far off: the walk's camera looks at a point a long way along its gaze)
    const hero = guestGroup.getObjectByName(HERO_NAME);
    const t = shadeGoal;
    if (hero?.visible) t.setFromMatrixPosition(hero.matrixWorld);
    // (a hero that is not drawn, as when the child looks with its eyes, may not stand where the child is: the shadow is laid about the camera, which is its head)
    else if (hero) t.copy(camera.position);
    else {
      camera.getWorldDirection(t).setY(0);
      if (t.lengthSq() > 0) t.normalize();
      t.multiplyScalar(SUN_SHADOW.reach / 2).add(camera.position).setY(controls.target.y);
    }
    if (Math.max(Math.abs(t.x - shadeAt.x), Math.abs(t.y - shadeAt.y), Math.abs(t.z - shadeAt.z)) >= SHADOW_STEP) {
      shadeAt.copy(t);
      const point = (2 * SUN_SHADOW.reach) / SUN_SHADOW.map;
      const snap = (v: number) => Math.round(v / point) * point;
      sun.target.position.set(0, 0, 0).addScaledVector(sunRight, snap(t.dot(sunRight))).addScaledVector(sunUp, snap(t.dot(sunUp))).addScaledVector(sunTo, t.dot(sunTo));
      sun.position.copy(sun.target.position).addScaledVector(sunTo, SUN_SHADOW.away);
      sun.updateMatrixWorld();
      sun.target.updateMatrixWorld();
      shadeFresh = true;
      shadeMoves++;
    }
    shadeSum = 0;
    shade(scene, true, true);
    if (shadeFresh || shadeSum !== shadeMark) {
      shadeMark = shadeSum;
      shadeFresh = false;
      sun.shadow.needsUpdate = true;
      shadeDraws++;
    }
  };
  const lampMaterial = new THREE.MeshLambertMaterial({ color: P.LAMP_GLOW, emissive: P.LAMP_LIGHT, emissiveIntensity: 0 });
  disposables.push(lampMaterial);
  /** the panes of the houses the child builds, in the new look (src/look/builtHouse.ts), and those houses, as the picture has them now */
  const houseGlass = new THREE.MeshLambertMaterial({ color: HOUSE_GLASS, emissive: P.LAMP_LIGHT, emissiveIntensity: 0 });
  disposables.push(houseGlass);
  let builtNow: BuiltHouse[] = [];
  const ofBuilt = (item: Item): boolean => builtNow.length > 0 && (item.kind === "block" || item.kind === "box") && houseOfPart(builtNow, item) !== null;
  /** a block of a house of the child by itself, about its own middle: its shape and, when it is a window, its panes */
  const builtPiece = (item: Item & { at: Vec3 }): { solid: THREE.BufferGeometry; panes: THREE.BufferGeometry | null } => {
    const faces = { solid: new Faces(), panes: new Faces() };
    layPart(faces, builtNow, item, false);
    return { solid: faces.solid.geometry(), panes: faces.panes.count > 0 ? faces.panes.geometry() : null };
  };
  /** the wood of the woven fences of the new look; none in the old one */
  const wattleMaterial = lookMode() === "new" ? timberMaterial() : null;
  if (wattleMaterial) disposables.push(wattleMaterial);
  scene.background = new THREE.Color(P.SKY_DAY);

  /* ---------- the picture ---------- */
  /** how much of its size a thing has: it grows in from its birth, and a thing that is going shrinks from the moment it began to go */
  const growScale = (entry: Entry): number => {
    // a thing that goes after a pause stands whole until its time comes
    if (entry.gone !== undefined) return Math.min(1, Math.max(0, 1 - (clockTime - entry.gone) / GROW));
    if (entry.born === null || entry.done) return 1;
    // a block the child puts in the sandbox pops in like a spring (example/motion.ts)
    if (entry.item.kind === "block" && entry.item.pop) return popScale(clockTime - entry.born);
    const a = (clockTime - entry.born) / GROW;
    return a <= 0 ? 0 : Math.min(1, a);
  };
  const writeBatch = (batch: Batch) => {
    batch.entries.forEach((entry, i) => {
      const s = growScale(entry);
      if (s >= 1 && !(entry.item.kind === "block" && entry.item.pop && entry.born !== null && popping(clockTime - entry.born))) entry.done = true;
      dummy.position.set(...entry.at);
      const k = Math.max(s, 0.0001);
      const item = entry.item;
      if (item.kind === "rail" && !wattleMaterial) {
        // a rail is thickened, never lengthened, as the camera goes far
        const [w, , d] = item.size;
        dummy.scale.set(w >= d ? k : k * thinNow, k * thinNow, w >= d ? k * thinNow : k);
      } else dummy.scale.setScalar(item.kind === "flower" ? k * thinNow : k);
      dummy.updateMatrix();
      batch.mesh.setMatrixAt(i, dummy.matrix);
    });
    dummy.scale.set(1, 1, 1);
    // the bounds a tap is tried against, and the camera culls the batch by, are made again from where the instances stand now
    instancesMoved(batch.mesh);
  };
  /** a light shell round each box of a block set just now, a little larger than it, so the new blocks are seen among the ones that stood */
  const addGlow = (item: Item, born: number) => {
    for (const solid of boxesOf(item)) {
      const { at, size } = middleOf(solid);
      const material = new THREE.MeshBasicMaterial({ color: P.GLOW, transparent: true, opacity: 0, depthWrite: false, fog: false });
      const mesh = new THREE.Mesh(BOX, material);
      mesh.position.set(...at);
      mesh.scale.set(size[0] + GLOW_GROWTH * 2, size[1] + GLOW_GROWTH * 2, size[2] + GLOW_GROWTH * 2);
      mesh.visible = false;
      mesh.raycast = () => {};
      glowGroup.add(mesh);
      glows.push({ mesh, born });
    }
  };
  const clearGlows = () => {
    glows.forEach((g) => (g.mesh.material as THREE.Material).dispose());
    glowGroup.clear();
    glows = [];
  };
  const updateGlows = () => {
    for (const g of glows) {
      const opacity = glowAt(g.born, clockTime, stillNow);
      g.mesh.visible = opacity > 0;
      (g.mesh.material as THREE.MeshBasicMaterial).opacity = opacity;
    }
  };
  const newLayer = (delay = 0): Layer => ({ group: new THREE.Group(), batches: [], solids: [], disposables: [], since: clockTime + delay, sway: null, bits: [] });
  const bitTurn = new THREE.Euler();
  /** the bits of a crumbled block where they are now: thrown out, falling, lying on the ground, and at the end shrinking away */
  const moveBits = (layer: Layer) => {
    const t = Math.max(0, clockTime - layer.since);
    const floor = GROUND_TOP + BIT / 2;
    const fade = Math.min(1, Math.max(0, (CRUMBLE_LASTS - t) / (CRUMBLE_LASTS * BIT_FADE)));
    for (const b of layer.bits) {
      // where it meets the ground it lies: the time it falls to the floor, from its height and its way up
      const a = BIT_FALL / 2;
      const down = b.from[1] - floor;
      const land = (b.v[1] + Math.sqrt(b.v[1] * b.v[1] + 4 * a * down)) / (2 * a);
      const f = Math.min(t, land);
      dummy.position.set(b.from[0] + b.v[0] * f, Math.max(floor, b.from[1] + b.v[1] * f - a * f * f), b.from[2] + b.v[2] * f);
      bitTurn.set(b.spin[0] * f, b.spin[1] * f, b.spin[2] * f);
      dummy.rotation.copy(bitTurn);
      dummy.scale.setScalar(Math.max(0.0001, BIT * fade));
      dummy.updateMatrix();
      b.mesh.setMatrixAt(b.index, dummy.matrix);
    }
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    for (const batch of layer.batches) {
      batch.mesh.instanceMatrix.needsUpdate = true;
      instancesMoved(batch.mesh);
    }
  };
  /** the blocks the dragon chipped off, falling apart: eight bits each, one batch for each material (the bits of a charred block are charred), the same shaders as the blocks */
  const crumble = (items: readonly Item[]): Layer => {
    const layer = newLayer();
    const blocks = items.filter((i): i is Extract<Item, { kind: "block" }> => i.kind === "block");
    for (const m of MATERIALS) {
      const same = blocks.filter((b) => b.material === m);
      if (same.length === 0) continue;
      const mesh = new THREE.InstancedMesh(SIDED, kit.drawn[m], same.length * 8);
      same.forEach((b, n) => {
        const rng = makeRng(seedOf(b.key));
        for (let k = 0; k < 8; k++) {
          const o: Vec3 = [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1];
          const from: Vec3 = [b.at[0] + o[0] * BIT * 0.5, b.at[1] + o[1] * BIT * 0.5, b.at[2] + o[2] * BIT * 0.5];
          const v: Vec3 = [o[0] * BIT_OUT + (rng() - 0.5) * BIT_SCATTER, BIT_UP * (0.6 + 0.4 * rng()) + o[1] * 0.4, o[2] * BIT_OUT + (rng() - 0.5) * BIT_SCATTER];
          const spin: Vec3 = [(rng() - 0.5) * BIT_SPIN, (rng() - 0.5) * BIT_SPIN, (rng() - 0.5) * BIT_SPIN];
          layer.bits.push({ mesh, index: n * 8 + k, from, v, spin });
        }
      });
      layer.group.add(mesh);
      layer.batches.push({ mesh, entries: [] });
    }
    moveBits(layer);
    scene.add(layer.group);
    return layer;
  };
  const addBatch = (layer: Layer, geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], items: readonly Item[], leaving: boolean, offset: Vec3 = [0, 0, 0], glowing = true) => {
    if (items.length === 0) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    const entries = items.map((item): Entry => {
      const order = "order" in item ? item.order : undefined;
      const born = order !== undefined && !leaving && !stillNow && !known.has(item.key) ? clockTime + order * STAGGER : null;
      const at: Vec3 = [item.at[0] + offset[0], item.at[1] + offset[1], item.at[2] + offset[2]];
      return { at, born, done: false, gone: leaving ? layer.since : undefined, item };
    });
    entries.forEach((e) => {
      if (glowing && !leaving && e.item.kind !== "flower" && "order" in e.item && e.item.order !== undefined && !known.has(e.item.key)) addGlow(e.item, clockTime + e.item.order * STAGGER);
    });
    const batch = { mesh, entries };
    writeBatch(batch);
    layer.group.add(mesh);
    layer.batches.push(batch);
    return mesh;
  };
  /**
   * the things of a layer that stand whole (blocks, plates, boxes), laid into one shape for each material (world/merge.ts): no face that lies against a box of the same size, and none that
   * looks down from the ground. a tap finds the thing by the triangle it hit (`owners`)
   */
  const layInto = (layer: Layer, list: readonly Standing[], into: THREE.Object3D = layer.group) => {
    for (const s of list) if (s.item.kind !== "flower" && "order" in s.item && s.item.order !== undefined && !known.has(s.item.key)) addGlow(s.item, clockTime + s.item.order * STAGGER);
    // the houses of the child in the new look: every block of them its own piece, all of one house and another in two shapes, what takes the light and what shines
    const built = list.filter((s) => ofBuilt(s.item));
    if (built.length > 0) {
      const faces = { solid: new Faces(), panes: new Faces() };
      const owners = { solid: [] as number[], panes: [] as number[] };
      built.forEach((s, n) => {
        const from = [faces.solid.count, faces.panes.count];
        layPart(faces, builtNow, s.item, true);
        // (two triangles to a face)
        for (let k = from[0]; k < faces.solid.count; k++) owners.solid.push(n, n);
        for (let k = from[1]; k < faces.panes.count; k++) owners.panes.push(n, n);
      });
      for (const [part, material] of [["solid", modelMaterial], ["panes", houseGlass]] as const) {
        if (faces[part].count === 0) continue;
        const geometry = faces[part].geometry();
        layer.disposables.push(geometry);
        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = "built";
        mesh.userData = { owners: Uint32Array.from(owners[part]), items: built.map((s) => s.item) };
        into.add(mesh);
      }
    }
    for (const shape of layStanding(built.length > 0 ? list.filter((s) => !ofBuilt(s.item)) : list, GROUND_TOP, (m) => groupsBy(kit.faces[m]))) {
      layer.disposables.push(shape.geometry);
      const mesh = new THREE.Mesh(shape.geometry, kit.faces[shape.material]);
      mesh.userData = { owners: shape.owners, items: shape.items };
      into.add(mesh);
    }
  };
  /**
   * the standing things of a layer, with a touch (touch.ts): the building it names laid apart in a group that tips about the middle of its foot, the block that may slide (and one that is
   * still out of its place from before) drawn by itself in that group, the rest laid as always. with no touch, all of it laid as always
   */
  const layStandingOf = (layer: Layer, list: readonly Standing[]) => {
    const named = touch && touch.keys.length > 0 ? new Set(touch.keys) : null;
    if (!named) {
      layInto(layer, list);
      return;
    }
    // a block that is out of its place, or still sliding back, stays by itself; one that is back is laid with the rest again
    const sliding = outKey !== null && (outGoal.some((v) => v !== 0) || clockTime - outSince < OUT_LASTS);
    if (!sliding) outKey = null;
    const alone = new Set([touch?.loose, outKey].filter((k): k is string => typeof k === "string"));
    const building = list.filter((s) => named.has(s.item.key));
    layInto(
      layer,
      list.filter((s) => !named.has(s.item.key)),
    );
    if (building.length === 0) return;
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (const s of building) {
      x0 = Math.min(x0, s.item.at[0] - s.size[0] / 2);
      x1 = Math.max(x1, s.item.at[0] + s.size[0] / 2);
      z0 = Math.min(z0, s.item.at[2] - s.size[2] / 2);
      z1 = Math.max(z1, s.item.at[2] + s.size[2] / 2);
    }
    const pivot: Vec3 = [(x0 + x1) / 2, GROUND_TOP, (z0 + z1) / 2];
    const group = new THREE.Group();
    group.position.set(...pivot);
    const inner = new THREE.Group();
    inner.position.set(-pivot[0], -pivot[1], -pivot[2]);
    group.add(inner);
    layer.group.add(group);
    const sway: Sway = { group, pivot, loose: [] };
    layInto(
      layer,
      building.filter((s) => !(alone.has(s.item.key) && s.item.kind === "block")),
      inner,
    );
    for (const s of building) {
      if (!alone.has(s.item.key) || s.item.kind !== "block") continue;
      const piece = ofBuilt(s.item) ? builtPiece(s.item) : null;
      const mesh = piece ? new THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>(piece.solid, modelMaterial) : new THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>(SIDED, kit.drawn[s.material]);
      if (piece) {
        layer.disposables.push(piece.solid);
        if (piece.panes) {
          layer.disposables.push(piece.panes);
          mesh.add(new THREE.Mesh(piece.panes, houseGlass));
        }
      }
      mesh.position.set(...s.item.at);
      // the block by itself is not looked for under a tap (the page that touches a building has no taps)
      mesh.raycast = () => {};
      inner.add(mesh);
      sway.loose.push({ mesh, at: s.item.at, key: s.item.key });
    }
    layer.sway = sway;
  };
  /** the touch as it is now: the building tipped by its sway, the block out of its place by as far as it has slid */
  const moveTouch = () => {
    const sway = current?.sway;
    if (!sway) return;
    const angle = stillNow ? 0 : swayAngle(clockTime - swayAt, swayStrength);
    const axis = swayAxis([sway.pivot[0], sway.pivot[2]], swayFrom);
    swayTurn.set(axis[0], axis[1], axis[2]);
    sway.group.quaternion.setFromAxisAngle(swayTurn, angle);
    const out = outAt(outFrom, outGoal, clockTime - outSince, stillNow);
    for (const l of sway.loose) {
      const by = l.key === outKey ? out : ([0, 0, 0] as Vec3);
      l.mesh.position.set(l.at[0] + by[0], l.at[1] + by[1], l.at[2] + by[2]);
    }
  };
  /** a single solid thing of a layer, with the item it stands for, and the size it has when it is whole */
  const addSolid = (layer: Layer, mesh: THREE.Object3D, item: Item, whole = 1) => {
    mesh.userData = { item, whole };
    layer.group.add(mesh);
    layer.solids.push(mesh);
  };
  const letGo = (layer: Layer) => {
    layer.batches.forEach((b) => b.mesh.dispose());
    layer.disposables.forEach((d) => d.dispose());
    scene.remove(layer.group);
  };

  const showBadges = (items: readonly Item[]) => {
    badges.clear();
    sprites = [];
    const tags = tagsOf(
      items.filter((item) => !known.has(item.key)),
      clockTime,
    );
    const { w, h } = sizeNow();
    const pose = { position: vec3(camera.position), target: vec3(controls.target), fov: FOV, distance: camera.position.distanceTo(controls.target), minDistance: 0, maxDistance: 0 };
    plan = planLabels(tags, makeProjector(pose, w, h));
    sprites = plan.map((p) => {
      let texture = badgeTextures.get(p.num);
      if (!texture) {
        texture = badgeTexture(p.num);
        badgeTextures.set(p.num, texture);
      }
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, fog: false, transparent: true }));
      sprite.scale.setScalar(BADGE);
      sprite.renderOrder = BADGE_ORDER;
      sprite.position.set(...p.at);
      sprite.visible = false;
      badges.add(sprite);
      return sprite;
    });
  };
  const updateBadges = () => {
    const showing = new Set(shownAt(plan, stillNow ? stillTime(plan) : clockTime).map((p) => p.key));
    plan.forEach((p, i) => {
      const opacity = stillNow ? (showing.has(p.key) ? 1 : 0) : opacityAt(p, clockTime);
      sprites[i].visible = opacity > 0;
      (sprites[i].material as THREE.SpriteMaterial).opacity = opacity;
    });
  };

  /** the things of a list, drawn into a layer; a layer of things that are going has them whole at first, and they shrink away */
  const fill = (all: readonly Item[], leaving: boolean, delay = 0): Layer => {
    const layer = newLayer(delay);
    // in the new look (src/look) a tree that came as blocks (the wood of the village) is drawn as a tree: its crown is a round head of leaves, or the whole tree is a model
    // from a file when there is one (src/look/models.ts); its blocks are not laid
    const wood = lookMode() === "new" && !leaving ? treesOf(all.filter((i): i is Extract<Item, { kind: "block" }> => i.kind === "block")) : null;
    const whole = wood !== null && hasModel(TREE_MODEL.leaves) && hasModel(TREE_MODEL.blossom);
    // the outside of a house of the village is a model too, when its files are there (src/look/houses.ts): the blocks of its walls and roof are not laid, the model stands in their place
    const homes = lookMode() === "new" && !leaving && hasModel(HOUSE_MODEL.pink) && hasModel(HOUSE_MODEL.blue) ? housesIn(all as readonly Shaped[]) : [];
    // the stone of the fountain of the square is a model too (src/look/houses.ts, `fountain-game`, in the very sizes of the fountain of the game); its water is the game's
    type Shaped = { kind: string; material?: string; at: readonly number[] };
    const pools = lookMode() === "new" && !leaving && hasModel(FOUNTAIN_MODEL) ? fountainsIn(all as readonly Shaped[]) : [];
    // (the beds stand only where the village itself is drawn: its fountain is the sign of it)
    const bedded = pools.length > 0 && bedStands().length > 0 && BED_MODELS.every(hasModel);
    if (!leaving) bedsHere = fountainsIn(all as readonly Shaped[]).length > 0;
    const items = (wood ? all.filter((i) => !wood.crowns.has(i.key) && !(whole && wood.trunks.has(i.key))) : all).filter((i) => (homes.length === 0 || !ofHouseShell(i as Shaped, homes)) && (pools.length === 0 || !ofFountain(i as Shaped)) && !(bedded && ofBeds(i as Shaped)));
    // the beds of the village and the bunches of flowers in them and in the yards (src/look/beds.ts)
    if (bedded) {
      const standAll = (name: string, places: readonly Stood[]) =>
        model(name, (m) => {
          // (by small pieces of the ground, each in the form its height on the screen asks for)
          const largest = Math.max(...places.map((p) => p.scale));
          for (const mesh of stand(m, places, BED_PIECE)) {
            // (no flower and no petal is left out where it can be seen)
            byHeight(mesh, m, largest, { body: "seen" });
            // (the shadow of a bunch is a small spot: it does not need every petal)
            const shade = shadeTwin(mesh);
            layer.disposables.push(mesh, shade);
            layer.group.add(mesh, shade);
          }
        });
      const byModel = new Map<string, Stood[]>();
      const put = (name: string, at: Stood) => byModel.set(name, [...(byModel.get(name) ?? []), at]);
      for (const bed of bedStands()) {
        const m = bedModel(bed);
        if (m) put(m.name, { at: [bed.at[0], GROUND_TOP, bed.at[1]], scale: 1, turn: m.turn });
      }
      bunchStands().forEach((b, n) => put(bunchModel(b.shape), { at: [b.at[0], GROUND_TOP + (inBed(b.at[0], b.at[1]) ? BED_SOIL : 0) - BUNCH_IN, b.at[1]], scale: b.scale, turn: n * TREE_TURN }));
      for (const [name, places] of byModel) standAll(name, places);
    }
    if (pools.length > 0)
      model(FOUNTAIN_MODEL, (m) => {
        for (const mesh of stand(m, pools.map(([x, z]) => ({ at: [x, 0, z] as const, scale: 1, turn: 0 })))) {
          layer.disposables.push(mesh);
          layer.group.add(mesh);
        }
      });
    for (const pink of [true, false]) {
      const here = homes.filter((h) => h.pink === pink);
      if (here.length === 0) continue;
      // each house by itself, near as it is and far as its light model: what is behind the camera is left out house by house
      const lods = here.map((h) => {
        const lod = new THREE.LOD();
        lod.position.set(h.at[0], 0, h.at[1]);
        layer.group.add(lod);
        return { lod, turn: houseTurn(h.door) };
      });
      const level = (name: string, from: number) =>
        model(name, (m) => {
          const shine = houseLights.get(name) ?? nightShine(m);
          houseLights.set(name, shine);
          shine(night);
          if (from === 0) framePanes(m);
          for (const { lod, turn } of lods) {
            const body = new THREE.Group();
            for (const mesh of stand(m, [{ at: [0, 0, 0], scale: 1, turn }])) {
              layer.disposables.push(mesh);
              // (the near house throws no shadow of every brick and scale: the light one below throws it for it)
              if (from === 0 && light) mesh.userData[NO_SHADE] = true;
              body.add(mesh);
            }
            lod.addLevel(body, from, 0.05);
          }
        });
      const light = hasModel(HOUSE_FAR.pink) && hasModel(HOUSE_FAR.blue) ? (pink ? HOUSE_FAR.pink : HOUSE_FAR.blue) : null;
      level(pink ? HOUSE_MODEL.pink : HOUSE_MODEL.blue, 0);
      if (light) {
        model(light, paleWalls);
        level(light, HOUSE_FAR.from);
        model(light, (m) => {
          // (nothing of it is seen in the picture; it is a little narrower than the house, so the walls of the house do not lie in its shadow)
          for (const { lod, turn } of lods)
            for (const mesh of stand(m, [{ at: [0, 0, 0], scale: HOUSE_FAR.shade, turn }])) {
              layer.disposables.push(mesh);
              mesh.name = "house.shade";
              onlyInShade(mesh);
              lod.add(mesh);
            }
        });
      }
    }
    if (wood)
      for (const kind of ["leaves", "blossom"] as const) {
        const trees = wood.trees.filter((t) => t.pink === (kind === "blossom"));
        if (trees.length === 0) continue;
        if (whole) {
          model(TREE_MODEL[kind], (m) => {
            for (const mesh of stand(m, trees.map((t, n) => ({ at: [t.at[0], t.foot - BLOCK_FOOT, t.at[1]] as const, scale: fitTo(m, t.height + TREE_OVER, TREE_WIDE), turn: n * TREE_TURN })))) {
              layer.disposables.push(mesh);
              layer.group.add(mesh);
            }
          });
          continue;
        }
        const crowns = crownsGeometry(trees);
        if (!crowns) continue;
        layer.disposables.push(crowns);
        layer.group.add(new THREE.Mesh(crowns, crownStuff(kind)));
      }
    const of = <K extends Item["kind"]>(kind: K) => items.filter((i): i is Extract<Item, { kind: K }> => i.kind === kind);
    const owned = <G extends { dispose(): void }>(thing: G): G => {
      layer.disposables.push(thing);
      return thing;
    };
    // the blocks that grow in now are a batch, each growing by itself; the blocks that stand are laid into one shape for each material, without the faces that lie against a block
    // or look down from the ground (world/merge.ts): the same picture with far fewer triangles. a block that goes is in the layer of what is going, a batch that shrinks
    // (the same for the plates and the boxes of any size: a standing one is laid with the blocks of its material)
    const grows = (item: Item): boolean => !leaving && !stillNow && "order" in item && item.order !== undefined && !known.has(item.key);
    const moving = <T extends Item>(list: readonly T[]): readonly T[] => (leaving ? list : list.filter(grows));
    // (what goes is of the house that stood: the houses are found again only in the picture that comes)
    if (NEW_LOOK && !leaving) {
      const parts: readonly HousePart[] = items.filter((i) => i.kind === "block" || i.kind === "box");
      builtNow = builtHouses(parts);
      noteWalls(builtNow, parts);
    }
    if (!leaving) layStandingOf(layer, standingOf(items.filter((i) => !grows(i))));
    // a block of a house of the child that grows in or goes is a piece of its own
    for (const item of builtNow.length > 0 ? moving(items).filter(ofBuilt) : []) {
      if (item.kind !== "block" && item.kind !== "box") continue;
      const { solid, panes } = builtPiece(item);
      addBatch(layer, owned(solid), modelMaterial, [item], leaving);
      if (panes) addBatch(layer, owned(panes), houseGlass, [item], leaving, [0, 0, 0], false);
    }
    const blocks = of("block").filter((i) => !ofBuilt(i));
    for (const m of MATERIALS) addBatch(layer, SIDED, kit.drawn[m], moving(blocks).filter((i) => i.material === m), leaving);
    // the plates of the frame, and the flat plates of a building (a tile of the path) of their own material and size
    addBatch(layer, owned(sidedUnitBox(...SLAB_SIZE)), kit.drawn.slab, moving(of("slab").filter((i) => i.material === undefined)), leaving);
    const plate = owned(sidedUnitBox(...PLATE_SIZE));
    const plates = moving(of("slab").filter((i) => i.material !== undefined));
    for (const m of MATERIALS) addBatch(layer, plate, kit.drawn[m], plates.filter((i) => i.material === m), leaving);
    // boxes of any size, one batch for each material and size
    const boxes = moving(of("box")).filter((i) => !ofBuilt(i));
    for (const group of new Set(boxes.map((b) => `${b.material}:${b.size.join(",")}`))) {
      const same = boxes.filter((b) => `${b.material}:${b.size.join(",")}` === group);
      addBatch(layer, owned(sidedUnitBox(...same[0].size)), kit.drawn[same[0].material], same, leaving);
    }
    const rails = of("rail");
    for (const size of new Set(rails.map((r) => r.size.join(",")))) {
      const same = rails.filter((r) => r.size.join(",") === size);
      if (!wattleMaterial) {
        addBatch(layer, owned(sidedUnitBox(...same[0].size)), kit.drawn.log, same, leaving);
        continue;
      }
      // the new look: the lower rail of a fence carries all that is woven between its posts (look/wattle.ts), and the upper one is not drawn
      const low = Math.min(...same.map((r) => r.at[1]));
      const [w, , d] = same[0].size;
      const woven = addBatch(layer, owned(wattleGeometry(Math.max(w, d), w >= d, GROUND_TOP - low)), wattleMaterial, same.filter((r) => r.at[1] === low), leaving);
      if (woven) lightAfar(woven);
    }
    FLOWER_VARIETIES.forEach((variety, n) => {
      const bloom = blooms[n];
      const mesh = addBatch(layer, bloom?.geometry ?? flowerGeometry[variety], bloom?.material ?? modelMaterial, of("flower").filter((f) => (f.variety ?? FLOWER_VARIETIES[0]) === variety), leaving);
      if (mesh && !bloom && lookMode() === "new") bloomless[n].push(mesh);
    });
    addBatch(layer, owned(wattleMaterial ? postGeometry(POST_SIZE[1]) : sidedUnitBox(...POST_SIZE)), wattleMaterial ?? kit.drawn.log, of("post"), leaving);
    const planted = of("bush");
    if (!leaving && planted.length > 0) makeBushes(planted.map((b) => ({ at: [b.at[0], b.at[2]], tall: b.tall, pink: b.pink })), layer.group, layer.disposables);
    // a lamp of the new look is the model of a lantern (src/look/models.ts), its light the stuff of the lamps of the picture, which glows at night; else a post and a cube of light
    const lamps = of("lamp");
    if (lookMode() === "new" && !leaving && hasModel(LANTERN_MODEL)) {
      if (lamps.length > 0)
        model(LANTERN_MODEL, (m) => {
          const lit: Model = { ...m, parts: m.parts.map((p) => (p.material.name.includes(LANTERN_LIGHT) ? { geometry: p.geometry, material: lampMaterial } : p)) };
          for (const mesh of stand(lit, lamps.map((l) => ({ at: l.at, scale: 1, turn: 0 })))) {
            layer.disposables.push(mesh);
            layer.group.add(mesh);
          }
        });
    } else {
      const lampPost = owned(sidedUnitBox(...LAMP_POST_SIZE));
      const lampBulb = owned(new THREE.BoxGeometry(...LAMP_BULB_SIZE));
      addBatch(layer, lampPost, kit.drawn.log, lamps, leaving, [0, LAMP_POST_RISE, 0]);
      addBatch(layer, lampBulb, lampMaterial, lamps, leaving, [0, LAMP_BULB_RISE, 0]);
    }
    for (const l of of("lid")) {
      const body = new THREE.Mesh(owned(sidedUnitBox(...l.size)), kit.drawn.lid);
      body.position.set(...l.at);
      const knob = new THREE.Mesh(owned(new THREE.BoxGeometry(...KNOB_SIZE)), owned(new THREE.MeshLambertMaterial({ color: P.LID_KNOB })));
      knob.position.set(l.at[0], LID_KNOB_HEIGHT, l.at[2]);
      addSolid(layer, body, l);
      addSolid(layer, knob, l);
    }
    for (const c of of("chest")) {
      const gold = owned(new THREE.MeshLambertMaterial({ color: P.GOLD }));
      const base = new THREE.Mesh(owned(sidedUnitBox(...CHEST_BASE)), kit.drawn.chest);
      base.position.set(c.at[0], c.at[1] + CHEST_BASE[1] / 2, c.at[2]);
      const top = new THREE.Mesh(owned(sidedUnitBox(...CHEST_TOP)), kit.drawn.chest);
      top.position.set(c.at[0], c.at[1] + CHEST_TOP_RISE, c.at[2]);
      const lock = new THREE.Mesh(owned(new THREE.BoxGeometry(...CHEST_LOCK)), gold);
      lock.position.set(c.at[0], c.at[1] + CHEST_LOCK_RISE, c.at[2] + CHEST_LOCK_FRONT);
      for (const part of [base, top, lock]) addSolid(layer, part, c);
    }
    /* the marked plots: a low rim, the lawn, and a post with a blank board, the name being the page's */
    const rim = owned(new THREE.MeshLambertMaterial({ color: P.PLANKS }));
    const lawn = owned((lookMode() === "new" ? meadowGround() : null) ?? new THREE.MeshLambertMaterial({ color: P.LAWN }));
    const board = owned(new THREE.MeshLambertMaterial({ color: P.SIGN_BOARD }));
    for (const k of of("kerb")) {
      const mesh = new THREE.Mesh(owned(new THREE.BoxGeometry(...k.size)), rim);
      mesh.position.set(...k.at);
      addSolid(layer, mesh, k);
    }
    for (const t of of("turf")) {
      const mesh = new THREE.Mesh(owned(new THREE.BoxGeometry(...t.size)), lawn);
      mesh.position.set(...t.at);
      addSolid(layer, mesh, t);
    }
    for (const s of of("sign")) {
      const post = wattleMaterial
        ? new THREE.Mesh(owned(timberGeometry([{ at: [0, 0, 0], size: [SIGN_POST, SIGN_HEIGHT, SIGN_POST], dark: true }])), wattleMaterial)
        : new THREE.Mesh(owned(sidedUnitBox(SIGN_POST, SIGN_HEIGHT, SIGN_POST)), kit.drawn.log);
      post.position.set(s.at[0], s.at[1] + SIGN_HEIGHT / 2, s.at[2]);
      // (the new look: a light board in a dark frame, together as large as the plain board)
      const [wide, high, deep] = SIGN_BOARD_SIZE;
      const plank = wattleMaterial
        ? new THREE.Mesh(
            owned(
              timberGeometry([
                { at: [0, 0, -deep * 0.2], size: [wide, high, deep * 0.6], dark: true },
                { at: [0, 0, deep * 0.3], size: [wide - SIGN_FRAME * 2, high - SIGN_FRAME * 2, deep * 0.4], dark: false },
              ]),
            ),
            wattleMaterial,
          )
        : new THREE.Mesh(owned(new THREE.BoxGeometry(wide, high, deep)), board);
      plank.position.set(s.at[0], s.at[1] + SIGN_HEIGHT - SIGN_BOARD_SIZE[1] / 2, s.at[2] + SIGN_POST / 2 + SIGN_BOARD_SIZE[2] / 2);
      addSolid(layer, post, s);
      addSolid(layer, plank, s);
    }
    for (const r of of("reward")) {
      const rig = creatures.makeReward(r.coat ?? 0);
      const mesh = rig.group;
      mesh.scale.setScalar(REWARD_SCALE);
      mesh.position.set(r.at[0], GROUND_LIFT, r.at[2]);
      addSolid(layer, mesh, r, REWARD_SCALE);
      if (!leaving) {
        // a cat that was there in the picture before stays as it is: it is not brought in again
        const stays = stillNow || known.has(r.key);
        mesh.visible = stays;
        rewards.push({ mesh, rig, born: stays ? null : clockTime + REWARD_DELAY });
      }
    }
    // the small animals of the houses: each a still model of coloured boxes, one geometry for each look
    const petModels = new Map<string, THREE.BufferGeometry>();
    for (const p of of("pet")) {
      const look = `${p.animal}:${p.fur}:${p.trim}:${p.pose}`;
      let geometry = petModels.get(look);
      if (!geometry) {
        geometry = owned(modelOf(petParts(p.animal, p.fur, p.trim, p.pose)));
        wearRound(geometry, roundOf(p.animal, p.fur, p.trim, p.pose));
        petModels.set(look, geometry);
      }
      const mesh = new THREE.Mesh(geometry, modelMaterial);
      mesh.userData[ROUND] = NEW_LOOK;
      mesh.position.set(...p.at);
      mesh.rotation.y = p.facing;
      addSolid(layer, mesh, p);
    }
    // the pictures on the walls: a flat face for each, all of them one shape on one picture of them all (paintings.ts), one call to the screen
    const paintings = of("painting").filter((p) => p.art in PAINTINGS);
    if (paintings.length > 0) {
      const sheet = paintingSheet();
      const position: number[] = [];
      const uv: number[] = [];
      const normal: number[] = [];
      const index: number[] = [];
      for (const p of paintings) {
        const [u0, v0, u1, v1] = atlas().rects[p.art as PaintingId];
        const turn = (((p.facing % 4) + 4) % 4) * (Math.PI / 2);
        // the way the face looks and the way to its right, turned from +z and +x by its quarter turns
        const out: Vec3 = [Math.sin(turn), 0, Math.cos(turn)];
        const right: Vec3 = [Math.cos(turn), 0, -Math.sin(turn)];
        const [hw, hh] = [p.size[0] / 2, p.size[1] / 2];
        const base = position.length / 3;
        for (const [sx, sy, u, v] of [
          [-1, -1, u0, 1 - v1],
          [1, -1, u1, 1 - v1],
          [1, 1, u1, 1 - v0],
          [-1, 1, u0, 1 - v0],
        ]) {
          position.push(p.at[0] + right[0] * hw * sx + out[0] * PAINTING_LIFT, p.at[1] + hh * sy, p.at[2] + right[2] * hw * sx + out[2] * PAINTING_LIFT);
          uv.push(u, v);
          normal.push(...out);
        }
        index.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
      const geometry = owned(new THREE.BufferGeometry());
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
      geometry.setIndex(index);
      layer.group.add(new THREE.Mesh(geometry, sheet));
    }
    scene.add(layer.group);
    return layer;
  };

  const clearBadges = () => {
    badges.children.forEach((s) => (s as THREE.Sprite).material.dispose());
    badges.clear();
  };

  const setPicture = (picture: Picture) => {
    const still = stillNow;
    const built: Scene = describe(picture);
    const next = new Set(built.items.map((i) => i.key));
    // a thing that is not in the new picture goes before the eyes by shrinking, unless there is less motion
    const gone = still ? [] : shown.filter((i) => !next.has(i.key));
    // what the dragon chipped off falls apart; the rest that goes shrinks away
    const crumbling = built.crumbles ? gone.filter((i) => i.kind === "block" && built.crumbles?.has(i.key)) : [];
    const going = crumbling.length > 0 ? gone.filter((i) => !crumbling.includes(i)) : gone;
    if (still) {
      fading.forEach(letGo);
      fading = [];
    }
    if (current) letGo(current);
    current = null;
    rewards = [];
    clearBadges();
    clearGlows();
    // some picture words send things away in two goes: the marked ones first, the others after a pause
    const waves = leaveWaves(going, built.leaveFirst);
    if (waves.first.length > 0 && waves.later.length > 0) {
      fading.push(fill(waves.first, true));
      fading.push(fill(waves.later, true, LEAVE_PAUSE));
    } else if (going.length > 0) fading.push(fill(going, true));
    if (crumbling.length > 0) fading.push(crumble(crumbling));
    current = fill(built.items, false);
    lampAt = doorLampAt(built.items, LAMP_AT);
    lamp.position.set(...lampAt);
    plots = picture.filter((w): w is PlotWord => w.word === "plot");
    shown = built.items;
    pictureBare = bareOf(built.items, plots);
    grassStale = true;
    occupied = new Set(built.items.filter((i) => i.kind !== "kerb" && i.kind !== "turf").map((i) => `${Math.round(i.at[0])},${Math.round(i.at[2])}`));
    // everything the picture names, with a margin, is yard: animals keep out of it, the wild flowers are not in it, and the camera is set by it
    yard = yardOf(picture, YARD_MARGIN);
    yards = yardsOf(picture, YARD_MARGIN);
    animals = animals.map((a) => evict(a, walls));
    placeAnimals();
    // the plans of the animals are made again only when the ground they keep off is another (a chip of the dragon, a block that grows on a block, leave it as it was): they are the same
    // for the same ground, and cost a long frame (60 to 120 ms with the processor slowed 4 times, measured 25.12.2026). a cell inside a yard is no other ground (the animals keep off the
    // yard anyway, wander.ts `cellsOutside`), so a part of a house that grows inside its yard leaves the plans as they were: they would come out the same (26.12.2026, work A, run 5, Ф3)
    const groundKey = cellsOutside(occupied, yards).sort().join(";") + JSON.stringify(yards);
    if (groundKey !== plannedFor) {
      plannedFor = groundKey;
      makePlans();
    }
    placeWild(yard);
    // the trees and bushes that would stand in the ground the picture names are not drawn
    const yardKey = JSON.stringify(yard) + guestsKey;
    if (yardKey !== dressedFor) {
      dressedFor = yardKey;
      dress(yard);
    }
    // the camera holds the whole of what the picture names (the building with the parts still to come, its garden and yard) from the first step: it stands still while the building
    // grows. it held only what stands and is going up, and moved out with every part that grew, far out at the garden and the yard (seen on 21.12.2026)
    pictureNamed = extentOf(picture, "named");
    holdNamed(!still);
    nightFromPicture = built.night;
    showBadges(built.items);
    known = new Set(built.items.map((i) => i.key));
    refreshGoal();
    updateGlows();
    updateBadges();
    dirty = true;
  };

  /** the layers of what is going shrink, and are let go of when nothing of them is left */
  const stepFading = () => {
    fading = fading.filter((layer) => {
      const s = Math.min(1, 1 - (clockTime - layer.since) / (layer.bits.length > 0 ? CRUMBLE_LASTS : GROW));
      if (s <= 0) {
        letGo(layer);
        return false;
      }
      if (layer.bits.length > 0) {
        moveBits(layer);
        return true;
      }
      layer.batches.forEach(writeBatch);
      layer.solids.forEach((m) => m.scale.setScalar((m.userData.whole as number) * s));
      return true;
    });
  };

  const refreshGoal = () => {
    nightGoal = (nightOverride ?? nightFromPicture) ? 1 : 0;
    if (stillNow) night = nightGoal;
  };

  /* ---------- camera ---------- */
  /** the box of what the picture names, which the home camera holds wholly in the picture */
  let named: ReturnType<typeof extentOf> = null;
  /** the parts of what is held, when the guests give them (guest.ts, `holdParts`) */
  let namedParts: NonNullable<ReturnType<typeof extentOf>>[] | null = null;
  let namedSent = "null";
  /** what the picture names, apart from the boxes the guests ask to be held (guest.ts, `holds`); the camera holds both, and goes to its home when they change */
  let pictureNamed: ReturnType<typeof extentOf> = null;
  const holdNamed = (ease: boolean) => {
    named = unionBoxes([pictureNamed, ...guestList.map((g) => g.holds)]);
    // the parts are held only when every box held is given by its parts (the example of the sandbox); a picture that names a building holds its box
    const given = guestList.filter((g) => g.holds);
    namedParts = !pictureNamed && given.length > 0 && given.every((g) => g.holdParts?.length) ? given.flatMap((g) => g.holdParts ?? []) : null;
    const namedKey = JSON.stringify([named, namedParts]);
    if (namedKey === namedSent) return;
    namedSent = namedKey;
    // a camera the player turned stays where they put it, unless what is now to be held no longer is all in its picture: then it goes home (the owner, 24.12.2026)
    if (home || !allInView()) goHome(ease);
  };
  /**
   * a guest that is held (the example of the sandbox) has ended a move, a step of its showing: a camera the player turned stays, unless something of what is held has left its
   * picture; then it goes home (24.12.2026: the camera has to follow the columns as they grow). the held box of a showing is the same at every step,
   * so holdNamed is not called again within it
   */
  let heldMoved = false;
  const heldSettled = () => {
    if (home || gesture || easing || driver !== null || allInView()) return;
    goHome(!stillNow);
  };
  const corner = new THREE.Vector3();
  /** every corner of what is to be held (its parts, or its box) lies in the picture of the camera as it stands */
  const allInView = (): boolean => {
    const boxes = namedParts ?? (named ? [named] : []);
    camera.updateMatrixWorld();
    for (const b of boxes)
      for (const x of b.x)
        for (const y of b.y)
          for (const z of b.z) {
            corner.set(x, y, z).project(camera);
            if (corner.z > 1 || Math.abs(corner.x) > 1 || Math.abs(corner.y) > 1) return false;
          }
    return true;
  };
  let name: CameraName = "lesson";
  let home = true;
  /** what the page was last told: the player has moved the camera (`onMoved`) */
  let movedSaid = false;
  const sizeNow = () => ({ w: canvas.clientWidth || 1, h: canvas.clientHeight || 1 });
  /** where the camera is going when it moves to its home by easing: its place and what it looks at */
  let goal: { position: THREE.Vector3; target: THREE.Vector3 } | null = null;
  /** the camera is flying in (flyIn): until it arrives, a new home (the size of the window, the dialogue beside the picture) is flown to as well, not jumped to */
  let flying = false;
  /** the side the player turned the camera to: a new step of building is looked at from it, and not from the preset's side; the button that sets the camera as at the start forgets it */
  let side: Side | null = null;
  /** the part of the canvas a dialogue covers, at the right and at the foot (followFree reads it from the page) */
  let freeRight = 0;
  let freeBottom = 0;
  /** the bands of the picture the page lays its own things over (followFree reads them from the page) */
  let bands: Bands = NO_BANDS;
  const goHome = (ease = false) => {
    // the camera frames for the part of the canvas a dialogue leaves free (applyLens draws the picture through that part), not for the whole canvas: on a tall phone with the dialogue at
    // the foot the whole canvas is twice as narrow as the part that is seen, and the camera stood twice as far as it should
    const { w: cw, h: ch } = sizeNow();
    const w = Math.max(1, cw - freeRight);
    const h = Math.max(1, ch - freeBottom);
    // the lesson and the house keep what is done clear of the panel of tools, which lies along the bottom of a wide page and down the right edge of a narrow one
    const narrow = typeof window.matchMedia === "function" && window.matchMedia(`(max-width: ${NARROW_PAGE}px)`).matches;
    const pose = cameraFor(name, w / h, named, withBands(toolsReserve(name, w, h, narrow), bands, w, h), side, namedParts);
    controls.minDistance = pose.minDistance;
    controls.maxDistance = pose.maxDistance;
    home = true;
    dirty = true;
    // a driver (the walk) has the camera: the home is neither gone to nor kept as a goal for later. a goal kept here was taken the moment the world stood still (any menu over the walk)
    // and threw the camera far above the village; the home is gone to when the driver gives the camera back (setDriver)
    if (driver !== null) {
      goal = null;
      return;
    }
    if (ease || flying) {
      goal = { position: new THREE.Vector3(...pose.position), target: new THREE.Vector3(...pose.target) };
      return;
    }
    goal = null;
    camera.position.set(...pose.position);
    controls.target.set(...pose.target);
    easing = true;
    controls.update();
    easing = false;
  };
  /** one step of the camera toward its home: it covers a share of what is left, and arrives when little is left */
  const easeCamera = (dt: number) => {
    if (!goal) return;
    const share = 1 - Math.exp(-CAMERA_EASE * dt);
    camera.position.lerp(goal.position, share);
    controls.target.lerp(goal.target, share);
    if (camera.position.distanceTo(goal.position) + controls.target.distanceTo(goal.target) < CAMERA_ARRIVED) {
      camera.position.copy(goal.position);
      controls.target.copy(goal.target);
      goal = null;
      flying = false;
    }
    easing = true;
    controls.update();
    easing = false;
    dirty = true;
  };
  /**
   * the player has the camera only when a press of theirs moves it. the controls say "start" on every press of the canvas, a tap too: a tap that went on to the next step of an
   * example took the camera from its home, and from then on it no longer followed what the picture holds (a new example, a way, columns grown), and a tap while it glided stopped
   * it half way (24.12.2026: the camera has to follow the columns as they grow). so a press only marks a gesture, and the first change of the camera
   * within it, not made by the easing to the home, gives the camera to the player
   */
  let gesture = false;
  let easing = false;
  controls.addEventListener("start", () => {
    gesture = true;
  });
  controls.addEventListener("end", () => {
    gesture = false;
  });
  controls.addEventListener("change", () => {
    if (!gesture || easing || !home) return;
    home = false;
    goal = null;
    flying = false;
  });
  goHome();
  /* development only: the camera of this canvas as it is now, for the scripts that measure it (scripts/browser/build-camera.mjs); a built page has no such hook */
  if (import.meta.env.DEV) {
    // what the renderer holds now (geometries, textures, programs) and what the last drawing asked: the scripts that measure the cost of a scene read it (scripts/browser/outside-probe.mjs)
    (canvas as HTMLCanvasElement & { __info?: unknown }).__info = () => ({ ...renderer.info.memory, programs: renderer.info.programs?.length ?? 0, shaders: () => renderer.info.programs?.map((p) => ({ id: p.id, name: p.name, key: p.cacheKey })) ?? [], warm: warmed.size, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, grass: grass.stats(), shade: shadeDraws, hidden: hiddenNow });
    (canvas as HTMLCanvasElement & { __scene?: unknown }).__scene = () => stage?.scene ?? scene;
    // the passage of cubes: its phase, its blocks and the time of its readings (scripts/browser/travel-look.mjs)
    (canvas as HTMLCanvasElement & { __travel?: unknown }).__travel = () => travel?.stats() ?? null;
    // the passage without its petals and motes, so the joint of two frames is measured alone
    (canvas as HTMLCanvasElement & { __travelCalm?: unknown }).__travelCalm = (on: boolean) => {
      travelCalm = on;
    };
    (canvas as HTMLCanvasElement & { __camera?: unknown }).__camera = () => ({ position: vec3(camera.position), target: vec3(controls.target), named, home, flying, goal: goal ? { position: vec3(goal.position), target: vec3(goal.target) } : null, aspect: camera.aspect, fov: camera.fov, view: camera.view ? [camera.view.fullWidth, camera.view.fullHeight, camera.view.width, camera.view.height] : null, free: [freeRight, freeBottom], size: [sizeW, sizeH], ratio: renderer.getPixelRatio() });
  }

  /* ---------- anchors: where points of the scene lie on the screen ---------- */
  const poseNow = (): CameraPose => ({ position: vec3(camera.position), target: vec3(controls.target), fov: FOV, distance: camera.position.distanceTo(controls.target), minDistance: 0, maxDistance: 0 });
  const poseOf = (): Pose => ({ position: vec3(camera.position), target: vec3(controls.target) });
  /** puts the camera at a pose, and the picture is drawn again by the loop */
  const setPose = (pose: Pose) => {
    camera.position.set(...pose.position);
    controls.target.set(...pose.target);
    controls.update();
    dirty = true;
  };
  const sendAnchors = () => {
    if (!handlers.onAnchors || anchorList.length === 0) return;
    const { w, h } = sizeNow();
    const spots = anchorSpots(poseNow(), w, h, anchorList);
    const key = JSON.stringify(spots.map((s) => [s.id, Math.round(s.x), Math.round(s.y), s.visible]));
    if (key === anchorsSent) return;
    anchorsSent = key;
    handlers.onAnchors(spots);
  };

  const hidden = new Hidden();
  let hiddenNow = 0;
  /** the one drawing of a frame; what changed it has been seen to by now, so the picture is clean again after it */
  const draw = () => {
    // the one drawing: the world's own scene, or the scene of the stage a guest gave, with its own camera
    const shown = stage ?? { scene, camera };
    // a passage of cubes going on: the world is drawn under it or not, and the scene shown is drawn to the screen to be made into blocks (then covered, when the world is not to be seen)
    const passage = travel !== null && travel.active() ? travel : null;
    const capture = passage?.wantsCapture() ?? false;
    const world = passage ? passage.wantsWorld() : true;
    if (world || capture) {
      // whatever the driver lays on the screen first is covered by the drawing that follows: it is never seen
      if (stage) stage.beforeDraw?.(renderer);
      else driver?.beforeDraw?.(renderer);
      // the grass and the bushes lean in the wind of the world's own clock; the tiles of grass are chosen for the camera of this drawing (after the driver's map, which shows no grass)
      WIND_TIME.value = clockTime;
      if (stage === null) {
        followGrass();
        grass.update(camera, quality?.blades ?? 1);
      }
      // the new look out of doors: the shadow of the sun about the hero, and the frame through the neutral curve. a room and the burrow (a stage) have neither: their light is their own
      if (NEW_LOOK) {
        if (stage === null) followSun();
        else freeSpots();
        renderer.toneMapping = stage === null ? THREE.NeutralToneMapping : THREE.NoToneMapping;
      }
      // through a lens (lens.ts) the world's own scene is drawn to the pass, which lays it on the screen; a stage, a low quality and a page that asked for no lens draw straight to the screen
      const through = stage === null && lens !== null && lensAllowed(quality) ? (lensPass ??= createLensPass(renderer)) : null;
      const lensed = through !== null && through.begin();
      // in a passage the fog closes in to the haze its blocks stand in (the far land goes into it whole), and opens again after
      const unveil = passage?.veil(shown.scene) ?? null;
      // (what is behind the great walls of a guest is left out of this one drawing, but not near the hero, where the shadow of the sun is drawn)
      if (stage === null && NEW_LOOK) hidden.hide(scene, camera.position, guestList.flatMap((g) => g.walls?.() ?? []), shadeAt, SUN_SHADOW.reach * Math.SQRT2 + SHADOW_MARGIN);
      renderer.render(shown.scene, shown.camera);
      hiddenNow = hidden.show();
      unveil?.();
      meter.drawn(renderer.info.render.calls, renderer.info.render.triangles);
      if (lensed && through !== null && lens !== null) through.end(camera, lens);
    }
    // the blades of grass have no place of their own to be read by: the ground under them is read
    const flat = stage === null ? [grass.object] : [];
    if (passage) {
      // nothing of the world was drawn in this frame: the screen is cleared, so no frame before shows through the whirl
      if (!world && !capture) renderer.clear();
      // a world with no walk (the view from above, looked at from afar; the page of a house) reads its blocks further than the walk's own reach
      if (capture) passage.capture(shown.scene, shown.camera, flat, travelLink !== null ? 0 : Math.min(shown.camera.far, READ_FAR));
      passage.calm(travelCalm);
      passage.draw(world, night, shown.scene);
    } else if (travel !== null && !travelWarm && compiling.size === 0) {
      travelWarm = true;
      travel.warm(shown.scene, shown.camera, flat);
    }
    if (stage === null) sendAnchors();
    warmNext();
    // frames drawn since the shaders were made, whether the world was seen in them or the passage covered it
    if (compiling.size === 0) drawnFrames++;
    // (a thing that chose another form while it was drawn is seen in it only in the next frame)
    dirty = takeAgain();
  };

  /**
   * a shader that is made is still finished only when it is first asked for its uniforms (three.js, `onFirstUse`), and that halted the picture for a tenth of a second in the middle of the
   * play: at the first heart over a stroked cat. those that are made and not yet used are asked here, a few after a drawing, while the world has only just come
   */
  const warmed = new Set<number>();
  const warmNext = () => {
    const programs = renderer.info.programs;
    if (!programs || compiling.size > 0) return;
    // the screen answers in turn: while any shader is still being made (the rooms of the castle are made ahead by its door), a question about one that is ready waits for that one too, and
    // held frames for up to 190 ms. so nothing is asked till all of them are ready
    const cold = programs.filter((p) => !warmed.has(p.id));
    if (cold.length === 0) return;
    // (a shader that says it is ready is still finished by the screen for a while after: the newest are left to rest)
    if (cold.length !== coldCount || cold.some((p) => !(p as unknown as { isReady(): boolean }).isReady())) {
      coldCount = cold.length;
      coldSince = workNow();
      return;
    }
    if (drawnFrames > ARRIVE_AFTER && workNow() - coldSince < WARM_REST) return;
    let left = WARM_EACH;
    for (const p of cold) {
      p.getUniforms();
      p.getAttributes();
      warmed.add(p.id);
      if (--left === 0) break;
    }
    coldCount = programs.reduce((n, p) => n + (warmed.has(p.id) ? 0 : 1), 0);
  };
  /** how many shaders were not asked yet at the last look, and since when that number stands with all of them ready; how long they rest before they are asked, ms */
  let coldCount = 0;
  let coldSince = 0;
  const WARM_REST = 400;
  /** how many are asked after one drawing */
  const WARM_EACH = 4;
  /** the passage alone over the whole canvas, while the world's own shaders are still made (a world that has just come, in a passage handed over to it) */
  const drawPassageAlone = () => {
    if (travel === null || !travel.active() || travel.wantsCapture()) return;
    // nothing of the world is drawn under it: the screen and its depths are cleared first
    renderer.clear();
    travel.draw(false, night, stage?.scene ?? scene);
  };

  /**
   * a passage of cubes between two worlds (travel/handoff.ts): the world shown takes a page's asking to read its place (the page goes on when the place is in blocks); the world that comes
   * takes the blocks and plays the passage. the walk (a world with a link) takes what is handed to the walk, another world what was handed over before it was made
   */
  const followHandoff = () => {
    if (!handPending()) return;
    const visible = canvas.isConnected && canvas.clientWidth > 0 && canvas.clientHeight > 0;
    if (!visible) return;
    const busy = travel !== null && travel.busy();
    const baton = busy ? null : takeBaton(travelLink !== null, born, travel?.token ?? NOBODY);
    if (baton) {
      travel ??= createTravelEngine(renderer);
      travel.receive(baton, stage ? stage.camera : camera);
      dirty = true;
      return;
    }
    if (busy || compiling.size > 0 || drawnFrames === 0) return;
    const asked = takeAsked(travelLink !== null);
    if (!asked) return;
    travel ??= createTravelEngine(renderer);
    const went = travel.depart({ pace: asked.pace, still: asked.still, tint: asked.tint, seed: asked.seed, hero: () => null, captured: asked.then, done: () => asked.done?.(), event: asked.event, handOff: asked.to });
    if (!went) asked.then();
    dirty = true;
  };

  /** a passage handed over reads this world's place when it is ready: the walk says so through its link; another world once its shaders are made and it has drawn its place twice */
  const followArrival = () => {
    markPassage(self, travel !== null && travel.busy());
    // a mesh bent by joints is counted point by point the first time it is drawn (some 15 to 20 ms for the dragon at once): while a passage goes, one of them a frame, before it is drawn
    if (travel !== null && travel.busy() && boundOneBent(stage?.scene ?? scene)) return;
    if (travel === null || !travel.awaiting()) {
      settle.frames = 0;
      settle.made = false;
      return;
    }
    // development only: a check of the passage holds the arrival (a slow loading made by hand), and the whirl is to wait
    if (typeof document !== "undefined" && document.documentElement.hasAttribute("data-travel-hold")) return;
    const ready = travelLink !== null ? travelLink.isReady() : sceneSettled();
    if (ready) travel.arrive();
  };
  const boundOneBent = (root: THREE.Object3D): boolean => {
    let unbound: THREE.SkinnedMesh | null = null;
    root.traverse((o) => {
      // (a skin that finds its bounds from its joints does it in no time, every frame anew: castle/dragon/skin.ts)
      if (unbound === null && (o as THREE.SkinnedMesh).isSkinnedMesh && !("quickBounds" in o) &&(o as THREE.SkinnedMesh).boundingSphere === null) unbound = o as THREE.SkinnedMesh;
    });
    const bent = unbound as THREE.SkinnedMesh | null;
    if (bent === null) return false;
    bent.updateWorldMatrix(true, false);
    bent.skeleton.update();
    bent.computeBoundingSphere();
    return true;
  };

  /**
   * a world with no walk is whole when what it holds stands still: the same number of things in its scene for some frames running, its shaders made (the things that came late are made
   * too: their shaders are asked for once the count stands, and waited for), and it has drawn at least twice
   */
  const settle = { count: -1, frames: 0, made: false };
  const sceneSettled = (): boolean => {
    const shownScene = stage?.scene ?? scene;
    let count = 0;
    shownScene.traverse(() => {
      count++;
    });
    if (count !== settle.count) {
      settle.count = count;
      settle.frames = 0;
      settle.made = false;
      return false;
    }
    settle.frames++;
    if (settle.frames < SETTLE_FRAMES || compiling.size > 0 || drawnFrames < ARRIVE_AFTER) return false;
    if (!settle.made) {
      settle.made = true;
      if (renderer.extensions.has("KHR_parallel_shader_compile")) renderer.compile(shownScene, stage?.camera ?? camera).forEach((m) => compiling.add(m));
      settle.frames = 0;
      return false;
    }
    return true;
  };
  // the controls tell, when the camera moves, that the picture is to be drawn: the frame loop draws it, once, and not on every change
  controls.addEventListener("change", () => {
    dirty = true;
  });

  /* ---------- taps: what is under a short touch ---------- */
  // the canvas does not scroll the page when it is touched: the orbit controls set touch-action to none on it
  const raycaster = new THREE.Raycaster();
  const aim = new THREE.Vector2();
  const plotAt = (x: number, z: number): string | null => {
    const inside = plots.find((p) => Math.abs(x - p.at[0]) <= p.size[0] / 2 && Math.abs(z - p.at[1]) <= p.size[1] / 2);
    return inside ? inside.id : null;
  };
  const tapOf = (clientX: number, clientY: number): Tap | null => {
    const box = canvas.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) return null;
    aim.set(((clientX - box.left) / box.width) * 2 - 1, -((clientY - box.top) / box.height) * 2 + 1);
    raycaster.setFromCamera(aim, camera);
    const targets: THREE.Object3D[] = current ? [current.group, ground] : [ground];
    const hit = raycaster.intersectObjects(targets, true)[0];
    if (!hit) return null;
    if (hit.object === ground) return plotAt(hit.point.x, hit.point.z) ? { kind: "plot", id: plotAt(hit.point.x, hit.point.z) as string } : { kind: "ground", cell: cellOf(hit.point.x, hit.point.z) };
    // a thing of a batch is found by its instance, a thing laid into a shape by the triangle that was hit (layStanding), a single solid by itself
    const laid = hit.object.userData as { owners?: Uint32Array; items?: readonly Item[]; item?: Item };
    const item: Item | undefined =
      hit.instanceId !== undefined
        ? current?.batches.find((b) => b.mesh === hit.object)?.entries[hit.instanceId]?.item
        : laid.owners && laid.items && hit.faceIndex !== undefined && hit.faceIndex !== null
          ? laid.items[laid.owners[hit.faceIndex]]
          : laid.item;
    if (!item) return { kind: "ground", cell: cellOf(hit.point.x, hit.point.z) };
    if ("plot" in item && item.plot !== undefined) return { kind: "plot", id: item.plot };
    const n = hit.face?.normal;
    const normal: Vec3 = n ? [Math.round(n.x), Math.round(n.y), Math.round(n.z)] : [0, 1, 0];
    return { kind: "item", key: item.key, cell: cellOf(item.at[0], item.at[2]), normal };
  };
  /** the pointers that are down, and where the first of them went down; a second finger, or a move of more than a few pixels, makes it no tap */
  const pointers = new Map<number, { x: number; y: number }>();
  let tapStart: { id: number; x: number; y: number } | null = null;
  /** the gesture that moves the world (the right button of the mouse, or two fingers) that is going on: the point of the ground it took, and where the pointer (or the middle of the two fingers) is now, till the loop has moved the world to it */
  let panning: { gesture: Gesture; at: Point | null } | null = null;
  const boxSize = () => {
    const box = canvas.getBoundingClientRect();
    return { w: box.width, h: box.height };
  };
  /** the middle of the pointers that are down, in pixels of the picture */
  const middle = (): Point => {
    const box = canvas.getBoundingClientRect();
    let x = 0;
    let y = 0;
    pointers.forEach((p) => {
      x += p.x;
      y += p.y;
    });
    return { x: x / pointers.size - box.left, y: y / pointers.size - box.top };
  };
  const startPan = () => {
    const size = boxSize();
    if (size.w <= 0 || size.h <= 0) {
      panning = null;
      return;
    }
    const start = middle();
    panning = { gesture: { start, grab: groundAt(poseOf(), size, start), active: false }, at: null };
  };
  /** a stage or a driver has the camera: the world's own taps, hovers and gestures stand */
  const led = (): boolean => stage !== null || driver !== null;
  const onDown = (e: PointerEvent) => {
    if (led()) return;
    // the turning (left button, one finger) and the zoom are the controls' own; the moving of the world (right button, two fingers) is done here
    if (e.pointerType === "mouse" && actionOf("mouse", e.button, 1) === null) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const action = actionOf(e.pointerType, e.button, pointers.size);
    tapStart = action === "turn" ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
    if (action === "move") startPan();
    else panning = null;
  };
  /** no menu of the right button over the picture: the button moves the world */
  const onMenu = (e: Event) => e.preventDefault();
  /** where the mouse is over the picture, till the loop has looked at what is under it; a finger is no hover */
  let hoverPoint: { x: number; y: number } | null = null;
  const sayHover = (tap: Tap | null) => {
    if (sameTap(hovered, tap)) return;
    hovered = tap;
    handlers.onHover?.(tap);
  };
  const onMove = (e: PointerEvent) => {
    if (led()) return;
    if (tapStart && tapStart.id === e.pointerId && Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) >= TAP_PIXELS) tapStart = null;
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (panning) panning.at = middle();
    if (e.pointerType !== "mouse") return;
    // while a button is down the mouse turns the camera: nothing is pointed at
    if (e.buttons !== 0) {
      hoverPoint = null;
      sayHover(null);
      return;
    }
    hoverPoint = { x: e.clientX, y: e.clientY };
  };
  const onLeave = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    hoverPoint = null;
    sayHover(null);
  };
  /** at most once a frame: the cell under the mouse, said when it is another than the one said last */
  const lookUnderMouse = () => {
    if (!hoverPoint) return;
    const at = hoverPoint;
    hoverPoint = null;
    sayHover(tapOf(at.x, at.y));
  };
  const onUp = (e: PointerEvent) => {
    const start = tapStart;
    pointers.delete(e.pointerId);
    panning = null;
    if (!start || start.id !== e.pointerId) return;
    tapStart = null;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) >= TAP_PIXELS) return;
    const tap = tapOf(e.clientX, e.clientY);
    if (tap) handlers.onTap?.(tap);
  };
  const onCancel = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    tapStart = null;
    panning = null;
  };
  /** the world moves under the finger once a frame: the point of the ground that was taken is put back under it */
  const applyPan = () => {
    if (!panning || !panning.at) return;
    const at = panning.at;
    panning.at = null;
    const result = gestureAt(panning.gesture, poseOf(), boxSize(), at);
    panning.gesture = { ...panning.gesture, active: result.active };
    if (result.tap) return;
    home = false;
    goal = null;
    setPose(result.pose);
  };
  /** a key of the camera, when the focus is on the world or on its panel of tools; the field of an answer keeps its own keys */
  const onKey = (e: KeyboardEvent) => {
    if (led() || !keysReach(e.target, canvas)) return;
    const command = commandOf(e);
    if (!command) return;
    e.preventDefault();
    home = false;
    goal = null;
    setPose(applyCommand(poseOf(), command, controls.minDistance, controls.maxDistance));
  };
  // the keys are heard where the world and its panel of tools stand together: the place of the world
  const keyTarget: EventTarget = canvas.parentElement ?? canvas;
  keyTarget.addEventListener("keydown", onKey as EventListener);
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onCancel);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("contextmenu", onMenu);

  /* ---------- the frame loop: one loop, one drawing to a frame of the screen ---------- */
  /** the sizes the canvas was last made, in whole pixels */
  let sizeW = 0;
  let sizeH = 0;

  const setFrame = () => {
    const h = highlighted;
    frameBars.forEach((bar) => (bar.visible = h !== null));
    if (!h) return;
    frameMaterial.color.set(frameTones[h.tone]);
    highlightBoxes(h).forEach((solid, i) => {
      const { at, size } = middleOf(solid);
      frameBars[i].position.set(...at);
      frameBars[i].scale.set(...size);
    });
  };

  /** what moves with time: the day and the night, the clouds, the rabbits and the cats, the blocks that grow and shrink, the badges and the glows */
  const advance = (dt: number) => {
    const still = stillNow;
    if (!still) clockTime += dt;
    // a game that has a time of day of its own gives the night as it is to be shown; else the picture's own goal is come to
    const given = nightGiven();
    night = given ?? moveNight(night, nightGoal, dt, still);
    const key = night.toFixed(3);
    // the light and the haze change the materials, so they are touched when the night has moved and not on the frames when it has not
    if (key !== lightKey) {
      lightKey = key;
      applyLight(night);
    }
    // the guests and the stage are told the frame; while a stage is shown the world's own scene stands
    const growing = fading.length > 0 || (current?.batches.some((b) => b.entries.some((e) => !e.done)) ?? false);
    const tick: Tick = { time: clockTime, dt, still, night, growing };
    if (stage !== null) {
      // a room is shown: the world outside is not drawn, so its guests (the castle from outside, the wood, the dragon of the world) are not moved either; they are told the frame again when the world comes back
      guestsMoving = false;
      stageMoving = stage.advance(tick);
      return;
    }
    let heldMoves = false;
    guestsMoving = guestList.reduce((moving, g) => {
      const moves = g.advance(tick);
      if (moves && g.holds !== undefined) heldMoves = true;
      return moves || moving;
    }, false);
    if (heldMoved && !heldMoves) heldSettled();
    heldMoved = heldMoves;
    stageMoving = false;
    // the blocks of water of the picture (the fountain of the square) shimmer with the river: the same pictures at the same time
    kit.showWater(waterFrameAt(clockTime, still));
    kit.flowWater(still ? 0 : clockTime, night);
    // (the serpent of the sea turns its head to the one who looks: on the walk the camera stands at the hero's shoulder, so its place on the ground is the hero's)
    far.watch([camera.position.x, camera.position.z]);
    far.update(clockTime, still, night);
    if (!still) {
      placeClouds(clockTime);
      if (driver === null) easeCamera(dt);
    }
    planNow();
    if (animalMode === "walk") placeAnimals(clockTime);
    placeCats(clockTime, still);
    rewards.forEach((r) => {
      creatures.moveReward(r.rig, clockTime, still);
      if (still) {
        r.born = null;
        r.mesh.visible = true;
      } else if (r.born !== null) {
        const a = (clockTime - r.born) / (GROW * 2);
        r.mesh.visible = a > 0;
        r.mesh.scale.setScalar(REWARD_SCALE * Math.min(1, Math.max(a, 0.0001)));
      }
    });
    if (still) {
      // with less motion the world is never left half grown: whatever was growing is whole now, and what was going is gone
      fading.forEach(letGo);
      fading = [];
      current?.batches.forEach((b) => b.entries.forEach((e) => (e.born = null)));
      // only the world's own camera goes to its goal: while a driver (the walk) has the camera, a goal left over is not the camera's, and taking it would throw the view far away
      if (goal && driver === null) {
        camera.position.copy(goal.position);
        controls.target.copy(goal.target);
        goal = null;
        controls.update();
      }
    } else stepFading();
    current?.batches.forEach((b) => {
      if (b.entries.some((e) => !e.done)) writeBatch(b);
    });
    moveTouch();
    cue.advance(dt, still);
    // (a camera led by a driver is the driver's to tell of)
    if (driver === null && home === movedSaid) {
      movedSaid = !home;
      handlers.onMoved?.(movedSaid);
    }
    updateGlows();
    updateBadges();
  };

  /** the frame as the loop itself has it: counted first, so a frame that draws nothing is counted too */
  const frame = (now: number) => {
    const began = workNow();
    const since = lastNow === null ? 0 : now - lastNow;
    turn(now);
    meter.add(since, workNow() - began);
  };

  const loop = (now: number) => {
    if (disposed) return;
    frameId = requestAnimationFrame(loop);
    frame(now);
  };

  /** the mark of what the example of the sandbox showed when it was last drawn with less motion (`turn`) */
  let stillMark = -1;
  /** the picture was held by a page over the whole window on the last frame (`turn`) */
  let wasHeld = false;
  const turn = (now: number) => {
    const dt = lastNow === null ? 0 : Math.min(FRAME_CAP, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;
    // a page over the whole window hides the picture (the atlas lies on its desk, ui-kit castle-atlas.tsx): nothing is moved or drawn till it goes, and the frame after it is drawn
    // anew, so the picture is there before the page has gone
    if (heldByPage()) {
      wasHeld = true;
      return;
    }
    if (wasHeld) {
      wasHeld = false;
      dirty = true;
    }
    // while the shaders are made ahead nothing moves and nothing is drawn: a drawing would make the rest of them at once. each frame asks which are made (a material let go of meanwhile
    // has none and is no longer waited for)
    followHandoff();
    if (compiling.size > 0 || awaiting) {
      compiling.forEach((m) => {
        const program = (renderer.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram;
        if (!program || program.isReady()) compiling.delete(m);
      });
      if (compiling.size > 0 || awaiting) {
        // a passage handed over turns on meanwhile, alone: the world is not drawn till its shaders are made
        if (travel !== null && travel.active()) {
          travel.advance(dt);
          drawPassageAlone();
        }
        return;
      }
      dirty = true;
    }
    followArrival();
    followQuality();
    followFree();
    lookUnderMouse();
    applyPan();
    followDriver(dt);
    // the night that is given from outside has moved (the time of day was changed under a pause): the picture that stands is drawn again with the new light
    const given = nightGiven();
    if (given !== null && given.toFixed(3) !== lightKey) dirty = true;
    // with less motion the example of the sandbox (the guest that holds its things in the picture) changes its step while nothing else moves and nothing asks for a drawing: it is
    // told the frame, and the picture is drawn once when what it shows changed (72 : 3 stood on its first step to the end, 23.12.2026): its clock stands, so it says it moves on every
    // frame, and the mark of its parts (their ids, how many, their places) says when to draw. the other guests stand as before
    if (stillNow && !dirty && stage === null) {
      const tick: Tick = { time: clockTime, dt, still: true, night, growing: false };
      let mark = 0;
      for (const g of guestList) {
        if (g.holds === undefined) continue;
        g.advance(tick);
        g.object.traverse((o) => {
          mark += o.id + o.children.length + (o.visible ? 1 : 0) + o.position.x * 1.1 + o.position.z * 1.9;
          // the places and sizes of its instances, not the version of their list: the list is written again on every frame while the clock stands
          if (o instanceof THREE.InstancedMesh) {
            const a = o.instanceMatrix.array;
            mark += o.count;
            for (let i = 0; i < o.count * 16; i += 16) mark += a[i] * 0.7 + a[i + 5] * 0.9 + a[i + 12] * 1.3 + a[i + 13] * 1.7 + a[i + 14] * 2.1;
          }
        });
      }
      if (mark !== stillMark) {
        stillMark = mark;
        dirty = true;
        heldSettled();
      }
    }
    // a passage of cubes moves by its own clock and is drawn every frame, under a pause too (it is not left half way)
    if (travel !== null && travel.active()) {
      travel.advance(dt);
      dirty = true;
    }
    // a picture that stands and has not changed is not drawn again. a stage is told every frame all the same: the walk in a room is led from it (the child's keys, a door gone into), and
    // with less motion nothing else would ask for its frame, so the hero stood frozen in every room (24.12.2026); a frame of it in which nothing moved is not drawn (below)
    if (stillNow && !dirty && stage === null) return;
    controls.enableDamping = !stillNow;
    if (!stillNow && driver === null) controls.update();
    const boost = thinBoost(pixelsPerBlock(camera.position.distanceTo(controls.target), sizeH || 1));
    if (boost !== thinNow) {
      thinNow = boost;
      current?.batches.forEach((b) => {
        if (b.entries.some((e) => e.item.kind === "flower" || e.item.kind === "rail")) writeBatch(b);
      });
      placeWild(yard);
    }
    advance(dt);
    // with a stage, a frame in which nothing moved and nothing was asked for is not drawn, though the story is in motion
    if (stage !== null && !dirty && !stageMoving && !guestsMoving && !(travel !== null && travel.active())) return;
    draw();
  };

  /* the part of the canvas a dialogue covers (at the right, or at the foot): the page gives it as the canvas's scroll-margin on that side. the picture is still drawn over the whole
     canvas, with no empty band, but the camera frames for the part left free, and the middle of what it looks at comes to the middle of that part */
  const applyLens = () => {
    const w = sizeW || 1;
    const h = sizeH || 1;
    const fw = Math.max(1, w - freeRight);
    const fh = Math.max(1, h - freeBottom);
    camera.aspect = fw / fh;
    if (freeRight > 0 || freeBottom > 0) camera.setViewOffset(fw, fh, 0, 0, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  };
  const followFree = () => {
    const style = getComputedStyle(canvas);
    const right = Math.round(parseFloat(style.scrollMarginRight) || 0);
    const bottom = Math.round(parseFloat(style.scrollMarginBottom) || 0);
    // the bands the page lays its own things over, which the camera keeps what it holds clear of (cameras.ts, `Bands`): custom properties of the canvas, in pixels
    const band = (side: keyof Bands) => Math.round(parseFloat(style.getPropertyValue(`--world-keep-${side}`)) || 0);
    const next: Bands = { left: band("left"), right: band("right"), top: band("top"), bottom: band("bottom") };
    const bandsMoved = next.left !== bands.left || next.right !== bands.right || next.top !== bands.top || next.bottom !== bands.bottom;
    if (right === freeRight && bottom === freeBottom && !bandsMoved) return;
    bands = next;
    if (right !== freeRight || bottom !== freeBottom) {
      freeRight = right;
      freeBottom = bottom;
      applyLens();
      stage?.resize(sizeW || 1, sizeH || 1, freeRight, freeBottom);
    }
    if (home) goHome();
    dirty = true;
  };

  const resizeTo = (width: number, height: number) => {
    // the observer hands out fractions of a pixel: the canvas is made in whole pixels and only when they change, since making it clears it
    const w = Math.round(width);
    const h = Math.round(height);
    if (w <= 0 || h <= 0 || (w === sizeW && h === sizeH)) return;
    sizeW = w;
    sizeH = h;
    renderer.setSize(w, h, false);
    applyLens();
    stage?.resize(w, h, freeRight, freeBottom);
    if (home) goHome();
    // drawn in the same tick, so the cleared canvas is never seen; while shaders are made ahead it is drawn when they are
    if (compiling.size > 0 || awaiting) dirty = true;
    else draw();
  };

  /** the driver's frame, once a frame whatever the picture does: its camera is put in the camera of the world, and the picture is drawn again when it moved */
  const followDriver = (dt: number) => {
    const f = driver === null ? null : driver.frame({ time: clockTime, dt, still: stillNow, night }, camera.aspect);
    const off = f?.haze ?? 1;
    if (off !== hazeOff) {
      hazeOff = off;
      placeHaze(night);
      dirty = true;
    }
    if (f === null) return;
    const key = `${f.position.join(",")}|${f.target.join(",")}|${f.near}|${f.far}|${f.fov ?? camera.fov}`;
    if (key !== driven) {
      driven = key;
      camera.near = f.near;
      camera.far = f.far;
      camera.fov = f.fov ?? camera.fov;
      camera.position.set(...f.position);
      controls.target.set(...f.target);
      camera.lookAt(...f.target);
      camera.updateProjectionMatrix();
      dirty = true;
    }
    if (f.moving) dirty = true;
  };

  const setStage = (next: Stage | null) => {
    if (next === stage) return;
    stage?.detach();
    stage = next;
    stageMoving = false;
    controls.enabled = stage === null && driver === null;
    // a scene made in the old way of three.js is shown as it was made: its colours are written as they are seen, so they are not converted
    renderer.outputColorSpace = stage?.raw ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace;
    stage?.attach(
      canvas,
      () => {
        dirty = true;
      },
      renderer,
    );
    // the canvas is made again only when the density of its points changes: with one density for the world and the rooms (a quality that is given) a door makes no new canvas
    if (!applyRatio()) stage?.resize(sizeW || canvas.clientWidth || 1, sizeH || canvas.clientHeight || 1, freeRight, freeBottom);
    dirty = true;
  };

  /** how many points of the screen are drawn for one point of the page now: one number for the world and a room when a quality is given, else the world's own most and a stage's own */
  const ratioNow = (): number => {
    const most = quality ? quality.pixelRatio : stage ? Math.min(stage.pixelRatioMax, PIXEL_RATIO_MAX) : PIXEL_RATIO_MAX;
    return Math.min(window.devicePixelRatio || 1, most);
  };
  /** puts the density of points to what it is to be now; true when it changed, and the canvas was made again at the new one */
  const applyRatio = (): boolean => {
    const ratio = ratioNow();
    if (ratio === renderer.getPixelRatio()) return false;
    renderer.setPixelRatio(ratio);
    sizeW = 0;
    sizeH = 0;
    resizeTo(canvas.clientWidth, canvas.clientHeight);
    return true;
  };
  /** the quality that is given (world/quality.ts) is read each frame; when it changed, what it sets in the world's own picture is set */
  const followQuality = () => {
    const given = qualityGiven();
    if (given === quality) return;
    quality = given;
    applyRatio();
    cloudMesh.count = shareOf(cloudCount, quality?.clouds ?? 1);
    placeWild(yard);
    dirty = true;
  };

  const setDriver = (next: Driver | null) => {
    if (next === driver) return;
    driver = next;
    driven = "";
    controls.enabled = stage === null && driver === null;
    // a goal set before the driver came (the picture is given before the driver) is not the driver's camera
    if (driver !== null) goal = null;
    if (driver === null) {
      // the world's own camera comes back with its own planes
      camera.near = NEAR;
      camera.far = FAR;
      camera.fov = FOV;
      camera.updateProjectionMatrix();
      goHome();
    }
    dirty = true;
  };

  const setGuests = (next: readonly Guest[]) => {
    guestGroup.clear();
    guestList = next;
    next.forEach((g) => guestGroup.add(g.object));
    guestRects = next.flatMap((g) => g.footprints);
    guestKeep = next.flatMap((g) => g.keepOut ?? []);
    const key = JSON.stringify(guestRects) + JSON.stringify(guestKeep);
    if (key !== guestsKey) {
      guestsKey = key;
      // what stood on the new ground is put off it: the animals go to free ground, the plants are made again, the clouds and wild flowers leave it
      animals = animals.map((a) => evict(a, walls));
      makePlans();
      placeWild(yard);
      dressedFor = JSON.stringify(yard) + guestsKey;
      dress(yard);
      placeClouds(clockTime);
    }
    holdNamed(!stillNow);
    dirty = true;
  };

  const view: WorldView = {
    setHandlers(next) {
      handlers = next;
    },
    setAnchors(list) {
      anchorList = list;
      anchorsSent = "";
      sendAnchors();
      dirty = true;
    },
    setPicture,
    setCue(picture) {
      // what is new in it and grows before the eyes: the very things that will grow in when it is set
      const fresh = picture ? describe(picture).items.filter((item) => "order" in item && item.order !== undefined && !known.has(item.key)) : [];
      const boxes = fresh.flatMap((item) => boxesOf(item).map(middleOf));
      if (picture) cue.show(boxes);
      else if (stillNow) cue.show([]);
      // and the camera comes nearer to it, from the side it is on; the next step takes it back to the whole (`nextStep`)
      if (boxes.length > 0 && !stillNow && driver === null && !gesture) {
        const place = new THREE.Box3();
        for (const b of boxes) place.expandByPoint(corner.set(b.at[0] - b.size[0] / 2, b.at[1] - b.size[1] / 2, b.at[2] - b.size[2] / 2)).expandByPoint(corner.set(b.at[0] + b.size[0] / 2, b.at[1] + b.size[1] / 2, b.at[2] + b.size[2] / 2));
        const away = camera.position.clone().sub(controls.target);
        const far = away.length();
        const near = Math.min(far, Math.max(far * CUE_NEAR, place.getSize(new THREE.Vector3()).length() * CUE_ROOM, controls.minDistance));
        const target = controls.target.clone().lerp(place.getCenter(new THREE.Vector3()), CUE_TURN);
        goal = { position: target.clone().add(away.setLength(near)), target };
      }
      dirty = true;
    },
    setCamera(next, reset = true) {
      // another camera, or the camera set as at the start: the side the player turned it to is forgotten
      if (reset || next !== name) side = null;
      name = next;
      if (reset || home) goHome();
      dirty = true;
    },
    nextStep() {
      // a new step of building: the camera glides back to what is built, from the side the player turned it to (read now, when the turn has come to rest), as near as what stands lets it
      if (!home) side = sideOf(name, vec3(camera.position), vec3(controls.target));
      goHome(!stillNow);
    },
    flyIn() {
      if (driver !== null) return;
      // the home is stood at first, to know where it is; then the camera is put off and turned round it, and flies there
      flying = false;
      goHome();
      const to = { position: camera.position.clone(), target: controls.target.clone() };
      const from = to.position.clone().sub(to.target).applyAxisAngle(UP, FLY_IN.turn).multiplyScalar(FLY_IN.back).add(to.target);
      camera.position.copy(from);
      controls.update();
      goal = to;
      flying = true;
      dirty = true;
    },
    setNight(goalNight) {
      nightOverride = goalNight;
      refreshGoal();
      dirty = true;
    },
    setAnimals(mode) {
      animalMode = mode;
      if (mode === "lineup") lineUp();
      else animals = spawnAnimals(WORLD_SEED, walls).filter((a) => a.kind === "bunny");
      placeAnimals();
      placeCats(clockTime, stillNow);
      dirty = true;
    },
    setHighlight(next) {
      highlighted = next;
      setFrame();
      dirty = true;
    },
    setStill(still) {
      if (still === stillNow) return;
      stillNow = still;
      refreshGoal();
      dirty = true;
    },
    setGuests,
    setTouch(next) {
      touch = next;
      // a new number of the sway starts one now (the first number told starts none: it is the one there was)
      const sway = next?.sway ?? null;
      if (sway && swayN !== null && sway.n !== swayN) {
        swayAt = clockTime;
        swayStrength = sway.strength;
        swayFrom = sway.from;
      }
      swayN = sway ? sway.n : swayN;
      // the loose block slides from where it is now to where it is asked; a block that is out stays the one that slides back
      const goal: Vec3 = next?.out ?? [0, 0, 0];
      if (goal.some((v, i) => v !== outGoal[i])) {
        outFrom = outAt(outFrom, outGoal, clockTime - outSince, stillNow);
        outGoal = [goal[0], goal[1], goal[2]];
        outSince = clockTime;
        if (next?.out && next.loose) outKey = next.loose;
      }
      // a new number of the snap: the block is where it is asked at once, with no slide
      if (next?.snap !== undefined && next.snap !== snapN) {
        if (snapN !== undefined) {
          outFrom = [outGoal[0], outGoal[1], outGoal[2]];
          outSince = -Infinity;
        }
        snapN = next.snap;
      }
      dirty = true;
    },
    setDriver,
    setStage,
    setLens(next) {
      lens = next;
      if (next === null) {
        lensPass?.dispose();
        lensPass = null;
      }
      dirty = true;
    },
    setTravel(next) {
      if (next === travelLink) return;
      travelLink?.bind(null);
      travelLink = next;
      if (next === null) return;
      travel ??= createTravelEngine(renderer);
      next.bind(travel);
    },
    prepare(waits = false) {
      awaiting = waits;
      if (waits) return;
      // a browser that cannot make shaders beside the page makes them at the first drawing, as before
      if (!renderer.extensions.has("KHR_parallel_shader_compile")) return;
      // the shaders are made for where the drawing goes: through a lens it goes to the lens's picture first, which keeps colours as the scene counts them
      const through = stage === null && lens !== null && lensAllowed(quality) ? (lensPass ??= createLensPass(renderer)) : null;
      const lensed = through !== null && through.begin();
      // the lamps a guest lights now and then (the dragon's fire): the shaders are made with them lit first, then as things are now, so a material keeps both and the one drawn next is
      // the one waited for. a material keeps every shader it was made with (three.js, by the lights it is lit by), so lighting the lamp later makes nothing
      const lamps = stage === null ? guestList.flatMap((g) => g.lamps ?? []).filter((l) => !l.visible) : [];
      // (the new look: the shaders are made as the drawing will ask for them, with the shadow of the sun and the curve)
      if (NEW_LOOK) {
        if (stage === null) followSun();
        renderer.toneMapping = stage === null ? THREE.NeutralToneMapping : THREE.NoToneMapping;
      }
      if (lamps.length > 0) {
        lamps.forEach((l) => (l.visible = true));
        renderer.compile(scene, camera).forEach((m) => compiling.add(m));
        lamps.forEach((l) => (l.visible = false));
      }
      renderer.compile(stage?.scene ?? scene, stage?.camera ?? camera).forEach((m) => compiling.add(m));
      if (lensed) renderer.setRenderTarget(null);
    },
    resize: resizeTo,
    dispose() {
      if (disposed) return;
      disposed = true;
      markPassage(self, false);
      cancelAnimationFrame(frameId);
      if (frameMeter() === meter) setFrameMeter(null);
      stage?.detach();
      stage = null;
      guestGroup.clear();
      keyTarget.removeEventListener("keydown", onKey as EventListener);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onCancel);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("contextmenu", onMenu);
      fading.forEach(letGo);
      fading = [];
      if (current) letGo(current);
      current = null;
      clearBadges();
      clearGlows();
      plantGroup.children.forEach((c) => (c instanceof THREE.InstancedMesh ? c.dispose() : (c as THREE.Mesh).geometry.dispose()));
      plantGroup.clear();
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      lensPass?.dispose();
      lensPass = null;
      travelLink?.bind(null);
      travelLink = null;
      travel?.dispose();
      travel = null;
      renderer.dispose();
    },
  };
  applyLight(0);
  placeClouds(0);
  placeAnimals();
  makePlans();
  placeWild(null);
  placeCats(0, false);
  frameId = requestAnimationFrame(loop);
  return view;
}
