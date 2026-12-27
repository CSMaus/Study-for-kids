import * as React from "react";
import "./debug-plate.css";

/**
 * the plate of diagnostics (the page asks for it by `?debug=1`): a small button at the top of the window, over everything, which opens a sheet of plain lines. the lines can be selected
 * and copied ("copy" puts them all on the clipboard), and a screenshot of the plate reads well: small letters of one width on a dark ground. it is a page of service for the owner, not a
 * part of the game: it has none of the game's glass and no motion. the look is in debug-plate.css.
 *
 *   DebugPlate   `lines`: what it shows; `open`, `onOpen`: the page holds whether it is open. the plate adds one line of its own: the room the screen keeps free of its cut-outs
 *                (the safe area), which only a sheet of styles can ask the browser for
 */

type Div = React.ComponentProps<"div">;

export function DebugPlate({ lines, open, onOpen, className, ...props }: Omit<Div, "children"> & { lines: readonly string[]; open: boolean; onOpen: (open: boolean) => void }) {
  const probe = React.useRef<HTMLSpanElement>(null);
  const text = React.useRef<HTMLPreElement>(null);
  const [safe, setSafe] = React.useState("");
  const [copied, setCopied] = React.useState<"" | "copied" | "select the text and copy it">("");

  React.useEffect(() => {
    if (!open || !probe.current) return;
    const s = getComputedStyle(probe.current);
    setSafe(`safe area (top right bottom left): ${[s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map((v) => Math.round(parseFloat(v) || 0)).join(" ")}`);
  }, [open, lines]);

  const copy = () => {
    const all = text.current?.textContent ?? "";
    const fallback = () => {
      // no clipboard for a page: the lines are selected, so the system's own "copy" takes them
      const range = document.createRange();
      if (text.current) range.selectNodeContents(text.current);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      setCopied("select the text and copy it");
    };
    try {
      if (!navigator.clipboard) fallback();
      else navigator.clipboard.writeText(all).then(() => setCopied("copied"), fallback);
    } catch {
      fallback();
    }
  };

  return (
    <div data-slot="debug-plate" data-open={open ? "" : undefined} className={className} {...props}>
      <div data-part="bar">
        <button type="button" data-part="toggle" aria-expanded={open} onClick={() => onOpen(!open)}>
          {open ? "debug: hide" : "debug"}
        </button>
        {open ? (
          <button type="button" data-part="copy" onClick={copy}>
            {copied || "copy all"}
          </button>
        ) : null}
      </div>
      {open ? (
        <pre ref={text} data-part="text">
          {[...lines.slice(0, 6), safe, ...lines.slice(6)].join("\n")}
        </pre>
      ) : null}
      <span ref={probe} data-part="probe" aria-hidden="true" />
    </div>
  );
}
