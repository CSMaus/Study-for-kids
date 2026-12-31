import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentType } from "react";
import * as THREE from "three";
import { World } from "@/world/World";
import { insideRects, type Guest, type Rect } from "@/world/guest";
import { createPets, type PetsGuest } from "@/world/petsView";
import { createTravelLink, type TravelEvent, type TravelLink, type TravelTint } from "@/world/travel/link";
import { seedOf, type PaceName } from "@/world/travel/plan";
import type { HeroBody as HeroSpot } from "@/world/travel/voxels";
import type { Picture } from "@/world/vocabulary";
import { dragonCapsules, inBody, pushOut, type Capsule } from "../dragon/bodies";
import type { Dragon } from "../dragon/dragon";
import type { DragonGuest } from "../dragon/guest";
import type { RoomId } from "../ids";
import { Library } from "../kit/library";
import { forgetPainted } from "../kit/paint";
import { CELL } from "../kit/reach";
import { createRoomStage, type RoomStage } from "../kit/roomStage";
import { createOuterCastle, type OuterCastle } from "../outer/castle/castle";
import { BURROW_FIRST, BURROW_WAY, CAVE, CAVE_WAY, WAY_OF, isBurrow, isUnderWay, type BurrowId } from "../burrow/ids";
import { inMineMouth } from "../outer/dragons/mine";
import { dragonsHere } from "../outer/dragons/plan";
import { loadBurrow } from "../burrow/registry";
import { asRoom } from "../burrow/types";
import { createSite, type Site } from "../outer/site/site";
import { CASTLE_AT } from "../outer/place";
import { settingOf } from "../plan/setting";
import { loadRoom } from "../rooms/registry";
import type { CastleState, RoomModule, Seat } from "../types";
import { createSurround, type Surround } from "../surround/surround";
import { nestDragon } from "../rooms/nest/build-live";
import { arrive, createSession, doorAt, goBy, goTo, landOn, retarget, sitOn, type Session } from "./session";
import { burrowPlace } from "./burrow";
import { keep, lengthOf, type Bridge } from "../burrow/hall/bridge";
import { CHEST } from "../burrow/hall/things";
import { bridgeOf, burrowChestOpen } from "../state/rules";
import { move, settle, stage as riddle } from "../burrow/hall/bridgeStage";
import { hallGlow } from "../burrow/hall/glow";
import type { BurrowModule } from "../burrow/types";
import { answers, offered, tookCarrot, type Food } from "@/world/pets";
import { CARROTS, FISHES } from "../rooms/kitchen/data";
import { CARROT_REACH, EMPTY_HAND, FEED_LINE, TAKE_LINE, beginTreat, canFeed, holdOut, letGo, piecesIn, stepTreat, takeFood, treatLook, type Hand, type Treat, type TreatLook } from "./carrot";
import { pileNear, pilesOf } from "./food";
import { createFood, type FoodGuest } from "./foodView";
import { createCarrotView, type CarrotView } from "./carrotView";
import { CLOSE_TIME, PET_LINE, PET_SPOTS, closeUp, petGround } from "./pets";
import { CHEST_LINE, chestNear, doPlank, plankAct, plankLine, type PlankAct } from "./planks";
import { shutWays } from "./access";
import type { Blocker } from "./camera";
import { controlsOf, createWalkDriver, liftOf, newControl, type Control, type Controls, type WalkDriver } from "./driver";
import { createHeroBody, type HeroBody, type HeroLook } from "./heroBody";
import { keepAnimalsOff } from "./keep";
import { installHook } from "./hook";
import { createMapPicture, type MapPicture, type MapWant } from "./mapshot";
import { createSplash } from "./splash";
import { farRooms } from "./memory";
import { MAP_LATEST, MAP_SPAN, frameOf, goalOf, groundAt, isStale, marksOf, shotAt, type MapFrame, type MapGoal, type MapMark, type MapShot } from "./minimap";
import { markOf, pick, rayThrough, screenOf } from "./pick";
import { VILLAGER_PART, createVillagers, type VillagersGuest } from "./villagersView";
import { lookMode } from "@/look/mode";
import { tellTalk } from "@/world/talk";
import { roomPlace, layerList, type Place, type PlaceId } from "./place";
import { canStand, floorAtPoint } from "./grid";
import { bodyOf, standUp, type WalkEvent, type WalkHeard } from "./walker";
import { BODY_HEIGHT, EYE, RADIUS, TOUCH } from "./tuning";
import { worldPlace } from "./world";
import { claimWalk, takeWalk } from "./ahead";
import { nextStep } from "../kit/pieces";
import { gateNear, setGate, type Gate } from "./gates";
import { gatesGuest, type GatesGuest } from "./gateLeaves";
import { leadAbove, type AboveView } from "./above";

/**
 * the walk through the castle on the page: the village's world with the site, the castle and the dragon as guests, the child walking on foot, and the rooms as the stage of the same world. the
 * child goes from the village by the path and the bridge into the court and by the doors into the rooms (40-WALK.md, sections 2 to 4): a door fogs the screen, the next place is brought, the
 * child stands at the paired door. the state of the castle is the page's and comes in as a prop; a chest touched is told to the page, which changes the state. it starts no loop: the world's
 * frames move the child, through the driver.
 */

const NO_PICTURE: Picture = [];
const ANISOTROPY = 4;
const NEAREST_FIRST = "village";
export type WalkWhere = { place: PlaceId; x: number; z: number; /** the door the child came in by, when it came by one */ by?: string };
/** where the child is and how it is turned: the place, the door it last came in by, the point it stands on (when it sits, the point it stood on), the look */
export type WalkPose = { place: PlaceId; by: string; x: number; z: number; floor: number; yaw: number; pitch: number };
/** what the one key of action does now: stand up when sitting, else sit on or open the thing in the middle of the picture, or the nearest within the touch */
/** `go` is going by a door that is gone through with the key (the castle's entrance) or by a sign (the statuette of the dragon): the line of the key says where to */
/** `gate` opens or shuts the door of a house of the village (gates.ts) */
/** in the mouth of the open slit of the old stump (outer/site/stumpView.ts) `go` is the way down into the burrow, and at the root of the burrow the way up */
/** (in the hall of the burrow a board of the bridge is taken, put down, laid into the bridge, taken off it: walk/planks.ts) */
/** `pet` strokes the cat or the rabbit the hero stands by and looks at (world/pets.ts): the last of all, when nothing else is near */
/** `food` takes a carrot or a fish from the table of the kitchen or from a basket; `feed` holds it out to the animal that likes it; `dragon` strokes the dragon, or feeds it (walk/carrot.ts) */
export type WalkAct = "sit" | "stand" | "open" | "go" | "gate" | "pet" | "food" | "feed" | "dragon" | PlankAct["kind"];

/** what the walk gives the controls that lie over its picture (the castle may not import the app's components, so the page gives the walk the function that makes them) */
export type WalkOverlay = {
  controls: Controls;
  onTap: (nx: number, ny: number) => void;
  sitting: boolean;
  canSit: boolean;
  canOpen: boolean;
  /** the id of the line over the picture, or null */
  said: string | null;
  /** the id of the line of the key of action when it takes one on (the castle's entrance, the statuette of the dragon), or null */
  go: string | null;
  /** the screen of a passage is thick, and whether it is the cover of a long passage (the dusk with its words) and not the fog of a door */
  thick: boolean;
  cover: boolean;
  still: boolean;
  onSit: () => void;
  onStand: () => void;
  onOpen: () => void;
  /** the light frame on the thing that can be touched under the pointer: its middle on the picture (-1 to 1 each way), half its side as a part of the picture's height, and the picture's proportion; or null */
  mark: Mark | null;
  /** where the pointer is on the picture (-1 to 1 each way), or null when it is not on it */
  onPointer: (at: { nx: number; ny: number } | null) => void;
  label?: string;
  /** what the key of action would do now, or null when there is nothing to do; and the doing of it */
  act: WalkAct | null;
  onAct: () => void;
  /** where the child is now, for the save; null until the walk is made */
  pose: () => WalkPose | null;
  /** where the hero is this moment, also in a place that is not kept (under the ground) */
  here: () => WalkPose | null;
  /** the small map: the picture of the place from above and where the hero is on it */
  map: WalkMap;
  /** a passage of cubes is going on: the buttons and the lines over the picture are away, and nothing leads the hero */
  travel?: boolean;
};

/** the small map of the walk: the canvas of the page its picture is copied to, and the telling of each frame (where the sheet lies, how the arrow is turned); it gives back the call that ends the telling */
export type WalkMap = { attach(canvas: HTMLCanvasElement | null): void; watch(tell: (frame: MapFrame) => void): () => void };

export type Mark = { nx: number; ny: number; half: number; aspect: number };

export type WalkViewProps = {
  /** the controls over the picture: the keys, the finger, the fog, the buttons */
  overlay: ComponentType<WalkOverlay>;
  picture?: Picture;
  state: CastleState;
  night: boolean;
  reducedMotion: boolean;
  /**
   * where the walk begins: the place and the door one comes in by (the village by default); `at` is the very point and look to begin at (a walk that is continued), taken when the child can
   * stand there; with `free` (a point pressed on the map of the world) a point that cannot be stood on is landed at the nearest one that can. `tint` is the light of the passage there when
   * the place has one of its own (the sandbox's rose), else the village's or the castle's
   */
  start?: { place: PlaceId; by: string; at?: { x: number; z: number; floor: number; yaw: number; pitch: number; free?: boolean }; tint?: TravelTint };
  /**
   * each new number takes the child to `start` as it is then (a room or a point chosen on the map), in the walk that is made already: the world, its shaders and the rooms kept are not
   * made again (making them anew held the screen half a second). `onReady` is told again when the child is there
   */
  travel?: number;
  /** the walk stands: the child is not moved and the world does not move (the pause) */
  paused?: boolean;
  /** the hero stands (`paused`), and the place round it lives on: what is done in a dialogue is seen in the place at once (the rune gate of the cave) */
  alive?: boolean;
  /** told once, when the place the walk begins in is on the screen */
  onReady?: () => void;
  /** a chest touched in a room */
  onChest?: (room: RoomId) => void;
  /**
   * a board of the bridge in the hall of the burrow was moved: the riddle as it is now, for the page to keep in the state (state/rules.ts, `withBridge`). with a page that keeps it, the
   * riddle one comes down to is the one of the state; with a page that does not, it is the one of the page while it is open
   */
  onBurrow?: (bridge: Bridge) => void;
  /** the chest on the ledge of the burrow's hall was opened */
  onBurrowChest?: () => void;
  /** told where the child is, when it goes into another place and when the walk ends */
  onWhere?: (where: WalkWhere) => void;
  /** told what the hero did that others hear: a step (with the place, the point and whether it runs), a jump, a landing */
  onEvent?: (event: WalkEvent) => void;
  /** told where the hero is and which way it faces (a few times a second while that changes), and a door of a house opened or shut, a door found sealed: for the sound */
  onHeard?: (event: WalkHeard) => void;
  label?: string;
  /** how the hero looks (the editor of the hero); left out, the hero as it always was */
  look?: HeroLook;
  /** the doors of the houses of the village, which the picture leaves out: drawn as leaves that turn, opened and shut with the key of action (read once, when the walk is made) */
  gates?: readonly Gate[];
  /** the seats of the village (the benches of its square), besides those of the path (read once, when the walk is made) */
  seats?: readonly Seat[];
  /**
   * every change of place is a passage of cubes (24.12.2026): the place falls apart into its blocks and the next is put together. false
   * keeps the fog of the doors and the cover of the long passages (a page that has no world to draw the passage)
   */
  cubes?: boolean;
  /** told what the passage does, for its sound: the crumble, the blocks that tore off and landed, the whirl, the end (world/travel/link.ts) */
  onTravel?: (event: TravelEvent) => void;
  /**
   * the camera is led to stand over a place of the world (the plot of sand the child builds on, above.ts): the hero stands and is seen, the key of action and the buttons of the walk are
   * away, as in a passage; null or left out, the walk goes on
   */
  above?: AboveView | null;
  /** more guests of the world, the page's own (what the child builds on a plot while it builds) */
  guests?: readonly Guest[];
  /** ground where the key of action is the page's own (round the plots the child builds on): no animal is stroked by a hero that stands there */
  petsOff?: readonly Rect[];
};

