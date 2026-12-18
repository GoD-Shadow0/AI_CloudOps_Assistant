import { IsString, IsNotEmpty, MaxLength } from 'class-validator';

export class CreateDeploymentDto {
  @IsString()
  @IsNotEmpty()
  projectId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(140)
  environment: string;
}
