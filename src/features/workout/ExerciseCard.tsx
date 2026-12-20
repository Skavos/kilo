import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  ChevronUp,
  MoreHorizontal,
  Pin,
  Plus,
  Repeat2,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { computePassiveRirSuggestion, formatKgDe } from '../../engine/progression';
import { evaluatePullForwardOptions, findSwapCandidates } from '../../engine/swap';
import type {
  ActiveWorkoutExerciseDraft,
  ActiveWorkoutSetDraft,
  Exercise,
  GymProfile,
} from '../../types/domain';

interface ExerciseCardProps {
  draft: ActiveWorkoutExerciseDraft;
  exercise: Exercise;
  isCurrentExercise: boolean;
  allExercises: Exercise[];
  laterExercises: { planDayExerciseId: string; exercise: Exercise }[];
  gymProfile?: GymProfile;
  historicalExerciseIds: Set<string>;
  lastPerformanceByExerciseId: Map<string, string>;
  preferLowGrip: boolean;
  onInteract: () => void;
  onUpdateSetField: (
    planDayExerciseId: string,
    setId: string,
    field: 'weightKg' | 'reps' | 'rir' | 'sessionNote',
    value: string | number | undefined
  ) => void;
  onToggleSetComplete: (planDayExerciseId: string, setId: string) => void;
  onAddSet: (planDayExerciseId: string, setType: 'work' | 'warmup') => void;
  onRemoveSet: (planDayExerciseId: string, setId: string) => void;
  onToggleSetType: (planDayExerciseId: string, setId: string) => void;
  onRemoveExercise?: (planDayExerciseId: string) => void;
  onSwapExercise: (planDayExerciseId: string, replacementExerciseId: string) => void;
  onPullForward: (targetPlanDayExerciseId: string, beforePlanDayExerciseId: string) => void;
  onSavePinnedNote: (exerciseId: string, note: string) => void;
}

const RIR_PILLS = [
  { label: '0', value: 0 },
  { label: '1', value: 1 },
  { label: '2', value: 2 },
  { label: '3+', value: 3 },
];

