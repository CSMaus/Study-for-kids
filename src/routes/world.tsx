import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { lazy, useState } from "react";
import type { ComponentType } from "react";
import { Actions, Button, Caption, Heading, SidePanel, Stage } from "@kit/index";
import { WorldFrame } from "@/components/WorldFrame";
import { useReducedMotion } from "@/lib/motion";
import { CAMERA_NAMES } from "@/world/cameras";
import { GALLERY, VIEWS, VIEW_IDS, gallerySearch } from "@/world/gallery";
import type { WorldProps } from "@/world/World";

// the gallery of the world exists only in development: every material, animal, flower and word of the vocabulary,
// by day and by night, at the width of the window, for the sheets that are looked at. a build sends the reader home.
const World: ComponentType<WorldProps> = import.meta.env.DEV ? lazy(() => import("@/world/World").then((m) => ({ default: m.World }))) : () => null;

export const Route = createFileRoute("/world")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw redirect({ to: "/" });
  },
  validateSearch: gallerySearch,
  component: WorldGallery,
});

function WorldGallery() {
  const search = Route.useSearch();
  const appStill = useReducedMotion();
  const [reset, setReset] = useState(0);
  const view = VIEWS[search.view];
  const night = search.light === "auto" ? undefined : search.light === "night";
  return (
    <Stage>
      <WorldFrame>
        <World picture={view.picture} camera={search.cam ?? view.camera} night={night} reducedMotion={appStill || search.still} resetCamera={reset} animals={view.animals} label={search.view} />
      </WorldFrame>
      <SidePanel>
        <Heading level={1}>{GALLERY.title}</Heading>
        <Caption>{GALLERY.views}</Caption>
        <Actions>
          {VIEW_IDS.map((id) => (
            <Button key={id} variant={id === search.view ? "default" : "outline"} asChild>
              <Link to="/world" search={{ ...search, view: id }}>
                {id}
              </Link>
            </Button>
          ))}
        </Actions>
        <Caption>{GALLERY.cameras}</Caption>
        <Actions>
          {CAMERA_NAMES.map((name) => (
            <Button key={name} variant={name === (search.cam ?? view.camera) ? "default" : "outline"} asChild>
              <Link to="/world" search={{ ...search, cam: name }}>
                {name}
              </Link>
            </Button>
          ))}
          <Button variant="outline" onClick={() => setReset(reset + 1)}>
            {GALLERY.reset}
          </Button>
        </Actions>
        <Caption>{GALLERY.light}</Caption>
        <Actions>
          {(["auto", "day", "night"] as const).map((light) => (
            <Button key={light} variant={light === search.light ? "default" : "outline"} asChild>
              <Link to="/world" search={{ ...search, light }}>
                {GALLERY[light]}
              </Link>
            </Button>
          ))}
          <Button variant={search.still ? "default" : "outline"} asChild>
            <Link to="/world" search={{ ...search, still: !search.still }}>
              {GALLERY.still}
            </Link>
          </Button>
        </Actions>
      </SidePanel>
    </Stage>
  );
}
