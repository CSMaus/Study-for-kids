import { Link, useParams, useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Caption, Dots, Heading, Input, Panel, TaskPanel, Text, Verdict } from "@kit/index";
import type { StepView, TextRef, View } from "@/lessons/engine";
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
};

export function LessonPanel({ view, text, onSubmit, onHint, onNext, onRestart, finish }: LessonPanelProps) {
  const { t } = useTranslation();
  // the field of the next step takes the focus once the child has gone on, and not when a page is first opened
  const [advanced, setAdvanced] = useState(false);

  if (view.phase === "finished") {
    return (
      <TaskPanel aria-label={t("task.label")} step="done">
        <Heading level={2}>{t(`task.done.${view.form}.title`)}</Heading>
        <Text kind="body" as="p">
          {t(`task.done.${view.form}.text`)}
        </Text>
        <Caption>{t("task.done.passed", { n: view.summary.passed })}</Caption>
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
    <TaskPanel aria-label={t("task.label")} step={view.position.step} count={view.position.steps}>
      <Actions data-part="bar">
        <Caption data-part="progress">
          {view.part
            ? t("task.progress.house", { task: view.position.task, tasks: view.position.tasks, part: text(view.part) })
            : t("task.progress.step", { step: view.position.step, steps: view.position.steps })}
        </Caption>
        <TopicLink />
      </Actions>
      <StepForm
        key={view.position.step}
        view={view}
        text={text}
        autoFocus={advanced}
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

type StepFormProps = Pick<LessonPanelProps, "text" | "onSubmit" | "onHint" | "onNext"> & { view: StepView; autoFocus: boolean };

/** the condition, the question, the field, the buttons and what the child is told; one of these for each step */
function StepForm({ view, text, autoFocus, onSubmit, onHint, onNext }: StepFormProps) {
  const { t } = useTranslation();
  const [value, setValue] = useState("");
  const [attempts, setAttempts] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  // whether the key of entering is down, and whether "next" is waiting for it to come up before it takes the focus
  const held = useRef(false);
  const waiting = useRef(false);
  const solved = view.phase === "solved";

  // the key that answered must be let go before "next" can take the focus, so that holding it down, or its repeat,
  // can never press "next" as well and skip a step
  useEffect(() => {
    const release = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Enter") return;
      held.current = false;
      if (waiting.current) {
        waiting.current = false;
        next.current?.focus();
      }
    };
    window.addEventListener("keyup", release);
    return () => window.removeEventListener("keyup", release);
  }, []);

  useEffect(() => {
    if (!solved) return;
    if (held.current) waiting.current = true;
    else next.current?.focus();
  }, [solved]);

  // after a wrong answer or no number the typed text is selected, so the next try writes over it
  useEffect(() => {
    if (attempts > 0 && !solved) field.current?.select();
  }, [attempts, solved]);

  const answer = () => {
    setAttempts((n) => n + 1);
    onSubmit(value);
  };

  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    held.current = true;
    if (!event.repeat) answer();
  };

  const feedback = view.feedback ? t(`task.feedback.${view.feedback}`) : "";
  return (
    <>
      <Text kind="body" as="p" data-part="condition">
        {text(view.condition)}
      </Text>
      <Heading level={2} data-part="question">
        {text(view.question)}
      </Heading>
      <Input
        ref={field}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={onKey}
        disabled={solved}
        inputMode="numeric"
        autoComplete="off"
        autoFocus={autoFocus}
        aria-label={t("task.answer")}
      />
      <Actions>
        {solved ? (
          <Button
            ref={next}
            data-task="next"
            onClick={onNext}
            onKeyDown={(event) => {
              if (event.repeat) event.preventDefault();
            }}
          >
            {t("task.next")}
          </Button>
        ) : (
          <>
            <Button onClick={answer}>{t("task.submit")}</Button>
            <Button variant="outline" onClick={onHint}>
              {t("task.hint")}
            </Button>
          </>
        )}
      </Actions>
      <Verdict good={view.feedback === "right" ? true : undefined} aria-live="polite">
        {feedback}
      </Verdict>
      <div aria-live="polite">
        {view.hint ? (
          <Panel tone="muted" data-part="hint">
            <Text kind="body" as="p">
              {text(view.hint.text)}
            </Text>
            {view.hint.dots.length ? <Dots>{dotsText(view.hint.dots)}</Dots> : null}
          </Panel>
        ) : null}
      </div>
    </>
  );
}
