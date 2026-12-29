import { CircleQuestionMark, LocateFixed } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ToolBar, ToolButton, ToolHelp } from "@kit/index";
import type { CameraControlState } from "@/world/cameraContext";

/**
 * the camera's buttons of a world: "reset view" and the small button with a picture that opens the hint of how the camera
 * is controlled. the look is the kit's (`ToolBar`, `ToolButton`, `ToolHelp`). the camera has no tools to choose: a mouse and
 * fingers do everything (the left button or one finger turns, the right button or two fingers move, the wheel or a pinch
 * zooms). the hint opens only by a press on its button, and a second press, the Escape key, or a press anywhere else closes it;
 * it never opens by itself, not when the screen is entered, not when a step changes, not by pointing.
 */

/** the data slot of the hint with its button, so a press inside it is not a press "anywhere else" */
const HELP_SLOT = '[data-slot="tool-help"]';

/** the state of the camera's buttons, for the world to be given (`CameraControlContext`), and the panel to put over the world */
export function useCameraDock(): { state: CameraControlState; toolbar: ReactNode } {
  const { t } = useTranslation();
  const [recall, setRecall] = useState(0);
  const [open, setOpen] = useState(false);
  const base = useId();
  const keysId = `${base}-keys`;
  const helpId = `${base}-help`;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onPress = (e: Event) => {
      if (!(e.target instanceof Element) || !e.target.closest(HELP_SLOT)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPress, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPress, true);
    };
  }, [open]);

  // the player has moved the camera: where the panel is not always there (the castle built from above, a training of the camp) the button that brings the view back comes then
  const [moved, setMoved] = useState(false);
  const state = useMemo<CameraControlState>(() => ({ recall, describedBy: keysId, onMoved: setMoved }), [recall, keysId]);

  const toolbar = (
    <ToolBar data-moved={moved ? "" : undefined} aria-label={t("camera.tools")} keys={t("camera.keys")} keysId={keysId}>
      <ToolButton data-tool="reset" icon={<LocateFixed size={24} strokeWidth={2.5} />} caption={t(moved ? "camera.reset.moved" : "camera.reset.caption")} aria-label={t("camera.reset.name")} onClick={() => setRecall((n) => n + 1)} />
      <ToolHelp data-tool="help" icon={<CircleQuestionMark size={24} strokeWidth={2.5} />} tip={t("camera.help.tip")} tipId={helpId} open={open} aria-label={t("camera.help.name")} onClick={() => setOpen((v) => !v)} />
    </ToolBar>
  );
  return { state, toolbar };
}
