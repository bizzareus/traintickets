#!/usr/bin/env npx tsx
/**
 * Purge Cloudflare edge cache for published public pages (HTML + RSC variants).
 *
 * Usage:
 *   npx tsx scripts/purge-cloudflare-cache.ts https://lastberth.com/blog/my-post
 *   npx tsx scripts/purge-cloudflare-cache.ts --prefix https://lastberth.com/blog/
 *   npx tsx scripts/purge-cloudflare-cache.ts --dry-run https://lastberth.com/glossary
 *
 * Env:
 *   CLOUDFLARE_ZONE_ID
 *   CLOUDFLARE_API_TOKEN   (Cache Purge permission)
 */
import {
  expandUrlsForCloudflarePurge,
  isPublicEdgeCachePath,
} from "../lib/cdn/public-edge-cache";

const CF_PURGE_ENDPOINT = (zoneId: string) =>
  `https://api.cloudflare.com/client/v4/zones/${zoneId}/purge_cache`;

type PurgeBody =
  { files: string[] } | { prefixes: string[] } | { purge_everything: true };

function printHelp(): void {
  console.log(`
Cloudflare CDN purge for LastBerth public HTML / RSC variants

Usage:
  npx tsx scripts/purge-cloudflare-cache.ts <url1> [url2 ...]
  npx tsx scripts/purge-cloudflare-cache.ts --prefix <https://lastberth.com/blog/>
  npx tsx scripts/purge-cloudflare-cache.ts --everything
  npx tsx scripts/purge-cloudflare-cache.ts --dry-run <url>

Options:
  --prefix <url>   Purge by URL prefix (Business+; falls back to files when unused)
  --everything     Purge the entire zone cache (use sparingly)
  --dry-run, -d    Print the purge payload without calling Cloudflare
  --help, -h       Show this help

Requires CLOUDFLARE_ZONE_ID and CLOUDFLARE_API_TOKEN unless --dry-run.
`);
}

async function purge(body: PurgeBody, dryRun: boolean): Promise<void> {
  if (dryRun) {
    console.log("[dry-run] Would POST purge payload:");
    console.log(JSON.stringify(body, null, 2));
    return;
  }

  const zoneId = process.env.CLOUDFLARE_ZONE_ID?.trim();
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!zoneId || !token) {
    console.error(
      "Missing CLOUDFLARE_ZONE_ID or CLOUDFLARE_API_TOKEN. Use --dry-run to preview.",
    );
    process.exit(1);
  }

  const res = await fetch(CF_PURGE_ENDPOINT(zoneId), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as {
    success?: boolean;
    errors?: unknown[];
    messages?: unknown[];
  };

  if (!res.ok || !json.success) {
    console.error("Cloudflare purge failed:", JSON.stringify(json, null, 2));
    process.exit(1);
  }

  console.log("✅ Cloudflare purge accepted.");
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
    printHelp();
    process.exit(0);
  }

  let dryRun = false;
  let everything = false;
  const prefixes: string[] = [];
  const files: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--dry-run" || arg === "-d") {
      dryRun = true;
    } else if (arg === "--everything") {
      everything = true;
    } else if (arg === "--prefix") {
      const value = args[++i];
      if (!value) {
        console.error("--prefix requires a URL");
        process.exit(1);
      }
      prefixes.push(value);
    } else if (!arg.startsWith("-")) {
      files.push(arg);
    } else {
      console.error(`Unknown option: ${arg}`);
      printHelp();
      process.exit(1);
    }
  }

  if (everything) {
    await purge({ purge_everything: true }, dryRun);
    return;
  }

  if (prefixes.length > 0) {
    await purge({ prefixes }, dryRun);
    return;
  }

  if (files.length === 0) {
    console.error("Provide at least one URL, --prefix, or --everything.");
    process.exit(1);
  }

  for (const url of files) {
    try {
      const path = new URL(url).pathname;
      if (!isPublicEdgeCachePath(path)) {
        console.warn(
          `Warning: ${url} is outside the public edge-cache allowlist; purging anyway.`,
        );
      }
    } catch {
      console.error(`Invalid URL: ${url}`);
      process.exit(1);
    }
  }

  const expanded = expandUrlsForCloudflarePurge(files);
  console.log(`Purging ${expanded.length} file URL(s) (HTML + RSC variants)…`);
  await purge({ files: expanded }, dryRun);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
