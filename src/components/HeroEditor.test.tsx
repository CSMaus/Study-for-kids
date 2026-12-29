import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { CastleGameMenus } from "./CastleGame";
import { lineText } from "@/explain/texts";
import { createGame } from "@/game/game";
import { DEFAULT_LOOK, type Look } from "@/game/look";
import { step, type GameInput, type GameState } from "@/game/machine";
import { defaultValues } from "@/game/settings";
import { createWalkPort } from "@/lib/castleGame";
import type { CastleGame } from "@/lib/useCastleGame";

/** the menus of the game in a state, with the press that the page would make; the state is stepped by the machine as the page does it */
function show(state: GameState, { hasSave = false, look }: { hasSave?: boolean; look?: Look } = {}) {
  const game = createGame({ state, settings: defaultValues(), look });
  const pressed: GameInput[] = [];
  const press = vi.fn((input: GameInput) => {
    pressed.push(input);
    game.send(input);
  });
  const castle = (): CastleGame => ({ hold: { game, port: createWalkPort(), kept: true }, state: game.get().state, settings: game.get().settings, press, hero: () => null, hasSave, locked: false, free: false });
  const view = render(<CastleGameMenus castle={castle()} owner={false} map={null} world={false} />);
  const again = () => view.rerender(<CastleGameMenus castle={castle()} owner={false} map={null} world={false} />);
  game.subscribe(again);
  return { game, press, pressed };
}

const at = (selector: string) => document.querySelector(selector) as HTMLElement;

