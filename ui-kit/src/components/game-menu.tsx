import * as React from "react";
import "./game-menu.css";

/**
 * the elements of the game's own screens (docs/story-pack-k2-cas-fix/20-MENU.md; the page is src/components/CastleGame.tsx): the screen that takes the whole window, the loading screen, the
 * start screen and the pause as a "book" of two pages (the items on the left, what the chosen item holds on the right), the settings, the list of the controls, the button of the pause in the
 * corner. each is a plain element with a data-slot and a data-part; the look is written for the slot in game-menu.css (docs/story-pack-k2-cas-fix/30-GAME-SCREEN.md, section 3: dark indigo
 * glass, thin beige lines, buttons shaped as a leaf or as a stepped frame, icons as silhouettes or squares, a serif face), and the page writes none of it. a part the check of the layout
 * counts carries data-ui (button, panel, hud, label). the two small animals are the ornament of the cover of the start screen, drawn as squares.
 *
 *   GameScreen   the root that fills the window, over the bar of the site; `state` is written as data-game-state for the scripts
 *   GameCover    the loading screen, and the ground of the start screen
 *   GameScrim    the dimming of the world under a menu
 *   GameBook     the panel of two pages; GamePage is one of them (`side` left or right)
 *   GameTitle    the heading of a page
 *   GameItem     an item of a menu: a button; `main` is the large one, `active` the one whose page is open
 *   GameRow      a setting: its name and its control
 *   GameChoice, GameOption   buttons of which one is chosen
 *   GameSwitch   a switch, on or off
 *   GameSlider   a slider
 *   GameHelp     the small "?" and the note it opens
 *   GameKeys, GameKey   the row of an action on the list of the controls, and one key of it
 *   GameTouch    the small picture of how a finger does an action
 *   GameHud      a block of the walk's controls in a corner; GameRound is a button with an icon in it (and its key under it), GameIcon the icon, GameAim the diamond in the middle
 *   GameToast    a short message over the picture of the walk
 *   GameBar      the row of buttons that lies over a picture (the fly-round)
 *   GamePet      the ornament: a rabbit or a cat
 */

type Div = React.ComponentProps<"div">;
type ButtonProps = React.ComponentProps<"button">;

/** the two sets of icons and the two looks of a button the player chooses between in the settings (30-GAME-SCREEN.md, section 3) */
export type GameIcons = "silhouette" | "pixel";
export type GameButtons = "leaf" | "frame";

export function GameScreen({ state, icons = "silhouette", buttons = "leaf", className, ...props }: Div & { state?: string; icons?: GameIcons; buttons?: GameButtons }) {
  return <div data-slot="game" data-game-state={state} data-icons={icons} data-buttons={buttons} className={className} {...props} />;
}

/**
 * the icons of the game, each drawn twice: as a silhouette (a path on a field of 24) and by squares (rows of marks: W is the ink, P the glow, a dot is empty). the sheet shows the one the
 * setting "icons" names. a new icon is one line here.
 */
/** the snowflake of the quick menu (a star whose every side grows a smaller point), on a field of 24: the icon of its button, and the ring of the wheel itself */
const SNOWFLAKE =
  "12.00,3.40 11.17,4.83 9.52,4.83 10.34,6.27 9.52,7.70 7.86,7.70 7.03,6.27 6.21,7.70 4.55,7.70 5.38,9.13 4.55,10.57 6.21,10.57 7.03,12.00 6.21,13.43 4.55,13.43 5.38,14.87 4.55,16.30 6.21,16.30 7.03,17.73 7.86,16.30 9.52,16.30 10.34,17.73 9.52,19.17 11.17,19.17 12.00,20.60 12.83,19.17 14.48,19.17 13.66,17.73 14.48,16.30 16.14,16.30 16.97,17.73 17.79,16.30 19.45,16.30 18.62,14.87 19.45,13.43 17.79,13.43 16.97,12.00 17.79,10.57 19.45,10.57 18.62,9.13 19.45,7.70 17.79,7.70 16.97,6.27 16.14,7.70 14.48,7.70 13.66,6.27 14.48,4.83 12.83,4.83";

