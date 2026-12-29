import * as React from "react";
import "./sandbox-panel.css";

/**
 * the elements of the panel of the sandbox and of the buttons of the steps over its picture (the page is src/components/Sandbox.tsx; the plan is .local/sandbox-panel.md). each is a
 * plain element with data-slot="sandbox" and a data-part; the look is written for the slot in sandbox-panel.css, in the glass of the game, and the page writes none of it.
 *
 * one language of choosing everywhere: what is chosen is filled, glows and has a check mark; what can be chosen is light with a thin line; what cannot be chosen is not shown.
 */

type Div = React.ComponentProps<"div">;
type Btn = React.ComponentProps<"button">;

/** a group of the panel: a short plain name (not in capitals) and what is in it; `inline` puts the name at the start of the row */
export function SbGroup({ name, inline = false, hideName = false, children, ...props }: Div & { name: string; inline?: boolean; hideName?: boolean }) {
  return (
    <div data-slot="sandbox" data-part="group" data-inline={inline || undefined} role="group" aria-label={name} {...props}>
      {hideName ? null : (
        <span data-part="group-name" aria-hidden="true">
          {name}
        </span>
      )}
      {children}
    </div>
  );
}

/** a row of the panel: the field with its buttons, the switches of the sheet */
export function SbRow(props: Div) {
  return <div data-slot="sandbox" data-part="row" {...props} />;
}

