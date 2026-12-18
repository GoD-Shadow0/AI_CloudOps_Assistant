import {
  HttpException,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LogsService } from '../logs/logs.service';
import { AiClient, findings } from './ai-client';
import { StorageService } from '../storage/storage.service';

@Injectable()
export class AnalysisService implements OnModuleInit, OnModuleDestroy {
  constructor(
    private db: PrismaService,
    private logs: LogsService,
    private ai: AiClient,
    private storage: StorageService,
  ) {}
  private timer?: NodeJS.Timeout;
  private active?: Promise<void>;
  private requested = false;
  private stopping = false;
  private readonly logger = new Logger(AnalysisService.name);
  onModuleInit() {
    this.wake();
    this.timer = setInterval(() => this.wake(), 15 * 60 * 1000);
    this.timer.unref();
  }
  async onModuleDestroy() {
    this.stopping = true;
    clearInterval(this.timer);
    await this.active;
  }
  private wake() {
    if (this.stopping) return;
    if (this.active) {
      this.requested = true;
      return;
    }
    this.requested = false;
    this.active = this.drain()
      .catch(() => this.logger.error('Analysis queue unavailable'))
      .finally(() => {
        this.active = undefined;
        if (this.requested) this.wake();
      });
  }
  private async drain() {
    while (await this.processNext()) {
      /* Process each available job before sleeping. */
    }
  }
  async enqueue(userId: string, deploymentId: string) {
    const log = await this.logs.getLogMetadata(userId, deploymentId);
    const row = await this.db.aIAnalysis.upsert({
      where: { logFileId: log.id },
      create: { logFileId: log.id },
      update: { logFileId: log.id },
    });
    if (row.status === 'FAILED') {
      await this.db.aIAnalysis.updateMany({
        where: { id: row.id, status: 'FAILED' },
        data: { status: 'PENDING', error: null, attempts: 0 },
      });
    }
    this.wake();
    return this.db.aIAnalysis.findUniqueOrThrow({
      where: { id: row.id },
      select: { id: true, status: true },
    });
  }
  private async processNext() {
    const eligible = {
      OR: [
        { status: 'PENDING' as const },
        { status: 'PROCESSING' as const, leaseUntil: { lt: new Date() } },
      ],
    };
    const row = await this.db.aIAnalysis.findFirst({
      where: eligible,
      orderBy: { createdAt: 'asc' },
      include: { logFile: true },
    });
    if (!row) return false;
    const lease = randomUUID();
    const claimed = await this.db.aIAnalysis.updateMany({
      where: { id: row.id, ...eligible },
      data: {
        status: 'PROCESSING',
        lease,
        leaseUntil: new Date(Date.now() + 120000),
        attempts: { increment: 1 },
      },
    });
    if (!claimed.count) return true;
    const where = { id: row.id, lease };
    try {
      if (row.attempts >= 3) throw new Error('Interrupted repeatedly');
      const bytes = await this.storage.download(row.logFile.storageKey);
      const result = await this.ai.json(
        'analyze',
        { log: bytes.toString('utf8') },
        findings,
      );
      await this.db.aIAnalysis.updateMany({
        where,
        data: {
          status: 'COMPLETED',
          lease: null,
          leaseUntil: null,
          result,
          error: null,
        },
      });
    } catch (error) {
      const message =
        error instanceof HttpException
          ? error.message
          : 'Analysis interrupted or log unavailable';
      await this.db.aIAnalysis.updateMany({
        where,
        data: {
          status: 'FAILED',
          lease: null,
          leaseUntil: null,
          error: message,
        },
      });
    }
    return true;
  }
}
