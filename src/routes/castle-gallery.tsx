import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { lazy, useMemo } from "react";
import type { ComponentType } from "react";
import { Actions, Button, Caption, Heading, SidePanel, Stage } from "@kit/index";
import { WorldFrame } from "@/components/WorldFrame";
import type { CastleViewProps } from "@/castle/CastleView";
import { GALLERY, gallerySearch } from "@/castle/gallery";
import { builtRooms } from "@/castle/rooms/registry";
import { VIEW_NAMES } from "@/castle/types";
import { useReducedMotion } from "@/lib/motion";

// the gallery of the castle's rooms exists only in development, like the world's: every room that has a folder, from each camera of its fly-round, by day
// and by evening, with the layers shown or not, for the sheets that are looked at. a build sends the reader home.
const CastleView: ComponentType<CastleViewProps> = import.meta.env.DEV ? lazy(() => import("@/castle/CastleView").then((m) => ({ default: m.CastleView }))) : () => null;

export const Route = createFileRoute("/castle-gallery")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw redirect({ to: "/" });
  },
  // the route takes the address as it is: the file of a route is in the pack of the first page, and the rooms (`builtRooms`) are read only by the page, which is loaded on demand
  validateSearch: (search: Record<string, unknown>) => search,
  component: CastleGallery,
});

function CastleGallery() {
  const raw = Route.useSearch();
  const search = useMemo(() => gallerySearch(raw, builtRooms()[0]), [raw]);
  const appStill = useReducedMotion();
  const layers = useMemo(() => ({ always: true, set: search.set, finds: search.finds }), [search.set, search.finds]);
  return (
    <Stage>
      <WorldFrame>
        <CastleView room={search.room} view={search.view} evening={search.evening} layers={layers} reducedMotion={appStill || search.still} spin={search.spin} label={search.room} />
      </WorldFrame>
      <SidePanel>
        <Heading level={1}>{GALLERY.title}</Heading>
        <Caption>{GALLERY.rooms}</Caption>
        <Actions>
          {builtRooms().map((id) => (
            <Button key={id} variant={id === search.room ? "default" : "outline"} asChild>
              <Link to="/castle-gallery" search={{ ...search, room: id }}>
                {id}
              </Link>
            </Button>
          ))}
        </Actions>
        <Caption>{GALLERY.views}</Caption>
        <Actions>
          {VIEW_NAMES.map((name) => (
            <Button key={name} variant={name === search.view ? "default" : "outline"} asChild>
              <Link to="/castle-gallery" search={{ ...search, view: name }}>
                {name}
              </Link>
            </Button>
          ))}
          <Button variant={search.spin ? "default" : "outline"} asChild>
            <Link to="/castle-gallery" search={{ ...search, spin: !search.spin }}>
              {GALLERY.spin}
            </Link>
          </Button>
        </Actions>
        <Caption>{GALLERY.light}</Caption>
        <Actions>
          {[false, true].map((evening) => (
            <Button key={String(evening)} variant={evening === search.evening ? "default" : "outline"} asChild>
              <Link to="/castle-gallery" search={{ ...search, evening }}>
                {evening ? GALLERY.evening : GALLERY.day}
              </Link>
            </Button>
          ))}
          <Button variant={search.still ? "default" : "outline"} asChild>
            <Link to="/castle-gallery" search={{ ...search, still: !search.still }}>
              {GALLERY.still}
            </Link>
          </Button>
        </Actions>
        <Caption>{GALLERY.layers}</Caption>
        <Actions>
          <Button variant={search.set ? "default" : "outline"} asChild>
            <Link to="/castle-gallery" search={{ ...search, set: !search.set }}>
              {GALLERY.set}
            </Link>
          </Button>
          <Button variant={search.finds ? "default" : "outline"} asChild>
            <Link to="/castle-gallery" search={{ ...search, finds: !search.finds }}>
              {GALLERY.finds}
            </Link>
          </Button>
        </Actions>
      </SidePanel>
    </Stage>
  );
}
