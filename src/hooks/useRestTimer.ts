import { useCallback, useEffect, useRef, useState } from 'react';
import { playRestEndPing, unlockAudio } from '../services/audio';
import { vibrateRestEnd } from '../services/haptics';
import { notifyRestEndedInBackground } from '../services/notifications';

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

  const triggerCompletionEffects = useCallback((exerciseLabel?: string) => {
    if (optionsRef.current.soundEnabled) {
      playRestEndPing();
    }
    if (optionsRef.current.hapticsEnabled) {
      vibrateRestEnd();
    }
    if (optionsRef.current.notificationsEnabled) {
      notifyRestEndedInBackground(exerciseLabel);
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
    const onVisibility = () => tick();
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [triggerCompletionEffects]);

  useEffect(() => {
    return () => {
      if (pulseTimeoutRef.current) window.clearTimeout(pulseTimeoutRef.current);
    };
  }, []);

  const start = useCallback((seconds: number, label?: string) => {
    unlockAudio();
    if (seconds <= 0) return;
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
  }, []);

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
      setState((prev) => ({
        ...prev,
        isRunning: false,
        remainingSec: 0,
        justFinished: false,
      }));
      return;
    }
    endTimeRef.current = newEnd;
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
  }, [start]);

  const skip = useCallback(() => {
    endTimeRef.current = null;
    firedCompletionRef.current = true;
    setState({
      isRunning: false,
      totalSec: 0,
      remainingSec: 0,
      label: undefined,
      justFinished: false,
    });
  }, []);

  return {
    timer: state,
    start,
    adjust,
    skip,
  };
}
