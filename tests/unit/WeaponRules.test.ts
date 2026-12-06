import { describe, expect, it } from 'vitest';
import { calculateShotPoints } from '../../src/systems/score/WeaponRules';

describe('WeaponRules', () => {
  it('rewards stopping a killer and penalizes shooting another visitor', () => {
    expect(calculateShotPoints(true)).toBe(250);
    expect(calculateShotPoints(false)).toBe(-150);
  });
});
