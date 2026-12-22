import { lazy, useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, StageSay, Text } from "@kit/index";
import { GameDialog, GamePrompt, GameScene } from "@kit/components/game-menu";
import { WorldFrame } from "@/components/WorldFrame";
import { entryText } from "@/lessons/engine";
import type { Lesson, View } from "@/lessons/engine";
import { HOUSE_FINALES } from "@/lessons/topics";
import { useReducedMotion } from "@/lib/motion";
import { worldPicture } from "@/lib/picture";
import { say as sayBuild } from "@/castle/plan/counter";
import { CampTask } from "@/components/CampTraining";
import { CastleTask } from "@/components/CastleTask";
import { GameLesson } from "@/components/GameLesson";
import { useProgress } from "@/components/VillageProgress";
import { lineText } from "@/explain/texts";
import { actionOfKey, keyLabel } from "@/game/actions";
import { TASK } from "@/game/machine";
import { occasionKey } from "@/lessons/engine";
import { houseOf } from "@/lessons/topics";
import { houseDone, plotOf } from "@/lessons/topics/plots";
import { isTouch } from "@/lib/castleGame";
import { pageOf, signNear, signsOf, type WorldSign } from "@/lib/castleSigns";
import { leaveGame } from "@/lib/walkReturn";
import { useNavigate } from "@tanstack/react-router";
import type { Offer } from "@/lib/castleTasks";
import type { CastleGame } from "@/lib/useCastleGame";

/**
 * the signs of the world in the walk: when the hero stands at a sign on a post, a line over the foot of the screen says what the key of action does there, and the key (or a press on the
 * line) opens the task of the sign in the dialogue at the foot of the screen, with the walk in sight above it. a sign of a site of the village gives the tasks of its house (the same lesson
 * as the page of the house); the sign of the castle gives the task of the next step of the castle. when something was built, the way back brings the walk again, so that the world is made
 * with the new house or the new part of the castle in it.
 */
export type CastleSignsProps = {
  castle: CastleGame;
  /** what opens the next step of the castle, or null when the castle is finished */
  offer: Offer | null;
  /** something was built: the walk is brought again where the hero stands */
  onRebuilt: () => void;
  /** the sign of the castle was read: the view from above opens with the castle's dialogue of building */
  onCastleSign: () => void;
};

// the picture of the building of a house is the world of the lessons, loaded when a sign of a site is first read
const World = lazy(() => import("@/world/World").then((m) => ({ default: m.World })));

/** how often the place of the hero is asked for while it walks, in milliseconds */
const LOOK_EVERY = 200;
const say = (id: string): string => lineText("castle/game", id);

/** the line over the foot of the screen at a sign: what the key of action does there (the name of a training is the camp's own name of it) */
function promptOf(sign: WorldSign): string {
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
      return say("sign.house.prompt");
  }
}

