import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { lazy, useMemo, useState } from "react";
import type { ComponentType } from "react";
import { Actions, Button, Caption, Heading, SidePanel, Stage } from "@kit/index";
import { WorldFrame } from "@/components/WorldFrame";
import { ANNEX_IDS, STAGE_IDS } from "@/castle/ids";
import type { OuterViewProps } from "@/castle/outer/castle/OuterView";
import type { OuterCastle } from "@/castle/outer/castle/castle";
import { CAMERAS, OUTER, annexesOf, outerSearch, partsOf, toggled } from "@/castle/outer/castle/search";
import { useReducedMotion } from "@/lib/motion";

// the viewer of the castle seen from outside exists only in development, like the world's and the rooms' galleries: the castle stands in the village's world as a guest, with
// the stages built, the annexes, the night and the camera chosen by the address, for the sheets that are looked at. a build sends the reader home.
const OuterView: ComponentType<OuterViewProps> = import.meta.env.DEV ? lazy(() => import("@/castle/outer/castle/OuterView").then((m) => ({ default: m.OuterView }))) : () => null;

export const Route = createFileRoute("/castle-outer")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw redirect({ to: "/" });
  },
  // the route takes the address as it is: the file of a route is in the pack of the first page, and what reads it (`outerSearch`) is the page's, loaded on demand
  validateSearch: (search: Record<string, unknown>) => search,
  component: CastleOuter,
});

function CastleOuter() {
  const raw = Route.useSearch();
  const search = useMemo(() => outerSearch(raw), [raw]);
  const appStill = useReducedMotion();
  const parts = useMemo(() => partsOf(search.stage, annexesOf(search.annexes)), [search.stage, search.annexes]);
  const [, setCastle] = useState<OuterCastle | null>(null);
  const stages = useMemo(() => [0, ...STAGE_IDS.map((_, i) => i + 1)], []);
  return (
    <Stage>
      <WorldFrame>
        <OuterView parts={parts} night={search.night} camera={search.camera} reducedMotion={appStill || search.still} grow={search.grow} label={OUTER.title} onCastle={setCastle} />
      </WorldFrame>
      <SidePanel>
        <Heading level={1}>{OUTER.title}</Heading>
        <Caption>{OUTER.stage}</Caption>
        <Actions>
          {stages.map((n) => (
            <Button key={n} variant={n === search.stage ? "default" : "outline"} asChild>
              <Link to="/castle-outer" search={{ ...search, stage: n }}>
                {n}
              </Link>
            </Button>
          ))}
        </Actions>
        <Caption>{OUTER.annexes}</Caption>
        <Actions>
          {ANNEX_IDS.map((id) => (
            <Button key={id} variant={annexesOf(search.annexes).includes(id) ? "default" : "outline"} asChild>
              <Link to="/castle-outer" search={{ ...search, annexes: toggled(search.annexes, id) }}>
                {id}
              </Link>
            </Button>
          ))}
        </Actions>
        <Caption>{OUTER.cameras}</Caption>
        <Actions>
          {CAMERAS.map((camera) => (
            <Button key={camera} variant={camera === search.camera ? "default" : "outline"} asChild>
              <Link to="/castle-outer" search={{ ...search, camera }}>
                {camera}
              </Link>
            </Button>
          ))}
        </Actions>
        <Caption>{OUTER.light}</Caption>
        <Actions>
          {[false, true].map((night) => (
            <Button key={String(night)} variant={night === search.night ? "default" : "outline"} asChild>
              <Link to="/castle-outer" search={{ ...search, night }}>
                {night ? OUTER.night : OUTER.day}
              </Link>
            </Button>
          ))}
          <Button variant={search.still ? "default" : "outline"} asChild>
            <Link to="/castle-outer" search={{ ...search, still: !search.still }}>
              {OUTER.still}
            </Link>
          </Button>
          <Button variant={search.grow ? "default" : "outline"} asChild>
            <Link to="/castle-outer" search={{ ...search, grow: !search.grow }}>
              {OUTER.grow}
            </Link>
          </Button>
        </Actions>
      </SidePanel>
    </Stage>
  );
}
