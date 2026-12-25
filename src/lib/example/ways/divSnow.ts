import { DRIFT_SIZE, FLAG_SIZE, GRASS_SIZE, GROUND, SNOW_SIZE, type Beat, type Thing } from "@/world/example/scene";
import { JUMP_TIME, goesAfter } from "@/world/example/motion";
import type { Vec3 } from "@/world/vocabulary";
import { answerOf, type Example } from "../example";
import type { Head, Step, StepTally, Way } from "../steps";
import { way as floor } from "./divFloor";

/**
 * the snow field (the owner's idea, .local/sandbox/food-snow-ways.md, section 1): a : b, how many snowballs come of a field of a cells of snow when each takes b. the field lies in
 * columns of b cells, as many columns as there will be snowballs and one short column for what is left, so the field itself tells the answer. a snowball is made on the back cell of a
 * column, rolls to the front across it, takes cell after cell with a crunch that climbs (the cell it leaves is pressed into green grass with flowers) and grows at each, and sits in
 * front of its column with its number. the first is slow and whole, the second faster, the rest roll as a wave; what is left tries to make a small snowball that crumbles. at the end
 * the snowballs jump as a wave, the record is written over the field, and when the answer is a number of threes the snowballs make snowmen of three.
 *
 * fits a divisor from 2 to 6 and an answer from 1 to 12, with or without a remainder. the plan says "ответ до 10", but its own example, the one the owner tells it by, is 24 : 2 = 12
 * ("3… 4… 12 шаров"), and the page for the owner shows 24 : 2: so up to 12 (.local/tasks/snowfield.md, «Найдено по ходу»)
 */
const MOST_PER = 6;
const LEAST_PER = 2;
const MOST_BALLS = 12;

/** the columns of the field stand this far apart along x: a snowball of the biggest columns (6 cells) is narrower, so the line of snowballs in front never touches */
const PITCH = 1.35;
/** the size a snowball grows to: bigger for a column of more cells, as it took more snow */
const ballSize = (b: number): number => 0.7 + 0.08 * b;
/** what share of its last size a snowball has when it is made, before it takes the cells (it grows by an even step at each) */
const FIRST_SHARE = 0.3;
/** the empty ground between the drift and the first column, and how far a word stands aside of its sign */
const DRIFT_GAP = 2;
/** the words of the drift and of the flag stand this far to the left of them, away from the first snowball and the first snowman, whose numbers they lay on */
const WORD_ASIDE = 0.9;
/** the word of the drift lies on the ground this far in front of it; the word of the flag stands over the drift's height, well under the count over the field */
const WORD_FRONT = 0.5;
/** the empty ground between the front of the field and a snowball that sits in front of it */
const BALL_GAP = 0.2;
/** the cells are a little uneven, as snow is: their heights, over and under the even one */
const UNEVEN = 0.08;
/** the cells fall from this high over their places, a column after another */
const FALL_HIGH = 6;
const FALL_TIME = 0.45;
const FALL_GAP_COLUMN = 0.09;
const FALL_GAP_ROW = 0.04;
/** each leg of a roll (from one cell to the next) of the first snowball, of the second and of the rest; the first is made with two pats, the second with one */
const LEG_FIRST = 0.55;
const LEG_SECOND = 0.35;
const LEG_WAVE = 0.22;
/** a snowball of the wave begins when the one before it is this far along its roll */
const WAVE_OVERLAP = 0.5;
/** the last ball of the wave sets off at most this many seconds after the first */
const WAVE_SPAN = 3;
/** the jump of the end: how high, and how long after each other the snowballs jump (left to right) */
const JUMP_HIGH = 0.55;
const JUMP_GAP = 0.12;
/** the snowmen: how long after the jump they begin, how long after each other, how long a hop of a snowball takes; the sizes of the middle and the head, as shares of the bottom */
const BONUS_PAUSE = 0.5;
const SNOWMAN_GAP = 0.6;
const HOP_TIME = 0.45;
const MIDDLE = 0.78;
const HEAD = 0.58;
/** how deep a ball sinks into the one under it, as a share of the lower one, so a snowman holds together */
const SINK = 0.08;
/** the running count stands this high over the ground, over the back of the field */
const TALLY_Y = GROUND + 3.4;
/** the crumbling snowball of what is left: its size, and how long it stands before it gives up */
// big enough to be seen beside the number of the last snowball (at 0.36 it hid behind it), still clearly smaller than a whole one
const SMALL_BALL = 0.55;
const GIVE_UP = 0.75;

