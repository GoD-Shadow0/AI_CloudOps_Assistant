import { Test, TestingModule } from '@nestjs/testing';
import { DeploymentsService } from './deployments.service';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { NotFoundException, ForbiddenException } from '@nestjs/common';
import { CreateDeploymentDto } from './dto/create-deployment.dto';

describe('DeploymentsService', () => {
  let service: DeploymentsService;

  const mockPrismaService = {
    deployment: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
  };

  const mockProjectsService = {
    findOne: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DeploymentsService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
        {
          provide: ProjectsService,
          useValue: mockProjectsService,
        },
      ],
    }).compile();

    service = module.get<DeploymentsService>(DeploymentsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create a deployment if user owns project', async () => {
      const createDto: CreateDeploymentDto = {
        projectId: 'project-1',
        environment: 'production',
      };
      const userId = 'user-1';

      mockProjectsService.findOne.mockResolvedValue({
        id: 'project-1',
        userId: 'user-1',
      });
      mockPrismaService.deployment.create.mockResolvedValue({
        id: 'dep-1',
        ...createDto,
      });

      const result = await service.create(userId, createDto);

      expect(mockProjectsService.findOne).toHaveBeenCalledWith(
        userId,
        createDto.projectId,
      );
      expect(mockPrismaService.deployment.create).toHaveBeenCalledWith({
        data: createDto,
      });
      expect(result.id).toBe('dep-1');
    });

    it('should throw if project not found or forbidden', async () => {
      const createDto: CreateDeploymentDto = {
        projectId: 'project-1',
        environment: 'production',
      };
      const userId = 'user-1';

      mockProjectsService.findOne.mockRejectedValue(new ForbiddenException());

      await expect(service.create(userId, createDto)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('findAllByProject', () => {
    it('should return deployments if user owns project', async () => {
      const userId = 'user-1';
      const projectId = 'project-1';

      mockProjectsService.findOne.mockResolvedValue({ id: projectId, userId });
      mockPrismaService.deployment.findMany.mockResolvedValue([
        { id: 'dep-1' },
      ]);

      const result = await service.findAllByProject(userId, projectId);

      expect(mockProjectsService.findOne).toHaveBeenCalledWith(
        userId,
        projectId,
      );
      expect(mockPrismaService.deployment.findMany).toHaveBeenCalledWith({
        where: { projectId },
        orderBy: { createdAt: 'desc' },
      });
      expect(result.length).toBe(1);
    });

    it('should throw ForbiddenException if project ownership fails', async () => {
      const userId = 'user-1';
      const projectId = 'project-1';

      mockProjectsService.findOne.mockRejectedValue(new ForbiddenException());

      await expect(service.findAllByProject(userId, projectId)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('findOne', () => {
    it('should return deployment if user owns associated project', async () => {
      const userId = 'user-1';
      const deploymentId = 'dep-1';
      const deployment = {
        id: deploymentId,
        projectId: 'project-1',
        project: { userId: 'user-1' },
      };

      mockPrismaService.deployment.findUnique.mockResolvedValue(deployment);

      const result = await service.findOne(userId, deploymentId);

      expect(mockPrismaService.deployment.findUnique).toHaveBeenCalledWith({
        where: { id: deploymentId },
        include: { project: true },
      });
      expect(result.id).toBe(deploymentId);
      expect(result).not.toHaveProperty('project'); // Should strip project
    });

    it('should throw NotFoundException if deployment does not exist', async () => {
      mockPrismaService.deployment.findUnique.mockResolvedValue(null);

      await expect(service.findOne('user-1', 'dep-1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw ForbiddenException if user does not own project', async () => {
      const deployment = {
        id: 'dep-1',
        project: { userId: 'other-user' },
      };

      mockPrismaService.deployment.findUnique.mockResolvedValue(deployment);

      await expect(service.findOne('user-1', 'dep-1')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });
});
