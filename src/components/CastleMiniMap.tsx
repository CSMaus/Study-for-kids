import { useEffect, useRef, useState } from "react";
import { MiniMap, MiniMapInfo, type MiniMapHandle } from "@kit/components/mini-map";
import { roomName } from "@/castle/state/notice";
import { MAP_SPAN, type MapFrame } from "@/castle/walk/minimap";
import type { WalkMap } from "@/castle/walk/WalkView";
import { lineText } from "@/explain/texts";

/**
 * the small map of the walk on the page (docs/story-pack-k2-cas-fix/30-GAME-SCREEN.md, section 4): the round map of the kit with the picture the walk takes from above, and under it the name
 * of the place and where the child is led. the walk tells each frame where the sheet lies and how the arrow is turned (src/castle/walk/minimap.ts); that is handed to the kit's element as it
 * comes, with no drawing of the page. the page is drawn again only when what is written or marked changed: another place, another goal, a picture taken anew.
 */

const hud = (id: string, values?: Record<string, string | number>): string => lineText("castle/hud", id, values);

type Seen = Pick<MapFrame, "place" | "room" | "marks" | "taken" | "ground">;
const NOTHING: Seen = { place: "world", room: null, marks: [], taken: false, ground: null };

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
  const place = seen.place === "world" ? hud(seen.ground ? `place.${seen.ground}` : "place.world") : roomName(seen.place);
  const goal = seen.room === null ? null : seen.room === seen.place ? hud("goal.chest.here") : hud("goal.chest.room", { name: roomName(seen.room) });
  return (
    <MiniMap ref={handle} hidden={!shown && !(large && seen.place === "world")} data-large={large && seen.place === "world" ? "" : undefined} label={hud("map.open")} north={hud("map.north")} night={night} outside={seen.place === "world"} time={hud(night ? "time.night" : "time.day")} span={MAP_SPAN} marks={seen.marks} empty={!seen.taken} onPress={onPress}>
      <MiniMapInfo place={place} goal={goal} />
    </MiniMap>
  );
}
