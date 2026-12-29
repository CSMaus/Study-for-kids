import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { CampTask } from "@/components/CampTraining";
import { textsOf } from "@/explain/texts";
import { CAMP_SPOTS } from "@/lib/campYard";
import { CAMP_STATIONS, SIGN_REACH, signNear, signsOf } from "@/lib/castleSigns";
import { parseProgress } from "@/lessons/engine";
import { emptyStored, useStore } from "@/lib/store";
import { APPROVED_LANGUAGES, approvedTextProblems, type Approved } from "@/test/approved";

// the world is drawn by WebGL, which a test has not got: its place holds a stand-in that writes what it was told
vi.mock("@/world/World", async () => {
  const { createElement } = await import("react");
  return {
    World: (props: { camera: string; reducedMotion: boolean; flyIn?: boolean; label?: string }) =>
      createElement("canvas", { "data-camera": props.camera, "data-fly": String(props.flyIn ?? false), "data-reduced": String(props.reducedMotion), "aria-label": props.label, role: "img" }),
  };
});

const camp = textsOf("castle/camp", "ru")?.lines ?? {};

beforeAll(() => {
  vi.stubGlobal("scrollTo", () => {});
});

beforeEach(async () => {
  await act(() => i18n.changeLanguage("ru"));
});

afterEach(async () => {
  cleanup();
  await act(() => i18n.changeLanguage("ru"));
  window.localStorage.clear();
  useStore.setState(emptyStored());
});

describe("The signs of the training camp", () => {
  const signs = signsOf(parseProgress(null));

  it("stand at the places of the camp, one for each training and the board, and are read from near them", () => {
    for (const station of CAMP_STATIONS) {
      const sign = signs.find((s) => s.id === `camp.${station}`);
      expect(sign, station).toMatchObject({ kind: "camp", station, x: CAMP_SPOTS[station][0], z: CAMP_SPOTS[station][1], reach: SIGN_REACH.camp });
      // a step in front of the place, the hero reads that sign and no other
      expect(signNear(signs, CAMP_SPOTS[station][0], CAMP_SPOTS[station][1] + 1)?.id).toBe(`camp.${station}`);
    }
  });
});

describe("The words of the camp", () => {
  it("are in the approved file castle/camp in the four languages, and none of them is a lesson", () => {
    const files: Approved = Object.fromEntries(APPROVED_LANGUAGES.map((code) => [code, textsOf("castle/camp", code) ?? undefined]));
    expect(approvedTextProblems(files, Object.keys(camp))).toEqual([]);
    for (const code of APPROVED_LANGUAGES) for (const line of Object.values(textsOf("castle/camp", code)?.lines ?? {})) expect(line).not.toMatch(/урок|lesson|leçon|수업/i);
  });
});

describe("The window of the trainings", () => {
  it("opens at the board with the cards of the trainings: building is open, feeding and battles are shut with 'soon'", () => {
    render(<CampTask station="board" onClose={() => {}} />);
    const dialog = screen.getByRole("dialog", { name: camp["choice.title"] });
    expect(dialog.getAttribute("data-game")).toBe("camp.choice");
    const card = (id: string) => dialog.querySelector(`[data-training="${id}"]`) as HTMLButtonElement;
    expect(card("build").disabled).toBe(false);
    expect(card("build").textContent).toContain(camp["card.build"]);
    for (const id of ["feed", "battle"]) {
      expect(card(id).disabled).toBe(true);
      expect(card(id).textContent).toContain(camp[`card.${id}`]);
      expect(card(id).textContent).toContain(camp.soon);
    }
  });

  it("draws a picture on each card of the trainings", () => {
    render(<CampTask station="board" onClose={() => {}} />);
    for (const id of ["build", "feed", "battle"]) expect(document.querySelector(`[data-training="${id}"] [data-part="picture"][data-kind="${id}"]`), id).not.toBeNull();
  });

  it("shows the kinds of task of building only by their glowing signs, each named for a screen reader, all four open", () => {
    render(<CampTask station="board" onClose={() => {}} />);
    fireEvent.click(document.querySelector('[data-training="build"]') as HTMLElement);
    const dialog = screen.getByRole("dialog", { name: camp["build.title"] });
    const cards = [...dialog.querySelectorAll("[data-example]")];
    expect(cards.map((card) => card.querySelector('[data-part="sign"]')?.getAttribute("data-kind"))).toEqual(["add", "subtract", "multiply", "divide"]);
    expect(cards.map((card) => card.getAttribute("aria-label"))).toEqual(["addition", "subtraction", "multiplication", "division"].map((topic) => camp[`kind.${topic}`]));
    // no example and no digit is written on a card
    expect(cards.map((card) => card.textContent)).toEqual(["", "", "", ""]);
    expect(cards.every((card) => !(card as HTMLButtonElement).disabled)).toBe(true);
  });

  it("the sign ':' opens the training of division", () => {
    render(<CampTask station="build" onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: camp["kind.division"] }));
    const dialog = screen.getByRole("dialog", { name: `${camp["build.title"]}: :` });
    expect(dialog.getAttribute("data-topic")).toBe("division");
    // the answer is chosen from four numbers, never typed (the owner, 23.12.2026)
    expect(dialog.querySelectorAll("[data-choice]")).toHaveLength(4);
    expect(dialog.querySelector("input")).toBeNull();
  });

  it("shuts when the picture beside the window of choices is pressed, and not when it is dragged, nor when the window itself or a button beside it is pressed", () => {
    const onClose = vi.fn();
    render(
      <>
        <CampTask station="build" onClose={onClose} />
        <button type="button">beside</button>
      </>,
    );
    const press = (on: Element, slip = 0) => {
      fireEvent.pointerDown(on, { button: 0, isPrimary: true, clientX: 100, clientY: 100 });
      fireEvent.pointerUp(on, { button: 0, isPrimary: true, clientX: 100 + slip, clientY: 100 });
    };
    // the release of the press that opened the window does not shut it
    fireEvent.pointerUp(document.body, { button: 0, clientX: 100, clientY: 100 });
    press(screen.getByRole("dialog"));
    press(screen.getByRole("button", { name: "beside" }));
    press(document.body, 40);
    expect(onClose).not.toHaveBeenCalled();
    press(document.body);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("at the building plot begins with the kinds of task, and the sign '+' opens its training in the dialogue with its building beside it, the camera flying in", async () => {
    const onClose = vi.fn();
    render(<CampTask station="build" onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: camp["kind.addition"] }));
    const dialog = screen.getByRole("dialog", { name: `${camp["build.title"]}: +` });
    expect(dialog.getAttribute("data-topic")).toBe("addition");
    expect(dialog.querySelector('[data-slot="game-lesson"]')).not.toBeNull();
    expect(dialog.querySelectorAll("[data-choice]")).toHaveLength(4);
    expect(dialog.querySelector("input")).toBeNull();
    const world = await screen.findByRole("img", { name: i18n.t("world.label") });
    expect(world.getAttribute("data-camera")).toBe("lesson");
    expect(world.getAttribute("data-fly")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: camp.close }));
    expect(onClose).toHaveBeenCalled();
  });
});
