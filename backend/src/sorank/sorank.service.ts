import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { applyImageFixes, sanitizeArticleHtml } from './sorank-html';
import {
  articlePublicUrl,
  normalizePageKey,
  publicBaseUrl,
  slugFromPath,
} from './sorank-url';

const INDEXNOW_KEY_RE = /^[A-Za-z0-9-]{8,128}$/;
const RESERVED_SLUGS = new Set(['hi', 'mr', 'bn', 'ta', 'te', 'ml', 'rss.xml']);
const PROCESSING_STALE_MS = 60_000;
const KNOWN_EVENTS = new Set([
  'webhook.test',
  'article.published',
  'article.updated',
  'article.audit_fix',
]);

type JsonMap = Record<string, unknown>;

type ImageFix = {
  src?: string;
  new_src?: string;
  alt?: string;
  placement?: string;
};

type PageOverride = {
  title?: string;
  h1?: string;
  meta_description?: string;
  content?: string;
  images?: ImageFix[];
  json_ld?: unknown;
  featured_image_url?: string | null;
  featured_image_alt?: string | null;
};

export type SorankArticleView = {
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

@Injectable()
export class SorankService {
  constructor(private readonly prisma: PrismaService) {}

  authorize(header: string | undefined): void {
    const secret = process.env.SORANK_WEBHOOK_SECRET?.trim();
    if (!secret) {
      throw new ServiceUnavailableException('Webhook is not configured');
    }
    const expected = `Bearer ${secret}`;
    if (!header || !safeEqual(header, expected)) {
      throw new UnauthorizedException('Unauthorized');
    }
  }

  async handleWebhook(input: {
    authorization?: string;
    contentType?: string;
    idempotencyKey?: string;
    revisionHeader?: string;
    rawBody: string;
  }): Promise<{ status: number; body: JsonMap }> {
    this.authorize(input.authorization);
    if (!input.contentType?.toLowerCase().includes('application/json')) {
      throw new BadRequestException('Content-Type must be application/json');
    }

    let payload: JsonMap;
    try {
      payload = JSON.parse(input.rawBody) as JsonMap;
    } catch {
      throw new BadRequestException('Invalid JSON');
    }

    const event = typeof payload.event === 'string' ? payload.event : '';
    if (!KNOWN_EVENTS.has(event)) {
      throw new BadRequestException('Unknown event');
    }

    await this.storeIndexNow(payload.indexnow);

    if (event === 'webhook.test') {
      return {
        status: 200,
        body: {
          sorank_webhook_version: 2,
          capabilities: [
            'article.published',
            'article.updated',
            'article.audit_fix',
          ],
        },
      };
    }

    const idempotencyKey = input.idempotencyKey?.trim();
    if (!idempotencyKey) {
      throw new BadRequestException('Idempotency-Key required');
    }

    const replay = await this.beginIdempotency(idempotencyKey);
    if (replay) return replay;

    try {
      const result =
        event === 'article.audit_fix'
          ? await this.applyAuditFix(payload, idempotencyKey)
          : await this.applyArticleEvent(
              event,
              payload,
              idempotencyKey,
              input.revisionHeader,
            );
      await this.finishIdempotency(idempotencyKey, result.status, result.body);
      return result;
    } catch (error) {
      await this.prisma.sorankIdempotency.deleteMany({
        where: { key: idempotencyKey, status: 'processing' },
      });
      throw error;
    }
  }

  async listArticles(): Promise<SorankArticleView[]> {
    const rows = await this.prisma.sorankArticle.findMany({
      orderBy: { publishedAt: 'desc' },
    });
    return Promise.all(rows.map((row) => this.toView(row)));
  }

  async getArticleBySlug(slug: string): Promise<SorankArticleView | null> {
    const row = await this.prisma.sorankArticle.findUnique({ where: { slug } });
    return row ? this.toView(row) : null;
  }

  async getOverride(path: string): Promise<PageOverride | null> {
    const key = normalizePageKey(
      path.startsWith('http') ? path : `${publicBaseUrl()}${path}`,
    );
    if (!key) return null;
    const row = await this.prisma.sorankPageOverride.findUnique({
      where: { pageKey: key },
    });
    return row ? (row.overrides as PageOverride) : null;
  }

  async getIndexNowKey(): Promise<string | null> {
    const row = await this.prisma.sorankSetting.findUnique({
      where: { id: 'indexnow_key' },
    });
    return row?.value ?? null;
  }

  async deleteArticleBySorankId(sorankArticleId: string): Promise<boolean> {
    const existing = await this.prisma.sorankArticle.findUnique({
      where: { sorankArticleId },
    });
    if (!existing) return false;
    await this.prisma.sorankArticle.delete({ where: { sorankArticleId } });
    await this.prisma.sorankPageOverride.deleteMany({
      where: { pageKey: `/blog/${existing.slug}` },
    });
    return true;
  }

  private async applyArticleEvent(
    event: string,
    payload: JsonMap,
    idempotencyKey: string,
    revisionHeader?: string,
  ): Promise<{ status: number; body: JsonMap }> {
    const article = asMap(payload.article);
    const sorankId = stringField(article, 'id');
    if (!sorankId) throw new BadRequestException('article.id required');

    const revision = parseRevision(revisionHeader);
    const existing = await this.prisma.sorankArticle.findUnique({
      where: { sorankArticleId: sorankId },
    });

    if (event === 'article.updated' && !existing) {
      throw new NotFoundException('Article not found');
    }

    if (existing && revision != null && revision < existing.revision) {
      return {
        status: 200,
        body: {
          sorank_webhook_version: 2,
          status: event === 'article.published' ? 'published' : 'updated',
          article_url: articlePublicUrl(existing.slug),
        },
      };
    }

    const fields = this.readArticleFields(article, payload);
    const now = new Date();

    if (!existing) {
      const slug = await this.allocateSlug(fields.slug);
      const publishedAt = parseTimestamp(payload.timestamp) ?? now;
      const created = await this.prisma.sorankArticle.create({
        data: {
          sorankArticleId: sorankId,
          slug,
          title: fields.title,
          h1: fields.title,
          metaDescription: fields.metaDescription,
          contentHtml: fields.contentHtml,
          featuredImageUrl: fields.featuredImageUrl,
          featuredImageAlt: fields.featuredImageAlt,
          language: fields.language,
          businessName: fields.businessName,
          publishedAt,
          updatedAt: publishedAt,
          revision: revision ?? 0n,
          lastOperationId: idempotencyKey,
        },
      });
      return {
        status: 201,
        body: {
          sorank_webhook_version: 2,
          status: 'published',
          article_url: articlePublicUrl(created.slug),
        },
      };
    }

    const updated = await this.prisma.sorankArticle.update({
      where: { sorankArticleId: sorankId },
      data: {
        title: fields.title,
        h1: existing.h1 === existing.title ? fields.title : existing.h1,
        metaDescription: fields.metaDescription,
        contentHtml: fields.contentHtml,
        featuredImageUrl: fields.featuredImageUrl,
        featuredImageAlt: fields.featuredImageAlt,
        language: fields.language,
        businessName: fields.businessName,
        revision: revision ?? existing.revision,
        lastOperationId: idempotencyKey,
        updatedAt: event === 'article.updated' ? now : existing.updatedAt,
      },
    });

    return {
      status: 200,
      body: {
        sorank_webhook_version: 2,
        status: event === 'article.published' ? 'published' : 'updated',
        article_url: articlePublicUrl(updated.slug),
      },
    };
  }

  private async applyAuditFix(
    payload: JsonMap,
    idempotencyKey: string,
  ): Promise<{ status: number; body: JsonMap }> {
    const page = asMap(payload.page);
    const changes = asMap(payload.changes);
    const pageUrl = stringField(page, 'url');
    const pageSlug = stringField(page, 'slug');
    const resolved = await this.resolvePage(pageUrl, pageSlug);
    if (!resolved) throw new NotFoundException('Page not found');

    const current = await this.snapshotPage(resolved);
    const next = this.mergeChanges(current, changes);
    const previous = await this.prisma.sorankPageOverride.findUnique({
      where: { pageKey: resolved.pageKey },
    });

    const history = Array.isArray(previous?.history) ? previous.history : [];
    await this.prisma.sorankPageOverride.upsert({
      where: { pageKey: resolved.pageKey },
      create: {
        pageKey: resolved.pageKey,
        pageUrl: resolved.pageUrl,
        slug: resolved.slug,
        overrides: next as Prisma.InputJsonValue,
        previousValues: current as Prisma.InputJsonValue,
        history: [
          { at: new Date().toISOString(), previous: current, applied: changes },
        ] as Prisma.InputJsonValue,
      },
      update: {
        overrides: next as Prisma.InputJsonValue,
        previousValues: current as Prisma.InputJsonValue,
        history: [
          ...history,
          { at: new Date().toISOString(), previous: current, applied: changes },
        ] as Prisma.InputJsonValue,
      },
    });

    if (resolved.articleId) {
      await this.prisma.sorankArticle.update({
        where: { id: resolved.articleId },
        data: {
          updatedAt: new Date(),
          lastOperationId: idempotencyKey,
        },
      });
    }

    return {
      status: 200,
      body: { sorank_webhook_version: 2, status: 'updated' },
    };
  }

  private mergeChanges(current: PageOverride, changes: JsonMap): PageOverride {
    const next: PageOverride = { ...current };
    if ('title' in changes && typeof changes.title === 'string') {
      next.title = changes.title;
    }
    if ('h1' in changes && typeof changes.h1 === 'string') {
      next.h1 = changes.h1;
    }
    if (
      'meta_description' in changes &&
      typeof changes.meta_description === 'string'
    ) {
      next.meta_description = changes.meta_description;
    }
    if ('content' in changes && typeof changes.content === 'string') {
      next.content = sanitizeArticleHtml(changes.content);
    }
    if ('json_ld' in changes) {
      next.json_ld = changes.json_ld;
    }
    if (Array.isArray(changes.images)) {
      const images = changes.images as ImageFix[];
      next.images = [...(current.images ?? []), ...images];
      if (next.content) next.content = applyImageFixes(next.content, images);
      for (const image of images) {
        if (image.placement === 'hero') {
          if (image.new_src) next.featured_image_url = image.new_src;
          if (image.alt != null) next.featured_image_alt = image.alt;
        }
      }
    }
    return next;
  }

  private async snapshotPage(resolved: {
    pageKey: string;
    articleId?: string;
  }): Promise<PageOverride> {
    const existing = await this.prisma.sorankPageOverride.findUnique({
      where: { pageKey: resolved.pageKey },
    });
    if (existing) return existing.overrides as PageOverride;
    if (!resolved.articleId) return {};
    const article = await this.prisma.sorankArticle.findUnique({
      where: { id: resolved.articleId },
    });
    if (!article) return {};
    return {
      title: article.title,
      h1: article.h1,
      meta_description: article.metaDescription,
      content: article.contentHtml,
      featured_image_url: article.featuredImageUrl,
      featured_image_alt: article.featuredImageAlt,
    };
  }

  private async resolvePage(
    pageUrl: string | undefined,
    pageSlug: string | undefined,
  ): Promise<{
    pageKey: string;
    pageUrl: string;
    slug: string | null;
    articleId?: string;
  } | null> {
    const key = pageUrl ? normalizePageKey(pageUrl) : null;
    if (key) {
      const article = await this.findArticleForPath(key);
      if (article) {
        return {
          pageKey: key,
          pageUrl: `${publicBaseUrl()}${key === '/' ? '' : key}`,
          slug: article.slug,
          articleId: article.id,
        };
      }
      if (await this.pageExists(key)) {
        return {
          pageKey: key,
          pageUrl: `${publicBaseUrl()}${key === '/' ? '' : key}`,
          slug: slugFromPath(key),
        };
      }
    }

    if (pageSlug) {
      const article = await this.prisma.sorankArticle.findUnique({
        where: { slug: pageSlug },
      });
      if (article) {
        return {
          pageKey: `/blog/${article.slug}`,
          pageUrl: articlePublicUrl(article.slug),
          slug: article.slug,
          articleId: article.id,
        };
      }
      if (await this.pageExists(`/blog/${pageSlug}`)) {
        return {
          pageKey: `/blog/${pageSlug}`,
          pageUrl: `${publicBaseUrl()}/blog/${pageSlug}`,
          slug: pageSlug,
        };
      }
    }
    return null;
  }

  private async findArticleForPath(path: string) {
    const slug = path.startsWith('/blog/') ? path.slice('/blog/'.length) : null;
    if (!slug || slug.includes('/')) return null;
    return this.prisma.sorankArticle.findUnique({ where: { slug } });
  }

  private async pageExists(path: string): Promise<boolean> {
    const frontend =
      process.env.FRONTEND_URL ||
      process.env.SORANK_PUBLIC_BASE_URL ||
      'http://localhost:3010';
    try {
      const res = await fetch(`${frontend.replace(/\/+$/, '')}${path}`, {
        method: 'GET',
        redirect: 'manual',
        headers: { 'x-sorank-bypass': '1' },
      });
      return res.status === 200;
    } catch {
      return false;
    }
  }

  private readArticleFields(article: JsonMap, payload: JsonMap) {
    const title = stringField(article, 'title');
    const slug = stringField(article, 'slug');
    const content = stringField(article, 'content');
    if (!title || !slug || content == null) {
      throw new BadRequestException(
        'article title, slug, and content required',
      );
    }
    const featured = article.featured_image;
    const featuredMap =
      featured && typeof featured === 'object' ? (featured as JsonMap) : null;
    const business = asMap(payload.business);
    return {
      title,
      slug: slugify(slug),
      metaDescription: stringField(article, 'meta_description') ?? '',
      contentHtml: sanitizeArticleHtml(content),
      featuredImageUrl:
        featuredMap && typeof featuredMap.url === 'string'
          ? featuredMap.url
          : null,
      featuredImageAlt:
        featuredMap && typeof featuredMap.alt === 'string'
          ? featuredMap.alt
          : null,
      language: stringField(article, 'language') ?? 'en',
      businessName: stringField(business, 'name') ?? 'LastBerth',
    };
  }

  private async allocateSlug(desired: string): Promise<string> {
    let slug = desired || 'article';
    if (RESERVED_SLUGS.has(slug)) slug = `${slug}-article`;
    for (let i = 0; i < 8; i++) {
      const candidate = i === 0 ? slug : `${slug}-${shortSuffix()}`;
      const taken = await this.prisma.sorankArticle.findUnique({
        where: { slug: candidate },
      });
      if (!taken && !(await this.pageExists(`/blog/${candidate}`))) {
        return candidate;
      }
    }
    return `${slug}-${shortSuffix()}`;
  }

  private async storeIndexNow(raw: unknown): Promise<void> {
    if (!raw || typeof raw !== 'object') return;
    const key = (raw as JsonMap).key;
    if (typeof key !== 'string' || !INDEXNOW_KEY_RE.test(key)) return;
    await this.prisma.sorankSetting.upsert({
      where: { id: 'indexnow_key' },
      create: { id: 'indexnow_key', value: key },
      update: { value: key },
    });
  }

  private async beginIdempotency(
    key: string,
  ): Promise<{ status: number; body: JsonMap } | null> {
    const existing = await this.prisma.sorankIdempotency.findUnique({
      where: { key },
    });
    if (existing?.status === 'completed' && existing.responseBody) {
      return {
        status: existing.httpStatus ?? 200,
        body: existing.responseBody as JsonMap,
      };
    }
    if (
      existing?.status === 'processing' &&
      Date.now() - existing.updatedAt.getTime() < PROCESSING_STALE_MS
    ) {
      throw new ConflictException('Request is already being processed');
    }
    await this.prisma.sorankIdempotency.upsert({
      where: { key },
      create: { key, status: 'processing' },
      update: {
        status: 'processing',
        httpStatus: null,
        responseBody: Prisma.DbNull,
      },
    });
    return null;
  }

  private async finishIdempotency(
    key: string,
    status: number,
    body: JsonMap,
  ): Promise<void> {
    await this.prisma.sorankIdempotency.update({
      where: { key },
      data: {
        status: 'completed',
        httpStatus: status,
        responseBody: body as Prisma.InputJsonValue,
      },
    });
  }

  private async toView(row: {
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
    publishedAt: Date;
    updatedAt: Date;
    lastOperationId: string | null;
  }): Promise<SorankArticleView> {
    const override = await this.getOverride(`/blog/${row.slug}`);
    const title = override?.title ?? row.title;
    const h1 = override?.h1 ?? row.h1;
    let contentHtml = override?.content ?? row.contentHtml;
    if (override?.images?.length) {
      contentHtml = applyImageFixes(contentHtml, override.images);
    }
    const featuredImageUrl =
      override?.featured_image_url !== undefined
        ? override.featured_image_url
        : row.featuredImageUrl;
    const featuredImageAlt =
      override?.featured_image_alt !== undefined
        ? override.featured_image_alt
        : row.featuredImageAlt;
    const canonicalUrl = articlePublicUrl(row.slug);
    const publishedAt = row.publishedAt
      .toISOString()
      .replace(/\.\d{3}Z$/, '+00:00');
    const updatedAt = row.updatedAt
      .toISOString()
      .replace(/\.\d{3}Z$/, '+00:00');
    const jsonLd =
      override && 'json_ld' in override
        ? override.json_ld
        : {
            '@context': 'https://schema.org',
            '@type': 'BlogPosting',
            headline: h1,
            description: override?.meta_description ?? row.metaDescription,
            image: featuredImageUrl ? [featuredImageUrl] : undefined,
            datePublished: publishedAt,
            dateModified: updatedAt,
            inLanguage: row.language,
            mainEntityOfPage: canonicalUrl,
            author: { '@type': 'Organization', name: row.businessName },
            publisher: { '@type': 'Organization', name: row.businessName },
          };

    return {
      sorankArticleId: row.sorankArticleId,
      slug: row.slug,
      title,
      h1,
      metaDescription: override?.meta_description ?? row.metaDescription,
      contentHtml,
      featuredImageUrl: featuredImageUrl ?? null,
      featuredImageAlt: featuredImageAlt ?? null,
      language: row.language,
      businessName: row.businessName,
      publishedAt,
      updatedAt,
      lastOperationId: row.lastOperationId,
      jsonLd,
      canonicalUrl,
    };
  }
}

function asMap(value: unknown): JsonMap {
  return value && typeof value === 'object' ? (value as JsonMap) : {};
}

function stringField(map: JsonMap, key: string): string | undefined {
  const value = map[key];
  return typeof value === 'string' ? value : undefined;
}

function parseRevision(raw?: string): bigint | null {
  const value = raw?.trim();
  if (!value || !/^\d+$/.test(value)) return null;
  return BigInt(value);
}

function parseTimestamp(raw: unknown): Date | null {
  if (typeof raw !== 'string') return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

function slugify(slug: string): string {
  return slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function shortSuffix(): string {
  return Math.random().toString(36).slice(2, 6);
}

function safeEqual(a: string, b: string): boolean {
  const aBuf = createHmac('sha256', 'sorank-webhook').update(a).digest();
  const bBuf = createHmac('sha256', 'sorank-webhook').update(b).digest();
  return timingSafeEqual(aBuf, bBuf);
}
