import { Header } from "@/components/Header";
import { PageWithMakeMyTripAds } from "@/components/ads/PageWithMakeMyTripAds";

export default function ChartTimesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-[100dvh] min-h-screen bg-slate-50/50 text-gray-900 antialiased">
      <Header />
      <PageWithMakeMyTripAds utmMedium="external_website_chart_times">
        {children}
      </PageWithMakeMyTripAds>
    </div>
  );
}
