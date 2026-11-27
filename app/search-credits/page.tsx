import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { SearchCreditsDashboardClient } from "./SearchCreditsDashboardClient";

export const metadata: Metadata = {
  title: "Search Credits Wallet",
  description:
    "View your LastBerth alternate-seat search credits, past purchases, and search usage history.",
  robots: { index: false, follow: false },
};

export default function SearchCreditsPage() {
  return (
    <>
      <Header />
      <SearchCreditsDashboardClient />
    </>
  );
}
