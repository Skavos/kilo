import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Info,
  Minus,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { ExercisePickerSheet } from '../../components/ExercisePickerSheet';
import { VolumeCorridorList } from '../../components/VolumeCorridorList';
import { createId, db, nowIso } from '../../db/database';
import { optimizeExerciseOrder } from '../../engine/swap';
import { computePlanVolumeCheck } from '../../engine/volume';
import {
  PROGRESSION_MODE_LABELS,
  type AppSettings,
  type Exercise,
  type GymProfile,
  type Plan,
  type PlanDay,
  type PlanDayExercise,
  type ProgressionMode,
} from '../../types/domain';
import { ExerciseLibraryView } from './ExerciseLibraryView';
import { GymProfilesView } from './GymProfilesView';
import { PlanWizardModal } from './PlanWizardModal';

interface PlansViewProps {
  plans: Plan[];
  activePlan?: Plan;
  planDays: PlanDay[];
  allPlanDays: PlanDay[];
  exercises: Exercise[];
  exercisesById: Map<string, Exercise>;
  gymProfiles: GymProfile[];
  activeGymProfile?: GymProfile;
  settings: AppSettings;
  onSelectPlan: (planId: string) => void;
  onSelectGymProfile: (gymProfileId: string) => void;
  onShowInfo: (title: string, body: string) => void;
  onShowUndo: (message: string, onUndo: () => void) => void;
}

type PlansSubTab = 'plan' | 'exercises' | 'gyms';