export function CastleSigns({ castle, offer, onRebuilt, onCastleSign }: CastleSignsProps) {
  // the words are read when it is drawn, so a change of the language draws it again
  useTranslation();
  const navigate = useNavigate();
  const progress = useProgress();
  const signs = useMemo(() => signsOf(progress), [progress]);
  const { state, press, hold } = castle;
  const walking = state.id === "walk";
  const [near, setNear] = useState<WorldSign | null>(null);
  const [read, setRead] = useState<WorldSign | null>(null);
  // whether the house of the sign stood already when the sign was read: then there is nothing to build, and nothing new to show on the way back
  const [stood, setStood] = useState(false);

  useEffect(() => {
    if (!walking) return;
    const look = () => {
      const pose = hold.port.pose();
      const found = pose && pose.place === "world" ? signNear(signs, pose.x, pose.z) : null;
      setNear((was) => (was?.id === found?.id ? was : found));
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
    if (!near) return;
    // the board of a house of a training and the sign of the sandbox lead out of the game to their pages; the pause keeps where the hero stands, and the page's way back returns to it
    const page = pageOf(near);
    if (page) {
      hold.game.bus.emit({ type: "menu.press", id: `sign.${near.id}` });
      press({ type: "pause" });
      leaveGame("walk");
      void navigate(page.to === "/sandbox" ? { to: page.to } : { to: page.to, params: { topic: page.topic } });
      return;
    }
    // the sign of the castle leads to the view from above, where the castle is built before the eyes
    if (near.kind === "castle") {
      hold.game.bus.emit({ type: "menu.press", id: `sign.${near.id}` });
      onCastleSign();
      return;
    }
    setRead(near);
    const plot = near.kind === "house" ? plotOf(near.plot) : null;
    setStood(near.kind === "house" && plot !== null && houseDone(progress, plot, near.which));
    hold.game.bus.emit({ type: "menu.press", id: `sign.${near.id}` });
    press({ type: "task" });
  }, [near, press, hold, progress, onCastleSign, navigate]);

  /* the key of action at a sign opens its task (the walk itself has nothing to do with the key there) */
  useEffect(() => {
    if (!walking || !near) return;
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (actionOfKey(e.code)?.action.id !== "interact") return;
      e.preventDefault();
      open();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [walking, near, open]);

  const close = useCallback(() => {
    const plot = read?.kind === "house" ? plotOf(read.plot) : null;
    if (read?.kind === "house" && plot && !stood && houseDone(progress, plot, read.which)) onRebuilt();
    else press({ type: "back" });
  }, [read, stood, progress, onRebuilt, press]);

  if (walking && near) {
    return (
      <GamePrompt data-game="sign.prompt" data-sign={near.id} keyLabel={isTouch() ? null : keyLabel("interact")} onClick={open}>
        {promptOf(near)}
      </GamePrompt>
    );
  }

  if (state.id !== "pause" || state.page !== TASK || !read) return null;
  return <SignTask sign={read} stood={stood} offer={offer} onCastle={close} onHouse={onRebuilt} onClose={close} />;
}

export type SignTaskProps = {
  /** what is built: a house of a site of the village, or the next step of the castle */
  sign: WorldSign;
  /** the house stood already when the task was asked for: there is nothing to build */
  stood: boolean;
  /** what opens the next step of the castle, or null when the castle is finished */
  offer: Offer | null;
  /** the task of the castle was answered and "build" was pressed */
  onCastle: () => void;
  /** "build" was pressed before the task of the castle: the camera goes to the place of the next step. given, the task waits for that press */
  onAim?: () => void;
  /** the house was built and the way back was pressed */
  onHouse: () => void;
  onClose: () => void;
};

/**
 * the task of a thing to build, as a dialogue at the foot of the screen: the task of the next step of the castle, or the tasks of a house with the picture of its building behind them.
 * the walk opens it at a sign on a post, and the view from above opens it for a site or the castle that was pressed
 */
export function SignTask({ sign: read, stood, offer, onCastle, onAim, onHouse: onRebuilt, onClose: close }: SignTaskProps) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  // the castle is first asked to be built ("build"): the camera then goes to the place of the next step, and only then is the task asked
  const [asking, setAsking] = useState(onAim === undefined);
  // a house that stands is built again only when that is asked for
  const [again, setAgain] = useState(false);
  // the step is built and the dialogue stays with the task of the next step at once, until the child closes it
  const built = () => onCastle();
  // a place of the training camp: the window that chooses a training, or the building training at once at the building plot
  if (read.kind === "camp") return <CampTask station={read.station} onClose={close} />;
  if (read.kind === "castle") {
    return (
      <GameDialog side data-game="sign.dialog" data-sign={read.id} name={say("sign.castle")} onClose={close} closeLabel={say("sign.close")}>
        {offer === null ? (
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
        ) : offer.kind === "story" ? (
          <CastleTask key={offer.task.key} task={offer.task} onOpen={built} />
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

  // a training and the sandbox have pages of their own and no task here
  if (read.kind !== "house") return null;
  const plot = plotOf(read.plot);
  const spec = plot ? houseOf(plot.houses, read.which) : null;
  const name = `${t(`topic.plot.${read.plot}`)}. ${t(`pages.house.${read.which}`)}`;
  if (!plot || !spec || (stood && !again)) {
    return (
      <GameDialog data-game="sign.dialog" data-sign={read.id} name={name} onClose={close} closeLabel={say("sign.close")}>
        <Text kind="body" as="p">
          {!plot || !spec ? t("pages.house.lede") : say("sign.house.done")}
        </Text>
        <Actions>
          {plot && spec ? (
            <Button data-game="sign.rebuild" autoFocus onClick={() => setAgain(true)}>
              {say("sign.house.rebuild")}
            </Button>
          ) : null}
          <Button data-game="sign.back" autoFocus={!plot || !spec} onClick={close}>
            {say("sign.back")}
          </Button>
        </Actions>
      </GameDialog>
    );
  }
  const which = read.which;
  /**
   * the picture of the building, as the page of the house shows it: the site from above, the part of the house that the task in hand builds, the blocks counted in it, and at the end the
   * finished house at night with the cat of the reward. it takes the whole window behind the dialogue while the tasks are solved, whatever the child did in the walk before
   */
  const pictureOf = (view: View, lesson: Lesson) => {
    if (view.phase !== "finished") return worldPicture(view.picture);
    const keys = view.summary.examples.map((example) => example.key);
    const finale = HOUSE_FINALES[plot.houses];
    if (finale) return finale(which, view.seed, keys);
    return worldPicture(lesson.steps[lesson.steps.length - 1].after);
  };
  return (
    <GameLesson
      spec={spec}
      occasion={occasionKey(`${plot.houses}/house/${which}`)}
      onDone={onRebuilt}
      doneLabel={say("sign.back")}
      frame={(view, lesson, task) => (
        <>
          <GameScene beside data-game="sign.scene">
            <WorldFrame
              overlay={
                view.phase !== "finished" && view.entry ? (
                  <StageSay aria-live="polite">
                    <Text kind="heading2" as="p" data-part="entry">
                      {entryText(view.entry)}
                    </Text>
                  </StageSay>
                ) : null
              }
            >
              <World picture={pictureOf(view, lesson)} camera="house" reducedMotion={reduced} resetCamera={view.phase === "finished" ? 0 : view.position.step} label={t("world.label")} />
            </WorldFrame>
          </GameScene>
          <GameDialog side data-game="sign.dialog" data-sign={read.id} name={name} onClose={close} closeLabel={say("sign.close")}>
            {task}
          </GameDialog>
        </>
      )}
    />
  );
}
