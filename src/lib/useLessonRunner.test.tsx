import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gameBus } from "@/game/bus";
import { entryText, fillEntry, holds } from "@/lessons/engine";
import type { StepView } from "@/lessons/engine";
import { HOUSES, TOPICS } from "@/lessons/topics";
import { BEAT, beatMs } from "@/lib/answerBeat";
import { emptyStored, useStore } from "@/lib/store";
import { useLessonRunner } from "@/lib/useLessonRunner";

/**
 * the beat of an answer in the runner of a lesson or a house (28.12.2026: the house was built before the child had
 * looked up from the button, and 30 seemed to be taken for 5 · 7): the answer sounds and is marked at the press, and what it does (the step solved, the house mended or chipped, the example changed) comes after the beat, so that what the
 * child is told never stands by an example it did not answer
 */

const house = HOUSES.multiplication.a;
const open = (occasion = "test/beat", spec = house) => renderHook(() => useLessonRunner({ spec, occasion, seed: 31 }));
type Hook = ReturnType<typeof open>["result"];
const stepView = (hook: Hook): StepView => {
  const view = hook.current.view;
  if (view.phase === "finished") throw new Error("the house is finished");
  return view;
};
const rightOf = (hook: Hook): number => hook.current.lesson.steps[hook.current.run.step].answer;
const wrongOf = (hook: Hook): number => stepView(hook).choices.find((choice) => choice !== rightOf(hook))!;
const press = (hook: Hook, value: number) => act(() => hook.current.onAnswer(String(value)));
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const shown = (hook: Hook): string => entryText(stepView(hook).entry!);

let sounds: string[] = [];
let off = () => {};

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(BEAT, { right: 900, wrong: 700, reduced: 400 });
  sounds = [];
  off = gameBus.on("training", (event) => void sounds.push(event.what));
});

afterEach(() => {
  off();
  vi.useRealTimers();
  window.localStorage.clear();
  useStore.setState(emptyStored());
});

