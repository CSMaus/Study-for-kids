import { useEffect, useMemo, useState } from "react";
import { World } from "@/world/World";
import type { Picture } from "@/world/vocabulary";
import { forgetPainted } from "../../kit/paint";
import { createOuterCastle, type OuterCastle } from "../castle/castle";
import type { PartId } from "../castle/data";
import { driverFor } from "./driver";
import type { SiteCamera } from "./search";
import { createSite, type Site } from "./site";

/**
 * the site of the castle on the village's page as a guest of the world: the lawn, the path, the little wood and the marks, and with them the castle of outer/castle/ (imported, not changed) with
 * as many of its parts built as the page says. the site is made when the view is and let go of with it; the castle with it. what to show is told by the page, so the viewer has no state of its own.
 */

const NO_PICTURE: Picture = [];

export type SiteViewProps = {
  /** what the village has on its plots, in the words of the world: the camera "village" takes it in its frame, so the sheet shows the castle as the village sees it; none, and the world is empty */
  picture?: Picture;
  /** the parts of the castle that are built: none, and the site is empty with its marks */
  parts: readonly PartId[];
  night: boolean;
  camera: SiteCamera;
  /** less motion: nothing moves, the marks go at once, the parts stand at once, and the picture is drawn once for each change */
  reducedMotion: boolean;
  /** a part that is new grows from its feet and a mark goes shrinking (at once otherwise) */
  grow: boolean;
  /** the name of the picture for a screen reader */
  label?: string;
  /** told when the site and the castle are made, for a tool that reads their numbers */
  onMade?: (made: { site: Site; castle: OuterCastle } | null) => void;
};

export function SiteView({ picture = NO_PICTURE, parts, night, camera, reducedMotion, grow, label, onMade }: SiteViewProps) {
  const [made, setMade] = useState<{ site: Site; castle: OuterCastle } | null>(null);

  useEffect(() => {
    let gone = false;
    const site = createSite();
    const castle = createOuterCastle();
    // handed to the page after the effect has run, not within it: a view that is let go of at once never shows it
    Promise.resolve().then(() => {
      if (gone) return;
      setMade({ site, castle });
      onMade?.({ site, castle });
    });
    return () => {
      gone = true;
      site.dispose();
      castle.dispose();
      forgetPainted();
      setMade(null);
      onMade?.(null);
    };
  }, [onMade]);

  useEffect(() => {
    if (!made) return;
    const animate = grow && !reducedMotion;
    made.site.setBuilt(parts, animate);
    made.castle.setBuilt(parts, animate);
  }, [made, parts, grow, reducedMotion]);

  // the world reads the ground of its guests when they are handed to it: the castle's ground is empty until a part is built, and the site's is always there
  const anyBuilt = parts.length > 0;
  const guests = useMemo(() => (made ? (anyBuilt ? [made.site, made.castle] : [made.site]) : []), [made, anyBuilt]);
  const driver = useMemo(() => driverFor(camera), [camera]);

  return <World picture={picture} camera="village" night={night} reducedMotion={reducedMotion} guests={guests} driver={driver} label={label} />;
}