const ICONS = {
  wheel: {
    path: `M${SNOWFLAKE.split(" ").join(" L")}z M12 9.2a2.800 2.800 0 1 0 0 5.6 2.800 2.800 0 0 0 0-5.600z`,
    rows: ["....W....", "..W.W.W..", ".WWWWWWW.", "..WW.WW..", "WWW...WWW", "..WW.WW..", ".WWWWWWW.", "..W.W.W..", "....W...."],
  },
  menu: {
    path: "M8.2 10.5C6.5 5.5 7 2 8.8 2s2.6 3.5 2.2 8z M15.8 10.5c1.7-5 1.2-8.5-.6-8.5s-2.6 3.5-2.2 8z M12 9a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z M9.5 14.5a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8z M14.5 14.5a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8z",
    rows: [".WW...WW.", ".WW...WW.", ".WW...WW.", ".WWWWWWW.", "WWWWWWWWW", "WWPWWWPWW", "WWWWWWWWW", "WWWW.WWWW", ".WWWWWWW.", "..WWWWW.."],
  },
  map: {
    path: "M4 6c3-2.5 5.5.8 8 0s4.5-2.5 8 0v13.5c-3.5-2.5-5.5.5-8 0s-5-2.5-8 0z M12 9.5l2.6 3-2.6 3-2.6-3z",
    rows: ["WWW.WWW.WWW", "W.W.W.W.W.W", "W.WWW.WWW.W", "W.........W", "W..P...P..W", "W...P.P...W", "W....P....W", "W.........W", "WWWWWWWWWWW"],
  },
  settings: {
    path: "M12 1.5c.7 6.5 3.5 9.8 10.5 10.5-7 .7-9.8 4-10.5 10.5C11.3 16 8.5 12.7 1.5 12 8.5 11.3 11.3 8 12 1.5z",
    rows: ["....W....", "....W....", "..W.W.W..", "...WWW...", "WWWWWWWWW", "...WWW...", "..W.W.W..", "....W....", "....W...."],
  },
  day: {
    path: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z M11.3 1.5h1.4v3.5h-1.4z M11.3 19h1.4v3.5h-1.4z M1.5 11.3h3.5v1.4H1.5z M19 11.3h3.5v1.4H19z M4.2 5.2l1-1 2.4 2.4-1 1z M16.4 17.4l1-1 2.4 2.4-1 1z M18.8 4.2l1 1-2.4 2.4-1-1z M6.6 16.4l1 1-2.4 2.4-1-1z",
    rows: ["...W...", ".W...W.", "..WWW..", "W.WWW.W", "..WWW..", ".W...W.", "...W..."],
  },
  night: {
    path: "M14.5 2.5a9.5 9.5 0 1 0 7 15.2A8 8 0 0 1 14.5 2.500z",
    rows: ["..WWW..", ".WW....", "WW.....", "WW.....", "WW....P", ".WW..W.", "..WWW.."],
  },
  controls: {
    path: "M2.5 7h19v10h-19z M5 9.5h2v2H5z M8.5 9.5h2v2h-2z M12 9.5h2v2h-2z M15.500 9.5h2v2h-2z M6.5 13.5h11v1.500h-11z",
    rows: ["WWWWWWWWW", "W.W.W.W.W", "WWWWWWWWW", "W.WWWWW.W", "WWWWWWWWW"],
  },
  view: {
    path: "M3 3h6v2H5v4H3z M15 3h6v6h-2V5h-4z M3 15h2v4h4v2H3z M19 15h2v6h-6v-2h4z M9 9h6v6H9z",
    rows: ["WW...WW", "W.....W", "..WWW..", "..WPW..", "..WWW..", "W.....W", "WW...WW"],
  },
  save: {
    path: "M4 3h13l3 3v15H4z M7.5 3v5.5h8V3z M7 13h10v8H7z",
    rows: ["WWWWWW.", "W.WW.WW", "W....WW", "WWWWWWW", "W.PPP.W", "W.PPP.W", "WWWWWWW"],
  },
  play: {
    path: "M7 4l13 8-13 8z",
    rows: ["W....", "WW...", "WWW..", "WWWW.", "WWW..", "WW...", "W...."],
  },
  /* a frame with an arrow going out of it: the item opens a screen of its own (the view from above) */
  open: {
    path: "M3 5h9v2.5H5.5v11h11V12H19v9H3z M14 3h7v7h-2.5V7.3l-6.2 6.2-1.8-1.8 6.2-6.2H14z",
    rows: ["....WWW", "WWW..WW", "W...W.W", "W..W..W", "W.....W", "W.....W", "WWWWWWW"],
  },
  /* a question mark: how the game is played */
  how: {
    path: "M12 2a7 7 0 0 0-7 7h3a4 4 0 1 1 5.6 3.7C12 13.4 10.5 14.8 10.5 17v1h3v-1c0-1.2.8-2 2.2-2.7A7 7 0 0 0 12 2z M10.5 19.5h3v3h-3z",
    rows: [".WWW.", "W...W", "....W", "...W.", "..W..", "..W..", ".....", "..W.."],
  },
  /* the gestures of a touch screen, for the list of the controls: the stick (a ring with its knob), a finger drawn across, two fingers pinched, the buttons of jump and of action */
  stick: {
    path: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 5a7 7 0 1 1 0 14 7 7 0 0 1 0-14z M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z",
    rows: [".WWWWW.", "W.....W", "W..W..W", "W.WWW.W", "W..W..W", "W.....W", ".WWWWW."],
  },
  drag: {
    path: "M2 12l5-5v3.2h10V7l5 5-5 5v-3.2H7V17z",
    rows: ["..W...W..", ".WW...WW.", "WWWWWWWWW", ".WW...WW.", "..W...W.."],
  },
  pinch: {
    path: "M3 3h7v2.2H6.8l4 4-1.6 1.6-4-4V10H3z M21 21h-7v-2.2h3.2l-4-4 1.6-1.6 4 4V14H21z",
    rows: ["WWW....", "WW.....", "W.W....", "...P...", "....W.W", ".....WW", "....WWW"],
  },
  jump: {
    path: "M12 3l7 8h-4.5v10h-5V11H5z",
    rows: ["...W...", "..WWW..", ".WWWWW.", "WWWWWWW", "..WWW..", "..WWW..", "..WWW.."],
  },
  act: {
    path: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z M12 6.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11z M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
    rows: ["..WWW..", ".W...W.", "W..P..W", "W.PPP.W", "W..P..W", ".W...W.", "..WWW.."],
  },
} as const;
export type GameIconName = keyof typeof ICONS;

