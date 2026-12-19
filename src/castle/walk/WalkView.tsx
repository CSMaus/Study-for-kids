import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentType } from "react";
import { World } from "@/world/World";
import type { Guest } from "@/world/guest";
import type { Picture } from "@/world/vocabulary";
import { dragonCapsules, inBody, pushOut } from "../dragon/bodies";
import { dragonGuest, type DragonGuest, type Place as DragonPlace } from "../dragon/guest";
import type { RoomId } from "../ids";
import { Library } from "../kit/library";
import { forgetPainted } from "../kit/paint";
import { createRoomStage, type RoomStage } from "../kit/roomStage";
import { createOuterCastle, type OuterCastle } from "../outer/castle/castle";
import { DRAGON_PERCH } from "../outer/castle/data";
import { inWorld } from "../outer/castle/focus";
import { createSite, type Site } from "../outer/site/site";
import { settingOf } from "../plan/setting";
import { loadRoom } from "../rooms/registry";
import type { CastleState, RoomModule } from "../types";
import { createSurround, type Surround } from "../surround/surround";
import { arrive, createSession, retarget, sitOn, type Session } from "./session";
import { controlsOf, createWalkDriver, newControl, type Control, type Controls, type WalkDriver } from "./driver";
import { keepAnimalsOff } from "./keep";
import { installHook } from "./hook";
import { farRooms } from "./memory";
import { markOf, pick, rayThrough } from "./pick";
import { roomPlace, layerList, type Place, type PlaceId } from "./place";
import { standUp } from "./walker";
import { EJECT_REACH, RADIUS, TOUCH } from "./tuning";
import { worldPlace } from "./world";

/**
 * the walk through the castle on the page: the village's world with the site, the castle and the dragon as guests, the child walking on foot, and the rooms as the stage of the same world. the
 * child goes from the village by the path and the bridge into the court and by the doors into the rooms (40-WALK.md, sections 2 to 4): a door fogs the screen, the next place is brought, the
 * child stands at the paired door. the state of the castle is the page's and comes in as a prop; a chest touched is told to the page, which changes the state. it starts no loop: the world's
 * frames move the child, through the driver.
 */

const NO_PICTURE: Picture = [];
const ANISOTROPY = 4;
const DRAGON_SEED = 7;
const NEAREST_FIRST = "village";
export type WalkWhere = { place: PlaceId; x: number; z: number };

/** what the walk gives the controls that lie over its picture (the castle may not import the app's components, so the page gives the walk the function that makes them) */
export type WalkOverlay = {
  controls: Controls;
  onTap: (nx: number, ny: number) => void;
  sitting: boolean;
  canSit: boolean;
  canOpen: boolean;
  /** the id of the line over the picture, or null */
  said: string | null;
  thick: boolean;
  still: boolean;
  onSit: () => void;
  onStand: () => void;
  onOpen: () => void;
  /** the light frame on the thing that can be touched under the pointer: its middle on the picture (-1 to 1 each way), half its side as a part of the picture's height, and the picture's proportion; or null */
  mark: Mark | null;
  /** where the pointer is on the picture (-1 to 1 each way), or null when it is not on it */
  onPointer: (at: { nx: number; ny: number } | null) => void;
  label?: string;
};

export type Mark = { nx: number; ny: number; half: number; aspect: number };

export type WalkViewProps = {
  /** the controls over the picture: the keys, the finger, the fog, the buttons */
  overlay: ComponentType<WalkOverlay>;
  picture?: Picture;
  state: CastleState;
  night: boolean;
  reducedMotion: boolean;
  /** where the walk begins: the place and the door one comes in by (the village by default) */
  start?: { place: PlaceId; by: string };
  /** a chest touched in a room */
  onChest?: (room: RoomId) => void;
  /** told where the child is, when it goes into another place and when the walk ends */
  onWhere?: (where: WalkWhere) => void;
  label?: string;
};

type Ui = { sitting: boolean; canSit: boolean; canOpen: boolean; said: string | null; thick: boolean; mark: Mark | null };
const NOTHING: Ui = { sitting: false, canSit: false, canOpen: false, said: null, thick: false, mark: null };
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
  surround: Surround;
  lib: Library;
  stage: RoomStage;
  dragon: DragonGuest | null;
  /** a place is being brought */
  loading: boolean;
  /** what is done when the world has switched to the place that was brought */
  arrival: (() => void) | null;
  /** the library of each room that was entered, kept while it is within two doors (memory.ts) */
  libs: Map<RoomId, Library>;
  /** where the pointer is on the picture, for the light frame */
  pointer: { nx: number; ny: number } | null;
};

