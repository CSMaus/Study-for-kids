/**
 * the site's own settings: the languages it offers. the site's name is a string of the catalogue
 * (site.name in src/locales/<code>/common.json); the reader's choice of language is kept in the store (lib/store.ts).
 */

export type Language = { code: string; label: string; name: string };

/**
 * the languages the interface offers. adding one is a file under
 * src/locales/<code>/common.json, an import in i18n.ts, and a line here.
 */
export const LANGUAGES: Language[] = [
  { code: "ru", label: "RU", name: "Русский" },
  { code: "en", label: "EN", name: "English" },
  { code: "ko", label: "KO", name: "한국어" },
  { code: "fr", label: "FR", name: "Français" },
];

/** the language a reader gets when nothing is kept and the browser's language is not offered */
export const FALLBACK_LANGUAGE = "ru";

/** the language to start in: the one the reader chose, else the browser's if the site offers it, else the fallback */
export function startLanguage(chosen: string | null, browser: string | undefined): string {
  const offered = (code: string | null | undefined) => LANGUAGES.some((l) => l.code === code);
  if (chosen && offered(chosen)) return chosen;
  const wanted = browser?.slice(0, 2);
  return offered(wanted) ? (wanted as string) : FALLBACK_LANGUAGE;
}
