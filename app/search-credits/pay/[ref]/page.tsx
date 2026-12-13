import type { Metadata } from "next";
import { CreditCheckoutClient } from "./CreditCheckoutClient";

export const metadata: Metadata = {
  title: "Complete your search credits payment",
  robots: { index: false, follow: false },
};

export default async function CreditCheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ ref: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { ref } = await params;
  const { t } = await searchParams;
  return (
    <CreditCheckoutClient
      purchaseRef={typeof ref === "string" ? ref : ""}
      token={typeof t === "string" ? t : ""}
    />
  );
}
