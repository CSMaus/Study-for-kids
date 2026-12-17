import { useTranslation } from "react-i18next";
import { Caption, Panel, Text } from "@kit/index";
import { GrownupExamples } from "@/components/GrownupExamples";
import { lineText } from "@/explain/texts";
import { buildLesson, parseProgress } from "@/lessons/engine";
import type { Done, Lesson, LessonSpec } from "@/lessons/engine";
import { PROGRESS_NAME } from "@/lib/lessons";
import { isListed, occasionOf, registryHouses, specOfOccasion, tasksOfLesson } from "@/lib/homework";
import type { Houses, Occasion } from "@/lib/homework";
import { useStore } from "@/lib/store";

/**
 * what is done, as this browser knows it: the lessons and houses the child has finished, each with its day, its
 * examples and a mark on the ones where the hint was asked for, and the ones begun and not finished, with the steps at
 * which the hint was asked for; then the table of examples by group. no count of mistakes is kept anywhere, so none is
 * shown. all of it is read from the store of this browser and goes nowhere.
 */

/** the lesson a finished record stands for: made of the examples it names, or, for a record that has none, of its seed. null when the app cannot make it any more */
function lessonOfDone(spec: LessonSpec, done: Done): Lesson | null {
  try {
    if (done.examples?.length && isListed(spec)) return buildLesson(spec, done.seed, done.examples.map((example) => example.key));
    return buildLesson(spec, done.seed);
  } catch {
    return null;
  }
}

export function GrownupDone({ houses = registryHouses }: { houses?: Houses }) {
  const { t, i18n } = useTranslation();
  const stored = useStore((s) => s.progress[PROGRESS_NAME]);
  const progress = parseProgress(stored);

  const nameOf = (occasion: Occasion) => {
    const topic = t(`grownup.done.names.${occasion.topic}`, { defaultValue: occasion.topic });
    return t(occasion.form === "lesson" ? "grownup.done.lesson" : occasion.which === "a" ? "grownup.done.houseA" : "grownup.done.houseB", { topic });
  };

  /** the day a lesson was finished, as the language of the page writes a date; year-month-day with no time in the record */
  const dayText = (day: string) => {
    const [year, month, date] = day.split("-").map(Number);
    return new Date(year, month - 1, date).toLocaleDateString(i18n.language, { year: "numeric", month: "long", day: "numeric" });
  };

  const finishedItems = Object.entries(progress.done).flatMap(([key, done]) => {
    const occasion = occasionOf(key);
    if (!occasion) return [];
    const spec = specOfOccasion(occasion, houses);
    // the examples are the ones the finished lesson was made of; a lesson the app no longer has shows without them
    const lesson = spec ? lessonOfDone(spec, done) : null;
    const tasks = lesson ? tasksOfLesson(lesson) : [];
    const marks = done.examples?.length === tasks.length ? done.examples.map((example) => example.hinted) : [];
    const examples = spec ? tasks.map((task, index) => {
      const record = lineText(spec.id, task.record.id, task.record.values);
      return marks[index] ? t("task.done.withHint", { record }) : record;
    }) : [];
    return [{ key, name: nameOf(occasion), day: done.day ? dayText(done.day) : null, examples }];
  });

  const openItems = Object.entries(progress.open).flatMap(([key, run]) => {
    const occasion = occasionOf(key);
    const spec = occasion ? specOfOccasion(occasion, houses) : null;
    if (!occasion || !spec || run.phase === "finished") return [];
    let steps: number;
    try {
      steps = buildLesson(spec, run.seed, isListed(spec) && Array.isArray(run.tasks) && run.tasks.length ? run.tasks : undefined).steps.length;
    } catch {
      return [];
    }
    if (run.step >= steps) return [];
    const hinted = Array.isArray(run.hinted) ? run.hinted.filter((i) => Number.isSafeInteger(i) && i >= 0 && i < steps).map((i) => i + 1) : [];
    const values = { name: nameOf(occasion), step: run.step + 1, steps, hinted: hinted.join(", ") };
    return [{ key, text: t(hinted.length ? "grownup.done.openHint" : "grownup.done.open", values) }];
  });

  return (
    <Panel label={t("grownup.done.title")} data-part="done">
      <Caption>{t("grownup.done.local")}</Caption>
      {finishedItems.length || openItems.length ? (
        <Text kind="body" as="ul">
          {finishedItems.map((item) => (
            <Text kind="body" as="li" key={`done ${item.key}`}>
              <Text kind="body" as="div">
                {item.name}
              </Text>
              {item.day ? (
                <Text kind="body" as="div" data-part="day">
                  {t("grownup.done.day", { day: item.day })}
                </Text>
              ) : null}
              {item.examples.length ? (
                <Text kind="body" as="div">
                  {t("grownup.done.examples", { examples: item.examples.join("; ") })}
                </Text>
              ) : null}
            </Text>
          ))}
          {openItems.map((item) => (
            <Text kind="body" as="li" key={`open ${item.key}`}>
              {item.text}
            </Text>
          ))}
        </Text>
      ) : (
        <Text kind="body" as="p">
          {t("grownup.done.empty")}
        </Text>
      )}
      <GrownupExamples />
    </Panel>
  );
}
