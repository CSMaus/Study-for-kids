import { useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Caption, Heading, Panel, Stack, Text, Textarea, Verdict } from "@kit/index";
import { Choices } from "@kit/components/controls";
import { lineText } from "@/explain/texts";
import type { Account } from "@/lessons/engine";
import { HOMEWORK_NAME, WHICH, absoluteLink, choose, handOut, homeworkLink, lessonOf, makeAssignment, parseHomework, registryHouses, sameAssignment, sourceOf, storeHomework, storedHomework, tasksOfLesson } from "@/lib/homework";
import type { Assignment, Houses, Which } from "@/lib/homework";
import { browserSeed } from "@/lib/lessons";
import { useStore } from "@/lib/store";

/**
 * the homework, in four steps that are numbered on the page: the grown-up picks a topic and a house (1), reads the
 * tasks with their answers (2), copies the link and sends it (3), and after the lesson types the code the child says
 * (4, which is the section of the code, next on the page). the tasks are chosen by the account of what was handed out
 * before, and a new assignment is made on the button, a change of topic or of house. the link is the address of the
 * house with the code of the list of examples in it, written out as text so that it can be selected by hand where the
 * clipboard is not to be had.
 */

/** the state of the page: the assignment shown, and the account of the assignments made so far */
type State = { readonly assignment: Assignment; readonly account: Account };

/** a new assignment of a house of a topic, counted into the account */
function fresh(houses: Houses, topic: string, which: Which, account: Account): State {
  return makeAssignment(topic, which, houses.houseOf(topic, which), browserSeed(), account);
}

export function GrownupHomework({ houses = registryHouses }: { houses?: Houses }) {
  const { t } = useTranslation();
  const topics = houses.topics();
  const [state, setState] = useState<State | null>(() => {
    const record = storedHomework();
    const kept = record.current;
    const spec = kept ? houses.houseOf(kept.topic, kept.which) : null;
    // the assignment kept is shown again only when it still builds a lesson of its house
    if (kept && spec && topics.includes(kept.topic) && lessonOf(spec, sourceOf(kept))) return { assignment: kept, account: record.account };
    return topics.length ? fresh(houses, topics[0], "b", record.account) : null;
  });
  const [copy, setCopy] = useState<"copied" | "failed" | null>(null);

  // the assignment on the page is the current one in the store, so that its code can be checked after a reload
  const stored = useStore((s) => s.progress[HOMEWORK_NAME]);
  useEffect(() => {
    if (!state) return;
    const record = parseHomework(stored);
    if (!sameAssignment(record.current, state.assignment) || record.account.lessons !== state.account.lessons) storeHomework(choose(record, state.assignment, state.account));
  }, [state, stored]);

  if (!state) {
    return (
      <Panel label={t("grownup.homework.title")} data-part="homework">
        <Text kind="body" as="p">
          {t("grownup.homework.none")}
        </Text>
      </Panel>
    );
  }
  const change = (topic: string, which: Which) => {
    setState(fresh(houses, topic, which, state.account));
    setCopy(null);
  };
  return <Assigned state={state} topics={topics} houses={houses} copy={copy} onChange={change} onCopy={setCopy} />;
}

type AssignedProps = {
  state: State;
  topics: readonly string[];
  houses: Houses;
  copy: "copied" | "failed" | null;
  onChange: (topic: string, which: Which) => void;
  onCopy: (state: "copied" | "failed") => void;
};

function Assigned({ state, topics, houses, copy, onChange, onCopy }: AssignedProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const { assignment } = state;
  const spec = houses.houseOf(assignment.topic, assignment.which);
  const lesson = spec ? lessonOf(spec, sourceOf(assignment)) : null;
  const tasks = lesson ? tasksOfLesson(lesson) : [];
  const link = absoluteLink(window.location.origin, router.basepath ?? "", homeworkLink(assignment.topic, assignment.which, sourceOf(assignment)));

  const copyLink = async () => {
    // the assignment is handed out whether or not the clipboard answers: the link is on the screen to be selected
    storeHomework(handOut({ ...storedHomework(), account: state.account }, assignment));
    try {
      await navigator.clipboard.writeText(link);
      onCopy("copied");
    } catch {
      onCopy("failed");
    }
  };

  return (
    <Panel label={t("grownup.homework.title")} data-part="homework">
      <Stack>
        <Heading level={3}>{t("grownup.homework.step1")}</Heading>
        <Caption>{t("grownup.homework.topic")}</Caption>
        <Choices
          options={topics.map((id) => ({ id, label: t(`grownup.homework.topics.${id}`, { defaultValue: id }) }))}
          value={assignment.topic}
          onPick={(topic) => onChange(topic, assignment.which)}
        />
        <Caption>{t("grownup.homework.house")}</Caption>
        <Choices options={WHICH.map((id: Which) => ({ id, label: t(`pages.house.${id}`) }))} value={assignment.which} onPick={(which) => onChange(assignment.topic, which)} />
        <Actions>
          <Button variant="outline" onClick={() => onChange(assignment.topic, assignment.which)}>
            {t("grownup.homework.new")}
          </Button>
        </Actions>
        {spec && lesson ? (
          <>
            <Heading level={3}>{t("grownup.homework.step2")}</Heading>
            <Text kind="body" as="ul" data-part="tasks">
              {tasks.map((task, index) => {
                const values = { n: index + 1, record: lineText(spec.id, task.record.id, task.record.values), answers: task.answers.join(", ") };
                return (
                  <Text kind="body" as="li" key={index}>
                    {task.part ? t("grownup.homework.taskPart", { ...values, part: lineText(spec.id, task.part.id, task.part.values) }) : t("grownup.homework.task", values)}
                  </Text>
                );
              })}
            </Text>
            <Heading level={3}>{t("grownup.homework.step3")}</Heading>
            {/* a field of several lines, so that the whole link is seen on a narrow screen; it is read only and takes the whole link when it is pressed */}
            <Textarea name="homework-link" value={link} readOnly rows={4} aria-label={t("grownup.homework.link")} data-part="link" onFocus={(event) => event.currentTarget.select()} />
            <Actions>
              <Button onClick={() => void copyLink()}>{t("grownup.homework.copy")}</Button>
            </Actions>
            <Verdict good={copy === "copied" ? true : undefined} aria-live="polite">
              {copy ? t(`grownup.homework.${copy === "copied" ? "copied" : "copyFailed"}`) : ""}
            </Verdict>
            <Caption>{t("grownup.homework.privacy")}</Caption>
          </>
        ) : (
          <Text kind="body" as="p">
            {t("grownup.homework.none")}
          </Text>
        )}
      </Stack>
    </Panel>
  );
}
