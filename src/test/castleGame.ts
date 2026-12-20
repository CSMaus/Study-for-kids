import { act, fireEvent } from "@testing-library/react";
import { expect, vi } from "vitest";

/**
 * the helpers of the tests of the page of the castle. the child's page is a game: it opens on the loading screen and the start screen, and the fly-round with its panel is one press from
 * there ("the view of the castle"). a test of the panel goes to it as a child does.
 */

const TIMEOUT = 8000;

export const gameState = (): string | null => document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? null;

/** waits until the game is in a state */
export async function inState(name: string): Promise<void> {
  await vi.waitFor(() => expect(gameState()).toBe(name), { timeout: TIMEOUT });
}

/** presses an item of a menu of the game, by its id in the list of data */
export async function pressItem(id: string): Promise<void> {
  await vi.waitFor(() => expect(document.querySelector(`[data-game="${id}"]`)).not.toBeNull(), { timeout: TIMEOUT });
  await act(async () => {
    fireEvent.click(document.querySelector(`[data-game="${id}"]`) as HTMLElement);
  });
}

/** when the page stands on the game's own screens (the child's page does), goes to the fly-round with its panel by the item of the start screen; a page that is there already is left alone */
export async function toOverview(): Promise<void> {
  if (!document.querySelector('[data-slot="game"]')) return;
  await pressItem("start.overview");
  await vi.waitFor(() => expect(document.querySelector('[data-slot="castle"]')).not.toBeNull(), { timeout: TIMEOUT });
}

/** a key of the game, pressed as a keyboard does, with nothing in particular in focus */
export async function pressKey(code: string): Promise<void> {
  await act(async () => {
    fireEvent.keyDown(window, { code });
    fireEvent.keyUp(window, { code });
  });
}
