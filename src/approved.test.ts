import { describe, expect, it } from "vitest";
import { fill, lineText, placesOf, textsOf } from "@/explain/texts";
import { APPROVED_LANGUAGES, approvedTextProblems, hasApproved } from "@/test/approved";
import type { Approved } from "@/test/approved";

const whole = (line: string): Approved => Object.fromEntries(APPROVED_LANGUAGES.map((code) => [code, { lines: { ask: line, hint: "x" } }]));

describe("The places of values in a line of a lesson", () => {
  it("are the names between double braces", () => {
    expect(placesOf("{{n}} + {{ m }} = {{total}}")).toEqual(["n", "m", "total"]);
    expect(placesOf("no places")).toEqual([]);
  });

  it("are filled by name, and a place with no value stays as written", () => {
    expect(fill("Камней: {{n}}", { n: 7 })).toBe("Камней: 7");
    expect(fill("{{n}} и {{m}}", { n: 3 })).toBe("3 и {{m}}");
  });

  it("show the id of a line in square brackets until the lesson has a file", () => {
    expect(textsOf("nothing/here", "ru")).toBeNull();
    expect(lineText("nothing/here", "ask")).toBe("[ask]");
  });
});

describe("The check of the approved files of a lesson", () => {
  it("passes whole files in the four languages", () => {
    expect(approvedTextProblems(whole("{{n}} камней"), ["ask", "hint"])).toEqual([]);
    expect(hasApproved(whole("x"))).toBe(true);
    expect(hasApproved({})).toBe(false);
  });

  it("names a language with no file", () => {
    const files = whole("x");
    delete files.ko;
    expect(approvedTextProblems(files, ["ask", "hint"])).toEqual(["ko: no approved file"]);
  });

  it("names a line that is empty or missing, and a line the code does not use", () => {
    const files = whole("x");
    files.fr = { lines: { ask: "  ", extra: "y" } };
    const problems = approvedTextProblems(files, ["ask", "hint"]);
    expect(problems).toContain("fr: no approved text for ask");
    expect(problems).toContain("fr: no approved text for hint");
    expect(problems).toContain("fr: extra is in the file and not in the code");
  });

  it("names a line whose places of values differ from the first language", () => {
    const files = whole("{{n}} камней");
    files.en = { lines: { ask: "{{k}} stones", hint: "x" } };
    expect(approvedTextProblems(files, ["ask", "hint"])).toEqual(["en: the places of values in ask differ from ru"]);
  });
});
