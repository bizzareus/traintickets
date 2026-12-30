function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Renders an email address (optionally as a `mailto:` link) wrapped in Cloudflare's
 * `<!--email_off-->` directive so Cloudflare Email Obfuscation does not rewrite it
 * into a crawlable `/cdn-cgi/l/email-protection` 404 link or hide it from AI bots.
 */
export function SafeEmail({
  email,
  subject,
  linked = false,
  className,
}: {
  email: string;
  subject?: string;
  linked?: boolean;
  className?: string;
}) {
  const safeEmail = escapeHtml(email);
  const href = subject
    ? `mailto:${email}?subject=${encodeURIComponent(subject)}`
    : `mailto:${email}`;
  const inner = linked
    ? `<a href="${escapeHtml(href)}"${className ? ` class="${escapeHtml(className)}"` : ""}>${safeEmail}</a>`
    : className
      ? `<span class="${escapeHtml(className)}">${safeEmail}</span>`
      : safeEmail;

  return (
    <span
      dangerouslySetInnerHTML={{
        __html: `<!--email_off-->${inner}<!--/email_off-->`,
      }}
    />
  );
}
