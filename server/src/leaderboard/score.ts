export interface PlayerScore {
  nightsSurvived: number;
  revenue: number;
  correctDecisions: number;
}

export function isScoreBetter(
  candidate: PlayerScore,
  current: PlayerScore,
): boolean {
  if (candidate.nightsSurvived !== current.nightsSurvived) {
    return candidate.nightsSurvived > current.nightsSurvived;
  }
  if (candidate.revenue !== current.revenue)
    return candidate.revenue > current.revenue;
  return candidate.correctDecisions > current.correctDecisions;
}
