import { useEffect, useMemo, useState } from "react";
import { World } from "@/world/World";
import { forgetPainted } from "../../kit/paint";
import { createOuterCastle, type OuterCastle } from "./castle";
import type { PartId } from "./data";
import { driverFor } from "./driver";
import type { OuterCamera } from "./search";

/**
 * the castle seen from outside, on the village's page as a guest of the world: the world's canvas with the castle in it, the parts that are built, the night, and a camera. the castle
 * is made when the view is, and let go of with it; its textures are held until the page is left. what to show is told by the page, so the viewer has no state of its own.
 */

const NO_PICTURE: never[] = [];

export type OuterViewProps = {
  parts: readonly PartId[];
  night: boolean;
  camera: OuterCamera;
  /** less motion: nothing moves, the parts stand at once, and the picture is drawn once for each change */
  reducedMotion: boolean;
  /** a part that is new grows from its feet (it stands at once otherwise) */
  grow: boolean;
  /** the name of the picture for a screen reader */
  label?: string;
  /** told when the castle is made, for a tool that reads its numbers */
  onCastle?: (castle: OuterCastle | null) => void;
};

export function OuterView({ parts, night, camera, reducedMotion, grow, label, onCastle }: OuterViewProps) {
  const [castle, setCastle] = useState<OuterCastle | null>(null);

  useEffect(() => {
    let gone = false;
    const made = createOuterCastle();
    // handed to the page after the effect has run, not within it: a view that is let go of at once never shows it
    Promise.resolve().then(() => {
      if (gone) return;
      setCastle(made);
      onCastle?.(made);
    });
    return () => {
      gone = true;
      made.dispose();
      forgetPainted();
      setCastle(null);
      onCastle?.(null);
    };
  }, [onCastle]);

  useEffect(() => {
    if (!castle) return;
    castle.setBuilt(parts, grow && !reducedMotion);
  }, [castle, parts, grow, reducedMotion]);

  // the world reads the ground of its guests when they are handed to it: the castle is handed to it when its first part is built, so until then the site's ground is the site's
  const anyBuilt = parts.length > 0;
  const guests = useMemo(() => (castle && anyBuilt ? [castle] : []), [castle, anyBuilt]);
  const driver = useMemo(() => driverFor(camera), [camera]);

  return <World picture={NO_PICTURE} camera="village" night={night} reducedMotion={reducedMotion} guests={guests} driver={driver} label={label} />;
}
