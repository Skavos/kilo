import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  BarChart3,
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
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
  exercises: Exercise[];
  exercisesById: Map<string, Exercise>;
  gymProfiles: GymProfile[];
  activeGymProfile?: GymProfile;
  settings: AppSettings;
  onSelectPlan: (planId: string) => void;
  onSelectGymProfile: (gymProfileId: string) => void;
}

type PlansSubTab = 'plan' | 'exercises' | 'gyms';

export function PlansView({
  plans,
  activePlan,
  planDays,
  exercises,
  exercisesById,
  gymProfiles,
  activeGymProfile,
  settings,
  onSelectPlan,
  onSelectGymProfile,
}: PlansViewProps) {
  const [subTab, setSubTab] = useState<PlansSubTab>('plan');
  const [showWizard, setShowWizard] = useState(false);
  const [showPlanCheck, setShowPlanCheck] = useState(false);
  const [expandedDayId, setExpandedDayId] = useState<string | null>(
    planDays[0]?.id ?? null
  );
  const [addingToDayId, setAddingToDayId] = useState<string | null>(null);
  const [addExerciseId, setAddExerciseId] = useState<string>('');
  const [orderPreview, setOrderPreview] = useState<{
    dayId: string;
    dayName: string;
    before: PlanDayExercise[];
    after: PlanDayExercise[];
  } | null>(null);

  const nonExcludedExercises = useMemo(
    () =>
      exercises
        .filter((e) => !e.isExcluded)
        .sort((a, b) => a.name.localeCompare(b.name, 'de')),
    [exercises]
  );

  const planCheck = useMemo(
    () => computePlanVolumeCheck(planDays, exercisesById),
    [planDays, exercisesById]
  );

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

  const handleRemovePlanDayExercise = async (day: PlanDay, pdeId: string) => {
    const updated = day.exercises
      .filter((pe) => pe.id !== pdeId)
      .map((pe, idx) => ({ ...pe, orderIndex: idx }));
    await db.planDays.update(day.id, { exercises: updated, updatedAt: nowIso() });
  };

  const handleAddExerciseToDay = async (day: PlanDay) => {
    const exId = addExerciseId || nonExcludedExercises[0]?.id;
    const ex = exercisesById.get(exId);
    if (!ex) return;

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
    setAddingToDayId(null);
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
    <div className="px-4 pt-safe py-5 space-y-5">
      <header className="space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold tracking-tight text-[#F8FAFC]">Pläne</h1>
          {subTab === 'plan' && (
            <button
              type="button"
              onClick={() => setShowWizard(true)}
              className="min-h-[40px] px-3 rounded-md bg-[#38BDF8] text-[#0F172A] text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Plan-Assistent
            </button>
          )}
        </div>

        {/* 3-Way Sub-Navigation */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#1E293B] border border-[#334155]">
          {(
            [
              { id: 'plan', label: 'Trainingsplan' },
              { id: 'exercises', label: 'Übungen' },
              { id: 'gyms', label: 'Gyms' },
            ] as { id: PlansSubTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[40px] rounded-md text-xs font-semibold transition-colors ${
                subTab === tab.id
                  ? 'bg-[#0F172A] text-[#38BDF8] border border-[#334155]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {subTab === 'plan' && (
        <div className="space-y-4">
          {/* Plan Selector */}
          {plans.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {plans.map((p) => {
                const active = p.id === activePlan?.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPlan(p.id)}
                    className={`shrink-0 min-h-[40px] px-3 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 ${
                      active
                        ? 'bg-[#1E293B] border-[#38BDF8] text-[#F8FAFC]'
                        : 'bg-[#0F172A] border-[#334155] text-[#94A3B8]'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5 text-[#38BDF8]" />}
                    {p.name}
                  </button>
                );
              })}
            </div>
          )}

          {/* Plan-Check: Fractional Weekly Volume & >11/Session Stacking Warning */}
          <section className="rounded-lg bg-[#1E293B] border border-[#334155] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowPlanCheck((prev) => !prev)}
              className="w-full min-h-[48px] px-4 flex items-center justify-between text-left"
            >
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#38BDF8]" />
                <span className="text-sm font-semibold text-[#F8FAFC]">
                  Plan-Check (Fraktionales Volumen)
                </span>
                {planCheck.sessionWarnings.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/50 text-[10px] font-bold text-[#F59E0B] tabular-nums">
                    {planCheck.sessionWarnings.length} Hinweis
                  </span>
                )}
              </div>
              {showPlanCheck ? (
                <ChevronUp className="w-4 h-4 text-[#94A3B8]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#94A3B8]" />
              )}
            </button>

            {showPlanCheck && (
              <div className="px-4 pb-4 pt-2 border-t border-[#334155] space-y-3">
                <p className="text-xs text-[#94A3B8]">
                  Geplante Wochensätze (Hauptmuskel 1,0 · Hilfsmuskel 0,5 · nur Arbeitssätze) gegen Zielkorridor 10–16 Sätze/Woche.
                </p>

                {planCheck.sessionWarnings.length > 0 && (
                  <div className="space-y-2">
                    {planCheck.sessionWarnings.map((w, idx) => (
                      <div
                        key={`${w.planDayId}-${w.muscle}-${idx}`}
                        className="p-2.5 rounded-md bg-[#F59E0B]/10 border border-[#F59E0B]/40 flex items-start gap-2 text-xs text-[#F59E0B]"
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{w.message}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  {planCheck.weeklyVolume.map((item) => {
                    const pct = Math.min(100, (item.sets / 20) * 100);
                    const color =
                      item.status === 'optimal'
                        ? 'bg-[#22C55E]'
                        : item.status === 'high'
                          ? 'bg-[#F59E0B]'
                          : 'bg-[#38BDF8]';
                    const statusLabel =
                      item.status === 'optimal'
                        ? 'Zielkorridor'
                        : item.status === 'high'
                          ? 'Hoch (>16)'
                          : 'Unter 10';
                    return (
                      <div key={item.muscle} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#F8FAFC] font-medium">{item.muscle}</span>
                          <span className="text-[#94A3B8] tabular-nums">
                            {item.sets.toFixed(1).replace('.', ',')} Sätze · {statusLabel}
                          </span>
                        </div>
                        <div className="relative h-2 rounded-full bg-[#0F172A] overflow-hidden">
                          {/* Target zone 10..16 markers on a 0..20 scale (50%..80%) */}
                          <div
                            aria-hidden="true"
                            className="absolute inset-y-0 left-[50%] right-[20%] bg-[#22C55E]/15 border-x border-[#22C55E]/40"
                          />
                          <div
                            className={`h-full ${color}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* Plan Days Editor */}
          <div className="space-y-3">
            {planDays.map((day) => {
              const isExpanded = expandedDayId === day.id;
              const workSetsSum = day.exercises.reduce((s, e) => s + e.targetSets, 0);

              return (
                <section
                  key={day.id}
                  className="rounded-lg bg-[#1E293B] border border-[#334155] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedDayId(isExpanded ? null : day.id)}
                    className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between text-left"
                  >
                    <div>
                      <h2 className="text-base font-bold text-[#F8FAFC]">{day.name}</h2>
                      <p className="text-xs text-[#94A3B8] tabular-nums">
                        {day.exercises.length} Einträge · {workSetsSum} Arbeitssätze
                      </p>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="w-5 h-5 text-[#94A3B8]" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-[#94A3B8]" />
                    )}
                  </button>

                  {isExpanded && (
                    <div className="px-4 pb-4 pt-2 border-t border-[#334155] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenOrderPreview(day)}
                          className="min-h-[40px] px-3 rounded-md bg-[#0F172A] border border-[#38BDF8]/50 text-[#38BDF8] text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <ArrowUpDown className="w-3.5 h-3.5" />
                          Reihenfolge optimieren
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAddingToDayId(addingToDayId === day.id ? null : day.id);
                            setAddExerciseId(nonExcludedExercises[0]?.id ?? '');
                          }}
                          className="min-h-[40px] px-3 rounded-md bg-[#0F172A] border border-[#334155] text-[#F8FAFC] text-xs font-medium inline-flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Übung
                        </button>
                      </div>

                      {addingToDayId === day.id && (
                        <div className="p-3 rounded-md bg-[#0F172A] border border-[#38BDF8]/50 space-y-2">
                          <select
                            value={addExerciseId}
                            onChange={(e) => setAddExerciseId(e.target.value)}
                            className="w-full min-h-[44px] px-2.5 rounded bg-[#1E293B] border border-[#334155] text-xs text-[#F8FAFC]"
                          >
                            {nonExcludedExercises.map((ex) => (
                              <option key={ex.id} value={ex.id} className="bg-[#1E293B]">
                                {ex.name} ({ex.primaryMuscle})
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => void handleAddExerciseToDay(day)}
                            className="w-full min-h-[44px] rounded bg-[#38BDF8] text-xs font-bold text-[#0F172A]"
                          >
                            Hinzufügen
                          </button>
                        </div>
                      )}

                      <div className="space-y-2.5">
                        {day.exercises.map((pe, idx) => {
                          const ex = exercisesById.get(pe.exerciseId);
                          if (!ex) return null;
                          return (
                            <div
                              key={pe.id}
                              className="rounded-md bg-[#0F172A] border border-[#334155] p-3 space-y-2.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-sm font-semibold text-[#F8FAFC] truncate">
                                    {idx + 1}. {ex.name}
                                  </div>
                                  <div className="text-[11px] text-[#94A3B8]">
                                    {ex.primaryMuscle} · {ex.isCompound ? 'Verbund' : 'Isolation'}
                                    {pe.warmupSets.length > 0 && ` · ${pe.warmupSets.length} Warm-up`}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleRemovePlanDayExercise(day, pe.id)}
                                  aria-label={`${ex.name} aus ${day.name} entfernen`}
                                  className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#94A3B8] hover:text-[#F59E0B]"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>

                              <div className="grid grid-cols-4 gap-1.5 text-xs">
                                <label className="space-y-0.5">
                                  <span className="text-[10px] text-[#94A3B8]">Sätze</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={12}
                                    value={pe.targetSets}
                                    onChange={(e) =>
                                      void handleUpdatePlanDayExercise(day, pe.id, {
                                        targetSets: Math.max(0, parseInt(e.target.value, 10) || 0),
                                      })
                                    }
                                    className="w-full min-h-[38px] px-2 rounded bg-[#1E293B] border border-[#334155] text-center tabular-nums text-[#F8FAFC]"
                                  />
                                </label>
                                <label className="space-y-0.5">
                                  <span className="text-[10px] text-[#94A3B8]">Min</span>
                                  <input
                                    type="number"
                                    min={1}
                                    max={40}
                                    value={pe.repMin}
                                    onChange={(e) =>
                                      void handleUpdatePlanDayExercise(day, pe.id, {
                                        repMin: Math.max(1, parseInt(e.target.value, 10) || 1),
                                      })
                                    }
                                    className="w-full min-h-[38px] px-2 rounded bg-[#1E293B] border border-[#334155] text-center tabular-nums text-[#F8FAFC]"
                                  />
                                </label>
                                <label className="space-y-0.5">
                                  <span className="text-[10px] text-[#94A3B8]">Max</span>
                                  <input
                                    type="number"
                                    min={1}
                                    max={50}
                                    value={pe.repMax}
                                    onChange={(e) =>
                                      void handleUpdatePlanDayExercise(day, pe.id, {
                                        repMax: Math.max(1, parseInt(e.target.value, 10) || 1),
                                      })
                                    }
                                    className="w-full min-h-[38px] px-2 rounded bg-[#1E293B] border border-[#334155] text-center tabular-nums text-[#F8FAFC]"
                                  />
                                </label>
                                <label className="space-y-0.5">
                                  <span className="text-[10px] text-[#94A3B8]">RIR</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={5}
                                    value={pe.targetRir}
                                    onChange={(e) =>
                                      void handleUpdatePlanDayExercise(day, pe.id, {
                                        targetRir: Math.max(0, parseInt(e.target.value, 10) || 0),
                                      })
                                    }
                                    className="w-full min-h-[38px] px-2 rounded bg-[#1E293B] border border-[#334155] text-center tabular-nums text-[#F8FAFC]"
                                  />
                                </label>
                              </div>

                              <div className="grid grid-cols-2 gap-2">
                                <select
                                  aria-label="Progressionsmodus"
                                  value={pe.progressionMode}
                                  onChange={(e) =>
                                    void handleUpdatePlanDayExercise(day, pe.id, {
                                      progressionMode: e.target.value as ProgressionMode,
                                    })
                                  }
                                  className="min-h-[38px] px-2 rounded bg-[#1E293B] border border-[#334155] text-[11px] text-[#F8FAFC]"
                                >
                                  {(Object.keys(PROGRESSION_MODE_LABELS) as ProgressionMode[]).map(
                                    (mode) => (
                                      <option key={mode} value={mode} className="bg-[#1E293B]">
                                        {PROGRESSION_MODE_LABELS[mode]}
                                      </option>
                                    )
                                  )}
                                </select>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[11px] text-[#94A3B8]">Pause</span>
                                  <input
                                    type="number"
                                    min={30}
                                    max={360}
                                    step={15}
                                    value={pe.defaultRestSec ?? ex.defaultRestSec}
                                    onChange={(e) =>
                                      void handleUpdatePlanDayExercise(day, pe.id, {
                                        defaultRestSec: Math.max(
                                          15,
                                          parseInt(e.target.value, 10) || ex.defaultRestSec
                                        ),
                                      })
                                    }
                                    className="w-full min-h-[38px] px-2 rounded bg-[#1E293B] border border-[#334155] text-center text-xs tabular-nums text-[#F8FAFC]"
                                  />
                                  <span className="text-[11px] text-[#94A3B8]">s</span>
                                </div>
                              </div>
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
        </div>
      )}

      {subTab === 'exercises' && <ExerciseLibraryView exercises={exercises} />}

      {subTab === 'gyms' && (
        <GymProfilesView
          gymProfiles={gymProfiles}
          activeGymProfileId={activeGymProfile?.id}
          exercises={exercises}
          onSelectGymProfile={onSelectGymProfile}
        />
      )}

      {/* Order Optimizer Preview Modal */}
      {orderPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vorschau Reihenfolge-Optimierung"
          className="fixed inset-0 z-50 bg-[#0F172A]/85 flex items-end sm:items-center justify-center p-4"
          onClick={() => setOrderPreview(null)}
        >
          <div
            className="w-full max-w-[448px] rounded-lg bg-[#1E293B] border border-[#334155] p-4 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-base font-bold text-[#F8FAFC]">
                Reihenfolge-Vorschau · {orderPreview.dayName}
              </h3>
              <p className="text-xs text-[#94A3B8] mt-1">
                Sortierung: ZNS-schwere Verbundübungen → sekundäre Verbundübungen → Isolationen → Core.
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
                    className={`px-3 py-2 rounded bg-[#0F172A] border text-xs flex items-center justify-between ${
                      moved ? 'border-[#38BDF8]/50 text-[#F8FAFC]' : 'border-[#334155] text-[#94A3B8]'
                    }`}
                  >
                    <span className="tabular-nums">
                      {idx + 1}. {ex?.name ?? pe.exerciseId}
                    </span>
                    {moved && (
                      <span className="text-[10px] text-[#38BDF8] tabular-nums">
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
                className="min-h-[48px] rounded-md bg-[#0F172A] border border-[#334155] text-xs font-medium text-[#94A3B8]"
              >
                Abbrechen
              </button>
              <button
                type="button"
                onClick={() => void handleApplyOptimizedOrder()}
                className="min-h-[48px] rounded-md bg-[#38BDF8] text-xs font-bold text-[#0F172A]"
              >
                Reihenfolge übernehmen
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
