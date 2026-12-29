import { Link, useParams, useRouter } from "@tanstack/react-router";
import { Fragment, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Caption, Dots, Heading, TaskPanel, Text } from "@kit/index";
import { entryText, exprText, fillEntry } from "@/lessons/engine";
import type { Picked } from "@/lib/answerBeat";
import type { StepView, TextRef, View } from "@/lessons/engine";
import { AnswerPanel } from "@/components/AnswerPanel";
import { dotsText } from "@/lib/dots";

/**
 * the panel of a task: where the child reads the condition, the question, types the answer, asks for the hint and
 * goes on. it shows what the engine's view holds and calls back with what the child does; it knows no topic.
 * the condition and the question stand in elements of their own, the question the more noticeable.
 */

export type LessonPanelProps = {
  view: View;
  /** the words of a line of the lesson's texts, in the language of the reader */
  text: (ref: TextRef) => string;
  onSubmit: (input: string) => void;
  onHint: () => void;
  onNext: () => void;
  onRestart: () => void;
  /** what stands beside "Сначала" when the lesson or the house is over: the way to the house, back to the village */
  finish?: ReactNode;
  /** what stands in the top line beside the way to the topic on every step (not on the page of the end) */
  aside?: ReactNode;
  /**
   * the examples of the lesson in hand, written on the panel for the scripts that walk a lesson in the browser (the
   * answers are made from them by the engine, and are never on the page). given in development only: a built page has none
   */
  walk?: { examples: string; seed: number };
  /** the answer just pressed, while its beat lasts (src/lib/answerBeat.ts) */
  picked?: Picked | null;
};

/** the lines of a text that has line breaks in it, none of them empty; a text of one line is one paragraph */
function paragraphs(words: string): string[] {
  const lines = words.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return lines.length ? lines : [words];
}

export function LessonPanel({ view, text, onSubmit, onHint, onNext, onRestart, finish, aside, walk, picked = null }: LessonPanelProps) {
  const { t } = useTranslation();
  // the field of the next step takes the focus once the child has gone on, and not when a page is first opened
  const [advanced, setAdvanced] = useState(false);
  const walking = walk ? { "data-examples": walk.examples, "data-seed": walk.seed } : {};

  if (view.phase === "finished") {
    return (
      <TaskPanel aria-label={t("task.label")} step="done" {...walking}>
        <Heading level={2}>{t(`task.done.${view.form}.title`)}</Heading>
        <Text kind="body" as="p">
          {t(`task.done.${view.form}.text`)}
        </Text>
        {/* a lesson counts steps while it runs and tasks at its end, and "7 tasks" after "step 11 of 11" confused the readers:
            the count stands only on a house, where a task is a step */}
        {view.form === "house" ? <Caption>{t("task.done.passed", { n: view.summary.passed })}</Caption> : null}
        {view.form === "lesson" ? (
          <>
            <Text kind="body" as="p">
              {t("task.done.examples")}
            </Text>
            <Text kind="body" as="ul" data-part="examples">
              {view.summary.examples.map((example) => (
                // the hint is no penalty: the child's page does not tell where it was asked for (the page of the grown-up does)
                <Text kind="body" as="li" key={example.task}>
                  {text(example.record)}
                </Text>
              ))}
            </Text>
          </>
        ) : null}
        <Actions>
          <Button
            onClick={() => {
              setAdvanced(false);
              onRestart();
            }}
          >
            {t("task.restart")}
          </Button>
          {finish}
        </Actions>
      </TaskPanel>
    );
  }

  return (
    <TaskPanel aria-label={t("task.label")} step={view.position.step} count={view.position.steps} {...walking}>
      <Actions data-part="bar">
        <Caption data-part="progress">
          {view.part
            ? t("task.progress.house", { task: view.position.task, tasks: view.position.tasks, part: text(view.part) })
            : t("task.progress.step", { step: view.position.step, steps: view.position.steps })}
        </Caption>
        <TopicLink />
        {aside}
      </Actions>
      <StepForm
        key={view.position.step}
        view={view}
        text={text}
        autoFocus={advanced}
        picked={picked}
        onSubmit={onSubmit}
        onHint={onHint}
        onNext={() => {
          setAdvanced(true);
          onNext();
        }}
      />
    </TaskPanel>
  );
}

/**
 * the way back while the lesson is on: the topic named in the address. a page with no router (a test of the panel
 * alone) has no address, and shows none; the end of a lesson has its own way back, which the page puts there.
 */
function TopicLink() {
  const router = useRouter({ warn: false });
  return router ? <TopicLinkAt /> : null;
}

