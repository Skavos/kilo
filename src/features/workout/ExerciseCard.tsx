import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  ChevronUp,
  Info,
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
  isFocused: boolean;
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
  onShowInfo: (title: string, body: string) => void;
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
  isFocused,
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
  onShowInfo,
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
  const [pinnedNoteDraft, setPinnedNoteDraft] = useState(exercise.pinnedNote ?? '');
  const [editingPinnedNote, setEditingPinnedNote] = useState(false);
  const [dismissedRirKeys, setDismissedRirKeys] = useState<string[]>([]);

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

  // Collapsed 1-line summary when all working sets are completed
  if (allWorkDone && isCollapsed) {
    return (
      <section aria-label={`${exercise.name} erledigt`}>
        <button
          type="button"
          onClick={() => setIsCollapsed(false)}
          className="w-full min-h-[52px] px-3.5 py-3 rounded-lg bg-[#1C1B19] border border-[#2C2B27] hover:bg-[#242320] flex items-center justify-between gap-3 text-left transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Check
              className="w-4 h-4 text-[#3FA36C] shrink-0"
              strokeWidth={2.5}
            />
            <span className="text-sm font-medium text-[#EDEAE4] truncate">
              {exercise.name}
            </span>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#918E86] shrink-0">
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

  return (
    <section
      aria-label={exercise.name}
      className={`rounded-lg bg-[#1C1B19] border border-[#2C2B27] transition-opacity ${
        isFocused
          ? 'border-l-2 border-l-[#E85D2A]'
          : allWorkDone
            ? ''
            : 'opacity-90'
      }`}
    >
      {/* Compact Sticky Exercise Header */}
      <div
        style={{ top: 'var(--workout-header-h, 74px)' }}
        className="sticky z-10 bg-[#1C1B19]/95 backdrop-blur-sm rounded-t-lg px-3.5 pt-3 pb-2 flex items-start justify-between gap-2"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-[15px] font-semibold text-[#EDEAE4] leading-snug tracking-[-0.02em]">
              {exercise.name}
            </h2>
            {isSwapped && (
              <span className="px-1.5 py-0.5 rounded bg-[#242320] text-[10px] font-medium text-[#918E86]">
                Getauscht
              </span>
            )}
            {draft.isAdHoc && (
              <span className="px-1.5 py-0.5 rounded bg-[#242320] text-[10px] font-medium text-[#918E86]">
                Zusatz
              </span>
            )}
          </div>
          <div className="mt-0.5 text-xs text-[#918E86] font-mono tabular-nums">
            {workSets.length > 0
              ? `${draft.repMin}–${draft.repMax} Wdh. · RIR ${draft.targetRir} · ${draft.restSec}s`
              : `Aufwärmen · ${draft.restSec}s`}
            {exercise.isBodyweight && ' · Eigengewicht'}
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0 -mr-1.5 -mt-1">
          {allWorkDone && (
            <button
              type="button"
              onClick={() => setIsCollapsed(true)}
              aria-label={`${exercise.name} einklappen`}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-md text-[#918E86] hover:text-[#EDEAE4]"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              onShowInfo(
                `Vorschlag · ${exercise.name}`,
                draft.progressionExplanation
              )
            }
            aria-label={`Warum diese Vorgabe für ${exercise.name}?`}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-md text-[#5E5C56] hover:text-[#EDEAE4] active:scale-95 transition-colors"
          >
            <Info className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() =>
              setActionMode((prev) => (prev === 'closed' ? 'bar' : 'closed'))
            }
            aria-label="Übungsoptionen"
            aria-expanded={actionMode !== 'closed'}
            className={`min-w-[38px] min-h-[38px] flex items-center justify-center rounded-md active:scale-95 transition-colors ${
              actionMode !== 'closed'
                ? 'text-[#EDEAE4] bg-[#242320]'
                : 'text-[#5E5C56] hover:text-[#EDEAE4]'
            }`}
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Slim 1-Row Exercise Action Bar (Tauschen · Vorziehen · + Aufwärmsatz) */}
      {actionMode !== 'closed' && (
        <div className="border-t border-[#2C2B27] bg-[#141312]/50">
          <div className="px-2.5 py-1 flex items-center gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={() =>
                setActionMode((prev) => (prev === 'swap' ? 'bar' : 'swap'))
              }
              className={`min-h-[36px] px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                actionMode === 'swap'
                  ? 'bg-[#EDEAE4] text-[#141312]'
                  : 'text-[#918E86] hover:text-[#EDEAE4]'
              }`}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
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
              className={`min-h-[36px] px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 shrink-0 disabled:opacity-35 transition-colors ${
                actionMode === 'pull_forward'
                  ? 'bg-[#EDEAE4] text-[#141312]'
                  : 'text-[#918E86] hover:text-[#EDEAE4]'
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Vorziehen</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onInteract();
                onAddSet(draft.planDayExerciseId, 'warmup');
                setActionMode('closed');
              }}
              className="min-h-[36px] px-2.5 rounded-md text-xs font-medium text-[#918E86] hover:text-[#EDEAE4] inline-flex items-center gap-1 shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Aufwärmsatz</span>
            </button>

            {draft.isAdHoc && onRemoveExercise && (
              <button
                type="button"
                onClick={() => {
                  onRemoveExercise(draft.planDayExerciseId);
                  setActionMode('closed');
                }}
                className="min-h-[36px] px-2.5 ml-auto rounded-md text-xs font-medium text-[#5E5C56] hover:text-[#EDEAE4] inline-flex items-center gap-1 shrink-0 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Entfernen</span>
              </button>
            )}
          </div>

          {actionMode === 'swap' && (
            <div className="px-3.5 pb-3 pt-1.5 border-t border-[#2C2B27] space-y-1.5 max-h-56 overflow-y-auto">
              {swapCandidates.length === 0 ? (
                <p className="text-xs text-[#918E86] py-1">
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
                    className="w-full min-h-[44px] px-3 py-1.5 rounded-md bg-[#242320] hover:bg-[#2C2B27] text-left flex items-center justify-between gap-2 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#EDEAE4] truncate">
                        {cand.name}
                      </div>
                      {reasonTag && (
                        <div className="text-[11px] text-[#918E86] font-mono tabular-nums truncate">
                          {reasonTag}
                        </div>
                      )}
                    </div>
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[#5E5C56] shrink-0" />
                  </button>
                ))
              )}
            </div>
          )}

          {actionMode === 'pull_forward' && (
            <div className="px-3.5 pb-3 pt-1.5 border-t border-[#2C2B27] space-y-1.5 max-h-56 overflow-y-auto">
              {pullForwardOptions.map((opt) => (
                <button
                  key={opt.planDayExerciseId}
                  type="button"
                  onClick={() => {
                    onPullForward(opt.planDayExerciseId, draft.planDayExerciseId);
                    setActionMode('closed');
                  }}
                  className="w-full min-h-[44px] px-3 py-1.5 rounded-md bg-[#242320] hover:bg-[#2C2B27] text-left space-y-0.5 transition-colors"
                >
                  <div className="text-sm font-medium text-[#EDEAE4]">
                    {opt.exercise.name}
                  </div>
                  {opt.preFatigueWarning && (
                    <div className="flex items-start gap-1.5 text-[11px] text-[#918E86]">
                      <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] shrink-0 mt-0.5" />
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
        <div className="mx-3.5 mb-2 px-2.5 py-1.5 rounded-md bg-[#242320]/70 flex items-center gap-2 text-xs text-[#918E86]">
          <Pin className="w-3.5 h-3.5 text-[#5E5C56] shrink-0" />
          <span className="truncate">{exercise.pinnedNote}</span>
        </div>
      )}

      {/* Calm BJJ grip note (only after hard sparring) */}
      {draft.gripWarning && (
        <div className="mx-3.5 mb-2 px-2.5 py-1.5 rounded-md bg-[#242320] flex items-start gap-2 text-xs text-[#918E86]">
          <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] shrink-0 mt-0.5" />
          <span>
            Hohe Griffbelastung nach hartem Sparring – griffschonende Alternative über „Tauschen“ verfügbar.
          </span>
        </div>
      )}

      {/* Clean Matrix Header: SATZ | VORHER | KG | WDH | ✓ */}
      <div className="grid grid-cols-[34px_1fr_76px_66px_46px] items-center gap-2 px-3.5 py-1.5 border-y border-[#2C2B27] text-[10px] font-medium uppercase tracking-wider text-[#5E5C56]">
        <span>Satz</span>
        <span>Vorher</span>
        <span className="text-center">kg</span>
        <span className="text-center">Wdh</span>
        <span className="text-center">✓</span>
      </div>

      {/* Warm-up Sets */}
      {warmupSets.length > 0 && (
        <div className="divide-y divide-[#2C2B27]/50 bg-[#141312]/20">
          {warmupSets.map((set) => (
            <SetMatrixRow
              key={set.id}
              set={set}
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
        <div className="border-t border-dashed border-[#2C2B27]" />
      )}

      {/* Working Sets */}
      <div className="divide-y divide-[#2C2B27]/60">
        {workSets.map((set) => (
          <SetMatrixRow
            key={set.id}
            set={set}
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
        <div className="mx-3.5 my-2 px-3 py-2 rounded-md bg-[#242320] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-[#D97706] shrink-0"
            />
            <span className="text-xs text-[#EDEAE4] leading-snug min-w-0">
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
              className="min-h-[34px] px-2.5 rounded-md bg-[#EDEAE4] hover:bg-[#DDD9D0] text-[#141312] text-xs font-semibold active:scale-95 transition-all"
            >
              Übernehmen
            </button>
            <button
              type="button"
              onClick={() =>
                setDismissedRirKeys((prev) => [...prev, passiveRirOffer.key])
              }
              aria-label="Vorschlag verwerfen"
              className="min-w-[30px] min-h-[34px] flex items-center justify-center rounded-md text-[#5E5C56] hover:text-[#EDEAE4]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Slim Footer: RIR | Notiz (left) + "+ Satz" (right) */}
      <div className="border-t border-[#2C2B27] rounded-b-lg">
        <div className="px-2.5 flex items-center justify-between gap-1 min-h-[42px]">
          <div className="flex items-center gap-1">
            {workSets.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setActivePanel((prev) => (prev === 'rir' ? 'none' : 'rir'))
                }
                aria-expanded={activePanel === 'rir'}
                className={`min-h-[34px] px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  activePanel === 'rir'
                    ? 'bg-[#242320] text-[#EDEAE4]'
                    : 'text-[#918E86] hover:text-[#EDEAE4]'
                }`}
              >
                <span>RIR</span>
                {targetWorkSet?.rir !== undefined && (
                  <span className="font-mono tabular-nums text-[11px] font-semibold text-[#EDEAE4]">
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
              className={`min-h-[34px] px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                activePanel === 'note'
                  ? 'bg-[#242320] text-[#EDEAE4]'
                  : 'text-[#918E86] hover:text-[#EDEAE4]'
              }`}
            >
              <span>Notiz</span>
              {hasNoteIndicator && (
                <span
                  aria-label="Notiz vorhanden"
                  className="w-1.5 h-1.5 rounded-full bg-[#EDEAE4]"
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
            className="min-h-[34px] px-2.5 rounded-md text-xs font-medium text-[#918E86] hover:text-[#EDEAE4] inline-flex items-center gap-1 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Satz</span>
          </button>
        </div>

        {/* Clean single-line RIR pills: 0 | 1 | 2 | 3+ */}
        {activePanel === 'rir' && targetWorkSet && (
          <div className="px-3.5 pb-3 pt-1.5 border-t border-[#2C2B27]/80 flex items-center gap-2">
            <span className="text-[11px] font-mono tabular-nums text-[#918E86] shrink-0">
              Satz {targetWorkSet.setIndex}
            </span>
            <div className="flex-1 grid grid-cols-4 gap-1.5">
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
                    className={`min-h-[36px] px-1 rounded-md text-xs font-mono font-semibold tabular-nums transition-colors ${
                      active
                        ? 'bg-[#EDEAE4] text-[#141312]'
                        : 'bg-[#242320] text-[#EDEAE4] hover:bg-[#2C2B27]'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() =>
                onShowInfo(
                  'RIR (Reserve-Wiederholungen)',
                  '0 = am Limit, 1 = noch 1 Wdh. möglich, 2 = noch 2 Wdh. möglich, 3+ = locker. RIR steuert automatisch das Gewicht für das nächste Training.'
                )
              }
              aria-label="Info zu RIR"
              className="min-w-[28px] min-h-[36px] flex items-center justify-center text-[#5E5C56] hover:text-[#EDEAE4] shrink-0"
            >
              <Info className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Compact Notes Panel */}
        {activePanel === 'note' && targetAnySet && (
          <div className="px-3.5 pb-3.5 pt-2 border-t border-[#2C2B27]/80 space-y-2.5">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[#918E86] font-medium">
                  <Pin className="w-3 h-3" />
                  Geräte- / Technik-Notiz (dauerhaft)
                </label>
                {editingPinnedNote && (
                  <button
                    type="button"
                    onClick={() => {
                      onSavePinnedNote(exercise.id, pinnedNoteDraft.trim());
                      setEditingPinnedNote(false);
                    }}
                    className="text-xs font-semibold text-[#EDEAE4] px-1.5"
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
                className="w-full min-h-[40px] px-3 rounded-md bg-[#242320] border border-transparent text-xs text-[#EDEAE4] placeholder:text-[#5E5C56] focus:outline-none focus:border-[#EDEAE4]"
              />
            </div>

            <div className="space-y-1">
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[#918E86] font-medium">
                <StickyNote className="w-3 h-3" />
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
                className="w-full min-h-[40px] px-3 rounded-md bg-[#242320] border border-transparent text-xs text-[#EDEAE4] placeholder:text-[#5E5C56] focus:outline-none focus:border-[#EDEAE4]"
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

  return (
    <div>
      <div
        onClick={onFocusRow}
        className={`grid grid-cols-[34px_1fr_76px_66px_46px] items-center gap-2 px-3.5 py-1.5 min-h-[54px] transition-colors ${
          set.completed
            ? 'bg-[#3FA36C]/[0.06]'
            : isSelected || isMenuOpen
              ? 'bg-[#242320]/50'
              : ''
        }`}
      >
        {/* Borderless JetBrains Mono set digit (still tappable for type/delete menu) */}
        <div className="flex items-center">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMenu();
            }}
            aria-expanded={isMenuOpen}
            aria-label={`Optionen für ${isWarmup ? `Aufwärmsatz W${set.setIndex}` : `Satz ${set.setIndex}`}`}
            className={`inline-flex items-center justify-center w-8 h-8 rounded-md font-mono font-medium tabular-nums transition-colors active:scale-95 ${
              isMenuOpen
                ? 'bg-[#EDEAE4] text-[#141312] text-xs'
                : isWarmup
                  ? 'text-[#5E5C56] hover:bg-[#242320] text-xs'
                  : set.completed
                    ? 'text-[#918E86] hover:bg-[#242320] text-xs'
                    : 'text-[#EDEAE4] hover:bg-[#242320] text-xs'
            }`}
          >
            {isWarmup ? `W${set.setIndex}` : set.setIndex}
          </button>
        </div>

        {/* Previous performance + subtle inline RIR */}
        <div className="min-w-0">
          <div
            className={`text-xs font-mono tabular-nums truncate ${
              isWarmup ? 'text-[#5E5C56]' : 'text-[#918E86]'
            }`}
          >
            {displayPrev}
          </div>
          {set.rir !== undefined && (
            <div className="mt-0.5 text-[10px] font-mono tabular-nums text-[#EDEAE4]">
              RIR {set.rir === 3 ? '3+' : set.rir}
            </div>
          )}
        </div>

        {/* Weight Input (kg) — soft #242320 surface, no hard border until focus */}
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
          className={`w-full min-h-[42px] px-1.5 rounded-md bg-[#242320] border border-transparent focus:border-[#EDEAE4] focus:outline-none text-center text-sm font-mono font-medium tabular-nums transition-colors ${
            isWarmup ? 'text-[#918E86]' : 'text-[#EDEAE4]'
          }`}
        />

        {/* Reps (Wdh.) Input — soft #242320 surface, no hard border until focus */}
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
          className={`w-full min-h-[42px] px-1.5 rounded-md bg-[#242320] border border-transparent focus:border-[#EDEAE4] focus:outline-none text-center text-sm font-mono font-medium tabular-nums transition-colors ${
            isWarmup ? 'text-[#918E86]' : 'text-[#EDEAE4]'
          }`}
        />

        {/* 1-Tap Checkmark Button */}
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
          className={`w-[46px] h-[44px] justify-self-end rounded-md flex items-center justify-center active:scale-95 transition-all ${
            set.completed
              ? 'bg-[#3FA36C] text-[#141312]'
              : isWarmup
                ? 'bg-[#242320] text-[#5E5C56] hover:text-[#918E86]'
                : 'bg-[#242320] text-[#918E86] hover:text-[#EDEAE4]'
          }`}
        >
          <Check className="w-5 h-5" strokeWidth={set.completed ? 2.75 : 2} />
        </button>
      </div>

      {/* Flat 1-Row Set Action Strip directly below tapped set */}
      {isMenuOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="px-3.5 py-1.5 bg-[#141312]/70 border-t border-[#2C2B27] flex items-center justify-between gap-2"
        >
          <button
            type="button"
            onClick={onToggleType}
            className="min-h-[34px] px-2.5 rounded-md text-xs font-medium text-[#918E86] hover:text-[#EDEAE4] inline-flex items-center gap-1.5 transition-colors"
          >
            <Repeat2 className="w-3.5 h-3.5" />
            <span>{isWarmup ? 'Als Arbeitssatz' : 'Als Aufwärmsatz'}</span>
          </button>

          <button
            type="button"
            onClick={onRemove}
            className="min-h-[34px] px-2.5 rounded-md text-xs font-medium text-[#918E86] hover:text-[#EDEAE4] inline-flex items-center gap-1.5 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Satz löschen</span>
          </button>
        </div>
      )}
    </div>
  );
}
