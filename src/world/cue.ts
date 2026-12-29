/**
 * the call before the building (29.12.2026): after a right answer the place where the new part will stand lights up and gathers sparks, and only then is the part built, so the eyes go from
 * the button to the place in time. here are its times as pure numbers; its drawing is buildCue.ts. the houses, the trainings and the castle share both.
 */

/** the seconds from the right answer to the light (the button lights up first), the seconds the light climbs over the place, and the seconds it goes out while the part grows */
export const CUE_SECONDS = { wait: 0.3, rise: 1.4, fade: 0.6 } as const;
/** how much longer than its own beat a right answer is held when something is built after it, in milliseconds: with the beat, it is the wait and the climb of the light */
export const CUE_HOLD_MS = 800;

/** the light `t` seconds after the answer: how far up the place it has climbed (0 to 1), and how strong it is (0 to 1) */
export function cueAt(t: number): { climb: number; level: number } {
  const { wait, rise, fade } = CUE_SECONDS;
  const a = t - wait;
  if (a <= 0 || a >= rise + fade) return { climb: a <= 0 ? 0 : 1, level: 0 };
  const climb = Math.min(1, a / (rise * 0.75));
  return { climb: climb * climb * (3 - 2 * climb), level: a < rise ? Math.min(1, a / 0.2) : 1 - (a - rise) / fade };
}

/** whether the call is over */
export const cueOver = (t: number): boolean => t >= CUE_SECONDS.wait + CUE_SECONDS.rise + CUE_SECONDS.fade;
