// shapes of the approved texts of a lesson

export type Lang = "ru" | "en" | "ko" | "fr";

/**
 * the approved file of a lesson in one language: src/explain/<topic>/<lesson>.<lang>.json.
 * `lines` maps the id of a text (a step's condition, question, hint, a label) to its words;
 * the places of numbers are written {{name}}.
 */
export type LessonTexts = {
  lines: { [id: string]: string };
};

/** the values that fill the places of a line, by name */
export type Values = { [name: string]: string | number };
