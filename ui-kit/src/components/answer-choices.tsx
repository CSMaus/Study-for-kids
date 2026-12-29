import * as React from "react";
import "./answer-choices.css";

/**
 * the answers a child chooses from in a task of a house (the owner's choice of 23.12.2026: a house is built by choosing, not by typing): a row of big buttons, one number each, in the
 * look of the game (the dusk, the beige line and the pink glow of game-look.css). each a plain element with a data-slot and a data-part; the look is in answer-choices.css and the page
 * writes none of it. the row stands in the panel of the task, under the question, so it never covers the house.
 */

/** the row of the answers: a group a reader of the screen names by its label */
export function AnswerChoices({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="answer-choices" data-part="row" role="group" className={className} {...props} />;
}

/**
 * one answer of the row; `state` marks the one the child chose: "right" (gold, with a tick) once it was right, "wrong" (it sways once and dims) for the short while a wrong one
 * is shown before another example comes
 */
export function AnswerChoice({ state, className, ...props }: React.ComponentProps<"button"> & { state?: "right" | "wrong" }) {
  return <button type="button" data-slot="answer-choices" data-part="choice" data-state={state} className={className} {...props} />;
}