type Ui = { sitting: boolean; canSit: boolean; canOpen: boolean; said: string | null; go: string | null; thick: boolean; cover: boolean; mark: Mark | null; act: WalkAct | null; travel: boolean };
const NOTHING: Ui = { sitting: false, canSit: false, canOpen: false, said: null, go: null, thick: false, cover: false, mark: null, act: null, travel: false };

/** the light of the passage to a place: the village's jade, the castle's royal blue (its rooms, and outside near it, within this many blocks of it) */
const CASTLE_NEAR = 40;
const tintOf = (to: PlaceId, at?: { x: number; z: number } | null): TravelTint =>
  !isBurrow(to) && (to !== "world" || (at != null && Math.hypot(at.x - CASTLE_AT.x, at.z - CASTLE_AT.z) < CASTLE_NEAR)) ? "moon" : "wood";
/** the body of the hero, a little wider and taller than it, so the blocks of its body and not of the ground under it are the hero's */
const HERO_WIDE = 0.35;
const HERO_OVER = 0.5;
const HERO_FOOT = 0.02;
/** the line of the key of action at a door that is gone through with the key, by the place the door leads to */
const ENTER_LINE = "walk.to.castle";
/** the lines of the key of action at the door of a house: open it, shut it */
const GATE_OPEN_LINE = "walk.door.open";
const GATE_SHUT_LINE = "walk.door.close";
/** the line of the key of action in the mouth of the old stump's open slit: the way down into the burrow */
const DOWN_LINE = "walk.stump.down";
/** and in the mouth of the mine of the dragons: the way into the cave behind it */
const CAVE_LINE = "walk.cave.in";
/** the place one comes out at in a place one goes to by a way: the world is come out into at the castle's entrance, but from under the ground, where one went in (the stump, the mine) */
const comeBy = (to: PlaceId, way: string): string => (to === "world" && !isUnderWay(way) ? "entry" : way);
/** a place of the burrow shows all it has at once */
const ALL_LAYERS = { always: true, set: true, finds: true } as const;
const NO_GATES: readonly Gate[] = [];
const NO_SEATS: readonly Seat[] = [];
const NO_GUESTS: readonly Guest[] = [];
const NO_RECTS: readonly Rect[] = [];
const sameMark = (a: Mark | null, b: Mark | null): boolean => (a === null || b === null ? a === b : a.nx === b.nx && a.ny === b.ny && a.half === b.half && a.aspect === b.aspect);
/** a mark is told to the page to the thousandth, so a picture that does not move is not drawn over and over */
const round = (v: number): number => Math.round(v * 1000) / 1000;

type Runtime = {
  site: Site;
  castle: OuterCastle;
  keep: Guest;
  control: Control;
  controls: Controls;
  session: Session;
  driver: WalkDriver;
  /** the same driver as the world is given it: its camera is led over a plot while the child builds there (above.ts) */
  lead: WalkDriver;
  /** the driver with the near look only (at an animal, at the dragon): the camera of a room, where nothing is built */
  near: WalkDriver;
  surround: Surround;
  lib: Library;
  stage: RoomStage;
  dragon: DragonGuest | null;
  /** a place is being brought */
  loading: boolean;
  /** what is done when the world has switched to the place that was brought */
  arrival: (() => void) | null;
  /** the library of each room that was entered, kept while it is within two doors (memory.ts) */
  libs: Map<RoomId | BurrowId, Library>;
  /** where the pointer is on the picture, for the light frame */
  pointer: { nx: number; ny: number } | null;
  /** the door the child last came in by */
  by: string;
  /** the place the walk begins in is on the screen, and the page was told so */
  began: boolean;
  told: boolean;
  /** the world has drawn a frame with the walk's guests in it: the walk that begins outside is ready only then (the loading screen does not go before the picture is there) */
  drawn: boolean;
  /** the body of the hero, and the guest of the world that holds it while the hero is outside (in a room it is in the scene of the room) */
  hero: HeroBody;
  heroGuest: Guest;
  /** the bodies of the dragon where the hero is, in this frame; and where the hero stood at the end of the frame before */
  bodies: Capsule[];
  stood: { x: number; z: number } | null;
  /** the small map: the picture of the place, the square of it that is on the canvas, the marks and the goal counted with it, the seconds since they were counted, and who is told each frame */
  map: MapPicture;
  /** the world's own blocks were growing in or going away in its last frame (world/guest.ts, `Tick.growing`) */
  worldGrowing: boolean;
  shot: MapShot | null;
  marks: readonly MapMark[];
  goal: MapGoal | null;
  mapAge: number;
  watchers: Set<(frame: MapFrame) => void>;
  /** the room behind a door of the world being made ahead now (`prepareInside`), or null */
  preparing: RoomId | null;
  /**
   * the world's walking place as it was last made, with the village's picture and the state of the castle it was made from: coming out of a room into an unchanged world, or the first
   * telling of the state after the making, takes it as it is (making it is some 200 ms of the grid of the world, in one step)
   */
  world: { place: Place; picture: Picture; state: CastleState };
  /** the doors of the village: their leaves, the ones that are open now (kept when the world's place is made again), and the doors themselves */
  doors: GatesGuest;
  open: Set<string>;
  gates: readonly Gate[];
  seats: readonly Seat[];
  /** a passage of cubes is going on: nothing leads the hero, and no other passage begins */
  travelling: boolean;
  /** where the hero was when it was last said for the sound, and the frames since; the sealed door it was last told of */
  ear: { place: PlaceId; x: number; z: number; yaw: number; frames: number } | null;
  sealedSaid: string | null;
  /** the place of the burrow the hero is in, to make its walking place again when a board of its bridge is moved */
  under: BurrowModule | null;
  /** the sheets of the hall under the old stump were asked to be counted ahead */
  ahead: boolean;
  /** the cats and rabbits of the world that are stroked, the walking place they last looked for homes in, and the ground where none is stroked */
  pets: PetsGuest;
  /** the people of the village (villagersView.ts); none in the old look */
  villagers: VillagersGuest | null;
  /** the baskets of carrots and fish about the world (food.ts) */
  food: FoodGuest;
  petsPlace: Place | null;
  petsOff: readonly Rect[];
  /** the near look at the animal that is stroked now (pets.ts, `closeUp`), and which animal; null when none is */
  close: AboveView | null;
  closePet: number;
  /** how long the near look still lasts, in seconds of the world: it is full while the animal is glad, and runs out a little after */
  closeRest: number;
  /** the carrot of the walk (carrot.ts): what is in the hand of the hero, what the dragon does with the hero now, and the drawing of both. kept nowhere: a walk made again has an empty hand */
  hand: Hand;
  treat: Treat | null;
  carrot: CarrotView;
};

/** the room whose table the carrots and the fish lie on */
const FOOD_ROOM: PlaceId = "kitchen";
/** the food within the hero's reach that its hand does not hold: on the table of the kitchen, or in a basket of the world (the nearest one alone, so the line of the key is one) */
function foodNear(made: Runtime, s: Session): Food | null {
  const w = s.walker;
  let food: Food | null = null;
  if (s.place.id === FOOD_ROOM) {
    const [carrots, fishes] = [CARROTS, FISHES].map((at) => Math.hypot(w.x - at.x, w.z - at.z));
    if (Math.min(carrots, fishes) <= CARROT_REACH) food = carrots <= fishes ? "carrot" : "fish";
  } else if (s.place.id === "world") food = pileNear(pilesOf([...made.world.state.built, ...made.world.state.annexes]), w)?.food ?? null;
  return food && takeFood(made.hand, food) ? food : null;
}
/** how near a body of the dragon the hero strokes it and feeds it, in blocks from its side */
const DRAGON_TOUCH = 1.1;
/** the dragon is stroked and fed while it rests: not in the air, not on its way, not while it breathes its own fire */
const DRAGON_RESTS: ReadonlySet<string> = new Set(["alert", "stand", "look", "lie", "sleep", "stretch"]);

/** the near look is at the dragon, not at an animal (in place of the number of an animal) */
const AT_DRAGON = -1;
/** the near look waits this long after the gladness is over, in seconds */
const CLOSE_WAITS = 1.1;
/**
 * the look at the dragon while it is stroked or fed: the dragon of the nest is so large that from behind the hero only its paw is seen. the camera stands low, `back` behind the hero
 * on the line from the head of the dragon and `aside` of it, `high` over the ground, and looks up over the hero at a point `ahead` of it toward the dragon and `up` over the ground: the
 * hero with its hand is in the lower part of the picture, and the way from the hand up to the head (the flight of the carrot, the hearts) is over it. (the head of the dragon of the
 * nest may be far over the picture: it is not looked at, or the hero would be out of it)
 */
