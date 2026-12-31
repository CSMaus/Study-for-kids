/**
 * the states of the game and the ways between them (docs/story-pack-k2-cas-fix/96-PORTABILITY.md: a finite set with ways that are written down, and no scatter of flags). the page shows the
 * state and sends what was pressed; what comes next is decided here and nowhere else. one rule holds in every state: Escape (`back`) always does something. in the walk it opens the pause; in a
 * menu, a mode or an action it goes one step back; on the start screen, which has nothing behind it, it leaves for the village. nothing here reads the page or draws.
 *
 *   loading   the game is being brought: to the start screen, to the walk, to the walk with the pause open (the mouse was let go while the walk was brought), or to the walk with the
 *             editor of the hero open (a new game: the child first chooses how its hero looks, with the walk already under it)
 *   start     the start screen, alone or with its settings open
 *   walk      the hero walks
 *   action    the hero does something it has to leave (it sits)
 *   pause     the menu of the pause over the walk or the action, with one of its pages on the right
 *   overview  the view of the castle with the steps of the building: the castle from outside (`room` null, what it always opens on) or a room from inside (`room` is the room), with the
 *             plan of the rooms open or shut, in the view of a grown-up or not. Escape leaves the room for the outside before anything else
 */

/** the page the menu over the game opens on: the menu alone, with no sheet beside it */
export const PAUSE_HOME = "menu";

/** the sheet of the editor of the hero: how the hero looks and its name */
export const HERO = "hero";
/** the sheets the menu has on the start screen: the editor of the hero, the settings, the controls, the saves. there is no sheet of how the game is played: the game shows it by
 * its play and its story (the owner, 22.12.2026) */
export const START_PAGES: readonly string[] = [HERO, "cards", "settings", "controls", "saves"];
/** the sheets the menu has over the game: the same, and the map of where the hero is */
export const PAUSE_PAGES: readonly string[] = ["map", HERO, "cards", "settings", "controls", "saves"];
/** the page of the pause that is the map: a book over the whole window, shut straight into the game */
export const MAP = "map";
/** the page of the pause that is the quick menu, a circle round the hero: it lies over the walk alone, opened and shut by its own key */
export const WHEEL = "wheel";
/** the page of the pause that is a task of a sign in the world: the hero stands at the sign and the task is read and answered at the foot of the screen */
export const TASK = "task";

export type GameState =
  /** `cubes`: the walk is brought behind a passage of cubes (world/travel/handoff.ts), not behind the loading screen */
  | { id: "loading"; to: "start" | "walk" | "pause" | "hero"; cubes?: boolean }
  | { id: "start"; page: string | null }
  | { id: "walk" }
  | { id: "action" }
  | { id: "pause"; page: string; over: "walk" | "action" }
  | { id: "overview"; owner: boolean; plan: boolean; room: string | null };

export type GameInput =
  /** what was being brought is here */
  | { type: "ready" }
  /** Escape, and every button that says "back" */
  | { type: "back" }
  /** "play", "continue", "into the game"; `fresh` when the game is new (nothing was played yet): the walk opens with the editor of the hero over it */
  | { type: "play"; fresh?: boolean; cubes?: boolean }
  /** a page of a menu: the settings of the start screen, a page of the pause */
  | { type: "open"; page: string }
  /** the fly-round of the castle, from the start screen or the pause; `owner` when the walk that is left was the view of a grown-up */
  | { type: "overview"; owner?: boolean }
  /** the pause is asked for: by its button, by a mouse let go, by a tab that is hidden */
  | { type: "pause" }
  | { type: "resume" }
  /** the quick menu (the circle round the hero) is asked for by its key or its button: it opens over the walk, and the same press shuts it */
  | { type: "wheel" }
  /** "to the main menu": from the pause to the start screen (the place of the hero is kept, "continue" brings it back) */
  | { type: "menu" }
  /** the hero stands at a sign and its task is opened */
  | { type: "task" }
  /** the hero began or ended an action (it sat down, it stood up) */
  | { type: "act"; on: boolean }
  /**
   * the hero is taken to another place from the map: the walk is brought again behind the loading screen; with `cubes` the walk itself covers it (the passage of cubes, world/travel/),
   * and the game goes straight back into the walk, whose world and its sounds go on
   */
  | { type: "travel"; cubes?: boolean }
  /** in the view of the castle: the plan of the rooms is opened or shut, a room is gone into (seen from inside) or left for the outside (null), the view of a grown-up is opened or left */
  | { type: "plan"; open: boolean }
  | { type: "room"; id: string | null }
  | { type: "owner"; on: boolean }
  /** "to the village" */
  | { type: "exit" };

/** what the page has to do besides showing the new state: stand the hero up, leave for the village */
export type GameEffect = "stand" | "exit";
export type Step = { state: GameState; effects: GameEffect[] };

export function initialState(owner = false): GameState {
  return owner ? { id: "overview", owner: true, plan: false, room: null } : { id: "loading", to: "start" };
}

const to = (state: GameState, ...effects: GameEffect[]): Step => ({ state, effects });

