import { getApiBaseUrl } from "@/lib/site-url";

export type SorankArticle = {
  sorankArticleId: string;
  slug: string;
  title: string;
  h1: string;
  metaDescription: string;
  contentHtml: string;
  featuredImageUrl: string | null;
  featuredImageAlt: string | null;
  language: string;
  businessName: string;
  publishedAt: string;
  updatedAt: string;
  lastOperationId: string | null;
  jsonLd: unknown;
  canonicalUrl: string;
};

export type SorankPageOverride = {
  title?: string;
  h1?: string;
  meta_description?: string;
  content?: string;
  images?: Array<{
    src?: string;
    new_src?: string;
    alt?: string;
    placement?: string;
  }>;
  json_ld?: unknown;
  featured_image_url?: string | null;
  featured_image_alt?: string | null;
};

async function sorankGet<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${getApiBaseUrl()}${path}`, {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function listSorankArticles(): Promise<SorankArticle[]> {
  const data = await sorankGet<{ articles: SorankArticle[] }>(
    "/api/sorank/articles",
  );
  return data?.articles ?? [];
}

export async function getSorankArticle(
  slug: string,
): Promise<SorankArticle | null> {
  return sorankGet<SorankArticle>(
    `/api/sorank/articles/${encodeURIComponent(slug)}`,
  );
}

export async function getSorankOverride(
  path: string,
): Promise<SorankPageOverride | null> {
  return sorankGet<SorankPageOverride>(
    `/api/sorank/override?path=${encodeURIComponent(path)}`,
  );
}

export async function getSorankIndexNowKey(): Promise<string | null> {
  const data = await sorankGet<{ key: string }>("/api/sorank/indexnow-key");
  return data?.key ?? null;
}

export function formatSorankDate(iso: string, language: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(language || "en", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}
