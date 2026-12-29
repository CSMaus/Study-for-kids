import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { World } from "@/world/World";
import { CameraControlContext } from "@/world/cameraContext";
import type { Driver, Guest } from "@/world/guest";
import { createBuildCue, type BuildCue, type CueBox } from "@/world/buildCue";
import { GROUND_TOP, type Picture, type Vec3 } from "@/world/vocabulary";
import { dragonGuest, type DragonGuest, type Place } from "../dragon/guest";
import { Library } from "../kit/library";
import { forgetPainted } from "../kit/paint";
import { inPieces } from "../kit/pieces";
import type { Steps } from "../kit/reach";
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
import { signOpen } from "../walk/access";
import { lookKey, type Look } from "./aim";
import { buildAim, CASTLE_BUILD_AIM, groundAt, HIGH, inSight, outerLimits, partAt, WORLD_AIM, rayOf, revealAim, roomLimits, roomView, wholeAim, type Chosen } from "./chosen";
import { createDirector, type Director } from "./director";
import { createEditorCamera, type CameraState, type EditorCamera } from "./editor-camera";
import { cornersOf, framerOf, outOfFrame, seenShare, type Framer, type Pose } from "./frame";
import { aimAtFoci, createFlyDriver, DRAGON_AIM, FIELD, SITE_AIM, type Aim, type FlyDriver } from "./fly-view";
import { attachOrbitInput, type InputAxis } from "./orbit-input";
import { settingOf, withEffect, type Setting } from "./setting";
import { createGlow, type Glow } from "./view-glow";

/**
 * the picture of the page of the castle: the village's world with, as guests, the site, the castle with as many parts built as the state says, and the dragon when its stage is built; and
 * for a room the room as the stage of the same world. the page tells it the state, what was done last (the look), whether the castle is seen from outside or a room from inside, and what
 * is chosen; it shows the change as it happens: the parts of a step grow one after the other with the camera turned to each, a room is shown as it was and then as it is.
 *
 * the camera is the player's (editor-camera.ts): it is turned, shifted and brought nearer by the mouse, the fingers and the keys (orbit-input.ts), outside and in a room alike. the picture
 * leads it only to show something that was just asked for (a part that is built, the whole castle, a part chosen that is out of sight), and whatever the player does takes it back.
 * nothing here has a loop or a timer: the world's frames give the time, and with less motion everything stands at once. it is made when the page is and let go of with it.
 */

const NO_PICTURE: Picture = [];
const ANISOTROPY = 4;
/** the seconds the camera has to arrive in a room before the change in it is shown, and the seconds it waits in a room it is already in */
const ARRIVE_SECONDS = 0.9;
const STAY_SECONDS = 0.3;
/** the half circle the dragon flies in by, in blocks, and the seed of its chances */
const COME_RADIUS = 40;
const DRAGON_SEED = 7;
/** the planes of the camera outside (the fly-round's own) and in a room (the room's own), and the field of a room on a wide screen */
const OUTER_PLANES = { near: 0.5, far: 600 } as const;
const ROOM_PLANES = { near: 0.2, far: 700 } as const;
const ROOM_FIELD = 45;
/** the place the sparks of the call fly to where the blocks are not known: a thing of a room, and the dragon on its perch, in blocks */
const ROOM_CUE: Vec3 = [2.6, 2, 2.6];
const DRAGON_CUE: Vec3 = [7, 5, 7];

/** the room the stage shows now with what of it is there (its layers, its seals), or null while a room is not shown: for a tool that checks what is in the picture */
export type RoomShown = { room: RoomId; layers: Setting["layers"]; sealed: Setting["sealed"] } | null;

/** what the view shows now, for a tool that checks it: the side, the room, the choice and its glow, the camera, and whether the camera outside is clear of the blocks with the castle in the frame */
export type ViewShown = {
  side: "outside" | "inside";
  room: RoomId | null;
  chosen: Chosen | null;
  glow: { parts: readonly PartId[]; level: number };
  camera: CameraState;
  /** outside only: the camera is inside a block that stands; how far out of the frame the farthest corner of the castle is (1 is the edge); the share of the castle's marks the eye sees */
  blocked: boolean;
  framed: number;
  seen: number;
};

export type BuildMade = { site: Site; castle: OuterCastle; director: Director; fly: FlyDriver; glow: Glow; camera: EditorCamera; roomCamera: EditorCamera; cue: BuildCue; roomCue: BuildCue; cueGuest: Guest; shown: () => RoomShown; view: () => ViewShown };

