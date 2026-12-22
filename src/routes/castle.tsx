import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { StageTitle } from "@kit/index";
import { CastleStage } from "@kit/components/castle-view";
import { GameCastlePlan, GameClose, GameScreen, GameWorldMap, type GamePlanRoom } from "@kit/components/game-menu";
import { SHEET_RATIO, onSheet, placeNear, worldPlaces, worldSheet } from "@/lib/worldPlaces";
import type { RoomId } from "@/castle/ids";
import { CastleGameMenus, CastleOpened } from "@/components/CastleGame";
import { CastleOverview } from "@/components/CastleOverview";
import { CastleSigns, SignTask } from "@/components/CastleSigns";
import { castleSpot, pageOf, signsOf, spotAt, type WorldSign } from "@/lib/castleSigns";
import { VILLAGE_GATES } from "@/lib/villageMap";
import { backOf, leaveGame } from "@/lib/walkReturn";
import { houseDone, plotOf } from "@/lessons/topics/plots";
import { actionOfKey } from "@/game/actions";
import { useCastleAmbience } from "@/lib/castleAmbience";
import { useCastleGame } from "@/lib/useCastleGame";
import { fillsWindow, hasWalk, isPlaying, nameOf } from "@/game/machine";
import { GameContext } from "@/lib/castleGame";
import { useGameTheme } from "@/lib/gameTheme";
import type { PlaceId } from "@/castle/walk/place";
import type { WalkWhere } from "@/castle/walk/WalkView";
import { doorInto, open as openIn } from "@/castle/state/rules";
import { CastleMap } from "@/components/CastleMap";
import { isHard } from "@/lib/castleRooms";
import { CastlePanel, type CastleSlots } from "@/components/CastlePanel";
import { useProgress } from "@/components/VillageProgress";
import { WorldFrame } from "@/components/WorldFrame";
import { lookOf, type Look } from "@/castle/plan/aim";
import { chosenPart, chosenRoom, type Chosen } from "@/castle/plan/chosen";
import type { InputAxis } from "@/castle/plan/orbit-input";
import type { PartId } from "@/castle/outer/castle/data";
import { MAP_COLUMNS, MAP_LINKS, MAP_PLACES, MAP_ROWS, centreOf, mapOf, roomToEnter } from "@/castle/state/map";
import { MAP_FILL } from "@/castle/state/palette";
import { mapLine, roomName } from "@/castle/state/notice";
import { cssOf } from "@/world/palette";
import type { CastleState } from "@/castle/types";
import type { BuildMade } from "@/castle/plan/BuildView";
import { counterOf, say } from "@/castle/plan/counter";
import { PLAN, PLAN_BROKEN, PLAN_PROBLEMS, leastStepsOf } from "@/castle/plan/plan";
import { castleSearch } from "@/castle/plan/search";
import { back, cursorOf, dragonSetAt, emptyState, next, seriesOf, startOf, type Item } from "@/castle/plan/series";
import { useCastleStore, type CastleMode } from "@/lib/castleEntry";
import { offerOf, type Offer } from "@/lib/castleTasks";
import { castleNewer } from "@/lib/castle";
import { lineText } from "@/explain/texts";
import { useReducedMotion } from "@/lib/motion";
import { walkVillage } from "@/lib/sandboxYard";

// the picture loads on demand, so that three and the castle are not in the pack of the first page
const BuildView = lazy(() => import("@/castle/plan/BuildView").then((m) => ({ default: m.BuildView })));
// the walk is another picture of the same page, and as much loaded on demand: nothing of it is in the pack of the page until the child walks
const WalkScreen = lazy(() => import("@/components/CastleWalkScreen").then((m) => ({ default: m.CastleWalkScreen })));
// the picture behind the start screen (the castle built whole, with the dragon) is a third picture of the page, loaded on demand as the others are; the start screen does not wait for it
const Backdrop = lazy(() => import("@/components/CastleBackdrop").then((m) => ({ default: m.CastleBackdrop })));

