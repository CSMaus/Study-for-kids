import { act, fireEvent } from "@testing-library/react";
import { expect, vi } from "vitest";
import { CASTLE_AT, CASTLE_HALF } from "@/castle/outer/place";
import { groundAt, rayOf } from "@/castle/plan/chosen";
import { FIELD } from "@/castle/plan/fly-view";
import { CASTLE_TASKS } from "@/lessons/topics/castle";
import type { Driver } from "@/world/guest";

/**
 * the helpers of the tests of the page of the castle. the child's page is a game: it opens on the loading screen and the start screen, and the view from above is one press from there. the
 * child's view is the world alone: a press on the castle opens the task of its next step. the panel with the steps one by one is the view of a grown-up's (an address of development).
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

/** begins a new game from the start screen: "play" opens the walk with the editor of the hero over it, and its "done" goes into the walk */
export async function startNewGame(): Promise<void> {
  await pressItem("start.play");
  await inState("pause.hero");
  await pressItem("look.done");
}

/**
 * when the page stands on the game's own screens (the child's page does), goes to the view from above by the item of the start screen; a page that is there already is left alone. the
 * child's view from above is the world alone, with the bar of the view over it and no panel; the panel (`data-slot="castle"`) is the view of a grown-up's
 */
export async function toOverview(): Promise<void> {
  if (!document.querySelector('[data-slot="game"]')) return;
  await pressItem("start.overview");
  await vi.waitFor(() => expect(document.querySelector('[data-castle="leave"]')).not.toBeNull(), { timeout: TIMEOUT });
}

/** the shape of the picture a test presses on: jsdom lays nothing out, so the canvas is given a box */
const BOX = { width: 160, height: 100 };
/** how many points across and down the picture are tried for the ground of the castle */
const TRIED = 40;

/**
 * presses the castle in the child's view from above, as a mouse does: a short press on the picture at a point whose ground is the castle's. `driver` is the one the page handed to the world
 * (the mock of the world keeps it): it says where the camera stands, so the point is found and not guessed. the task of the castle is then on the screen (`data-game="sign.dialog"`)
 */
export async function pressCastle(driver: Driver | null | undefined): Promise<void> {
  if (!driver) throw new Error("nobody leads the camera of the view from above");
  const canvas = document.querySelector("canvas") as HTMLCanvasElement;
  canvas.getBoundingClientRect = () => ({ ...BOX, left: 0, top: 0, right: BOX.width, bottom: BOX.height, x: 0, y: 0, toJSON: () => ({}) });
  const aspect = BOX.width / BOX.height;
  const pose = driver.frame({ time: 0, dt: 0, still: true, night: 0 }, aspect);
  let at: { x: number; y: number } | null = null;
  for (let row = 1; row < TRIED && !at; row++) {
    for (let column = 1; column < TRIED && !at; column++) {
      const x = (column / TRIED) * 2 - 1;
      const y = (row / TRIED) * 2 - 1;
      const ground = groundAt(rayOf(pose, x, y, aspect, FIELD));
      // well inside the ground of the castle, so that a point at its edge is not asked of
      if (ground && Math.abs(ground[0] - CASTLE_AT.x) < CASTLE_HALF.x / 2 && Math.abs(ground[1] - CASTLE_AT.z) < CASTLE_HALF.z / 2) at = { x, y };
    }
  }
  if (!at) throw new Error("the ground of the castle is not in the picture of the view from above");
  const point = { pointerId: 1, pointerType: "mouse", button: 0, clientX: ((at.x + 1) / 2) * BOX.width, clientY: ((1 - at.y) / 2) * BOX.height };
  await act(async () => {
    fireEvent.pointerDown(canvas, point);
    fireEvent.pointerUp(canvas, point);
  });
  await vi.waitFor(() => expect(document.querySelector('[data-game="sign.dialog"]')).not.toBeNull(), { timeout: TIMEOUT });
  // the castle's dialogue first asks for "build" (the camera goes to the place of the step), and the task comes after it
  const aim = document.querySelector('[data-game="sign.dialog"] [data-castle="aim"]') as HTMLElement | null;
  if (aim)
    await act(async () => {
      fireEvent.click(aim);
    });
}

/** shuts the castle's dialogue, which stays open after a step is built with the task of the next one */
export async function closeCastleDialog(): Promise<void> {
  const close = document.querySelector('[data-game="sign.dialog"] [data-part="dialog-close"]') as HTMLElement | null;
  if (close)
    await act(async () => {
      fireEvent.click(close);
    });
  await vi.waitFor(() => expect(document.querySelector('[data-game="sign.dialog"]')).toBeNull(), { timeout: TIMEOUT });
}

/**
 * builds the next item of the castle as a child does in the view from above: the castle is pressed, the story of the step is answered, and the button that builds is pressed. the dialogue
 * goes when the item is built
 */
export async function buildNext(driver: Driver | null | undefined): Promise<void> {
  await pressCastle(driver);
  const asked = document.querySelector('[data-slot="castle-task"][data-phase="asking"]') !== null;
  await solveStory();
  // a step with a story is built by the right answer itself, and then the button that goes on comes; a step with none is built by its button
  const button = asked ? '[data-game="sign.dialog"] [data-castle="on"]' : '[data-game="sign.dialog"] [data-castle="next"]';
  await vi.waitFor(() => expect(document.querySelector(button)).not.toBeNull(), { timeout: TIMEOUT });
  if (!asked)
    await act(async () => {
    fireEvent.click(document.querySelector('[data-game="sign.dialog"] [data-castle="next"]') as HTMLElement);
  });
  await closeCastleDialog();
}

/**
 * answers the story that opens the next step, when the child's panel shows one (src/components/CastleTask.tsx): the button of the right number is pressed, and then the button
 * that builds the step (`data-castle="next"`) is there to press. a panel with no story to answer (the owner's view, a step with a button) is left alone
 */
export async function solveStory(): Promise<void> {
  const story = document.querySelector('[data-slot="castle-task"][data-phase="asking"]') as HTMLElement | null;
  if (!story) return;
  const task = CASTLE_TASKS.find((t) => t.key === story.dataset.taskKey);
  if (!task) throw new Error(`the panel shows a story the topic has not got: ${story.dataset.taskKey}`);
  await act(async () => {
    fireEvent.click(story.querySelector(`[data-choice="${task.answer}"]`) as HTMLElement);
  });
}

/** a key of the game, pressed as a keyboard does, with nothing in particular in focus */
export async function pressKey(code: string): Promise<void> {
  await act(async () => {
    fireEvent.keyDown(window, { code });
    fireEvent.keyUp(window, { code });
  });
}