/** an icon in both of its drawings; it says nothing itself, the button it is on is named by the page */
export function GameIcon({ name, className, ...props }: Omit<React.ComponentProps<"span">, "children"> & { name: GameIconName }) {
  const { path, rows } = ICONS[name];
  // the squares stand in the middle of a square field, so every icon takes the same room
  const side = Math.max(rows.length, rows[0].length);
  const dx = (side - rows[0].length) / 2;
  const dy = (side - rows.length) / 2;
  return (
    <span data-slot="game-menu" data-part="icon" data-icon={name} aria-hidden="true" className={className} {...props}>
      <svg data-set="silhouette" viewBox="0 0 24 24">
        <path fillRule="evenodd" d={path} />
      </svg>
      <svg data-set="pixel" viewBox={`0 0 ${side} ${side}`} shapeRendering="crispEdges">
        {rows.flatMap((row, y) => [...row].map((mark, x) => (mark === "." ? null : <rect key={`${x}-${y}`} data-ink={mark === "P" ? "glow" : undefined} x={x + dx} y={y + dy} width={SQUARE} height={SQUARE} />)))}
      </svg>
    </span>
  );
}

/** a block of the walk's own controls in a corner of the window (30-GAME-SCREEN.md, section 4) */
export function GameHud({ corner, className, ...props }: Div & { corner: "top-left" | "top-right" }) {
  return <div data-slot="game-menu" data-part="hud" data-ui="hud" data-corner={corner} className={className} {...props} />;
}

