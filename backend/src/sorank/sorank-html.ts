const ALLOWED_TAGS = new Set([
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'br',
  'hr',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'code',
  'strong',
  'em',
  'b',
  'i',
  'u',
  'a',
  'img',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'figure',
  'figcaption',
  'span',
  'div',
  'section',
]);

const ALLOWED_ATTRS: Record<string, Set<string>> = {
  a: new Set(['href', 'name', 'target', 'rel', 'title']),
  img: new Set(['src', 'alt', 'title', 'width', 'height']),
  td: new Set(['colspan', 'rowspan']),
  th: new Set(['colspan', 'rowspan']),
};

/** Strip scripts, handlers, and iframes while keeping article markup. */
export function sanitizeArticleHtml(html: string): string {
  const withoutDangerous = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  return withoutDangerous.replace(
    /<\/?([a-z0-9]+)([^>]*)>/gi,
    (full, rawTag: string, rawAttrs: string) => {
      const tag = rawTag.toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) return '';
      if (full.startsWith('</')) return `</${tag}>`;
      const allowed = ALLOWED_ATTRS[tag] ?? new Set(['id']);
      const attrs: string[] = [];
      const attrRe =
        /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)')/g;
      let match: RegExpExecArray | null;
      while ((match = attrRe.exec(rawAttrs))) {
        const name = match[1].toLowerCase();
        const value = match[3] ?? match[4] ?? '';
        if (!allowed.has(name) && name !== 'id') continue;
        if (
          (name === 'href' || name === 'src') &&
          !/^(https?:|mailto:|\/|#)/i.test(value)
        ) {
          continue;
        }
        attrs.push(`${name}="${value.replace(/"/g, '&quot;')}"`);
      }
      if (tag === 'a' && !attrs.some((a) => a.startsWith('rel='))) {
        attrs.push('rel="noopener noreferrer"');
      }
      const selfClosing = tag === 'br' || tag === 'hr' || tag === 'img';
      return `<${tag}${attrs.length ? ` ${attrs.join(' ')}` : ''}${selfClosing ? '' : ''}>`;
    },
  );
}

export function applyImageFixes(
  html: string,
  images: Array<{ src?: string; new_src?: string; alt?: string }>,
): string {
  let next = html;
  for (const image of images) {
    if (!image.src) continue;
    const src = escapeRegExp(image.src);
    next = next.replace(
      new RegExp(`<img\\b([^>]*?)\\bsrc=["']${src}["']([^>]*)>`, 'gi'),
      (_match, before: string, after: string) => {
        let attrs = `${before} src="${image.new_src || image.src}"${after}`;
        if (image.alt != null) {
          attrs = /\balt=/.test(attrs)
            ? attrs.replace(
                /\balt=(["']).*?\1/,
                `alt="${escapeAttr(image.alt)}"`,
              )
            : `${attrs} alt="${escapeAttr(image.alt)}"`;
        }
        return `<img${attrs}>`;
      },
    );
  }
  return next;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}
