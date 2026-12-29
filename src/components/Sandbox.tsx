import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Actions, SidePanel, Stage, StageTitle, Tabs, TabsContent, TabsList, TabsTrigger } from "@kit/index";
import { BackToGame } from "@/components/BackToGame";
import { ExamplePanel, ExampleSay, ExampleSteps, type ExampleMoves } from "@/components/SandboxExample";
import { PracticeSay, SandboxPractice } from "@/components/SandboxPractice";
import { SandboxNotes, SandboxSay } from "@/components/SandboxSay";
import { choose, nextPractice, startPractice, type Practice } from "@/lib/example/practice";
import { useAnswerBeat } from "@/lib/answerBeat";
import { waysFor } from "@/lib/example/ways";
import { SandboxTools } from "@/components/SandboxTools";
import { SandboxWorld, type SandboxScene } from "@/components/SandboxWorld";
import { WorldFrame } from "@/components/WorldFrame";
import * as S from "@/lib/example/session";
import { extentOfSteps, showingParts } from "@/lib/example/steps";
import { useReducedMotion } from "@/lib/motion";
import { clearAll, emptySandbox, highlightOf, sandboxPicture, touch, wall, withSupply } from "@/lib/sandbox";
import type { Mode, Sandbox as SandboxState, SandboxMaterial } from "@/lib/sandbox";
import { gameSaves } from "@/lib/castleGame";
import { useSandboxSound } from "@/lib/sandboxSound";
import type { Box3, Picture, Tap } from "@/world/vocabulary";

/** "Пример" is the main tab and comes first (the owner, 23.12.2026); the free building is beside it */
const TABS = ["example", "build"] as const;
type Tab = (typeof TABS)[number];
const EMPTY: Picture = [];
/** the ground the tab "Пример" keeps clean before an example is shown: where one will stand */
const WAITING: Box3 = { x: [-3, 3], y: [0.5, 2], z: [-1.5, 1.5] };

/**
 * the sandbox, in two tabs, "Пример" first and open. "Строить": a wall from a supply of blocks, and a bed of flowers from twelve seeds; a short touch on the world does what the mode says, a move turns the
 * camera; the lines over the picture write what the blocks and the flowers make. "Пример": an example typed or drawn at random is shown step by step in one of the ways that fit it,
 * with no supply to run out of; the buttons of its steps lie over the picture, near what is shown. nothing here is kept: the sandbox is a table to play at, and what is built in the
 * village is the trainings' work.
 */
