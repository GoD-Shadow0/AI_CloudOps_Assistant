import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { tap } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { AiClient } from './ai-client';

// The database inserts cleanup rows in the same transaction as the cascading delete.
@Injectable()
export class CleanupService
  implements OnApplicationBootstrap, OnModuleDestroy, NestInterceptor
{
  constructor(
    private db: PrismaService,
    private storage: StorageService,
    private ai: AiClient,
  ) {}
  private active?: Promise<void>;
  private timer?: NodeJS.Timeout;
  private readonly logger = new Logger(CleanupService.name);
  onApplicationBootstrap() {
    this.wake();
    this.timer = setInterval(() => this.wake(), 15 * 60 * 1000);
    this.timer.unref();
  }
  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.active;
  }
  intercept(context: ExecutionContext, next: CallHandler) {
    if (
      context.switchToHttp().getRequest<{ method: string }>().method !==
      'DELETE'
    )
      return next.handle();
    return next.handle().pipe(tap(() => this.wake()));
  }
  private wake() {
    if (!this.active)
      this.active = this.drain()
        .catch(() => this.logger.error('Storage cleanup deferred'))
        .finally(() => {
          this.active = undefined;
        });
  }
  private async drain() {
    for (;;) {
      const [row] = await this.db.$queryRaw<{ key: string; kind: string }[]>`
        SELECT "key", "kind" FROM "PendingDeletion"
        WHERE "retryAt" <= CURRENT_TIMESTAMP ORDER BY "retryAt" LIMIT 1
      `;
      if (!row) return;
      const where = { key: row.key, kind: row.kind };
      try {
        if (row.kind === 'log') await this.storage.delete(row.key);
        else if (row.kind === 'documents')
          await this.ai.request('forget', { owner: row.key });
        else throw new Error('Unknown cleanup type');
        await this.db.pendingDeletion.deleteMany({ where });
      } catch {
        await this.db.$executeRaw`
          UPDATE "PendingDeletion" SET "retryAt" = CURRENT_TIMESTAMP + INTERVAL '15 minutes'
          WHERE "kind" = ${row.kind} AND "key" = ${row.key}
        `;
      }
    }
  }
}
