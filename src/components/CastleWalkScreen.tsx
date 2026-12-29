import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { CameraMode } from "@/castle/walk/camera";
import { WalkView, type WalkOverlay, type WalkViewProps } from "@/castle/walk/WalkView";
import type { WalkEvent, WalkHeard } from "@/castle/walk/walker";
import type { TravelEvent } from "@/world/travel/link";
import { isPlaying } from "@/game/machine";
import { changeSetting, isTouch, useGameHold, useGameSnapshot } from "@/lib/castleGame";
import { heroLookOf } from "@/lib/heroLook";
import { CastleGroundTitle, CastleMiniMap } from "./CastleMiniMap";
import { CastleVillagerSay } from "./CastleVillagerSay";
import { CastleWalkCover, CastleWalkFog, CastleWalkGo, CastleWalkJump, CastleWalkMark, CastleWalkPad, CastleWalkSay, CastleWalkStick, CastleWalkSurface } from "./CastleWalkPad";

/**
 * the walk through the castle with its controls: the picture of the walk (src/castle/walk/WalkView.tsx), and over it the places the child presses and the keys it is heard by, the circle under the
 * thumb, the button of the jump, the light frame of what can be touched, the line that is said, the buttons over the picture, the fog of the door. it is the one piece a page puts in the place of
 * the fly-round to walk, and is loaded when the walk is entered.
 *
 * on the page of the game (the page gives it the game, `GameContext`) the controls lead the child only while the game says so (not under a menu), the look is turned by the setting of its
 * sensitivity, the view (behind the hero or in its head) is the setting "camera", which the key of the view changes too, and the walk tells the game what it needs of it: where the child is, how
 * to stand it up, that it sat down or stood up, and each step, jump and landing of the hero (on the bus, for the sound). a page with no game (a page of development) walks as before.
 */

/** whether it is night in the walk, for the mark of the time on the small map (the controls are made by the walk, which hands them only its own things) */
const NightContext = createContext(false);

const viewOf = (value: unknown): CameraMode => (value === "third" ? "third" : "first");

function Overlay(o: WalkOverlay) {
  const hold = useGameHold();
  const snap = useGameSnapshot(hold?.game);
  const playing = snap ? isPlaying(snap.state) : true;
  const sensitivity = snap && typeof snap.settings.sensitivity === "number" ? snap.settings.sensitivity : 1;
  const { pose, here, onStand, sitting, controls } = o;
  // the view: the setting of the game; on a page with no game, kept here
  const [own, setOwn] = useState<CameraMode>("first");
  const view = snap ? viewOf(snap.settings.camera) : own;

  useEffect(() => {
    controls.view(view);
  }, [controls, view]);

  /* the key of the view changes the same value the setting does */
  const onView = useCallback(() => {
    const next: CameraMode = view === "third" ? "first" : "third";
    if (hold) changeSetting(hold.game, "camera", next);
    else setOwn(next);
  }, [hold, view]);

  /* a press on the small map opens the large one: the pause, on its page of the map. a page with no game has no large map */
  const night = useContext(NightContext);
  const onMap = useCallback(() => {
    if (!hold) return;
    hold.game.send({ type: "pause" });
    hold.game.send({ type: "open", page: "map" });
  }, [hold]);

  /* the game is given the ways into the walk it needs, and they are taken back when the walk goes */
  useEffect(() => {
    if (!hold) return;
    hold.port.attach({ pose, here, stand: onStand });
    return () => hold.port.detach();
  }, [hold, pose, here, onStand]);

  /* the child sat down or stood up: the game is in an action or out of it, and whoever listens is told */
  useEffect(() => {
    if (!hold) return;
    hold.game.send({ type: "act", on: sitting });
    if (sitting) hold.game.bus.emit({ type: "action", what: "sit" });
    return () => {
      if (sitting) hold.game.bus.emit({ type: "action", what: "stand" });
    };
  }, [hold, sitting]);

  return (
    <>
      <CastleWalkSurface control={o.controls} onTap={o.onTap} label={o.label} onPointer={o.onPointer} active={playing} sensitivity={sensitivity} inGame={hold !== null} onAct={o.onAct} onView={onView} />
      <CastleWalkMark mark={o.mark} />
      {/* under the menu's page of the map the same map is shown large, when the hero is outside the castle: the map of the world. while a passage of cubes goes, what lies over the picture is away */}
      <CastleMiniMap map={o.map} night={night} shown={playing && !o.travel} onPress={onMap} />
      <CastleGroundTitle map={o.map} shown={playing && !o.travel} />
      {/* while the hero sits it does not walk and does not jump: the circle and the button of the jump are away (X10) */}
      {sitting || o.travel ? null : <CastleWalkStick control={o.controls} />}
      {sitting || o.travel ? null : <CastleWalkJump control={o.controls} />}
      <CastleVillagerSay shown={playing && !o.travel} />
      <CastleWalkSay id={o.said} />
      {/* at the castle's entrance and at the statuette of the dragon the key of action takes the hero on: the line of the key says so, as at a sign on a post */}
      {playing ? <CastleWalkGo id={o.go} keyed={!isTouch()} onAct={o.onAct} /> : null}
      {o.travel ? null : <CastleWalkPad sitting={o.sitting} canSit={o.canSit} canOpen={o.canOpen} onSit={o.onSit} onStand={o.onStand} onOpen={o.onOpen} act={o.act} keyed={hold !== null && !isTouch()} />}
      {/* a door fogs the screen; a long passage covers it with the dusk of the loading screen */}
      <CastleWalkFog thick={o.thick && !o.cover} still={o.still} />
      <CastleWalkCover shown={o.thick && o.cover} still={o.still} />
    </>
  );
}

