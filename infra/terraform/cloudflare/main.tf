terraform {
  required_version = ">= 1.5.0"

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.0"
    }
  }
}

provider "cloudflare" {
  api_token = var.cloudflare_api_token
}

# Selective HTML edge cache for anonymous public reference pages.
# Cloudflare does not cache HTML by default (CF-Cache-Status: DYNAMIC) even when
# the origin sends s-maxage — Cache Rules are required.
#
# Next.js CDN guidance: keep the full query string in the cache key so `_rsc`
# HTML vs RSC variants never collide. Do not strip query params.
resource "cloudflare_ruleset" "public_html_cache" {
  zone_id     = var.zone_id
  name        = "LastBerth public HTML edge cache"
  description = "Cache anonymous blog and reference HTML; respect origin Cache-Control"
  kind        = "zone"
  phase       = "http_request_cache_settings"

  rules = [
    {
      ref         = "bypass_private_surfaces"
      description = "Never share PNR, wallets, booking, auth, or API responses"
      expression  = var.private_bypass_expression
      action      = "set_cache_settings"
      enabled     = true

      action_parameters = {
        cache = false
      }
    },
    {
      ref         = "cache_static_icons"
      description = "Force 1-day edge TTL for favicon/icon assets (stop EXPIRED thrash)"
      expression  = var.static_icon_cache_expression
      action      = "set_cache_settings"
      enabled     = true

      action_parameters = {
        cache = true

        # Explicit edge lifetime — do not revalidate every request when origin
        # previously sent must-revalidate / unstable Last-Modified via Next metadata.
        edge_ttl = {
          mode    = "override_origin"
          default = 86400
        }

        browser_ttl = {
          mode = "respect_origin"
        }
      }
    },
    {
      ref         = "cache_anonymous_public_html"
      description = "Eligible cache for blog, food menus, glossary, chart-times (anonymous GET)"
      expression  = var.public_html_cache_expression
      action      = "set_cache_settings"
      enabled     = true

      action_parameters = {
        cache = true

        # Honor origin s-maxage / private / no-store. Bypass when origin omits cacheability.
        edge_ttl = {
          mode = "bypass_by_default"
        }

        browser_ttl = {
          mode = "respect_origin"
        }

        # Default CF cache key already includes the query string; keep `_rsc`.
        cache_key = {
          ignore_query_strings_order = false
        }
      }
    },
  ]
}

# When an RSC request arrives without `_rsc` in the query, rewrite so HTML and
# flight payloads cannot share a cache key (Cloudflare ignores Vary on HTML).
resource "cloudflare_ruleset" "rsc_cache_key_transform" {
  zone_id     = var.zone_id
  name        = "LastBerth Next.js RSC cache key"
  description = "Add _rsc=1 when RSC header is present and query lacks _rsc"
  kind        = "zone"
  phase       = "http_request_transform"

  rules = [
    {
      ref         = "rsc_query_discriminator"
      description = "Vary cache key for React Server Component requests"
      expression  = <<-EOT
        (http.host eq "${var.apex_host}"
         and has_key(http.request.headers, "rsc")
         and not http.request.uri.query contains "_rsc=")
      EOT
      action      = "rewrite"
      enabled     = true

      action_parameters = {
        uri = {
          query = {
            value = "_rsc=1"
          }
        }
      }
    },
  ]
}
