import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { AnswerChoice, AnswerChoices } from "@kit/components/answer-choices";
import { BUILD_SIDE_BELT, BuildBelt, BuildBoard, BuildCrate, BuildDone, BuildFlight, BuildHand, BuildPointer, BuildSum, BuildSurface, BuildTool, BuildTurn } from "@kit/components/build-belt";
import { GamePrompt } from "@kit/components/game-menu";
import { useProgress } from "@/components/VillageProgress";
import { lineText } from "@/explain/texts";
import { actionOfKey, keyLabel } from "@/game/actions";
import { useAnswerBeat } from "@/lib/answerBeat";
import { QUARTER, SPADE, aboveAt, aimOf, columnAt, mixStand, moved, onPicture, rayOf, standOf, stepOf, type Above, type Aim, type PlotBox, type Stand, type Tool } from "@/lib/build/aim";
import { BUILD_PLOTS, PLOT_SPECS } from "@/lib/build/ground";
import { crateOf, masterSession } from "@/lib/build/master";
import { BUILD_MATERIALS, columnHigh, gained, inStock, isFree, spent, withPlot, type Block, type BuildMaterial, type Built, type Stock } from "@/lib/build/plots";
import type { BuildSite } from "@/lib/build/site";
import { storeBuilt, storeLearnt } from "@/lib/build/store";
import { useLearnt, useStock } from "@/lib/build/useBuilt";
import { isLocked, isTouch } from "@/lib/castleGame";
import { signNear, signsOf } from "@/lib/castleSigns";
import { answerOf, writeExample } from "@/lib/example/example";
import { choose, nextPractice, startPractice, type Practice } from "@/lib/example/practice";
import { useReducedMotion } from "@/lib/motion";
import { PLOT } from "@/lib/sandboxYard";
import type { CastleGame } from "@/lib/useCastleGame";
import { GROUND_TOP } from "@/world/vocabulary";

/**
 * building by hand on a plot of the village (.local/tasks/village-build.md; a child who does not know the interface is shown it). when the hero stands
 * at one of its plots of sand, the line of the key of action says "Build"; the key, or a press on the line, brings the camera near over the plot. there a grid lies on the sand, a belt
 * holds the materials and the spade (the one in the hand is larger and glows), and the cell under the pointer shows the ghost of the block that would stand there. a press puts the
 * block (it falls, settles, raises dust, knocks in the voice of its material); with the spade the ghost is red on the block that a press takes off. two arrows (the keys Q and E) turn
 * the camera a quarter round the plot. the big button with the check mark, or the key of action again, ends the building: the camera comes back to the hero, and what was built stands
 * in the village and is kept.
 *
 * step 2: four materials are had without counting; seven more are earned. such a material with none in hand is grey in the belt and sways; a touch opens the master's board over the
 * plot: an example in large figures, the buttons of its answers, a crate with the number of blocks it holds. a right answer is held for its beat (src/lib/answerBeat.ts), then the
 * crate opens and its blocks fly in an arc into the belt, the number there growing as they land; a wrong one takes nothing away and brings another example. a hand shows a child who
 * has never built what to touch (the material, then the cell), and points at a material that ran out; each is shown until the child has done it once (kept in the save).
 *
 * while the child builds, the blocks of that plot are drawn by a guest of the world (src/lib/build/site.ts), and the village's own picture is given the plot back when the building ends
 * (the page, src/routes/castle.tsx): a move never lays the village again. every move, and every crate, is kept in the store at once
 */

export type VillageBuildProps = {
  castle: CastleGame;
  /** what is built, as the store has it */
  built: Built;
  /** the plot that is built on now (its name), or null; and the telling of the page */
  editing: string | null;
  onEditing: (plot: string | null) => void;
  /** where the camera stands over the plot, told to the walk; null gives the camera back to the hero */
  onAbove: (above: Above | null) => void;
  site: BuildSite;
};

