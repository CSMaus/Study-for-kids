import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { GameLesson } from "@/components/GameLesson";
import { LessonRun } from "@/components/LessonRun";
import { buildLesson, emptyProgress, keep, occasionKey, start } from "@/lessons/engine";
import type { LessonSpec } from "@/lessons/engine";
import { additionLesson } from "@/lessons/topics/addition/lesson";
import { trialHouse, trialLesson } from "@/lessons/topics/trial/lesson";
import { emptyStored, useStore } from "@/lib/store";
import { storeProgress } from "@/lib/lessons";

// the texts of the trial topic stand in for the approved files, which a real topic has
vi.mock("@/explain/texts", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/explain/texts")>();
  const { trialHouseTexts, trialLessonTexts } = await import("@/lessons/topics/trial/texts");
  return {
    ...original,
    lineText: (lesson: string, id: string, values = {}) => {
      const line = { ...trialLessonTexts.ru, ...trialHouseTexts.ru }[id];
      return line ? original.fill(line, values) : original.lineText(lesson, id, values);
    },
  };
});

beforeEach(async () => {
  await act(() => i18n.changeLanguage("ru"));
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  useStore.setState(emptyStored());
});

/** what a child sees of the step in hand, wherever it is shown */
function seen() {
  const choices = [...document.querySelectorAll<HTMLButtonElement>("[data-choice]")].map((b) => b.dataset.choice);
  return {
    choices,
    inputs: document.querySelectorAll("input, textarea").length,
    question: document.querySelector('[data-part="question"]')?.textContent ?? "",
    entry: document.querySelector('[data-part="entry"]')?.textContent ?? "",
    verdict: document.querySelector('[data-slot="verdict"]')?.textContent ?? "",
    hint: document.querySelector('[data-part="hint"]')?.textContent ?? "",
    examples: document.querySelector("[data-examples]")?.getAttribute("data-examples") ?? "",
  };
}

/**
 * a lesson in the dialogue of the game (a training of the camp) and on its page share one runner and one answer panel: the same occasion with the same stored run asks the same,
 * offers the same answers and says the same after the same choice. (a site of the village opens the page of its house itself: src/lib/castleSigns.test.ts)
 */
describe("A lesson in the dialogue of the game and on its page", () => {
  const cases: [string, LessonSpec, number][] = [
    ["the house of the trial topic", trialHouse, 4],
    ["the lesson of the trial topic", trialLesson, 9],
    ["the training of addition", additionLesson, 5],
  ];
  for (const [name, spec, seed] of cases) {
    it(`${name}: the same tasks, answers, words after a slip and hint`, () => {
      const occasion = occasionKey(spec.id, seed);
      const lesson = buildLesson(spec, seed);
      const results: ReturnType<typeof seen>[][] = [];
      for (const way of ["page", "sign"] as const) {
        useStore.setState(emptyStored());
        storeProgress(keep(emptyProgress(), occasion, lesson, start(lesson)));
        const shown =
          way === "page" ? (
            <LessonRun spec={spec} occasion={occasion} seed={seed} freshSeed={() => 1} />
          ) : (
            <GameLesson spec={spec} occasion={occasion} onDone={() => {}} doneLabel="done" frame={(_view, _lesson, task) => task} />
          );
        const { unmount } = render(shown);
        const at: ReturnType<typeof seen>[] = [seen()];
        expect(document.querySelector("[data-examples]"), way).not.toBeNull();
        // the same answer is chosen on both: the first offered that is not the right one
        const wrong = at[0].choices.find((c) => c !== String(lesson.steps[0].answer))!;
        fireEvent.click(document.querySelector(`[data-choice="${wrong}"]`)!);
        at.push(seen());
        fireEvent.click(document.querySelector('[data-task="hint"]')!);
        at.push(seen());
        results.push(at);
        unmount();
      }
      const [page, sign] = results;
      for (const moment of [0, 1, 2]) {
        const { inputs: pageInputs, ...pageSeen } = page[moment];
        const { inputs: signInputs, ...signSeen } = sign[moment];
        expect([pageInputs, signInputs], `${name} moment ${moment}`).toEqual([0, 0]);
        expect(signSeen, `${name} moment ${moment}`).toEqual(pageSeen);
      }
      expect(page[0].choices).toHaveLength(4);
      expect(page[1].verdict).not.toBe("");
    });
  }
});
