output "public_html_cache_ruleset_id" {
  description = "Zone Cache Rules ruleset ID"
  value       = cloudflare_ruleset.public_html_cache.id
}

output "rsc_transform_ruleset_id" {
  description = "RSC query transform ruleset ID"
  value       = cloudflare_ruleset.rsc_cache_key_transform.id
}
