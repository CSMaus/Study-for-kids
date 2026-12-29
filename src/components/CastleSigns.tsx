import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Text } from "@kit/index";
import { GameDialog, GamePrompt } from "@kit/components/game-menu";
import { say as sayBuild } from "@/castle/plan/counter";
import { CampTask } from "@/components/CampTraining";
import { CastleTask } from "@/components/CastleTask";
import { RuneGate } from "@/components/RuneGate";
import { atGate, riddleAt, showOnGate } from "@/lib/runeGate";
import { useProgress } from "@/components/VillageProgress";
import { lineText } from "@/explain/texts";
import { actionOfKey, keyLabel } from "@/game/actions";
import { TASK } from "@/game/machine";
import { houseDone, plotOf } from "@/lessons/topics/plots";
import { isTouch } from "@/lib/castleGame";
import { pageOf, signNear, signsOf, type WorldSign } from "@/lib/castleSigns";
import { fromSandbox, leaveGame } from "@/lib/walkReturn";
import { useReducedMotion } from "@/lib/motion";
import { leaveByCubes } from "@/lib/travelPages";
import type { GameEvent } from "@/game/bus";
import { handOver } from "@/world/travel/handoff";
import { seedOf } from "@/world/travel/plan";
import { useNavigate } from "@tanstack/react-router";
import type { CastleTask as StoryTask } from "@/lessons/topics/castle";
import type { Offer } from "@/lib/castleTasks";
import type { CastleGame } from "@/lib/useCastleGame";

/**
 * the signs of the world in the walk: when the hero stands at a sign on a post, a line over the foot of the screen says what the key of action does there, and the key (or a press on the
 * line) opens what the sign leads to. a sign of a site of the village opens the page of its house, the very page the top view opens, and the page's way back returns to the sign; the sign
 * of the castle leads to the view from above with the castle's dialogue; a place of the camp opens its dialogue at the side of the walk.
 */
export type CastleSignsProps = {
  castle: CastleGame;
  /** what opens the next step of the castle, or null when the castle is finished */
  offer: Offer | null;
  /** the sign of the castle was read: the view from above opens with the castle's dialogue of building */
  onCastleSign: () => void;
  /** how many riddles of the rune gate in the cave are solved, and the call that keeps one more */
  runes?: number;
  onRune?: () => void;
};


/** how often the place of the hero is asked for while it walks, in milliseconds */
const LOOK_EVERY = 200;
const say = (id: string): string => lineText("castle/game", id);

/** the line over the foot of the screen at a sign: what the key of action does there (the name of a training is the camp's own name of it) */
function promptOf(sign: WorldSign, progress: ReturnType<typeof useProgress>): string {
  switch (sign.kind) {
    case "camp":
      return lineText("castle/camp", `prompt.${sign.station}`);
    case "lesson":
      return lineText("castle/walk", "sign.lesson", { name: lineText("castle/camp", `kind.${sign.topic}`) });
    case "sandbox":
      return lineText("castle/walk", "sign.sandbox");
    case "castle":
      return say("sign.castle.prompt");
    default:
      // a house that stands is built again from its sign; "build" is for a site with no house yet
      return say(builtAt(sign, progress) ? "sign.house.again.prompt" : "sign.house.prompt");
  }
}

/** whether the house of a sign of a site stands already */
function builtAt(sign: WorldSign, progress: ReturnType<typeof useProgress>): boolean {
  const plot = sign.kind === "house" ? plotOf(sign.plot) : null;
  return sign.kind === "house" && plot !== null && houseDone(progress, plot, sign.which);
}

const NOTHING = () => {};

