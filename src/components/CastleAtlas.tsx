import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { CastleAtlas as KitAtlas, type AtlasSection } from "@kit/components/castle-atlas";
import type { RoomId } from "@/castle/ids";
import { mapLine, noticeOf } from "@/castle/state/notice";
import type { CastleState } from "@/castle/types";
import { ACTIONS, keyLabel } from "@/game/actions";
import { gameBus } from "@/game/bus";
import { atlasScene } from "@/lib/atlasScene";
import { treesOf } from "@/lib/atlasWorld";
import { whenIdle } from "@/lib/idle";
import { isTouch } from "@/lib/castleGame";
import { useProgress } from "@/components/VillageProgress";

/**
 * the one map of the game: the atlas of the castle (the owner's decisions of 23.12.2026, .local/game-design.md, "Атлас: два вида"), a book of two pages, the castle and the village, the
 * cartographer's parchment by day and the star atlas by night. every way to a map opens this one: the button and the key of the map and a press on
 * the small map of the walk (the pause, its page "map"), the plan of the rooms in the view of a grown-up, the sheet of the openings in development. it reads the state it is given and writes
 * nothing.
 *
 * when `onGo` is given an open room has a beacon (and is a button, by Enter or Space): the page takes the child to its door (the walk) or the camera to it (the view); a shut room never has
 * one. when `onPlace` is given the village has two beacons too (the square and the sandbox): the hero is set down on the square, the sandbox opens its page. what is opened is said once, in the words of the approved file.
 */

/** how long what was opened just now stays on show, in milliseconds */
const NOTICE_FOR = 6000;
/** the keys of the map and Escape: on the open book they shut it by its cover, as the cross does, and the game goes on */
const MAP_KEYS = ACTIONS.filter((a) => (a.id === "map" || a.id === "pause") && a.enabled).flatMap((a) => a.keys.map((k) => k.code));

export type CastleAtlasProps = {
  state: CastleState;
  /** the room the child is in, when the page knows it */
  here?: RoomId | null;
  /** where the hero stands outside, in blocks of the world */
  hero?: { x: number; z: number } | null;
  night?: boolean;
  onGo?: (room: RoomId) => void;
  /** a place of the village the hero is taken to (src/lib/atlasPlaces.ts: "village" for the square, "sandbox") */
  onPlace?: (place: string) => void;
  /** opened by the page, or by its own button (`toggle`) */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** a button of its own opens it: for a panel, where the game does not open it */
  toggle?: boolean;
  /** the section the book opens on, when the page wants another than that of the place the hero is in */
  first?: AtlasSection;
};

const within = (r: { x0: number; x1: number; z0: number; z1: number } | undefined, at: { x: number; z: number }): boolean => !!r && at.x > r.x0 && at.x < r.x1 && at.z > r.z0 && at.z < r.z1;

export function CastleAtlas({ state, here = null, hero = null, night = false, onGo, onPlace, open, onOpenChange, toggle = false, first }: CastleAtlasProps) {
  // the words are read when the atlas is drawn, so a change of the language draws it again
  const { i18n } = useTranslation();
  const progress = useProgress();
  const [inside, setInside] = useState(false);
  const shown = open ?? inside;
  const change = (next: boolean) => (onOpenChange ? onOpenChange(next) : setInside(next));
  const [seen, setSeen] = useState(state);
  const [notice, setNotice] = useState("");
  if (seen !== state) {
    setSeen(state);
    setNotice(noticeOf(seen, state));
  }
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), NOTICE_FOR);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const pressable = !!onGo;
  const places = !!onPlace;
  // the trees of the whole map are placed in an idle moment before the atlas is opened, so the opening does not wait for them
  useEffect(() => whenIdle(() => void treesOf(progress)), [progress]);
  const language = i18n.language;
  // the language is not read here, but the words of the scene are its: a change of it makes the scene again
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const scene = useMemo(() => atlasScene({ state, here, progress, hero, pressable, places }), [state, here, progress, hero, pressable, places, language]);
  // the book opens on the page of the place the hero is in (the page that shows the hero nearest): a room of the castle, the village, the mountain of the dragons (its mine and its cave
  // too); from anywhere else, and where the hero is nowhere, on the whole map
  const section = first ?? (here ? "castle" : scene.village.hero ? "village" : hero && within(scene.world?.wild?.mountain.frame, hero) ? "mountain" : "world");
  return (
    <KitAtlas
      scene={scene}
      night={night}
      open={shown}
      onOpenChange={change}
      toggle={toggle ? mapLine("map.title") : undefined}
      notice={notice}
      onGo={onGo ? (id) => onGo(id as RoomId) : undefined}
      onPlace={onPlace}
      first={section}
      keyLabel={isTouch() ? null : keyLabel("map")}
      onSound={(what) => gameBus.emit({ type: "menu.book", what })}
      closeKeys={MAP_KEYS}
    />
  );
}
