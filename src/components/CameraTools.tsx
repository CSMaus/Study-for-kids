import { LocateFixed, Move, Rotate3d } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { ComponentProps, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ToolBar, ToolButton } from "@kit/index";
import { useStore } from "@/lib/store";
import type { CameraControlState } from "@/world/cameraContext";
import { DEFAULT_TOOL, type CameraTool, type ToolScreen } from "@/world/cameraMove";

/**
 * the panel of the camera's tools of a world: "move" and "rotate", of which one is always chosen, and "reset view". the
 * look is the kit's (`ToolBar`, `ToolButton`); here are the choice, which is kept in the settings, and the time of the tip,
 * which is the interface's and not the scene's: on a screen that cannot point, the tip of a tool shows by itself for a few
 * seconds when the tool is chosen, and again for a long press.
 */

/** how long a tip that shows by itself stays, and how long a press must last to be a long one, in milliseconds */
export const TIP_SHOWN_MS = 4000;
export const LONG_PRESS_MS = 500;

type ButtonId = CameraTool | "reset";

const TOOLS: readonly { id: CameraTool; icon: ReactNode }[] = [
  { id: "pan", icon: <Move size={24} strokeWidth={2.5} /> },
  { id: "rotate", icon: <Rotate3d size={24} strokeWidth={2.5} /> },
];

/** whether the screen can point at a button without pressing it: a mouse can, a finger cannot */
const canPoint = (): boolean => typeof window.matchMedia === "function" && window.matchMedia("(hover: hover)").matches;

/**
 * a button of the panel that shows its tip again for a long press of a finger. the click that ends a long press does
 * nothing, so a press that was only to read the tip does not choose, or bring the camera home. a mouse has the pointer to
 * show the tip, so it has no long press
 */
function Press({ onShowTip, onAct, ...props }: Omit<ComponentProps<typeof ToolButton>, "onClick"> & { onShowTip: () => void; onAct: () => void }) {
  const holding = useRef<number | undefined>(undefined);
  const held = useRef(false);
  useEffect(() => () => window.clearTimeout(holding.current), []);
  return (
    <ToolButton
      {...props}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse") return;
        held.current = false;
        window.clearTimeout(holding.current);
        holding.current = window.setTimeout(() => {
          held.current = true;
          onShowTip();
        }, LONG_PRESS_MS);
      }}
      onPointerUp={() => window.clearTimeout(holding.current)}
      onPointerCancel={() => window.clearTimeout(holding.current)}
      onPointerLeave={() => window.clearTimeout(holding.current)}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        if (held.current) {
          held.current = false;
          return;
        }
        onAct();
      }}
    />
  );
}

/**
 * the state of the tools of one kind of screen, for the world to be given (`CameraControlContext`), and the panel to put
 * over the world. the chosen tool is the child's, kept in the settings, or else the screen's own: the sandbox and the
 * village move, the lesson and the house turn
 */
export function useCameraDock(screen: ToolScreen): { state: CameraControlState; toolbar: ReactNode } {
  const { t } = useTranslation();
  const kept = useStore((s) => s.settings.cameraTool?.[screen]);
  const keep = useStore((s) => s.setCameraTool);
  const tool = kept ?? DEFAULT_TOOL[screen];
  const [recall, setRecall] = useState(0);
  const [tip, setTip] = useState<ButtonId | null>(null);
  const hide = useRef<number | undefined>(undefined);
  const base = useId();
  const keysId = `${base}-keys`;

  useEffect(() => () => window.clearTimeout(hide.current), []);

  const showTip = useCallback((id: ButtonId) => {
    window.clearTimeout(hide.current);
    setTip(id);
    hide.current = window.setTimeout(() => setTip(null), TIP_SHOWN_MS);
  }, []);

  const choose = useCallback(
    (next: CameraTool) => {
      keep(screen, next);
      // a screen that cannot point has no hovering to show the tip, so choosing shows it
      if (!canPoint()) showTip(next);
    },
    [keep, screen, showTip],
  );

  const state = useMemo<CameraControlState>(() => ({ tool, onTool: choose, recall, describedBy: keysId }), [tool, choose, recall, keysId]);

  const toolbar = (
    <ToolBar aria-label={t("camera.tools")} keys={t("camera.keys")} keysId={keysId}>
      {TOOLS.map(({ id, icon }) => (
        <Press
          key={id}
          data-tool={id}
          icon={icon}
          caption={t(`camera.${id}.caption`)}
          tip={t(`camera.${id}.tip`)}
          tipId={`${base}-${id}`}
          open={tip === id}
          pressed={tool === id}
          aria-label={t(`camera.${id}.name`)}
          onAct={() => choose(id)}
          onShowTip={() => showTip(id)}
        />
      ))}
      <Press
        data-tool="reset"
        icon={<LocateFixed size={24} strokeWidth={2.5} />}
        caption={t("camera.reset.caption")}
        tip={t("camera.reset.tip")}
        tipId={`${base}-reset`}
        open={tip === "reset"}
        aria-label={t("camera.reset.name")}
        onAct={() => setRecall((n) => n + 1)}
        onShowTip={() => showTip("reset")}
      />
    </ToolBar>
  );
  return { state, toolbar };
}
