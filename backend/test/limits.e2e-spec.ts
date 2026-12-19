import { Controller, Get, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Throttle } from '@nestjs/throttler';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { SharedThrottle } from '../src/shared-throttle';
import { randomUUID } from 'node:crypto';

@Controller('budget-test')
class BudgetController {
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Get()
  read() {
    return { ok: true };
  }
}

async function replica(shared?: PrismaService) {
  const builder = Test.createTestingModule({
    imports: [AppModule],
    controllers: [BudgetController],
  });
  if (shared) builder.overrideProvider(PrismaService).useValue(shared);
  const module = await builder.compile();
  const app = module.createNestApplication<INestApplication<App>>();
  await app.init();
  return app;
}

it('enforces one atomic request budget across two Nest replicas', async () => {
  const a = await replica();
  // PGlite's socket serves a single connection. The native stack exercises
  // independent connection pools against a real PostgreSQL server.
  const b = await replica(
    process.env.CLOUDOPS_FULL_TEST === '1' ? undefined : a.get(PrismaService),
  );
  try {
    const responses = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        request((i % 2 ? a : b).getHttpServer())
          .get('/budget-test')
          .set('X-Forwarded-For', '192.0.2.' + i),
      ),
    );
    expect(responses.filter((r) => r.status === 200)).toHaveLength(3);
    const blocked = responses.filter((r) => r.status === 429);
    expect(blocked).toHaveLength(5);
    expect(Number(blocked[0].headers['retry-after'])).toBeGreaterThan(0);
    await request(a.getHttpServer()).get('/health').expect(200);
    const first = new SharedThrottle(a.get(PrismaService));
    const second = new SharedThrottle(b.get(PrismaService));
    const key = randomUUID();
    expect((await first.increment(key, 60000, 1, 60000)).isBlocked).toBe(false);
    expect((await second.increment(key, 60000, 1, 60000)).isBlocked).toBe(true);
    await a.get(PrismaService)
      .$executeRaw`UPDATE "RateLimit" SET "expiresAt"=now()-interval '1 second' WHERE key=${key}`;
    expect((await second.increment(key, 60000, 1, 60000)).totalHits).toBe(1);
  } finally {
    await Promise.all([a.close(), b.close()]);
  }
}, 40000);
