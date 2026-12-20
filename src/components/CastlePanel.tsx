import { useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Caption, StageTitle } from "@kit/index";
import { CastleSide } from "@kit/components/castle-view";
import { Field } from "@kit/components/controls";
import { CastlePlace, CastleRow, CastleSteps } from "@kit/components/castle-steps";
import { counterOf, say } from "@/castle/plan/counter";
import { STEPS } from "@/castle/plan/plan";
import { cursorOf, type Item } from "@/castle/plan/series";
import type { Task } from "@/castle/plan/task";
import type { CastleState } from "@/castle/types";
import { CastleTask } from "@/components/CastleTask";
import { GrownupGate } from "@/components/GrownupGate";
import { VillageNight } from "@/components/VillageNight";
import type { Offer } from "@/lib/castleTasks";

/**
 * the panel of the castle beside its picture: where the child presses "next" and the owner walks the series back and forth. it shows what the series holds and calls back with what is pressed;
 * it knows no task: a step that is opened by a task is given the place to show it (`slots.task`) and the call that opens the step. the other parts of the app put their controls in the named
 * places of `slots` (`view` the switch between the fly-round and the walk, `walk` the controls of the walk, `map` the small map). the panel wears `data-slot="castle"` with `data-step` (the
 * items done) and `data-count` (the items of the series) and the buttons `data-castle="next"`, `"back"`, `"restart"`, for the scripts that walk the series.
 */

export type CastleSlots = {
  view?: ReactNode;
  walk?: ReactNode;
  map?: ReactNode;
  /** how a task is shown, with the call that opens the step on a right answer; not given until the tasks are made */
  task?: (task: Task, open: () => void) => ReactNode;
};

export type CastlePanelProps = {
  /** the child sees "next" and the way in for a grown-up; the view shows the rest */
  mode: "play" | "view";
  items: readonly Item[];
  state: CastleState;
  /** what opens the next step */
  offer: Offer;
  night: boolean;
  steps: number;
  onNext: () => void;
  onBack: () => void;
  onRestart: () => void;
  onSteps: (steps: number) => void;
  onNight: () => void;
  /** the question at the door is answered: the view is opened */
  onAdult: () => void;
  /** the fewest steps the plan can be shown in; the field of the number of steps goes from it to the most, and is not shown when there is no room between the two */
  leastSteps?: number;
  /** one message to the grown-up, shown in either mode (that the plan was not read, that the record of the castle on the device is newer than the app); the place is here and the page fills it */
  notice?: string;
  /** what the owner's view says besides: what is wrong with the plan, that the task file of the step is not read; the child's page shows none of it */
  details?: readonly string[];
  slots?: CastleSlots;
};

export function CastlePanel({ mode, items, state, offer, night, steps, onNext, onBack, onRestart, onSteps, onNight, onAdult, leastSteps = STEPS.least, notice, details = [], slots = {} }: CastlePanelProps) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const { text, at } = counterOf(items, state, steps);
  const finished = cursorOf(items, state) >= items.length;
  const viewing = mode === "view";
  const story = offer.kind === "story" ? offer.task : null;
  return (
    // a section with a name is a region of the page: the panel is the landmark that holds all its content
    <CastleSide aria-label={t("nav.castle")}>
      <StageTitle>{t("nav.castle")}</StageTitle>
      <CastleSteps step={at} count={items.length} data-mode={mode} aria-label={t("nav.castle")} role="group">
        <Caption data-part="counter" role="status" aria-live="polite">
          {text}
        </Caption>
        {finished ? <Caption data-part="done">{say("castle.done")}</Caption> : null}
        {/* a step that is opened by a story of the castle: the child answers it, and the right answer brings the button that builds; the owner reads it, and walks on by the buttons */}
        {story && !finished ? <CastleTask key={story.key} task={story} onOpen={onNext} proof={viewing} /> : null}
        <CastleRow>
          {viewing ? (
            <Button variant="outline" data-castle="back" disabled={at === 0} onClick={onBack}>
              {say("castle.back")}
            </Button>
          ) : null}
          {story && !viewing && !finished ? null : offer.kind === "task" && slots.task ? (
            slots.task(offer.task, onNext)
          ) : (
            <Button data-castle="next" disabled={finished} onClick={onNext}>
              {say("castle.next")}
            </Button>
          )}
          {viewing ? (
            <Button variant="outline" data-castle="restart" disabled={at === 0} onClick={onRestart}>
              {say("castle.restart")}
            </Button>
          ) : null}
        </CastleRow>
        <CastlePlace name="view">{slots.view}</CastlePlace>
        <CastlePlace name="walk">{slots.walk}</CastlePlace>
        {/* the map's way in stands with the buttons of the first screen; what the owner sets (the number of steps, the night) and the way in for a grown-up come after it, where a narrow panel scrolls */}
        <CastlePlace name="map">{slots.map}</CastlePlace>
        {viewing ? (
          <>
            {leastSteps < STEPS.most ? <Field label={say("castle.steps")} min={leastSteps} max={STEPS.most} step={1} value={steps} onChange={onSteps} /> : null}
            <Actions>
              <VillageNight dark={night} onToggle={onNight} />
            </Actions>
          </>
        ) : (
          <Actions>
            <Button variant="link" aria-expanded={asking} onClick={() => setAsking((v) => !v)}>
              {t("nav.grownup")}
            </Button>
          </Actions>
        )}
        {!viewing && asking ? <GrownupGate onOpen={onAdult} /> : null}
        {notice ? (
          <Caption data-part="adult-notice" role="status">
            {notice}
          </Caption>
        ) : null}
        {viewing && details.length > 0 ? (
          <ul data-part="details">
            {details.map((line, i) => (
              <li key={`${i}:${line}`}>
                <Caption>{line}</Caption>
              </li>
            ))}
          </ul>
        ) : null}
      </CastleSteps>
    </CastleSide>
  );
}
