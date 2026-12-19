import type {
  Exercise,
  GymProfile,
  PlanDayExercise,
  SetLog,
} from '../types/domain';

export interface DeviceWeightSpec {
  minIncrementKg: number;
  weightStepsKg?: number[];
}

export interface SetTargetSuggestion {
  setIndex: number;
  weightKg: number;
  reps: number;
  targetRir: number;
  previousLabel: string;
  reason: string;
}

export interface ExerciseProgressionPlan {
  sets: SetTargetSuggestion[];
  summaryExplanation: string;
  jointFrozen: boolean;
}

export function formatKgDe(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  return rounded.toString().replace('.', ',');
}

export function resolveDeviceWeightSpec(
  exercise: Exercise,
  gymProfile?: GymProfile
): DeviceWeightSpec {
  const override = gymProfile?.exerciseOverrides?.[exercise.id];
  const rawSteps = override?.weightStepsKg ?? exercise.weightStepsKg;
  const sortedSteps =
    rawSteps && rawSteps.length > 0
      ? [...new Set(rawSteps.filter((n) => Number.isFinite(n) && n >= 0))].sort((a, b) => a - b)
      : undefined;

  const minIncrementKg =
    override?.minIncrementKg ??
    exercise.minIncrementKg ??
    (exercise.isBodyweight ? 0 : 2.5);

  return {
    minIncrementKg: Math.max(0, minIncrementKg),
    weightStepsKg: sortedSteps,
  };
}

export function snapToDeviceWeight(
  desiredWeightKg: number,
  spec: DeviceWeightSpec
): number {
  if (!Number.isFinite(desiredWeightKg) || desiredWeightKg <= 0) return 0;

  if (spec.weightStepsKg && spec.weightStepsKg.length > 0) {
    let best = spec.weightStepsKg[0];
    let bestDiff = Math.abs(desiredWeightKg - best);
    for (const step of spec.weightStepsKg) {
      const diff = Math.abs(desiredWeightKg - step);
      if (diff < bestDiff) {
        best = step;
        bestDiff = diff;
      }
    }
    return best;
  }

  if (spec.minIncrementKg <= 0) {
    return Math.round(desiredWeightKg * 4) / 4;
  }

  const snapped = Math.round(desiredWeightKg / spec.minIncrementKg) * spec.minIncrementKg;
  return Number(Math.max(0, snapped).toFixed(2));
}

export function getNextWeightUp(
  currentWeightKg: number,
  spec: DeviceWeightSpec
): number {
  if (spec.weightStepsKg && spec.weightStepsKg.length > 0) {
    const nextStep = spec.weightStepsKg.find((step) => step > currentWeightKg + 1e-6);
    if (nextStep !== undefined) return nextStep;
    const lastStep = spec.weightStepsKg[spec.weightStepsKg.length - 1];
    const fallbackInc = spec.minIncrementKg > 0 ? spec.minIncrementKg : 2.5;
    return Number((Math.max(currentWeightKg, lastStep) + fallbackInc).toFixed(2));
  }

  if (spec.minIncrementKg <= 0) return currentWeightKg;
  return Number((currentWeightKg + spec.minIncrementKg).toFixed(2));
}

export function getNextWeightDown(
  currentWeightKg: number,
  spec: DeviceWeightSpec
): number {
  if (spec.weightStepsKg && spec.weightStepsKg.length > 0) {
    const lowerSteps = spec.weightStepsKg.filter((step) => step < currentWeightKg - 1e-6);
    if (lowerSteps.length > 0) {
      return lowerSteps[lowerSteps.length - 1];
    }
    return spec.weightStepsKg[0];
  }

  if (spec.minIncrementKg <= 0) return Math.max(0, currentWeightKg);
  return Number(Math.max(0, currentWeightKg - spec.minIncrementKg).toFixed(2));
}

export function wouldExceedTwelvePercentJump(
  currentWeightKg: number,
  nextWeightKg: number
): boolean {
  if (currentWeightKg <= 0) return false;
  return (nextWeightKg - currentWeightKg) / currentWeightKg > 0.12;
}