/** a button of the walk that holds an icon; `keyLabel` is the key that does the same, written under it where there are keys */
export function GameRound({ icon, keyLabel, className, ...props }: ButtonProps & { icon: GameIconName; keyLabel?: string | null }) {
  return (
    <span data-slot="game-menu" data-part="round-box">
      <button type="button" data-slot="game-menu" data-part="round" data-ui="button" className={className} {...props}>
        <GameIcon name={icon} />
      </button>
      {keyLabel ? (
        <kbd data-slot="game-menu" data-part="round-key" aria-hidden="true">
          {keyLabel}
        </kbd>
      ) : null}
    </span>
  );
}

/**
 * the dialogue at the foot of the screen, as a game speaks: who speaks (`name`), what is said and asked, and the small window of the answer with its buttons. the picture of the walk stays in
 * sight above it. `onClose` is the cross in its corner, named by `closeLabel`
 */
export function GameDialog({ name, onClose, closeLabel, side = false, children, className, ...props }: Div & { name: string; onClose?: () => void; closeLabel?: string; /** it stands at the side of the window, so the picture beside it is seen whole; on a narrow window it is at the foot */ side?: boolean }) {
  return (
    <div data-slot="game-menu" data-part="dialog" data-side={side ? "" : undefined} data-ui="panel" role="dialog" aria-label={name} className={className} {...props}>
      <div data-slot="game-menu" data-part="dialog-head">
        <span data-slot="game-menu" data-part="dialog-name" data-ui="label">
          {name}
        </span>
        {onClose ? (
          <button type="button" data-slot="game-menu" data-part="dialog-close" data-ui="button" data-game="dialog.close" aria-label={closeLabel} onClick={onClose}>
            <span aria-hidden="true">×</span>
          </button>
        ) : null}
      </div>
      <div data-slot="game-menu" data-part="dialog-body">{children}</div>
    </div>
  );
}

const WHOLE_TURN = 360;

/**
 * the quick menu as a circle round the hero: one large button in the middle (go on with the game) and the other things round it, each a round button with its icon and its name. the
 * things are its children, set round the circle in their order, the first at the top
 */
export type GameWheelThing = { id: string; icon: GameIconName; label: string };
/** how far from the middle of the wheel its things stand, as a share of its width */
const WHEEL_REACH = 38;
const HALF = 50;

/**
 * the quick menu as a wheel in the middle of the screen (the drawing "the wheel" of prototypes/game-screen.html): a ring drawn as a snowflake, the things round it as leaves, the first at
 * the top, and in the middle the name of the thing the pointer is on. the picture of the game stays in sight round it and under a light veil; a press on the veil shuts the wheel
 */
export function GameWheel({ things, onPick, onClose, className, ...props }: Omit<Div, "children"> & { things: readonly GameWheelThing[]; onPick: (id: string) => void; onClose: () => void }) {
  const [on, setOn] = React.useState(0);
  const turn = (at: number): number => (at * WHOLE_TURN * Math.PI) / (things.length * (WHOLE_TURN / 2));
  return (
    <>
      <div data-slot="game-menu" data-part="wheel-veil" onClick={onClose} />
      <div data-slot="game-menu" data-part="wheel" role="dialog" className={className} {...props}>
        <svg data-slot="game-menu" data-part="wheel-ring" viewBox="2 2 20 20" aria-hidden="true">
          <polygon points={SNOWFLAKE} />
        </svg>
        {things.map((thing, at) => (
          <button
            key={thing.id}
            type="button"
            data-slot="game-menu"
            data-part="wheel-item"
            data-ui="button"
            data-on={at === on ? "" : undefined}
            data-wheel={thing.id}
            autoFocus={at === 0}
            style={{ left: `${HALF + WHEEL_REACH * Math.sin(turn(at))}%`, top: `${HALF - WHEEL_REACH * Math.cos(turn(at))}%` }}
            onPointerEnter={() => setOn(at)}
            onFocus={() => setOn(at)}
            onClick={() => onPick(thing.id)}
          >
            <GameIcon name={thing.icon} />
            <span data-part="wheel-name">{thing.label}</span>
          </button>
        ))}
        <b data-slot="game-menu" data-part="wheel-centre" aria-hidden="true">
          {things[on]?.label}
        </b>
      </div>
    </>
  );
}

