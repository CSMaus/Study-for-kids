import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { lazy } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Heading, Lede, Panel, Stage, TaskPanel, Text } from "@kit/index";
import { LessonRun } from "@/components/LessonRun";
import { WorldFrame } from "@/components/WorldFrame";
import { buildLesson, decodeTasks, occasionKey } from "@/lessons/engine";
import type { FinishedView, LessonSpec, View } from "@/lessons/engine";
import { HOUSE_FINALES, houseOf, houseTopicOf } from "@/lessons/topics";
import { TASKS_PARAM, finishCode, isListCode } from "@/lib/homework";
import { useReducedMotion } from "@/lib/motion";
import { worldPicture } from "@/lib/picture";
import { seedSearch } from "@/lib/search";
import type { SeedSearch } from "@/lib/search";

// the world loads on demand, so that three is not in the pack of the first page
const World = lazy(() => import("@/world/World").then((m) => ({ default: m.World })));

/**
 * the search part of the address of a house: the list of examples of a homework by a link (`?tasks=<code>`, the code the
 * engine makes of the list), or the seed of an address made before the lists (`?seed=<number>`). a code that is not
 * made of the signs of a code is read as none; a code that is made of them and is no code of the house is told by the
 * page. when an address has both, the list is the assignment. the answer always has both keys (see `seedSearch`).
 */
export type HouseSearch = SeedSearch & { tasks?: string };

export function houseSearch(search: Record<string, unknown>): HouseSearch {
  const raw = search[TASKS_PARAM];
  return { ...seedSearch(search), tasks: isListCode(raw) ? raw : undefined };
}

export const Route = createFileRoute("/topics/$topic/house/$which")({
  // a topic has two houses: a is built in the lesson, b is set for home
  beforeLoad: ({ params }) => {
    if (params.which !== "a" && params.which !== "b") throw notFound();
  },
  validateSearch: houseSearch,
  component: House,
});

function House() {
  const { topic, which } = Route.useParams();
  const { seed, tasks } = Route.useSearch();
  const spec = houseOf(topic, which);
  if (!spec) return <NotYet topic={topic} which={which} message="pages.house.lede" />;
  const names = tasks === undefined ? undefined : decodeTasks(spec, tasks);
  // a list that is not a list of this house builds nothing: the page says so, and the way back is there
  if (tasks !== undefined && !names) return <NotYet topic={topic} which={which} message="house.badCode" />;
  return <TopicHouse topic={topic} which={which === "a" ? "a" : "b"} spec={spec} seed={seed} tasks={tasks} names={names ?? undefined} />;
}

/**
 * the house of a topic of the registry: the world with the picture of the task, the panel of the task, and at the end
 * the finished house at night. the house is kept under the topic that owns it, so that the two topics of one plot
 * (addition and subtraction) share one house. a house made at the lesson is opened without an address of its own and
 * gets its examples from what the device has seen; a house set for home is opened by the list of examples of the
 * link (or by the seed of an older link) and gives the same tasks on any device
 */
function TopicHouse({ topic, which, spec, seed, tasks, names }: { topic: string; which: "a" | "b"; spec: LessonSpec; seed: number | undefined; tasks: string | undefined; names: readonly string[] | undefined }) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const owner = houseTopicOf(topic) ?? topic;
  const occasion = occasionKey(`${owner}/house/${which}`, tasks ?? seed);

  /** what the world shows at the end: the topic's own finale (the house with the examples it was made of), or else the last picture of the house */
  const endOf = (finished: FinishedView) => {
    const keys = finished.summary.examples.map((example) => example.key);
    const finale = HOUSE_FINALES[owner];
    if (finale) return finale(which, finished.seed, keys);
    const lesson = buildLesson(spec, finished.seed, keys);
    return worldPicture(lesson.steps[lesson.steps.length - 1].after);
  };
  const world = (view: View) => (
    <World picture={view.phase === "finished" ? endOf(view) : worldPicture(view.picture)} camera="house" reducedMotion={reduced} resetCamera={view.phase === "finished" ? 0 : view.position.step} label={t("world.label")} />
  );

  return (
    <LessonRun
      spec={spec}
      occasion={occasion}
      title={t(`pages.house.${which}`)}
      seed={tasks === undefined ? seed : undefined}
      tasks={names}
      renderWorld={world}
      finish={(finished) => (
        <>
          {/* the end of a house set for home shows the code that the grown-up asks for: from the list of the link, or from the seed */}
          {which === "b" ? (
            <Panel tone="muted" label={t("house.codeLabel")} data-part="code">
              <Text kind="heading2" as="p" data-part="code-value">
                {finishCode(owner, which, tasks ?? finished.seed)}
              </Text>
              <Text kind="body" as="p">
                {t("house.codeHint")}
              </Text>
            </Panel>
          ) : null}
          <Button asChild>
            <Link to="/">{t("nav.village")}</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/topics/$topic" params={{ topic }}>
              {t("nav.topic")}
            </Link>
          </Button>
        </>
      )}
    />
  );
}

/** a house the page cannot open: a topic whose houses are not in the registry yet, or a link whose list is not the house's. the place of the world says so, and the way back is there */
function NotYet({ topic, which, message }: { topic: string; which: string; message: string }) {
  const { t } = useTranslation();
  return (
    <Stage>
      <WorldFrame />
      <TaskPanel aria-label={t("task.label")}>
        <Heading level={1}>{t(`pages.house.${which}`)}</Heading>
        <Lede>{t(message)}</Lede>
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