/** how often the place of the hero is asked for, in milliseconds; how near a plot (in blocks from its rim) the line of the key is shown */
const LOOK_EVERY = 200;
const PLOT_REACH = 1.6;
/** before the belt is on the page: how many pixels of the picture's height it takes at the foot, or of its width at the left on a phone held on its side (ui-kit build-belt.css) */
const BELT_HIGH = 104;
const BELT_WIDE = 180;
const BELT_AIR = 6;
/** the blocks drawn by the guest stay this long after the building ends, while the village lays the plot into its own picture */
const HAND_OVER = 1500;
/** a quarter turn of the camera takes this long, in milliseconds */
const TURN_TIME = 700;
/** how many pixels the drawn pointer goes for one the taken mouse tells (a taken mouse is told without the quickening the system gives its own pointer) */
const POINTER_GAIN = 1.6;
/** the hand is placed this long after the page changed, when the belt has come to rest */
const HAND_WAIT = 450;
const HALF = 0.5;
const FREE = BUILD_MATERIALS.filter((m) => m.free).map((m) => m.id);
const EARNED = BUILD_MATERIALS.filter((m) => !m.free).map((m) => m.id);
/** the belt in its order: the four free materials, the spade, the earned ones; the figures of the keyboard take the first ten */
const TOOLS: readonly Tool[] = [...FREE, SPADE, ...EARNED];
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];
/** what the hand has shown and the child has since done alone (src/lib/build/record.ts, `withLearnt`): put a block, opened the master's board, opened it for a material that ran out */
const LEARNT = { put: "put", board: "board", refill: "refill" } as const;
const say = (id: string): string => lineText("castle/walk", id);
const easeTurn = (k: number): number => k * k * (3 - 2 * k);

type Point = { x: number; y: number };
type Room = { foot: number; side: number };
const boxOf = (plot: (typeof BUILD_PLOTS)[number]): PlotBox => ({ x0: plot.x[0] - HALF, z0: plot.z[0] - HALF, base: GROUND_TOP + PLOT.high, wide: plot.x[1] - plot.x[0] + 1, deep: plot.z[1] - plot.z[0] + 1 });
const plotNear = (x: number, z: number): (typeof BUILD_PLOTS)[number] | null =>
  BUILD_PLOTS.find((p) => x >= p.x[0] - HALF - PLOT_REACH && x <= p.x[1] + HALF + PLOT_REACH && z >= p.z[0] - HALF - PLOT_REACH && z <= p.z[1] + HALF + PLOT_REACH) ?? null;
const beltNow = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-build="belt"]');
/** how much of the picture the belt takes: at the left on a phone held on its side, else at the foot; measured where the belt rests (not where its coming in has it now) */
function roomNow(): Room {
  const [w, h] = [Math.max(1, window.innerWidth), Math.max(1, window.innerHeight)];
  const belt = beltNow();
  if (typeof window.matchMedia === "function" && window.matchMedia(BUILD_SIDE_BELT).matches) return { foot: 0, side: (belt ? belt.offsetLeft + belt.offsetWidth + BELT_AIR : BELT_WIDE) / w };
  return { foot: (belt ? h - belt.offsetTop + BELT_AIR : BELT_HIGH) / h, side: 0 };
}
const aspectNow = (): number => window.innerWidth / Math.max(1, window.innerHeight);
const middleOf = (el: Element | null): Point | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};
const toolNow = (id: Tool): Element | null => document.querySelector(`[data-slot="build"][data-tool="${id}"]`);
/** the button of the building that is at a point of the page (a thing of the belt, an answer of the board, its cross), or null: what the drawn pointer presses and lights */
const BUTTONS = '[data-slot="build"]:is(button), [data-slot="answer-choices"]:is(button)';
const HOVER = "data-hover";
const buttonUnder = (x: number, y: number): HTMLElement | null => (typeof document.elementFromPoint === "function" ? (document.elementFromPoint(x, y)?.closest<HTMLElement>(BUTTONS) ?? null) : null);

type Hold = { box: PlotBox; above: Above; stand: Stand; angle: number; turn: number; blocks: readonly Block[]; tool: Tool; column: { x: number; z: number } | null };
type Flight = { id: number; kind: BuildMaterial; count: number; from: Point; to: Point };

