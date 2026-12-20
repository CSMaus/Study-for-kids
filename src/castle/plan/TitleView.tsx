import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { World } from "@/world/World";
import type { Driver, Guest } from "@/world/guest";
import type { Picture } from "@/world/vocabulary";
import { dragonGuest, type DragonGuest } from "../dragon/guest";
import { forgetPainted } from "../kit/paint";
import { createOuterCastle, type OuterCastle } from "../outer/castle/castle";
import { DRAGON_PERCH } from "../outer/castle/data";
import { inWorld } from "../outer/castle/focus";
import { createSite, type Site } from "../outer/site/site";
import { swayAt, TITLE, TITLE_LENS, TITLE_PARTS, titlePose, type TitleFrame } from "./title";

/**
 * the picture behind the start screen of the game (title.ts): the village's world with the castle built whole and the dragon on its tower, seen from the one place of the title through
 * its lens. nobody moves this camera: it sways a little by the world's own time and stands with less motion. it has no loop and no timer; it is made when the start screen is and let go
 * of with it, before the walk makes a world of its own.
 */

const NO_PICTURE: Picture = [];
const DRAGON_SEED = 7;
/** the frames of the world drawn with the castle in them before the picture is said to be there */
const FRAMES_READY = 2;

export type TitleViewProps = {
  picture?: Picture;
  night: boolean;
  /** less motion: the camera stands and nothing moves */
  reducedMotion: boolean;
  /** the window the picture is in and the strip that is clear above the book (title.ts) */
  frame: TitleFrame;
  /** the castle is on the screen */
  onReady?: () => void;
};

type Made = { site: Site; castle: OuterCastle; dragon: DragonGuest };

export function TitleView({ picture = NO_PICTURE, night, reducedMotion, frame, onReady }: TitleViewProps) {
  const [made, setMade] = useState<Made | null>(null);
  const live = useRef({ frame, onReady, drawn: 0 });
  useEffect(() => {
    live.current.frame = frame;
    live.current.onReady = onReady;
  });

  useEffect(() => {
    let gone = false;
    const site = createSite();
    const castle = createOuterCastle();
    castle.setBuilt(TITLE_PARTS, false);
    site.setBuilt(TITLE_PARTS, false);
    // it sits where a dragon guest sits when it is told nothing else: on its perch
    const dragon = dragonGuest({ perch: { at: inWorld(DRAGON_PERCH.at), yaw: DRAGON_PERCH.yaw }, meadow: { at: inWorld(DRAGON_PERCH.meadow), yaw: 0 }, scale: DRAGON_PERCH.scale, seed: DRAGON_SEED });
    // the dragon looks at whoever looks at the picture
    dragon.watch(new THREE.Vector3(...titlePose(live.current.frame).position));
    // handed to the page after the effect has run, not within it: a view that is let go of at once never shows it
    Promise.resolve().then(() => {
      if (!gone) setMade({ site, castle, dragon });
    });
    return () => {
      gone = true;
      site.dispose();
      castle.dispose();
      dragon.dispose();
      forgetPainted();
      setMade(null);
    };
  }, []);

  const guests = useMemo<readonly Guest[]>(() => (made ? [made.site, made.castle, made.dragon] : []), [made]);
  // the camera of the title: its place is counted each frame from the window as it is now and from the world's time
  const driver = useMemo<Driver | null>(() => {
    if (!made) return null;
    return {
      frame(tick, aspect) {
        const now = live.current;
        const window = now.frame.width > 0 && now.frame.height > 0 ? now.frame : { width: aspect, height: 1, clear: 0 };
        const pose = titlePose(window, tick.still ? 0 : swayAt(tick.time));
        if (now.drawn <= FRAMES_READY && ++now.drawn === FRAMES_READY) now.onReady?.();
        return { position: pose.position, target: pose.target, near: TITLE.planes.near, far: TITLE.planes.far, fov: TITLE.field, moving: !tick.still };
      },
    };
  }, [made]);

  return <World picture={picture} camera="village" night={night} reducedMotion={reducedMotion} guests={guests} driver={driver} lens={TITLE_LENS} />;
}
