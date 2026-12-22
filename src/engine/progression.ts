import type {
  Exercise,
  GymProfile,
  PlanDayExercise,
  SetLog,
} from '../types/domain';

export interface DeviceWeightSpec {
  minIncrementKg: number;
  weightStepsKg?: number[];
  maxWeightKg?: number;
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
}

export function formatKgDe(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  return rounded.toString().replace('.', ',');
}

/** Estimated 1RM: max. 1 decimal, German comma (e.g. 286,7). */
export function formatE1rmDe(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return (Math.round(value * 10) / 10).toString().replace('.', ',');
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

  const rawMax = override?.maxWeightKg ?? exercise.maxWeightKg;
  const maxWeightKg =
    rawMax !== undefined && Number.isFinite(rawMax) && rawMax > 0 ? rawMax : undefined;

  return {
    minIncrementKg: Math.max(0, minIncrementKg),
    weightStepsKg: sortedSteps,
    maxWeightKg,
  };
}

export function snapToDeviceWeight(
  desiredWeightKg: number,
  spec: DeviceWeightSpec
): number {
  if (!Number.isFinite(desiredWeightKg) || desiredWeightKg <= 0) return 0;

  const cappedDesired =
    spec.maxWeightKg !== undefined
      ? Math.min(desiredWeightKg, spec.maxWeightKg)
      : desiredWeightKg;

  if (spec.weightStepsKg && spec.weightStepsKg.length > 0) {
    const allowedSteps =
      spec.maxWeightKg !== undefined
        ? spec.weightStepsKg.filter((s) => s <= spec.maxWeightKg! + 1e-6)
        : spec.weightStepsKg;
    const pool = allowedSteps.length > 0 ? allowedSteps : spec.weightStepsKg;

    let best = pool[0];
    let bestDiff = Math.abs(cappedDesired - best);
    for (const step of pool) {
      const diff = Math.abs(cappedDesired - step);
      if (diff < bestDiff) {
        best = step;
        bestDiff = diff;
      }
    }
    return best;
  }

  if (spec.minIncrementKg <= 0) {
    return Math.round(cappedDesired * 4) / 4;
  }

  let snapped = Math.round(cappedDesired / spec.minIncrementKg) * spec.minIncrementKg;
  if (spec.maxWeightKg !== undefined && snapped > spec.maxWeightKg) {
    snapped = spec.maxWeightKg;
  }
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

/**
 * One tap on the − / + stepper of a set: the next real weight on this device
 * (stack steps or min increment), never below 0 and never past the device limit.
 * Bodyweight exercises without a stack step in 2,5 kg (added weight, e.g. a belt).
 */
export function stepWeightKg(
  currentWeightKg: number,
  direction: 1 | -1,
  spec: DeviceWeightSpec
): number {
  const cur = Number.isFinite(currentWeightKg) && currentWeightKg > 0 ? currentWeightKg : 0;
  const fallbackInc = spec.minIncrementKg > 0 ? spec.minIncrementKg : 2.5;
  const hasSteps = Boolean(spec.weightStepsKg && spec.weightStepsKg.length > 0);

  if (direction > 0) {
    if (spec.maxWeightKg !== undefined && cur >= spec.maxWeightKg - 1e-6) return cur;
    let next = getNextWeightUp(cur, spec);
    if (next <= cur + 1e-6) next = cur + fallbackInc;
    if (spec.maxWeightKg !== undefined) next = Math.min(next, spec.maxWeightKg);
    return Number(next.toFixed(2));
  }

  if (cur <= 0) return 0;
  let next = getNextWeightDown(cur, spec);
  if (next >= cur - 1e-6) {
    // Lowest stack step reached: stay there instead of inventing a weight the machine lacks
    if (hasSteps) return cur;
    next = cur - fallbackInc;
  }
  return Math.max(0, Number(next.toFixed(2)));
}

export function wouldExceedTwelvePercentJump(
  currentWeightKg: number,
  nextWeightKg: number
): boolean {
  if (currentWeightKg <= 0) return false;
  return (nextWeightKg - currentWeightKg) / currentWeightKg > 0.12;
}

/**
 * A device step bigger than 12 % is first bridged with extra reps at the same weight.
 * Once this many reps above the range are done, the big step is taken anyway (the extra
 * reps carry it) – otherwise coarse stacks would let reps grow forever.
 */
export const PIVOT_MAX_EXTRA_REPS = 3;

/**
 * Reps to add next time at the same weight. RIR is optional: without it the classic +1
 * applies; a logged "much easier than planned" (≥ 2 above target) earns +2; below the
 * target the reps are held.
 */
export function repIncrement(rir: number | undefined, targetRir: number): number {
  if (rir === undefined) return 1;
  if (rir >= targetRir + 2) return 2;
  if (rir >= targetRir) return 1;
  return 0;
}

function mustBridgeJump(currentWeightKg: number, nextWeightKg: number, prevReps: number, repMax: number): boolean {
  return (
    wouldExceedTwelvePercentJump(currentWeightKg, nextWeightKg) &&
    prevReps < repMax + PIVOT_MAX_EXTRA_REPS
  );
}

export function minutesLabel(minutes: number): string {
  return minutes === 1 ? 'eine Minute' : `${minutes} Minuten`;
}

function formatPrevSet(log?: SetLog, isBodyweight?: boolean): string {
  if (!log) return '—';
  const rirPart = log.rir !== undefined ? ` · noch ${log.rir === 3 ? '3+' : log.rir}` : '';
  if (isBodyweight && log.weightKg === 0) {
    return `${log.reps} Wdh.${rirPart}`;
  }
  return `${formatKgDe(log.weightKg)} × ${log.reps}${rirPart}`;
}

function formatEquipmentLimitMessage(maxWeightKg: number): string {
  return `Mehr als ${formatKgDe(maxWeightKg)} kg gibt das Gerät nicht her. Deshalb eine Wiederholung mehr.`;
}

/**
 * Generates adaptive working set targets for an exercise based on its last session,
 * progression mode, real machine weight steps, equipment maxWeightKg limit,
 * >12% rep-pivot, bodyweight handling, and optional 1-Tap Deload mode.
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
  const maxWeight = spec.maxWeightKg;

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
    };
  }

  const sortedLastLogs = [...lastSessionWorkLogs].sort((a, b) => a.setIndex - b.setIndex);
  const hasHistory = sortedLastLogs.length > 0;

  const rawBaseWeight =
    planExercise.initialWeightKg ??
    (exercise.isBodyweight ? 0 : spec.weightStepsKg?.[0] ?? 20);
  const baseWeight =
    maxWeight !== undefined && rawBaseWeight > maxWeight ? maxWeight : rawBaseWeight;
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
        ? 'Entlastung: halbe Sätze, −10 % Gewicht, +2 RIR.'
        : `Start nach Plan (${planExercise.repMin}–${planExercise.repMax} Wdh. · RIR ${planExercise.targetRir}).`,
    }));

    return {
      sets,
      summaryExplanation: isDeload
        ? `Entlastung: ${targetSets} Sätze mit etwa 10 % weniger Gewicht. Hör auf, solange noch ${effectiveTargetRir} Wiederholungen gingen.`
        : `Zum ersten Mal: Start mit ${exercise.isBodyweight && startWeight === 0 ? 'Eigengewicht' : `${formatKgDe(startWeight)} kg`} aus deinem Plan.`,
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

    const sets: SetTargetSuggestion[] = Array.from({ length: targetSets }, (_, idx) => ({
      setIndex: idx + 1,
      weightKg: deloadWeight,
      reps: deloadReps,
      targetRir: effectiveTargetRir,
      previousLabel: formatPrevSet(sortedLastLogs[idx], exercise.isBodyweight),
      reason: `Entlastung: −50 % Sätze, −10 % Gewicht (${formatKgDe(deloadWeight)} kg) · RIR ${effectiveTargetRir}.`,
    }));

    return {
      sets,
      summaryExplanation: `Entlastung: ${targetSets} statt ${rawTargetSets} Sätze mit etwa 10 % weniger Gewicht. Hör auf, solange noch ${effectiveTargetRir} Wiederholungen gingen.`,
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
      const inc = repIncrement(prev.rir, planExercise.targetRir);
      const nextReps = hitTop
        ? prev.reps + 1
        : Math.min(planExercise.repMax, prev.reps + inc);
      const reason = hitTop
        ? `Eigengewicht-Steigerung: Obergrenze (${planExercise.repMax} Wdh. · RIR ${prevRir}) erreicht → +1 Wdh. (oder Zusatzlast optional).`
        : nextReps > prev.reps
          ? `Eigengewicht-Steigerung: +${nextReps - prev.reps} Wdh. gegenüber letzter Einheit (${prev.reps} Wdh.${prev.rir !== undefined ? ` · RIR ${prev.rir}` : ''}).`
          : `Wiederholungen stabil halten (${prev.reps} Wdh.), bis Ziel-RIR ${planExercise.targetRir} erreicht ist.`;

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
      summaryExplanation: `Mit Eigengewicht steigerst du dich über mehr Wiederholungen, von ${planExercise.repMin} bis ${planExercise.repMax}.`,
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
      const rawNextUp = getNextWeightUp(refWeight, spec);

      // Equipment limit check
      if (maxWeight !== undefined && rawNextUp > maxWeight + 1e-6) {
        if (refWeight >= maxWeight - 1e-6) {
          const minLoggedReps = Math.min(
            ...sortedLastLogs.slice(0, targetSets).map((l) => l.reps)
          );
          const nextReps = minLoggedReps + 1;
          const limitMsg = formatEquipmentLimitMessage(maxWeight);
          const sets = Array.from({ length: targetSets }, (_, idx) => ({
            setIndex: idx + 1,
            weightKg: maxWeight,
            reps: nextReps,
            targetRir: planExercise.targetRir,
            previousLabel: formatPrevSet(sortedLastLogs[idx], exercise.isBodyweight),
            reason: limitMsg,
          }));
          return {
            sets,
            summaryExplanation: limitMsg,
          };
        }
      }

      const nextUp =
        maxWeight !== undefined ? Math.min(rawNextUp, maxWeight) : rawNextUp;

      const minTopReps = Math.min(
        ...sortedLastLogs.slice(0, targetSets).map((l) => l.reps)
      );
      if (mustBridgeJump(refWeight, nextUp, minTopReps, planExercise.repMax)) {
        const jumpPct = Math.round(((nextUp - refWeight) / refWeight) * 100);
        const pivotReps = sortedLastLogs[0].reps + 1;
        const sets = Array.from({ length: targetSets }, (_, idx) => ({
          setIndex: idx + 1,
          weightKg: refWeight,
          reps: pivotReps,
          targetRir: planExercise.targetRir,
          previousLabel: formatPrevSet(sortedLastLogs[idx], exercise.isBodyweight),
          reason: `Sprung auf ${formatKgDe(nextUp)} kg (+${jumpPct} %) überschreitet 12 % → +1 Wdh. bei ${formatKgDe(refWeight)} kg.`,
        }));

        return {
          sets,
          summaryExplanation: `Der nächste Schritt am Gerät (${formatKgDe(nextUp)} kg) wären ${jumpPct} % mehr. Über 12 % ist das viel auf einmal, deshalb erst ${pivotReps} Wiederholungen mit ${formatKgDe(refWeight)} kg.`,
        };
      }

      const sets = Array.from({ length: targetSets }, (_, idx) => ({
        setIndex: idx + 1,
        weightKg: nextUp,
        reps: planExercise.repMin,
        targetRir: planExercise.targetRir,
        previousLabel: formatPrevSet(sortedLastLogs[idx], exercise.isBodyweight),
        reason: `${formatKgDe(nextUp)} kg vorgeschlagen, weil alle ${targetSets} Sätze zuletzt mit ≥ ${planExercise.repMax} Wdh. · RIR ${planExercise.targetRir} geschafft wurden.`,
      }));

      return {
        sets,
        summaryExplanation: `Letztes Mal hast du alle ${targetSets} Sätze mit ${planExercise.repMax} Wiederholungen geschafft. Heute ${formatKgDe(nextUp)} kg, dafür wieder ab ${planExercise.repMin} Wiederholungen.`,
      };
    }

    // Not all sets hit repMax -> hold weight, nudge +1 rep where below repMax & within RIR
    const atLimit = maxWeight !== undefined && refWeight >= maxWeight - 1e-6;
    const holdWeight = atLimit ? maxWeight! : refWeight;

    const sets = Array.from({ length: targetSets }, (_, idx) => {
      const prev = sortedLastLogs[idx] ?? sortedLastLogs[sortedLastLogs.length - 1];
      const inc = repIncrement(prev.rir, planExercise.targetRir);
      const targetReps =
        prev.reps < planExercise.repMax && inc > 0
          ? Math.min(planExercise.repMax, prev.reps + inc)
          : atLimit
            ? Math.max(prev.reps, planExercise.repMin)
            : Math.min(Math.max(prev.reps, planExercise.repMin), planExercise.repMax);

      return {
        setIndex: idx + 1,
        weightKg: holdWeight,
        reps: targetReps,
        targetRir: planExercise.targetRir,
        previousLabel: formatPrevSet(sortedLastLogs[idx], exercise.isBodyweight),
        reason: `Gewicht bei ${formatKgDe(holdWeight)} kg halten, bis alle ${targetSets} Sätze ${planExercise.repMax} Wdh. · RIR ${planExercise.targetRir} erreichen.`,
      };
    });

    return {
      sets,
      summaryExplanation: `Bleib bei ${formatKgDe(holdWeight)} kg, bis alle ${targetSets} Sätze ${planExercise.repMax} Wiederholungen haben. Dann steigt das Gewicht.`,
    };
  }

  // MODE 2 + 3: each set regulated on its own (DDP). RIR mode adds a weight correction
  // whenever a RIR was logged that missed the target; without RIR it is plain DDP.
  let hitEquipmentLimit = false;
  const shortReasons: string[] = [];

  const ddpSet = (prev: SetLog, idx: number): SetTargetSuggestion => {
    const previousLabel = formatPrevSet(sortedLastLogs[idx], exercise.isBodyweight);
    const inc = repIncrement(prev.rir, planExercise.targetRir);

    if (prev.reps >= planExercise.repMax && inc > 0) {
      const rawNextUp = getNextWeightUp(prev.weightKg, spec);

      if (maxWeight !== undefined && rawNextUp > maxWeight + 1e-6 && prev.weightKg >= maxWeight - 1e-6) {
        hitEquipmentLimit = true;
        const limitMsg = formatEquipmentLimitMessage(maxWeight);
        shortReasons.push(`Satz ${idx + 1}: eine Wiederholung mehr`);
        return {
          setIndex: idx + 1,
          weightKg: maxWeight,
          reps: prev.reps + 1,
          targetRir: planExercise.targetRir,
          previousLabel,
          reason: limitMsg,
        };
      }

      const nextUp = maxWeight !== undefined ? Math.min(rawNextUp, maxWeight) : rawNextUp;

      if (mustBridgeJump(prev.weightKg, nextUp, prev.reps, planExercise.repMax)) {
        const jumpPct = Math.round(((nextUp - prev.weightKg) / prev.weightKg) * 100);
        const pivotReps = prev.reps + 1;
        shortReasons.push(`Satz ${idx + 1}: ${pivotReps} Wiederholungen, denn der nächste Schritt wären ${jumpPct} % mehr Gewicht`);
        return {
          setIndex: idx + 1,
          weightKg: prev.weightKg,
          reps: pivotReps,
          targetRir: planExercise.targetRir,
          previousLabel,
          reason: `Satz ${idx + 1}: Nächster Schritt (${formatKgDe(nextUp)} kg, +${jumpPct} %) > 12 % → ${pivotReps} Wdh.`,
        };
      }
      shortReasons.push(`Satz ${idx + 1}: ${formatKgDe(nextUp)} kg statt ${formatKgDe(prev.weightKg)} kg, weil ${prev.reps} Wiederholungen geklappt haben`);
      return {
        setIndex: idx + 1,
        weightKg: nextUp,
        reps: planExercise.repMin,
        targetRir: planExercise.targetRir,
        previousLabel,
        reason: `Satz ${idx + 1}: ${formatKgDe(nextUp)} kg vorgeschlagen, weil letztes Mal ${prev.reps} Wdh.${prev.rir !== undefined ? ` · RIR ${prev.rir}` : ''} erreicht wurden.`,
      };
    }

    if (prev.reps < planExercise.repMin) {
      const nextDown = getNextWeightDown(prev.weightKg, spec);
      shortReasons.push(`Satz ${idx + 1}: ${formatKgDe(nextDown)} kg, weil es zuletzt unter ${planExercise.repMin} Wiederholungen waren`);
      return {
        setIndex: idx + 1,
        weightKg: nextDown,
        reps: planExercise.repMin,
        targetRir: planExercise.targetRir,
        previousLabel,
        reason: `Satz ${idx + 1}: Unter ${planExercise.repMin} Wdh. gefallen (${prev.reps}) → um eine Gerätestufe auf ${formatKgDe(nextDown)} kg reduziert.`,
      };
    }

    const atLimit = maxWeight !== undefined && prev.weightKg >= maxWeight - 1e-6;
    const holdWeight = atLimit ? maxWeight! : prev.weightKg;
    const nextReps = atLimit
      ? prev.reps + inc
      : Math.max(prev.reps, Math.min(planExercise.repMax, prev.reps + inc));

    return {
      setIndex: idx + 1,
      weightKg: holdWeight,
      reps: nextReps,
      targetRir: planExercise.targetRir,
      previousLabel,
      reason: `Satz ${idx + 1}: Gewicht halten (${formatKgDe(holdWeight)} kg), Ziel ${nextReps} Wdh. · RIR ${planExercise.targetRir}.`,
    };
  };

  const rirSet = (prev: SetLog, idx: number): SetTargetSuggestion => {
    if (prev.rir === undefined) return ddpSet(prev, idx);
    const rirDelta = prev.rir - planExercise.targetRir;
    if (rirDelta === 0) return ddpSet(prev, idx);

    const snapped = snapToDeviceWeight(prev.weightKg * (1 + rirDelta * 0.03), spec);
    const previousLabel = formatPrevSet(sortedLastLogs[idx], exercise.isBodyweight);

    if (rirDelta > 0) {
      // Easier than planned: heavier, if the device allows a sensible step; else more reps
      if (snapped > prev.weightKg + 1e-6 && !wouldExceedTwelvePercentJump(prev.weightKg, snapped)) {
        shortReasons.push(`Satz ${idx + 1}: ${formatKgDe(snapped)} kg, weil letztes Mal noch ${prev.rir} Wiederholungen gegangen wären`);
        return {
          setIndex: idx + 1,
          weightKg: snapped,
          reps: Math.min(Math.max(prev.reps, planExercise.repMin), planExercise.repMax),
          targetRir: planExercise.targetRir,
          previousLabel,
          reason: `Satz ${idx + 1}: Letztes Mal RIR ${prev.rir} (Ziel ${planExercise.targetRir}) → ${formatKgDe(snapped)} kg.`,
        };
      }
      return ddpSet(prev, idx);
    }

    // Harder than planned: lighter, at least one device step when the snap stays put
    let lighter = snapped;
    if (lighter >= prev.weightKg - 1e-6 && rirDelta <= -2) lighter = getNextWeightDown(prev.weightKg, spec);
    if (lighter < prev.weightKg - 1e-6 && lighter > 0) {
      shortReasons.push(`Satz ${idx + 1}: ${formatKgDe(lighter)} kg, weil letztes Mal nur ${prev.rir} in Reserve waren`);
      return {
        setIndex: idx + 1,
        weightKg: lighter,
        reps: Math.min(Math.max(prev.reps, planExercise.repMin), planExercise.repMax),
        targetRir: planExercise.targetRir,
        previousLabel,
        reason: `Satz ${idx + 1}: Letztes Mal RIR ${prev.rir} (Ziel ${planExercise.targetRir}) → leichter auf ${formatKgDe(lighter)} kg.`,
      };
    }
    // One RIR below target and no smaller step: hold weight and reps
    return {
      setIndex: idx + 1,
      weightKg: prev.weightKg,
      reps: Math.min(Math.max(prev.reps, planExercise.repMin), planExercise.repMax),
      targetRir: planExercise.targetRir,
      previousLabel,
      reason: `Satz ${idx + 1}: Letztes Mal RIR ${prev.rir} (Ziel ${planExercise.targetRir}) → Gewicht und Wdh. halten.`,
    };
  };

  const isRirMode = planExercise.progressionMode === 'rir_auto';
  const sets: SetTargetSuggestion[] = Array.from({ length: targetSets }, (_, idx) => {
    const prev = sortedLastLogs[idx] ?? sortedLastLogs[sortedLastLogs.length - 1];
    return isRirMode ? rirSet(prev, idx) : ddpSet(prev, idx);
  });

  const summary =
    hitEquipmentLimit && maxWeight !== undefined
      ? formatEquipmentLimitMessage(maxWeight)
      : shortReasons.length > 0
        ? `${shortReasons.join('. ')}.`
        : isRirMode
          ? `Eine Wiederholung mehr als letztes Mal, bis ${planExercise.repMax}. Trägst du deine Reserve ein, passt sich das Gewicht an.`
          : `Jeder Satz steigert sich für sich bis ${planExercise.repMax} Wiederholungen. Danach steigt sein Gewicht.`;

  return {
    sets,
    summaryExplanation: summary,
  };
}
