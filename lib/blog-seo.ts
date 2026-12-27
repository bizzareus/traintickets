/** Official pages that currently resolve and can be cited on every guide. */
export const DEFAULT_BLOG_SOURCES = [
  "https://contents.irctc.co.in/en/TatkalFaq.html",
  "https://contents.irctc.co.in/en/eticketCancel.html",
  "https://contents.irctc.co.in/en/Waitlisted_E-Ticket.html",
  "https://www.indianrail.gov.in/enquiry/StaticPages/StaticEnquiry.jsp?StaticPage=index.html",
] as const;

const DEAD_IRCTC_URLS: Record<string, string> = {
  "https://contents.irctc.co.in/en/tatkalBookingRules.html":
    "https://contents.irctc.co.in/en/TatkalBooking.html",
  "https://contents.irctc.co.in/en/refundRules.html":
    "https://contents.irctc.co.in/en/eticketCancel.html",
  "https://contents.irctc.co.in/en/BoardingPointChangeRules.html":
    "https://contents.irctc.co.in/en/boardingPointChange.html",
  "https://contents.irctc.co.in/en/Rules_Waitlisted_Passengers.pdf":
    "https://contents.irctc.co.in/en/Waitlisted_E-Ticket.html",
};

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

export function resolveBlogSources(sources: string[]): string[] {
  return sources.length > 0 ? sources : [...DEFAULT_BLOG_SOURCES];
}

const SORANK_ARTICLE_IMG_RE =
  /https:\/\/[^"'\s]+\/article-images\/article-[^"'\s]+\.webp/i;

/**
 * Rewrite dead IRCTC citations and keep mailbox addresses readable without
 * emitting a raw email. Cloudflare Email Obfuscation turns those addresses
 * into `/cdn-cgi/l/email-protection`, which crawlers record as a 404.
 */
export function prepareBlogMarkdown(markdown: string): string {
  let out = markdown;
  for (const [dead, live] of Object.entries(DEAD_IRCTC_URLS)) {
    out = out.split(dead).join(live);
  }
  return out.replace(EMAIL_RE, (email) => email.replace("@", " [at] "));
}

/**
 * Prepare Sorank HTML content: run citation/email cleanup and ensure inline
 * generated images carry explicit aspect-ratio dimensions and async lazy loading
 * so CLS and CWV audits pass without distorting pre-sized screenshots.
 */
export function prepareSorankArticleHtml(html: string): string {
  return prepareBlogMarkdown(html).replace(
    /<img\b([^>]*?)(\s*\/?)>/gi,
    (_tag, attrs: string, selfClose: string) => {
      const src = /\bsrc=["']([^"']+)["']/i.exec(attrs)?.[1] ?? "";
      const needsDims =
        !/\bwidth\s*=/i.test(attrs) &&
        !/\bheight\s*=/i.test(attrs) &&
        SORANK_ARTICLE_IMG_RE.test(src);

      let next = attrs;
      if (needsDims) next += ' width="1536" height="864"';
      if (!/\bloading\s*=/i.test(next)) next += ' loading="lazy"';
      if (!/\bdecoding\s*=/i.test(next)) next += ' decoding="async"';
      return `<img${next}${selfClose}>`;
    },
  );
}
