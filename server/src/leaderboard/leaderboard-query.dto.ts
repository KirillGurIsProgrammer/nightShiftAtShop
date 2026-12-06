import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

export class LeaderboardQueryDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  page = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 20;
}
