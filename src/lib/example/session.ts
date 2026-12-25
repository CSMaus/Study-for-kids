import { OPS, answerOf, parseExample, writeExample, type Example, type Fault, type Op } from "./example";
import { introSteps } from "./intro";
import { withBoth } from "./both";
import { declutterSteps } from "./labels";
import { FIRST_BLOCKS, RANGE_BLOCKS, blocksOf, randomExample } from "./ranges";
import type { Say, Step, Things, Way } from "./steps";

/** a number from which the plate of a hundred is in the meeting of the tens */
const HUNDRED = 100;
import { wayById, waysFor } from "./ways";

/**
 * the tab "Пример" of the sandbox as plain data and the moves on it: what is typed, the example shown, its way and its things, the step it is at, the blocks of the random example.
 * every move is a pure function, so the page only calls them and draws what they give; a test walks them without a screen. the meeting of the cube, the bar and the plate comes
 * before the first way with tens of a visit, and only then.
 */

export type Session = {
  readonly text: string;
  /** where the next key goes in the text: 0 before the first sign, `text.length` after the last (the owner, 23.12.2026: every figure and sign can be changed, not only the last) */
  readonly cursor: number;
  readonly fault: { readonly fault: Fault; readonly at: number; readonly length: number } | null;
  readonly example: Example | null;
  readonly wayId: string | null;
  readonly things: Things;
  readonly step: number;
  /** the meeting of the tens comes first in this showing */
  readonly intro: boolean;
  /** the meeting of the tens was shown in this visit */
  readonly introSeen: boolean;
  /** a new showing: the things of the last one are not the things of this one */
  readonly run: number;
  /** the step stands at once (a jump to the answer) */
  readonly instant: boolean;
  /** the tab whose blocks the sheet shows, named by its first action (TABS); addition and subtraction at first. it changes only by a tab of the sheet, never by an example shown */
  readonly op: Op;
  /**
   * the actions chosen, several at once: the random example is of these only (the owner, 23.12.2026, again: "random должен показывать из выбранных"). nothing chosen ("Сбросить
   * выбор") is every action. an example typed or drawn never changes it
   */
  readonly ops: readonly Op[];
  /** the blocks ticked, of every action, kept for each action apart; an action chosen with none of its blocks ticked is drawn from all its blocks */
  readonly ticked: readonly string[];
  readonly rest: boolean;
  /** the line the first step of this showing says instead of its own, when "Покажи по-другому" came here by a bridge (a way says why the next one is the same picture) */
  readonly bridge?: Say | null;
};

export const newSession = (): Session => ({ text: "", cursor: 0, fault: null, example: null, wayId: null, things: "blocks", step: 0, intro: false, introSeen: false, run: 0, instant: false, op: "add", ops: ["add", "sub"], ticked: FIRST_BLOCKS, rest: false, bridge: null });

/** the steps of the showing: the meeting of the tens when it comes, then the way's own; in each, no number lies over another (labels.ts) */
export function stepsOf(s: Session): Step[] {
  const way = s.wayId ? wayById(s.wayId) : undefined;
  if (!s.example || !way) return [];
  const hundreds = [...s.example.terms, answerOf(s.example).value].some((n) => n >= HUNDRED);
  // the signs are measured as the camera sees them, holding all the steps of the showing, as the page holds them
  return declutterSteps([...(s.intro ? introSteps(hundreds) : []), ...showingOf(way, s.example, way.things ? s.things : "blocks")]);
}

/** the steps of a way, begun by both numbers as things when its own first step does not show them all (both.ts) */
export function showingOf(way: Way, ex: Example, things: Things): Step[] {
  return withBoth(way.steps(ex, things), ex, way.things ? things : "blocks");
}

/** shows an example from its first step, by the way asked for, else the way shown before when it fits, else the first that fits */
export function start(s: Session, example: Example, wayId?: string): Session {
  const fitting = waysFor(example);
  const way = fitting.find((w) => w.id === wayId) ?? fitting.find((w) => w.id === s.wayId) ?? fitting[0];
  if (!way) return { ...s, example: null, wayId: null };
  const intro = way.tens === true && !s.introSeen;
  return { ...s, example, wayId: way.id, step: 0, intro, introSeen: s.introSeen || intro, run: s.run + 1, instant: false, fault: null, bridge: null };
}

/** the whole text written anew, the cursor after it */
export const typed = (s: Session, text: string): Session => ({ ...s, text, cursor: text.length, fault: null });

