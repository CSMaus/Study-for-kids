import * as React from "react";
import { cn } from "../lib/utils";

/**
 * the small map of the castle's rooms (src/components/CastleMap.tsx makes its data and its words). the kit knows no castle: it is given the rooms as places on a grid with a shape, a fill and
 * marks, and the doors between them as lines, and it draws them, as a small panel that opens into a larger one. it is plain markup (a list of rooms in a grid and one svg of lines under it),
 * not a scene. a room is a button when it can be pressed and a plain item when it cannot, and every room has its name and its state in words for a reader of the screen.
 */

export type CastleMapShape = "box" | "cross" | "octagon" | "circle";

export type CastleMapRoom = {
  id: string;
  /** the name that is seen on the map */
  label: string;
  /** the name and the state in words, for a reader of the screen */
  spoken: string;
  /** the first column and the number of columns it takes, and the row, from 1 */
  col: number;
  span: number;
  row: number;
  shape: CastleMapShape;
  /** shut: an outline and a lock; open: filled with `fill` */
  locked: boolean;
  fill: string;
  /** the chest of the room: none, shut (a diamond), hard (a red diamond), open (a ring) */
  chest: "none" | "shut" | "hard" | "done";
  /** the finds are found: a star */
  found: boolean;
  /** the room the child is in */
  here: boolean;
  /** the room can be pressed (the fly-round goes there); only an open room can */
  pressable: boolean;
};

export type CastleMapLink = { id: string; from: string; to: string };

export type CastleMapColours = { line: string; ink: string; chest: string; hard: string; star: string };

export type CastleMapKey = { id: "here" | "locked" | "chest" | "done" | "finds"; text: string };

export type CastleMapProps = Omit<React.ComponentProps<"div">, "title"> & {
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** the width of each column of the grid in shares, and how many rows it has */
  columns: readonly number[];
  rows: number;
  rooms: readonly CastleMapRoom[];
  /** the places of the doors between rooms as shares of the width and height of the grid, 0 to 1, by the id of the room */
  links: readonly CastleMapLink[];
  centres: Readonly<Record<string, { x: number; y: number }>>;
  colours: CastleMapColours;
  /** the words under the map when it is open: what each mark means */
  keys: readonly CastleMapKey[];
  /** what is said when no room is built yet */
  empty: string;
  /** what was opened just now, said once to a reader of the screen and shown for a while */
  notice: string;
  onGo?: (id: string) => void;
};

const SHAPES: Readonly<Record<Exclude<CastleMapShape, "circle" | "box">, string>> = {
  cross: "25,0 75,0 75,25 100,25 100,75 75,75 75,100 25,100 25,75 0,75 0,25 25,25",
  octagon: "30,0 70,0 100,30 100,70 70,100 30,100 0,70 0,30",
};

const STAR = "50,4 61,38 96,38 68,59 79,93 50,72 21,93 32,59 4,38 39,38";

/** the outline of a room, drawn to fill its box whatever the box's shape; the stroke keeps its width when the box is stretched */
function Outline({ room, colours }: { room: CastleMapRoom; colours: CastleMapColours }) {
  const common = {
    // a shut room is filled with the colour of the card, so that a line of a door does not run through it
    fill: room.locked ? "var(--c-card)" : room.fill,
    stroke: room.here ? colours.ink : colours.line,
    strokeWidth: room.here ? 4 : 2,
    strokeDasharray: room.locked ? "5 3" : undefined,
    vectorEffect: "non-scaling-stroke" as const,
  };
  // a box and a circle are plain boxes with a border, so that their corners stay round when the box is stretched; the other shapes are drawn as outlines
  if (room.shape === "box" || room.shape === "circle") {
    return (
      <span
        aria-hidden="true"
        className={cn("absolute inset-0 border-solid", room.shape === "circle" ? "rounded-full" : "rounded-lg")}
        style={{ background: common.fill, borderColor: common.stroke, borderWidth: common.strokeWidth, borderStyle: room.locked ? "dashed" : "solid" }}
      />
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
      <polygon points={SHAPES[room.shape]} strokeLinejoin="round" {...common} />
    </svg>
  );
}

function Lock({ colours, className }: { colours: CastleMapColours; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 12 14" className={className} fill="none" stroke={colours.ink} strokeWidth="2">
      <path d="M3 6V4a3 3 0 0 1 6 0v2" />
      <rect x="1" y="6" width="10" height="7" rx="1.5" fill={colours.ink} />
    </svg>
  );
}

function Marks({ room, colours }: { room: CastleMapRoom; colours: CastleMapColours }) {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0.5 flex items-center justify-center gap-1">
      {room.chest === "shut" || room.chest === "hard" ? (
        <span data-mark="chest" className="size-2.5 rotate-45 border border-solid" style={{ background: room.chest === "hard" ? colours.hard : colours.chest, borderColor: colours.ink }} />
      ) : null}
      {room.chest === "done" ? <span data-mark="chest-open" className="size-2.5 rounded-full border-2 border-solid" style={{ borderColor: colours.ink }} /> : null}
      {room.found ? (
        <svg data-mark="finds" viewBox="0 0 100 100" className="size-3">
          <polygon points={STAR} fill={colours.star} stroke={colours.ink} strokeWidth="8" strokeLinejoin="round" />
        </svg>
      ) : null}
    </span>
  );
}

