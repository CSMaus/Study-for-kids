import * as React from "react";
import { cn } from "cn";

/**
 * the elements of a page with a world on it, and of the notices that stand in for a page. like the pieces in
 * pieces.tsx, each is a plain element with a data-slot name and no styling of its own: the theme sheet writes
 * the look and the layout onto the slot (config/<case>/stage.ts).
 */

/** a page with a world: fills the screen under the top bar, holds the world and, beside or under it, a panel. */
export function Stage({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="stage" className={className} {...props} />;
}

/**
 * the first-level heading of a page whose stage fills the screen: read by a screen reader and a search of the page,
 * and hidden from the eye, because the stage has no room for a title and its picture and panel say what the page is.
 */
export function StageTitle({ className, ...props }: React.ComponentProps<"h1">) {
  return <h1 data-slot="stage-title" className={className} {...props} />;
}

/** the place of the world: the world's picture, or a notice in its stead, takes all of it. */
export function StageWorld({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="stage-world" className={className} {...props} />;
}

/**
 * the line over the world's picture: the example written down in a large line, and under it, after a right answer,
 * the way of working written down. it lies on the picture and lets a finger or a pointer through to the camera.
 */
export function StageSay({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="stage-say" className={className} {...props} />;
}

/**
 * a label, or a button when it is given `onClick`, that stands at a point of the world's place. `x` and `y` are
 * pixels from the top left corner of the place (the points the world reports through `onAnchors`); the element writes
 * them into its own style variables and the sheet puts the element there, so the page that uses it writes no style.
 */
export function StageLabel({ x, y, className, onClick, ...props }: React.ComponentProps<"button"> & { x: number; y: number }) {
  const Tag = (onClick ? "button" : "div") as "button";
  const at = { "--label-x": `${Math.round(x)}px`, "--label-y": `${Math.round(y)}px` } as React.CSSProperties;
  return <Tag data-slot="stage-label" type={onClick ? "button" : undefined} style={at} className={className} onClick={onClick} {...props} />;
}

/**
 * the panel of the camera's tools, over the world at its edge: in a row along the bottom on a wide screen and in a column
 * down the right edge on a narrow one. it holds `ToolButton`s, and, hidden from the eye, a text for a reader of the screen
 * that says which keys move the camera (`keys`, named `keysId` so the world can point to it).
 */
export function ToolBar({ keys, keysId, className, children, ...props }: React.ComponentProps<"div"> & { keys: React.ReactNode; keysId: string }) {
  return (
    <div data-slot="camera-tools" role="toolbar" className={className} {...props}>
      {children}
      <span data-slot="camera-keys" id={keysId}>
        {keys}
      </span>
    </div>
  );
}

/**
 * one button of the panel of tools: a picture (`icon`) with a short caption under it that is always there, and a tip that
 * says what the button changes. the tip appears when the button is pointed at, when it has the keyboard's focus, and when
 * the page says it is `open` (a phone has no pointing, so the page shows it by itself for a few seconds). the button's own
 * name for a reader of the screen is the page's `aria-label`; the tip is tied to the button by `tipId`. `pressed` is the
 * state "chosen" of a tool; a button that only does something leaves it out.
 */
export function ToolButton({
  icon,
  caption,
  tip,
  tipId,
  open,
  pressed,
  className,
  ...props
}: Omit<React.ComponentProps<"button">, "children"> & { icon: React.ReactNode; caption: React.ReactNode; tip: React.ReactNode; tipId: string; open?: boolean; pressed?: boolean }) {
  return (
    <span data-slot="tool-item" data-open={open ? "true" : undefined}>
      <button type="button" data-slot="tool" aria-pressed={pressed} aria-describedby={tipId} className={className} {...props}>
        <span data-part="icon" aria-hidden="true">
          {icon}
        </span>
        <span data-part="caption" aria-hidden="true">
          {caption}
        </span>
      </button>
      <span role="tooltip" id={tipId} data-slot="tool-tip">
        {tip}
      </span>
    </span>
  );
}

/**
 * cells that are read and not pressed, close together and wrapping onto the next row: a table of examples on the page
 * of a grown-up. each child is one cell; the sheet gives the cells their frame.
 */
export function Cells({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="cells" className={className} {...props} />;
}

/** a frame of dots in a hint, set as lines of text. it is a picture for the eyes, so it is hidden from a screen reader. */
export function Dots({ className, ...props }: React.ComponentProps<"pre">) {
  return <pre data-slot="dots" aria-hidden="true" className={className} {...props} />;
}

/**
 * the panel of a task at the side of the world on a wide screen and under it on a narrow one. `step` and `count`
 * are written as data-step and data-count for the scripts that walk a lesson; the question, the answer field and
 * the buttons are the page's own, inside.
 */
export function TaskPanel({ step, count, className, ...props }: React.ComponentProps<"section"> & { step?: number | string; count?: number }) {
  return <section data-slot="task" data-step={step} data-count={count} className={className} {...props} />;
}

/** the panel beside the world on a page that is not a task: the village, the sandbox. */
export function SidePanel({ className, ...props }: React.ComponentProps<"section">) {
  return <section data-slot="side" className={className} {...props} />;
}

/**
 * a notice in the place of what could not be shown: loading, an error, a missing page, a picture the browser
 * cannot make. a title, a line, and what to press. an alert is read out at once, a status politely.
 */
export function Notice({
  title,
  tone,
  role = "status",
  actions,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"section">, "title"> & { title: React.ReactNode; tone?: "destructive"; actions?: React.ReactNode }) {
  return (
    <section data-slot="notice" data-tone={tone} role={role} className={cn("fractal-obstacle", className)} {...props}>
      <h2 data-slot="heading" data-level="2">
        {title}
      </h2>
      {children ? <p data-slot="lede">{children}</p> : null}
      {actions ? <div data-slot="actions">{actions}</div> : null}
    </section>
  );
}

/** blocks one under another with room between, on a page of text. */
export function Stack({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="stack" className={className} {...props} />;
}

/** buttons and links side by side, wrapping on a narrow screen. */
export function Actions({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="actions" className={className} {...props} />;
}

/** a label with its control, the whole row a place to press. */
export function SwitchRow({ className, ...props }: React.ComponentProps<"label">) {
  return <label data-slot="switch-row" className={className} {...props} />;
}
