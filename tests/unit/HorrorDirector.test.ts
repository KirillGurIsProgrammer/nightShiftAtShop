import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../src/core/EventBus';
import { HorrorDirector, type HorrorEventPayload } from '../../src/systems/events/HorrorDirector';

describe('HorrorDirector', () => {
  it('emits at most one ambient event while its duration and cooldown are active', () => {
    const events = new EventBus();
    const director = new HorrorDirector(events, () => 0);
    const received: HorrorEventPayload[] = [];
    events.on<HorrorEventPayload>('horror.flickerLights', (payload) => received.push(payload));
    events.on<HorrorEventPayload>('horror.ambientGlitch', (payload) => received.push(payload));
    events.on<HorrorEventPayload>('horror.hudCorrupt', (payload) => received.push(payload));

    director.update(8);
    director.update(8);

    expect(received).toHaveLength(1);
    expect(received[0]?.durationSeconds).toBeGreaterThan(0);
  });

  it.each([
    ['flickerLights', 0],
    ['ambientGlitch', 0.34],
    ['hudCorrupt', 0.67],
  ] as const)('can emit horror.%s', (eventId, selectionRoll) => {
    const events = new EventBus();
    const random = vi.fn()
      .mockReturnValueOnce(selectionRoll)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0);
    const director = new HorrorDirector(events, random);
    const handler = vi.fn();
    events.on(`horror.${eventId}`, handler);

    director.update(8);

    expect(handler).toHaveBeenCalledOnce();
    expect(handler.mock.calls[0]?.[0]).toMatchObject({ durationSeconds: expect.any(Number) });
  });

  it('arms a focus trap on focus entry and triggers it on return to the room', () => {
    const events = new EventBus();
    const director = new HorrorDirector(events, () => 0);
    const phases: Array<HorrorEventPayload['phase']> = [];
    events.on<HorrorEventPayload>('horror.focusTrap', ({ phase }) => phases.push(phase));

    director.setFocusTarget('computer');
    director.setFocusTarget('world');

    expect(phases).toEqual(['armed', 'triggered']);
  });

  it('arms the noticeboard trap only after tension has built while reading', () => {
    const events = new EventBus();
    const director = new HorrorDirector(events, () => 0);
    const phases: Array<HorrorEventPayload['phase']> = [];
    events.on<HorrorEventPayload>('horror.focusTrap', ({ phase }) => phases.push(phase));

    director.setFocusTarget('bulletin-board');
    expect(phases).toEqual([]);

    director.update(11);
    expect(phases).toEqual(['armed']);

    director.setFocusTarget('world');
    expect(phases).toEqual(['armed', 'triggered']);
  });

  it('does not arm another focus trap during its cooldown', () => {
    const events = new EventBus();
    const director = new HorrorDirector(events, vi.fn(() => 0));
    const phases: Array<HorrorEventPayload['phase']> = [];
    events.on<HorrorEventPayload>('horror.focusTrap', ({ phase }) => phases.push(phase));

    director.setFocusTarget('computer');
    director.setFocusTarget('world');
    director.update(1.5);
    director.setFocusTarget('bulletin-board');

    expect(phases).toEqual(['armed', 'triggered']);
  });

  it('ignores invalid and non-positive frame deltas', () => {
    const events = new EventBus();
    const director = new HorrorDirector(events, () => 0);
    const handler = vi.fn();
    events.on<HorrorEventPayload>('horror.flickerLights', handler);

    director.update(Number.NaN);
    director.update(-1);
    director.update(0);

    expect(handler).not.toHaveBeenCalled();
  });
});
