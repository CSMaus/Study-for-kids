import { Link, createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Heading, Lede, Stage, TaskPanel } from "@kit/index";
import { LessonRun } from "@/components/LessonRun";
import { WorldFrame } from "@/components/WorldFrame";
import { occasionKey } from "@/lessons/engine";
import type { View } from "@/lessons/engine";
import { topicOf } from "@/lessons/topics";
import type { Topic } from "@/lessons/topics";
import { useReducedMotion } from "@/lib/motion";
import { pictureOf } from "@/lib/picture";
import { seedSearch } from "@/lib/search";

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
  const world = (view: View) => (
    <World picture={pictureOf(view, found.lesson, found.end)} camera="lesson" reducedMotion={reduced} resetCamera={view.phase === "finished" ? 0 : view.position.step} label={t("world.label")} />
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
          <Button asChild>
            <Link to="/topics/$topic/house/$which" params={{ topic, which: "a" }}>
              {t("task.toHouse")}
            </Link>
          </Button>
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