// the route takes the address as it is and does nothing with it: the file of a route is in the pack of the first page, and only the part of the page that is loaded on demand (the component,
// and what it imports) may hold the castle, the plan and their data. the address is read by `castleSearch` inside the page
export const Route = createFileRoute("/castle")({
  validateSearch: (search: Record<string, unknown>) => search,
  component: Castle,
});

/**
 * the places of the page that other tasks fill, named once here: `view` for the switch between the fly-round and the walk (W1), `walk` for the controls of the walk (W1), `map` for the
 * small map (U1), `task` for the showing of a task when the steps are opened by tasks. a task puts its control in its place and changes nothing else of the page.
 */
const SLOTS: CastleSlots = {};

/**
 * development only: what is in the picture, for the scripts that walk the series (they compare the parts that stand, not pixels). it reads the castle, the site and the room shown, and
 * changes nothing; a built page has no such hook
 */
function forScripts(made: BuildMade | null): void {
  const hook = window as unknown as { __castle?: unknown };
  hook.__castle = made ? { built: () => made.castle.built(), marks: () => made.site.standing(), room: () => made.shown(), stats: () => made.castle.stats(), view: () => made.view(), aim: () => made.fly.aimed() } : undefined;
}

/** the keys that bring the camera of the view nearer and take it farther; the keys that move and turn it are those of the actions "move" and "turn" of the game's own list */
const VIEW_ZOOM: Readonly<Record<string, number>> = { Equal: -1, NumpadAdd: -1, Minus: 1, NumpadSubtract: 1 };

/** the axis a key moves the camera of the view along: the camera knows actions, and the keys are bound to them in the one list of the game */
function viewAxis(code: string): { axis: InputAxis; sign: number } | null {
  const found = actionOfKey(code);
  if (found && (found.action.id === "move" || found.action.id === "turn") && found.key.axis) return { axis: found.key.axis, sign: found.key.sign ?? 0 };
  return code in VIEW_ZOOM ? { axis: "zoom", sign: VIEW_ZOOM[code] } : null;
}

/**
 * the rooms of the castle on the plan the map of the world unfolds, every room of the plan: one that can be gone into (built, its door passable) is open; one that is built (its stage stands)
 * but whose door does not let one in yet is shut, "the door is still shut"; any other is not built yet
 */
function castleRooms(state: CastleState): GamePlanRoom[] {
  const built = new Map(mapOf(state, null, isHard).map((room) => [room.room, room.status]));
  return MAP_PLACES.map((place) => {
    const status = built.get(place.room);
    const now = status === "open" ? "open" : status === "locked" ? "shut" : "unbuilt";
    return {
      id: place.room,
      label: roomName(place.room),
      col: place.col,
      span: place.span,
      row: place.row,
      shape: place.form,
      fill: cssOf(MAP_FILL[place.room]),
      state: now,
      note: now === "shut" ? lineText("castle/game", "map.door") : now === "unbuilt" ? lineText("castle/game", "map.shut") : undefined,
    };
  });
}

/** the doors between the rooms of the plan, as lines between their middles (made when the plan is drawn: the file of the route names nothing of the castle outside a function) */
function planDoors(): { id: string; from: { x: number; y: number }; to: { x: number; y: number } }[] {
  return MAP_LINKS.flatMap((link) => {
    const from = MAP_PLACES.find((place) => place.room === link.from);
    const to = MAP_PLACES.find((place) => place.room === link.to);
    return from && to ? [{ id: link.door, from: centreOf(from), to: centreOf(to) }] : [];
  });
}

/** where a walk begins: the place and the door, and the very point when a walk is continued */
type WalkStart = { place: PlaceId; by: string; at?: { x: number; z: number; floor: number; yaw: number; pitch: number; free?: boolean } };

