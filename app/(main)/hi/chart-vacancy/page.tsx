import type { Metadata } from "next";
import {
  ChartVacancyLanding,
  chartVacancyLanguages,
} from "@/components/chart-vacancy/ChartVacancyLanding";
import { CHART_VACANCY_COPY } from "@/lib/chart-vacancy-copy";
import { buildOpenGraph, buildTwitterCard } from "@/lib/seo/metadata";

const copy = CHART_VACANCY_COPY.hi;

export const metadata: Metadata = {
  title: copy.title,
  description: copy.description,
  alternates: {
    canonical: copy.canonical,
    languages: chartVacancyLanguages(),
  },
  openGraph: buildOpenGraph({
    title: `${copy.title} | LastBerth`,
    description: copy.description,
    url: copy.canonical,
    lang: "hi",
  }),
  twitter: buildTwitterCard({
    title: `${copy.title} | LastBerth`,
    description: copy.description,
  }),
};

export default function HindiChartVacancyPage() {
  return <ChartVacancyLanding copy={copy} />;
}
