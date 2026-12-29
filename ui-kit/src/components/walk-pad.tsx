import * as React from "react";
import "./walk-pad.css";

/**
 * the elements of the walk through the castle (task W1; the page is src/components/CastleWalkPad.tsx). one element, `WalkPad`, in the parts the walk is made of, each a plain element with a data-slot
 * and a data-part: `pad` the row of buttons of the panel, `surface` the place over the picture where the look is dragged and the keys are heard, `stick` the circle under the left thumb and
 * `knob` the dot in it (`x` and `y` from -1 to 1 are how far it is pushed), `fog` the screen of a door (`state` thick or clear), `say` a line over the picture, `hint` the line of the controls, `mark` the thin light frame on a thing that can be touched (the page gives its place and size as a style).
 * the look is written for the slot in walk-pad.css, in the colours of the theme; the page writes none of it.
 */
/** `jump` is the round button under the right thumb, on a screen that is touched */
export type WalkPart = "pad" | "surface" | "stick" | "knob" | "fog" | "say" | "hint" | "mark" | "jump" | "bubble";

const percent = (v: number): string => `${v * 100}%`;
/** where the cloud of what a person of the world says stands: its tail is at `x` and `y`, each from -1 at the left and the bottom to 1 at the right and the top */
const bubbleAt = (x: number, y: number) => ({ left: percent((x + 1) / 2), top: percent((1 - y) / 2) });
/** the cloud is moved after the one who speaks, on every frame, with no drawing of the page */
export function moveBubble(el: HTMLElement, x: number, y: number): void {
  Object.assign(el.style, bubbleAt(x, y));
}

type WalkPadProps = React.ComponentProps<"div"> & {
  part?: WalkPart;
  /** the knob's push, from -1 to 1 each way */
  x?: number;
  y?: number;
  /** the fog: thick (the screen is the colour of the fog) or clear */
  state?: "thick" | "clear";
  /** less motion: the fog comes and goes at once */
  still?: boolean;
  /** the mark: half its side as a part of the picture's height, and the picture's proportion (its middle is `x` and `y`, each from -1 at the left and the bottom to 1 at the right and the top) */
  half?: number;
  aspect?: number;
};

const KNOB_TRAVEL = 68;

export function WalkPad({ part = "pad", x = 0, y = 0, half = 0, aspect = 1, state, still, className, ...props }: WalkPadProps) {
  const knob = part === "knob" ? { transform: `translate(${x * KNOB_TRAVEL}%, ${y * KNOB_TRAVEL}%)` } : undefined;
  const mark = part === "mark" ? { left: percent((x + 1) / 2), top: percent((1 - y) / 2), width: percent(half / aspect), height: percent(half) } : part === "bubble" ? bubbleAt(x, y) : undefined;
  return <div data-slot="walk-pad" data-part={part} data-state={state} data-still={still ? "" : undefined} style={knob ?? mark} className={className} {...props} />;
}
