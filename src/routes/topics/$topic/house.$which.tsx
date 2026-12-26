import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Heading, Lede, Panel, Stage, StageTitle, TaskPanel, Text } from "@kit/index";
import { BackToGame } from "@/components/BackToGame";
// the world loads on demand, so that three is not in the pack of the first page (src/components/HouseWorld.tsx)
import { HouseWorld, World, type HouseAnswer, type HousePonder } from "@/components/HouseWorld";
import { handReachOf } from "@/components/houseDragon";
import { LessonRun, type WorldMoment } from "@/components/LessonRun";
import { useProgress } from "@/components/VillageProgress";
import { WorldFrame } from "@/components/WorldFrame";
import { buildLesson, occasionKey } from "@/lessons/engine";
import type { Done, FinishedView, LessonSpec, Progress, View } from "@/lessons/engine";
import type { Picture as WorldPicture } from "@/world/vocabulary";
import { HOUSE_FINALES, houseOf, houseTopicOf } from "@/lessons/topics";
import { TASKS_PARAM, finishCode, isListCode, tasksOfCode } from "@/lib/homework";
import { useReducedMotion } from "@/lib/motion";
import { builtBlocks, worldPicture } from "@/lib/picture";
import { usePageSound } from "@/lib/sandboxSound";
import { seedSearch } from "@/lib/search";
import type { SeedSearch } from "@/lib/search";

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
  // a code of a house of an older plan opens the house of now, made from the code (`tasksOfCode`)
  const names = tasks === undefined ? undefined : tasksOfCode(spec, tasks);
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
  // the bed, the music and the answers of a training (src/lib/sandboxSound.ts)
  usePageSound("house");

  /** what the world shows at the end: the topic's own finale (the house with the examples it was made of), or else the last picture of the house */
  const endOf = (finished: FinishedView) => {
    const keys = finished.summary.examples.map((example) => example.key);
    const finale = HOUSE_FINALES[owner];
    if (finale) return finale(which, finished.seed, keys);
    const lesson = buildLesson(spec, finished.seed, keys);
    return worldPicture(lesson.steps[lesson.steps.length - 1].after);
  };
  // the world of the building, with the red dragon lying by its field and watching, and touching the house at the child's answers (src/components/HouseWorld.tsx)
  const world = (view: View, moment: WorldMoment) => <RunWorld spec={spec} view={view} moment={moment} endOf={endOf} reduced={reduced} label={t("world.label")} />;

  const progress = useProgress();
  const [viewing, setViewing] = useState(false);
  const record = builtRecord(progress, `${owner}/house/${which}`);

  if (viewing && record) {
    const keys = record.done.examples?.map((example) => example.key);
    const examples = keys && keys.length > 0 ? keys : undefined;
    const finale = HOUSE_FINALES[owner];
    const picture = finale
      ? finale(which, record.done.seed, examples)
      : (() => {
          const lesson = buildLesson(spec, record.done.seed, examples);
          return worldPicture(lesson.steps[lesson.steps.length - 1].after);
        })();
    return <BuiltHouse topic={topic} which={which} picture={picture} code={which === "b" ? finishCode(owner, which, record.source) : null} onBack={() => setViewing(false)} />;
  }

  return (
    <LessonRun
      spec={spec}
      occasion={occasion}
      aside={
        record ? (
          <Button variant="link" onClick={() => setViewing(true)}>
            {t("house.built.skip")}
          </Button>
        ) : undefined
      }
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
          <BackToGame />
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

/**
 * a slip told as in a lesson: after the first slips of a part ("another") the hint is pointed to, though the example is replaced still (26.12.2026), or no other example could come.
 * the dragon then looks at the panel, where the hint is
 */
const STUCK: readonly (string | null)[] = ["almost", "advice"];

/**
 * the world of a house while it is built (.local/sandbox/spec-table-dragon.md 2.3 and 3): the picture of the step, and the dragon told what the engine says of the child's answers. the blocks
 * off are the engine's (`View.chipped`), the blocks each finished part put up are the picture's (`builtBlocks`); each new answer is told by its number with what the dragon does at it and
 * whether the slip was told as in a lesson (`STUCK`); the example in hand and the open hint are told for the long think; a new beginning resets the dragon at once
 */
function RunWorld({ spec, view, moment, endOf, reduced, label }: { spec: LessonSpec; view: View; moment: WorldMoment; endOf: (finished: FinishedView) => WorldPicture; reduced: boolean; label: string }) {
  const finished = view.phase === "finished";
  const taskIndex = finished ? -1 : view.position.task - 1;
  const { lesson } = moment;
  // the blocks of the parts that stand (those before the task in hand), worked out again only for another task or lesson
  const blocks = useMemo(() => (finished ? [] : builtBlocks(lesson, taskIndex)), [finished, lesson, taskIndex]);
  // every block the part in hand may have standing by any example a slip brings (houseDragon.ts, `handReachOf`): the holes stay where they were at a new example (run 10)
  const reach = useMemo(() => (finished ? [] : handReachOf(spec, lesson, taskIndex, blocks)), [finished, spec, lesson, taskIndex, blocks]);
  const answered: HouseAnswer = { n: moment.answers, dragon: finished ? null : view.dragon, stuck: !finished && STUCK.includes(view.feedback) };
  const pondering: HousePonder | null = finished ? null : { example: view.phase === "asking" ? `${view.position.step}|${lesson.ids[taskIndex]}` : null, paused: view.hint !== null };
  return (
    <HouseWorld
      picture={finished ? endOf(view) : worldPicture(view.picture)}
      finished={finished}
      reducedMotion={reduced}
      resetCamera={finished ? 0 : view.position.step}
      label={label}
      chipped={finished ? 0 : view.chipped}
      blocks={blocks}
      reach={reach}
      answered={answered}
      reset={moment.restarts}
      pondering={pondering}
    />
  );
}

/**
 * the finished house of this plot and letter that the record holds: the key begins with the name of the house, with or
 * without the seed or the code after a question mark. the latest day wins, and of equal days the last in the record
 */
function builtRecord(progress: Progress, base: string): { done: Done; source: number | string } | null {
  const name = occasionKey(base);
  let found: { done: Done; source: number | string } | null = null;
  for (const [key, done] of Object.entries(progress.done)) {
    if (key !== name && !key.startsWith(`${name}?`)) continue;
    if (found && (done.day ?? "") < (found.done.day ?? "")) continue;
    const suffix = key.slice(name.length + 1);
    found = { done, source: key === name ? done.seed : /^\d+$/.test(suffix) ? Number(suffix) : suffix };
  }
  return found;
}

/** the house that was built, shown by day, with the night to be turned on; the questions are not touched, and the way back to them is here */
function BuiltHouse({ topic, which, picture, code, onBack }: { topic: string; which: "a" | "b"; picture: WorldPicture; code: string | null; onBack: () => void }) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const [night, setNight] = useState(false);
  return (
    <Stage>
      <StageTitle>{t(`pages.house.${which}`)}</StageTitle>
      <WorldFrame>
        <World picture={picture} camera="house" night={night} reducedMotion={reduced} label={t("world.label")} />
      </WorldFrame>
      <TaskPanel aria-label={t("task.label")} step="done">
        <Heading level={2}>{t("house.built.title")}</Heading>
        <Text kind="body" as="p">
          {t("house.built.text")}
        </Text>
        {code ? (
          <Panel tone="muted" label={t("house.codeLabel")} data-part="code">
            <Text kind="heading2" as="p" data-part="code-value">
              {code}
            </Text>
            <Text kind="body" as="p">
              {t("house.codeHint")}
            </Text>
          </Panel>
        ) : null}
        <Actions>
          <Button onClick={onBack}>{t("house.built.back")}</Button>
          <Button variant="outline" onClick={() => setNight(!night)}>
            {night ? t("house.built.day") : t("house.built.night")}
          </Button>
          <BackToGame variant="outline" />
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