/** a place on the map of the world: where it lies (shares of the map, 0 to 1), its colour by its kind, and whether the hero is there */
export type GameMapPlace = { id: string; label: string; kind: string; x: number; y: number; here?: boolean };

/**
 * the map of the world as a drawn sheet: the river, the ways between the places as dashed lines, and each place as a label that is pressed to go there. the place the hero is in has the
 * mark "you are here" over it. `ways` are pairs of ids of places joined by a way
 */
export function GameWorldMap({ title, here, places, ways = [], river, onGo, children, className, ...props }: Div & { title: string; here: string; places: readonly GameMapPlace[]; ways?: readonly (readonly [string, string])[]; river?: number; onGo?: (id: string) => void }) {
  const at = (id: string) => places.find((place) => place.id === id);
  const HUNDRED = 100;
  return (
    <div data-slot="game-menu" data-part="world-map" data-ui="panel" role="dialog" aria-label={title} className={className} {...props}>
      <b data-slot="game-menu" data-part="world-title">{title}</b>
      <div data-slot="game-menu" data-part="world-sheet">
        <svg data-slot="game-menu" data-part="world-ways" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {river !== undefined ? <path data-part="river" d={`M0 ${river * HUNDRED + 3} L38 ${river * HUNDRED} L62 ${river * HUNDRED - 2} L100 ${river * HUNDRED + 1}`} /> : null}
          {ways.map(([from, to]) => {
            const a = at(from);
            const b = at(to);
            return a && b ? <path key={`${from}-${to}`} data-part="way" d={`M${a.x * HUNDRED} ${a.y * HUNDRED} L${b.x * HUNDRED} ${b.y * HUNDRED}`} /> : null;
          })}
        </svg>
        {places.map((place) => (
          <button key={place.id} type="button" data-slot="game-menu" data-part="world-place" data-kind={place.kind} data-here={place.here ? "" : undefined} data-place={place.id} style={{ left: `${place.x * HUNDRED}%`, top: `${place.y * HUNDRED}%` }} onClick={() => onGo?.(place.id)}>
            {place.here ? <em data-part="world-here">{here}</em> : null}
            <i aria-hidden="true" />
            {place.label}
          </button>
        ))}
      </div>
      <div data-slot="game-menu" data-part="world-foot">{children}</div>
    </div>
  );
}

/** a picture that takes the whole window over the walk and under a dialogue: the building of a house while its tasks are solved */
export function GameScene({ beside = false, className, ...props }: Div & { /** a dialogue stands at the side: the picture keeps to the rest of the window, so nothing of it is under the dialogue */ beside?: boolean }) {
  return <div data-slot="game-menu" data-part="scene" data-beside={beside ? "" : undefined} className={className} {...props} />;
}

/** the line over the foot of the walk that says what the key of action does here ("F: the task of the sign"); pressing it does the same */
export function GamePrompt({ keyLabel, children, className, ...props }: ButtonProps & { keyLabel?: string | null }) {
  return (
    <button type="button" data-slot="game-menu" data-part="prompt" data-ui="button" className={className} {...props}>
      {keyLabel ? (
        <kbd data-slot="game-menu" data-part="prompt-key" aria-hidden="true">
          {keyLabel}
        </kbd>
      ) : null}
      <span>{children}</span>
    </button>
  );
}

/** the small diamond in the middle of the picture: where the hero looks while the mouse is taken */
export function GameAim({ className, ...props }: Div) {
  return <div data-slot="game-menu" data-part="aim" aria-hidden="true" className={className} {...props} />;
}