function formatPrevSet(log?: SetLog, isBodyweight?: boolean): string {
  if (!log) return '—';
  const rirPart = log.rir !== undefined ? ` @${log.rir}` : '';
  if (isBodyweight && log.weightKg === 0) {
    return `BW × ${log.reps}${rirPart}`;
  }
  return `${formatKgDe(log.weightKg)} × ${log.reps}${rirPart}`;
}

/**
 * Generates adaptive working set targets for an exercise based on its last session,
 * progression mode, real machine weight steps, >12% rep-pivot, bodyweight handling,
 * joint-flag protection, and optional 1-Tap Deload mode.
 */
export function buildExerciseProgression(params: {
  exercise: Exercise;
  planExercise: PlanDayExercise;
  lastSessionWorkLogs: SetLog[];
  gymProfile?: GymProfile;
  isDeload: boolean;
}): ExerciseProgressionPlan {
  const { exercise, planExercise, lastSessionWorkLogs, gymProfile, isDeload } = params;
  const spec = resolveDeviceWeightSpec(exercise, gymProfile);

  const rawTargetSets = Math.max(0, planExercise.targetSets);
  const targetSets = isDeload
    ? rawTargetSets === 0
      ? 0
      : Math.max(1, Math.min(2, Math.round(rawTargetSets * 0.5)))
    : rawTargetSets;

  if (targetSets === 0) {
    return {
      sets: [],
      summaryExplanation: 'Reine Aufwärmübung ohne Arbeitssätze.',
      jointFrozen: false,
    };
  }

  const sortedLastLogs = [...lastSessionWorkLogs].sort((a, b) => a.setIndex - b.setIndex);
  const hasHistory = sortedLastLogs.length > 0;
  const jointFrozen = sortedLastLogs.some((log) => Boolean(log.jointFlag));

  const baseWeight =
    planExercise.initialWeightKg ??
    (exercise.isBodyweight ? 0 : spec.weightStepsKg?.[0] ?? 20);
  const effectiveTargetRir = isDeload ? planExercise.targetRir + 2 : planExercise.targetRir;

  // No history yet: start with plan defaults (adjusted if Deload)
  if (!hasHistory) {
    const startWeight =
      isDeload && baseWeight > 0
        ? snapToDeviceWeight(baseWeight * 0.9, spec)
        : baseWeight;

    const sets: SetTargetSuggestion[] = Array.from({ length: targetSets }, (_, idx) => ({
      setIndex: idx + 1,
      weightKg: startWeight,
      reps: planExercise.repMin,
      targetRir: effectiveTargetRir,
      previousLabel: '—',
      reason: isDeload
        ? `Deload-Start: −10 % Last und +2 RIR (Satzumfang halbiert).`
        : `Erststart nach Planvorgabe (${planExercise.repMin}–${planExercise.repMax} Reps @ ${planExercise.targetRir} RIR).`,
    }));

    return {
      sets,
      summaryExplanation: isDeload
        ? `Deload aktiv: ${targetSets} Arbeitssätze mit ca. −10 % Last und Ziel-RIR ${effectiveTargetRir}.`
        : `Noch keine Historie für ${exercise.name} – Start mit Planvorgabe (${exercise.isBodyweight && startWeight === 0 ? 'Eigengewicht' : `${formatKgDe(startWeight)} kg`}, ${planExercise.repMin}–${planExercise.repMax} Reps @ ${planExercise.targetRir} RIR).`,
      jointFrozen: false,
    };
  }

  // Deload with history: -50% sets (min 1-2), -10% load, +2 RIR
  if (isDeload) {
    const refLog = sortedLastLogs[0];
    const deloadWeight =
      exercise.isBodyweight && refLog.weightKg === 0
        ? 0
        : snapToDeviceWeight(refLog.weightKg * 0.9, spec);
    const deloadReps =
      exercise.isBodyweight && refLog.weightKg === 0
        ? Math.max(1, Math.min(planExercise.repMin, Math.round(refLog.reps * 0.8)))
        : planExercise.repMin;

    const sets: SetTargetSuggestion[] = Array.from({ length: targetSets }, (_, idx) => {
      const prev = sortedLastLogs[idx] ?? refLog;
      return {
        setIndex: idx + 1,
        weightKg: deloadWeight,
        reps: deloadReps,
        targetRir: effectiveTargetRir,
        previousLabel: formatPrevSet(sortedLastLogs[idx], exercise.isBodyweight),
        reason: `Deload: −50 % Sätze, −10 % Last (${formatKgDe(deloadWeight)} kg) @ ${effectiveTargetRir} RIR.`,
      };
    });

    return {
      sets,
      summaryExplanation: `Deload-Modus: ${targetSets} von ${rawTargetSets} Sätzen, ca. −10 % Last und +2 RIR zur Ermüdungsreduktion.`,
      jointFrozen,
    };
  }

  // Joint-flag protection: freeze load increases
  if (jointFrozen) {
    const flagLog = sortedLastLogs.find((l) => l.jointFlag);
    const sets: SetTargetSuggestion[] = Array.from({ length: targetSets }, (_, idx) => {
      const prev = sortedLastLogs[idx] ?? sortedLastLogs[sortedLastLogs.length - 1];
      return {
        setIndex: idx + 1,
        weightKg: prev.weightKg,
        reps: Math.min(prev.reps, planExercise.repMax),
        targetRir: planExercise.targetRir,
        previousLabel: formatPrevSet(sortedLastLogs[idx], exercise.isBodyweight),
        reason: `Laststeigerung wegen Gelenk-Flag aus letzter Einheit pausiert.`,
      };
    });

    return {
      sets,
      summaryExplanation: `Gelenkschutz aktiv (${flagLog?.jointFlag === 'knee' ? 'Knie' : flagLog?.jointFlag === 'shoulder' ? 'Schulter' : 'Ellbogen'} in letzter Einheit markiert): Gewicht bewusst eingefroren. Bei Bedarf per 1-Tap-Swap eine gelenkschonende Alternative wählen.`,
      jointFrozen: true,
    };
  }

  // Pure bodyweight progression (weight === 0 across last session)
  const isPureBodyweight =
    exercise.isBodyweight && sortedLastLogs.every((l) => l.weightKg === 0);

  if (isPureBodyweight) {
    const sets: SetTargetSuggestion[] = Array.from({ length: targetSets }, (_, idx) => {
      const prev = sortedLastLogs[idx] ?? sortedLastLogs[sortedLastLogs.length - 1];
      const prevRir = prev.rir ?? planExercise.targetRir;
      const hitTop = prev.reps >= planExercise.repMax && prevRir >= planExercise.targetRir;
      const nextReps = hitTop
        ? prev.reps + 1
        : prevRir >= planExercise.targetRir
          ? Math.min(planExercise.repMax, prev.reps + 1)
          : prev.reps;
      const reason = hitTop
        ? `Eigengewicht-Progression: Ziel-Max (${planExercise.repMax} Reps @ ${prevRir} RIR) erreicht → +1 Rep (oder Zusatzlast optional).`
        : prevRir >= planExercise.targetRir
          ? `Eigengewicht-Progression: +1 Rep gegenüber letzter Einheit (${prev.reps} Reps).`
          : `Wiederholungen stabil halten (${prev.reps} Reps), bis Ziel-RIR ${planExercise.targetRir} erreicht ist.`;

      return {
        setIndex: idx + 1,
        weightKg: 0,
        reps: nextReps,
        targetRir: planExercise.targetRir,
        previousLabel: formatPrevSet(sortedLastLogs[idx], true),
        reason,
      };
    });

    return {
      sets,
      summaryExplanation: `Reine Eigengewicht-Übung (0 kg): Steuerung über Wiederholungen im Zielkorridor ${planExercise.repMin}–${planExercise.repMax} Reps @ ${planExercise.targetRir} RIR.`,
      jointFrozen: false,
    };
  }

  // MODE 1: Standard Double Progression
  if (planExercise.progressionMode === 'standard_dp') {
    const refWeight = sortedLastLogs[0].weightKg;
    const allHitMax =
      sortedLastLogs.length >= targetSets &&
      sortedLastLogs.slice(0, targetSets).every((l) => {
        const effRir = l.rir ?? planExercise.targetRir;
        return l.reps >= planExercise.repMax && effRir >= planExercise.targetRir;
      });

    if (allHitMax) {
      const nextUp = getNextWeightUp(refWeight, spec);
      if (wouldExceedTwelvePercentJump(refWeight, nextUp)) {
        const jumpPct = Math.round(((nextUp - refWeight) / refWeight) * 100);
        const pivotReps = sortedLastLogs[0].reps + 1;
        const sets = Array.from({ length: targetSets }, (_, idx) => ({
          setIndex: idx + 1,
          weightKg: refWeight,
          reps: pivotReps,
          targetRir: planExercise.targetRir,
          previousLabel: formatPrevSet(sortedLastLogs[idx], exercise.isBodyweight),
          reason: `Rep-Pivot: Sprung auf ${formatKgDe(nextUp)} kg (+${jumpPct} %) überschreitet 12 % → +1 Rep bei ${formatKgDe(refWeight)} kg.`,
        }));

        return {
          sets,
          summaryExplanation: `${formatKgDe(refWeight)} kg × ${pivotReps} vorgeschlagen: Der nächste Geräteschritt (${formatKgDe(nextUp)} kg) wäre ein Sprung von +${jumpPct} % (> 12 %), daher automatischer Wechsel auf +1 Wiederholung.`,
          jointFrozen: false,
        };
      }

      const sets = Array.from({ length: targetSets }, (_, idx) => ({
        setIndex: idx + 1,
        weightKg: nextUp,
        reps: planExercise.repMin,
        targetRir: planExercise.targetRir,
        previousLabel: formatPrevSet(sortedLastLogs[idx], exercise.isBodyweight),
        reason: `${formatKgDe(nextUp)} kg vorgeschlagen, weil alle ${targetSets} Sätze zuletzt mit ≥ ${planExercise.repMax} Reps @ ${planExercise.targetRir} RIR geschafft wurden.`,
      }));

      return {
        sets,
        summaryExplanation: `${formatKgDe(nextUp)} kg vorgeschlagen, weil alle ${targetSets} Sätze letzte Einheit mit ${planExercise.repMax} Reps @ ${planExercise.targetRir} RIR geschafft wurden. Rep-Ziel zurück auf ${planExercise.repMin}.`,
        jointFrozen: false,
      };
    }

    // Not all sets hit repMax -> hold weight, nudge +1 rep where below repMax & within RIR
    const sets = Array.from({ length: targetSets }, (_, idx) => {
      const prev = sortedLastLogs[idx] ?? sortedLastLogs[sortedLastLogs.length - 1];
      const prevRir = prev.rir ?? planExercise.targetRir;
      const targetReps =
        prev.reps < planExercise.repMax && prevRir >= planExercise.targetRir
          ? prev.reps + 1
          : Math.min(Math.max(prev.reps, planExercise.repMin), planExercise.repMax);

      return {
        setIndex: idx + 1,
        weightKg: refWeight,
        reps: targetReps,
        targetRir: planExercise.targetRir,
        previousLabel: formatPrevSet(sortedLastLogs[idx], exercise.isBodyweight),
        reason: `Standard Double Progression: Gewicht bei ${formatKgDe(refWeight)} kg halten, bis alle ${targetSets} Sätze ${planExercise.repMax} Reps @ ${planExercise.targetRir} RIR erreichen.`,
      };
    });

    return {
      sets,
      summaryExplanation: `Gewicht konstant bei ${formatKgDe(refWeight)} kg, bis alle ${targetSets} Sätze ${planExercise.repMax} Reps @ ${planExercise.targetRir} RIR erreichen (Standard Double Progression).`,
      jointFrozen: false,
    };
  }

  // MODE 2: Dynamic Double Progression (DDP) — each set independently regulated
  if (planExercise.progressionMode === 'dynamic_dp') {
    const reasons: string[] = [];
    const sets: SetTargetSuggestion[] = Array.from({ length: targetSets }, (_, idx) => {
      const prev = sortedLastLogs[idx] ?? sortedLastLogs[sortedLastLogs.length - 1];
      const prevRir = prev.rir ?? planExercise.targetRir;

      if (prev.reps >= planExercise.repMax && prevRir >= planExercise.targetRir) {
        const nextUp = getNextWeightUp(prev.weightKg, spec);
        if (wouldExceedTwelvePercentJump(prev.weightKg, nextUp)) {
          const jumpPct = Math.round(((nextUp - prev.weightKg) / prev.weightKg) * 100);
          const pivotReps = prev.reps + 1;
          reasons.push(`Satz ${idx + 1}: Rep-Pivot (+${jumpPct} % > 12 %) → +1 Rep`);
          return {
            setIndex: idx + 1,
            weightKg: prev.weightKg,
            reps: pivotReps,
            targetRir: planExercise.targetRir,
            previousLabel: formatPrevSet(sortedLastLogs[idx], exercise.isBodyweight),
            reason: `Satz ${idx + 1}: Nächster Schritt (${formatKgDe(nextUp)} kg, +${jumpPct} %) > 12 % → ${pivotReps} Reps.`,
          };
        }
        reasons.push(`Satz ${idx + 1}: +Last auf ${formatKgDe(nextUp)} kg`);
        return {
          setIndex: idx + 1,
          weightKg: nextUp,
          reps: planExercise.repMin,
          targetRir: planExercise.targetRir,
          previousLabel: formatPrevSet(sortedLastLogs[idx], exercise.isBodyweight),
          reason: `Satz ${idx + 1}: ${formatKgDe(nextUp)} kg vorgeschlagen, weil letztes Mal ${prev.reps} Reps @ ${prevRir} RIR erreicht wurden.`,
        };
      }

      if (prev.reps < planExercise.repMin) {
        const nextDown = getNextWeightDown(prev.weightKg, spec);
        reasons.push(`Satz ${idx + 1}: −1 Stufe auf ${formatKgDe(nextDown)} kg (unter ${planExercise.repMin} Reps)`);
        return {
          setIndex: idx + 1,
          weightKg: nextDown,
          reps: planExercise.repMin,
          targetRir: planExercise.targetRir,
          previousLabel: formatPrevSet(sortedLastLogs[idx], exercise.isBodyweight),
          reason: `Satz ${idx + 1}: Unter ${planExercise.repMin} Reps gefallen (${prev.reps}) → um eine Gerätestufe auf ${formatKgDe(nextDown)} kg reduziert.`,
        };
      }

      const nextReps =
        prevRir >= planExercise.targetRir
          ? Math.min(planExercise.repMax, prev.reps + 1)
          : prev.reps;
      return {
        setIndex: idx + 1,
        weightKg: prev.weightKg,
        reps: nextReps,
        targetRir: planExercise.targetRir,
        previousLabel: formatPrevSet(sortedLastLogs[idx], exercise.isBodyweight),
        reason: `Satz ${idx + 1}: Gewicht halten (${formatKgDe(prev.weightKg)} kg), Ziel ${nextReps} Reps @ ${planExercise.targetRir} RIR.`,
      };
    });

    const summary =
      reasons.length > 0
        ? `Dynamic Double Progression (satzweise): ${reasons.join(' · ')}.`
        : `Dynamic Double Progression: Jeder Satz arbeitet sich eigenständig Richtung ${planExercise.repMax} Reps @ ${planExercise.targetRir} RIR hoch.`;

    return {
      sets,
      summaryExplanation: summary,
      jointFrozen: false,
    };
  }

  // MODE 3: RIR Autoregulation
  const sets: SetTargetSuggestion[] = Array.from({ length: targetSets }, (_, idx) => {
    const prev = sortedLastLogs[idx] ?? sortedLastLogs[sortedLastLogs.length - 1];
    const prevRir = prev.rir ?? planExercise.targetRir;
    const rirDelta = prevRir - planExercise.targetRir;
    const rawAdjusted = prev.weightKg * (1 + rirDelta * 0.03);
    const snapped = snapToDeviceWeight(rawAdjusted, spec);
    const finalWeight =
      rirDelta > 0 && wouldExceedTwelvePercentJump(prev.weightKg, snapped)
        ? prev.weightKg
        : snapped;
    const finalReps =
      rirDelta > 0 && finalWeight === prev.weightKg
        ? prev.reps + 1
        : Math.min(Math.max(prev.reps, planExercise.repMin), planExercise.repMax);

    return {
      setIndex: idx + 1,
      weightKg: finalWeight,
      reps: finalReps,
      targetRir: planExercise.targetRir,
      previousLabel: formatPrevSet(sortedLastLogs[idx], exercise.isBodyweight),
      reason:
        rirDelta !== 0
          ? `RIR-Autoregulation: Letztes Mal ${prevRir} RIR (Ziel ${planExercise.targetRir}) → ${rirDelta > 0 ? '+' : ''}${rirDelta * 3} % auf ${formatKgDe(finalWeight)} kg.`
          : `RIR-Autoregulation: Ziel-RIR ${planExercise.targetRir} getroffen → ${formatKgDe(finalWeight)} kg halten.`,
    };
  });

  return {
    sets,
    summaryExplanation: `RIR-Autoregulation (±3 % pro RIR-Abweichung vom Ziel ${planExercise.targetRir} RIR), gerundet auf reale Geräteschritte.`,
    jointFrozen: false,
  };
}

