import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { ProjectsModule } from './projects/projects.module';
import { DeploymentsModule } from './deployments/deployments.module';
import { LogsModule } from './logs/logs.module';

import { OperationsModule } from './operations/operations.module';

@Module({
  imports: [
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 240 }]),
    PrismaModule,
    UsersModule,
    AuthModule,
    ProjectsModule,
    DeploymentsModule,
    LogsModule,
    OperationsModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
