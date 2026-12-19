import { createFileRoute, redirect } from "@tanstack/react-router";
import { lazy, useCallback, useMemo, useState } from "react";
import type { ComponentType } from "react";
import { Stage } from "@kit/index";
import { WorldFrame } from "@/components/WorldFrame";
import { useProgress } from "@/components/VillageProgress";
import type { WalkViewProps } from "@/castle/walk/WalkView";

import { stateAt } from "@/castle/walk/access";
import { walkSearch, WALK_PAGE } from "@/castle/walk/search";
import type { RoomId } from "@/castle/ids";
import { useReducedMotion } from "@/lib/motion";
import { villagePicture } from "@/lessons/topics/plots";

// the page of the walk exists only in development, like the world's and the castle's galleries: the walk from any place, at any point of the building, by day and by evening, for the sheets that are looked
// at and the bot that walks. a build sends the reader home.
const WalkView: ComponentType<Omit<WalkViewProps, "overlay">> = import.meta.env.DEV ? lazy(() => import("@/components/CastleWalkScreen").then((m) => ({ default: m.CastleWalkScreen }))) : () => null;

export const Route = createFileRoute("/castle-walk")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw redirect({ to: "/" });
  },
  // the route takes the address as it is: the file of a route is in the pack of the first page, and what reads it (`walkSearch`) is the page's, loaded on demand
  validateSearch: (search: Record<string, unknown>) => search,
  component: CastleWalk,
});

function CastleWalk() {
  const raw = Route.useSearch();
  const search = useMemo(() => walkSearch(raw), [raw]);
  const appStill = useReducedMotion();
  const progress = useProgress();
  const picture = useMemo(() => (search.empty ? [] : villagePicture(progress, undefined, search.evening)), [progress, search.empty, search.evening]);
  const [opened, setOpened] = useState<readonly RoomId[]>([]);
  const state = useMemo(() => {
    const made = stateAt(search.stages, search.annexes, search.done);
    return { ...made, chests: [...new Set([...made.chests, ...opened])], finds: made.finds };
  }, [search.stages, search.annexes, search.done, opened]);
  const onChest = useCallback((room: RoomId) => setOpened((list) => (list.includes(room) ? list : [...list, room])), []);
  return (
    <Stage>
      <WorldFrame>
        <WalkView picture={picture} state={state} night={search.evening} reducedMotion={appStill || search.still} start={{ place: search.place, by: search.by }} onChest={onChest} label={WALK_PAGE.title} />
      </WorldFrame>
    </Stage>
  );
}