const clampAt = (s: Session, at: number): number => Math.max(0, Math.min(s.text.length, at));
/** the cursor put between two signs (a touch or a click there) */
export const place = (s: Session, at: number): Session => ({ ...s, cursor: clampAt(s, at) });
/** the cursor moved by the arrows: a step left or right */
export const moveCursor = (s: Session, by: number): Session => ({ ...s, cursor: clampAt(s, s.cursor + by) });
/** a key put at the cursor, and the cursor after it */
export function insert(s: Session, key: string): Session {
  const at = clampAt(s, s.cursor);
  return { ...s, text: s.text.slice(0, at) + key + s.text.slice(at), cursor: at + key.length, fault: null };
}
/** the sign before the cursor taken away (the key ⌫, Backspace) */
export function eraseBack(s: Session): Session {
  const at = clampAt(s, s.cursor);
  if (at === 0) return s;
  return { ...s, text: s.text.slice(0, at - 1) + s.text.slice(at), cursor: at - 1, fault: null };
}
/** the sign after the cursor taken away (Delete) */
export function eraseForward(s: Session): Session {
  const at = clampAt(s, s.cursor);
  if (at >= s.text.length) return s;
  return { ...s, text: s.text.slice(0, at) + s.text.slice(at + 1), cursor: at, fault: null };
}

/** the typed example is read and shown; one that cannot be read keeps its place lit */
export function submit(s: Session): Session {
  const parsed = parseExample(s.text);
  if (!parsed.ok) return { ...s, fault: { fault: parsed.fault, at: parsed.at, length: parsed.length } };
  return start(s, parsed.example);
}

/** the blocks of an action that are ticked */
const tickedOf = (s: Session, op: Op): string[] => blocksOf(op).map((b) => b.id).filter((id) => s.ticked.includes(id));

/**
 * the blocks of the actions chosen, as the sheet lights them: what is lit is what is drawn. an action is chosen when its tab is and some block of it is ticked (choosing an action
 * with nothing of it ticked ticks all its blocks, and taking away its last block lets it go); empty when no action is chosen
 */
export function chosenBlocks(s: Session): string[] {
  return OPS.filter((op) => s.ops.includes(op)).flatMap((op) => tickedOf(s, op));
}

/** the blocks the random example is drawn from: those of the actions chosen; with nothing chosen ("Сбросить выбор"), every block of every action (the owner, 23.12.2026) */
export function drawnFrom(s: Session): string[] {
  const chosen = chosenBlocks(s);
  return chosen.length > 0 ? chosen : RANGE_BLOCKS.map((b) => b.id);
}

/** the actions chosen, in their order: their tab is chosen and something of them is ticked */
export const chosenOps = (s: Session): Op[] => OPS.filter((op) => s.ops.includes(op) && tickedOf(s, op).length > 0);

/** the choice undone: no action chosen and nothing ticked, and the random example is of anything */
export const resetChoice = (s: Session): Session => ({ ...s, ops: [], ticked: [] });

/** an action put among the chosen; with nothing of it ticked, all its blocks are ticked, so what is lit is what is drawn */
function withOp(s: Session, op: Op): Session {
  const ops = s.ops.includes(op) ? s.ops : [...s.ops, op];
  const ticked = tickedOf(s, op).length > 0 ? s.ticked : [...s.ticked, ...blocksOf(op).map((b) => b.id)];
  return { ...s, ops, ticked };
}

/** an action let go: its tab is no more chosen (its ticks are kept for when it is chosen again) */
const withoutOp = (s: Session, op: Op): Session => ({ ...s, ops: s.ops.filter((o) => o !== op) });

/** a random example of the blocks ticked, written into the field (the owner, 23.12.2026: never of an action not chosen, never past the bounds ticked) */
export function random(s: Session, rng: () => number): Session {
  const example = randomExample(drawnFrom(s), rng, s.rest, s.example);
  if (!example) return s;
  const text = writeExample(example);
  return start({ ...s, text, cursor: text.length }, example);
}

const lastOf = (s: Session): number => Math.max(0, stepsOf(s).length - 1);

export const next = (s: Session): Session => (s.step < lastOf(s) ? { ...s, step: s.step + 1, instant: false } : s);
export const toEnd = (s: Session): Session => (s.example ? { ...s, step: lastOf(s), instant: true } : s);
export const again = (s: Session): Session => (s.example ? { ...s, step: 0, intro: false, run: s.run + 1, instant: false } : s);
export const atEnd = (s: Session): boolean => s.example !== null && s.step >= lastOf(s);

/**
 * the same example by the next way that fits it, round and round; a way with a bridge goes on to the way it names when that fits (the snow field to the floor of tiles, which lies
 * the same: .local/sandbox/food-snow-ways.md, section 1), and the first line of that way then says why
 */
