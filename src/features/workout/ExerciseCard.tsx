import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Disc,
  Info,
  MoreHorizontal,
  Pin,
  Plus,
  ShieldAlert,
  StickyNote,
} from 'lucide-react';
import { PlateCalcPanel } from '../../components/PlateCalcPanel';
import { evaluatePullForwardOptions, findSwapCandidates } from '../../engine/swap';
import type {
  ActiveWorkoutExerciseDraft,
  ActiveWorkoutSetDraft,
  Exercise,
  GymProfile,
  JointFlag,
} from '../../types/domain';
import { JOINT_FLAG_LABELS } from '../../types/domain';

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
    field: 'weightKg' | 'reps' | 'rir' | 'jointFlag' | 'sessionNote',
    value: string | number | JointFlag | undefined
  ) => void;
  onToggleSetComplete: (planDayExerciseId: string, setId: string) => void;
  onAddSet: (planDayExerciseId: string, setType: 'work' | 'warmup') => void;
  onSwapExercise: (planDayExerciseId: string, replacementExerciseId: string) => void;
  onPullForward: (targetPlanDayExerciseId: string, beforePlanDayExerciseId: string) => void;
  onSavePinnedNote: (exerciseId: string, note: string) => void;
  onShowInfo: (title: string, body: string) => void;
}