const DRAGON_VIEW = { back: 5.5, aside: 2.4, high: 1.4, ahead: 2, up: 3, fov: 62, probes: 4 } as const;
/** the camera is tried on each side of the hero, whole and at half the way back: the first place it can stand in with open ground all the way to the hero (no bale of the nest, no wall between) */
const DRAGON_VIEW_TRIES: readonly (readonly [number, number])[] = [[1, 1], [-1, 1], [1, 1 / 2], [-1, 1 / 2]];
/** (`open`: whether the camera may be over a point of the ground; null when it may stand nowhere: the walk's own camera stays) */
function dragonView(hero: { x: number; z: number }, base: number, head: readonly [number, number, number], open: (x: number, z: number) => boolean): AboveView | null {
  const v = DRAGON_VIEW;
  const far = Math.hypot(hero.x - head[0], hero.z - head[2]) || 1;
  const [dx, dz] = [(hero.x - head[0]) / far, (hero.z - head[2]) / far];
  for (const [side, share] of DRAGON_VIEW_TRIES) {
    const [ox, oz] = [(dx * v.back + dz * v.aside * side) * share, (dz * v.back - dx * v.aside * side) * share];
    let clear = true;
    for (let k = 1; k <= v.probes; k++) clear &&= open(hero.x + (ox * k) / v.probes, hero.z + (oz * k) / v.probes);
    if (clear) return { position: [hero.x + ox, base + v.high, hero.z + oz], target: [hero.x - dx * v.ahead, base + v.up, hero.z - dz * v.ahead], fov: v.fov };
  }
  return null;
}
/**
 * where the hearts of a glad dragon begin: before its face, on the way from its head to the head of the hero, clear of the head (`clear` blocks for a dragon of the size 1: its head
 * is a ball of 1.9), and how large they are (`size` for a dragon of the size 0, `grows` more for one of the size 1)
 */
const DRAGON_GLAD = { clear: 2.3, size: 1.2, grows: 1.2 } as const;
function gladAt(dragon: Dragon, hero: readonly [number, number, number], head: readonly [number, number, number]): { at: readonly [number, number, number]; size: number } {
  const scale = dragon.root.scale.x;
  const way = [hero[0] - head[0], hero[1] - head[1], hero[2] - head[2]] as const;
  const far = Math.hypot(way[0], way[1], way[2]) || 1;
  const step = Math.min(far / 2, DRAGON_GLAD.clear * scale) / far;
  return { at: [head[0] + way[0] * step, head[1] + way[1] * step, head[2] + way[2] * step], size: DRAGON_GLAD.size + DRAGON_GLAD.grows * scale };
}

/** a body of the dragon, not of a villager: it is touched, and the camera is kept out of it */
const ofDragon = (c: Capsule): boolean => c.part !== VILLAGER_PART;

/** the dragon the key of action would stroke or feed now: the one where the hero is, at rest, within the touch, when it is not being treated already */
function dragonNear(made: Runtime, s: Session): Dragon | null {
  const dragon = dragonHere(made, s);
  if (!dragon || made.treat || !dragon.isPresent() || !DRAGON_RESTS.has(dragon.state())) return null;
  return inBody(made.bodies.filter(ofDragon), s.walker.x, s.walker.z, RADIUS + DRAGON_TOUCH) ? dragon : null;
}

/**
 * the carrot and the dragon, each frame: what the dragon does with the hero goes on (its sounds are said, its own breath of smoke is asked of it), the carrot it was held out to leaves
 * the hand when it flies, and the hand, the flame, the flight and the hearts are drawn
 */
function treatFrame(made: Runtime, s: Session, dt: number, still: boolean, heard: (e: WalkHeard) => void): void {
  let look: TreatLook | null = null;
  let mouth: readonly [number, number, number] | null = null;
  let glad: { at: readonly [number, number, number]; size: number } | null = null;
  const dragon = made.treat ? dragonHere(made, s) : null;
  if (made.treat && (!dragon || s.phase !== "walk")) {
    // the hero went away from the dragon: the carrot it had not taken stays in the hand
    made.treat = null;
    made.hand = letGo(made.hand, false);
  } else if (made.treat && dragon) {
    const next = stepTreat(made.treat, dt, still);
    for (const what of next.heard) {
      if (what === "puff") dragon.puff();
      else heard({ type: "pet", what });
    }
    look = treatLook(made.treat, still);
    mouth = dragon.inspect().headAt;
    glad = gladAt(dragon, [s.walker.x, s.walker.eye + liftOf(s), s.walker.z], mouth);
    if (made.hand.to?.who === "dragon" && !look.inHand) made.hand = letGo(made.hand, true);
    made.treat = next.treat;
    if (!next.treat && s.place.id === "world") dragon.watch(null);
  }
  made.carrot.update({ food: made.hand.food, pieces: piecesIn(made.hand, false), look, mouth, glad }, dt);
}

/** the seed of the homes and the days of the animals that are stroked */
const PETS_SEED = "pets";
const VILLAGERS_SEED = "villagers";
/** the cloud of a villager's line is held this far from the edges of the picture (from -1 to 1), so it is read whole; at the left it stays under the small map */
const TALK_EDGE = { x: 0.68, low: -0.4, high: 0.5, map: -0.2, underMap: 0.12 } as const;
/** a villager's line is told to the page: what it is and where over the picture its cloud stands */
function tellVillager(made: Runtime, s: Session): void {
  const talk = s.place.id === "world" && s.phase === "walk" ? made.villagers?.talk() : null;
  const view = made.driver.pose();
  const at = talk ? screenOf(view.eye, view.yaw, view.pitch, view.fov, view.aspect, talk.at) : null;
  tellTalk(talk && at ? { line: talk.line, x: Math.max(-TALK_EDGE.x, Math.min(TALK_EDGE.x, at.nx)), y: Math.max(TALK_EDGE.low, Math.min(at.nx < TALK_EDGE.map ? TALK_EDGE.underMap : TALK_EDGE.high, at.ny)) } : null);
}

/** how near the old stump the hero is, in blocks, when the soft sheets of the hall under it begin to be counted ahead */
const BURROW_AHEAD = 14;
/**
 * the hall of the burrow is made when it is gone down into, and its soft sheets take a second to count: they are counted ahead, one in a free moment of the page, from when the hero
 * comes near the old stump (burrow/hall/softHall.ts, `softAhead`; what is not counted by then is counted when the hall is made)
 */
function burrowAhead(made: Runtime, x: number, z: number): void {
  if (made.ahead) return;
  const way = made.world.place.spawns[BURROW_WAY];
  if (!way || Math.hypot(way.x - x, way.z - z) > BURROW_AHEAD) return;
  made.ahead = true;
  void import("../burrow/hall/softHall").then((m) => m.softAhead());
}

/** where the hero's body is in the world shown, when it is seen (the view behind it); null when the eye is in its head */
function heroBody(made: Runtime): HeroSpot | null {
  if (made.driver.camera().mode !== "third") return null;
  const s = made.session;
  const w = s.walker;
  const foot = (w.sitting ? bodyOf(w).at[1] : w.eye - EYE) + liftOf(s);
  return { x: w.x, z: w.z, y0: foot + HERO_FOOT, y1: foot + BODY_HEIGHT + HERO_OVER, r: RADIUS + HERO_WIDE };
}

/** the passage is over: the hero stands at the door it came out of and can be led */
function landed(made: Runtime): void {
  made.travelling = false;
  const s = made.session;
  if (s.phase !== "walk" && s.going === null) {
    s.phase = "walk";
    s.fog = 0;
  }
}

/**
 * a passage of cubes from where the hero is: `then` brings the next place once the place left is in blocks. the point of travel names its own simulation (`seed`). false when one is going
 * already: the press is not heard
 */
function departFrom(made: Runtime, link: TravelLink, pace: PaceName, seed: string, tint: TravelTint, still: boolean, onTravel: ((e: TravelEvent) => void) | undefined, then: () => void): boolean {
  if (made.travelling || link.busy()) return false;
  made.travelling = true;
  const went = link.depart({
    pace,
    still,
    tint,
    seed: seedOf(seed),
    hero: () => heroBody(made),
    captured: then,
    done: () => {
      landed(made);
      onTravel?.({ what: "back", n: 0, step: 0, pan: 0 });
    },
    event: onTravel,
  });
  if (went) onTravel?.({ what: "away", n: 0, step: 0, pan: 0 });
  else made.travelling = false;
  return went;
}

/** the world's walking place with the doors of the village as they are now */
const worldOf = (made: Pick<Runtime, "gates" | "open" | "seats">, picture: Picture, state: CastleState): Place => worldPlace({ picture, state, gates: made.gates, open: made.open, seats: made.seats });

/** the world's walking place for this picture and state: the one made last when they are the same (its doors stand as they were left), else made anew and kept */
function worldFor(made: Runtime, picture: Picture, state: CastleState): Place {
  if (made.world.picture === picture && made.world.state === state) return made.world.place;
  const place = worldOf(made, picture, state);
  made.world = { place, picture, state };
  return place;
}

/** the picture of the small map leaves out what is this much over the floor of the hero in a room (the lintels, the lamps of the ceiling), and in the world what is this much over the ground (the clouds, the tops of the towers); and it is taken this much under the top of a room */
const MAP_CUT_ROOM = BODY_HEIGHT + 0.6;
const MAP_CUT_WORLD = 11;
const MAP_UNDER_TOP = 0.05;
/** the picture of a place reaches this far past the ground one can walk on (the outer walls of a room stand on its edge) */
const MAP_MARGIN = 1;
const NO_MARKS: readonly MapMark[] = [];

/** what the picture of the small map is to show where the hero is now: the whole place, cut over the head of the hero (mapshot.ts) */
function mapWant(made: Runtime, s: Session, night: number): MapWant {
  const world = s.place.id === "world";
  const c = s.place.cells;
  const floor = s.walker.floor;
  const cut = Math.min(floor + (world ? MAP_CUT_WORLD : MAP_CUT_ROOM), (s.place.shell?.top ?? Infinity) - MAP_UNDER_TOP) + liftOf(s);
  const area = { x0: c.x0 - MAP_MARGIN, z0: c.z0 - MAP_MARGIN, x1: c.x0 + c.w * CELL + MAP_MARGIN, z1: c.z0 + c.h * CELL + MAP_MARGIN };
  return { place: s.place.id, floor, area, cut, world, night, leave: [made.hero.object] };
}

/**
 * the small map, once a frame: whether the picture of the place is to be drawn again (mapshot.ts; it is drawn just before the frame's own drawing), the square round the hero is copied from
 * it when the hero walked to the side of the one shown or a new picture is whole, the marks and the goal are counted again now and then, and whoever listens is told where the sheet lies
 * now. nothing is done while nobody listens
 */
