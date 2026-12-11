import Link from "next/link";
import type { HomeStrings } from "@/lib/home/home-langs";
import type { HomeChromeCopy } from "@/lib/home/home-landing-types";
import { MobileNav, type NavLink } from "@/components/MobileNav";
import { HomeLanguageDropdown } from "@/components/home/HomeLanguageDropdown";
import { BonusCreditsBanner } from "@/components/search-credits/BonusCreditsBanner";
import { HeaderCreditsBadge } from "@/components/search-credits/HeaderCreditsBadge";

const DEFAULT_NAV: HomeStrings["nav"] = {
  confirmed: "Confirmed Tickets",
  chartVacancy: "Chart Vacancy",
  pnrStatus: "PNR Status",
  chartTimes: "Chart Times",
  foodMenu: "Food Menu",
  blog: "Guides",
  about: "About",
};

/**
 * Site header. Pass `lang` + `nav` on the localized homepage to translate the
 * nav labels and point "Confirmed Tickets" at that locale's home; elsewhere it
 * renders the English defaults with the un-prefixed links.
 */
export function Header({
  lang,
  nav = DEFAULT_NAV,
  showLanguage = false,
  chrome,
  languageLabel = "Language:",
}: {
  lang?: string;
  nav?: HomeStrings["nav"];
  /** Show the borderless language dropdown next to the logo (homepage only). */
  showLanguage?: boolean;
  chrome?: HomeChromeCopy;
  languageLabel?: string;
} = {}) {
  const aboutLabel = nav.about || chrome?.about || "About";
  const openMenu = chrome?.openMenu ?? "Open menu";
  const closeMenu = chrome?.closeMenu ?? "Close menu";
  const homeHref = lang && lang !== "en" ? `/${lang}` : "/";
  const blogHref = lang && lang !== "en" ? `/blog/${lang}` : "/blog";
  const chartVacancyHref =
    lang === "hi" ? "/hi/chart-vacancy" : "/chart-vacancy";

  const links: NavLink[] = [
    { href: blogHref, label: nav.blog || "Guides" },
    { href: "/chart-times", label: nav.chartTimes || "Chart Times" },
    { href: "/irctc-train-food-menu", label: nav.foodMenu || "Food Menu" },
    { href: chartVacancyHref, label: nav.chartVacancy || "Chart Vacancy" },
    { href: "/about", label: aboutLabel },
  ];

  return (
    <div className="sticky top-0 z-20">
      <header className="relative border-b border-slate-100 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-1">
            <Link
              href={homeHref}
              className="text-lg font-semibold tracking-tight text-blue-600"
            >
              LastBerth
            </Link>
            {showLanguage && (
              <HomeLanguageDropdown
                currentLang={lang ?? "en"}
                ariaLabel={languageLabel}
              />
            )}
          </div>
          {/* Desktop inline nav (md+) */}
          <nav
            aria-label="Primary"
            className="hidden items-center justify-end gap-x-4 text-sm font-semibold text-slate-700 md:flex"
          >
            {links.map((l) => (
              <Link
                key={l.href + l.label}
                href={l.href}
                className="transition-colors hover:text-blue-600"
              >
                {l.label}
              </Link>
            ))}
            <span aria-hidden="true" className="h-4 w-px bg-slate-200" />
            <HeaderCreditsBadge variant="desktop" chrome={chrome} />
          </nav>
          {/* Mobile credits / sign-in pill + hamburger menu (below md) */}
          <div className="flex items-center gap-1.5 md:hidden">
            <HeaderCreditsBadge variant="desktop" chrome={chrome} />
            <MobileNav
              links={links}
              chrome={chrome}
              openMenu={openMenu}
              closeMenu={closeMenu}
            />
          </div>
        </div>
      </header>
      <BonusCreditsBanner />
    </div>
  );
}
