import { useEffect, useMemo, useRef, useState } from "react";
import { World } from "@/world/World";
import type { Driver, Guest } from "@/world/guest";
import type { Picture } from "@/world/vocabulary";
import { dragonGuest, type DragonGuest, type Place } from "../dragon/guest";
import { Library } from "../kit/library";
import { forgetPainted } from "../kit/paint";
import { createRoomStage, type RoomStage } from "../kit/roomStage";
import type { RoomScene } from "../kit/realize";
import { castleOf } from "../outer/castle/assemble";
import { createOuterCastle, type OuterCastle } from "../outer/castle/castle";
import { DRAGON_PERCH, type PartId } from "../outer/castle/data";
import { focusOf, inWorld } from "../outer/castle/focus";
import { createSite, type Site } from "../outer/site/site";
import { loadRoom } from "../rooms/registry";
import type { RoomId } from "../ids";
import type { CastleState } from "../types";
import { lookKey, outerOf, type Look } from "./aim";
import { createDirector, type Director } from "./director";
import { framerOf, type Framer } from "./frame";
import { aimAtFoci, createFlyDriver, DRAGON_AIM, SITE_AIM, type Aim, type FlyDriver } from "./fly-view";
import { settingOf, withEffect, type Setting } from "./setting";

/**
 * the picture of the page of the castle: the village's world with, as guests, the site, the castle with as many parts built as the state says, and the dragon when its stage is built; and
 * for a room (a seal, a chest, finds) the room as the stage of the same world. the page tells it the state and where to look, and it shows the change as it happens: the parts of a step
 * grow one after the other with the camera turned to each, a room is shown as it was and then as it is. nothing here has a loop or a timer: the world's frames give the time, and with
 * less motion everything stands at once. it is made when the page is and let go of with it.
 */

const NO_PICTURE: Picture = [];
const ANISOTROPY = 4;
/** the seconds the camera has to arrive in a room before the change in it is shown, and the seconds it waits in a room it is already in */
const ARRIVE_SECONDS = 0.9;
const STAY_SECONDS = 0.3;
/** the half circle the dragon flies in by, in blocks, and the seed of its chances */
const COME_RADIUS = 40;
const DRAGON_SEED = 7;

/** the room the stage shows now with what of it is there (its layers, its seals), or null while a room is not shown: for a tool that checks what is in the picture */
export type RoomShown = { room: RoomId; layers: Setting["layers"]; sealed: Setting["sealed"] } | null;

export type BuildMade = { site: Site; castle: OuterCastle; director: Director; fly: FlyDriver; shown: () => RoomShown };

export type BuildViewProps = {
  picture?: Picture;
  state: CastleState;
  look: Look;
  night: boolean;
  /** less motion: nothing moves, the parts stand at once, and the picture is drawn once for each change */
  reducedMotion: boolean;
  /** the name of the picture for a screen reader */
  label?: string;
  /** whoever else leads the camera outside (the walk): it takes the place of the fly-round while it is given */
  lead?: Driver | null;
  /** told when the pieces of the picture are made, and with null when they are let go of, for a task that reaches into them */
  onMade?: (made: BuildMade | null) => void;
};

/** the dragon's two places in the world: the perch on the tower and the meadow at the east end of the wood, each with the way it faces */
function dragonPlaces(): { perch: Place; meadow: Place } {
  const perch = inWorld(DRAGON_PERCH.at);
  const meadow = inWorld(DRAGON_PERCH.meadow);
  // on the meadow it faces away from the tower
  return { perch: { at: perch, yaw: DRAGON_PERCH.yaw }, meadow: { at: meadow, yaw: Math.atan2(-(meadow[2] - perch[2]), meadow[0] - perch[0]) } };
}

/** the camera on the dragon when it sits on the meadow: close, from the side of the wood */
const MEADOW_RADIUS = 9;
const MEADOW_LIFT = 3;
/** the keeper of the camera's places for the castle's plan, made when the first part is looked at */
let framer: Framer | null = null;
const framing = (): Framer => (framer ??= framerOf(castleOf().plan, focusOf(castleOf().plan)));

const meadowAim = (): Aim => {
  const at = inWorld(DRAGON_PERCH.meadow);
  return { at: [at[0], at[1] + MEADOW_LIFT, at[2]], radius: MEADOW_RADIUS, dir: [0.5, 0.3, 0.8] };
};

