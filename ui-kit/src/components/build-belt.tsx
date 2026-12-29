import * as React from "react";
import "./build-belt.css";

/** when the belt stands at the left side and not at the foot: the very condition of build-belt.css (a phone held on its side), for the page that asks where the belt is before it is laid out */
export const BUILD_SIDE_BELT = "(max-height: 480px) and (orientation: landscape)";

/**
 * the elements of building on a plot of the village (the page is src/components/VillageBuild.tsx): `BuildSurface` the whole picture, where a press puts a block; `BuildBelt` the belt of
 * what the child holds at the foot of the picture; `BuildTool` one thing of the belt, a block of a material or the spade, drawn and not named (the child does not read yet): the one in
 * the hand is larger and glows; `BuildDone` the big button with a check mark that ends the building; `BuildPointer` the pointer drawn by the page while the mouse is taken by the game.
 * each is a plain element with data-slot="build"; the look is written in build-belt.css, and the page writes none of it
 */

type Div = React.ComponentProps<"div">;
type Btn = React.ComponentProps<"button">;

export type BuildToolKind = "sand" | "planks" | "cobble" | "turf" | "brick" | "tile" | "glass" | "amber" | "moonstone" | "lantern" | "flowers" | "spade";

/** a block of a material, drawn small: its top and its side */
function Block() {
  return (
    <span data-part="block" aria-hidden="true">
      <span data-part="block-top" />
      <span data-part="block-side" />
    </span>
  );
}

export function BuildSurface(props: Div) {
  return <div data-slot="build" data-part="surface" {...props} />;
}

export function BuildBelt(props: Div) {
  return <div data-slot="build" data-part="belt" role="toolbar" {...props} />;
}