describe("The beat of an answer", () => {
  it("lasts 900 ms after a right answer, 700 after a wrong one, and 400 at most with less motion", () => {
    expect([beatMs(true, false), beatMs(false, false), beatMs(true, true), beatMs(false, true)]).toEqual([900, 700, 400, 400]);
  });

  it("a right answer sounds and is marked at the press, and the step is solved only after 900 ms", () => {
    const { result } = open();
    const before = shown(result);
    const right = rightOf(result);
    press(result, right);
    // at the press: the sound, the number marked, the same example still asked, nothing counted yet
    // (and a part is to be built: the call before the building sounds, and the world is given what is coming, till it stands)
    expect(sounds).toEqual(["right", "cue"]);
    expect(result.current.coming).not.toBeNull();
    expect(result.current.picked).toEqual({ input: String(right), right: true });
    expect(stepView(result).phase).toBe("asking");
    expect(shown(result)).toBe(before);
    expect(stepView(result).feedback).toBeNull();
    expect(result.current.answers).toBe(0);
    wait(899);
    expect(result.current.picked).not.toBeNull();
    expect(stepView(result).phase).toBe("asking");
    wait(1);
    expect(result.current.picked).toBeNull();
    expect(stepView(result).phase).toBe("solved");
    expect(stepView(result).feedback).toBe("right");
    expect(result.current.answers).toBe(1);
    expect(result.current.coming).toBeNull();
    expect(sounds).toEqual(["right", "cue"]);
  });

  it("a right answer that builds a part is held longer, while its place lights up; one that builds nothing is not", () => {
    Object.assign(BEAT, { build: 800 });
    expect([beatMs(true, false, true), beatMs(true, false), beatMs(false, false, true), beatMs(true, true, true)]).toEqual([1700, 900, 700, 400]);
    const { result } = open("test/cue");
    press(result, rightOf(result));
    wait(1699);
    expect(stepView(result).phase).toBe("asking");
    wait(1);
    expect(stepView(result).phase).toBe("solved");
  });

  it("a wrong answer is marked at the press, and the other example comes only after 700 ms", () => {
    const { result } = open();
    const before = shown(result);
    const choices = stepView(result).choices;
    const wrong = wrongOf(result);
    press(result, wrong);
    expect(sounds).toEqual(["wrong"]);
    expect(result.current.picked).toEqual({ input: String(wrong), right: false });
    expect(shown(result)).toBe(before);
    expect(stepView(result).choices).toEqual(choices);
    expect(stepView(result).feedback).toBeNull();
    wait(699);
    expect(shown(result)).toBe(before);
    wait(1);
    expect(result.current.picked).toBeNull();
    expect(stepView(result).feedback).toBe("another");
    expect(shown(result)).not.toBe(before);
    expect(result.current.answers).toBe(1);
  });

  it("a second press while an answer is held does not count, nor does the hint", () => {
    const { result } = open();
    const right = rightOf(result);
    const wrong = wrongOf(result);
    press(result, wrong);
    press(result, right);
    act(() => result.current.onHint());
    expect(sounds).toEqual(["wrong"]);
    expect(result.current.picked).toEqual({ input: String(wrong), right: false });
    wait(700);
    // the wrong answer alone was applied: another example, not solved, one answer, no hint open
    expect(stepView(result).phase).toBe("asking");
    expect(stepView(result).feedback).toBe("another");
    expect(stepView(result).hint).toBeNull();
    expect(result.current.answers).toBe(1);
    expect(sounds).toEqual(["wrong"]);
  });

  it("the page left while an answer is held: the answer is applied at once and kept", () => {
    const first = open("test/leave");
    press(first.result, rightOf(first.result));
    expect(stepView(first.result).phase).toBe("asking");
    first.unmount();
    // the same occasion opened again goes on from the step solved
    const again = open("test/leave");
    expect(stepView(again.result).phase).toBe("solved");
    expect(again.result.current.picked).toBeNull();
  });

  it("with less motion the beat is 400 ms", () => {
    useStore.setState((s) => ({ settings: { ...s.settings, reducedMotion: true } }));
    const { result } = open();
    press(result, rightOf(result));
    wait(399);
    expect(stepView(result).phase).toBe("asking");
    wait(1);
    expect(stepView(result).phase).toBe("solved");
  });

  it("a training of a topic holds its answer the same way", () => {
    const { result } = open("test/lesson", TOPICS.multiplication.lesson);
    press(result, rightOf(result));
    expect(result.current.picked?.right).toBe(true);
    expect(stepView(result).phase).toBe("asking");
    wait(900);
    expect(stepView(result).phase).toBe("solved");
  });

  it("the right answer that mends a chipped house is shown by its own example for the whole beat, and the other example comes after it (5 · 6 = 30, never 5 · 7 with 30)", () => {
    const { result } = open();
    // the first part is built, so there are blocks to chip
    press(result, rightOf(result));
    wait(900);
    act(() => result.current.onNext());
    // slips on the second part until the dragon chips blocks off
    for (let n = 0; n < 12 && stepView(result).chipped === 0; n++) {
      press(result, wrongOf(result));
      wait(700);
    }
    expect(stepView(result).chipped).toBeGreaterThan(0);
    const asked = stepView(result).entry!;
    const before = entryText(asked);
    const right = rightOf(result);
    press(result, right);
    // the beat: the example answered still stands, and the number pressed makes it a true equality
    expect(shown(result)).toBe(before);
    expect(holds(fillEntry(asked, Number(result.current.picked!.input)))).toBe(true);
    expect(stepView(result).feedback).not.toBe("repaired");
    expect(stepView(result).chipped).toBeGreaterThan(0);
    wait(899);
    expect(shown(result)).toBe(before);
    wait(1);
    // after it: the house mended, told so, and another example of the same part asked
    expect(stepView(result).feedback).toBe("repaired");
    expect(stepView(result).chipped).toBe(0);
    expect(stepView(result).phase).toBe("asking");
    expect(shown(result)).not.toBe(before);
    expect(result.current.picked).toBeNull();
  });
});
