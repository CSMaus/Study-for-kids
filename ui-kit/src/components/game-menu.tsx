import * as React from "react";
import "./game-menu.css";

/**
 * the elements of the game's own screens (docs/story-pack-k2-cas-fix/20-MENU.md; the page is src/components/CastleGame.tsx): the screen that takes the whole window, the loading screen, the
 * start screen and the pause as a "book" of two pages (the items on the left, what the chosen item holds on the right), the settings, the list of the controls, the button of the pause in the
 * corner. each is a plain element with a data-slot and a data-part; the look is written for the slot in game-menu.css (soft round panels on a warm light ground, large buttons like cushions,
 * a pink accent, thin golden lines), and the page writes none of it. the two small animals are the ornament of the sketch (prototypes/menu-pause.html), drawn here as squares.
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
 *   GameCorner   the button of the pause in the corner of the walk
 *   GameToast    a short message over the picture of the walk
 *   GameBar      the row of buttons that lies over a picture (the fly-round)
 *   GamePet      the ornament: a rabbit or a cat
 */

type Div = React.ComponentProps<"div">;
type ButtonProps = React.ComponentProps<"button">;

export function GameScreen({ state, className, ...props }: Div & { state?: string }) {
  return <div data-slot="game" data-game-state={state} className={className} {...props} />;
}

export function GameCover({ kind = "start", className, ...props }: Div & { kind?: "start" | "loading" }) {
  return <div data-slot="game-menu" data-part="cover" data-kind={kind} className={className} {...props} />;
}

export function GameScrim({ className, ...props }: Div) {
  return <div data-slot="game-menu" data-part="scrim" aria-hidden="true" className={className} {...props} />;
}

export function GameBook({ className, ...props }: Div) {
  return <div data-slot="game-menu" data-part="book" className={className} {...props} />;
}

export function GamePage({ side, wide, className, ...props }: Div & { side: "left" | "right"; wide?: boolean }) {
  return <div data-slot="game-menu" data-part="page" data-side={side} data-wide={wide ? "" : undefined} className={className} {...props} />;
}

export function GameTitle({ level = 2, size, className, ...props }: React.ComponentProps<"h2"> & { level?: 1 | 2 | 3; size?: "large" }) {
  const Tag = `h${level}` as "h2";
  return <Tag data-slot="game-menu" data-part="title" data-size={size} className={className} {...props} />;
}

export function GameText({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="game-menu" data-part="text" className={className} {...props} />;
}

export function GameItem({ main, active, className, ...props }: ButtonProps & { main?: boolean; active?: boolean }) {
  return <button type="button" data-slot="game-menu" data-part="item" data-main={main ? "" : undefined} data-active={active ? "" : undefined} aria-current={active ? "page" : undefined} className={className} {...props} />;
}

export function GameRow({ label, labelId, stacked, className, children, ...props }: Div & { label: React.ReactNode; labelId?: string; stacked?: boolean }) {
  return (
    <div data-slot="game-menu" data-part="row" data-stacked={stacked ? "" : undefined} className={className} {...props}>
      <span data-part="label" id={labelId}>
        {label}
      </span>
      {children}
    </div>
  );
}

export function GameChoice({ className, ...props }: Div) {
  return <div data-slot="game-menu" data-part="choice" role="group" className={className} {...props} />;
}

export function GameOption({ chosen, className, ...props }: ButtonProps & { chosen: boolean }) {
  return <button type="button" data-slot="game-menu" data-part="option" aria-pressed={chosen} className={className} {...props} />;
}

export function GameSwitch({ on, className, ...props }: ButtonProps & { on: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} data-slot="game-menu" data-part="switch" className={className} {...props}>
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
      <button type="button" data-slot="game-menu" data-part="help" aria-expanded={open} aria-controls={noteId} className={className} {...props}>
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
      <span data-part="label">{label}</span>
      <span data-part="how">{children}</span>
    </div>
  );
}

export function GameKey({ className, ...props }: React.ComponentProps<"kbd">) {
  return <kbd data-slot="game-menu" data-part="key" className={className} {...props} />;
}

export function GameTouch({ kind, className, children, ...props }: React.ComponentProps<"span"> & { kind: string }) {
  return (
    <span data-slot="game-menu" data-part="touch" data-kind={kind} className={className} {...props}>
      <span data-part="glyph" aria-hidden="true" />
      {children}
    </span>
  );
}

export function GameCorner({ className, ...props }: ButtonProps) {
  return (
    <button type="button" data-slot="game-menu" data-part="corner" className={className} {...props}>
      <span data-part="bars" aria-hidden="true" />
    </button>
  );
}

/** a short message over the picture of the walk (something was opened); it takes no press */
export function GameToast({ className, ...props }: Div) {
  return <div data-slot="game-menu" data-part="toast" role="status" className={className} {...props} />;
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
