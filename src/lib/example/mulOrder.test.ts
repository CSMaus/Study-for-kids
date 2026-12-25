import { describe, expect, it } from "vitest";
import { valueOf, type Thing } from "@/world/example/scene";
import { writeExample, type Example } from "./example";
import type { Step } from "./steps";
import ru from "@/locales/ru/example.json";
import { WAYS, wayById as find } from "./ways";

const wayById = (id: string) => {
  const way = find(id);
  if (!way) throw new Error(`no way ${id}`);
  return way;
};

/**
 * the picture of a multiplication and its line agree: the line says how many rows (rays, piles) there are and how many in each, and the picture has just these. and the end of each way
 * has as many as the answer
 */
const mul = (a: number, b: number): Example => ({ op: "mul", terms: [a, b] });
const counted = (things: readonly Thing[]) => things.filter((t) => valueOf(t) > 0 && t.look !== "plank");
const total = (things: readonly Thing[]) => counted(things).reduce((s, t) => s + valueOf(t), 0);
/** the value of each row, the things put in rows by their height (a wall) or their depth (a floor) */
function rowsBy(things: readonly Thing[], axis: 1 | 2): number[] {
  const rows = new Map<number, number>();
  for (const t of counted(things)) {
    const k = Math.round(t.at[axis] * 2) / 2;
    rows.set(k, (rows.get(k) ?? 0) + valueOf(t));
  }
  return [...rows.entries()].sort((p, q) => p[0] - q[0]).map(([, v]) => v);
}
/** the value of each group, the things put in groups by the start of their id (p0_, p1_ ...; r0_, r1_ ...) */
function groupsBy(things: readonly Thing[], prefix: string): number[] {
  const groups = new Map<string, number>();
  for (const t of counted(things)) if (t.id.startsWith(prefix)) groups.set(t.id.split("_")[0], (groups.get(t.id.split("_")[0]) ?? 0) + valueOf(t));
  return [...groups.values()];
}
const stepOf = (steps: readonly Step[], key: string) => steps.find((s) => s.say.key === key)!;

const EXAMPLES: Example[] = [];
for (let a = 1; a <= 10; a++) for (let b = 1; b <= 10; b++) EXAMPLES.push(mul(a, b));
for (const [a, b] of [[4, 23], [23, 4], [3, 40], [9, 99], [12, 2]]) EXAMPLES.push(mul(a, b));

describe("the picture of a multiplication is what its line says", () => {
  it("rows, rays and piles: as many as the line says, each as big as it says, and the answer at the end", () => {
    let seen = 0;
    for (const ex of EXAMPLES) {
      const label = writeExample(ex);
      for (const id of ["mulWall", "mulFloor", "mulPiles", "mulStar", "mulRotate", "mulCut"]) {
        const way = wayById(id);
        if (!way.fits(ex)) continue;
        seen++;
        const steps = way.steps(ex, "blocks");
        const p = (key: string) => stepOf(steps, key).say.params as Record<string, number>;
        const many = (n: number, each: number) => Array(n).fill(each);
        if (id === "mulWall") expect(rowsBy(stepOf(steps, "mulWall.rows").things, 1), label).toEqual(many(p("mulWall.rows").a, p("mulWall.rows").b));
        if (id === "mulFloor") expect(rowsBy(stepOf(steps, "mulFloor.rows").things, 2), label).toEqual(many(p("mulFloor.rows").a, p("mulFloor.rows").b));
        if (id === "mulPiles") expect(groupsBy(stepOf(steps, "mulPiles.all").things, "p"), label).toEqual(many(p("mulPiles.all").b, p("mulPiles.all").a));
        if (id === "mulStar") expect(groupsBy(stepOf(steps, "mulStar.rays").things, "r"), label).toEqual(many(p("mulStar.rays").a, p("mulStar.rays").b));
        if (id === "mulRotate") {
          expect(rowsBy(stepOf(steps, "mulRotate.wall").things, 1), label).toEqual(many(p("mulRotate.wall").a, p("mulRotate.wall").b));
          expect(rowsBy(stepOf(steps, "mulRotate.now").things, 1), label).toEqual(many(p("mulRotate.now").b, p("mulRotate.now").a));
        }
        if (id === "mulCut") expect(rowsBy(stepOf(steps, "mulCut.rows").things, 1), label).toEqual(many(p("mulCut.rows").rows, p("mulCut.rows").big));
        expect(total(steps[steps.length - 1].things), `${id} ${label}`).toBe(ex.terms[0] * ex.terms[1]);
      }
    }
    expect(seen).toBeGreaterThan(300);
  });

  it("the turn names both walls and says that they are as many: a · b = b · a", () => {
    const steps = wayById("mulRotate").steps(mul(3, 4), "blocks");
    expect(steps.map((s) => s.say.key)).toEqual(["mulRotate.wall", "mulRotate.turn", "mulRotate.now", "mulRotate.end"]);
    expect(steps[3].say.params).toEqual({ a: 3, b: 4, c: 12 });
  });

  it("the last line of every multiplication and division shows the product written both ways", () => {
    const texts = ru.say as unknown as Record<string, Record<string, string>>;
    const line = (key: string, params: Record<string, unknown> = {}) => {
      const [way, name] = key.split(".");
      return (texts[way]?.[name] ?? key).replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(params[k]));
    };
    const examples: Example[] = [mul(3, 4), mul(4, 3), mul(7, 7), mul(23, 4), mul(4, 23), mul(5, 4), mul(30, 3), { op: "div", terms: [12, 3] }, { op: "div", terms: [72, 3] }, { op: "div", terms: [14, 4] }, { op: "div", terms: [81, 9] }, { op: "div", terms: [20, 5] }];
    let seen = 0;
    for (const ex of examples) {
      for (const way of WAYS.filter((w) => w.fits(ex))) {
        const steps = way.steps(ex, "blocks");
        const end = steps[steps.length - 1].say;
        const text = line(end.key, end.params);
        const [a, b] = ex.terms;
        const label = `${way.id} ${writeExample(ex)}: ${text}`;
        seen++;
        if (ex.op === "mul") expect(text, label).toContain(a === b ? `${a} · ${a} = ${a * a}` : `${a} · ${b} = ${b} · ${a} = ${a * b}`);
        else if (a % b === 0) expect(text, label).toContain(`${a} : ${b} = ${a / b}, потому что ${b} · ${a / b} = ${a} и ${a / b} · ${b} = ${a}`);
        else expect(text, label).toContain(`${b} · ${Math.floor(a / b)} + ${a % b} = ${Math.floor(a / b)} · ${b} + ${a % b} = ${a}`);
      }
    }
    expect(seen).toBeGreaterThan(20);
    const turn = wayById("mulRotate").steps(mul(3, 4), "blocks")[1].say;
    expect(line(turn.key, turn.params)).toBe("Поворот! 3 · 4 становится 4 · 3");
  });

  it("the cut says that the factors change places when its rows are not the first factor", () => {
    expect(wayById("mulCut").steps(mul(23, 4), "blocks")[0].say).toEqual({ key: "mulCut.swap", params: { a: 23, b: 4 } });
    expect(wayById("mulCut").steps(mul(4, 23), "blocks")[0].say.key).not.toBe("mulCut.swap");
  });
});
