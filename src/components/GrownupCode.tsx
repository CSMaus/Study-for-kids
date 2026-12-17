import { useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Caption, FormLabel, Heading, Input, Panel, Stack, Text, Verdict } from "@kit/index";
import { lineText } from "@/explain/texts";
import { finished, lessonOf, registryHouses, sourceOf, storedHomework, tasksOfLesson } from "@/lib/homework";
import type { Assignment, Houses } from "@/lib/homework";

/**
 * the code a child brings from the end of a house: the grown-up types it and sees which assignment it finishes.
 * it is looked for among the assignment on the page and those that were handed out; nothing is sent anywhere.
 */
export function GrownupCode({ houses = registryHouses }: { houses?: Houses }) {
  const { t } = useTranslation();
  const [value, setValue] = useState("");
  // null before a check, false for a code that finishes none of the assignments
  const [result, setResult] = useState<Assignment | false | null>(null);

  const check = (event: FormEvent) => {
    event.preventDefault();
    setResult(finished(storedHomework(), value) ?? false);
  };

  const spec = result ? houses.houseOf(result.topic, result.which) : null;
  const lesson = result && spec ? lessonOf(spec, sourceOf(result)) : null;
  const records = lesson && spec ? tasksOfLesson(lesson).map((task) => lineText(spec.id, task.record.id, task.record.values)) : [];

  return (
    <Panel label={t("grownup.code.title")} data-part="code">
      <form onSubmit={check}>
        <Stack>
          <Heading level={3}>{t("grownup.code.step4")}</Heading>
          <Text kind="body" as="p">
            {t("grownup.code.text")}
          </Text>
          <FormLabel htmlFor="grownup-code">{t("grownup.code.label")}</FormLabel>
          <Input id="grownup-code" value={value} onChange={(event) => setValue(event.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
          <Actions>
            <Button type="submit">{t("grownup.code.check")}</Button>
          </Actions>
          <Verdict good={result ? true : undefined} aria-live="polite">
            {result
              ? t("grownup.code.ok", {
                  house: t(`pages.house.${result.which}`),
                  topic: t(`grownup.homework.topics.${result.topic}`, { defaultValue: result.topic }),
                  records: records.join("; "),
                })
              : result === false
                ? t("grownup.code.wrong")
                : ""}
          </Verdict>
          <Caption>{t("grownup.code.note")}</Caption>
        </Stack>
      </form>
    </Panel>
  );
}
