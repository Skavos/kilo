import { useCallback, useEffect, useRef, useState } from 'react';
import type { RunningRest } from '../types/domain';
import {
  hasSounded,
  isAudioAsleep,
  playRestEndPing,
  scheduleRestSignal,
  unlockAudio,
  type ScheduledSignal,
} from '../services/audio';
import { vibrateRestEnd } from '../services/haptics';
import { clearRestNotification, notifyRestEndedInBackground } from '../services/notifications';

/** Later than this the signal says nothing any more: whoever looks at Kilo sees that the rest is over */
const TOO_LATE_MS = 5000;

export interface RestTimerState {
  isRunning: boolean;
  totalSec: number;
  remainingSec: number;
  justFinished: boolean;
}

export interface UseRestTimerOptions {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  notificationsEnabled: boolean;
  /** Who is up when the rest ends. Asked only then: it may have changed during the rest */
  nextExercise?: string;
}

export function useRestTimer(options: UseRestTimerOptions) {
  const [running, setRunning] = useState<RunningRest | null>(null);
  const [state, setState] = useState<RestTimerState>({
    isRunning: false,
    totalSec: 0,
    remainingSec: 0,
    justFinished: false,
  });

  const endTimeRef = useRef<number | null>(null);
  const totalSecRef = useRef<number>(0);
  const firedCompletionRef = useRef<boolean>(false);
  const pulseTimeoutRef = useRef<number | null>(null);

  const optionsRef = useRef(options);
  optionsRef.current = options;

  /** Countdown + end signal, planned ahead on the audio clock (see services/audio). */
  const signalRef = useRef<ScheduledSignal | null>(null);
  const clearSignal = useCallback(() => {
    signalRef.current?.cancel();
    signalRef.current = null;
  }, []);
  const planSignal = useCallback(
    (secondsUntilEnd: number) => {
      clearSignal();
      if (optionsRef.current.soundEnabled) signalRef.current = scheduleRestSignal(secondsUntilEnd);
    },
    [clearSignal]
  );

  const dropTimeoutRef = useRef<number | null>(null);
  /** A signal the phone does not let through now must not ring later, in the middle of the next set */
  const pingNow = useCallback(() => {
    const ping = playRestEndPing();
    signalRef.current = ping;
    if (dropTimeoutRef.current) window.clearTimeout(dropTimeoutRef.current);
    dropTimeoutRef.current = window.setTimeout(() => {
      if (ping && signalRef.current === ping && !hasSounded(ping)) clearSignal();
    }, TOO_LATE_MS);
  }, [clearSignal]);

  const triggerCompletionEffects = useCallback(() => {
    if (optionsRef.current.soundEnabled) {
      // Already sounded from the plan? Then nothing more – otherwise (audio was not running,
      // or the plan was delayed by the system) play it now and drop the stale plan.
      const planned = signalRef.current;
      if (!planned || !hasSounded(planned)) {
        planned?.cancel();
        pingNow();
      }
    }
    if (optionsRef.current.hapticsEnabled) {
      vibrateRestEnd();
    }
    if (optionsRef.current.notificationsEnabled) {
      void notifyRestEndedInBackground(optionsRef.current.nextExercise);
    }

    if (pulseTimeoutRef.current) {
      window.clearTimeout(pulseTimeoutRef.current);
    }
    pulseTimeoutRef.current = window.setTimeout(() => {
      setState((prev) => ({ ...prev, justFinished: false }));
    }, 3800);
  }, [pingNow]);

  useEffect(() => {
    const tick = () => {
      if (endTimeRef.current === null) return;
      const diffMs = endTimeRef.current - Date.now();
      const rem = Math.max(0, Math.ceil(diffMs / 1000));

      if (rem <= 0) {
        endTimeRef.current = null;
        if (!firedCompletionRef.current) {
          firedCompletionRef.current = true;
          setRunning(null);
          setState({
            isRunning: false,
            totalSec: totalSecRef.current,
            remainingSec: 0,
            justFinished: diffMs >= -TOO_LATE_MS,
          });
          // The phone had Kilo asleep and it is opened again long after: it says so without a sound
          if (diffMs < -TOO_LATE_MS && document.visibilityState === 'visible') clearSignal();
          else triggerCompletionEffects();
        }
      } else {
        setState((prev) => {
          if (prev.remainingSec === rem && prev.isRunning) return prev;
          return {
            ...prev,
            isRunning: true,
            remainingSec: rem,
            totalSec: totalSecRef.current,
            justFinished: false,
          };
        });
      }
    };

    const interval = window.setInterval(tick, 200);
    const onVisibility = () => {
      tick();
      if (document.visibilityState === 'visible') void clearRestNotification();
    };
    document.addEventListener('visibilitychange', onVisibility);
    // Opened again during a rest the sound needs a touch before it may run. Any touch will do: planned again it comes
    // on time even if the phone is locked right after
    const onTouch = () => {
      if (endTimeRef.current === null || !optionsRef.current.soundEnabled || !isAudioAsleep()) return;
      unlockAudio();
      planSignal((endTimeRef.current - Date.now()) / 1000);
    };
    document.addEventListener('pointerup', onTouch);

    return () => {
      document.removeEventListener('pointerup', onTouch);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [triggerCompletionEffects, planSignal, clearSignal]);

  // Sound switched off during a rest: drop what is planned.
  useEffect(() => {
    if (!options.soundEnabled) clearSignal();
  }, [options.soundEnabled, clearSignal]);

  useEffect(() => {
    return () => {
      if (pulseTimeoutRef.current) window.clearTimeout(pulseTimeoutRef.current);
      if (dropTimeoutRef.current) window.clearTimeout(dropTimeoutRef.current);
      signalRef.current?.cancel();
    };
  }, []);

  const start = useCallback((seconds: number) => {
    unlockAudio();
    if (seconds <= 0) return;
    planSignal(seconds);
    firedCompletionRef.current = false;
    totalSecRef.current = seconds;
    endTimeRef.current = Date.now() + seconds * 1000;
    setRunning({ endsAt: endTimeRef.current, totalSec: seconds });
    setState({
      isRunning: true,
      totalSec: seconds,
      remainingSec: seconds,
      justFinished: false,
    });
  }, [planSignal]);

  /** Goes on where it was. One that ended while Kilo was closed is over and stays silent. */
  const resume = useCallback((rest: RunningRest) => {
    const rem = Math.ceil((rest.endsAt - Date.now()) / 1000);
    if (rem <= 0 || rem > rest.totalSec) return;
    planSignal((rest.endsAt - Date.now()) / 1000);
    firedCompletionRef.current = false;
    totalSecRef.current = rest.totalSec;
    endTimeRef.current = rest.endsAt;
    setRunning({ endsAt: rest.endsAt, totalSec: rest.totalSec });
    setState({ isRunning: true, totalSec: rest.totalSec, remainingSec: rem, justFinished: false });
  }, [planSignal]);

  const adjust = useCallback((deltaSec: number) => {
    unlockAudio();
    if (endTimeRef.current === null) {
      if (deltaSec > 0) {
        start(deltaSec);
      }
      return;
    }
    const newEnd = endTimeRef.current + deltaSec * 1000;
    const rem = Math.max(0, Math.ceil((newEnd - Date.now()) / 1000));
    if (rem <= 0) {
      endTimeRef.current = null;
      firedCompletionRef.current = true;
      setRunning(null);
      clearSignal();
      setState((prev) => ({
        ...prev,
        isRunning: false,
        remainingSec: 0,
        justFinished: false,
      }));
      return;
    }
    endTimeRef.current = newEnd;
    planSignal((newEnd - Date.now()) / 1000);
    if (rem > totalSecRef.current) {
      totalSecRef.current = rem;
    }
    setRunning({ endsAt: newEnd, totalSec: totalSecRef.current });
    setState((prev) => ({
      ...prev,
      isRunning: true,
      remainingSec: rem,
      totalSec: totalSecRef.current,
      justFinished: false,
    }));
  }, [start, planSignal, clearSignal]);

  const skip = useCallback(() => {
    clearSignal();
    setRunning(null);
    endTimeRef.current = null;
    firedCompletionRef.current = true;
    setState({
      isRunning: false,
      totalSec: 0,
      remainingSec: 0,
      justFinished: false,
    });
  }, [clearSignal]);

  return {
    timer: state,
    running,
    start,
    resume,
    adjust,
    skip,
  };
}
