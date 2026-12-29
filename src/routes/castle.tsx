import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { lazy, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { StageTitle } from "@kit/index";
import { CastleStage } from "@kit/components/castle-view";
import { GameScreen } from "@kit/components/game-menu";
import { atlasPlaces, farPlaces } from "@/lib/atlasPlaces";
import { worldPlaces } from "@/lib/worldPlaces";
import { isBurrow } from "@/castle/burrow/ids";
import type { RoomId } from "@/castle/ids";
import { CastleGameMenus, CastleOpened } from "@/components/CastleGame";
// the picture behind the start screen (the castle built whole, with the dragon) is in the pack of the page: it is small, since it shows a kept image, and loads the code of the drawn
// picture (three and the castle) on demand only when there is none kept (CastleBackdrop.tsx); the start screen does not wait for it
import { CastleBackdrop } from "@/components/CastleBackdrop";
import { CastleOverview } from "@/components/CastleOverview";
import { CastleSigns, SignTask } from "@/components/CastleSigns";
import { castleSpot, pageOf, signsOf, spotAt, type WorldSign } from "@/lib/castleSigns";
import { VILLAGE_SEATS, villageGates } from "@/lib/villageMap";
import { backOf, leaveGame, takeArriving } from "@/lib/walkReturn";
import { actionOfKey } from "@/game/actions";
import { useCastleAmbience } from "@/lib/castleAmbience";
import { typing, useCastleGame } from "@/lib/useCastleGame";
import { TASK, fillsWindow, hasWalk, isPlaying, nameOf } from "@/game/machine";
import { GameContext } from "@/lib/castleGame";
import { useGameTheme } from "@/lib/gameTheme";
import { setTravelStyle } from "@/world/travel/style";
import { lookMode, setLookMode } from "@/look/mode";
import { setTravelHero } from "@/world/travel/hero";
import { travelHeroOf } from "@/lib/travelHero";
import { heroLookOf } from "@/lib/heroLook";
import type { PlaceId } from "@/castle/walk/place";
import type { WalkWhere } from "@/castle/walk/WalkView";
import { doorInto, open as openIn, openBurrowChest, runesSolved, solveRune, withBridge } from "@/castle/state/rules";
import type { Bridge } from "@/castle/burrow/hall/bridge";
import { CastleAtlas } from "@/components/CastleAtlas";
import { usePrepareAtlas } from "@/lib/usePrepareAtlas";
import { isHard } from "@/lib/castleRooms";
import { CastlePanel, type CastleSlots } from "@/components/CastlePanel";
import { useProgress } from "@/components/VillageProgress";
import { WorldFrame } from "@/components/WorldFrame";
import { lookOf, type Look } from "@/castle/plan/aim";
import { chosenPart, chosenRoom, type Chosen } from "@/castle/plan/chosen";
import type { InputAxis } from "@/castle/plan/orbit-input";
import type { PartId } from "@/castle/outer/castle/data";
import { mapOf, roomToEnter } from "@/castle/state/map";
import { roomName } from "@/castle/state/notice";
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
import { leaveByCubes } from "@/lib/travelPages";
import { batonWaiting } from "@/world/travel/handoff";
import type { TravelTint } from "@/world/travel/link";
import { whenIdle } from "@/lib/idle";
import { walkVillage } from "@/lib/sandboxYard";
import { useBuilt } from "@/lib/build/useBuilt";
import type { Above } from "@/lib/build/aim";
import { PLOT_GROUNDS, PLOT_SPECS } from "@/lib/build/ground";
import { keep as keepBuilt, kept as keptBuilt, withPlot } from "@/lib/build/plots";
import type { BuildSite } from "@/lib/build/site";
import { VillageBuild } from "@/components/VillageBuild";

const NO_BUILD_GUESTS: readonly BuildSite[] = [];

// the picture loads on demand, so that three and the castle are not in the pack of the first page
const BuildView = lazy(() => import("@/castle/plan/BuildView").then((m) => ({ default: m.BuildView })));
// the walk is another picture of the same page, and as much loaded on demand: nothing of it is in the pack of the page until the child walks
// its code is brought behind the main menu (`bringWalk`), and once it has come the walk is shown with it at once: a component loaded on demand is waited for by React even when its code
// is there (React shows what waits for at least some 300 ms), which held the loading screen of "play" that much longer
type WalkScreenType = typeof import("@/components/CastleWalkScreen").CastleWalkScreen;
const walkCode: { screen: WalkScreenType | null } = { screen: null };
const bringWalk = () =>
  import("@/components/CastleWalkScreen").then((m) => {
    walkCode.screen = m.CastleWalkScreen;
    return m;
  });
const WalkScreenLazy = lazy(() => bringWalk().then((m) => ({ default: m.CastleWalkScreen })));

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

/** where a walk begins: the place and the door, and the very point when a walk is continued */
type WalkStart = { place: PlaceId; by: string; at?: { x: number; z: number; floor: number; yaw: number; pitch: number; free?: boolean }; tint?: TravelTint };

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
  // the middle of the passage through the atlas the player chose (owner, 26.12.2026): the world reads it at the next passage
  const travel = castle.settings.travel === "portal" ? "portal" : "tornado";
  useEffect(() => setTravelStyle(travel), [travel]);
  // the look of the game, old or new (the setting `graphics`): the pictures of the world are made once, so the page is loaded again in the chosen look
  const graphics = castle.settings.graphics === "classic" ? "classic" : "new";
  useEffect(() => {
    if (lookMode() === graphics) return;
    setLookMode(graphics);
    window.location.reload();
  }, [graphics]);
  // the hero of the passage through the atlas, with the player's look (the world of the atlas is walked in the first person and has no body of the hero to read)
  const heroLook = castle.look;
  useEffect(() => {
    if (heroLook) setTravelHero(travelHeroOf(heroLookOf(heroLook)));
  }, [heroLook]);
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
  // what the child built on the plots of sand stands in the village, on the walk and in the view from above (src/lib/build/plots.ts)
  const built = useBuilt();
  const picture = useMemo(() => walkVillage(progress, night, true, built), [progress, night, built]);
  // while the child builds on a plot (src/components/VillageBuild.tsx) that plot is drawn by a guest of the world, move by move, and the picture of the walk leaves it out: it is the
  // same picture through all the moves (asked by its text, not by the object), so the village and the grid of the walk are laid again once, when the building ends
  const [editing, setEditing] = useState<string | null>(null);
  const [above, setAbove] = useState<Above | null>(null);
  const standingText = keepBuilt(editing ? withPlot(built, editing, []) : built);
  const standing = useMemo(() => keptBuilt(standingText, PLOT_SPECS), [standingText]);
  // the walk draws the doors of the houses itself, so they open and shut: its picture has them left out
  const walkPicture = useMemo(() => walkVillage(progress, night, false, standing), [progress, night, standing]);
  // the doors of the walk: those of the houses round the square and of the houses the child built
  const walkGates = useMemo(() => villageGates(progress), [progress]);
  const { text } = counterOf(items, state, steps);
  // the record of the child's castle was saved by a newer app: the page reads it as an empty castle and says so (the owner's view reads no record)
  const newer = mode === "play" && castleNewer();

  // the walk: it is on the screen in the states of the game that hold it; a chest touched in a room is opened through the store; the map shows where the child is and takes it to a room
  const bus = castle.hold.game.bus;
  const walking = hasWalk(game);
  // the plot the child builds on, as a guest of the walk's world; what its blocks do that is heard is said on the bus
  // (its code has three in it, so it comes with the walk and is not in the pack of the first page)
  const [buildSite, setBuildSite] = useState<BuildSite | null>(null);
  useEffect(() => {
    if (!walking) return;
    const own: { gone: boolean; site: BuildSite | null } = { gone: false, site: null };
    void import("@/lib/build/site").then((m) => {
      if (own.gone) return;
      own.site = m.createBuildSite((what) => bus.emit({ type: "block", what }));
      setBuildSite(own.site);
    });
    return () => {
      own.gone = true;
      own.site?.dispose();
      setBuildSite(null);
    };
  }, [walking, bus]);
  const buildGuests = useMemo(() => (buildSite ? [buildSite] : NO_BUILD_GUESTS), [buildSite]);
  // the walk's screen: its code itself when it has come, else loaded on demand; chosen when the walk begins and kept while it lasts (another kind would make the walk again)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const WalkScreen = useMemo(() => walkCode.screen ?? WalkScreenLazy, [walking]);
  // in the view from above: the castle that was pressed to be built (a site of the village opens the page of its house); it is let go of when the view is left
  const [spot, setSpot] = useState<{ sign: WorldSign } | null>(null);
  if (spot && game.id !== "overview") setSpot(null);
  /** each new number lights up the place of the step that is about to be built */
  const [cueAt, setCueAt] = useState(0);
  // the key of the clean picture takes everything off the view from above and brings it back; the view is always come into with its buttons
  const [bare, setBare] = useState(false);
  const fromAbove = game.id === "overview";
  if (bare && !fromAbove) setBare(false);
  useEffect(() => {
    if (!fromAbove) return;
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || actionOfKey(e.code)?.action.id !== "bare") return;
      e.preventDefault();
      setBare((on) => !on);
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [fromAbove]);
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
  // the riddle of the rune gate is asked: the hero stands, the gate lives on, and the picture keeps clear of the dialogue
  const atRunes = here === "cave" && game.id === "pause" && game.page === TASK;
  // each time the map takes the child somewhere the number grows: the walk that is made brings the child there (it is not made anew: that held the screen half a second)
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
  // while the place falls apart into cubes and the next is put together, the buttons over the picture step away (the walk says so on the bus)
  const [travelling, setTravelling] = useState(false);
  useEffect(
    () =>
      bus.on("travel", (e) => {
        if (e.what === "away") setTravelling(true);
        if (e.what === "back") setTravelling(false);
      }),
    [bus],
  );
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
  /* a board of the bridge in the hall of the burrow was moved: the riddle is kept with the castle, so the bridge stands when the game is opened again */
  const onBurrow = useCallback((bridge: Bridge) => store.set(withBridge(store.get(), bridge)), [store]);
  /* the chest on the ledge of that hall was opened: it stays open */
  const onBurrowChest = useCallback(() => store.set(openBurrowChest(store.get())), [store]);
  /* a riddle of the rune gate in the cave was solved: its lamp stays lit */
  const onRune = useCallback(() => store.set(solveRune(store.get())), [store]);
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
      // the walk covers the way there itself: the place falls apart into cubes and the room is put together (world/travel/)
      press({ type: "travel", cubes: true });
    },
    [press],
  );
  // the hero is taken to a point of the world outside (a place pressed on the map of the world): the walk begins again there
  // (with `free`, where the hero cannot stand it is set down at the nearest point it can; `tint`, the light of a place that has its own, the sandbox's rose)
  const walkTo = useCallback(
    (x: number, z: number, yaw = 0, free = false, tint?: TravelTint) => {
      arrived.current = false;
      setStart({ place: "world", by: "village", at: { x, z, floor: 0, yaw, pitch: 0, free }, ...(tint ? { tint } : {}) });
      setArrival((n) => n + 1);
      press({ type: "travel", cubes: true });
    },
    [press],
  );
  const mapOpen = game.id === "pause" && game.page === "map";
  // where the hero stands outside (asked for when the map is opened): the atlas marks it on the page of the village
  const heroOut = useMemo(() => {
    const hero = mapOpen ? castle.hero() : null;
    return hero && hero.place === "world" ? { x: hero.x, z: hero.z } : null;
  }, [mapOpen, castle]);
  // a place pressed on the atlas: the road to the castle (src/lib/worldPlaces.ts), the square, the sandbox or the camp (src/lib/atlasPlaces.ts), where the hero is set down (or at the
  // nearest point it can stand on). the sandbox is a place of the world (the owner, 24.12.2026): the hero is brought to its sign in its rose light, and its page opens there, at the sign
  const goPlace = useCallback(
    (id: string) => {
      const castleRoad = id === "castle" ? worldPlaces().find((place) => place.id === "castle") : undefined;
      if (castleRoad) {
        walkTo(castleRoad.land.x, castleRoad.land.z, castleRoad.land.yaw, true);
        return;
      }
      const to = [...atlasPlaces(), ...farPlaces()].find((place) => place.place === id);
      if (to) walkTo(to.land.x, to.land.z, to.land.yaw, true, to.kind === "sandbox" ? "rose" : undefined);
    },
    [walkTo],
  );
  // development only: the scripts that check the signs put the hero at a point of the world; a built page has no such hook
  useEffect(() => {
    if (!dev) return;
    const hook = window as unknown as { __walkTo?: unknown; __goPlace?: unknown; __goRoom?: unknown };
    hook.__walkTo = walkTo;
    // the check of the passage of cubes presses a place of the atlas and a room of its plan the way the atlas does
    hook.__goPlace = goPlace;
    hook.__goRoom = goTo;
    return () => {
      delete hook.__walkTo;
      delete hook.__goPlace;
      delete hook.__goRoom;
    };
  }, [dev, walkTo, goPlace, goTo]);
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
  // the whole map of the atlas is made ready in a free moment, while the atlas is shut
  usePrepareAtlas(state, dark);

  // the first loading does not wait for anything: the start screen (its title is the largest thing of the first paint) comes at once, and the walk's own code (three and the world, the
  // most of the page) is only begun to be brought behind it, when the page is idle (after the menu and the picture behind it), so that "play" has mostly the world to make. a "play"
  // pressed before it has come waits on the loading screen of the walk. the bringing is not called off when the loading ends, which is at once
  const firstLoad = game.id === "loading" && game.to === "start";
  useEffect(() => {
    if (!firstLoad) return;
    press({ type: "ready" });
    whenIdle(() => void bringWalk().catch(() => {}));
  }, [firstLoad, press]);
  // while the main menu is shown, the world of the walk (its grid, some 200 ms of work, and the dragon) is made ahead in the free moments of the page, from the village and the castle as they are: "play"
  // then finds it made, and the loading screen does not wait for it (`prepareWalk` in src/castle/walk/ahead.ts)
  const onMenu = game.id === "start";
  useEffect(() => {
    if (!onMenu) return;
    return whenIdle(() => void import("@/castle/walk/ahead").then((m) => m.prepareWalk({ picture: walkPicture, state, gates: walkGates, seats: VILLAGE_SEATS })).catch(() => {}));
  }, [onMenu, walkPicture, state, walkGates]);

  // a page the game opened (a training, the sandbox) leads back with `?back=`: the walk again where the hero stood, or the view from above. the address is then made plain, so a reload
  // opens on the main menu as always
  // the browser's "back" on the sandbox leaves no `?back=` in the address: the way back it took is asked once instead (src/lib/walkReturn.ts, `takeArriving`)
  const backTo = backOf(raw);
  const atStart = game.id === "start";
  const hasSave = castle.hasSave;
  useEffect(() => {
    if (!atStart) return;
    const popped = backTo ? null : takeArriving();
    const to = backTo ?? popped;
    if (!to) return;
    // a page that went back by a passage of cubes (its picture is in blocks, handed to the walk) brings the walk with no loading screen
    if (to === "walk" && hasSave) press({ type: "play", cubes: batonWaiting("walk") });
    else if (to === "above") press({ type: "overview", owner: false });
    if (backTo) void navigate({ search: (() => ({})) as never, replace: true });
  }, [backTo, atStart, hasSave, press, navigate]);

  if (fillsWindow(game)) {
    return (
      <GameContext.Provider value={castle.hold}>
        <GameScreen state={nameOf(game)} icons={icons} buttons={buttons} data-locked={castle.locked ? "" : undefined} data-travel={travelling ? "" : undefined} data-beside={atRunes ? "" : undefined}>
          <StageTitle>{t("nav.castle")}</StageTitle>
          {walking ? (
            <WorldFrame>
              <WalkScreen travel={arrival} picture={walkPicture} gates={walkGates} seats={VILLAGE_SEATS} state={state} night={dark} reducedMotion={still} start={start} paused={!isPlaying(game)} alive={atRunes} onReady={onReady} onChest={onChest} onBurrow={onBurrow} onBurrowChest={onBurrowChest} onWhere={onWhere} label={text} above={above} guests={buildGuests} petsOff={PLOT_GROUNDS} />
            </WorldFrame>
          ) : null}
          {walking && buildSite ? <VillageBuild castle={castle} built={built} editing={editing} onEditing={setEditing} onAbove={setAbove} site={buildSite} /> : null}
          {walking ? <CastleOpened state={state} game={castle.hold.game} /> : null}
          {walking ? <CastleSigns castle={castle} offer={upcoming ? offer : null} runes={runesSolved(state)} onRune={onRune}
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
            // the one atlas, inside the castle and outside alike: an open room is gone into at its door, the bridge and the road set the hero down outside; shutting it goes back into the game
            map={
              <CastleAtlas
                state={state}
                here={here !== "world" && !isBurrow(here) ? here : null}
                hero={heroOut}
                night={dark}
                onGo={goTo}
                onPlace={goPlace}
                open
                onOpenChange={(open) => (open ? undefined : press({ type: "resume" }))}
              />
            }
          />
          {/* the picture behind the start screen: over the ground of the cover, which comes before it here, and under the book; it goes when the game leaves the start screen, before the walk makes its world */}
          {/* the walk brought behind a passage of cubes keeps the menu's picture under it until its own canvas plays the passage (no empty frame between) */}
          {game.id === "start" || firstLoad || (game.id === "loading" && game.cubes) ? <CastleBackdrop picture={picture} night={dark} reducedMotion={still} at={nameOf(game)} /> : null}
        </GameScreen>
      </GameContext.Provider>
    );
  }

  const plan = game.id === "overview" && game.plan;
  // the view of a grown-up keeps its tools (the steps one by one, the night, the plan of the rooms); the child's view from above is the world alone, flown over freely
  const tools = mode === "view" || (game.id === "overview" && game.owner);
  const openSpot = (sign: WorldSign | null) => {
    if (!sign) return;
    // a site of the village (the page of its house), a house of a training and the sandbox open their pages, and the page's way back comes to the view from above again
    const page = pageOf(sign);
    if (page) {
      leaveGame("above");
      void navigate(page);
      return;
    }
    setSpot({ sign });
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
  // its task was answered right: the camera goes to that place, which lights up before the step is built there
  const cueUpcoming = () => {
    aimAtUpcoming();
    setCueAt((n) => n + 1);
  };
  // the picture is named for the room that is seen from inside, or for the room that was chosen outside
  const named = inside ?? chosen?.what.room ?? null;
  return (
    <CastleStage data-beside={!tools && spot?.sign.kind === "castle" ? "" : undefined}>
      <WorldFrame
        bare={bare}
        overlay={
          <CastleOverview
            state={state}
            inside={inside}
            owner={tools}
            hint={!spot}
            onBack={() => press({ type: "back" })}
            onSide={onSide}
            onRoom={setInside}
            onPlay={() =>
              // the view from above falls apart into cubes and the walk is put together from them (world/travel/handoff.ts); with no blocks handed over, the loading screen as before
              leaveByCubes({ to: "walk", tint: "wood", way: "page:above:walk", still, say: (e) => bus.emit(e), by: "other" }, () => press({ type: "play", cubes: batonWaiting("walk") }))
            }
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
          cueAt={cueAt}
          onPick={tools ? onPick : () => openSpot(castleSpot(signsOf(progress)))}
          onGround={tools || spot ? undefined : (x, z) => openSpot(spotAt(progress, x, z))}
          onNoRoom={noRoom}
          onMade={onViewMade}
        />
      </WorldFrame>
      {/* the castle pressed in the view from above is built here; a site of the village opens the page of its house (`openSpot`) */}
      {!tools && spot ? (
        <SignTask
          sign={spot.sign}
          offer={upcoming ? offer : null}
          onAim={spot.sign.kind === "castle" ? aimAtUpcoming : undefined}
          onCue={spot.sign.kind === "castle" ? cueUpcoming : undefined}
          onCastle={onNext}
          onClose={() => setSpot(null)}
        />
      ) : null}
      {!tools || bare ? null : (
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
          map: <CastleAtlas state={state} here={inside} night={dark} onGo={showRoom} open={plan} onOpenChange={(open) => press({ type: "plan", open })} toggle />,
        }}
      />
      )}
    </CastleStage>
  );
}
