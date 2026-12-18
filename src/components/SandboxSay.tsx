import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { StageSay, Text } from "@kit/index";
import { bedLine, rowForm, wallLine } from "@/lib/sandbox";
import type { BedLine, Sandbox, WallLine } from "@/lib/sandbox";

/** the line about the blocks, in words: "2 ряда по 8 = 16" for a flat wall */
function wallText(t: TFunction, language: string, line: WallLine): string {
  switch (line.kind) {
    case "empty":
      return t("sandbox.line.empty", { supply: line.supply });
    case "placed":
      return t("sandbox.line.placed", { placed: line.placed, supply: line.supply });
    case "question":
      return t("sandbox.line.question");
    case "wall":
      return t(`sandbox.line.wall.${rowForm(line.rows, language)}`, { rows: line.rows, perRow: line.perRow, total: line.total });
    case "thick":
      // a thick wall is written as its three numbers multiplied: height, blocks across, blocks deep
      return t("sandbox.line.thick", { height: line.height, across: line.across, deep: line.deep, total: line.total });
  }
}

/** the line about the flowers, in words: a flat bed is written as a flat wall is */
function bedText(t: TFunction, language: string, line: BedLine): string {
  switch (line.kind) {
    case "seeds":
      return t("sandbox.line.seeds", { seeds: line.seeds });
    case "count":
      return t("sandbox.line.count", { flowers: line.flowers });
    case "bed":
      return t(`sandbox.line.bed.${rowForm(line.rows, language)}`, { rows: line.rows, perRow: line.perRow, total: line.total });
  }
}

/** the one short line over the picture: what the blocks make. the rest (what a flat wall is, what the flowers make) is in the panel, so the picture is not covered */
export function SandboxSay({ state }: { state: Sandbox }) {
  const { t, i18n } = useTranslation();
  return (
    <StageSay aria-live="polite">
      <Text kind="heading2" as="p" data-part="wall-line">
        {wallText(t, i18n.language, wallLine(state))}
      </Text>
    </StageSay>
  );
}

/** the lines of the panel: what a flat wall is, while the wall is not begun, and what the flowers make */
export function SandboxNotes({ state }: { state: Sandbox }) {
  const { t, i18n } = useTranslation();
  return (
    <div aria-live="polite">
      {wallLine(state).kind === "empty" ? (
        <Text kind="caption" as="p" data-part="wall-hint">
          {t("sandbox.hint")}
        </Text>
      ) : null}
      <Text kind="body" as="p" data-part="bed-line">
        {bedText(t, i18n.language, bedLine(state))}
      </Text>
    </div>
  );
}
