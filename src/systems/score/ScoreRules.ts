export const CORRECT_DECISION_POINTS = 100;
export const WRONG_DECISION_POINTS = -100;
export const START_VALUE = 100;
export const SECOND_COST = 2;
export const FIX_NIGHT_COST = 50;

export function calculateDecisionPoints(isCorrect: boolean): number {
  return isCorrect ? CORRECT_DECISION_POINTS : WRONG_DECISION_POINTS;
}

export function calculateServicePoints(elapsedSeconds: number): number {
  const secondCount = Number.isFinite(elapsedSeconds)
    ? Math.max(0, Math.floor(elapsedSeconds))
    : 0;
  return Math.max(0, START_VALUE - SECOND_COST * secondCount);
}
