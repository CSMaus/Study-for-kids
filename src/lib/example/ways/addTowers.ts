import { TEN, type Thing, type Tone } from "@/world/example/scene";
import { answerOf } from "../example";
import { asAnswer, countLook, cube, frameCell, framesWidth, groupSpot, groupWidth, numbered, without } from "../layout";
import type { Step, Way } from "../steps";

/**
 * towers of two (or three, four) colours stand side by side, then the others go onto the first in frames of ten: 9 + 4 is nine, one of the four fills the ten, three start a new
 * ten, 13 in all (blocks); or a group, and more come to it (animals, apples). up to twenty
 */
const MOST = 20;
const APART = 1.5;
const TONES: readonly Tone[] = ["a", "b", "c", "take"];
const KEYS = ["addTowers.first", "addTowers.second", "addTowers.second", "addTowers.second"];

export const way: Way = {
  id: "addTowers",
  op: "add",
  rank: 1,
  things: true,
  fits: (ex) => ex.op === "add" && answerOf(ex).value <= MOST,
  steps(ex, things) {
    const c = answerOf(ex).value;
    const n = ex.terms.length;
    const steps: Step[] = [];
    if (things === "blocks") {
      // the whole stands in frames of ten: the first number is already in its place, the others wait at the right and then fill the ten, the rest starting a new one
      const width = framesWidth(c) + ex.terms.slice(1).reduce((w, t) => w + APART + framesWidth(t), 0);
      const x0 = -width / 2 + 0.5;
      const starts: number[] = [];
      let offset = 0;
      const towers = ex.terms.map((t, i) => {
        starts.push(offset);
        const waits = x0 + framesWidth(c) + ex.terms.slice(1, i).reduce((w, s) => w + APART + framesWidth(s), 0) + APART;
        const at = (k: number) => (i === 0 ? frameCell(k, x0, 0) : frameCell(k, waits, 0));
        offset += t;
        return Array.from({ length: t }, (_, k) => cube(`t${i}_${k}`, TONES[i], at(k)));
      });
      let shown: Thing[] = [];
      // each tower keeps its own count while it waits; a tower that joins the first is counted on from it, so no count goes off the picture
      towers.forEach((tower, i) => {
        shown = [...shown, ...numbered(tower)];
        steps.push({ things: shown, say: { key: KEYS[i], params: { a: ex.terms[i], b: ex.terms[i] } } });
      });
      for (let i = 1; i < n; i++) {
        const before = starts[i];
        const fill = Math.min(ex.terms[i], (TEN - (before % TEN)) % TEN);
        const rest = ex.terms[i] - fill;
        shown = shown.map((s) => {
          if (!s.id.startsWith(`t${i}_`)) return without(s, "order");
          const k = Number(s.id.split("_")[1]);
          return { ...s, at: frameCell(before + k, x0, 0), order: k, num: before + k + 1 };
        });
        const crosses = fill > 0 && rest > 0;
        steps.push({ things: shown, say: crosses ? { key: "addTowers.fill", params: { fill, rest } } : { key: "addTowers.join" } });
      }
      steps.push({ things: asAnswer(numbered(shown.map((s) => without(s, "order")))), say: { key: "addTowers.end", params: { c } } });
      return steps;
    }
    const look = countLook(things);
    // the group the whole will be: the first ones stand in its first places, the others come from the right to the places after them
    const x0 = -groupWidth(c, look) / 2;
    const away = x0 + groupWidth(c, look) + APART * 2;
    let before = 0;
    let shown: Thing[] = [];
    ex.terms.forEach((t, i) => {
      const from = before;
      const coming = Array.from({ length: t }, (_, k): Thing => ({ id: `g${i}_${k}`, look, tone: TONES[i], at: groupSpot(k, look, i === 0 ? x0 : away, 0), num: k + 1 }));
      shown = [...shown, ...coming];
      steps.push({ things: shown, say: { key: i === 0 ? "addTowers.first" : "addTowers.more", params: { a: t, b: t } } });
      if (i > 0) {
        // the ones that come are counted on from the group they join
        shown = shown.map((s) => (s.id.startsWith(`g${i}_`) ? { ...s, at: groupSpot(from + Number(s.id.split("_")[1]), look, x0, 0), order: Number(s.id.split("_")[1]), num: from + Number(s.id.split("_")[1]) + 1 } : s));
        steps.push({ things: shown, say: { key: "addTowers.together" } });
        shown = shown.map((s) => without(s, "order"));
      }
      before += t;
    });
    steps.push({ things: asAnswer(numbered(shown)), say: { key: "addTowers.end", params: { c } } });
    return steps;
  },
};
