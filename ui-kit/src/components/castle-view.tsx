import * as React from "react";
import { cn } from "../lib/utils";

/**
 * the pieces of the view of the castle (src/routes/castle.tsx): the page with the picture and the panel, the two buttons that choose the side the castle is seen from (outside, inside), and
 * the strip of the rooms that the inside goes through. the kit knows no castle: it is given names and what is pressed. every button is a finger high (44 px) on every screen.
 *
 *   CastleStage   the page: the picture and the panel beside it; on a low wide screen (a phone held sideways) the panel stays at the side, narrow, so the picture keeps the height
 *   CastleSide    the panel of that page
 *   CastleSides   the two buttons "outside" and "inside": one is pressed
 *   CastleRooms   the strip of the rooms at the foot of the picture: the one before, the rooms by name (a shut one is seen shut and is not pressed), the one after
 */

/* a low wide screen is narrower than the theme's own narrow page (899 px) and held sideways: `max-[899px]:landscape:` */

// the camera's own panel of the world's place (two small buttons with pictures) is not shown on this page: the page has the button that brings the view back by its name, in the foot of
// the picture (CastleFoot), and says how the camera is moved in its panel, so nothing lies over the strip of the rooms or over the room
export function CastleStage({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="stage" className={cn("max-[899px]:landscape:flex-row! [&_[data-slot=camera-tools]]:hidden!", className)} {...props} />;
}

/**
 * the foot of the picture: one row along its lower edge that holds the button that brings the view back and, beside it, the strip of the rooms. they are laid out together, so neither
 * lies over the other on any screen; the picture between and above them is still the camera's to drag.
 */
export function CastleFoot({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="castle-view" data-part="foot" className={cn("pointer-events-none absolute inset-x-3 bottom-3 z-3 flex items-end gap-2 *:pointer-events-auto max-[899px]:inset-x-2 max-[899px]:bottom-2", className)} {...props} />;
}

/** the button that brings the view back, with its name on it */
export function CastleHome({ className, ...props }: React.ComponentProps<"button">) {
  return <button type="button" data-tool="reset" className={cn(BUTTON, "shrink-0 rounded-lg whitespace-nowrap", className)} {...props} />;
}

export function CastleSide({ className, ...props }: React.ComponentProps<"section">) {
  return (
    <section
      data-slot="side"
      className={cn(
        // the words of the panel are no smaller than the words of the game's own screens (16 px)
        "[&_[data-slot=caption]]:text-[16px]! max-[899px]:landscape:max-h-none! max-[899px]:landscape:basis-[min(300px,36%)]! max-[899px]:landscape:shrink-0! max-[899px]:landscape:border-t-0! max-[899px]:landscape:border-l-2! max-[899px]:landscape:border-solid max-[899px]:landscape:border-border max-[899px]:landscape:p-2!",
        className
      )}
      {...props}
    />
  );
}

const BUTTON =
  "inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 border-2 border-solid border-border bg-card px-3 text-sm font-semibold text-card-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-60";
const PRESSED = "aria-pressed:bg-primary aria-pressed:text-primary-foreground";

export type CastleSideChoice = { id: string; label: string; disabled?: boolean };

export function CastleSides({ label, sides, value, onChange, className, ...props }: Omit<React.ComponentProps<"div">, "onChange"> & { label: string; sides: readonly CastleSideChoice[]; value: string; onChange: (id: string) => void }) {
  return (
    <div data-slot="castle-view" data-part="sides" role="group" aria-label={label} className={cn("inline-flex", className)} {...props}>
      {sides.map((side, i) => (
        <button
          key={side.id}
          type="button"
          data-castle={side.id}
          aria-pressed={side.id === value}
          disabled={side.disabled}
          onClick={() => onChange(side.id)}
          className={cn(BUTTON, PRESSED, i === 0 ? "rounded-l-lg" : "-ml-0.5", i === sides.length - 1 ? "rounded-r-lg" : "")}
        >
          {side.label}
        </button>
      ))}
    </div>
  );
}

export type CastleRoomChip = { id: string; label: string; spoken: string; locked: boolean; current: boolean };

function Lock() {
  return (
    <svg aria-hidden="true" viewBox="0 0 12 14" className="h-3.5 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 6V4a3 3 0 0 1 6 0v2" />
      <rect x="1" y="6" width="10" height="7" rx="1.5" fill="currentColor" />
    </svg>
  );
}

export type CastleRoomsProps = Omit<React.ComponentProps<"div">, "onChange"> & {
  label: string;
  rooms: readonly CastleRoomChip[];
  prev: { label: string; disabled: boolean; onClick: () => void };
  next: { label: string; disabled: boolean; onClick: () => void };
  onGo: (id: string) => void;
};

export function CastleRooms({ label, rooms, prev, next, onGo, className, ...props }: CastleRoomsProps) {
  const strip = React.useRef<HTMLUListElement>(null);
  const current = rooms.find((room) => room.current)?.id;
  // the room that is shown is brought into what is seen of the strip
  React.useEffect(() => {
    const el = strip.current?.querySelector('[aria-current="true"]');
    (el as HTMLElement | null)?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [current]);
  return (
    <div
      data-slot="castle-view"
      data-part="rooms"
      role="group"
      aria-label={label}
      // it takes what the foot of the picture has left beside the button of the view (CastleFoot). on a wide page the names go onto a second row, and every room is seen whole; on a
      // narrow one they are one row that scrolls under the fingers and by the two arrows, and its ends fade, which says there is more of it. the arrows stand beside the names, never on them
      className={cn("flex min-w-0 flex-1 items-end gap-1", className)}
      {...props}
    >
      <button type="button" data-castle="room-prev" aria-label={prev.label} disabled={prev.disabled} onClick={prev.onClick} className={cn(BUTTON, "shrink-0 rounded-l-lg px-2")}>
        <span aria-hidden="true">‹</span>
      </button>
      <ul
        ref={strip}
        className="m-0 flex min-w-0 flex-1 list-none flex-wrap items-stretch gap-1 p-0 max-[899px]:flex-nowrap max-[899px]:overflow-x-auto max-[899px]:px-4 max-[899px]:[scrollbar-width:none] max-[899px]:[mask-image:linear-gradient(to_right,transparent,black_16px,black_calc(100%-16px),transparent)]"
      >
        {rooms.map((room) => (
          <li key={room.id} data-room={room.id} data-state={room.locked ? "locked" : "open"} className="flex shrink-0">
            <button
              type="button"
              aria-current={room.current ? "true" : undefined}
              aria-pressed={room.current}
              aria-label={room.spoken}
              disabled={room.locked}
              onClick={() => onGo(room.id)}
              className={cn(BUTTON, PRESSED, "whitespace-nowrap", room.locked ? "border-dashed" : "")}
            >
              {room.locked ? <Lock /> : null}
              <span>{room.label}</span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" data-castle="room-next" aria-label={next.label} disabled={next.disabled} onClick={next.onClick} className={cn(BUTTON, "shrink-0 rounded-r-lg px-2")}>
        <span aria-hidden="true">›</span>
      </button>
    </div>
  );
}
