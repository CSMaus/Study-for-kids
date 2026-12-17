import { defineType } from "../kinds.ts";

// fonts of pixel_art_cute (Open Font License). titles, numbers and labels are in DotGothic16, a face
// drawn on a pixel grid with ordinary letter and number shapes, bundled with its Latin letters only
// (src/index.css): its Cyrillic is twice as wide and broke the Russian menu, so Cyrillic falls to
// Pixelify Sans, a pixel face with narrow Cyrillic. Press Start 2P and Silkscreen could not be read
// (the owner, 2026-10-27). running text is in a plain rounded face, since no pixel face reads well
// in paragraphs. sizes and colours are in text.ts.
// all three faces come as npm packages (src/index.css), so the page loads no font from another address.
// none of the three has Korean letters: Korean text falls to the system face at the end of each stack.
export const type = defineType({
  // the three stacks the text styles refer to by name ("body", "heading", "label")
  fonts: {
    // running text: a rounded face that reads easily, variable weight, Latin and Cyrillic
    body: '"Nunito Variable", "Geist Variable", sans-serif',
    // the display line, the first heading and the large record of a task: Latin letters and numbers in the pixel face that
    // reads, Cyrillic in the running face. Pixelify Sans is no longer in any stack: its Cyrillic could hardly be read, and
    // the reader is a child who reads slowly (the owner, 2026-12-17)
    heading: '"DotGothic16", "Nunito Variable", sans-serif',
    // labels, counters and the small numbers: the running face throughout, so a line with words and numbers is one face
    label: '"Nunito Variable", "Geist Variable", sans-serif',
  },
  // no stylesheet from another address: the fonts are packages
  imports: [],
  // a mark added to every heading: "none" | "rule" | "bar" | "number"
  headingMark: "none",
  // the small section label on panels: "plain" | "dot" | "hidden"
  labelStyle: "plain",
});
