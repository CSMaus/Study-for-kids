import { useEffect, useState } from "react";
import { World } from "@/world/World";
import type { RoomId } from "./ids";
import { Library } from "./kit/library";
import { forgetPainted } from "./kit/paint";
import { createRoomStage, type RoomStage } from "./kit/roomStage";
import { loadRoom } from "./rooms/registry";
import type { Layers, ViewName } from "./types";

/**
 * a room of the castle on the page: the world's canvas, with the room as its stage. the room's code is loaded when it is entered, its textures are painted
 * once and held until the page is left, and the stage is drawn by the world's one frame loop. what to show is told by the page: which room, which view of
 * the fly-round, the evening, which layers, and whether the picture is still.
 */

const NO_PICTURE: never[] = [];
const ANISOTROPY = 4;

export type CastleViewProps = {
  room: RoomId;
  view: ViewName;
  evening: boolean;
  layers: Layers;
  /** less motion: nothing moves, everything is shown at once, and the picture is drawn once for each change */
  reducedMotion: boolean;
  /** the camera goes slowly round the room */
  spin?: boolean;
  /** the name of the picture for a screen reader */
  label?: string;
};

export function CastleView({ room, view, evening, layers, reducedMotion, spin = false, label }: CastleViewProps) {
  const [stage, setStage] = useState<RoomStage | null>(null);
  const [shown, setShown] = useState<RoomId | null>(null);

  // the stage is made when the view is, and let go with it
  useEffect(() => {
    let gone = false;
    const lib = new Library(ANISOTROPY);
    const made = createRoomStage(lib);
    // handed to the page after the effect has run, not within it: a view that is let go of at once never shows it
    Promise.resolve().then(() => {
      if (!gone) setStage(made);
    });
    return () => {
      gone = true;
      made.dispose();
      lib.dispose();
      // the painted textures are held until the page of the castle is left
      forgetPainted();
      setStage(null);
      setShown(null);
    };
  }, []);

  // a room is brought in when asked for, and the stage shows it
  useEffect(() => {
    if (!stage) return;
    let gone = false;
    loadRoom(room).then((module) => {
      if (gone) return;
      stage.show(module);
      setShown(room);
    });
    return () => {
      gone = true;
    };
  }, [stage, room]);

  const ready = stage !== null && shown === room;
  useEffect(() => {
    if (ready) stage.goTo(view, !reducedMotion);
  }, [ready, stage, view, reducedMotion]);
  useEffect(() => {
    if (ready) stage.setLayers(layers, !reducedMotion);
  }, [ready, stage, layers, reducedMotion]);
  useEffect(() => {
    if (ready) stage.setSpin(spin);
  }, [ready, stage, spin]);

  if (!stage) return null;
  return <World picture={NO_PICTURE} camera="lesson" night={evening} reducedMotion={reducedMotion} stage={stage} animals="lineup" label={label} />;
}
