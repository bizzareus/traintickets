import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getStandardMenuConfig,
  getStandardMenuGroup,
} from "@/lib/standardMenu";
import { StandardMenuView } from "@/components/foodmenu/StandardMenuView";
import {
  buildBreadcrumbJsonLd,
  buildFaqPageJsonLd,
  buildWebPageJsonLd,
} from "@/lib/seo/metadata";
import { getBaseUrl } from "@/lib/site-url";
import { FaqSection } from "@/components/seo/FaqSection";

export function StandardMenuPage({ slug }: { slug: string }) {
  const cfg = getStandardMenuConfig(slug);
  const group = getStandardMenuGroup(slug);
  if (!cfg || !group) notFound();

  const baseUrl = getBaseUrl();
  const canonicalUrl = `${baseUrl}/irctc-train-food-menu/${cfg.slug}`;
  const zoneNames = group.zones.map((z) => z.zone).join(", ");
  const prices = group.zones
    .flatMap((z) => z.services.map((s) => s.price))
    .filter((p): p is number => typeof p === "number");
  const min = prices.length ? Math.min(...prices) : null;
  const max = prices.length ? Math.max(...prices) : null;

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", item: `${baseUrl}/` },
    { name: "Train Food Menu", item: `${baseUrl}/irctc-train-food-menu` },
    { name: cfg.heading, item: canonicalUrl },
  ]);

  const menuJsonLd = {
    "@context": "https://schema.org",
    "@type": "Menu",
    "@id": `${canonicalUrl}#menu`,
    name: cfg.heading,
    url: canonicalUrl,
    hasMenuSection: group.zones.map((z) => ({
      "@type": "MenuSection",
      name: `${z.zone} Zone`,
      hasMenuSection: z.services.map((s) => ({
        "@type": "MenuSection",
        name: s.service,
        ...(s.price != null
          ? {
              offers: {
                "@type": "Offer",
                price: s.price,
                priceCurrency: "INR",
              },
            }
          : {}),
      })),
    })),
  };

  const webPageJsonLd = buildWebPageJsonLd({
    url: canonicalUrl,
    name: cfg.heading,
    description: `Official IRCTC food menu and catering prices for ${cfg.classGroupName}, covering ${cfg.covers}.`,
    baseUrl,
    mainEntity: { "@id": `${canonicalUrl}#menu` },
  });

  const faqEntries = [
    {
      question: `How much does food cost in ${cfg.classGroupName}?`,
      answer: `IRCTC catering charges for ${cfg.classGroupName}${
        min != null && max != null
          ? ` range from ₹${min} to ₹${max} per meal (inclusive of taxes)`
          : " are listed per meal (inclusive of taxes)"
      }. Morning tea, breakfast, lunch/dinner and evening snacks each have a set price, with daily menu sets that rotate through the week and vary by zone (${zoneNames}).`,
    },
    {
      question: `Which trains use this menu?`,
      answer: `This is the standard IRCTC menu for ${cfg.covers}. The exact dishes depend on the zone your train runs in.`,
    },
  ];
  const faqJsonLd = buildFaqPageJsonLd(faqEntries);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webPageJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(menuJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <nav className="mb-4 text-sm text-slate-500" aria-label="Breadcrumb">
        <Link href="/" className="hover:text-blue-700">
          Home
        </Link>
        <span className="mx-2">/</span>
        <Link href="/irctc-train-food-menu" className="hover:text-blue-700">
          Train Food Menu
        </Link>
        <span className="mx-2">/</span>
        <span className="text-slate-700">{cfg.classGroup}</span>
      </nav>

      <header className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">
          IRCTC standard catering
        </p>
        <h1 className="mt-1 text-balance text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          {cfg.heading}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
          Official IRCTC food menu and catering prices for {cfg.classGroupName},
          the standard menu for {cfg.covers}.{" "}
          {group.zones.length > 1 ? "Pick your zone to see" : "Includes"}{" "}
          morning tea, breakfast, lunch/dinner and evening snack sets with
          per-meal prices
          {min != null ? `, from ₹${min}` : ""}, inclusive of taxes.
        </p>
      </header>

      <StandardMenuView group={group} />

      <FaqSection
        title={`Frequently Asked Questions — ${cfg.classGroupName} Menu`}
        faqs={faqEntries}
        className="mt-8"
      />

      <footer className="mt-10 border-t border-slate-200 pt-8">
        <p className="text-xs text-slate-500">
          See also{" "}
          <Link
            href="/irctc-train-food-menu/mail-express-humsafar"
            className="font-medium text-blue-700 hover:underline"
          >
            Mail / Express / Humsafar charges
          </Link>{" "}
          ·{" "}
          <Link
            href="/irctc-train-food-menu"
            className="font-medium text-blue-700 hover:underline"
          >
            All Train Food Menus
          </Link>
          .
        </p>
      </footer>
    </>
  );
}