export function VillageBuild({ castle, built, editing, onEditing, onAbove, site }: VillageBuildProps) {
  // the words are read when it is drawn, so a change of the language draws it again
  const { t } = useTranslation();
  const progress = useProgress();
  const signs = useMemo(() => signsOf(progress), [progress]);
  const reduced = useReducedMotion();
  const stock = useStock();
  const learnt = useLearnt();
  const { state, hold } = castle;
  const walking = state.id === "walk";
  const [near, setNear] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>(BUILD_MATERIALS[1].id);
  /** the pointer the page draws while the mouse is taken, in pixels; null while the browser's own pointer is free */
  const [drawn, setDrawn] = useState<{ x: number; y: number } | null>(null);
  /** the master's board: the material it gives, and the example on it */
  const [board, setBoard] = useState<BuildMaterial | null>(null);
  const [practice, setPractice] = useState<Practice | null>(null);
  const beat = useAnswerBeat();
  const session = useMemo(() => masterSession(), []);
  /** the blocks of a crate on their way into the belt, and how many of them are still in the air (the number on the belt waits for them) */
  const [flight, setFlight] = useState<Flight | null>(null);
  const [air, setAir] = useState(0);
  /** the earned material that ran out while the child built with it */
  const [out, setOut] = useState<BuildMaterial | null>(null);
  /** where the hand stands, and where it goes to */
  const [hand, setHand] = useState<{ at: Point; to: Point | null } | null>(null);
  /** the camera has come to rest in a new place this many times: the hand is placed again */
  const [rested, setRested] = useState(0);
  const surface = useRef<HTMLDivElement>(null);
  const held = useRef<Hold | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  /** the drawing of the pointer: the frame it waits for, whether the mouse moved since, and what draws it (made anew with the page) */
  const pace = useRef({ frame: 0, more: false, show: () => {} });
  const closing = useRef(0);
  const spin = useRef(0);
  const flights = useRef(0);
  /** the stock as the last move left it: a second press is counted before the store has drawn the page again */
  const stockNow = useRef<Stock>(stock);
  useEffect(() => {
    stockNow.current = stock;
  }, [stock]);
  const plot = editing ? (BUILD_PLOTS.find((p) => p.plot === editing) ?? null) : null;

  /* at a plot of sand the line of the key says "Build" (a sign that is nearer keeps its own line) */
  useEffect(() => {
    if (!walking || editing) return;
    const look = () => {
      const pose = hold.port.pose();
      const found = pose && pose.place === "world" && !signNear(signs, pose.x, pose.z, pose.yaw) ? plotNear(pose.x, pose.z) : null;
      setNear((was) => (was === (found?.plot ?? null) ? was : (found?.plot ?? null)));
    };
    look();
    const timer = window.setInterval(look, LOOK_EVERY);
    return () => window.clearInterval(timer);
  }, [walking, editing, hold, signs]);

  /** the ghost of what a press would do at a column; a material with none in hand has no ghost */
  const showAim = useCallback(
    (column: { x: number; z: number } | null): Aim | null => {
      const h = held.current;
      if (!h) return null;
      h.column = column;
      const empty = h.tool !== SPADE && inStock(stockNow.current, h.tool) <= 0;
      const aim = column && !empty ? aimOf(h.blocks, column, h.tool) : null;
      site.aim(aim);
      return aim;
    },
    [site],
  );

  /** the column under a point of the surface, in its pixels */
  const columnUnder = useCallback((x: number, y: number): { x: number; z: number } | null => {
    const h = held.current;
    const el = surface.current;
    if (!h || !el) return null;
    const rect = el.getBoundingClientRect();
    const ray = rayOf(h.above, rect.width / Math.max(1, rect.height), ((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2);
    return columnAt(h.box, h.blocks, ray);
  }, []);

  /** where the top of a column is on the page, in pixels */
  const pageOf = useCallback((x: number, z: number): Point | null => {
    const h = held.current;
    const el = surface.current;
    if (!h || !el) return null;
    const rect = el.getBoundingClientRect();
    const p = onPicture(h.above, rect.width / Math.max(1, rect.height), [h.box.x0 + x + HALF, h.box.base + columnHigh(h.blocks, x, z), h.box.z0 + z + HALF]);
    return { x: rect.left + ((p.nx + 1) / 2) * rect.width, y: rect.top + ((1 - p.ny) / 2) * rect.height };
  }, []);

  /** the camera stands so (a stand and an angle round the plot), and the walk is told */
  const stand = useCallback(
    (to: Stand, angle: number) => {
      const h = held.current;
      if (!h) return;
      h.stand = to;
      h.angle = angle;
      h.above = aboveAt(h.box, to, angle);
      onAbove(h.above);
    },
    [onAbove],
  );
  /** the stand of the side the plot is seen from now, in the room the belt leaves */
  const standNow = useCallback((h: Hold): Stand => {
    const room = roomNow();
    return standOf(h.box, aspectNow(), room.foot, h.turn, room.side);
  }, []);

  /** the camera goes a quarter round the plot, to the left (-1) or to the right (1): drawn all the way, or at once with less motion */
  const turnBy = useCallback(
    (by: 1 | -1) => {
      const h = held.current;
      if (!h) return;
      window.cancelAnimationFrame(spin.current);
      const from = { stand: h.stand, angle: h.angle };
      h.turn += by;
      const to = standNow(h);
      const goal = h.turn * QUARTER;
      hold.game.bus.emit({ type: "menu.press", id: "build.turn" });
      setHand(null);
      if (reduced) {
        stand(to, goal);
        setRested((n) => n + 1);
        return;
      }
      const began = performance.now();
      const frame = (now: number) => {
        const k = Math.min(1, Math.max(0, (now - began) / TURN_TIME));
        const e = easeTurn(k);
        stand(mixStand(from.stand, to, e), from.angle + (goal - from.angle) * e);
        if (k < 1) spin.current = window.requestAnimationFrame(frame);
        else {
          showAim(null);
          setRested((n) => n + 1);
        }
      };
      spin.current = window.requestAnimationFrame(frame);
    },
    [hold, reduced, stand, standNow, showAim],
  );

  /** the master's board opens for a material (and that material is in the hand), or shuts */
  const openBoard = useCallback(
    (material: BuildMaterial) => {
      beat.drop();
      setBoard(material);
      setPractice(startPractice(session, Math.random));
      storeLearnt(LEARNT.board);
      if (out === material) storeLearnt(LEARNT.refill);
      setOut(null);
      site.aim(null);
      hold.game.bus.emit({ type: "menu.press", id: `build.board.${material}` });
    },
    [beat, session, out, site, hold],
  );
  const shutBoard = useCallback(() => {
    beat.drop();
    setBoard(null);
    setPractice(null);
  }, [beat]);

  /** a press on a column: the block is put, or taken with the spade; the move is drawn with its weight and kept at once. an earned material is spent from the stock and comes back to it */
  const press = useCallback(
    (column: { x: number; z: number } | null): boolean => {
      const h = held.current;
      const spec = PLOT_SPECS.find((s) => s.name === editing);
      if (!h || !spec || !editing) return false;
      // the material in the hand has run out: the press opens the master's board for it
      if (h.tool !== SPADE && inStock(stockNow.current, h.tool) <= 0) {
        if (column) openBoard(h.tool);
        return false;
      }
      const aim = showAim(column);
      if (!aim) return false;
      const next = moved(spec, h.blocks, aim);
      const left = aim.kind === "put" ? spent(stockNow.current, aim.material) : gained(stockNow.current, aim.material, 1);
      if (!next || !left) return false;
      const began = performance.now();
      h.blocks = next;
      stockNow.current = left;
      site.move(next, aim);
      storeBuilt(withPlot(built, editing, next), left);
      if (aim.kind === "put") {
        storeLearnt(LEARNT.put);
        if (!isFree(aim.material) && inStock(left, aim.material) <= 0) setOut(aim.material);
      }
      showAim(column);
      if (import.meta.env.DEV) requestAnimationFrame(() => ((window as unknown as { __buildMs?: number }).__buildMs = performance.now() - began));
      return true;
    },
    [built, editing, showAim, site, openBoard],
  );

  const enter = useCallback(() => {
    const to = BUILD_PLOTS.find((p) => p.plot === near);
    if (!to) return;
    window.clearTimeout(closing.current);
    const box = boxOf(to);
    const blocks = built[to.plot] ?? [];
    const room = roomNow();
    const first = standOf(box, aspectNow(), room.foot, 0, room.side);
    const above = aboveAt(box, first, 0);
    held.current = { box, above, stand: first, angle: 0, turn: 0, blocks, tool, column: null };
    site.open(box, blocks);
    hold.game.bus.emit({ type: "menu.press", id: `build.${to.plot}` });
    pointer.current = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    onEditing(to.plot);
    onAbove(above);
  }, [near, built, tool, site, hold, onEditing, onAbove]);

  const done = useCallback(() => {
    if (!held.current) return;
    held.current = null;
    window.cancelAnimationFrame(spin.current);
    beat.drop();
    setBoard(null);
    setPractice(null);
    setFlight(null);
    setAir(0);
    setOut(null);
    setHand(null);
    site.aim(null);
    site.rest();
    hold.game.bus.emit({ type: "block", what: "done" });
    // the village lays the plot into its own picture now; the guest's blocks stay under it until it has
    closing.current = window.setTimeout(() => site.open(null, []), HAND_OVER);
    setDrawn(null);
    onEditing(null);
    onAbove(null);
  }, [beat, site, hold, onEditing, onAbove]);

  /* the building ends with the walk (a menu, another page): nothing of it is left on the screen */
  useEffect(() => {
    if (!editing || walking) return;
    done();
  }, [editing, walking, done]);
  useEffect(
    () => () => {
      window.clearTimeout(closing.current);
      window.cancelAnimationFrame(spin.current);
      window.cancelAnimationFrame(pace.current.frame);
      site.open(null, []);
    },
    [site],
  );

  /* the belt is on the page, or the window changes its size: the camera keeps the whole plot in the room the belt leaves */
  useLayoutEffect(() => {
    if (!plot) return;
    const fit = () => {
      const h = held.current;
      if (!h) return;
      window.cancelAnimationFrame(spin.current);
      stand(standNow(h), h.turn * QUARTER);
      setRested((n) => n + 1);
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [plot, stand, standNow]);

  /**
   * a thing of the belt is taken into the hand. an earned material with none in hand opens the master's board; so does a second touch of the earned material already in the hand (to
   * earn more of it). any other touch shuts the board: the child goes on building with what it took
   */
  const take = useCallback(
    (next: Tool) => {
      const again = held.current?.tool === next;
      const earned = next !== SPADE && !isFree(next);
      setTool(next);
      if (held.current) held.current.tool = next;
      if (earned && inStock(stockNow.current, next) <= 0) {
        if (board !== next) openBoard(next);
      } else if (earned && again && !board) openBoard(next);
      else {
        shutBoard();
        if (held.current) showAim(held.current.column);
      }
    },
    [board, showAim, openBoard, shutBoard],
  );

  /** a crate of the master: its blocks are in the stock at once (kept), and fly into the belt before the eyes */
  const reward = useCallback(
    (material: BuildMaterial, count: number) => {
      const h = held.current;
      if (!h || !editing) return;
      const next = gained(stockNow.current, material, count);
      stockNow.current = next;
      storeBuilt(withPlot(built, editing, h.blocks), next);
      hold.game.bus.emit({ type: "block", what: "planks" });
      const [from, to] = [middleOf(document.querySelector('[data-build="crate"]')), middleOf(toolNow(material))];
      if (reduced || !from || !to) return;
      flights.current += 1;
      setAir(count);
      setFlight({ id: flights.current, kind: material, count, from, to });
    },
    [built, editing, hold, reduced],
  );
  const landed = useCallback(() => {
    hold.game.bus.emit({ type: "block", what: "take" });
    setAir((n) => Math.max(0, n - 1));
  }, [hold]);

  /** an answer on the board: held for its beat with the example it answered, then a right one brings the crate and the next example, a wrong one another example */
  const answer = useCallback(
    (value: number) => {
      if (!practice || !board || beat.busy()) return;
      const right = value === answerOf(practice.example).value;
      const after = choose(practice, value, session, Math.random);
      const [material, crate] = [board, crateOf(practice.example)];
      beat.hold(String(value), right, () => {
        if (right) reward(material, crate);
        setPractice(right ? nextPractice(after, session, Math.random) : after);
      });
    },
    [practice, board, beat, session, reward],
  );

  /* the key of action at a plot begins the building; while it goes: the key ends it, the figures take a thing of the belt (or an answer of the board), Q and E turn the camera, the arrows move the cell and the space puts the block */
  useEffect(() => {
    if (!walking || (!near && !editing)) return;
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const interact = actionOfKey(e.code)?.action.id === "interact";
      if (!editing) {
        if (!interact || e.repeat) return;
        e.preventDefault();
        e.stopPropagation();
        enter();
        return;
      }
      const h = held.current;
      if (!h) return;
      // a button of the building that has the focus is pressed by its own keys
      const onButton = document.activeElement instanceof HTMLElement && document.activeElement.closest('[data-slot="build"], [data-slot="answer-choices"]') !== null;
      if (onButton && (e.code === "Enter" || e.code === "Space" || e.code === "Tab")) return;
      const figure = /^(Digit|Numpad)([0-9])$/.exec(e.code);
      const arrows: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
      if (board) {
        // the board is open: the figures 1 to 4 press its answers, Escape shuts it, the key of action ends the building
        const choice = figure && practice ? practice.choices[Number(figure[2]) - 1] : undefined;
        if (choice !== undefined) answer(choice);
        else if (e.code === "Escape") shutBoard();
        else if (interact) {
          if (!e.repeat) done();
        } else if (!actionOfKey(e.code)?.key.axis && actionOfKey(e.code)?.action.id !== "jump") return;
      } else if (interact || e.code === "Enter") {
        if (!e.repeat) done();
      } else if (figure) {
        const next = TOOLS[KEYS.indexOf(figure[2])];
        if (next) take(next);
      } else if (e.code === "KeyQ" || e.code === "KeyE") {
        if (!e.repeat) turnBy(e.code === "KeyQ" ? -1 : 1);
      } else if (arrows[e.code]) {
        const from = h.column ?? { x: Math.floor(h.box.wide / 2), z: Math.floor(h.box.deep / 2) };
        const by = stepOf(h.turn, arrows[e.code][0], arrows[e.code][1]);
        showAim({ x: Math.min(h.box.wide - 1, Math.max(0, from.x + by.x)), z: Math.min(h.box.deep - 1, Math.max(0, from.z + by.z)) });
      } else if (e.code === "Space") {
        if (!e.repeat) press(h.column ?? { x: Math.floor(h.box.wide / 2), z: Math.floor(h.box.deep / 2) });
      } else if (actionOfKey(e.code)?.key.axis || actionOfKey(e.code)?.action.id === "jump") {
        // the keys of the walk are not the walk's while the child builds
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", down, true);
    return () => window.removeEventListener("keydown", down, true);
  }, [walking, near, editing, board, practice, enter, done, take, showAim, press, turnBy, answer, shutBoard]);

  /* the mouse that the game took (the look of the walk): the page draws a pointer of its own, which the mouse moves, and a press presses what is under it */
  useEffect(() => {
    if (!plot) return;
    // a mouse tells of itself up to a thousand times a second: the page is drawn for it once a frame, however many tellings came, so the pointer never lags behind the hand
    const show = () => {
      const p = pointer.current;
      setDrawn({ x: p.x, y: p.y });
      if (board) return;
      const [was, now] = [held.current?.column ?? null, columnUnder(p.x, p.y)];
      if (was?.x !== now?.x || was?.z !== now?.z) showAim(now);
    };
    const move = (e: MouseEvent) => {
      if (!isLocked()) return;
      const p = pointer.current;
      p.x = Math.min(window.innerWidth, Math.max(0, p.x + e.movementX * POINTER_GAIN));
      p.y = Math.min(window.innerHeight, Math.max(0, p.y + e.movementY * POINTER_GAIN));
      const f = pace.current;
      f.more = true;
      if (f.frame !== 0) return;
      const next = () => {
        f.frame = 0;
        if (!f.more) return;
        f.more = false;
        f.frame = window.requestAnimationFrame(next);
        f.show();
      };
      next();
    };
    pace.current.show = show;
    const down = (e: globalThis.PointerEvent) => {
      if (!isLocked() || e.button !== 0) return;
      const p = pointer.current;
      const under = buttonUnder(p.x, p.y);
      if (under) under.click();
      else if (!board) press(columnUnder(p.x, p.y));
      // a press beside the open board shuts it, as with the free mouse (`downOn`)
      else if (!document.elementFromPoint(p.x, p.y)?.closest('[data-build="board"]')) shutBoard();
    };
    // the same place is the same object: this effect is laid again on every drawing (the things it calls are made anew), and a new object each time would draw the page without end
    const change = () =>
      setDrawn((was) => {
        if (!isLocked()) return null;
        const p = pointer.current;
        return was && was.x === p.x && was.y === p.y ? was : { x: p.x, y: p.y };
      });
    document.addEventListener("mousemove", move);
    window.addEventListener("pointerdown", down);
    document.addEventListener("pointerlockchange", change);
    change();
    return () => {
      document.removeEventListener("mousemove", move);
      window.removeEventListener("pointerdown", down);
      document.removeEventListener("pointerlockchange", change);
    };
  }, [plot, board, showAim, columnUnder, press, shutBoard]);

  /*
   * the button under the drawn pointer is marked `data-hover` and looks as it does under the real mouse (ui-kit build-belt.css, answer-choices.css): the browser tells no :hover while
   * the mouse is taken. looked for again whenever the pointer moved or the page under it changed (the board opened, a new example came, an answer was marked)
   */
  const marked = beat.picked;
  useEffect(() => {
    const under = drawn ? buttonUnder(drawn.x, drawn.y) : null;
    under?.setAttribute(HOVER, "");
    return () => under?.removeAttribute(HOVER);
  }, [drawn, board, practice, marked, tool, stock]);

  /*
   * the hand that shows the interface. to a child who has never put a block it shows: take this material, put it on that cell, where
   * the ghost of the block already stands. when an earned material ran out in the middle of a building it points at it in the belt. each goes when the child has done the thing, and
   * never comes back (kept in the save); while the master's board is open there is no hand
   */
  const showing = !plot || board ? null : !learnt.includes(LEARNT.put) ? "put" : out && !learnt.includes(LEARNT.refill) ? "out" : null;
  useEffect(() => {
    if (!showing) return;
    const timer = window.setTimeout(() => {
      const h = held.current;
      if (!h) return;
      if (showing === "out") {
        const at = out ? middleOf(toolNow(out)) : null;
        setHand(at ? { at, to: null } : null);
        return;
      }
      const column = { x: Math.floor(h.box.wide / 2), z: Math.floor(h.box.deep / 2) };
      const [at, to] = [middleOf(toolNow(h.tool)), pageOf(column.x, column.z)];
      if (!h.column) showAim(column);
      setHand(at && to ? { at, to } : null);
    }, HAND_WAIT);
    return () => {
      window.clearTimeout(timer);
      setHand(null);
    };
  }, [showing, out, tool, rested, pageOf, showAim]);

  /* development only: for the scripts, where a column of the plot is on the screen, the calls to the screen of the plot, the time of the last move, the stock, the size of a cell */
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const hook = window as unknown as { __build?: unknown };
    hook.__build = {
      draws: () => site.draws(),
      at: (x: number, z: number) => pageOf(x, z),
      stock: () => stockNow.current,
      turn: () => held.current?.turn ?? 0,
      /** the corner of a cell on the sand, in pixels of the page */
      corner: (x: number, z: number) => {
        const h = held.current;
        const el = surface.current;
        if (!h || !el) return null;
        const rect = el.getBoundingClientRect();
        const p = onPicture(h.above, rect.width / rect.height, [h.box.x0 + x, h.box.base, h.box.z0 + z]);
        return { x: rect.left + ((p.nx + 1) / 2) * rect.width, y: rect.top + ((1 - p.ny) / 2) * rect.height };
      },
    };
    return () => {
      delete hook.__build;
    };
  }, [site, pageOf]);

  if (!walking) return null;
  if (!plot) {
    if (!near) return null;
    return (
      <GamePrompt data-game="build.prompt" data-plot={near} keyLabel={isTouch() ? null : keyLabel("interact")} onClick={enter}>
        {say("build.start")}
      </GamePrompt>
    );
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (isLocked() || board) return;
    pointer.current = { x: e.clientX, y: e.clientY };
    showAim(columnUnder(e.clientX, e.clientY));
  };
  const downOn = (e: PointerEvent<HTMLDivElement>) => {
    if (isLocked() || (e.pointerType === "mouse" && e.button !== 0)) return;
    pointer.current = { x: e.clientX, y: e.clientY };
    // a touch of the plot beside the open board shuts it and puts nothing: the next touch builds
    if (board) shutBoard();
    else press(columnUnder(e.clientX, e.clientY));
  };
  /** the number on a material of the belt: none for a free one; an earned one shows what is in hand, less the blocks of a crate still in the air */
  const countOf = (id: Tool): number | null => (id === SPADE || isFree(id) ? null : Math.max(0, (stock[id] ?? 0) - (flight?.kind === id ? air : 0)));
  const callOf = (id: Tool): "wave" | "blink" | null => (id === SPADE || isFree(id) ? null : out === id ? "blink" : (stock[id] ?? 0) <= 0 && !learnt.includes(LEARNT.board) ? "wave" : null);
  const keys = !isTouch();
  const picked = beat.picked;
  const sum = practice ? (picked?.right ? `${writeExample(practice.example)} = ${picked.input}` : t("example.question", { ex: writeExample(practice.example) })) : "";
  // the scripts of the browser know the right button by it, in development only
  const scripted = import.meta.env.DEV && practice ? { "data-answer": String(answerOf(practice.example).value) } : {};
  return (
    <>
      <BuildSurface ref={surface} data-build="surface" data-plot={plot.plot} onPointerMove={move} onPointerDown={downOn} onPointerLeave={() => (isLocked() || board ? undefined : showAim(null))} />
      <BuildBelt data-build="belt" aria-label={say("build.start")}>
        {TOOLS.map((id, n) => (
          <BuildTool key={id} kind={id} held={tool === id} count={countOf(id)} call={callOf(id)} data-tool={id} aria-label={say(`build.tool.${id}`)} keyLabel={keys ? (KEYS[n] ?? null) : null} onClick={() => take(id)} />
        ))}
        <BuildTurn side="left" data-build="turn.left" aria-label={say("build.turn.left")} keyLabel={keys ? "Q" : null} onClick={() => turnBy(-1)} />
        <BuildTurn side="right" data-build="turn.right" aria-label={say("build.turn.right")} keyLabel={keys ? "E" : null} onClick={() => turnBy(1)} />
        <BuildDone data-build="done" onClick={done}>
          {say("build.done")}
        </BuildDone>
      </BuildBelt>
      {board && practice ? (
        <BuildBoard data-build="board" data-material={board} aria-label={say("build.board")} closeLabel={say("build.board.close")} onClose={shutBoard} {...scripted}>
          <BuildCrate data-build="crate" kind={board} count={crateOf(practice.example)} />
          <BuildSum data-build="sum">{sum}</BuildSum>
          <AnswerChoices aria-label={t("task.answer")}>
            {practice.choices.map((choice) => (
              <AnswerChoice key={choice} data-choice={choice} disabled={picked !== null} state={picked && String(choice) === picked.input ? (picked.right ? "right" : "wrong") : undefined} onClick={() => answer(choice)}>
                {choice}
              </AnswerChoice>
            ))}
          </AnswerChoices>
        </BuildBoard>
      ) : null}
      {flight && air > 0 ? <BuildFlight key={flight.id} kind={flight.kind} count={flight.count} from={flight.from} to={flight.to} onLand={landed} /> : null}
      {hand && showing ? <BuildHand at={hand.at} to={hand.to} /> : null}
      {drawn ? <BuildPointer x={drawn.x} y={drawn.y} /> : null}
    </>
  );
}
