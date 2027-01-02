import { Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RouteCachingTableStore } from '../route-cache/route-caching-table.store';
import { canonicalStation } from './station-hubs';
import { DynamoDbSeatCacheService } from './dynamodb-seat-cache.service';
import type { AlternatePathLeg } from './booking-v2.service';
import type { RouteCacheRecord } from '../route-cache/route-cache.store';

/**
 * Trimmed best-train payload — only what the homepage best-seat card renders.
 * We deliberately do NOT store the full BestTrainSearchResult (ranked list,
 * per-class options, debug logs) to keep rows small at millions-of-routes scale.
 * `found: false` is an explicit "computed, but no confirmed train" marker so the
 * request path can distinguish a computed miss from an un-cached route.
 */
export type CachedBestTrain =
  | {
      found: true;
      train: {
        trainNumber: string;
        trainName: string | null;
        departureTime: string | null;
        arrivalTime: string | null;
      };
      /** The confirmed booking path (legs) for the top candidate. */
      legs: AlternatePathLeg[];
      /** Station code -> display name for every code used in `legs`. */
      stationNames: Record<string, string>;
      totalFare: number | null;
      isComplete: boolean;
      rankReason: string;
    }
  | { found: false };

/**
 * Cache key for the best-train-per-route lookup — the single source of truth for
 * the key. from/to are canonicalized to their city hub (see canonicalStation), so
 * every sibling station in a city shares one entry: a cached NDLS->MMCT result
 * also serves DEE->BDTS, NZM->BCT, etc. Returns null when the date can't be
 * normalized so callers treat it as an un-cacheable/un-lookable input.
 */
export function bestTrainsCacheKey(
  from: string,
  to: string,
  normalizedDate: string | null,
): string | null {
  const f = canonicalStation(from);
  const t = canonicalStation(to);
  if (!f || !t || !normalizedDate) return null;
  return `best-trains:v2:${f}:${t}:${normalizedDate}`;
}

/**
 * Best-train route cache — caches best-train entries in DynamoDB with PostgreSQL fallback.
 */
@Injectable()
export class BestTrainsRouteCache extends RouteCachingTableStore<CachedBestTrain> {
  constructor(
    prisma: PrismaService,
    @Optional() private readonly dynamoDb?: DynamoDbSeatCacheService,
  ) {
    super(prisma);
  }

  /** Override set to save in DynamoDB (primary) with non-blocking PostgreSQL backup */
  override async set(
    key: string,
    value: CachedBestTrain,
    ttlMs: number,
  ): Promise<void> {
    if (this.dynamoDb?.isAvailable) {
      const parts = key.split(':');
      // Format: best-trains:v2:FROM:TO:DATE
      if (parts.length >= 5) {
        try {
          const ttlSeconds = Math.max(60, Math.floor(ttlMs / 1000));
          await this.dynamoDb.saveBestTrain(
            parts[2],
            parts[3],
            parts[4],
            value as unknown as Record<string, unknown>,
            ttlSeconds,
          );
          void super.set(key, value, ttlMs).catch((e: unknown) => {
            this.logger.warn(
              `Failed backing up best train to PostgreSQL: ${e instanceof Error ? e.message : String(e)}`,
            );
          });
          return;
        } catch (e) {
          this.logger.warn(
            `Failed saving best train to DynamoDB: ${e instanceof Error ? e.message : String(e)}`,
          );
        }
      }
    }

    await super.set(key, value, ttlMs);
  }

  /** Override setMany to save in DynamoDB (primary) and PostgreSQL */
  override async setMany(
    items: Array<{ key: string; value: CachedBestTrain }>,
    ttlMs: number,
  ): Promise<void> {
    if (this.dynamoDb?.isAvailable) {
      const ttlSeconds = Math.max(60, Math.floor(ttlMs / 1000));
      for (const item of items) {
        try {
          const parts = item.key.split(':');
          if (parts.length >= 5) {
            await this.dynamoDb.saveBestTrain(
              parts[2],
              parts[3],
              parts[4],
              item.value as unknown as Record<string, unknown>,
              ttlSeconds,
            );
          }
        } catch {
          // best-effort
        }
      }
    }

    await super.setMany(items, ttlMs);
  }

  /**
   * Read from DynamoDB (L1 + ap-south-1) when available. Only fall back to
   * PostgreSQL if DynamoDB is disabled or errored — never on a clean miss.
   */
  override async getRecord(
    key: string,
  ): Promise<RouteCacheRecord<CachedBestTrain> | null> {
    if (this.dynamoDb?.isAvailable) {
      const parts = key.split(':');
      if (parts.length >= 5) {
        const lookup = await this.dynamoDb.lookupBestTrain(
          parts[2],
          parts[3],
          parts[4],
        );
        if (lookup.status === 'hit') {
          return {
            value: lookup.value.value as CachedBestTrain,
            cachedAt: lookup.value.cachedAt,
            expiresAt: lookup.value.expiresAt,
          };
        }
        if (lookup.status === 'miss') {
          return null;
        }
      }
    }

    return super.getRecord(key);
  }
}
