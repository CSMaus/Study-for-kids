import { describe, expect, it } from "vitest";

/**
 * no answer of a child is typed (the owner, 23.12.2026: the keyboard of a phone breaks the page; every answer is chosen from buttons). a field to type in is let stand only on the
 * screens of the grown-up (the code, the save, the question at the gate) and in the number pad of the sandbox; anywhere else in the pages and their parts it is a field a child
 * would have to type into.
 */

/** the source of every page and every part of a page, by path from src/ */
const sources = import.meta.glob<string>(["../components/**/*.tsx", "../routes/**/*.tsx", "!../**/*.test.tsx"], { query: "?raw", import: "default", eager: true });

/** a field to type in, in any of its forms: the kit's field, a bare one, a box of text, a number keyboard asked for, an element made editable */
const FIELD = /<(Input|input|textarea|Textarea)\b|\binputMode\s*=|\bcontentEditable\b/;

/** the files that may have a field: the grown-up's screens and the sandbox's number pad */
const ALLOWED = [/^components\/Grownup[^/]*\.tsx$/, /^components\/Sandbox[^/]*\.tsx$/];

/** the path of a file from src/, whichever way the glob wrote it (`./A.tsx` beside this file, `../routes/b.tsx` farther) */
const fromSrc = (path: string): string => (path.startsWith("./") ? `components/${path.slice(2)}` : path.replace(/^\.\.\//, ""));

/** the files with a field to type in that are no screen of the grown-up and no sandbox */
function typingFiles(files: Record<string, string>): string[] {
  return Object.entries(files)
    .map(([path, source]) => [fromSrc(path), source] as const)
    .filter(([path, source]) => FIELD.test(source) && !ALLOWED.some((allowed) => allowed.test(path)))
    .map(([path]) => path);
}

describe("The answers of a child", () => {
  it("are never typed: no page and no part of a page has a field, but the grown-up's screens and the sandbox", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(10);
    expect(typingFiles(sources)).toEqual([]);
  });

  it("are looked for in every form of a field, and the grown-up's screens are let be", () => {
    const field = (source: string) => typingFiles({ "./CastleTask.tsx": source });
    expect(field('<Input name="answer" />')).toEqual(["components/CastleTask.tsx"]);
    expect(field("<input value={v} />")).toEqual(["components/CastleTask.tsx"]);
    expect(field("<textarea />")).toEqual(["components/CastleTask.tsx"]);
    expect(field('<Field inputMode="numeric" />')).toEqual(["components/CastleTask.tsx"]);
    expect(field("<div contentEditable />")).toEqual(["components/CastleTask.tsx"]);
    expect(field("<AnswerChoices />")).toEqual([]);
    expect(typingFiles({ "./GrownupGate.tsx": "<Input />", "./SandboxTools.tsx": "<Input />" })).toEqual([]);
    expect(typingFiles({ "../routes/castle.tsx": "<Input />" })).toEqual(["routes/castle.tsx"]);
  });
});