export function CastleSigns({ castle, offer, onCastleSign, runes = 0, onRune = NOTHING }: CastleSignsProps) {
  // the words are read when it is drawn, so a change of the language draws it again
  useTranslation();
  const navigate = useNavigate();
  const still = useReducedMotion();
  const progress = useProgress();
  const signs = useMemo(() => signsOf(progress), [progress]);
  const { state, press, hold } = castle;
  const walking = state.id === "walk";
  const [near, setNear] = useState<WorldSign | null>(null);
  const [read, setRead] = useState<WorldSign | "gate" | null>(null);
  // the rune gate at the end of the cave: whether the hero stands at it. while nobody reads it, it shows the riddle that waits
  const [gate, setGate] = useState(false);
  useEffect(() => {
    if (walking) showOnGate(riddleAt(runes), runes);
  }, [walking, runes]);

  useEffect(() => {
    if (!walking) return;
    const look = () => {
      // (where the hero is, not where the save keeps it: under the ground the save has the way out above, and a sign there is not at hand)
      const pose = hold.port.here();
      const found = pose && pose.place === "world" ? signNear(signs, pose.x, pose.z, pose.yaw) : null;
      setNear((was) => (was?.id === found?.id ? was : found));
      setGate(pose !== null && atGate(pose));
    };
    look();
    const timer = window.setInterval(look, LOOK_EVERY);
    return () => window.clearInterval(timer);
  }, [walking, hold, signs]);

  /* development only: where the signs stand, for the scripts that walk up to them; a built page has no such hook */
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const hook = window as unknown as { __signs?: unknown };
    hook.__signs = () => signs;
    return () => {
      delete hook.__signs;
    };
  }, [signs]);

  const open = useCallback(() => {
    if (gate) {
      setRead("gate");
      hold.game.bus.emit({ type: "menu.press", id: "sign.runes" });
      press({ type: "task" });
      return;
    }
    if (!near) return;
    // the sign of a site (the page of its house, the same the top view opens), the board of a house of a training and the sign of the sandbox lead out of the game to their pages; the
    // pause keeps where the hero stands, and the page's way back returns to it
    const page = pageOf(near);
    // the walk goes into a short warm light and the page that comes comes out of it (world/travel/handoff.ts; no blocks for the pages, the owner 25.12.2026)
    const tell = (e: GameEvent) => hold.game.bus.emit(e);
    if (page) {
      hold.game.bus.emit({ type: "menu.press", id: `sign.${near.id}` });
      leaveByCubes({ to: "new", tint: near.kind === "sandbox" ? "rose" : "gold", way: `page:sign:${near.id}`, still, say: tell, by: "walk" }, () => {
        press({ type: "pause" });
        // the sandbox is a place of the world: every way back from its page brings the hero to its sign, looking away from it (the owner, 24.12.2026)
        leaveGame("walk", near.kind === "sandbox" ? fromSandbox() : null);
        void navigate(page);
      });
      return;
    }
    // the sign of the castle leads to the view from above, where the castle is built before the eyes
    if (near.kind === "castle") {
      hold.game.bus.emit({ type: "menu.press", id: `sign.${near.id}` });
      leaveByCubes({ to: "new", tint: "moon", way: `page:sign:${near.id}`, still, say: tell, by: "walk" }, onCastleSign);
      return;
    }
    // a place of the camp: its dialogue at the side of the walk; its world of training is put together out of a small whirl when a training is chosen (`campRun`)
    setRead(near);
    hold.game.bus.emit({ type: "menu.press", id: `sign.${near.id}` });
    press({ type: "task" });
  }, [near, gate, press, hold, onCastleSign, navigate, still]);

  /* a training of the camp is chosen: the world made for it next takes the passage, and puts itself together when it is whole (world/view.ts) */
  const campRun = useCallback(() => {
    if (!read || read === "gate") return;
    const tell = (e: GameEvent) => hold.game.bus.emit(e);
    // a world of training comes out of a short warm light, no blocks (the owner, 25.12.2026: only the map's ways are put together from cubes)
    handOver({ pace: "soft", tint: "wood", seed: seedOf(`page:camp:${read.id}`), still: true, to: "new", set: null, picture: null, event: (e) => tell({ type: "travel", what: e.what, n: e.n, step: e.step, pan: e.pan }) });
  }, [read, hold]);

  /* the key of action at a sign opens its task (the walk itself has nothing to do with the key there) */
  useEffect(() => {
    if (!walking || (!near && !gate)) return;
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (actionOfKey(e.code)?.action.id !== "interact") return;
      e.preventDefault();
      open();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [walking, near, gate, open]);

  const close = useCallback(() => press({ type: "back" }), [press]);

  if (walking && gate) {
    return (
      <GamePrompt data-game="sign.prompt" data-sign="runes" keyLabel={isTouch() ? null : keyLabel("interact")} onClick={open}>
        {say("runes.prompt")}
      </GamePrompt>
    );
  }
  if (walking && near) {
    return (
      <GamePrompt data-game="sign.prompt" data-sign={near.id} keyLabel={isTouch() ? null : keyLabel("interact")} onClick={open}>
        {promptOf(near, progress)}
      </GamePrompt>
    );
  }

  if (state.id !== "pause" || state.page !== TASK || !read) return null;
  if (read === "gate") return <RuneGate solved={runes} onSolved={onRune} onClose={close} />;
  return <SignTask sign={read} offer={offer} onCastle={close} onClose={close} onCampRun={campRun} />;
}