export type BuildViewProps = {
  picture?: Picture;
  state: CastleState;
  /** what was done last and is to be shown (a step that is built, a chest that is opened); the whole castle when nothing was done since the view was opened */
  look: Look;
  /** the room that is seen from inside, or null: the castle from outside */
  inside?: RoomId | null;
  /** what the player chose: it glows for a moment outside, and the camera turns to it when it is out of sight; a new number of `chosenAt` chooses it anew */
  chosen?: Chosen | null;
  chosenAt?: number;
  /** each new number brings the camera back: to the whole castle outside, to the main view of the room inside */
  home?: number;
  night: boolean;
  /** less motion: nothing moves, the parts stand at once, and the picture is drawn once for each change */
  reducedMotion: boolean;
  /** the name of the picture for a screen reader */
  label?: string;
  /** whoever else leads the camera outside (the walk): it takes the place of the player's camera while it is given */
  lead?: Driver | null;
  /** the axis a key moves the camera along (the page binds keys to actions); left out, the keys do not move it */
  axisOf?: (code: string) => { axis: InputAxis; sign: number } | null;
  /** the view from above of the game: with nothing done yet it shows the whole world, the village and the castle, and not the castle alone */
  world?: boolean;
  /** the camera was set on the step before it is built (the game's dialogue of building): the parts grow in that one view, and the camera does not go to each in turn */
  steady?: boolean;
  /** each new number lights up the place the look is on, which is about to be built (world/cue.ts) */
  cueAt?: number;
  /** a part of the castle was pressed in the picture */
  onPick?: (part: PartId) => void;
  /** the ground was pressed in the picture, away from the parts of the castle: the point of the world */
  onGround?: (x: number, z: number) => void;
  /** the room asked for has no drawing: the page goes back outside */
  onNoRoom?: (room: RoomId) => void;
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

/** what the page says now, read by what is made once (the hands of the camera, the tool that checks the picture) */
type Live = { inside: RoomId | null; chosen: Chosen | null; parts: readonly PartId[]; axisOf: NonNullable<BuildViewProps["axisOf"]> | null; onPick: BuildViewProps["onPick"]; onGround: BuildViewProps["onGround"] };

export function BuildView({ picture = NO_PICTURE, state, look, inside = null, chosen = null, chosenAt = 0, home = 0, night, reducedMotion, label, lead = null, axisOf, world = false, steady = false, cueAt = 0, onPick, onGround, onNoRoom, onMade }: BuildViewProps) {
  const [made, setMade] = useState<BuildMade | null>(null);
  const [dragon, setDragon] = useState<DragonGuest | null>(null);
  const [rooms, setRooms] = useState<{ lib: Library; stage: RoomStage } | null>(null);
  const [shown, setShown] = useState<RoomId | null>(null);
  const roomsHeld = useRef<{ lib: Library; stage: RoomStage } | null>(null);
  const roomShown = useRef<RoomShown>(null);
  const probe = useRef<HTMLSpanElement>(null);
  // whether the parts have been shown once, and whether the last change of them was built before the eyes (the dragon comes from afar then, and sits at once otherwise)
  const shownOnce = useRef(false);
  const grew = useRef(false);
  // the look whose change in a room has been shown: it is shown once, and not again each time the room is come back to
  const played = useRef("");

  const key = lookKey(look);
  const parts = useMemo<PartId[]>(() => [...state.built, ...state.annexes], [state.built, state.annexes]);
  const wantsMeadow = state.dragonAt === "meadow";
  // a room that is left is not the one shown any more: the next one is waited for, and not shown as the one before
  if (inside === null && shown !== null) setShown(null);

  const live = useRef<Live>({ inside: null, chosen: null, parts: [], axisOf: null, onPick: undefined, onGround: undefined });
  useEffect(() => {
    live.current = { inside: inside !== null && shown !== null ? shown : null, chosen, parts, axisOf: axisOf ?? null, onPick, onGround };
  });

  /* ---------- the pieces of the outside, made with the view and let go of with it ---------- */
  useEffect(() => {
    let gone = false;
    // made a piece at a time in the page's free moments (kit/pieces.ts), not in one long step: the site, the castle, then the rest; a passage of cubes waits in its whirl meanwhile
    const held: { site: Site | null; castle: OuterCastle | null; director: Director | null; glow: Glow | null; cues: readonly BuildCue[] } = { site: null, castle: null, director: null, glow: null, cues: [] };
    function* steps(): Steps<void> {
      held.site = createSite();
      yield;
      held.castle = createOuterCastle();
      yield;
      held.director = createDirector(held.castle, held.site);
      yield;
      held.glow = createGlow(castleOf().plan.pieces);
    }
    void inPieces(steps(), () => gone).then(() => {
      if (gone || !held.site || !held.castle || !held.director || !held.glow) return;
      hand(held.site, held.castle, held.director, held.glow);
    });
    const hand = (site: Site, castle: OuterCastle, director: Director, glow: Glow) => {
    const fly = createFlyDriver(SITE_AIM);
    const camera = createEditorCamera({ limits: outerLimits(), near: OUTER_PLANES.near, far: OUTER_PLANES.far, fov: FIELD, high: HIGH });
    const roomCamera = createEditorCamera({ limits: outerLimits(), near: ROOM_PLANES.near, far: ROOM_PLANES.far, fov: ROOM_FIELD, fixed: false });
    camera.lead(fly);
    const view = (): ViewShown => {
      const now = live.current;
      const at = now.inside ? roomCamera.state() : camera.state();
      const keep = framing().keep(now.parts, now.parts);
      const pose = camera.pose();
      const outside = !now.inside && pose !== null && now.parts.length > 0;
      return {
        side: now.inside ? "inside" : "outside",
        room: now.inside,
        chosen: now.chosen,
        glow: glow.shown(),
        camera: at,
        blocked: outside ? keep.inside(pose.position) : false,
        framed: outside ? Math.max(0, ...cornersOf(keep.show).map((corner) => outOfFrame(corner, pose, at.aspect))) : 0,
        // the marks are the castle's own, and the castle hides them: a camera shut in a tower sees next to none
        seen: outside ? seenShare(pose.position, { ...keep, hides: keep.inside }) : 1,
      };
    };
    // handed to the page once all is made, after the effect has run: a view that is let go of at once never shows it
    const cue = createBuildCue();
    const roomCue = createBuildCue(true);
    held.cues = [cue, roomCue];
    const cueGuest: Guest = { id: "castle-cue", object: cue.object, footprints: [], advance: (tick) => cue.advance(tick.dt, tick.still), dispose: cue.dispose };
    const pieces = { site, castle, director, fly, glow, camera, roomCamera, cue, roomCue, cueGuest, shown: () => roomShown.current, view };
    setMade(pieces);
    onMade?.(pieces);
    };
    return () => {
      gone = true;
      held.director?.dispose();
      held.site?.dispose();
      held.castle?.dispose();
      held.glow?.dispose();
      held.cues.forEach((cue) => cue.dispose());
      forgetPainted();
      setMade(null);
      onMade?.(null);
    };
  }, [onMade]);

  /* ---------- the hands of the camera: the mouse, the fingers and the keys move the camera that is on the screen ---------- */
  useEffect(() => {
    const surface = probe.current?.parentElement;
    if (!made || !surface) return;
    const active = () => (live.current.inside ? made.roomCamera : made.camera);
    return attachOrbitInput({
      surface,
      apply: (command, at) => {
        // outside the camera comes nearer to what is under the pointer, so from over the whole world any place of it is one turn of the wheel away
        const pose = !live.current.inside && at && command.kind === "zoom" && command.by < 1 ? made.camera.pose() : null;
        const ground = pose && at ? groundAt(rayOf(pose, at.x, at.y, at.aspect, FIELD)) : null;
        active().apply(ground && command.kind === "zoom" ? { ...command, to: [ground[0], GROUND_TOP, ground[1]] } : command);
      },
      hold: (way) => {
        made.camera.hold(null);
        made.roomCamera.hold(null);
        active().hold(way);
      },
      axisOf: (code) => live.current.axisOf?.(code) ?? null,
      onTap: (x, y, aspect) => {
        const pose = made.camera.pose();
        if (live.current.inside || !pose) return;
        const ray = rayOf(pose, x, y, aspect, FIELD);
        const part = partAt(castleOf().plan.pieces, made.castle.built(), ray);
        if (part) return void live.current.onPick?.(part);
        // nothing of the castle is under the press: the page is told the point of the ground (a site of the village, the ground of the castle)
        const ground = groundAt(ray);
        if (ground) live.current.onGround?.(ground[0], ground[1]);
      },
    });
  }, [made]);

  /** the camera outside is sent to an aim: it glides there from where the player left it, led by the fly-round until the player moves it again */
  const lastAim = useRef<Aim | null>(null);
  const flyTo = (pieces: BuildMade, aim: Aim, now: boolean) => {
    lastAim.current = aim;
    const at = pieces.camera.pose();
    if (at) pieces.fly.stand(at);
    pieces.fly.aim(aim, now);
    pieces.camera.lead(pieces.fly);
  };
  /** the place of a room the camera was last sent to (the change of an item), or null: the main view of the room */
  const lastRoomView = useRef<Pose | null>(null);
  /** the whole castle that stands, from outside: all of it in the frame, the camera outside every block */
  const whole = (list: readonly PartId[], castle: OuterCastle): Aim => {
    if (world) return WORLD_AIM;
    const foci = list.flatMap((id) => castle.focus(id) ?? []);
    return wholeAim(foci, foci.length > 0 ? framing().keep(list, list) : undefined);
  };

  /* ---------- the camera outside: turned to what the look says, and to each part as it begins to grow ---------- */
  // the whole castle is looked at anew when what stands changes under that look (the record of the child is read after the page is drawn)
  const wholeKey = look.kind === "whole" ? parts.join() : "";
  useEffect(() => {
    if (!made) return;
    const { castle, director } = made;
    // the camera is turned to the parts that were just built, and keeps to a place where they are whole in the frame and not hidden by what stands (frame.ts); `standing` is what stands
    const aimAt = (list: readonly PartId[], standing: readonly PartId[]) => {
      const foci = list.flatMap((id) => castle.focus(id) ?? []);
      return aimAtFoci(foci, foci.length > 0 ? framing().keep(list, standing) : undefined) ?? (list.includes("dragon") ? (wantsMeadow ? meadowAim() : DRAGON_AIM) : SITE_AIM);
    };
    director.onPart((part, grows) => {
      if (grows && !steady) flyTo(made, aimAt([part], castle.built()), reducedMotion);
    });
    // a step of several parts is seen part by part while it grows; when the last has grown the camera takes in all that the step built, as the look is turned to them
    director.onSettled(() => {
      if (look.kind === "outer" && look.parts.length > 1 && !steady) flyTo(made, aimAt(look.parts, castle.built()), reducedMotion);
    });
    // in the view from above a step of building is seen from over the castle: the camera moves a little to the parts it builds, never out over the whole world nor far out for a wide part
    if (world && look.kind === "site") flyTo(made, CASTLE_BUILD_AIM, reducedMotion);
    else if (world && look.kind === "outer") flyTo(made, buildAim(aimAt(look.parts, parts)), reducedMotion);
    else if (look.kind === "site") flyTo(made, SITE_AIM, reducedMotion);
    else if (look.kind === "whole") flyTo(made, whole(parts, castle), reducedMotion);
    else if (look.kind === "outer") flyTo(made, aimAt(look.parts, parts), reducedMotion);
    // a look into a room leaves the camera outside where it is
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the look is read through its key
  }, [made, key, wholeKey, reducedMotion, wantsMeadow, steady, world]);

  // the camera is kept out of the blocks that stand
  useEffect(() => {
    if (!made) return;
    made.camera.setLimits(outerLimits(parts.length > 0 ? framing().keep(parts, parts).inside : undefined));
  }, [made, parts]);

  /* ---------- "the view as it was": the whole castle outside, the main view of the room inside ---------- */
  // the button of the camera's panel that brings the view back (WorldFrame) asks for the same as the page's own number
  const { recall, onMoved } = useContext(CameraControlContext);
  // and it is shown while the player has moved the camera that is on the screen: the one of the outside, or the one of the room
  const indoors = inside !== null && shown !== null;
  useEffect(() => {
    if (!made || !onMoved) return;
    const tell = () => onMoved((indoors ? made.roomCamera : made.camera).state().moved);
    made.camera.onMoved(tell);
    made.roomCamera.onMoved(tell);
    tell();
    return () => {
      made.camera.onMoved(() => {});
      made.roomCamera.onMoved(() => {});
      onMoved(false);
    };
  }, [made, indoors, onMoved]);
  const homeWas = useRef({ home, recall });
  useEffect(() => {
    const was = homeWas.current;
    if (!made || (was.home === home && was.recall === recall)) return;
    homeWas.current = { home, recall };
    const room = roomsHeld.current?.stage.room;
    // the player's own button brings the camera to where it was before it was moved: the place that is being built, or the world when nothing is
    const back = was.recall !== recall;
    if (live.current.inside && room) made.roomCamera.glideTo((back ? lastRoomView.current : null) ?? roomView(room.data.views.main, made.camera.state().aspect), reducedMotion);
    else flyTo(made, (back ? lastAim.current : null) ?? whole(parts, made.castle), reducedMotion);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the numbers alone ask for it
  }, [made, home, recall]);

  /* ---------- what is chosen glows for a moment, and the camera turns to it only when it is out of sight ---------- */
  const chosenWas = useRef(chosenAt);
  useEffect(() => {
    if (!made) return;
    const fresh = chosenWas.current !== chosenAt;
    chosenWas.current = chosenAt;
    if (!chosen || inside !== null) {
      made.glow.show([]);
      return;
    }
    if (!fresh) return;
    const standing = chosen.parts.filter((id) => parts.includes(id));
    made.glow.show(standing);
    const foci = standing.flatMap((id) => made.castle.focus(id) ?? []);
    const at = made.camera.pose();
    if (foci.length === 0 || !at) return;
    const keep = framing().keep(standing, parts);
    const aspect = made.camera.state().aspect;
    if (inSight(at, aspect, keep)) return;
    const aim = revealAim(at, aspect, foci, keep);
    if (aim) flyTo(made, aim, reducedMotion);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a choice is made by its number
  }, [made, chosenAt, chosen === null, inside]);

  /* ---------- the parts that stand: built one after the other when the look is on them, at once otherwise ---------- */
  useEffect(() => {
    if (!made) return;
    // what stands when the picture is first shown (the state the child has kept) stands at once; only what changes after that is built before the eyes
    const grows = !reducedMotion && look.kind === "outer" && inside === null && shownOnce.current;
    shownOnce.current = true;
    grew.current = grows;
    made.director.show(parts, grows);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the look is read through its key
  }, [made, parts, reducedMotion, key]);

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
        const arrives = !reducedMotion && grew.current && look.kind === "outer" && look.parts.includes("dragon");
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
  const wantsRoom = inside !== null;
  useEffect(() => {
    if (!wantsRoom || rooms || !made) return;
    let gone = false;
    // the stage is made when the first room is asked for, and handed to the page after the effect has run
    Promise.resolve().then(() => {
      if (gone) return;
      const lib = new Library(ANISOTROPY);
      const stage = createRoomStage(lib);
      // the camera of a room is the player's, in the place of the stage's own controls; the wall on the side of the camera still hides, as in the preview of the rooms
      // (the world's guests stand while a room is shown, so what waits for its moment there and the sparks of the call are given the time of the room's own frame)
      stage.lead({
        frame(tick, aspect) {
          made.director.advance(tick);
          made.roomCue.advance(tick.dt, tick.still);
          return made.roomCamera.frame(tick, aspect);
        },
      });
      stage.setCut(true);
      // a picture that stands (less motion) is drawn again when the camera is moved
      made.roomCamera.onChange(() => stage.setCut(true));
      setRooms({ lib, stage });
    });
    return () => {
      gone = true;
    };
  }, [wantsRoom, rooms, made]);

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
    if (inside === null) roomShown.current = null;
  }, [inside]);

  useEffect(() => {
    if (inside === null || !rooms || !made) return;
    const { stage } = rooms;
    const room = inside;
    // the change of the look is shown when the look is into this room, and once. a look that came before its change was done (the camera sent to the place before the task is asked) is
    // another one from the look after it: the change itself is then still to be shown
    const setNow = JSON.stringify([state.chests, state.finds, state.unsealed]);
    const lookNow = `${key}|${setNow}`;
    const shows = look.kind === "room" && look.room === room && played.current !== lookNow ? look : null;
    let gone = false;
    loadRoom(room).then(
      (module) => {
        if (gone) return;
        const same = stage.room?.data.id === room;
        const scene: RoomScene = same && stage.room ? stage.room : stage.show(module);
        const after = settingOf(state, scene.data);
        // the room as it was before an item that is done, and as it is before an item that is taken back
        const before = shows ? withEffect(after, shows.effect, !shows.adds) : after;
        const set = (setting: Setting, animate: boolean) => {
          roomShown.current = { room, layers: setting.layers, sealed: setting.sealed };
          scene.setLayers(setting.layers, animate);
          for (const door of scene.data.doors) if (door.sealed) scene.setSealed(door.id, setting.sealed[door.id] ?? true);
          // what is drawn with a sign (the statuette of the dragon on its pedestal) is there with the room the sign leads to, as in the walk
          for (const sign of scene.data.signs ?? []) scene.setSealed(sign.door, !signOpen(sign, scene.data.id, state));
        };
        set(before, false);
        made.roomCamera.setLimits(roomLimits(scene.data));
        // a room that is come into is seen whole, as its main view has it; the change of an item is gone to
        if (shows || !same) lastRoomView.current = shows?.view ?? null;
        if (shows) made.roomCamera.glideTo(shows.view, !same || reducedMotion);
        else if (!same) made.roomCamera.glideTo(roomView(scene.data.views.main, made.camera.state().aspect), true);
        stage.setCut(true);
        setShown(room);
        if (!shows) return;
        played.current = lookNow;
        const change = () => {
          if (stage.room === scene) set(after, !reducedMotion);
        };
        if (reducedMotion) change();
        else made.director.after(same ? STAY_SECONDS : ARRIVE_SECONDS, change);
      },
      () => onNoRoom?.(room),
    );
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the look is read through its key
  }, [made, rooms, inside, key, state, reducedMotion]);

  /* ---------- the call before the building: the place the look is on lights up and gathers sparks, and a moment later the page builds there ---------- */
  const cueWas = useRef(cueAt);
  useEffect(() => {
    // (the first room is waited for: its stage is made when it is asked for)
    if (!made || cueWas.current === cueAt || (look.kind === "room" && !roomsHeld.current)) return;
    cueWas.current = cueAt;
    if (look.kind === "room") {
      // the blocks of a room's new thing are not known here: the sparks fly to where the camera looks
      const [x, y, z] = look.view.target;
      roomsHeld.current?.stage.scene.add(made.roomCue.object);
      made.roomCue.show([{ at: [x, y, z], size: ROOM_CUE }], false);
    } else if (look.kind === "outer") {
      const fresh = look.parts.filter((id) => !parts.includes(id));
      const boxes = castleOf().plan.pieces.filter((p) => fresh.includes(p.part)).map((p): CueBox => ({ at: inWorld([p.at[0], p.at[1] + p.size[1] / 2, p.at[2]]), size: [p.size[0], p.size[1], p.size[2]] }));
      // the dragon has no blocks of the castle: its perch is lit
      if (boxes.length > 0) made.cue.show(boxes);
      else made.cue.show([{ at: inWorld(DRAGON_PERCH.at), size: DRAGON_CUE }], false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the call is made by its number, at the look of that moment
  }, [made, cueAt, rooms]);
  // what was lit with less motion goes out when the step stands
  useEffect(() => {
    if (!made || !reducedMotion) return;
    return () => made.cue.show([]);
  }, [made, reducedMotion, parts]);

  // the world reads the ground of its guests when they are handed to it: the castle's ground is empty until a part is built, and the site's is always there
  const anyBuilt = parts.length > 0;
  // the list is a new one each time the parts change or a part is chosen, though the guests are the same: the world draws the picture again when it is handed a list, which with less motion
  // is the only thing that makes it draw a change that moved nothing of its own
  const guests = useMemo<readonly Guest[]>(() => {
    void parts;
    void chosenAt;
    if (!made) return [];
    return [made.site, ...(anyBuilt ? [made.castle, made.glow] : []), made.director, made.cueGuest,...(built && dragon ? [dragon] : [])];
  }, [made, anyBuilt, dragon, built, parts, chosenAt]);

  // a room that is being brought in is shown when it is there; the castle stays in the meantime
  const inRoom = inside !== null && rooms !== null && shown !== null;
  const driver = inRoom ? null : (lead ?? made?.camera ?? null);
  return (
    <>
      <World picture={picture} camera="village" night={night} reducedMotion={reducedMotion} guests={guests} driver={driver} stage={inRoom ? rooms.stage : null} label={label} />
      {/* the place of the world is found from here: the hands of the camera listen on it */}
      <span ref={probe} hidden />
    </>
  );
}
