import { useCallback, useEffect, useRef, useState } from 'react';
import {
  hasSounded,
  playRestEndPing,
  scheduleRestSignal,
  unlockAudio,
  type ScheduledSignal,
} from '../services/audio';
import { vibrateRestEnd } from '../services/haptics';
import { clearRestNotification, notifyRestEndedInBackground } from '../services/notifications';

export interface RestTimerState {
  isRunning: boolean;
  totalSec: number;
  remainingSec: number;
  label?: string;
  justFinished: boolean;
}

export interface UseRestTimerOptions {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  notificationsEnabled: boolean;
}

export function useRestTimer(options: UseRestTimerOptions) {
  const [state, setState] = useState<RestTimerState>({
    isRunning: false,
    totalSec: 0,
    remainingSec: 0,
    label: undefined,
    justFinished: false,
  });

  const endTimeRef = useRef<number | null>(null);
  const totalSecRef = useRef<number>(0);
  const labelRef = useRef<string | undefined>(undefined);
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

  const triggerCompletionEffects = useCallback((exerciseLabel?: string) => {
    if (optionsRef.current.soundEnabled) {
      // Already sounded from the plan? Then nothing more – otherwise (audio was not running,
      // or the plan was delayed by the system) play it now and drop the stale plan.
      const planned = signalRef.current;
      if (!planned || !hasSounded(planned)) {
        planned?.cancel();
        playRestEndPing();
      }
    }
    signalRef.current = null;
    if (optionsRef.current.hapticsEnabled) {
      vibrateRestEnd();
    }
    if (optionsRef.current.notificationsEnabled) {
      void notifyRestEndedInBackground(exerciseLabel);
    }

    if (pulseTimeoutRef.current) {
      window.clearTimeout(pulseTimeoutRef.current);
    }
    pulseTimeoutRef.current = window.setTimeout(() => {
      setState((prev) => ({ ...prev, justFinished: false }));
    }, 3800);
  }, []);

  useEffect(() => {
    const tick = () => {
      if (endTimeRef.current === null) return;
      const diffMs = endTimeRef.current - Date.now();
      const rem = Math.max(0, Math.ceil(diffMs / 1000));

      if (rem <= 0) {
        endTimeRef.current = null;
        if (!firedCompletionRef.current) {
          firedCompletionRef.current = true;
          setState({
            isRunning: false,
            totalSec: totalSecRef.current,
            remainingSec: 0,
            label: labelRef.current,
            justFinished: true,
          });
          triggerCompletionEffects(labelRef.current);
        }
      } else {
        setState((prev) => {
          if (prev.remainingSec === rem && prev.isRunning) return prev;
          return {
            ...prev,
            isRunning: true,
            remainingSec: rem,
            totalSec: totalSecRef.current,
            label: labelRef.current,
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

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [triggerCompletionEffects]);

  // Sound switched off during a rest: drop what is planned.
  useEffect(() => {
    if (!options.soundEnabled) clearSignal();
  }, [options.soundEnabled, clearSignal]);

  useEffect(() => {
    return () => {
      if (pulseTimeoutRef.current) window.clearTimeout(pulseTimeoutRef.current);
      signalRef.current?.cancel();
    };
  }, []);

  const start = useCallback((seconds: number, label?: string) => {
    unlockAudio();
    if (seconds <= 0) return;
    planSignal(seconds);
    firedCompletionRef.current = false;
    totalSecRef.current = seconds;
    labelRef.current = label;
    endTimeRef.current = Date.now() + seconds * 1000;
    setState({
      isRunning: true,
      totalSec: seconds,
      remainingSec: seconds,
      label,
      justFinished: false,
    });
  }, [planSignal]);

  const adjust = useCallback((deltaSec: number) => {
    unlockAudio();
    if (endTimeRef.current === null) {
      if (deltaSec > 0) {
        start(deltaSec, labelRef.current);
      }
      return;
    }
    const newEnd = endTimeRef.current + deltaSec * 1000;
    const rem = Math.max(0, Math.ceil((newEnd - Date.now()) / 1000));
    if (rem <= 0) {
      endTimeRef.current = null;
      firedCompletionRef.current = true;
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
    endTimeRef.current = null;
    firedCompletionRef.current = true;
    setState({
      isRunning: false,
      totalSec: 0,
      remainingSec: 0,
      label: undefined,
      justFinished: false,
    });
  }, [clearSignal]);

  return {
    timer: state,
    start,
    adjust,
    skip,
  };
}
