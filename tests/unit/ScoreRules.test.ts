import { describe, expect, it } from 'vitest';
import { calculateDecisionPoints, calculateServicePoints } from '../../src/systems/score/ScoreRules';

describe('score rules', () => {
  it('adds points for correct decisions and removes points for wrong decisions', () => {
    expect(calculateDecisionPoints(true)).toBe(100);
    expect(calculateDecisionPoints(false)).toBe(-100);
  });

  it('reduces service points by two per full second and never goes below zero', () => {
    expect(calculateServicePoints(0)).toBe(100);
    expect(calculateServicePoints(3.9)).toBe(94);
    expect(calculateServicePoints(100)).toBe(0);
    expect(calculateServicePoints(Number.NaN)).toBe(100);
  });
});
