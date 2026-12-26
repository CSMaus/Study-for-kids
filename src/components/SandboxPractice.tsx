import { useTranslation } from "react-i18next";
import { Actions, Button, Heading, StageSay, Text } from "@kit/index";
import { AnswerPanel } from "@/components/AnswerPanel";
import { answerOf, writeExample } from "@/lib/example/example";
import type { Practice } from "@/lib/example/practice";

/** the line over the picture while the child solves: the example with its question mark, as the showing writes it */
export function PracticeSay({ practice }: { practice: Practice }) {
  const { t } = useTranslation();
  return (
    <StageSay aria-live="polite">
      <Text kind="heading2" as="p" data-part="practice-line">
        {t("example.question", { ex: writeExample(practice.example) })}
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
  onChoose,
  onNext,
  onHint,
  onClose,
}: {
  practice: Practice;
  hinted: boolean;
  onChoose: (value: number) => void;
  onNext: () => void;
  onHint: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  // the scripts of the browser know the right button by it, in development only
  const scripted = import.meta.env.DEV ? { "data-answer": String(answerOf(practice.example).value) } : {};
  return (
    <div data-slot="sandbox-practice" data-solved={practice.solved ? "" : undefined} {...scripted}>
      <Heading level={3} data-part="question">
        {t("example.question", { ex: writeExample(practice.example) })}
      </Heading>
      <AnswerPanel
        choices={practice.choices}
        solved={practice.solved}
        autoFocus={false}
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