export type SignTaskProps = {
  /** what is asked: a place of the camp, or the next step of the castle (a house of the village has its own page, `pageOf`) */
  sign: WorldSign;
  /** what opens the next step of the castle, or null when the castle is finished */
  offer: Offer | null;
  /** the task of the castle was answered and "build" was pressed */
  onCastle: () => void;
  /** "build" was pressed before the task of the castle: the camera goes to the place of the next step. given, the task waits for that press */
  onAim?: () => void;
  /** the task of the castle was answered right: the place of the step lights up, and a moment later the step is built by itself (`onCastle`) */
  onCue?: () => void;
  onClose: () => void;
  /** a training of the camp is chosen (its world is made next) */
  onCampRun?: () => void;
};

/**
 * the task of a place, as a dialogue at the side of the screen: the task of the next step of the castle, or a training of the camp. the walk opens it at a sign on a post, and the view
 * from above opens it for the castle that was pressed. a site of the village opens no dialogue: its sign and the top view both lead to the page of its house
 */
export function SignTask({ sign: read, offer, onCastle, onAim, onCue, onClose: close, onCampRun }: SignTaskProps) {
  // the castle is first asked to be built ("build"): the camera then goes to the place of the next step, and only then is the task asked
  const [asking, setAsking] = useState(onAim === undefined);
  // the task answered right stays while its step is built before the eyes: the task of the next step comes only when the child goes on
  const [held, setHeld] = useState<StoryTask | null>(null);
  const solving = held ?? (asking && offer?.kind === "story" ? offer.task : null);
  // between the right answer and the building of its step a press beside the window does not shut it: the step would be lost
  const [stands, setStands] = useState(false);
  const built = () => {
    setStands(true);
    onCastle();
  };
  // a place of the training camp: the window that chooses a training, or the building training at once at the building plot
  if (read.kind === "camp") return <CampTask station={read.station} onClose={close} onRun={onCampRun} />;
  if (read.kind === "castle") {
    return (
      <GameDialog side data-game="sign.dialog" data-sign={read.id} name={say("sign.castle")} onClose={close} onAway={held && !stands ? undefined : close} closeLabel={say("sign.close")}>
        {solving ? (
          <CastleTask
            key={solving.key}
            task={solving}
            onOpen={built}
            onCue={() => {
              setHeld(solving);
              setStands(false);
              onCue?.();
            }}
            onNext={() => setHeld(null)}
          />
        ) : offer === null ? (
          <Text kind="body" as="p">
            {sayBuild("castle.done")}
          </Text>
        ) : !asking ? (
          <Actions>
            <Button
              data-castle="aim"
              autoFocus
              onClick={() => {
                onAim?.();
                setAsking(true);
              }}
            >
              {sayBuild("castle.task.build")}
            </Button>
          </Actions>
        ) : (
          <Actions>
            <Button data-castle="next" autoFocus onClick={built}>
              {sayBuild("castle.task.build")}
            </Button>
          </Actions>
        )}
      </GameDialog>
    );
  }

  // a site of the village, a training and the sandbox have pages of their own and no task here
  return null;
}
