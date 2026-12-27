import { buildLocalizedHreflang } from "@/lib/seo/metadata";
import type { HomeFaq, HomeLandingCopy } from "./home-landing-types";

/**
 * Client-safe homepage locale constants and types (no Node fs imports, so this
 * is safe to import from client components). The fs-backed string loader lives
 * in home-i18n.ts.
 */
export const HOME_LANGS = ["en", "hi", "mr", "bn", "ta", "te", "ml"] as const;
export type HomeLang = (typeof HOME_LANGS)[number];

export function isHomeLang(x: string): x is HomeLang {
  return (HOME_LANGS as readonly string[]).includes(x);
}

export function getLanguageName(lang: string): string {
  switch (lang) {
    case "hi":
      return "Hindi";
    case "mr":
      return "Marathi";
    case "bn":
      return "Bengali";
    case "ta":
      return "Tamil";
    case "te":
      return "Telugu";
    case "ml":
      return "Malayalam";
    default:
      return "English";
  }
}

export type { HomeFaq, HomeLandingCopy } from "./home-landing-types";

export const HOME_LANG_NATIVE: Record<HomeLang, string> = {
  en: "English",
  hi: "हिन्दी",
  mr: "मराठी",
  bn: "বাংলা",
  ta: "தமிழ்",
  te: "తెలుగు",
  ml: "മലയാളം",
};

export type HomeStrings = {
  hero: {
    titleLead: string;
    titleHighlight: string;
    titleTail: string;
    subtitle: string;
  };
  tabs: { route: string; pnr: string; seat: string };
  form: {
    from: string;
    to: string;
    date: string;
    stationPlaceholder: string;
    acOnly: string;
    search: string;
    searching: string;
  };
  nav: {
    confirmed: string;
    chartVacancy: string;
    pnrStatus: string;
    chartTimes: string;
    foodMenu: string;
    blog: string;
    about: string;
  };
  seo: {
    heading: string;
    subtitle: string;
    faqs: HomeFaq[];
    relatedIntro: string;
    linkChartTimes: string;
    linkChartVacancy: string;
    chartVacancyHref?: string;
    linkRoutes: string;
    linkGlossary: string;
    linkPnr: string;
    glossaryLangsNote: string;
  };
  languageLabel: string;
  landing: HomeLandingCopy;
};

/** hreflang map for the homepage: each locale + an -IN variant, plus x-default. */
export function homeHreflang(): Record<string, string> {
  return buildLocalizedHreflang(HOME_LANGS, (l) =>
    l === "en" ? "/" : `/${l}`,
  );
}