const RIR_CHIPS = [
  { label: '0', sub: 'Limit', value: 0 },
  { label: '1', sub: '+1 Wdh', value: 1 },
  { label: '2', sub: '+2 Wdh', value: 2 },
  { label: '3+', sub: 'Locker', value: 3 },
];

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
  onSwapExercise,
  onPullForward,
  onSavePinnedNote,
  onShowInfo,
}: ExerciseCardProps) {
  const [expandedTools, setExpandedTools] = useState(false);
  const [selectedSetId, setSelectedSetId] = useState<string | null>(null);
  const [busyMenuMode, setBusyMenuMode] = useState<'closed' | 'menu' | 'swap' | 'pull_forward'>('closed');
  const [pinnedNoteDraft, setPinnedNoteDraft] = useState(exercise.pinnedNote ?? '');
  const [editingPinnedNote, setEditingPinnedNote] = useState(false);

  const warmupSets = draft.sets.filter((s) => s.setType === 'warmup');
  const workSets = draft.sets.filter((s) => s.setType === 'work');
  const completedWork = workSets.filter((s) => s.completed).length;
  const allWorkDone = workSets.length > 0 && completedWork === workSets.length;
  const hasAnyJointFlag = draft.sets.some((s) => Boolean(s.jointFlag));

  // Active set for progressive disclosure tools (first uncompleted work set, or last work set)
  const focusedSet: ActiveWorkoutSetDraft | undefined =
    draft.sets.find((s) => s.id === selectedSetId) ??
    workSets.find((s) => !s.completed) ??
    workSets[workSets.length - 1] ??
    draft.sets[0];

  const focusedWeightNum = parseFloat((focusedSet?.weightKg ?? '0').replace(',', '.')) || 0;

  const swapCandidates =
    busyMenuMode === 'swap'
      ? findSwapCandidates({
          currentExercise: exercise,
          allExercises,
          gymProfile,
          historicalExerciseIds,
          preferLowGrip,
          preferJointFriendly: Boolean(draft.jointFrozen || hasAnyJointFlag),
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
    ? 'border-l-[#22C55E]'
    : draft.jointFrozen || hasAnyJointFlag
      ? 'border-l-[#F59E0B]'
      : 'border-l-[#38BDF8]';

  const isSwapped = draft.exerciseId !== draft.plannedExerciseId;

  return (
    <section
      aria-label={exercise.name}
      className={`rounded-lg bg-[#1E293B] border border-[#334155] border-l-[3px] ${leftEdgeColor} overflow-hidden`}
    >
      {/* Exercise Header */}
      <div className="px-3.5 pt-3.5 pb-2.5 flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-semibold text-[#F8FAFC] leading-snug tracking-tight">
              {exercise.name}
            </h2>
            {isSwapped && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#0F172A] border border-[#38BDF8]/50 text-[10px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                <ArrowLeftRight className="w-2.5 h-2.5" />
                Swap
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 mt-1 text-xs text-[#94A3B8] tabular-nums flex-wrap">
            <span>
              Ziel: {workSets.length > 0 ? `${draft.repMin}–${draft.repMax} Reps @ ${draft.targetRir} RIR` : 'Aufwärmen'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{draft.restSec}s Pause</span>
            {exercise.isBodyweight && (
              <>
                <span aria-hidden="true">·</span>
                <span>Eigengewicht</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0 -mr-1.5 -mt-1">
          <button
            type="button"
            onClick={() =>
              onShowInfo(
                `Vorschlag · ${exercise.name}`,
                draft.progressionExplanation
              )
            }
            aria-label={`Warum diese Vorgabe für ${exercise.name}?`}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md text-[#94A3B8] hover:text-[#38BDF8] active:scale-95 transition-colors"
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
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md text-[#94A3B8] hover:text-[#F8FAFC] active:scale-95 transition-colors"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Pinned equipment / technique note (if present) */}
      {exercise.pinnedNote && !editingPinnedNote && (
        <div className="mx-3.5 mb-2.5 px-2.5 py-1.5 rounded bg-[#0F172A]/80 border border-[#334155] flex items-center gap-2 text-xs text-[#94A3B8]">
          <Pin className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
          <span className="truncate">{exercise.pinnedNote}</span>
        </div>
      )}

      {/* Live mid-workout RIR adjustment confirmation */}
      {draft.liveAdjustmentNote && (
        <div className="mx-3.5 mb-2.5 px-2.5 py-2 rounded bg-[#38BDF8]/10 border border-[#38BDF8]/40 text-xs text-[#38BDF8]">
          {draft.liveAdjustmentNote}
        </div>
      )}

      {/* Calm contextual banners (only if triggered by joint flag or hard sparring grip) */}
      {draft.jointFrozen && (
        <div className="mx-3.5 mb-2.5 px-2.5 py-2 rounded bg-[#F59E0B]/10 border border-[#F59E0B]/40 flex items-start gap-2 text-xs text-[#F59E0B]">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Laststeigerung pausiert (Gelenk-Flag aus letzter Einheit). Alternative im Menü unter „1-Tap-Swap“.
          </span>
        </div>
      )}

      {draft.gripWarning && !draft.jointFrozen && (
        <div className="mx-3.5 mb-2.5 px-2.5 py-2 rounded bg-[#F59E0B]/10 border border-[#F59E0B]/35 flex items-start gap-2 text-xs text-[#F59E0B]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Hohe Griffbelastung nach hartem Sparring – griffschonende Alternative per 1-Tap-Swap verfügbar.
          </span>
        </div>
      )}

      {/* 3-Way "Maschine besetzt" Menu */}
      {busyMenuMode !== 'closed' && (
        <div className="mx-3.5 mb-3 rounded-md bg-[#0F172A] border border-[#334155] p-3 space-y-2.5">
          {busyMenuMode === 'menu' && (
            <>
              <p className="text-[11px] uppercase tracking-wider text-[#94A3B8] font-medium">
                Maschine besetzt / Optionen
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setBusyMenuMode('swap')}
                  className="min-h-[48px] px-3 rounded-md bg-[#1E293B] border border-[#38BDF8]/50 text-[#38BDF8] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                  1-Tap-Swap
                </button>
                <button
                  type="button"
                  onClick={() => setBusyMenuMode('pull_forward')}
                  disabled={laterExercises.length === 0}
                  className="min-h-[48px] px-3 rounded-md bg-[#1E293B] border border-[#334155] text-[#F8FAFC] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
                >
                  <ArrowUpRight className="w-4 h-4" />
                  Vorziehen
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onAddSet(draft.planDayExerciseId, 'work');
                    setBusyMenuMode('closed');
                  }}
                  className="min-h-[44px] px-3 rounded-md bg-[#1E293B] border border-[#334155] text-[#94A3B8] hover:text-[#F8FAFC] text-xs font-medium inline-flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Arbeitssatz
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onAddSet(draft.planDayExerciseId, 'warmup');
                    setBusyMenuMode('closed');
                  }}
                  className="min-h-[44px] px-3 rounded-md bg-[#1E293B] border border-[#334155] text-[#94A3B8] hover:text-[#F8FAFC] text-xs font-medium inline-flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Warm-up-Satz
                </button>
              </div>
            </>
          )}

          {busyMenuMode === 'swap' && (
            <>
              <div className="flex items-center justify-between">
                <p className="text-[11px] uppercase tracking-wider text-[#38BDF8] font-medium">
                  1-Tap-Swap (gleiches Muster)
                </p>
                <button
                  type="button"
                  onClick={() => setBusyMenuMode('menu')}
                  className="text-xs text-[#94A3B8] underline min-h-[36px] px-2"
                >
                  Zurück
                </button>
              </div>
              {swapCandidates.length === 0 ? (
                <p className="text-xs text-[#94A3B8]">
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
                      className="w-full min-h-[48px] px-3 py-2 rounded-md bg-[#1E293B] border border-[#334155] hover:border-[#38BDF8] text-left flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#F8FAFC] truncate">
                          {cand.name}
                        </div>
                        {reasonTag && (
                          <div className="text-[11px] text-[#38BDF8]">{reasonTag}</div>
                        )}
                      </div>
                      <ArrowLeftRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {busyMenuMode === 'pull_forward' && (
            <>
              <div className="flex items-center justify-between">
                <p className="text-[11px] uppercase tracking-wider text-[#38BDF8] font-medium">
                  Spätere Übung vorziehen
                </p>
                <button
                  type="button"
                  onClick={() => setBusyMenuMode('menu')}
                  className="text-xs text-[#94A3B8] underline min-h-[36px] px-2"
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
                    className="w-full min-h-[48px] px-3 py-2 rounded-md bg-[#1E293B] border border-[#334155] hover:border-[#38BDF8] text-left space-y-1"
                  >
                    <div className="text-sm font-medium text-[#F8FAFC]">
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
      <div className="grid grid-cols-[40px_1fr_76px_68px_52px] items-center gap-2 px-3.5 py-1.5 border-y border-[#334155]/80 bg-[#0F172A]/40 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
        <span>Satz</span>
        <span>Vorher</span>
        <span className="text-center">kg</span>
        <span className="text-center">Reps</span>
        <span className="text-center">✓</span>
      </div>

      {/* Warm-up Sets (clearly distinct, muted contrast, W-badge) */}
      {warmupSets.length > 0 && (
        <div className="divide-y divide-[#334155]/40 bg-[#0F172A]/25">
          {warmupSets.map((set) => (
            <SetMatrixRow
              key={set.id}
              set={set}
              isSelected={focusedSet?.id === set.id && expandedTools}
              onFocusRow={() => setSelectedSetId(set.id)}
              onUpdateField={(field, val) =>
                onUpdateSetField(draft.planDayExerciseId, set.id, field, val)
              }
              onToggleComplete={() => onToggleSetComplete(draft.planDayExerciseId, set.id)}
            />
          ))}
        </div>
      )}

      {/* Subtle dashed separation between Warm-up and Working Sets */}
      {warmupSets.length > 0 && workSets.length > 0 && (
        <div className="border-t border-dashed border-[#334155]" />
      )}

      {/* Working Sets */}
      <div className="divide-y divide-[#334155]/60">
        {workSets.map((set) => (
          <SetMatrixRow
            key={set.id}
            set={set}
            isSelected={focusedSet?.id === set.id && expandedTools}
            onFocusRow={() => setSelectedSetId(set.id)}
            onUpdateField={(field, val) =>
              onUpdateSetField(draft.planDayExerciseId, set.id, field, val)
            }
            onToggleComplete={() => onToggleSetComplete(draft.planDayExerciseId, set.id)}
          />
        ))}
      </div>

      {/* Progressive Disclosure Footer Toggle (collapsed by default) */}
      <div className="border-t border-[#334155]/80 bg-[#0F172A]/30">
        <button
          type="button"
          onClick={() => setExpandedTools((prev) => !prev)}
          aria-expanded={expandedTools}
          className="w-full min-h-[44px] px-3.5 flex items-center justify-between text-xs text-[#94A3B8] hover:text-[#F8FAFC] transition-colors"
        >
          <span className="inline-flex items-center gap-2">
            <span>RIR · Scheiben · Gelenk · Notiz</span>
            {focusedSet?.rir !== undefined && (
              <span className="px-1.5 py-0.5 rounded bg-[#1E293B] border border-[#38BDF8]/40 text-[#38BDF8] tabular-nums">
                RIR {focusedSet.rir === 3 ? '3+' : focusedSet.rir}
              </span>
            )}
            {focusedSet?.jointFlag && (
              <span className="px-1.5 py-0.5 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/50 text-[#F59E0B]">
                {JOINT_FLAG_LABELS[focusedSet.jointFlag]}
              </span>
            )}
          </span>
          {expandedTools ? (
            <ChevronUp className="w-4 h-4 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 shrink-0" />
          )}
        </button>

        {expandedTools && focusedSet && (
          <div className="px-3.5 pb-3.5 pt-1 space-y-3.5 border-t border-[#334155]/60">
            {/* Target set indicator */}
            <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
              <span>
                Details für {focusedSet.setType === 'warmup' ? `Warm-up W${focusedSet.setIndex}` : `Arbeitssatz ${focusedSet.setIndex}`}
              </span>
              {workSets.length > 1 && (
                <div className="flex gap-1">
                  {workSets.map((ws) => (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => setSelectedSetId(ws.id)}
                      className={`min-w-[32px] min-h-[32px] rounded text-xs font-medium tabular-nums border ${
                        focusedSet.id === ws.id
                          ? 'bg-[#38BDF8]/15 border-[#38BDF8] text-[#38BDF8]'
                          : 'bg-[#0F172A] border-[#334155] text-[#94A3B8]'
                      }`}
                    >
                      {ws.setIndex}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* RIR Quick Chips */}
            {focusedSet.setType === 'work' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-wider text-[#94A3B8] font-medium">
                    RIR · wie viele Wdh. waren noch drin?
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onShowInfo(
                        'RIR (Reserve-Wiederholungen)',
                        'Optional nach dem Satz antippen: 0 = am Limit, 2 = noch 2 saubere Wdh. möglich. Weicht dein RIR vom Ziel ab, passt kilo das Gewicht für den nächsten Satz sofort an (±3 % pro Punkt). Ohne Eingabe gilt dein Ziel-RIR.'
                      )
                    }
                    aria-label="Info zu RIR"
                    className="min-w-[32px] min-h-[32px] -mr-1 flex items-center justify-center text-[#94A3B8] hover:text-[#38BDF8]"
                  >
                    <Info className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {RIR_CHIPS.map((chip) => {
                    const active = focusedSet.rir === chip.value;
                    return (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() =>
                          onUpdateSetField(
                            draft.planDayExerciseId,
                            focusedSet.id,
                            'rir',
                            active ? undefined : chip.value
                          )
                        }
                        className={`min-h-[48px] py-1 rounded-md border flex flex-col items-center justify-center leading-tight transition-colors ${
                          active
                            ? 'bg-[#38BDF8] border-[#38BDF8] text-[#0F172A]'
                            : 'bg-[#0F172A] border-[#334155] text-[#F8FAFC] hover:border-[#38BDF8]/60'
                        }`}
                      >
                        <span className="text-sm font-bold tabular-nums">{chip.label}</span>
                        <span
                          className={`text-[10px] ${
                            active ? 'text-[#0F172A]/80 font-medium' : 'text-[#94A3B8]'
                          }`}
                        >
                          {chip.sub}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 1-Tap Joint Flag */}
            <div className="space-y-1.5">
              <span className="block text-[11px] uppercase tracking-wider text-[#94A3B8] font-medium">
                Gelenk-Flag (friert Laststeigerung ein)
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(['knee', 'shoulder', 'elbow'] as JointFlag[]).map((flag) => {
                  const active = focusedSet.jointFlag === flag;
                  return (
                    <button
                      key={flag}
                      type="button"
                      onClick={() =>
                        onUpdateSetField(
                          draft.planDayExerciseId,
                          focusedSet.id,
                          'jointFlag',
                          active ? undefined : flag
                        )
                      }
                      className={`min-h-[44px] px-2 rounded-md border text-xs font-medium transition-colors ${
                        active
                          ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0F172A] font-semibold'
                          : 'bg-[#0F172A] border-[#334155] text-[#94A3B8] hover:text-[#F8FAFC]'
                      }`}
                    >
                      {flag === 'knee' ? 'Knie' : flag === 'shoulder' ? 'Schulter' : 'Ellbogen'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Plate Calculator */}
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#94A3B8] font-medium">
                <Disc className="w-3.5 h-3.5" />
                Hantelscheiben-Rechner
              </span>
              <PlateCalcPanel targetWeightKg={focusedWeightNum} gymProfile={gymProfile} />
            </div>

            {/* Strictly separated notes: Pinned Equipment Note vs One-time Session Note */}
            <div className="space-y-2.5">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#94A3B8] font-medium">
                    <Pin className="w-3.5 h-3.5 text-[#38BDF8]" />
                    Dauerhafte Geräte-/Technik-Notiz
                  </label>
                  {editingPinnedNote && (
                    <button
                      type="button"
                      onClick={() => {
                        onSavePinnedNote(exercise.id, pinnedNoteDraft.trim());
                        setEditingPinnedNote(false);
                      }}
                      className="text-xs font-semibold text-[#38BDF8] px-2 py-1"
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
                  className="w-full min-h-[44px] px-3 rounded-md bg-[#0F172A] border border-[#334155] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#38BDF8]"
                />
              </div>

              <div className="space-y-1">
                <label className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#94A3B8] font-medium">
                  <StickyNote className="w-3.5 h-3.5" />
                  Einmalige Tages-Notiz (nur heute)
                </label>
                <input
                  type="text"
                  value={focusedSet.sessionNote ?? ''}
                  onChange={(e) =>
                    onUpdateSetField(
                      draft.planDayExerciseId,
                      focusedSet.id,
                      'sessionNote',
                      e.target.value
                    )
                  }
                  placeholder="z. B. letzter Rep langsam"
                  className="w-full min-h-[44px] px-3 rounded-md bg-[#0F172A] border border-[#334155] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#38BDF8]"
                />
              </div>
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
}

function SetMatrixRow({
  set,
  isSelected,
  onFocusRow,
  onUpdateField,
  onToggleComplete,
}: SetMatrixRowProps) {
  const isWarmup = set.setType === 'warmup';

  return (
    <div
      onClick={onFocusRow}
      className={`grid grid-cols-[40px_1fr_76px_68px_52px] items-center gap-2 px-3.5 py-1.5 min-h-[56px] transition-colors ${
        set.completed
          ? 'bg-[#22C55E]/[0.08]'
          : isSelected
            ? 'bg-[#38BDF8]/[0.06]'
            : ''
      }`}
    >
      {/* Set Index or Warmup W Badge */}
      <div className="flex items-center">
        {isWarmup ? (
          <span
            title="Aufwärmsatz (zählt nicht ins Arbeitsvolumen)"
            className="inline-flex items-center justify-center w-7 h-7 rounded bg-[#0F172A] border border-[#334155] text-[11px] font-bold text-[#94A3B8] tabular-nums"
          >
            W{set.setIndex}
          </span>
        ) : (
          <span
            className={`inline-flex items-center justify-center w-7 h-7 rounded text-xs font-bold tabular-nums ${
              set.completed
                ? 'bg-[#22C55E]/20 text-[#22C55E]'
                : 'bg-[#0F172A] text-[#F8FAFC]'
            }`}
          >
            {set.setIndex}
          </span>
        )}
      </div>

      {/* Previous performance + subtle inline indicators */}
      <div className="min-w-0">
        <div
          className={`text-xs tabular-nums truncate ${
            isWarmup ? 'text-[#94A3B8]/70' : 'text-[#94A3B8]'
          }`}
        >
          {set.previousLabel}
        </div>
        {(set.rir !== undefined || set.jointFlag) && (
          <div className="flex items-center gap-1.5 mt-0.5 text-[10px] tabular-nums">
            {set.rir !== undefined && (
              <span className="text-[#38BDF8] font-medium">
                RIR {set.rir === 3 ? '3+' : set.rir}
              </span>
            )}
            {set.jointFlag && (
              <span className="text-[#F59E0B] font-medium">
                {set.jointFlag === 'knee' ? 'Knie' : set.jointFlag === 'shoulder' ? 'Schulter' : 'Ellbogen'}
              </span>
            )}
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
        className={`w-full min-h-[44px] px-1.5 rounded-md bg-[#0F172A] border text-center text-sm font-semibold tabular-nums focus:outline-none focus:border-[#38BDF8] ${
          isWarmup
            ? 'border-[#334155]/70 text-[#94A3B8]'
            : set.completed
              ? 'border-[#22C55E]/40 text-[#F8FAFC]'
              : 'border-[#334155] text-[#F8FAFC]'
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
        className={`w-full min-h-[44px] px-1.5 rounded-md bg-[#0F172A] border text-center text-sm font-semibold tabular-nums focus:outline-none focus:border-[#38BDF8] ${
          isWarmup
            ? 'border-[#334155]/70 text-[#94A3B8]'
            : set.completed
              ? 'border-[#22C55E]/40 text-[#F8FAFC]'
              : 'border-[#334155] text-[#F8FAFC]'
        }`}
      />

      {/* 1-Tap Checkmark Button (>= 48x48px) */}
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
            ? 'bg-[#22C55E] border-[#22C55E] text-[#0F172A]'
            : isWarmup
              ? 'bg-[#0F172A] border-[#334155] text-[#94A3B8] hover:border-[#38BDF8]'
              : 'bg-[#0F172A] border-[#334155] text-[#F8FAFC] hover:border-[#38BDF8]'
        }`}
      >
        <Check className="w-5 h-5" strokeWidth={set.completed ? 2.75 : 2} />
      </button>
    </div>
  );
}
