import { useTranslation } from "react-i18next";
import { Button } from "@kit/index";

/** the button that shows the village by night and back by day: it names what it will show */
export function VillageNight({ dark, onToggle }: { dark: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  return (
    <Button variant="outline" onClick={onToggle}>
      {dark ? t("village.day") : t("village.night")}
    </Button>
  );
}
