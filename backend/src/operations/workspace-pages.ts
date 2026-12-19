import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { z } from 'zod';
import { DeploymentStatus } from '../../generated/prisma/enums';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspaceService } from './workspace.service';

const params = z
  .object({
    view: z.enum([
      'overview',
      'projects',
      'deployments',
      'logs',
      'analysis',
      'predictions',
      'reports',
      'settings',
      'chat',
    ]),
    id: z
      .string()
      .regex(/^[\w-]{1,128}$/)
      .optional(),
    q: z.string().trim().max(120).default(''),
    status: z.nativeEnum(DeploymentStatus).optional(),
    page: z
      .string()
      .regex(/^[1-9]\d{0,6}$/)
      .default('1')
      .transform(Number),
    limit: z.enum(['10', '20', '50']).default('10').transform(Number),
  })
  .strict();

type Query = z.output<typeof params>;
const orderBy = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];

@Injectable()
export class WorkspacePages {
  constructor(
    private db: PrismaService,
    private workspace: WorkspaceService,
  ) {}

  async load(userId: string, input: unknown) {
    const parsed = params.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException('Invalid workspace filters');
    const [user, result] = await Promise.all([
      this.db.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, name: true },
      }),
      this.content(userId, parsed.data),
    ]);
    if (!user) throw new UnauthorizedException();
    return {
      user,
      projects: [],
      deployments: [],
      reports: [],
      total: 0,
      ...result,
    };
  }

  private async content(
    userId: string,
    { view, id, q, status, page, limit }: Query,
  ) {
    const range = { skip: (page - 1) * limit, take: limit, orderBy };
    // Prisma uses LIKE for contains. Treat user-entered wildcards literally.
    const match = {
      contains: q.replace(/[\\%_]/g, '\\$&'),
      mode: 'insensitive' as const,
    };
    if (view === 'settings' || view === 'chat') return {};
    if (view === 'overview') {
      const [dashboard, deployments] = await Promise.all([
        this.workspace.dashboard(userId),
        this.db.deployment.findMany({
          where: { project: { userId }, status: 'FAILED' },
          orderBy,
          take: 3,
          select: {
            id: true,
            status: true,
            environment: true,
            createdAt: true,
            project: { select: { name: true } },
          },
        }),
      ]);
      return { dashboard, deployments };
    }
    if (view === 'reports') {
      const where = { userId, title: q ? match : undefined };
      const [total, reports] = await Promise.all([
        this.db.report.count({ where }),
        this.db.report.findMany({
          where,
          ...range,
          select: {
            id: true,
            title: true,
            createdAt: true,
            deploymentId: true,
          },
        }),
      ]);
      return { total, reports };
    }
    if (view === 'projects' && !id) {
      const where = { userId, name: q ? match : undefined };
      const [total, projects] = await Promise.all([
        this.db.project.count({ where }),
        this.db.project.findMany({
          where,
          ...range,
          select: {
            id: true,
            name: true,
            description: true,
            createdAt: true,
            _count: { select: { deployments: true } },
          },
        }),
      ]);
      return { total, projects };
    }
    if (id && view !== 'projects') {
      return { deployments: [await this.workspace.detail(userId, id)] };
    }
    const where: Prisma.DeploymentWhereInput = {
      project: { userId },
      projectId: id,
      status,
      ...(q && {
        OR: [
          { id: match },
          { environment: match },
          { project: { name: match } },
          { logFile: { originalName: match } },
        ],
      }),
      ...(view === 'logs' && { logFile: { isNot: null } }),
      ...(view === 'analysis' && { logFile: { analysis: { isNot: null } } }),
      ...(view === 'predictions' && {
        logFile: { analysis: { prediction: { isNot: null } } },
      }),
    };
    const [total, deployments, projects] = await Promise.all([
      this.db.deployment.count({ where }),
      this.db.deployment.findMany({
        where,
        ...range,
        select: {
          id: true,
          projectId: true,
          createdAt: true,
          environment: true,
          status: true,
          project: { select: { id: true, name: true } },
          logFile: {
            select: {
              originalName: true,
              fileSize: true,
              createdAt: true,
              analysis: {
                select: {
                  status: true,
                  prediction: { select: { riskScore: true } },
                },
              },
            },
          },
        },
      }),
      id
        ? this.db.project.findMany({
            where: { userId, id },
            select: {
              id: true,
              name: true,
              description: true,
              createdAt: true,
            },
          })
        : [],
    ]);
    return { total, deployments, projects };
  }
}