function mapTick(made: Runtime, s: Session, dt: number, state: CastleState, night: number): void {
  if (made.watchers.size === 0) return;
  const w = s.walker;
  made.mapAge += dt;
  // the picture is drawn only from what stands: nothing of the world, the castle or the room grows now
  const settled = s.place.id === "world" ? !made.worldGrowing && made.castle.growing() === null : made.stage.room?.growing() !== true;
  const fresh = made.map.tick(s.phase === "walk" ? mapWant(made, s, night) : null, settled);
  if (made.map.ready(s.place.id) && (fresh || made.mapAge >= MAP_LATEST || isStale(made.shot, s.place.id, w))) {
    const shot = shotAt(s.place.id, w);
    made.map.show(shot, shot.radius * MAP_SPAN);
    made.shot = shot;
    made.marks = marksOf(s.place, shot, state.chests.includes(s.place.id as RoomId));
    made.goal = goalOf(state, s.place);
    made.mapAge = 0;
  }
  const here = made.shot?.place === s.place.id;
  const frame = frameOf(here ? made.shot : null, s.place.id, w, here ? made.goal : null, here ? made.marks : NO_MARKS, groundAt(s.place, w.x, w.z));
  for (const tell of made.watchers) tell(frame);
}

/**
 * the room behind a door of the world (the vestibule, behind the castle's entrance) is made ahead while the hero is near that door outside, a little in each free moment, and sent to the
 * screen with the page's renderer: going in with the key then makes nothing in one long step. it is let go of when the hero walks far away again. a room the walk keeps already is not made twice
 */
function prepareInside(made: Runtime, s: Session): void {
  let wanted: RoomId | null = null;
  if (s.place.id === "world") {
    const w = s.walker;
    for (const d of s.place.doors) {
      if (d.state !== "open" || d.to === "world" || made.libs.has(d.to as RoomId)) continue;
      const far = Math.hypot(d.at[0] - w.x, d.at[2] - w.z);
      if (far <= PREPARE_NEAR || (far <= PREPARE_FAR && made.preparing === d.to)) wanted = d.to as RoomId;
    }
  }
  if (wanted === made.preparing) return;
  made.preparing = wanted;
  made.stage.prepare(wanted ? [wanted] : [], made.map.seen().renderer);
}

/** how near the entrance the hero begins the room behind it being made, and how far it walks before the room is let go of */
const PREPARE_NEAR = 18;
const PREPARE_FAR = 32;

/** how far the hero is moved out of a dragon that came to lie on it */
const DRAGON_REACH = 3;

/** the dragon the hero can meet where it is: the one on the meadow outside, the one of the nest */
function dragonHere(made: Runtime, s: Session): Dragon | null {
  if (s.place.id === "world") return made.dragon && made.dragon.where() === "meadow" ? made.dragon.dragon : null;
  return s.place.id === "nest" ? nestDragon() : null;
}

/**
 * the hero does not go through the dragon, outside and in the nest alike: a step that took it into a body of the dragon is taken back (along one axis when that is enough, so it slides
 * along the dragon), and a hero the dragon came to lie on is moved out to the nearest free ground
 */
function keepOutOfDragon(made: Runtime, s: Session): void {
  const w = s.walker;
  const dragon = dragonHere(made, s);
  // (nor through a villager)
  made.bodies = [...(dragon ? dragonCapsules(dragon) : []), ...(s.place.id === "world" ? (made.villagers?.bodies() ?? []) : [])];
  if (made.bodies.length > 0 && !w.sitting && inBody(made.bodies, w.x, w.z, RADIUS)) {
    const was = made.stood;
    const free = (x: number, z: number): boolean => !inBody(made.bodies, x, z, RADIUS) && canStand(s.place.cells, x, z, w.floor);
    const back = was ? ([[w.x, was.z], [was.x, w.z], [was.x, was.z]] as const).find(([x, z]) => free(x, z)) : undefined;
    const out = back ? { x: back[0], z: back[1] } : pushOut(made.bodies, w.x, w.z, RADIUS);
    if (back || (Math.hypot(out.x - w.x, out.z - w.z) <= DRAGON_REACH && canStand(s.place.cells, out.x, out.z, w.floor))) {
      w.x = out.x;
      w.z = out.z;
      w.floor = floorAtPoint(s.place.cells, w.x, w.z, w.floor);
    }
  }
  made.stood = { x: w.x, z: w.z };
}

/** a way on that the key of action takes: the door or the link it goes by, and the id of the line of the key */
/** (`to` is the place of a way that is no door of the grid: the slit of the old stump, which leads down into the burrow) */
type GoBy = { door: string; say: string; to?: PlaceId };
type Act = { kind: WalkAct; seat?: Place["seats"][number]; go?: GoBy; gate?: { id: string; say: string }; plank?: PlankAct; say?: string; pet?: number; food?: Food };

/**
 * what the key of action does now: stand up; else go in by the door that is gone through with the key, when the hero stands in its doorway (the castle's entrance); else the sign, the seat
 * or the chest in the middle of the picture; else the nearest of the signs, the seats and of a chest that is still shut, within the touch
 */
function actOf(made: Runtime, s: Session, opened: boolean): Act | null {
  if (s.phase !== "walk") return null;
  const w = s.walker;
  if (w.sitting) return { kind: "stand" };
  const door = doorAt(s.place, w);
  // (with a board of the hall's bridge on the shoulder one does not go up: the board stays in the hall)
  const hall = s.place.id === BURROW_FIRST;
  if (door?.key && door.state === "open" && !(hall && riddle.bridge.held !== null)) return { kind: "go", go: { door: door.id, say: door.say ?? ENTER_LINE } };
  // at the door of a house of the village the key opens it, or shuts it
  const gate = gateNear(s.place.gates, w.x, w.z, w.floor);
  if (gate) return { kind: "gate", gate: { id: gate.gate.id, say: gate.open ? GATE_SHUT_LINE : GATE_OPEN_LINE } };
  // by the food on the table of the kitchen the key takes it (the chairs of the table are sat on by their own button)
  const food = foodNear(made, s);
  const take: Act | null = food ? { kind: "food", food, say: TAKE_LINE[food] } : null;
  if (take && s.place.id === FOOD_ROOM) return take;
  // in the hall of the burrow the key takes a board, puts it down, lays it into the bridge or takes the last one off
  if (hall) {
    // (and on the ledge it opens the chest)
    if (chestNear(riddle.bridge, riddle.chest, w)) return { kind: "open", say: CHEST_LINE };
    const plank = plankAct(s.place, riddle.bridge, w);
    return plank ? { kind: plank.kind, plank, say: plankLine(plank) } : null;
  }
  const inRoom = s.place.id !== "world";
  // in the mouth of the old stump's open slit the key takes the hero down into the burrow
  if (!inRoom && made.site.stump.mouth()) return { kind: "go", go: { door: BURROW_WAY, say: DOWN_LINE, to: BURROW_FIRST } };
  // before the slit, where it opens for the hero, what the stump does comes before the bench that is near: until the hero stands in the mouth the key does nothing there
  if (!inRoom && made.site.stump.front()) return null;
  // in the mouth of the mine of the dragons it takes the hero into the cave
  if (!inRoom && dragonsHere() && inMineMouth(w.x, w.z, w.floor)) return { kind: "go", go: { door: CAVE_WAY, say: CAVE_LINE, to: CAVE } };
  const view = made.driver.pose();
  const hit = pick(s.place, w, rayThrough(view.eye, view.yaw, view.pitch, view.fov, view.aspect, 0, 0));
  if (hit?.kind === "sign") {
    const sign = s.place.signs?.find((x) => x.id === hit.id);
    if (sign) return { kind: "go", go: { door: sign.door, say: sign.say } };
  }
  if (hit?.kind === "seat") {
    const seat = s.place.seats.find((x) => x.id === hit.id);
    if (seat) return { kind: "sit", seat };
  }
  if (hit?.kind === "chest" && inRoom) return { kind: "open" };
  const far = (at: readonly [number, number, number]): number => (Math.abs(at[1] - w.floor) <= TOUCH ? Math.hypot(at[0] - w.x, at[2] - w.z) : Infinity);
  let best: Act | null = null;
  let least = TOUCH;
  // a sign within the touch, when no seat is nearer
  for (const sign of s.place.signs ?? []) {
    if (far(sign.at) <= least) {
      least = far(sign.at);
      best = { kind: "go", go: { door: sign.door, say: sign.say } };
    }
  }
  for (const seat of s.place.seats) {
    if (far(seat.at) <= least) {
      least = far(seat.at);
      best = { kind: "sit", seat };
    }
  }
  if (inRoom && !opened) for (const chest of s.place.chests) if (far(chest.at) < least) best = { kind: "open" };
  if (best) return best;
  // the dragon the hero stands by (on the meadow, in the nest) is stroked, or fed the carrot in the hand
  if (dragonNear(made, s)) return { kind: "dragon", say: canFeed(made.hand) ? FEED_LINE : PET_LINE };
  if (inRoom || insideRects(made.petsOff, w.x, w.z)) return null;
  // nothing else is near: the cat or the rabbit the hero stands by and looks at is fed with the food it likes; then comes the basket the hero stands by; then the animal is stroked
  // (one that is held out the other food only sniffs it: its line stays that of a stroke). one that eats or sniffs now is left to it
  const near = made.pets.near();
  const pet = near && near.mood !== "eat" && near.mood !== "refuse" ? near : null;
  const held = canFeed(made.hand);
  if (pet && held && offered(pet, held) === "eat") return { kind: "feed", pet: pet.id, say: FEED_LINE };
  return take ?? (pet ? { kind: "pet", pet: pet.id, say: PET_LINE } : null);
}


/** the seat and the chest the child is within the touch of, if any */
function nearby(place: Place, s: Session): { seat: boolean; chest: boolean } {
  const w = s.walker;
  const near = (at: readonly [number, number, number]) => Math.hypot(at[0] - w.x, at[2] - w.z) <= TOUCH && Math.abs(at[1] - w.floor) <= TOUCH;
  return { seat: place.seats.some((x) => near(x.at)), chest: place.chests.some((c) => near(c.at)) };
}

/** the hero is said for the sound again when it moved this far (blocks), turned this much (radians), or after this many frames (so a dragon that flies is followed) */
const EAR_MOVE = 0.25;
const EAR_TURN = 0.08;
const EAR_FRAMES = 20;

