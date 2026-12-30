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
          <p className="mb-4 font-bold text-slate-900">LastBerth</p>
          <p>{copy.blurb}</p>
        </div>
        <div>
          <p className="mb-4 font-bold text-slate-900">{copy.resources}</p>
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
          <p className="mb-4 font-bold text-slate-900">{copy.topRoutes}</p>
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
          <p className="mb-4 font-bold text-slate-900">
            <Link href="/chart-times" className={linkClass}>
              {copy.chartTimes}
            </Link>
          </p>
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
          <p className="mb-4 font-bold text-slate-900">
            <Link href="/irctc-train-food-menu" className={linkClass}>
              {copy.foodMenu}
            </Link>
          </p>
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
      <div className="mx-auto mt-6 flex max-w-7xl flex-wrap items-center justify-center gap-3 px-4 sm:px-6 lg:px-8">
        <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Featured on</span>
        <a href="https://twelve.tools" target="_blank" rel="noopener">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="https://twelve.tools/badge/badge_featured.svg" alt="Featured on Twelve Tools" width={150} height={54} loading="lazy" />
        </a>
        <a href="https://curlship.com" target="_blank" rel="noopener">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="https://curlship.com/badge.svg" alt="Listed on CurlShip" width={120} height={20} loading="lazy" />
        </a>
        <a href="https://findly.tools" target="_blank" rel="noopener">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="https://findly.tools/badges/findly-tools-badge-light.svg" alt="Featured on Findly" width={150} height={54} loading="lazy" />
        </a>
        <a href="https://neeed.directory/products/lastberth?utm_source=lastberth" target="_blank" rel="noopener">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="https://neeed.directory/badges/neeed-badge-light.svg" alt="Featured on neeed.directory" width={139} height={40} loading="lazy" />
        </a>
        <a href="https://smollaunch.com" target="_blank" rel="noopener">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="https://smollaunch.com/badges/featured.svg" alt="LastBerth — Featured on Smol Launch" width={150} height={36} loading="lazy" />
        </a>
        <a href="https://www.scrolllaunch.com/products/lastberth?ref=badge" target="_blank" rel="noopener">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="https://www.scrolllaunch.com/api/badge/lastberth" alt="Featured on ScrollLaunch" width={150} height={38} loading="lazy" />
        </a>
        <a href="https://uno.directory" target="_blank" rel="noopener">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="https://uno.directory/uno-directory.svg" alt="Listed on Uno Directory" width={120} height={30} loading="lazy" />
        </a>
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