function dragonPlaces(): { perch: DragonPlace; meadow: DragonPlace } {
  const perch = inWorld(DRAGON_PERCH.at);
  const meadow = inWorld(DRAGON_PERCH.meadow);
  return { perch: { at: perch, yaw: DRAGON_PERCH.yaw }, meadow: { at: meadow, yaw: Math.atan2(-(meadow[2] - perch[2]), meadow[0] - perch[0]) } };
}

/** the seat and the chest the child is within the touch of, if any */
function nearby(place: Place, s: Session): { seat: boolean; chest: boolean } {
  const w = s.walker;
  const near = (at: readonly [number, number, number]) => Math.hypot(at[0] - w.x, at[2] - w.z) <= TOUCH && Math.abs(at[1] - w.floor) <= TOUCH;
  return { seat: place.seats.some((x) => near(x.at)), chest: place.chests.some((c) => near(c.at)) };
}

/** what the driver tells the page each frame: a dragon on the meadow pushes the child out of its body, a door that was gone into brings its place, and what the buttons show */
function watch(made: Runtime, s: Session, bring: (made: Runtime, to: PlaceId, by: string) => Promise<void>, setUi: (change: (was: Ui) => Ui) => void): void {
  const dragon = made.dragon;
  if (dragon && s.place.id === "world" && dragon.where() === "meadow") {
    const bodies = dragonCapsules(dragon.dragon);
    if (inBody(bodies, s.walker.x, s.walker.z, RADIUS)) {
      const out = pushOut(bodies, s.walker.x, s.walker.z, RADIUS);
      if (Math.hypot(out.x - s.walker.x, out.z - s.walker.z) <= EJECT_REACH) {
        s.walker.x = out.x;
        s.walker.z = out.z;
      }
    }
  }
  if (s.phase === "wait" && s.going && !made.loading) {
    made.loading = true;
    const { to, door } = s.going;
    bring(made, to, to === "world" ? "entry" : door).finally(() => {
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
  const next: Ui = { sitting: s.walker.sitting !== null, canSit: near.seat, canOpen: near.chest, said: s.said?.id ?? null, thick: s.phase === "in" || s.phase === "wait", mark };
  setUi((was) => (was.sitting === next.sitting && was.canSit === next.canSit && was.canOpen === next.canOpen && was.said === next.said && was.thick === next.thick && sameMark(was.mark, next.mark) ? was : next));
}

export function WalkView({ overlay: Overlay, picture = NO_PICTURE, state, night, reducedMotion, start = { place: "world", by: NEAREST_FIRST }, onChest, onWhere, label }: WalkViewProps) {
  const [rt, setRt] = useState<Runtime | null>(null);
  const [current, setCurrent] = useState<PlaceId>("world");
  const [ui, setUi] = useState<Ui>(NOTHING);
  const live = useRef({ state, picture, reducedMotion, onChest, onWhere });
  const held = useRef<Runtime | null>(null);
  /** the call that brings a place, which the frame of the driver makes when a door was gone into (set below, once it is made) */
  const go = useRef<(made: Runtime, to: PlaceId, by: string) => Promise<void>>(async () => {});

  useEffect(() => {
    live.current = { state, picture, reducedMotion, onChest, onWhere };
  });

  /* ---------- the pieces, made with the view and let go of with it ---------- */
  useEffect(() => {
    let gone = false;
    Promise.resolve().then(() => {
      if (gone) return;
      const now = live.current;
      const parts = [...now.state.built, ...now.state.annexes];
      const site = createSite();
      const castle = createOuterCastle();
      site.setBuilt(parts, false);
      castle.setBuilt(parts, false);
      const lib = new Library(ANISOTROPY);
      const surround = createSurround(lib);
      const stage = createRoomStage(lib, surround.outlook);
      const control = newControl();
      const first = worldPlace({ picture: now.picture, state: now.state });
      const session = createSession(first, NEAREST_FIRST);
      let dragon: DragonGuest | null = null;
      if (now.state.built.includes("dragon")) {
        const places = dragonPlaces();
        dragon = dragonGuest({ perch: places.perch, meadow: places.meadow, scale: DRAGON_PERCH.scale, where: now.state.dragonAt === "meadow" ? "meadow" : "perch", seed: DRAGON_SEED });
        dragon.watch(null);
      }
      const made: Runtime = { site, castle, keep: keepAnimalsOff(), control, controls: controlsOf(control), session, driver: null as never, surround, lib, stage, dragon, loading: false, arrival: null, libs: new Map(), pointer: null };
      made.driver = createWalkDriver(session, control, (s) => watch(made, s, go.current, setUi));
      held.current = made;
      setRt(made);
    });
    return () => {
      gone = true;
      const made = held.current;
      held.current = null;
      if (!made) return;
      live.current.onWhere?.({ place: made.session.place.id, x: made.session.walker.x, z: made.session.walker.z });
      made.stage.lead(null);
      made.stage.dispose();
      for (const l of made.libs.values()) l.dispose();
      made.libs.clear();
      made.lib.dispose();
      made.surround.dispose();
      made.dragon?.dispose();
      made.site.dispose();
      made.castle.dispose();
      forgetPainted();
      setRt(null);
    };
    // the pieces are made once; what they are told after that comes in by `live`
  }, []);

  /** the child's place is shown by the world: the room as the world's stage, the world as its own */
  const show = useCallback(async (made: Runtime, to: PlaceId, by: string): Promise<void> => {
    const now = live.current;
    let place: Place;
    if (to === "world") {
      made.stage.lead(null);
      place = worldPlace({ picture: now.picture, state: now.state });
    } else {
      const module: RoomModule = await loadRoom(to);
      // each room is made with a library of its own, which is kept while the child is within two doors of it
      let own = made.libs.get(to);
      if (!own) {
        own = new Library(ANISOTROPY);
        made.libs.set(to, own);
      }
      made.stage.show(module, own);
      const scene = made.stage.room;
      const setting = settingOf(now.state, module.data);
      scene?.setLayers(setting.layers, false);
      for (const door of module.data.doors) if (door.sealed) scene?.setSealed(door.id, setting.sealed[door.id] ?? true);
      made.stage.lead(made.driver);
      place = roomPlace(module, layerList(setting.layers), now.state);
    }
    const arrival = () => {
      arrive(made.session, place, by, now.reducedMotion);
      // the rooms that are farther than two doors from here let go of their textures
      for (const far of farRooms(made.libs.keys(), to)) {
        made.libs.get(far)?.dispose();
        made.libs.delete(far);
      }
    };
    if (made.session.place.id === to && to === "world") {
      // the world is shown already: nothing has to switch, the child is put at the door at once
      arrival();
    } else {
      made.arrival = arrival;
      setCurrent(to);
    }
    now.onWhere?.({ place: to, x: place.spawns[by]?.x ?? 0, z: place.spawns[by]?.z ?? 0 });
  }, []);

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

  /* ---------- the state of the castle changes: the parts, the layers, the seals, and the child is moved out of what came ---------- */
  useEffect(() => {
    if (!rt) return;
    const parts = [...state.built, ...state.annexes];
    rt.site.setBuilt(parts, false);
    rt.castle.setBuilt(parts, false);
    const s = rt.session;
    if (s.place.id === "world") {
      retarget(s, worldPlace({ picture, state }), NEAREST_FIRST);
      return;
    }
    const module = rt.stage.room;
    if (!module) return;
    const setting = settingOf(state, module.data);
    module.setLayers(setting.layers, !reducedMotion);
    for (const door of module.data.doors) if (door.sealed) module.setSealed(door.id, setting.sealed[door.id] ?? true);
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
      else if (s.walker.sitting) standUp(s.walker);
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

  /* development only: where the child is and the way to a point, for the bot and the sheets (hook.ts) */
  useEffect(() => {
    if (!rt || !import.meta.env.DEV) return;
    return installHook({ session: rt.session, open: () => open(), libs: () => [...rt.libs.keys()], draws: () => rt.stage.room?.draws() ?? 0 });
  }, [rt, open]);

  const guests = useMemo<readonly Guest[]>(() => (rt ? [rt.site, rt.castle, rt.keep, ...(rt.dragon ? [rt.dragon] : [])] : []), [rt]);
  if (!rt) return null;
  const inRoom = current !== "world";
  return (
    <>
      <World picture={picture} camera="village" night={night} reducedMotion={reducedMotion} guests={guests} driver={inRoom ? null : rt.driver} stage={inRoom ? rt.stage : null} label={label} />
      <Overlay controls={rt.controls} onTap={tap} sitting={ui.sitting} canSit={ui.canSit} canOpen={ui.canOpen && inRoom} said={ui.said} thick={ui.thick} still={reducedMotion} onSit={sit} onStand={stand} onOpen={open} mark={ui.mark} onPointer={onPointer} label={label} />
    </>
  );
}
