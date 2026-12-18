import {
  IsEmail,
  IsNotEmpty,
  MinLength,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateUserDto {
  @IsString()
  @MaxLength(140)
  @IsNotEmpty()
  name: string;

  @IsEmail()
  email: string;

  @IsString()
  @MaxLength(72)
  @MinLength(6)
  password: string;
}
