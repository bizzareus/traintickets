import 'dotenv/config';
import { posthog } from './instrument';

import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { ObserveInstrument } from './observe';
import { METRIC } from './common/metric-names';

async function bootstrap() {
  // rawBody is required by the Razorpay webhook signature check.
  // bodyParser is set to false so we can configure a 50MB limit for ticket PDF uploads.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    instrument: ObserveInstrument,
    rawBody: true,
    bodyParser: false,
  });
  app.useBodyParser('json', { limit: '50mb' });
  app.useBodyParser('urlencoded', { limit: '50mb', extended: true });
  app.enableShutdownHooks();
  if (posthog) {
    // Flush buffered metrics before the process exits (bounded wait).
    process.once('SIGTERM', () => {
      void posthog?.shutdown(3000).catch(() => {});
    });
    // Request count + duration for every handled request, by route pattern.
    app.use(
      (
        req: { method: string; baseUrl?: string; route?: { path?: unknown } },
        res: {
          statusCode: number;
          once: (event: 'finish' | 'close', cb: () => void) => void;
        },
        next: () => void,
      ) => {
        const startedAt = performance.now();
        let recorded = false;
        const record = () => {
          if (recorded) return;
          recorded = true;
          const routePath =
            typeof req.route?.path === 'string' ? req.route.path : null;
          const attributes = {
            method: req.method,
            route: routePath ? `${req.baseUrl ?? ''}${routePath}` : 'unmatched',
            status_class: `${Math.floor(res.statusCode / 100)}xx`,
          };
          posthog?.metrics.count(METRIC.HTTP_REQUESTS, 1, { attributes });
          posthog?.metrics.histogram(
            METRIC.HTTP_REQUEST_DURATION,
            performance.now() - startedAt,
            { unit: 'ms', attributes },
          );
        };
        res.once('finish', record);
        res.once('close', record);
        next();
      },
    );
  }
  app
    .getHttpAdapter()
    .getInstance()
    .set('trust proxy', 'loopback, linklocal, uniquelocal');
  const isAllowedOrigin = (origin: string | undefined): boolean => {
    if (!origin) return true; // Direct non-browser requests / healthchecks
    return (
      /^https:\/\/([a-zA-Z0-9-]+\.)*lastberth\.com$/.test(origin) ||
      /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
    );
  };

  // Required so the @Cookies() decorator on admin endpoints can read
  // the httpOnly `admin_session` cookie set by /api/chart-time-ingestion/verify.
  app.use(cookieParser());

  app.enableCors({
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Blocked by CORS policy'));
      }
    },
    credentials: true,
  });
  await app.listen(process.env.PORT ?? 3009);
}
void bootstrap();
