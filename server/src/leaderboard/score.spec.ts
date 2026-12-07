import { describe, expect, it } from '@jest/globals';
import { isScoreBetter } from './score';

describe('leaderboard score ordering', () => {
  it('uses nights first, revenue second, and correct decisions third', () => {
    const current = { nightsSurvived: 3, revenue: 10_000, correctDecisions: 8 };

    expect(
      isScoreBetter(
        { nightsSurvived: 4, revenue: 0, correctDecisions: 0 },
        current,
      ),
    ).toBe(true);
    expect(
      isScoreBetter(
        { nightsSurvived: 3, revenue: 10_001, correctDecisions: 0 },
        current,
      ),
    ).toBe(true);
    expect(
      isScoreBetter(
        { nightsSurvived: 3, revenue: 10_000, correctDecisions: 9 },
        current,
      ),
    ).toBe(true);
    expect(
      isScoreBetter(
        { nightsSurvived: 2, revenue: 99_999, correctDecisions: 99 },
        current,
      ),
    ).toBe(false);
  });
});
