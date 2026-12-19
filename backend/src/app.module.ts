import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { SharedThrottle, tracker } from './shared-throttle';
import { PrismaService } from './prisma/prisma.service';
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
    ThrottlerModule.forRootAsync({
      imports: [PrismaModule, AuthModule],
      inject: [PrismaService, JwtService],
      useFactory: (db: PrismaService, jwt: JwtService) => ({
        throttlers: [{ ttl: 60000, limit: 240 }],
        getTracker: (req) => tracker(jwt, req as Request),
        storage: new SharedThrottle(db),
      }),
    }),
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
