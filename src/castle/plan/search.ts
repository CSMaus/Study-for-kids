import { STEPS } from "./plan";

/**
 * what the page of the castle takes from its address. the child's page needs none of it; the rest is for the owner's view and for the scripts that walk it, and is read only in
 * development (the page says which): `view` opens the view without the question at the door, `steps` is the number of steps, `at` how many items of the series are done at the
 * start, `night` the night, `still` less motion for this page, `dragon` where the dragon sits once it is built. any address gives a page: what is not one of the known values is dropped.
 */

export type CastleSearch = { steps?: number; at?: number; view?: true; night?: true; still?: true; dragon?: "nest" | "meadow" };

const flag = (value: unknown): boolean => value === true || value === "true" || value === "1" || value === 1;
const whole = (value: unknown): number | undefined => {
  const n = Number(value);
  return value !== undefined && value !== "" && Number.isInteger(n) && n >= 0 ? n : undefined;
};

export function castleSearch(search: Record<string, unknown>): CastleSearch {
  const steps = whole(search.steps);
  const at = whole(search.at);
  return {
    ...(steps !== undefined && steps >= STEPS.least && steps <= STEPS.most ? { steps } : {}),
    ...(at !== undefined ? { at } : {}),
    ...(flag(search.view) ? { view: true as const } : {}),
    ...(flag(search.night) ? { night: true as const } : {}),
    ...(flag(search.still) ? { still: true as const } : {}),
    ...(search.dragon === "nest" || search.dragon === "meadow" ? { dragon: search.dragon } : {}),
  };
}
