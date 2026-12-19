import { describe, expect, it } from "vitest";
import { literalProblems, ruleProblems } from "@/test/pageRules";

/**
 * the rules of the code of the castle, as the pack lays them down (docs/KIDS-CASTLE-MAP.md, "Правила тестов для файлов замка"). the page rules of the
 * repository do not look into src/castle/, so this file does, with three kinds of file, told apart by their names: a new room, a new folder of the castle
 * or a new file falls into a kind by its name, and a file that falls into none is a finding. the look rules (no colour, no size, no style of its own)
 * are src/look.test.ts's, which takes the whole of src/castle/ already.
 */

const sources = import.meta.glob<string>(["./**/*.{ts,tsx}", "!./**/*.test.{ts,tsx}"], { query: "?raw", import: "default", eager: true });

const strip = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

/** palettes: the colours of the castle are numbers written here and nowhere else */
const isPalette = (name: string) => /(^|\/)palette\.ts$/.test(name);
/** data: numbers and tables, no drawing: the rules of a scene hold in them whole (no timer, no clock, no kept value, no tuning number in a body) */
const isData = (name: string) =>
  isPalette(name) || /(^|\/)(data|allowed)\.ts$/.test(name) || /^\.\/(ids|types|place)\.ts$/.test(name) || /^\.\/outer\/place\.ts$/.test(name) || /^\.\/(plan|state|walk)\/(?!.*(?:build|view|draw|pad))[^/]*\.ts$/.test(name);
/** components: a page's part, which draws no text of its own */
const isComponent = (name: string) => name.endsWith(".tsx");
/** placing and drawing: the builder, the kit, the pictures, the dragon, the outside, the view out of the windows */
const isDrawing = (name: string) => /(^|\/)(build[\w-]*|pictures)\.ts$/.test(name) || /^\.\/(kit|dragon|outer|surround)\//.test(name);

const kindOf = (name: string): "data" | "component" | "drawing" | "other" => (isData(name) ? "data" : isComponent(name) ? "component" : isDrawing(name) ? "drawing" : "other");

/** the files the castle has now by kind */
const all = Object.entries(sources);

describe("The code of the castle", () => {
  it("finds its files, and puts each in the kind its name gives", () => {
    expect(all.length).toBeGreaterThan(20);
    const kinds = new Set(all.map(([name]) => kindOf(name)));
    for (const kind of ["data", "component", "drawing"]) expect(kinds.has(kind as never), kind).toBe(true);
    // the files the pack names are where it says
    for (const name of ["./ids.ts", "./types.ts", "./outer/place.ts", "./palette.ts", "./kit/builder.ts", "./kit/faces.ts", "./rooms/registry.ts", "./rooms/bedroom/data.ts", "./rooms/bedroom/build.ts", "./CastleView.tsx"]) {
      expect(sources[name], name).toBeDefined();
    }
    expect(kindOf("./rooms/bedroom/data.ts")).toBe("data");
    expect(kindOf("./rooms/bedroom/palette.ts")).toBe("data");
    expect(kindOf("./rooms/bedroom/build.ts")).toBe("drawing");
    expect(kindOf("./kit/faces.ts")).toBe("drawing");
    expect(kindOf("./outer/castle/build-towers.ts")).toBe("drawing");
    expect(kindOf("./walk/grid.ts")).toBe("data");
    expect(kindOf("./CastleView.tsx")).toBe("component");
  });

  it("has, in the files of data, the rules of a scene: no timer, no clock, no value kept between frames, no tuning number in a body", () => {
    for (const [name, text] of all) if (kindOf(name) === "data") expect(ruleProblems(name, text, "scene"), name).toEqual([]);
  });

  it("has, in every file, no long dash and no address to the reader", () => {
    for (const [name, text] of all) expect(ruleProblems(name, text, "route"), name).toEqual([]);
  });

  it("takes time only from the world's loop and draws only in it: no timer, no clock, no random numbers of its own, no loop of its own, in any file", () => {
    for (const [name, text] of all) expect(/\b(?:setTimeout|setInterval|requestAnimationFrame|cancelAnimationFrame|performance\.now|Date\.now|Math\.random)\b/.test(strip(text)), name).toBe(false);
  });

  it("loads nothing from outside: no picture, no address, no loader, no font", () => {
    for (const [name, text] of all) expect(/https?:|\.(?:png|jpe?g|gif|webp|svg|woff2?|ttf)\b|TextureLoader|FontLoader|fetch\(/.test(strip(text)), name).toBe(false);
  });

  it("writes a colour as a number only in a palette: no 0x colour in any other file", () => {
    for (const [name, text] of all) if (!isPalette(name)) expect(/\b0x[0-9a-fA-F]{3,8}\b/.test(strip(text)), name).toBe(false);
  });

  it("writes no text of the reader in its components: the words are in the approved files of src/explain/castle/", () => {
    for (const [name, text] of all) if (kindOf(name) === "component") expect(literalProblems(name, text), name).toEqual([]);
  });

  it("has the one frame loop of the world and no other: nothing of the castle names the loop", () => {
    for (const [name, text] of all) expect(/\brequestAnimationFrame\b/.test(strip(text)), name).toBe(false);
  });

  it("hooks nothing to the screen's draw in the files of a room: no `onBeforeRender`; what moves is given the frame by the kit (`Live` in types.ts)", () => {
    const rooms = all.filter(([name]) => name.startsWith("./rooms/"));
    expect(rooms.length).toBeGreaterThan(10);
    for (const [name, text] of rooms) expect(/\bonBeforeRender\b|\bonAfterRender\b/.test(strip(text)), name).toBe(false);
  });

  it("makes its random numbers from the world's generator with a seed: nothing in the drawing calls a random number of its own", () => {
    for (const [name, text] of all) if (kindOf(name) === "drawing") expect(/Math\.random|crypto\.getRandomValues/.test(strip(text)), name).toBe(false);
  });
});

describe("The check of the kinds", () => {
  it("is caught when a drawing file reads the clock, writes a colour or starts its own loop, and when a data file keeps a value", () => {
    expect(ruleProblems("data.ts", "let seen = 0;", "scene")).not.toEqual([]);
    expect(ruleProblems("data.ts", "export const f = (x: number) => x * 7;", "scene")).not.toEqual([]);
    expect(ruleProblems("data.ts", "export const f = (x: number) => x * 2;", "scene")).toEqual([]);
    expect(/\b(?:setTimeout|requestAnimationFrame|performance\.now|Math\.random)\b/.test("const t = performance.now();")).toBe(true);
    expect(/\b0x[0-9a-fA-F]{3,8}\b/.test("const gold = 0xe8b840;")).toBe(true);
    expect(literalProblems("a.tsx", "export const A = () => <p>Hello there</p>;")).not.toEqual([]);
    // the hook of the screen's draw is seen in a room's file, and not in a comment
    const hook = (text: string) => /\bonBeforeRender\b|\bonAfterRender\b/.test(strip(text));
    expect(hook("mesh.onBeforeRender = () => {};")).toBe(true);
    expect(hook("/* it was moved by onBeforeRender */ const a = 1;")).toBe(false);
  });
});
