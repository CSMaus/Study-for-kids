import { useEffect, useRef, useState } from "react";
import { GameToast } from "@kit/components/game-menu";
import { MiniMap, MiniMapInfo, type MiniMapHandle } from "@kit/components/mini-map";
import { CAVE, isBurrow } from "@/castle/burrow/ids";
import { roomName } from "@/castle/state/notice";
import type { GroundName } from "@/castle/walk/place";
import { MAP_SPAN, type MapFrame } from "@/castle/walk/minimap";
import type { WalkMap } from "@/castle/walk/WalkView";
import { lineText } from "@/explain/texts";
import { onSight, type Sighted } from "@/world/sighted";

/**
 * the small map of the walk on the page (docs/story-pack-k2-cas-fix/30-GAME-SCREEN.md, section 4): the round map of the kit with the picture the walk takes from above, and under it the name
 * of the place and where the child is led. the walk tells each frame where the sheet lies and how the arrow is turned (src/castle/walk/minimap.ts); that is handed to the kit's element as it
 * comes, with no drawing of the page. the page is drawn again only when what is written or marked changed: another place, another goal, a picture taken anew.
 */

const hud = (id: string, values?: Record<string, string | number>): string => lineText("castle/hud", id, values);

type Seen = Pick<MapFrame, "place" | "room" | "marks" | "taken" | "ground">;
const NOTHING: Seen = { place: "world", room: null, marks: [], taken: false, ground: null };

/** the grounds whose name is shown over the walk as a title when the hero first comes into them in a walk, and how long the title stays, in milliseconds */
const TITLED: readonly GroundName[] = ["camp", "dragons"];
const TITLE_STAYS = 3200;

/**
 * the name of a place as a title over the walk, as a game greets one who comes into a new place (docs/KIDS-TRAINING.md, 1.2): the first time in a walk that the hero is on a ground of
 * `TITLED`, its name is shown for a while. the camera does not move for it
 */
export function CastleGroundTitle({ map, shown }: { map: WalkMap; shown: boolean }) {
  const [title, setTitle] = useState<GroundName | Sighted | null>(null);
  const greeted = useRef(new Set<GroundName | Sighted>());

  // a great beast of the sea is named the same way, the first time it is seen near in a walk
  useEffect(
    () =>
      onSight((beast) => {
        if (!shown || greeted.current.has(beast)) return;
        greeted.current.add(beast);
        setTitle(beast);
      }),
    [shown],
  );

  useEffect(
    () =>
      map.watch((f) => {
        const ground = f.place === "world" ? f.ground : null;
        if (!ground || !TITLED.includes(ground) || greeted.current.has(ground)) return;
        greeted.current.add(ground);
        setTitle(ground);
      }),
    [map],
  );

  useEffect(() => {
    if (!title) return;
    const timer = window.setTimeout(() => setTitle(null), TITLE_STAYS);
    return () => window.clearTimeout(timer);
  }, [title]);

  return title && shown ? (
    <GameToast data-game="place.title" data-kind="title" data-ground={title} role="status">
      {hud(`place.${title}`)}
    </GameToast>
  ) : null;
}

export function CastleMiniMap({ map, night, shown, large = false, onPress }: { map: WalkMap; night: boolean; shown: boolean; /** the menu's page of the map is open: outside the castle this map is shown large */ large?: boolean; onPress: () => void }) {
  const handle = useRef<MiniMapHandle>(null);
  const [seen, setSeen] = useState<Seen>(NOTHING);
  const told = useRef<Seen>(NOTHING);

  useEffect(() => {
    map.attach(handle.current?.canvas ?? null);
    const stop = map.watch((f) => {
      handle.current?.move({ x: f.x, y: f.y, turn: f.turn, goal: f.goal });
      const was = told.current;
      if (was.place === f.place && was.room === f.room && was.marks === f.marks && was.taken === f.taken && was.ground === f.ground) return;
      told.current = { place: f.place, room: f.room, marks: f.marks, taken: f.taken, ground: f.ground };
      setSeen(told.current);
    });
    return () => {
      stop();
      map.attach(null);
    };
  }, [map]);

  // outside, the ground that has a name of its own is named (the village, the sandbox, the river); the rest of the outside is the castle's
  // (a place of the burrow under the old stump is no room of the castle: it has the burrow's name)
  const place = seen.place === "world" ? hud(seen.ground ? `place.${seen.ground}` : "place.world") : isBurrow(seen.place) ? lineText("castle/walk", seen.place === CAVE ? "walk.ground.cave" : "walk.ground.burrow") : roomName(seen.place);
  const goal = seen.room === null ? null : seen.room === seen.place ? hud("goal.chest.here") : hud("goal.chest.room", { name: roomName(seen.room) });
  return (
    <MiniMap ref={handle} hidden={!shown && !(large && seen.place === "world")} data-large={large && seen.place === "world" ? "" : undefined} label={hud("map.open")} north={hud("map.north")} night={night} outside={seen.place === "world"} time={hud(night ? "time.night" : "time.day")} span={MAP_SPAN} marks={seen.marks} empty={!seen.taken} onPress={onPress}>
      <MiniMapInfo place={place} goal={goal} />
    </MiniMap>
  );
}
