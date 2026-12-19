import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { lazy, useEffect, useMemo, useState } from "react";
import type { ComponentType } from "react";
import { Actions, Button, Caption, Heading, SidePanel, Stage } from "@kit/index";
import { WorldFrame } from "@/components/WorldFrame";
import { ANNEX_IDS, STAGE_IDS } from "@/castle/ids";
import { annexesOf, partsOf } from "@/castle/outer/castle/search";
import { SITE_CAMERAS, SITE_PAGE, siteSearch, toggledAnnex } from "@/castle/outer/site/search";
import type { SiteViewProps } from "@/castle/outer/site/SiteView";
import { useReducedMotion } from "@/lib/motion";
import type { Picture } from "@/world/vocabulary";

// the viewer of the place the castle will stand on exists only in development, like the viewer of the castle seen from outside: the site stands in the village's world as a guest, with the
// castle's stages built (none: the empty site with its marks), the annexes, the night and the camera chosen by the address, for the sheets that are looked at. a build sends the reader home.
const SiteView: ComponentType<SiteViewProps> = import.meta.env.DEV ? lazy(() => import("@/castle/outer/site/SiteView").then((m) => ({ default: m.SiteView }))) : () => null;

export const Route = createFileRoute("/castle-site")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw redirect({ to: "/" });
  },
  // the route takes the address as it is: the file of a route is in the pack of the first page, and what reads it (`siteSearch`) is the page's, loaded on demand
  validateSearch: (search: Record<string, unknown>) => search,
  component: CastleSite,
});

function CastleSite() {
  const raw = Route.useSearch();
  const search = useMemo(() => siteSearch(raw), [raw]);
  const appStill = useReducedMotion();
  const parts = useMemo(() => partsOf(search.stage, annexesOf(search.annexes)), [search.stage, search.annexes]);
  const stages = useMemo(() => [0, ...STAGE_IDS.map((_, i) => i + 1)], []);
  // the village with no house built: its plots in their places, so the camera "village" frames what the child sees from the village. it is made by the village's own code, asked for only here
  // and only in development, so that the page costs the app's bundle nothing
  const [picture, setPicture] = useState<Picture>([]);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    let current = true;
    void Promise.all([import("@/lessons/topics/plots"), import("@/lessons/engine")]).then(([plots, engine]) => {
      if (current) setPicture(plots.villagePicture(engine.emptyProgress(), undefined, search.night));
    });
    return () => {
      current = false;
    };
  }, [search.night]);
  return (
    <Stage>
      <WorldFrame>
        <SiteView picture={picture} parts={parts} night={search.night} camera={search.camera} reducedMotion={appStill || search.still} grow={search.grow} label={SITE_PAGE.title} />
      </WorldFrame>
      <SidePanel>
        <Heading level={1}>{SITE_PAGE.title}</Heading>
        <Caption>{SITE_PAGE.stage}</Caption>
        <Actions>
          {stages.map((n) => (
            <Button key={n} variant={n === search.stage ? "default" : "outline"} asChild>
              <Link to="/castle-site" search={{ ...search, stage: n }}>
                {n}
              </Link>
            </Button>
          ))}
        </Actions>
        <Caption>{SITE_PAGE.annexes}</Caption>
        <Actions>
          {ANNEX_IDS.map((id) => (
            <Button key={id} variant={annexesOf(search.annexes).includes(id) ? "default" : "outline"} asChild>
              <Link to="/castle-site" search={{ ...search, annexes: toggledAnnex(search.annexes, id) }}>
                {id}
              </Link>
            </Button>
          ))}
        </Actions>
        <Caption>{SITE_PAGE.cameras}</Caption>
        <Actions>
          {SITE_CAMERAS.map((camera) => (
            <Button key={camera} variant={camera === search.camera ? "default" : "outline"} asChild>
              <Link to="/castle-site" search={{ ...search, camera }}>
                {camera}
              </Link>
            </Button>
          ))}
        </Actions>
        <Caption>{SITE_PAGE.light}</Caption>
        <Actions>
          {[false, true].map((night) => (
            <Button key={String(night)} variant={night === search.night ? "default" : "outline"} asChild>
              <Link to="/castle-site" search={{ ...search, night }}>
                {night ? SITE_PAGE.night : SITE_PAGE.day}
              </Link>
            </Button>
          ))}
          <Button variant={search.still ? "default" : "outline"} asChild>
            <Link to="/castle-site" search={{ ...search, still: !search.still }}>
              {SITE_PAGE.still}
            </Link>
          </Button>
          <Button variant={search.grow ? "default" : "outline"} asChild>
            <Link to="/castle-site" search={{ ...search, grow: !search.grow }}>
              {SITE_PAGE.grow}
            </Link>
          </Button>
        </Actions>
      </SidePanel>
    </Stage>
  );
}