export function GameCover({ kind = "start", className, ...props }: Div & { kind?: "start" | "loading" }) {
  return <div data-slot="game-menu" data-part="cover" data-kind={kind} className={className} {...props} />;
}

export function GameScrim({ className, ...props }: Div) {
  return <div data-slot="game-menu" data-part="scrim" aria-hidden="true" className={className} {...props} />;
}

export function GameBook({ kind, className, ...props }: Div & { /** a sheet is one page of glass beside the main menu */ kind?: "sheet" }) {
  return <div data-slot="game-menu" data-part="book" data-ui="panel" data-kind={kind} className={className} {...props} />;
}

/** the cross in the top right corner of a sheet of the menu (or of the map of the world): it shuts it. `aria-label` names it */
export function GameClose({ className, ...props }: ButtonProps) {
  return (
    <button type="button" data-slot="game-menu" data-part="dialog-close" data-corner="" data-ui="button" className={className} {...props}>
      <span aria-hidden="true">×</span>
    </button>
  );
}

/** the main menu of the start screen: the name of the game and its items in a column over the picture */
export function GameMain({ className, ...props }: Div) {
  return <div data-slot="game-menu" data-part="main" data-ui="panel" className={className} {...props} />;
}

export function GamePage({ side, wide, className, ...props }: Div & { side: "left" | "right"; wide?: boolean }) {
  return <div data-slot="game-menu" data-part="page" data-side={side} data-wide={wide ? "" : undefined} className={className} {...props} />;
}

export function GameTitle({ level = 2, size, className, ...props }: React.ComponentProps<"h2"> & { level?: 1 | 2 | 3; size?: "large" }) {
  const Tag = `h${level}` as "h2";
  return <Tag data-slot="game-menu" data-part="title" data-ui="label" data-size={size} className={className} {...props} />;
}

