import { describe, expect, it } from "vitest";
import { ACTIONS, actionOfKey, axesOf, keyLabel, labelsOf, shownActions } from "./actions";
import { createBus } from "./bus";
import { createGame } from "./game";
import { PAUSE_HOME, PAUSE_PAGES, START_PAGES, WHEEL, fillsWindow, hasWalk, initialState, isPlaying, nameOf, step, type GameInput, type GameState } from "./machine";
import { MENU, PAUSE_MENU, START_MENU, WHEEL_MENU, pagesOf } from "./menu";
import { BEARDS, DEFAULT_LOOK, LENGTHS, LOOK_PARTS, MOUSTACHES, NAME_LENGTH, OWN_INK, PRINTS, SEXES, STYLES, cleanLook, colourOf, colourTextId, inkedRows, lookTextIds, paletteOf, printMain, withLook } from "./look";
import { SAVE_VERSION, createSaves, emptySave, parseSave, type SaveDoc } from "./save";
import { SETTINGS, cleanValue, cleanValues, defaultValues, isPhoneScreen, settingTextIds, shownSettings, storedValues, withValue } from "./settings";
import { textsOf } from "@/explain/texts";
import { APPROVED_LANGUAGES, approvedTextProblems, type Approved } from "@/test/approved";

const sources = import.meta.glob<string>(["./*.ts", "!./*.test.ts"], { query: "?raw", import: "default", eager: true });

/** every state the game can be in, found by sending every input from every state found so far */
function everyState(): GameState[] {
  const inputs: GameInput[] = [
    { type: "ready" },
    { type: "back" },
    { type: "play" },
    { type: "play", fresh: true },
    ...pagesOf().map((page): GameInput => ({ type: "open", page })),
    ...START_PAGES.map((page): GameInput => ({ type: "open", page })),
    { type: "task" },
    { type: "wheel" },
    { type: "menu" },
    { type: "overview" },
    { type: "pause" },
    { type: "resume" },
    { type: "act", on: true },
    { type: "act", on: false },
    { type: "travel" },
    { type: "plan", open: true },
    { type: "plan", open: false },
    { type: "room", id: "throne" },
    { type: "room", id: null },
    { type: "owner", on: true },
    { type: "owner", on: false },
    { type: "exit" },
  ];
  const seen = new Map<string, GameState>();
  const open: GameState[] = [initialState(), initialState(true)];
  while (open.length) {
    const s = open.pop() as GameState;
    const key = JSON.stringify(s);
    if (seen.has(key)) continue;
    seen.set(key, s);
    for (const input of inputs) open.push(step(s, input).state);
  }
  return [...seen.values()];
}

