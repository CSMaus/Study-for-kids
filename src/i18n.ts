import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "@/locales/en/common.json";
import fr from "@/locales/fr/common.json";
import ko from "@/locales/ko/common.json";
import ru from "@/locales/ru/common.json";
import enExample from "@/locales/en/example.json";
import frExample from "@/locales/fr/example.json";
import koExample from "@/locales/ko/example.json";
import ruExample from "@/locales/ru/example.json";
import { FALLBACK_LANGUAGE, startLanguage } from "@/lib/site";
import { useStore } from "@/lib/store";

/**
 * the message catalogue. the interface reads every one of its strings through
 * it, so a second language is a second json file: copy src/locales/ru, translate,
 * import it here, and add the language to LANGUAGES in lib/site.ts.
 */
// the texts of the tab "Пример" of the sandbox are a file of their own in each language, read as "example." of the common catalogue
const resources = {
  en: { common: { ...en, example: enExample } },
  ru: { common: { ...ru, example: ruExample } },
  ko: { common: { ...ko, example: koExample } },
  fr: { common: { ...fr, example: frExample } },
} as const;

void i18n.use(initReactI18next).init({
  resources,
  lng: startLanguage(useStore.getState().settings.lang, typeof navigator !== "undefined" ? navigator.language : undefined),
  fallbackLng: FALLBACK_LANGUAGE,
  defaultNS: "common",
  interpolation: { escapeValue: false },
});

/** the page declares its language, for screen readers and hyphenation. */
function declare(code: string) {
  if (typeof document !== "undefined") document.documentElement.lang = code;
}

declare(i18n.language);
i18n.on("languageChanged", (code) => {
  declare(code);
  // the choice is kept in the store; a browser that refuses storage still gets the language for this visit
  if (useStore.getState().settings.lang !== code) useStore.getState().setLang(code);
});

export default i18n;
