import { useTranslation } from "react-i18next";
import { Actions, Button, Heading, StageSay, Text } from "@kit/index";
import { AnswerPanel } from "@/components/AnswerPanel";
import type { Picked } from "@/lib/answerBeat";
import { answerOf, writeExample } from "@/lib/example/example";
import type { Practice } from "@/lib/example/practice";

/**
 * the example as it is written while the child solves: with its question mark, as the showing writes it; while a right answer is held for its beat (src/lib/answerBeat.ts), with
 * the child's number in place of the mark (5 · 6 = 30), in the signs of arithmetic, which no language owns. a wrong number is never written in
 */
function useExampleLine(practice: Practice, picked: Picked | null): string {
  const { t } = useTranslation();
  return picked?.right && !practice.solved ? `${writeExample(practice.example)} = ${picked.input}` : t("example.question", { ex: writeExample(practice.example) });
}

/** the line over the picture while the child solves: the example with its question mark, as the showing writes it */
export function PracticeSay({ practice, picked = null }: { practice: Practice; picked?: Picked | null }) {
  const { t } = useTranslation();
  const line = useExampleLine(practice, picked);
  return (
    <StageSay aria-live="polite">
      <Text kind="heading2" as="p" data-part="practice-line">
        {line}
      </Text>
      <Text kind="body" as="p" data-part="step-line">
        {t("example.practice.say")}
      </Text>
    </StageSay>
  );
}

/**
 * the panel of the tab "Пример" while the child solves (the owner, 26.12.2026): the example, the buttons of its answers and what the child is told, the one answer panel of the houses
 * (AnswerPanel); the hint opens the showing of this very example over the picture; "back to the showing" leaves
 */
export function SandboxPractice({
  practice,
  hinted,
  picked = null,
  onChoose,
  onNext,
  onHint,
  onClose,
}: {
  practice: Practice;
  hinted: boolean;
  /** the answer just pressed, while its beat lasts: the example it was given to is still the one shown */
  picked?: Picked | null;
  onChoose: (value: number) => void;
  onNext: () => void;
  onHint: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const line = useExampleLine(practice, picked);
  // the scripts of the browser know the right button by it, in development only
  const scripted = import.meta.env.DEV ? { "data-answer": String(answerOf(practice.example).value) } : {};
  return (
    <div data-slot="sandbox-practice" data-solved={practice.solved ? "" : undefined} {...scripted}>
      <Heading level={3} data-part="question">
        {line}
      </Heading>
      <AnswerPanel
        choices={practice.choices}
        solved={practice.solved}
        autoFocus={false}
        picked={picked}
        onChoose={(input) => onChoose(Number(input))}
        next={{ label: t("task.next"), onClick: onNext, data: { "data-practice": "next" } }}
        hintLabel={t("task.hint")}
        onHint={onHint}
        feedback={practice.feedback ? t(`task.feedback.${practice.feedback}`) : ""}
        good={practice.feedback === "right"}
        hintLevel={hinted ? 1 : 0}
        hint={
          hinted ? (
            <Text kind="body" as="p">
              {t("example.practice.hint")}
            </Text>
          ) : null
        }
      />
      <Actions>
        <Button data-practice="close" variant="outline" onClick={onClose}>
          {t("example.practice.close")}
        </Button>
      </Actions>
    </div>
  );
}