const round = (n: number) => Math.round(n * 1000) / 1000;

/** a pitch for the n-th crunch of a run: each a step higher (a whole tone), so a column of crunches climbs like a scale */
const climb = (n: number): number => round(Math.pow(2, Math.min(14, n) / 12));

/** a cell's own height, uneven but always the same for the same place */
const heightOf = (i: number): number => round(SNOW_SIZE[1] - UNEVEN / 2 + (((i * 7919) % 13) / 12) * UNEVEN);

type Field = {
  readonly b: number;
  readonly q: number;
  readonly r: number;
  /** the x of each column (the last is the short column of what is left, when there is one) */
  readonly xs: readonly number[];
  /** the z of the back cell of every column, and where the snowballs sit */
  readonly zBack: number;
  readonly zBall: number;
  readonly size: number;
};

function fieldOf(ex: Example): Field {
  const [, b] = ex.terms;
  const { value: q, rest: r } = answerOf(ex);
  const columns = q + (r > 0 ? 1 : 0);
  // the field with the drift at its left stands in the middle
  const x0 = round(-((columns - 1) * PITCH) / 2 + (DRIFT_SIZE[0] + DRIFT_GAP) / 2);
  const xs = Array.from({ length: columns }, (_, i) => round(x0 + i * PITCH));
  const zBack = round(-(b - 1) / 2);
  const size = round(ballSize(b));
  const zBall = round((b - 1) / 2 + SNOW_SIZE[2] / 2 + BALL_GAP + size / 2);
  return { b, q, r, xs, zBack, zBall, size };
}

/** the cell of column `c`, row `j` (0 at the back), as snow */
function cell(f: Field, c: number, j: number): Thing {
  const i = c * f.b + j;
  const h = heightOf(i);
  const rest = f.r > 0 && c === f.q;
  return {
    id: `s${i}`,
    look: "snow",
    tone: "snow",
    at: [f.xs[c], round(GROUND + h / 2), f.zBack + j],
    size: [SNOW_SIZE[0], h, SNOW_SIZE[2]],
    value: 1,
    ...(rest ? { rest: true as const } : {}),
  };
}

/** a cell pressed into grass with flowers */
const grassOf = (snow: Thing): Thing => ({ id: snow.id, look: "grass", tone: "grass", at: [snow.at[0], round(GROUND + GRASS_SIZE[1] / 2), snow.at[2]], value: 0 });
/** the same, pressed `delay` seconds into its step */
const grass = (snow: Thing, delay: number): Thing => ({ ...grassOf(snow), delay: round(delay) });

/** the top of a cell, where a snowball rolling on it stands */
const topOf = (f: Field, c: number, j: number): number => GROUND + heightOf(c * f.b + j);

/** the size of a snowball when it has taken `taken` cells of its column */
const sizeAt = (f: Field, taken: number): number => round(f.size * (FIRST_SHARE + ((1 - FIRST_SHARE) * taken) / f.b));

/** where a snowball sits in front of column `c`, with its number */
const sitAt = (f: Field, c: number): Vec3 => [f.xs[c], round(GROUND + f.size / 2), f.zBall];

/** a snowball as it sits, after its roll */
const ballSat = (f: Field, c: number): Thing => ({ id: `b${c}`, look: "snowball", tone: "snow", at: sitAt(f, c), scale: f.size, value: f.b, num: c + 1, springy: true });

/**
 * the roll of column `c`, made at `delay` with `pats` pats, each leg `leg` seconds; the `wave` is how many snowballs went before (each crunch of a later one a little higher). the
 * snowball, its column turned to grass behind it, and when it sits (from the start of the step)
 */
