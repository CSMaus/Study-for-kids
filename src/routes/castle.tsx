import { createFileRoute } from "@tanstack/react-router";
import { lazy, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Button, Stage } from "@kit/index";
import type { RoomId } from "@/castle/ids";
import type { PlaceId } from "@/castle/walk/place";
import type { WalkWhere } from "@/castle/walk/WalkView";
import { doorInto, open as openIn } from "@/castle/state/rules";
import { CastleMap } from "@/components/CastleMap";
import { CastlePanel, type CastleSlots } from "@/components/CastlePanel";
import { useProgress } from "@/components/VillageProgress";
import { WorldFrame } from "@/components/WorldFrame";
import { lookOf, outerOf, type Look } from "@/castle/plan/aim";
import { roomName } from "@/castle/state/notice";
import type { CastleState } from "@/castle/types";
import type { BuildMade } from "@/castle/plan/BuildView";
import { counterOf, say } from "@/castle/plan/counter";
import { PLAN, PLAN_BROKEN, PLAN_PROBLEMS, leastStepsOf } from "@/castle/plan/plan";
import { castleSearch } from "@/castle/plan/search";
import { back, cursorOf, dragonSetAt, emptyState, next, seriesOf, startOf, touchedOf, type Item } from "@/castle/plan/series";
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
  hook.__castle = made ? { built: () => made.castle.built(), marks: () => made.site.standing(), room: () => made.shown(), stats: () => made.castle.stats() } : undefined;
}

/** the item the picture was last turned to, and whether it came into the picture (done) or went out of it (taken back) */
type Turn = { item: Item; adds: boolean };

/**
 * the castle: the village's world with the castle that is built a step at a time, and beside it the panel. the child sees "next"; the owner, behind the question of the page for grown-ups,
 * walks the series both ways, changes the number of steps and the light. the view is the same page in another mode: its state is in the memory of the page and is written nowhere. the
 * state is read and written through `useCastleStore` and nothing else, so the stored state of the child comes in by changing that and not this page.
 *
 * the addresses of development (`view`, `steps`, `at`, `night`, `dragon`, `still`) are read only in development, and the ones that set the state (`at`, `dragon`) only open the owner's view: they
 * put the state into the memory of the view and never into the store of the child. a write to a store is made by a handler or an effect and never while the page is drawn.
 */
function Castle() {
  const raw = Route.useSearch();
  const navigate = Route.useNavigate();
  const search = useMemo(() => castleSearch(raw), [raw]);
  // the words of the panel are read when it is drawn, so a change of the language draws it again
  useTranslation();
  const appStill = useReducedMotion();
  const dev = import.meta.env.DEV;
  const still = appStill || (dev && search.still === true);
  // the state that an address sets is the owner's: `at` and `dragon` open the view as `view` does
  const sets = dev && (search.at !== undefined || search.dragon !== undefined);
  const [mode, setMode] = useState<CastleMode>(dev && (search.view === true || sets) ? "view" : "play");
  const store = useCastleStore(mode);
  const state = useSyncExternalStore(store.subscribe, store.get);
  const [steps, setSteps] = useState(dev && search.steps !== undefined ? Math.max(search.steps, leastStepsOf(PLAN)) : PLAN.steps);
  const [night, setNight] = useState(dev && search.night === true);
  const [turn, setTurn] = useState<Turn | null>(null);
  const items = useMemo(() => seriesOf(PLAN, steps), [steps]);

  // the addresses of development begin the series partway: `at` items are done, the dragon sits where `dragon` says. this is done once, in the view (its state is in memory and is written nowhere)
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (mode === "view" && sets) store.set(dragonSetAt(search.at === undefined ? store.get() : startOf(items, search.at), search.dragon));
  }, [mode, sets, store, items, search.at, search.dragon]);

  // the room the child chose on the map in the fly-round: the camera takes it in, as the part of the castle that makes it, until something else is done
  const [picked, setPicked] = useState<RoomId | null>(null);
  const touched = touchedOf(items, state);
  // nothing built is the empty site; else the picture is turned to what was done last, or to what was taken back
  const shown: Turn | null = touched < 0 ? null : (turn ?? { item: items[touched], adds: true });
  const look = useMemo<Look>(() => (picked ? { kind: "outer", parts: outerOf(picked) } : lookOf(shown?.item ?? null, shown?.adds ?? true)), [picked, shown?.item, shown?.adds]);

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
    setTurn({ item: done.item, adds: true });
    setPicked(null);
    remember(items, done.state, steps);
  }, [items, store, remember, steps]);
  const onBack = useCallback(() => {
    const done = back(items, store.get());
    if (!done.item) return;
    store.set(done.state);
    setTurn({ item: done.item, adds: false });
    setPicked(null);
    remember(items, done.state, steps);
  }, [items, store, remember, steps]);
  const onRestart = useCallback(() => {
    store.set(emptyState());
    setTurn(null);
    setPicked(null);
    remember(items, emptyState(), steps);
  }, [store, items, remember, steps]);
  const onSteps = useCallback(
    (n: number) => {
      setSteps(n);
      setTurn(null);
      setPicked(null);
      remember(seriesOf(PLAN, n), store.get(), n);
    },
    [store, remember],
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

  // the walk: one button switches between the fly-round and the walk; a chest touched in a room is opened through the store; the map shows where the child is and, in the fly-round, takes it to a room
  const [walking, setWalking] = useState(false);
  const [start, setStart] = useState<{ place: PlaceId; by: string }>({ place: "world", by: "village" });
  const [here, setHere] = useState<PlaceId>("world");
  const onChest = useCallback((room: RoomId) => store.set(openIn(store.get(), { kind: "chest", room })), [store]);
  const onWhere = useCallback((where: WalkWhere) => setHere(where.place), []);
  // in the walk a room chosen on the map brings the child to its door inside: the walk begins again there (it reads where it begins once, so it is made anew, by its key)
  const [arrival, setArrival] = useState(0);
  const goTo = useCallback((room: RoomId) => {
    setStart({ place: room, by: doorInto(room) });
    setArrival((n) => n + 1);
    setWalking(true);
  }, []);
  // in the fly-round a room chosen on the map is shown by the camera
  const showRoom = useCallback((room: RoomId) => setPicked(room), []);
  const toggle = useCallback(() => {
    setStart({ place: "world", by: "village" });
    setHere("world");
    setPicked(null);
    setWalking((was) => !was);
  }, []);

  return (
    <Stage>
      <WorldFrame>
        {walking ? (
          <WalkScreen key={arrival} picture={picture} state={state} night={night} reducedMotion={still} start={start} onChest={onChest} onWhere={onWhere} label={text} />
        ) : (
          <BuildView picture={picture} state={state} look={look} night={night} reducedMotion={still} label={picked ? `${roomName(picked)}. ${text}` : text} onMade={dev ? forScripts : undefined} />
        )}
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
        onAdult={() => setMode("view")}
        slots={{
          ...SLOTS,
          view: (
            <Button variant="outline" data-castle="walk" aria-pressed={walking} onClick={toggle}>
              {say(walking ? "castle.orbit" : "castle.walk")}
            </Button>
          ),
          map: <CastleMap state={state} here={walking && here !== "world" ? here : null} onGo={walking ? goTo : showRoom} />,
        }}
      />
    </Stage>
  );
}
