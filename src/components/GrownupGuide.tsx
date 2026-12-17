import { useTranslation } from "react-i18next";
import { Panel, Text } from "@kit/index";

/** the short note on leading a lesson: the order of a visit, its length, the pace, and what the hint is */
export function GrownupGuide() {
  const { t } = useTranslation();
  return (
    <Panel label={t("grownup.guide.title")} data-part="guide">
      <Text kind="body" as="ul">
        {["order", "time", "pace", "hint"].map((id) => (
          <Text kind="body" as="li" key={id}>
            {t(`grownup.guide.${id}`)}
          </Text>
        ))}
      </Text>
    </Panel>
  );
}
