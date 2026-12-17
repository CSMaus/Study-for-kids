import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Caption, LanguageSwitch, Panel, Stack, Text, Verdict } from "@kit/index";
import { MotionSwitch } from "@/components/MotionSwitch";
import { LANGUAGES } from "@/lib/site";
import { useStore } from "@/lib/store";

/**
 * the settings: the language and less motion are open to anyone, and the reset of the progress, which empties the
 * village, is there once the question at the door is answered and asks to be confirmed before it does anything
 */
export function GrownupSettings({ unlocked }: { unlocked: boolean }) {
  const { t, i18n } = useTranslation();
  return (
    <Panel label={t("settings.title")} data-part="settings">
      <Stack>
        <Text kind="body" as="p">
          {t("grownup.settings.language")}
        </Text>
        <LanguageSwitch value={i18n.language} options={LANGUAGES} onChange={(code) => void i18n.changeLanguage(code)} label={t("grownup.settings.language")} />
        <MotionSwitch />
        {unlocked ? <Reset /> : null}
      </Stack>
    </Panel>
  );
}

/** the reset of the progress: a button, then the question whether it is meant, then the reset */
function Reset() {
  const { t } = useTranslation();
  const resetProgress = useStore((s) => s.resetProgress);
  const [step, setStep] = useState<"idle" | "asking" | "done">("idle");

  return (
    <Stack data-part="reset">
      <Text kind="body" as="p">
        {t("grownup.reset.title")}
      </Text>
      <Caption>{t("grownup.reset.text")}</Caption>
      {step === "asking" ? (
        <>
          <Text kind="body" as="p" role="alert">
            {t("grownup.reset.confirm")}
          </Text>
          <Actions>
            <Button
              onClick={() => {
                resetProgress();
                setStep("done");
              }}
            >
              {t("grownup.reset.yes")}
            </Button>
            <Button variant="outline" onClick={() => setStep("idle")}>
              {t("grownup.reset.cancel")}
            </Button>
          </Actions>
        </>
      ) : (
        <Actions>
          <Button variant="outline" onClick={() => setStep("asking")}>
            {t("grownup.reset.button")}
          </Button>
        </Actions>
      )}
      <Verdict good={step === "done" ? true : undefined} aria-live="polite">
        {step === "done" ? t("grownup.reset.done") : ""}
      </Verdict>
    </Stack>
  );
}
