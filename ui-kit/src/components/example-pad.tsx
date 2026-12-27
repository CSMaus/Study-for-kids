import * as React from "react";
import "./example-pad.css";

/**
 * the elements of the tab "Пример" of the sandbox (the page is src/components/SandboxExample.tsx): the field a child types an example in, and the pad of figures and signs that a
 * screen that is touched shows in place of its own keyboard. each a plain element with a data-slot and a data-part; the look is written for the slot in example-pad.css, in the colours
 * of the theme, and the page writes none of it.
 */

/**
 * the field: what is typed, each sign its own box, with the place where it goes wrong lit (`wrongAt`, `wrongLength`; a length of 0 is a gap), and a blinking caret of its own where
 * the next key goes (`cursor`). a touch or a click between two signs puts the caret there (`onPlace`). it is not an input, a textarea or a thing that can be edited, and it has no
 * role of a text box: a touch on it never calls up the keyboard of the system (the owner, 23.12.2026). the page hears the keys while it has the focus and shows its own pad.
 */
export function ExampleField({
  text,
  cursor,
  placeholder,
  wrongAt,
  wrongLength = 0,
  onPlace,
  roomy,
  className,
  onClick,
  ...props
}: Omit<React.ComponentProps<"div">, "children" | "ref"> & {
  text: string;
  cursor: number;
  placeholder: string;
  wrongAt?: number;
  wrongLength?: number;
  onPlace?: (at: number) => void;
  /** each sign in a box wide enough for a finger, while the field is being edited (the pad is open); a record too long for the field scrolls, the caret kept in sight */
  roomy?: boolean;
}) {
  const wrong = wrongAt !== undefined;
  const box = React.useRef<HTMLDivElement>(null);
  // the caret kept in sight in a record wider than its field; a field that is not roomy shows its record from the start
  React.useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    if (!roomy) {
      if (el.scrollLeft !== 0) el.scrollLeft = 0;
      return;
    }
    const mark = el.querySelector<HTMLElement>('[data-part="caret"]');
    if (!mark || el.scrollWidth <= el.clientWidth) return;
    const b = el.getBoundingClientRect();
    const c = mark.getBoundingClientRect();
    const room = 20;
    if (c.left < b.left + room) el.scrollLeft -= b.left + room - c.left;
    else if (c.right > b.right - room) el.scrollLeft += c.right - (b.right - room);
  }, [text, cursor, roomy]);
  // a caret put anew is a new element, so its blinking starts again from "lit" each time it is put
  const caret = <span key={`caret-${cursor}`} data-part="caret" aria-hidden="true" />;
  const parts: React.ReactNode[] = [];
  for (let i = 0; i <= text.length; i++) {
    if (i === cursor) parts.push(caret);
    if (wrong && wrongLength === 0 && i === wrongAt)
      parts.push(
        <span key="gap" data-part="gap">
          {"\u00a0"}
        </span>,
      );
    if (i < text.length)
      parts.push(
        <span key={i} data-part="char" data-i={i} data-wrong={wrong && i >= (wrongAt ?? 0) && i < (wrongAt ?? 0) + wrongLength ? "" : undefined}>
          {text[i] === " " ? "\u00a0" : text[i]}
        </span>,
      );
  }
  /** the place between two signs nearest the point touched: before a sign when its left half is touched, after it when its right half is */
  const placeAt = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onPlace) return;
    const chars = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-part="char"]')];
    if (chars.length === 0) return onPlace(0);
    let best = text.length;
    let far = Infinity;
    chars.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      for (const [at, x] of [
        [i, r.left],
        [i + 1, r.right],
      ] as const) {
        const d = Math.abs(e.clientX - x);
        if (d < far) {
          far = d;
          best = at;
        }
      }
    });
    onPlace(best);
  };
  return (
    <div
      data-slot="example-pad"
      data-part="field"
      role="group"
      aria-live="polite"
      tabIndex={0}
      aria-invalid={wrong || undefined}
      // how long the record is, so a long one ("1+2+3+4") is written smaller and stays whole in its field (the owner, 23.12.2026: texts out of their frames)
      data-length={text.length > 9 ? "longer" : text.length > 5 ? "long" : undefined}
      data-roomy={roomy ? "" : undefined}
      className={className}
      onClick={(e) => {
        placeAt(e);
        onClick?.(e);
      }}
      {...props}
      ref={box}
    >
      {text === "" ? (
        <>
          {caret}
          <span data-part="placeholder">{placeholder}</span>
        </>
      ) : (
        <span data-part="text">{parts}</span>
      )}
    </div>
  );
}

/** the pad of figures and signs: shown on a screen that is touched while `open` */
export function ExampleKeys({ open, className, ...props }: React.ComponentProps<"div"> & { open: boolean }) {
  return <div data-slot="example-pad" data-part="keys" data-state={open ? "open" : "closed"} role="group" className={className} {...props} />;
}

/** one key of the pad: a figure, a sign, the erasing or the showing */
export function ExampleKey({ kind, className, ...props }: React.ComponentProps<"button"> & { kind: "digit" | "sign" | "erase" | "enter" | "left" | "right" | "clear" }) {
  return <button type="button" data-slot="example-pad" data-part="key" data-kind={kind} className={className} {...props} />;
}

/** a row of the panel of the tab: the field with its button, the buttons of the steps */
export function ExampleRow({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="example-pad" data-part="row" className={className} {...props} />;
}
