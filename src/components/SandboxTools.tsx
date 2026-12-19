import { useTranslation } from "react-i18next";
import { Actions, Button, Label, Text } from "@kit/index";
import { Choices } from "@kit/components/controls";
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

/** a group of the tools: its name, and what is in it */
function Group({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={name}>
      <Label as="div">{name}</Label>
      {children}
    </div>
  );
}

/**
 * the tools of the sandbox: the size of the supply, what is left of it and of the seeds, what a touch does (build, break,
 * plant), the material of a block, the ready walls of this supply, and the button that takes everything away
 */
export function SandboxTools({ state, mode, material, onSupply, onMode, onMaterial, onWall, onClear }: SandboxToolsProps) {
  const { t } = useTranslation();
  return (
    <>
      <Group name={t("sandbox.supply")}>
        <Text kind="body" as="p" data-part="supply-note">
          {t("sandbox.supplyNote")}
        </Text>
        <Choices options={SUPPLIES.map((n) => ({ id: String(n), label: String(n) }))} value={String(state.supply)} onPick={(id) => onSupply(Number(id))} />
        <Text kind="body" as="p" data-part="left">
          {t("sandbox.left", { n: blocksLeft(state) })}
        </Text>
        <Text kind="body" as="p" data-part="seeds-note">
          {t("sandbox.seedsNote")}
        </Text>
        <Text kind="body" as="p" data-part="seeds">
          {t("sandbox.seeds", { n: seedsLeft(state) })}
        </Text>
      </Group>
      <Group name={t("sandbox.mode")}>
        <Choices options={MODES.map((id) => ({ id, label: t(`sandbox.modes.${id}`) }))} value={mode} onPick={onMode} />
      </Group>
      <Group name={t("sandbox.material")}>
        <Choices options={SANDBOX_MATERIALS.map((id) => ({ id, label: t(`sandbox.materials.${id}`) }))} value={material} onPick={onMaterial} />
      </Group>
      <Group name={t("sandbox.walls")}>
        <Actions data-part="walls">
          {wallsOf(state.supply).map((wall) => (
            <Button key={wall.rows} variant="outline" onClick={() => onWall(wall)}>
              {t("sandbox.wallButton", wall)}
            </Button>
          ))}
        </Actions>
      </Group>
      <Actions>
        <Button variant="outline" onClick={onClear}>
          {t("sandbox.clear")}
        </Button>
      </Actions>
    </>
  );
}