function TopicLinkAt() {
  const { t } = useTranslation();
  const { topic } = useParams({ strict: false });
  if (!topic) return null;
  return (
    <Button variant="link" asChild>
      <Link to="/topics/$topic" params={{ topic }}>
        {t("nav.topic")}
      </Link>
    </Button>
  );
}

/**
 * the lines of a step that go with its picture: the entry (the example whose result is chosen, the mark in it the number asked for, the number once it is answered), the note
 * (the number as ten and more), the example the step is a part of, and the way of working after a right answer. the page writes them over its picture (LessonRun), the dialogue
 * of the game over the task (GameLesson): the same lines either way
 */
export function StepLines({ view, text, picked = null }: { view: StepView; text: (ref: TextRef) => string; picked?: Picked | null }) {
  const { t } = useTranslation();
  // while a right answer is held for its beat, the entry it answered is written out with the child's number in its mark (5 · 6 = 30); a wrong number is never written in
  const held = picked?.right && view.phase === "asking" && view.entry ? fillEntry(view.entry, Number(picked.input)) : null;
  const entryLine = held ? entryText(held) : view.entry ? entryText(view.entry) : text(view.record);
  const summaryLine = view.summary ? text(view.summary) : "";
  // the way of working is not said a second time when it is the entry with the number in place of the mark (the pairs to ten: 7 + 3 = 10)
  const repeated = summaryLine.trim() !== "" && summaryLine.trim() === entryLine.trim();
  return (
    <>
      <Text kind="heading2" as="p" data-part="entry">
        {entryLine}
      </Text>
      {view.note ? <Caption data-part="note">{text(view.note)}</Caption> : null}
      {view.example ? <Caption data-part="example">{t("task.example", { example: exprText(view.example) })}</Caption> : null}
      {summaryLine && !repeated ? (
        <Text kind="body" as="p" data-part="summary">
          {summaryLine}
        </Text>
      ) : null}
    </>
  );
}

export type StepFormProps = Pick<LessonPanelProps, "text" | "onSubmit" | "onHint" | "onNext" | "picked"> & { view: StepView; autoFocus: boolean };

/**
 * the condition, the question, the buttons of the answers, the hint and what the child is told; one of these for each step. the one answer panel of a lesson: the page's panel
 * (above) and the dialogue of the game (GameLesson) both show it, so a house built from the top view and one built at the sign of the village are asked and told alike
 */
export function StepForm({ view, text, autoFocus, onSubmit, onHint, onNext, picked = null }: StepFormProps) {
  const { t } = useTranslation();
  // a slip of a known kind is told by the step's own words, which name the step where it went wrong; from the second slip the way to the hint is said after them
  const slipWords = view.slip && (view.feedback === "almost" || view.feedback === "advice") ? text(view.slip.text) : "";
  const feedback = slipWords ? (view.feedback === "advice" ? `${slipWords} ${t("task.feedback.advice")}` : slipWords) : view.feedback ? t(`task.feedback.${view.feedback}`) : "";
  // while the hint has a level that is not open yet, the button opens the next one
  const more = view.hint !== null && view.hint.level < view.hint.levels;
  return (
    <>
      {/* a condition of several lines is set as paragraphs, one to a line: the first may be a lead-in with no numbers */}
      <Text kind="body" as="div" data-part="condition">
        {paragraphs(text(view.condition)).map((line, i) => (
          // the line break stays between the paragraphs as text, so the words read as written (by a reader of the screen, by a copy) and the sheet shows only the gap
          <Fragment key={i}>
            {i > 0 ? "\n" : null}
            <Text kind="body" as="p" data-part="line">
              {line}
            </Text>
          </Fragment>
        ))}
      </Text>
      <Heading level={2} data-part="question">
        {text(view.question)}
      </Heading>
      {/* every answer is chosen, never typed (the owner, 23.12.2026: the keyboard of a phone breaks the page): the one answer panel, the castle's stories show it too */}
      <AnswerPanel
        choices={view.choices}
        solved={view.phase === "solved"}
        autoFocus={autoFocus}
        onChoose={onSubmit}
        next={{ label: t("task.next"), onClick: onNext, data: { "data-task": "next" } }}
        hintLabel={more ? t("task.hintMore") : t("task.hint")}
        onHint={onHint}
        feedback={feedback}
        good={view.feedback === "right"}
        picked={picked}
        hintLevel={view.hint?.level ?? 0}
        hint={
          view.hint ? (
            <>
              {/* every level opened so far, in order: each tells the next step of the way */}
              {view.hint.lines.map((line, i) => (
                <Text kind="body" as="p" key={i} data-level={i + 1}>
                  {text(line)}
                </Text>
              ))}
              {view.hint.dots.length ? <Dots>{dotsText(view.hint.dots)}</Dots> : null}
            </>
          ) : null
        }
      />
    </>
  );
}
