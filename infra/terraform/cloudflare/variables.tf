variable "cloudflare_api_token" {
  type        = string
  sensitive   = true
  description = "API token with Zone Cache Rules + Transform Rules + Cache Purge."
}

variable "zone_id" {
  type        = string
  description = "Cloudflare zone ID for lastberth.com"
}

variable "apex_host" {
  type        = string
  default     = "lastberth.com"
  description = "Apex hostname used in rule expressions"
}

variable "static_icon_cache_expression" {
  type        = string
  description = "Cache Rules expression for favicon and app icons"
  default     = <<-EOT
    (http.host eq "lastberth.com"
     and http.request.method eq "GET"
     and (http.request.uri.path eq "/favicon.ico"
      or http.request.uri.path eq "/favicon.svg"
      or http.request.uri.path eq "/icon"
      or http.request.uri.path eq "/apple-icon"))
  EOT
}

variable "public_html_cache_expression" {
  type        = string
  description = "Cache Rules expression for anonymous public HTML"
  default     = <<-EOT
    (http.host eq "lastberth.com"
     and http.request.method eq "GET"
     and (starts_with(http.request.uri.path, "/blog")
      or starts_with(http.request.uri.path, "/irctc-train-food-menu")
      or starts_with(http.request.uri.path, "/glossary")
      or starts_with(http.request.uri.path, "/chart-times"))
     and len(http.request.cookies["__session"]) eq 0)
  EOT
}

variable "private_bypass_expression" {
  type        = string
  description = "Cache Rules expression that forces bypass for private surfaces"
  default     = <<-EOT
    (http.host eq "lastberth.com"
     and (starts_with(http.request.uri.path, "/api/")
      or starts_with(http.request.uri.path, "/auth/")
      or starts_with(http.request.uri.path, "/callback")
      or starts_with(http.request.uri.path, "/dashboard")
      or starts_with(http.request.uri.path, "/search-credits")
      or starts_with(http.request.uri.path, "/booking")
      or starts_with(http.request.uri.path, "/split-booking")
      or starts_with(http.request.uri.path, "/admin")
      or starts_with(http.request.uri.path, "/pnr-status")
      or starts_with(http.request.uri.path, "/chart-vacancy")
      or starts_with(http.request.uri.path, "/chart-alert")
      or starts_with(http.request.uri.path, "/login")
      or starts_with(http.request.uri.path, "/register")
      or starts_with(http.request.uri.path, "/refund")))
  EOT
}
