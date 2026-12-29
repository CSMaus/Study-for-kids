import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/lib/motion";
import { CUE_HOLD_MS } from "@/world/cue";

/**
 * the beat of an answer (28.12.2026: the house was built before the child had looked up from the button, and 30 seemed to be taken for 5 · 7). the child presses a number: it
 * lights up under the finger at once, right or wrong, and the example it answered stays on the screen. only after the beat is the answer applied: the house builds, is mended or
 * chipped, and the example changes. so the eyes have the time to go from the button to the picture, and what the child is told never stands by an example it did not answer.
 *
 * a pause of showing, never a limit of time on the answer: nothing counts down while the child thinks. the one way every place that answers by buttons holds its answer: a step of
 * a training or a house (useLessonRunner), a story of the castle (CastleTask) and the sandbox's "solve it yourself" (Sandbox)
 */

/**
 * how long the beat lasts, in milliseconds: after a right answer, after a wrong one, and at most when the page shows less motion; and how much longer a right answer is held when
 * something is built after it, while its place lights up (src/world/cue.ts). a test of a page sets them to 0 (no beat)
 */
export const BEAT = { right: 900, wrong: 700, reduced: 400, build: CUE_HOLD_MS };

/** the number pressed, as its text, and whether it was right: shown on its button while the beat lasts */
export type Picked = { readonly input: string; readonly right: boolean };

/** the length of the beat of an answer; `builds`: something is built after it */
export function beatMs(right: boolean, reduced: boolean, builds = false): number {
  const full = right ? BEAT.right + (builds ? BEAT.build : 0) : BEAT.wrong;
  return reduced ? Math.min(full, BEAT.reduced) : full;
}

export type AnswerBeat = {
  /** the answer held now, or null */
  readonly picked: Picked | null;
  /** holds an answer for its beat and then applies it; false, and nothing held, while another answer is held (a second press does not count) */
  readonly hold: (input: string, right: boolean, apply: () => void, builds?: boolean) => boolean;
  /** whether an answer is held */
  readonly busy: () => boolean;
  /** the answer held is let go and never applied (the occasion is begun afresh or left by the child's own button) */
  readonly drop: () => void;
};

export function useAnswerBeat(): AnswerBeat {
  const reduced = useReducedMotion();
  const [picked, setPicked] = useState<Picked | null>(null);
  const held = useRef<{ timer: ReturnType<typeof setTimeout>; apply: () => void } | null>(null);

  // the page is left while an answer is held (another route, the tab closed): the answer is applied at once, nothing is lost
  useEffect(() => {
    const settle = () => {
      const now = held.current;
      if (!now) return;
      held.current = null;
      clearTimeout(now.timer);
      setPicked(null);
      now.apply();
    };
    window.addEventListener("pagehide", settle);
    return () => {
      window.removeEventListener("pagehide", settle);
      settle();
    };
  }, []);

  return {
    picked,
    busy: () => held.current !== null,
    drop: () => {
      const now = held.current;
      if (!now) return;
      held.current = null;
      clearTimeout(now.timer);
      setPicked(null);
    },
    hold: (input, right, apply, builds = false) => {
      if (held.current) return false;
      const ms = beatMs(right, reduced, builds);
      if (ms <= 0) {
        apply();
        return true;
      }
      setPicked({ input, right });
      const timer = setTimeout(() => {
        held.current = null;
        setPicked(null);
        apply();
      }, ms);
      held.current = { timer, apply };
      return true;
    },
  };
}