/** the middle of the dragon the hero can hear where it is: the one outside while it is in the world (on the perch, on the meadow, in the air), the one of the nest */
function dragonHeard(made: Runtime, s: Session): { x: number; z: number } | null {
  const d = s.place.id === "world" ? (made.dragon && made.dragon.where() !== "away" ? made.dragon.dragon : null) : s.place.id === "nest" ? nestDragon() : null;
  if (!d || !d.isPresent()) return null;
  return { x: d.root.position.x, z: d.root.position.z };
}

/** where the hero is and which way it faces, said for the sound when it moved or turned, and now and then besides; a sealed door it walked into, once */
function hearWhere(made: Runtime, s: Session, heard: (e: WalkHeard) => void): void {
  const w = s.walker;
  const was = made.ear;
  if (was && was.place === s.place.id && Math.hypot(w.x - was.x, w.z - was.z) < EAR_MOVE && Math.abs(w.yaw - was.yaw) < EAR_TURN && was.frames < EAR_FRAMES) was.frames++;
  else {
    made.ear = { place: s.place.id, x: w.x, z: w.z, yaw: w.yaw, frames: 0 };
    const dragon = dragonHeard(made, s);
    heard({ type: "ear", place: s.place.id, x: w.x, z: w.z, yaw: w.yaw, ...(dragon ? { dragon } : {}) });
  }
  // the session marks the sealed door the hero stands in (session.ts): told once each time it walks into one
  if (s.at !== made.sealedSaid) {
    made.sealedSaid = s.at;
    if (s.at) heard({ type: "door", id: s.at, sealed: true });
  }
}

/** what the driver tells the page each frame: a dragon on the meadow pushes the child out of its body, a door that was gone into brings its place, and what the buttons show */
function watch(made: Runtime, s: Session, bring: (made: Runtime, to: PlaceId, by: string) => Promise<void>, setUi: (change: (was: Ui) => Ui) => void, page: { opened(place: PlaceId): boolean; event(e: WalkEvent): void; heard(e: WalkHeard): void; depart(pace: PaceName, seed: string, tint: TravelTint, then: () => void): boolean; busy(): boolean; above(): boolean }): void {
  keepOutOfDragon(made, s);
  for (const e of s.events.splice(0)) page.event(e);
  hearWhere(made, s, page.heard);
  // what the old stump did that is heard (its breath, its rootlets, its mushrooms): said as the doors of the houses are
  for (const e of made.site.stump.heard()) page.heard({ type: "stump", ...e });
  for (const what of made.site.wicket()) page.heard({ type: "door", id: "wicket", ...(what === "shut" && { closed: true }) });
  // what the boards of the hall's bridge did that is heard (lifted, put down, seated in the poles, too long, the bridge built): the drawing of the hall leaves it in the riddle
  for (const e of riddle.heard.splice(0)) page.heard({ type: "plank", ...e });
  // the cats and rabbits are told where the hero is and the way it looks (nowhere while it is in a room or a passage goes); when the world's place was made again, those that had no
  // home look for one (the cats of the court, once the court is built); what they did that is heard is said
  const outside = s.place.id === "world";
  made.pets.lead(outside && s.phase === "walk" ? { x: s.walker.x, z: s.walker.z, floor: s.walker.floor, ax: Math.sin(s.walker.yaw), az: Math.cos(s.walker.yaw) } : null);
  if (outside && s.place !== made.petsPlace) {
    made.petsPlace = s.place;
    made.pets.settle();
  }
  for (const what of made.pets.heard()) page.heard({ type: "pet", what });
  // the near look lasts while the animal is glad and the hero stands by it: the child that walks on has its own camera back
  // (the look at the dragon lasts while it is stroked or fed, in the nest as well)
  const closeTo = made.close ? made.pets.pets().find((p) => p.id === made.closePet) : undefined;
  // (it waits a little after that, `CLOSE_WAITS`: a child that strokes again and again is not swung to and fro)
  const glad = made.closePet === AT_DRAGON ? made.treat !== null : outside && closeTo !== undefined && answers(closeTo);
  if (glad) made.closeRest = CLOSE_WAITS;
  const lasts = made.closeRest > 0;
  if (made.close && (s.phase !== "walk" || s.walker.gait !== "stand" || !lasts)) made.close = null;
  // the food held out to an animal is the animal's when it has taken it; one that went off without it leaves it in the hand
  const to = made.hand.to;
  if (to?.who === "pet") {
    const eater = made.pets.pets().find((p) => p.id === to.id);
    if (!eater || eater.mood !== "eat") made.hand = letGo(made.hand, false);
    else if (tookCarrot(eater)) made.hand = letGo(made.hand, true);
  }
  // a door gone into (a room's, the hall's, the castle's gate): a short warm light, no blocks (the owner, 25.12.2026: from room to room there is no sense in putting it all together from
  // cubes); the next place is brought in the light
  if (s.phase === "in" && s.going && !made.loading && !made.travelling) {
    const { to, door } = s.going;
    made.loading = true;
    const went = page.depart("soft", `door:${s.place.id}:${door}`, tintOf(to), () => {
      bring(made, to, comeBy(to, door)).finally(() => {
        made.loading = false;
      });
    });
    if (!went) made.loading = false;
  }
  if (s.phase === "wait" && s.going && !made.loading && !made.travelling) {
    made.loading = true;
    const { to, door } = s.going;
    bring(made, to, comeBy(to, door)).finally(() => {
      made.loading = false;
    });
  }
  const near = nearby(s.place, s);
  let mark: Mark | null = null;
  if (made.pointer && s.phase === "walk" && !s.walker.sitting) {
    const view = made.driver.pose();
    const m = markOf(s.place, s.walker, view, made.pointer.nx, made.pointer.ny);
    if (m) mark = { nx: round(m.nx), ny: round(m.ny), half: round(m.half), aspect: round(view.aspect) };
  }
  const what = actOf(made, s, page.opened(s.place.id));
  const act = what?.kind ?? null;
  // while the key of action would take the child on (the castle's entrance, the statuette of the dragon), the line of the key says where to
  // while the passage of cubes goes there is no fog of the door and no line of the key: the passage is the screen
  // (and while the camera stands over a plot the child builds on: the buttons of the walk are away as in a passage)
  const going = made.travelling || page.busy() || page.above();
  // (before the old stump's slit the button of the seat is away too, with the key's)
  const atStump = s.place.id === "world" && s.walker.sitting === null && made.site.stump.front();
  const next: Ui = { sitting: s.walker.sitting !== null, canSit: near.seat && !going && !atStump, canOpen: near.chest && !going, said: going ? null : (s.said?.id ?? null), go: going ? null : (what?.go?.say ?? what?.gate?.say ?? what?.say ?? null), thick: !going && (s.phase === "in" || s.phase === "wait"), cover: s.cover && !going, mark: going ? null : mark, act: going ? null : act, travel: going };
  setUi((was) => (was.sitting === next.sitting && was.canSit === next.canSit && was.canOpen === next.canOpen && was.said === next.said && was.go === next.go && was.thick === next.thick && was.cover === next.cover && was.act === next.act && was.travel === next.travel && sameMark(was.mark, next.mark) ? was : next));
}

/** how far from a kept point of the world that is taken now the hero is put beside it, in blocks (a plot is ten across: its middle is five from its edge, and blocks may stand between) */
const BESIDE_REACH = 8;
/**
 * the child is put at the very point a walk that is continued was left at, when it can stand there; else it stays at the door. a point pressed on the map of the world (`free`) is landed
 * at the nearest point that can be stood on
 */
function putBack(s: Session, at: NonNullable<NonNullable<WalkViewProps["start"]>["at"]> | undefined): void {
  if (!at) return;
  // a point of the world that was kept and is taken now (the child put a block on its plot where the hero stood): the hero stands beside it, at the nearest point it can, not at the door
  const beside = !at.free && s.place.id === "world" && !canStand(s.place.cells, at.x, at.z, at.floor) ? landOn(s.place, at.x, at.z, BESIDE_REACH) : null;
  const to = at.free ? landOn(s.place, at.x, at.z) : canStand(s.place.cells, at.x, at.z, at.floor) ? at : beside;
  if (!to) return;
  const w = s.walker;
  w.x = to.x;
  w.z = to.z;
  w.floor = to.floor;
  w.eye = to.floor + EYE;
  w.yaw = at.yaw;
  w.pitch = at.pitch;
}

/**
 * a value of data as it was while what it says has not changed. the walk makes its whole place again (the grid of the world, a hundred thousand cells) when the village's picture or the
 * state of the castle changes, and the page keeps where the hero is every second and a half through the same store those two are read from: should a keeping ever hand them over as new
 * objects that say the same, the place is not made again for it. a guard, not a measured cure: in the crawler's browser no frame of a walk outside was longer than 17 ms before it either.
 * the class this closes: work done for a value that is new only as an object
 */
function useSteady<T>(value: T): T {
  const said = JSON.stringify(value);
  // the value is kept while what it says is the same
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => value, [said]);
}

