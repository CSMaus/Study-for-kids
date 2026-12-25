import { useSyncExternalStore } from "react";
import { GameTurn } from "@kit/components/game-menu";
import { lineText } from "@/explain/texts";
import { isPhone, isUpright, needsTurn } from "@/lib/castleGame";

/** whether the screen is held upright, drawn again when the phone is turned */
export function useUpright(): boolean {
  return useSyncExternalStore(
    (listener) => {
      const query = typeof window !== "undefined" ? window.matchMedia?.("(orientation: portrait)") : undefined;
      query?.addEventListener?.("change", listener);
      window.addEventListener("resize", listener);
      return () => {
        query?.removeEventListener?.("change", listener);
        window.removeEventListener("resize", listener);
      };
    },
    isUpright,
  );
}

/**
 * the hint to turn the phone sideways over every page (the owner, 23.12.2026: the game is played only across). it is the walk's own hint (GameTurn), laid over the whole
 * screen: a phone held upright sees it whatever page is open, and it goes when the phone is turned. the walk keeps its own (CastleTurnHint), which this one stands over
 */
export function PageTurnHint() {
  const upright = useUpright();
  if (!needsTurn(isPhone(), upright, "landscape")) return null;
  return (
    <GameTurn data-game="turn" data-cover="page">
      {lineText("castle/game", "turn.hint")}
    </GameTurn>
  );
}
