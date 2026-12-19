import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CastleWalkMark, CastleWalkPad } from "./CastleWalkPad";

afterEach(cleanup);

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
