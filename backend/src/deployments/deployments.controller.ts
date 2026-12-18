import type { Identity } from '../auth/identity';
import { UpdateStatusDto } from './dto/update-status.dto';
import {
  Controller,
  Get,
  Patch,
  Post,
  Body,
  Param,
  UseGuards,
  Request,
} from '@nestjs/common';
import { DeploymentsService } from './deployments.service';
import { CreateDeploymentDto } from './dto/create-deployment.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('deployments')
export class DeploymentsController {
  constructor(private readonly deploymentsService: DeploymentsService) {}

  @Post()
  create(
    @Request() req: Identity,
    @Body() createDeploymentDto: CreateDeploymentDto,
  ) {
    return this.deploymentsService.create(req.user.userId, createDeploymentDto);
  }

  @Patch(':id/status')
  updateStatus(
    @Request() req: Identity,
    @Param('id') id: string,
    @Body() dto: UpdateStatusDto,
  ) {
    return this.deploymentsService.updateStatus(
      req.user.userId,
      id,
      dto.status,
    );
  }

  @Get('project/:projectId')
  findAllByProject(
    @Request() req: Identity,
    @Param('projectId') projectId: string,
  ) {
    return this.deploymentsService.findAllByProject(req.user.userId, projectId);
  }

  @Get(':id')
  findOne(@Request() req: Identity, @Param('id') id: string) {
    return this.deploymentsService.findOne(req.user.userId, id);
  }
}