export function GameText({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="game-menu" data-part="text" data-ui="label" className={className} {...props} />;
}

export function GameItem({ main, active, className, ...props }: ButtonProps & { main?: boolean; active?: boolean }) {
  return <button type="button" data-slot="game-menu" data-part="item" data-ui="button" data-main={main ? "" : undefined} data-active={active ? "" : undefined} aria-current={active ? "page" : undefined} className={className} {...props} />;
}

export function GameRow({ label, labelId, stacked, className, children, ...props }: Div & { label: React.ReactNode; labelId?: string; stacked?: boolean }) {
  return (
    <div data-slot="game-menu" data-part="row" data-stacked={stacked ? "" : undefined} className={className} {...props}>
      <span data-part="label" data-ui="label" id={labelId}>
        {label}
      </span>
      {children}
    </div>
  );
}

/** the cards to choose from in a dialogue (the trainings of the camp, the examples of a training): a grid that is two across where there is room, one across on a narrow window */
export function GameCards({ className, ...props }: Div) {
  return <div data-slot="game-menu" data-part="cards" role="group" className={className} {...props} />;
}

/**
 * a card to choose: what it shows large (`face`: the glowing sign of a kind of task, or a small picture), its name, and a short line under it. a card that cannot be chosen yet is shut (`disabled`) and has
 * its `soon` mark in the corner
 */
export function GameCard({ face, name, note, soon, className, children, ...props }: ButtonProps & { face?: React.ReactNode; name?: React.ReactNode; note?: React.ReactNode; soon?: React.ReactNode }) {
  return (
    <button type="button" data-slot="game-menu" data-part="card" data-ui="button" data-soon={soon ? "" : undefined} className={className} {...props}>
      {face !== undefined ? (
        <span data-part="card-face" aria-hidden={typeof face === "string" ? undefined : true}>
          {face}
        </span>
      ) : null}
      {name ? <span data-part="card-name">{name}</span> : null}
      {note ? <span data-part="card-note">{note}</span> : null}
      {soon ? <span data-part="card-soon">{soon}</span> : null}
      {children}
    </button>
  );
}

/** the signs of the kinds of task, on a field of 48: the lines of each, drawn as thick strokes with round ends (the colon of division is two dots) */
const SIGNS = {
  add: "M24 9v30 M9 24h30",
  subtract: "M9 24h30",
  multiply: "M13 13l22 22 M35 13l-22 22",
  divide: "M24 14.5v.01 M24 33.5v.01",
} as const;
export type GameSignKind = keyof typeof SIGNS;

/**
 * the sign of a kind of task (+, −, ×, :) drawn large and glowing, the face of a card that chooses it. it says nothing itself: the card it is on is named by the page. its light breathes
 * softly while the card is pointed at or focused, and stands still where the motion is reduced
 */
export function GameSign({ kind, className, ...props }: Omit<React.ComponentProps<"svg">, "children"> & { kind: GameSignKind }) {
  const id = React.useId();
  return (
    <svg data-slot="game-menu" data-part="sign" data-kind={kind} viewBox="0 0 48 48" aria-hidden="true" className={className} {...props}>
      <defs>
        {/* on the field, not on the line's own box: a flat line (the minus) or a dot has a box of no height, where a gradient of its box draws nothing */}
        <linearGradient id={`${id}-ink`} gradientUnits="userSpaceOnUse" x1="9" y1="9" x2="39" y2="39">
          <stop offset="0" data-stop="light" />
          <stop offset="0.55" data-stop="ink" />
          <stop offset="1" data-stop="glow" />
        </linearGradient>
      </defs>
      <path data-part="sign-halo" d={SIGNS[kind]} />
      <path data-part="sign-line" d={SIGNS[kind]} stroke={`url(#${id}-ink)`} />
    </svg>
  );
}

/** the small pictures of the kinds of training, on a field of 48: a few stacked blocks, a bowl with a carrot, a dummy with a magic star. each part is a path with the colour of its role */
const PICTURES: Record<"build" | "feed" | "battle", readonly { d: string; role: "main" | "ink" | "glow" | "line" }[]> = {
  build: [
    { d: "M7 27h16v16H7z", role: "main" },
    { d: "M25 27h16v16H25z", role: "main" },
    { d: "M16 9h16v16H16z", role: "glow" },
  ],
  feed: [
    { d: "M28 25l7-17c1.2-2.8 5-1.6 4.3 1.3L33 25z", role: "glow" },
    { d: "M36.5 8c0-3 1.5-5 3.5-6 M37.5 9c2-2 4.5-2.5 6.5-2", role: "line" },
    { d: "M5 25h38c0 9.5-8.5 16-19 16S5 34.5 5 25z", role: "main" },
    { d: "M9 30h30", role: "line" },
  ],
  battle: [
    { d: "M17 28h2v15h-2z", role: "ink" },
    { d: "M13 18h10v12H13z", role: "main" },
    { d: "M18 8.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8z", role: "main" },
    { d: "M7 21h22", role: "line" },
    { d: "M37 5l2.2 6.8L46 14l-6.8 2.2L37 23l-2.2-6.8L28 14l6.8-2.2z", role: "glow" },
  ],
};
export type GamePictureKind = keyof typeof PICTURES;

/** the small picture of a kind of training, in the style of the signs; it says nothing itself, the card it is on is named by its name */
export function GamePicture({ kind, className, ...props }: Omit<React.ComponentProps<"svg">, "children"> & { kind: GamePictureKind }) {
  return (
    <svg data-slot="game-menu" data-part="picture" data-kind={kind} viewBox="0 0 48 48" aria-hidden="true" className={className} {...props}>
      {PICTURES[kind].map((part) => (
        <path key={part.d} data-role={part.role} d={part.d} />
      ))}
    </svg>
  );
}

export function GameChoice({ className, ...props }: Div) {
  return <div data-slot="game-menu" data-part="choice" role="group" className={className} {...props} />;
}

export function GameOption({ chosen, className, ...props }: ButtonProps & { chosen: boolean }) {
  return <button type="button" data-slot="game-menu" data-part="option" data-ui="button" aria-pressed={chosen} className={className} {...props} />;
}

export function GameSwitch({ on, className, ...props }: ButtonProps & { on: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} data-slot="game-menu" data-part="switch" data-ui="button" className={className} {...props}>
      <span data-part="thumb" aria-hidden="true" />
    </button>
  );
}

