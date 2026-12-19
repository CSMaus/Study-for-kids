import { useEffect, useState } from "react";
import { World } from "@/world/World";
import type { Driver, Guest } from "@/world/guest";
import { Library } from "../kit/library";
import { forgetPainted } from "../kit/paint";
import { createRoomStage, type RoomStage } from "../kit/roomStage";
import { loadRoom } from "../rooms/registry";
import { nestDragon, releaseNestDragon } from "../rooms/nest/build-live";
import { VIEW_NAMES } from "../types";
import { dragonGuest, type DragonGuest } from "./guest";
import type { RunHow } from "./dragon";
import { CIRCLE_RADIUS, ROUND_VIEWS, WIDE_FOV, roundView, wideLift, type PageMode, type PageView, type RoundView } from "./page";
import { STAND_PLACE, standGuest } from "./stand";
import type { StateName } from "./states";

/**
 * the dragon on the page of development: the nest with the dragon in it as a stage of the world's one loop (the sheets of the states, the fire and the flights over
 * the edge), or the world with the dragon as a guest on a stand, flying between the tower and the meadow. what to show is told by the page: the state, the second
 * of it to hold the dragon at, the camera, the evening, whether the picture is still. nothing here has a loop or a clock of its own.
 */

const NO_PICTURE: never[] = [];
const ANISOTROPY = 4;
/** the middle of the dragon's body, in the units of its body, from the place it stands at */
const MIDDLE: readonly [number, number, number] = [-3, 3, 0];
const SCALE_AT_STAND = 0.36;
/** the planes and the angle of the wide view of the nest, and of the camera of the flights in the world: the dragon is far from the camera, and all of its way is in one picture */
const WIDE_NEAR = 1;
const WIDE_FAR = 1200;
/** the camera of the flights in the world: south of the stand, at the height of the middle of the way, looking at the middle of it; the tower (14 high, 4 across at 0, -4), the climb over it, and the meadow (14, 12) are in the picture on a wide page and on a tall one */
const WORLD_DRIVER: Driver = { frame: () => ({ position: [8, 18, 62], target: [8, 14, 5], near: 1, far: 600, fov: 50, moving: false }) };

export type DragonViewProps = {
  mode: PageMode;
  state: StateName | "auto";
  /** the state the dragon rests in before `state`, to show the change from its beginning */
  from?: StateName;
  t?: number;
  /** let the change run in the time of the frames, from the second `t` (0 when left out), instead of holding it */
  play?: boolean;
  /** in the world: the flight from the meadow to the tower */
  back?: boolean;
  view: PageView;
  evening: boolean;
  reducedMotion: boolean;
  /** a number that grows each time the page asks for a flight in the world */
  fly: number;
  label?: string;
};

const isRound = (v: PageView): v is RoundView => (ROUND_VIEWS as readonly string[]).includes(v);

export function DragonView({ mode, state, from, t, play = false, back = false, view, evening, reducedMotion, fly, label }: DragonViewProps) {
  return mode === "world" ? (
    <InWorld evening={evening} reducedMotion={reducedMotion} fly={fly} back={back} play={play} {...(t !== undefined ? { t } : {})} label={label} />
  ) : (
    <InNest state={state} {...(from ? { from } : {})} {...(t !== undefined ? { t } : {})} play={play} view={view} evening={evening} reducedMotion={reducedMotion} label={label} />
  );
}

/** the flights are shown from their beginning (leaving, the way in straight, the way in by a half circle): asked for with no second, they run in the time of the frames */
const FLIGHTS: readonly StateName[] = ["leave", "arrive", "circle"];