export function other(s: Session): Session {
  if (!s.example) return s;
  const fitting = waysFor(s.example);
  const at = fitting.findIndex((w) => w.id === s.wayId);
  const bridge = fitting[at]?.bridge?.(s.example) ?? null;
  const to = bridge ? fitting.find((w) => w.id === bridge.way) : undefined;
  const way = to ?? fitting[(at + 1) % fitting.length];
  const next = start({ ...s, wayId: way.id }, s.example, way.id);
  return to && bridge ? { ...next, bridge: bridge.say } : next;
}

/** another way from its first step; the way that is shown already goes on where it is */
export const chooseWay = (s: Session, id: string): Session => (s.example && id !== s.wayId ? start(s, s.example, id) : s);
export const chooseThings = (s: Session, things: Things): Session => (s.example ? start({ ...s, things }, s.example, s.wayId ?? undefined) : { ...s, things });

/**
 * the tabs of the sheet (the owner, 23.12.2026): addition and subtraction share one tab and one set of bounds, as their bounds are the same; multiplication and division have a
 * tab each. a tab is pressed to show its tiles, and each action on it has its own check, pressed apart, that says the random example is of it
 */
export const TABS: readonly (readonly Op[])[] = [["add", "sub"], ["mul"], ["div"]];
/** the actions of the tab an action is on */
export const tabOf = (op: Op): readonly Op[] => TABS.find((tab) => tab.includes(op)) ?? [op];
/** a block and its twin on the shared tab: the same bound of addition and of subtraction are ticked together */
function withTwin(id: string): string[] {
  const [op, bound] = id.split(":");
  if (op === "add") return [id, `sub:${bound}`];
  if (op === "sub") return [`add:${bound}`, id];
  return [id];
}
/** the tab of an action looked at: its tiles are shown; nothing is chosen or let go by it */
export const lookTab = (s: Session, op: Op): Session => ({ ...s, op: tabOf(op)[0] });
/** an action of a tab whose check is on */
const tabChosen = (s: Session, op: Op): boolean => tabOf(op).some((o) => chosenOps(s).includes(o));

/** the check of an action pressed: chosen, or let go; its ticks are kept for when it is chosen again, and the tab looked at is not changed */
export const toggleOp = (s: Session, op: Op): Session => (chosenOps(s).includes(op) ? withoutOp(s, op) : withOp(s, op));

/**
 * a tile pressed, the same bound for both actions on the shared tab. on a tab with no check on, its tiles are unlit, and the press chooses its actions by this tile alone (the owner:
 * a tile chosen chooses its action at once); ticking a tile of a chosen tab adds it, and taking away its last one lets the tab's actions go
 */
export function toggleBlock(s: Session, id: string): Session {
  const block = RANGE_BLOCKS.find((b) => b.id === id);
  const ids = withTwin(id);
  if (!block) return s;
  const tab = tabOf(block.op);
  const tabIds = tab.flatMap((op) => blocksOf(op).map((b) => b.id));
  if (!tabChosen(s, block.op)) {
    const next = { ...s, ticked: [...s.ticked.filter((b) => !tabIds.includes(b)), ...ids] };
    return tab.reduce(withOp, next);
  }
  const on = !s.ticked.includes(id);
  const next = { ...s, ticked: on ? [...s.ticked, ...ids.filter((b) => !s.ticked.includes(b))] : s.ticked.filter((b) => !ids.includes(b)) };
  if (on) return next;
  return tab.every((op) => tickedOf(next, op).length === 0) ? tab.reduce(withoutOp, next) : next;
}

/** all the tiles of a tab ticked (and its actions chosen when none of them was), or, when they all are lit, none (and its actions let go) */
export function toggleAll(s: Session, op: Op): Session {
  const tab = tabOf(op);
  const ids = tab.flatMap((o) => blocksOf(o).map((b) => b.id));
  const all = tabChosen(s, op) && ids.every((id) => s.ticked.includes(id));
  if (all) return tab.reduce(withoutOp, { ...s, ticked: s.ticked.filter((id) => !ids.includes(id)) });
  const next = { ...s, ticked: [...s.ticked, ...ids.filter((id) => !s.ticked.includes(id))] };
  return tabChosen(s, op) ? next : tab.reduce(withOp, next);
}

export const setRest = (s: Session, rest: boolean): Session => ({ ...s, rest });

/** the answer of the example shown */
export const answerShown = (s: Session) => (s.example ? answerOf(s.example) : null);