export function BuildView({ picture = NO_PICTURE, state, look, night, reducedMotion, label, lead = null, onMade }: BuildViewProps) {
  const [made, setMade] = useState<BuildMade | null>(null);
  const [dragon, setDragon] = useState<DragonGuest | null>(null);
  const [rooms, setRooms] = useState<{ lib: Library; stage: RoomStage } | null>(null);
  const [shown, setShown] = useState<RoomId | null>(null);
  const [failed, setFailed] = useState<readonly RoomId[]>([]);
  const roomsHeld = useRef<{ lib: Library; stage: RoomStage } | null>(null);
  const roomShown = useRef<RoomShown>(null);
  // whether the parts have been shown once, and whether the last change of them was built before the eyes (the dragon comes from afar then, and sits at once otherwise)
  const shownOnce = useRef(false);
  const grew = useRef(false);

  // a room that has no drawing yet is seen from outside, as the castle part that makes it
  const effective: Look = look.kind === "room" && failed.includes(look.room) ? { kind: "outer", parts: outerOf(look.room) } : look;
  const effectiveKey = lookKey(effective);
  const parts = useMemo<PartId[]>(() => [...state.built, ...state.annexes], [state.built, state.annexes]);
  const wantsMeadow = state.dragonAt === "meadow";

  /* ---------- the pieces of the outside, made with the view and let go of with it ---------- */
  useEffect(() => {
    let gone = false;
    const site = createSite();
    const castle = createOuterCastle();
    const director = createDirector(castle, site);
    const fly = createFlyDriver(SITE_AIM);
    // handed to the page after the effect has run, not within it: a view that is let go of at once never shows it
    Promise.resolve().then(() => {
      if (gone) return;
      const pieces = { site, castle, director, fly, shown: () => roomShown.current };
      setMade(pieces);
      onMade?.(pieces);
    });
    return () => {
      gone = true;
      director.dispose();
      site.dispose();
      castle.dispose();
      forgetPainted();
      setMade(null);
      onMade?.(null);
    };
  }, [onMade]);

  /* ---------- the camera outside: turned to what the look says, and to each part as it begins to grow ---------- */
  useEffect(() => {
    if (!made) return;
    const { castle, fly, director } = made;
    // the camera is turned to the parts that were just built, and keeps to a place where they are whole in the frame and not hidden by what stands (frame.ts); `standing` is what stands
    const aimAt = (list: readonly PartId[], standing: readonly PartId[]) => {
      const foci = list.flatMap((id) => castle.focus(id) ?? []);
      return aimAtFoci(foci, foci.length > 0 ? framing().keep(list, standing) : undefined) ?? (list.includes("dragon") ? (wantsMeadow ? meadowAim() : DRAGON_AIM) : SITE_AIM);
    };
    director.onPart((part, grows) => {
      if (grows) fly.aim(aimAt([part], castle.built()), reducedMotion);
    });
    // a step of several parts is seen part by part while it grows; when the last has grown the camera takes in all that the step built, as the look is turned to them
    director.onSettled(() => {
      if (effective.kind === "outer" && effective.parts.length > 1) fly.aim(aimAt(effective.parts, castle.built()), reducedMotion);
    });
    if (effective.kind === "site") fly.aim(SITE_AIM, reducedMotion);
    else if (effective.kind === "outer") fly.aim(aimAt(effective.parts, parts), reducedMotion);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the look is read through its key
  }, [made, effectiveKey, reducedMotion, wantsMeadow]);

  /* ---------- the parts that stand: built one after the other when the look is on them, at once otherwise ---------- */
  useEffect(() => {
    if (!made) return;
    // what stands when the picture is first shown (the state the child has kept) stands at once; only what changes after that is built before the eyes
    const grows = !reducedMotion && effective.kind === "outer" && shownOnce.current;
    shownOnce.current = true;
    grew.current = grows;
    made.director.show(parts, grows);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the look is read through its key
  }, [made, parts, reducedMotion, effectiveKey]);

  /* ---------- the dragon: it comes with its stage, sits on the perch, and flies to the meadow and back as the state says ---------- */
  const built = state.built.includes("dragon");
  useEffect(() => {
    if (!made) return;
    let gone = false;
    // the guest is handed to the page after the effect has run, not within it
    Promise.resolve().then(() => {
      if (gone) return;
      // the guest that goes is let go of when it is replaced (below)
      if (!built) return setDragon(null);
      const places = dragonPlaces();
      const make = (where: "away" | "meadow" | "perch") => dragonGuest({ perch: places.perch, meadow: places.meadow, scale: DRAGON_PERCH.scale, where, seed: DRAGON_SEED });
      if (!dragon) {
        // it comes with its stage, from afar, when the look is on it, and is there at once otherwise
        const arrives = !reducedMotion && grew.current && effective.kind === "outer" && effective.parts.includes("dragon");
        const guest = make(arrives ? "away" : wantsMeadow ? "meadow" : "perch");
        guest.watch(null);
        if (arrives) guest.come({ radius: COME_RADIUS, side: 1 });
        return setDragon(guest);
      }
      const where = dragon.where();
      if (where === "away" || (where === "meadow") === wantsMeadow) return;
      // with less motion nothing flies: the dragon is made again where it is to be
      if (reducedMotion) setDragon(make(wantsMeadow ? "meadow" : "perch"));
      else dragon.fly();
    });
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the dragon is read when the state asks for a change
  }, [made, built, wantsMeadow, reducedMotion]);
  useEffect(
    () => () => {
      dragon?.dispose();
    },
    [dragon],
  );

  /* ---------- the room, as the stage of the world ---------- */
  useEffect(() => {
    if (effective.kind !== "room" || rooms) return;
    let gone = false;
    // the stage is made when the first room is asked for, and handed to the page after the effect has run
    Promise.resolve().then(() => {
      if (gone) return;
      const lib = new Library(ANISOTROPY);
      setRooms({ lib, stage: createRoomStage(lib) });
    });
    return () => {
      gone = true;
    };
  }, [effective.kind, rooms]);

  useEffect(() => {
    roomsHeld.current = rooms;
  }, [rooms]);
  useEffect(
    () => () => {
      roomsHeld.current?.stage.dispose();
      roomsHeld.current?.lib.dispose();
      forgetPainted();
    },
    [],
  );

  useEffect(() => {
    if (effective.kind !== "room") roomShown.current = null;
  }, [effective.kind]);

  useEffect(() => {
    if (effective.kind !== "room" || !rooms || !made) return;
    const { stage } = rooms;
    const where = effective;
    let gone = false;
    loadRoom(where.room).then(
      (module) => {
        if (gone) return;
        const same = stage.room?.data.id === where.room;
        const scene: RoomScene = same && stage.room ? stage.room : stage.show(module);
        const after = settingOf(state, scene.data);
        // the room as it was before an item that is done, and as it is before an item that is taken back
        const before = withEffect(after, where.effect, !where.adds);
        const set = (setting: Setting, animate: boolean) => {
          roomShown.current = { room: where.room, layers: setting.layers, sealed: setting.sealed };
          scene.setLayers(setting.layers, animate);
          for (const door of scene.data.doors) if (door.sealed) scene.setSealed(door.id, setting.sealed[door.id] ?? true);
        };
        set(before, false);
        stage.goToView(where.view, same && !reducedMotion);
        setShown(where.room);
        const change = () => {
          if (stage.room === scene) set(after, !reducedMotion);
        };
        if (reducedMotion) change();
        else made.director.after(same ? STAY_SECONDS : ARRIVE_SECONDS, change);
      },
      () => setFailed((list) => [...list, where.room]),
    );
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the look is read through its key
  }, [made, rooms, effectiveKey, state, reducedMotion]);

  // the world reads the ground of its guests when they are handed to it: the castle's ground is empty until a part is built, and the site's is always there
  const anyBuilt = parts.length > 0;
  // the list is a new one each time the parts change, though the guests are the same: the world draws the picture again when it is handed a list, which with less motion is the only
  // thing that makes it draw a change that moved nothing of its own
  const guests = useMemo<readonly Guest[]>(() => {
    void parts;
    if (!made) return [];
    return [made.site, ...(anyBuilt ? [made.castle] : []), made.director, ...(built && dragon ? [dragon] : [])];
  }, [made, anyBuilt, dragon, built, parts]);

  // a room that is being brought in is shown when it is there; the one before it stays in the meantime
  const inRoom = effective.kind === "room" && rooms !== null && shown !== null;
  const driver = inRoom ? null : (lead ?? made?.fly ?? null);
  return <World picture={picture} camera="village" night={night} reducedMotion={reducedMotion} guests={guests} driver={driver} stage={inRoom ? rooms.stage : null} label={label} />;
}
