import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { PlayerScore } from './score';

@Injectable()
export class LeaderboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getPage(page: number, limit: number) {
    const skip = (page - 1) * limit;
    const [total, users] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.findMany({
        select: {
          username: true,
          nightsSurvived: true,
          revenue: true,
          correctDecisions: true,
        },
        orderBy: [
          { nightsSurvived: 'desc' },
          { revenue: 'desc' },
          { correctDecisions: 'desc' },
          { username: 'asc' },
        ],
        skip,
        take: limit,
      }),
    ]);

    return {
      page,
      limit,
      total,
      pageCount: Math.ceil(total / limit),
      entries: users.map((user, index) => ({
        rank: skip + index + 1,
        ...user,
      })),
    };
  }

  async submitScore(userId: number, score: PlayerScore) {
    const update = await this.prisma.user.updateMany({
      where: {
        id: userId,
        OR: [
          { nightsSurvived: { lt: score.nightsSurvived } },
          {
            nightsSurvived: score.nightsSurvived,
            revenue: { lt: score.revenue },
          },
          {
            nightsSurvived: score.nightsSurvived,
            revenue: score.revenue,
            correctDecisions: { lt: score.correctDecisions },
          },
        ],
      },
      data: score,
    });
    if (update.count === 0) {
      const userExists = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true },
      });
      if (!userExists) throw new NotFoundException('Аккаунт не найден.');
    }
    return { saved: update.count === 1 };
  }
}
