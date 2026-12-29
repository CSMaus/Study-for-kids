import * as React from "react";
import "./rune-stones.css";

/**
 * a riddle of the rune gate in the dialogue: the row of its figures with the hollows between them (RuneRow, RuneFigure, RuneHollow), the stones to choose from (RuneTray, RuneStone) and the
 * lamps of the gate (RuneLamps). the kit knows no riddle: it is given texts and what is pressed. a hollow and a stone are never smaller than a finger (44 px). the look is in rune-stones.css.
 */

export function RuneRow({ mood, className, ...props }: React.ComponentProps<"div"> & { mood?: "ask" | "right" | "wrong" }) {
  return <div data-slot="rune" data-part="row" data-mood={mood} role="group" className={className} {...props} />;
}

export function RuneFigure({ className, ...props }: React.ComponentProps<"span">) {
  return <span data-slot="rune" data-part="figure" className={className} {...props} />;
}

/** the place of a sign: empty, with the stone the child put into it, or waiting for the next stone (`active`) */
export function RuneHollow({ active, filled, className, ...props }: React.ComponentProps<"button"> & { active?: boolean; filled?: boolean }) {
  return <button type="button" data-slot="rune" data-part="hollow" data-active={active ? "" : undefined} data-filled={filled ? "" : undefined} className={className} {...props} />;
}

export function RuneTray({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="rune" data-part="tray" role="group" className={className} {...props} />;
}

/** a stone with a sign cut in it, or a wide one with the brackets (`wide`) */
export function RuneStone({ wide, className, ...props }: React.ComponentProps<"button"> & { wide?: boolean }) {
  return <button type="button" data-slot="rune" data-part="stone" data-wide={wide ? "" : undefined} className={className} {...props} />;
}

/** the lamps of the gate: how many there are and how many burn; `label` says it in words */
export function RuneLamps({ all, lit, label }: { all: number; lit: number; label: string }) {
  return (
    <div data-slot="rune" data-part="lamps" role="img" aria-label={label}>
      {Array.from({ length: all }, (_, n) => (
        <span key={n} data-slot="rune" data-part="lamp" data-lit={n < lit ? "" : undefined} />
      ))}
    </div>
  );
}
