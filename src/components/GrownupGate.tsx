import { useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Input, Panel, Stack, Text, Verdict } from "@kit/index";
import { gatePassed, gateQuestion } from "@/lib/homework";
import type { Gate } from "@/lib/homework";
import { browserSeed } from "@/lib/lessons";

/**
 * the question at the door of the page for grown-ups: a sum of two numbers of two digits. it keeps out a press by
 * chance and nothing else, and the text says so. the question is made anew at every visit.
 */
export function GrownupGate({ onOpen, gate: given }: { onOpen: () => void; /** a question that is given, for a test */ gate?: Gate }) {
  const { t } = useTranslation();
  const [made] = useState(() => gateQuestion(browserSeed()));
  const gate = given ?? made;
  const [value, setValue] = useState("");
  const [missed, setMissed] = useState(false);

  const answer = (event: FormEvent) => {
    event.preventDefault();
    if (gatePassed(gate, value)) onOpen();
    else setMissed(true);
  };

  return (
    <Panel label={t("grownup.gate.title")} data-part="gate">
      <form onSubmit={answer}>
        <Stack>
          <Text kind="body" as="p">
            {t("grownup.gate.text")}
          </Text>
          <Text kind="body" as="p" data-part="gate-question">
            {t("grownup.gate.question", { a: gate.a, b: gate.b })}
          </Text>
          <Input name="gate-answer" value={value} onChange={(event) => setValue(event.target.value)} inputMode="numeric" autoComplete="off" aria-label={t("grownup.gate.answer")} />
          <Actions>
            <Button type="submit">{t("grownup.gate.open")}</Button>
          </Actions>
          <Verdict aria-live="polite">{missed ? t("grownup.gate.wrong") : ""}</Verdict>
        </Stack>
      </form>
    </Panel>
  );
}