export function WalkView({ overlay: Overlay, picture: pictureNow = NO_PICTURE, state: stateNow, night, reducedMotion, start = { place: "world", by: NEAREST_FIRST }, travel = 0, paused = false, alive = false, onReady, onChest, onBurrow, onBurrowChest, onWhere, onEvent, onHeard, label, look, gates = NO_GATES, seats = NO_SEATS, cubes = true, onTravel, above = null, guests: more = NO_GUESTS, petsOff = NO_RECTS }: WalkViewProps) {
  /** the camera stands over a place, or null: read by the frames */
  const aboveNow = useRef(above);
  useEffect(() => {
    aboveNow.current = above;
  }, [above]);
  const picture = useSteady(pictureNow);
  const state = useSteady(stateNow);
  /** the passage of cubes is asked of the world through this link (world/travel/link.ts) */
  const link = useMemo(() => createTravelLink(), []);
  const cubesNow = useRef(cubes);
  const travelHeard = useRef(onTravel);
  useEffect(() => {
    cubesNow.current = cubes;
    travelHeard.current = onTravel;
  });
  const [rt, setRt] = useState<Runtime | null>(null);
  /** how the hero looks: read when the body is made, and given to it when it changes */
  const lookNow = useRef(look);
  useEffect(() => {
    lookNow.current = look;
    if (rt && look) rt.hero.setLook(look);
  }, [rt, look]);
  const [current, setCurrent] = useState<PlaceId>("world");
  const [ui, setUi] = useState<Ui>(NOTHING);
  const live = useRef({ state, picture, reducedMotion, onChest, onBurrow, onBurrowChest, onWhere, onReady, onEvent, onHeard });
  const held = useRef<Runtime | null>(null);
  /** where the walk begins, read once */
  const begin = useRef(start);
  /** the doors of the village, read once */
  const gatesAt = useRef(gates);
  const seatsAt = useRef(seats);
  /** the call that brings a place, which the frame of the driver makes when a door was gone into (set below, once it is made) */
  const go = useRef<(made: Runtime, to: PlaceId, by: string) => Promise<void>>(async () => {});
  /** the telling of the page that the walk is ready (`tellReady` below, set once it is made), for the world's first frame with the hero */
  const readyNow = useRef<(made: Runtime) => void>(() => {});

  useEffect(() => {
    live.current = { state, picture, reducedMotion, onChest, onBurrow, onBurrowChest, onWhere, onReady, onEvent, onHeard };
  });

  /* the pause: the driver stops moving the child (the world is told to stand by its own prop, below) */
  const pausedNow = useRef(paused);
  useEffect(() => {
    pausedNow.current = paused;
  }, [paused]);
  /* the ground where the key of action is the page's own: no animal is stroked from there */
  const petsOffNow = useRef(petsOff);
  useEffect(() => {
    petsOffNow.current = petsOff;
    if (held.current) held.current.petsOff = petsOff;
  }, [petsOff]);

  /* ---------- the pieces, made with the view and let go of with it ---------- */
  useEffect(() => {
    let gone = false;
    // the world's walking place and the dragon: made ahead while the menu was shown when they are made from the same (ahead.ts, `prepareWalk`), else made now in pieces, in steps of the
    // page one after another (the loading screen waits for them). the doors of the houses are all shut in the place, as `doorsOf.open` is empty
    const from0 = live.current;
    const doorsOf = { gates: gatesAt.current, open: new Set<string>(), seats: seatsAt.current };
    const taken = takeWalk({ picture: from0.picture, state: from0.state, gates: doorsOf.gates, seats: doorsOf.seats }, () => gone);
    // a dragon made for this walk that was let go of before it was whole is let go of too (one made ahead stays held for the next)
    if (taken.own)
      void taken.dragon.then((dragon) => {
        if (gone) dragon?.dispose();
      });
    // (the walk is made in a step of the page of its own, also when its pieces were made ahead: never in the press of "play")
    Promise.all([taken.place, taken.dragon, nextStep()]).then(([first, dragon]) => {
      if (gone) return;
      claimWalk(first);
      // what was told meanwhile is told to the made walk by the effects below, as any change is
      const now = from0;
      const parts = [...now.state.built, ...now.state.annexes];
      const site = createSite();
      const castle = createOuterCastle();
      site.setBuilt(parts, false);
      castle.setBuilt(parts, false);
      const lib = new Library(ANISOTROPY);
      const surround = createSurround(lib);
      const stage = createRoomStage(lib, surround.outlook);
      const control = newControl();
      const session = createSession(first, NEAREST_FIRST);
      const from = begin.current;
      // a walk that begins where every walk does (the village) begins here, at the very point it was left at when it is continued; any other beginning is brought below, as a door is
      const here = from.place === "world" && from.by === NEAREST_FIRST;
      if (here) putBack(session, from.at);
      const hero = createHeroBody(lookNow.current);
      const holder = new THREE.Group();
      const map = createMapPicture();
      // the drops of a splash when the hero goes into the water or jumps out of it (the world's water only: the rooms have none to go into)
      const splash = createSplash();
      holder.add(hero.object, map.probe, splash.object);
      const heroGuest: Guest = {
        id: "walk-hero",
        object: holder,
        footprints: [],
        // the world tells whether what the child built still grows in: the small map waits for it to stand
        advance: (tick) => {
          const now = held.current;
          if (now) {
            now.worldGrowing = tick.growing === true;
            // the world draws its first frame with the hero now (its shaders are made, its picture and guests are in): the page is told the walk is ready, if it waited for this
            if (!now.drawn) {
              now.drawn = true;
              readyNow.current(now);
            }
          }
          return false;
        },
        dispose: () => splash.dispose(),
      };
      const made: Runtime = { site, castle, keep: keepAnimalsOff(), control, controls: controlsOf(control), session, driver: null as never, lead: null as never, near: null as never, surround, lib, stage, dragon, loading: false, arrival: null, libs: new Map(), pointer: null, by: from.by, began: here, told: false, drawn: false, hero, heroGuest, bodies: [], stood: null, map, worldGrowing: false, shot: null, marks: NO_MARKS, goal: null, mapAge: MAP_LATEST, watchers: new Set(), preparing: null, world: { place: first, picture: now.picture, state: now.state }, doors: gatesGuest(doorsOf.gates), ...doorsOf, travelling: false, ear: null, sealedSaid: null, under: null, ahead: false, pets: null as never, villagers: null, petsPlace: first, petsOff: petsOffNow.current, close: null, closePet: 0, closeRest: 0, hand: EMPTY_HAND, treat: null, carrot: createCarrotView(hero), food: createFood([...now.state.built, ...now.state.annexes]) };
      // the cats and rabbits that are stroked stand on the ground of the world's place as it is now (the last made), out of the yards of the village's picture as it is now
      const ground = petGround(() => made.world.place, () => made.world.picture);
      made.pets = createPets(seedOf(PETS_SEED), PET_SPOTS, (x, z, floor) => ground(x, z, floor) && made.villagers?.at(x, z) !== true);
      // the villagers of the new look walk on the same ground, out of the way of the animals
      if (lookMode() === "new") made.villagers = createVillagers(seedOf(VILLAGERS_SEED), ground, () => made.pets.pets());
      const splashed = (e: WalkEvent): void => {
        const water = session.place.water;
        if (water && e.surface === "water" && e.type !== "step") splash.burst(e.x, water.top + liftOf(session), e.z, live.current.reducedMotion);
      };
      const page = {
        opened: (place: PlaceId) => live.current.state.chests.includes(place as RoomId),
        event: (e: WalkEvent) => {
          splashed(e);
          live.current.onEvent?.(e);
        },
        heard: (e: WalkHeard) => live.current.onHeard?.(e),
        depart: (pace: PaceName, seed: string, tint: TravelTint, then: () => void) => cubesNow.current && departFrom(made, link, pace, seed, tint, live.current.reducedMotion, travelHeard.current, then),
        // a passage handed over from another picture (the menu's) is going on: the buttons are away too
        busy: () => link.busy(),
        above: () => aboveNow.current !== null,
      };
      made.driver = createWalkDriver(session, control, {
        after: (s) => watch(made, s, go.current, setUi, page),
        // under the pause, and while a passage of cubes goes (the blocks were read from the frame as it stood), nothing leads the hero
        // (nor while the camera stands over a plot the child builds on)
        paused: () => pausedNow.current || made.travelling || link.busy() || aboveNow.current !== null,
        // the dragon's bodies in the heights of the place (the world's ground is a little above its zero)
        blockers: (s): Blocker[] => made.bodies.filter(ofDragon).map((c) => ({ a: [c.a[0], c.a[1] - liftOf(s), c.a[2]], b: [c.b[0], c.b[1] - liftOf(s), c.b[2]], radius: c.radius })),
        shown: (s, view, dt, still, night) => {
          made.closeRest = Math.max(0, made.closeRest - dt);
          const w = s.walker;
          const body = bodyOf(w);
          const lift = liftOf(s);
          // the old stump is told where the hero is while it walks the world (its feet above the ground: a jump is over the mushrooms)
          site.stump.lead(s.place.id === "world" && s.phase === "walk" ? { x: w.x, z: w.z, y: w.floor + w.lift } : null);
          if (s.place.id === "world" && s.phase === "walk") burrowAhead(made, w.x, w.z);
          hero.update({ at: [body.at[0], body.at[1] + lift, body.at[2]], ground: (w.sitting ? body.at[1] : w.eye - EYE) + lift, facing: w.facing, gait: w.gait, air: w.lift > 0, sits: w.sitting !== null, shown: view.mode === "third" || aboveNow.current !== null || made.close !== null }, dt, still);
          // the carrot in the hand, and what the dragon does with the hero (walk/carrot.ts)
          treatFrame(made, s, dt, still, (e) => live.current.onHeard?.(e));
          made.villagers?.lead(s.place.id === "world" && s.phase === "walk" ? { x: w.x, z: w.z } : null, made.driver.camera().position);
          if (made.villagers) tellVillager(made, s);
          // the hall of the burrow is told where the hero is (the board on its shoulder is drawn there), and the hero how long a board it carries
          const inHall = s.place.id === BURROW_FIRST && s.phase === "walk";
          riddle.hero = inHall ? { x: body.at[0], y: body.at[1] + lift, z: body.at[2], facing: w.facing, walks: w.gait !== "stand" } : null;
          w.carry = inHall && riddle.bridge.held !== null ? lengthOf(riddle.bridge.held) : 0;
          // (in the hall the hero is lit by what glows there, and nowhere else: glow.ts)
          hallGlow.hero.value = s.place.id === BURROW_FIRST ? 1 : 0;
          splash.update(dt);
          mapTick(made, s, dt, live.current.state, night);
          prepareInside(made, s);
        },
        // the small map makes its picture just before the frames' own drawing, and asks for the frames until it is whole; the drops of a splash are drawn while they fly
        // (and what the dragon does with the hero is drawn to its end)
        busy: () => made.map.busy() || splash.busy() || made.treat !== null,
        beforeDraw: (renderer) => made.map.draw(renderer),
      });
      // (under it, the near look at an animal that is stroked: the same leading, sooner there and back)
      made.near = leadAbove(made.driver, () => made.close, CLOSE_TIME);
      made.lead = leadAbove(made.near, () => aboveNow.current);
      held.current = made;
      setRt(made);
    });
    return () => {
      gone = true;
      const made = held.current;
      held.current = null;
      if (!made) return;
      live.current.onWhere?.({ place: made.session.place.id, x: made.session.walker.x, z: made.session.walker.z });
      made.carrot.dispose();
      made.food.dispose();
      made.hero.dispose();
      made.watchers.clear();
      made.map.dispose();
      made.stage.lead(null);
      made.stage.dispose();
      for (const l of made.libs.values()) l.dispose();
      made.libs.clear();
      made.lib.dispose();
      made.surround.dispose();
      made.dragon?.dispose();
      made.doors.dispose();
      made.pets.dispose();
      made.villagers?.dispose();
      tellTalk(null);
      made.site.dispose();
      made.castle.dispose();
      forgetPainted();
      setRt(null);
    };
    // the pieces are made once; what they are told after that comes in by `live` (the link of the passage is made once too)
  }, [link]);

  /** the place the walk begins in is on the screen: the page is told, once */
  const tellReady = useCallback((made: Runtime) => {
    // outside, the walk is there when the world has drawn it (`drawn`): the world's own canvas, picture and shaders come in free moments of their own
    if (made.told || !made.began || (made.session.place.id === "world" && !made.drawn)) return;
    made.told = true;
    // a passage handed over from another picture (the menu's) reads the place now
    link.setReady(true);
    live.current.onReady?.();
  }, [link]);
  useEffect(() => {
    readyNow.current = tellReady;
    if (rt) tellReady(rt);
  }, [rt, tellReady]);

  /** the child's place is shown by the world: the room as the world's stage, the world as its own */
  const show = useCallback(async (made: Runtime, to: PlaceId, by: string): Promise<void> => {
    const now = live.current;
    let place: Place;
    if (to === "world") {
      made.stage.lead(null);
      place = worldFor(made, now.picture, now.state);
    } else if (isBurrow(to)) {
      // a place of the burrow: drawn by the room's stage as a room is, with a library of its own; nothing of the castle's state is told it (it has no layers to wait for, no seals)
      const under = await loadBurrow(to);
      let own = made.libs.get(to);
      if (!own) {
        own = new Library(ANISOTROPY);
        made.libs.set(to, own);
      }
      made.preparing = null;
      // the riddle of the hall's bridge is the one the state keeps, before the hall is drawn from it (a bridge that was built stands, with its record, and the hall is lighter at once)
      if (live.current.onBurrow && keep(riddle.bridge) !== keep(bridgeOf(live.current.state))) move(bridgeOf(live.current.state), null);
      // (and so is the chest on its ledge, open or shut)
      if (live.current.onBurrowChest) riddle.chest = burrowChestOpen(live.current.state);
      // (made a little in each free moment while the screen of the passage stands, as a room of the castle is)
      await made.stage.ready(to, own, made.map.seen().renderer);
      made.stage.show(asRoom(under), own);
      made.stage.room?.setLayers(ALL_LAYERS, false);
      made.stage.lead(made.driver);
      // the boards of the hall's bridge are where the riddle has them (one left on the shoulder lies where it lay at first)
      made.under = under;
      settle();
      place = burrowPlace(under, RADIUS, to === BURROW_FIRST ? riddle.bridge : null, riddle.chest);
    } else {
      const module: RoomModule = await loadRoom(to);
      // each room is made with a library of its own, which is kept while the child is within two doors of it
      let own = made.libs.get(to);
      if (!own) {
        own = new Library(ANISOTROPY);
        made.libs.set(to, own);
      }
      // the room is made a little in each free moment while the screen of the passage stands (more of it in each while this waits), never in one long step
      made.preparing = null;
      await made.stage.ready(to, own, made.map.seen().renderer);
      made.stage.show(module, own);
      const scene = made.stage.room;
      const setting = settingOf(now.state, module.data);
      scene?.setLayers(setting.layers, false);
      // every door is told (one that begins open has a wall in its place until the room it leads to is built), and every link of a sign (what is drawn with it is there with that room)
      for (const [id, shut] of shutWays(module.data, now.state, setting.sealed)) scene?.setSealed(id, shut);
      // (the camera of a room is the walk's, led to the dragon while it is stroked or fed in the nest)
      made.stage.lead(made.near);
      place = roomPlace(module, layerList(setting.layers), now.state);
    }
    const arrival = () => {
      arrive(made.session, place, by, now.reducedMotion);
      made.by = by;
      made.stood = null;
      // the body of the hero is in the scene that is shown: the room's, or the world's (through its guest), with the colours as that scene takes them
      (to === "world" ? made.heroGuest.object : made.stage.scene).add(made.hero.object, made.map.probe);
      // the small map: the scene shown is another, and its picture is counted anew
      made.map.forget();
      made.shot = null;
      made.mapAge = MAP_LATEST;
      made.hero.setRaw(to !== "world");
      // the place the walk begins in has come: a walk that is continued stands at the very point it was left at
      if (!made.began) {
        if (to === begin.current.place) putBack(made.session, begin.current.at);
        made.began = true;
      }
      tellReady(made);
      // the rooms that are farther than two doors from here let go of their textures
      for (const far of farRooms(made.libs.keys(), to)) {
        made.libs.get(far)?.dispose();
        made.libs.delete(far);
      }
      // a passage of cubes: the place come to is in the world now, and its first frame is made into the blocks that are put together
      if (made.travelling) link.arrive();
    };
    if (made.session.place.id === to && to === "world") {
      // the world is shown already: nothing has to switch, the child is put at the door at once
      arrival();
    } else {
      made.arrival = arrival;
      setCurrent(to);
    }
    now.onWhere?.({ place: to, x: place.spawns[by]?.x ?? 0, z: place.spawns[by]?.z ?? 0, by });
  }, [tellReady, link]);

  useEffect(() => {
    go.current = show;
  }, [show]);

  /* the world has switched to the place that was brought: the child comes out of the paired door */
  useEffect(() => {
    const made = held.current;
    if (!made?.arrival) return;
    const arrival = made.arrival;
    made.arrival = null;
    arrival();
  }, [current]);

  /* a walk that begins in a room is brought there at once */
  useEffect(() => {
    if (!rt || (start.place === "world" && start.by === NEAREST_FIRST)) return;
    let gone = false;
    Promise.resolve().then(() => {
      if (!gone) void show(rt, start.place, start.by);
    });
    return () => {
      gone = true;
    };
    // the beginning is read once, when the pieces are made
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rt]);

  /* a travel (the map): the child is brought to the new beginning as through a door, in the walk that is made, and the page is told again when it is there */
  const travelled = useRef(travel);
  useEffect(() => {
    if (travel === travelled.current) return;
    travelled.current = travel;
    begin.current = start;
    const made = held.current;
    // pieces not made yet read the new beginning when they are made
    if (!made) return;
    made.told = false;
    link.setReady(false);
    const s = made.session;
    const to = start;
    // the place falls apart into its blocks first (the point of the atlas names its own simulation); the hero is taken on once it is in blocks
    const goes = (then: () => void) => {
      const point = to.at ? `atlas:${Math.round(to.at.x)}:${Math.round(to.at.z)}` : `atlas:${to.place}:${to.by}`;
      // a passage going already is not broken by a second one: that press is not heard
      if (made.travelling) return;
      if (!cubesNow.current || !departFrom(made, link, "far", point, to.tint ?? tintOf(to.place, to.at), live.current.reducedMotion, travelHeard.current, then)) then();
    };
    if (start.place !== "world" && start.place === s.place.id) {
      // the room the child is in: it is put at the door asked for, nothing is brought
      goes(() => {
        arrive(s, s.place, to.by, live.current.reducedMotion);
        made.by = to.by;
        live.current.onWhere?.({ place: to.place, x: s.walker.x, z: s.walker.z, by: to.by });
        tellReady(made);
        if (made.travelling) link.arrive();
      });
      return;
    }
    goes(() => {
      made.began = false;
      void show(made, to.place, to.by);
    });
    // only a new number travels; the beginning is read with it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [travel]);

  /* ---------- the state of the castle changes: the parts, the layers, the seals, and the child is moved out of what came ---------- */
  useEffect(() => {
    if (!rt) return;
    const s = rt.session;
    // the first telling, just after the pieces were made from this very state in the world: there is nothing new (the world's place was made a moment ago)
    if (s.place === rt.world.place && rt.world.picture === picture && rt.world.state === state) return;
    const parts = [...state.built, ...state.annexes];
    rt.site.setBuilt(parts, false);
    rt.castle.setBuilt(parts, false);
    rt.food.built(parts);
    // the small map shows the place as it is now: what was built, opened or let go of is counted into its picture again
    held.current?.map.changed();
    if (s.place.id === "world") {
      retarget(s, worldFor(rt, picture, state), NEAREST_FIRST);
      return;
    }
    // a place of the burrow is no part of the castle: its state changes nothing there
    if (isBurrow(s.place.id)) return;
    const module = rt.stage.room;
    if (!module) return;
    const setting = settingOf(state, module.data);
    module.setLayers(setting.layers, !reducedMotion);
    for (const [id, shut] of shutWays(module.data, state, setting.sealed)) module.setSealed(id, shut);
    void loadRoom(module.data.id).then((m) => retarget(s, roomPlace(m, layerList(setting.layers), state), Object.keys(s.place.spawns)[0]));
  }, [rt, state, picture, reducedMotion]);

  /* the village's houses are what the windows show */
  useEffect(() => {
    rt?.surround.setWorld({ picture, annexes: state.annexes });
  }, [rt, picture, state.annexes]);

  /* ---------- what is pressed on the picture and on the panel ---------- */
  const tap = useCallback(
    (nx: number, ny: number) => {
      const made = held.current;
      if (!made) return;
      const s = made.session;
      const view = made.driver.pose();
      const hit = pick(s.place, s.walker, rayThrough(view.eye, view.yaw, view.pitch, view.fov, view.aspect, nx, ny));
      if (hit?.kind === "seat") {
        const seat = s.place.seats.find((x) => x.id === hit.id);
        if (seat) sitOn(s, seat);
      } else if (hit?.kind === "chest") live.current.onChest?.(s.place.id as RoomId);
      else if (hit?.kind === "sign") {
        const sign = s.place.signs?.find((x) => x.id === hit.id);
        if (sign && !pausedNow.current && !made.travelling) goBy(s, sign.door, live.current.reducedMotion);
      } else if (s.walker.sitting) standUp(s.walker);
    },
    [],
  );
  const sit = useCallback(() => {
    const made = held.current;
    if (!made) return;
    const w = made.session.walker;
    const seats = made.session.place.seats.filter((x) => Math.hypot(x.at[0] - w.x, x.at[2] - w.z) <= TOUCH);
    seats.sort((a, b) => Math.hypot(a.at[0] - w.x, a.at[2] - w.z) - Math.hypot(b.at[0] - w.x, b.at[2] - w.z));
    if (seats[0]) sitOn(made.session, seats[0]);
  }, []);
  const stand = useCallback(() => {
    if (held.current) standUp(held.current.session.walker);
  }, []);
  const open = useCallback(() => {
    const made = held.current;
    if (made && made.session.place.chests.length > 0) live.current.onChest?.(made.session.place.id as RoomId);
  }, []);

  const onPointer = useCallback((at: { nx: number; ny: number } | null) => {
    if (held.current) held.current.pointer = at;
  }, []);

  /* the one key of action: what it does now is found the same way the frame finds what to show for it */
  const act = useCallback(() => {
    const made = held.current;
    if (!made || pausedNow.current || made.travelling || aboveNow.current !== null) return;
    const s = made.session;
    const what = actOf(made, s, live.current.state.chests.includes(s.place.id as RoomId));
    // the hand is lifted to the thing (to an animal and to the dragon it is held out in its own way, below)
    const own = what?.kind === "pet" || what?.kind === "feed" || what?.kind === "dragon";
    if (what && what.kind !== "stand" && !own) made.hero.act();
    if (what?.kind === "stand") standUp(s.walker);
    // food is taken from the table or from a basket: one thing at a time
    else if (what?.kind === "food" && what.food) {
      const next = takeFood(made.hand, what.food);
      if (!next) return;
      made.hand = next;
      live.current.onHeard?.({ type: "pet", what: "take" });
    }
    // the dragon is stroked, or given the carrot in the hand: the hero turns to its head and lifts the hand to it, and the dragon looks at the hero
    else if (what?.kind === "dragon") {
      const dragon = dragonNear(made, s);
      if (!dragon) return;
      const w = s.walker;
      const head = dragon.inspect().headAt;
      w.facing = Math.atan2(head[0] - w.x, head[2] - w.z);
      made.close = dragonView(w, w.floor + liftOf(s), head, (x, z) => canStand(s.place.cells, x, z, w.floor));
      made.closePet = AT_DRAGON;
      const feeds = canFeed(made.hand);
      made.treat = beginTreat(feeds ? "feed" : "pet");
      if (feeds) made.hand = holdOut(made.hand, { who: "dragon" }) ?? made.hand;
      if (feeds) made.hero.offer(true);
      else made.hero.stroke(true);
      if (s.place.id === "world") dragon.watch(new THREE.Vector3(w.x, w.eye + liftOf(s), w.z));
    }
    // the animal is stroked: it stands, turns to the hero and is glad (world/pets.ts); the hero turns to it. food in the hand is held out: the animal eats what it likes, and sniffs the
    // other and turns away (and is stroked the next time)
    else if ((what?.kind === "pet" || what?.kind === "feed") && what.pet !== undefined) {
      const pet = made.pets.pets().find((p) => p.id === what.pet);
      if (pet) {
        const w = s.walker;
        w.facing = Math.atan2(pet.x - w.x, pet.z - w.z);
        // (the same animal stroked again while the camera is by it: the camera stays where it stands and does not go round)
        if (!made.close || made.closePet !== pet.id) made.close = closeUp(w, pet, w.floor + liftOf(s), w.yaw, (x, z) => canStand(s.place.cells, x, z, w.floor));
        made.closePet = pet.id;
        made.closeRest = 0;
      }
      const food = canFeed(made.hand);
      const did = food ? made.pets.offer(what.pet, food) : null;
      if (did === "eat" || did === "refuse") made.hero.offer();
      else made.hero.stroke();
      if (did === "eat") made.hand = holdOut(made.hand, { who: "pet", id: what.pet }) ?? made.hand;
      if (did === null) made.pets.stroke(what.pet);
    }
    else if (what?.kind === "sit" && what.seat) sitOn(s, what.seat);
    // the chest on the ledge of the burrow's hall: the hero turns to it, its lid is thrown back, and the place is made again with the lid standing behind it
    else if (what?.kind === "open" && s.place.id === BURROW_FIRST) {
      if (!made.under) return;
      const w = s.walker;
      w.facing = Math.atan2(CHEST.x - w.x, CHEST.z - w.z);
      riddle.chest = true;
      retarget(s, burrowPlace(made.under, RADIUS, riddle.bridge, riddle.chest), made.by);
      live.current.onBurrowChest?.();
    } else if (what?.kind === "open") live.current.onChest?.(s.place.id as RoomId);
    else if (what?.plank) {
      // a board of the hall's bridge is moved: the riddle becomes another, and the walking place is made again from it (the hero stays where it stands)
      const done = doPlank(riddle.bridge, what.plank);
      if (!done || !made.under) return;
      move(done.next, done.event);
      if (done.event !== "over") {
        retarget(s, burrowPlace(made.under, RADIUS, riddle.bridge, riddle.chest), made.by);
        live.current.onBurrow?.(riddle.bridge);
      }
    }
    // the way down into the burrow is no door of the grid: sparks fly out of the slit of the old stump, and the hero goes down by it
    else if (what?.kind === "go" && what.go?.to) {
      if (goTo(s, what.go.to, what.go.door, live.current.reducedMotion) && what.go.door === BURROW_WAY) made.site.stump.peek();
    } else if (what?.kind === "go" && what.go) goBy(s, what.go.door, live.current.reducedMotion);
    else if (what?.kind === "gate" && what.gate) {
      // the door is opened or shut: the grid under its leaf, the leaf that turns, and the doors that stay open when the world's place is made again
      const gate = s.place.gates?.find((g) => g.gate.id === what.gate?.id);
      if (!gate || !setGate(s.place.cells, gate, !gate.open, s.walker)) return;
      made.doors.set(gate.gate.id, gate.open);
      if (gate.open) made.open.add(gate.gate.id);
      else made.open.delete(gate.gate.id);
      live.current.onHeard?.(gate.open ? { type: "door", id: gate.gate.id } : { type: "door", id: gate.gate.id, closed: true });
    }
  }, []);

  const pose = useCallback((): WalkPose | null => {
    const made = held.current;
    if (!made || !made.began) return null;
    const w = made.session.walker;
    const stood = w.sitting?.from ?? w;
    // under the ground no place is kept yet: the one who was there when the walk was kept begins again above, where one comes out (at the old stump, at the mine)
    const under = made.session.place.id;
    const by = isBurrow(under) ? WAY_OF[under] : null;
    const up = by ? made.world.place.spawns[by] : undefined;
    if (by && up) return { place: "world", by, x: up.x, z: up.z, floor: up.floor, yaw: up.yaw, pitch: 0 };
    return { place: made.session.place.id, by: made.by, x: stood.x, z: stood.z, floor: stood.floor, yaw: w.yaw, pitch: w.pitch };
  }, []);

  /* where the hero is this moment, also under the ground (`pose` is the place that is kept) */
  const here = useCallback((): WalkPose | null => {
    const made = held.current;
    if (!made || !made.began) return null;
    const w = made.session.walker;
    return { place: made.session.place.id, by: made.by, x: w.x, z: w.z, floor: w.floor, yaw: w.yaw, pitch: w.pitch };
  }, []);

  /* development only: where the child is and the way to a point, for the bot and the sheets (hook.ts) */
  useEffect(() => {
    if (!rt || !import.meta.env.DEV) return;
    return installHook({ session: rt.session, busy: () => ({ travelling: rt.travelling, loading: rt.loading }), open: () => open(), libs: () => [...rt.libs.keys()], draws: () => rt.stage.room?.draws() ?? 0, camera: () => rt.driver.camera(), hero: () => rt.hero.object, look: (l) => rt.hero.setLook(l), bodies: () => rt.bodies, seen: () => rt.map.seen(), stump: () => rt.site.stump.state() });
  }, [rt, open]);

  /* development only: the cats and rabbits that are stroked, for the sheets (scripts/browser/pets.mjs) */
  useEffect(() => {
    if (!rt || !import.meta.env.DEV) return;
    const page = window as unknown as { __pets?: () => unknown; __villagers?: () => unknown; __petsShow?: (on: boolean) => void; __mapAgain?: () => void; __carrot?: { now(): unknown; give(food?: Food): void; behind(): void } };
    page.__pets = () => rt.pets.pets();
    page.__villagers = () => rt.villagers?.villagers() ?? [];
    // (the carrot of the walk, for scripts/browser/carrot.mjs: what is in the hand and what the dragon does; `give` puts a carrot into the hand where the hero is)
    // (and `behind` shows the hero from behind on a page that has no game to set the view)
    page.__carrot = { now: () => ({ hand: rt.hand, treat: rt.treat }), give: (food = "carrot") => void (rt.hand = takeFood(rt.hand, food) ?? rt.hand), behind: () => rt.controls.view("third") };
    // (they are taken out of the picture and put back, to count the calls to the screen that are theirs)
    page.__petsShow = (on) => {
      rt.pets.object.visible = on;
    };
    // (the picture of the small map is made anew, to see that the picture of the game does not change meanwhile: MAP=1 in scripts/browser/feel.mjs)
    page.__mapAgain = () => rt.map.changed();
    return () => {
      delete page.__mapAgain;
      delete page.__pets;
      delete page.__villagers;
      delete page.__petsShow;
      delete page.__carrot;
    };
  }, [rt]);

  const map = useMemo<WalkMap>(
    () => ({
      attach: (canvas) => rt?.map.attach(canvas),
      watch: (tell) => {
        rt?.watchers.add(tell);
        return () => void rt?.watchers.delete(tell);
      },
    }),
    [rt],
  );

  const guests = useMemo<readonly Guest[]>(() => (rt ? [rt.site, rt.castle, rt.keep, rt.heroGuest, rt.doors, rt.food, rt.pets, ...(rt.villagers ? [rt.villagers] : []), ...(rt.dragon ? [rt.dragon] : []), ...more] : NO_GUESTS), [rt, more]);
  // the camera of the world is the walk's, led over a plot while the child builds there (above.ts)
  const lead = rt ? rt.lead : null;
  // the world is made at once (its canvas, then the village in the next free moment: `split`), while the walk's own pieces are made in the free moments after it; the page covers it all
  // until the walk is ready (`onReady`). the canvas, the village, and the castle with the hero are steps of the page of their own, not one long one. the tree has one shape before the
  // pieces come and after, so the world is not made again when they come
  const inRoom = current !== "world";
  return (
    <>
      <World picture={picture} camera="village" animals="away" night={night} reducedMotion={reducedMotion || (paused && !alive)} guests={guests} driver={lead && !inRoom ? lead : null} stage={rt && inRoom ? rt.stage : null} label={label} split waits={rt === null} travel={link} />
      {rt ? <Overlay controls={rt.controls} onTap={tap} sitting={ui.sitting} canSit={ui.canSit} canOpen={ui.canOpen && inRoom} said={ui.said} go={ui.go} thick={ui.thick} cover={ui.cover} still={reducedMotion} onSit={sit} onStand={stand} onOpen={open} mark={ui.mark} onPointer={onPointer} label={label} act={ui.act} onAct={act} pose={pose} here={here} map={map} travel={ui.travel} /> : null}
    </>
  );
}
