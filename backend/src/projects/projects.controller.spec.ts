import { Test, TestingModule } from '@nestjs/testing';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';

describe('ProjectsController', () => {
  let controller: ProjectsController;

  const mockProject = {
    id: 'proj1',
    name: 'Test Project',
    description: 'Test Description',
    userId: 'user1',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockProjectsService = {
    create: jest.fn((userId: string, dto: CreateProjectDto) =>
      Promise.resolve({
        id: 'proj1',
        ...dto,
        userId,
      }),
    ),

    findAll: jest.fn(() => Promise.resolve([mockProject])),

    findOne: jest.fn(() => Promise.resolve(mockProject)),

    update: jest.fn((userId, id, dto) =>
      Promise.resolve({
        ...mockProject,
        ...dto,
      }),
    ),

    remove: jest.fn(() => Promise.resolve(mockProject)),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProjectsController],
      providers: [
        {
          provide: ProjectsService,
          useValue: mockProjectsService,
        },
      ],
    }).compile();

    controller = module.get<ProjectsController>(ProjectsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should create a new project', async () => {
      const dto: CreateProjectDto = {
        name: 'New Project',
        description: 'Desc',
      };

      const req = {
        user: {
          userId: 'user1',
        },
      };

      const result = await controller.create(req, dto);

      expect(mockProjectsService.create).toHaveBeenCalledWith('user1', dto);

      expect(result).toEqual({
        id: 'proj1',
        ...dto,
        userId: 'user1',
      });
    });
  });

  describe('findAll', () => {
    it('should return an array of projects', async () => {
      const req = {
        user: {
          userId: 'user1',
        },
      };

      const result = await controller.findAll(req);

      expect(mockProjectsService.findAll).toHaveBeenCalledWith('user1');

      expect(result).toEqual([mockProject]);
    });
  });

  describe('findOne', () => {
    it('should return a single project', async () => {
      const req = {
        user: {
          userId: 'user1',
        },
      };

      const result = await controller.findOne(req, 'proj1');

      expect(mockProjectsService.findOne).toHaveBeenCalledWith(
        'user1',
        'proj1',
      );

      expect(result).toEqual(mockProject);
    });
  });

  describe('update', () => {
    it('should update a project', async () => {
      const dto: UpdateProjectDto = {
        name: 'Updated Project',
      };

      const req = {
        user: {
          userId: 'user1',
        },
      };

      const result = await controller.update(req, 'proj1', dto);

      expect(mockProjectsService.update).toHaveBeenCalledWith(
        'user1',
        'proj1',
        dto,
      );

      expect(result.name).toEqual('Updated Project');
    });
  });

  describe('remove', () => {
    it('should remove a project', async () => {
      const req = {
        user: {
          userId: 'user1',
        },
      };

      const result = await controller.remove(req, 'proj1');

      expect(mockProjectsService.remove).toHaveBeenCalledWith('user1', 'proj1');

      expect(result).toEqual(mockProject);
    });
  });
});
