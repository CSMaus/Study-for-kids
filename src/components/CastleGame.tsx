import { useNavigate } from "@tanstack/react-router";
import { Suspense, lazy, useEffect, useId, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { GameWheel, type GameIconName } from "@kit/components/game-menu";
import { GameAim, GameBook, GameChoice, GameClose, GameCover, GameHelp, GameHint, GameHud, GameIcon, GameItem, GameKey, GameKeys, GameOption, GameMain, GamePage, GameRound, GameRow, GameScrim, GameSlider, GameSwitch, GameText, GameTitle, GameToast, GameTouch, GameTurn } from "@kit/components/game-menu";
import { noticeOf } from "@/castle/state/notice";
import type { CastleState } from "@/castle/types";
import { lineText } from "@/explain/texts";
import { keyLabel, labelsOf, shownActions, type ActionId } from "@/game/actions";
import type { Game } from "@/game/game";
import { PAUSE_HOME, TASK, WHEEL, isPlaying, type GameInput } from "@/game/machine";
import { PAUSE_MENU, START_MENU, WHEEL_MENU, type MenuItem } from "@/game/menu";
import { optionTitle, shownSettings, titleOf, type SettingDef, type SettingValues } from "@/game/settings";
import { canFullscreen, changeSetting, holdLandscape, homeScreenHint, isPhone, isStandalone, isTouch, needsTurn } from "@/lib/castleGame";
import { useUpright } from "@/components/TurnHint";
import { CardsFrame, cardsHere } from "@/components/CardsFrame";
import { startOver, type StartOver } from "@/lib/gameReset";
import { LANGUAGES } from "@/lib/site";
import type { CastleGame } from "@/lib/useCastleGame";
import { useReducedMotion } from "@/lib/motion";
import { backdropDrawn, backdropPicture, leaveByCubes } from "@/lib/travelPages";
import { batonWaiting } from "@/world/travel/handoff";

/**
 * the screens the game of the castle has of its own (docs/story-pack-k2-cas-fix/20-MENU.md): the loading screen, the start screen, the pause as a book of two pages, the settings, the list of
 * the controls, and in the walk the buttons in the corners (the menu, the map, the settings; 30-GAME-SCREEN.md, section 4). what a screen holds comes from the lists of data (src/game/menu.json, settings.json, actions.json) and its words from the approved file
 * `castle/game`; the look is the kit's (`game-menu`). the game itself is held by the page (src/lib/useCastleGame.ts), and the rules of what comes after what are the machine's
 * (src/game/machine.ts): nothing here decides a state.
 */

const say = (id: string, values?: Record<string, string>): string => lineText("castle/game", id, values);

/** the editor of the hero draws the hero with three, which the start screen does not wait for: it is brought when it is opened */
const HeroEditor = lazy(() => import("./HeroEditor").then((m) => ({ default: m.HeroEditor })));

type ItemsProps = { items: readonly MenuItem[]; game: Game; press: (input: GameInput) => void; page: string | null; owner: boolean; labelOf?: (item: MenuItem) => string; idOf?: (item: MenuItem) => string; fresh?: boolean; cubes?: boolean };

/**
 * the items of a menu, from its list: each says on the bus that the pointer came over it and that it was pressed, and sends the game what its line of data says. `fresh`: "play" begins a new
 * game; `cubes`: "play" goes into the walk by a passage of cubes (the start screen)
 */
function Items({ items, game, press, page, owner, labelOf, idOf, fresh = false, cubes = false }: ItemsProps) {
  const still = useReducedMotion();
  const inputOf = (item: MenuItem): GameInput =>
    item.do === "play" ? { type: "play", fresh } : item.do === "overview" ? { type: "overview", owner } : { type: "open", page: item.page ?? "" };
  return (
    <>
      {items.map((item) => {
        const id = idOf?.(item) ?? item.id;
        return (
          <GameItem
            key={item.id}
            data-game={id}
            main={item.main}
            active={item.do === "page" && item.page === page}
            onPointerEnter={() => game.bus.emit({ type: "menu.hover", id })}
            onClick={() => {
              game.bus.emit({ type: "menu.press", id });
              // Play is the press a browser wants before it fills the screen and fixes it sideways: a phone held sideways by the setting is held so from here
              if (item.do === "play" && game.get().settings.orientation === "landscape") holdLandscape();
              // into the walk from the start screen: the menu's picture falls apart into cubes and the walk is put together (world/travel/handoff.ts); the walk then needs no loading screen
              const picture = cubes && item.do === "play" && !fresh ? backdropPicture() : null;
              if (cubes && item.do === "play" && !fresh && (picture || backdropDrawn())) {
                // this press is the player's: the sound is let in now, so the passage is heard from its first breath (not only once the walk is there)
                game.bus.emit({ type: "audio.allowed" });
                leaveByCubes({ to: "walk", tint: "wood", way: "page:menu:walk", still, say: (e) => game.bus.emit(e), picture, by: "other" }, () => press({ type: "play", fresh: false, cubes: batonWaiting("walk") }));
                return;
              }
              press(inputOf(item));
            }}
          >
            {item.icon && !item.main ? <GameIcon name={item.icon as GameIconName} /> : null}
            <span>{labelOf?.(item) ?? say(item.id)}</span>
          </GameItem>
        );
      })}
    </>
  );
}

/** the settings: what the list of data shows on this device, each with the control of its kind; a change acts at once and is kept */
/** the language of the whole game: the one setting that is the app's own (it is kept with the app's settings and not with the game's), so it is the first row of the settings */
function LanguageRow() {
  const { i18n } = useTranslation();
  const labelId = useId();
  return (
    <GameRow label={say("settings.language")} labelId={labelId} stacked>
      <GameChoice aria-labelledby={labelId}>
        {LANGUAGES.map((language) => (
          <GameOption key={language.code} data-setting={`language.${language.code}`} lang={language.code} chosen={i18n.language === language.code} onClick={() => void i18n.changeLanguage(language.code)}>
            {language.name}
          </GameOption>
        ))}
      </GameChoice>
    </GameRow>
  );
}

function SettingsPage({ game, settings }: { game: Game; settings: SettingValues }) {
  const base = useId();
  const [helped, setHelped] = useState<string | null>(null);
  const touch = isTouch();
  const full = canFullscreen();
  // the list as a device that can fill its screen has it: where the browser cannot (Safari on the iPhone), the setting of the full screen is not shown, and one line stands in its place
  const shown = shownSettings({ touch, fullscreen: true, phone: isPhone() });
  const hint = homeScreenHint(touch, full, isStandalone());
  const change = (def: SettingDef, value: string | number | boolean) => {
    game.bus.emit({ type: "menu.press", id: `settings.${def.id}` });
    changeSetting(game, def.id, value);
  };
  return (
    <>
      <GameTitle>{say("settings.title")}</GameTitle>
      <LanguageRow />
      {shown.map((def) => {
        const labelId = `${base}-${def.id}`;
        const title = say(titleOf(def, touch));
        const value = settings[def.id];
        if (def.needs === "fullscreen" && !full) {
          // no setting that does nothing: the way to the full screen there is, said in one line, or nothing at all
          return hint ? (
            <GameHint key={def.id} icon="home" data-setting-note={def.id}>
              {say(`settings.${def.id}.home`)}
            </GameHint>
          ) : null;
        }
        if (def.kind === "choice") {
          return (
            <GameRow key={def.id} label={title} labelId={labelId} stacked>
              <GameChoice aria-labelledby={labelId}>
                {def.options.map((option) => (
                  <GameOption key={option} data-setting={`${def.id}.${option}`} chosen={value === option} onClick={() => change(def, option)}>
                    {say(optionTitle(def, option))}
                  </GameOption>
                ))}
              </GameChoice>
            </GameRow>
          );
        }
        const help = def.help ? (
          <GameHelp aria-label={say("settings.help")} open={helped === def.id} note={say(`settings.${def.id}.help`)} noteId={`${labelId}-help`} onClick={() => setHelped((was) => (was === def.id ? null : def.id))} />
        ) : null;
        if (def.kind === "toggle") {
          return (
            <GameRow key={def.id} label={title} labelId={labelId}>
              <GameSwitch data-setting={def.id} aria-labelledby={labelId} on={value === true} onClick={() => change(def, value !== true)} />
              {help}
            </GameRow>
          );
        }
        return (
          <GameRow key={def.id} label={title} labelId={labelId}>
            <GameSlider data-setting={def.id} aria-labelledby={labelId} value={typeof value === "number" ? value : def.default} min={def.min} max={def.max} step={def.step} onValue={(next) => change(def, next)} />
            {help}
          </GameRow>
        );
      })}
    </>
  );
}

/** the actions that have a button of their own on the screen of the walk, with the icon of that button: the list of the controls draws the same icon by them */
const HUD_ICONS: Partial<Record<string, GameIconName>> = { pause: "menu", map: "map", wheel: "wheel" };
/** on a touch screen each gesture has its picture: the stick, a finger drawn across, two fingers pinched, and the buttons of the screen with their own icons */
const TOUCH_ICONS: Partial<Record<string, GameIconName>> = {
  stick: "stick",
  "stick.far": "stick",
  drag: "drag",
  pinch: "pinch",
  "button.jump": "jump",
  "button.act": "act",
  "button.pause": "menu",
  "button.wheel": "wheel",
  "button.map": "map",
};

/** the list of the controls, from the list of actions: on a screen with keys the keys of each action, on a screen that is touched the picture of how a finger does it */
function ControlsPage() {
  const touch = isTouch();
  return (
    <>
      <GameTitle>{say("controls.title")}</GameTitle>
      <div data-game="controls">
        {shownActions(touch).map((action) => (
          <GameKeys key={action.id} data-action={action.id} label={say(`action.${action.id}`)}>
            {touch ? (
              <GameTouch kind={action.touch ?? ""} icon={TOUCH_ICONS[action.touch ?? ""]}>
                {say(`how.${action.touch}`)}
              </GameTouch>
            ) : (
              <>
                {HUD_ICONS[action.id] ? <GameIcon name={HUD_ICONS[action.id]!} /> : null}
                {labelsOf(action).map((label) => (
                  <GameKey key={label}>{label}</GameKey>
                ))}
                {action.pointer ? say(`how.${action.pointer}`) : null}
              </>
            )}
          </GameKeys>
        ))}
      </div>
    </>
  );
}

const STARTS: readonly StartOver[] = ["all", "houses", "castle"];

/**
 * the saves: the game keeps itself, and here it is begun again, the whole of it, the houses of the village alone or the castle alone. a start over is asked twice (the button, then "yes"),
 * and when it is done the page is loaded again, so every part of it reads the new record from the beginning.
 */
function SavesPage({ game }: { game: Game }) {
  const [asked, setAsked] = useState<StartOver | null>(null);
  const navigate = useNavigate();
  const done = (what: StartOver) => {
    game.bus.emit({ type: "menu.press", id: `saves.${what}.sure` });
    if (startOver(what)) window.location.reload();
  };
  return (
    <>
      <GameTitle>{say("saves.title")}</GameTitle>
      <GameText>{say("saves.note")}</GameText>
      {STARTS.map((what) => (
        <GameRow key={what} label={say(`saves.${what}.note`)} stacked>
          {asked === what ? (
            <GameChoice>
              <GameOption data-game={`saves.${what}.sure`} chosen onClick={() => done(what)}>
                {say("saves.sure")}
              </GameOption>
              <GameOption data-game="saves.cancel" chosen={false} onClick={() => setAsked(null)}>
                {say("saves.cancel")}
              </GameOption>
            </GameChoice>
          ) : (
            <GameChoice>
              <GameOption data-game={`saves.${what}`} chosen={false} onClick={() => setAsked(what)}>
                {say(`saves.${what}`)}
              </GameOption>
            </GameChoice>
          )}
        </GameRow>
      ))}
      {/* the two pages that are for a grown-up: the file of the save (to carry it to another device) and the page for grown-ups */}
      <GameRow label={say("saves.more")} stacked>
        <GameChoice>
          <GameOption data-game="saves.file" chosen={false} onClick={() => void navigate({ to: "/save" })}>
            {say("saves.file")}
          </GameOption>
          <GameOption data-game="saves.grownup" chosen={false} onClick={() => void navigate({ to: "/grownup" })}>
            {say("saves.grownup")}
          </GameOption>
        </GameChoice>
      </GameRow>
    </>
  );
}

/** how long what was opened just now stays over the picture, in milliseconds */
const OPENED_FOR = 6000;

/**
 * what was opened just now (the set a chest gave, the finds, a door that was sealed), said once over the picture of the walk, in the approved words of the map, and on the bus for whoever
 * listens. the walk has the whole window, so the message that stood in the panel of the page stands here.
 */
export function CastleOpened({ state, game }: { state: CastleState; game: Game }) {
  useTranslation();
  const [seen, setSeen] = useState(state);
  const [notice, setNotice] = useState("");
  if (seen !== state) {
    setSeen(state);
    setNotice(noticeOf(seen, state));
  }
  useEffect(() => {
    if (!notice) return;
    game.bus.emit({ type: "opened", what: notice });
    const timer = window.setTimeout(() => setNotice(""), OPENED_FOR);
    return () => window.clearTimeout(timer);
  }, [notice, game]);
  return notice ? <GameToast data-game="opened">{notice}</GameToast> : null;
}

/**
 * the hint to turn the phone sideways, over the walk: the game is held sideways on a phone (the setting "orientation"), and where the browser could not fix the screen so (the iPhone, a
 * refusal) the phone may still be held upright. it goes when the phone is turned; nothing else of the game stops
 */
export function CastleTurnHint({ orientation }: { orientation: unknown }) {
  const upright = useUpright();
  if (!needsTurn(isPhone(), upright, orientation)) return null;
  return <GameTurn data-game="turn">{say("turn.hint")}</GameTurn>;
}

export type CastleGameMenusProps = {
  castle: CastleGame;
  /** the view of a grown-up: the fly-round that is gone to from a menu is its own */
  owner: boolean;
  /** the page "map" of the pause: the one atlas of the game (CastleAtlas.tsx), made by the page of the castle; it lies over the whole window, inside the castle and outside alike */
  map: ReactNode;
  /** no longer read: the map is the same atlas inside the castle and outside (kept so the pages that still pass it need no change) */
  world?: boolean;
};

/** the game's own screens for the state it is in: the loading screen, the start screen, the pause; and in the walk the button of the pause in the corner */
export function CastleGameMenus({ castle, owner, map }: CastleGameMenusProps) {
  // the words are read when the screen is drawn, so a change of the language draws it again
  useTranslation();
  const still = useReducedMotion();
  const { state, settings, press, hold, hasSave } = castle;
  const game = hold.game;
  const back = (
    <GameItem data-game="menu.back" onClick={() => press({ type: "back" })}>
      {say("menu.back")}
    </GameItem>
  );

  // the walk brought behind a passage of cubes covers its own bringing: no loading screen
  if (state.id === "loading" && state.cubes) return null;
  if (state.id === "loading") {
    return (
      <GameCover kind="loading" data-game="loading" role="status">
        <div data-part="plate">
          <GameTitle size="large">{say("game.title")}</GameTitle>
          <GameText>{say("game.loading")}</GameText>
          {state.to === "start" ? null : back}
        </div>
      </GameCover>
    );
  }

  // the task of a sign is shown by the signs of the walk (CastleSigns), at the foot of the screen, with no menu over the picture
  if (state.id === "pause" && state.page === TASK) return null;

  if (state.id === "pause" && state.page === WHEEL) {
    // the quick menu: a circle round the hero, "continue" in its middle; what an item opens is a sheet of the menu
    const night = settings.time === "night";
    return (
      <GameWheel
        data-game="wheel"
        aria-label={say("wheel.title")}
        things={WHEEL_MENU.map((item) => ({ id: item.id, label: say(item.id), icon: item.setting === "time" ? (night ? "night" : "day") : ((item.icon ?? "menu") as GameIconName) }))}
        onClose={() => press({ type: "wheel" })}
        onPick={(id) => {
          const item = WHEEL_MENU.find((one) => one.id === id);
          if (!item) return;
          game.bus.emit({ type: "menu.press", id: `wheel.${id}` });
          if (item.do === "toggle") {
            // a thing that turns a setting to its other value does it and the wheel goes: the change is seen in the game at once
            if (item.setting === "camera") changeSetting(game, "camera", settings.camera === "first" ? "third" : "first");
            else changeSetting(game, "time", night ? "day" : "night");
            press({ type: "wheel" });
          } else if (item.do === "overview") press({ type: "overview", owner });
          // to the main menu: the walk falls apart into cubes and the menu's picture is put together, when it is drawn live (world/travel/handoff.ts)
          else if (item.do === "menu") leaveByCubes({ to: "new", tint: "moon", way: "page:pause:menu", still, say: (e) => game.bus.emit(e), by: "walk" }, () => press({ type: "menu" }));
          else press({ type: "open", page: item.page ?? "" });
        }}
      />
    );
  }

  if (state.id === "start" || state.id === "pause") {
    // one menu: on the start screen it stands over the picture of the castle, and over the game (Escape) over the walk as it was left. the first item goes on with the game there
    const over = state.id === "pause";
    const page = over ? (state.page === PAUSE_HOME ? null : state.page) : state.page;
    const going = over || hasSave;
    return (
      <>
        {over ? <GameScrim /> : <GameCover kind="start" />}
        {/* the name of the game and the items in a column over the picture; what an item opens is a sheet of glass beside it */}
        {/* data-open: a section is open; on a narrow screen it takes the place of the menu, as one goes into a section of a menu, and the cross goes back out */}
        <GameMain data-game={over ? "pause" : "start"} data-beside={page === "map" ? "map" : undefined} data-open={page ? "" : undefined} role="group" aria-label={say("game.title")}>
          <GameTitle size="large">{say("game.title")}</GameTitle>
          <GameText>{say("start.line")}</GameText>
          {/* the greeting, when the hero has a name (the editor of the hero) */}
          {game.get().look.name.trim() ? <GameText data-game="hello">{say("look.hello", { name: game.get().look.name.trim() })}</GameText> : null}
          <Items
            items={(over ? PAUSE_MENU : START_MENU).filter((item) => item.page !== "cards" || cardsHere)}
            game={game}
            press={press}
            page={page}
            owner={owner}
            fresh={!going}
            cubes={!over}
            idOf={(item) => (item.do === "play" && going ? "start.continue" : item.id)}
            labelOf={(item) => say(item.do === "play" && going ? "start.continue" : item.id)}
          />
        </GameMain>
        {page === "map" ? (
          // the map is the one atlas of the game: a book of its own over the whole window, made by the page of the castle
          map
        ) : page === "cards" ? (
          // the card duel is a page of its own over the whole window; its own button leads back to the menu
          <CardsFrame title={say("start.cards")} onClose={() => press({ type: "back" })} />
        ) : page ? (
          <GameBook kind="sheet" data-game={over ? "pause.page" : "start.page"} role="dialog" aria-label={say(page === "map" ? "map.title" : page === "controls" ? "controls.title" : `start.${page}`)}>
            <GameClose data-game="menu.back" aria-label={say("menu.back")} onClick={() => press({ type: "back" })} />
            <GamePage side="right" data-page={page} data-game={page}>
              {page === "settings" ? (
                <SettingsPage game={game} settings={settings} />
              ) : page === "controls" ? (
                <ControlsPage />
              ) : page === "hero" ? (
                // "done" goes back into the walk over the game (a new game begins with it), and back to the menu on the start screen
                <Suspense fallback={<GameTitle>{say("look.title")}</GameTitle>}>
                  <HeroEditor game={game} look={game.get().look} onDone={() => press(over ? { type: "resume" } : { type: "back" })} />
                </Suspense>
              ) : (
                <SavesPage game={game} />
              )}
            </GamePage>
          </GameBook>
        ) : null}
      </>
    );
  }

  if (isPlaying(state)) {
    // a button with a key says the key only where there are keys
    const key = (id: ActionId) => (isTouch() ? null : keyLabel(id));
    return (
      <>
        <GameHud corner="top-left">
          <GameRound data-game="pause.button" icon="menu" keyLabel={key("pause")} aria-label={say("pause.button")} onClick={() => press({ type: "pause" })} />
        </GameHud>
        <GameHud corner="top-right">
          <GameRound
            data-game="hud.map"
            icon="map"
            keyLabel={key("map")}
            aria-label={say("action.map")}
            onClick={() => {
              press({ type: "pause" });
              press({ type: "open", page: "map" });
            }}
          />
          <GameRound
            data-game="hud.wheel"
            icon="wheel"
            keyLabel={key("wheel")}
            aria-label={say("action.wheel")}
            onClick={() => press({ type: "wheel" })}
          />
        </GameHud>
        <GameAim />
        <CastleTurnHint orientation={settings.orientation} />
      </>
    );
  }
  return null;
}
