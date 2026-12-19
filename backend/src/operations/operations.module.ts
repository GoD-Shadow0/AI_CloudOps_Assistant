import { APP_INTERCEPTOR } from '@nestjs/core';
import { CleanupService } from './cleanup.service';
import { WorkspaceController } from './workspace.controller';
import { WorkspaceService } from './workspace.service';
import { WorkspacePages } from './workspace-pages';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { StorageModule } from '../storage/storage.module';
import { LogsModule } from '../logs/logs.module';
import { AiClient } from './ai-client';
import { AnalysisService } from './analysis.service';
import { OperationsController } from './operations.controller';
@Module({
  imports: [PrismaModule, StorageModule, LogsModule],
  controllers: [OperationsController, WorkspaceController],
  providers: [
    AiClient,
    AnalysisService,
    WorkspaceService,
    WorkspacePages,
    CleanupService,
    { provide: APP_INTERCEPTOR, useExisting: CleanupService },
  ],
})
export class OperationsModule {}
