import type { SorankPageOverride } from "@/lib/sorank";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function replaceTitle(html: string, title: string): string {
  const tag = `<title>${escapeHtml(title)}</title>`;
  return /<title>[\s\S]*?<\/title>/i.test(html)
    ? html.replace(/<title>[\s\S]*?<\/title>/i, tag)
    : html.replace(/<head[^>]*>/i, (open) => `${open}${tag}`);
}

function replaceMetaDescription(html: string, description: string): string {
  const tag = `<meta name="description" content="${escapeHtml(description)}"/>`;
  if (/<meta\s+name=["']description["'][^>]*>/i.test(html)) {
    return html.replace(/<meta\s+name=["']description["'][^>]*>/i, tag);
  }
  return html.replace(/<head[^>]*>/i, (open) => `${open}${tag}`);
}

function replaceH1(html: string, h1: string): string {
  return html.replace(
    /<h1\b[^>]*>[\s\S]*?<\/h1>/i,
    `<h1>${escapeHtml(h1)}</h1>`,
  );
}

function applyImages(
  html: string,
  images: NonNullable<SorankPageOverride["images"]>,
): string {
  let next = html;
  for (const image of images) {
    if (image.placement === "hero" && !image.src) continue;
    if (!image.src) continue;
    const src = image.src.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    next = next.replace(
      new RegExp(`<img\\b([^>]*?)\\bsrc=["']${src}["']([^>]*)>`, "gi"),
      (_m, before: string, after: string) => {
        let attrs = `${before} src="${image.new_src || image.src}"${after}`;
        if (image.alt != null) {
          const alt = escapeHtml(image.alt);
          attrs = /\balt=/.test(attrs)
            ? attrs.replace(/\balt=(["']).*?\1/, `alt="${alt}"`)
            : `${attrs} alt="${alt}"`;
        }
        return `<img${attrs}>`;
      },
    );
  }
  return next;
}

function replaceJsonLd(html: string, jsonLd: unknown): string {
  const stripped = html.replace(
    /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi,
    "",
  );
  if (jsonLd == null) return stripped;
  const script = `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>`;
  return stripped.replace(/<\/head>/i, `${script}</head>`);
}

function replaceMainContent(html: string, content: string): string {
  if (/<article\b/i.test(html)) {
    return html.replace(
      /(<article\b[^>]*>)([\s\S]*?)(<\/article>)/i,
      (_m, open: string, inner: string, close: string) => {
        const h1 = inner.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/i)?.[0] ?? "";
        return `${open}${h1}${content}${close}`;
      },
    );
  }
  if (/<main\b/i.test(html)) {
    return html.replace(
      /(<main\b[^>]*>)([\s\S]*?)(<\/main>)/i,
      (_m, open: string, inner: string, close: string) => {
        const header =
          inner.match(/<header\b[^>]*>[\s\S]*?<\/header>/i)?.[0] ?? "";
        const nav = inner.match(/<nav\b[^>]*>[\s\S]*?<\/nav>/i)?.[0] ?? "";
        const h1 = inner.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/i)?.[0] ?? "";
        return `${open}${header}${nav}${h1}${content}${close}`;
      },
    );
  }
  return html;
}

/** Apply stored Sorank audit-fix overrides to a rendered HTML document. */
export function applySorankHtmlOverrides(
  html: string,
  override: SorankPageOverride,
): string {
  let next = html;
  if (override.title) next = replaceTitle(next, override.title);
  if (override.meta_description) {
    next = replaceMetaDescription(next, override.meta_description);
  }
  if (override.h1) next = replaceH1(next, override.h1);
  if (override.content) next = replaceMainContent(next, override.content);
  if (override.images?.length) next = applyImages(next, override.images);
  if ("json_ld" in override) next = replaceJsonLd(next, override.json_ld);
  return next;
}
