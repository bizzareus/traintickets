import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HomeClient } from "@/components/home/HomeClient";
import {
  HOME_LANGS,
  getHomeStrings,
  homeHreflang,
  isHomeLang,
} from "@/lib/home/home-i18n";
import { listFeaturedGuides } from "@/lib/adsense-featured-guides";
import {
  buildOpenGraph,
  buildTwitterCard,
  composeMetaDescription,
  truncateTitle,
} from "@/lib/seo/metadata";
import { getBaseUrl } from "@/lib/site-url";

type Props = { params: Promise<{ lang: string }> };

function localizedHomeDescription(
  t: ReturnType<typeof getHomeStrings>,
): string {
  return composeMetaDescription(
    t.hero.subtitle,
    [
      `${t.nav.pnrStatus}, ${t.nav.chartTimes} & ${t.nav.chartVacancy} — LastBerth.`,
      `${t.nav.pnrStatus} & ${t.nav.chartTimes} — LastBerth.`,
      "LastBerth.",
    ],
    158,
    120,
  );
}

export function generateStaticParams() {
  return HOME_LANGS.filter((l) => l !== "en").map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!isHomeLang(lang) || lang === "en") return {};
  const t = getHomeStrings(lang);
  const title = truncateTitle(`${t.hero.titleHighlight} & ${t.nav.pnrStatus}`);
  const fullTitle = `${title} | LastBerth`;
  const description = localizedHomeDescription(t);
  return {
    title,
    description,
    alternates: {
      canonical: `/${lang}`,
      languages: homeHreflang(),
    },
    openGraph: buildOpenGraph({
      title: fullTitle,
      description,
      url: `/${lang}`,
      lang,
    }),
    twitter: buildTwitterCard({
      title: fullTitle,
      description,
    }),
  };
}

export default async function LocalizedHomePage({ params }: Props) {
  const { lang } = await params;
  // English lives at "/"; only the regional locales render here.
  if (!isHomeLang(lang) || lang === "en") notFound();
  const strings = getHomeStrings(lang);
  const baseUrl = getBaseUrl();
  const webPageJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${baseUrl}/${lang}#webpage`,
    name: `${strings.hero.titleHighlight} & ${strings.nav.pnrStatus}`,
    description: localizedHomeDescription(strings),
    url: `${baseUrl}/${lang}`,
    inLanguage: `${lang}-IN`,
    isPartOf: { "@id": `${baseUrl}/#website` },
    mainEntity: { "@id": `${baseUrl}/#webapp` },
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webPageJsonLd) }}
      />
      <HomeClient
        lang={lang}
        t={strings}
        featuredGuides={listFeaturedGuides(lang)}
      />
    </>
  );
}