export function CastleMap({ title, open, onOpenChange, columns, rows, rooms, links, centres, colours, keys, empty, notice, onGo, className, ...props }: CastleMapProps) {
  const planId = React.useId();
  const template = { gridTemplateColumns: columns.map((share) => `${share}fr`).join(" ") };
  const own = React.useRef<HTMLDivElement>(null);
  // on a narrow screen the panel is a third of the page and scrolls: a map that is opened is brought to the top of what is seen (under the row of buttons that stays there), not left below it
  React.useEffect(() => {
    if (open && window.matchMedia?.("(max-width: 899px)").matches) own.current?.scrollIntoView?.({ block: "start" });
  }, [open]);
  return (
    <div
      ref={own}
      data-slot="castle-map"
      data-open={open ? "true" : "false"}
      className={cn("flex min-w-0 scroll-mt-14 flex-col gap-2 rounded-lg border-2 border-solid border-border bg-card p-2 text-card-foreground", open ? "w-full max-w-md" : "w-40", className)}
      {...props}
    >
      <button
        type="button"
        data-part="toggle"
        aria-expanded={open}
        aria-controls={planId}
        onClick={() => onOpenChange(!open)}
        className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-md px-1 text-left text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <span className="min-w-0 break-words">{title}</span>
        <span aria-hidden="true" className="shrink-0">
          {open ? "−" : "+"}
        </span>
      </button>
      <div role="status" aria-live="polite" data-part="notice" className={cn("text-xs break-words", notice ? "" : "hidden")}>
        {notice}
      </div>
      <div id={planId} data-part="plan" className="relative min-w-0" aria-hidden={open ? undefined : true}>
        {rooms.length === 0 ? (
          open ? (
            <p className="m-0 py-2 text-sm text-muted-foreground">{empty}</p>
          ) : null
        ) : (
          <>
            <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full">
              {links.map((link) => {
                const a = centres[link.from];
                const b = centres[link.to];
                if (!a || !b) return null;
                return <line key={link.id} data-door={link.id} x1={a.x * 100} y1={a.y * 100} x2={b.x * 100} y2={b.y * 100} stroke={colours.line} strokeWidth="2" vectorEffect="non-scaling-stroke" />;
              })}
            </svg>
            <ul className={cn("relative m-0 grid list-none p-0", open ? "gap-x-1 gap-y-3" : "gap-x-0.5 gap-y-1")} style={{ ...template, gridTemplateRows: `repeat(${rows}, ${open ? "3.75rem" : "1.1rem"})` }}>
              {rooms.map((room) => {
                const box = cn(
                  "relative flex size-full min-w-0 items-center justify-center px-1 text-center text-[0.6875rem] leading-tight [overflow-wrap:anywhere]",
                  room.shape === "circle" ? "mx-auto aspect-square h-full w-auto" : "",
                  room.shape === "cross" ? "px-1" : room.shape === "octagon" ? "px-2" : ""
                );
                const inside = (
                  <>
                    <Outline room={room} colours={colours} />
                    {room.here ? <span aria-hidden="true" data-mark="here" className="absolute -top-1.5 -left-1.5 size-3.5 rounded-full border-2 border-solid border-card" style={{ background: colours.ink }} /> : null}
                    {room.locked ? <Lock colours={colours} className={cn("absolute", open ? "top-0.5 right-1 h-3.5 w-3" : "top-0 right-0.5 h-2.5 w-2")} /> : null}
                    {open ? (
                      <span aria-hidden="true" className="relative max-w-full" style={{ color: colours.ink }}>
                        {room.label}
                      </span>
                    ) : null}
                    <span className="sr-only">{room.spoken}</span>
                    {open ? <Marks room={room} colours={colours} /> : null}
                  </>
                );
                return (
                  <li key={room.id} data-room={room.id} data-state={room.locked ? "locked" : "open"} data-here={room.here ? "true" : undefined} style={{ gridColumn: `${room.col} / span ${room.span}`, gridRow: room.row }} className="relative min-w-0">
                    {open && room.pressable && onGo ? (
                      <button type="button" onClick={() => onGo(room.id)} className={cn(box, "cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring")}>
                        {inside}
                      </button>
                    ) : (
                      <div className={box}>{inside}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
      {open && rooms.length > 0 ? (
        <ul data-part="keys" className="m-0 flex list-none flex-col gap-1 p-0 text-xs">
          {keys.map((key) => (
            <li key={key.id} className="flex items-center gap-2">
              <span aria-hidden="true" className="flex w-4 shrink-0 justify-center">
                {key.id === "here" ? <span className="size-3.5 rounded-full border-2 border-solid border-card" style={{ background: colours.ink, boxShadow: `0 0 0 1px ${colours.ink}` }} /> : null}
                {key.id === "done" ? <span className="size-2.5 rounded-full border-2 border-solid" style={{ borderColor: colours.ink }} /> : null}
                {key.id === "locked" ? <Lock colours={colours} className="h-3.5 w-3" /> : null}
                {key.id === "chest" ? <span className="size-2.5 rotate-45 border border-solid" style={{ background: colours.chest, borderColor: colours.ink }} /> : null}
                {key.id === "finds" ? (
                  <svg viewBox="0 0 100 100" className="size-3.5">
                    <polygon points={STAR} fill={colours.star} stroke={colours.ink} strokeWidth="8" strokeLinejoin="round" />
                  </svg>
                ) : null}
              </span>
              <span className="min-w-0 break-words">{key.text}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