/** the item the picture was last turned to, and whether it came into the picture (done) or went out of it (taken back) */
type Turn = { item: Item; adds: boolean };

/**
 * the castle: the village's world with the castle that is built a step at a time, and beside it the panel. the child sees "next"; the owner, behind the question of the page for grown-ups,
 * walks the series both ways, changes the number of steps and the light. the view is the same page in another mode: its state is in the memory of the page and is written nowhere. the
 * state is read and written through `useCastleStore` and nothing else, so the stored state of the child comes in by changing that and not this page.
 *
 * the addresses of development (`view`, `steps`, `at`, `night`, `dragon`, `still`) are read only in development, and the ones that set the state (`at`, `dragon`) only open the owner's view: they
 * put the state into the memory of the view and never into the store of the child. a write to a store is made by a handler or an effect and never while the page is drawn.
 *
 * the page is the game of the castle (docs/story-pack-k2-cas-fix): what is on the screen is the state of the game (src/game/machine.ts), held by `useCastleGame`. the child's page opens on the
 * loading screen and the start screen; "play" brings the walk, which has the whole window, with the pause over it; the fly-round with its panel is one of the states (the overview), reached
 * from the start screen and from the pause, and the owner's view is that state for a grown-up (an address of development opens it at once). the page keeps no flag of its own for any of this:
 * whether the walk is on, the room the fly-round is turned to, the plan that is open and the view of a grown-up are all read from the state of the game.
 */
