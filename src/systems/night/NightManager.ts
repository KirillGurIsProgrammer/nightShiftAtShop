export interface NightReport {
  night: number;
  visitors: number;
  served: number;
  refused: number;
  correctDecisions: number;
  wrongDecisions: number;
  impostorsPresent: number;
  impostorsCaught: number;
  impostorsMissed: number;
  innocentWronglyRefused: number;
  revenue: number;
  expenses: number;
  profit: number;
  unusualEvents: number;
}

export interface NightDefinition {
  night: number;
  startMinutes: number;
  endMinutes: number;
  visitorTarget: number;
  unusualEvents: number;
}

export const SHIFT_START_MINUTES = 22 * 60;
export const SHIFT_END_MINUTES = 6 * 60;
export const MINUTES_PER_DAY = 24 * 60;

export class NightManager {
  private current: NightDefinition;
  private endRequested = false;
  private report: NightReport | null = null;

  constructor(night = 1) {
    this.current = this.createNight(night);
  }

  createNight(night: number): NightDefinition {
    return {
      night,
      startMinutes: SHIFT_START_MINUTES,
      endMinutes: SHIFT_END_MINUTES,
      visitorTarget: 3 + Math.min(night - 1, 5),
      unusualEvents: night >= 3 ? 1 : 0,
    };
  }

  getNight(): NightDefinition { return this.current; }
  getNightNumber(): number { return this.current.night; }

  restoreNight(night: number): void {
    this.current = this.createNight(night);
    this.endRequested = false;
    this.report = null;
  }

  requestEnd(): boolean {
    this.endRequested = true;
    return true;
  }

  isEndRequested(): boolean { return this.endRequested; }

  resetEndRequest(): void { this.endRequested = false; }

  startNextNight(): NightDefinition {
    this.current = this.createNight(this.current.night + 1);
    this.endRequested = false;
    this.report = null;
    return this.current;
  }

  setReport(report: NightReport): void { this.report = report; }
  getReport(): NightReport | null { return this.report; }

  shouldEndByTime(shiftMinutes: number): boolean {
    const endMinutes = this.current.endMinutes < this.current.startMinutes
      ? this.current.endMinutes + MINUTES_PER_DAY
      : this.current.endMinutes;
    return shiftMinutes >= endMinutes;
  }
}
