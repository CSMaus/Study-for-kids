/**
 * the places of the castle a task may open, by group, in the order the castle is built and opened (src/castle/plan/series.ts). the names are those of the castle's own lists
 * (src/castle/ids.ts and `taskKey` in src/castle/plan/plan.ts); they are written out here because a topic may not import the castle, and a test of the shell holds the two together
 * (src/lib/castleTasks.test.ts).
 *
 * a step of the building may join several stages (the owner's view has a field for the number of steps); such a step is opened by the task of the first of its stages that has one.
 */

/** the twenty stages of the building */
export const BUILDING = [
  "moat",
  "wall-front",
  "walls",
  "towers-front",
  "towers-back",
  "gate-towers",
  "hall-walls",
  "hall-roof",
  "vestibule",
  "tower-bedroom",
  "tower-music",
  "passages",
  "kitchen",
  "library",
  "dragon-shaft",
  "dragon-top",
  "yard",
  "gates",
  "lights",
  "dragon",
] as const;

/** the three annexes that come after the building */
export const ANNEXES = ["annex:gardens", "annex:greenhouse", "annex:tower"] as const;

/** the two sealed doors of the vestibule */
export const DOORS = ["door:niche-west", "door:niche-east"] as const;

/** the chests of the rooms; what is found in a chest comes after it with no task (a find is a gift, and its step is opened by the button) */
export const CHESTS = ["chest:throne", "chest:bedroom", "chest:music", "chest:library", "chest:kitchen", "chest:greenhouse", "chest:tower"] as const;

/** the groups by name, for the tests and the documents */
export const GROUPS = { building: BUILDING, annexes: ANNEXES, doors: DOORS, chests: CHESTS } as const;

/** every place a task may be put to, in order */
export const PLACES: readonly string[] = [...BUILDING, ...ANNEXES, ...DOORS, ...CHESTS];
