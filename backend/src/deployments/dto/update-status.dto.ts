import { IsEnum } from 'class-validator';
import { DeploymentStatus } from '../../../generated/prisma/enums';
export class UpdateStatusDto {
  @IsEnum(DeploymentStatus) status: DeploymentStatus;
}
