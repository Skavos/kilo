import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Minus,
  Pencil,
  Plus,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { ExercisePickerSheet } from '../../components/ExercisePickerSheet';
import { VolumeCorridorList } from '../../components/VolumeCorridorList';
import { createId, db, nowIso } from '../../db/database';
import { optimizeExerciseOrder } from '../../engine/swap';
import { computePlanVolumeCheck } from '../../engine/volume';
import { WEEKDAYS_MON_TO_SUN } from '../../engine/weekSchedule';
import {
  DAY_OF_WEEK_LABELS,
  PROGRESSION_MODE_HINTS,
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
  onOpenSettings: () => void;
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
  onOpenSettings,
  onShowUndo,
}: PlansViewProps) {
  const [subTab, setSubTab] = useState<PlansSubTab>('plan');
  const [showWizard, setShowWizard] = useState(false);
  const [showPlanSheet, setShowPlanSheet] = useState(false);
  const [renamingPlanId, setRenamingPlanId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [showPlanCheck, setShowPlanCheck] = useState(false);
  // Calm overview first: all training days collapsed until one is tapped
  const [expandedDayId, setExpandedDayId] = useState<string | null>(null);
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

  const handleUpdatePlanDayWeekday = async (
    day: PlanDay,
    defaultWeekday: number | null
  ) => {
    await db.planDays.update(day.id, { defaultWeekday, updatedAt: nowIso() });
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
    <div className="flex flex-col pb-8 bg-[#0D0D0F]">
      <header className="px-4 pt-safe pt-4 border-b border-[#26262B] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-[25px] font-bold tracking-[-0.02em] text-[#F5F5F7]">
            Pläne
          </h1>
          <div className="flex items-center gap-1">
            {subTab === 'plan' && (
              <button
                type="button"
                onClick={() => setShowWizard(true)}
                className="min-h-[44px] px-2 text-[15px] font-medium text-[#F5F5F7] hover:text-[#FFFFFF] inline-flex items-center gap-1 transition-colors"
              >
                <Plus className="w-4 h-4" strokeWidth={2.25} />
                <span>Neuer Plan</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Einstellungen öffnen"
              className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-lg text-[#A1A1AA] hover:text-[#F5F5F7] active:scale-95 transition-colors"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Clean segmented sub-tabs */}
        <div className="grid grid-cols-3 gap-2 pb-3">
          {(
            [
              { id: 'plan', label: 'Plan' },
              { id: 'exercises', label: 'Übungen' },
              { id: 'gyms', label: 'Studios' },
            ] as { id: PlansSubTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              aria-pressed={subTab === tab.id}
              className={`min-h-[44px] px-3 rounded-lg text-[14px] font-medium transition-colors ${
                subTab === tab.id ? 'seg-on' : 'seg-off'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {subTab === 'plan' && (
        <div className="divide-y divide-[#26262B]">
          {/* Active Plan Compact Switcher Row */}
          {activePlan && (
            <div className="px-4 py-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setRenamingPlanId(null);
                  setShowPlanSheet(true);
                }}
                className="min-h-[44px] -ml-1.5 px-1.5 rounded-lg flex items-center gap-2 text-left min-w-0 hover:bg-[#1A1A1E] transition-colors"
              >
                <span className="text-[16px] font-semibold text-[#F5F5F7] truncate">
                  {activePlan.name}
                </span>
                <ChevronDown className="w-4 h-4 text-[#A1A1AA] shrink-0" />
              </button>
              {plans.length > 1 && (
                <span className="text-[13px] text-[#A1A1AA] tabular-nums shrink-0">
                  {plans.length} Pläne
                </span>
              )}
            </div>
          )}

          {/* Plan Volume Check: Simplified 1-line summary (no (i) button) */}
          <section className="px-4 py-1.5">
            <button
              type="button"
              onClick={() => setShowPlanCheck((prev) => !prev)}
              aria-expanded={showPlanCheck}
              className="w-full min-h-[48px] flex items-center justify-between gap-2 text-left min-w-0"
            >
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                <span className="text-[15px] font-medium text-[#F5F5F7] tabular-nums truncate">
                  Wochenvolumen · {mainInTargetCount}/{mainVolumeItems.length} im Ziel
                </span>
                {planCheck.sessionWarnings.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-[13px] text-[#A1A1AA] tabular-nums shrink-0">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B]" />
                    {planCheck.sessionWarnings.length}
                  </span>
                )}
              </div>
              {showPlanCheck ? (
                <ChevronUp className="w-4 h-4 text-[#A1A1AA] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#A1A1AA] shrink-0" />
              )}
            </button>

            {showPlanCheck && (
              <div className="pb-4 pt-2 space-y-4">
                {planCheck.sessionWarnings.length > 0 && (
                  <div className="space-y-2">
                    {planCheck.sessionWarnings.map((w, idx) => (
                      <div
                        key={`${w.planDayId}-${w.muscle}-${idx}`}
                        className="px-3.5 py-2.5 rounded-lg bg-[#18181B] flex items-start gap-2 text-[13px] text-[#A1A1AA]"
                      >
                        <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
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
                <div className="w-full min-h-[60px] py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => {
                        setExpandedDayId(isExpanded ? null : day.id);
                        setExpandedPdeId(null);
                      }}
                      className="min-h-[44px] w-full text-left min-w-0"
                    >
                      <h2 className="text-[17px] font-semibold text-[#F5F5F7] truncate">
                        {day.name}
                      </h2>
                    </button>
                    <p className="text-[13px] text-[#A1A1AA] tabular-nums">
                      {activeExercisesCount} Übungen · {workSetsSum} Arbeitssätze
                    </p>
                  </div>
                  {/* Weekday dropdown: same column for every day (alignment) */}
                  <label className="relative inline-flex items-center shrink-0">
                    <span className="sr-only">Wochentag für {day.name}</span>
                    <select
                      value={
                        day.defaultWeekday !== undefined && day.defaultWeekday !== null
                          ? String(day.defaultWeekday)
                          : 'flexible'
                      }
                      onChange={(e) => {
                        const v = e.target.value;
                        void handleUpdatePlanDayWeekday(
                          day,
                          v === 'flexible' ? null : Number(v)
                        );
                      }}
                      className="appearance-none w-[100px] min-h-[44px] pl-8 pr-2.5 rounded-lg bg-[#18181B] text-[14px] font-medium text-[#F5F5F7] focus:outline-none focus:ring-1 focus:ring-[#22C55E]"
                    >
                      <option value="flexible" className="bg-[#18181B]">
                        Flexibel
                      </option>
                      {WEEKDAYS_MON_TO_SUN.map((wd) => (
                        <option key={wd} value={String(wd)} className="bg-[#18181B]">
                          {DAY_OF_WEEK_LABELS[wd]}
                        </option>
                      ))}
                    </select>
                    <CalendarDays
                      aria-hidden="true"
                      className="pointer-events-none absolute left-2.5 w-4 h-4 text-[#A1A1AA]"
                    />
                  </label>
                  <button
                    type="button"
                    aria-label={isExpanded ? `${day.name} einklappen` : `${day.name} aufklappen`}
                    aria-expanded={isExpanded}
                    onClick={() => {
                      setExpandedDayId(isExpanded ? null : day.id);
                      setExpandedPdeId(null);
                    }}
                    className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#A1A1AA] hover:text-[#F5F5F7]"
                  >
                    {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                  </button>
                </div>

                {isExpanded && (
                  <div className="pb-5 pt-1 space-y-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPickerDay(day)}
                        className="flex-1 min-h-[44px] px-3.5 rounded-lg bg-[#18181B] hover:bg-[#242429] text-[#F5F5F7] text-[14px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        <Plus className="w-4 h-4 text-[#A1A1AA]" strokeWidth={2.25} />
                        <span>Übung hinzufügen</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenOrderPreview(day)}
                        className="min-h-[44px] px-3.5 rounded-lg bg-[#18181B] hover:bg-[#242429] text-[#A1A1AA] hover:text-[#F5F5F7] text-[14px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                      >
                        <ArrowUpDown className="w-4 h-4" />
                        <span>Umsortieren</span>
                      </button>
                    </div>

                    {/* Compact Accordion Exercise List (max 1 open at a time) */}
                    <div className="divide-y divide-[#26262B] border-t border-[#26262B]">
                      {day.exercises.map((pe, idx) => {
                        const ex = exercisesById.get(pe.exerciseId);
                        if (!ex) return null;
                        const isItemOpen = expandedPdeId === pe.id;
                        const restSec = pe.defaultRestSec ?? ex.defaultRestSec;
                        const summaryMeta =
                          pe.targetSets === 0
                            ? `Aufwärmen${pe.warmupSets.length > 0 ? ` · ${pe.warmupSets.length} Aufwärmsatz` : ''}`
                            : `${pe.targetSets} × ${pe.repMin}–${pe.repMax} Wdh. · RIR ${pe.targetRir} · ${restSec}s${
                                pe.warmupSets.length > 0
                                  ? ` · +${pe.warmupSets.length} Aufwärmen`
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
                              className="w-full min-h-[58px] py-3 flex items-center justify-between gap-3 text-left"
                            >
                              <div className="min-w-0">
                                <div className="text-[15px] font-medium text-[#F5F5F7] truncate">
                                  <span className="tabular-nums text-[#A1A1AA] mr-1.5">
                                    {idx + 1}.
                                  </span>
                                  {ex.name}
                                </div>
                                <div className="text-[13px] text-[#A1A1AA] tabular-nums mt-0.5 truncate">
                                  {summaryMeta}
                                </div>
                              </div>
                              {isItemOpen ? (
                                <ChevronUp className="w-4 h-4 text-[#A1A1AA] shrink-0" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-[#A1A1AA] shrink-0" />
                              )}
                            </button>

                            {isItemOpen && (
                              <div className="pb-4 pt-1 space-y-3">
                                {pe.targetSets > 0 ? (
                                  <>
                                    <div className="grid grid-cols-[104px_1fr_1fr_56px] gap-2">
                                      <div className="space-y-1">
                                        <span className="text-[13px] text-[#A1A1AA]">Sätze</span>
                                        <div className="flex items-center rounded-lg bg-[#1A1A1E] overflow-hidden min-h-[44px]">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void handleUpdatePlanDayExercise(day, pe.id, {
                                                targetSets: Math.max(0, pe.targetSets - 1),
                                              })
                                            }
                                            aria-label="Satz verringern"
                                            className="w-9 h-11 flex items-center justify-center text-[#A1A1AA] hover:text-[#F5F5F7]"
                                          >
                                            <Minus className="w-4 h-4" />
                                          </button>
                                          <span className="flex-1 text-center text-[15px] font-semibold tabular-nums text-[#F5F5F7]">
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
                                            className="w-9 h-11 flex items-center justify-center text-[#F5F5F7]"
                                          >
                                            <Plus className="w-4 h-4" />
                                          </button>
                                        </div>
                                      </div>

                                      <label className="space-y-1">
                                        <span className="text-[13px] text-[#A1A1AA]">Min Wdh.</span>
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
                                          className="w-full min-h-[44px] px-2 rounded-lg bg-[#1A1A1E] border border-transparent focus:border-[#F5F5F7] focus:outline-none text-[15px] font-medium tabular-nums text-[#F5F5F7] text-center"
                                        />
                                      </label>
                                      <label className="space-y-1">
                                        <span className="text-[13px] text-[#A1A1AA]">Max Wdh.</span>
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
                                          className="w-full min-h-[44px] px-2 rounded-lg bg-[#1A1A1E] border border-transparent focus:border-[#F5F5F7] focus:outline-none text-[15px] font-medium tabular-nums text-[#F5F5F7] text-center"
                                        />
                                      </label>
                                      <label className="space-y-1">
                                        <span className="text-[13px] text-[#A1A1AA]">RIR</span>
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
                                          className="w-full min-h-[44px] px-2 rounded-lg bg-[#1A1A1E] border border-transparent focus:border-[#F5F5F7] focus:outline-none text-[15px] font-medium tabular-nums text-[#F5F5F7] text-center"
                                        />
                                      </label>
                                    </div>

                                    <label className="block space-y-1">
                                      <span className="text-[13px] text-[#A1A1AA]">Steigerung</span>
                                      <select
                                        value={pe.progressionMode}
                                        onChange={(e) =>
                                          void handleUpdatePlanDayExercise(day, pe.id, {
                                            progressionMode: e.target.value as ProgressionMode,
                                          })
                                        }
                                        className="w-full min-h-[44px] px-3 rounded-lg bg-[#1A1A1E] border border-transparent focus:border-[#F5F5F7] focus:outline-none text-[14px] text-[#F5F5F7]"
                                      >
                                        {(
                                          Object.keys(
                                            PROGRESSION_MODE_LABELS
                                          ) as ProgressionMode[]
                                        ).map((mode) => (
                                          <option key={mode} value={mode} className="bg-[#1A1A1E]">
                                            {PROGRESSION_MODE_LABELS[mode]}
                                            {mode === (ex.isCompound ? 'dynamic_dp' : 'standard_dp')
                                              ? ' (empfohlen)'
                                              : ''}
                                          </option>
                                        ))}
                                      </select>
                                    </label>
                                    <p className="-mt-1 text-[13px] text-[#A1A1AA]">
                                      {PROGRESSION_MODE_HINTS[pe.progressionMode]}
                                    </p>
                                    <label className="flex items-center gap-1.5">
                                        <span className="text-[13px] text-[#A1A1AA]">Pause</span>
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
                                          className="w-[88px] min-h-[44px] px-2.5 rounded-lg bg-[#1A1A1E] border border-transparent focus:border-[#F5F5F7] focus:outline-none text-[15px] tabular-nums text-[#F5F5F7]"
                                        />
                                        <span className="text-[13px] text-[#A1A1AA]">s</span>
                                      </label>
                                  </>
                                ) : (
                                  <div className="flex items-center justify-between gap-2 text-[14px]">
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
                                      className="min-h-[44px] px-3 rounded-lg bg-[#1A1A1E] text-[#F5F5F7] font-medium"
                                    >
                                      + Arbeitssätze
                                    </button>
                                  </div>
                                )}

                                {/* Warm-up sets 0 | 1 | 2 */}
                                <div className="flex items-center justify-between gap-3">
                                  <span className="text-[13px] text-[#A1A1AA]">Aufwärmsätze</span>
                                  <div className="grid grid-cols-3 gap-1.5 w-[156px]">
                                    {[0, 1, 2].map((n) => {
                                      const active = pe.warmupSets.length === n;
                                      return (
                                        <button
                                          key={n}
                                          type="button"
                                          aria-pressed={active}
                                          onClick={() =>
                                            void handleUpdatePlanDayExercise(day, pe.id, {
                                              warmupSets: Array.from({ length: n }, (_, i) =>
                                                pe.warmupSets[i] ?? {
                                                  weightKg:
                                                    pe.warmupSets[0]?.weightKg ??
                                                    (ex.isBodyweight
                                                      ? 0
                                                      : Math.round((pe.initialWeightKg ?? 20) * 0.5)),
                                                  reps: i === 0 ? 8 : 5,
                                                }
                                              ),
                                            })
                                          }
                                          className={`min-h-[44px] rounded-lg text-[14px] font-medium tabular-nums transition-colors ${
                                            active ? 'seg-on' : 'seg-off'
                                          }`}
                                        >
                                          {n}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>

                                {/* Move & Remove Row */}
                                <div className="flex items-center justify-between pt-1">
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() =>
                                        void handleMovePlanDayExercise(day, idx, -1)
                                      }
                                      className="min-h-[44px] px-3 rounded-lg bg-[#1A1A1E] text-[14px] text-[#A1A1AA] hover:text-[#F5F5F7] inline-flex items-center gap-1 disabled:opacity-30"
                                    >
                                      <ArrowUp className="w-4 h-4" />
                                      Hoch
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === day.exercises.length - 1}
                                      onClick={() =>
                                        void handleMovePlanDayExercise(day, idx, 1)
                                      }
                                      className="min-h-[44px] px-3 rounded-lg bg-[#1A1A1E] text-[14px] text-[#A1A1AA] hover:text-[#F5F5F7] inline-flex items-center gap-1 disabled:opacity-30"
                                    >
                                      <ArrowDown className="w-4 h-4" />
                                      Runter
                                    </button>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleRemovePlanDayExercise(day, pe.id)
                                    }
                                    className="min-h-[44px] px-3 rounded-lg text-[14px] text-[#A1A1AA] hover:text-[#F5F5F7] inline-flex items-center gap-1"
                                  >
                                    <Trash2 className="w-4 h-4" />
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
            onShowUndo={onShowUndo}
          />
        </div>
      )}

      {/* Multi-Plan Switcher / Manager Sheet */}
      {showPlanSheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Trainingspläne verwalten"
          className="fixed inset-0 z-50 bg-[#0D0D0F]/85 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
          onClick={() => setShowPlanSheet(false)}
        >
          <div
            className="w-full max-w-[464px] max-h-[84dvh] flex flex-col rounded-xl bg-[#1A1A1E] border border-[#26262B] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-[#26262B] flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[18px] font-semibold text-[#F5F5F7]">
                  Gespeicherte Pläne
                </h2>
                <p className="text-[13px] text-[#A1A1AA] mt-0.5">
                  Bestehende Pläne bleiben erhalten.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPlanSheet(false)}
                aria-label="Schließen"
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#A1A1AA] hover:text-[#F5F5F7]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#26262B] px-4 py-1">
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
                          className="flex-1 min-h-[44px] px-3 rounded-lg bg-[#242429] border border-[#F5F5F7] text-[15px] text-[#F5F5F7] focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="min-h-[44px] px-3.5 rounded-lg bg-[#F5F5F7] text-[14px] font-semibold text-[#0D0D0F]"
                        >
                          OK
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingPlanId(null)}
                          aria-label="Abbrechen"
                          className="min-w-[44px] min-h-[44px] px-2 rounded-lg text-[14px] text-[#A1A1AA]"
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
                            <span className="text-[15px] font-semibold text-[#F5F5F7] truncate">
                              {p.name}
                            </span>
                            {isActive && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#22C55E]/[0.14] text-[13px] font-medium text-[#22C55E] shrink-0">
                                <Check className="w-3 h-3 text-[#22C55E]" strokeWidth={2.75} />
                                Aktiv
                              </span>
                            )}
                          </div>
                          <div className="text-[13px] text-[#A1A1AA] tabular-nums mt-0.5">
                            {daysCount} {daysCount === 1 ? 'Trainingstag' : 'Trainingstage'}
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleDuplicatePlan(p)}
                            aria-label={`${p.name} duplizieren`}
                            title="Duplizieren"
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#A1A1AA] hover:text-[#F5F5F7] hover:bg-[#242429]"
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
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#A1A1AA] hover:text-[#F5F5F7] hover:bg-[#242429]"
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
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#A1A1AA] hover:text-[#F5F5F7] hover:bg-[#242429] disabled:opacity-25"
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

            <div className="p-3.5 border-t border-[#26262B]">
              <button
                type="button"
                onClick={() => {
                  setShowPlanSheet(false);
                  setShowWizard(true);
                }}
                className="w-full min-h-[48px] px-4 rounded-xl btn-primary text-[15px] flex items-center justify-between transition-colors"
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
          subtitle="Übung wählen oder neu erstellen."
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
          className="fixed inset-0 z-50 bg-[#0D0D0F]/85 flex items-end sm:items-center justify-center p-4"
          onClick={() => setOrderPreview(null)}
        >
          <div
            className="w-full max-w-[448px] rounded-xl bg-[#1A1A1E] border border-[#26262B] p-4 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-[18px] font-semibold text-[#F5F5F7]">
                Neue Reihenfolge · {orderPreview.dayName}
              </h3>
              <p className="text-[13px] text-[#A1A1AA] mt-1">
                Schwere Grundübungen zuerst, Isolationen danach, Bauch am Ende.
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
                    className={`px-3 py-2.5 rounded-lg bg-[#242429] text-[14px] flex items-center justify-between ${
                      moved ? 'text-[#F5F5F7]' : 'text-[#A1A1AA]'
                    }`}
                  >
                    <span className="tabular-nums">
                      {idx + 1}. {ex?.name ?? pe.exerciseId}
                    </span>
                    {moved && (
                      <span className="text-[13px] text-[#A1A1AA] tabular-nums">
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
                className="min-h-[46px] px-3 rounded-lg bg-[#242429] text-[14px] font-medium text-[#F5F5F7]"
              >
                Abbrechen
              </button>
              <button
                type="button"
                onClick={() => void handleApplyOptimizedOrder()}
                className="min-h-[46px] px-3 rounded-lg btn-primary text-[14px] transition-colors"
              >
                Speichern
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
