import { describe, expect, it } from "vitest";
import { SOFT_KINDS, SOFT_SIZE, SOFT_TONES, softSheets, type SoftKind } from "./soft";

const SEED = 7;
const GREY = 65793;
const FIRST = 40;
const STEP = 18;
/** the wrap step may be this many times the usual step between two neighbours, plus a little */
const WRAP_TIMES = 3;
const WRAP_SLACK = 0.002;
const FINE_MOST = 0.15;
const FORM_LEAST = 0.7;

const colorsOf = (kind: SoftKind): Record<string, number> => Object.fromEntries(SOFT_TONES[kind].map((name, i) => [name, (FIRST + i * STEP) * GREY]));

/** the mean step of the height between the lines `a` and `b` (columns, or rows when `rows`) */
function step(height: Float32Array, size: number, a: number, b: number, rows: boolean): number {
  let sum = 0;
  for (let k = 0; k < size; k++) sum += Math.abs(rows ? height[a * size + k] - height[b * size + k] : height[k * size + a] - height[k * size + b]);
  return sum / size;
}

describe("The soft sheets", () => {
  for (const kind of SOFT_KINDS) {
    it(`${kind}: the right size, values in their bounds, no seam on either edge, the same bytes from the same seed`, () => {
      const s = softSheets(kind, colorsOf(kind), SEED);
      const n = SOFT_SIZE * SOFT_SIZE;
      expect(s.size).toBe(SOFT_SIZE);
      expect(s.color.length).toBe(n * 4);
      expect(s.normal.length).toBe(n * 4);
      expect(s.height.length).toBe(n);
      expect(s.rough.length).toBe(n);
      let min = 1, max = 0, flat = true;
      for (let i = 0; i < n; i++) {
        const h = s.height[i], r = s.rough[i];
        if (!(h >= 0 && h <= 1 && r >= 0 && r <= 1)) throw new Error(`${kind}: a value out of 0..1 at ${i}: ${h}, ${r}`);
        if (s.normal[i * 4 + 2] < 128 || s.color[i * 4 + 3] !== 255) throw new Error(`${kind}: a normal that looks down or a clear pixel at ${i}`);
        if (s.normal[i * 4] !== s.normal[0]) flat = false;
        min = Math.min(min, h);
        max = Math.max(max, h);
      }
      expect(max - min).toBeGreaterThan(0.3);
      // the budget of the height: the big forms take most of the swing, the fine texture of the materials a small part
      expect(s.fine.length).toBe(n);
      let fineMin = 0, fineMax = 0, formMin = 1, formMax = 0;
      for (let i = 0; i < n; i++) {
        const f = s.fine[i], form = s.height[i] - f;
        fineMin = Math.min(fineMin, f);
        fineMax = Math.max(fineMax, f);
        formMin = Math.min(formMin, form);
        formMax = Math.max(formMax, form);
      }
      const fineShare = (fineMax - fineMin) / (max - min), formShare = (formMax - formMin) / (max - min);
      console.log(`${kind}: fine ${fineShare.toFixed(3)}, forms ${formShare.toFixed(3)} of the swing ${(max - min).toFixed(2)}`);
      expect(fineShare).toBeLessThanOrEqual(FINE_MOST);
      expect(formShare).toBeGreaterThanOrEqual(FORM_LEAST);
      expect(flat).toBe(false);
      for (const rows of [false, true]) {
        // the step over the edge is a step like any other inside the sheet: never bigger than the biggest of them, and near the usual one
        let inner = 0, most = 0;
        for (let k = 0; k + 1 < SOFT_SIZE; k++) {
          const d = step(s.height, SOFT_SIZE, k, k + 1, rows);
          inner += d;
          most = Math.max(most, d);
        }
        inner /= SOFT_SIZE - 1;
        const wrap = step(s.height, SOFT_SIZE, SOFT_SIZE - 1, 0, rows);
        expect(wrap).toBeLessThanOrEqual(most);
        expect(wrap).toBeLessThanOrEqual(inner * WRAP_TIMES + WRAP_SLACK);
      }
      const again = softSheets(kind, colorsOf(kind), SEED);
      expect(Buffer.from(again.color.buffer).equals(Buffer.from(s.color.buffer))).toBe(true);
      expect(Buffer.from(again.normal.buffer).equals(Buffer.from(s.normal.buffer))).toBe(true);
      expect(Buffer.from(again.height.buffer).equals(Buffer.from(s.height.buffer))).toBe(true);
      expect(Buffer.from(again.rough.buffer).equals(Buffer.from(s.rough.buffer))).toBe(true);
      const other = softSheets(kind, colorsOf(kind), SEED + 1);
      expect(Buffer.from(other.height.buffer).equals(Buffer.from(s.height.buffer))).toBe(false);
    });
  }

  it("asks for every colour of a kind by its name", () => {
    expect(() => softSheets("moss", {}, SEED)).toThrow();
  });
});
