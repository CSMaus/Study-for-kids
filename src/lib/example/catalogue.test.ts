import { describe, expect, it } from "vitest";
import en from "@/locales/en/example.json";
import fr from "@/locales/fr/example.json";
import ko from "@/locales/ko/example.json";
import ru from "@/locales/ru/example.json";
import { placesOf } from "@/explain/texts";
import { OPS, type Example } from "./example";
import { introSteps } from "./intro";
import { RANGE_BLOCKS } from "./ranges";
import { THINGS } from "./steps";
import { WAYS, nameOf } from "./ways";

/** the texts of the tab "Пример" (src/locales/<lang>/example.json, read as "example." of the common catalogue) */
const catalogues: Record<string, unknown> = { ru, en, fr, ko };

function flat(node: unknown, path = ""): Record<string, string> {
  if (typeof node === "string") return { [path]: node };
  if (node && typeof node === "object") return Object.assign({}, ...Object.entries(node).map(([key, value]) => flat(value, path ? `${path}.${key}` : key)));
  return {};
}

const LONG_DASH = /[–—]/;
const SCRIPT: Record<string, { own: RegExp; other: RegExp }> = {
  ru: { own: /\p{Script=Cyrillic}/u, other: /[\p{Script=Latin}\p{Script=Hangul}]/u },
  en: { own: /\p{Script=Latin}/u, other: /[\p{Script=Cyrillic}\p{Script=Hangul}]/u },
  fr: { own: /\p{Script=Latin}/u, other: /[\p{Script=Cyrillic}\p{Script=Hangul}]/u },
  ko: { own: /\p{Script=Hangul}/u, other: /\p{Script=Cyrillic}/u },
};
const ADDRESS = /(^|[^\p{L}])(you|we|вы|мы)([^\p{L}]|$)/iu;

describe("the texts of the examples of the sandbox", () => {
  const base = flat(ru);

  it("have the same keys and places of values in the four languages, no long dash, no talk to the reader, each in its own script", () => {
    for (const [code, catalogue] of Object.entries(catalogues)) {
      const strings = flat(catalogue);
      expect(Object.keys(strings).sort(), code).toEqual(Object.keys(base).sort());
      for (const [key, text] of Object.entries(strings)) {
        expect(text.trim(), `${code} ${key}`).not.toBe("");
        expect(placesOf(text).sort(), `${code} ${key}`).toEqual(placesOf(base[key]).sort());
        expect(LONG_DASH.test(text), `${code} ${key}`).toBe(false);
        expect(ADDRESS.test(text), `${code} ${key}`).toBe(false);
        const letters = text.replace(/\{\{\w+\}\}/g, "");
        if (/\p{L}/u.test(letters)) {
          expect(SCRIPT[code].own.test(letters), `${code} ${key}`).toBe(true);
          expect(SCRIPT[code].other.test(letters), `${code} ${key}`).toBe(false);
        }
      }
    }
  });

  it("never call the sandbox's play a lesson", () => {
    for (const text of Object.values(base)) expect(/урок/i.test(text), text).toBe(false);
  });

  it("have a text for every line of every way, every name of a way, every action and block", () => {
    const say = new Set<string>();
    const names = new Set<string>();
    const samples: Example[] = [
      ...["7+7", "38+27", "1+2+3+4", "7+7+7+7", "3+5+3+5", "90+90", "9+9+9", "15+3"].map((t) => t.split("+").map(Number)).map((terms): Example => ({ op: "add", terms })),
      ...[[15, 7], [52, 27], [48, 23], [100, 3], [12, 6], [7, 7]].map((terms): Example => ({ op: "sub", terms })),
      ...[[3, 4], [7, 7], [5, 4], [23, 4], [20, 4], [2, 3, 4]].map((terms): Example => ({ op: "mul", terms })),
      ...[[12, 3], [14, 3], [72, 3], [100, 3], [16, 1], [20, 10]].map((terms): Example => ({ op: "div", terms })),
    ];
    for (const ex of samples) {
      for (const way of WAYS.filter((w) => w.op === ex.op && w.fits(ex))) {
        names.add(nameOf(way, ex));
        for (const things of way.things ? THINGS : (["blocks"] as const)) for (const step of way.steps(ex, things)) say.add(step.say.key);
      }
    }
    for (const step of introSteps()) say.add(step.say.key);
    for (const key of say) expect(base[`say.${key}`], key).toBeDefined();
    for (const way of WAYS) expect(base[`ways.${way.id}`], way.id).toBeDefined();
    for (const name of names) expect(base[`ways.${name}`], name).toBeDefined();
    for (const op of OPS) expect(base[`ranges.ops.${op}`], op).toBeDefined();
    for (const thing of THINGS) expect(base[`things.${thing}`], thing).toBeDefined();
    expect(RANGE_BLOCKS.length).toBeGreaterThan(0);
  });
});