/** one step back from a state: what Escape does */
function back(s: GameState): Step {
  switch (s.id) {
    case "loading":
      // the first loading has nothing behind it; the bringing of the walk is given up for the start screen
      return s.to === "start" ? to(s) : to({ id: "start", page: null });
    case "start":
      return s.page ? to({ id: "start", page: null }) : to(s, "exit");
    case "walk":
      return to({ id: "pause", page: PAUSE_HOME, over: "walk" });
    case "action":
      return to({ id: "walk" }, "stand");
    case "pause":
      // the menu alone has the walk behind it, a task of a sign and the map too, whichever way the map was opened; a sheet has the menu behind it
      return [PAUSE_HOME, TASK, WHEEL, MAP].includes(s.page) ? to({ id: s.over }) : to({ ...s, page: PAUSE_HOME });
    case "overview":
      // Escape opens the menu at once, from the outside and from a room alike: the view from above has the menu of the start screen behind it
      return to({ id: "start", page: null });
  }
}

/** the state after something was pressed or happened; an input that means nothing in a state leaves it as it is */
export function step(s: GameState, input: GameInput): Step {
  switch (input.type) {
    case "back":
      return back(s);
    case "ready":
      if (s.id !== "loading") return to(s);
      if (s.to === "start") return to({ id: "start", page: null });
      return to(s.to === "walk" ? { id: "walk" } : { id: "pause", page: s.to === "hero" ? HERO : PAUSE_HOME, over: "walk" });
    case "play":
      // over the game the first item of the menu is "continue"
      if (s.id === "pause") return to({ id: s.over });
      if ((s.id === "start" || s.id === "overview") && input.cubes && !input.fresh) return to({ id: "loading", to: "walk", cubes: true });
      return s.id === "start" || s.id === "overview" ? to({ id: "loading", to: input.fresh ? "hero" : "walk" }) : to(s);
    case "open":
      if (s.id === "start") return to({ id: "start", page: START_PAGES.includes(input.page) ? input.page : null });
      if (s.id === "pause") return PAUSE_PAGES.includes(input.page) ? to({ ...s, page: input.page }) : to(s);
      return to(s);
    case "overview":
      return s.id === "start" || s.id === "pause" ? to({ id: "overview", owner: input.owner === true, plan: false, room: null }) : to(s);
    case "pause":
      if (s.id === "walk" || s.id === "action") return to({ id: "pause", page: PAUSE_HOME, over: s.id });
      // the walk is still being brought: it opens with the pause on
      if (s.id === "loading" && s.to === "walk") return to({ id: "loading", to: "pause" });
      return to(s);
    case "resume":
      return s.id === "pause" ? to({ id: s.over }) : to(s);
    case "wheel":
      if (s.id === "walk" || s.id === "action") return to({ id: "pause", page: WHEEL, over: s.id });
      return s.id === "pause" && s.page === WHEEL ? to({ id: s.over }) : to(s);
    case "menu":
      return s.id === "pause" ? to({ id: "start", page: null }) : to(s);
    case "task":
      return s.id === "walk" ? to({ id: "pause", page: TASK, over: "walk" }) : to(s);
    case "act":
      if (s.id === "walk" && input.on) return to({ id: "action" });
      if (s.id === "action" && !input.on) return to({ id: "walk" });
      if (s.id === "pause") return to({ ...s, over: input.on ? "action" : "walk" });
      return to(s);
    case "travel":
      if (input.cubes && (s.id === "pause" || s.id === "walk" || s.id === "action")) return to({ id: "walk" });
      return s.id === "pause" || s.id === "walk" || s.id === "action" ? to({ id: "loading", to: "walk" }) : to(s);
    case "plan":
      return s.id === "overview" ? to({ ...s, plan: input.open }) : to(s);
    case "room":
      return s.id === "overview" ? to({ ...s, room: input.id }) : to(s);
    case "owner":
      // the view of a grown-up is opened and left on the castle seen from outside
      return s.id === "overview" ? to({ ...s, owner: input.on, room: null }) : to(s);
    case "exit":
      return to(s, "exit");
  }
}

/** the name of a state, one word for each state a player can tell apart: for the map of states (docs/KIDS-CASTLE-STATES.json), the checks and the events */
export function nameOf(s: GameState): string {
  switch (s.id) {
    case "loading":
      return "loading";
    case "start":
      return s.page ? `start.${s.page}` : "start";
    case "walk":
    case "action":
      return s.id;
    case "pause":
      return `pause.${s.page}`;
    case "overview":
      return `${s.owner ? "owner" : "overview"}${s.room ? ".room" : s.plan ? ".plan" : ""}`;
  }
}

/** the hero is led by the player now: the mouse is taken for the look, the keys walk */
export const isPlaying = (s: GameState): boolean => s.id === "walk" || s.id === "action";

/** the walk is on the screen, moving or standing under a menu or the loading screen */
export const hasWalk = (s: GameState): boolean => s.id === "walk" || s.id === "action" || s.id === "pause" || (s.id === "loading" && s.to !== "start");

/** the game has the whole window: every state but the fly-round, which is a page with its panel */
export const fillsWindow = (s: GameState): boolean => s.id !== "overview";

/** a press that leads here should take the mouse: the walk, and the loading that ends in it */
export const takesPointer = (s: GameState): boolean => isPlaying(s) || (s.id === "loading" && s.to === "walk");
