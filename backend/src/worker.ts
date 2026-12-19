import 'dotenv/config';
import { posthog } from './instrument';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { SchedulerRegistry } from '@nestjs/schedule';
import { ObserveInstrument } from './observe';
import { WorkerModule } from './worker.module';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    instrument: ObserveInstrument,
  });
  app.enableShutdownHooks();
  // Flush buffered metrics before the process exits (bounded wait).
  process.once('SIGTERM', () => {
    void posthog?.shutdown(3000).catch(() => {});
  });
  Logger.log(
    `Cron worker ready: ${app.get(SchedulerRegistry).getCronJobs().size} scheduled jobs; no HTTP listener`,
    'Worker',
  );
}

void bootstrap().catch((error: unknown) => {
  Logger.error(error, undefined, 'Worker');
  process.exit(1);
});
