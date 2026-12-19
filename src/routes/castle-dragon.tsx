import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { lazy, useMemo, useState } from "react";
import type { ComponentType } from "react";
import { Actions, Button, Caption, Heading, SidePanel, Stage } from "@kit/index";
import { WorldFrame } from "@/components/WorldFrame";
import type { DragonViewProps } from "@/castle/dragon/DragonView";
import { DRAGON_PAGE, PAGE_FLIGHTS, PAGE_STATES, PAGE_VIEWS, dragonSearch } from "@/castle/dragon/page";
import { useReducedMotion } from "@/lib/motion";

// the page of the dragon exists only in development, like the gallery of the rooms: the nest with the dragon in it (every state, the fire, the flights over the
// edge, from the nest's cameras and from round the dragon) and the world with the dragon on a stand flying between the tower and the meadow. a build sends
// the reader home.
const DragonView: ComponentType<DragonViewProps> = import.meta.env.DEV ? lazy(() => import("@/castle/dragon/DragonView").then((m) => ({ default: m.DragonView }))) : () => null;

export const Route = createFileRoute("/castle-dragon")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw redirect({ to: "/" });
  },
  // the route takes the address as it is: the file of a route is in the pack of the first page, and what reads it (`dragonSearch`) is the page's, loaded on demand
  validateSearch: (search: Record<string, unknown>) => search,
  component: CastleDragon,
});

function CastleDragon() {
  const raw = Route.useSearch();
  const search = useMemo(() => dragonSearch(raw), [raw]);
  const appStill = useReducedMotion();
  const [fly, setFly] = useState(0);
  const world = search.mode === "world";
  return (
    <Stage>
      <WorldFrame>
        <DragonView mode={search.mode} state={search.state} {...(search.from ? { from: search.from } : {})} {...(search.t !== undefined ? { t: search.t } : {})} play={search.play} back={search.back} view={search.view} evening={search.evening} reducedMotion={appStill || search.still} fly={fly} label={DRAGON_PAGE.title} />
      </WorldFrame>
      <SidePanel>
        <Heading level={1}>{DRAGON_PAGE.title}</Heading>
        <Actions>
          {(["nest", "world"] as const).map((mode) => (
            <Button key={mode} variant={mode === search.mode ? "default" : "outline"} asChild>
              <Link to="/castle-dragon" search={{ ...search, mode }}>
                {mode}
              </Link>
            </Button>
          ))}
        </Actions>
        {world ? (
          <>
            <Caption>{DRAGON_PAGE.flights}</Caption>
            <Actions>
              <Button variant="outline" onClick={() => setFly((n) => n + 1)}>
                {DRAGON_PAGE.hop}
              </Button>
            </Actions>
          </>
        ) : (
          <>
            <Caption>{DRAGON_PAGE.states}</Caption>
            <Actions>
              {(["auto", ...PAGE_STATES] as const).map((state) => (
                <Button key={state} variant={state === search.state ? "default" : "outline"} asChild>
                  <Link to="/castle-dragon" search={{ ...search, state }}>
                    {state}
                  </Link>
                </Button>
              ))}
            </Actions>
            <Caption>{DRAGON_PAGE.flights}</Caption>
            <Actions>
              {PAGE_FLIGHTS.map((state) => (
                <Button key={state} variant={state === search.state ? "default" : "outline"} asChild>
                  <Link to="/castle-dragon" search={{ ...search, state }}>
                    {state}
                  </Link>
                </Button>
              ))}
            </Actions>
            <Caption>{DRAGON_PAGE.views}</Caption>
            <Actions>
              {PAGE_VIEWS.map((view) => (
                <Button key={view} variant={view === search.view ? "default" : "outline"} asChild>
                  <Link to="/castle-dragon" search={{ ...search, view }}>
                    {view}
                  </Link>
                </Button>
              ))}
            </Actions>
          </>
        )}
        <Caption>{DRAGON_PAGE.light}</Caption>
        <Actions>
          {[false, true].map((evening) => (
            <Button key={String(evening)} variant={evening === search.evening ? "default" : "outline"} asChild>
              <Link to="/castle-dragon" search={{ ...search, evening }}>
                {evening ? DRAGON_PAGE.evening : DRAGON_PAGE.day}
              </Link>
            </Button>
          ))}
        </Actions>
        <Caption>{DRAGON_PAGE.motion}</Caption>
        <Actions>
          <Button variant={search.still ? "default" : "outline"} asChild>
            <Link to="/castle-dragon" search={{ ...search, still: !search.still }}>
              {DRAGON_PAGE.still}
            </Link>
          </Button>
        </Actions>
      </SidePanel>
    </Stage>
  );
}