describe("The rules of the game", () => {
  it("read nothing of the page and draw nothing: no file of them names the window, the document, React or three", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(5);
    for (const [name, text] of Object.entries(sources)) {
      const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
      expect(/\b(window|document|navigator|localStorage)\b/.test(code), name).toBe(false);
      expect(/from\s+["'](react|three|@kit|@\/)/.test(code), name).toBe(false);
    }
  });
});

describe("The states of the game", () => {
  const all = everyState();

  it("are a finite set, and every one has a name", () => {
    expect(all.length).toBeGreaterThan(10);
    expect(all.length).toBeLessThan(80);
    for (const s of all) expect(nameOf(s)).toMatch(/^[a-z]+(\.[a-z]+)?$/);
    expect(new Set(all.map(nameOf))).toEqual(
      new Set(["loading", "start", ...START_PAGES.map((p) => `start.${p}`), "walk", "action", ...pagesOf().map((p) => `pause.${p}`), `pause.${PAUSE_HOME}`, "pause.task", `pause.${WHEEL}`, "overview", "overview.plan", "overview.room", "owner", "owner.plan", "owner.room"]),
    );
  });

  it("all answer Escape: it changes the state or leaves for the village, in every state but the first loading, which has nothing behind it", () => {
    for (const s of all) {
      const made = step(s, { type: "back" });
      const does = JSON.stringify(made.state) !== JSON.stringify(s) || made.effects.length > 0;
      expect(does, JSON.stringify(s)).toBe(s.id === "loading" && s.to === "start" ? false : true);
    }
  });

  it("have no dead end: from every state the start screen and the village are reached in a few presses, Escape and the items of the menus being all that is pressed", () => {
    const pressed: GameInput[] = [{ type: "back" }, { type: "ready" }, { type: "overview" }, { type: "exit" }];
    for (const first of all) {
      let front: GameState[] = [first];
      let start = first.id === "start";
      let village = false;
      for (let n = 0; n < 6 && !(start && village); n++) {
        const next: GameState[] = [];
        for (const s of front) {
          for (const input of pressed) {
            const made = step(s, input);
            if (made.effects.includes("exit")) village = true;
            if (made.state.id === "start") start = true;
            next.push(made.state);
          }
        }
        front = next;
      }
      expect(start && village, JSON.stringify(first)).toBe(true);
    }
  });

  it("go from the loading to the start screen, by one press into the walk, by Escape into the pause and back", () => {
    let s = initialState();
    expect(nameOf(s)).toBe("loading");
    s = step(s, { type: "ready" }).state;
    expect(nameOf(s)).toBe("start");
    s = step(s, { type: "play" }).state;
    expect(s).toEqual({ id: "loading", to: "walk" });
    s = step(s, { type: "ready" }).state;
    expect(nameOf(s)).toBe("walk");
    for (let n = 0; n < 10; n++) {
      s = step(s, { type: "back" }).state;
      expect(nameOf(s)).toBe(`pause.${PAUSE_HOME}`);
      s = step(s, n % 2 ? { type: "back" } : { type: "resume" }).state;
      expect(nameOf(s)).toBe("walk");
    }
  });

  it("stand the hero up by Escape in an action, and come back to the action from a pause opened over it", () => {
    let s: GameState = { id: "action" };
    expect(step(s, { type: "back" })).toEqual({ state: { id: "walk" }, effects: ["stand"] });
    s = step(s, { type: "pause" }).state;
    expect(s).toEqual({ id: "pause", page: PAUSE_HOME, over: "action" });
    expect(step(s, { type: "resume" }).state).toEqual({ id: "action" });
    // the hero stood up under the pause: the pause comes back to the walk
    expect(step(step(s, { type: "act", on: false }).state, { type: "resume" }).state).toEqual({ id: "walk" });
  });

  it("go one step back in the pause: from a page to the first page, from the first page to the walk", () => {
    let s: GameState = { id: "pause", page: "controls", over: "walk" };
    s = step(s, { type: "back" }).state;
    expect(nameOf(s)).toBe(`pause.${PAUSE_HOME}`);
    expect(nameOf(step(s, { type: "back" }).state)).toBe("walk");
  });

  it("open the quick menu over the walk and over an action by its own input, and shut it by the same input and by Escape; a sheet opened from it has the menu behind it", () => {
    for (const over of ["walk", "action"] as const) {
      const s = step({ id: over }, { type: "wheel" }).state;
      expect(s).toEqual({ id: "pause", page: WHEEL, over });
      expect(nameOf(s)).toBe(`pause.${WHEEL}`);
      expect(step(s, { type: "wheel" }).state).toEqual({ id: over });
      expect(step(s, { type: "resume" }).state).toEqual({ id: over });
    }
    const wheel: GameState = { id: "pause", page: WHEEL, over: "walk" };
    expect(step(wheel, { type: "back" })).toEqual({ state: { id: "walk" }, effects: [] });
    // every page an item of the circle opens is a sheet of the menu over the game, and Escape on it comes to the menu; the map is shut straight into the game
    for (const page of pagesOf(WHEEL_MENU)) {
      const sheet = step(wheel, { type: "open", page }).state;
      expect(nameOf(sheet), page).toBe(`pause.${page}`);
      expect(nameOf(step(sheet, { type: "back" }).state), page).toBe(page === "map" ? "walk" : `pause.${PAUSE_HOME}`);
    }
    // the input means nothing anywhere else: on the start screen, in the menu over the game, on a sheet of it, in the view from above
    for (const s of [{ id: "start", page: null }, { id: "pause", page: PAUSE_HOME, over: "walk" }, { id: "pause", page: "map", over: "walk" }, { id: "overview", owner: false, plan: false, room: null }] as GameState[]) {
      expect(step(s, { type: "wheel" }).state, JSON.stringify(s)).toEqual(s);
    }
  });

  it("open the walk with the pause on when the mouse was let go while the walk was brought", () => {
    const s = step({ id: "loading", to: "walk" }, { type: "pause" }).state;
    expect(s).toEqual({ id: "loading", to: "pause" });
    expect(nameOf(step(s, { type: "ready" }).state)).toBe(`pause.${PAUSE_HOME}`);
  });

  it("open the menu by one Escape from the view from above, wherever it stands: outside, in a room, with the plan open", () => {
    for (const s of [{ id: "overview", owner: false, plan: false, room: null }, { id: "overview", owner: false, plan: false, room: "throne" }, { id: "overview", owner: true, plan: true, room: "throne" }] as GameState[]) {
      expect(nameOf(step(s, { type: "back" }).state), JSON.stringify(s)).toBe("start");
    }
    // over the game the first item of the menu goes on with the game
    expect(step({ id: "pause", page: PAUSE_HOME, over: "walk" }, { type: "play" }).state).toEqual({ id: "walk" });
    // the view of a grown-up that a walk was entered from is come back to from the pause of that walk
    expect(step({ id: "pause", page: PAUSE_HOME, over: "walk" }, { type: "overview", owner: true }).state).toEqual({ id: "overview", owner: true, plan: false, room: null });
  });

  it("say which states lead the hero, hold the walk and fill the window", () => {
    expect(all.filter(isPlaying).map(nameOf).sort()).toEqual(["action", "walk"]);
    expect(hasWalk({ id: "pause", page: "map", over: "walk" })).toBe(true);
    expect(hasWalk({ id: "start", page: null })).toBe(false);
    expect(all.filter((s) => !fillsWindow(s)).every((s) => s.id === "overview")).toBe(true);
  });
});

describe("The game as one thing", () => {
  it("says on the bus that the state changed, that the pause was opened and closed, and that a setting was changed", () => {
    const bus = createBus();
    const game = createGame({ state: { id: "walk" }, settings: defaultValues() }, bus);
    const heard: string[] = [];
    bus.on("*", (e) => heard.push(e.type));
    let told = 0;
    game.subscribe(() => told++);
    game.send({ type: "back" });
    game.send({ type: "open", page: "controls" });
    game.send({ type: "resume" });
    expect(heard).toEqual(["state", "pause.open", "state", "state", "pause.close"]);
    expect(bus.count("state")).toBe(3);
    game.set("sensitivity", 5);
    expect(game.get().settings.sensitivity).toBe(2);
    expect(heard.at(-1)).toBe("setting");
    game.set("sensitivity", 2);
    game.set("nothing", 1);
    expect(bus.count("setting")).toBe(1);
    expect(told).toBe(4);
    expect(bus.count()).toBe(6);
  });

  it("hears one type of event or all, and stops hearing", () => {
    const bus = createBus();
    const pressed: string[] = [];
    const off = bus.on("menu.press", (e) => pressed.push(e.id));
    bus.emit({ type: "menu.press", id: "a" });
    bus.emit({ type: "menu.hover", id: "b" });
    off();
    bus.emit({ type: "menu.press", id: "c" });
    expect(pressed).toEqual(["a"]);
    expect(bus.counts()).toEqual({ "menu.press": 2, "menu.hover": 1 });
  });
});

describe("The actions and their keys", () => {
  it("are the actions of the description, each once, with the keys named by their place and shown in Latin letters", () => {
    expect(ACTIONS.map((a) => a.id).sort()).toEqual(["bare", "free", "fullscreen", "interact", "jump", "look", "map", "move", "pause", "run", "turn", "view", "wheel", "zoom"]);
    for (const action of ACTIONS) {
      for (const key of action.keys) {
        expect(key.code, action.id).toMatch(/^(Key[A-Z]|Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Alt(Left|Right)|Space|Escape)$/);
        expect(key.label, action.id).toMatch(/^([A-Z]|[↑↓←→]|Shift|Alt|Space|Esc)$/);
      }
    }
    expect(labelsOf(ACTIONS.find((a) => a.id === "move")!)).toEqual(["W", "A", "S", "D", "↑", "←", "↓", "→"]);
  });

  it("give one key to one action: no key is bound twice", () => {
    const codes = ACTIONS.flatMap((a) => a.keys.map((k) => k.code));
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("hear only the actions that are in the game, and show only those a device can do", () => {
    const list = ACTIONS.map((a) => (a.id === "jump" ? { ...a, enabled: false } : a.id === "interact" ? { ...a, enabled: true } : a));
    expect(actionOfKey("Space", list)).toBeNull();
    expect(actionOfKey("KeyF", list)?.action.id).toBe("interact");
    expect(keyLabel("interact", list)).toBe("F");
    expect(keyLabel("jump", list)).toBeNull();
    expect(shownActions(false, list).some((a) => a.id === "jump")).toBe(false);
    expect(shownActions(true, list).every((a) => a.touch !== null)).toBe(true);
    expect(shownActions(true, list).some((a) => a.id === "fullscreen")).toBe(false);
  });

  it("sum the keys held on each axis", () => {
    expect(axesOf(["KeyW", "KeyD"])).toEqual({ forward: 1, right: 1, turn: 0 });
    expect(axesOf(["KeyW", "ArrowUp", "KeyS"])).toEqual({ forward: 1, right: 0, turn: 0 });
    expect(axesOf(["KeyQ", "KeyX"])).toEqual({ forward: 0, right: 0, turn: -1 });
  });
});

describe("The settings", () => {
  it("are the settings of the description, each with a value to begin with that it can hold", () => {
    expect(SETTINGS.map((s) => s.id)).toEqual(["camera", "time", "cycle", "sensitivity", "music", "effects", "graphics", "quality", "fullscreen", "orientation", "icons", "buttons", "travel"]);
    for (const s of SETTINGS) expect(cleanValue(s, s.default), s.id).toBe(s.default);
  });

  it("begin the walk in the first person, and keep the view a player chose", () => {
    expect(defaultValues().camera).toBe("first");
    expect(cleanValues({ camera: "third" }).camera).toBe("third");
  });

  it("hold a value to what the setting can be, and read a record that is wrong as the values to begin with", () => {
    expect(withValue(defaultValues(), "sensitivity", 1.234).sensitivity).toBe(1.2);
    expect(withValue(defaultValues(), "sensitivity", -3).sensitivity).toBe(0.3);
    expect(withValue(defaultValues(), "camera", "side").camera).toBe("first");
    expect(cleanValues({ sensitivity: "fast", camera: "third", other: 1 })).toEqual({ ...defaultValues(), camera: "third" });
    expect(cleanValues(null)).toEqual(defaultValues());
  });

  it("show only what acts in the game and the device can do, and keep only what is kept", () => {
    const on = SETTINGS.map((s) => ({ ...s, enabled: s.id === "fullscreen" || s.id === "sensitivity" }));
    expect(shownSettings({ touch: false, fullscreen: true }, on).map((s) => s.id)).toEqual(["sensitivity", "fullscreen"]);
    expect(shownSettings({ touch: true, fullscreen: false }, on).map((s) => s.id)).toEqual(["sensitivity"]);
    expect(shownSettings({ touch: false, fullscreen: true }, SETTINGS).every((s) => s.enabled)).toBe(true);
    expect("fullscreen" in storedValues(defaultValues())).toBe(false);
  });

  it("hold a phone sideways to begin with, keep the choice, and show the setting of it on a phone only", () => {
    expect(defaultValues().orientation).toBe("landscape");
    expect(cleanValues({ orientation: "any" }).orientation).toBe("any");
    expect(cleanValues({ orientation: "upside" }).orientation).toBe("landscape");
    expect(storedValues(defaultValues()).orientation).toBe("landscape");
    const ids = (device: Parameters<typeof shownSettings>[0]) => shownSettings(device).map((s) => s.id);
    expect(ids({ touch: true, fullscreen: true, phone: true })).toContain("orientation");
    expect(ids({ touch: true, fullscreen: true, phone: false })).not.toContain("orientation");
    expect(ids({ touch: false, fullscreen: true })).not.toContain("orientation");
  });

  it("tell a phone from a tablet and a computer by the finger and the short side of the screen", () => {
    expect(isPhoneScreen(true, 390, 844)).toBe(true);
    expect(isPhoneScreen(true, 915, 412)).toBe(true);
    expect(isPhoneScreen(true, 820, 1180)).toBe(false);
    expect(isPhoneScreen(false, 390, 844)).toBe(false);
    expect(isPhoneScreen(false, 1920, 1080)).toBe(false);
  });
});

describe("The menus", () => {
  it("are one list of data, shown on the start screen and over the game alike: play, the view from above, the hero, the settings, the controls, the saves; over the game the map as well", () => {
    // no sheet of how the game is played: the game shows it by its play and its story (the owner, 22.12.2026)
    expect(START_MENU.map((i) => i.id)).toEqual(["start.play", "start.overview", "start.hero", "start.cards", "start.settings", "pause.controls", "start.saves"]);
    expect(PAUSE_MENU.map((i) => i.id)).toEqual(["start.play", "start.overview", "pause.map", "start.hero", "start.cards", "start.settings", "pause.controls", "start.saves"]);
    // the menu alone is no sheet of it, and every sheet an item opens is one the rules know
    expect(pagesOf()).not.toContain(PAUSE_HOME);
    expect(pagesOf().every((page) => PAUSE_PAGES.includes(page))).toBe(true);
    expect(pagesOf(START_MENU).every((page) => START_PAGES.includes(page))).toBe(true);
    const ids = MENU.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    // over the game the menu has no item of its own for going on: the first item, "play", is the one that goes on with the game
    expect(MENU.some((i) => ["pause.resume", "pause.menu", "pause.settings"].includes(i.id))).toBe(false);
    expect(PAUSE_MENU[0]).toMatchObject({ id: "start.play", do: "play" });
  });

  it("have a quick menu, a circle round the hero: the map, the change of the view, the switch of day and night, the settings, the controls, the main menu", () => {
    expect(WHEEL_MENU.map((i) => i.id)).toEqual(["pause.map", "action.view", "wheel.time", "start.settings", "pause.controls", "pause.menu"]);
    expect(pagesOf(WHEEL_MENU).every((page) => PAUSE_PAGES.includes(page))).toBe(true);
    expect(pagesOf(WHEEL_MENU)).not.toContain(WHEEL);
    // the item that turns a setting names a setting the game has
    for (const item of WHEEL_MENU) if (item.do === "toggle") expect(SETTINGS.some((s) => s.id === item.setting), item.id).toBe(true);
    const ids = WHEEL_MENU.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("The words of the game", () => {
  it("are in the approved file castle/game in the four languages, no more and no fewer: every item of a menu, every setting with its options (shown yet or not), every action and the way a mouse and a finger do it", () => {
    const own = ["game.title", "game.loading", "start.continue", "start.line", "pause.title", "pause.button", "menu.back", "settings.title", "settings.help", "controls.title", "map.title", "overview.play", "overview.child", "overview.outside", "overview.inside", "overview.rooms", "overview.prev", "overview.next", "overview.menu", "overview.hint", "overview.bare", "map.world", "map.where", "map.here", "map.return", "map.place.village", "map.place.castle", "map.shut", "map.door", "wheel.title", "pause.resume", "pause.settings", "pause.overview", "saves.title", "saves.note", "saves.all", "saves.all.note", "saves.houses", "saves.houses.note", "saves.castle", "saves.castle.note", "saves.sure", "saves.cancel", "saves.more", "saves.file", "saves.grownup", "settings.language", "start.exit", "sign.castle", "sign.castle.prompt", "sign.house.prompt", "sign.house.again.prompt", "sign.house.done", "sign.house.rebuild", "sign.back", "sign.close", ...["title", "prompt", "ask.one", "ask.signs", "ask.brackets", "ask.both", "stones", "brackets", "place", "lamps", "wrong", "none", "open", "hint.1", "hint.2", "hint.3", "hint.4", "hint.5", "hint.6"].map((id) => `runes.${id}`),"turn.hint", "settings.fullscreen.home"];
    const ids = [
      ...own,
      ...[...START_MENU, ...PAUSE_MENU, ...WHEEL_MENU].map((i) => i.id),
      ...settingTextIds(),
      ...lookTextIds(),
      ...ACTIONS.flatMap((a) => [`action.${a.id}`, ...(a.pointer ? [`how.${a.pointer}`] : []), ...(a.touch ? [`how.${a.touch}`] : [])]),
    ];
    const files: Approved = Object.fromEntries(APPROVED_LANGUAGES.map((code) => [code, textsOf("castle/game", code) ?? undefined]));
    expect(approvedTextProblems(files, [...new Set(ids)])).toEqual([]);
  });

  it("name the settings as the description does", () => {
    const ru = textsOf("castle/game", "ru")?.lines ?? {};
    expect([ru["settings.camera.third"], ru["settings.camera.first"], ru["settings.time.day"], ru["settings.time.night"], ru["settings.cycle"]]).toEqual(["От третьего лица", "От первого лица", "День", "Ночь", "Смена дня и ночи"]);
    expect([ru["settings.sensitivity.mouse"], ru["settings.sensitivity.touch"], ru["settings.effects"], ru["settings.quality"], ru["settings.fullscreen"]]).toEqual(["Чувствительность мыши", "Чувствительность поворота", "Громкость эффектов", "Качество картинки", "Полный экран"]);
    expect(ru["settings.cycle.help"]).toBe("Когда галочка стоит, день и ночь сменяются сами");
  });
});

describe("The save of the game", () => {
  const hero = { place: "throne", by: "portal", x: 1.5, z: -2, floor: 0, yaw: 0.7, pitch: -0.1 };

  it("is a document with a number of version that is read back as it was written", () => {
    let kept: unknown = undefined;
    const saves = createSaves({ read: () => kept, write: (doc) => ((kept = JSON.parse(JSON.stringify(doc))), true) });
    expect(saves.load()).toEqual(emptySave());
    const look = { ...DEFAULT_LOOK, hair: "brown", skin: "tone4", top: "mint", trousers: "navy", print: "star", style: "short", name: "Миша" };
    const doc: SaveDoc = { version: SAVE_VERSION, hero, settings: { ...defaultValues(), sensitivity: 1.6 }, look };
    expect(saves.save(doc)).toBe(true);
    const back = saves.load();
    expect(back.hero).toEqual(hero);
    expect(back.settings.sensitivity).toBe(1.6);
    expect(back.look).toEqual(look);
    expect("fullscreen" in (kept as SaveDoc).settings).toBe(false);
  });

  it("reads a document kept before the editor of the hero (no look) with the hero as it always was, and puts a part of a look it does not know back", () => {
    const old = { version: SAVE_VERSION, hero, settings: { camera: "third" } };
    const read = parseSave(JSON.parse(JSON.stringify(old)));
    expect(read.hero).toEqual(hero);
    expect(read.settings.camera).toBe("third");
    expect(read.look).toEqual(DEFAULT_LOOK);
    expect(parseSave({ ...old, look: { hair: "green", top: "red", print: 5, name: 7 } }).look).toEqual({ ...DEFAULT_LOOK, top: "red" });
  });

  it("reads a broken document, one of another version, and a backend that throws, as the empty one", () => {
    expect(parseSave("x")).toEqual(emptySave());
    expect(parseSave({ version: 2, hero })).toEqual(emptySave());
    expect(parseSave({ version: SAVE_VERSION, hero: { ...hero, x: "1" }, settings: [] })).toEqual(emptySave());
    const broken = createSaves({
      read: () => {
        throw new Error("no storage");
      },
      write: () => {
        throw new Error("no storage");
      },
    });
    expect(broken.load()).toEqual(emptySave());
    expect(broken.save(emptySave())).toBe(false);
  });
});

describe("The look of the hero", () => {
  it("begins as the hero always was: pink hair in a ponytail, a white top with a cat, violet trousers, no beard, no name, and 'other'", () => {
    expect(DEFAULT_LOOK).toEqual({ hair: "pink", skin: "tone2", top: "white", trousers: "violet", print: "cat", style: "ponytail", ink: "own", name: "", sex: "other", beard: "none", moustache: "none", beardLength: "medium", beardColour: "same" });
    expect(cleanLook(undefined)).toEqual(DEFAULT_LOOK);
    expect(paletteOf("hair").find(([id]) => id === "pink")?.[1]).toBe("#f39cc4");
  });

  it("has a few pictures for the top and a few hairstyles, each named in the four languages", () => {
    // the dark cat the hero always wore is kept (now named a little devil), and a cute ginger kitty comes first
    expect(PRINTS).toEqual(["kitty", "bunny", "heart", "star", "cat", "none"]);
    expect(STYLES).toEqual(["ponytail", "short", "long", "pigtails"]);
    for (const part of ["hair", "skin", "top", "trousers"] as const) expect(paletteOf(part).length, part).toBeGreaterThanOrEqual(12);
  });

  it("names every colour, picture and hairstyle of look.json in every language: no name is shown as its key", () => {
    const keys = [
      ...LOOK_PARTS.flatMap((part) => paletteOf(part).map(([id]) => colourTextId(part, id))),
      ...LOOK_PARTS.map((part) => `look.${part}`),
      ...PRINTS.map((p) => `look.print.${p}`),
      ...STYLES.map((s) => `look.style.${s}`),
    ];
    for (const code of APPROVED_LANGUAGES) {
      const lines = textsOf("castle/game", code)?.lines ?? {};
      for (const key of keys) {
        expect(typeof lines[key] === "string" && lines[key].trim().length > 0, `${code} ${key}`).toBe(true);
        expect(lines[key].includes("look."), `${code} ${key}`).toBe(false);
      }
    }
  });

  it("keeps every colour of an old save: the ids of before are still in the palettes", () => {
    const before = { hair: ["pink", "brown", "black", "golden", "orange", "lilac"], skin: ["tone1", "tone2", "tone3", "tone4", "tone5"], top: ["white", "pink", "yellow", "mint", "blue", "red"], trousers: ["violet", "navy", "green", "brown", "grey", "pink"] } as const;
    for (const [part, ids] of Object.entries(before) as [keyof typeof before, readonly string[]][]) {
      const now = paletteOf(part).map(([id]) => id);
      for (const id of ids) expect(now, `${part}.${id}`).toContain(id);
    }
    expect(cleanLook({ ...DEFAULT_LOOK, print: "cat", skin: "tone5" })).toMatchObject({ print: "cat", skin: "tone5" });
  });

  it("colours the picture on the top: a save of before (no colour) keeps each picture in its own colour; a colour chosen recolours the main mark only", () => {
    const old = { hair: "brown", skin: "tone4", top: "mint", trousers: "navy", print: "star", style: "short", name: "Миша" };
    expect(cleanLook(old)).toEqual({ ...DEFAULT_LOOK, ...old, ink: OWN_INK });
    const hero = { place: "throne", by: "portal", x: 1.5, z: -2, floor: 0, yaw: 0.7, pitch: -0.1 };
    expect(parseSave({ version: SAVE_VERSION, hero, settings: {}, look: old }).look).toEqual({ ...DEFAULT_LOOK, ...old, ink: OWN_INK });
    expect(cleanLook({ ...old, ink: "plaid" }).ink).toBe(OWN_INK);
    expect(withLook(DEFAULT_LOOK, "ink", "pink").ink).toBe("pink");
    for (const print of PRINTS) {
      const main = printMain(print);
      if (!main) continue;
      const inked = inkedRows(print, "pink").join("");
      expect(inked, print).not.toContain(main);
      expect(inked.replaceAll("C", main), print).toBe(inkedRows(print, OWN_INK).join(""));
    }
    // the eyes and the nose of the kitty keep their colours
    expect(inkedRows("kitty", "pink").join("")).toMatch(/P.*N/);
  });

  it("keeps a girl, a boy or another as a name only, and a beard, a moustache, their length and colour for everyone", () => {
    const old = { hair: "brown", skin: "tone4", top: "mint", trousers: "navy", print: "star", style: "short", ink: "own", name: "Миша" };
    const none = { beard: "none", moustache: "none", beardLength: "medium", beardColour: "same" };
    const hero = { place: "throne", by: "portal", x: 1.5, z: -2, floor: 0, yaw: 0.7, pitch: -0.1 };
    // a save of before has no choice and no beard: "other" and none; a save of the time of `body` keeps that choice as the sex, and `body` itself is gone
    expect(parseSave({ version: SAVE_VERSION, hero, settings: {}, look: old }).look).toEqual({ ...old, sex: "other", ...none });
    for (const body of ["girl", "boy"]) {
      const read = parseSave({ version: SAVE_VERSION, hero, settings: {}, look: { ...old, body } }).look;
      expect(read).toEqual({ ...old, sex: body, ...none });
      expect("body" in read).toBe(false);
    }
    expect(cleanLook({ ...old, sex: "dragon", beard: "plaid", moustache: "plaid", beardLength: "plaid", beardColour: "plaid" })).toMatchObject({ sex: "other", ...none });
    // a save of the time the beard was one choice: its shape, moustache and length; the colour is kept
    const before = { short: ["wide", "none", "short"], goatee: ["goatee", "thin", "short"], full: ["bushy", "brush", "medium"], long: ["bushy", "brush", "long"] };
    for (const [beard, [shape, moustache, beardLength]] of Object.entries(before)) {
      expect(parseSave({ version: SAVE_VERSION, hero, settings: {}, look: { ...old, beard, beardColour: "golden" } }).look).toMatchObject({ beard: shape, moustache, beardLength, beardColour: "golden" });
    }
    expect(SEXES).toEqual(["girl", "boy", "other"]);
    expect(BEARDS).toEqual(["none", "narrow", "wide", "bushy", "sparse", "goatee", "chinstrap", "square"]);
    expect(MOUSTACHES).toEqual(["none", "thin", "brush", "handlebar", "droopy", "pencil"]);
    expect(LENGTHS).toEqual(["short", "medium", "long"]);
    // the choice changes nothing else: every hairstyle, picture, beard, moustache, length and colour is for every choice, in any pair
    for (const sex of SEXES) {
      const look = withLook(DEFAULT_LOOK, "sex", sex);
      expect(look).toEqual({ ...DEFAULT_LOOK, sex });
      for (const style of STYLES) expect(withLook(look, "style", style).style).toBe(style);
      for (const beard of BEARDS) {
        for (const moustache of MOUSTACHES) {
          for (const beardLength of LENGTHS) expect(withLook(withLook(withLook(look, "beard", beard), "moustache", moustache), "beardLength", beardLength)).toMatchObject({ beard, moustache, beardLength });
        }
      }
      for (const print of PRINTS) expect(withLook(look, "print", print).print).toBe(print);
      for (const part of LOOK_PARTS) for (const [id] of paletteOf(part)) expect(withLook(look, part, id)[part]).toBe(id);
    }
    // the colour of the beard is that of the hair, or one of the colours of the hair
    expect(paletteOf("beardColour").map(([id]) => id)).toEqual(["same", ...paletteOf("hair").map(([id]) => id)]);
    expect(colourOf(withLook(DEFAULT_LOOK, "hair", "black"), "beardColour")).toBe(colourOf(withLook(DEFAULT_LOOK, "hair", "black"), "hair"));
    expect(colourOf(withLook(DEFAULT_LOOK, "beardColour", "golden"), "beardColour")).toBe("#f2d27a");
  });

  it("changes one part at a time and refuses what it cannot hold", () => {
    expect(withLook(DEFAULT_LOOK, "style", "pigtails").style).toBe("pigtails");
    expect(withLook(DEFAULT_LOOK, "style", "short")).toMatchObject({ style: "short", hair: "pink" });
    expect(withLook(DEFAULT_LOOK, "hair", "plaid")).toBe(DEFAULT_LOOK);
    expect(withLook(DEFAULT_LOOK, "hair", "pink")).toBe(DEFAULT_LOOK);
  });

  it("keeps a name of a few letters: no spaces before it and no longer than the longest name", () => {
    expect(withLook(DEFAULT_LOOK, "name", "  Аня").name).toBe("Аня");
    expect(withLook(DEFAULT_LOOK, "name", "Анна Мария").name).toBe("Анна Мария");
    expect([...withLook(DEFAULT_LOOK, "name", "Абвгдеёжзийклмнопр").name].length).toBe(NAME_LENGTH);
    expect(NAME_LENGTH).toBe(14);
  });

  it("is a part of the game: changed, it is said on the bus once", () => {
    const bus = createBus();
    const game = createGame({ state: { id: "walk" }, settings: defaultValues() }, bus);
    expect(game.get().look).toEqual(DEFAULT_LOOK);
    game.setLook({ ...DEFAULT_LOOK, hair: "black" });
    game.setLook({ ...DEFAULT_LOOK, hair: "black" });
    expect(game.get().look.hair).toBe("black");
    expect(bus.count("look")).toBe(1);
  });
});

describe("A new game", () => {
  it("opens with the editor of the hero over the walk, and 'done' goes into the walk; a game that is continued goes straight into the walk", () => {
    let s = step({ id: "start", page: null }, { type: "play", fresh: true }).state;
    expect(s).toEqual({ id: "loading", to: "hero" });
    expect(hasWalk(s)).toBe(true);
    s = step(s, { type: "ready" }).state;
    expect(s).toEqual({ id: "pause", page: "hero", over: "walk" });
    expect(step(s, { type: "resume" }).state).toEqual({ id: "walk" });
    expect(step({ id: "start", page: null }, { type: "play" }).state).toEqual({ id: "loading", to: "walk" });
    // the editor is a sheet of the menu, on the start screen and over the game
    expect(START_PAGES).toContain("hero");
    expect(PAUSE_PAGES).toContain("hero");
    expect(step({ id: "start", page: null }, { type: "open", page: "hero" }).state).toEqual({ id: "start", page: "hero" });
  });
});