function parseWeight(raw: string): number {
  const n = parseFloat(raw.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function formatInputKg(value: number): string {
  return String(Math.round(value * 100) / 100);
}

function buildCollapsedSummary(
  workSets: ActiveWorkoutSetDraft[],
  isBodyweight: boolean
): string {
  if (workSets.length === 0) return 'Erledigt';
  const weights = workSets.map((s) => parseWeight(s.weightKg));
  const maxWeight = Math.max(...weights);
  const minWeight = Math.min(...weights);

  if (isBodyweight && maxWeight === 0) {
    const reps = workSets.map((s) => parseInt(s.reps, 10) || 0);
    const maxReps = Math.max(...reps);
    return `${workSets.length} × ${maxReps} Wdh.`;
  }

  if (Math.abs(maxWeight - minWeight) < 1e-6) {
    return `${workSets.length} × ${formatKgDe(maxWeight)} kg`;
  }
  return `${workSets.length} × bis ${formatKgDe(maxWeight)} kg`;
}

export function ExerciseCard({
  draft,
  exercise,
  isCurrentExercise,
  allExercises,
  laterExercises,
  gymProfile,
  historicalExerciseIds,
  lastPerformanceByExerciseId,
  preferLowGrip,
  onInteract,
  onUpdateSetField,
  onToggleSetComplete,
  onAddSet,
  onRemoveSet,
  onToggleSetType,
  onRemoveExercise,
  onSwapExercise,
  onPullForward,
  onSavePinnedNote,
}: ExerciseCardProps) {
  const warmupSets = draft.sets.filter((s) => s.setType === 'warmup');
  const workSets = draft.sets.filter((s) => s.setType === 'work');
  const completedWork = workSets.filter((s) => s.completed).length;
  const allWorkDone = workSets.length > 0 && completedWork === workSets.length;

  const [isCollapsed, setIsCollapsed] = useState<boolean>(allWorkDone);
  const prevAllDoneRef = useRef<boolean>(allWorkDone);

  const [activePanel, setActivePanel] = useState<'none' | 'rir' | 'note'>('none');
  const [manualSetId, setManualSetId] = useState<string | null>(null);
  const [activeSetMenuId, setActiveSetMenuId] = useState<string | null>(null);
  const [actionMode, setActionMode] = useState<'closed' | 'bar' | 'swap' | 'pull_forward'>('closed');
  const [forceAddedWeight, setForceAddedWeight] = useState(false);
  const [pinnedNoteDraft, setPinnedNoteDraft] = useState(exercise.pinnedNote ?? '');
  const [editingPinnedNote, setEditingPinnedNote] = useState(false);
  const [dismissedRirKeys, setDismissedRirKeys] = useState<string[]>([]);

  // Hide kg column on pure bodyweight exercises unless weight > 0 exists or user enabled "+ Zusatzgewicht"
  const hasAddedWeight = draft.sets.some((s) => parseWeight(s.weightKg) > 0);
  const showWeightColumn = !exercise.isBodyweight || hasAddedWeight || forceAddedWeight;

  // Next open working set gets highest visual salience (SEEV model)
  const nextOpenWorkSetId = isCurrentExercise
    ? workSets.find((s) => !s.completed)?.id ?? null
    : null;

  // Auto-collapse smoothly when the last working set is checked off; re-open if unchecked or set added
  useEffect(() => {
    if (allWorkDone && !prevAllDoneRef.current) {
      setIsCollapsed(true);
      setActivePanel('none');
      setActionMode('closed');
      setActiveSetMenuId(null);
    } else if (!allWorkDone && prevAllDoneRef.current) {
      setIsCollapsed(false);
    }
    prevAllDoneRef.current = allWorkDone;
  }, [allWorkDone]);

  // Close set action strip on any outside click
  useEffect(() => {
    if (!activeSetMenuId) return;
    const handleOutside = () => setActiveSetMenuId(null);
    document.addEventListener('click', handleOutside);
    return () => document.removeEventListener('click', handleOutside);
  }, [activeSetMenuId]);

  // Collapsed 1-line summary when all working sets are completed (flat, quiet)
  if (allWorkDone && isCollapsed) {
    return (
      <section aria-label={`${exercise.name} erledigt`}>
        <button
          type="button"
          onClick={() => setIsCollapsed(false)}
          className="w-full min-h-[58px] px-4 py-3.5 hover:bg-[#18181B]/60 flex items-center justify-between gap-3 text-left transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-6 h-6 rounded-md bg-[#22C55E]/[0.14] text-[#22C55E] inline-flex items-center justify-center shrink-0">
              <Check className="w-4 h-4" strokeWidth={2.5} />
            </span>
            <span className="text-[16px] font-medium text-[#A1A1AA] truncate">
              {exercise.name}
            </span>
          </div>
          <span className="text-[14px] tabular-nums text-[#8E8E93] shrink-0">
            {buildCollapsedSummary(workSets, exercise.isBodyweight)}
          </span>
        </button>
      </section>
    );
  }

  // Default RIR target: most recently completed working set, or first open working set
  const lastCompletedWorkSet = [...workSets].reverse().find((s) => s.completed);
  const defaultWorkTarget =
    lastCompletedWorkSet ??
    workSets.find((s) => !s.completed) ??
    workSets[workSets.length - 1];

  const manualWorkSet = workSets.find((s) => s.id === manualSetId);
  const targetWorkSet: ActiveWorkoutSetDraft | undefined =
    manualWorkSet ?? defaultWorkTarget;

  const targetAnySet: ActiveWorkoutSetDraft | undefined =
    draft.sets.find((s) => s.id === manualSetId) ??
    defaultWorkTarget ??
    draft.sets[0];

  // Derived purely passive RIR reduction suggestion (zero auto-overwrite, zero stale state)
  const passiveRirOffer = (() => {
    const candidates: ActiveWorkoutSetDraft[] = [];
    if (targetWorkSet) candidates.push(targetWorkSet);
    for (let i = workSets.length - 1; i >= 0; i--) {
      if (workSets[i].id !== targetWorkSet?.id) candidates.push(workSets[i]);
    }

    for (const sourceSet of candidates) {
      if (sourceSet.rir !== 0 || sourceSet.targetRir < 2) continue;
      const sourceIdx = draft.sets.findIndex((s) => s.id === sourceSet.id);
      const nextOpenSet = draft.sets.find(
        (s, idx) => idx > sourceIdx && s.setType === 'work' && !s.completed
      );
      if (!nextOpenSet) continue;

      const suggestion = computePassiveRirSuggestion({
        loggedWeightKg: parseWeight(sourceSet.weightKg),
        loggedRir: sourceSet.rir,
        targetRir: sourceSet.targetRir,
        exercise,
        gymProfile,
      });
      if (!suggestion) continue;

      const nextOpenWeight = parseWeight(nextOpenSet.weightKg);
      if (nextOpenWeight <= suggestion.suggestedWeightKg + 1e-6) continue;

      const key = `${sourceSet.id}:${nextOpenSet.id}:${suggestion.suggestedWeightKg}`;
      if (dismissedRirKeys.includes(key)) continue;

      return {
        key,
        nextOpenSet,
        suggestion,
      };
    }
    return null;
  })();

  const swapCandidates =
    actionMode === 'swap'
      ? findSwapCandidates({
          currentExercise: exercise,
          allExercises,
          gymProfile,
          historicalExerciseIds,
          lastPerformanceByExerciseId,
          preferLowGrip,
        })
      : [];

  const pullForwardOptions =
    actionMode === 'pull_forward'
      ? evaluatePullForwardOptions({
          skippedExercise: exercise,
          laterExercises,
        })
      : [];

  const isSwapped = draft.exerciseId !== draft.plannedExerciseId;
  const hasNoteIndicator = Boolean(
    exercise.pinnedNote?.trim() || draft.sets.some((s) => Boolean(s.sessionNote?.trim()))
  );

  const gridColsClass = showWeightColumn
    ? 'grid-cols-[34px_1fr_76px_68px_50px]'
    : 'grid-cols-[34px_1fr_80px_50px]';

  return (
    <section aria-label={exercise.name} className="py-5 bg-[#0D0D0F]">
      {/* Flat Sticky Exercise Header */}
      <div
        style={{ top: 'var(--workout-header-h, 68px)' }}
        className="sticky z-10 bg-[#0D0D0F]/95 backdrop-blur-md px-4 pb-3 flex items-start justify-between gap-2"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-[19px] font-semibold text-[#F5F5F7] leading-snug tracking-[-0.015em]">
              {exercise.name}
            </h2>
            {isSwapped && (
              <span className="px-2 py-0.5 rounded-md bg-[#1A1A1E] text-[13px] text-[#8E8E93]">
                Getauscht
              </span>
            )}
            {draft.isAdHoc && (
              <span className="px-2 py-0.5 rounded-md bg-[#1A1A1E] text-[13px] text-[#8E8E93]">
                Zusatz
              </span>
            )}
          </div>
          <div className="mt-0.5 text-[14px] text-[#8E8E93] tabular-nums">
            {workSets.length > 0
              ? `Ziel ${draft.repMin}–${draft.repMax} · RIR ${draft.targetRir}`
              : 'Aufwärmen'}
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0 -mr-2 -mt-1">
          {allWorkDone && (
            <button
              type="button"
              onClick={() => setIsCollapsed(true)}
              aria-label={`${exercise.name} einklappen`}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#8E8E93] hover:text-[#F5F5F7]"
            >
              <ChevronUp className="w-5 h-5" />
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              setActionMode((prev) => (prev === 'closed' ? 'bar' : 'closed'))
            }
            aria-label="Übungsoptionen"
            aria-expanded={actionMode !== 'closed'}
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg active:scale-95 transition-colors ${
              actionMode !== 'closed'
                ? 'text-[#F5F5F7] bg-[#1A1A1E]'
                : 'text-[#8E8E93] hover:text-[#F5F5F7]'
            }`}
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Exercise Options Menu: Clean 2×2 Grid (zero horizontal clipping on 360px) */}
      {actionMode !== 'closed' && (
        <div className="mx-4 mb-3 rounded-xl bg-[#18181B] overflow-hidden">
          {draft.progressionExplanation && (
            <div className="px-3.5 py-2.5 border-b border-[#26262B] text-[13px] leading-relaxed text-[#8E8E93]">
              {draft.progressionExplanation}
            </div>
          )}

          <div className="p-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                setActionMode((prev) => (prev === 'swap' ? 'bar' : 'swap'))
              }
              className={`min-h-[44px] px-3 rounded-lg text-[14px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                actionMode === 'swap'
                  ? 'bg-[#22C55E] text-[#090D0A] font-semibold'
                  : 'bg-[#242429] text-[#F5F5F7] hover:bg-[#2C2C32]'
              }`}
            >
              <ArrowLeftRight className="w-4 h-4 shrink-0" />
              <span>Tauschen</span>
            </button>

            <button
              type="button"
              disabled={laterExercises.length === 0}
              onClick={() =>
                setActionMode((prev) =>
                  prev === 'pull_forward' ? 'bar' : 'pull_forward'
                )
              }
              className={`min-h-[44px] px-3 rounded-lg text-[14px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-35 transition-colors ${
                actionMode === 'pull_forward'
                  ? 'bg-[#22C55E] text-[#090D0A] font-semibold'
                  : 'bg-[#242429] text-[#F5F5F7] hover:bg-[#2C2C32]'
              }`}
            >
              <ArrowUpRight className="w-4 h-4 shrink-0" />
              <span>Vorziehen</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onInteract();
                onAddSet(draft.planDayExerciseId, 'warmup');
                setActionMode('closed');
              }}
              className={`min-h-[44px] px-3 rounded-lg bg-[#242429] hover:bg-[#2C2C32] text-[14px] font-medium text-[#F5F5F7] inline-flex items-center justify-center gap-1.5 transition-colors ${
                !(exercise.isBodyweight && !showWeightColumn) && !(draft.isAdHoc && onRemoveExercise)
                  ? 'col-span-2'
                  : ''
              }`}
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Aufwärmsatz</span>
            </button>

            {exercise.isBodyweight && !showWeightColumn && (
              <button
                type="button"
                onClick={() => {
                  onInteract();
                  setForceAddedWeight(true);
                  setActionMode('closed');
                }}
                className="min-h-[44px] px-3 rounded-lg bg-[#242429] hover:bg-[#2C2C32] text-[14px] font-medium text-[#F5F5F7] inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Zusatzgewicht</span>
              </button>
            )}

            {draft.isAdHoc && onRemoveExercise && (
              <button
                type="button"
                onClick={() => {
                  onRemoveExercise(draft.planDayExerciseId);
                  setActionMode('closed');
                }}
                className={`min-h-[44px] px-3 rounded-lg bg-[#242429] hover:bg-[#2C2C32] text-[14px] font-medium text-[#8E8E93] hover:text-[#F5F5F7] inline-flex items-center justify-center gap-1.5 transition-colors ${
                  exercise.isBodyweight && !showWeightColumn ? 'col-span-2' : ''
                }`}
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span>Entfernen</span>
              </button>
            )}
          </div>

          {actionMode === 'swap' && (
            <div className="px-3 pb-3 pt-2 border-t border-[#26262B] space-y-1.5 max-h-60 overflow-y-auto">
              {swapCandidates.length === 0 ? (
                <p className="text-[14px] text-[#8E8E93] py-1">
                  Keine passende Alternative mit gleichem Bewegungsmuster gefunden.
                </p>
              ) : (
                swapCandidates.map(({ exercise: cand, reasonTag }) => (
                  <button
                    key={cand.id}
                    type="button"
                    onClick={() => {
                      onInteract();
                      onSwapExercise(draft.planDayExerciseId, cand.id);
                      setActionMode('closed');
                    }}
                    className="w-full min-h-[48px] px-3 py-2 rounded-lg bg-[#242429] hover:bg-[#2C2C32] text-left flex items-center justify-between gap-2 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-[15px] font-medium text-[#F5F5F7] truncate">
                        {cand.name}
                      </div>
                      {reasonTag && (
                        <div className="text-[13px] text-[#8E8E93] tabular-nums truncate">
                          {reasonTag}
                        </div>
                      )}
                    </div>
                    <ArrowLeftRight className="w-4 h-4 text-[#8E8E93] shrink-0" />
                  </button>
                ))
              )}
            </div>
          )}

          {actionMode === 'pull_forward' && (
            <div className="px-3 pb-3 pt-2 border-t border-[#26262B] space-y-1.5 max-h-60 overflow-y-auto">
              {pullForwardOptions.map((opt) => (
                <button
                  key={opt.planDayExerciseId}
                  type="button"
                  onClick={() => {
                    onPullForward(opt.planDayExerciseId, draft.planDayExerciseId);
                    setActionMode('closed');
                  }}
                  className="w-full min-h-[48px] px-3 py-2 rounded-lg bg-[#242429] hover:bg-[#2C2C32] text-left space-y-0.5 transition-colors"
                >
                  <div className="text-[15px] font-medium text-[#F5F5F7]">
                    {opt.exercise.name}
                  </div>
                  {opt.preFatigueWarning && (
                    <div className="flex items-start gap-1.5 text-[13px] text-[#8E8E93]">
                      <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                      <span>{opt.preFatigueWarning}</span>
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Pinned equipment / technique note */}
      {exercise.pinnedNote && activePanel !== 'note' && (
        <div className="mx-4 mb-2.5 px-3 py-2 rounded-lg bg-[#1A1A1E] flex items-center gap-2 text-[13px] text-[#8E8E93]">
          <Pin className="w-3.5 h-3.5 text-[#6E6E73] shrink-0" />
          <span className="truncate">{exercise.pinnedNote}</span>
        </div>
      )}

      {/* Calm BJJ grip note (only after hard sparring) */}
      {draft.gripWarning && (
        <div className="mx-4 mb-2.5 px-3 py-2 rounded-lg bg-[#18181B] flex items-start gap-2 text-[13px] text-[#8E8E93]">
          <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
          <span>
            Hohe Griffbelastung nach hartem Sparring – griffschonende Alternative über „Tauschen“ verfügbar.
          </span>
        </div>
      )}

      {/* Quiet Column Header: Satz | Vorher | [kg] | Wdh. (no checkmark icon in header) */}
      <div
        className={`grid ${gridColsClass} items-center gap-2 px-4 pb-1.5 text-[13px] font-medium text-[#71717A]`}
      >
        <span>Satz</span>
        <span>Vorher</span>
        {showWeightColumn && <span className="text-center">kg</span>}
        <span className="text-center">Wdh.</span>
        <span aria-hidden="true" />
      </div>

      {/* Warm-up Sets */}
      {warmupSets.length > 0 && (
        <div className="space-y-1">
          {warmupSets.map((set) => (
            <SetMatrixRow
              key={set.id}
              set={set}
              gridColsClass={gridColsClass}
              showWeightColumn={showWeightColumn}
              isNextSet={false}
              isSelected={activePanel !== 'none' && targetAnySet?.id === set.id}
              isMenuOpen={activeSetMenuId === set.id}
              onToggleMenu={() => {
                onInteract();
                setActiveSetMenuId((prev) => (prev === set.id ? null : set.id));
              }}
              onFocusRow={() => {
                onInteract();
                setManualSetId(set.id);
                setActiveSetMenuId(null);
              }}
              onUpdateField={(field, val) => {
                onInteract();
                onUpdateSetField(draft.planDayExerciseId, set.id, field, val);
              }}
              onToggleComplete={() => {
                onInteract();
                setActiveSetMenuId(null);
                onToggleSetComplete(draft.planDayExerciseId, set.id);
              }}
              onToggleType={() => {
                onInteract();
                setActiveSetMenuId(null);
                onToggleSetType(draft.planDayExerciseId, set.id);
              }}
              onRemove={() => {
                onInteract();
                setActiveSetMenuId(null);
                onRemoveSet(draft.planDayExerciseId, set.id);
              }}
            />
          ))}
        </div>
      )}

      {warmupSets.length > 0 && workSets.length > 0 && (
        <div className="mx-4 my-1.5 border-t border-dashed border-[#26262B]" />
      )}

      {/* Working Sets */}
      <div className="space-y-1">
        {workSets.map((set) => (
          <SetMatrixRow
            key={set.id}
            set={set}
            gridColsClass={gridColsClass}
            showWeightColumn={showWeightColumn}
            isNextSet={nextOpenWorkSetId === set.id}
            isSelected={activePanel === 'rir' && targetWorkSet?.id === set.id}
            isMenuOpen={activeSetMenuId === set.id}
            onToggleMenu={() => {
              onInteract();
              setActiveSetMenuId((prev) => (prev === set.id ? null : set.id));
            }}
            onFocusRow={() => {
              onInteract();
              setManualSetId(set.id);
              setActiveSetMenuId(null);
            }}
            onUpdateField={(field, val) => {
              onInteract();
              onUpdateSetField(draft.planDayExerciseId, set.id, field, val);
            }}
            onToggleComplete={() => {
              onInteract();
              setManualSetId(null);
              setActiveSetMenuId(null);
              onToggleSetComplete(draft.planDayExerciseId, set.id);
            }}
            onToggleType={() => {
              onInteract();
              setActiveSetMenuId(null);
              onToggleSetType(draft.planDayExerciseId, set.id);
            }}
            onRemove={() => {
              onInteract();
              setActiveSetMenuId(null);
              onRemoveSet(draft.planDayExerciseId, set.id);
            }}
          />
        ))}
      </div>

      {/* Passive optional live RIR reduction chip */}
      {passiveRirOffer && (
        <div className="mx-4 mt-2.5 px-3.5 py-2.5 rounded-xl bg-[#18181B] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span
              aria-hidden="true"
              className="w-2 h-2 rounded-full bg-[#F59E0B] shrink-0"
            />
            <span className="text-[14px] text-[#F5F5F7] leading-snug min-w-0">
              {passiveRirOffer.suggestion.message}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                onUpdateSetField(
                  draft.planDayExerciseId,
                  passiveRirOffer.nextOpenSet.id,
                  'weightKg',
                  formatInputKg(passiveRirOffer.suggestion.suggestedWeightKg)
                )
              }
              className="min-h-[38px] px-3 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-[#090D0A] text-[13px] font-semibold active:scale-95 transition-all"
            >
              Übernehmen
            </button>
            <button
              type="button"
              onClick={() =>
                setDismissedRirKeys((prev) => [...prev, passiveRirOffer.key])
              }
              aria-label="Vorschlag verwerfen"
              className="min-w-[34px] min-h-[38px] flex items-center justify-center rounded-lg text-[#8E8E93] hover:text-[#F5F5F7]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Calm text-based footer without box chrome: RIR · Notiz (left) + "+ Satz" (right) */}
      <div className="mt-2 px-4">
        <div className="flex items-center justify-between gap-2 min-h-[42px]">
          <div className="flex items-center gap-4">
            {workSets.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setActivePanel((prev) => (prev === 'rir' ? 'none' : 'rir'))
                }
                aria-expanded={activePanel === 'rir'}
                className={`min-h-[40px] text-[14px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                  activePanel === 'rir'
                    ? 'text-[#F5F5F7]'
                    : 'text-[#8E8E93] hover:text-[#F5F5F7]'
                }`}
              >
                <span>RIR</span>
                {targetWorkSet?.rir !== undefined && (
                  <span className="tabular-nums text-[13px] font-semibold text-[#F5F5F7]">
                    {targetWorkSet.rir === 3 ? '3+' : targetWorkSet.rir}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setActivePanel((prev) => (prev === 'note' ? 'none' : 'note'))
              }
              aria-expanded={activePanel === 'note'}
              className={`min-h-[40px] text-[14px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                activePanel === 'note'
                  ? 'text-[#F5F5F7]'
                  : 'text-[#8E8E93] hover:text-[#F5F5F7]'
              }`}
            >
              <span>Notiz</span>
              {hasNoteIndicator && (
                <span
                  aria-label="Notiz vorhanden"
                  className="w-1.5 h-1.5 rounded-full bg-[#22C55E]"
                />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onInteract();
              onAddSet(draft.planDayExerciseId, 'work');
            }}
            className="min-h-[40px] text-[14px] font-medium text-[#8E8E93] hover:text-[#F5F5F7] inline-flex items-center gap-1 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Satz</span>
          </button>
        </div>

        {/* Clean single-line RIR pills: 0 | 1 | 2 | 3+ (no (i) button) */}
        {activePanel === 'rir' && targetWorkSet && (
          <div className="pt-2 pb-1 flex items-center gap-2.5">
            <span className="text-[13px] tabular-nums text-[#8E8E93] shrink-0">
              Satz {targetWorkSet.setIndex}
            </span>
            <div className="flex-1 grid grid-cols-4 gap-2">
              {RIR_PILLS.map((pill) => {
                const active = targetWorkSet.rir === pill.value;
                return (
                  <button
                    key={pill.label}
                    type="button"
                    onClick={() =>
                      onUpdateSetField(
                        draft.planDayExerciseId,
                        targetWorkSet.id,
                        'rir',
                        active ? undefined : pill.value
                      )
                    }
                    className={`min-h-[40px] rounded-lg text-[15px] font-semibold tabular-nums transition-colors ${
                      active
                        ? 'bg-[#22C55E] text-[#090D0A]'
                        : 'bg-[#18181B] text-[#F5F5F7] hover:bg-[#242429]'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Compact Notes Panel */}
        {activePanel === 'note' && targetAnySet && (
          <div className="pt-2 pb-1 space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-1.5 text-[13px] text-[#8E8E93]">
                  <Pin className="w-3.5 h-3.5" />
                  Geräte- / Technik-Notiz (dauerhaft)
                </label>
                {editingPinnedNote && (
                  <button
                    type="button"
                    onClick={() => {
                      onSavePinnedNote(exercise.id, pinnedNoteDraft.trim());
                      setEditingPinnedNote(false);
                    }}
                    className="text-[13px] font-semibold text-[#F5F5F7] px-1.5"
                  >
                    Speichern
                  </button>
                )}
              </div>
              <input
                type="text"
                value={pinnedNoteDraft}
                onFocus={() => setEditingPinnedNote(true)}
                onChange={(e) => setPinnedNoteDraft(e.target.value)}
                onBlur={() => {
                  if (editingPinnedNote) {
                    onSavePinnedNote(exercise.id, pinnedNoteDraft.trim());
                    setEditingPinnedNote(false);
                  }
                }}
                placeholder="z. B. Sitzstufe 4, weiter Griff"
                className="w-full min-h-[44px] px-3 rounded-lg bg-[#1A1A1E] border border-transparent text-[15px] text-[#F5F5F7] placeholder:text-[#6E6E73] focus:outline-none focus:border-[#F5F5F7]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="inline-flex items-center gap-1.5 text-[13px] text-[#8E8E93]">
                <StickyNote className="w-3.5 h-3.5" />
                Tages-Notiz (Satz {targetAnySet.setIndex})
              </label>
              <input
                type="text"
                value={targetAnySet.sessionNote ?? ''}
                onChange={(e) =>
                  onUpdateSetField(
                    draft.planDayExerciseId,
                    targetAnySet.id,
                    'sessionNote',
                    e.target.value
                  )
                }
                placeholder="z. B. letzte Wdh. langsam"
                className="w-full min-h-[44px] px-3 rounded-lg bg-[#1A1A1E] border border-transparent text-[15px] text-[#F5F5F7] placeholder:text-[#6E6E73] focus:outline-none focus:border-[#F5F5F7]"
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

interface SetMatrixRowProps {
  set: ActiveWorkoutSetDraft;
  gridColsClass: string;
  showWeightColumn: boolean;
  isNextSet: boolean;
  isSelected: boolean;
  isMenuOpen: boolean;
  onToggleMenu: () => void;
  onFocusRow: () => void;
  onUpdateField: (field: 'weightKg' | 'reps', value: string) => void;
  onToggleComplete: () => void;
  onToggleType: () => void;
  onRemove: () => void;
}

function SetMatrixRow({
  set,
  gridColsClass,
  showWeightColumn,
  isNextSet,
  isSelected,
  isMenuOpen,
  onToggleMenu,
  onFocusRow,
  onUpdateField,
  onToggleComplete,
  onToggleType,
  onRemove,
}: SetMatrixRowProps) {
  const isWarmup = set.setType === 'warmup';
  const displayPrev =
    set.previousLabel === 'Warm-up' ? 'Aufwärmen' : set.previousLabel;

  // SEEV input & check styling: next open working set stands out cleanly; completed sets recede quietly
  const inputSurface = set.completed
    ? 'bg-[#141417] text-[#A1A1AA]'
    : isNextSet
      ? 'bg-[#242429] text-[#F5F5F7]'
      : isWarmup
        ? 'bg-[#18181B] text-[#8E8E93]'
        : 'bg-[#18181B] text-[#F5F5F7]';

  const checkStyle = set.completed
    ? 'bg-[#22C55E]/[0.14] text-[#22C55E]'
    : isNextSet
      ? 'bg-[#242429] ring-1 ring-[#22C55E]/50 text-[#22C55E] hover:bg-[#2E2E35]'
      : isWarmup
        ? 'bg-[#18181B] text-[#71717A] hover:text-[#8E8E93]'
        : 'bg-[#18181B] text-[#8E8E93] hover:text-[#F5F5F7]';

  return (
    <div>
      <div
        onClick={onFocusRow}
        className={`grid ${gridColsClass} items-center gap-2 px-4 py-1 min-h-[58px] transition-colors ${
          isSelected || isMenuOpen ? 'bg-[#18181B]/50' : ''
        }`}
      >
        {/* Borderless native system set digit (tappable for type/delete strip) */}
        <div className="flex items-center">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMenu();
            }}
            aria-expanded={isMenuOpen}
            aria-label={`Optionen für ${isWarmup ? `Aufwärmsatz W${set.setIndex}` : `Satz ${set.setIndex}`}`}
            className={`inline-flex items-center justify-center w-9 h-9 rounded-lg text-[15px] tabular-nums transition-colors active:scale-95 ${
              isMenuOpen
                ? 'bg-[#F5F5F7] text-[#0D0D0F] font-semibold'
                : set.completed
                  ? 'text-[#6E6E73] hover:bg-[#1A1A1E] font-medium'
                  : isNextSet
                    ? 'text-[#F5F5F7] hover:bg-[#242429] font-semibold'
                    : isWarmup
                      ? 'text-[#6E6E73] hover:bg-[#1A1A1E] font-medium'
                      : 'text-[#8E8E93] hover:bg-[#1A1A1E] font-medium'
            }`}
          >
            {isWarmup ? `W${set.setIndex}` : set.setIndex}
          </button>
        </div>

        {/* Previous performance + subtle inline RIR */}
        <div className="min-w-0">
          <div
            className={`text-[14px] tabular-nums truncate ${
              set.completed || isWarmup ? 'text-[#6E6E73]' : 'text-[#8E8E93]'
            }`}
          >
            {displayPrev}
          </div>
          {set.rir !== undefined && (
            <div className="text-[13px] tabular-nums text-[#8E8E93]">
              RIR {set.rir === 3 ? '3+' : set.rir}
            </div>
          )}
        </div>

        {/* Weight Input (kg) — hidden on pure bodyweight exercises */}
        {showWeightColumn && (
          <input
            type="text"
            inputMode="decimal"
            aria-label={`${isWarmup ? 'Aufwärmsatz' : 'Arbeitssatz'} ${set.setIndex} Gewicht in kg`}
            value={set.weightKg}
            onFocus={(e) => {
              onFocusRow();
              e.currentTarget.select();
            }}
            onChange={(e) => onUpdateField('weightKg', e.target.value)}
            className={`w-full min-h-[48px] px-1.5 rounded-lg border border-transparent focus:border-[#22C55E] focus:outline-none text-center text-[18px] font-semibold tabular-nums transition-colors ${inputSurface}`}
          />
        )}

        {/* Reps (Wdh.) Input */}
        <input
          type="text"
          inputMode="numeric"
          aria-label={`${isWarmup ? 'Aufwärmsatz' : 'Arbeitssatz'} ${set.setIndex} Wiederholungen`}
          value={set.reps}
          onFocus={(e) => {
            onFocusRow();
            e.currentTarget.select();
          }}
          onChange={(e) => onUpdateField('reps', e.target.value)}
          className={`w-full min-h-[48px] px-1.5 rounded-lg border border-transparent focus:border-[#22C55E] focus:outline-none text-center text-[18px] font-semibold tabular-nums transition-colors ${inputSurface}`}
        />

        {/* 1-Tap Checkmark Button (quiet muted green tint when completed, salient on next set) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleComplete();
          }}
          aria-label={
            set.completed
              ? `Satz ${set.setIndex} als offen markieren`
              : `Satz ${set.setIndex} abhaken`
          }
          aria-pressed={set.completed}
          className={`w-[50px] h-[48px] justify-self-end rounded-lg flex items-center justify-center active:scale-95 transition-all ${checkStyle}`}
        >
          <Check className="w-5 h-5" strokeWidth={set.completed ? 2.5 : 2} />
        </button>
      </div>

      {/* Flat 1-Row Set Action Strip directly below tapped set */}
      {isMenuOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mx-4 my-1 px-3 py-1.5 rounded-lg bg-[#1A1A1E] flex items-center justify-between gap-2"
        >
          <button
            type="button"
            onClick={onToggleType}
            className="min-h-[38px] px-2 rounded-md text-[14px] font-medium text-[#F5F5F7] hover:bg-[#242429] inline-flex items-center gap-1.5 transition-colors"
          >
            <Repeat2 className="w-4 h-4 text-[#8E8E93]" />
            <span>{isWarmup ? 'Als Arbeitssatz' : 'Als Aufwärmsatz'}</span>
          </button>

          <button
            type="button"
            onClick={onRemove}
            className="min-h-[38px] px-2 rounded-md text-[14px] font-medium text-[#8E8E93] hover:text-[#F5F5F7] inline-flex items-center gap-1.5 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span>Satz löschen</span>
          </button>
        </div>
      )}
    </div>
  );
}
