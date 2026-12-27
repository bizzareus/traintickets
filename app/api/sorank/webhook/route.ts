import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getApiBaseUrl, getBaseUrl } from "@/lib/site-url";
import { expandUrlsForCloudflarePurge } from "@/lib/cdn/public-edge-cache";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BODY_BYTES = 5 * 1024 * 1024;

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") || "";
  const raw = Buffer.from(await request.arrayBuffer());
  if (raw.byteLength > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const upstream = await fetch(`${getApiBaseUrl()}/api/sorank/webhook`, {
    method: "POST",
    headers: {
      "content-type": contentType || "application/json",
      authorization: request.headers.get("authorization") || "",
      "idempotency-key": request.headers.get("idempotency-key") || "",
      "x-sorank-article-revision":
        request.headers.get("x-sorank-article-revision") || "",
    },
    body: raw,
    cache: "no-store",
  });

  const text = await upstream.text();
  if (upstream.ok) {
    revalidatePath("/blog");
    revalidatePath("/sitemap.xml");
    revalidatePath("/sitemaps/pages.xml");
    revalidatePath("/llms.txt");
    revalidatePath("/llms-full.txt");
    revalidatePath("/blog/rss.xml");
    try {
      const parsed = JSON.parse(text) as { article_url?: string };
      if (parsed.article_url) {
        const path = new URL(parsed.article_url).pathname;
        revalidatePath(path);
        await purgeCloudflare([parsed.article_url, `${getBaseUrl()}/blog`]);
      }
    } catch {
      // Response body is optional for cache refresh.
    }
  }

  return new NextResponse(text, {
    status: upstream.status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

async function purgeCloudflare(urls: string[]): Promise<void> {
  const zoneId = process.env.CLOUDFLARE_ZONE_ID?.trim();
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!zoneId || !token) return;
  try {
    await fetch(
      `https://api.cloudflare.com/client/v4/zones/${zoneId}/purge_cache`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ files: expandUrlsForCloudflarePurge(urls) }),
      },
    );
  } catch {
    // Purge is best-effort; short edge TTL still expires stale HTML.
  }
}
