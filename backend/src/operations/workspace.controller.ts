import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Request,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { IsString, Length } from 'class-validator';
import { z } from 'zod';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard';
import { AiClient } from './ai-client';
import type { Identity } from '../auth/identity';
import { WorkspaceService } from './workspace.service';
import { WorkspacePages } from './workspace-pages';
import { DeploymentStatus } from '../../generated/prisma/enums';
class DocumentDto {
  @IsString() @Length(1, 140) title: string;
  @IsString() @Length(1, 60000) text: string;
}
class QuestionDto {
  @IsString() @Length(2, 1200) question: string;
}
@UseGuards(JwtAuthGuard)
@Controller()
export class WorkspaceController {
  constructor(
    private workspace: WorkspaceService,
    private pages: WorkspacePages,
    private ai: AiClient,
  ) {}
  @Get('workspace')
  page(@Request() r: Identity, @Query() query: Record<string, unknown>) {
    return this.pages.load(r.user.userId, query);
  }
  @Get('dashboard') dashboard(@Request() r: Identity) {
    return this.workspace.dashboard(r.user.userId);
  }
  @Get('deployments') list(
    @Request() r: Identity,
    @Query('status') status?: DeploymentStatus,
  ) {
    if (status && !Object.values(DeploymentStatus).includes(status))
      throw new BadRequestException('Invalid status');
    return this.workspace.list(r.user.userId, status);
  }
  @Get('deployments/:id/workspace') detail(
    @Request() r: Identity,
    @Param('id') id: string,
  ) {
    return this.workspace.detail(r.user.userId, id);
  }
  @Post('deployments/:id/prediction') predict(
    @Request() r: Identity,
    @Param('id') id: string,
  ) {
    return this.workspace.prediction(r.user.userId, id);
  }
  @Post('deployments/:id/reports') report(
    @Request() r: Identity,
    @Param('id') id: string,
  ) {
    return this.workspace.report(r.user.userId, id);
  }
  @Get('reports') reports(@Request() r: Identity) {
    return this.workspace.reports(r.user.userId);
  }
  @Get('reports/:id/download') async download(
    @Request() r: Identity,
    @Param('id') id: string,
  ) {
    return new StreamableFile(
      await this.workspace.download(r.user.userId, id),
      {
        type: 'application/pdf',
        disposition: 'attachment; filename="deployment-review.pdf"',
      },
    );
  }
  @Post('documents') documents(
    @Request() r: Identity,
    @Body() body: DocumentDto,
  ) {
    return this.ai.json(
      'documents',
      { ...body, owner: r.user.userId },
      z.object({
        title: z.string(),
        revision: z.string(),
        chunks: z.number().int().positive(),
      }),
    );
  }
  @Post('chat') chat(@Request() r: Identity, @Body() body: QuestionDto) {
    return this.ai.json(
      'chat',
      { ...body, owner: r.user.userId },
      z.object({
        answer: z.string(),
        supported: z.boolean(),
        mode: z.enum(['demo', 'openrouter']),
        embedding: z.enum(['lexical', 'semantic']),
        sources: z.array(
          z.object({
            title: z.string(),
            revision: z.string(),
            chunk: z.number(),
            text: z.string(),
            score: z.number(),
            source: z.number().int().positive(),
          }),
        ),
      }),
    );
  }
}
