import { describe, expect, it } from "vitest";
import { answerOf, parseExample, writeExample, type Parsed } from "./example";

const ok = (text: string) => {
  const parsed = parseExample(text);
  if (!parsed.ok) throw new Error(`${text}: ${parsed.fault}`);
  return parsed.example;
};
const fault = (text: string): Extract<Parsed, { ok: false }> => {
  const parsed = parseExample(text);
  if (parsed.ok) throw new Error(`${text} was read`);
  return parsed;
};

describe("a typed example", () => {
  it("is read with every sign a child may type", () => {
    expect(ok("7+7")).toEqual({ op: "add", terms: [7, 7] });
    for (const text of ["7*7", "7x7", "7X7", "7\u00d77", "7 \u0445 7", "7\u00b77"]) expect(ok(text)).toEqual({ op: "mul", terms: [7, 7] });
    for (const text of ["56:8", "56/8", "56\u00f78"]) expect(ok(text)).toEqual({ op: "div", terms: [56, 8] });
    for (const text of ["48-19", "48\u221219", "48\u201319", " 48 - 19 "]) expect(ok(text)).toEqual({ op: "sub", terms: [48, 19] });
    expect(ok("1+2+3+4").terms).toEqual([1, 2, 3, 4]);
    expect(ok("2*3*4").terms).toEqual([2, 3, 4]);
  });

  it("is written back with its own signs", () => {
    expect(writeExample(ok("7*7"))).toBe("7 \u00b7 7");
    expect(writeExample(ok("7\u00d77"))).toBe("7 \u00b7 7");
    expect(writeExample(ok("48-19"))).toBe("48 \u2212 19");
    expect(writeExample(ok("56/8"))).toBe("56 : 8");
  });

  it("tells where it cannot be read, without a guess", () => {
    expect(fault("")).toMatchObject({ fault: "empty" });
    expect(fault("7a7")).toMatchObject({ fault: "symbol", at: 1, length: 1 });
    expect(fault("7++7")).toMatchObject({ fault: "sign", at: 2 });
    expect(fault("7+")).toMatchObject({ fault: "unfinished", at: 2, length: 0 });
    expect(fault("7")).toMatchObject({ fault: "unfinished" });
    expect(fault("7+7-2")).toMatchObject({ fault: "mixed", at: 3 });
    expect(fault("1+1+1+1+1")).toMatchObject({ fault: "many" });
    expect(fault("8-3-1")).toMatchObject({ fault: "many" });
    expect(fault("7*0")).toMatchObject({ fault: "zero", at: 2, length: 1 });
    expect(fault("5-9")).toMatchObject({ fault: "negative", at: 2, length: 1 });
    expect(fault("1000+1")).toMatchObject({ fault: "big", at: 0, length: 4 });
    expect(fault("101-1")).toMatchObject({ fault: "big", at: 0, length: 3 });
    expect(fault("56:11")).toMatchObject({ fault: "big", at: 3, length: 2 });
    expect(fault("12*13")).toMatchObject({ fault: "big" });
    expect(fault("2*3*7")).toMatchObject({ fault: "big", at: 4 });
  });

  it("has its answer, and a division its remainder", () => {
    expect(answerOf(ok("38+27"))).toEqual({ value: 65, rest: 0 });
    expect(answerOf(ok("52-27"))).toEqual({ value: 25, rest: 0 });
    expect(answerOf(ok("23*4"))).toEqual({ value: 92, rest: 0 });
    expect(answerOf(ok("14:3"))).toEqual({ value: 4, rest: 2 });
    expect(answerOf(ok("72:3"))).toEqual({ value: 24, rest: 0 });
  });
});
