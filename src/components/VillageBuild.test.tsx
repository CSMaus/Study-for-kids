import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BEAT } from "@/lib/answerBeat";
import { BUILD_PLOTS } from "@/lib/build/ground";
import type { BuildSite } from "@/lib/build/site";
import type { CastleGame } from "@/lib/useCastleGame";
import { VillageBuild } from "./VillageBuild";

/** the mouse is taken or let go, as a browser says it: the element that has it, and the event of the change */
function lock(on: boolean): void {
  Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => (on ? document.body : null) });
  act(() => {
    document.dispatchEvent(new Event("pointerlockchange"));
  });
}
/** the taken mouse moves by so many pixels; its button goes down */
const moveBy = (movementX: number, movementY: number) => act(() => void document.dispatchEvent(Object.assign(new Event("mousemove"), { movementX, movementY })));
const pressDown = () => act(() => void window.dispatchEvent(Object.assign(new Event("pointerdown"), { button: 0 })));
/** the test page has no layout: the element at a point is the one the test names */
function under(el: Element | null): void {
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => el });
}
const one = (selector: string) => document.querySelector<HTMLElement>(selector);

afterEach(() => {
  cleanup();
  lock(false);
  under(null);
});

function building() {
  const emit = vi.fn();
  const castle = { state: { id: "walk" }, hold: { port: { pose: () => null }, game: { bus: { emit } } } } as unknown as CastleGame;
  const site = { open: vi.fn(), aim: vi.fn(), move: vi.fn(), rest: vi.fn(), draws: () => 0 } as unknown as BuildSite;
  render(<VillageBuild castle={castle} built={{}} editing={BUILD_PLOTS[0].plot} onEditing={() => {}} onAbove={() => {}} site={site} />);
  return { emit };
}

describe("The pointer the page draws while the mouse is taken by the game", () => {
  it("is not drawn while the browser's own pointer is free, and is drawn once the mouse is taken", () => {
    building();
    expect(one('[data-slot="build"][data-part="pointer"]')).toBeNull();
    lock(true);
    expect(one('[data-slot="build"][data-part="pointer"]')).not.toBeNull();
    lock(false);
    expect(one('[data-slot="build"][data-part="pointer"]')).toBeNull();
  });

  it("stays over the master's board, lights the answer it stands on and a press of the mouse chooses that answer", async () => {
    // the answer is held for its beat (the tests run with none: src/test/setup.ts sets it back after each), so the mark on the button can be read
    Object.assign(BEAT, { right: 900, wrong: 700 });
    building();
    lock(true);
    // a grey material is touched: the board opens, and the pointer is still on the page, after the board in it
    fireEvent.click(one('[data-slot="build"][data-tool="brick"]') as HTMLElement);
    const board = one('[data-build="board"]') as HTMLElement;
    expect(board).not.toBeNull();
    const pointer = one('[data-slot="build"][data-part="pointer"]') as HTMLElement;
    expect(pointer).not.toBeNull();
    expect(board.compareDocumentPosition(pointer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const right = board.querySelector<HTMLElement>(`[data-choice="${board.dataset.answer}"]`) as HTMLElement;
    const other = [...board.querySelectorAll<HTMLElement>("[data-choice]")].find((b) => b !== right) as HTMLElement;
    // the mouse moves the pointer; the button under it is lit as under the real mouse, and no other
    const before = pointer.style.transform;
    under(other);
    moveBy(30, 12);
    expect(one('[data-slot="build"][data-part="pointer"]')?.style.transform).not.toBe(before);
    expect(other.hasAttribute("data-hover")).toBe(true);
    under(right);
    moveBy(4, 0);
    // (a second telling of the mouse in one frame is drawn with the next frame)
    await act(() => new Promise<void>((r) => requestAnimationFrame(() => r())));
    expect(other.hasAttribute("data-hover")).toBe(false);
    expect(right.hasAttribute("data-hover")).toBe(true);

    // the press chooses the answer the pointer stands on
    pressDown();
    expect(right.getAttribute("data-state")).toBe("right");
    expect(other.hasAttribute("disabled")).toBe(true);
  });

  it("presses the cross of the board and the things of the belt it stands on; with the mouse free it presses nothing by itself", () => {
    building();
    fireEvent.click(one('[data-slot="build"][data-tool="brick"]') as HTMLElement);
    under(one('[data-slot="build"][data-part="board-close"]'));
    // the mouse is free: the browser's own pointer presses, the page's does not
    pressDown();
    expect(one('[data-build="board"]')).not.toBeNull();
    lock(true);
    moveBy(1, 1);
    expect(one('[data-slot="build"][data-part="board-close"]')?.hasAttribute("data-hover")).toBe(true);
    pressDown();
    expect(one('[data-build="board"]')).toBeNull();
    const sand = one('[data-slot="build"][data-tool="sand"]') as HTMLElement;
    under(sand);
    moveBy(1, 1);
    pressDown();
    expect(sand.getAttribute("aria-pressed")).toBe("true");
  });
});
