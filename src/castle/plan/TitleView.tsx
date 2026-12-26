import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { World } from "@/world/World";
import type { Driver, Guest } from "@/world/guest";
import type { Picture } from "@/world/vocabulary";
import { dragonGuest, type DragonGuest } from "../dragon/guest";
import { warmRig } from "../dragon/model";
import { forgetPainted } from "../kit/paint";
import { castleOf } from "../outer/castle/assemble";
import { createOuterCastle, type OuterCastle } from "../outer/castle/castle";
import { DRAGON_PERCH, type Vec3 } from "../outer/castle/data";
import { inWorld } from "../outer/castle/focus";
import { sitePlan } from "../outer/site/scatter";
import { createSite, type Site } from "../outer/site/site";
import { atFirstMoment, swayAt, TITLE, TITLE_LENS, TITLE_PARTS, titlePose, type TitleFrame } from "./title";

/**
 * the picture behind the start screen of the game (title.ts): the village's world with the castle built whole and the dragon on its tower, seen from the one place of the title through
 * its lens. nobody moves this camera: it sways a little by the world's own time and stands with less motion. it has no loop and no timer; it is made when the start screen is and let go
 * of with it, before the walk makes a world of its own.
 *
 * the picture begins at one known moment: until it is let go (`held`) and until it has been copied (`onPicture`), the world's time stands at its start, the camera has not swayed and the
 * dragon, the castle and the site are in the pose of their first moment. a copy is therefore always of that moment, and a picture made behind a copy of an earlier visit, held, is the
 * same picture: when it is let go it moves on from there, so the copy can give way to it with no jump. the page may give it its free moments (`paced`): then the world is made a piece
 * at a time in them and its shaders are made ahead, so that making it never holds the page up for long.
 */

const NO_PICTURE: Picture = [];
const DRAGON_SEED = 7;
/** the frames of the world drawn with the castle in them before the picture is said to be there */
const FRAMES_READY = 2;
/** how near to day (0) or night (1) the light is to be for the picture to be copied: the light eases between them, and a copy taken on the way would keep a dusk */
const NIGHT_EDGE = 0.001;

/**
 * the free moments of the page: `run` is called in each with `more`, which tells whether the moment has time left, and gives back true while it has more to do. the function given back
 * calls it off. the castle keeps no clock of its own, so the page counts the moments
 */
export type Pacer = (run: (more: () => boolean) => boolean) => () => void;

export type TitleViewProps = {
  picture?: Picture;
  night: boolean;
  /** less motion: the camera stands and nothing moves */
  reducedMotion: boolean;
  /** the window the picture is in and the strip that is clear above the book (title.ts) */
  frame: TitleFrame;
  /** the castle is on the screen */
  onReady?: () => void;
  /**
   * the picture is whole on the canvas (the night has come to its light) at its first moment: called once, right after that frame's drawing and before the browser shows it, while the
   * canvas still holds the picture, so it can be copied (CastleBackdrop keeps it to show the next time without waiting for the world). left out, nothing is asked
   */
  onPicture?: (canvas: HTMLCanvasElement) => void;
  /** the picture stands at its first moment, behind a copy of it, until the page lets it go */
  held?: boolean;
  /** the free moments of the page, in which the world is made a piece at a time; left out, it is made at once */
  paced?: Pacer;
};

/** the parts made, and the same as the world's guests, told the first moment while the picture stands at it */
type Made = { site: Site; castle: OuterCastle; dragon: DragonGuest; guests: readonly Guest[] };
type Parts = { site?: Site; castle?: OuterCastle; dragon?: DragonGuest };

/** how far the making of the picture has come: nothing shown, the village, the village with the castle and the dragon */
type Stage = "none" | "village" | "whole";

/** the world of the title made a piece at a time: the dragon's model, the site, the castle, the dragon; the page may pause after any piece */
function* titleSteps(parts: Parts, watchFrom: () => Vec3): Generator<void, void, void> {
  yield* warmRig(false);
  const plan = sitePlan();
  yield;
  parts.site = createSite(plan);
  yield;
  parts.site.setBuilt(TITLE_PARTS, false);
  yield;
  const shape = castleOf();
  yield;
  parts.castle = createOuterCastle(shape);
  yield;
  parts.castle.setBuilt(TITLE_PARTS, false);
  yield;
  // it sits where a dragon guest sits when it is told nothing else: on its perch
  parts.dragon = dragonGuest({ perch: { at: inWorld(DRAGON_PERCH.at), yaw: DRAGON_PERCH.yaw }, meadow: { at: inWorld(DRAGON_PERCH.meadow), yaw: 0 }, scale: DRAGON_PERCH.scale, seed: DRAGON_SEED });
  // the dragon looks at whoever looks at the picture
  parts.dragon.watch(new THREE.Vector3(...watchFrom()));
  yield;
  // the balls round the meshes of its body, one mesh a step: else the first drawing of the picture counts them from every corner moved by its bones, a task of some 50 ms (26.12.2026)
  yield* parts.dragon.boundsAhead();
}

