import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Minus, Plus } from 'lucide-react';
import { ExercisePickerSheet } from '../../components/ExercisePickerSheet';
import { Sheet } from '../../components/Sheet';
import { VolumeCorridorList } from '../../components/VolumeCorridorList';
import { createId, db, nowIso } from '../../db/database';
import { savePlan } from '../../db/planRepo';
import { tagStyle } from '../../design/tags';
import { toLocalDateKey } from '../../engine/externalLoad';
import { emptyDay } from '../../engine/planBuilder';
import { startWeightKg } from '../../engine/startWeight';
import { computePlanVolumeCheck, describePlanVolume } from '../../engine/volume';
import { WEEKDAYS_MON_TO_SUN, derivePlanDayShortLabel } from '../../engine/weekSchedule';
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
  type SetLog,
} from '../../types/domain';
import { NumberField } from '../../components/NumberField';
import { ExerciseLibraryView } from './ExerciseLibraryView';
import { PlanWizardModal } from './PlanWizardModal';

interface PlansViewProps {
  plans: Plan[];
  activePlan?: Plan;
  planDays: PlanDay[];
  allPlanDays: PlanDay[];
  exercises: Exercise[];
  exercisesById: Map<string, Exercise>;
  settings: AppSettings;
  dayOrder: Map<string, number>;
  gymProfile?: GymProfile;
  setLogs: SetLog[];
  /** This day is open from the start: it still needs exercises */
  openDayId?: string;
  onSelectPlan: (planId: string) => void;
  onShowUndo: (message: string, onUndo: () => void) => void;
}

type PlansSubTab = 'plan' | 'exercises';

