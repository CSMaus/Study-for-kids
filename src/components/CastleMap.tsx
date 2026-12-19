import { useEffect, useMemo, useState } from "react";
import type { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { CastleMap as KitMap } from "@kit/components/castle-map";
import { CHEST_MARK, CHEST_MARK_HARD } from "@/castle/palette";
import { ROOM_DATA } from "@/castle/rooms/registry";
import { MAP_COLUMNS, MAP_PLACES, MAP_ROWS, centreOf, linksOf, mapOf } from "@/castle/state/map";
import { MAP_FILL, MAP_INK, MAP_LINE, MAP_STAR } from "@/castle/state/palette";
import { mapLine as say, noticeOf, roomName } from "@/castle/state/notice";
import type { CastleState } from "@/castle/types";
import type { RoomId } from "@/castle/ids";
import { cssOf } from "@/world/palette";

/**
 * the small map of the castle in the panel of the page: the rooms that are built, shut or open, with a diamond over a chest that is not opened (red when it is a hard one), a ring where it is
 * open, and a star where the finds are found; the room the child is in is marked. it opens from a small panel into a larger one with the names. it reads the state it is given and writes nothing.
 * when `onGo` is given an open room is a button, pressed by the mouse, a finger, Enter or Space: the page takes the camera to the room in the fly-round and the child to its door inside in the
 * walk; a shut room is never a button, and with no `onGo` the map only shows. what is opened is said once under the title, in the words of the approved file.
 */

/** a room as the kit draws it */
type Drawn = ComponentProps<typeof KitMap>["rooms"][number];

/** how long what was opened just now stays under the title, in milliseconds */
const NOTICE_FOR = 6000;

const COLOURS = { line: cssOf(MAP_LINE), ink: cssOf(MAP_INK), chest: cssOf(CHEST_MARK), hard: cssOf(CHEST_MARK_HARD), star: cssOf(MAP_STAR) };

const CENTRES = Object.fromEntries(MAP_PLACES.map((place) => [place.room, centreOf(place)]));

/** whether the chest of a room is a hard one, by the data of the room */
const isHard = (room: RoomId): boolean => ROOM_DATA[room]?.chests.some((chest) => chest.hard) ?? false;

/** what a room is in words: its name, whether the child is in it, shut or open, the chest and the finds */
function spokenOf(room: ReturnType<typeof mapOf>[number]): string {
  const chest = room.chest === "shut" ? say("map.chest") : room.chest === "hard" ? say("map.chestHard") : room.chest === "done" ? say("map.chestOpen") : "";
  return [roomName(room.room), room.here ? say("map.here") : "", room.status === "locked" ? say("map.locked") : say("map.open"), chest, room.found ? say("map.finds") : ""].filter(Boolean).join(". ");
}

export type CastleMapProps = {
  state: CastleState;
  /** the room the child is in, when the page knows it */
  here?: RoomId | null;
  /** given in both views: an open room can be pressed to go there */
  onGo?: (room: RoomId) => void;
  /** opened by the page, or left to the map */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export function CastleMap({ state, here = null, onGo, open, onOpenChange }: CastleMapProps) {
  // the words are read when the map is drawn, so a change of the language draws it again
  useTranslation();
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

  const rooms = useMemo(() => mapOf(state, here, isHard), [state, here]);
  const drawn: Drawn[] = rooms.map((room) => ({
    id: room.room,
    label: roomName(room.room),
    spoken: spokenOf(room),
    col: room.col,
    span: room.span,
    row: room.row,
    shape: room.form,
    locked: room.status === "locked",
    fill: cssOf(MAP_FILL[room.room]),
    chest: room.chest,
    found: room.found,
    here: room.here,
    pressable: room.status === "open",
  }));
  return (
    <KitMap
      title={say("map.title")}
      open={shown}
      onOpenChange={change}
      columns={MAP_COLUMNS}
      rows={MAP_ROWS}
      rooms={drawn}
      links={linksOf(rooms).map((link) => ({ id: link.door, from: link.from, to: link.to }))}
      centres={CENTRES}
      colours={COLOURS}
      keys={[
        { id: "here", text: say("map.here") },
        { id: "locked", text: say("map.locked") },
        { id: "chest", text: say("map.chest") },
        { id: "done", text: say("map.chestOpen") },
        { id: "finds", text: say("map.finds") },
      ]}
      empty={say("map.empty")}
      notice={notice}
      onGo={onGo ? (id) => onGo(id as RoomId) : undefined}
    />
  );
}