function roll(f: Field, c: number, delay: number, pats: number, leg: number, wave: number): { ball: Thing; cells: Thing[]; sits: number } {
  const x = f.xs[c];
  const points: Vec3[] = Array.from({ length: f.b }, (_, j) => [x, round(topOf(f, c, j) + sizeAt(f, j + 1) / 2), f.zBack + j]);
  const scales = [...Array.from({ length: f.b }, (_, j) => sizeAt(f, j + 1)), f.size];
  const starts = delay + goesAfter(pats);
  const sits = round(starts + f.b * leg);
  const beats: Beat[] = [];
  for (let k = 0; k < pats; k++) beats.push({ t: round(delay + goesAfter(0) + 0.08 + k * 0.3), sound: "snowPat" });
  for (let j = 0; j < f.b; j++) beats.push({ t: round(starts + j * leg), sound: "snowCrunch", rate: climb(j + wave), dust: [x, topOf(f, c, j), f.zBack + j], much: 0.3 });
  beats.push({ t: sits, sound: "snowPuff", dust: [x, GROUND, f.zBall], much: 0.8, sparkle: [x, round(GROUND + f.size + 0.1), f.zBall] });
  const ball: Thing = {
    ...ballSat(f, c),
    from: points[0],
    via: points.slice(1),
    roll: true,
    scales,
    delay: round(delay),
    dur: round(f.b * leg),
    pats,
    numDelay: round(sits + 0.1),
    beats,
  };
  // the cell the snowball leaves is pressed into grass as the snowball is halfway to the next
  const cells = Array.from({ length: f.b }, (_, j) => grass(cell(f, c, j), starts + (j + 0.5) * leg));
  return { ball, cells, sits };
}

/** the drift with the word of all the snow, and the flag with the word of a snowball's share, over the first column */
function signs(f: Field, a: number, delay?: number): { things: Thing[]; heads: Head[] } {
  const driftAt: Vec3 = [round(f.xs[0] - PITCH / 2 - DRIFT_GAP - DRIFT_SIZE[0] / 2), round(GROUND + DRIFT_SIZE[1] / 2), round(f.zBack + f.b - 1)];
  // the flag stands at the front corner of the first column, between it and the drift; the word of the drift lies on the ground in front of it and the word of the flag stands
  // over them, so they never lie on each other however deep the field is (side by side, or one at the back and one at the front, they did at 2 : 2 and 7 : 2), and the word of the
  // flag stays under the count over the field (higher, it lay on it at 12 : 3)
  const flagAt: Vec3 = [round(f.xs[0] - PITCH / 2 - DRIFT_GAP / 2), round(GROUND + FLAG_SIZE[1] / 2), driftAt[2]];
  const timed = (d: number) => (delay === undefined ? {} : { delay: round(delay + d), beats: [{ t: round(delay + d), sound: "snowPat" as const }] });
  return {
    things: [
      { id: "drift", look: "drift", tone: "snow", at: driftAt, value: 0, shows: a, ...timed(0) },
      { id: "flag", look: "flag", tone: "snow", at: flagAt, value: 0, shows: f.b, ...timed(0.2) },
    ],
    heads: [
      { key: "snowCells", params: { n: a }, at: [round(driftAt[0] - WORD_ASIDE), GROUND, round(driftAt[2] + DRIFT_SIZE[2] / 2 + WORD_FRONT)], stand: true },
      // at the same x as the word of the drift: a word 1.55 to its right stood beside it in one line under the camera of the first step, «клеток снега: 24клеток на шар: 2»
      { key: "snowPer", params: { n: f.b }, at: [round(driftAt[0] - WORD_ASIDE), round(GROUND + DRIFT_SIZE[1] + 0.15), flagAt[2]], stand: true },
    ],
  };
}

/** the flag and the word of what is left, over the short column */
function leftSign(f: Field, delay?: number): { thing: Thing; head: Head } {
  const c = f.q;
  const at: Vec3 = [f.xs[c], round(GROUND + FLAG_SIZE[1] / 2), round(f.zBack - SNOW_SIZE[2] / 2 - FLAG_SIZE[2] / 2 - 0.05)];
  return {
    thing: { id: "leftFlag", look: "flag", tone: "snow", at, value: 0, ...(delay === undefined ? {} : { delay: round(delay), beats: [{ t: round(delay), sound: "snowPat" as const }] }) },
    head: { key: "snowLeft", params: { n: f.r }, at: [at[0], round(GROUND + FLAG_SIZE[1] + 0.25), round(at[2] - 0.6)], stand: true },
  };
}

