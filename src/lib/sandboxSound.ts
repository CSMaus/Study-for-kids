import { useCallback, useEffect, useRef } from "react";
import type { GameEvent } from "@/game/bus";
import { soundRowOf } from "@/game/sounds";
import { gameSaves } from "@/lib/castleGame";
import { createSoundEngine, type SoundEngine } from "@/lib/castleSound";

/**
 * the sounds of the sandbox: a block pops in, bursts into pieces, ten cubes click into a bar, a bar crumbles, a rabbit hops, an example is answered. the sounds are the game's own
 * (src/game/sounds.json, the event "block"), made by the same engine, at the loudness of the effects the game's settings keep. a browser lets a page sound only after a press, so the
 * engine is woken by the first press or key on the page; it is silent in a hidden tab.
 */
export type BlockSound = Extract<GameEvent, { type: "block" }>["what"];

export function useSandboxSound(): (what: BlockSound) => void {
  const engine = useRef<SoundEngine | null>(null);
  useEffect(() => {
    const volume = gameSaves.load().settings.effects;
    const made = createSoundEngine({ volume: typeof volume === "number" ? volume : 0 });
    engine.current = made;
    const allow = () => made.allow();
    const sync = () => made.setHidden(document.visibilityState === "hidden");
    window.addEventListener("pointerdown", allow);
    window.addEventListener("keydown", allow);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.removeEventListener("pointerdown", allow);
      window.removeEventListener("keydown", allow);
      document.removeEventListener("visibilitychange", sync);
      made.dispose();
      engine.current = null;
    };
  }, []);
  return useCallback((what: BlockSound) => {
    const row = soundRowOf({ type: "block", what });
    if (row) engine.current?.play(row.sound, row.mix);
  }, []);
}
