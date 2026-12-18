import {
  Controller,
  HttpCode,
  Param,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard';
import { AnalysisService } from './analysis.service';
import type { Identity } from '../auth/identity';
@UseGuards(JwtAuthGuard)
@Controller()
export class OperationsController {
  constructor(private analyses: AnalysisService) {}
  @Post('deployments/:id/analysis')
  @HttpCode(202)
  analyze(@Request() req: Identity, @Param('id') id: string) {
    return this.analyses.enqueue(req.user.userId, id);
  }
}
