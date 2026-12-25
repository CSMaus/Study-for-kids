import { answerOf } from "../example";
import { crateSteps } from "../crates";
import type { Way } from "../steps";

/** how many crates of b: 12 : 3, crates come while the pile has enough for one, and four are filled. exact, up to twelve crates of up to ten */
const CRATES = 12;
const EACH = 10;

export const way: Way = {
  id: "divCrates",
  op: "div",
  rank: 2,
  things: true,
  fits: (ex) => ex.op === "div" && answerOf(ex).rest === 0 && answerOf(ex).value <= CRATES && ex.terms[1] <= EACH,
  steps: (ex, things) => crateSteps(ex, things, "divCrates"),
};
