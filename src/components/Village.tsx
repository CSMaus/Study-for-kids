import { Link, useNavigate } from "@tanstack/react-router";
import { lazy, useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Heading, Lede, SidePanel, Stack, Stage, StageLabel } from "@kit/index";
import { VillageNight } from "@/components/VillageNight";
import { useProgress } from "@/components/VillageProgress";
import { WorldFrame } from "@/components/WorldFrame";
import { PLOTS, builtCount, plotAnchors, plotOfTap, villagePicture } from "@/lessons/topics/plots";
import { useReducedMotion } from "@/lib/motion";
import type { AnchorSpot, Tap } from "@/world/vocabulary";

// the world loads on demand, so that three is not in the pack of the first page
const World = lazy(() => import("@/world/World").then((m) => ({ default: m.World })));

/**
 * the village: the world with the plots of the themes and the houses that were built, and beside it the same
 * themes as a list, for a reader who cannot use the picture. a touch on a plot goes to its theme. the village is
 * drawn from the record of the engine, so a house built yesterday stands there today.
 */
export function Village() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const progress = useProgress();
  const [night, setNight] = useState(false);
  // the night is shown only for a village that has a house in it
  const houses = builtCount(progress);
  const dark = night && houses > 0;
  // by night the cat of the reward sits by each house that was built
  const picture = useMemo(() => villagePicture(progress, undefined, dark), [progress, dark]);
  const open = useCallback(
    (tap: Tap) => {
      const plot = plotOfTap(tap);
      if (plot) void navigate({ to: "/topics/$topic", params: { topic: plot.id } });
    },
    [navigate],
  );
  // the name of each theme hangs over its plots, where the world says the point lands on the screen
  const anchors = useMemo(() => plotAnchors(picture), [picture]);
  const [spots, setSpots] = useState<readonly AnchorSpot[]>([]);
  const labels = (
    <>
      {PLOTS.map((plot, i) => {
        const spot = spots.find((s) => s.id === plot.id);
        return spot?.visible ? (
          <StageLabel
            key={plot.id}
            x={spot.x}
            y={spot.y}
            data-plot={plot.id}
            aria-label={`${i + 1}. ${t(`topic.plot.${plot.id}`)}`}
            onClick={() => void navigate({ to: "/topics/$topic", params: { topic: plot.id } })}
          >
            <span data-part="number">{i + 1}.</span> <span data-part="name">{t(`topic.plot.${plot.id}`)}</span>
          </StageLabel>
        ) : null;
      })}
    </>
  );
  return (
    <Stage>
      <WorldFrame overlay={labels}>
        <World picture={picture} camera="village" night={dark} reducedMotion={reduced} label={t("world.label")} onTap={open} anchors={anchors} onAnchors={setSpots} />
      </WorldFrame>
      <SidePanel>
        <Heading level={1}>{t("site.name")}</Heading>
        <Lede>{t("pages.village.lede")}</Lede>
        <nav aria-label={t("village.plots")}>
          <Stack>
            {PLOTS.map((plot, i) => (
              <Button key={plot.id} variant="outline" asChild>
                <Link to="/topics/$topic" params={{ topic: plot.id }}>
                  {i + 1}. {t(`topic.plot.${plot.id}`)}
                </Link>
              </Button>
            ))}
          </Stack>
        </nav>
        <Actions>
          {houses > 0 ? <VillageNight dark={dark} onToggle={() => setNight(!night)} /> : null}
          <Button variant="outline" asChild>
            <Link to="/sandbox">{t("pages.village.sandbox")}</Link>
          </Button>
        </Actions>
      </SidePanel>
    </Stage>
  );
}
