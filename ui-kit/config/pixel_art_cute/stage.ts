// the child look of pixel_art_cute that the knobs of the other scripts do not reach, and the layout of a page
// with a world on it, as css for the kit's elements. it is given to panels.ts as its `extraCss`, which the
// sheet writes after the rules of the panels. every colour is a palette variable and every size a number
// here, so the app that uses the kit writes none.

/** the smallest side of anything a finger presses, in px */
const TOUCH = 44;

/** the offset of the hard shadow under panels and buttons, in px */
const SHADOW = 4;

/** the width of the panel beside the world on a wide screen, in px, and the width below which it goes under the world */
const SIDE = 440;
const NARROW = 899;

/** the gap of the line over the picture from the edges of the world, the size and spacing of the dots of a hint, and the width of the field for an answer, in px */
const SAY_GAP = 12;
const DOTS_SIZE = 18;
const DOTS_SPACING = 3;
const ANSWER_WIDTH = 96;

/**
 * the most of the height of the world's page that the panel of the castle takes on a narrow screen, in percent, and its padding above and below there, in px. a third is the limit the
 * acceptance sets; the panel is kept under it, so that it is not at the limit with a counter of three lines
 */
const CASTLE_PANEL = 30;
const CASTLE_PANEL_PAD = 8;

/** the gap between the lines of a condition set as paragraphs, and between the cells of a table that is only read, in px */
const PARAGRAPH_GAP = 6;
const CELLS_GAP = 4;

/** the panel of the camera's tools: the gap between its buttons, the width of a button, the gap of a tip from its button, and the widest a tip grows before it wraps, in px */
const TOOLS_GAP = 8;
const TOOL_WIDTH = 64;
const TIP_GAP = 8;
const TIP_WIDTH = 260;
/** the room the panel leaves at the edge of the world on a narrow screen: its column and the gaps round it (the world's cameras keep clear of it, `TOOLS_BAND` in src/world/cameras.ts) */
export const TOOLS_ROOM = TOOL_WIDTH + SAY_GAP;

