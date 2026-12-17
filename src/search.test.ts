import { describe, expect, it } from "vitest";
import { seedSearch } from "@/lib/search";

describe("The seed of an address", () => {
  it("is a whole number from zero up, given as a number or as the digits of one", () => {
    expect(seedSearch({ seed: 0 })).toEqual({ seed: 0 });
    expect(seedSearch({ seed: 12 })).toEqual({ seed: 12 });
    expect(seedSearch({ seed: "12" })).toEqual({ seed: 12 });
    expect(seedSearch({ seed: "007" })).toEqual({ seed: 7 });
  });

  it("is no seed when it is not that, and the key is there all the same", () => {
    for (const seed of [undefined, null, "", "abc", "1e3", "1.5", "-3", -3, 1.5, NaN, Infinity, 2 ** 53, "9007199254740993", true, {}, [], [1]]) {
      const read = seedSearch({ seed });
      expect(read.seed, String(seed)).toBeUndefined();
      expect("seed" in read, String(seed)).toBe(true);
    }
    expect(seedSearch({})).toEqual({ seed: undefined });
  });

  it("is, over 1000 values, a safe whole number or nothing, the same every time, and never changed on the way", () => {
    let state = 2024;
    const next = () => (state = (state * 1103515245 + 12345) % 2147483648);
    for (let i = 0; i < 1000; i++) {
      const n = next() % 1000000;
      const raw = [n, String(n), -n - 1, n + 0.5, `x${n}`, ` ${n}`, `${n}.`, `+${n}`][next() % 8];
      const read = seedSearch({ seed: raw });
      expect(seedSearch({ seed: raw })).toEqual(read);
      if (read.seed !== undefined) {
        expect(Number.isSafeInteger(read.seed)).toBe(true);
        expect(read.seed).toBeGreaterThanOrEqual(0);
        expect(read.seed).toBe(n);
      }
    }
  });
});
