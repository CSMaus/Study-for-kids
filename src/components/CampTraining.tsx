import { lazy, useState } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, StageSay, Text } from "@kit/index";
import { GameCard, GameCards, GameDialog, GamePicture, GameScene, GameSign, type GamePictureKind, type GameSignKind } from "@kit/components/game-menu";
import { GameLesson } from "@/components/GameLesson";
import { WorldFrame } from "@/components/WorldFrame";
import { lineText } from "@/explain/texts";
import { entryText, occasionKey } from "@/lessons/engine";
import { topicOf } from "@/lessons/topics";
import type { CampStation } from "@/lib/castleSigns";
import { useReducedMotion } from "@/lib/motion";
import { pictureOf } from "@/lib/picture";

/**
 * the trainings of the camp (docs/KIDS-TRAINING.md, 1.3 and 1.4), as dialogues at the side of the walk: the window that chooses a training (building is open, feeding the animals and the
 * battles are shown shut, "soon"), the kinds of task of the building training (each card shows only the glowing sign of its kind, +, −, ×, :, and is named by it for a screen reader), and the training itself: the explanation of the
 * topic step by step in the dialogue, with its building beside it, as the tasks of a house are solved at the sign of a site. the camera of the building flies in when it begins.
 */

const say = (id: string): string => lineText("castle/camp", id);

// the picture of the building is the world of the explanations, loaded when a training first begins
const World = lazy(() => import("@/world/World").then((m) => ({ default: m.World })));

/** the trainings of the window that chooses, in their order; the ones not made yet are shut */
const TRAININGS: readonly { id: CampStation & GamePictureKind; open: boolean }[] = [
  { id: "build", open: true },
  { id: "feed", open: false },
  { id: "battle", open: false },
];

/** the kinds of task of the building training, each shown by its glowing sign: one for each explanation there is, by its topic (division since 21.12.2026) */
const EXAMPLES: readonly { topic: string; sign: GameSignKind; open: boolean }[] = [
  { topic: "addition", sign: "add", open: true },
  { topic: "subtraction", sign: "subtract", open: true },
  { topic: "multiplication", sign: "multiply", open: true },
  { topic: "division", sign: "divide", open: true },
];

type Screen = { at: "choice" } | { at: "build" } | { at: "run"; topic: string };

export type CampTaskProps = {
  /** the place of the camp the hero stood at: the building plot begins with the examples of building, every other place with the window that chooses */
  station: CampStation;
  /** the dialogue is shut: back to the walk */
  onClose: () => void;
  /** a training is chosen: its world, made next, is put together out of a small whirl */
  onRun?: () => void;
};

export function CampTask({ station, onClose, onRun }: CampTaskProps) {
  // the words are read when it is drawn, so a change of the language draws it again
  useTranslation();
  const [screen, setScreen] = useState<Screen>(station === "build" ? { at: "build" } : { at: "choice" });

  if (screen.at === "run") return <CampRun key={screen.topic} topic={screen.topic} onClose={onClose} />;

  if (screen.at === "build") {
    return (
      <GameDialog side data-game="camp.build" name={say("build.title")} onClose={onClose} onAway={onClose} closeLabel={say("close")}>
        <GameCards>
          {EXAMPLES.map((example, at) => (
            <GameCard
              key={example.topic}
              data-example={example.topic}
              autoFocus={at === 0}
              disabled={!example.open || !topicOf(example.topic)}
              aria-label={say(`kind.${example.topic}`)}
              face={<GameSign kind={example.sign} />}
              soon={example.open ? undefined : say("soon")}
              onClick={() => {
                onRun?.();
                setScreen({ at: "run", topic: example.topic });
              }}
            />
          ))}
        </GameCards>
        <Actions>
          <Button data-game="camp.back" variant="outline" onClick={() => setScreen({ at: "choice" })}>
            {say("back")}
          </Button>
        </Actions>
      </GameDialog>
    );
  }

  return (
    <GameDialog side data-game="camp.choice" name={say("choice.title")} onClose={onClose} onAway={onClose} closeLabel={say("close")}>
      <GameCards>
        {TRAININGS.map((training, at) => (
          <GameCard
            key={training.id}
            data-training={training.id}
            autoFocus={at === 0}
            disabled={!training.open}
            face={<GamePicture kind={training.id} />}
            name={say(`card.${training.id}`)}
            note={say(`card.${training.id}.note`)}
            soon={training.open ? undefined : say("soon")}
            onClick={() => setScreen({ at: "build" })}
          />
        ))}
      </GameCards>
    </GameDialog>
  );
}

/** a training of building: the explanation of a topic, a step at a time in the dialogue, its building beside it; the camera flies in to the building when it begins */
function CampRun({ topic, onClose }: { topic: string; onClose: () => void }) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const found = topicOf(topic);
  if (!found) return null;
  const spec = found.lesson;
  const name = `${say("build.title")}: ${say(`example.${topic}`)}`;
  return (
    <GameLesson
      spec={spec}
      occasion={occasionKey(spec.id)}
      onDone={onClose}
      doneLabel={say("done.back")}
      done={{ title: say("done.title"), text: say("done.text") }}
      frame={(view, _lesson, task) => (
        <>
          <GameScene beside data-game="camp.scene">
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
              <World picture={pictureOf(view, spec, found.end)} camera="lesson" reducedMotion={reduced} resetCamera={view.phase === "finished" ? 0 : view.position.step} flyIn label={t("world.label")} />
            </WorldFrame>
          </GameScene>
          <GameDialog side data-game="camp.dialog" data-topic={topic} name={name} onClose={onClose} closeLabel={say("close")}>
            {task}
          </GameDialog>
        </>
      )}
    />
  );
}