/** the one bright button of the panel: the leaf of the game */
export function SbMain({ icon, children, ...props }: Btn & { icon?: React.ReactNode }) {
  return (
    <button type="button" data-slot="sandbox" data-part="main" {...props}>
      {icon ? (
        <span data-part="main-icon" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span data-part="main-text">{children}</span>
    </button>
  );
}

/** a round button with a picture, and its short name under it */
export function SbRound({ icon, caption, ...props }: Omit<Btn, "children"> & { icon: React.ReactNode; caption: string }) {
  return (
    <button type="button" data-slot="sandbox" data-part="round" {...props}>
      <span data-part="round-icon" aria-hidden="true">
        {icon}
      </span>
      <span data-part="round-caption">{caption}</span>
    </button>
  );
}

/** a row of choices that scrolls sideways where it has no room to wrap */
export function SbChoices({ kind, ...props }: Div & { kind: "cards" | "icons" | "tiles" | "chips" | "ops" }) {
  return <div data-slot="sandbox" data-part="choices" data-kind={kind} {...props} />;
}

/**
 * one choice: a card with a small picture and a name (a way of showing), an icon with a name under it (what to show with), a tile (a block of the random example) or a chip (a
 * size, a mode, a material). chosen, it is filled, glows and has a check mark; `pressed` is false for a choice that can be chosen, and left out for a plain button of the same look
 */
export function SbChoice({ kind, picture, pressed, children, ...props }: Btn & { kind: "card" | "icon" | "tile" | "chip"; picture?: React.ReactNode; pressed?: boolean }) {
  return (
    <button type="button" data-slot="sandbox" data-part="choice" data-kind={kind} aria-pressed={pressed} {...props}>
      {picture ? (
        <span data-part="picture" aria-hidden="true">
          {picture}
        </span>
      ) : null}
      <span data-part="name">{children}</span>
      {pressed === undefined ? null : (
        <span data-part="check" aria-hidden="true">
          {"\u2713"}
        </span>
      )}
    </button>
  );
}

/** one action on a tab of actions: its sign, its short word and its own check */
export type SbOpAction = { id: string; sign: string; word: string; label: string; on: boolean; onToggle: () => void };

/**
 * a tab of actions (the owner, 23.12.2026): the tab and its checks are pressed apart. the tab pressed shows its tiles below and is filled while it is shown; the check in the corner
 * of each action says the random example is of it, and only it chooses or lets go. a tab has one action or two side by side (addition and subtraction share a tab and their bounds)
 */
export function SbOpTab({ looked, label, actions, onLook, ...props }: Div & { looked: boolean; label: string; actions: readonly SbOpAction[]; onLook: () => void }) {
  return (
    <div data-slot="sandbox" data-part="op-tab" data-looked={looked ? "" : undefined} data-count={actions.length} {...props}>
      <button type="button" data-slot="sandbox" data-part="op-look" aria-pressed={looked} aria-label={label} onClick={onLook} />
      {actions.map((a) => (
        <span key={a.id} data-slot="sandbox" data-part="op-action" data-on={a.on ? "" : undefined}>
          <span data-part="tile-big" aria-hidden="true">
            {a.sign}
          </span>
          <span data-part="tile-small" aria-hidden="true">
            {a.word}
          </span>
          <button type="button" role="checkbox" aria-checked={a.on} aria-label={a.label} data-slot="sandbox" data-part="op-check" onClick={a.onToggle}>
            <span data-slot="sandbox" data-part="op-box" aria-hidden="true">
              {a.on ? "\u2713" : ""}
            </span>
          </button>
        </span>
      ))}
    </div>
  );
}

/** a switch: a name and a track with a knob, on or off; a whole row a finger presses */
export function SbSwitch({ on, children, ...props }: Btn & { on: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} data-slot="sandbox" data-part="switch" {...props}>
      <span data-part="name">{children}</span>
      <span data-part="track" aria-hidden="true">
        <span data-part="knob" />
      </span>
    </button>
  );
}

/** the row that opens what is set seldom: a gear, its name and, under it, what is set now in short */
export function SbSettings({ icon, title, summary, ...props }: Omit<Btn, "children"> & { icon: React.ReactNode; title: string; summary: string }) {
  return (
    <button type="button" data-slot="sandbox" data-part="settings" {...props}>
      <span data-part="settings-icon" aria-hidden="true">
        {icon}
      </span>
      <span data-part="settings-words">
        <span data-part="settings-title">{title}</span>
        <span data-part="settings-summary">{summary}</span>
      </span>
      <span data-part="settings-more" aria-hidden="true">
        {"\u203a"}
      </span>
    </button>
  );
}

/** a sheet over the panel, never over the picture: what is set seldom, the pad of figures. it is a dialog that the page closes */
export function SbSheet({ open, label, children, ...props }: Div & { open: boolean; label: string }) {
  if (!open) return null;
  return (
    <div data-slot="sandbox" data-part="sheet" role="dialog" aria-label={label} {...props}>
      {children}
    </div>
  );
}

/** how round the corners of a soft square are, against its shorter side */
const SOFT_CORNER = 0.4;

/** a small flat picture of squares: the picture of a way, of an animal. the squares come from the page, each with its colour */
export function SbPixels({ width, height, squares }: { width: number; height: number; squares: readonly { x: number; y: number; w: number; h: number; fill: string; faint?: boolean; /** its corners are round (a part of an animal of the new look) */ soft?: boolean }[] }) {
  return (
    <svg data-slot="sandbox" data-part="pixels" viewBox={`0 0 ${width.toFixed(2)} ${height.toFixed(2)}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {squares.map((s, i) => (
        <rect key={i} x={s.x.toFixed(3)} y={s.y.toFixed(3)} width={s.w.toFixed(3)} height={s.h.toFixed(3)} rx={s.soft ? (Math.min(s.w, s.h) * SOFT_CORNER).toFixed(3) : undefined} fill={s.fill} data-faint={s.faint || undefined} />
      ))}
    </svg>
  );
}

/* ---------- over the picture ---------- */

/** the buttons of the steps, at the foot of the picture and above its edge: back to the start, the dots of the steps, and the big "next". `step` and `count` are for the scripts */
export function StepPill({ step, count, ...props }: Div & { step: number; count: number }) {
  return <div data-slot="sandbox" data-part="steps" role="toolbar" data-step={step} data-count={count} {...props} />;
}

/** the dots of the steps: the ones gone through filled, the one shown ringed; many steps are a bar that fills */
export function StepDots({ step, count }: { step: number; count: number }) {
  const many = count > MANY_DOTS;
  return (
    <span data-slot="sandbox" data-part="dots" data-many={many || undefined} aria-hidden="true">
      {many ? (
        <span data-part="bar">
          <span data-part="bar-fill" style={{ "--fill": `${Math.round(((step + 1) / count) * 100)}%` } as React.CSSProperties} />
        </span>
      ) : (
        Array.from({ length: count }, (_, i) => <span key={i} data-part="dot" data-state={i < step ? "done" : i === step ? "now" : "ahead"} />)
      )}
    </span>
  );
}
/** more steps than this are a bar and not dots, so the buttons keep their room on a narrow picture */
const MANY_DOTS = 7;

/** a button of the steps: the round one back to the start, or the big one that goes on (soft pulse until it is first pressed) or, at the end, shows the example another way */
export function StepButton({ kind, pulse = false, icon, children, ...props }: Btn & { kind: "again" | "next"; pulse?: boolean; icon?: React.ReactNode }) {
  return (
    <button type="button" data-slot="sandbox" data-part="step-button" data-kind={kind} data-pulse={pulse || undefined} {...props}>
      {children ? <span data-part="step-text">{children}</span> : null}
      {icon ? (
        <span data-part="step-icon" aria-hidden="true">
          {icon}
        </span>
      ) : null}
    </button>
  );
}

/** a short word over the picture that comes once and goes by itself */
export function SceneToast(props: Div) {
  return <div data-slot="sandbox" data-part="toast" role="status" {...props} />;
}
