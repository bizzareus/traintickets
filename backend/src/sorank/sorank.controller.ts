import {
  Controller,
  Delete,
  Get,
  Headers,
  HttpException,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request, Response } from 'express';
import { SorankService } from './sorank.service';

@Controller('api/sorank')
@SkipThrottle({ global: true })
export class SorankController {
  constructor(private readonly sorank: SorankService) {}

  @Post('webhook')
  async webhook(
    @Req() req: RawBodyRequest<Request>,
    @Res() res: Response,
    @Headers('authorization') authorization?: string,
    @Headers('content-type') contentType?: string,
    @Headers('idempotency-key') idempotencyKey?: string,
    @Headers('x-sorank-article-revision') revision?: string,
  ) {
    const rawBody = req.rawBody?.toString('utf8') ?? '';
    if (Buffer.byteLength(rawBody) > 5 * 1024 * 1024) {
      return res.status(413).json({ error: 'Payload too large' });
    }
    try {
      const result = await this.sorank.handleWebhook({
        authorization,
        contentType,
        idempotencyKey,
        revisionHeader: revision,
        rawBody,
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.status(result.status).json(result.body);
    } catch (error) {
      if (error instanceof HttpException) {
        const status = error.getStatus();
        const payload = error.getResponse();
        const message =
          typeof payload === 'string'
            ? payload
            : ((payload as { message?: string }).message ?? 'Request failed');
        return res.status(status).json({ error: message });
      }
      return res.status(500).json({ error: 'Webhook processing failed' });
    }
  }

  @Get('articles')
  async list() {
    return { articles: await this.sorank.listArticles() };
  }

  @Get('articles/:slug')
  async bySlug(@Param('slug') slug: string, @Res() res: Response) {
    const article = await this.sorank.getArticleBySlug(slug);
    if (!article) return res.status(404).json({ error: 'Not found' });
    return res.json(article);
  }

  @Get('override')
  async override(@Query('path') path: string, @Res() res: Response) {
    const override = path ? await this.sorank.getOverride(path) : null;
    if (!override) return res.status(404).json({ error: 'Not found' });
    return res.json(override);
  }

  @Get('indexnow-key')
  async indexNow(@Res() res: Response) {
    const key = await this.sorank.getIndexNowKey();
    if (!key) return res.status(404).json({ error: 'Not found' });
    return res.json({ key });
  }

  @Delete('articles/:sorankId')
  async remove(
    @Param('sorankId') sorankId: string,
    @Headers('authorization') authorization: string | undefined,
    @Res() res: Response,
  ) {
    this.sorank.authorize(authorization);
    const deleted = await this.sorank.deleteArticleBySorankId(sorankId);
    if (!deleted) return res.status(404).json({ error: 'Not found' });
    return res.json({ deleted: true });
  }
}
