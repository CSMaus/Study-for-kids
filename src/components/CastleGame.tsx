import { useEffect, useId, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { GameBook, GameChoice, GameCorner, GameCover, GameHelp, GameItem, GameKey, GameKeys, GameOption, GamePage, GamePet, GameRow, GameScrim, GameSlider, GameSwitch, GameText, GameTitle, GameToast, GameTouch } from "@kit/components/game-menu";
import { noticeOf } from "@/castle/state/notice";
import type { CastleState } from "@/castle/types";
import { lineText } from "@/explain/texts";
import { labelsOf, shownActions } from "@/game/actions";
import type { Game } from "@/game/game";
import { isPlaying, type GameInput } from "@/game/machine";
import { PAUSE_MENU, START_MENU, type MenuItem } from "@/game/menu";
import { optionTitle, shownSettings, titleOf, type SettingDef, type SettingValues } from "@/game/settings";
import { canFullscreen, changeSetting, isTouch } from "@/lib/castleGame";
import type { CastleGame } from "@/lib/useCastleGame";

/**
 * the screens the game of the castle has of its own (docs/story-pack-k2-cas-fix/20-MENU.md): the loading screen, the start screen, the pause as a book of two pages, the settings, the list of
 * the controls, the button of the pause in the corner. what a screen holds comes from the lists of data (src/game/menu.json, settings.json, actions.json) and its words from the approved file
 * `castle/game`; the look is the kit's (`game-menu`). the game itself is held by the page (src/lib/useCastleGame.ts), and the rules of what comes after what are the machine's
 * (src/game/machine.ts): nothing here decides a state.
 */

const say = (id: string): string => lineText("castle/game", id);

type ItemsProps = { items: readonly MenuItem[]; game: Game; press: (input: GameInput) => void; page: string | null; owner: boolean; labelOf?: (item: MenuItem) => string; idOf?: (item: MenuItem) => string };

/** the items of a menu, from its list: each says on the bus that the pointer came over it and that it was pressed, and sends the game what its line of data says */
function Items({ items, game, press, page, owner, labelOf, idOf }: ItemsProps) {
  const inputOf = (item: MenuItem): GameInput =>
    item.do === "play" ? { type: "play" } : item.do === "resume" ? { type: "resume" } : item.do === "overview" ? { type: "overview", owner } : item.do === "exit" ? { type: "exit" } : { type: "open", page: item.page ?? "" };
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
              press(inputOf(item));
            }}
          >
            {labelOf?.(item) ?? say(item.id)}
          </GameItem>
        );
      })}
    </>
  );
}

/** the settings: what the list of data shows on this device, each with the control of its kind; a change acts at once and is kept */
function SettingsPage({ game, settings }: { game: Game; settings: SettingValues }) {
  const base = useId();
  const [helped, setHelped] = useState<string | null>(null);
  const touch = isTouch();
  const shown = shownSettings({ touch, fullscreen: canFullscreen() });
  const change = (def: SettingDef, value: string | number | boolean) => {
    game.bus.emit({ type: "menu.press", id: `settings.${def.id}` });
    changeSetting(game, def.id, value);
  };
  return (
    <>
      <GameTitle>{say("settings.title")}</GameTitle>
      {shown.map((def) => {
        const labelId = `${base}-${def.id}`;
        const title = say(titleOf(def, touch));
        const value = settings[def.id];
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
              <GameTouch kind={action.touch ?? ""}>{say(`how.${action.touch}`)}</GameTouch>
            ) : (
              <>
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

export type CastleGameMenusProps = {
  castle: CastleGame;
  /** the view of a grown-up: the fly-round that is gone to from a menu is its own */
  owner: boolean;
  /** the page "map" of the pause: the plan of the rooms, made by the page of the castle */
  map: ReactNode;
};

/** the game's own screens for the state it is in: the loading screen, the start screen, the pause; and in the walk the button of the pause in the corner */
export function CastleGameMenus({ castle, owner, map }: CastleGameMenusProps) {
  // the words are read when the screen is drawn, so a change of the language draws it again
  useTranslation();
  const { state, settings, press, hold, hasSave } = castle;
  const game = hold.game;
  const back = (
    <GameItem data-game="menu.back" onClick={() => press({ type: "back" })}>
      {say("menu.back")}
    </GameItem>
  );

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

  if (state.id === "start") {
    return (
      <>
        <GameCover kind="start" />
        <GameBook data-game="start" role="group" aria-label={say("game.title")}>
          <GamePage side="left">
            <GameTitle size="large">{say("game.title")}</GameTitle>
            <Items
              items={START_MENU}
              game={game}
              press={press}
              page={state.page}
              owner={owner}
              idOf={(item) => (item.do === "play" && hasSave ? "start.continue" : item.id)}
              labelOf={(item) => say(item.do === "play" && hasSave ? "start.continue" : item.id)}
            />
          </GamePage>
          {state.page === "settings" ? (
            <GamePage side="right" data-game="settings">
              <SettingsPage game={game} settings={settings} />
              {back}
            </GamePage>
          ) : (
            <GamePage side="right" wide>
              <div>
                <GamePet kind="rabbit" data-size="large" />
                <GamePet kind="cat" data-size="large" />
              </div>
              <GameText>{say("start.line")}</GameText>
            </GamePage>
          )}
        </GameBook>
      </>
    );
  }

  if (state.id === "pause") {
    return (
      <>
        <GameScrim />
        <GameBook data-game="pause" role="dialog" aria-label={say("pause.title")}>
          <GamePage side="left">
            <GameTitle>{say("pause.title")}</GameTitle>
            <Items items={PAUSE_MENU} game={game} press={press} page={state.page} owner={owner} />
          </GamePage>
          <GamePage side="right" data-page={state.page} data-game={state.page === "controls" || state.page === "map" ? undefined : "settings"}>
            {state.page === "controls" ? (
              <ControlsPage />
            ) : state.page === "map" ? (
              <>
                <GameTitle>{say("map.title")}</GameTitle>
                {/* the way back stands over the map, so a low screen shows it without scrolling */}
                {back}
                {map}
              </>
            ) : (
              <SettingsPage game={game} settings={settings} />
            )}
          </GamePage>
          <GamePet kind="rabbit" />
          <GamePet kind="cat" />
        </GameBook>
      </>
    );
  }

  if (isPlaying(state)) {
    return <GameCorner data-game="pause.button" aria-label={say("pause.button")} onClick={() => press({ type: "pause" })} />;
  }
  return null;
}