export function CastleWalkScreen(props: Omit<WalkViewProps, "overlay" | "onEvent" | "onHeard" | "onTravel">) {
  const hold = useGameHold();
  // how the hero looks is the game's (the editor of the hero); a page with no game shows the hero as it always was
  const chosen = useGameSnapshot(hold?.game)?.look;
  const look = useMemo(() => (chosen ? heroLookOf(chosen) : undefined), [chosen]);
  /* what the hero did that is heard: said on the bus of the game (the walk itself knows nothing of the game) */
  const onEvent = useCallback(
    (e: WalkEvent) => {
      if (!hold) return;
      // a step in the water says so (the walk knows it), the rest is found by the sound from what is underfoot
      const wet = e.surface === "water" ? { surface: "water" } : {};
      if (e.type === "step") hold.game.bus.emit({ type: "step", place: e.place, x: e.x, z: e.z, floor: e.floor, run: e.run, ...wet });
      else hold.game.bus.emit({ type: e.type, place: e.place, x: e.x, z: e.z, floor: e.floor, ...wet });
    },
    [hold],
  );
  /* where the hero is and which way it faces, a door of a house opened or shut, a sealed door: said on the bus for the sound */
  const onHeard = useCallback(
    (e: WalkHeard) => {
      if (!hold) return;
      if (e.type === "ear") hold.game.bus.emit(e);
      // the old stump by the river (its breath, its rootlets, its mushrooms): the sound takes its file by the name of what happened
      else if (e.type === "stump") hold.game.bus.emit({ type: "stump", what: e.what, ...(e.n === undefined ? {} : { n: e.n }), ...(e.near === undefined ? {} : { near: e.near }) });
      // the boards of the bridge in the hall of the burrow
      else if (e.type === "plank") hold.game.bus.emit({ type: "plank", what: e.what, ...(e.n === undefined ? {} : { n: e.n }) });
      // a cat or a rabbit was stroked, a heart rose over it
      else if (e.type === "pet") hold.game.bus.emit({ type: "pet", what: e.what });
      else hold.game.bus.emit({ type: "door", id: e.id, ...(e.closed ? { closed: true } : {}), ...(e.sealed ? { sealed: true } : {}) });
    },
    [hold],
  );
  /* the passage of cubes, said on the bus for its sounds: the crumble, the crackle of the blocks that tear off, the whirl, the clicks of those that land, the chime */
  const onTravel = useCallback(
    (e: TravelEvent) => {
      hold?.game.bus.emit({ type: "travel", what: e.what, n: e.n, step: e.step, pan: e.pan });
    },
    [hold],
  );
  return (
    <NightContext.Provider value={props.night}>
      <WalkView overlay={Overlay} onEvent={onEvent} onHeard={onHeard} onTravel={onTravel} look={look} {...props} />
    </NightContext.Provider>
  );
}
