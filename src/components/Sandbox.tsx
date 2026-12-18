import { Link } from "@tanstack/react-router";
import { lazy, useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Heading, Lede, SidePanel, Stage } from "@kit/index";
import { SandboxNotes, SandboxSay } from "@/components/SandboxSay";
import { SandboxTools } from "@/components/SandboxTools";
import { WorldFrame } from "@/components/WorldFrame";
import { useReducedMotion } from "@/lib/motion";
import { clearAll, emptySandbox, highlightOf, sandboxPicture, touch, wall, withSupply } from "@/lib/sandbox";
import type { Mode, Sandbox as SandboxState, SandboxMaterial } from "@/lib/sandbox";
import type { Tap } from "@/world/vocabulary";

// the world loads on demand, so that three is not in the pack of the first page
const World = lazy(() => import("@/world/World").then((m) => ({ default: m.World })));

/**
 * the sandbox: a wall from a supply of blocks, and a bed of flowers from twelve seeds. a short touch on the world
 * does what the mode says, a move turns the camera; the lines over the picture write what the blocks and the flowers
 * make. nothing here is kept: the sandbox is a table to play at, and what is built in the village is the lessons' work.
 */
export function Sandbox() {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const [state, setState] = useState<SandboxState>(emptySandbox);
  const [mode, setMode] = useState<Mode>("build");
  const [material, setMaterial] = useState<SandboxMaterial>("stone");
  const picture = useMemo(() => sandboxPicture(state), [state]);
  // what the mouse rests on, which the frame is drawn from: a finger never rests, so a touch has no frame
  const [hover, setHover] = useState<Tap | null>(null);
  const highlight = useMemo(() => highlightOf(state, mode, material, hover) ?? undefined, [state, mode, material, hover]);
  const onTap = useCallback((tap: Tap) => setState((was) => touch(was, mode, material, tap)), [mode, material]);
  return (
    <Stage>
      <WorldFrame overlay={<SandboxSay state={state} />}>
        <World picture={picture} camera="sandbox" reducedMotion={reduced} label={t("world.label")} onTap={onTap} onHover={setHover} highlight={highlight} />
      </WorldFrame>
      <SidePanel>
        <Heading level={1}>{t("pages.sandbox.title")}</Heading>
        <Lede>{t("pages.sandbox.lede")}</Lede>
        <SandboxNotes state={state} />
        <SandboxTools
          state={state}
          mode={mode}
          material={material}
          onSupply={(supply) => setState(withSupply(supply))}
          onMode={setMode}
          onMaterial={(chosen) => {
            // choosing a block to put goes back to building, as a child who chose it means to build
            setMaterial(chosen);
            setMode("build");
          }}
          onWall={(ready) => setState((was) => wall(was, ready, material))}
          onClear={() => setState(clearAll)}
        />
        <Actions>
          <Button variant="outline" asChild>
            <Link to="/">{t("nav.village")}</Link>
          </Button>
        </Actions>
      </SidePanel>
    </Stage>
  );
}
