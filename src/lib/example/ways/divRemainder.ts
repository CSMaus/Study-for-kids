import { answerOf } from "../example";
import { crateSteps } from "../crates";
import type { Way } from "../steps";

/** with a remainder: 14 : 3, four crates are filled and two do not fit and glow apart: 14 = 3 × 4 + 2. up to twelve crates of up to ten */
const CRATES = 12;
const EACH = 10;

export const way: Way = {
  id: "divRemainder",
  op: "div",
  rank: 6,
  things: true,
  fits: (ex) => ex.op === "div" && answerOf(ex).rest > 0 && answerOf(ex).value <= CRATES && ex.terms[1] <= EACH,
  steps: (ex, things) => crateSteps(ex, things, "divRemainder"),
};
