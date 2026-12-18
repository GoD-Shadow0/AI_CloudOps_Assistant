import { IsString, IsOptional, IsNotEmpty, MaxLength } from 'class-validator';

export class UpdateProjectDto {
  @IsString()
  @IsOptional()
  @IsNotEmpty()
  @MaxLength(140)
  name?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2400)
  description?: string;
}
