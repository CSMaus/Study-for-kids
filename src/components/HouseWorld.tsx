import { lazy, useEffect, useMemo, useRef, useState } from "react";
import type { ChipHow, DragonGuest, DragonTouch } from "@/castle/dragon/guest";
import type { Strength } from "@/castle/dragon/dragon";
import type { Gesture } from "@/castle/dragon/states";
import { gameBus } from "@/game/bus";
import { chipPiece, type DragonEvent } from "@/lessons/engine";
import { inIdleMoments } from "@/lib/idle";
import { markBlocks, type BlockMarks } from "@/lib/picture";
import type { Guest } from "@/world/guest";
import type { Touch } from "@/world/touch";
import { GROW, STAGGER } from "@/world/labels";
import { MEND_FROM, MEND_SPREAD, describe, type Picture, type Vec3 } from "@/world/vocabulary";
import { CAMERA_AT, HOUSE_DRAGON, NOSE_AT, chipOrderOf, chipQueueOf, growingKeysOf, houseTouchOf, watchPointOf } from "./houseDragon";

/**
 * the answer the child gave last, as the page tells it (the engine's `View.dragon`): `n` counts the answers (two chips running give the same event, so a new number is a new answer), `dragon`
 * what the dragon does at it, and `stuck` whether the example stayed after a slip (no other comes now: the dragon looks at the panel, where the hint is)
 */
export type HouseAnswer = { n: number; dragon: DragonEvent | null; stuck: boolean };
/** the long think as the page tells it: the example in hand while it is asked (null when none is), and whether the count stands (the hint is open) */
export type HousePonder = { example: string | null; paused: boolean };

// the world loads on demand, so that three is not in the pack of the first page; the page of the house that was built shows the same one (one loading for both)
export const World = lazy(() => import("@/world/World").then((m) => ({ default: m.World })));

const NO_GUESTS: readonly Guest[] = [];
/** how hard the building sways at a touch: a lazy one (a long think) and a strong one (after a wrong answer) */
const SWAY: Readonly<Record<Strength, number>> = { lazy: 0.5, strong: 1 };
/** the sound of each touch (src/game/sounds.json): a poke knocks and creaks, a nibble clicks, a block drawn out rustles, pushed back it clicks softly; the smoke is no sound of its own */
const SOUND_OF: Readonly<Record<DragonTouch["kind"], "dragon-poke" | "dragon-bite" | "dragon-shift" | "dragon-back" | null>> = { rock: "dragon-poke", out: "dragon-shift", in: "dragon-back", smoke: null };

/** the commands of development on `window.__dragonHouse` (scripts/browser/dragon-house.mjs): what it does now, and each gesture by name, lazy or strong */
type DevHook = {
  state(): string;
  inspect(): unknown;
  touches(): Record<string, number>;
  touch(): Touch | null;
  place(): unknown;
  poke(s?: Strength): boolean;
  bite(s?: Strength): boolean;
  smoke(s?: Strength): boolean;
  shift(s?: Strength): boolean;
  claw(s?: Strength): boolean;
  paw(s?: Strength): boolean;
  think(s?: Strength): Gesture | null;
  calm(): void;
  /** a chip of the next piece, as the engine would take it (damage.ts `chipPiece`), by the paw, by fire, or the way that did not come last; a mend of all that is chipped */
  chip(how?: ChipHow): number;
  burn(): number;
  repair(): number;
  /** the dragon's marks as they are: the blocks off, scorched and mended, and how many are to be off */
  /** the flame of the dragon now: its blocks alight, all breathed out, its lamp lit and where */
  flame(): { alive: number; launched: number; lit: boolean; intensity: number; lamp: number[] };
  marks(): { off: readonly string[]; charred: readonly string[]; mended: readonly string[]; target: number; parts: number[] };
};

/** how long after a mend its blocks are all grown back (vocabulary.ts `MEND_FROM` + `MEND_SPREAD` seats of labels.ts `STAGGER`, and the growth), with a margin, in ms */
const MENDED_STAND_MS = Math.ceil(((MEND_FROM + MEND_SPREAD) * STAGGER + GROW) * 1000) + 600;
/** the marks with none */
const NO_MARKS: Required<BlockMarks> = { chipped: [], charred: [], mended: [] };
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((k, i) => k === b[i]);

