import type { PaceName } from "./plan";
import type { HeroBody } from "./voxels";

/**
 * how a page asks the world for a passage of cubes, without holding the world: the page makes a link and gives it to the world (World.tsx, `travel`), the world binds its engine to it, and
 * the page asks through it. a link no world is bound to does what it is asked at once, with nothing shown (a check with no picture).
 */

/** the light of the place gone to: jade for the village and the camp, royal blue for the castle, warm amber for a house, rose for the sandbox (palette.ts) */
export type TravelTint = "wood" | "moon" | "gold" | "rose";

/**
 * what the passage tells as it goes, for the sound (the page says it on the bus of the game): `crumble` the place begins to fall apart, `tear` blocks tore off in this frame (`n` of them),
 * `whirl` the whirl turns on while the next place is made (told again and again), `click` blocks landed in this frame (`n`, and the `step` of the scale the clicks climb by), `done` the
 * last block is home, `fade` the passage with less motion fades out, `clear` and in. `pan` is where it is heard, -1 left to 1 right
 */
/** besides the sounds of the engine, the walk says `away` at the press (the buttons over the picture step away) and `back` when the hero can be led again */
/** `wind` the soft wind that blows the place apart, `petals` the rustle of the petals and leaves caught up round the hero (25.12.2026) */
export type TravelEvent = { what: "away" | "breath" | "gust" | "crumble" | "tear" | "whirl" | "click" | "done" | "fade" | "clear" | "back" | "wind" | "petals"; n: number; step: number; pan: number };

export type TravelAsk = {
  /** a long passage (`far`: the atlas, the castle's entrance) or a door (`door`: a small whirl in its opening) */
  pace: PaceName;
  /** less motion: no flight and no whirl, a soft fade out and in */
  still: boolean;
  tint: TravelTint;
  /** the seed of the point of travel (plan.ts, `seedOf`): what it plays is its own */
  seed: number;
  /** where the hero's body is now, in the world of the scene shown, when it is seen (the view behind it); null in the view from its eyes */
  hero(): HeroBody | null;
  /** the place left is in blocks now and no longer drawn: the page may bring the next place (and say `arrive` when it is in the world) */
  captured(): void;
  /** the next place is whole and the hero can be led again */
  done(): void;
  event?(e: TravelEvent): void;
  /**
   * the passage goes on in another world (handoff.ts): once the place is in blocks they are handed over, `captured` is called, and this world draws no more of it; `walk` or `new` names
   * the world that takes them
   */
  handOff?: "walk" | "new";
};

/** what the world binds to a link */
export type TravelPort = { depart(ask: TravelAsk): boolean; arrive(): void; busy(): boolean };

export type TravelLink = {
  /** a passage begins from the place shown now; false when one is going already (a second press is not heard) */
  depart(ask: TravelAsk): boolean;
  /** the next place is in the world now: it is made into blocks from its first frame, drawn out of sight, and put together */
  arrive(): void;
  busy(): boolean;
  bind(port: TravelPort | null): void;
  /** the page says whether its place is ready to be seen: a passage handed over from another world (handoff.ts) reads the place when it is */
  setReady(ready: boolean): void;
  isReady(): boolean;
};

export function createTravelLink(): TravelLink {
  const held: { port: TravelPort | null; waiting: TravelAsk | null; ready: boolean } = { port: null, waiting: null, ready: false };
  return {
    setReady(ready) {
      held.ready = ready;
    },
    isReady: () => held.ready,
    depart(ask) {
      if (held.port) return held.port.depart(ask);
      held.waiting = ask;
      ask.captured();
      return true;
    },
    arrive() {
      if (held.port) held.port.arrive();
      const waiting = held.waiting;
      held.waiting = null;
      waiting?.done();
    },
    busy: () => held.port?.busy() ?? false,
    bind(port) {
      held.port = port;
    },
  };
}