export function PlansView({
  plans,
  activePlan,
  planDays,
  allPlanDays,
  exercises,
  exercisesById,
  gymProfiles,
  activeGymProfile,
  settings,
  onSelectPlan,
  onSelectGymProfile,
  onShowInfo,
  onShowUndo,
}: PlansViewProps) {
  const [subTab, setSubTab] = useState<PlansSubTab>('plan');
  const [showWizard, setShowWizard] = useState(false);
  const [showPlanSheet, setShowPlanSheet] = useState(false);
  const [renamingPlanId, setRenamingPlanId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [showPlanCheck, setShowPlanCheck] = useState(false);
  const [expandedDayId, setExpandedDayId] = useState<string | null>(
    planDays[0]?.id ?? null
  );
  const [expandedPdeId, setExpandedPdeId] = useState<string | null>(null);
  const [pickerDay, setPickerDay] = useState<PlanDay | null>(null);
  const [orderPreview, setOrderPreview] = useState<{
    dayId: string;
    dayName: string;
    before: PlanDayExercise[];
    after: PlanDayExercise[];
  } | null>(null);

  const planCheck = useMemo(
    () => computePlanVolumeCheck(planDays, exercisesById),
    [planDays, exercisesById]
  );

  const mainVolumeItems = useMemo(
    () => planCheck.weeklyVolume.filter((v) => v.tier === 'main'),
    [planCheck.weeklyVolume]
  );
  const mainInTargetCount = useMemo(
    () => mainVolumeItems.filter((v) => v.status === 'optimal').length,
    [mainVolumeItems]
  );

  const dayCountByPlanId = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of allPlanDays) {
      if (d.isDeleted) continue;
      map.set(d.planId, (map.get(d.planId) ?? 0) + 1);
    }
    return map;
  }, [allPlanDays]);

  const handleSaveGeneratedPlan = async (plan: Plan, days: PlanDay[]) => {
    const ts = nowIso();
    await db.transaction('rw', [db.plans, db.planDays, db.settings], async () => {
      const existingPlans = await db.plans.toArray();
      for (const p of existingPlans) {
        if (p.isActive) {
          await db.plans.update(p.id, { isActive: false, updatedAt: ts });
        }
      }
      await db.plans.put(plan);
      await db.planDays.bulkPut(days);
      await db.settings.update('default', { activePlanId: plan.id, updatedAt: ts });
    });
    setExpandedDayId(days[0]?.id ?? null);
    setExpandedPdeId(null);
  };

  const handleDuplicatePlan = async (sourcePlan: Plan) => {
    const ts = nowIso();
    const newPlanId = createId();
    const sourceDays = allPlanDays
      .filter((d) => !d.isDeleted && d.planId === sourcePlan.id)
      .sort((a, b) => a.orderIndex - b.orderIndex);

    const clonedPlan: Plan = {
      id: newPlanId,
      name: `${sourcePlan.name} (Kopie)`,
      isActive: true,
      updatedAt: ts,
      isDeleted: false,
    };

    const clonedDays: PlanDay[] = sourceDays.map((d) => ({
      ...d,
      id: createId(),
      planId: newPlanId,
      exercises: d.exercises.map((pe) => ({ ...pe, id: createId() })),
      updatedAt: ts,
      isDeleted: false,
    }));

    await db.transaction('rw', [db.plans, db.planDays, db.settings], async () => {
      const existingPlans = await db.plans.toArray();
      for (const p of existingPlans) {
        if (p.isActive) {
          await db.plans.update(p.id, { isActive: false, updatedAt: ts });
        }
      }
      await db.plans.put(clonedPlan);
      if (clonedDays.length > 0) await db.planDays.bulkPut(clonedDays);
      await db.settings.update('default', { activePlanId: newPlanId, updatedAt: ts });
    });

    setExpandedDayId(clonedDays[0]?.id ?? null);
    setExpandedPdeId(null);
    setShowPlanSheet(false);
  };

  const handleRenamePlan = async (planId: string) => {
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setRenamingPlanId(null);
      return;
    }
    await db.plans.update(planId, { name: trimmed, updatedAt: nowIso() });
    setRenamingPlanId(null);
  };

  const handleArchivePlan = async (targetPlan: Plan) => {
    if (plans.length <= 1) return;
    const ts = nowIso();
    const fallbackPlan = plans.find((p) => p.id !== targetPlan.id);
    const wasActive = targetPlan.id === activePlan?.id;
    const targetDayIds = allPlanDays
      .filter((d) => !d.isDeleted && d.planId === targetPlan.id)
      .map((d) => d.id);

    await db.transaction('rw', [db.plans, db.planDays, db.settings], async () => {
      await db.plans.update(targetPlan.id, {
        isDeleted: true,
        isActive: false,
        updatedAt: ts,
      });
      for (const id of targetDayIds) {
        await db.planDays.update(id, { isDeleted: true, updatedAt: ts });
      }
      if (wasActive && fallbackPlan) {
        await db.plans.update(fallbackPlan.id, { isActive: true, updatedAt: ts });
        await db.settings.update('default', {
          activePlanId: fallbackPlan.id,
          updatedAt: ts,
        });
      }
    });

    onShowUndo(`Plan „${targetPlan.name}“ archiviert`, () => {
      const restoreTs = nowIso();
      void db.transaction('rw', [db.plans, db.planDays, db.settings], async () => {
        await db.plans.update(targetPlan.id, {
          isDeleted: false,
          isActive: wasActive,
          updatedAt: restoreTs,
        });
        for (const id of targetDayIds) {
          await db.planDays.update(id, { isDeleted: false, updatedAt: restoreTs });
        }
        if (wasActive) {
          if (fallbackPlan) {
            await db.plans.update(fallbackPlan.id, {
              isActive: false,
              updatedAt: restoreTs,
            });
          }
          await db.settings.update('default', {
            activePlanId: targetPlan.id,
            updatedAt: restoreTs,
          });
        }
      });
    });
  };

  const handleUpdatePlanDayExercise = async (
    day: PlanDay,
    pdeId: string,
    patch: Partial<PlanDayExercise>
  ) => {
    const updated = day.exercises.map((pe) =>
      pe.id === pdeId ? { ...pe, ...patch } : pe
    );
    await db.planDays.update(day.id, { exercises: updated, updatedAt: nowIso() });
  };

  const handleMovePlanDayExercise = async (
    day: PlanDay,
    index: number,
    direction: -1 | 1
  ) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= day.exercises.length) return;
    const copy = [...day.exercises];
    const [item] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, item);
    const reindexed = copy.map((pe, i) => ({ ...pe, orderIndex: i }));
    await db.planDays.update(day.id, { exercises: reindexed, updatedAt: nowIso() });
  };

  const handleRemovePlanDayExercise = async (day: PlanDay, pdeId: string) => {
    const previousExercises = day.exercises;
    const removed = previousExercises.find((pe) => pe.id === pdeId);
    const removedName = removed
      ? exercisesById.get(removed.exerciseId)?.name ?? 'Übung'
      : 'Übung';

    const updated = previousExercises
      .filter((pe) => pe.id !== pdeId)
      .map((pe, idx) => ({ ...pe, orderIndex: idx }));
    await db.planDays.update(day.id, { exercises: updated, updatedAt: nowIso() });
    if (expandedPdeId === pdeId) setExpandedPdeId(null);

    onShowUndo(`${removedName} entfernt`, () => {
      void db.planDays.update(day.id, {
        exercises: previousExercises,
        updatedAt: nowIso(),
      });
    });
  };

  const handleAddExerciseToDay = async (day: PlanDay, ex: Exercise) => {
    const newItem: PlanDayExercise = {
      id: createId(),
      exerciseId: ex.id,
      orderIndex: day.exercises.length,
      warmupSets: [],
      targetSets: 3,
      repMin: ex.isCompound ? 8 : 10,
      repMax: ex.isCompound ? 12 : 15,
      targetRir: ex.isCompound ? 2 : 1,
      progressionMode: ex.isCompound ? 'dynamic_dp' : 'standard_dp',
      defaultRestSec: ex.defaultRestSec,
      initialWeightKg: ex.isBodyweight ? 0 : ex.weightStepsKg?.[0] ?? 20,
    };

    await db.planDays.update(day.id, {
      exercises: [...day.exercises, newItem],
      updatedAt: nowIso(),
    });
    setExpandedPdeId(newItem.id);
  };

  const handleOpenOrderPreview = (day: PlanDay) => {
    const optimized = optimizeExerciseOrder(day.exercises, exercisesById);
    setOrderPreview({
      dayId: day.id,
      dayName: day.name,
      before: day.exercises,
      after: optimized,
    });
  };

  const handleApplyOptimizedOrder = async () => {
    if (!orderPreview) return;
    await db.planDays.update(orderPreview.dayId, {
      exercises: orderPreview.after,
      updatedAt: nowIso(),
    });
    setOrderPreview(null);
  };

  return (
    <div className="flex flex-col">
      <header className="px-4 pt-safe pt-4 border-b border-[#27272A] space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold tracking-tight text-[#F4F4F5]">Pläne</h1>
          {subTab === 'plan' && (
            <button
              type="button"
              onClick={() => setShowWizard(true)}
              className="min-h-[40px] px-3 rounded-md bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#111113] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
              Neuer Plan
            </button>
          )}
        </div>

        {/* Flat underline sub-tabs */}
        <div className="flex items-center gap-6">
          {(
            [
              { id: 'plan', label: 'Plan' },
              { id: 'exercises', label: 'Übungen' },
              { id: 'gyms', label: 'Gyms' },
            ] as { id: PlansSubTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`pb-2.5 text-xs font-semibold tracking-wide border-b-2 transition-colors ${
                subTab === tab.id
                  ? 'border-[#F4F4F5] text-[#F4F4F5]'
                  : 'border-transparent text-[#71717A] hover:text-[#A1A1AA]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {subTab === 'plan' && (
        <div className="divide-y divide-[#27272A]">
          {/* Active Plan Compact Switcher Row (always visible to switch/duplicate/rename/archive) */}
          {activePlan && (
            <div className="px-4 py-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setRenamingPlanId(null);
                  setShowPlanSheet(true);
                }}
                className="min-h-[40px] -ml-1 px-1.5 rounded flex items-center gap-2 text-left min-w-0 hover:bg-[#18181B] transition-colors"
              >
                <span className="text-sm font-semibold text-[#F4F4F5] truncate">
                  {activePlan.name}
                </span>
                <ChevronDown className="w-4 h-4 text-[#A1A1AA] shrink-0" />
              </button>
              <span className="text-xs text-[#71717A] tabular-nums shrink-0">
                {plans.length === 1 ? '1 Plan' : `${plans.length} Pläne`}
              </span>
            </div>
          )}

          {/* Plan-Check: Collapsed by default with 1-line summary */}
          <section className="px-4 py-1.5">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowPlanCheck((prev) => !prev)}
                aria-expanded={showPlanCheck}
                className="flex-1 min-h-[46px] flex items-center justify-between gap-2 text-left pr-2 min-w-0"
              >
                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                  <span className="text-sm font-medium text-[#F4F4F5] truncate tabular-nums">
                    Plan-Check · {mainInTargetCount}/{mainVolumeItems.length} Hauptmuskeln im Ziel
                  </span>
                  {planCheck.sessionWarnings.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-xs text-[#A1A1AA] tabular-nums shrink-0">
                      <AlertTriangle className="w-3.5 h-3.5 text-[#D97706]" />
                      {planCheck.sessionWarnings.length}
                    </span>
                  )}
                </div>
                {showPlanCheck ? (
                  <ChevronUp className="w-4 h-4 text-[#71717A] shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#71717A] shrink-0" />
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  onShowInfo(
                    'Plan-Check (Ziel 10–16 Sätze/Woche)',
                    'Prüft deine geplanten Arbeitssätze pro Hauptmuskelgruppe (1,0 direkter Satz / 0,5 Hilfsmuskel) gegen den Zielkorridor 10–16. Nebengruppen wie Unterarme, Waden oder Core werden separat rein informativ angezeigt.'
                  )
                }
                aria-label="Info zum Plan-Check"
                className="min-w-[36px] min-h-[36px] -mr-2 flex items-center justify-center text-[#71717A] hover:text-[#F4F4F5]"
              >
                <Info className="w-4 h-4" />
              </button>
            </div>

            {showPlanCheck && (
              <div className="pb-4 pt-2 space-y-4">
                {planCheck.sessionWarnings.length > 0 && (
                  <div className="space-y-2">
                    {planCheck.sessionWarnings.map((w, idx) => (
                      <div
                        key={`${w.planDayId}-${w.muscle}-${idx}`}
                        className="px-3 py-2 rounded bg-[#18181B] border border-[#27272A] flex items-start gap-2 text-xs text-[#A1A1AA]"
                      >
                        <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] shrink-0 mt-0.5" />
                        <span>{w.message}</span>
                      </div>
                    ))}
                  </div>
                )}

                <VolumeCorridorList
                  items={planCheck.weeklyVolume}
                  emptyText="Keine Arbeitssätze im Plan."
                />
              </div>
            )}
          </section>

          {/* Plan Days Accordion */}
          {planDays.map((day) => {
            const isExpanded = expandedDayId === day.id;
            const workSetsSum = day.exercises.reduce((s, e) => s + e.targetSets, 0);
            const activeExercisesCount = day.exercises.filter((e) => e.targetSets > 0).length;

            return (
              <section key={day.id} className="px-4 py-1">
                <button
                  type="button"
                  onClick={() => {
                    setExpandedDayId(isExpanded ? null : day.id);
                    setExpandedPdeId(null);
                  }}
                  className="w-full min-h-[56px] py-2.5 flex items-center justify-between text-left"
                >
                  <div>
                    <h2 className="text-base font-bold text-[#F4F4F5]">{day.name}</h2>
                    <p className="text-xs text-[#A1A1AA] tabular-nums">
                      {activeExercisesCount} Übungen · {workSetsSum} Arbeitssätze
                    </p>
                  </div>
                  {isExpanded ? (
                    <ChevronUp className="w-5 h-5 text-[#71717A]" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-[#71717A]" />
                  )}
                </button>

                {isExpanded && (
                  <div className="pb-5 pt-1 space-y-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPickerDay(day)}
                        className="flex-1 min-h-[44px] px-3.5 rounded-md bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#111113] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Plus className="w-4 h-4" strokeWidth={2.5} />
                        <span>Übung hinzufügen</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenOrderPreview(day)}
                        className="min-h-[44px] px-3 rounded-md bg-[#18181B] border border-[#27272A] hover:border-[#3F3F46] text-[#A1A1AA] hover:text-[#F4F4F5] text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                      >
                        <ArrowUpDown className="w-3.5 h-3.5" />
                        <span>Sortieren</span>
                      </button>
                    </div>

                    {/* Compact Accordion Exercise List (max 1 open at a time) */}
                    <div className="divide-y divide-[#27272A]/80 border-t border-[#27272A]">
                      {day.exercises.map((pe, idx) => {
                        const ex = exercisesById.get(pe.exerciseId);
                        if (!ex) return null;
                        const isItemOpen = expandedPdeId === pe.id;
                        const restSec = pe.defaultRestSec ?? ex.defaultRestSec;
                        const summaryMeta =
                          pe.targetSets === 0
                            ? `Aufwärmen${pe.warmupSets.length > 0 ? ` · ${pe.warmupSets.length} Warm-up` : ''}`
                            : `${pe.targetSets} × ${pe.repMin}–${pe.repMax} · RIR ${pe.targetRir} · ${restSec}s${
                                pe.warmupSets.length > 0
                                  ? ` · +${pe.warmupSets.length} Warm-up`
                                  : ''
                              }`;

                        return (
                          <div key={pe.id}>
                            <button
                              type="button"
                              aria-expanded={isItemOpen}
                              onClick={() =>
                                setExpandedPdeId(isItemOpen ? null : pe.id)
                              }
                              className="w-full min-h-[54px] py-2.5 flex items-center justify-between gap-3 text-left"
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-medium text-[#F4F4F5] truncate tabular-nums">
                                  {idx + 1}. {ex.name}
                                </div>
                                <div className="text-xs text-[#A1A1AA] tabular-nums mt-0.5 truncate">
                                  {summaryMeta}
                                </div>
                              </div>
                              {isItemOpen ? (
                                <ChevronUp className="w-4 h-4 text-[#A1A1AA] shrink-0" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-[#71717A] shrink-0" />
                              )}
                            </button>

                            {isItemOpen && (
                              <div className="pb-3.5 pt-1 space-y-2.5">
                                {pe.targetSets > 0 ? (
                                  <>
                                    <div className="grid grid-cols-[112px_1fr_1fr_64px] gap-2 text-xs">
                                      <div className="space-y-1">
                                        <span className="text-[11px] text-[#A1A1AA]">Sätze</span>
                                        <div className="flex items-center rounded bg-[#18181B] border border-[#27272A] overflow-hidden min-h-[40px]">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void handleUpdatePlanDayExercise(day, pe.id, {
                                                targetSets: Math.max(0, pe.targetSets - 1),
                                              })
                                            }
                                            aria-label="Satz verringern"
                                            className="w-9 h-10 flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5]"
                                          >
                                            <Minus className="w-3.5 h-3.5" />
                                          </button>
                                          <span className="flex-1 text-center font-semibold tabular-nums text-[#F4F4F5]">
                                            {pe.targetSets}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void handleUpdatePlanDayExercise(day, pe.id, {
                                                targetSets: Math.min(12, pe.targetSets + 1),
                                              })
                                            }
                                            aria-label="Satz erhöhen"
                                            className="w-9 h-10 flex items-center justify-center text-[#F4F4F5]"
                                          >
                                            <Plus className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </div>

                                      <label className="space-y-1">
                                        <span className="text-[11px] text-[#A1A1AA]">Min</span>
                                        <input
                                          type="number"
                                          min={1}
                                          max={40}
                                          value={pe.repMin}
                                          onChange={(e) =>
                                            void handleUpdatePlanDayExercise(day, pe.id, {
                                              repMin: Math.max(
                                                1,
                                                parseInt(e.target.value, 10) || 1
                                              ),
                                            })
                                          }
                                          className="w-full min-h-[40px] px-2 rounded bg-[#18181B] border border-[#27272A] focus:border-[#F4F4F5] focus:outline-none tabular-nums text-[#F4F4F5] text-center"
                                        />
                                      </label>
                                      <label className="space-y-1">
                                        <span className="text-[11px] text-[#A1A1AA]">Max</span>
                                        <input
                                          type="number"
                                          min={1}
                                          max={50}
                                          value={pe.repMax}
                                          onChange={(e) =>
                                            void handleUpdatePlanDayExercise(day, pe.id, {
                                              repMax: Math.max(
                                                1,
                                                parseInt(e.target.value, 10) || 1
                                              ),
                                            })
                                          }
                                          className="w-full min-h-[40px] px-2 rounded bg-[#18181B] border border-[#27272A] focus:border-[#F4F4F5] focus:outline-none tabular-nums text-[#F4F4F5] text-center"
                                        />
                                      </label>
                                      <label className="space-y-1">
                                        <span className="text-[11px] text-[#A1A1AA]">RIR</span>
                                        <input
                                          type="number"
                                          min={0}
                                          max={5}
                                          value={pe.targetRir}
                                          onChange={(e) =>
                                            void handleUpdatePlanDayExercise(day, pe.id, {
                                              targetRir: Math.max(
                                                0,
                                                parseInt(e.target.value, 10) || 0
                                              ),
                                            })
                                          }
                                          className="w-full min-h-[40px] px-2 rounded bg-[#18181B] border border-[#27272A] focus:border-[#F4F4F5] focus:outline-none tabular-nums text-[#F4F4F5] text-center"
                                        />
                                      </label>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2">
                                      <select
                                        aria-label="Steigerungslogik"
                                        value={pe.progressionMode}
                                        onChange={(e) =>
                                          void handleUpdatePlanDayExercise(day, pe.id, {
                                            progressionMode: e.target.value as ProgressionMode,
                                          })
                                        }
                                        className="min-h-[40px] px-2.5 rounded bg-[#18181B] border border-[#27272A] text-xs text-[#F4F4F5]"
                                      >
                                        {(
                                          Object.keys(
                                            PROGRESSION_MODE_LABELS
                                          ) as ProgressionMode[]
                                        ).map((mode) => (
                                          <option key={mode} value={mode} className="bg-[#18181B]">
                                            {PROGRESSION_MODE_LABELS[mode]}
                                          </option>
                                        ))}
                                      </select>
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-xs text-[#A1A1AA]">Pause</span>
                                        <input
                                          type="number"
                                          min={30}
                                          max={360}
                                          step={15}
                                          value={restSec}
                                          onChange={(e) =>
                                            void handleUpdatePlanDayExercise(day, pe.id, {
                                              defaultRestSec: Math.max(
                                                15,
                                                parseInt(e.target.value, 10) || ex.defaultRestSec
                                              ),
                                            })
                                          }
                                          className="w-full min-h-[40px] px-2.5 rounded bg-[#18181B] border border-[#27272A] focus:border-[#F4F4F5] focus:outline-none text-xs tabular-nums text-[#F4F4F5]"
                                        />
                                        <span className="text-xs text-[#A1A1AA]">s</span>
                                      </div>
                                    </div>
                                  </>
                                ) : (
                                  <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="text-[#A1A1AA]">
                                      Aufwärmübung (0 Arbeitssätze)
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleUpdatePlanDayExercise(day, pe.id, {
                                          targetSets: 3,
                                        })
                                      }
                                      className="min-h-[36px] px-2.5 rounded bg-[#18181B] border border-[#27272A] text-[#F4F4F5] font-medium"
                                    >
                                      + Arbeitssätze
                                    </button>
                                  </div>
                                )}

                                {/* Compact Move & Remove Row */}
                                <div className="flex items-center justify-between pt-1">
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() =>
                                        void handleMovePlanDayExercise(day, idx, -1)
                                      }
                                      className="min-h-[36px] px-2.5 rounded bg-[#18181B] border border-[#27272A] text-xs text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1 disabled:opacity-30"
                                    >
                                      <ArrowUp className="w-3.5 h-3.5" />
                                      Hoch
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === day.exercises.length - 1}
                                      onClick={() =>
                                        void handleMovePlanDayExercise(day, idx, 1)
                                      }
                                      className="min-h-[36px] px-2.5 rounded bg-[#18181B] border border-[#27272A] text-xs text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1 disabled:opacity-30"
                                    >
                                      <ArrowDown className="w-3.5 h-3.5" />
                                      Runter
                                    </button>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleRemovePlanDayExercise(day, pe.id)
                                    }
                                    className="min-h-[36px] px-2.5 rounded text-xs text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Entfernen
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {subTab === 'exercises' && (
        <div className="px-4 py-4">
          <ExerciseLibraryView exercises={exercises} />
        </div>
      )}

      {subTab === 'gyms' && (
        <div className="px-4 py-4">
          <GymProfilesView
            gymProfiles={gymProfiles}
            activeGymProfileId={activeGymProfile?.id}
            exercises={exercises}
            onSelectGymProfile={onSelectGymProfile}
          />
        </div>
      )}

      {/* Multi-Plan Switcher / Manager Sheet */}
      {showPlanSheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Trainingspläne verwalten"
          className="fixed inset-0 z-50 bg-[#111113]/85 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3"
          onClick={() => setShowPlanSheet(false)}
        >
          <div
            className="w-full max-w-[464px] max-h-[84dvh] flex flex-col rounded-lg bg-[#18181B] border border-[#27272A] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-[#27272A] flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#F4F4F5]">Gespeicherte Pläne</h2>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  Wechseln überschreibt keinen bestehenden Plan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPlanSheet(false)}
                aria-label="Schließen"
                className="min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#27272A] px-4 py-1">
              {plans.map((p) => {
                const isActive = p.id === activePlan?.id;
                const isRenaming = renamingPlanId === p.id;
                const daysCount = dayCountByPlanId.get(p.id) ?? 0;

                return (
                  <div key={p.id} className="py-3 space-y-2">
                    {isRenaming ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleRenamePlan(p.id);
                        }}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          className="flex-1 min-h-[38px] px-2.5 rounded bg-[#111113] border border-[#F4F4F5] text-sm text-[#F4F4F5] focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="min-h-[38px] px-3 rounded bg-[#F4F4F5] text-xs font-semibold text-[#111113]"
                        >
                          OK
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingPlanId(null)}
                          className="min-h-[38px] px-2 rounded text-xs text-[#A1A1AA]"
                        >
                          ×
                        </button>
                      </form>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (!isActive) {
                              onSelectPlan(p.id);
                              setExpandedDayId(null);
                              setExpandedPdeId(null);
                            }
                            setShowPlanSheet(false);
                          }}
                          className="flex-1 text-left min-w-0 py-0.5"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-[#F4F4F5] truncate">
                              {p.name}
                            </span>
                            {isActive && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#F4F4F5] text-[10px] font-bold text-[#111113] shrink-0">
                                <Check className="w-2.5 h-2.5" strokeWidth={3} />
                                Aktiv
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#A1A1AA] tabular-nums mt-0.5">
                            {daysCount} {daysCount === 1 ? 'Trainingstag' : 'Trainingstage'}
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleDuplicatePlan(p)}
                            aria-label={`${p.name} duplizieren`}
                            title="Duplizieren"
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#202024]"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingPlanId(p.id);
                              setRenameDraft(p.name);
                            }}
                            aria-label={`${p.name} umbenennen`}
                            title="Umbenennen"
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#202024]"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={plans.length <= 1}
                            onClick={() => void handleArchivePlan(p)}
                            aria-label={`${p.name} archivieren`}
                            title={
                              plans.length <= 1
                                ? 'Letzter Plan kann nicht gelöscht werden'
                                : 'Archivieren'
                            }
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#202024] disabled:opacity-25"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="p-3.5 border-t border-[#27272A]">
              <button
                type="button"
                onClick={() => {
                  setShowPlanSheet(false);
                  setShowWizard(true);
                }}
                className="w-full min-h-[46px] px-4 rounded-md bg-[#F4F4F5] hover:bg-[#E4E4E7] text-xs font-bold text-[#111113] flex items-center justify-between transition-colors"
              >
                <span>Neuen Plan erstellen</span>
                <Plus className="w-4 h-4" strokeWidth={2.5} />
              </button>
            </div>
          </div>
        </div>
      )}

      {pickerDay && (
        <ExercisePickerSheet
          title={`Übung zu ${pickerDay.name}`}
          subtitle="Aus der Bibliothek wählen oder direkt eine eigene Übung erstellen."
          exercises={exercises}
          onSelectExercise={(ex) => void handleAddExerciseToDay(pickerDay, ex)}
          onClose={() => setPickerDay(null)}
        />
      )}

      {orderPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vorschau Reihenfolge"
          className="fixed inset-0 z-50 bg-[#111113]/85 flex items-end sm:items-center justify-center p-4"
          onClick={() => setOrderPreview(null)}
        >
          <div
            className="w-full max-w-[448px] rounded-md bg-[#18181B] border border-[#27272A] p-4 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-base font-bold text-[#F4F4F5]">
                Neue Reihenfolge · {orderPreview.dayName}
              </h3>
              <p className="text-xs text-[#A1A1AA] mt-1">
                Schwere Verbundübungen zuerst, Isolationen danach, Core am Ende.
              </p>
            </div>
            <ol className="space-y-1.5 max-h-64 overflow-y-auto">
              {orderPreview.after.map((pe, idx) => {
                const ex = exercisesById.get(pe.exerciseId);
                const oldIdx = orderPreview.before.findIndex((b) => b.id === pe.id);
                const moved = oldIdx !== idx;
                return (
                  <li
                    key={pe.id}
                    className={`px-3 py-2 rounded bg-[#111113] border text-xs flex items-center justify-between ${
                      moved
                        ? 'border-[#F4F4F5]/60 text-[#F4F4F5]'
                        : 'border-[#27272A] text-[#A1A1AA]'
                    }`}
                  >
                    <span className="tabular-nums">
                      {idx + 1}. {ex?.name ?? pe.exerciseId}
                    </span>
                    {moved && (
                      <span className="text-[11px] text-[#A1A1AA] tabular-nums">
                        vorher #{oldIdx + 1}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setOrderPreview(null)}
                className="min-h-[48px] px-3 rounded-md bg-[#111113] border border-[#27272A] text-xs font-medium text-[#A1A1AA] text-left"
              >
                Abbrechen
              </button>
              <button
                type="button"
                onClick={() => void handleApplyOptimizedOrder()}
                className="min-h-[48px] px-3 rounded-md bg-[#F4F4F5] hover:bg-[#E4E4E7] text-xs font-bold text-[#111113] text-left transition-colors"
              >
                Übernehmen
              </button>
            </div>
          </div>
        </div>
      )}

      {showWizard && (
        <PlanWizardModal
          exercises={exercises}
          settings={settings}
          onSaveGeneratedPlan={handleSaveGeneratedPlan}
          onClose={() => setShowWizard(false)}
        />
      )}
    </div>
  );
}
