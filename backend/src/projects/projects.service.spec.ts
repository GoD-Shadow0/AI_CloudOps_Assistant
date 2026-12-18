import { Test, TestingModule } from '@nestjs/testing';
import { ProjectsService } from './projects.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotFoundException, ForbiddenException } from '@nestjs/common';

describe('ProjectsService', () => {
  let service: ProjectsService;

  const mockProject = {
    id: 'proj1',
    name: 'Test Project',
    description: 'Test Description',
    userId: 'user1',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockPrismaService = {
    project: {
      create: jest
        .fn()
        .mockImplementation(({ data }) =>
          Promise.resolve({ id: 'proj1', ...data }),
        ),
      findMany: jest.fn().mockResolvedValue([mockProject]),
      findUnique: jest.fn().mockResolvedValue(mockProject),
      update: jest
        .fn()
        .mockImplementation(({ data }) =>
          Promise.resolve({ ...mockProject, ...data }),
        ),
      delete: jest.fn().mockResolvedValue(mockProject),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProjectsService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<ProjectsService>(ProjectsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should successfully create a project', async () => {
      const dto = { name: 'New Project' };
      const result = await service.create('user1', dto);

      expect(mockPrismaService.project.create).toHaveBeenCalledWith({
        data: { ...dto, userId: 'user1' },
      });
      expect(result).toEqual({
        id: 'proj1',
        name: 'New Project',
        userId: 'user1',
      });
    });
  });

  describe('findAll', () => {
    it('should return all projects for a user', async () => {
      const result = await service.findAll('user1');

      expect(mockPrismaService.project.findMany).toHaveBeenCalledWith({
        where: { userId: 'user1' },
        orderBy: { createdAt: 'desc' },
      });
      expect(result).toEqual([mockProject]);
    });
  });

  describe('findOne', () => {
    it('should return a project if it exists and belongs to the user', async () => {
      const result = await service.findOne('user1', 'proj1');

      expect(mockPrismaService.project.findUnique).toHaveBeenCalledWith({
        where: { id: 'proj1' },
      });
      expect(result).toEqual(mockProject);
    });

    it('should throw NotFoundException if project does not exist', async () => {
      mockPrismaService.project.findUnique.mockResolvedValueOnce(null);

      await expect(service.findOne('user1', 'invalid')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw ForbiddenException if project belongs to another user', async () => {
      await expect(service.findOne('user2', 'proj1')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('update', () => {
    it('should update a project successfully', async () => {
      const dto = { name: 'Updated' };
      const result = await service.update('user1', 'proj1', dto);

      expect(mockPrismaService.project.update).toHaveBeenCalledWith({
        where: { id: 'proj1' },
        data: dto,
      });
      expect(result.name).toEqual('Updated');
    });

    it('should throw ForbiddenException if updating another user project', async () => {
      await expect(
        service.update('user2', 'proj1', { name: 'Updated' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('remove', () => {
    it('should remove a project successfully', async () => {
      const result = await service.remove('user1', 'proj1');

      expect(mockPrismaService.project.delete).toHaveBeenCalledWith({
        where: { id: 'proj1' },
      });
      expect(result).toEqual(mockProject);
    });

    it('should throw ForbiddenException if removing another user project', async () => {
      await expect(service.remove('user2', 'proj1')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });
});
