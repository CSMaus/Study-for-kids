import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { prepareCastleAtlas } from "@kit/components/castle-atlas/prepare";
import type { CastleState } from "@/castle/types";
import { useProgress } from "@/components/VillageProgress";
import { atlasScene } from "@/lib/atlasScene";
import { whenIdle } from "@/lib/idle";

/**
 * the whole map of the atlas made ready while the game is played and the atlas is shut (the picture of its wood, ui-kit castle-atlas/prepare.ts), in a free moment, so its opening is
 * quick. for the page that opens the atlas from its game (the walk)
 */
export function usePrepareAtlas(state: CastleState, night: boolean): void {
  const { i18n } = useTranslation();
  const progress = useProgress();
  const language = i18n.language;
  useEffect(() => {
    void language;
    return whenIdle(() => prepareCastleAtlas(atlasScene({ state, here: null, progress, hero: null, pressable: true, places: true }), night));
  }, [state, progress, night, language]);
}
