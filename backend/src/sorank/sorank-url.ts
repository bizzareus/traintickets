const SITE_HOSTS = new Set(['lastberth.com', 'www.lastberth.com']);

export function publicBaseUrl(): string {
  const raw =
    process.env.SORANK_PUBLIC_BASE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'https://lastberth.com';
  return raw.replace(/\/+$/, '');
}

export function articlePublicUrl(slug: string): string {
  return `${publicBaseUrl()}/blog/${slug}`;
}

/** Normalize www, trailing slash, and query string to a site path key. */
export function normalizePageKey(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl, publicBaseUrl());
    const host = url.hostname.replace(/^www\./, '').toLowerCase();
    if (!SITE_HOSTS.has(host) && host !== new URL(publicBaseUrl()).hostname) {
      return null;
    }
    let path = url.pathname || '/';
    if (path.length > 1) path = path.replace(/\/+$/, '');
    return path || '/';
  } catch {
    return null;
  }
}

export function slugFromPath(path: string): string | null {
  const parts = path.split('/').filter(Boolean);
  if (parts[0] === 'blog' && parts.length >= 2) {
    return parts[parts.length - 1] || null;
  }
  return parts[parts.length - 1] || null;
}

export function toIso8601(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, '+00:00');
}