export function TitleView({ picture = NO_PICTURE, night, reducedMotion, frame, onReady, onPicture, held = false, paced }: TitleViewProps) {
  const [made, setMade] = useState<Made | null>(null);
  const [stage, setStage] = useState<Stage>(paced ? "none" : "whole");
  const [copied, setCopied] = useState(false);
  // the picture stands at its first moment while it is held, and until it is copied when a copy is asked for
  const standing = held || (onPicture !== undefined && !copied);
  const live = useRef({ frame, onReady, onPicture, standing, reducedMotion, drawn: 0, whole: false, copied: false });
  const pacedFirst = useRef(paced);
  useEffect(() => {
    live.current.frame = frame;
    live.current.onReady = onReady;
    live.current.onPicture = onPicture;
    live.current.standing = standing;
    live.current.reducedMotion = reducedMotion;
  });

  useEffect(() => {
    let gone = false;
    const parts: Parts = {};
    const steps = titleSteps(parts, () => titlePose(live.current.frame).position);
    // handed to the page after the effect has run, not within it: a view that is let go of at once never shows it
    const hand = () =>
      Promise.resolve().then(() => {
        if (gone || !parts.site || !parts.castle || !parts.dragon) return;
        const standingNow = () => live.current.standing && !live.current.reducedMotion;
        const guests = [parts.site, parts.castle, parts.dragon].map((g) => atFirstMoment(g, standingNow));
        setMade({ site: parts.site, castle: parts.castle, dragon: parts.dragon, guests });
      });
    const pace = pacedFirst.current;
    let stop = () => {};
    if (pace) {
      // the village first, in a moment of its own, then the castle and the dragon in the next: each sets the world going with shaders to make ahead
      let left: Stage[] = ["village", "whole"];
      let building = true;
      stop = pace((more) => {
        if (gone) return false;
        if (building) {
          do {
            if (steps.next().done) {
              building = false;
              void hand();
              return true;
            }
          } while (more());
          return true;
        }
        const next = left[0];
        left = left.slice(1);
        if (next) setStage(next);
        return left.length > 0;
      });
    } else {
      while (!steps.next().done);
      void hand();
    }
    return () => {
      gone = true;
      stop();
      parts.site?.dispose();
      parts.castle?.dispose();
      parts.dragon?.dispose();
      forgetPainted();
      setMade(null);
    };
  }, []);

  const shown = made !== null && stage === "whole";  const guests = useMemo<readonly Guest[]>(() => (made && shown ? made.guests : []), [made, shown]);
  // the camera of the title: its place is counted each frame from the window as it is now and from the world's time, which stands at 0 while the picture stands at its first moment
  const driver = useMemo<Driver | null>(() => {
    if (!shown) return null;
    return {
      frame(tick, aspect) {
        const now = live.current;
        const window = now.frame.width > 0 && now.frame.height > 0 ? now.frame : { width: aspect, height: 1, clear: 0 };
        const pose = titlePose(window, tick.still ? 0 : swayAt(tick.time));
        if (now.drawn <= FRAMES_READY && ++now.drawn === FRAMES_READY) now.onReady?.();
        // the picture is whole when the castle has been on the screen and the light stands at day or at night, not on its way between them (the village of the title has no blocks that grow in)
        now.whole = now.drawn >= FRAMES_READY && (tick.night <= NIGHT_EDGE || tick.night >= 1 - NIGHT_EDGE);
        // a picture that stands is still drawn again until it has been copied: a frame that is not drawn cannot be copied
        const copying = now.onPicture !== undefined && !now.copied;
        return { position: pose.position, target: pose.target, near: TITLE.planes.near, far: TITLE.planes.far, fov: TITLE.field, moving: !tick.still || copying };
      },
      beforeDraw(renderer) {
        const now = live.current;
        if (now.copied || !now.whole || !now.onPicture) return;
        now.copied = true;
        const give = now.onPicture;
        // the drawing of this frame follows at once in the same task, and the browser shows it (and may clear the canvas) only after the task: a microtask runs between the two
        queueMicrotask(() => {
          give(renderer.domElement);
          setCopied(true);
        });
      },
    };
  }, [shown]);

  return (
    <World
      picture={stage === "none" ? NO_PICTURE : picture}
      camera="village"
      night={night}
      reducedMotion={reducedMotion || standing}
      guests={guests}
      driver={driver}
      lens={TITLE_LENS}
      warm={paced !== undefined}
    />
  );
}
