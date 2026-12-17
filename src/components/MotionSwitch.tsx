import { useTranslation } from "react-i18next";
import { Caption, Switch, SwitchRow } from "@kit/index";
import { useReducedMotion } from "@/lib/motion";
import { useStore } from "@/lib/store";

/** the setting "less motion": a switch that keeps the choice in the store, and a line that says what it does */
export function MotionSwitch() {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const setReducedMotion = useStore((s) => s.setReducedMotion);
  return (
    <>
      <SwitchRow>
        <Switch checked={reduced} onCheckedChange={setReducedMotion} />
        <span>{t("settings.motion")}</span>
      </SwitchRow>
      <Caption>{t("settings.motionHint")}</Caption>
    </>
  );
}
