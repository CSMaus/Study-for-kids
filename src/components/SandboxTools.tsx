import { useTranslation } from "react-i18next";
import { Text } from "@kit/index";
import { SbChoice, SbChoices, SbGroup } from "@kit/components/sandbox-panel";
import { MODES, SANDBOX_MATERIALS, SUPPLIES, blocksLeft, seedsLeft, wallsOf } from "@/lib/sandbox";
import type { Mode, Sandbox, SandboxMaterial, Wall } from "@/lib/sandbox";

export type SandboxToolsProps = {
  state: Sandbox;
  mode: Mode;
  material: SandboxMaterial;
  onSupply: (supply: number) => void;
  onMode: (mode: Mode) => void;
  onMaterial: (material: SandboxMaterial) => void;
  onWall: (wall: Wall) => void;
  onClear: () => void;
};

/**
 * the tools of the sandbox: the size of the supply, what is left of it and of the seeds, what a touch does (build, break, plant), the material of a block, the ready walls of this
 * supply, and the button that takes everything away. the choices speak the one language of choosing of the page (sandbox-panel.css): chosen is filled, glows and has a check mark
 */
export function SandboxTools({ state, mode, material, onSupply, onMode, onMaterial, onWall, onClear }: SandboxToolsProps) {
  const { t } = useTranslation();
  return (
    <>
      <SbGroup name={t("sandbox.supply")}>
        <Text kind="body" as="p" data-part="supply-note">
          {t("sandbox.supplyNote")}
        </Text>
        <SbChoices kind="chips">
          {SUPPLIES.map((n) => (
            <SbChoice key={n} kind="chip" pressed={state.supply === n} onClick={() => onSupply(n)}>
              {String(n)}
            </SbChoice>
          ))}
        </SbChoices>
        <Text kind="body" as="p" data-part="left">
          {t("sandbox.left", { n: blocksLeft(state) })}
        </Text>
        <Text kind="body" as="p" data-part="seeds-note">
          {t("sandbox.seedsNote")}
        </Text>
        <Text kind="body" as="p" data-part="seeds">
          {t("sandbox.seeds", { n: seedsLeft(state) })}
        </Text>
      </SbGroup>
      <SbGroup name={t("sandbox.mode")}>
        <SbChoices kind="chips">
          {MODES.map((id) => (
            <SbChoice key={id} kind="chip" pressed={id === mode} onClick={() => onMode(id)}>
              {t(`sandbox.modes.${id}`)}
            </SbChoice>
          ))}
        </SbChoices>
      </SbGroup>
      <SbGroup name={t("sandbox.material")}>
        <SbChoices kind="chips">
          {SANDBOX_MATERIALS.map((id) => (
            <SbChoice key={id} kind="chip" pressed={id === material} onClick={() => onMaterial(id)}>
              {t(`sandbox.materials.${id}`)}
            </SbChoice>
          ))}
        </SbChoices>
      </SbGroup>
      <SbGroup name={t("sandbox.walls")}>
        <div data-part="walls">
          <SbChoices kind="chips">
            {wallsOf(state.supply).map((wall) => (
              <SbChoice key={wall.rows} kind="chip" onClick={() => onWall(wall)}>
                {t("sandbox.wallButton", wall)}
              </SbChoice>
            ))}
          </SbChoices>
        </div>
      </SbGroup>
      <SbChoices kind="chips">
        <SbChoice kind="chip" onClick={onClear}>
          {t("sandbox.clear")}
        </SbChoice>
      </SbChoices>
    </>
  );
}
