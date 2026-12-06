import { describe, expect, it } from 'vitest';
import { SaveManager, type SaveDocument } from '../../src/persistence/SaveManager';

function createSave(overrides: Partial<SaveDocument> = {}): SaveDocument {
  return {
    version: 2,
    seed: 1,
    night: 4,
    shiftMinutes: 0,
    money: 2000,
    npcStates: [],
    storyFlags: [],
    journal: [],
    settings: {},
    savedAt: '',
    ...overrides,
  };
}

describe('save score migration', () => {
  it('initializes lifetime leaderboard stats when upgrading an existing save', () => {
    const migrated = new SaveManager().migrateSave(createSave({
      nightStats: { correct: 7 },
    }));

    expect(migrated.version).toBe(4);
    expect(migrated.nightsSurvived).toBe(3);
    expect(migrated.totalRevenue).toBe(0);
    expect(migrated.totalCorrectDecisions).toBe(7);
    expect(migrated.totalScore).toBe(0);
    expect(migrated.ammoRemaining).toBe(2);
  });

  it('preserves leaderboard stats in a current save', () => {
    const save = createSave({
      version: 4,
      nightsSurvived: 4,
      totalRevenue: 1200,
      totalCorrectDecisions: 15,
      totalScore: 400,
      ammoRemaining: 1,
    });

    expect(new SaveManager().migrateSave(save)).toBe(save);
  });
});
