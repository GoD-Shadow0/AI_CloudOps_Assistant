import { ServiceUnavailableException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ThrottlerStorage } from '@nestjs/throttler';
import type { Request } from 'express';
import { isIP } from 'node:net';
import { PrismaService } from './prisma/prisma.service';

export function tracker(jwt: JwtService, request: Request) {
  // Session and transfer tokens from the same owner must share a budget.
  const token = request.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
  if (token && !/^\/(auth\/login|users)\/?$/i.test(request.path)) {
    try {
      const claims = jwt.verify<{ sub?: unknown }>(token, {
        algorithms: ['HS256'],
      });
      if (typeof claims.sub === 'string' && claims.sub)
        return 'user:' + claims.sub;
    } catch {
      // Invalid tokens still consume the anonymous budget.
    }
  }
  // Only use the edge-supplied address on Railway's public ingress. Do not
  // enable general Express trust proxy or consume an arbitrary forwarded chain.
  const domain = process.env.RAILWAY_PUBLIC_DOMAIN;
  const edge = request.headers['x-real-ip'];
  if (
    domain &&
    request.hostname === domain &&
    typeof edge === 'string' &&
    isIP(edge)
  )
    return 'ip:' + edge;
  return 'ip:' + (request.ip || request.socket.remoteAddress || 'unknown');
}

export class SharedThrottle implements ThrottlerStorage {
  private requests = 0;
  constructor(private readonly db: PrismaService) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
  ) {
    // The guard supplies a digest including the controller, handler and tracker.
    // One atomic upsert serializes competing replicas on this bucket only.
    try {
      const [row] = await this.db.$queryRaw<
        { hits: number; seconds: number }[]
      >`
        INSERT INTO "RateLimit" AS bucket ("key", hits, "expiresAt")
        VALUES (${key}, 1, statement_timestamp() + ${ttl}::int * interval '1 millisecond')
        ON CONFLICT ("key") DO UPDATE SET
          hits = CASE WHEN bucket."expiresAt" <= statement_timestamp() THEN 1
                      ELSE least(bucket.hits + 1, ${limit}::int + 1) END,
          "expiresAt" = CASE
            WHEN bucket."expiresAt" <= statement_timestamp() THEN EXCLUDED."expiresAt"
            WHEN bucket.hits = ${limit}::int THEN statement_timestamp() + ${blockDuration}::int * interval '1 millisecond'
            ELSE bucket."expiresAt" END
        RETURNING hits, greatest(1,ceil(extract(epoch FROM ("expiresAt" - statement_timestamp()))))::int AS seconds
      `;
      if (++this.requests % 64 === 0) {
        await this.db.$executeRaw`
          DELETE FROM "RateLimit" WHERE "key" IN (
            SELECT "key" FROM "RateLimit" WHERE "expiresAt" <= statement_timestamp()
            ORDER BY "expiresAt" LIMIT 256 FOR UPDATE SKIP LOCKED
          )
        `;
      }
      const blocked = row.hits > limit;
      return {
        totalHits: row.hits,
        timeToExpire: row.seconds,
        isBlocked: blocked,
        timeToBlockExpire: blocked ? row.seconds : 0,
      };
    } catch {
      throw new ServiceUnavailableException('Request quota unavailable');
    }
  }
}
