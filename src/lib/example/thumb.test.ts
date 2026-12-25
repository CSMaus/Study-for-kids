import { describe, expect, it } from "vitest";
import type { Example } from "./example";
import { thumbOf } from "./thumb";
import { WAYS } from "./ways";

/** the card of every way has a picture that reads in its square (the owner, 23.12.2026: the card of "Числовая дорожка" was empty) */
const SAMPLES: Example[] = [
  { op: "add", terms: [11, 2] },
  { op: "add", terms: [38, 27] },
  { op: "add", terms: [3, 4] },
  { op: "sub", terms: [15, 7] },
  { op: "sub", terms: [33, 29] },
  { op: "mul", terms: [6, 4] },
  { op: "mul", terms: [23, 4] },
  { op: "div", terms: [24, 4] },
  { op: "div", terms: [14, 3] },
  { op: "div", terms: [72, 3] },
];

describe("the picture of a card of a way", () => {
  it("is no thread: no wider than two and a half times its height, and a good share of it is coloured", () => {
    for (const ex of SAMPLES) {
      for (const way of WAYS.filter((w) => w.op === ex.op && w.fits(ex))) {
        const thumb = thumbOf(way.steps(ex, "blocks").at(-1)?.things ?? []);
        const where = `${way.id} ${ex.terms.join(ex.op)}`;
        expect(thumb.squares.length, where).toBeGreaterThan(0);
        expect(thumb.width / thumb.height, where).toBeLessThanOrEqual(2.5 + 1e-9);
        const area = thumb.squares.reduce((s, q) => s + q.w * q.h, 0);
        expect(area / (thumb.width * thumb.height), where).toBeGreaterThan(0.12);
      }
    }
  });
});
