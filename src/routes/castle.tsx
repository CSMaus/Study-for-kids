import { createFileRoute } from "@tanstack/react-router";
import { lazy, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { StageTitle } from "@kit/index";
import { CastleStage } from "@kit/components/castle-view";
import { GameScreen } from "@kit/components/game-menu";
import type { RoomId } from "@/castle/ids";
import { CastleGameMenus, CastleOpened } from "@/components/CastleGame";
import { CastleOverview } from "@/components/CastleOverview";
import { actionOfKey } from "@/game/actions";
import { useCastleAmbience } from "@/lib/castleAmbience";
import { useCastleGame } from "@/lib/useCastleGame";
import { fillsWindow, hasWalk, isPlaying, nameOf } from "@/game/machine";
import { GameContext } from "@/lib/castleGame";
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
import { mapOf, roomToEnter } from "@/castle/state/map";
import { roomName } from "@/castle/state/notice";
import type { CastleState } from "@/castle/types";
import type { BuildMade } from "@/castle/plan/BuildView";
import { counterOf, say } from "@/castle/plan/counter";
import { PLAN, PLAN_BROKEN, PLAN_PROBLEMS, leastStepsOf } from "@/castle/plan/plan";
import { castleSearch } from "@/castle/plan/search";
import { back, cursorOf, dragonSetAt, emptyState, next, seriesOf, startOf, type Item } from "@/castle/plan/series";
import { sourceOf } from "@/castle/plan/source";
import { useCastleStore, type CastleMode } from "@/lib/castleEntry";
import { offerFor, type Offer } from "@/lib/castleTasks";
import { castleNewer } from "@/lib/castle";
import { lineText } from "@/explain/texts";
import { useReducedMotion } from "@/lib/motion";
import { villagePicture } from "@/lessons/topics/plots";

// the picture loads on demand, so that three and the castle are not in the pack of the first page
const BuildView = lazy(() => import("@/castle/plan/BuildView").then((m) => ({ default: m.BuildView })));
// the walk is another picture of the same page, and as much loaded on demand: nothing of it is in the pack of the page until the child walks
const WalkScreen = lazy(() => import("@/components/CastleWalkScreen").then((m) => ({ default: m.CastleWalkScreen })));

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
  hook.__castle = made ? { built: () => made.castle.built(), marks: () => made.site.standing(), room: () => made.shown(), stats: () => made.castle.stats(), view: () => made.view() } : undefined;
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
type WalkStart = { place: PlaceId; by: string; at?: { x: number; z: number; floor: number; yaw: number; pitch: number } };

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
function Castle() {
  const raw = Route.useSearch();
  const navigate = Route.useNavigate();
  const search = useMemo(() => castleSearch(raw), [raw]);
  // the words of the panel are read when it is drawn, so a change of the language draws it again
  const { t } = useTranslation();
  const appStill = useReducedMotion();
  const dev = import.meta.env.DEV;
  const still = appStill || (dev && search.still === true);
  // the state that an address sets is the owner's: `at` and `dragon` open the view as `view` does
  const sets = dev && (search.at !== undefined || search.dragon !== undefined);
  const [mode, setMode] = useState<CastleMode>(dev && (search.view === true || sets) ? "view" : "play");
  const toVillage = useCallback(() => void navigate({ to: "/" }), [navigate]);
  const castle = useCastleGame({ owner: mode === "view", kept: mode === "play", onExit: toVillage });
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
      void navigate({ search: (before: Record<string, unknown>) => ({ ...before, at: cursorOf(list, now), steps: count }), replace: true });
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
  const offer = useMemo<Offer>(() => (upcoming ? offerFor(sourceOf(PLAN, upcoming)) : { kind: "button" }), [upcoming]);

  // what is said to the grown-up: that the plan was not read (to anyone who looks), and, in the owner's view, what is wrong with the plan and with the file of the task of the next step
  const details = useMemo(
    () => [...(PLAN_PROBLEMS.length > 0 ? [say("castle.plan.problems"), ...PLAN_PROBLEMS] : []), ...(offer.kind === "button" && offer.unread ? [say("castle.task.unread"), ...offer.unread] : [])],
    [offer],
  );

  // the village that is drawn is the child's own, as on the front page, so the castle stands where it stands for the child
  const progress = useProgress();
  const picture = useMemo(() => villagePicture(progress, undefined, night), [progress, night]);
  const { text } = counterOf(items, state, steps);
  // the record of the child's castle was saved by a newer app: the page reads it as an empty castle and says so (the owner's view reads no record)
  const newer = mode === "play" && castleNewer();

  // the walk: it is on the screen in the states of the game that hold it; a chest touched in a room is opened through the store; the map shows where the child is and takes it to a room
  const bus = castle.hold.game.bus;
  const walking = hasWalk(game);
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

  // the first loading is the bringing of the walk's own code, so that "play" has only the world to make
  const firstLoad = game.id === "loading" && game.to === "start";
  useEffect(() => {
    if (!firstLoad) return;
    let gone = false;
    const done = () => {
      if (!gone) press({ type: "ready" });
    };
    import("@/components/CastleWalkScreen").then(done, done);
    return () => {
      gone = true;
    };
  }, [firstLoad, press]);

  if (fillsWindow(game)) {
    return (
      <GameContext.Provider value={castle.hold}>
        <GameScreen state={nameOf(game)} data-locked={castle.locked ? "" : undefined}>
          <StageTitle>{t("nav.castle")}</StageTitle>
          {walking ? (
            <WorldFrame>
              <WalkScreen key={arrival} picture={picture} state={state} night={dark} reducedMotion={still} start={start} paused={!isPlaying(game)} onReady={onReady} onChest={onChest} onWhere={onWhere} label={text} />
            </WorldFrame>
          ) : null}
          {walking ? <CastleOpened state={state} game={castle.hold.game} /> : null}
          <CastleGameMenus
            castle={castle}
            owner={mode === "view"}
            map={<CastleMap state={state} here={here !== "world" ? here : null} onGo={goTo} open onOpenChange={(open) => (open ? undefined : press({ type: "back" }))} />}
          />
        </GameScreen>
      </GameContext.Provider>
    );
  }

  const plan = game.id === "overview" && game.plan;
  // the picture is named for the room that is seen from inside, or for the room that was chosen outside
  const named = inside ?? chosen?.what.room ?? null;
  return (
    <CastleStage>
      <WorldFrame
        overlay={
          <CastleOverview
            state={state}
            inside={inside}
            owner={mode === "view"}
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
          night={dark}
          reducedMotion={still}
          label={named ? `${roomName(named)}. ${text}` : text}
          axisOf={viewAxis}
          onPick={onPick}
          onNoRoom={noRoom}
          onMade={dev ? forScripts : undefined}
        />
      </WorldFrame>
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
    </CastleStage>
  );
}
