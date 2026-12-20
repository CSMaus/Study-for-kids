import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CastleWalkMark, CastleWalkPad, CastleWalkSurface } from "./CastleWalkPad";

/** the mouse is taken or let go, as a browser says it: the element that has it, and the event of the change */
function lock(on: boolean): void {
  Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => (on ? document.body : null) });
  document.dispatchEvent(new Event("pointerlockchange"));
}

afterEach(() => {
  cleanup();
  lock(false);
});

describe("The keys and the mouse of the walk", () => {
  const control = () => ({ keys: vi.fn(), stick: vi.fn(), look: vi.fn(), stand: vi.fn(), run: vi.fn(), jump: vi.fn(), zoom: vi.fn(), view: vi.fn() });

  it("hear the keys on the window, whatever has the focus: a button that was just pressed does not take them away, and a Russian layout walks by the same keys", () => {
    const c = control();
    const act1 = vi.fn();
    render(
      <>
        <CastleWalkSurface control={c} onTap={() => {}} inGame onAct={act1} />
        <button data-test="other">x</button>
      </>,
    );
    const other = document.querySelector('[data-test="other"]') as HTMLButtonElement;
    other.focus();
    fireEvent.click(other);
    expect(document.activeElement).toBe(other);
    // the key is named by its place: the letter a Russian layout gives for it is another
    fireEvent.keyDown(other, { code: "KeyW", key: "ц" });
    expect(c.keys).toHaveBeenLastCalledWith(1, 0, 0);
    fireEvent.keyDown(window, { code: "KeyD", key: "в" });
    expect(c.keys).toHaveBeenLastCalledWith(1, 1, 0);
    fireEvent.keyUp(window, { code: "KeyW" });
    fireEvent.keyUp(window, { code: "KeyD" });
    expect(c.keys).toHaveBeenLastCalledWith(0, 0, 0);
    fireEvent.keyDown(other, { code: "KeyF" });
    expect(act1).toHaveBeenCalledTimes(1);
    // Escape is the game's own key there: the walk does not stand the child up by it
    fireEvent.keyDown(window, { code: "Escape" });
    expect(c.stand).not.toHaveBeenCalled();
  });

  it("leave the keys alone while a value is set by them in a field, and stop the child when the walk is not led (under a menu)", () => {
    const c = control();
    const { rerender } = render(
      <>
        <CastleWalkSurface control={c} onTap={() => {}} inGame />
        <input data-test="field" type="range" />
      </>,
    );
    fireEvent.keyDown(document.querySelector('[data-test="field"]') as HTMLElement, { code: "ArrowRight" });
    expect(c.keys).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { code: "KeyW" });
    expect(c.keys).toHaveBeenLastCalledWith(1, 0, 0);
    rerender(<CastleWalkSurface control={c} onTap={() => {}} inGame active={false} />);
    expect(c.keys).toHaveBeenLastCalledWith(0, 0, 0);
    c.keys.mockClear();
    fireEvent.keyDown(window, { code: "KeyW" });
    expect(c.keys).not.toHaveBeenCalled();
  });

  it("turn the look by a mouse that was taken, with no button held, as far as the sensitivity says, and point at the middle of the picture", () => {
    const c = control();
    const pointer = vi.fn();
    render(<CastleWalkSurface control={c} onTap={() => {}} inGame sensitivity={2} onPointer={pointer} />);
    const move = (dx: number, dy: number) => {
      const e = new MouseEvent("mousemove");
      Object.defineProperty(e, "movementX", { value: dx });
      Object.defineProperty(e, "movementY", { value: dy });
      document.dispatchEvent(e);
    };
    // a mouse that is not taken does not turn the look by moving
    move(10, 0);
    expect(c.look).not.toHaveBeenCalled();
    act(() => lock(true));
    expect(pointer).toHaveBeenLastCalledWith({ nx: 0, ny: 0 });
    move(10, -4);
    expect(c.look).toHaveBeenLastCalledWith(20, -8);
    act(() => lock(false));
    expect(pointer).toHaveBeenLastCalledWith(null);
  });

  it("stand the child up by Escape on a page that has no game of its own", () => {
    const c = control();
    render(<CastleWalkSurface control={c} onTap={() => {}} />);
    fireEvent.keyDown(window, { code: "Escape" });
    expect(c.stand).toHaveBeenCalledTimes(1);
  });
});

describe("The buttons of the walk", () => {
  it("open a chest and sit and stand from the keyboard: each is a button that takes the focus, and a press of it (Enter or Space is a click on a button) tells the page", () => {
    const sit = vi.fn();
    const stand = vi.fn();
    const open = vi.fn();
    const { rerender } = render(<CastleWalkPad sitting={false} canSit canOpen onSit={sit} onStand={stand} onOpen={open} />);
    const sitButton = document.querySelector<HTMLButtonElement>('[data-walk="sit"]') as HTMLButtonElement;
    const openButton = document.querySelector<HTMLButtonElement>('[data-walk="open"]') as HTMLButtonElement;
    for (const b of [sitButton, openButton]) {
      expect(b.tabIndex).toBe(0);
      b.focus();
      expect(document.activeElement).toBe(b);
    }
    fireEvent.click(sitButton);
    fireEvent.click(openButton);
    expect(sit).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledTimes(1);
    rerender(<CastleWalkPad sitting canSit={false} canOpen={false} onSit={sit} onStand={stand} onOpen={open} />);
    expect(document.querySelector('[data-walk="open"]')).toBeNull();
    fireEvent.click(document.querySelector('[data-walk="stand"]') as HTMLButtonElement);
    expect(stand).toHaveBeenCalledTimes(1);
  });

  it("show the key of action on the button it presses now, by its Latin letter, and on no other", () => {
    const nothing = () => {};
    const { rerender } = render(<CastleWalkPad sitting={false} canSit canOpen onSit={nothing} onStand={nothing} onOpen={nothing} act="open" keyed />);
    expect(document.querySelector('[data-walk="open"] kbd')?.textContent).toBe("F");
    expect(document.querySelector('[data-walk="sit"] kbd')).toBeNull();
    rerender(<CastleWalkPad sitting canSit={false} canOpen={false} onSit={nothing} onStand={nothing} onOpen={nothing} act="stand" keyed />);
    expect(document.querySelector('[data-walk="stand"] kbd')?.textContent).toBe("F");
    // a screen that is touched has no key to show
    rerender(<CastleWalkPad sitting canSit={false} canOpen={false} onSit={nothing} onStand={nothing} onOpen={nothing} act="stand" />);
    expect(document.querySelector("kbd")).toBeNull();
  });

  it("show the light frame where the thing is and as large as it is, and nothing when there is none", () => {
    const { container, rerender } = render(<CastleWalkMark mark={null} />);
    expect(container.querySelector('[data-part="mark"]')).toBeNull();
    rerender(<CastleWalkMark mark={{ nx: 0, ny: 0, half: 0.2, aspect: 2 }} />);
    const frame = container.querySelector<HTMLElement>('[data-part="mark"]') as HTMLElement;
    expect(frame.style.left).toBe("50%");
    expect(frame.style.top).toBe("50%");
    expect(frame.style.height).toBe("20%");
    expect(frame.style.width).toBe("10%");
    expect(frame.getAttribute("aria-hidden")).toBe("true");
  });
});
