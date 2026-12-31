import { useEffect, useRef, useState } from "react";
import { moveBubble } from "@kit/components/bubble";
import { WalkPad } from "@kit/components/walk-pad";
import { lineText } from "@/explain/texts";
import { onTalk, type Talk } from "@/world/talk";

/** what a villager says, in a cloud over its head: the walk tells the line and the place on every frame (src/world/talk.ts); the page is drawn again only when the line changes */
export function CastleVillagerSay({ shown }: { shown: boolean }) {
  const [said, setSaid] = useState<Talk | null>(null);
  const cloud = useRef<HTMLDivElement>(null);
  useEffect(
    () =>
      onTalk((talk) => {
        setSaid((now) => (now?.line === talk?.line ? now : talk));
        if (talk && cloud.current) moveBubble(cloud.current, talk.x, talk.y);
      }),
    [],
  );
  return said && shown ? (
    <WalkPad part="bubble" role="status" data-game="villager.say" x={said.x} y={said.y} ref={cloud}>
      {lineText("castle/walk", `walk.${said.line}`)}
    </WalkPad>
  ) : null;
}