/** the spade, drawn */
function Spade() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" data-part="spade">
      <path d="M22 3l7 7-3 3-2-2-7 7-3-3 7-7-2-2z" fill="#b98a55" stroke="#5b3b1c" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M13 15l4 4-5 8c-2 3-6 3-8 1s-2-6 1-8z" fill="#cfd6e4" stroke="#4a5268" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * one thing of the belt; `held` is the one in the hand; `keyLabel` the key that takes it, where there are keys. a material that is earned shows how many blocks of it are in hand
 * (`count`); with none it is grey (a touch opens the master's board). `call`: "wave" sways it and lights its edge until the child has touched one such, "blink" flashes it when it
 * ran out in the middle of a building
 */
export function BuildTool({ kind, held, keyLabel, count = null, call = null, ...props }: Omit<Btn, "children"> & { kind: BuildToolKind; held: boolean; keyLabel?: string | null; count?: number | null; call?: "wave" | "blink" | null }) {
  return (
    <button type="button" data-slot="build" data-part="tool" data-kind={kind} data-empty={count === 0 ? "" : undefined} data-call={call ?? undefined} aria-pressed={held} {...props}>
      {kind === "spade" ? <Spade /> : <Block />}
      {count !== null ? (
        <span data-part="count" data-count={count}>
          {count}
        </span>
      ) : null}
      {keyLabel ? (
        <kbd data-part="key" aria-hidden="true">
          {keyLabel}
        </kbd>
      ) : null}
    </button>
  );
}

export function BuildDone({ children, ...props }: Btn) {
  return (
    <button type="button" data-slot="build" data-part="done" {...props}>
      <span data-part="done-check" aria-hidden="true">
        {"\u2713"}
      </span>
      <span data-part="done-text">{children}</span>
    </button>
  );
}

/** a button that turns the camera a quarter round the plot: an arrow bent to the left or to the right */
export function BuildTurn({ side, keyLabel, ...props }: Omit<Btn, "children"> & { side: "left" | "right"; keyLabel?: string | null }) {
  return (
    <button type="button" data-slot="build" data-part="turn" data-side={side} {...props}>
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M7 20a10 10 0 1 1 6 6" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M2 16l5 7 6-6z" fill="currentColor" />
      </svg>
      {keyLabel ? (
        <kbd data-part="key" aria-hidden="true">
          {keyLabel}
        </kbd>
      ) : null}
    </button>
  );
}

/**
 * the master's board: it opens over the plot when the child touches a material it has none of. on it the crate of that material with how many blocks it holds (`BuildCrate`), the
 * example in large figures (`BuildSum`), the buttons of the answers (the page puts the game's own answer buttons in) and a round button that shuts it
 */
export function BuildBoard({ children, closeLabel, onClose, ...props }: Div & { closeLabel: string; onClose: () => void }) {
  return (
    <div data-slot="build" data-part="board" role="dialog" {...props}>
      <button type="button" data-slot="build" data-part="board-close" aria-label={closeLabel} onClick={onClose}>
        {"\u2715"}
      </button>
      {children}
    </div>
  );
}

/** the crate on the board: a wooden crate with a block of the material looking out of it, and the number of blocks a right answer brings */
export function BuildCrate({ kind, count, ...props }: Div & { kind: BuildToolKind; count: number }) {
  return (
    <div data-slot="build" data-part="crate" data-kind={kind} {...props}>
      <span data-part="crate-box" aria-hidden="true">
        <Block />
      </span>
      <span data-part="crate-count">
        {"+"}
        {count}
      </span>
    </div>
  );
}

/** the example of the board, in large figures */
export function BuildSum(props: React.ComponentProps<"p">) {
  return <p data-slot="build" data-part="sum" aria-live="polite" {...props} />;
}

/**
 * the blocks of a crate on their way into the belt: `count` small blocks of the material hop out at (`from`) and fly in an arc to (`to`), one after another; `onLand` is called as
 * each arrives, so the number on the belt grows before the eyes. pixels of the page
 */
export function BuildFlight({ kind, count, from, to, onLand }: { kind: BuildToolKind; count: number; from: { x: number; y: number }; to: { x: number; y: number }; onLand: () => void }) {
  const vars = { "--x0": `${from.x}px`, "--y0": `${from.y}px`, "--dx": `${to.x - from.x}px`, "--dy": `${to.y - from.y}px` } as React.CSSProperties;
  return (
    <div data-slot="build" data-part="flight" data-kind={kind} aria-hidden="true" style={vars}>
      <span data-part="flight-crate" />
      {Array.from({ length: count }, (_, n) => (
        <span key={n} data-part="flight-across" style={{ animationDelay: `${n * FLIGHT_GAP}ms` }} onAnimationEnd={(e) => (e.target === e.currentTarget ? onLand() : undefined)}>
          <span data-part="flight-up" style={{ animationDelay: `${n * FLIGHT_GAP}ms` }}>
            <Block />
          </span>
        </span>
      ))}
    </div>
  );
}
/** the blocks of a crate leave it this long one after another, in milliseconds */
const FLIGHT_GAP = 110;

/**
 * the hand that shows a child who does not know the page what to touch: it stands at `at` and taps; given `to` as well it goes from one to the other and taps at both (take this, put
 * it there). pixels of the page. with less motion it stands still at the last of them
 */
export function BuildHand({ at, to = null }: { at: { x: number; y: number }; to?: { x: number; y: number } | null }) {
  const vars = { "--x0": `${at.x}px`, "--y0": `${at.y}px`, "--x1": `${(to ?? at).x}px`, "--y1": `${(to ?? at).y}px` } as React.CSSProperties;
  return (
    <div data-slot="build" data-part="hand" data-way={to ? "go" : "tap"} aria-hidden="true" style={vars}>
      <svg viewBox="0 0 48 56">
        <path d="M17 4c3 0 5 2 5 5v14l2-1c2-2 6-1 6 2 2-2 6-1 6 2 2-1 5 0 5 3v10c0 9-6 14-14 14h-3c-6 0-9-3-12-8L5 34c-2-3 2-7 5-4l2 2V9c0-3 2-5 5-5z" fill="#fff4e0" stroke="#3a2a5c" strokeWidth="2.5" strokeLinejoin="round" />
      </svg>
      <span data-part="hand-ring" />
    </div>
  );
}

/**
 * the pointer the page draws while the mouse is taken: `x` and `y` in pixels of the surface. an arrow whose tip is the point that presses, so it hangs below what it points at and
 * never hides the figure on a button (a ring round the point hid the answer under it); it lies above every thing of the building
 */
export function BuildPointer({ x, y }: { x: number; y: number }) {
  return (
    <div data-slot="build" data-part="pointer" aria-hidden="true" style={{ transform: `translate(${x}px, ${y}px)` }}>
      <svg viewBox="0 0 30 38">
        <path d="M3 3L3 30L10 23.5L15 35L20 32.5L15 21.5L25 21.5Z" fill="#fff4e0" stroke="#3a2a5c" strokeWidth="2.5" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
