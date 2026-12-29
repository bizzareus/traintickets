import type { Metadata } from "next";
import { HomeClient } from "@/components/home/HomeClient";
import { getHomeStrings } from "@/lib/home/home-i18n";
import { listFeaturedGuides } from "@/lib/adsense-featured-guides";

export const metadata: Metadata = {
  title: "Search trains",
  robots: { index: false, follow: true },
};

export default function SearchPage() {
  return (
    <HomeClient
      lang="en"
      t={getHomeStrings("en")}
      featuredGuides={listFeaturedGuides("en")}
      autoSearch
    />
  );
}
