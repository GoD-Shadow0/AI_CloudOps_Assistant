import { Test, TestingModule } from '@nestjs/testing';
import { LogsService } from './logs.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { DeploymentsService } from '../deployments/deployments.service';
import {
  ConflictException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';

describe('LogsService', () => {
  let service: LogsService;

  const mockPrismaService = {
    logFile: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
  };

  const mockStorageService = {
    uploadPrefix: 'r2/fixture/',
    upload: jest.fn<Promise<void>, [string, Buffer]>(),
    download: jest.fn(),
    delete: jest.fn(),
  };

  const mockDeploymentsService = {
    findOne: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LogsService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: StorageService, useValue: mockStorageService },
        { provide: DeploymentsService, useValue: mockDeploymentsService },
      ],
    }).compile();

    service = module.get<LogsService>(LogsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('uploadLog', () => {
    const file = {
      originalname: 'test.log',
      buffer: Buffer.from('test content'),
      size: 12,
      mimetype: 'text/plain',
    } as Express.Multer.File;

    it('should upload a log successfully', async () => {
      mockDeploymentsService.findOne.mockResolvedValue({
        id: 'dep-1',
        projectId: 'proj-1',
      });
      mockPrismaService.logFile.findUnique.mockResolvedValue(null);
      mockStorageService.upload.mockResolvedValue(undefined);

      const createdLog = { id: 'log-1', deploymentId: 'dep-1' };
      mockPrismaService.logFile.create.mockResolvedValue(createdLog);

      const result = await service.uploadLog('user-1', 'dep-1', file);

      expect(result).toEqual(createdLog);
      expect(mockDeploymentsService.findOne).toHaveBeenCalledWith(
        'user-1',
        'dep-1',
      );
      expect(mockStorageService.upload).toHaveBeenCalled();
      const key = mockStorageService.upload.mock.calls[0][0];
      expect(key).toMatch(
        /^r2\/fixture\/projects\/proj-1\/deployments\/dep-1\//,
      );
      expect(mockPrismaService.logFile.create.mock.calls[0]).toMatchObject([
        { data: { storageKey: key } },
      ]);
      expect(mockPrismaService.logFile.create).toHaveBeenCalled();
    });

    it('should throw ConflictException if a log already exists', async () => {
      mockDeploymentsService.findOne.mockResolvedValue({
        id: 'dep-1',
        projectId: 'proj-1',
      });
      mockPrismaService.logFile.findUnique.mockResolvedValue({ id: 'log-1' });

      await expect(service.uploadLog('user-1', 'dep-1', file)).rejects.toThrow(
        ConflictException,
      );
      expect(mockStorageService.upload).not.toHaveBeenCalled();
    });

    it('should cleanup storage and rethrow if db creation fails', async () => {
      mockDeploymentsService.findOne.mockResolvedValue({
        id: 'dep-1',
        projectId: 'proj-1',
      });
      mockPrismaService.logFile.findUnique.mockResolvedValue(null);
      mockStorageService.upload.mockResolvedValue(undefined);

      const error = new Error('DB Error');
      mockPrismaService.logFile.create.mockRejectedValue(error);
      mockStorageService.delete.mockResolvedValue(undefined);

      await expect(service.uploadLog('user-1', 'dep-1', file)).rejects.toThrow(
        error,
      );
      expect(mockStorageService.delete).toHaveBeenCalled();
    });

    it('should bubble up ForbiddenException from DeploymentsService', async () => {
      mockDeploymentsService.findOne.mockRejectedValue(
        new ForbiddenException(),
      );
      await expect(service.uploadLog('user-1', 'dep-1', file)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('getLogMetadata', () => {
    it('should return log metadata', async () => {
      mockDeploymentsService.findOne.mockResolvedValue({ id: 'dep-1' });
      const log = { id: 'log-1', deploymentId: 'dep-1' };
      mockPrismaService.logFile.findUnique.mockResolvedValue(log);

      const result = await service.getLogMetadata('user-1', 'dep-1');
      expect(result).toEqual(log);
    });

    it('should throw NotFoundException if log does not exist', async () => {
      mockDeploymentsService.findOne.mockResolvedValue({ id: 'dep-1' });
      mockPrismaService.logFile.findUnique.mockResolvedValue(null);

      await expect(service.getLogMetadata('user-1', 'dep-1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('downloadLog', () => {
    it('should return log content and metadata', async () => {
      mockDeploymentsService.findOne.mockResolvedValue({ id: 'dep-1' });
      const log = {
        id: 'log-1',
        storageKey: 'key/1.log',
        mimeType: 'text/plain',
        originalName: '1.log',
      };
      mockPrismaService.logFile.findUnique.mockResolvedValue(log);

      const buffer = Buffer.from('test');
      mockStorageService.download.mockResolvedValue(buffer);

      const result = await service.downloadLog('user-1', 'dep-1');
      expect(result).toEqual({
        buffer,
        mimeType: 'text/plain',
        originalName: '1.log',
      });
      expect(mockStorageService.download).toHaveBeenCalledWith('key/1.log');
    });
  });
});
