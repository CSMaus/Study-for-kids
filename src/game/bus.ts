/**
 * the events of the game (docs/story-pack-k2-cas-fix/96-PORTABILITY.md): what happened, said once, for whoever listens. the sound, the messages and the hints listen here and are not called
 * from the middle of the rules: the rules and the screens say "the pause was opened", "a button of the menu was pressed", and know nothing of who hears it. the bus counts what was said, so a
 * check can see that an event came without hearing a sound. nothing here reads the page.
 */

export type GameEvent =
  /** the player pressed "play": a sound may be made from now on (a browser lets a page sound only after a press) */
  | { type: "audio.allowed" }
  /** the state of the game changed (machine.ts): the names of the state left and the state entered */
  | { type: "state"; from: string; to: string }
  /** the hero came into a place: "world" or the id of a room; `by` is the door it came in by, when it came by one */
  | { type: "place.enter"; place: string; by?: string }
  | { type: "pause.open" }
  | { type: "pause.close" }
  /** the hero did something with a thing: "sit", "stand", "open" */
  | { type: "action"; what: string; id?: string }
  /** one step of the hero: the place ("world" or the id of a room) and the point it stands on, whether it runs; `surface` when the one who says it knows what is underfoot (else the sound finds it) */
  | { type: "step"; surface?: string; place?: string; x?: number; z?: number; floor?: number; run?: boolean }
  /** the hero left the ground by a jump, and came down on it: where, as for a step */
  | { type: "jump"; surface?: string; place?: string; x?: number; z?: number; floor?: number }
  | { type: "land"; surface?: string; place?: string; x?: number; z?: number; floor?: number }
  /** a door was gone through (opened), was closed behind (`closed`), or was found sealed (`sealed`); the door of a house of the village is opened and shut by the key */
  | { type: "door"; id: string; to?: string; sealed?: boolean; closed?: boolean }
  /** a chest was opened */
  | { type: "chest"; room: string }
  /** the pointer came over a button of the menu, and a button of the menu was pressed */
  | { type: "menu.hover"; id: string }
  | { type: "menu.press"; id: string }
  /** the atlas, a book (a sound of the menu: it is heard over a pause too): its cover opened, swung shut and slammed, its clasp undone or done up, a leaf lifted, swept over and laid
   * down, the ink of the map coming, a beacon pointed at, a tab pulled */
  | { type: "menu.book"; what: "open" | "close" | "slam" | "clasp" | "turn" | "swish" | "land" | "reveal" | "beacon" | "tab" }
  /** something was opened for the player: a room, a set, a find */
  | { type: "opened"; what: string }
  /** a block of the sandbox: it pops in, bursts, clicks into a ten, crumbles, a thing hops or moves, an example is answered */
  | { type: "block"; what: "pop" | "burst" | "click" | "crumble" | "hop" | "move" | "answer" | "steam" | "fire" | "ice" | "food" | "snow" | "bunny" | "cat" | "fish"
        // a number comes in its block: frost spreads in ice, lava burns through the crust, a figure is cut (world/example/digits.ts)
        | "number"
        // the blocks of ice and of heat (world/blocks.ts): frost grows into a number, ice melts, a floe is touched; the crust cracks into a number, a stone is touched, it crackles
        | "iceFrost" | "iceMelt" | "iceTap" | "fireCrack" | "fireTap" | "fireIdle"
        // the snow field of the sandbox (.local/sandbox/food-snow-ways.md, section 1)
        | "snowSlap" | "snowPat" | "snowCrunch" | "snowPuff" | "snowWind" | "snowBells" | "snowPop" | "snowLaugh" | "snowCrumble" | "snowHop" }
  /**
   * a training (a house, a lesson, a training of the camp): a right answer, a wrong one, the hint asked for, a few right ones in a row, the training done, a reward given (the cat of a
   * finished house), a part of a house built, and just before that the place of the part lit up (`cue`)
   */
  | { type: "training"; what: "right" | "wrong" | "hint" | "streak" | "done" | "reward" | "build" | "cue" }
  /**
   * a creature near the hero was heard: a rabbit hops or squeaks, a cat mews, the dragon rumbles or beats its wings, a fish splashes in the river; how loud and on which side. the dragon by
   * the field of a house touches the building: a poke (a knock and a creak), a nibble (a click), a block drawn out (a rustle) and pushed back in (a soft click)
   */
  | {
      type: "creature";
      what: "bunny-hop" | "bunny-squeak" | "cat-meow" | "dragon-rumble" | "dragon-wings" | "fish-splash" | "dragon-poke" | "dragon-bite" | "dragon-shift" | "dragon-back" | "dragon-chip" | "dragon-fire" | "dragon-mend";
      gain?: number;
      pan?: number;
    }
  /**
   * where the hero is and which way it faces, said a few times a second while it moves (for the sounds that come from a point of the world): the place, the point, the turn (0 is south),
   * and the dragon's middle when it is near
   */
  | { type: "ear"; place: string; x: number; z: number; yaw: number; dragon?: { x: number; z: number } }
  /**
   * the passage of cubes (world/travel/): the place begins to fall apart (`crumble`), blocks tore off (`tear`, `n` of them), the whirl turns while the next place is made (`whirl`), blocks
   * landed (`click`, `n` of them, on the `step` of the scale the clicks climb by), the last block is home (`done`); with less motion the screen fades (`fade`) and clears (`clear`). `pan`
   * is where it is heard, -1 left to 1 right. `away` is said at the press (the buttons step away) and `back` when the hero can be led again
   */
  | { type: "travel"; what: "away" | "breath" | "gust" | "crumble" | "tear" | "whirl" | "click" | "done" | "fade" | "clear" | "back" | "wind" | "petals"; n?: number; step?: number; pan?: number }
  /**
   * the old stump by the river did something that is heard (castle/outer/site/stumpView.ts; the table of its sounds is .local/sound/labyrinth-sounds.md): its light breathed in
   * (`breath`), a mushroom turned to the hero or was stepped on (`note`, `squash`; `n` is which), a rootlet of its slit parted (`creak`, `n` of five), the slit began to open (`open`),
   * its light sparkled (`sparkle`), the air was drawn in (`draw`), the hero pushed the trunk (`knock`, then `dust`), looked into the slit (`peek`), the slit began to close (`close`),
   * a molehill was stepped on (`molehill`). `near` is how near the hero is, 0 far to 1 at the stump
   */
  | { type: "stump"; what: string; n?: number; near?: number }
  /**
   * a board of the bridge in the hall of the burrow did something that is heard (castle/burrow/hall/thingsLife.ts; the same table, 39 to 53): it was lifted onto the shoulder (`lift`),
   * put on the ground (`ground`), seated in the poles (`slot`, `n` 0 its near end and 1 its far end), was too long (`over`) and slid back (`slide`); the bridge was built (`done`) and
   * a sign of what it was built of was burnt into the rail (`burn`, `n` which)
   */
  | { type: "plank"; what: string; n?: number }
  /**
   * a block on a plot of sand of the village did something that is heard (src/lib/build/site.ts): it landed, said by its material (`sand`, `planks`, `cobble`, `turf`), was taken off
   * with the spade (`take`), and the building was ended (`done`)
   */
  | { type: "block"; what: string }
  /** an animal of the walk was stroked (src/world/pets.ts): a cat (`cat`, it purrs), a rabbit (`bunny`, it snuffles and thumps), and each heart that rises over it (`heart`) */
  /** and the carrot of the walk (src/castle/walk/carrot.ts): it is taken from the table (`take`), a rabbit bites it (`crunch`), a cat sniffs it (`sniff`); the dragon is glad of a touch (`purr`), roasts the carrot (`roast`) and swallows it (`gulp`) */
  | { type: "pet"; what: "cat" | "bunny" | "heart" | "crunch" | "sniff" | "take" | "purr" | "roast" | "gulp" }
  /** the rune gate in the cave behind the mine (src/components/RuneGate.tsx): a stone was put in or taken out, the stones fell back, a lamp caught fire, the gate opened */
  | { type: "rune"; what: "place" | "fall" | "lamp" | "open" }
  /** a setting was changed */
  | { type: "setting"; id: string; value: string | number | boolean }
  /** how the hero looks was changed (the editor of the hero) */
  | { type: "look" };

