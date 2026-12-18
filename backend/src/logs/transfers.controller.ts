import {
  Body,
  Controller,
  Param,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { IsIn } from 'class-validator';
import type { Identity } from '../auth/identity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard';
import { DeploymentsService } from '../deployments/deployments.service';
class TransferDto {
  @IsIn(['upload', 'download']) action: 'upload' | 'download';
}
@Controller('logs')
@UseGuards(JwtAuthGuard)
export class TransfersController {
  constructor(
    private jwt: JwtService,
    private deployments: DeploymentsService,
  ) {}
  @Post('deployment/:id/transfer')
  async grant(
    @Request() req: Identity,
    @Param('id') id: string,
    @Body() body: TransferDto,
  ) {
    await this.deployments.findOne(req.user.userId, id);
    return {
      token: await this.jwt.signAsync(
        { sub: req.user.userId, deploymentId: id, action: body.action },
        { audience: 'log-transfer', expiresIn: '90s' },
      ),
    };
  }
}
