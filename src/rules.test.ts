import { describe, expect, it } from "vitest";
import { literalProblems, ruleProblems } from "@/test/pageRules";

/** the source of every file of the app that a reader's page is made of, by path */
const pages = import.meta.glob<string>(["./routes/**/*.tsx", "./components/**/*.tsx", "./boot.tsx", "./main.tsx", "./i18n.ts", "./router.ts", "./lib/**/*.{ts,tsx}", "!./lib/**/*.test.*"], {
  query: "?raw",
  import: "default",
  eager: true,
});

/** the files whose code has no text of a reader: a literal there is a text that is not in a file of texts */
const drawn = (name: string) => name.startsWith("./routes/") || name.startsWith("./components/");

describe("The rules of code for the files of a page", () => {
  it("find the files of the app", () => {
    expect(Object.keys(pages)).toEqual(
      expect.arrayContaining([
        "./routes/__root.tsx",
        "./routes/index.tsx",
        "./routes/kit.tsx",
        "./routes/sandbox.tsx",
        "./routes/grownup.tsx",
        "./routes/save.tsx",
        "./routes/topics/$topic/index.tsx",
        "./routes/topics/$topic/lesson.tsx",
        "./routes/topics/$topic/house.$which.tsx",
        "./components/AppBar.tsx",
        "./components/WorldFrame.tsx",
        "./components/Notices.tsx",
        "./boot.tsx",
        "./lib/store.ts",
      ]),
    );
  });

  it("find nothing in the files of the app: no long dash, no address to the reader", () => {
    for (const [name, text] of Object.entries(pages)) {
      expect(ruleProblems(name, text, "route"), name).toEqual([]);
    }
  });

  it("find no text of a reader written as a literal in a route or a component: every text is in a file", () => {
    for (const [name, text] of Object.entries(pages)) {
      if (!drawn(name)) continue;
      expect(literalProblems(name, text), name).toEqual([]);
    }
  });

  it("do catch a long dash, an address to the reader and a literal text", () => {
    expect(ruleProblems("a.tsx", 'const a = "one — two";', "route").length).toBeGreaterThan(0);
    expect(ruleProblems("a.tsx", 'const a = "we will build";', "route")).toEqual(["a.tsx line 1: the text addresses the reader"]);
    expect(literalProblems("a.tsx", "export const A = () => <h1>Hello world</h1>;").length).toBe(1);
  });

  it("do catch a timer and a tuning number in a scene file", () => {
    expect(ruleProblems("s.ts", "export const f = () => setTimeout(() => 0, 0);", "scene").length).toBeGreaterThan(0);
    expect(ruleProblems("s.ts", "export const f = (x: number) => x * 37;", "scene").length).toBeGreaterThan(0);
  });
});
