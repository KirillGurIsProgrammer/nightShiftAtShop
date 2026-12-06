import { IsInt, Max, Min } from 'class-validator';

export class ScoreDto {
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  nightsSurvived!: number;

  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  revenue!: number;

  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  correctDecisions!: number;
}
