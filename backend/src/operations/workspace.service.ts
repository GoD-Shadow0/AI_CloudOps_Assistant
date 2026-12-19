import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { AiClient, findings } from './ai-client';
import { DeploymentStatus } from '../../generated/prisma/enums';

const projection = {
  id: true,
  title: true,
  createdAt: true,
  deploymentId: true,
} as const;
const deploymentView = {
  project: { select: { id: true, name: true, description: true } },
  logFile: {
    select: {
      id: true,
      originalName: true,
      mimeType: true,
      fileSize: true,
      createdAt: true,
      analysis: {
        select: {
          id: true,
          status: true,
          error: true,
          result: true,
          createdAt: true,
          updatedAt: true,
          prediction: true,
        },
      },
    },
  },
} as const;
const forecast = z.object({
  riskScore: z.number().min(0).max(1),
  successProbability: z.number().min(0).max(1),
  category: z.enum(['LOW', 'MEDIUM', 'HIGH']),
  modelVersion: z.string().min(1),
  trainingData: z.literal('synthetic'),
});
@Injectable()
export class WorkspaceService {
  constructor(
    private db: PrismaService,
    private ai: AiClient,
  ) {}
  list(userId: string, status?: DeploymentStatus) {
    return this.db.deployment.findMany({
      where: { project: { userId }, status },
      orderBy: { createdAt: 'desc' },
      include: deploymentView,
    });
  }
  async detail(userId: string, id: string) {
    const row = await this.db.deployment.findFirst({
      where: { id, project: { userId } },
      include: deploymentView,
    });
    if (!row) throw new NotFoundException('Deployment not found');
    return row;
  }
  async prediction(userId: string, id: string) {
    const row = await this.detail(userId, id);
    const analysis = row.logFile?.analysis;
    if (analysis?.status !== 'COMPLETED')
      throw new ConflictException('Complete a log analysis first');
    if (analysis.prediction) return analysis.prediction;
    const result = findings.parse(analysis.result);
    const history = await this.db.deployment.groupBy({
      by: ['status'],
      where: {
        projectId: row.projectId,
        createdAt: { lt: row.createdAt },
        updatedAt: { lte: row.createdAt },
        status: { in: ['SUCCESS', 'FAILED'] },
      },
      _count: true,
    });
    const features = {
      previousTotal: history.reduce((n, r) => n + r._count, 0),
      previousFailed: history.find((r) => r.status === 'FAILED')?._count || 0,
      production: /^(prod|production)$/i.test(row.environment.trim()),
      errors: result.errors,
      warnings: result.warnings,
    };
    const prediction = await this.ai.json('predict', features, forecast);
    return this.db.prediction.upsert({
      where: { analysisId: analysis.id },
      create: { analysisId: analysis.id, features, ...prediction },
      update: { analysisId: analysis.id },
    });
  }
  async report(userId: string, id: string) {
    const row = await this.detail(userId, id);
    const log = row.logFile,
      analysis = log?.analysis,
      prediction = analysis?.prediction;
    if (!log || analysis?.status !== 'COMPLETED' || !prediction)
      throw new ConflictException('Complete analysis and prediction first');
    const snapshot = {
      project: row.project.name,
      description: row.project.description || '',
      deployment: row.id,
      environment: row.environment,
      status: row.status,
      filename: log.originalName,
      bytes: log.fileSize,
      analysis: findings.parse(analysis.result),
      risk: prediction.riskScore,
      success: prediction.successProbability,
      category: prediction.category,
      model: prediction.modelVersion,
      generatedAt: new Date().toISOString(),
    };
    return this.db.report.create({
      data: {
        userId,
        deploymentId: id,
        title: row.project.name + ' deployment review',
        snapshot,
      },
      select: projection,
    });
  }
  reports(userId: string) {
    return this.db.report.findMany({
      where: { userId },
      select: projection,
      orderBy: { createdAt: 'desc' },
    });
  }
  async download(userId: string, id: string) {
    const row = await this.db.report.findFirst({ where: { id, userId } });
    if (!row) throw new NotFoundException('Report not found');
    const response = await this.ai.request('report', row.snapshot);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.subarray(0, 5).equals(Buffer.from('%PDF-')))
      throw new Error('Report renderer failed');
    return bytes;
  }
  async dashboard(userId: string) {
    const where = { project: { userId } };
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    start.setUTCDate(start.getUTCDate() - 6);
    const [projects, counts, recent, logs, analyses, predictions, events] =
      await Promise.all([
        this.db.project.count({ where: { userId } }),
        this.db.deployment.groupBy({ by: ['status'], where, _count: true }),
        this.db.deployment.findMany({
          where,
          include: { project: { select: { name: true } } },
          take: 6,
          orderBy: { createdAt: 'desc' },
        }),
        this.db.logFile.findMany({
          where: { deployment: where },
          select: {
            id: true,
            originalName: true,
            deploymentId: true,
            createdAt: true,
          },
          take: 4,
          orderBy: { createdAt: 'desc' },
        }),
        this.db.aIAnalysis.findMany({
          where: { logFile: { deployment: where } },
          select: {
            id: true,
            status: true,
            updatedAt: true,
            logFile: { select: { originalName: true, deploymentId: true } },
          },
          take: 4,
          orderBy: { updatedAt: 'desc' },
        }),
        this.db.prediction.groupBy({
          by: ['category'],
          where: { analysis: { logFile: { deployment: where } } },
          _count: true,
        }),
        this.db.$queryRaw<{ day: string; success: number; failed: number }[]>`
          SELECT to_char(d."createdAt", 'YYYY-MM-DD') AS day,
            count(*) FILTER (WHERE d.status = 'SUCCESS')::int AS success,
            count(*) FILTER (WHERE d.status = 'FAILED')::int AS failed
          FROM "Deployment" d JOIN "Project" p ON p.id = d."projectId"
          WHERE p."userId" = ${userId} AND d."createdAt" >= ${start}::timestamp
          GROUP BY 1
        `,
      ]);
    const daily = Array.from({ length: 7 }, (_, i) => ({
      date: new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10),
      success: 0,
      failed: 0,
    }));
    for (const e of events) {
      const d = daily.find((day) => day.date === e.day);
      if (d) {
        d.success = e.success;
        d.failed = e.failed;
      }
    }
    const total = (status: DeploymentStatus) =>
      counts.find((c) => c.status === status)?._count || 0;
    return {
      projects,
      deployments: counts.reduce((n, r) => n + r._count, 0),
      successful: total('SUCCESS'),
      failed: total('FAILED'),
      pending: total('PENDING'),
      inProgress: total('IN_PROGRESS'),
      recent,
      logs,
      analyses,
      predictions: predictions.map((p) => ({
        category: p.category,
        count: p._count,
      })),
      daily,
    };
  }
}
