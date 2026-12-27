import { Test } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SorankService } from './sorank.service';

const SECRET = 'test-sorank-secret-value-32chars!!';

describe('SorankService', () => {
  let service: SorankService;
  let prisma: PrismaService;
  const originalFetch = global.fetch;

  beforeAll(async () => {
    process.env.SORANK_WEBHOOK_SECRET = SECRET;
    process.env.SORANK_PUBLIC_BASE_URL = 'https://lastberth.com';
    process.env.FRONTEND_URL = 'http://localhost:3010';
    const module = await Test.createTestingModule({
      providers: [SorankService, PrismaService],
    }).compile();
    service = module.get(SorankService);
    prisma = module.get(PrismaService);
    await prisma.$connect();
  });

  beforeEach(async () => {
    global.fetch = jest.fn(
      async () => new Response('missing', { status: 404 }),
    ) as typeof fetch;
    await prisma.sorankIdempotency.deleteMany();
    await prisma.sorankPageOverride.deleteMany();
    await prisma.sorankArticle.deleteMany();
    await prisma.sorankSetting.deleteMany();
  });

  afterAll(async () => {
    global.fetch = originalFetch;
    await prisma.sorankIdempotency.deleteMany();
    await prisma.sorankPageOverride.deleteMany();
    await prisma.sorankArticle.deleteMany();
    await prisma.sorankSetting.deleteMany();
    await prisma.$disconnect();
  });

  function articlePayload(overrides: Record<string, unknown> = {}) {
    return {
      event: 'article.published',
      delivery_id: 'del-1',
      timestamp: '2026-01-31T10:00:00Z',
      business: { name: 'LastBerth', website: 'https://lastberth.com' },
      article: {
        id: 'sorank-1',
        title: 'How to find confirmed tickets',
        slug: 'sorank-confirmed-tickets',
        meta_description: 'A practical guide.',
        content: '<h2>Intro</h2><p>Body text</p>',
        featured_image: {
          url: 'https://cdn.example.com/hero.jpg',
          alt: 'Hero',
          placement: 'hero',
        },
        images: [],
        homepage_screenshot: null,
        language: 'en-US',
        ...overrides,
      },
    };
  }

  async function post(
    body: Record<string, unknown>,
    headers: Record<string, string> = {},
  ) {
    return service.handleWebhook({
      authorization: headers.authorization ?? `Bearer ${SECRET}`,
      contentType: headers.contentType ?? 'application/json',
      idempotencyKey: headers.idempotencyKey,
      revisionHeader: headers.revision,
      rawBody: JSON.stringify(body),
    });
  }

  it('rejects a wrong or missing secret', async () => {
    await expect(
      post(articlePayload(), { authorization: 'Bearer wrong' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      service.handleWebhook({
        contentType: 'application/json',
        rawBody: JSON.stringify({ event: 'webhook.test' }),
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('webhook.test creates no article and returns the exact JSON', async () => {
    const result = await post({
      event: 'webhook.test',
      timestamp: '2026-01-31T10:00:00Z',
      indexnow: { key: 'abcd1234', key_file_path: '/abcd1234.txt' },
    });
    expect(result).toEqual({
      status: 200,
      body: {
        sorank_webhook_version: 2,
        capabilities: [
          'article.published',
          'article.updated',
          'article.audit_fix',
        ],
      },
    });
    expect(await prisma.sorankArticle.count()).toBe(0);
    expect(await service.getIndexNowKey()).toBe('abcd1234');
  });

  it('article.published creates the article and returns article_url', async () => {
    const result = await post(articlePayload(), {
      idempotencyKey: 'pub-1',
      revision: '1',
    });
    expect(result.status).toBe(201);
    expect(result.body.article_url).toBe(
      'https://lastberth.com/blog/sorank-confirmed-tickets',
    );
    const stored = await prisma.sorankArticle.findUnique({
      where: { sorankArticleId: 'sorank-1' },
    });
    expect(stored?.publishedAt.toISOString()).toBe('2026-01-31T10:00:00.000Z');
    expect(stored?.updatedAt.toISOString()).toBe(
      stored?.publishedAt.toISOString(),
    );
  });

  it('accepts a microsecond Sorank revision that does not fit in a 32-bit integer', async () => {
    const result = await post(articlePayload(), {
      idempotencyKey: 'pub-micro',
      revision: '1798179559843671',
    });
    expect(result.status).toBe(201);
    const stored = await prisma.sorankArticle.findUnique({
      where: { sorankArticleId: 'sorank-1' },
    });
    expect(stored?.revision).toBe(1798179559843671n);
  });

  it('a second article.published with the same id does not duplicate and keeps published_at', async () => {
    await post(articlePayload(), { idempotencyKey: 'pub-1', revision: '1' });
    const first = await prisma.sorankArticle.findUnique({
      where: { sorankArticleId: 'sorank-1' },
    });
    const result = await post(articlePayload({ title: 'Updated title' }), {
      idempotencyKey: 'pub-2',
      revision: '2',
    });
    expect(result.status).toBe(200);
    expect(await prisma.sorankArticle.count()).toBe(1);
    const second = await prisma.sorankArticle.findUnique({
      where: { sorankArticleId: 'sorank-1' },
    });
    expect(second?.publishedAt.toISOString()).toBe(
      first?.publishedAt.toISOString(),
    );
    expect(second?.title).toBe('Updated title');
  });

  it('article.updated replaces content, keeps URL and published_at, and moves updated_at', async () => {
    await post(articlePayload(), { idempotencyKey: 'pub-1', revision: '1' });
    const before = await prisma.sorankArticle.findUnique({
      where: { sorankArticleId: 'sorank-1' },
    });
    await new Promise((r) => setTimeout(r, 20));
    const result = await post(
      {
        ...articlePayload({
          title: 'New title',
          content: '<p>New body</p>',
          slug: 'should-not-change',
        }),
        event: 'article.updated',
      },
      { idempotencyKey: 'upd-1', revision: '2' },
    );
    expect(result.body.status).toBe('updated');
    expect(result.body.article_url).toBe(
      'https://lastberth.com/blog/sorank-confirmed-tickets',
    );
    const after = await prisma.sorankArticle.findUnique({
      where: { sorankArticleId: 'sorank-1' },
    });
    expect(after?.slug).toBe('sorank-confirmed-tickets');
    expect(after?.contentHtml).toContain('New body');
    expect(after?.publishedAt.toISOString()).toBe(
      before?.publishedAt.toISOString(),
    );
    expect(after!.updatedAt.getTime()).toBeGreaterThan(
      before!.updatedAt.getTime(),
    );
  });

  it('article.updated for an unknown id returns 404', async () => {
    await expect(
      post(
        { ...articlePayload(), event: 'article.updated' },
        { idempotencyKey: 'upd-missing', revision: '1' },
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(await prisma.sorankArticle.count()).toBe(0);
  });

  it('a repeated Idempotency-Key is not applied twice and does not move updated_at', async () => {
    await post(articlePayload(), { idempotencyKey: 'pub-1', revision: '1' });
    await post(
      {
        ...articlePayload({ content: '<p>Once</p>' }),
        event: 'article.updated',
      },
      { idempotencyKey: 'upd-same', revision: '2' },
    );
    const once = await prisma.sorankArticle.findUnique({
      where: { sorankArticleId: 'sorank-1' },
    });
    const replay = await post(
      {
        ...articlePayload({ content: '<p>Twice</p>' }),
        event: 'article.updated',
      },
      { idempotencyKey: 'upd-same', revision: '3' },
    );
    const twice = await prisma.sorankArticle.findUnique({
      where: { sorankArticleId: 'sorank-1' },
    });
    expect(replay.body).toEqual(expect.objectContaining({ status: 'updated' }));
    expect(twice?.contentHtml).toContain('Once');
    expect(twice?.updatedAt.toISOString()).toBe(once?.updatedAt.toISOString());
  });

  it('a retry after a failed attempt is processed again', async () => {
    await expect(
      post(
        { ...articlePayload(), event: 'article.updated' },
        { idempotencyKey: 'retry-1', revision: '1' },
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    const created = await post(articlePayload(), {
      idempotencyKey: 'retry-1',
      revision: '1',
    });
    expect(created.status).toBe(201);
  });

  it('an older revision is ignored', async () => {
    await post(articlePayload(), { idempotencyKey: 'pub-1', revision: '5' });
    await post(
      {
        ...articlePayload({ content: '<p>Newer</p>' }),
        event: 'article.updated',
      },
      { idempotencyKey: 'upd-new', revision: '6' },
    );
    await post(
      {
        ...articlePayload({ content: '<p>Older</p>' }),
        event: 'article.updated',
      },
      { idempotencyKey: 'upd-old', revision: '4' },
    );
    const stored = await prisma.sorankArticle.findUnique({
      where: { sorankArticleId: 'sorank-1' },
    });
    expect(stored?.contentHtml).toContain('Newer');
  });

  it('accepts featured_image null', async () => {
    const result = await post(articlePayload({ featured_image: null }), {
      idempotencyKey: 'pub-null',
      revision: '1',
    });
    expect(result.status).toBe(201);
    const stored = await prisma.sorankArticle.findUnique({
      where: { sorankArticleId: 'sorank-1' },
    });
    expect(stored?.featuredImageUrl).toBeNull();
  });

  it('article.audit_fix changes title, meta, image alt and JSON-LD of a page Sorank did not publish', async () => {
    global.fetch = jest.fn(
      async () => new Response('ok', { status: 200 }),
    ) as typeof fetch;
    const result = await post(
      {
        event: 'article.audit_fix',
        timestamp: '2026-02-01T00:00:00Z',
        page: { url: 'https://www.lastberth.com/about?x=1', slug: 'about' },
        changes: {
          title: 'About LastBerth fixed',
          meta_description: 'Fixed description',
          images: [
            {
              src: 'https://lastberth.com/hero.jpg',
              alt: 'Fixed alt',
              placement: 'body',
            },
          ],
          json_ld: { '@type': 'AboutPage', name: 'Fixed' },
        },
      },
      { idempotencyKey: 'fix-about' },
    );
    expect(result.status).toBe(200);
    const override = await service.getOverride('/about');
    expect(override?.title).toBe('About LastBerth fixed');
    expect(override?.meta_description).toBe('Fixed description');
    expect(override?.images?.[0]?.alt).toBe('Fixed alt');
    expect(override?.json_ld).toEqual({ '@type': 'AboutPage', name: 'Fixed' });
  });

  it('article.audit_fix applies only the fields present', async () => {
    global.fetch = jest.fn(
      async () => new Response('ok', { status: 200 }),
    ) as typeof fetch;
    await post(
      {
        event: 'article.audit_fix',
        page: { url: 'https://lastberth.com/contact' },
        changes: { title: 'Only title' },
      },
      { idempotencyKey: 'fix-partial' },
    );
    const override = await service.getOverride('/contact');
    expect(override).toEqual({ title: 'Only title' });
  });

  it('article.audit_fix with content stores only the body replacement', async () => {
    await post(articlePayload(), { idempotencyKey: 'pub-1', revision: '1' });
    await post(
      {
        event: 'article.audit_fix',
        page: {
          url: 'https://lastberth.com/blog/sorank-confirmed-tickets',
          slug: 'sorank-confirmed-tickets',
        },
        changes: { content: '<p>Rewritten body</p><script>alert(1)</script>' },
      },
      { idempotencyKey: 'fix-content' },
    );
    const view = await service.getArticleBySlug('sorank-confirmed-tickets');
    expect(view?.contentHtml).toContain('Rewritten body');
    expect(view?.contentHtml).not.toContain('script');
    expect(view?.h1).toBe('How to find confirmed tickets');
  });

  it('article.audit_fix for an unknown URL returns 404 and creates nothing', async () => {
    await expect(
      post(
        {
          event: 'article.audit_fix',
          page: { url: 'https://lastberth.com/no-such-page' },
          changes: { title: 'Nope' },
        },
        { idempotencyKey: 'fix-missing' },
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(await prisma.sorankPageOverride.count()).toBe(0);
  });

  it('a repeated article.audit_fix Idempotency-Key is not applied twice', async () => {
    global.fetch = jest.fn(
      async () => new Response('ok', { status: 200 }),
    ) as typeof fetch;
    await post(
      {
        event: 'article.audit_fix',
        page: { url: 'https://lastberth.com/about' },
        changes: { title: 'First' },
      },
      { idempotencyKey: 'fix-repeat' },
    );
    await post(
      {
        event: 'article.audit_fix',
        page: { url: 'https://lastberth.com/about' },
        changes: { title: 'Second' },
      },
      { idempotencyKey: 'fix-repeat' },
    );
    const override = await service.getOverride('/about');
    expect(override?.title).toBe('First');
  });

  it('rejects unknown events', async () => {
    await expect(
      post({ event: 'article.deleted' }, { idempotencyKey: 'x' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns 409 while the same key is processing', async () => {
    await prisma.sorankIdempotency.create({
      data: { key: 'busy', status: 'processing' },
    });
    await expect(
      post(articlePayload(), { idempotencyKey: 'busy', revision: '1' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
