import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { counterOf, nameOf, say } from "@/castle/plan/counter";
import { PLAN } from "@/castle/plan/plan";
import { REVEALS, emptyState, next, seriesOf } from "@/castle/plan/series";
import { CastlePanel, type CastlePanelProps } from "@/components/CastlePanel";

const items = seriesOf(PLAN, 14);

function props(over: Partial<CastlePanelProps> = {}): CastlePanelProps {
  return {
    mode: "view",
    items,
    state: emptyState(),
    offer: { kind: "button" },
    night: false,
    steps: 14,
    onNext: vi.fn(),
    onBack: vi.fn(),
    onRestart: vi.fn(),
    onSteps: vi.fn(),
    onNight: vi.fn(),
    onAdult: vi.fn(),
    ...over,
  };
}

const panel = () => document.querySelector('[data-slot="castle"]') as HTMLElement;

beforeEach(async () => {
  await act(() => i18n.changeLanguage("ru"));
});
afterEach(cleanup);

describe("The counter", () => {
  it("says the site before the first item, the step with its name after it, and the opening with its name after the steps", () => {
    const said = (state: ReturnType<typeof emptyState>) => [counterOf(items, state, 14).text, counterOf(items, state, 14).at] as const;
    expect(said(emptyState())).toEqual(["Здесь будет замок", 0]);
    let state = emptyState();
    for (let i = 0; i < 2; i++) state = next(items, state).state;
    expect(said(state)).toEqual(["Шаг 2 из 14. Передняя стена, Стены", 2]);
    for (let i = 2; i < 14 + 3; i++) state = next(items, state).state;
    expect(said(state)).toEqual(["Открытие 3 из 19. Башня звездочёта", 17]);
    for (let i = 17; i < items.length; i++) state = next(items, state).state;
    expect(said(state)[0]).toMatch(/^Открытие 19 из 19\. Находки: /);
  });

  it("names every item in every language with no line missing", async () => {
    for (const code of ["ru", "en", "ko", "fr"]) {
      await act(() => i18n.changeLanguage(code));
      for (const item of [...seriesOf(PLAN, 20), ...REVEALS]) expect(nameOf(item), `${code} ${JSON.stringify(item)}`).not.toMatch(/\[/);
      expect(say("castle.next"), code).not.toMatch(/^\[/);
    }
  });
});

describe("The panel of the castle", () => {
  it("is marked for the scripts: the step, the count, and the buttons", () => {
    let state = emptyState();
    for (let i = 0; i < 3; i++) state = next(items, state).state;
    render(<CastlePanel {...props({ state })} />);
    expect(panel().getAttribute("data-step")).toBe("3");
    expect(panel().getAttribute("data-count")).toBe(String(items.length));
    expect(document.querySelector('[data-castle="next"]')?.textContent).toBe("Далее");
    expect(document.querySelector('[data-castle="back"]')?.textContent).toBe("Назад");
    expect(document.querySelector('[data-castle="restart"]')?.textContent).toBe("Сначала");
    // the counter says where the series is, and is read out when it changes
    expect(screen.getByRole("status").textContent).toBe("Шаг 3 из 14. Передние башни, Задние башни");
  });

  it("holds the panel inside the side panel, with the heading of the page and the places of the other tasks", () => {
    render(<CastlePanel {...props()} />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(document.querySelector('[data-slot="side"] [data-slot="castle"]')).not.toBeNull();
    expect(["view", "walk", "map"].map((name) => document.querySelector(`[data-slot="castle-place"][data-place="${name}"]`) !== null)).toEqual([true, true, true]);
  });

  it("says that a castle will stand here before the first step, and that it is built after the last item", () => {
    render(<CastlePanel {...props()} />);
    expect(screen.getByRole("status").textContent).toBe("Здесь будет замок");
    expect(panel().getAttribute("data-step")).toBe("0");
    expect((document.querySelector('[data-castle="back"]') as HTMLButtonElement).disabled).toBe(true);
    expect((document.querySelector('[data-castle="next"]') as HTMLButtonElement).disabled).toBe(false);
    cleanup();
    let state = emptyState();
    for (let i = 0; i < items.length; i++) state = next(items, state).state;
    render(<CastlePanel {...props({ state })} />);
    expect(panel().getAttribute("data-step")).toBe(String(items.length));
    expect(panel().textContent).toContain("Замок построен");
    expect((document.querySelector('[data-castle="next"]') as HTMLButtonElement).disabled).toBe(true);
    expect(REVEALS).toHaveLength(19);
  });

  it("calls back on the buttons, the number of steps and the light", () => {
    const p = props();
    render(<CastlePanel {...p} state={next(items, emptyState()).state} />);
    fireEvent.click(document.querySelector('[data-castle="next"]') as HTMLElement);
    fireEvent.click(document.querySelector('[data-castle="back"]') as HTMLElement);
    fireEvent.click(document.querySelector('[data-castle="restart"]') as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: "Ночь" }));
    expect([p.onNext, p.onBack, p.onRestart, p.onNight].map((f) => (f as ReturnType<typeof vi.fn>).mock.calls.length)).toEqual([1, 1, 1, 1]);
    // the number of steps is a slider from 10 to 20 that a keyboard moves
    const slider = screen.getByRole("slider");
    expect(slider.getAttribute("aria-valuemin")).toBe("10");
    expect(slider.getAttribute("aria-valuemax")).toBe("20");
    expect(slider.getAttribute("aria-valuenow")).toBe("14");
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    expect(p.onSteps).toHaveBeenCalledWith(15);
  });

  it("shows the child only the button to go on and the way in for a grown-up, and the question before the view", () => {
    const p = props({ mode: "play" });
    render(<CastlePanel {...p} />);
    expect(document.querySelector('[data-castle="back"]')).toBeNull();
    expect(document.querySelector('[data-castle="restart"]')).toBeNull();
    expect(screen.queryByRole("slider")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Для взрослых" }));
    expect(screen.getByRole("textbox")).toBeTruthy();
    expect(p.onAdult).not.toHaveBeenCalled();
  });

  it("gives the place of a task to what shows it when the step is opened by a task, and the call that opens the step", () => {
    const open = vi.fn();
    const task = { id: "t", story: ["a"], asks: "b", numbers: { a: 1, b: 2 }, answer: 3, hint: [], method: "add" } as const;
    const p = props({ offer: { kind: "task", task }, onNext: open, slots: { task: (t, call) => <button onClick={call}>{t.id}</button> } });
    render(<CastlePanel {...p} />);
    expect(document.querySelector('[data-castle="next"]')).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "t" }));
    expect(open).toHaveBeenCalledTimes(1);
    // a task that nothing shows yet is the button
    cleanup();
    render(<CastlePanel {...props({ offer: { kind: "task", task } })} />);
    expect(document.querySelector('[data-castle="next"]')).not.toBeNull();
  });

  it("shows the child the story of a step and no button to build until the story is answered right", () => {
    const open = vi.fn();
    const task = { key: "moat", method: "add", numbers: { a: 8, b: 7 }, answer: 15 } as const;
    render(<CastlePanel {...props({ mode: "play", offer: { kind: "story", task }, onNext: open })} />);
    const story = () => document.querySelector('[data-slot="castle-task"]') as HTMLElement;
    expect(story().querySelector('[data-part="story"]')?.textContent).toBe("Строители кладут террасу у рва. Привезли 8 серых камней и 7 белых.");
    expect(story().querySelector('[data-part="question"]')?.textContent).toBe("Сколько всего камней привезли?");
    expect(document.querySelector('[data-castle="next"]')).toBeNull();
    // the answer is chosen from four buttons, the right one among them, and there is no field to type in
    expect(story().querySelector("input")).toBeNull();
    const choices = [...story().querySelectorAll<HTMLElement>("[data-choice]")].map((button) => Number(button.dataset.choice));
    expect(choices).toHaveLength(4);
    expect(choices).toContain(15);
    const choose = (n: number) => fireEvent.click(story().querySelector(`[data-choice="${n}"]`) as HTMLElement);
    // a wrong number: the child is told, and nothing is built; the hint is asked for
    choose(choices.find((n) => n !== 15) as number);
    expect(story().textContent).toContain("Почти");
    expect(document.querySelector('[data-castle="next"]')).toBeNull();
    fireEvent.click(story().querySelector('[data-task="hint"]') as HTMLElement);
    expect(story().querySelector('[data-part="hint"]')?.textContent).toContain("обе части");
    // the right number: the button that builds comes, and the press of it opens the step
    choose(15);
    expect(story().textContent).toContain("Верно");
    expect(open).not.toHaveBeenCalled();
    fireEvent.click(document.querySelector('[data-castle="next"]') as HTMLElement);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("lets the owner read the story with its hint and its answer, and walk on by the buttons", () => {
    const task = { key: "moat", method: "add", numbers: { a: 8, b: 7 }, answer: 15 } as const;
    render(<CastlePanel {...props({ offer: { kind: "story", task } })} />);
    const story = document.querySelector('[data-slot="castle-task"]') as HTMLElement;
    expect(story.dataset.phase).toBe("proof");
    expect(story.querySelector('[data-part="answer"]')?.textContent).toBe("Ответ: 15");
    expect(story.querySelector("input")).toBeNull();
    expect(document.querySelector('[data-castle="next"]')?.textContent).toBe("Далее");
  });

  it("is a region of the page with the name of the castle, so that all its content is in a landmark", () => {
    render(<CastlePanel {...props()} />);
    const region = screen.getByRole("region", { name: "Замок" });
    expect(region.getAttribute("data-slot")).toBe("side");
    expect(region.contains(panel())).toBe(true);
  });

  it("puts the buttons of the first screen before what the owner sets: next, back, the switch of the view and the way into the map come before the number of steps and the night", () => {
    render(<CastlePanel {...props({ slots: { view: <button data-test="view">v</button>, map: <button data-test="map">m</button> } })} />);
    const find = (selector: string) => panel().querySelector(selector) as Element;
    const before = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    const night = screen.getByRole("button", { name: "Ночь" });
    for (const first of ['[data-castle="back"]', '[data-castle="next"]', '[data-test="view"]', '[data-test="map"]']) {
      expect(before(find(first), find('[role="slider"]')), `${first} before the number of steps`).toBe(true);
      expect(before(find(first), night), `${first} before the night`).toBe(true);
    }
  });

  it("says one message to the grown-up in either mode, and what is wrong only in the owner's view", () => {
    render(<CastlePanel {...props({ mode: "play", notice: "for a grown-up", details: ["a", "b"] })} />);
    expect(document.querySelector('[data-part="adult-notice"]')?.textContent).toBe("for a grown-up");
    expect(document.querySelector('[data-part="details"]')).toBeNull();
    cleanup();
    render(<CastlePanel {...props({ mode: "view", notice: "for a grown-up", details: ["a", "b"] })} />);
    expect(document.querySelector('[data-part="adult-notice"]')?.textContent).toBe("for a grown-up");
    expect([...document.querySelectorAll('[data-part="details"] li')].map((li) => li.textContent)).toEqual(["a", "b"]);
    cleanup();
    render(<CastlePanel {...props()} />);
    expect(document.querySelector('[data-part="adult-notice"]')).toBeNull();
    expect(document.querySelector('[data-part="details"]')).toBeNull();
  });

  it("starts the field of the number of steps at the least the plan can be shown in, and has none when the plan has one number", () => {
    render(<CastlePanel {...props({ leastSteps: 12, steps: 14 })} />);
    expect(screen.getByRole("slider").getAttribute("aria-valuemin")).toBe("12");
    cleanup();
    render(<CastlePanel {...props({ leastSteps: 20, steps: 20 })} />);
    expect(screen.queryByRole("slider")).toBeNull();
  });

  it("shows no word of a test, a mark or a count of mistakes in any language", async () => {
    for (const code of ["ru", "en", "ko", "fr"]) {
      await act(() => i18n.changeLanguage(code));
      render(<CastlePanel {...props()} />);
      expect(panel().textContent, code).not.toMatch(/контрольн|тест|test|exam|ошибк|mistake|erreur|시험|테스트|\[/i);
      cleanup();
    }
  });
});
