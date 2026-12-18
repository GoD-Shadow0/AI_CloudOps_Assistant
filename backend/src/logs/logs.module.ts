import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TransfersController } from './transfers.controller';
import { LogsController } from './logs.controller';
import { LogsService } from './logs.service';
import { PrismaModule } from '../prisma/prisma.module';
import { StorageModule } from '../storage/storage.module';
import { DeploymentsModule } from '../deployments/deployments.module';

@Module({
  imports: [PrismaModule, StorageModule, DeploymentsModule, AuthModule],
  controllers: [LogsController, TransfersController],
  providers: [LogsService],
  exports: [LogsService],
})
export class LogsModule {}
