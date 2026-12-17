import { placesOf } from "@/explain/texts";
import type { LessonTexts } from "@/explain/types";

/** the four languages of the site, each with its approved file when the lesson has one */
export const APPROVED_LANGUAGES = ["ru", "en", "ko", "fr"];
export type Approved = Record<string, Partial<LessonTexts> | undefined>;

/** whether the lesson has an approved file in any language: then its texts are those of the files */
export function hasApproved(files: Approved): boolean {
  return APPROVED_LANGUAGES.some((code) => files[code]);
}

/**
 * every place where the files of a lesson miss the code or each other: a language with no file, an id the code
 * uses and a file lacks (or holds empty), an id in a file that the code does not use, and a line whose places of
 * values differ from the same line in the first language
 */
export function approvedTextProblems(files: Approved, ids: string[], languages: string[] = APPROVED_LANGUAGES): string[] {
  const out: string[] = [];
  const first = files[languages[0]]?.lines ?? {};
  for (const lang of languages) {
    const file = files[lang];
    if (!file) {
      out.push(`${lang}: no approved file`);
      continue;
    }
    const lines = file.lines ?? {};
    for (const id of ids) if (!lines[id]?.trim()) out.push(`${lang}: no approved text for ${id}`);
    for (const id of Object.keys(lines)) if (!ids.includes(id)) out.push(`${lang}: ${id} is in the file and not in the code`);
    for (const id of ids) {
      const here = placesOf(lines[id] ?? "").sort().join();
      const there = placesOf(first[id] ?? "").sort().join();
      if (lines[id] && first[id] && here !== there) out.push(`${lang}: the places of values in ${id} differ from ${languages[0]}`);
    }
  }
  return out;
}
