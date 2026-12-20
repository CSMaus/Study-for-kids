import { gameBus, type GameBus } from "./bus";
import { nameOf, step, type GameEffect, type GameInput, type GameState } from "./machine";
import { withValue, type SettingValue, type SettingValues } from "./settings";

/**
 * the game as one thing a page holds: the state (machine.ts), the values of the settings (settings.ts) and the bus of events (bus.ts). the page sends what was pressed and is told what to
 * do besides showing the new state; whoever needs a value of a setting reads it here and hears when it changes. it says on the bus that the state changed, that the pause was opened and
 * closed, that a setting was changed. it keeps nothing across a reload (that is save.ts) and reads nothing of the page.
 */

export type GameSnapshot = { readonly state: GameState; readonly settings: SettingValues };

export type Game = {
  get(): GameSnapshot;
  subscribe(listener: () => void): () => void;
  /** what was pressed or happened; the answer is what the page has to do besides showing the new state */
  send(input: GameInput): GameEffect[];
  /** changes a setting; a value the setting cannot hold is put right, an unknown name changes nothing */
  set(id: string, value: SettingValue): void;
  readonly bus: GameBus;
};

export function createGame(first: GameSnapshot, bus: GameBus = gameBus): Game {
  let now = first;
  const listeners = new Set<() => void>();
  const tell = (): void => {
    for (const listener of [...listeners]) listener();
  };
  return {
    bus,
    get: () => now,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    send(input) {
      const before = now.state;
      const made = step(before, input);
      if (made.state !== before) {
        now = { ...now, state: made.state };
        const from = nameOf(before);
        const to = nameOf(made.state);
        if (from !== to) bus.emit({ type: "state", from, to });
        if (before.id !== "pause" && made.state.id === "pause") bus.emit({ type: "pause.open" });
        if (before.id === "pause" && made.state.id !== "pause") bus.emit({ type: "pause.close" });
        tell();
      }
      return made.effects;
    },
    set(id, value) {
      const settings = withValue(now.settings, id, value);
      if (settings === now.settings) return;
      now = { ...now, settings };
      bus.emit({ type: "setting", id, value: settings[id] });
      tell();
    },
  };
}
