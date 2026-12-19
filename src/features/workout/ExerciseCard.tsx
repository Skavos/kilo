import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  Info,
  MoreHorizontal,
  Pin,
  Plus,
  StickyNote,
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
  preferLowGrip,
  onUpdateSetField,
  onToggleSetComplete,
  onAddSet,
  onRemoveSet,
  onSwapExercise,
  onPullForward,
  onSavePinnedNote,
  onShowInfo,
}: ExerciseCardProps) {
  const [activePanel, setActivePanel] = useState<'none' | 'rir' | 'note'>('none');
  const [manualSetId, setManualSetId] = useState<string | null>(null);
  const [busyMenuMode, setBusyMenuMode] = useState<'closed' | 'menu' | 'swap' | 'pull_forward'>('closed');
  const [pinnedNoteDraft, setPinnedNoteDraft] = useState(exercise.pinnedNote ?? '');
  const [editingPinnedNote, setEditingPinnedNote] = useState(false);
  const [dismissedRirKeys, setDismissedRirKeys] = useState<string[]>([]);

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
    busyMenuMode === 'swap'
      ? findSwapCandidates({
          currentExercise: exercise,
          allExercises,
          gymProfile,
          historicalExerciseIds,
          preferLowGrip,
        })
      : [];

  const pullForwardOptions =
    busyMenuMode === 'pull_forward'
      ? evaluatePullForwardOptions({
          skippedExercise: exercise,
          laterExercises,
        })
      : [];

  const leftEdgeColor = allWorkDone
    ? 'border-l-[#52B788]'
    : 'border-l-[#84A98C]';

  const isSwapped = draft.exerciseId !== draft.plannedExerciseId;
  const hasNoteIndicator = Boolean(
    exercise.pinnedNote?.trim() || draft.sets.some((s) => Boolean(s.sessionNote?.trim()))
  );

  return (
    <section
      aria-label={exercise.name}
      className={`rounded-lg bg-[#1A1A1E] border border-[#2E2E36] border-l-[3px] ${leftEdgeColor}`}
    >
      {/* Compact Sticky Exercise Header (stays clearly visible under main progress bar) */}
      <div
        style={{ top: 'var(--workout-header-h, 76px)' }}
        className="sticky z-10 bg-[#1A1A1E]/95 backdrop-blur-sm rounded-tr-lg px-3.5 pt-3 pb-2 flex items-start justify-between gap-2"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-semibold text-[#F4F4F5] leading-snug tracking-tight">
              {exercise.name}
            </h2>
            {isSwapped && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#111113] border border-[#84A98C]/50 text-[10px] font-semibold uppercase tracking-wider text-[#84A98C]">
                <ArrowLeftRight className="w-2.5 h-2.5" />
                Swap
              </span>
            )}
            {draft.isAdHoc && (
              <span className="px-1.5 py-0.5 rounded bg-[#111113] border border-[#2E2E36] text-[10px] font-semibold uppercase tracking-wider text-[#9A9AA6]">
                Zusatz
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 mt-0.5 text-xs text-[#9A9AA6] tabular-nums flex-wrap">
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
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-md text-[#9A9AA6] hover:text-[#84A98C] active:scale-95 transition-colors"
          >
            <Info className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() =>
              setBusyMenuMode((prev) => (prev === 'closed' ? 'menu' : 'closed'))
            }
            aria-label="Gerät besetzt oder Übungsoptionen"
            aria-expanded={busyMenuMode !== 'closed'}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-md text-[#9A9AA6] hover:text-[#F4F4F5] active:scale-95 transition-colors"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Pinned equipment / technique note (if present) */}
      {exercise.pinnedNote && activePanel !== 'note' && (
        <div className="mx-3.5 mb-2 px-2.5 py-1.5 rounded bg-[#111113]/80 border border-[#2E2E36] flex items-center gap-2 text-xs text-[#9A9AA6]">
          <Pin className="w-3.5 h-3.5 text-[#84A98C] shrink-0" />
          <span className="truncate">{exercise.pinnedNote}</span>
        </div>
      )}

      {/* Calm BJJ grip warning (only after hard sparring) */}
      {draft.gripWarning && (
        <div className="mx-3.5 mb-2 px-2.5 py-2 rounded bg-[#F59E0B]/10 border border-[#F59E0B]/35 flex items-start gap-2 text-xs text-[#F59E0B]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Hohe Griffbelastung nach hartem Sparring – griffschonende Alternative per 1-Tap-Swap verfügbar.
          </span>
        </div>
      )}

      {/* "Maschine besetzt" Menu */}
      {busyMenuMode !== 'closed' && (
        <div className="mx-3.5 mb-3 rounded-md bg-[#111113] border border-[#2E2E36] p-3 space-y-2.5">
          {busyMenuMode === 'menu' && (
            <>
              <p className="text-[11px] uppercase tracking-wider text-[#9A9AA6] font-medium">
                Maschine besetzt / Optionen
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setBusyMenuMode('swap')}
                  className="min-h-[46px] px-3 rounded-md bg-[#1A1A1E] border border-[#84A98C]/50 text-[#84A98C] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                  1-Tap-Swap
                </button>
                <button
                  type="button"
                  onClick={() => setBusyMenuMode('pull_forward')}
                  disabled={laterExercises.length === 0}
                  className="min-h-[46px] px-3 rounded-md bg-[#1A1A1E] border border-[#2E2E36] text-[#F4F4F5] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
                >
                  <ArrowUpRight className="w-4 h-4" />
                  Vorziehen
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  onAddSet(draft.planDayExerciseId, 'warmup');
                  setBusyMenuMode('closed');
                }}
                className="w-full min-h-[42px] px-3 rounded-md bg-[#1A1A1E] border border-[#2E2E36] text-[#9A9AA6] hover:text-[#F4F4F5] text-xs font-medium inline-flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Warm-up-Satz hinzufügen
              </button>
            </>
          )}

          {busyMenuMode === 'swap' && (
            <>
              <div className="flex items-center justify-between">
                <p className="text-[11px] uppercase tracking-wider text-[#84A98C] font-medium">
                  1-Tap-Swap (gleiches Muster)
                </p>
                <button
                  type="button"
                  onClick={() => setBusyMenuMode('menu')}
                  className="text-xs text-[#9A9AA6] underline min-h-[36px] px-2"
                >
                  Zurück
                </button>
              </div>
              {swapCandidates.length === 0 ? (
                <p className="text-xs text-[#9A9AA6]">
                  Keine nicht-ausgeschlossene Alternative mit identischem Bewegungsmuster & Typ im aktiven Gym-Profil gefunden.
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {swapCandidates.map(({ exercise: cand, reasonTag }) => (
                    <button
                      key={cand.id}
                      type="button"
                      onClick={() => {
                        onSwapExercise(draft.planDayExerciseId, cand.id);
                        setBusyMenuMode('closed');
                      }}
                      className="w-full min-h-[48px] px-3 py-2 rounded-md bg-[#1A1A1E] border border-[#2E2E36] hover:border-[#84A98C] text-left flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#F4F4F5] truncate">
                          {cand.name}
                        </div>
                        {reasonTag && (
                          <div className="text-[11px] text-[#84A98C]">{reasonTag}</div>
                        )}
                      </div>
                      <ArrowLeftRight className="w-4 h-4 text-[#9A9AA6] shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {busyMenuMode === 'pull_forward' && (
            <>
              <div className="flex items-center justify-between">
                <p className="text-[11px] uppercase tracking-wider text-[#84A98C] font-medium">
                  Spätere Übung vorziehen
                </p>
                <button
                  type="button"
                  onClick={() => setBusyMenuMode('menu')}
                  className="text-xs text-[#9A9AA6] underline min-h-[36px] px-2"
                >
                  Zurück
                </button>
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {pullForwardOptions.map((opt) => (
                  <button
                    key={opt.planDayExerciseId}
                    type="button"
                    onClick={() => {
                      onPullForward(opt.planDayExerciseId, draft.planDayExerciseId);
                      setBusyMenuMode('closed');
                    }}
                    className="w-full min-h-[48px] px-3 py-2 rounded-md bg-[#1A1A1E] border border-[#2E2E36] hover:border-[#84A98C] text-left space-y-1"
                  >
                    <div className="text-sm font-medium text-[#F4F4F5]">
                      {opt.exercise.name}
                    </div>
                    {opt.preFatigueWarning && (
                      <div className="flex items-start gap-1.5 text-[11px] text-[#F59E0B]">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{opt.preFatigueWarning}</span>
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Uniform C.R.A.P. Matrix Header: Satz | Vorher | kg | Reps | ✓ */}
      <div className="grid grid-cols-[40px_1fr_76px_68px_52px] items-center gap-2 px-3.5 py-1.5 border-y border-[#2E2E36]/80 bg-[#111113]/40 text-[11px] font-semibold uppercase tracking-wider text-[#9A9AA6]">
        <span>Satz</span>
        <span>Vorher</span>
        <span className="text-center">kg</span>
        <span className="text-center">Reps</span>
        <span className="text-center">✓</span>
      </div>

      {/* Warm-up Sets */}
      {warmupSets.length > 0 && (
        <div className="divide-y divide-[#2E2E36]/40 bg-[#111113]/25">
          {warmupSets.map((set) => (
            <SetMatrixRow
              key={set.id}
              set={set}
              isSelected={activePanel !== 'none' && targetAnySet?.id === set.id}
              onFocusRow={() => setManualSetId(set.id)}
              onUpdateField={(field, val) =>
                onUpdateSetField(draft.planDayExerciseId, set.id, field, val)
              }
              onToggleComplete={() => onToggleSetComplete(draft.planDayExerciseId, set.id)}
              onRemove={
                set.isExtra && !set.completed
                  ? () => onRemoveSet(draft.planDayExerciseId, set.id)
                  : undefined
              }
            />
          ))}
        </div>
      )}

      {/* Subtle dashed separation between Warm-up and Working Sets */}
      {warmupSets.length > 0 && workSets.length > 0 && (
        <div className="border-t border-dashed border-[#2E2E36]" />
      )}

      {/* Working Sets */}
      <div className="divide-y divide-[#2E2E36]/60">
        {workSets.map((set) => (
          <SetMatrixRow
            key={set.id}
            set={set}
            isSelected={activePanel === 'rir' && targetWorkSet?.id === set.id}
            onFocusRow={() => setManualSetId(set.id)}
            onUpdateField={(field, val) =>
              onUpdateSetField(draft.planDayExerciseId, set.id, field, val)
            }
            onToggleComplete={() => {
              setManualSetId(null);
              onToggleSetComplete(draft.planDayExerciseId, set.id);
            }}
            onRemove={
              set.isExtra && !set.completed
                ? () => onRemoveSet(draft.planDayExerciseId, set.id)
                : undefined
            }
          />
        ))}
      </div>

      {/* Passive optional live RIR reduction chip (ONLY on loggedRir===0 && targetRir>=2) */}
      {passiveRirOffer && (
        <div className="mx-3.5 my-2 px-2.5 py-2 rounded-md bg-[#F59E0B]/10 border border-[#F59E0B]/40 flex items-center justify-between gap-2">
          <span className="text-xs text-[#F4F4F5] leading-snug min-w-0">
            {passiveRirOffer.suggestion.message}
          </span>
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
              className="min-h-[34px] px-2.5 rounded bg-[#84A98C] text-[#111113] text-xs font-semibold active:scale-95 transition-transform"
            >
              Übernehmen
            </button>
            <button
              type="button"
              onClick={() =>
                setDismissedRirKeys((prev) => [...prev, passiveRirOffer.key])
              }
              aria-label="Vorschlag verwerfen"
              className="min-w-[32px] min-h-[34px] flex items-center justify-center rounded text-[#9A9AA6] hover:text-[#F4F4F5]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Slim Footer: RIR | Notiz (left) + "+ Satz" (right) */}
      <div className="border-t border-[#2E2E36]/80 bg-[#111113]/30 rounded-br-lg">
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
                    ? 'bg-[#84A98C]/15 text-[#84A98C]'
                    : 'text-[#9A9AA6] hover:text-[#F4F4F5]'
                }`}
              >
                <span>RIR</span>
                {targetWorkSet?.rir !== undefined && (
                  <span className="tabular-nums text-[11px] font-semibold text-[#84A98C]">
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
                  ? 'bg-[#84A98C]/15 text-[#84A98C]'
                  : 'text-[#9A9AA6] hover:text-[#F4F4F5]'
              }`}
            >
              <span>Notiz</span>
              {hasNoteIndicator && (
                <span
                  aria-label="Notiz vorhanden"
                  className="w-1.5 h-1.5 rounded-full bg-[#84A98C]"
                />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => onAddSet(draft.planDayExerciseId, 'work')}
            className="min-h-[36px] px-2.5 rounded text-xs font-medium text-[#9A9AA6] hover:text-[#84A98C] inline-flex items-center gap-1 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Satz</span>
          </button>
        </div>

        {/* Single-line compact RIR Pill Row (no huge tiles, no separate switcher bar) */}
        {activePanel === 'rir' && targetWorkSet && (
          <div className="px-3.5 pb-3 pt-1.5 border-t border-[#2E2E36]/60 flex items-center gap-2">
            <span className="text-[11px] font-medium text-[#9A9AA6] tabular-nums shrink-0">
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
                        ? 'bg-[#84A98C] border-[#84A98C] text-[#111113]'
                        : 'bg-[#111113] border-[#2E2E36] text-[#F4F4F5] hover:border-[#84A98C]/60'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Compact Notes Panel: Pinned equipment note + optional session note */}
        {activePanel === 'note' && targetAnySet && (
          <div className="px-3.5 pb-3.5 pt-2 border-t border-[#2E2E36]/60 space-y-2.5">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#9A9AA6] font-medium">
                  <Pin className="w-3 h-3 text-[#84A98C]" />
                  Geräte- / Technik-Notiz (dauerhaft)
                </label>
                {editingPinnedNote && (
                  <button
                    type="button"
                    onClick={() => {
                      onSavePinnedNote(exercise.id, pinnedNoteDraft.trim());
                      setEditingPinnedNote(false);
                    }}
                    className="text-xs font-semibold text-[#84A98C] px-1.5"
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
                className="w-full min-h-[40px] px-3 rounded-md bg-[#111113] border border-[#2E2E36] text-xs text-[#F4F4F5] placeholder:text-[#9A9AA6]/60 focus:outline-none focus:border-[#84A98C]"
              />
            </div>

            <div className="space-y-1">
              <label className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#9A9AA6] font-medium">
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
                className="w-full min-h-[40px] px-3 rounded-md bg-[#111113] border border-[#2E2E36] text-xs text-[#F4F4F5] placeholder:text-[#9A9AA6]/60 focus:outline-none focus:border-[#84A98C]"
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
  onFocusRow: () => void;
  onUpdateField: (field: 'weightKg' | 'reps', value: string) => void;
  onToggleComplete: () => void;
  onRemove?: () => void;
}

function SetMatrixRow({
  set,
  isSelected,
  onFocusRow,
  onUpdateField,
  onToggleComplete,
  onRemove,
}: SetMatrixRowProps) {
  const isWarmup = set.setType === 'warmup';

  return (
    <div
      onClick={onFocusRow}
      className={`grid grid-cols-[40px_1fr_76px_68px_52px] items-center gap-2 px-3.5 py-1.5 min-h-[56px] transition-colors ${
        set.completed
          ? 'bg-[#52B788]/[0.08]'
          : isSelected
            ? 'bg-[#84A98C]/[0.09]'
            : ''
      }`}
    >
      {/* Set Index or Warmup W Badge */}
      <div className="flex items-center">
        {isWarmup ? (
          <span
            title="Aufwärmsatz (zählt nicht ins Arbeitsvolumen)"
            className="inline-flex items-center justify-center w-7 h-7 rounded bg-[#111113] border border-[#2E2E36] text-[11px] font-bold text-[#9A9AA6] tabular-nums"
          >
            W{set.setIndex}
          </span>
        ) : (
          <span
            className={`inline-flex items-center justify-center w-7 h-7 rounded text-xs font-bold tabular-nums ${
              set.completed
                ? 'bg-[#52B788]/20 text-[#52B788]'
                : 'bg-[#111113] text-[#F4F4F5]'
            }`}
          >
            {set.setIndex}
          </span>
        )}
      </div>

      {/* Previous performance + subtle inline RIR / extra-remove */}
      <div className="min-w-0">
        <div className="flex items-center gap-1 min-w-0">
          <span
            className={`text-xs tabular-nums truncate ${
              isWarmup ? 'text-[#9A9AA6]/70' : 'text-[#9A9AA6]'
            }`}
          >
            {set.previousLabel}
          </span>
          {onRemove && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRemove();
              }}
              aria-label={`Zusatzsatz ${set.setIndex} entfernen`}
              className="w-6 h-6 -my-1 inline-flex items-center justify-center rounded text-[#9A9AA6] hover:text-[#F59E0B] shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {set.rir !== undefined && (
          <div className="mt-0.5 text-[10px] tabular-nums text-[#84A98C] font-medium">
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
        className={`w-full min-h-[44px] px-1.5 rounded-md bg-[#111113] border text-center text-sm font-semibold tabular-nums focus:outline-none focus:border-[#84A98C] ${
          isWarmup
            ? 'border-[#2E2E36]/70 text-[#9A9AA6]'
            : set.completed
              ? 'border-[#52B788]/45 text-[#F4F4F5]'
              : 'border-[#2E2E36] text-[#F4F4F5]'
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
        className={`w-full min-h-[44px] px-1.5 rounded-md bg-[#111113] border text-center text-sm font-semibold tabular-nums focus:outline-none focus:border-[#84A98C] ${
          isWarmup
            ? 'border-[#2E2E36]/70 text-[#9A9AA6]'
            : set.completed
              ? 'border-[#52B788]/45 text-[#F4F4F5]'
              : 'border-[#2E2E36] text-[#F4F4F5]'
        }`}
      />

      {/* 1-Tap Checkmark Button (48x48px) */}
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
            ? 'bg-[#52B788] border-[#52B788] text-[#111113]'
            : isWarmup
              ? 'bg-[#111113] border-[#2E2E36] text-[#9A9AA6] hover:border-[#84A98C]'
              : 'bg-[#111113] border-[#2E2E36] text-[#F4F4F5] hover:border-[#84A98C]'
        }`}
      >
        <Check className="w-5 h-5" strokeWidth={set.completed ? 2.75 : 2} />
      </button>
    </div>
  );
}
