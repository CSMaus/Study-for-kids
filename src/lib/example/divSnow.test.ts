import { describe, expect, it } from "vitest";
import en from "@/locales/en/example.json";
import fr from "@/locales/fr/example.json";
import ko from "@/locales/ko/example.json";
import ru from "@/locales/ru/example.json";
import { answerOf, type Example } from "./example";
import { showsAll } from "./both";
import { declutterSteps } from "./labels";
import { newSession, other, showingOf, start } from "./session";
import type { Step } from "./steps";
import { wayById } from "./ways";

/** the snow field (.local/sandbox/food-snow-ways.md, section 1; .local/tasks/snowfield.md) */
const way = wayById("divSnow");
const div = (a: number, b: number): Example => ({ op: "div", terms: [a, b] });
const stepsOf = (ex: Example): Step[] => declutterSteps(showingOf(way!, ex, "blocks"));
const fitting: Example[] = [];
for (let a = 1; a <= 100; a++) for (let b = 1; b <= 10; b++) if (way?.fits(div(a, b))) fitting.push(div(a, b));

describe("the snow field", () => {
  it("is a way of dividing", () => {
    expect(way?.op).toBe("div");
  });

  // the plan says an answer up to 10, but its own example is 24 : 2 = 12: up to 12 (divSnow.ts)
  it("fits a divisor from 2 to 6 and an answer from 1 to 12, with a remainder or without", () => {
    for (const [a, b] of [[24, 2], [12, 3], [25, 4], [10, 5], [60, 6], [7, 2], [65, 6], [2, 2], [3, 2], [77, 6], [25, 2]]) expect(way?.fits(div(a, b)), `${a} : ${b}`).toBe(true);
    for (const [a, b] of [[24, 1], [14, 7], [26, 2], [1, 2], [5, 6], [78, 6], [30, 10]]) expect(way?.fits(div(a, b)), `${a} : ${b}`).toBe(false);
    expect(fitting.every((ex) => ex.terms[1] >= 2 && ex.terms[1] <= 6 && answerOf(ex).value >= 1 && answerOf(ex).value <= 12)).toBe(true);
  });

  it("ends with as many snowballs as the answer, each of b cells and numbered 1 … q, and what is left as snow", () => {
    for (const ex of fitting) {
      const [a, b] = ex.terms;
      const { value: q, rest: r } = answerOf(ex);
      const end = stepsOf(ex).at(-1)!.things;
      const balls = end.filter((t) => t.look === "snowball");
      expect(balls.length, `${a} : ${b}`).toBe(q);
      expect(balls.every((t) => t.answer && t.value === b)).toBe(true);
      expect(balls.map((t) => t.num).sort((x, y) => (x ?? 0) - (y ?? 0))).toEqual(Array.from({ length: q }, (_, i) => i + 1));
      const left = end.filter((t) => t.rest);
      expect(left.length, `${a} : ${b}`).toBe(r);
      expect(left.every((t) => t.look === "snow" && t.value === 1)).toBe(true);
      expect(end.filter((t) => t.look === "grass").length).toBe(q * b);
      // all the snow is still counted: the snowballs and what is left
      expect(end.reduce((s, t) => s + (t.value ?? 0), 0)).toBe(a);
    }
  });

  it("shows both numbers on the first step as labelled things: the cells with the drift of all the snow, the flag of a snowball's share", () => {
    for (const ex of fitting) {
      const [a, b] = ex.terms;
      const first = stepsOf(ex)[0];
      expect(showsAll(first, ex), `${a} : ${b}`).toBe(true);
      const cells = first.things.filter((t) => t.look === "snow");
      expect(cells.length).toBe(a);
      expect(first.things.find((t) => t.look === "drift")?.shows).toBe(a);
      expect(first.things.find((t) => t.id === "flag")?.shows).toBe(b);
      expect(first.heads?.find((h) => h.key === "snowCells")?.params?.n).toBe(a);
      expect(first.heads?.find((h) => h.key === "snowPer")?.params?.n).toBe(b);
      // the front cell of each column counts the cells up to it: b, 2b … and a on the last
      const nums = cells.filter((t) => t.num !== undefined).map((t) => t.num as number);
      expect(Math.max(...nums)).toBe(a);
      expect(nums.length).toBe(answerOf(ex).value + (answerOf(ex).rest > 0 ? 1 : 0));
    }
  });

  it("numbers every snowball that has sat in every step, and the count over the field climbs one by one", () => {
    for (const ex of [div(24, 2), div(25, 4), div(60, 6), div(7, 2), div(2, 2)]) {
      const steps = stepsOf(ex);
      for (const step of steps) for (const ball of step.things.filter((t) => t.look === "snowball" && t.id !== "small")) expect(ball.num, `${ex.terms.join(":")} ${step.say.key}`).toBe(Number(ball.id.slice(1)) + 1);
      const counts = steps.flatMap((s) => s.tally?.marks.filter((m) => m.key === "snowBalls").map((m) => m.params?.n as number) ?? []);
      const climbed = [...new Set(counts)];
      expect(climbed).toEqual(Array.from({ length: answerOf(ex).value }, (_, i) => i + 1));
    }
  });

  it("goes slowly first: the first snowball alone and patted twice, the second alone and faster, the rest as a wave", () => {
    const steps = stepsOf(div(24, 2));
    expect(steps.map((s) => s.say.key)).toEqual(["divSnow.field", "divSnow.first", "divSnow.second", "divSnow.wave", "divSnow.endBonus"]);
    expect(stepsOf(div(10, 5)).map((s) => s.say.key)).toEqual(["divSnow.field", "divSnow.first", "divSnow.second", "divSnow.end"]);
    const ball = (s: Step, id: string) => s.things.find((t) => t.id === id)!;
    expect(ball(steps[1], "b0").pats).toBe(2);
    expect(ball(steps[2], "b1").pats).toBe(1);
    expect(ball(steps[2], "b1").dur!).toBeLessThan(ball(steps[1], "b0").dur!);
    const wave = steps[3].things.filter((t) => t.look === "snowball" && t.delay !== undefined);
    expect(wave.length).toBe(10);
    // each begins before the one before it has sat
    for (let k = 1; k < wave.length; k++) expect(wave[k].delay!).toBeLessThan(wave[k - 1].delay! + wave[k - 1].dur!);
  });

  it("plays out what is left: a small snowball that crumbles, a flag that says how many, and the record with the remainder", () => {
    const steps = stepsOf(div(25, 4));
    const rest = steps.find((s) => s.say.key === "divSnow.rest")!;
    expect(rest.say.params).toMatchObject({ r: 1, b: 4 });
    const small = rest.things.find((t) => t.id === "small")!;
    expect(small.vanish).toBeGreaterThan(0);
    expect(small.value).toBe(0);
    expect(rest.heads?.find((h) => h.key === "snowLeft")?.params?.n).toBe(1);
    const end = steps.at(-1)!;
    expect(end.things.some((t) => t.id === "small")).toBe(false);
    expect(end.tally?.marks.some((m) => m.key === "snowRecordRest" && m.params?.r === 1)).toBe(true);
    expect(end.say.key).toBe("divSnow.endRestBonus");
  });

  it("makes snowmen of three only when the answer is a number of threes, with a bucket numbered for each", () => {
    for (const ex of fitting) {
      const q = answerOf(ex).value;
      const end = stepsOf(ex).at(-1)!;
      const buckets = end.things.filter((t) => t.look === "bucket");
      expect(buckets.length, ex.terms.join(":")).toBe(q % 3 === 0 ? q / 3 : 0);
      expect(buckets.map((t) => t.num)).toEqual(buckets.map((_, i) => i + 1));
      expect(end.things.filter((t) => t.look === "nose").length).toBe(buckets.length);
      expect(end.say.key.endsWith("Bonus")).toBe(q % 3 === 0);
    }
    expect(stepsOf(div(12, 3)).at(-1)!.things.some((t) => t.look === "bucket")).toBe(false);
  });

  it("shows the jump of the end as a wave from left to right, with the bells and the record", () => {
    const end = stepsOf(div(24, 2)).at(-1)!;
    const balls = end.things.filter((t) => t.look === "snowball").sort((x, y) => x.at[0] - y.at[0]);
    const at = balls.map((t) => t.jumpAt ?? -1);
    expect(at.every((v, i) => i === 0 || v > at[i - 1])).toBe(true);
    expect(end.things.some((t) => t.beats?.some((b) => b.sound === "snowBells"))).toBe(true);
    expect(end.tally?.marks.find((m) => m.key === "snowRecord")).toMatchObject({ params: { a: 24, b: 2, q: 12 } });
    // the record is the last word over the field, also when snowmen come after it
    expect(end.tally?.marks.at(-1)?.key).toBe("snowRecord");
  });

  it("makes the crunches of a column climb, a step higher at each cell", () => {
    const first = stepsOf(div(18, 6))[1].things.find((t) => t.id === "b0")!;
    const rates = first.beats!.filter((b) => b.sound === "snowCrunch").map((b) => b.rate!);
    expect(rates.length).toBe(6);
    expect(rates.every((r, i) => i === 0 || r > rates[i - 1])).toBe(true);
  });

  it("goes on to the floor of tiles by «Покажи по-другому» when it fits, saying it lies the same", () => {
    expect(way?.bridge?.(div(24, 2))).toMatchObject({ way: "divFloor", say: { key: "divSnow.bridge", params: { q: 12, b: 2 } } });
    expect(way?.bridge?.(div(25, 4))).toBeNull();
    const s = start(newSession(), div(24, 2), "divSnow");
    expect(s.wayId).toBe("divSnow");
    const next = other(s);
    expect(next.wayId).toBe("divFloor");
    expect(next.bridge?.key).toBe("divSnow.bridge");
    expect(other(next).bridge ?? null).toBeNull();
  });

  it("has every word it says in the four languages, with no long dash", () => {
    const keys = new Set<string>();
    for (const ex of fitting) {
      for (const step of stepsOf(ex)) {
        keys.add(`say.${step.say.key}`);
        for (const h of step.heads ?? []) keys.add(`heads.${h.key}`);
        for (const m of step.tally?.marks ?? []) keys.add(`heads.${m.key}`);
      }
    }
    keys.add("say.divSnow.bridge");
    keys.add("ways.divSnow");
    for (const [lang, cat] of Object.entries({ en, ru, fr, ko })) {
      for (const key of keys) {
        const text = key.split(".").reduce<unknown>((node, k) => (node as Record<string, unknown> | undefined)?.[k], cat);
        expect(typeof text, `${lang} ${key}`).toBe("string");
        expect(text as string, `${lang} ${key}`).not.toMatch(/[–—]/);
      }
    }
  });
});
