import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { DeploymentsService } from '../deployments/deployments.service';
import * as crypto from 'crypto';
import { logMime } from './log-file';
import * as path from 'path';

// Local types in case Multer types are missing
type MulterFile = Express.Multer.File;

@Injectable()
export class LogsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly deploymentsService: DeploymentsService,
  ) {}

  async uploadLog(userId: string, deploymentId: string, file: MulterFile) {
    // 1. Verify deployment ownership
    const deployment = await this.deploymentsService.findOne(
      userId,
      deploymentId,
    );

    // 2. Check if a log already exists for this deployment
    const existingLog = await this.prisma.logFile.findUnique({
      where: { deploymentId },
    });

    if (existingLog) {
      throw new ConflictException(
        'A log file already exists for this deployment',
      );
    }

    // 3. Generate a safe unique storage key
    const mimeType = logMime(file);
    const extension = path.extname(file.originalname) || '.log';
    const uuid = crypto.randomUUID();
    const storageKey = `${this.storageService.uploadPrefix ?? ''}projects/${deployment.projectId}/deployments/${deploymentId}/log-${uuid}${extension}`;

    // 4. Write the file using StorageService
    await this.storageService.upload(storageKey, file.buffer);

    try {
      // 5. Create the LogFile database record
      const logFile = await this.prisma.logFile.create({
        data: {
          deploymentId,
          originalName: file.originalname,
          storageKey,
          fileSize: file.size,
          mimeType,
        },
      });
      return logFile;
    } catch (error) {
      // 6. Compensating cleanup
      await this.storageService.delete(storageKey);
      if ((error as { code?: string }).code === 'P2002')
        throw new ConflictException(
          'A log file already exists for this deployment',
        );
      throw error;
    }
  }

  async getLogMetadata(userId: string, deploymentId: string) {
    // 1. Verify deployment ownership
    await this.deploymentsService.findOne(userId, deploymentId);

    const logFile = await this.prisma.logFile.findUnique({
      where: { deploymentId },
    });

    if (!logFile) {
      throw new NotFoundException(
        `Log file for deployment ${deploymentId} not found`,
      );
    }

    return logFile;
  }

  async downloadLog(userId: string, deploymentId: string) {
    // Verify ownership and get metadata
    const logFile = await this.getLogMetadata(userId, deploymentId);

    // Retrieve content through StorageService
    const buffer = await this.storageService.download(logFile.storageKey);

    return {
      buffer,
      mimeType: logFile.mimeType,
      originalName: logFile.originalName,
    };
  }
}
