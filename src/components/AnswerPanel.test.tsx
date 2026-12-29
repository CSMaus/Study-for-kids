import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AnswerPanel } from "@/components/AnswerPanel";
import i18n from "@/i18n";
import type { Picked } from "@/lib/answerBeat";

const CHOICES = [28, 30, 35, 36];

/** the answer panel while an answer is held for its beat (src/lib/answerBeat.ts): the number pressed is marked, and nothing else can be pressed */
function panel(picked: Picked | null) {
  const onChoose = vi.fn();
  const onHint = vi.fn();
  const { container } = render(
    <AnswerPanel
      choices={CHOICES}
      solved={false}
      autoFocus={false}
      onChoose={onChoose}
      next={{ label: i18n.t("task.next"), onClick: () => {}, data: { "data-task": "next" } }}
      hintLabel={i18n.t("task.hint")}
      onHint={onHint}
      feedback=""
      good={false}
      hintLevel={0}
      hint={null}
      picked={picked}
    />,
  );
  const button = (n: number) => container.querySelector<HTMLButtonElement>(`[data-choice="${n}"]`)!;
  const hint = () => container.querySelector<HTMLButtonElement>('[data-task="hint"]')!;
  return { onChoose, onHint, button, hint };
}

describe("The answer panel in the beat of an answer", () => {
  it("with no answer held every number and the hint can be pressed, and none is marked", () => {
    const { onChoose, button, hint } = panel(null);
    expect(CHOICES.map((n) => button(n).disabled)).toEqual([false, false, false, false]);
    expect(CHOICES.map((n) => button(n).dataset.state)).toEqual([undefined, undefined, undefined, undefined]);
    fireEvent.click(button(30));
    expect(onChoose).toHaveBeenCalledWith("30");
    expect(hint().disabled).toBe(false);
  });

  it("a right answer held: its button is marked right, and no number nor the hint takes a press", () => {
    const { onChoose, onHint, button, hint } = panel({ input: "30", right: true });
    expect(CHOICES.map((n) => button(n).dataset.state)).toEqual([undefined, "right", undefined, undefined]);
    expect(CHOICES.map((n) => button(n).disabled)).toEqual([true, true, true, true]);
    for (const n of CHOICES) fireEvent.click(button(n));
    fireEvent.click(hint());
    expect(hint().disabled).toBe(true);
    expect(onChoose).not.toHaveBeenCalled();
    expect(onHint).not.toHaveBeenCalled();
  });

  it("a wrong answer held: its button is marked wrong, and no other", () => {
    const { button } = panel({ input: "35", right: false });
    expect(CHOICES.map((n) => button(n).dataset.state)).toEqual([undefined, undefined, "wrong", undefined]);
    expect(CHOICES.map((n) => button(n).disabled)).toEqual([true, true, true, true]);
  });
});
