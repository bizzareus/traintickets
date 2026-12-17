import type { ReactNode } from "react";
import {
  MakeMyTripMobileAdvert,
  MakeMyTripSideAdvert,
  type AdvertUtmMedium,
} from "@/components/ads/SideAdvert";

/** Content column + MakeMyTrip sidebar (desktop) / mobile banner placements. */
export function PageWithMakeMyTripAds({
  children,
  utmMedium,
}: {
  children: ReactNode;
  utmMedium: AdvertUtmMedium;
}) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex items-start justify-center gap-8">
        <main className="w-full min-w-0 max-w-3xl lg:max-w-4xl">
          <MakeMyTripMobileAdvert
            className="mb-6 mt-0"
            utmMedium={utmMedium}
          />
          {children}
        </main>
        <aside className="sticky top-20 hidden shrink-0 xl:block">
          <MakeMyTripSideAdvert utmMedium={utmMedium} />
        </aside>
      </div>
    </div>
  );
}
