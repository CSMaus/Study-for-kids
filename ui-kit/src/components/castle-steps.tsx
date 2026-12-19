import * as React from "react";
import { cn } from "../lib/utils";

/**
 * the elements of the panel of the castle (src/components/CastlePanel.tsx). like the pieces in pieces.tsx, each is a plain element with a data-slot name and no styling of its own:
 * the theme sheet writes the look and the layout onto the slot (config/<case>/stage.ts).
 */

/**
 * the panel of the building of the castle inside the panel at the side of the world. `step` and `count` are written as data-step and data-count for the scripts that walk the series:
 * how many items of it are done, and how many it has. what the child reads and presses is the page's own, inside.
 */
export function CastleSteps({ step, count, className, ...props }: React.ComponentProps<"div"> & { step: number; count: number }) {
  return <div data-slot="castle" data-step={step} data-count={count} className={className} {...props} />;
}

/**
 * the row of the buttons that walk the series: an actions row whose buttons are as wide as their words, whichever language the words are in, and that goes onto a second line when they do
 * not all fit (the theme gives the buttons equal shares of one line, which cuts a long word); on a narrow screen (899 px, as the theme's) it stays at the top of the panel while the panel
 * scrolls, so that a map opened under it never takes the buttons away.
 */
export function CastleRow({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="actions"
      data-part="row"
      className={cn("flex-wrap! *:flex-auto! max-[899px]:sticky max-[899px]:top-0 max-[899px]:z-10 max-[899px]:bg-card max-[899px]:py-1", className)}
      {...props}
    />
  );
}

/**
 * a named place in the panel of the castle that another part of the app puts its control in: the switch between the fly-round and the walk (`view`), the controls of the walk (`walk`),
 * the small map of the rooms (`map`). it takes no room while nothing is in it.
 */
export function CastlePlace({ name, className, ...props }: React.ComponentProps<"div"> & { name: string }) {
  return <div data-slot="castle-place" data-place={name} className={className} {...props} />;
}
