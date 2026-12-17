import { describe, expect, it } from "vitest";
import en from "@/locales/en/common.json";
import fr from "@/locales/fr/common.json";
import ko from "@/locales/ko/common.json";
import ru from "@/locales/ru/common.json";
import { placesOf } from "@/explain/texts";
import { LANGUAGES } from "@/lib/site";

const catalogues: Record<string, unknown> = { ru, en, ko, fr };

/** a line made of places of values and signs only, such as the record of a thick wall "{{height}} · {{across}} · {{deep}} = {{total}}", has no script to check */
const hasLetters = (text: string): boolean => /\p{L}/u.test(text.replace(/\{\{\w+\}\}/g, ""));

/** every string of a catalogue by its path, "nav.skip" */
function flat(node: unknown, path = ""): Record<string, string> {
  if (typeof node === "string") return { [path]: node };
  if (node && typeof node === "object") {
    return Object.assign({}, ...Object.entries(node).map(([key, value]) => flat(value, path ? `${path}.${key}` : key)));
  }
  return {};
}

const LONG_DASH = /[–—]/;
const CYRILLIC = /\p{Script=Cyrillic}/u;
const HANGUL = /\p{Script=Hangul}/u;
const LATIN = /\p{Script=Latin}/u;

describe("The message catalogue of the shell", () => {
  it("has one file for each language the site offers, and no other", () => {
    expect(Object.keys(catalogues).sort()).toEqual(LANGUAGES.map((l) => l.code).sort());
  });

  it("has the same keys in the four languages", () => {
    const keys = Object.keys(flat(ru)).sort();
    expect(keys.length).toBeGreaterThan(0);
    for (const code of Object.keys(catalogues)) expect(Object.keys(flat(catalogues[code])).sort(), code).toEqual(keys);
  });

  it("has a text for every key, with the same places of values in every language", () => {
    const base = flat(ru);
    for (const [code, catalogue] of Object.entries(catalogues)) {
      const strings = flat(catalogue);
      for (const [key, text] of Object.entries(strings)) {
        expect(text.trim(), `${code} ${key}`).not.toBe("");
        expect(placesOf(text).sort(), `${code} ${key}`).toEqual(placesOf(base[key]).sort());
      }
    }
  });

  it("has no long dash in any text", () => {
    for (const [code, catalogue] of Object.entries(catalogues)) {
      for (const [key, text] of Object.entries(flat(catalogue))) expect(LONG_DASH.test(text), `${code} ${key}`).toBe(false);
    }
  });

  it("writes every string of each language in its own script: Russian in Cyrillic only, Korean in Hangul, English and French in Latin", () => {
    // the name of a place of a value, such as {{n}}, is not shown to a reader, so it is left out of the check
    for (const [key, whole] of Object.entries(flat(ru)).filter(([, line]) => hasLetters(line))) {
      const text = whole.replace(/\{\{\w+\}\}/g, "");
      expect(CYRILLIC.test(text), `ru ${key}`).toBe(true);
      expect(LATIN.test(text), `ru ${key}`).toBe(false);
      expect(HANGUL.test(text), `ru ${key}`).toBe(false);
    }
    for (const [key, text] of Object.entries(flat(ko)).filter(([, line]) => hasLetters(line))) {
      expect(HANGUL.test(text), `ko ${key}`).toBe(true);
      expect(CYRILLIC.test(text), `ko ${key}`).toBe(false);
    }
    for (const [code, catalogue] of [["en", en], ["fr", fr]] as const) {
      for (const [key, text] of Object.entries(flat(catalogue)).filter(([, line]) => hasLetters(line))) {
        expect(LATIN.test(text), `${code} ${key}`).toBe(true);
        expect(CYRILLIC.test(text), `${code} ${key}`).toBe(false);
        expect(HANGUL.test(text), `${code} ${key}`).toBe(false);
      }
    }
  });

  it("does not address a child as a group in Russian: no words of the plural of address", () => {
    for (const [key, text] of Object.entries(flat(ru))) expect(/(^|[^\p{L}])(вы|мы|вас|нас|вам|нам|ваш\p{L}*|наш\p{L}*)($|[^\p{L}])/iu.test(text), key).toBe(false);
  });

  it("has a title, a line and a way on for each state of a page, and a name for the world and the task", () => {
    for (const key of ["state.loading.title", "state.error.title", "state.error.text", "state.error.retry", "state.notFound.title", "state.notFound.text", "world.label", "world.loading", "world.unavailable.title", "world.unavailable.text", "world.empty.title", "world.empty.text", "task.label"]) {
      for (const [code, catalogue] of Object.entries(catalogues)) expect(flat(catalogue)[key]?.trim(), `${code} ${key}`).toBeTruthy();
    }
  });

  it("has a name of the site in every language", () => {
    for (const [code, catalogue] of Object.entries(catalogues)) expect(flat(catalogue)["site.name"]?.trim(), code).toBeTruthy();
  });
});
