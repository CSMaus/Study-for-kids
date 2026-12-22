import * as React from "react";
import "./game-look.css";

/**
 * the parts of the editor of the hero beside GameLook (game-menu.tsx); the look is in game-look.css.
 *
 *   GameLookGroup   a group of the choices (`kind` main: the name, girl, boy or another, the colours and the beard; pictures: the cards of the hairstyles and of the pictures on the
 *                   top). a wide sheet sets the groups side by side
 *   GameDrops       the colours of the hero and its beard: a grid of GameDrop, two across
 *   GameDrop        one colour of the hero as a compact button (its colour, or a small picture as `face`, the name of the part over the name of the colour); a press opens the list under it (or over
 *                   it, where there is no room under it). a colour chosen, Escape, a press outside or the focus going away shuts it, and the focus comes back to the button. the page holds
 *                   which one is open (`open`, `onOpen`), so only one is open at a time
 *   GameDropOption  a colour in the list: a round swatch and its name
 */

type Div = React.ComponentProps<"div">;
type ButtonProps = React.ComponentProps<"button">;

export function GameLookGroup({ kind, className, ...props }: Div & { kind: "main" | "pictures" }) {
  return <div data-slot="game-menu" data-part="look-group" data-kind={kind} className={className} {...props} />;
}

export function GameDrops({ className, ...props }: Div) {
  return <div data-slot="game-menu" data-part="drops" className={className} {...props} />;
}

/** the nearest box round the element that scrolls (the sheet); null when there is none */
function scrollerOf(el: HTMLElement): HTMLElement | null {
  for (let at = el.parentElement; at; at = at.parentElement) {
    const flow = getComputedStyle(at).overflowY;
    if (flow === "auto" || flow === "scroll") return at;
  }
  return null;
}

/** the room the list may take: the part of the window that the box that scrolls shows */
function roomOf(scroller: HTMLElement | null): { top: number; bottom: number } {
  const r = scroller?.getBoundingClientRect();
  return { top: Math.max(0, r?.top ?? 0), bottom: Math.min(window.innerHeight, r?.bottom ?? window.innerHeight) };
}

/** the space between the button and its list, in pixels (as in game-look.css) */
const GAP = 6;
const KEYS_NEXT = ["ArrowRight", "ArrowDown"];
const KEYS_BACK = ["ArrowLeft", "ArrowUp"];

export function GameDrop({
  label,
  colour,
  name,
  open,
  onOpen,
  children,
  className,
  face,
  ...props
}: Omit<ButtonProps, "children" | "name"> & { label: React.ReactNode; colour: string; name: React.ReactNode; open: boolean; onOpen: (open: boolean) => void; children: React.ReactNode; /** a small picture in place of the round drop of the colour (the beard) */ face?: React.ReactNode }) {
  const id = React.useId();
  const box = React.useRef<HTMLDivElement>(null);
  const button = React.useRef<HTMLButtonElement>(null);
  const list = React.useRef<HTMLDivElement>(null);
  const was = React.useRef(open);

  React.useLayoutEffect(() => {
    const b = box.current;
    const p = list.current;
    if (open && b && p) {
      // the list opens under the button; over it only where there is no room under it and there is room over it
      const scroller = scrollerOf(b);
      const room = roomOf(scroller);
      const r = b.getBoundingClientRect();
      const high = p.offsetHeight + GAP;
      b.toggleAttribute("data-up", room.bottom - r.bottom < high && r.top - room.top >= high);
      b.style.setProperty("--drop-h", `${button.current?.offsetHeight ?? 0}px`);
      const chosen = p.querySelector<HTMLElement>('[aria-pressed="true"]') ?? p.querySelector<HTMLElement>("button");
      chosen?.focus({ preventScroll: true });
      // the sheet that scrolls is moved just enough to show the whole list (and nothing else is moved: a box that hides what overflows it is never scrolled)
      const shown = p.getBoundingClientRect();
      if (scroller && shown.bottom > room.bottom) scroller.scrollTop += Math.min(shown.bottom - room.bottom, shown.top - room.top);
      else if (scroller && shown.top < room.top) scroller.scrollTop -= room.top - shown.top;
    } else if (!open && was.current) {
      // the list was shut: the focus that was in it (or is lost with it) comes back to the button
      const at = document.activeElement;
      if (!at || at === document.body || (b && b.contains(at))) button.current?.focus({ preventScroll: true });
    }
    was.current = open;
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) onOpen(false);
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open, onOpen]);

  const keys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!open) return;
    if (e.key === "Escape") {
      // the Escape shuts the list and goes no further (it would close the sheet as well)
      e.preventDefault();
      e.stopPropagation();
      onOpen(false);
      button.current?.focus({ preventScroll: true });
      return;
    }
    const all = [...(list.current?.querySelectorAll<HTMLElement>("button") ?? [])];
    const now = all.indexOf(document.activeElement as HTMLElement);
    if (now < 0 || ![...KEYS_NEXT, ...KEYS_BACK].includes(e.key)) return;
    // left and right go one colour on, up and down one row of the grid
    const row = Math.max(1, all.filter((el) => el.offsetTop === all[0].offsetTop).length);
    const step = e.key === "ArrowLeft" || e.key === "ArrowRight" ? 1 : row;
    const to = Math.min(all.length - 1, Math.max(0, now + (KEYS_NEXT.includes(e.key) ? step : -step)));
    e.preventDefault();
    all[to]?.focus();
  };

  return (
    <div
      ref={box}
      data-slot="game-menu"
      data-part="drop"
      data-open={open ? "" : undefined}
      className={className}
      onKeyDown={keys}
      onBlur={(e) => {
        if (open && e.relatedTarget && !box.current?.contains(e.relatedTarget as Node)) onOpen(false);
      }}
    >
      <button ref={button} type="button" data-part="drop-button" data-ui="button" aria-expanded={open} aria-controls={open ? `${id}-list` : undefined} style={{ "--swatch": colour } as React.CSSProperties} onClick={() => onOpen(!open)} {...props}>
        {face ? (
          <span data-part="drop-face" aria-hidden="true">
            {face}
          </span>
        ) : (
          <span data-part="drop-swatch" aria-hidden="true" />
        )}
        <span data-part="drop-words">
          <span data-part="drop-label" id={`${id}-label`}>
            {label}
          </span>
          <span data-part="drop-name">{name}</span>
        </span>
      </button>
      {open ? (
        <div ref={list} id={`${id}-list`} data-part="drop-list" role="group" aria-labelledby={`${id}-label`}>
          {children}
        </div>
      ) : null}
    </div>
  );
}

export function GameDropOption({ colour, chosen, face, className, children, ...props }: ButtonProps & { colour: string; chosen: boolean; /** a small picture in place of the round drop of the colour */ face?: React.ReactNode }) {
  return (
    <button type="button" data-slot="game-menu" data-part="drop-option" data-ui="button" aria-pressed={chosen} className={className} style={{ "--swatch": colour } as React.CSSProperties} {...props}>
      {face ? (
        <span data-part="drop-face" aria-hidden="true">
          {face}
        </span>
      ) : (
        <span data-part="drop-swatch" aria-hidden="true" />
      )}
      <span data-part="drop-name">{children}</span>
    </button>
  );
}
