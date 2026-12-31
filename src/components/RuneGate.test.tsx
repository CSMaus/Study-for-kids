import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GATE, data, middleAt } from "@/castle/burrow/cave/data";
import { runeSlab } from "@/castle/burrow/cave/runes";
import { emptyCastle, parseCastle } from "@/castle/state/shape";
import { runesSolved, solveRune } from "@/castle/state/rules";
import { joinCastle } from "@/castle/state/join";
import { gameBus } from "@/game/bus";
import i18n from "@/i18n";
import { atGate, riddleAt } from "@/lib/runeGate";
import { RUNE_LADDER, type RuneFill } from "@/lib/runePuzzles";
import { RuneGate } from "./RuneGate";

/** the gate as the page holds it: the count of the solved riddles grows with each */
function Page({ from }: { from: number }) {
  const [solved, setSolved] = useState(from);
  return <RuneGate solved={solved} onSolved={() => setSolved((n) => n + 1)} onClose={() => {}} />;
}

const dialog = () => document.querySelector('[data-game="rune.dialog"]') as HTMLElement;
const press = (sel: string) => fireEvent.click(dialog().querySelector(sel) as HTMLElement);
const answer = (): RuneFill => JSON.parse(dialog().dataset.answer ?? "null");
const put = (fill: RuneFill) => {
  if (dialog().querySelector("[data-stone]")) for (const s of fill.signs) press(`[data-stone="${s}"]`);
  if (fill.brackets) press(`[data-brackets="${fill.brackets.join()}"]`);
};
const shown = () => runeSlab().cells.map((c) => c.text || "?").join(" ");
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

beforeEach(async () => {
  vi.useFakeTimers();
  await act(() => i18n.changeLanguage("ru"));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("The rune gate", () => {
  it("has a lamp for each riddle of the ladder", () => {
    expect(GATE.lamps).toBe(RUNE_LADDER.length);
  });

  it("begins with one missing sign, and shows on the stone what stands in the dialogue", () => {
    render(<Page from={0} />);
    const { numbers, result } = riddleAt(0);
    expect(shown()).toBe(`${numbers[0]} ? ${numbers[1]} = ${result}`);
    expect(dialog().querySelectorAll("[data-hollow]")).toHaveLength(1);
    expect([...dialog().querySelectorAll("[data-stone]")].map((s) => s.textContent)).toEqual(["+", "−"]);
    expect(dialog().querySelectorAll("input, textarea")).toHaveLength(0);
  });

  it("solves the whole ladder: each right filling lights a lamp and the next riddle comes by itself, only the open gate waits for the button", () => {
    const heard: string[] = [];
    const off = gameBus.on("rune", (e) => heard.push(e.what));
    render(<Page from={0} />);
    for (let n = 0; n < RUNE_LADDER.length; n++) {
      expect(dialog().dataset.level).toBe(String(RUNE_LADDER[n]));
      put(answer());
      expect(dialog().dataset.mood, `riddle ${n}`).toBe("right");
      expect([runeSlab().solved, runeSlab().mood]).toEqual([n + 1, "right"]);
      wait(1000);
      const button = dialog().querySelector('[data-task="next"]');
      if (n + 1 < RUNE_LADDER.length) expect(button, `riddle ${n}`).toBeNull();
      else press('[data-task="next"]');
      expect(dialog().dataset.mood).toBe("ask");
      const { numbers, result } = riddleAt(n + 1);
      for (const number of [...numbers, result]) expect(shown()).toContain(String(number));
    }
    off();
    expect(heard.filter((w) => w === "lamp")).toHaveLength(RUNE_LADDER.length);
    expect(heard.filter((w) => w === "open")).toHaveLength(1);
    // the gate is open, and there are riddles still
    expect(dialog().querySelector("[data-stone], [data-brackets]")).not.toBeNull();
  });

  it("says what a wrong filling comes to and gives the stones back; nothing is lost", () => {
    render(<Page from={0} />);
    const { numbers, result } = riddleAt(0);
    const wrong = answer().signs[0] === "+" ? "−" : "+";
    press(`[data-stone="${wrong}"]`);
    expect(dialog().dataset.mood).toBe("wrong");
    const came = wrong === "+" ? numbers[0] + numbers[1] : numbers[0] - numbers[1];
    expect(dialog().textContent).toContain(came < 0 ? "Так посчитать не получится" : `Получилось ${came}, а нужно ${result}`);
    wait(3000);
    expect(dialog().dataset.mood).toBe("ask");
    expect(shown()).toContain("?");
    expect(runeSlab().solved).toBe(0);
  });

  it("lets a stone be taken out of its hollow before the riddle is whole", () => {
    render(<Page from={5} />);
    press('[data-stone="+"]');
    const first = () => dialog().querySelector('[data-hollow="0"]') as HTMLElement;
    expect(first().textContent).toBe("+");
    press('[data-hollow="0"]');
    expect(first().textContent).toBe("");
    press('[data-stone="−"]');
    expect(first().textContent).toBe("−");
  });

  it("is read by the hero that stands before it and looks at it, and stops the hero before its stones", () => {
    const x = middleAt(GATE.z).x;
    expect(atGate({ place: "cave", x, z: GATE.stop + 0.6, yaw: Math.PI })).toBe(true);
    expect(atGate({ place: "cave", x, z: GATE.stop + 0.6, yaw: 0 })).toBe(false);
    expect(atGate({ place: "cave", x, z: -10, yaw: Math.PI })).toBe(false);
    expect(atGate({ place: "world", x, z: GATE.stop + 0.6, yaw: Math.PI })).toBe(false);
    expect(data.id).toBe("cave");
  });
});

describe("The kept count of the riddles", () => {
  it("is read back, joined by the larger, and an older record is read as none", () => {
    const two = solveRune(solveRune(emptyCastle()));
    expect(runesSolved(parseCastle(JSON.parse(JSON.stringify(two))) ?? emptyCastle())).toBe(2);
    expect(runesSolved(joinCastle(two, solveRune(emptyCastle())))).toBe(2);
    expect(runesSolved(joinCastle(emptyCastle(), two))).toBe(2);
    expect("runes" in (parseCastle(emptyCastle()) ?? {})).toBe(false);
    for (const runes of [{ version: 2, solved: 3 }, { version: 1, solved: -1 }, { version: 1, solved: "3" }, 3]) expect(runesSolved(parseCastle({ ...emptyCastle(), runes }) ?? solveRune(emptyCastle()))).toBe(0);
  });
});
