import { describe, expect, it, vi } from "vitest";
import { PIECE_GAP, PIECE_KEY, isMissingPiece, reloadForPiece } from "./stalePiece";

const storeOf = (kept: Record<string, string> = {}) => ({ getItem: (key: string) => kept[key] ?? null, setItem: (key: string, value: string) => void (kept[key] = value) });

describe("a piece of the app that the site no longer has", () => {
  it("is known by the words of every browser, and nothing else is", () => {
    expect(isMissingPiece(new TypeError("Failed to fetch dynamically imported module: https://site/assets/HeroEditor-f_j7pRXy.js"))).toBe(true);
    expect(isMissingPiece(new TypeError("error loading dynamically imported module: https://site/assets/HeroEditor-f_j7pRXy.js"))).toBe(true);
    expect(isMissingPiece(new TypeError("Importing a module script failed."))).toBe(true);
    expect(isMissingPiece(new Error("Unable to preload CSS for /assets/World-abc.css"))).toBe(true);
    expect(isMissingPiece(new Error("Cannot read properties of undefined (reading 'look')"))).toBe(false);
    expect(isMissingPiece(undefined)).toBe(false);
  });

  it("brings the page again once, and not a second time within the gap", () => {
    const reload = vi.fn();
    const store = storeOf();
    const error = new TypeError("Importing a module script failed.");
    expect(reloadForPiece(error, { store, now: 1000, reload })).toBe(true);
    expect(store.getItem(PIECE_KEY)).toBe("1000");
    expect(reloadForPiece(error, { store, now: 1000 + PIECE_GAP - 1, reload })).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    // a later publishing, long after: the page is brought again for it too
    expect(reloadForPiece(error, { store, now: 1000 + PIECE_GAP, reload })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("leaves another error, a browser with no storage and a storage that keeps nothing to the notice", () => {
    const reload = vi.fn();
    const error = new TypeError("Importing a module script failed.");
    expect(reloadForPiece(new Error("broken"), { store: storeOf(), now: 1, reload })).toBe(false);
    expect(reloadForPiece(error, { store: null, now: 1, reload })).toBe(false);
    expect(reloadForPiece(error, { store: { getItem: () => null, setItem: () => {} }, now: 1, reload })).toBe(false);
    expect(reloadForPiece(error, { store: { getItem: () => { throw new Error("refused"); }, setItem: () => {} }, now: 1, reload })).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
