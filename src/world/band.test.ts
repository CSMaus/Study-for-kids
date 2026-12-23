import { afterEach, describe, expect, it } from "vitest";
import { BANDS, DEFAULT_BAND, currentBand, forBand, onBandChange, setBand, type ByBand } from "./band";

/** the band of school classes the player plays at, and how an object picks its variant for it */

afterEach(() => setBand(DEFAULT_BAND));

describe("The band of classes", () => {
  it("is the younger one until it is set, out of three", () => {
    expect(BANDS).toEqual(["younger", "middle", "older"]);
    expect(currentBand()).toBe("younger");
  });

  it("picks an object's own variant for a band, or the nearest one below it", () => {
    const all: ByBand<string> = { younger: "y", middle: "m", older: "o" };
    expect(BANDS.map((b) => forBand(all, b))).toEqual(["y", "m", "o"]);
    const twoOf: ByBand<string> = { younger: "y", older: "o" };
    expect(BANDS.map((b) => forBand(twoOf, b))).toEqual(["y", "y", "o"]);
    const one: ByBand<string> = { younger: "y" };
    expect(BANDS.map((b) => forBand(one, b))).toEqual(["y", "y", "y"]);
  });

  it("tells the views that watch it each change, once, and none after they stop watching", () => {
    const seen: string[] = [];
    const stop = onBandChange((b) => seen.push(b));
    setBand("middle");
    setBand("middle");
    setBand("older");
    expect(currentBand()).toBe("older");
    stop();
    setBand("younger");
    expect(seen).toEqual(["middle", "older"]);
  });
});
