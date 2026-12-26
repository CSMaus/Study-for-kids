/**
 * the middle of the passage through the atlas (owner, 26.12.2026: «торнадо определенно лучше чем портал!! но делай оба!! я буду выбирать в игре в меню способ!!»): the tornado or the
 * portal. the falling apart and the putting together are the same for both. the settings of the game set it; `?travel=portal` or `?travel=tornado` in the address sets it for the checks.
 */
export type TravelStyle = "tornado" | "portal";

/** the middle a player who chose none sees: the tornado (the owner's first choice; good enough for the prototype, the rest to be gone over frame by frame) */
export const TRAVEL_DEFAULT: TravelStyle = "tornado";

let style: TravelStyle = TRAVEL_DEFAULT;

export const setTravelStyle = (s: TravelStyle): void => {
  style = s;
};

export const travelStyle = (): TravelStyle => {
  if (typeof window !== "undefined") {
    const asked = new URLSearchParams(window.location.search).get("travel");
    if (asked === "portal" || asked === "tornado") return asked;
  }
  return style;
};