export function PlansView({
  plans,
  activePlan,
  planDays,
  allPlanDays,
  exercises,
  exercisesById,
  settings,
  dayOrder,
  gymProfile,
  setLogs,
  openDayId,
  onSelectPlan,
  onShowUndo,
}: PlansViewProps) {
  const [subTab, setSubTab] = useState<PlansSubTab>('plan');
  const [showWizard, setShowWizard] = useState(false);
  const [showPlanSheet, setShowPlanSheet] = useState(false);
  const [renamingPlanId, setRenamingPlanId] = useState<string | null>(null);
  const [renamingDayId, setRenamingDayId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [showPlanCheck, setShowPlanCheck] = useState(false);
  // Calm overview first: all training days collapsed until one is tapped
  const [expandedDayId, setExpandedDayId] = useState<string | null>(openDayId ?? null);
  const [expandedPdeId, setExpandedPdeId] = useState<string | null>(null);
  const [pickerDay, setPickerDay] = useState<PlanDay | null>(null);

  const planCheck = useMemo(
    () => computePlanVolumeCheck(planDays, exercisesById),
    [planDays, exercisesById]
  );

  const mainVolumeItems = useMemo(
    () => planCheck.weeklyVolume.filter((v) => v.tier === 'main'),
    [planCheck.weeklyVolume]
  );
  const volumeSummary = useMemo(() => describePlanVolume(planCheck.weeklyVolume), [planCheck.weeklyVolume]);

  const dayCountByPlanId = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of allPlanDays) {
      if (d.isDeleted) continue;
      map.set(d.planId, (map.get(d.planId) ?? 0) + 1);
    }
    return map;
  }, [allPlanDays]);

  const handleSaveGeneratedPlan = async (plan: Plan, days: PlanDay[]) => {
    await savePlan(plan, days);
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
      since: toLocalDateKey(new Date()),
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

    onShowUndo(`Plan „${targetPlan.name}“ gelöscht`, () => {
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

  /** The weekly goal goes along while it is „every day of the plan“, and the banner says so */
  const saveDays = async (change: () => Promise<void>, by: 1 | -1, message: string, back: () => Promise<void>) => {
    const target = settings.weeklyGymTarget;
    const next = target === planDays.length && target + by >= 1 && target + by <= 7 ? target + by : target;
    const save = (write: () => Promise<void>, weeklyGymTarget: number) =>
      db.transaction('rw', [db.planDays, db.settings], async () => {
        await write();
        await db.settings.update('default', { weeklyGymTarget, updatedAt: nowIso() });
      });
    await save(change, next);
    onShowUndo(next === target ? message : `${message}, Wochenziel ${next}`, () => void save(back, target));
  };

  const handleAddDay = async () => {
    if (!activePlan) return;
    // Deleted days keep their colour, so the new one comes after them
    const all = await db.planDays.where('planId').equals(activePlan.id).toArray();
    const day = emptyDay(
      activePlan.id,
      Math.max(-1, ...all.map((d) => d.orderIndex)) + 1,
      null,
      planDays.map((d) => d.name)
    );
    await saveDays(
      async () => void (await db.planDays.put(day)),
      1,
      `${day.name} hinzugefügt`,
      async () => void (await db.planDays.update(day.id, { isDeleted: true, updatedAt: nowIso() }))
    );
    setExpandedDayId(day.id);
    setExpandedPdeId(null);
  };

  const handleRemoveDay = (day: PlanDay) =>
    saveDays(
      async () => void (await db.planDays.update(day.id, { isDeleted: true, updatedAt: nowIso() })),
      -1,
      `${day.name} gelöscht`,
      async () => void (await db.planDays.update(day.id, { isDeleted: false, updatedAt: nowIso() }))
    );

  const handleRenameDay = async (day: PlanDay) => {
    const name = renameDraft.trim();
    setRenamingDayId(null);
    if (!name || name === day.name) return;
    await db.planDays.update(day.id, { name, shortLabel: derivePlanDayShortLabel({ name }), updatedAt: nowIso() });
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
      initialWeightKg: startWeightKg(ex),
      startIsGuess: true,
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
    // Same rule as „Verschieben“ on „Heute“: is the day taken, both swap
    const other =
      defaultWeekday === null
        ? undefined
        : planDays.find((d) => d.id !== day.id && d.defaultWeekday === defaultWeekday);
    const before = [day, ...(other ? [other] : [])].map((d) => ({ id: d.id, defaultWeekday: d.defaultWeekday ?? null }));
    const beforeOverrides = settings.weekScheduleOverrides;
    const save = (days: { id: string; defaultWeekday: number | null }[], overrides: typeof beforeOverrides) =>
      db.transaction('rw', [db.planDays, db.settings], async () => {
        for (const d of days) await db.planDays.update(d.id, { defaultWeekday: d.defaultWeekday, updatedAt: nowIso() });
        await db.settings.update('default', { weekScheduleOverrides: overrides, updatedAt: nowIso() });
      });
    // The weekday just chosen counts right away; what else was moved this week stays where it is
    const kept = Object.entries(beforeOverrides?.planDayWeekdays ?? {}).filter(
      ([id]) => id !== day.id && id !== other?.id
    );
    await save(
      [{ id: day.id, defaultWeekday }, ...(other ? [{ id: other.id, defaultWeekday: day.defaultWeekday ?? null }] : [])],
      beforeOverrides && kept.length > 0
        ? { weekStartKey: beforeOverrides.weekStartKey, planDayWeekdays: Object.fromEntries(kept) }
        : undefined
    );
    if (other) onShowUndo(`${day.name} und ${other.name} getauscht`, () => void save(before, beforeOverrides));
  };

  const editField = (day: PlanDay, pe: PlanDayExercise, patch: Partial<PlanDayExercise>) =>
    void handleUpdatePlanDayExercise(day, pe.id, patch);

  return (
    <div className="flex flex-col pb-8">
      <header className="px-4 pt-safe">
        <h1 className="cast text-[min(1.625rem,8.6vw)] leading-none min-h-[48px] flex items-center">Plan</h1>
        <div role="group" aria-label="Bereich" className="mt-1 grid grid-cols-2 gap-1.5">
          {(
            [
              { id: 'plan', label: 'Trainingstage' },
              { id: 'exercises', label: 'Alle Übungen' },
            ] as { id: PlansSubTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              aria-pressed={subTab === tab.id}
              className={`min-h-[48px] rounded-[3px] text-[min(1rem,5.4vw)] font-medium ${subTab === tab.id ? 'seg-on' : 'seg-off'}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {subTab === 'plan' && (
        <div className="pt-4">
          {activePlan && (
            <div className="px-4 pb-3 flex flex-wrap items-center justify-between gap-x-4">
              <h2 className="text-[1.25rem] font-bold leading-tight min-w-0 break-words hyphens-auto">{activePlan.name}</h2>
              <button
                type="button"
                onClick={() => {
                  setRenamingPlanId(null);
                  setShowPlanSheet(true);
                }}
                className="btn-text min-h-[48px] text-[0.9375rem] shrink-0"
              >
                Plan wechseln
              </button>
            </div>
          )}

          {/* Training days: each one keeps its plate colour everywhere in the app */}
          <div className="border-t border-line divide-y divide-line">
            {planDays.map((day) => {
              const isExpanded = expandedDayId === day.id;
              const sets = day.exercises.reduce((n, e) => n + e.targetSets, 0);
              const count = day.exercises.filter((e) => e.targetSets > 0).length;
              return (
                <section key={day.id} style={tagStyle(dayOrder.get(day.id))} className="relative">
                  <span aria-hidden="true" className="absolute left-0 inset-y-0 w-[7px] bg-tag" />
                  <div className="pl-5 pr-4 flex flex-wrap items-center justify-between gap-x-3">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => {
                        setExpandedDayId(isExpanded ? null : day.id);
                        setExpandedPdeId(null);
                      }}
                      className="flex-1 min-w-[min(10.5rem,100%)] min-h-[72px] py-3 text-left"
                    >
                      <h3 className="text-[1.125rem] font-bold leading-tight break-words">{day.name}</h3>
                      <p className="mt-1 text-[0.9375rem] text-ink-2 tabular-nums">
                        {day.exercises.length === 0
                          ? 'Noch keine Übungen'
                          : `${sets === 1 ? '1 Satz' : `${sets} Sätze`}, ${count} ${count === 1 ? 'Übung' : 'Übungen'}`}
                      </p>
                    </button>
                    <label className="relative shrink-0">
                      <span className="sr-only">Wochentag für {day.name}</span>
                      <select
                        value={
                          day.defaultWeekday !== undefined && day.defaultWeekday !== null
                            ? String(day.defaultWeekday)
                            : 'flexible'
                        }
                        onChange={(e) => {
                          const v = e.target.value;
                          void handleUpdatePlanDayWeekday(day, v === 'flexible' ? null : Number(v));
                        }}
                        className="appearance-none bg-ground min-h-[48px] pl-3 pr-7 text-right font-semibold"
                      >
                        <option value="flexible">flexibel</option>
                        {WEEKDAYS_MON_TO_SUN.map((wd) => (
                          <option key={wd} value={String(wd)}>
                            {DAY_OF_WEEK_LABELS[wd]}
                          </option>
                        ))}
                      </select>
                      <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-0 top-3.5 w-5 h-5 text-ink-2" />
                    </label>
                  </div>

                  {isExpanded && (
                    <div className="pl-5 pr-4 pb-4">
                      <ul className="border-t border-line divide-y divide-line">
                        {day.exercises.map((pe, idx) => {
                          const ex = exercisesById.get(pe.exerciseId);
                          if (!ex) return null;
                          const open = expandedPdeId === pe.id;
                          return (
                            <li key={pe.id}>
                              <button
                                type="button"
                                aria-expanded={open}
                                onClick={() => setExpandedPdeId(open ? null : pe.id)}
                                className="w-full min-h-[60px] py-3 flex items-center justify-between gap-3 text-left"
                              >
                                <span className="min-w-0">
                                  <span className="block font-medium leading-snug">{ex.name}</span>
                                  <span className="block mt-0.5 text-[0.9375rem] text-ink-2 tabular-nums">
                                    {pe.targetSets === 0
                                      ? 'Aufwärmen'
                                      : `${pe.targetSets} × ${pe.repMin}–${pe.repMax}`}
                                    {pe.targetSets > 0 && pe.warmupSets.length > 0 && ', mit Aufwärmen'}
                                  </span>
                                </span>
                                {open ? (
                                  <ChevronUp aria-hidden="true" className="w-5 h-5 text-ink-2 shrink-0" />
                                ) : (
                                  <ChevronDown aria-hidden="true" className="w-5 h-5 text-ink-2 shrink-0" />
                                )}
                              </button>
                              {open && (
                                <ExerciseSettings
                                  pe={pe}
                                  exercise={ex}
                                  isFirst={idx === 0}
                                  isLast={idx === day.exercises.length - 1}
                                  onChange={(patch) => editField(day, pe, patch)}
                                  onMove={(dir) => void handleMovePlanDayExercise(day, idx, dir)}
                                  onRemove={() => void handleRemovePlanDayExercise(day, pe.id)}
                                />
                              )}
                            </li>
                          );
                        })}
                      </ul>
                      <button
                        type="button"
                        onClick={() => setPickerDay(day)}
                        className="btn-secondary mt-3 w-full min-h-[52px] px-4 rounded-[3px] font-semibold text-left"
                      >
                        Übung hinzufügen
                      </button>
                      {renamingDayId === day.id ? (
                        <NameForm
                          label="Name des Trainingstags"
                          value={renameDraft}
                          onChange={setRenameDraft}
                          onSave={() => void handleRenameDay(day)}
                          className="mt-3"
                        />
                      ) : (
                        <div className="mt-1 flex flex-wrap gap-x-6 text-[0.9375rem]">
                          <button
                            type="button"
                            onClick={() => {
                              setRenameDraft(day.name);
                              setRenamingDayId(day.id);
                            }}
                            aria-label={`Umbenennen: ${day.name}`}
                            className="btn-text min-h-[48px]"
                          >
                            Umbenennen
                          </button>
                          {planDays.length > 1 && (
                            <button
                              type="button"
                              onClick={() => void handleRemoveDay(day)}
                              aria-label={`Löschen: ${day.name}`}
                              className="btn-text min-h-[48px]"
                            >
                              Löschen
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
          {activePlan && (
            <div className="px-4 border-t border-line">
              <button type="button" onClick={() => void handleAddDay()} className="btn-text min-h-[56px] text-[0.9375rem]">
                Trainingstag hinzufügen
              </button>
            </div>
          )}

          {/* Does the plan give every muscle enough? */}
          {mainVolumeItems.length > 0 && (
            <section aria-label="Sätze pro Muskel" className="px-4 border-t border-line">
              <button
                type="button"
                onClick={() => setShowPlanCheck((prev) => !prev)}
                aria-expanded={showPlanCheck}
                className="w-full min-h-[72px] py-3 flex items-center justify-between gap-3 text-left"
              >
                <span>
                  <span className="block font-bold text-[1.0625rem]">Reicht das für jeden Muskel?</span>
                  <span className="block mt-1 text-[0.9375rem] text-ink-2 tabular-nums">
                    {volumeSummary}
                  </span>
                </span>
                {showPlanCheck ? (
                  <ChevronUp aria-hidden="true" className="w-5 h-5 text-ink-2 shrink-0" />
                ) : (
                  <ChevronDown aria-hidden="true" className="w-5 h-5 text-ink-2 shrink-0" />
                )}
              </button>
              {showPlanCheck && (
                <div className="pb-5">
                  {planCheck.sessionWarnings.map((w, idx) => (
                    <p
                      key={`${w.planDayId}-${w.muscle}-${idx}`}
                      className="mb-4 pl-3 border-l-[3px] border-ink leading-snug"
                    >
                      {w.message}
                    </p>
                  ))}
                  <p className="mb-4 text-[0.9375rem] leading-snug text-ink-2">
                    10 bis 16 passt für die meisten, auch weniger baut Muskeln auf. Mehr Sätze stellst du oben bei einer
                    Übung ein.
                  </p>
                  <VolumeCorridorList items={planCheck.weeklyVolume} emptyText="Noch keine Sätze im Plan." />
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {subTab === 'exercises' && (
        <div className="px-4 pt-4">
          <ExerciseLibraryView exercises={exercises} />
        </div>
      )}

      {showPlanSheet && (
        <Sheet
          title="Deine Pläne"
          onClose={() => setShowPlanSheet(false)}
          footer={
            <button
              type="button"
              onClick={() => {
                setShowPlanSheet(false);
                setShowWizard(true);
              }}
              className="w-full min-h-[56px] px-4 rounded-[3px] btn-primary text-[1.0625rem] text-left"
            >
              Neuen Plan erstellen
            </button>
          }
        >
          <ul className="px-4 divide-y divide-line">
            {plans.map((p) => {
              const isActive = p.id === activePlan?.id;
              const days = dayCountByPlanId.get(p.id) ?? 0;
              if (renamingPlanId === p.id) {
                return (
                  <li key={p.id} className="py-3">
                    <NameForm
                      label="Name des Plans"
                      value={renameDraft}
                      onChange={setRenameDraft}
                      onSave={() => void handleRenamePlan(p.id)}
                    />
                  </li>
                );
              }
              return (
                <li key={p.id} className="py-3">
                  <button
                    type="button"
                    aria-current={isActive ? 'true' : undefined}
                    onClick={() => {
                      if (!isActive) {
                        onSelectPlan(p.id);
                        setExpandedDayId(null);
                        setExpandedPdeId(null);
                      }
                      setShowPlanSheet(false);
                    }}
                    className="w-full min-h-[48px] text-left"
                  >
                    <span className="block font-bold text-[1.0625rem] leading-snug break-words">{p.name}</span>
                    <span className="block text-[0.9375rem] text-ink-2 tabular-nums">
                      {days} {days === 1 ? 'Trainingstag' : 'Trainingstage'}
                      {isActive && ', gerade aktiv'}
                    </span>
                  </button>
                  <div className="flex flex-wrap items-center gap-x-6 text-[0.9375rem]">
                    {[
                      {
                        label: 'Umbenennen',
                        run: () => {
                          setRenamingPlanId(p.id);
                          setRenameDraft(p.name);
                        },
                      },
                      { label: 'Kopieren', run: () => void handleDuplicatePlan(p) },
                      ...(plans.length > 1
                        ? [{ label: 'Löschen', run: () => void handleArchivePlan(p) }]
                        : []),
                    ].map(({ label, run }) => (
                      <button
                        key={label}
                        type="button"
                        onClick={run}
                        aria-label={`${label}: ${p.name}`}
                        className="btn-text min-h-[48px]"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </Sheet>
      )}

      {pickerDay && (
        <ExercisePickerSheet
          title={`Übung für ${pickerDay.name}`}
          exercises={exercises}
          onSelectExercise={(ex) => void handleAddExerciseToDay(pickerDay, ex)}
          onClose={() => setPickerDay(null)}
        />
      )}

      {showWizard && (
        <PlanWizardModal
          exercises={exercises}
          settings={settings}
          gymProfile={gymProfile}
          setLogs={setLogs}
          onSaveGeneratedPlan={handleSaveGeneratedPlan}
          onClose={() => setShowWizard(false)}
        />
      )}
    </div>
  );
}

const LABEL = 'block text-[0.9375rem] text-ink-2 leading-snug';

function NameForm({
  label,
  value,
  onChange,
  onSave,
  className = '',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSave: () => void;
  className?: string;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
      className={`flex gap-2 ${className}`}
    >
      <input
        type="text"
        autoFocus
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="field"
      />
      <button type="submit" className="btn-secondary min-h-[48px] px-4 rounded-[3px] font-semibold">
        Speichern
      </button>
    </form>
  );
}

/** All values of one exercise in the plan. Every change is saved at once. */
function ExerciseSettings({
  pe,
  exercise,
  isFirst,
  isLast,
  onChange,
  onMove,
  onRemove,
}: {
  pe: PlanDayExercise;
  exercise: Exercise;
  isFirst: boolean;
  isLast: boolean;
  onChange: (patch: Partial<PlanDayExercise>) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}) {
  const recommended: ProgressionMode = exercise.isCompound ? 'dynamic_dp' : 'standard_dp';
  const restSec = pe.defaultRestSec ?? exercise.defaultRestSec;
  const step = 'w-12 h-12 shrink-0 rounded-[3px] btn-secondary flex items-center justify-center disabled:opacity-40';

  return (
    <div className="pb-5 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <span>Sätze</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={pe.targetSets === 0}
            onClick={() => onChange({ targetSets: Math.max(0, pe.targetSets - 1) })}
            aria-label="Ein Satz weniger"
            className={step}
          >
            <Minus className="w-5 h-5" />
          </button>
          <output className="w-10 text-center text-[1.1875rem] font-bold tabular-nums">{pe.targetSets}</output>
          <button
            type="button"
            onClick={() => onChange({ targetSets: Math.min(12, pe.targetSets + 1) })}
            aria-label="Ein Satz mehr"
            className={step}
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>
      </div>

      {pe.targetSets === 0 ? (
        <p className="text-ink-2">Ohne Sätze dient die Übung nur zum Aufwärmen.</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3 items-end">
            {(
              [
                { key: 'repMin', label: 'Wdh. von', min: 1, max: 40 },
                { key: 'repMax', label: 'bis', min: 1, max: 50 },
                { key: 'targetRir', label: 'in Reserve', min: 0, max: 5 },
              ] as { key: 'repMin' | 'repMax' | 'targetRir'; label: string; min: number; max: number }[]
            ).map((f) => (
              <label key={f.key} className="space-y-1">
                <span className={LABEL}>{f.label}</span>
                <NumberField value={pe[f.key]} min={f.min} max={f.max} onCommit={(n) => onChange({ [f.key]: n })} />
              </label>
            ))}
          </div>
          <p className="!mt-2 text-[0.9375rem] leading-snug text-ink-2">
            Reserve heißt: so viele Wiederholungen wären am Ende des Satzes noch gegangen.
          </p>

          <div>
            <label className="block space-y-1">
              <span className={LABEL}>Wann das Gewicht steigt</span>
              <select
                value={pe.progressionMode}
                onChange={(e) => onChange({ progressionMode: e.target.value as ProgressionMode })}
                className="field"
              >
                {(Object.keys(PROGRESSION_MODE_LABELS) as ProgressionMode[]).map((mode) => (
                  <option key={mode} value={mode}>
                    {PROGRESSION_MODE_LABELS[mode]}
                    {mode === recommended ? ' (empfohlen)' : ''}
                  </option>
                ))}
              </select>
            </label>
            <p className="mt-2 text-[0.9375rem] leading-snug text-ink-2">
              {PROGRESSION_MODE_HINTS[pe.progressionMode]}
            </p>
          </div>

          <label className="flex items-center justify-between gap-3">
            <span>Pause in Sekunden</span>
            <span className="w-24">
              <NumberField value={restSec} min={15} max={600} step={15} onCommit={(n) => onChange({ defaultRestSec: n })} />
            </span>
          </label>
        </>
      )}

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <span id={`warm-${pe.id}`}>Aufwärmsätze</span>
        <div role="group" aria-labelledby={`warm-${pe.id}`} className="grid grid-cols-3 gap-1.5 w-[156px] shrink-0">
          {[0, 1, 2].map((n) => {
            const active = pe.warmupSets.length === n;
            return (
              <button
                key={n}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onChange({
                    warmupSets: Array.from(
                      { length: n },
                      (_, i) =>
                        pe.warmupSets[i] ?? {
                          weightKg:
                            pe.warmupSets[0]?.weightKg ??
                            (exercise.isBodyweight ? 0 : Math.round((pe.initialWeightKg ?? 20) * 0.5)),
                          reps: i === 0 ? 8 : 5,
                        }
                    ),
                  })
                }
                className={`min-h-[48px] rounded-[3px] font-semibold tabular-nums ${active ? 'seg-on' : 'seg-off'}`}
              >
                {n}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 text-[0.9375rem]">
        {!isFirst && (
          <button type="button" onClick={() => onMove(-1)} className="btn-text min-h-[48px]">
            Nach oben
          </button>
        )}
        {!isLast && (
          <button type="button" onClick={() => onMove(1)} className="btn-text min-h-[48px]">
            Nach unten
          </button>
        )}
        <button type="button" onClick={onRemove} className="btn-text min-h-[48px]">
          Entfernen
        </button>
      </div>
    </div>
  );
}
