import { WalkView, type WalkOverlay, type WalkViewProps } from "@/castle/walk/WalkView";
import { CastleWalkFog, CastleWalkMark, CastleWalkPad, CastleWalkSay, CastleWalkStick, CastleWalkSurface } from "./CastleWalkPad";

/**
 * the walk through the castle with its controls: the picture of the walk (src/castle/walk/WalkView.tsx), and over it the places the child presses and the keys it is heard by, the circle under the
 * thumb, the light frame of what can be touched, the line that is said, the buttons of the panel, the fog of the door. it is the one piece a page puts in the place of the fly-round to walk, and is
 * loaded when the walk is entered.
 */

function overlay(o: WalkOverlay) {
  return (
    <>
      <CastleWalkSurface control={o.controls} onTap={o.onTap} label={o.label} onPointer={o.onPointer} />
      <CastleWalkMark mark={o.mark} />
      <CastleWalkStick control={o.controls} />
      <CastleWalkSay id={o.said} />
      <CastleWalkPad sitting={o.sitting} canSit={o.canSit} canOpen={o.canOpen} onSit={o.onSit} onStand={o.onStand} onOpen={o.onOpen} />
      <CastleWalkFog thick={o.thick} still={o.still} />
    </>
  );
}

export function CastleWalkScreen(props: Omit<WalkViewProps, "overlay">) {
  return <WalkView overlay={overlay} {...props} />;
}