export type GameEventType = GameEvent["type"];
type Of<T extends GameEventType> = Extract<GameEvent, { type: T }>;

export type GameBus = {
  emit(event: GameEvent): void;
  /** hears the events of one type, or of all ("*"); the answer stops the hearing */
  on<T extends GameEventType>(type: T, listener: (event: Of<T>) => void): () => void;
  on(type: "*", listener: (event: GameEvent) => void): () => void;
  /** how many events were said since the bus was made: of one type, or of all */
  count(type?: GameEventType): number;
  /** how many of each type */
  counts(): Record<string, number>;
  /** the last failures of listeners (at most 20), each as "event: error": a listener that fails does not stop the others */
  failures(): readonly string[];
};

export function createBus(): GameBus {
  const listeners = new Map<string, Set<(event: GameEvent) => void>>();
  const said = new Map<string, number>();
  let total = 0;
  const failed: string[] = [];
  return {
    emit(event) {
      total++;
      said.set(event.type, (said.get(event.type) ?? 0) + 1);
      // a listener that fails (a sound the device cannot make, a store that refuses) never stops the one who said the event, nor the listeners after it: a setting is still set, the
      // screen still told. the failure is kept for the page of diagnostics (`failures`) and shown in the console
      for (const name of [event.type, "*"])
        for (const listener of [...(listeners.get(name) ?? [])]) {
          try {
            listener(event);
          } catch (error) {
            failed.push(`${event.type}: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`);
            if (failed.length > 20) failed.shift();
            console.error("a listener of the game bus failed on", event.type, error);
          }
        }
    },
    on(type: string, listener: (event: never) => void) {
      const set = listeners.get(type) ?? new Set();
      listeners.set(type, set);
      set.add(listener as (event: GameEvent) => void);
      return () => {
        set.delete(listener as (event: GameEvent) => void);
      };
    },
    count: (type) => (type ? (said.get(type) ?? 0) : total),
    counts: () => Object.fromEntries(said),
    failures: () => [...failed],
  };
}

/** the bus of the game on this page: one for all who say and all who listen */
export const gameBus: GameBus = createBus();
