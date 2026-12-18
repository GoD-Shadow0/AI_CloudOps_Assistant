import { Test, TestingModule } from '@nestjs/testing';
import { DeploymentsController } from './deployments.controller';
import { DeploymentsService } from './deployments.service';
import { CreateDeploymentDto } from './dto/create-deployment.dto';

describe('DeploymentsController', () => {
  let controller: DeploymentsController;

  const mockDeploymentsService = {
    create: jest.fn(),
    findAllByProject: jest.fn(),
    findOne: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DeploymentsController],
      providers: [
        {
          provide: DeploymentsService,
          useValue: mockDeploymentsService,
        },
      ],
    }).compile();

    controller = module.get<DeploymentsController>(DeploymentsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should create a deployment', async () => {
      const createDto: CreateDeploymentDto = {
        projectId: 'project-1',
        environment: 'production',
      };
      const req = { user: { userId: 'user-1' } };
      const expectedResult = { id: 'dep-1', ...createDto, status: 'PENDING' };

      mockDeploymentsService.create.mockResolvedValue(expectedResult);

      const result = await controller.create(req, createDto);

      expect(mockDeploymentsService.create).toHaveBeenCalledWith(
        'user-1',
        createDto,
      );
      expect(result).toEqual(expectedResult);
    });
  });

  describe('findAllByProject', () => {
    it('should return deployments history', async () => {
      const req = { user: { userId: 'user-1' } };
      const expectedResult = [{ id: 'dep-1', projectId: 'project-1' }];

      mockDeploymentsService.findAllByProject.mockResolvedValue(expectedResult);

      const result = await controller.findAllByProject(req, 'project-1');

      expect(mockDeploymentsService.findAllByProject).toHaveBeenCalledWith(
        'user-1',
        'project-1',
      );
      expect(result).toEqual(expectedResult);
    });
  });

  describe('findOne', () => {
    it('should return a deployment', async () => {
      const req = { user: { userId: 'user-1' } };
      const expectedResult = { id: 'dep-1', status: 'SUCCESS' };

      mockDeploymentsService.findOne.mockResolvedValue(expectedResult);

      const result = await controller.findOne(req, 'dep-1');

      expect(mockDeploymentsService.findOne).toHaveBeenCalledWith(
        'user-1',
        'dep-1',
      );
      expect(result).toEqual(expectedResult);
    });
  });
});