function InNest({ state, from, t, play = false, view, evening, reducedMotion, label }: Omit<DragonViewProps, "mode" | "fly" | "back">) {
  const [stage, setStage] = useState<RoomStage | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    let gone = false;
    const lib = new Library(ANISOTROPY);
    const made = createRoomStage(lib);
    Promise.resolve().then(() => {
      if (!gone) setStage(made);
    });
    return () => {
      gone = true;
      made.dispose();
      releaseNestDragon();
      lib.dispose();
      forgetPainted();
      setStage(null);
      setShown(false);
    };
  }, []);

  useEffect(() => {
    if (!stage) return;
    let gone = false;
    loadRoom("nest").then((module) => {
      if (gone) return;
      stage.show(module);
      setShown(true);
    });
    return () => {
      gone = true;
    };
  }, [stage]);

  // the state and the camera are set together: a sheet of a moment is the dragon held at it and the camera round where it is
  useEffect(() => {
    if (!stage || !shown) return;
    const dragon = nestDragon();
    if (!dragon) return;
    dragon.release();
    if (state === "auto") dragon.set("auto");
    else if (t !== undefined || from || play || FLIGHTS.includes(state)) {
      const how: RunHow = { ...(from ? { from } : {}), ...(state === "circle" ? { circle: { radius: CIRCLE_RADIUS, side: 1 as const } } : {}) };
      // a held second is a sheet; a change asked for with no second, or with `play`, is let run from its beginning
      if (t !== undefined && !play) dragon.jump(state, t, how);
      else dragon.play(state, t ?? 0, how);
    } else dragon.set(state);
    if (isRound(view)) {
      const p = dragon.root.position;
      const round = roundView(view, [p.x + MIDDLE[0], p.y + MIDDLE[1], p.z + MIDDLE[2]]);
      // the wide view is farther from its target than the controls of the room allow (140), so a driver holds it: the camera stands where it is put and the controls rest
      if (view === "wide") stage.lead({ frame: (_tick, aspect) => ({ position: [round.position[0], round.position[1] * wideLift(aspect), round.position[2]], target: round.target, near: WIDE_NEAR, far: WIDE_FAR, fov: WIDE_FOV, moving: false }) });
      else {
        stage.lead(null);
        stage.goToView(round, false);
      }
    } else if ((VIEW_NAMES as readonly string[]).includes(view)) {
      stage.lead(null);
      stage.goTo(view, false);
    }
    stage.setSpin(false);
  }, [stage, shown, state, from, t, play, view]);

  if (!stage) return null;
  return <World picture={NO_PICTURE} camera="lesson" night={evening} reducedMotion={reducedMotion} stage={stage} animals="lineup" label={label} />;
}

function InWorld({ evening, reducedMotion, fly, t, play = false, back = false, label }: Pick<DragonViewProps, "evening" | "reducedMotion" | "fly" | "t" | "play" | "back" | "label">) {
  const [made, setMade] = useState<{ guest: DragonGuest; guests: readonly Guest[] } | null>(null);
  // the guests are made with the view and let go with it (the development build mounts a view twice)
  useEffect(() => {
    const guest = dragonGuest({ perch: STAND_PLACE.perch, meadow: STAND_PLACE.meadow, scale: SCALE_AT_STAND });
    const stand = standGuest();
    let gone = false;
    Promise.resolve().then(() => {
      if (!gone) setMade({ guest, guests: [stand, guest] });
    });
    return () => {
      gone = true;
      guest.dispose();
      stand.dispose();
      setMade(null);
    };
  }, []);
  const guest = made?.guest;
  useEffect(() => {
    if (fly > 0) guest?.fly();
  }, [fly, guest]);
  // a flight shown from its beginning: held at the second `t`, or let run from there (from the meadow to the tower with `back`)
  useEffect(() => {
    if (!guest || (t === undefined && !play)) return;
    guest.show(back ? "meadow" : "perch", t ?? 0, t !== undefined && !play);
  }, [guest, t, play, back]);
  if (!made) return null;
  // the village camera is the widest the world has: it holds the stand's tower and the meadow in one picture, so a flight between them is seen whole
  return <World picture={NO_PICTURE} camera="village" night={evening} reducedMotion={reducedMotion} guests={made.guests} animals="lineup" driver={WORLD_DRIVER} label={label} />;
}
