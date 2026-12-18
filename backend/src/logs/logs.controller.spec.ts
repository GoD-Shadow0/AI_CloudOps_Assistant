import { Test, TestingModule } from '@nestjs/testing';
import { LogsController } from './logs.controller';
import { LogsService } from './logs.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard';
import { BadRequestException } from '@nestjs/common';
import { Response } from 'express';

describe('LogsController', () => {
  let controller: LogsController;

  const mockLogsService = {
    uploadLog: jest.fn(),
    getLogMetadata: jest.fn(),
    downloadLog: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [LogsController],
      providers: [
        {
          provide: LogsService,
          useValue: mockLogsService,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<LogsController>(LogsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('uploadLog', () => {
    it('should throw BadRequestException if file is missing', async () => {
      const req = { user: { userId: 'user-1' } };
      await expect(
        controller.uploadLog(req, 'dep-1', undefined),
      ).rejects.toThrow(BadRequestException);
    });

    it('should upload a log successfully', async () => {
      const req = { user: { userId: 'user-1' } };
      const file = {
        originalname: 'test.log',
        buffer: Buffer.from('test'),
        size: 4,
        mimetype: 'text/plain',
      } as Express.Multer.File;
      const expectedResult = { id: 'log-1', deploymentId: 'dep-1' };
      mockLogsService.uploadLog.mockResolvedValue(expectedResult);

      const result = await controller.uploadLog(req, 'dep-1', file);
      expect(result).toEqual(expectedResult);
      expect(mockLogsService.uploadLog).toHaveBeenCalledWith(
        'user-1',
        'dep-1',
        file,
      );
    });
  });

  describe('getLogMetadata', () => {
    it('should return log metadata', async () => {
      const req = { user: { userId: 'user-1' } };
      const expectedResult = { id: 'log-1', deploymentId: 'dep-1' };
      mockLogsService.getLogMetadata.mockResolvedValue(expectedResult);

      const result = await controller.getLogMetadata(req, 'dep-1');
      expect(result).toEqual(expectedResult);
      expect(mockLogsService.getLogMetadata).toHaveBeenCalledWith(
        'user-1',
        'dep-1',
      );
    });
  });

  describe('downloadLog', () => {
    it('should return a StreamableFile and set headers', async () => {
      const req = { user: { userId: 'user-1' } };
      const mockBuffer = Buffer.from('test log content');
      mockLogsService.downloadLog.mockResolvedValue({
        buffer: mockBuffer,
        mimeType: 'text/plain',
        originalName: 'test.log',
      });

      const set = jest.fn();
      const res = { set } as unknown as Response;

      const result = await controller.downloadLog(req, 'dep-1', res);

      expect(set).toHaveBeenCalledWith({
        'Content-Type': 'text/plain',
        'Content-Disposition': 'attachment; filename="test.log"',
      });
      expect(result).toBeDefined();
      expect(mockLogsService.downloadLog).toHaveBeenCalledWith(
        'user-1',
        'dep-1',
      );
    });
  });
});
