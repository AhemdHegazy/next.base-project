import { renderHook, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useNotificationSound, useNotificationSoundPref } from './useNotificationSound';

/**
 * A minimal AudioContext stub. `start()` calls are the signal that a chime
 * actually played — everything else just has to exist so the graph builds.
 */
const started = vi.fn();

function stubAudio(state: AudioContextState = 'running') {
  const gainNode = {
    connect: vi.fn(),
    gain: {
      setValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    },
  };

  class FakeAudioContext {
    state = state;
    currentTime = 0;
    destination = {};
    resume = vi.fn();
    createGain = () => gainNode;
    createOscillator = () => ({
      type: 'sine',
      frequency: { setValueAtTime: vi.fn() },
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: started,
      stop: vi.fn(),
      onended: null,
    });
  }

  vi.stubGlobal('AudioContext', FakeAudioContext);
}

/**
 * Simulate the user gesture that unlocks audio in a real browser.
 *
 * Must be dispatched AFTER the hook has rendered once: the unlock listeners
 * are attached in an effect, so a gesture fired before the first render lands
 * on nothing and audio stays locked.
 */
function userGesture() {
  act(() => {
    window.dispatchEvent(new Event('pointerdown'));
  });
}

beforeEach(() => {
  started.mockClear();
  stubAudio();
  localStorage.clear();
  // The unlock state lives at module scope, so each test needs a fresh copy.
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useNotificationSound', () => {
  it('does not play on first load, however many notifications are already there', () => {
    renderHook(() => useNotificationSound('notif-1', 3, false));
    userGesture();

    expect(started).not.toHaveBeenCalled();
  });

  it('plays when a new notification arrives and the unread count goes up', () => {
    const { rerender } = renderHook(
      ({ id, count }) => useNotificationSound(id, count, false),
      { initialProps: { id: 'notif-1', count: 1 } },
    );
    userGesture();
    expect(started).not.toHaveBeenCalled();

    rerender({ id: 'notif-2', count: 2 });

    expect(started).toHaveBeenCalled();
  });

  it('stays silent when the newest id changes because something was marked read', () => {
    const { rerender } = renderHook(
      ({ id, count }) => useNotificationSound(id, count, false),
      { initialProps: { id: 'notif-2', count: 2 } },
    );
    userGesture();

    // Reading the newest one changes the newest-unread id but lowers the count.
    rerender({ id: 'notif-1', count: 1 });

    expect(started).not.toHaveBeenCalled();
  });

  it('stays silent while muted, but still reports the arrival', () => {
    const onArrive = vi.fn();

    const { rerender } = renderHook(
      ({ id, count }) => useNotificationSound(id, count, true, onArrive),
      { initialProps: { id: 'notif-1', count: 1 } },
    );
    userGesture();
    rerender({ id: 'notif-2', count: 2 });

    expect(started).not.toHaveBeenCalled();
    // The visual cue must still fire, or a muted user learns nothing.
    expect(onArrive).toHaveBeenCalledTimes(1);
  });

  it('stays silent before the first user gesture', async () => {
    // No pointerdown / keydown: browsers block audio until the user interacts,
    // and we must not attempt a play that would be rejected and logged.
    const mod = await import('./useNotificationSound');

    const { rerender } = renderHook(
      ({ id, count }) => mod.useNotificationSound(id, count, false),
      { initialProps: { id: 'notif-1', count: 1 } },
    );
    rerender({ id: 'notif-2', count: 2 });

    expect(started).not.toHaveBeenCalled();
  });

  it('does not replay for the same notification on an unrelated re-render', () => {
    const { rerender } = renderHook(
      ({ id, count }) => useNotificationSound(id, count, false),
      { initialProps: { id: 'notif-1', count: 1 } },
    );
    userGesture();
    rerender({ id: 'notif-2', count: 2 });
    const afterArrival = started.mock.calls.length;

    rerender({ id: 'notif-2', count: 2 });

    expect(started.mock.calls.length).toBe(afterArrival);
  });
});

describe('useNotificationSoundPref', () => {
  it('defaults to unmuted', () => {
    const { result } = renderHook(() => useNotificationSoundPref());
    expect(result.current.muted).toBe(false);
  });

  it('persists the mute choice for the next visit', () => {
    const { result } = renderHook(() => useNotificationSoundPref());

    act(() => result.current.setMuted(true));

    expect(result.current.muted).toBe(true);

    const { result: reloaded } = renderHook(() => useNotificationSoundPref());
    expect(reloaded.current.muted).toBe(true);
  });

  it('survives localStorage throwing (private-mode Safari)', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });

    expect(() => renderHook(() => useNotificationSoundPref())).not.toThrow();

    spy.mockRestore();
  });
});
