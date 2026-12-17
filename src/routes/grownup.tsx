import { Link, createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Heading, Lede, Page, Stack, Text } from "@kit/index";
import { GrownupCode } from "@/components/GrownupCode";
import { GrownupDone } from "@/components/GrownupDone";
import { GrownupGate } from "@/components/GrownupGate";
import { GrownupGuide } from "@/components/GrownupGuide";
import { GrownupHomework } from "@/components/GrownupHomework";
import { GrownupSettings } from "@/components/GrownupSettings";

export const Route = createFileRoute("/grownup")({
  component: Grownup,
});

/** what the page holds, said before the question at the door: where the homework is handed out, where what is done is seen, where the note on leading a lesson lies */
const ABOUT = ["homework", "done", "guide"] as const;

/**
 * the page for grown-ups: the way back to the village at the start, then a question at the door (with three lines
 * before it that say what is behind it), then the homework, the code of the end, what is done, the note on leading a
 * lesson, the settings, and the way back again at the end
 */
function Grownup() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <Page>
      <Stack>
        <Actions>
          <Button variant="outline" asChild>
            <Link to="/" data-part="back-start">
              {t("nav.village")}
            </Link>
          </Button>
        </Actions>
        <Heading level={1}>{t("grownup.title")}</Heading>
        <Lede>{t("grownup.lede")}</Lede>
        {open ? (
          <>
            <GrownupHomework />
            <GrownupCode />
            <GrownupDone />
            <GrownupGuide />
          </>
        ) : (
          <>
            <Text kind="body" as="ul" data-part="about">
              {ABOUT.map((id) => (
                <Text kind="body" as="li" key={id}>
                  {t(`grownup.about.${id}`)}
                </Text>
              ))}
            </Text>
            <GrownupGate onOpen={() => setOpen(true)} />
          </>
        )}
        <GrownupSettings unlocked={open} />
        <Actions>
          <Button variant="outline" asChild>
            <Link to="/" data-part="back-end">
              {t("nav.village")}
            </Link>
          </Button>
        </Actions>
      </Stack>
    </Page>
  );
}
