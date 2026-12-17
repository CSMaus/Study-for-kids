import type { DotFrame } from "@/lessons/engine";

const FULL = "●";
const EMPTY = "○";

/** a frame of dots as lines of text: `rows` lines of `cols` marks, the first `filled` full and the rest empty */
export function dotLines(frame: DotFrame): string[] {
  return Array.from({ length: frame.rows }, (_, row) =>
    Array.from({ length: frame.cols }, (_, col) => (row * frame.cols + col < frame.filled ? FULL : EMPTY)).join(""),
  );
}

/** the frames of a hint as one block of text, a blank line between frames */
export function dotsText(frames: readonly DotFrame[]): string {
  return frames.map((frame) => dotLines(frame).join("\n")).join("\n\n");
}