export function GameSlider({ value, min, max, step, onValue, className, ...props }: Omit<React.ComponentProps<"input">, "value" | "min" | "max" | "step" | "onChange" | "type"> & { value: number; min: number; max: number; step: number; onValue: (value: number) => void }) {
  // how far the slider is filled, for the sheet to draw the pink part
  const fill = { "--fill": `${max > min ? ((value - min) / (max - min)) * 100 : 0}%` } as React.CSSProperties;
  return <input type="range" data-slot="game-menu" data-part="slider" value={value} min={min} max={max} step={step} style={fill} onChange={(e) => onValue(Number(e.currentTarget.value))} className={className} {...props} />;
}

export function GameHelp({ open, note, noteId, className, ...props }: ButtonProps & { open: boolean; note: React.ReactNode; noteId: string }) {
  return (
    <>
      <button type="button" data-slot="game-menu" data-part="help" data-ui="button" aria-expanded={open} aria-controls={noteId} className={className} {...props}>
        ?
      </button>
      <span data-slot="game-menu" data-part="note" role="note" id={noteId} hidden={!open}>
        {note}
      </span>
    </>
  );
}

export function GameKeys({ label, className, children, ...props }: Div & { label: React.ReactNode }) {
  return (
    <div data-slot="game-menu" data-part="keys" className={className} {...props}>
      <span data-part="label" data-ui="label">{label}</span>
      <span data-part="how">{children}</span>
    </div>
  );
}

export function GameKey({ className, ...props }: React.ComponentProps<"kbd">) {
  return <kbd data-slot="game-menu" data-part="key" className={className} {...props} />;
}

export function GameTouch({ kind, icon, className, children, ...props }: React.ComponentProps<"span"> & { kind: string; icon?: GameIconName }) {
  return (
    <span data-slot="game-menu" data-part="touch" data-kind={kind} className={className} {...props}>
      <span data-part="glyph" aria-hidden="true">
        {icon ? <GameIcon name={icon} /> : null}
      </span>
      {children}
    </span>
  );
}

/** a short message over the picture of the walk (something was opened); it takes no press */
export function GameToast({ className, ...props }: Div) {
  return <div data-slot="game-menu" data-part="toast" data-ui="panel" role="status" className={className} {...props} />;
}

export function GameBar({ className, ...props }: Div) {
  return <div data-slot="game-menu" data-part="bar" className={className} {...props} />;
}

const PETS = {
  rabbit: ["..W...W..", "..W...W..", "..P...P..", ".WWWWWWW.", ".WDWWWDW.", ".WWWPWWW.", ".LWWWWWL.", "..WWWWW..", ".WWWWWWW.", ".WWWWWWW.", ".WW...WW."],
  cat: ["P.....P.", "WW...WW.", "WWWWWWW.", "WDWWWDW.", "WWWPWWW.", "WWWWWWW.", ".WWWWW.P", "WWWWWWWP", "WWWWWWWP", "WW...WW."],
} as const;
const PET_INK: Record<string, string> = { W: "#ffffff", P: "#f2a7bd", D: "#4a3a4f", L: "#f6e3ea" };
/** a square is drawn a little over its cell, so no line of the ground shows between two squares */
const SQUARE = 1.02;

export function GamePet({ kind, className, ...props }: Omit<React.ComponentProps<"svg">, "children"> & { kind: keyof typeof PETS }) {
  const rows = PETS[kind];
  return (
    <svg data-slot="game-menu" data-part="pet" data-kind={kind} aria-hidden="true" viewBox={`0 0 ${rows[0].length} ${rows.length}`} shapeRendering="crispEdges" className={className} {...props}>
      {rows.flatMap((row, y) => [...row].map((mark, x) => (mark === "." ? null : <rect key={`${x}-${y}`} x={x} y={y} width={SQUARE} height={SQUARE} fill={PET_INK[mark]} />)))}
    </svg>
  );
}
