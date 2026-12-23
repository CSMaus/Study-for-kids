import type * as THREE from "three";
import type { Picture } from "@/world/vocabulary";
import { dragonGuest, type DragonGuest, type Place as DragonPlace } from "../dragon/guest";
import { inPieces, type Pace } from "../kit/pieces";
import type { Steps } from "../kit/reach";
import { DRAGON_PERCH } from "../outer/castle/data";
import { inWorld } from "../outer/castle/focus";
import type { CastleState, Seat } from "../types";
import type { Gate } from "./gates";
import type { Place } from "./place";
import { worldPlaceSteps } from "./world";

/**
 * what the walk outside needs before it begins, made ahead: while the main menu is shown the world's walking place (its grid, some 200 ms of work) and the dragon (some 90 ms with the
 * bounds of its meshes) are made in the free moments of the page (`prepareWalk`), and the walk begun then from the same village and castle takes them made, or hurries what is left of
 * them (`takeWalk`), so the loading screen does not wait for them. one set is held ahead at most; the walk that uses it says so (`claimWalk`) and it is no longer held then (the grid is the
 * walk's, the doors of the houses change it). this is the one thing of the walk kept between two makings of its view, and it is no value of a frame.
 */

/** what the world's place is made from */
export type WorldFrom = { picture: Picture; state: CastleState; gates: readonly Gate[]; seats: readonly Seat[] };
/** what is made: the place, and the dragon when it is built */
export type Made = { place: Promise<Place>; dragon: Promise<DragonGuest | null> };

const DRAGON_SEED = 7;

type Ahead = Made & { key: string; places: Pace; dragons: Pace; stop: () => void; claimed: boolean };

/** the set held ahead (an object kept, so that the file keeps no variable of its own) */
const held: { ahead: Ahead | null } = { ahead: null };

const keyOf = (from: WorldFrom): string => JSON.stringify([from.picture, from.state, from.gates, from.seats]);

/** where the dragon perches and where its meadow is, in the world */
export function dragonPlaces(): { perch: DragonPlace; meadow: DragonPlace } {
  const perch = inWorld(DRAGON_PERCH.at);
  const meadow = inWorld(DRAGON_PERCH.meadow);
  return { perch: { at: perch, yaw: DRAGON_PERCH.yaw }, meadow: { at: meadow, yaw: Math.atan2(-(meadow[2] - perch[2]), meadow[0] - perch[0]) } };
}

/**
 * the bounds of the meshes bent by joints under a thing (the dragon), counted as three.js counts them when it first draws them (`SkinnedMesh.computeBoundingSphere`, with the joints as
 * they stand then: three.js counted them point by point in the first frame drawn, some 40 ms of it), one mesh to a piece; a mesh that has its bounds already is left as it is
 */
function* skinBounds(root: THREE.Object3D): Steps<void> {
  const meshes: THREE.SkinnedMesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh);
  });
  for (const mesh of meshes) {
    yield;
    if (mesh.boundingSphere !== null) continue;
    mesh.updateWorldMatrix(true, false);
    mesh.skeleton.update();
    mesh.computeBoundingSphere();
  }
}

/** the dragon of the world when it is built, in pieces: made, then the bounds of its meshes. a making that is called off lets the dragon go */
function* dragonSteps(state: CastleState): Steps<DragonGuest | null> {
  if (!state.built.includes("dragon")) return null;
  const places = dragonPlaces();
  const dragon = dragonGuest({ perch: places.perch, meadow: places.meadow, scale: DRAGON_PERCH.scale, where: state.dragonAt === "meadow" ? "meadow" : "perch", seed: DRAGON_SEED });
  dragon.watch(null);
  let whole = false;
  try {
    yield* skinBounds(dragon.object);
    whole = true;
    return dragon;
  } finally {
    if (!whole) dragon.dispose();
  }
}

/** the place and the dragon in pieces, each at its pace; the doors of the houses all shut, as the walk begins with them */
const making = (from: WorldFrom, gone: () => boolean, places: Pace, dragons: Pace): Made => ({
  place: inPieces(worldPlaceSteps({ picture: from.picture, state: from.state, gates: from.gates, open: new Set<string>(), seats: from.seats }), gone, places),
  dragon: inPieces(dragonSteps(from.state), gone, dragons),
});

/** begins to make them ahead; asked again with the same, nothing is done; with something else, the making begins anew (and a dragon made for the old is let go of) */
export function prepareWalk(from: WorldFrom): void {
  const key = keyOf(from);
  if (held.ahead?.key === key) return;
  held.ahead?.stop();
  const flag = { gone: false };
  const places: Pace = { perMs: null, hurry: false };
  const dragons: Pace = { perMs: null, hurry: false };
  const made = making(from, () => flag.gone, places, dragons);
  const ahead: Ahead = {
    ...made,
    key,
    places,
    dragons,
    claimed: false,
    stop: () => {
      flag.gone = true;
      void made.dragon.then((dragon) => {
        if (!ahead.claimed) dragon?.dispose();
      });
    },
  };
  held.ahead = ahead;
}

/**
 * the place and the dragon: the ones made ahead from the same, with their making hurried (`own` false: they are not the walk's until it claims them); else they are begun now, hurried
 * (`own` true). `gone` ends a making begun here
 */
export function takeWalk(from: WorldFrom, gone: () => boolean): Made & { own: boolean } {
  const ahead = held.ahead;
  if (ahead && ahead.key === keyOf(from)) {
    ahead.places.hurry = true;
    // a piece of the dragon is one of its meshes: one to a step of the page
    ahead.dragons.perMs = 0;
    ahead.dragons.hurry = true;
    return { place: ahead.place, dragon: ahead.dragon, own: false };
  }
  return { ...making(from, gone, { perMs: null, hurry: true }, { perMs: 0, hurry: true }), own: true };
}

/** the walk uses this place now: when it is the one made ahead, the set is the walk's and no longer held */
export function claimWalk(place: Place): void {
  const ahead = held.ahead;
  if (!ahead) return;
  void ahead.place.then((made) => {
    if (made !== place || held.ahead !== ahead) return;
    ahead.claimed = true;
    held.ahead = null;
  });
}
