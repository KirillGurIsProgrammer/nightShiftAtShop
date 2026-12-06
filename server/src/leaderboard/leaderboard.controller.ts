import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUserId } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { LeaderboardQueryDto } from './leaderboard-query.dto';
import { LeaderboardService } from './leaderboard.service';
import { ScoreDto } from './score.dto';

@Controller('leaderboard')
export class LeaderboardController {
  constructor(private readonly leaderboard: LeaderboardService) {}

  @Get()
  getPage(@Query() query: LeaderboardQueryDto) {
    return this.leaderboard.getPage(query.page, query.limit);
  }

  @Post('score')
  @UseGuards(JwtAuthGuard)
  submitScore(@CurrentUserId() userId: number, @Body() score: ScoreDto) {
    return this.leaderboard.submitScore(userId, score);
  }
}
