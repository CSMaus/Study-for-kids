/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * the look of the app is the kit's: the files of the app write no colour, no size of text, no radius, no shadow,
 * no style of their own. a page that needs a new look asks the kit for an element (docs/KIDS-MAP.md, section 3).
 */

/** the source of every file of the app that draws, by path; the tests, the generated tree and the catalogues are not among them */
const sources = import.meta.glob<string>(["./**/*.{ts,tsx}", "!./**/*.test.{ts,tsx}", "!./routeTree.gen.ts", "!./test/**"], { query: "?raw", import: "default", eager: true });

const COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklch|oklab|lab|lch|hwb|color-mix)\(/i;
const LENGTH = /(?<![\w#.-])\d*\.?\d+(?:px|rem|em|vw|vh|dvh|svh|pt)\b/;
// the utility classes that set a colour, a size of text, a radius, a shadow, a border, a font or a ring
const UTILITY = /(?<![\w-])(?:bg|text|border|ring|shadow|rounded|outline|fill|stroke|font|leading|tracking|opacity|drop-shadow|backdrop|blur)-[\w[(/.%-]+/;
const OWN_STYLE = /\bstyle\s*=\s*\{|<style[\s>]|\bstyle\s*:\s*\{|\.style\.[a-zA-Z]+\s*=(?!=)|setProperty\(|insertRule\(|adoptedStyleSheets|createElement\(\s*["']style["']/;
// only the strings and the markup are looked at, so the words of a comment never trip a rule
const withoutComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

export function lookProblems(name: string, text: string): string[] {
  const out: string[] = [];
  const code = withoutComments(text);
  code.split("\n").forEach((line, i) => {
    if (COLOUR.test(line)) out.push(`${name} line ${i + 1}: a colour of its own`);
    if (LENGTH.test(line)) out.push(`${name} line ${i + 1}: a size of its own`);
    if (OWN_STYLE.test(line)) out.push(`${name} line ${i + 1}: a style of its own`);
    // a class name is read from the string it is in, with a space or a quote before it
    for (const m of line.matchAll(/["'`]([^"'`]*)["'`]/g)) if (UTILITY.test(m[1])) out.push(`${name} line ${i + 1}: a utility class of look, ${m[1].trim().slice(0, 40)}`);
  });
  return out;
}

describe("The look of the app", () => {
  // lengths that are not on the page: the margin in which an observer sees a story come near, in lib/storyClock.ts
  const NOT_LOOK = new Set(["./lib/storyClock.ts line 7: a size of its own"]);

  it("is found in the files of the app, none of which writes a colour, a size, a radius, a shadow or a style", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(10);
    for (const [name, text] of Object.entries(sources)) expect(lookProblems(name, text).filter((p) => !NOT_LOOK.has(p)), name).toEqual([]);
  });

  it("is caught when a file writes a look of its own", () => {
    expect(lookProblems("a.tsx", 'const a = <p style={{ color: "red" }}>x</p>;')).not.toEqual([]);
    expect(lookProblems("a.tsx", 'const c = "#e6748e";')).not.toEqual([]);
    expect(lookProblems("a.tsx", 'const c = "rgb(0 0 0)";')).not.toEqual([]);
    expect(lookProblems("a.tsx", 'const a = <p className="rounded-lg shadow-md">x</p>;')).not.toEqual([]);
    expect(lookProblems("a.tsx", 'const a = <p className="text-sm">x</p>;')).not.toEqual([]);
    expect(lookProblems("a.tsx", 'const w = "12px";')).not.toEqual([]);
    expect(lookProblems("a.tsx", 'el.style.color = "x";')).not.toEqual([]);
    expect(lookProblems("a.tsx", 'document.head.append(document.createElement("style"));')).not.toEqual([]);
  });

  it("lets a comment and the words of a text be", () => {
    expect(lookProblems("a.tsx", "// a colour like #e6748e, a size like 12px, a class like rounded-lg")).toEqual([]);
    expect(lookProblems("a.tsx", '/* border-2 and 4px */ const a = t("nav.skip");')).toEqual([]);
    expect(lookProblems("a.tsx", 'const a = <Link to="/topics/$topic">x</Link>;')).toEqual([]);
  });

  it("keeps the sheet of the app to the imports of the kit and the base of the page", () => {
    const sheet = readFileSync("src/styles.css", "utf8");
    expect(sheet).toContain('@import "../ui-kit/src/index.css"');
    expect(COLOUR.test(sheet)).toBe(false);
    expect(/font-|border|shadow|radius|background/.test(sheet)).toBe(false);
  });

  it("has no other stylesheet in src", () => {
    const sheets = Object.keys(import.meta.glob(["./**/*.css", "!./styles.css"], { query: "?url", eager: false }));
    expect(sheets).toEqual([]);
  });
});