export function Sandbox() {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const play = useSandboxSound();
  // nothing of the sandbox is kept, the last tab neither: it always opens on "Пример"
  const [tab, setTab] = useState<Tab>("example");
  const [state, setState] = useState<SandboxState>(emptySandbox);
  const [mode, setMode] = useState<Mode>("build");
  const [material, setMaterial] = useState<SandboxMaterial>("stone");
  const picture = useMemo(() => (tab === "build" ? sandboxPicture(state) : EMPTY), [state, tab]);
  // what the mouse rests on, which the frame is drawn from: a finger never rests, so a touch has no frame
  const [hover, setHover] = useState<Tap | null>(null);
  const highlight = useMemo(() => (tab === "build" ? (highlightOf(state, mode, material, hover) ?? undefined) : undefined), [state, mode, material, hover, tab]);

  const [session, setSession] = useState<S.Session>(S.newSession);
  const moves = useMemo<ExampleMoves>(
    () => ({
      type: (text) => setSession((s) => S.typed(s, text)),
      append: (key) => setSession((s) => S.insert(s, key)),
      erase: () => setSession(S.eraseBack),
      eraseForward: () => setSession(S.eraseForward),
      place: (at) => setSession((s) => S.place(s, at)),
      move: (by) => setSession((s) => S.moveCursor(s, by)),
      resetChoice: () => setSession(S.resetChoice),
      submit: () => setSession(S.submit),
      random: () => setSession((s) => S.random(s, Math.random)),
      next: () => setSession(S.next),
      toEnd: () => setSession(S.toEnd),
      again: () => setSession(S.again),
      other: () => setSession(S.other),
      chooseWay: (id) => setSession((s) => S.chooseWay(s, id)),
      chooseThings: (things) => setSession((s) => S.chooseThings(s, things)),
      toggleBlock: (id) => setSession((s) => S.toggleBlock(s, id)),
      toggleAll: (op) => setSession((s) => S.toggleAll(s, op)),
      setRest: (rest) => setSession((s) => S.setRest(s, rest)),
      lookTab: (op) => setSession((s) => S.lookTab(s, op)),
      toggleOp: (op) => setSession((s) => S.toggleOp(s, op)),
    }),
    [],
  );
  // the child solving examples of the ranges chosen (the owner, 26.12.2026): null while the tab shows; `hinted` while the hint shows the example in hand over the picture
  const [practice, setPractice] = useState<Practice | null>(null);
  const [hinted, setHinted] = useState(false);
  const beat = useAnswerBeat();
  const practiceMoves = {
    start: () => {
      setHinted(false);
      setPractice(startPractice(session, Math.random));
    },
    choose: (value: number) => {
      if (!practice || practice.solved || beat.busy()) return;
      const after = choose(practice, value, session, Math.random);
      // the number lights up at once; the praise, or the other example with its buttons, comes after the beat (answerBeat.ts), as on a step of a house
      beat.hold(String(value), after.solved, () => {
        // a wrong number brings another example: the showing of the one that went is put away
        if (after.example !== practice.example) setHinted(false);
        setPractice(after);
      });
    },
    next: () => {
      if (!practice || beat.busy()) return;
      setHinted(false);
      setPractice(nextPractice(practice, session, Math.random));
    },
    hint: () => {
      if (!practice || beat.busy()) return;
      // the hint is the showing of this very example, step by step over the picture, when a way can show it
      if (waysFor(practice.example).length > 0) setSession((s) => S.start(s, practice.example));
      setHinted(true);
    },
    close: () => {
      beat.drop();
      setPractice(null);
      setHinted(false);
    },
  };
  // the picture shows the steps while the tab shows, or the hint of the example the child solves; else the ground waits for it
  const shown = practice === null || hinted;
  const { example, wayId, things, intro, run, step: stepAt, instant } = session;
  const steps = useMemo(() => S.stepsOf({ ...S.newSession(), example, wayId, things, intro }), [example, wayId, things, intro]);
  const extent = useMemo(() => extentOfSteps(steps), [steps]);
  const step = steps[stepAt];
  const scene = useMemo<SandboxScene | null>(
    () =>
      tab === "example" && shown && step
        ? {
            key: `${run}:${stepAt}`,
            way: wayId,
            things: step.things.map((thing) => ({ ...thing, id: `${run}/${thing.id}` })),
            leave: step.leave ?? "shrink",
            instant,
            heads: (step.heads ?? []).map((head) => ({ text: t(`example.heads.${head.key}`, head.params ?? {}), at: head.at })),
            tally: step.tally ? { at: step.tally.at, marks: step.tally.marks.map((m) => ({ t: m.t, text: t(`example.heads.${m.key}`, m.params ?? {}) })) } : null,
          }
        : null,
    [tab, shown, step, run, stepAt, wayId, instant, t],
  );
  // the sandbox is shown by day or by night as the game's settings keep the time (its sound bed already follows them); `?night=1` shows the night in development
  const night = useMemo(() => gameSaves.load().settings.time === "night" || (import.meta.env.DEV && new URLSearchParams(window.location.search).get("night") === "1"), []);
  const area = tab === "example" ? ((shown ? extent : null) ?? WAITING) : null;
  // the camera holds the whole showing, every step part by part, with room round it, and stays where it is from step to step (the owner, 23.12.2026: the camera held each step
  // so near that the sandbox round it was not seen, and it jumped from step to step)
  const showing = tab === "example" && shown && step !== undefined;
  // the meeting of the cube, the bar and the plate is a showing of its own: the camera holds it, and then the way
  const inIntro = showing && step !== undefined && step.say.key.startsWith("intro.");
  const focus = useMemo(() => (showing ? showingParts(steps.filter((s) => s.say.key.startsWith("intro.") === inIntro)) : null), [showing, inIntro, steps]);
  // a step that only joins two others goes on by itself once its scene is at rest
  const onSettled = useCallback(() => setSession((s) => (S.stepsOf(s)[s.step]?.auto ? S.next(s) : s)), []);
  // the answer is heard once a showing, when its last step comes
  const answered = useRef(-1);
  const ended = tab === "example" && shown && S.atEnd(session);
  useEffect(() => {
    if (!ended || answered.current === run) return;
    answered.current = run;
    play("answer");
  }, [ended, run, play]);
  // the space goes on to the next step, and held goes to the answer; not while a button or the field has it
  useEffect(() => {
    if (tab !== "example") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" && e.key !== " ") return;
      const target = e.target;
      if (target instanceof Element && target.closest("button, input, textarea, select, [role='textbox'], [role='tab'], [role='switch'], [role='dialog']")) return;
      e.preventDefault();
      if (e.repeat) moves.toEnd();
      else moves.next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tab, moves]);

  const onTap = useCallback((tap: Tap) => (tab === "build" ? setState((was) => touch(was, mode, material, tap)) : moves.next()), [mode, material, tab, moves]);
  return (
    <Stage data-page="sandbox" data-tab={tab}>
      <WorldFrame
        overlay={
          tab === "build" ? (
            <SandboxSay state={state} />
          ) : practice && !hinted ? (
            <PracticeSay practice={practice} picked={beat.picked} />
          ) : (
            <>
              <ExampleSay session={session} />
              <ExampleSteps session={session} moves={moves} />
            </>
          )
        }
      >
        <SandboxWorld
          picture={picture}
          camera={tab === "example" ? "example" : "sandbox"}
          reducedMotion={reduced}
          night={night}
          label={t("world.label")}
          onTap={onTap}
          onHover={setHover}
          highlight={highlight}
          scene={scene}
          area={area}
          focus={focus}
          blocks={state.blocks}
          onCue={play}
          onSettled={onSettled}
        />
      </WorldFrame>
      <SidePanel>
        <StageTitle>{t("pages.sandbox.title")}</StageTitle>
        {/* the way out is signed and stands above both tabs, so it is seen at once on every size (the owner, 25.12.2026) */}
        <Actions>
          <BackToGame variant="outline" />
        </Actions>
        <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)}>
          <TabsList aria-label={t("example.tabs.label")}>
            {TABS.map((id) => (
              // both tabs are in the order of the keys, as every control of the page is
              <TabsTrigger key={id} value={id} tabIndex={0}>
                {t(`example.tabs.${id}`)}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="build">
            <SandboxNotes state={state} />
            <SandboxTools
              state={state}
              mode={mode}
              material={material}
              onSupply={(supply) => setState(withSupply(supply))}
              onMode={setMode}
              onMaterial={(chosen) => {
                // choosing a block to put goes back to building, as a child who chose it means to build
                setMaterial(chosen);
                setMode("build");
              }}
              onWall={(ready) => setState((was) => wall(was, ready, material))}
              onClear={() => setState(clearAll)}
            />
          </TabsContent>
          <TabsContent value="example">
            {practice ? (
              <SandboxPractice practice={practice} hinted={hinted} picked={beat.picked} onChoose={practiceMoves.choose} onNext={practiceMoves.next} onHint={practiceMoves.hint} onClose={practiceMoves.close} />
            ) : (
              <ExamplePanel session={session} moves={moves} onPractice={practiceMoves.start} />
            )}
          </TabsContent>
        </Tabs>
      </SidePanel>
    </Stage>
  );
}
