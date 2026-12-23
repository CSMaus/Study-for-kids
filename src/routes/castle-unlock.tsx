import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Actions, Button, Page } from "@kit/index";
import { CastleAtlas } from "@/components/CastleAtlas";
import { OPENINGS, open as openIt, isOpen, type Opening } from "@/castle/state/rules";
import { PREVIEW_STATES, previewSearch, previewState } from "@/castle/state/preview";
import type { RoomId } from "@/castle/ids";

// the sheet of the openings exists only in development, like the gallery of the rooms: the one atlas of the game in three states, with the openings pressed one by one by hand. a build sends the
// reader home.
export const Route = createFileRoute("/castle-unlock")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw redirect({ to: "/" });
  },
  // the route takes the address as it is: the file of a route is in the pack of the first page, and what reads it (`previewSearch`) is the page's, loaded on demand
  validateSearch: (search: Record<string, unknown>) => search,
  component: CastleUnlock,
});

function idOf(opening: Opening): string {
  return opening.kind === "door" ? `door:${opening.door}` : `${opening.kind}:${opening.room}`;
}

function CastleUnlock() {
  const raw = Route.useSearch();
  const search = useMemo(() => previewSearch(raw), [raw]);
  const [state, setState] = useState(() => previewState(search.state));
  const [room, setRoom] = useState<RoomId | null>(search.here);
  const [shown, setShown] = useState(search.open);
  return (
    <Page>
      <Actions>
        {PREVIEW_STATES.map((name) => (
          <Button key={name} variant={name === search.state ? "default" : "outline"} asChild>
            <Link to="/castle-unlock" search={{ ...search, state: name }} onClick={() => setState(previewState(name))}>
              {name}
            </Link>
          </Button>
        ))}
      </Actions>
      <div data-sheet="map">
        <CastleAtlas state={state} here={room} onGo={search.press ? setRoom : undefined} open={shown} onOpenChange={setShown} toggle />
      </div>
      <Actions>
        {OPENINGS.map((opening) => (
          <Button key={idOf(opening)} data-opening={idOf(opening)} variant={isOpen(state, opening) ? "default" : "outline"} onClick={() => setState((now) => openIt(now, opening))}>
            {idOf(opening)}
          </Button>
        ))}
      </Actions>
    </Page>
  );
}
