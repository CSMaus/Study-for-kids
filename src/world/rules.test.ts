import { describe, expect, it } from "vitest";
import { ruleProblems } from "@/test/pageRules";

/** the source of every file of the world that is not a test, by path */
const sources = import.meta.glob<string>(["./*.{ts,tsx}", "!./*.test.{ts,tsx}"], { query: "?raw", import: "default", eager: true });

/** the files that turn words into a list of things and plan the badges and the walks: pure, so the rules of a scene hold in them */
const PURE = ["./vocabulary.ts", "./labels.ts", "./layout.ts", "./wander.ts", "./cat.ts", "./bush.ts"];

describe("The code of the world", () => {
  it("finds its files", () => {
    expect(Object.keys(sources)).toEqual(expect.arrayContaining([...PURE, "./view.ts", "./World.tsx", "./materials.ts", "./palette.ts"]));
  });

  it("has, in the files that make the scene's things, no timer, no clock, no value kept from a frame before and no tuning number in a body", () => {
    for (const name of PURE) expect(ruleProblems(name, sources[name], "scene"), name).toEqual([]);
  });

  it("has no long dash and no address to the reader in any file", () => {
    for (const [name, text] of Object.entries(sources)) expect(ruleProblems(name, text, "route"), name).toEqual([]);
  });

  it("takes time only from the page's clock: no timer, no reading of the clock, no random numbers of its own", () => {
    for (const [name, text] of Object.entries(sources)) {
      const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
      expect(/\b(?:setTimeout|setInterval|requestAnimationFrame|performance\.now|Date\.now|Math\.random)\b/.test(code), name).toBe(false);
    }
  });

  it("loads nothing from outside: no picture, no address, no loader", () => {
    for (const [name, text] of Object.entries(sources)) {
      const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
      expect(/https?:|\.(?:png|jpe?g|gif|webp|svg)\b|TextureLoader|fetch\(/.test(code), name).toBe(false);
    }
  });
});