const tallyAt = (f: Field): Vec3 => [round((f.xs[0] + f.xs[f.xs.length - 1]) / 2), TALLY_Y, f.zBack];

/** the snowmen of three snowballs each: where each of its three snowballs goes, how large it is then, and the bucket, the nose, the eyes and the arms of each */
function snowmen(f: Field, start: number, balls: readonly Thing[]): { balls: Thing[]; parts: Thing[]; beats: Beat[]; end: number } {
  const D = f.size;
  const out = [...balls];
  const parts: Thing[] = [];
  const beats: Beat[] = [];
  let end = start;
  const count = Math.floor(f.q / 3);
  for (let k = 0; k < count; k++) {
    const t0 = start + k * SNOWMAN_GAP;
    const base = balls[3 * k + 1];
    const [x, , z] = base.at;
    const middleY = round(GROUND + D - SINK * D + (MIDDLE * D) / 2);
    const headY = round(middleY + (MIDDLE * D) / 2 - SINK * MIDDLE * D + (HEAD * D) / 2);
    const hop = (ball: Thing, y: number, share: number, at: number): Thing => ({
      ...ball,
      at: [x, y, z],
      scale: round(share * D),
      hop: true,
      delay: round(at),
      dur: HOP_TIME,
      numUntil: round(start),
      beats: [...(ball.beats ?? []), { t: round(at), sound: "snowHop", rate: climb(k * 2) }, { t: round(at + HOP_TIME), dust: [x, y, z], much: 0.35 }],
    });
    out[3 * k] = hop(balls[3 * k], middleY, MIDDLE, t0);
    out[3 * k + 2] = hop(balls[3 * k + 2], headY, HEAD, t0 + HOP_TIME * 0.8);
    out[3 * k + 1] = { ...base, numUntil: round(start) };
    const dressed = t0 + HOP_TIME * 1.8 + 0.2;
    const headTop = headY + (HEAD * D) / 2;
    const headFront = z + (HEAD * D) / 2;
    const s = round(HEAD * D * 1.6);
    parts.push(
      { id: `bucket${k}`, look: "bucket", tone: "snow", at: [x, round(headTop - 0.04 + 0.18 * s), z], scale: s, value: 0, delay: round(dressed), num: k + 1, numDelay: round(dressed + 0.3), springy: true },
      { id: `nose${k}`, look: "nose", tone: "snow", at: [x, round(headY - 0.02), round(headFront + 0.17 * s - 0.04)], scale: s, value: 0, delay: round(dressed + 0.3), beats: [{ t: round(dressed + 0.3), sound: "snowPop", rate: climb(k * 3) }] },
      { id: `eyes${k}`, look: "eyes", tone: "snow", at: [x, round(headY + 0.12 * s), round(headFront - 0.02)], scale: s, value: 0, delay: round(dressed + 0.45) },
      { id: `arms${k}`, look: "arms", tone: "snow", at: [x, middleY, z], scale: round(MIDDLE * D * 1.1), value: 0, delay: round(dressed + 0.6) },
    );
    end = dressed + 0.6;
  }
  beats.push({ t: round(end + 0.3), sound: "snowLaugh" });
  return { balls: out, parts, beats, end };
}

/** the way "Покажи по-другому" goes on to: the floor of tiles lies the same, b across and q along */
const BRIDGE = floor.id;