/**
 * the world of a house's page with the dragon by its field. the dragon's code and its model load after the page (`import()`, so it is not in the pack of the first page), the model is
 * made a part at a time in the free moments of the page, and then the dragon flies in by the end of its way in and lies down (with less motion it is lying there at once). it watches
 * the block that grows; at the end of the house (the night) it lies on, watches the house and breathes one smoke. it goes with the page.
 * the dragon touches the building when it is asked (.local/sandbox/spec-table-dragon.md, 2.3; only the commands of development ask yet): at the moment of its touch the building sways
 * (`touch` of the world, touch.ts), or a block of a part that was finished, one the camera sees, slides half out and back. an answer cuts a gesture short; a right answer pushes a block
 * that is out back in.
 * the chips (section 3): `chipped` is how many blocks are off (the engine's `View.chipped`), `blocks` the keys of the blocks each finished part put up (picture.ts, `builtBlocks`). when
 * it grows, the dragon takes the next blocks (houseDragon.ts, `chipQueueOf`: each seen at its moment, down to the foot of the house) by a push of its paw or by a short fire, one way and then the other: they crumble at the push, or char in the
 * flame and crumble after. when it goes back to 0, it mends: it draws its paw back and looks away, and the blocks grow back with no number. a page opened with blocks off has them off
 * (a reload does not mend). without `blocks` the parts that grew on this page are taken
 */
