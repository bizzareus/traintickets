"use client";

import { useEffect, useState, type ReactNode } from "react";
import { FlightCallbackDialog } from "@/components/flights/FlightCallbackDialog";
import { FlightCheapestBanner } from "@/components/flights/FlightCheapestBanner";
import { fetchCheapestFlight, type CheapestFlightOffer } from "@/lib/flights";
import { enLanding } from "@/lib/home/landing/en";

export function ChartTimesFlightOffer({
  fromCode,
  toCode,
  date,
  children,
}: {
  fromCode: string;
  toCode: string;
  date: string;
  children: ReactNode;
}) {
  const [offer, setOffer] = useState<CheapestFlightOffer | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const copy = enLanding.flights;

  useEffect(() => {
    let cancelled = false;
    void fetchCheapestFlight(fromCode, toCode, date).then((next) => {
      if (!cancelled) setOffer(next);
    });
    return () => {
      cancelled = true;
    };
  }, [fromCode, toCode, date]);

  return (
    <div className="flex items-start justify-center gap-8">
      <main className="w-full min-w-0 max-w-3xl lg:max-w-4xl">
        {offer && (
          <div className="mb-6 xl:hidden">
            <FlightCheapestBanner
              offer={offer}
              copy={copy}
              onClick={() => setDialogOpen(true)}
            />
          </div>
        )}
        {children}
      </main>
      {offer && (
        <aside className="sticky top-20 hidden w-64 shrink-0 xl:block">
          <FlightCheapestBanner
            offer={offer}
            copy={copy}
            variant="sidebar"
            onClick={() => setDialogOpen(true)}
          />
        </aside>
      )}
      {offer && (
        <FlightCallbackDialog
          open={dialogOpen}
          onClose={() => setDialogOpen(false)}
          quote={{
            originAirportIata: offer.fromIata,
            destinationAirportIata: offer.toIata,
            travelDate: offer.date,
            quotedFare: offer.fare,
            airline: offer.carrier,
            flightNumbers: offer.flightNumbers,
          }}
          copy={copy}
        />
      )}
    </div>
  );
}
