import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameLoop } from '../../src/core/GameLoop';

describe('GameLoop', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('stops scheduling frames while paused and resumes from a fresh timestamp', () => {
    let frameCallback: FrameRequestCallback | undefined;
    let nextFrameId = 1;
    const requestFrame = vi.fn((callback: FrameRequestCallback) => {
      frameCallback = callback;
      return nextFrameId++;
    });
    const cancelFrame = vi.fn();
    vi.stubGlobal('requestAnimationFrame', requestFrame);
    vi.stubGlobal('cancelAnimationFrame', cancelFrame);
    vi.stubGlobal('performance', { now: () => 1000 });

    const update = vi.fn();
    const loop = new GameLoop(update);
    loop.start();

    frameCallback?.(1016);
    expect(update).toHaveBeenCalledOnce();

    loop.pause();
    expect(cancelFrame).toHaveBeenCalledOnce();
    frameCallback?.(1032);
    expect(update).toHaveBeenCalledOnce();

    loop.resume();
    expect(requestFrame).toHaveBeenCalledTimes(3);
    frameCallback?.(1048);
    expect(update).toHaveBeenCalledTimes(2);
    expect(update.mock.calls[1]?.[0]).toBeCloseTo(0.048);

    loop.stop();
  });
});