// the menus load the editor on demand: it is loaded here first, so that no test waits for it on a busy computer
beforeAll(async () => {
  await import("./HeroEditor");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("The editor of the hero", () => {
  it("opens over the walk when a new game begins, and not when a game is continued", () => {
    const { pressed } = show({ id: "start", page: null });
    fireEvent.click(at('[data-game="start.play"]'));
    expect(pressed.at(-1)).toEqual({ type: "play", fresh: true });
    // the machine brings the walk with the editor over it
    const loading = step({ id: "start", page: null }, pressed.at(-1)!).state;
    expect(step(loading, { type: "ready" }).state).toEqual({ id: "pause", page: "hero", over: "walk" });
    cleanup();
    const again = show({ id: "start", page: null }, { hasSave: true });
    fireEvent.click(at('[data-game="start.continue"]'));
    expect(again.pressed.at(-1)).toEqual({ type: "play", fresh: false });
  });

  it("is an item with an icon of the menu, on the start screen and over the game", () => {
    for (const state of [{ id: "start", page: null }, { id: "pause", page: "menu", over: "walk" }] as GameState[]) {
      const { pressed } = show(state);
      const item = at('[data-game="start.hero"]');
      expect(item.querySelector('[data-icon="hero"]')).not.toBeNull();
      fireEvent.click(item);
      expect(pressed.at(-1)).toEqual({ type: "open", page: "hero" });
      cleanup();
    }
  });

  it("changes the hero at once: a colour, a hairstyle, a picture, a girl, a boy or another, a beard, the name; 'done' goes on into the walk", async () => {
    const { game, pressed } = show({ id: "pause", page: "hero", over: "walk" });
    await screen.findByText(lineText("castle/game", "look.done"));
    expect(at('[data-game="look.preview"]')).not.toBeNull();
    // a colour is chosen from the list its button opens; choosing shuts the list
    expect(at('[data-look="hair.black"]')).toBeNull();
    fireEvent.click(at('[data-look="hair"]'));
    fireEvent.click(at('[data-look="hair.black"]'));
    expect(game.get().look.hair).toBe("black");
    expect(at('[data-look="hair.black"]')).toBeNull();
    expect(at('[data-look="hair"]').textContent).toContain(lineText("castle/game", "look.colour.black"));
    fireEvent.click(at('[data-look="hair"]'));
    expect(at('[data-look="hair.black"]').getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(at('[data-look="hair"]'));
    fireEvent.click(at('[data-look="style.pigtails"]'));
    fireEvent.click(at('[data-look="print.heart"]'));
    // the colour of the picture: it is chosen only while there is a picture, and its button keeps its place when there is none, so nothing in the sheet moves
    const buttons = () => [...document.querySelectorAll('[data-part="drop-button"]')].map((el) => el.getAttribute("data-look"));
    const all = buttons();
    fireEvent.click(at('[data-look="ink"]'));
    fireEvent.click(at('[data-look="ink.violet"]'));
    expect(game.get().look.ink).toBe("violet");
    fireEvent.click(at('[data-look="print.none"]'));
    expect(at('[data-look="ink"]').hasAttribute("disabled")).toBe(true);
    expect(buttons()).toEqual(all);
    fireEvent.click(at('[data-look="print.heart"]'));
    expect(at('[data-look="ink"]').hasAttribute("disabled")).toBe(false);
    expect(at('[data-look="ink"]').textContent).toContain(lineText("castle/game", "look.colour.violet"));
    for (const choice of ["top.mint", "trousers.green", "skin.tone4"]) {
      fireEvent.click(at(`[data-look="${choice.split(".")[0]}"]`));
      fireEvent.click(at(`[data-look="${choice}"]`));
    }
    expect(game.get().look).toMatchObject({ hair: "black", style: "pigtails", print: "heart", top: "mint", trousers: "green", skin: "tone4" });
    // a girl, a boy or another: a name only, every hairstyle, picture, beard and colour stays for everyone
    expect(at('[data-look="sex.other"]').getAttribute("aria-pressed")).toBe("true");
    const choices = () => [...document.querySelectorAll("[data-look]")].map((el) => el.getAttribute("data-look")).filter((id) => !id?.startsWith("sex."));
    const before = choices();
    fireEvent.click(at('[data-look="sex.boy"]'));
    expect(game.get().look.sex).toBe("boy");
    expect(at('[data-look="sex.boy"]').getAttribute("aria-pressed")).toBe("true");
    expect(game.get().look).toMatchObject({ hair: "black", style: "pigtails", print: "heart", top: "mint", trousers: "green", skin: "tone4" });
    fireEvent.click(at('[data-look="sex.girl"]'));
    expect(choices()).toEqual(before);
    // the beard and the moustache are chosen apart; their length and colour only while there is one of them, the colour that of the hair to begin with
    for (const part of ["beardColour", "beardLength"]) expect(at(`[data-look="${part}"]`).hasAttribute("disabled"), part).toBe(true);
    fireEvent.click(at('[data-look="moustache"]'));
    fireEvent.click(at('[data-look="moustache.handlebar"]'));
    expect(game.get().look).toMatchObject({ beard: "none", moustache: "handlebar" });
    for (const part of ["beardColour", "beardLength"]) expect(at(`[data-look="${part}"]`).hasAttribute("disabled"), part).toBe(false);
    expect(buttons()).toEqual(all);
    fireEvent.click(at('[data-look="beard"]'));
    fireEvent.click(at('[data-look="beard.square"]'));
    fireEvent.click(at('[data-look="beardLength"]'));
    fireEvent.click(at('[data-look="beardLength.long"]'));
    expect(game.get().look).toMatchObject({ beard: "square", moustache: "handlebar", beardLength: "long" });
    expect(at('[data-look="beard"]').textContent).toContain(lineText("castle/game", "look.beard.square"));
    expect(at('[data-look="beardLength"]').textContent).toContain(lineText("castle/game", "look.beardLength.long"));
    expect(at('[data-look="beardColour"]').textContent).toContain(lineText("castle/game", "look.beardColour.same"));
    fireEvent.click(at('[data-look="beardColour"]'));
    fireEvent.click(at('[data-look="beardColour.golden"]'));
    expect(game.get().look.beardColour).toBe("golden");
    expect("body" in game.get().look).toBe(false);
    fireEvent.change(at('[data-look="name"]'), { target: { value: "Миша" } });
    expect(game.get().look.name).toBe("Миша");
    // the greeting under the picture of the hero, and in the menu beside it
    expect(screen.getAllByText(lineText("castle/game", "look.hello", { name: "Миша" }))).toHaveLength(2);
    fireEvent.click(at('[data-game="look.done"]'));
    expect(pressed.at(-1)).toEqual({ type: "resume" });
    expect(game.get().state).toEqual({ id: "walk" });
  });

  it("opens one list of colours at a time; Escape shuts it, keeps the sheet open and gives the focus back to its button", async () => {
    const { game } = show({ id: "pause", page: "hero", over: "walk" });
    await screen.findByText(lineText("castle/game", "look.done"));
    fireEvent.click(at('[data-look="top"]'));
    expect(at('[data-look="top"]').getAttribute("aria-expanded")).toBe("true");
    // the chosen colour has the focus, and the arrows go through the colours
    expect(document.activeElement).toBe(at('[data-look="top.white"]'));
    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
    expect(document.activeElement).toBe(at('[data-look="top.pink"]'));
    fireEvent.click(at('[data-look="skin"]'));
    expect(at('[data-look="top.white"]')).toBeNull();
    expect(document.querySelectorAll('[data-part="drop-list"]')).toHaveLength(1);
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(document.querySelectorAll('[data-part="drop-list"]')).toHaveLength(0);
    expect(document.activeElement).toBe(at('[data-look="skin"]'));
    expect(game.get().state).toEqual({ id: "pause", page: "hero", over: "walk" });
    // every name shown is a text of the file, never a key
    fireEvent.click(at('[data-look="hair"]'));
    expect(document.body.textContent).not.toMatch(/\[?look\.[a-z]/);
  });

  it("on the start screen 'done' goes back to the menu, which greets the hero by its name", async () => {
    const { game, pressed } = show({ id: "start", page: "hero" }, { look: { ...DEFAULT_LOOK, name: "Аня" } });
    await act(async () => {});
    await screen.findByText(lineText("castle/game", "look.done"));
    fireEvent.click(at('[data-game="look.done"]'));
    expect(pressed.at(-1)).toEqual({ type: "back" });
    expect(game.get().state).toEqual({ id: "start", page: null });
    expect(at('[data-game="hello"]').textContent).toBe(lineText("castle/game", "look.hello", { name: "Аня" }));
  });
});
