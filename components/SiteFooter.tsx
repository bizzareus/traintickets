"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isHomeLang, type HomeLang } from "@/lib/home/home-langs";
import { SITE_FOOTER } from "@/lib/home/site-footer";

export type FooterTrainLink = {
  slug: string;
  trainName?: string;
  trainNumber: string;
};

const ROUTE_LINKS = [
  "/routes/delhi-to-mumbai",
  "/routes/delhi-to-patna",
  "/routes/mumbai-to-bengaluru",
  "/routes/chennai-to-bengaluru",
  "/routes/kolkata-to-delhi",
  "/routes/mumbai-to-ahmedabad",
] as const;

const linkClass = "hover:text-blue-600";

function homeLangFromPath(pathname: string): HomeLang {
  const seg = pathname.split("/").filter(Boolean)[0];
  return seg && isHomeLang(seg) ? seg : "en";
}

export function SiteFooter({
  chartTimesPages,
  foodMenuPages,
}: {
  chartTimesPages: FooterTrainLink[];
  foodMenuPages: FooterTrainLink[];
}) {
  const lang = homeLangFromPath(usePathname() ?? "/");
  const copy = SITE_FOOTER[lang];
  const blogHref = lang === "en" ? "/blog" : `/blog/${lang}`;
  const chartVacancyHref =
    lang === "hi" ? "/hi/chart-vacancy" : "/chart-vacancy";

  return (
    <footer className="content-visibility-auto border-t border-slate-200 bg-slate-50 py-12 text-sm text-slate-600">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-8 px-4 sm:px-6 md:grid-cols-3 lg:grid-cols-5 lg:px-8">
        <div>
          <h3 className="mb-4 font-bold text-slate-900">LastBerth</h3>
          <p>{copy.blurb}</p>
        </div>
        <div>
          <h3 className="mb-4 font-bold text-slate-900">{copy.resources}</h3>
          <ul className="space-y-2">
            <li>
              <Link href="/tatkal-planner" className={linkClass}>
                {copy.tatkal}
              </Link>
            </li>
            <li>
              <Link href={chartVacancyHref} className={linkClass}>
                {copy.chartVacancy}
              </Link>
            </li>
            <li>
              <Link href="/pnr-status" className={linkClass}>
                {copy.pnr}
              </Link>
            </li>
            <li>
              <Link href={blogHref} className={linkClass}>
                {copy.guides}
              </Link>
            </li>
            <li>
              <Link href="/glossary" className={linkClass}>
                {copy.glossary}
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <h3 className="mb-4 font-bold text-slate-900">{copy.topRoutes}</h3>
          <ul className="space-y-2">
            {ROUTE_LINKS.map((href, i) => (
              <li key={href}>
                <Link href={href} className={linkClass}>
                  {copy.routes[i]}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-4 font-bold text-slate-900">
            <Link href="/chart-times" className={linkClass}>
              {copy.chartTimes}
            </Link>
          </h3>
          <ul className="space-y-2">
            {chartTimesPages.length > 0 ? (
              chartTimesPages.map((t) => (
                <li key={t.slug}>
                  <Link href={`/chart-times/${t.slug}`} className={linkClass}>
                    {t.trainName || t.trainNumber} ({t.trainNumber})
                  </Link>
                </li>
              ))
            ) : (
              <li>
                <Link href="/chart-times" className={linkClass}>
                  {copy.browseCharts}
                </Link>
              </li>
            )}
          </ul>
        </div>
        <div>
          <h3 className="mb-4 font-bold text-slate-900">
            <Link href="/irctc-train-food-menu" className={linkClass}>
              {copy.foodMenu}
            </Link>
          </h3>
          <ul className="space-y-2">
            {foodMenuPages.length > 0 ? (
              foodMenuPages.map((t) => (
                <li key={t.slug}>
                  <Link
                    href={`/irctc-train-food-menu/${t.slug}`}
                    className={linkClass}
                  >
                    {t.trainName || t.trainNumber} ({t.trainNumber})
                  </Link>
                </li>
              ))
            ) : (
              <li>
                <Link href="/irctc-train-food-menu" className={linkClass}>
                  {copy.browseFood}
                </Link>
              </li>
            )}
          </ul>
        </div>
      </div>
      <div className="mx-auto mt-10 flex max-w-7xl flex-col gap-2 border-t border-slate-200 px-4 pt-6 text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <p>
          &copy; {new Date().getFullYear()} LastBerth. {copy.rights}
        </p>
        <nav className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
          <Link href="/about" className={linkClass}>
            {copy.about}
          </Link>
          <Link href="/contact" className={linkClass}>
            {copy.contact}
          </Link>
          <Link href="/refund" className={linkClass}>
            {copy.refund}
          </Link>
          <Link href="/privacy" className={linkClass}>
            {copy.privacy}
          </Link>
          <Link href="/terms" className={linkClass}>
            {copy.terms}
          </Link>
          <Link href="/disclaimer" className={linkClass}>
            {copy.disclaimer}
          </Link>
        </nav>
      </div>
      <div className="mx-auto mt-6 max-w-7xl px-4 text-center text-slate-500 sm:px-6 lg:px-8">
        <p>
          {copy.madeBefore}
          <span aria-hidden="true">❤️</span>
          <span className="sr-only">{copy.love}</span>
          {copy.madeMiddle}
          <a
            href="https://linkedin.com/in/kartikarora"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-blue-600 hover:underline"
          >
            Kartik
          </a>
          {copy.madeAfter}
        </p>
      </div>
    </footer>
  );
}