export const stageCss = `
/* hard shadow: a panel and a notice stand on a block of the border colour, shifted down and right */
[data-slot="panel"], [data-slot="card"], [data-slot="notice"] { box-shadow: ${SHADOW}px ${SHADOW}px 0 var(--c-border); }

/* the bar: a two-pixel rule, and a square mark in place of the round one */
header[data-slot="topbar"] { border-bottom: var(--panel-border) solid var(--c-border); }
header [data-slot="brand-mark"], header [data-slot="brand-mark"]::after { border-radius: 0; }
header [data-slot="brand-mark"] { border: var(--panel-border) solid var(--c-foreground); }

/* the language select as a small button */
span[data-slot="language"] > select {
  min-width: ${TOUCH}px;
  min-height: ${TOUCH}px;
  padding: 0 8px;
  border: var(--panel-border) solid var(--c-foreground);
  background: var(--c-card);
  color: var(--c-foreground);
}

/* a column of blocks on a page of text, and a row of buttons */
[data-slot="stack"] { display: flex; flex-direction: column; align-items: flex-start; gap: 24px; }
[data-slot="actions"] { display: flex; flex-wrap: wrap; gap: 12px; }
[data-slot="switch-row"] { display: flex; align-items: center; gap: 12px; min-height: ${TOUCH}px; cursor: pointer; }

/* a notice: a title, a line, and what to press; centred in the world's place, or in a page of its own */
[data-slot="notice"] {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  width: min(480px, calc(100% - 2 * var(--page-gutter)));
  margin: 0 auto;
  padding: var(--panel-padding);
  border: var(--panel-border) solid var(--c-border);
  border-radius: var(--panel-corner);
  background: var(--c-card);
  color: var(--c-card-foreground);
}
[data-slot="notice"][data-tone="destructive"] { border-color: var(--c-destructive); }

/* a page with a world: the world fills what is under the bar; the panel stands at its side, and under it on a narrow screen */
[data-slot="stage"] {
  position: fixed;
  inset: var(--topbar-height) 0 0 0;
  display: flex;
  flex-direction: row;
  overflow: hidden;
  overscroll-behavior: none;
}
[data-slot="stage-world"] {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  display: grid;
  /* one cell exactly the size of the place: in a row of its own size the canvas pushed the row to its own height (its width by the shape of its picture), and a phone turned on its side
     kept the canvas as tall as it was upright */
  grid-template: 100% / 100%;
  place-items: center;
  overflow: hidden;
  overflow: clip;
  background: color-mix(in oklab, var(--c-secondary) 22%, var(--c-background));
}
/* the title of a page whose stage fills the screen: for a screen reader, not for the eye */
[data-slot="stage-title"] {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
/* the picture takes the whole place, and a finger or a pointer on it turns the camera and never scrolls the page */
[data-slot="stage-world"] > canvas { display: block; width: 100%; height: 100%; touch-action: none; }
/* a condition of several lines is set as paragraphs, one to a line, with a small gap between them */
[data-slot="task"] [data-part="condition"] { display: flex; flex-direction: column; gap: ${PARAGRAPH_GAP}px; }
[data-slot="task"] [data-part="condition"] > p { margin: 0; }
/* a label or a button at a point of the world's place: a board with a two-pixel frame and a shifted shadow, in the plain face, never smaller than a finger */
[data-slot="stage-label"] {
  position: absolute;
  left: var(--label-x);
  top: var(--label-y);
  transform: translate(-50%, -50%);
  min-width: ${TOUCH}px;
  min-height: ${TOUCH}px;
  max-width: calc(100% - 2 * ${SAY_GAP}px);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.3em;
  padding: 4px 12px;
  border: var(--panel-border) solid var(--c-border);
  border-radius: 0;
  background: var(--c-card);
  color: var(--c-card-foreground);
  box-shadow: ${SHADOW}px ${SHADOW}px 0 var(--c-border);
  font-family: var(--font-body);
  font-size: 16px;
  font-weight: 700;
  line-height: 1.2;
  text-align: center;
  overflow-wrap: anywhere;
}
button[data-slot="stage-label"] { cursor: pointer; }
button[data-slot="stage-label"]:active { transform: translate(calc(-50% + ${SHADOW}px), calc(-50% + ${SHADOW}px)); box-shadow: none; }
/* the panel of the camera's tools over the world: a row along the bottom, a column down the right edge on a narrow screen; each button a picture over a caption, never smaller than a finger */
[data-slot="camera-tools"] {
  position: absolute;
  z-index: 2;
  left: ${SAY_GAP}px;
  bottom: ${SAY_GAP}px;
  display: flex;
  flex-direction: row;
  gap: ${TOOLS_GAP}px;
}
/* the text of the keys is for a reader of the screen, not for the eye */
[data-slot="camera-keys"] {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
[data-slot="tool-item"] { position: relative; display: flex; }
[data-slot="tool"] {
  min-width: ${TOOL_WIDTH}px;
  min-height: ${TOUCH}px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 4px;
  border: var(--panel-border) solid var(--c-border);
  border-radius: 0;
  background: var(--c-card);
  color: var(--c-card-foreground);
  box-shadow: ${SHADOW}px ${SHADOW}px 0 var(--c-border);
  font-family: var(--font-body);
  font-size: 14px;
  font-weight: 700;
  line-height: 1.1;
  text-align: center;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-touch-callout: none;
  user-select: none;
}
[data-slot="tool"] [data-part="icon"] { display: flex; }
[data-slot="tool"]:active { transform: translate(${SHADOW}px, ${SHADOW}px); box-shadow: none; }
/* the tool that is chosen: sunk into the page, filled, and its caption underlined, so it is told apart by more than its colour */
[data-slot="tool"][aria-pressed="true"] {
  background: var(--c-primary);
  color: var(--c-primary-foreground);
  transform: translate(${SHADOW}px, ${SHADOW}px);
  box-shadow: none;
}
[data-slot="tool"][aria-pressed="true"] [data-part="caption"] { text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 2px; }
/* the small button with a picture only: a square of the size of a finger */
[data-slot="tool"][data-kind="icon"] { min-width: ${TOUCH}px; padding: 0; }
[data-slot="tool"][data-kind="icon"][aria-expanded="true"] { background: var(--c-primary); color: var(--c-primary-foreground); transform: translate(${SHADOW}px, ${SHADOW}px); box-shadow: none; }
[data-slot="tool-help"] { position: relative; display: flex; }
/* the hint: above its button in a row, and at the left of the button of a column, in the world's place; shown only when the page opens it (the element is hidden otherwise); it wraps, so the longest language is not cut */
[data-slot="tool-tip"] {
  position: absolute;
  left: 0;
  bottom: calc(100% + ${TIP_GAP}px);
  z-index: 3;
  width: max-content;
  max-width: min(${TIP_WIDTH}px, calc(100vw - 2 * ${SAY_GAP}px));
  padding: 8px 12px;
  border: var(--panel-border) solid var(--c-border);
  background: var(--c-card);
  color: var(--c-card-foreground);
  box-shadow: ${SHADOW}px ${SHADOW}px 0 var(--c-border);
  font-family: var(--font-body);
  font-size: 16px;
  font-weight: 400;
  line-height: 1.3;
  text-align: left;
  overflow-wrap: anywhere;
  pointer-events: none;
}
/* cells that are only read: close together, wrapping onto the next row, each in a thin frame */
[data-slot="cells"] { display: flex; flex-wrap: wrap; gap: ${CELLS_GAP}px; }
[data-slot="cells"] > * { padding: 2px 8px; border: 1px solid var(--c-border); background: var(--c-card); color: var(--c-card-foreground); font-variant-numeric: tabular-nums; }
/* the example written over the picture: a card at the top of the world, clear of the finger that turns the camera */
[data-slot="stage-say"] {
  position: absolute;
  top: ${SAY_GAP}px;
  left: 50%;
  transform: translateX(-50%);
  max-width: calc(100% - 2 * ${SAY_GAP}px);
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 16px;
  border: var(--panel-border) solid var(--c-border);
  background: var(--c-card);
  color: var(--c-card-foreground);
  box-shadow: ${SHADOW}px ${SHADOW}px 0 var(--c-border);
  text-align: center;
  overflow-wrap: anywhere;
  pointer-events: none;
}
/* a frame of dots in a hint: the dots in a row each, with room between, in the monospace face */
[data-slot="dots"] {
  margin: 8px 0 0;
  font-family: var(--font-mono);
  font-size: ${DOTS_SIZE}px;
  letter-spacing: ${DOTS_SPACING}px;
  line-height: 1.1;
}
/* the answer field and its buttons stand in a row, wrapping on a narrow screen */
[data-slot="task"] [data-slot="input"] { width: ${ANSWER_WIDTH}px; text-align: center; }
[data-slot="task"], [data-slot="side"] {
  flex: 0 0 min(${SIDE}px, 38%);
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-y: auto;
  padding: var(--panel-padding);
  border-left: var(--panel-border) solid var(--c-border);
  background: var(--c-card);
  color: var(--c-card-foreground);
}
/* the panel of the castle: the counter, the buttons that walk the series, the controls of the view, and the places that other parts of the app fill; a place that is empty takes no room */
[data-slot="castle"] { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
[data-slot="castle"] [data-part="row"] { display: flex; flex-wrap: nowrap; gap: 8px; }
[data-slot="castle"] [data-part="row"] > [data-slot="button"] { flex: 1 1 0; min-width: ${TOUCH}px; }
[data-slot="castle"] [data-part="counter"] { overflow-wrap: anywhere; }
[data-slot="castle-place"]:empty, [data-slot="walk-pad"]:empty, [data-slot="castle-map"]:empty { display: none; }
[data-slot="castle"] [data-part="details"] { display: flex; flex-direction: column; gap: 4px; margin: 0; padding: 0; list-style: none; }
/* the number of steps is set with a thumb that a finger finds: the box of the thumb is the size of a finger, and the square that is seen is drawn in its middle, as large as the theme's thumb */
[data-slot="castle"] [data-slot="slider-thumb"] { position: relative; width: ${TOUCH}px; height: ${TOUCH}px; background: transparent; }
[data-slot="castle"] [data-slot="slider-thumb"]::before { content: ""; position: absolute; inset: calc((${TOUCH}px - var(--slider-thumb)) / 2); border-radius: 2px; background: var(--c-chart-4); }
[data-slot="castle"] [data-slot="slider-thumb"]:focus-visible { outline: 2px solid var(--c-chart-4); outline-offset: -2px; }
/* a button that looks like a link is in the colour a link has, which is read on the card; the colour of a filled button is not */
[data-slot="button"][data-variant="link"], [data-slot="badge"][data-variant="link"] { color: var(--c-link); }
@media (max-width: ${NARROW}px) {
  [data-slot="stage"] { flex-direction: column; }
  /* the panel of the castle leaves the castle in sight: no more than a third of the height, and it scrolls inside when it holds more */
  [data-slot="side"]:has([data-slot="castle"]) { max-height: ${CASTLE_PANEL}%; padding-block: ${CASTLE_PANEL_PAD}px; gap: 8px; }
  [data-slot="castle"] { gap: 8px; }
  [data-slot="camera-tools"] { left: auto; right: ${SAY_GAP}px; flex-direction: column; }
  [data-slot="tool-tip"] {
    left: auto;
    right: calc(100% + ${TIP_GAP}px);
    bottom: 0;
    max-width: min(${TIP_WIDTH}px, calc(100vw - ${TOOLS_ROOM + 2 * SAY_GAP}px));
  }
  /* a name that does not fit beside its neighbours gives way to the number of the plot; the full name is on the button for a reader of the screen and in the list under the world */
  [data-slot="stage-label"] [data-part="name"] { display: none; }
  /* the labels stay clear of the column of buttons at the right edge */
  [data-slot="stage-label"] { left: clamp(${TOUCH / 2 + SAY_GAP}px, var(--label-x), calc(100% - ${TOOLS_ROOM + TOUCH / 2}px)); }
  [data-slot="task"], [data-slot="side"] {
    flex: 0 0 auto;
    max-height: 55%;
    border-left: 0;
    border-top: var(--panel-border) solid var(--c-border);
  }
}

/* less motion, asked for in the settings or by the system; the settings win when they say full motion */
html[data-motion="reduced"] *, html[data-motion="reduced"] *::before, html[data-motion="reduced"] *::after {
  animation: none !important;
  transition: none !important;
  scroll-behavior: auto !important;
}
@media (prefers-reduced-motion: reduce) {
  html:not([data-motion="full"]) *, html:not([data-motion="full"]) *::before, html:not([data-motion="full"]) *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}
`;

/** the same for buttons: a hard shadow that the press swallows, and a side no smaller than a finger */
export const buttonCss = `
[data-slot="button"] { min-width: ${TOUCH}px; min-height: ${TOUCH}px; }
[data-slot="button"]:not([data-variant="link"]):not(:disabled) { box-shadow: ${SHADOW}px ${SHADOW}px 0 var(--c-foreground); }
[data-slot="button"]:not([data-variant="link"]):not(:disabled):active,
[data-slot="button"]:not([data-variant="link"]):not(:disabled)[aria-pressed="true"] { transform: translate(${SHADOW}px, ${SHADOW}px); box-shadow: none; }
`;

/** the least side of anything pressed with a finger, for the text field's height in inputs.ts and for the tests */
export const TOUCH_SIZE = TOUCH;
