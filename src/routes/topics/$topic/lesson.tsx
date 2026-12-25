import { Link, createFileRoute } from "@tanstack/react-router";
import { lazy, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Heading, Lede, Stage, StageLabel, TaskPanel } from "@kit/index";
import { LessonRun } from "@/components/LessonRun";
import { WorldFrame } from "@/components/WorldFrame";
import { lineText } from "@/explain/texts";
import { occasionKey } from "@/lessons/engine";
import type { LessonSpec, View } from "@/lessons/engine";
import { HOUSES, topicOf } from "@/lessons/topics";
import type { Topic } from "@/lessons/topics";
import { useReducedMotion } from "@/lib/motion";
import { usePageSound } from "@/lib/sandboxSound";
import { frameAnchors, pictureOf } from "@/lib/picture";
import { seedSearch } from "@/lib/search";
import type { AnchorSpot, Picture as WorldPicture } from "@/world/vocabulary";

// the world loads on demand, so that three is not in the pack of the first page
const World = lazy(() => import("@/world/World").then((m) => ({ default: m.World })));

export const Route = createFileRoute("/topics/$topic/lesson")({
  validateSearch: seedSearch,
  component: Lesson,
});

function Lesson() {
  const { topic } = Route.useParams();
  const { seed } = Route.useSearch();
  const found = topicOf(topic);
  return found ? <TopicLesson topic={topic} found={found} seed={seed} /> : <NotYet topic={topic} />;
}

/** the lesson of a topic of the registry: the world with the picture of the step, and the panel of the task */
function TopicLesson({ topic, found, seed }: { topic: string; found: Topic; seed: number | undefined }) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  // the bed, the music and the answers of a training (src/lib/sandboxSound.ts)
  usePageSound("house");
  const world = (view: View) => (
    <LessonWorld
      spec={found.lesson}
      picture={pictureOf(view, found.lesson, found.end)}
      reducedMotion={reduced}
      resetCamera={view.phase === "finished" ? 0 : view.position.step}
      label={t("world.label")}
    />
  );
  return (
    // the title of the page for a reader of the screen is the one heading of level one, which the run puts in
    <LessonRun
      spec={found.lesson}
      title={t("pages.lesson.title")}
      occasion={occasionKey(found.lesson.id)}
      seed={seed}
      renderWorld={world}
      finish={
        <>
          {/* a training without a house in the village (division) has no way to one */}
          {HOUSES[topic] ? (
            <Button asChild>
              <Link to="/topics/$topic/house/$which" params={{ topic, which: "a" }}>
                {t("task.toHouse")}
              </Link>
            </Button>
          ) : null}
          <Button variant="outline" asChild>
            <Link to="/topics/$topic" params={{ topic }}>
              {t("nav.topic")}
            </Link>
          </Button>
        </>
      }
    />
  );
}

/**
 * the world of a lesson with the names of its frames: when the picture has two frames, "first frame" and "second frame" hang
 * over their middles (the points the world reports for them); with one frame, or none, there is no label. the words are the
 * lines of the lesson's text file, so the page writes none of its own
 */
function LessonWorld({ spec, picture, reducedMotion, resetCamera, label }: { spec: LessonSpec; picture: WorldPicture; reducedMotion: boolean; resetCamera: number; label: string }) {
  const anchors = useMemo(() => frameAnchors(picture), [picture]);
  const [spots, setSpots] = useState<readonly AnchorSpot[]>([]);
  return (
    <>
      <World picture={picture} camera="lesson" reducedMotion={reducedMotion} resetCamera={resetCamera} label={label} anchors={anchors} onAnchors={setSpots} />
      {anchors.map((anchor) => {
        const spot = spots.find((s) => s.id === anchor.id);
        return spot?.visible ? (
          <StageLabel key={anchor.id} x={spot.x} y={spot.y} data-frame={anchor.id}>
            {lineText(spec.id, anchor.id)}
          </StageLabel>
        ) : null;
      })}
    </>
  );
}

/** a topic whose lesson is not in the registry yet: the place of the world says so, and the way back is there */
function NotYet({ topic }: { topic: string }) {
  const { t } = useTranslation();
  return (
    <Stage>
      <WorldFrame />
      <TaskPanel aria-label={t("task.label")}>
        <Heading level={1}>{t("pages.lesson.title")}</Heading>
        <Lede>{t("pages.lesson.lede")}</Lede>
        <Actions>
          <Button variant="outline" asChild>
            <Link to="/topics/$topic" params={{ topic }}>
              {t("nav.topic")}
            </Link>
          </Button>
        </Actions>
      </TaskPanel>
    </Stage>
  );
}
