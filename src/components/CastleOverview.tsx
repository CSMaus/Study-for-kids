import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@kit/index";
import { CastleFoot, CastleRooms, CastleSides } from "@kit/components/castle-view";
import { GameBar, GameRound, GameToast } from "@kit/components/game-menu";
import { keyLabel } from "@/game/actions";
import { isTouch } from "@/lib/castleGame";
import type { RoomId } from "@/castle/ids";
import { mapOf, openRooms, roomBeside } from "@/castle/state/map";
import { roomName } from "@/castle/state/notice";
import type { CastleState } from "@/castle/types";
import { isHard, spokenOf } from "@/lib/castleRooms";
import { lineText } from "@/explain/texts";

/**
 * what lies over the picture of the view of the castle: the way back, the two buttons that choose the side (the castle from outside, a room from inside), the way into the game, and, inside,
 * the strip of the rooms. the rooms are the ones the map shows for the state, read from the same data (castle/state/map.ts): a shut room is seen shut and is not pressed. it keeps nothing:
 * the page tells it where the view is and is told what was pressed.
 */

const say = (id: string): string => lineText("castle/game", id);

export type CastleOverviewProps = {
  state: CastleState;
  /** the room that is seen from inside, or null: the castle from outside */
  inside: RoomId | null;
  /** the view of a grown-up: it has the way back to the child's own */
  owner: boolean;
  /** the line that says a press builds is shown (no task is open) */
  hint?: boolean;
  /** to the menu, as Escape goes */
  onBack: () => void;
  /** the side that was pressed */
  onSide: (side: "outside" | "inside") => void;
  onRoom: (room: RoomId) => void;
  onPlay: () => void;
  onChild: () => void;
};

export function CastleOverview({ state, inside, owner, hint = false, onBack, onSide, onRoom, onPlay, onChild }: CastleOverviewProps) {
  // the words are read when it is drawn, so a change of the language draws it again
  useTranslation();
  const rooms = useMemo(() => mapOf(state, inside, isHard), [state, inside]);
  const none = openRooms(rooms).length === 0;
  const before = roomBeside(rooms, inside, -1);
  const after = roomBeside(rooms, inside, 1);
  return (
    <>
      <GameBar>
        {/* the way to the menu is the same round button with the icon as in the walk */}
        <GameRound data-castle="leave" icon="menu" keyLabel={isTouch() ? null : keyLabel("pause")} aria-label={say("overview.menu")} onClick={onBack} />
        <CastleSides
          label={say("start.overview")}
          value={inside ? "inside" : "outside"}
          onChange={(id) => onSide(id === "inside" ? "inside" : "outside")}
          sides={[
            { id: "outside", label: say("overview.outside") },
            { id: "inside", label: say("overview.inside"), disabled: none },
          ]}
        />
        <Button data-castle="walk" onClick={onPlay}>
          {say("overview.play")}
        </Button>
        {owner ? (
          <Button variant="outline" data-castle="child" onClick={onChild}>
            {say("overview.child")}
          </Button>
        ) : null}
      </GameBar>
      {/* what the view from above is for besides looking: a press on a site or on the castle builds it */}
      {!inside && !owner && hint ? <GameToast data-game="overview.hint">{isTouch() ? say("overview.hint") : `${say("overview.hint")}. ${keyLabel("bare")}: ${say("overview.bare")}`}</GameToast> : null}
      {inside ? (
        // the strip stands in the foot of the picture, along its lower edge: with no foot round it it has no place of its own and is not seen
        <CastleFoot>
        <CastleRooms
          label={say("overview.rooms")}
          rooms={rooms.map((room) => ({ id: room.room, label: roomName(room.room), spoken: spokenOf(room), locked: room.status === "locked", current: room.here }))}
          prev={{ label: say("overview.prev"), disabled: before === null, onClick: () => before && onRoom(before) }}
          next={{ label: say("overview.next"), disabled: after === null, onClick: () => after && onRoom(after) }}
          onGo={(id) => onRoom(id as RoomId)}
        />
        </CastleFoot>
      ) : null}
    </>
  );
}
