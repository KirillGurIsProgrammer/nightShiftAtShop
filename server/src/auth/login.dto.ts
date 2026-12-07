import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

function normalizeUsername(value: unknown): unknown {
  return typeof value === 'string' ? value.trim().toLowerCase() : value;
}

export class LoginDto {
  @Transform(({ value }) => normalizeUsername(value))
  @IsString()
  @MinLength(3)
  @MaxLength(20)
  @Matches(/^[\p{L}\p{N}_-]+$/u, {
    message: 'Имя может содержать буквы, цифры, дефис и подчёркивание.',
  })
  username!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password!: string;
}

export class RegisterDto extends LoginDto {}
