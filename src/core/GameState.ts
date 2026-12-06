import { MINUTES_PER_DAY, SHIFT_END_MINUTES, SHIFT_START_MINUTES } from '../systems/night/NightManager';

const SHIFT_END_ABSOLUTE_MINUTES = MINUTES_PER_DAY + SHIFT_END_MINUTES;

export interface ShiftState {
  night: number;
  money: number;
  shiftMinutes: number;
  activeActivity: string;
}

export class GameState {
  readonly shift: ShiftState = {
    night: 1,
    money: 0,
    shiftMinutes: SHIFT_START_MINUTES,
    activeActivity: 'Ожидание посетителя',
  };

  advanceTime(realDeltaSeconds: number): void {
    this.shift.shiftMinutes = Math.min(
      SHIFT_END_ABSOLUTE_MINUTES,
      this.shift.shiftMinutes + realDeltaSeconds * 0.35,
    );
  }

  setActivity(activity: string): void {
    this.shift.activeActivity = activity;
  }
}
