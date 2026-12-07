import { describe, expect, it } from 'vitest';
import { NightManager } from '../../src/systems/night/NightManager';
import { RuleManager } from '../../src/systems/night/RuleManager';

describe('Night and Rule managers', () => {
  it('creates progressively larger nights', () => {
    const night = new NightManager();
    expect(night.getNight().visitorTarget).toBe(3);
    const next = night.startNextNight();
    expect(next.night).toBe(2);
    expect(next.visitorTarget).toBe(4);
  });

  it('ends a night after crossing midnight at 06:00', () => {
    const night = new NightManager();
    expect(night.getNight().startMinutes).toBe(22 * 60);
    expect(night.getNight().endMinutes).toBe(6 * 60);

    expect(night.shouldEndByTime(22 * 60)).toBe(false);
    expect(night.shouldEndByTime(29 * 60 + 59)).toBe(false);
    expect(night.shouldEndByTime(30 * 60)).toBe(true);

    night.restoreNight(3);
    expect(night.getNightNumber()).toBe(3);
    expect(night.shouldEndByTime(30 * 60)).toBe(true);
  });

  it('adds night-specific active rules', () => {
    const rules = new RuleManager().generate(3, 1701);
    expect(rules.some((rule) => rule.category === 'documents')).toBe(true);
    expect(rules.some((rule) => rule.category === 'registration')).toBe(true);
  });
});
