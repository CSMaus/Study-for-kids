import i18n from "@/i18n";
import type { LessonTexts, Values } from "./types";

/**
 * the approved texts of a lesson: src/explain/<topic>/<lesson>.<lang>.json. a page reads its words
 * from here and writes none of its own; the tests hold the code to the files and the files to
 * each other (src/test/approved.ts)
 */
const files = import.meta.glob<{ default: Partial<LessonTexts> }>("./*/*.json", { eager: true });

/** the approved file of a lesson in a language, or null when the lesson has none in it */
export function textsOf(lesson: string, lang: string): LessonTexts | null {
  const file = files[`./${lesson}.${lang}.json`]?.default;
  if (!file) return null;
  return { lines: file.lines ?? {} };
}

/** the places of values in a line, as the names between double braces */
const PLACE = /\{\{\s*([\w]+)\s*\}\}/g;

/** the names of the places a line has, in order */
export function placesOf(line: string): string[] {
  return [...line.matchAll(PLACE)].map((m) => m[1]);
}

/** a line with its places filled; a place with no value stays as written, so a missing value is seen */
export function fill(line: string, values: Values = {}): string {
  return line.replace(PLACE, (whole, name: string) => (name in values ? String(values[name]) : whole));
}

/** the words of a line of a lesson in the reader's language, filled, or its id in square brackets until the line is approved */
export function lineText(lesson: string, id: string, values: Values = {}): string {
  const line = textsOf(lesson, i18n.language)?.lines[id]?.trim();
  return line ? fill(line, values) : `[${id}]`;
}
