import type { Identity } from '../auth/identity';
import {
  Controller,
  Post,
  Get,
  Param,
  UseGuards,
  Request,
  UseInterceptors,
  UploadedFile,
  Res,
  StreamableFile,
  BadRequestException,
} from '@nestjs/common';
import { LogsService } from './logs.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard';
import { FileInterceptor } from '@nestjs/platform-express';
import { MAX_LOG_BYTES } from './log-file';
import { Response } from 'express';

type MulterFile = Express.Multer.File;

@UseGuards(JwtAuthGuard)
@Controller('logs')
export class LogsController {
  constructor(private readonly logsService: LogsService) {}

  @Post('deployment/:deploymentId')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_LOG_BYTES + 1, fields: 0, parts: 2 },
    }),
  )
  async uploadLog(
    @Request() req: Identity,
    @Param('deploymentId') deploymentId: string,
    @UploadedFile()
    file: MulterFile | undefined,
  ) {
    if (!file) {
      throw new BadRequestException('File is required');
    }
    return this.logsService.uploadLog(req.user.userId, deploymentId, file);
  }

  @Get('deployment/:deploymentId')
  async getLogMetadata(
    @Request() req: Identity,
    @Param('deploymentId') deploymentId: string,
  ) {
    return this.logsService.getLogMetadata(req.user.userId, deploymentId);
  }

  @Get('deployment/:deploymentId/download')
  async downloadLog(
    @Request() req: Identity,
    @Param('deploymentId') deploymentId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { buffer, mimeType, originalName } =
      await this.logsService.downloadLog(req.user.userId, deploymentId);

    res.set({
      'Content-Type': mimeType,
      'Content-Disposition': `attachment; filename="${originalName.replace(/[^\w. -]/g, '_').slice(0, 160)}"`,
    });

    return new StreamableFile(buffer);
  }
}
