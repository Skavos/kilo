import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  Info,
  MoreHorizontal,
  Pin,
  Plus,
  Repeat2,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { computePassiveRirSuggestion } from '../../engine/progression';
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
  allExercises: Exercise[];
  laterExercises: { planDayExerciseId: string; exercise: Exercise }[];
  gymProfile?: GymProfile;
  historicalExerciseIds: Set<string>;
  lastPerformanceByExerciseId: Map<string, string>;
  preferLowGrip: boolean;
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
  { label: '0 Limit', value: 0 },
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

export function ExerciseCard({
  draft,
  exercise,
  allExercises,
  laterExercises,
  gymProfile,
  historicalExerciseIds,
  lastPerformanceByExerciseId,
  preferLowGrip,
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
  const [activePanel, setActivePanel] = useState<'none' | 'rir' | 'note'>('none');
  const [manualSetId, setManualSetId] = useState<string | null>(null);
  const [activeSetMenuId, setActiveSetMenuId] = useState<string | null>(null);
  const [actionMode, setActionMode] = useState<'closed' | 'bar' | 'swap' | 'pull_forward'>('closed');
  const [pinnedNoteDraft, setPinnedNoteDraft] = useState(exercise.pinnedNote ?? '');
  const [editingPinnedNote, setEditingPinnedNote] = useState(false);
  const [dismissedRirKeys, setDismissedRirKeys] = useState<string[]>([]);

  // Close set action strip on any outside click
  useEffect(() => {
    if (!activeSetMenuId) return;
    const handleOutside = () => setActiveSetMenuId(null);
    document.addEventListener('click', handleOutside);
    return () => document.removeEventListener('click', handleOutside);
  }, [activeSetMenuId]);

  const warmupSets = draft.sets.filter((s) => s.setType === 'warmup');
  const workSets = draft.sets.filter((s) => s.setType === 'work');
  const completedWork = workSets.filter((s) => s.completed).length;
  const allWorkDone = workSets.length > 0 && completedWork === workSets.length;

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
      className={`rounded-lg bg-[#18181B] border border-[#27272A] border-l-[3px] ${
        allWorkDone ? 'border-l-[#3F3F46]' : 'border-l-[#F4F4F5]'
      }`}
    >
      {/* Compact Sticky Exercise Header */}
      <div
        style={{ top: 'var(--workout-header-h, 76px)' }}
        className="sticky z-10 bg-[#18181B]/95 backdrop-blur-sm rounded-tr-lg px-3.5 pt-3 pb-2 flex items-start justify-between gap-2"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-semibold text-[#F4F4F5] leading-snug tracking-tight">
              {exercise.name}
            </h2>
            {isSwapped && (
              <span className="px-1.5 py-0.5 rounded bg-[#111113] border border-[#27272A] text-[10px] font-medium uppercase tracking-wider text-[#A1A1AA]">
                Getauscht
              </span>
            )}
            {draft.isAdHoc && (
              <span className="px-1.5 py-0.5 rounded bg-[#111113] border border-[#27272A] text-[10px] font-medium uppercase tracking-wider text-[#A1A1AA]">
                Zusatz
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 mt-0.5 text-xs text-[#A1A1AA] tabular-nums flex-wrap">
            <span>
              Ziel: {workSets.length > 0 ? `${draft.repMin}–${draft.repMax} Reps @ ${draft.targetRir} RIR` : 'Aufwärmen'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{draft.restSec}s</span>
            {exercise.isBodyweight && (
              <>
                <span aria-hidden="true">·</span>
                <span>Eigengewicht</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0 -mr-1.5 -mt-1">
          <button
            type="button"
            onClick={() =>
              onShowInfo(
                `Vorschlag · ${exercise.name}`,
                draft.progressionExplanation
              )
            }
            aria-label={`Warum diese Vorgabe für ${exercise.name}?`}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-md text-[#71717A] hover:text-[#F4F4F5] active:scale-95 transition-colors"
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
            className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-md active:scale-95 transition-colors ${
              actionMode !== 'closed'
                ? 'text-[#F4F4F5] bg-[#27272A]/60'
                : 'text-[#71717A] hover:text-[#F4F4F5]'
            }`}
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Slim 1-Row Exercise Action Bar (Tauschen · Vorziehen · + Warm-up) */}
      {actionMode !== 'closed' && (
        <div className="border-t border-[#27272A] bg-[#111113]/60">
          <div className="px-2.5 py-1 flex items-center gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={() =>
                setActionMode((prev) => (prev === 'swap' ? 'bar' : 'swap'))
              }
              className={`min-h-[38px] px-2.5 rounded text-xs font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                actionMode === 'swap'
                  ? 'bg-[#F4F4F5] text-[#111113]'
                  : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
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
              className={`min-h-[38px] px-2.5 rounded text-xs font-medium inline-flex items-center gap-1.5 shrink-0 disabled:opacity-35 transition-colors ${
                actionMode === 'pull_forward'
                  ? 'bg-[#F4F4F5] text-[#111113]'
                  : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Vorziehen</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onAddSet(draft.planDayExerciseId, 'warmup');
                setActionMode('closed');
              }}
              className="min-h-[38px] px-2.5 rounded text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1 shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Warm-up</span>
            </button>

            {draft.isAdHoc && onRemoveExercise && (
              <button
                type="button"
                onClick={() => {
                  onRemoveExercise(draft.planDayExerciseId);
                  setActionMode('closed');
                }}
                className="min-h-[38px] px-2.5 ml-auto rounded text-xs font-medium text-[#71717A] hover:text-[#F4F4F5] inline-flex items-center gap-1 shrink-0 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Entfernen</span>
              </button>
            )}
          </div>

          {actionMode === 'swap' && (
            <div className="px-3.5 pb-3 pt-1.5 border-t border-[#27272A]/80 space-y-1.5 max-h-56 overflow-y-auto">
              {swapCandidates.length === 0 ? (
                <p className="text-xs text-[#A1A1AA] py-1">
                  Keine passende Alternative mit gleichem Bewegungsmuster gefunden.
                </p>
              ) : (
                swapCandidates.map(({ exercise: cand, reasonTag }) => (
                  <button
                    key={cand.id}
                    type="button"
                    onClick={() => {
                      onSwapExercise(draft.planDayExerciseId, cand.id);
                      setActionMode('closed');
                    }}
                    className="w-full min-h-[44px] px-3 py-1.5 rounded bg-[#18181B] border border-[#27272A] hover:border-[#F4F4F5] text-left flex items-center justify-between gap-2 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#F4F4F5] truncate">
                        {cand.name}
                      </div>
                      {reasonTag && (
                        <div className="text-[11px] text-[#A1A1AA] tabular-nums truncate">
                          {reasonTag}
                        </div>
                      )}
                    </div>
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                  </button>
                ))
              )}
            </div>
          )}

          {actionMode === 'pull_forward' && (
            <div className="px-3.5 pb-3 pt-1.5 border-t border-[#27272A]/80 space-y-1.5 max-h-56 overflow-y-auto">
              {pullForwardOptions.map((opt) => (
                <button
                  key={opt.planDayExerciseId}
                  type="button"
                  onClick={() => {
                    onPullForward(opt.planDayExerciseId, draft.planDayExerciseId);
                    setActionMode('closed');
                  }}
                  className="w-full min-h-[44px] px-3 py-1.5 rounded bg-[#18181B] border border-[#27272A] hover:border-[#F4F4F5] text-left space-y-0.5 transition-colors"
                >
                  <div className="text-sm font-medium text-[#F4F4F5]">
                    {opt.exercise.name}
                  </div>
                  {opt.preFatigueWarning && (
                    <div className="flex items-start gap-1.5 text-[11px] text-[#A1A1AA]">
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

      {/* Pinned equipment / technique note (if present) */}
      {exercise.pinnedNote && activePanel !== 'note' && (
        <div className="mx-3.5 mb-2 px-2.5 py-1.5 rounded bg-[#111113]/80 border border-[#27272A] flex items-center gap-2 text-xs text-[#A1A1AA]">
          <Pin className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
          <span className="truncate">{exercise.pinnedNote}</span>
        </div>
      )}

      {/* Calm BJJ grip note (only after hard sparring, monochrome with subtle amber icon) */}
      {draft.gripWarning && (
        <div className="mx-3.5 mb-2 px-2.5 py-1.5 rounded bg-[#111113] border border-[#27272A] flex items-start gap-2 text-xs text-[#A1A1AA]">
          <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] shrink-0 mt-0.5" />
          <span>
            Hohe Griffbelastung nach hartem Sparring – griffschonende Alternative über „Tauschen“ verfügbar.
          </span>
        </div>
      )}

      {/* Uniform C.R.A.P. Matrix Header: Satz | Vorher | kg | Reps | ✓ */}
      <div className="grid grid-cols-[40px_1fr_76px_68px_52px] items-center gap-2 px-3.5 py-1.5 border-y border-[#27272A] bg-[#111113]/40 text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
        <span>Satz</span>
        <span>Vorher</span>
        <span className="text-center">kg</span>
        <span className="text-center">Reps</span>
        <span className="text-center">✓</span>
      </div>

      {/* Warm-up Sets */}
      {warmupSets.length > 0 && (
        <div className="divide-y divide-[#27272A]/50 bg-[#111113]/25">
          {warmupSets.map((set) => (
            <SetMatrixRow
              key={set.id}
              set={set}
              isSelected={activePanel !== 'none' && targetAnySet?.id === set.id}
              isMenuOpen={activeSetMenuId === set.id}
              onToggleMenu={() =>
                setActiveSetMenuId((prev) => (prev === set.id ? null : set.id))
              }
              onFocusRow={() => {
                setManualSetId(set.id);
                setActiveSetMenuId(null);
              }}
              onUpdateField={(field, val) =>
                onUpdateSetField(draft.planDayExerciseId, set.id, field, val)
              }
              onToggleComplete={() => {
                setActiveSetMenuId(null);
                onToggleSetComplete(draft.planDayExerciseId, set.id);
              }}
              onToggleType={() => {
                setActiveSetMenuId(null);
                onToggleSetType(draft.planDayExerciseId, set.id);
              }}
              onRemove={() => {
                setActiveSetMenuId(null);
                onRemoveSet(draft.planDayExerciseId, set.id);
              }}
            />
          ))}
        </div>
      )}

      {/* Subtle dashed separation between Warm-up and Working Sets */}
      {warmupSets.length > 0 && workSets.length > 0 && (
        <div className="border-t border-dashed border-[#27272A]" />
      )}

      {/* Working Sets */}
      <div className="divide-y divide-[#27272A]/70">
        {workSets.map((set) => (
          <SetMatrixRow
            key={set.id}
            set={set}
            isSelected={activePanel === 'rir' && targetWorkSet?.id === set.id}
            isMenuOpen={activeSetMenuId === set.id}
            onToggleMenu={() =>
              setActiveSetMenuId((prev) => (prev === set.id ? null : set.id))
            }
            onFocusRow={() => {
              setManualSetId(set.id);
              setActiveSetMenuId(null);
            }}
            onUpdateField={(field, val) =>
              onUpdateSetField(draft.planDayExerciseId, set.id, field, val)
            }
            onToggleComplete={() => {
              setManualSetId(null);
              setActiveSetMenuId(null);
              onToggleSetComplete(draft.planDayExerciseId, set.id);
            }}
            onToggleType={() => {
              setActiveSetMenuId(null);
              onToggleSetType(draft.planDayExerciseId, set.id);
            }}
            onRemove={() => {
              setActiveSetMenuId(null);
              onRemoveSet(draft.planDayExerciseId, set.id);
            }}
          />
        ))}
      </div>

      {/* Passive optional live RIR reduction chip (ONLY on loggedRir===0 && targetRir>=2) */}
      {passiveRirOffer && (
        <div className="mx-3.5 my-2 px-2.5 py-2 rounded-md bg-[#111113] border border-[#27272A] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-[#D97706] shrink-0"
            />
            <span className="text-xs text-[#F4F4F5] leading-snug min-w-0">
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
              className="min-h-[34px] px-2.5 rounded bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#111113] text-xs font-semibold active:scale-95 transition-all"
            >
              Übernehmen
            </button>
            <button
              type="button"
              onClick={() =>
                setDismissedRirKeys((prev) => [...prev, passiveRirOffer.key])
              }
              aria-label="Vorschlag verwerfen"
              className="min-w-[32px] min-h-[34px] flex items-center justify-center rounded text-[#71717A] hover:text-[#F4F4F5]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Slim Footer: RIR | Notiz (left) + "+ Satz" (right) */}
      <div className="border-t border-[#27272A] bg-[#111113]/30 rounded-br-lg">
        <div className="px-2.5 flex items-center justify-between gap-1 min-h-[42px]">
          <div className="flex items-center gap-1">
            {workSets.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setActivePanel((prev) => (prev === 'rir' ? 'none' : 'rir'))
                }
                aria-expanded={activePanel === 'rir'}
                className={`min-h-[36px] px-2.5 rounded text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  activePanel === 'rir'
                    ? 'bg-[#27272A] text-[#F4F4F5]'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                <span>RIR</span>
                {targetWorkSet?.rir !== undefined && (
                  <span className="tabular-nums text-[11px] font-semibold text-[#F4F4F5]">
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
              className={`min-h-[36px] px-2.5 rounded text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                activePanel === 'note'
                  ? 'bg-[#27272A] text-[#F4F4F5]'
                  : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
              }`}
            >
              <span>Notiz</span>
              {hasNoteIndicator && (
                <span
                  aria-label="Notiz vorhanden"
                  className="w-1.5 h-1.5 rounded-full bg-[#F4F4F5]"
                />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => onAddSet(draft.planDayExerciseId, 'work')}
            className="min-h-[36px] px-2.5 rounded text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Satz</span>
          </button>
        </div>

        {/* Single-line compact RIR Pill Row */}
        {activePanel === 'rir' && targetWorkSet && (
          <div className="px-3.5 pb-3 pt-1.5 border-t border-[#27272A]/70 flex items-center gap-2">
            <span className="text-[11px] font-medium text-[#A1A1AA] tabular-nums shrink-0">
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
                    className={`min-h-[38px] px-1 rounded-md border text-xs font-semibold tabular-nums transition-colors ${
                      active
                        ? 'bg-[#F4F4F5] border-[#F4F4F5] text-[#111113]'
                        : 'bg-[#111113] border-[#27272A] text-[#F4F4F5] hover:border-[#3F3F46]'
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
          <div className="px-3.5 pb-3.5 pt-2 border-t border-[#27272A]/70 space-y-2.5">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#A1A1AA] font-medium">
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
                    className="text-xs font-semibold text-[#F4F4F5] px-1.5"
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
                className="w-full min-h-[40px] px-3 rounded-md bg-[#111113] border border-[#27272A] text-xs text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:border-[#F4F4F5]"
              />
            </div>

            <div className="space-y-1">
              <label className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#A1A1AA] font-medium">
                <StickyNote className="w-3 h-3" />
                Tages-Notiz (nur heute · Satz {targetAnySet.setIndex})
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
                placeholder="z. B. letzter Rep langsam"
                className="w-full min-h-[40px] px-3 rounded-md bg-[#111113] border border-[#27272A] text-xs text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:border-[#F4F4F5]"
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

  return (
    <div>
      <div
        onClick={onFocusRow}
        className={`grid grid-cols-[40px_1fr_76px_68px_52px] items-center gap-2 px-3.5 py-1.5 min-h-[56px] transition-colors ${
          set.completed
            ? 'bg-[#34D399]/[0.05]'
            : isSelected || isMenuOpen
              ? 'bg-[#27272A]/40'
              : ''
        }`}
      >
        {/* Tappable Set Number Badge (opens flat 1-row set action bar below) */}
        <div className="flex items-center">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMenu();
            }}
            aria-expanded={isMenuOpen}
            aria-label={`Optionen für ${isWarmup ? `Warm-up W${set.setIndex}` : `Satz ${set.setIndex}`}`}
            className={`inline-flex items-center justify-center w-8 h-8 rounded text-xs font-bold tabular-nums border transition-colors active:scale-95 ${
              isMenuOpen
                ? 'bg-[#F4F4F5] border-[#F4F4F5] text-[#111113]'
                : isWarmup
                  ? 'bg-[#111113] border-[#27272A] hover:border-[#52525B] text-[#71717A] text-[11px]'
                  : set.completed
                    ? 'bg-[#27272A] border-[#3F3F46] text-[#A1A1AA]'
                    : 'bg-[#111113] border-[#27272A] hover:border-[#52525B] text-[#F4F4F5]'
            }`}
          >
            {isWarmup ? `W${set.setIndex}` : set.setIndex}
          </button>
        </div>

        {/* Previous performance + subtle inline RIR */}
        <div className="min-w-0">
          <div
            className={`text-xs tabular-nums truncate ${
              isWarmup ? 'text-[#71717A]' : 'text-[#A1A1AA]'
            }`}
          >
            {set.previousLabel}
          </div>
          {set.rir !== undefined && (
            <div className="mt-0.5 text-[10px] tabular-nums text-[#F4F4F5] font-medium">
              RIR {set.rir === 3 ? '3+' : set.rir}
            </div>
          )}
        </div>

        {/* Weight Input (kg) */}
        <input
          type="text"
          inputMode="decimal"
          aria-label={`${isWarmup ? 'Warm-up' : 'Arbeitssatz'} ${set.setIndex} Gewicht in kg`}
          value={set.weightKg}
          onFocus={(e) => {
            onFocusRow();
            e.currentTarget.select();
          }}
          onChange={(e) => onUpdateField('weightKg', e.target.value)}
          className={`w-full min-h-[44px] px-1.5 rounded-md bg-[#111113] border text-center text-sm font-semibold tabular-nums focus:outline-none focus:border-[#F4F4F5] ${
            isWarmup
              ? 'border-[#27272A]/70 text-[#A1A1AA]'
              : 'border-[#27272A] text-[#F4F4F5]'
          }`}
        />

        {/* Reps Input */}
        <input
          type="text"
          inputMode="numeric"
          aria-label={`${isWarmup ? 'Warm-up' : 'Arbeitssatz'} ${set.setIndex} Wiederholungen`}
          value={set.reps}
          onFocus={(e) => {
            onFocusRow();
            e.currentTarget.select();
          }}
          onChange={(e) => onUpdateField('reps', e.target.value)}
          className={`w-full min-h-[44px] px-1.5 rounded-md bg-[#111113] border text-center text-sm font-semibold tabular-nums focus:outline-none focus:border-[#F4F4F5] ${
            isWarmup
              ? 'border-[#27272A]/70 text-[#A1A1AA]'
              : 'border-[#27272A] text-[#F4F4F5]'
          }`}
        />

        {/* 1-Tap Checkmark Button (48x48px) — ONLY semantic green in workout */}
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
          className={`w-[48px] h-[48px] justify-self-end rounded-md border flex items-center justify-center active:scale-95 transition-all ${
            set.completed
              ? 'bg-[#34D399] border-[#34D399] text-[#111113]'
              : isWarmup
                ? 'bg-[#111113] border-[#27272A] text-[#71717A] hover:border-[#3F3F46]'
                : 'bg-[#111113] border-[#27272A] text-[#F4F4F5] hover:border-[#3F3F46]'
          }`}
        >
          <Check className="w-5 h-5" strokeWidth={set.completed ? 2.75 : 2} />
        </button>
      </div>

      {/* Flat 1-Row Set Action Strip directly below tapped set */}
      {isMenuOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="px-3.5 py-1.5 bg-[#111113] border-t border-[#27272A]/80 flex items-center justify-between gap-2"
        >
          <button
            type="button"
            onClick={onToggleType}
            className="min-h-[36px] px-2.5 rounded text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1.5 transition-colors"
          >
            <Repeat2 className="w-3.5 h-3.5" />
            <span>{isWarmup ? 'Als Arbeitssatz' : 'Als Warm-up'}</span>
          </button>

          <button
            type="button"
            onClick={onRemove}
            className="min-h-[36px] px-2.5 rounded text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1.5 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Satz löschen</span>
          </button>
        </div>
      )}
    </div>
  );
}
