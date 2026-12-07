export const BULLETS_PER_NIGHT = 2;
export const MAX_KILLER_VISITS_PER_NIGHT = 2;
export const KILLER_SHOT_BONUS_POINTS = 250;
export const WRONG_SHOT_PENALTY_POINTS = -150;
export const KILLER_APPROVAL_PENALTY_POINTS = -200;

export function calculateShotPoints(isKiller: boolean): number {
  return isKiller ? KILLER_SHOT_BONUS_POINTS : WRONG_SHOT_PENALTY_POINTS;
}
