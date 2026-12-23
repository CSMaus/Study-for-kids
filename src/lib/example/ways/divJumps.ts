import { GROUND, POST_SIZE, type Thing } from "@/world/example/scene";
import { answerOf } from "../example";
import { numberLine, onTile, thing } from "../layout";
import type { Step, Way } from "../steps";

/** taking away again and again: a number line, from 12 back to 0 in hops of 3; a post goes up where the rabbit lands, numbered with the hops so far: 4 hops. exact, up to thirty */
const MOST = 30;
const POST_Z = -1;
const POST_Y = GROUND + POST_SIZE[1] / 2;

export const way: Way = {
  id: "divJumps",
  op: "div",
  rank: 4,
  fits: (ex) => ex.op === "div" && answerOf(ex).rest === 0 && ex.terms[0] <= MOST && ex.terms[1] > 1,
  steps(ex) {
    const [a, b] = ex.terms;
    const q = a / b;
    const x0 = -a / 2;
    const tiles = numberLine("n", 0, a, x0, 0);
    const hero = (k: number): Thing => thing("hero", "bunny", "a", onTile(k, 0, x0, 0), { turn: -Math.PI / 2, value: 0 });
    const steps: Step[] = [{ things: [...tiles.map((t) => (t.num === a ? { ...t, tone: "a" as const } : t)), hero(a)], say: { key: "divJumps.start", params: { a, b } } }];
    let lit = tiles.map((t) => (t.num === a ? { ...t, tone: "a" as const } : t));
    const posts: Thing[] = [];
    for (let k = 1; k <= q; k++) {
      const land = a - k * b;
      lit = lit.map((t) => (t.num === land ? { ...t, tone: "take" as const } : t));
      posts.push(thing(`post${k}`, "post", "answer", [x0 + land, POST_Y, POST_Z], { num: k }));
      // one long hop of b tiles
      steps.push({ things: [...lit, ...posts, { ...hero(land), hop: true }], say: { key: "divJumps.hop", params: { k, land } } });
    }
    steps.push({ things: [...lit, ...posts.map((p) => ({ ...p, answer: true as const })), hero(0)], say: { key: "divJumps.end", params: { q, a, b } } });
    return steps;
  },
};