export const way: Way = {
  id: "divSnow",
  op: "div",
  rank: 8,
  fits: (ex) => {
    if (ex.op !== "div" || ex.terms.length !== 2) return false;
    const [a, b] = ex.terms;
    const q = Math.floor(a / b);
    return b >= LEAST_PER && b <= MOST_PER && q >= 1 && q <= MOST_BALLS;
  },
  bridge(ex) {
    if (!floor.fits(ex)) return null;
    const [, b] = ex.terms;
    return { way: BRIDGE, say: { key: "divSnow.bridge", params: { q: answerOf(ex).value, b } } };
  },
  steps(ex) {
    const [a, b] = ex.terms;
    const f = fieldOf(ex);
    const { q, r } = f;
    const columns = f.xs.length;
    const tally = (marks: StepTally["marks"]): StepTally => ({ at: tallyAt(f), marks });
    const balls = (n: number): StepTally["marks"] => [{ t: 0, key: "snowBalls", params: { n } }];
    const allCells = (): Thing[] => Array.from({ length: columns }, (_, c) => Array.from({ length: c === q ? r : b }, (_, j) => cell(f, c, j))).flat();
    const still = signs(f, a);

    // 1. the field falls from the sky as a wave, a column after another; the front cell of each column says how many cells there are up to it (2, 4, 6 … 24)
    const fallen = allCells().map((t): Thing => {
      const i = Number(t.id.slice(1));
      const c = Math.floor(i / b);
      const j = i % b;
      const d = round(0.25 + c * FALL_GAP_COLUMN + j * FALL_GAP_ROW);
      const front = j === (c === q ? r : b) - 1;
      const beats: Beat[] = j === 0 ? [{ t: round(d + FALL_TIME), sound: "snowSlap", rate: climb(c % 5), dust: [t.at[0], GROUND, round(f.zBack + (b - 1) / 2)], much: 0.45 }] : [];
      return { ...t, from: [t.at[0], t.at[1] + FALL_HIGH, t.at[2]], fall: true, springy: true, delay: d, dur: FALL_TIME, beats, ...(front ? { num: c * b + j + 1, numDelay: round(d + FALL_TIME) } : {}) };
    });
    const signsIn = signs(f, a, round(0.25 + columns * FALL_GAP_COLUMN + FALL_TIME));
    const wind: Thing = { ...fallen[0], beats: [...(fallen[0].beats ?? []), { t: 0, sound: "snowWind" }] };
    const steps: Step[] = [{ things: [wind, ...fallen.slice(1), ...signsIn.things], heads: signsIn.heads, say: { key: "divSnow.field", params: { a, b } } }];

    // the cells as they lie before the rolls, and the snowballs as they sit
    const field = allCells();
    const taken = (n: number): Thing[] => field.map((t) => (Math.floor(Number(t.id.slice(1)) / b) < n ? grassOf(t) : t));
    const sat = (n: number): Thing[] => Array.from({ length: n }, (_, c) => ballSat(f, c));
    const scene = (done: number, rolling: { ball: Thing; cells: Thing[] }[], more: Thing[] = []): Thing[] => {
      const by = new Map(rolling.flatMap((x) => x.cells).map((t) => [t.id, t]));
      return [...taken(done).map((t) => by.get(t.id) ?? t), ...sat(done), ...rolling.map((x) => x.ball), ...still.things, ...more];
    };

    // 2. the first snowball, slowly: two pats, a slow roll
    const first = roll(f, 0, 0.2, 2, LEG_FIRST, 0);
    steps.push({ things: scene(0, [first]), heads: still.heads, tally: tally([{ t: first.sits, key: "snowBalls", params: { n: 1 } }]), say: { key: "divSnow.first", params: { b } } });

    // 3. the second, faster
    if (q >= 2) {
      const second = roll(f, 1, 0.15, 1, LEG_SECOND, 1);
      steps.push({ things: scene(1, [second]), heads: still.heads, tally: tally([...balls(1), { t: second.sits, key: "snowBalls", params: { n: 2 } }]), say: { key: "divSnow.second" } });
    }

    // 4. the rest as a wave: each begins when the one before it is halfway, and the count over the field climbs; a long wave starts its balls closer together, so all of them
    // set off within WAVE_SPAN (60 : 6 took 6.5 s one after another, too long to watch)
    if (q >= 3) {
      const wave: { ball: Thing; cells: Thing[]; sits: number }[] = [];
      const apart = Math.min(goesAfter(0) * WAVE_OVERLAP + f.b * LEG_WAVE * WAVE_OVERLAP, WAVE_SPAN / Math.max(1, q - 3));
      let delay = 0.15;
      for (let c = 2; c < q; c++) {
        wave.push(roll(f, c, round(delay), 0, LEG_WAVE, c));
        delay += apart;
      }
      steps.push({
        things: scene(2, wave),
        heads: still.heads,
        tally: tally([...balls(2), ...wave.map((w, k) => ({ t: w.sits, key: "snowBalls", params: { n: k + 3 } }))]),
        say: { key: "divSnow.wave", params: { q } },
      });
    }

    // 5. what is left: a small snowball tries on the short column, stands, wobbles and crumbles into dust; the snow stays as a drift with its flag
    const left = r > 0 ? leftSign(f) : null;
    if (r > 0) {
      const c = q;
      const x = f.xs[c];
      const points: Vec3[] = Array.from({ length: r }, (_, j) => [x, round(topOf(f, c, j) + SMALL_BALL / 2), f.zBack + j]);
      const starts = 0.2 + goesAfter(1);
      const stops = round(starts + (r - 1) * LEG_SECOND);
      const gone = round(stops + GIVE_UP);
      const last = points[points.length - 1];
      const small: Thing = {
        id: "small",
        look: "snowball",
        tone: "snow",
        at: last,
        from: points[0],
        via: points.slice(1, -1),
        roll: true,
        scale: SMALL_BALL,
        value: 0,
        springy: true,
        pats: 1,
        delay: 0.2,
        dur: round(Math.max(0.01, (r - 1) * LEG_SECOND)),
        vanish: gone,
        beats: [
          { t: round(0.2 + goesAfter(0) + 0.08), sound: "snowPat" },
          ...points.slice(1).map((p, j): Beat => ({ t: round(starts + (j + 1) * LEG_SECOND), sound: "snowCrunch", rate: climb(j), dust: [p[0], topOf(f, c, j + 1), p[2]], much: 0.2 })),
          { t: gone, sound: "snowCrumble", dust: last, much: 1 },
        ],
      };
      const sign = leftSign(f, round(gone + 0.2));
      steps.push({
        things: [...taken(q), ...sat(q), small, ...still.things, sign.thing],
        heads: [...still.heads, sign.head],
        tally: tally(balls(q)),
        say: { key: "divSnow.rest", params: { r, b } },
      });
    }

    // 6. the end: the snowballs jump as a wave, the bells, the record over the field; snowmen of three when there are threes
    const jumped = sat(q).map((t, c): Thing => {
      const at = round(c * JUMP_GAP);
      return { ...t, answer: true, jump: JUMP_HIGH, jumpAt: at, delay: at, beats: [{ t: at, sound: "snowHop", rate: climb(c) }, { t: round(at + JUMP_TIME * 0.45), dust: [t.at[0], GROUND, t.at[2]], much: 0.3 }] };
    });
    const bellsAt = round((q - 1) * JUMP_GAP + JUMP_TIME * 0.5);
    const record: StepTally["marks"][number] = { t: bellsAt, key: r > 0 ? "snowRecordRest" : "snowRecord", params: { a, b, q, r } };
    const bonus = q % 3 === 0 ? snowmen(f, round((q - 1) * JUMP_GAP + JUMP_TIME + BONUS_PAUSE), jumped) : null;
    const endBalls = bonus ? bonus.balls : jumped;
    const ring: Thing = { ...endBalls[0], beats: [...(endBalls[0].beats ?? []), { t: bellsAt, sound: "snowBells" }, ...(bonus?.beats ?? [])] };
    // the record stays over the field to the end: the snowmen are counted by the numbers on their buckets, and the line says how many
    const marks: StepTally["marks"] = [...balls(q), record];
    const key = `divSnow.end${r > 0 ? "Rest" : ""}${bonus ? "Bonus" : ""}`;
    steps.push({
      things: [...taken(q), ring, ...endBalls.slice(1), ...still.things, ...(left ? [left.thing] : []), ...(bonus?.parts ?? [])],
      heads: [...still.heads, ...(left ? [left.head] : [])],
      tally: tally(marks),
      say: { key, params: { a, b, q, r, s: Math.floor(q / 3) } },
    });
    return steps;
  },
};
