import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { CreateDeploymentDto } from './dto/create-deployment.dto';

@Injectable()
export class DeploymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projectsService: ProjectsService,
  ) {}

  async create(userId: string, createDeploymentDto: CreateDeploymentDto) {
    // verify the project belongs to the user
    await this.projectsService.findOne(userId, createDeploymentDto.projectId);

    return this.prisma.deployment.create({
      data: createDeploymentDto,
    });
  }

  async updateStatus(
    userId: string,
    id: string,
    status: import('../../generated/prisma/enums').DeploymentStatus,
  ) {
    await this.findOne(userId, id);
    return this.prisma.deployment.update({ where: { id }, data: { status } });
  }

  async findAllByProject(userId: string, projectId: string) {
    // verify the project belongs to the user
    await this.projectsService.findOne(userId, projectId);

    return this.prisma.deployment.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(userId: string, id: string) {
    const deployment = await this.prisma.deployment.findUnique({
      where: { id },
      include: { project: true },
    });

    if (!deployment) {
      throw new NotFoundException(`Deployment with ID ${id} not found`);
    }

    if (deployment.project.userId !== userId) {
      throw new ForbiddenException(
        'You do not have permission to access this deployment',
      );
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { project, ...deploymentData } = deployment;
    return deploymentData;
  }
}
