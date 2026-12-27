import { useEffect, useState } from "react";
import { DebugPlate as Plate } from "@kit/components/debug-plate";
import { debugLines, startDebug, subscribeDebug } from "@/lib/debugProbe";

/**
 * the plate of diagnostics over every page (`?debug=1`, src/lib/debugAsked.ts): shut until it is pressed, so the game under it is played as always; open, its lines are read again
 * every second and after every press. it is brought only when it was asked for (the shell brings this file lazily), and it listens from the moment it is brought.
 */
startDebug();

export function DebugPlate() {
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  useEffect(() => {
    if (!open) return;
    // while some of the text is selected (to copy it) the lines stand still: a new reading would take the selection away
    const read = () => {
      if (!window.getSelection()?.toString()) setLines(debugLines());
    };
    read();
    const stop = subscribeDebug(read);
    const timer = window.setInterval(read, 1000);
    return () => {
      stop();
      window.clearInterval(timer);
    };
  }, [open]);
  return <Plate data-game="debug" lines={lines} open={open} onOpen={setOpen} />;
}