export function Castle() {
  // the game is the page of the address "/" as well as of its own (routes/index.tsx), so the address is read as it is, whichever of the two it is
  const raw = useSearch({ strict: false }) as Record<string, unknown>;
  const navigate = useNavigate();
  const search = useMemo(() => castleSearch(raw), [raw]);
  // the words of the panel are read when it is drawn, so a change of the language draws it again
  const { t } = useTranslation();
  const appStill = useReducedMotion();
  const dev = import.meta.env.DEV;
  const still = appStill || (dev && search.still === true);
  // the state that an address sets is the owner's: `at` and `dragon` open the view as `view` does
  const sets = dev && (search.at !== undefined || search.dragon !== undefined);
  const [mode, setMode] = useState<CastleMode>(dev && (search.view === true || sets) ? "view" : "play");
  // the game is the whole app and its start screen is the first page: there is nowhere to leave it for, so "exit" stays on the start screen
  const toVillage = useCallback(() => undefined, []);
  const castle = useCastleGame({ owner: mode === "view", kept: mode === "play", onExit: toVillage });
  // the two looks the player chose, for the game's screens and for the whole page of the castle
  const buttons = castle.settings.buttons === "frame" ? "frame" : "leaf";
  const icons = castle.settings.icons === "pixel" ? "pixel" : "silhouette";
  useGameTheme(buttons, icons);
  const game = castle.state;
  const press = castle.press;
  const store = useCastleStore(mode);
  const state = useSyncExternalStore(store.subscribe, store.get);
  const [steps, setSteps] = useState(dev && search.steps !== undefined ? Math.max(search.steps, leastStepsOf(PLAN)) : PLAN.steps);
  const [night, setNight] = useState(dev && search.night === true);
  // what the player did last in this visit of the view (a press of "next" or "back"): the picture shows it. it is never read from the record of the castle: the record says what is built,
  // not where the camera looks, so the view opens on the whole castle from outside whatever was built last
  const [turn, setTurn] = useState<Turn | null>(null);
  // what the player chose in the view (a room on the plan, a part of the castle in the picture): it glows for a moment; each choice has a number of its own
  const [chosen, setChosen] = useState<{ what: Chosen; at: number } | null>(null);
  // the room the inside was last in: the button "inside" comes back to it
  const [lastRoom, setLastRoom] = useState<RoomId | null>(null);
  const items = useMemo(() => seriesOf(PLAN, steps), [steps]);
  // the view of a grown-up is a state of the view of the castle: the page follows it (in the walk the view stays as it was entered). it is another castle (its state is in memory), so what
  // was shown and chosen in the one is not carried into the other
  if (game.id === "overview" && (game.owner ? "view" : "play") !== mode) {
    setMode(game.owner ? "view" : "play");
    setTurn(null);
    setChosen(null);
  }
  // the view of the castle is left (for the walk, for the start screen): the next visit opens on the whole castle again
  const viewing = game.id === "overview";
  const [viewingWas, setViewingWas] = useState(viewing);
  if (viewing !== viewingWas) {
    setViewingWas(viewing);
    if (!viewing) {
      setTurn(null);
      setChosen(null);
    }
  }

  // the addresses of development begin the series partway: `at` items are done, the dragon sits where `dragon` says. this is done once, in the view (its state is in memory and is written nowhere)
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (mode === "view" && sets) store.set(dragonSetAt(search.at === undefined ? store.get() : startOf(items, search.at), search.dragon));
  }, [mode, sets, store, items, search.at, search.dragon]);

  // the room that is seen from inside, or null: the castle from outside. it is a state of the game, entered by the button "inside" and by an item of the series that changes a room
  const inside = game.id === "overview" ? (game.room as RoomId | null) : null;
  const setInside = useCallback(
    (room: RoomId | null) => {
      if (room) setLastRoom(room);
      press({ type: "room", id: room });
    },
    [press],
  );
  // the picture is turned to what was done just now, or to what was taken back; with nothing done in this visit it shows the whole castle that stands
  const look = useMemo<Look>(() => (turn ? lookOf(turn.item, turn.adds) : { kind: "whole" }), [turn]);
  /** an item was done or taken back: the picture shows it, from outside or, for a change in a room, in that room */
  const show = useCallback(
    (item: Item, adds: boolean) => {
      const shown = lookOf(item, adds);
      setTurn({ item, adds });
      setChosen(null);
      setInside(shown.kind === "room" ? shown.room : null);
    },
    [setInside],
  );

  // the place in the series is kept in the address in development, where the addresses are read (`at` and `steps`), so that a reload and the way back in the browser come to the same item. the
  // address is the only place it is kept in: the view writes no store. it is written by what is pressed, and replaces the entry of the address, so the pressing does not fill the history
  const remember = useCallback(
    (list: readonly Item[], now: CastleState, count: number) => {
      if (!dev || mode !== "view") return;
      // the page stands at one of two addresses, so the address is changed as a plain record of its question
      void navigate({ search: ((before: Record<string, unknown>) => ({ ...before, at: cursorOf(list, now), steps: count })) as never, replace: true });
    },
    [dev, mode, navigate],
  );

  const onNext = useCallback(() => {
    const done = next(items, store.get());
    if (!done.item) return;
    store.set(done.state);
    show(done.item, true);
    remember(items, done.state, steps);
  }, [items, store, remember, steps, show]);
  const onBack = useCallback(() => {
    const done = back(items, store.get());
    if (!done.item) return;
    store.set(done.state);
    show(done.item, false);
    remember(items, done.state, steps);
  }, [items, store, remember, steps, show]);
  const onRestart = useCallback(() => {
    store.set(emptyState());
    setTurn(null);
    setChosen(null);
    setInside(null);
    remember(items, emptyState(), steps);
  }, [store, items, remember, steps, setInside]);
  const onSteps = useCallback(
    (n: number) => {
      setSteps(n);
      setTurn(null);
      setChosen(null);
      setInside(null);
      remember(seriesOf(PLAN, n), store.get(), n);
    },
    [store, remember, setInside],
  );

  // what opens the next step: its source, a button or a task, by the plan; the task goes through the one function of the engine's side
  const upcoming = items[cursorOf(items, state)];
  const offer = useMemo<Offer>(() => (upcoming ? offerOf(PLAN, upcoming) : { kind: "button" }), [upcoming]);

  // what is said to the grown-up: that the plan was not read (to anyone who looks), and, in the owner's view, what is wrong with the plan and with the file of the task of the next step
  const details = useMemo(
    () => [...(PLAN_PROBLEMS.length > 0 ? [say("castle.plan.problems"), ...PLAN_PROBLEMS] : []), ...(offer.kind === "button" && offer.unread ? [say("castle.task.unread"), ...offer.unread] : [])],
    [offer],
  );

  // the village that is drawn is the child's own, as on the front page, so the castle stands where it stands for the child
  const progress = useProgress();
  const picture = useMemo(() => walkVillage(progress, night), [progress, night]);
  // the walk draws the doors of the houses itself, so they open and shut: its picture has them left out
  const walkPicture = useMemo(() => walkVillage(progress, night, false), [progress, night]);
  const { text } = counterOf(items, state, steps);
  // the record of the child's castle was saved by a newer app: the page reads it as an empty castle and says so (the owner's view reads no record)
  const newer = mode === "play" && castleNewer();

  // the walk: it is on the screen in the states of the game that hold it; a chest touched in a room is opened through the store; the map shows where the child is and takes it to a room
  const bus = castle.hold.game.bus;
  const walking = hasWalk(game);
  // in the view from above: the thing that was pressed to be built (a site of the village, the castle), with whether its house stood already; it is let go of when the view is left
  const [spot, setSpot] = useState<{ sign: WorldSign; stood: boolean } | null>(null);
  if (spot && game.id !== "overview") setSpot(null);
  // the sign of the castle read in the walk opens the view from above, and the castle's dialogue of building in it once the view is up (so the step is built there before the eyes)
  const [castleAsked, setCastleAsked] = useState(false);
  const [viewReady, setViewReady] = useState(false);
  const onViewMade = useCallback(
    (made: BuildMade | null) => {
      if (dev) forScripts(made);
      setViewReady(made !== null);
    },
    [dev],
  );
  const [start, setStart] = useState<WalkStart>({ place: "world", by: "village" });
  const [here, setHere] = useState<PlaceId>("world");
  // the walk reads where it begins once, so each time it is entered, and each time the map takes the child to a room, it is made anew, by its key
  const [arrival, setArrival] = useState(0);
  // the walk is entered (from the start screen, from the fly-round): it begins where it was left, or in the village
  const [walkWas, setWalkWas] = useState(false);
  if (walking !== walkWas) {
    setWalkWas(walking);
    if (walking) {
      const hero = castle.hero();
      setStart(hero ? { place: hero.place as PlaceId, by: hero.by, at: hero } : { place: "world", by: "village" });
      setHere((hero?.place as PlaceId | undefined) ?? "world");
      setArrival((n) => n + 1);
    }
  }
  // the place the walk begins in is on the screen: the game is told (the loading screen goes), and whoever listens is told the place; a door gone through after that is said as a door
  const arrived = useRef(false);
  const onReady = useCallback(() => {
    arrived.current = true;
    press({ type: "ready" });
  }, [press]);
  const onChest = useCallback(
    (room: RoomId) => {
      store.set(openIn(store.get(), { kind: "chest", room }));
      bus.emit({ type: "chest", room });
    },
    [store, bus],
  );
  const onWhere = useCallback(
    (where: WalkWhere) => {
      setHere(where.place);
      // the walk also says where it was when it goes: that is no coming into a place
      if (where.by === undefined) {
        arrived.current = false;
        return;
      }
      if (arrived.current) bus.emit({ type: "door", id: where.by, to: where.place });
      bus.emit({ type: "place.enter", place: where.place, by: where.by });
    },
    [bus],
  );
  // in the walk a room chosen on the map brings the child to its door inside: the walk begins again there
  const goTo = useCallback(
    (room: RoomId) => {
      arrived.current = false;
      setStart({ place: room, by: doorInto(room) });
      setArrival((n) => n + 1);
      press({ type: "travel" });
    },
    [press],
  );
  // something was built at a sign of the world (a house, a step of the castle): the walk is brought again where the hero stands, so that its world is made with what was built
  const onRebuilt = useCallback(() => {
    arrived.current = false;
    // the press keeps where the hero stands before the walk goes
    press({ type: "travel" });
    const hero = castle.hero();
    if (hero) setStart({ place: hero.place as PlaceId, by: hero.by, at: hero });
    setArrival((n) => n + 1);
  }, [press, castle]);
  // the hero is taken to a point of the world outside (a place pressed on the map of the world): the walk begins again there
  // (with `free`, where the hero cannot stand it is set down at the nearest point it can)
  const walkTo = useCallback(
    (x: number, z: number, yaw = 0, free = false) => {
      arrived.current = false;
      setStart({ place: "world", by: "village", at: { x, z, floor: 0, yaw, pitch: 0, free } });
      setArrival((n) => n + 1);
      press({ type: "travel" });
    },
    [press],
  );
  // the places the map of the world names, and the one the hero is in (asked for when the map is opened)
  const places = useMemo(() => worldPlaces(), []);
  // the world from above, as the sheet of the map draws it: the sites of the houses stand where the child's progress puts them
  const sheet = useMemo(() => worldSheet(progress), [progress]);
  const mapOpen = game.id === "pause" && game.page === "map";
  const heroAt = useMemo(() => {
    const hero = mapOpen ? castle.hero() : null;
    return hero && hero.place === "world" ? placeNear(places, hero.x, hero.z) : null;
  }, [mapOpen, castle, places]);
  // development only: the scripts that check the signs put the hero at a point of the world; a built page has no such hook
  useEffect(() => {
    if (!dev) return;
    const hook = window as unknown as { __walkTo?: unknown };
    hook.__walkTo = walkTo;
    return () => {
      delete hook.__walkTo;
    };
  }, [dev, walkTo]);
  // in the view of the castle a room pressed on the plan is chosen: from outside its part of the castle glows for a moment (the camera turns only when the part is out of sight), and from
  // inside the view goes to that room
  const choose = useCallback((what: Chosen) => setChosen((was) => ({ what, at: (was?.at ?? 0) + 1 })), []);
  const showRoom = useCallback((room: RoomId) => (inside ? setInside(room) : choose(chosenRoom(room))), [inside, setInside, choose]);
  const onPick = useCallback((part: PartId) => choose(chosenPart(part)), [choose]);
  // the two sides: the inside opens on the room that was chosen or was last seen, when it is open, else on the first open one
  const onSide = useCallback(
    (side: "outside" | "inside") => {
      if (side === "outside") return setInside(null);
      const room = roomToEnter(mapOf(state, null, isHard), chosen?.what.room ?? lastRoom);
      if (room) setInside(room);
    },
    [setInside, state, chosen, lastRoom],
  );
  const noRoom = useCallback(() => setInside(null), [setInside]);
  // whether it is night is asked of the one place that knows (the owner's switch is given to it): the page only passes the answer to the pictures
  const dark = useCastleAmbience(castle.hold.game, { night }).night;

  // the first loading does not wait for anything: the start screen (its title is the largest thing of the first paint) comes at once, and the walk's own code (three and the world, the
  // most of the page) is only begun to be brought behind it, so that "play" has mostly the world to make. a "play" pressed before it has come waits on the loading screen of the walk
  const firstLoad = game.id === "loading" && game.to === "start";
  useEffect(() => {
    if (!firstLoad) return;
    press({ type: "ready" });
    import("@/components/CastleWalkScreen").catch(() => {});
  }, [firstLoad, press]);

  // a page the game opened (a training, the sandbox) leads back with `?back=`: the walk again where the hero stood, or the view from above. the address is then made plain, so a reload
  // opens on the main menu as always
  const backTo = backOf(raw);
  const atStart = game.id === "start";
  const hasSave = castle.hasSave;
  useEffect(() => {
    if (!backTo || !atStart) return;
    if (backTo === "walk" && hasSave) press({ type: "play" });
    else if (backTo === "above") press({ type: "overview", owner: false });
    void navigate({ search: (() => ({})) as never, replace: true });
  }, [backTo, atStart, hasSave, press, navigate]);

  if (fillsWindow(game)) {
    return (
      <GameContext.Provider value={castle.hold}>
        <GameScreen state={nameOf(game)} icons={icons} buttons={buttons} data-locked={castle.locked ? "" : undefined}>
          <StageTitle>{t("nav.castle")}</StageTitle>
          {walking ? (
            <WorldFrame>
              <WalkScreen key={arrival} picture={walkPicture} gates={VILLAGE_GATES} state={state} night={dark} reducedMotion={still} start={start} paused={!isPlaying(game)} onReady={onReady} onChest={onChest} onWhere={onWhere} label={text} />
            </WorldFrame>
          ) : null}
          {walking ? <CastleOpened state={state} game={castle.hold.game} /> : null}
          {walking ? <CastleSigns castle={castle} offer={upcoming ? offer : null} onRebuilt={onRebuilt}
              onCastleSign={() => {
                setCastleAsked(true);
                // the view from above is entered from the menu (the machine's one way into it), at once
                press({ type: "pause" });
                press({ type: "overview", owner: mode === "view" });
              }}
            /> : null}
          <CastleGameMenus
            castle={castle}
            owner={mode === "view"}
            map={
              here !== "world" ? (
                <CastleMap state={state} here={here} onGo={goTo} open onOpenChange={(open) => (open ? undefined : press({ type: "back" }))} />
              ) : (
                <GameWorldMap
                  data-game="map.world"
                  title={lineText("castle/game", "map.where")}
                  here={lineText("castle/game", "map.here")}
                  shapes={sheet}
                  ratio={SHEET_RATIO}
                  places={places.map((place) => ({
                    id: place.id,
                    kind: place.id,
                    label: lineText("castle/game", `map.place.${place.id}`),
                    ...onSheet(place.label.x, place.label.z),
                    side: place.label.side,
                    here: place.id === heroAt,
                  }))}
                  // the hero is set down at the place, or at the nearest point to it it can stand on
                  onGo={(id) => {
                    const to = places.find((place) => place.id === id);
                    if (to) walkTo(to.land.x, to.land.z, to.land.yaw, true);
                  }}
                  // the plan of the castle unfolds over the sheet: an open room is gone into at its door, as the map inside the castle does
                  planLabel={mapLine("map.title")}
                  worldLabel={lineText("castle/game", "map.world")}
                  plan={<GameCastlePlan title={mapLine("map.title")} columns={MAP_COLUMNS} rows={MAP_ROWS} rooms={castleRooms(state)} doors={planDoors()} onRoom={(id) => goTo(id as RoomId)} />}
                >
                  <GameClose data-game="map.return" autoFocus aria-label={lineText("castle/game", "map.return")} onClick={() => press({ type: "resume" })} />
                </GameWorldMap>
              )
            }
            world={here === "world"}
          />
          {/* the picture behind the start screen: over the ground of the cover, which comes before it here, and under the book; it goes when the game leaves the start screen, before the walk makes its world */}
          {game.id === "start" || firstLoad ? (
            <Suspense fallback={null}>
              <Backdrop picture={picture} night={dark} reducedMotion={still} at={nameOf(game)} />
            </Suspense>
          ) : null}
        </GameScreen>
      </GameContext.Provider>
    );
  }

  const plan = game.id === "overview" && game.plan;
  // the view of a grown-up keeps its tools (the steps one by one, the night, the plan of the rooms); the child's view from above is the world alone, flown over freely
  const tools = mode === "view" || (game.id === "overview" && game.owner);
  const openSpot = (sign: WorldSign | null) => {
    if (!sign) return;
    // a house of a training and the sandbox open their pages, and the page's way back comes to the view from above again
    const page = pageOf(sign);
    if (page) {
      leaveGame("above");
      void navigate(page.to === "/sandbox" ? { to: page.to } : { to: page.to, params: { topic: page.topic } });
      return;
    }
    const plot = sign.kind === "house" ? plotOf(sign.plot) : null;
    setSpot({ sign, stood: sign.kind === "house" && plot !== null && houseDone(progress, plot, sign.which) });
  };
  // the sign of the castle was read in the walk: its dialogue opens as soon as the view from above is up
  if (castleAsked && viewReady && game.id === "overview" && !tools) {
    setCastleAsked(false);
    openSpot(castleSpot(signsOf(progress)));
  }
  // "build" was pressed in the castle's dialogue: the camera goes to the place of the next step, as the step will be shown when it is built, before the task is asked
  const aimAtUpcoming = () => {
    if (upcoming) show(upcoming, true);
  };
  // the picture is named for the room that is seen from inside, or for the room that was chosen outside
  const named = inside ?? chosen?.what.room ?? null;
  return (
    <CastleStage data-beside={!tools && spot?.sign.kind === "castle" ? "" : undefined}>
      <WorldFrame
        overlay={
          <CastleOverview
            state={state}
            inside={inside}
            owner={tools}
            hint={!spot}
            onBack={() => press({ type: "back" })}
            onSide={onSide}
            onRoom={setInside}
            onPlay={() => press({ type: "play" })}
            onChild={() => press({ type: "owner", on: false })}
          />
        }
      >
        <BuildView
          picture={picture}
          state={state}
          look={look}
          inside={inside}
          chosen={chosen?.what ?? null}
          chosenAt={chosen?.at ?? 0}
          // the castle is built by daylight: while its dialogue of building is open the view from above is in the day, whatever the hour of the world
          night={dark && spot?.sign.kind !== "castle"}
          reducedMotion={still}
          label={named ? `${roomName(named)}. ${text}` : text}
          axisOf={viewAxis}
          world={!tools}
          steady={!tools}
          onPick={tools ? onPick : () => openSpot(castleSpot(signsOf(progress)))}
          onGround={tools || spot ? undefined : (x, z) => openSpot(spotAt(progress, x, z))}
          onNoRoom={noRoom}
          onMade={onViewMade}
        />
      </WorldFrame>
      {/* what was pressed in the view from above is built here: the task of the castle, or the tasks of a house with the picture of its building */}
      {!tools && spot ? (
        <SignTask
          sign={spot.sign}
          stood={spot.stood}
          offer={upcoming ? offer : null}
          onAim={spot.sign.kind === "castle" ? aimAtUpcoming : undefined}
          onCastle={onNext}
          onHouse={() => setSpot(null)}
          onClose={() => setSpot(null)}
        />
      ) : null}
      {!tools ? null : (
      <CastlePanel
        mode={mode}
        items={items}
        state={state}
        offer={offer}
        night={night}
        steps={steps}
        leastSteps={leastStepsOf(PLAN)}
        notice={newer ? lineText("castle/store", "store.newer") : PLAN_BROKEN ? say("castle.plan.broken") : undefined}
        details={details}
        onNext={onNext}
        onBack={onBack}
        onRestart={onRestart}
        onSteps={onSteps}
        onNight={() => setNight((v) => !v)}
        onAdult={() => press({ type: "owner", on: true })}
        slots={{
          ...SLOTS,
          map: <CastleMap state={state} here={inside} onGo={showRoom} open={plan} onOpenChange={(open) => press({ type: "plan", open })} />,
        }}
      />
      )}
    </CastleStage>
  );
}
