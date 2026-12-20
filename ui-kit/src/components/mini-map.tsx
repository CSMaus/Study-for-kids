import * as React from "react";
import "./mini-map.css";

/**
 * the small round map of the walk and the two lines under it (docs/story-pack-k2-cas-fix/30-GAME-SCREEN.md, section 4; the prototype's `.mm`, `.sunb`, `.info`). the page gives the picture
 * (it draws on the canvas the map hands it) and tells where things are; the look is written for the slot in mini-map.css and the page writes none of it.
 *
 *   MiniMap       the block in the corner: the round map, a button (a press opens the large map), and under it what the page puts there (MiniMapInfo)
 *   MiniMapInfo   the name of the place in bold, and the goal with a small diamond
 *
 * inside the round window lies a sheet with the picture, `span` windows wide; the hero is always in the middle (an arrow and the cone of its sight), north is up. the sheet, the arrow and the
 * diamond of the goal on the rim move every frame, so they are not moved by a drawing of the page: the page holds the map by a ref and calls `move`, which writes three transforms.
 */

export type MiniMapMove = {
  /** where the sheet lies, in hundredths of its own side */
  x: number;
  y: number;
  /** how the arrow of the hero is turned, degrees clockwise from north */
  turn: number;
  /** where on the rim the diamond of the goal is, degrees clockwise from north; null when there is none */
  goal: number | null;
};

export type MiniMapHandle = {
  /** the canvas the picture of the place is drawn on */
  canvas: HTMLCanvasElement | null;
  move(to: MiniMapMove): void;
};

/** a mark on the sheet: across and down as shares of the sheet, 0 to 1 */
export type MiniMapMark = { id: string; kind: string; x: number; y: number };

const SUN =
  "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z M11.3 1.5h1.4v3.5h-1.4z M11.3 19h1.4v3.5h-1.4z M1.5 11.3h3.5v1.4H1.5z M19 11.3h3.5v1.4H19z M4.2 5.2l1-1 2.4 2.4-1 1z M16.4 17.4l1-1 2.4 2.4-1 1z M18.8 4.2l1 1-2.4 2.4-1-1z M6.6 16.4l1 1-2.4 2.4-1-1z";
const MOON = "M15.5 2.5a9.5 9.5 0 1 0 6 16.2A8 8 0 0 1 15.5 2.5z";

type MiniMapProps = Omit<React.ComponentProps<"div">, "ref"> & {
  ref?: React.Ref<MiniMapHandle>;
  /** the name of the button, for a reader of the screen */
  label: string;
  /** the letter of the north */
  north: string;
  night?: boolean;
  /** the place is under the sky (its night is dark) */
  outside?: boolean;
  /** the name of the time of day, for a reader of the screen */
  time?: string;
  /** how many windows wide the sheet is */
  span?: number;
  marks?: readonly MiniMapMark[];
  /** the picture is not there yet: the window is plain glass */
  empty?: boolean;
  onPress?: () => void;
};

export function MiniMap({ ref, label, north, night = false, outside = false, time, span = 2, marks = [], empty = false, onPress, children, ...props }: MiniMapProps) {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const sheet = React.useRef<HTMLSpanElement>(null);
  const hero = React.useRef<SVGSVGElement>(null);
  const goal = React.useRef<HTMLSpanElement>(null);
  React.useImperativeHandle(
    ref,
    () => ({
      get canvas() {
        return canvas.current;
      },
      move(to) {
        if (sheet.current) sheet.current.style.transform = `translate(${to.x}%, ${to.y}%)`;
        if (hero.current) hero.current.style.transform = `rotate(${to.turn}deg)`;
        if (goal.current) {
          goal.current.hidden = to.goal === null;
          if (to.goal !== null) goal.current.style.transform = `rotate(${to.goal}deg)`;
        }
      },
    }),
    [],
  );
  return (
    <div data-slot="mini-map" data-part="root" data-time={night ? "night" : "day"} data-outside={outside ? "" : undefined} {...props}>
      <button type="button" data-slot="mini-map" data-part="map" data-ui="hud" aria-label={label} onClick={onPress}>
        <span data-slot="mini-map" data-part="lens" data-empty={empty ? "" : undefined}>
          <span ref={sheet} data-slot="mini-map" data-part="sheet" style={{ width: `${span * 100}%`, height: `${span * 100}%` }}>
            <canvas ref={canvas} data-slot="mini-map" data-part="picture" />
            {marks.map((m) => (
              <i key={m.id} data-slot="mini-map" data-part="dot" data-kind={m.kind} style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%` }} />
            ))}
          </span>
          <svg ref={hero} data-slot="mini-map" data-part="hero" viewBox="-138 -138 276 276" aria-hidden="true">
            <path data-part="cone" d="M0 0 L-48 -83 A96 96 0 0 1 48 -83 Z" />
            <path data-part="arrow" d="M0 -15 L11 10 L0 4 L-11 10Z" />
          </svg>
        </span>
        <span data-slot="mini-map" data-part="north" aria-hidden="true">
          {north}
        </span>
        <span ref={goal} data-slot="mini-map" data-part="aim" hidden aria-hidden="true">
          <i />
        </span>
        <span data-slot="mini-map" data-part="time" role="img" aria-label={time}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={night ? MOON : SUN} />
          </svg>
        </span>
      </button>
      {children}
    </div>
  );
}

export function MiniMapInfo({ place, goal, ...props }: Omit<React.ComponentProps<"div">, "children"> & { place: string; goal?: string | null }) {
  return (
    <div data-slot="mini-map" data-part="info" data-ui="label" {...props}>
      <b data-slot="mini-map" data-part="place">
        {place}
      </b>
      {goal ? (
        <span data-slot="mini-map" data-part="goal">
          <i aria-hidden="true" />
          {goal}
        </span>
      ) : null}
    </div>
  );
}
