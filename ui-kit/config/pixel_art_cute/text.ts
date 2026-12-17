import { defineText } from "../kinds.ts";
import { text as from } from "../edge_light/text.ts";

// text of pixel_art_cute: starts from edge_light and sets the sizes a pixel face wants
// (whole pixels, no letter spacing, no tracking tricks). the fields are explained at the
// top of base/text.ts.
export const text = defineText({
  styles: {
    ...from.styles,
    display: { ...from.styles.display, font: "heading", size: 44, weight: 400, leading: 1.15, tracking: 0, case: "sentence" },
    personName: { ...from.styles.personName, size: 36, weight: 400 },
    statValue: { ...from.styles.statValue, weight: 400 },
    partTitle: { ...from.styles.partTitle, weight: 400 },
    projectTitle: { ...from.styles.projectTitle, weight: 400 },
    factValue: { ...from.styles.factValue, weight: 400 },
    lede: { ...from.styles.lede, font: "body", size: 20, leading: 1.5, tracking: 0 },
    body: { ...from.styles.body, font: "body", size: 17, leading: 1.6, tracking: 0 },
    heading1: { ...from.styles.heading1, font: "heading", size: 30, weight: 400, leading: 1.25, tracking: 0, case: "sentence" },
    // the question of a task is a second-level heading, and a child who reads slowly reads it: the pixel face draws several
    // Cyrillic letters alike, so the headings under the first are set in the running face, bold
    heading2: { ...from.styles.heading2, font: "body", size: 22, weight: 700, leading: 1.3, tracking: 0, case: "sentence" },
    heading3: { ...from.styles.heading3, font: "body", size: 18, weight: 700, leading: 1.35, tracking: 0, case: "sentence" },
    label: { ...from.styles.label, font: "label", size: 14, tracking: 0, case: "upper" },
    tag: { ...from.styles.tag, font: "label", size: 12, tracking: 0, case: "upper" },
    caption: { ...from.styles.caption, font: "body", size: 14, tracking: 0 },
    verdict: { ...from.styles.verdict, font: "body", size: 16 },
    readout: { ...from.styles.readout, font: "label", size: 12 },
    readoutValue: { ...from.styles.readoutValue, font: "label", size: 12 },
    brand: { ...from.styles.brand, font: "heading", size: 16, weight: 400, tracking: 0, case: "upper" },
    nav: { ...from.styles.nav, font: "label", size: 13, tracking: 0, case: "upper" },
    // the words on a button are read by the same child: the running face, bold, large enough to read without coming closer
    button: { ...from.styles.button, font: "body", size: 15, weight: 700, tracking: 0, case: "upper" },
    search: { ...from.styles.search, font: "label", size: 13, tracking: 0 },
    key: { ...from.styles.key, font: "label", size: 11 },
    panelHead: { ...from.styles.panelHead, font: "label", size: 13 },
    strip: { ...from.styles.strip, font: "label", size: 12, tracking: 0, case: "upper" },
    field: { ...from.styles.field, font: "body", size: 14 },
    fieldValue: { ...from.styles.fieldValue, font: "label", size: 13 },
    banner: { ...from.styles.banner, font: "body", size: 14 },
    skip: { ...from.styles.skip, font: "label", size: 13, radius: 0 },
    counter: { ...from.styles.counter, font: "label", size: 12, tracking: 0 },
    share: { ...from.styles.share, font: "label", size: 12, tracking: 0 },
    cardTitle: { ...from.styles.cardTitle, font: "heading", size: 18, weight: 400, leading: 1.3, case: "sentence" },
    cardText: { ...from.styles.cardText, font: "body", size: 15 },
    note: { ...from.styles.note, font: "label", size: 16, tracking: 0, radius: 0 },
  },
  readout: "table",
  numbers: "right",
});
