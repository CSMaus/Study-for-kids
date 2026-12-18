import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Caption, Cells, Stack, Text } from "@kit/index";
import type { LessonSpec } from "@/lessons/engine";
import { exampleTable, registryTable, seenOf, useAccount } from "@/lib/examples";
import type { ExampleItem } from "@/lib/examples";

/**
 * the table of examples by group, in the part "what is done": for each group the examples this device has met and how
 * many times, and the examples it has not met at all; then the same for the splits of numbers. a group opens when it
 * is pressed, and the examples stand side by side and wrap, so that the table reads on a narrow screen. no mark, no percent
 */
export function GrownupExamples({ specs }: { specs?: readonly LessonSpec[] }) {
  const { t } = useTranslation();
  const account = useAccount();
  const table = useMemo(() => (specs ? exampleTable(specs) : registryTable()), [specs]);
  const [open, setOpen] = useState<string | null>(null);

  if (!table.groups.length) {
    return (
      <Stack data-part="examples">
        <Text kind="body" as="p">
          {t("grownup.examples.title")}
        </Text>
        <Caption>{t("grownup.examples.none")}</Caption>
      </Stack>
    );
  }

  const sections = [
    ...table.groups.map((group) => ({
      id: group.name,
      title: group.kind ? t(`grownup.examples.kinds.${group.kind}`) : group.name,
      items: group.examples,
      split: false,
    })),
    { id: "splits", title: t("grownup.examples.splits"), items: table.splits, split: true },
  ].filter((section) => section.items.length);

  return (
    <Stack data-part="examples">
      <Text kind="body" as="p">
        {t("grownup.examples.title")}
      </Text>
      {sections.map((section) => {
        const seen = section.items.filter((item) => seenOf(account, item.id, section.split) > 0);
        const never = section.items.filter((item) => seenOf(account, item.id, section.split) === 0);
        const shown = open === section.id;
        return (
          <Stack key={section.id} data-part="examples-group" data-group={section.id}>
            <Button variant="outline" aria-expanded={shown} onClick={() => setOpen(shown ? null : section.id)}>
              {t("grownup.examples.row", { title: section.title, seen: seen.length, total: section.items.length })}
            </Button>
            {shown ? (
              <>
                <Caption>{t("grownup.examples.met")}</Caption>
                <Grid items={seen} text={(item) => t("grownup.examples.times", { label: item.label, n: seenOf(account, item.id, section.split) })} empty={t("grownup.examples.noneMet")} part="met" />
                <Caption>{t("grownup.examples.never")}</Caption>
                <Grid items={never} text={(item) => item.label} empty={t("grownup.examples.allMet")} part="never" />
              </>
            ) : null}
          </Stack>
        );
      })}
    </Stack>
  );
}

/** the examples of one list in close cells that are only read, wrapping onto the next row by the width of the screen (the kit's `Cells`), or a line saying there are none */
function Grid({ items, text, empty, part }: { items: readonly ExampleItem[]; text: (item: ExampleItem) => string; empty: string; part: string }) {
  if (!items.length) return <Caption>{empty}</Caption>;
  return (
    <Cells role="list" data-part={part}>
      {items.map((item) => (
        <span role="listitem" key={item.id}>
          {text(item)}
        </span>
      ))}
    </Cells>
  );
}