export function HouseWorld({
  picture: given,
  finished,
  reducedMotion,
  resetCamera,
  label,
  chipped = 0,
  blocks,
  reach,
  answered,
  reset = 0,
  pondering = null,
}: {
  picture: Picture;
  finished: boolean;
  reducedMotion: boolean;
  resetCamera: number;
  label: string;
  chipped?: number;
  blocks?: readonly (readonly string[])[];
  /** every block the part in hand may have standing by any example a slip brings (houseDragon.ts, `handReachOf`): the order of the chips takes them as standing in the way */
  reach?: Picture;
  /** the answer given last (see `HouseAnswer`): the dragon reacts to each new one */
  answered?: HouseAnswer;
  /** a new number: the house was begun afresh ("Сначала"), the dragon and its marks are reset at once, with no slide and no growth */
  reset?: number;
  /** the long think (see `HousePonder`); null for none */
  pondering?: HousePonder | null;
}) {
  const [guest, setGuest] = useState<DragonGuest | null>(null);
  const begun = useRef({ finished, reducedMotion });
  /** the keys of the blocks that grew in last (the part a right answer finished), each part that grew on this page, the sway asked last, how far the loose block is out, and the number of the snaps into place */
  const [track, setTrack] = useState<{ sig: string; grown: readonly string[]; parts: readonly (readonly string[])[]; out: { key: string; at: Vec3; by: Vec3 } | null; backs: number; snap: number }>({
    sig: "",
    grown: [],
    parts: [],
    out: null,
    backs: 0,
    snap: 0,
  });
  const [sway, setSway] = useState<{ n: number; strength: number }>({ n: 0, strength: 0 });
  const signature = JSON.stringify(given);
  // the blocks of each finished part, those the camera sees last in each (houseDragon.ts, `chipOrderOf`): their sizes count the chip's piece, and they are what the dragon may nudge
  const rawPartsKey = JSON.stringify(blocks ?? track.parts);
  const parts = useMemo(() => chipOrderOf(JSON.parse(signature) as Picture, JSON.parse(rawPartsKey) as string[][]), [signature, rawPartsKey]);
  // the blocks in the order they are chipped off, the finished parts and the frame above its foot, each next one seen with those before it off (houseDragon.ts, `chipQueueOf`; worked out
  // once a picture); the first `target` of it are off
  // with every block the part in hand may have standing by any example (`reach`), so a new example after a slip keeps the holes where they were (run 10)
  const reachKey = JSON.stringify(reach ?? []);
  const queue = useMemo(() => chipQueueOf(JSON.parse(signature) as Picture, JSON.parse(rawPartsKey) as string[][], JSON.parse(reachKey) as Picture), [signature, rawPartsKey, reachKey]);
  /** how many blocks are to be off (the page's, or a command of development's), and the dragon's marks as they are drawn; a page opened with blocks off has them off at once */
  const [target, setTarget] = useState(chipped);
  const [chippedWas, setChippedWas] = useState(chipped);
  if (chippedWas !== chipped) {
    setChippedWas(chipped);
    setTarget(chipped);
  }
  const [marks, setMarks] = useState<Required<BlockMarks>>(() => ({ ...NO_MARKS, chipped: queue.slice(0, chipped) }));
  // the house begun afresh: no block off, none growing back, none out (it is in its place at once), and no part kept from the house before
  const [resetWas, setResetWas] = useState(reset);
  const resetting = resetWas !== reset;
  if (resetting) {
    setResetWas(reset);
    setMarks(NO_MARKS);
    setTarget(chipped);
    setTrack((k) => ({ sig: "", grown: [], parts: [], out: null, backs: k.backs, snap: k.snap + 1 }));
  }
  const picture = useMemo(() => markBlocks(JSON.parse(signature) as Picture, marks), [signature, marks]);

  useEffect(() => {
    let gone = false;
    let made: DragonGuest | null = null;
    let stop = () => {};
    void import("@/castle/dragon/guest").then((m) => {
      if (gone) return;
      const warm = m.warmDragon();
      let bounds: Generator<void, void, void> | null = null;
      stop = inIdleMoments((more) => {
        if (gone) return false;
        do {
          // the model first, then the dragon made of it, then the balls round its meshes, each a part at a time; then it is given to the world
          if (!made) {
            if (warm.next().done) made = m.dragonGuest({ perch: { at: HOUSE_DRAGON.at, yaw: HOUSE_DRAGON.yaw }, scale: HOUSE_DRAGON.scale, watcher: HOUSE_DRAGON.watcher, seed: HOUSE_DRAGON.seed });
            continue;
          }
          bounds ??= made.boundsAhead();
          if (bounds.next().done) {
            // a page that opens at the end, or for a reader who asked for less motion, has the dragon lying there at once
            if (begun.current.finished || begun.current.reducedMotion) made.lie();
            else made.land();
            setGuest(made);
            return false;
          }
        } while (more());
        return true;
      });
    });
    return () => {
      gone = true;
      stop();
      made?.dispose();
    };
  }, []);

  // the point is told as its numbers, so a picture written anew with the same blocks does not tell it again
  const watchKey = JSON.stringify(watchPointOf(picture, finished));
  useEffect(() => {
    guest?.watchAt(JSON.parse(watchKey) as Vec3 | null);
  }, [guest, watchKey]);

  // the end of the house: it lies on and breathes one smoke
  useEffect(() => {
    if (finished) guest?.puff();
  }, [guest, finished]);

  /* ---------- the touches of the building ---------- */
  // a new picture of the page (worked out while drawing, React's way for a state that follows a prop): the blocks that grow in now are the last part finished, once they stand; a part
  // that grows (a right answer) pushes a block that is out back in
  if (!resetting && track.sig !== signature) {
    const keys = growingKeysOf(JSON.parse(signature) as Picture);
    const back = track.out !== null && keys.length > 0;
    const last = track.parts[track.parts.length - 1];
    setTrack({
      sig: signature,
      grown: keys.length > 0 ? keys : track.grown,
      parts: keys.length > 0 && !(last && same(last, keys)) ? [...track.parts, keys] : track.parts,
      out: back ? null : track.out,
      backs: track.backs + (back ? 1 : 0),
      snap: track.snap,
    });
  }
  const { grown, out } = track;
  // the blocks the dragon may nudge: those the finished parts put up that stand now (not chipped off, not scorched)
  const shownSig = JSON.stringify(picture);
  const nudgeable = useMemo(() => {
    const gone = new Set([...marks.chipped, ...marks.charred]);
    return parts.flat().filter((k) => !gone.has(k));
  }, [parts, marks]);
  const place = useMemo(() => houseTouchOf(JSON.parse(shownSig) as Picture, finished ? [] : nudgeable), [shownSig, nudgeable, finished]);
  // a block that is out stays the loose one till it is back
  const looseKey = out?.key ?? place.loose?.key ?? null;
  const looseAt: Vec3 | null = out ? out.at : (place.loose?.at ?? null);
  const outBy = out?.by ?? null;

  // the dragon is told where the building is: its nearest point, and the loose block where it is now (out of its place, when it is)
  const aimKey = JSON.stringify([place.rock, looseAt && outBy ? [looseAt[0] + outBy[0], looseAt[1] + outBy[1], looseAt[2] + outBy[2]] : looseAt]);
  useEffect(() => {
    const [rock, loose] = JSON.parse(aimKey) as [Vec3 | null, Vec3 | null];
    guest?.aim(rock, loose);
  }, [guest, aimKey]);

  // what a touch does, at its moment: the building sways, the loose block comes out or goes back, and its sound is heard
  const placeNow = useRef(place);
  const grownNow = useRef(grown);
  const yardNow = useRef<unknown>(null);
  useEffect(() => {
    placeNow.current = place;
    grownNow.current = grown;
    yardNow.current = (JSON.parse(signature) as Picture).filter((w) => w.word === "decor").map((w) => ("fence" in w ? w.fence : null));
  }, [place, grown, signature]);
  useEffect(() => {
    if (!guest) return;
    guest.onTouch((t) => {
      const sound = t.gesture === "bite" ? "dragon-bite" : SOUND_OF[t.kind];
      if (sound) gameBus.emit({ type: "creature", what: sound });
      if (t.kind === "rock") setSway((s) => ({ n: s.n + 1, strength: SWAY[t.strength] }));
      const loose = placeNow.current.loose;
      if (t.kind === "out" && loose) setTrack((k) => ({ ...k, out: { key: loose.key, at: loose.at, by: loose.out } }));
      if (t.kind === "in") setTrack((k) => ({ ...k, out: null }));
    });
  }, [guest]);

  // an answer cuts a gesture short
  const pictureWas = useRef(signature);
  useEffect(() => {
    if (pictureWas.current === signature) return;
    pictureWas.current = signature;
    guest?.calm();
  }, [signature, guest]);
  // the block pushed back by a right answer: the dragon no longer waits to push it itself, and the soft click is heard
  const backsWere = useRef(track.backs);
  useEffect(() => {
    if (backsWere.current === track.backs) return;
    backsWere.current = track.backs;
    guest?.shiftDone();
    gameBus.emit({ type: "creature", what: "dragon-back" });
  }, [track.backs, guest]);

  /* ---------- the chips and the mend ---------- */
  const marksNow = useRef(marks);
  /** the blocks a chip going on takes (they fall at its moment), the way the last chip went, and the way a command of development asks for the next */
  const pending = useRef<readonly string[]>([]);
  // (the first chip of a page is by the paw, the next by fire, and so on)
  const lastHow = useRef<ChipHow>("fire");
  const askedHow = useRef<ChipHow | null>(null);
  const mendTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => mendTimers.current.forEach(clearTimeout), []);

  /* ---------- the answers, the long think, the house begun afresh ---------- */
  // (these come before the chips below: an answer calms what goes on first, and then the chip it brought begins)
  // the house begun afresh: what the dragon does ends at once, and the blocks of a chip going on are not waited for
  const resetSeen = useRef(reset);
  useEffect(() => {
    if (resetSeen.current === reset) return;
    resetSeen.current = reset;
    pending.current = [];
    lastHow.current = "fire";
    guest?.reset();
  }, [reset, guest]);
  // each new answer (a new number: two chips running are the same event): what goes on eases back, then a slip that costs nothing is a strong gesture of the first step (chosen by the
  // seed, never the same twice running, a nudge only where a block may be nudged); a chip and a mend follow the number of blocks off (below). a slip on an example that no longer changes
  // has the dragon look at the panel afterwards, where the hint is
  const answerKey = answered ? JSON.stringify(answered) : null;
  const answerSeen = useRef(answered?.n ?? 0);
  useEffect(() => {
    if (!answerKey) return;
    const a = JSON.parse(answerKey) as HouseAnswer;
    if (a.n === answerSeen.current) return;
    answerSeen.current = a.n;
    if (!guest) return;
    guest.calm();
    if (a.dragon === "shake") guest.react("strong");
    if (a.stuck && (a.dragon === "shake" || a.dragon === "chip")) guest.glance(CAMERA_AT);
  }, [answerKey, guest]);
  // the long think: the example in hand and whether the count stands (the hint open, the tab hidden); every touch and press on the page begins the count again
  const [hidden, setHidden] = useState(() => typeof document !== "undefined" && document.hidden);
  useEffect(() => {
    const seen = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, []);
  const ponderExample = pondering?.example ?? null;
  const ponderPaused = (pondering?.paused ?? false) || hidden;
  useEffect(() => {
    guest?.ponder(ponderExample, ponderPaused);
  }, [guest, ponderExample, ponderPaused]);
  useEffect(() => {
    if (!guest) return;
    const stir = () => guest.stir();
    document.addEventListener("pointerdown", stir, { passive: true });
    document.addEventListener("keydown", stir);
    document.addEventListener("wheel", stir, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", stir);
      document.removeEventListener("keydown", stir);
      document.removeEventListener("wheel", stir);
    };
  }, [guest]);

  const queueKey = JSON.stringify(queue);
  useEffect(() => {
    marksNow.current = marks;
    const want = (JSON.parse(queueKey) as string[]).slice(0, target);
    const off = marks.chipped;
    if (want.length === 0) {
      if (off.length === 0 && pending.current.length === 0) return;
      // the mend: all that is off grows back with no number, the dragon draws its paw back and looks away, a block that is out goes back in
      const back = [...off, ...pending.current];
      pending.current = [];
      setMarks({ chipped: [], charred: [], mended: back });
      // once grown back they stand as the others (the mark of their growth taken off, so the dragon may sway and nudge them again)
      const stand = setTimeout(() => setMarks((m) => (m.mended.length > 0 && m.chipped.length + m.charred.length === 0 ? { ...m, mended: [] } : m)), MENDED_STAND_MS);
      mendTimers.current.push(stand);
      guest?.mend();
      gameBus.emit({ type: "creature", what: "dragon-mend" });
      setTrack((k) => (k.out ? { ...k, out: null, backs: k.backs + 1 } : k));
      return;
    }
    const taken = new Set([...off, ...pending.current]);
    const next = want.filter((k) => !taken.has(k));
    if (next.length === 0) {
      // fewer to be off than are (a page that set it lower): what is not to be off stands again at once
      if (pending.current.length === 0 && !same([...off].sort(), [...want].sort())) setMarks((m) => ({ ...m, chipped: want.filter((k) => m.chipped.includes(k)) }));
      return;
    }
    if (pending.current.length > 0) return;
    // the next blocks are taken: by the paw or by fire, one way and then the other (or as a command asked)
    const how: ChipHow = askedHow.current ?? (lastHow.current === "paw" ? "fire" : "paw");
    askedHow.current = null;
    lastHow.current = how;
    pending.current = next;
    const fall = (m: "breath" | "scorch" | "crumble") => {
      if (m === "breath") gameBus.emit({ type: "creature", what: "dragon-fire" });
      if (m === "scorch") setMarks((k) => ({ ...k, charred: [...k.charred, ...next.filter((x) => !k.charred.includes(x))] }));
      if (m !== "crumble") return;
      pending.current = pending.current.filter((x) => !next.includes(x));
      // (a new example may shift the order a little, the part in hand hiding other blocks: what is off is then the first of the order of now, as a reload would show it)
      const keep = new Set(want);
      setMarks((k) => ({
        chipped: [...k.chipped.filter((x) => keep.has(x)), ...next],
        charred: k.charred.filter((x) => !next.includes(x)),
        mended: k.mended.filter((x) => !next.includes(x)),
      }));
      gameBus.emit({ type: "creature", what: "dragon-chip" });
    };
    const at = new Map(describe(JSON.parse(signature) as Picture).items.map((i) => [i.key, i.at] as const));
    const points = next.map((k) => at.get(k)).filter((p): p is Vec3 => p !== undefined);
    const middle: Vec3 | null = points.length > 0 ? [0, 1, 2].map((n) => points.reduce((s, p) => s + p[n], 0) / points.length) as unknown as Vec3 : null;
    // no dragon yet (or it cannot now): the blocks are off at once, as the engine says
    if (!guest || !middle || !guest.chip(how, middle, fall)) {
      if (how === "fire") fall("breath");
      fall("crumble");
    }
  }, [target, queueKey, marks, guest, signature]);

  const touch = useMemo<Touch>(
    () => ({ keys: place.keys, loose: looseKey, out: outBy, sway: { n: sway.n, strength: sway.strength, from: place.from }, snap: track.snap }),
    [place, looseKey, outBy, sway, track.snap],
  );
  const touchNow = useRef<Touch | null>(touch);
  useEffect(() => {
    touchNow.current = touch;
  }, [touch]);

  // development only: what the dragon does now (the script waits for it to lie before it measures), and each gesture as a command; a built page has no such hook
  const counts = useRef<Record<string, number>>({});
  const chipNow = useRef({ target, parts, frame: queue.length - parts.flat().length });
  useEffect(() => {
    chipNow.current = { target, parts, frame: queue.length - parts.flat().length };
  }, [target, parts, queue]);
  useEffect(() => {
    if (!guest || !import.meta.env.DEV) return;
    const off = gameBus.on("creature", (e) => {
      counts.current[e.what] = (counts.current[e.what] ?? 0) + 1;
    });
    const act = (g: Gesture) => (s: Strength = "lazy") => guest.act(g, s);
    const hook: DevHook = {
      state: () => guest.dragon.state(),
      inspect: () => guest.dragon.inspect(),
      touches: () => ({ ...counts.current }),
      touch: () => touchNow.current,
      place: () => ({ ...placeNow.current, nose: NOSE_AT, grown: grownNow.current, yard: yardNow.current }),
      poke: act("poke"),
      bite: act("bite"),
      smoke: act("smoke"),
      shift: act("nudge"),
      claw: act("claw"),
      paw: act("paw"),
      think: (s: Strength = "lazy") => guest.react(s),
      calm: () => guest.calm(),
      chip(how) {
        const { target: t, parts: p, frame } = chipNow.current;
        const piece = chipPiece(
          p.map((x) => x.length),
          t,
          frame,
        );
        if (piece > 0) {
          if (how) askedHow.current = how;
          setTarget(t + piece);
        }
        return piece;
      },
      burn: () => hook.chip("fire"),
      repair() {
        const t = chipNow.current.target;
        setTarget(0);
        return t;
      },
      flame: () => {
        const f = guest.dragon.flame;
        const e = f.light.matrixWorld.elements;
        return { alive: f.alive(), launched: f.launched, lit: f.light.visible, intensity: f.light.intensity, lamp: [e[12], e[13], e[14]] };
      },
      marks: () => ({ off: marksNow.current.chipped, charred: marksNow.current.charred, mended: marksNow.current.mended, target: chipNow.current.target, parts: chipNow.current.parts.map((x) => x.length) }),
    };
    (window as unknown as { __dragonHouse?: DevHook }).__dragonHouse = hook;
    return () => {
      off();
      delete (window as unknown as { __dragonHouse?: DevHook }).__dragonHouse;
    };
  }, [guest]);

  const guests = useMemo(() => (guest ? [guest] : NO_GUESTS), [guest]);
  return <World picture={picture} camera="house" reducedMotion={reducedMotion} resetCamera={resetCamera} label={label} guests={guests} touch={touch} />;
}