/**
 * Live mid-workout adjustment: if the logged set's RIR deviates from targetRir,
 * adjusts the next uncompleted working set by ±3% per RIR point, snapped to real device steps.
 */
export function computeLiveNextSetAdjustment(params: {
  loggedWeightKg: number;
  loggedRir?: number;
  targetRir: number;
  exercise: Exercise;
  gymProfile?: GymProfile;
}): { adjustedWeightKg: number; explanation?: string } {
  const { loggedWeightKg, loggedRir, targetRir, exercise, gymProfile } = params;
  if (loggedRir === undefined || loggedWeightKg <= 0) {
    return { adjustedWeightKg: loggedWeightKg };
  }

  const delta = loggedRir - targetRir;
  if (delta === 0) {
    return { adjustedWeightKg: loggedWeightKg };
  }

  const spec = resolveDeviceWeightSpec(exercise, gymProfile);
  const pctChange = delta * 0.03;
  const rawNew = loggedWeightKg * (1 + pctChange);
  const snapped = snapToDeviceWeight(rawNew, spec);

  if (snapped === loggedWeightKg) {
    // If 3% is smaller than half a step but deviation >= 2 RIR, step by 1 real device step
    if (Math.abs(delta) >= 2) {
      const stepped =
        delta > 0
          ? getNextWeightUp(loggedWeightKg, spec)
          : getNextWeightDown(loggedWeightKg, spec);
      if (delta > 0 && wouldExceedTwelvePercentJump(loggedWeightKg, stepped)) {
        return { adjustedWeightKg: loggedWeightKg };
      }
      return {
        adjustedWeightKg: stepped,
        explanation: `Live-Anpassung (${loggedRir} statt ${targetRir} RIR): Folgesatz auf ${formatKgDe(stepped)} kg angepasst.`,
      };
    }
    return { adjustedWeightKg: loggedWeightKg };
  }

  if (delta > 0 && wouldExceedTwelvePercentJump(loggedWeightKg, snapped)) {
    return { adjustedWeightKg: loggedWeightKg };
  }

  return {
    adjustedWeightKg: snapped,
    explanation: `Live-Anpassung (${loggedRir} statt ${targetRir} RIR, ${delta > 0 ? '+' : ''}${delta * 3} %): Folgesatz auf ${formatKgDe(snapped)} kg gesetzt.`,
  };
}
