# Selective CDN caching (Cloudflare + Next.js)

Cloudflare caches JS/CSS/fonts by default, which is why bandwidth savings can look
healthy while **HTML request hit rate stays low**. HTML is `CF-Cache-Status:
DYNAMIC` unless a **Cache Rule** marks it eligible — origin `s-maxage` alone is
not enough.

This project caches **anonymous public reference pages** only, with a **short
edge TTL** and a **publish-time purge**. Personalized PNR, wallets, and payments
stay off the shared cache.

## What is cached

| Surface                    | Path prefix                                            | Shared edge?    |
| -------------------------- | ------------------------------------------------------ | --------------- |
| Favicon / app icons        | `/favicon.ico`, `/favicon.svg`, `/icon`, `/apple-icon` | Yes (1-day TTL) |
| Blog                       | `/blog`                                                | Yes (anonymous) |
| IRCTC food menus           | `/irctc-train-food-menu`                               | Yes (anonymous) |
| Glossary                   | `/glossary`                                            | Yes (anonymous) |
| Chart times                | `/chart-times`                                         | Yes (anonymous) |
| PNR UI / results           | `/pnr-status`, `/api/booking-v2/pnr/*`                 | **No**          |
| Search credits / balances  | `/search-credits`, `/api/search-credits/*`             | **No**          |
| Payments                   | `/chart-alert`, `/api/chart-alert-payments/*`          | **No**          |
| Auth / dashboard / booking | `/auth`, `/dashboard`, `/booking`, …                   | **No**          |

Origin headers live in `lib/cdn/public-edge-cache.mjs` and are applied from
`next.config.mjs`:

- Static icons: `public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800`
- Public HTML: `public, max-age=60, s-maxage=300, stale-while-revalidate=86400`
- Private surfaces: `private, no-cache, no-store, max-age=0, must-revalidate`

### Favicon EXPIRED thrash (fixed)

`/favicon.ico` previously went through Next’s `app/favicon.ico` metadata route,
which sent `Cache-Control: … must-revalidate`, RSC `Vary` headers, and a
**new `Last-Modified` on every origin response**. Cloudflare therefore reported
near-100% `EXPIRED` and ~14% of origin requests for that one asset.

It is now a stable file at `public/favicon.ico` (content-addressed ETag /
Last-Modified), with an explicit **1-day edge TTL** Cache Rule that overrides
origin for icon paths. After deploy + Terraform apply, repeated GETs should show
`CF-Cache-Status: HIT` with an increasing `Age`.

## Next.js CDN requirements (App Router)

Follow [Using a CDN with Next.js](https://nextjs.org/docs/app/guides/cdn-caching):

1. **Respect origin `Cache-Control`** (`s-maxage`, `private`, `no-store`).
2. **Forward the `rsc` request header** to the origin (never strip it).
3. **Keep `_rsc` in the cache key** — do not strip query strings on HTML routes.
   HTML and React Server Component payloads share a pathname; `_rsc` distinguishes them.
4. **Purge the CDN on publish** — `revalidatePath` / ISR invalidate the Next.js
   server cache only; Cloudflare keeps serving until TTL expiry or purge.
5. Keep `proxy.ts` (Auth0 / redirects) correct for cacheable routes: anonymous
   public pages must not emit personalized `Set-Cookie` bodies that you then share.

Cloudflare does **not** honor `Vary` for HTML the way a spec-complete CDN would.
We therefore:

- Leave the **full query string** in the cache key (default).
- Apply a **Transform Rule** that adds `_rsc=1` when the `rsc` header is present
  and the query does not already contain `_rsc=` (see Terraform below).

## Apply Cloudflare rules

Terraform lives in `infra/terraform/cloudflare/`:

```bash
cd infra/terraform/cloudflare
cp terraform.example.tfvars terraform.tfvars   # fill zone id + API token
terraform init
terraform plan
terraform apply
```

Manual dashboard equivalent:

1. **Cache Rule — bypass private**  
   Match the private path prefixes → **Bypass cache**.
2. **Cache Rule — static icons**  
   Match `/favicon.ico`, `/favicon.svg`, `/icon`, `/apple-icon` →
   **Eligible for cache**, Edge TTL = **ignore origin / 1 day**,
   Browser TTL = _Respect origin_.
3. **Cache Rule — public HTML**  
   Match anonymous GET under `/blog`, `/irctc-train-food-menu`, `/glossary`,
   `/chart-times`, with **no** `__session` cookie → **Eligible for cache**,
   Edge TTL = _Use cache-control header if present, bypass if not_,
   Browser TTL = _Respect origin_.
4. **URL Rewrite (Transform)**  
   When `rsc` header exists and query lacks `_rsc=` → set query `_rsc=1`.

After apply, verify with **GET** (not `curl -I` / HEAD):

```bash
# Favicon — expect MISS then HIT with rising Age (same colo helps)
curl -sD - -o /dev/null https://lastberth.com/favicon.ico \
  | grep -iE 'cf-cache-status|age:|cache-control'
curl -sD - -o /dev/null https://lastberth.com/favicon.ico \
  | grep -iE 'cf-cache-status|age:|cache-control'

curl -sD - -o /dev/null https://lastberth.com/blog | grep -i cf-cache-status
# first: MISS or EXPIRED; second: HIT

curl -sD - -o /dev/null -H 'rsc: 1' 'https://lastberth.com/blog?_rsc=1' \
  | grep -iE 'cf-cache-status|content-type'
```

## Publish / purge process

After shipping blog or food-menu content (deploy or content-only update):

```bash
# Preview
npx tsx scripts/purge-cloudflare-cache.ts --dry-run \
  https://lastberth.com/blog/my-slug

# Purge HTML + a common RSC variant
npx tsx scripts/purge-cloudflare-cache.ts \
  https://lastberth.com/blog/my-slug

# Or purge a whole section (plan-dependent)
npx tsx scripts/purge-cloudflare-cache.ts --prefix https://lastberth.com/blog/
```

Requires `CLOUDFLARE_ZONE_ID` and `CLOUDFLARE_API_TOKEN` (Cache Purge).

npm alias: `npm run cdn:purge -- <urls…>`.

Short `s-maxage` (5 minutes) limits stale windows if a purge is missed; purge
still matters for immediate correctness after an important edit.
