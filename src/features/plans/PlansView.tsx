import { useLayoutEffect, useMemo, useState } from 'react';
import { Choice } from '../../components/Choice';
import { ExercisePickerSheet } from '../../components/ExercisePickerSheet';
import { PageHead } from '../../components/PageHead';
import { Grip } from '../../components/Grip';
import { Sheet } from '../../components/Sheet';
import { Swipe } from '../../components/Swipe';
import { Tick } from '../../components/Tick';
import { VolumeCorridorList } from '../../components/VolumeCorridorList';
import { createId, db, nowIso } from '../../db/database';
import { savePlan } from '../../db/planRepo';
import { ExerciseName } from '../../components/ExerciseName';
import { Glyph, type GlyphName } from '../../design/Glyph';
import { shortNames } from '../../design/rim';
import { toLocalDateKey } from '../../engine/externalLoad';
import { emptyDay } from '../../engine/planBuilder';
import { newPlanExercise } from '../../engine/planEdit';
import { warmupsOf } from '../../engine/startWeight';
import { computePlanVolumeCheck, describePlanVolume, musclesLeftOut } from '../../engine/volume';
import { WEEKDAYS_MON_TO_SUN, derivePlanDayShortLabel, hasWeekday, inWeekOrder } from '../../engine/weekSchedule';
import { useBack } from '../../hooks/useBack';
import { useDragOrder } from '../../hooks/useDragOrder';
import {
  DAY_OF_WEEK_LABELS,
  type AppSettings,
  type Exercise,
  type GymProfile,
  type Plan,
  type PlanDay,
  type PlanDayExercise,
  type SetLog,
} from '../../types/domain';
import { ExerciseLibraryView } from './ExerciseLibraryView';
import { PlanExerciseSheet } from './PlanExerciseSheet';
import { PlanWizardModal } from './PlanWizardModal';

interface PlansViewProps {
  plans: Plan[];
  activePlan?: Plan;
  planDays: PlanDay[];
  allPlanDays: PlanDay[];
  exercises: Exercise[];
  exercisesById: Map<string, Exercise>;
  settings: AppSettings;
  gymProfile?: GymProfile;
  setLogs: SetLog[];
  /** This day is open from the start: it still needs exercises */
  openDayId?: string;
  onReplaceExercise: (day: PlanDay, planned: PlanDayExercise, exercise: Exercise) => void;
  onSelectPlan: (planId: string) => void;
  onShowUndo: (message: string, onUndo: () => void) => void;
}

export function PlansView({
  plans,
  activePlan,
  planDays,
  allPlanDays,
  exercises,
  exercisesById,
  settings,
  gymProfile,
  setLogs,
  openDayId,
  onReplaceExercise,
  onSelectPlan,
  onShowUndo,
}: PlansViewProps) {
  /** The library lies behind the plan: one goes there to lock an exercise or to add one of one's own */
  const [showLibrary, setShowLibrary] = useState(false);
  useBack(showLibrary, () => setShowLibrary(false));
  useLayoutEffect(() => void window.scrollTo(0, 0), [showLibrary]);
  const [showWizard, setShowWizard] = useState(false);
  const [showPlanSheet, setShowPlanSheet] = useState(false);
  const [renamingPlanId, setRenamingPlanId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  /** Plan whose rare actions are unfolded */
  const [morePlanId, setMorePlanId] = useState<string | null>(null);
  const [showPlanCheck, setShowPlanCheck] = useState(false);
  // Calm overview first: all training days collapsed until one is tapped
  const [expandedDayId, setExpandedDayId] = useState<string | null>(openDayId ?? null);
  /** The exercise, or the day itself, whose sheet is open */
  const [openPde, setOpenPde] = useState<{ dayId: string; id: string } | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [editDayId, setEditDayId] = useState<string | null>(null);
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
  };

  const handleDuplicatePlan = async (sourcePlan: Plan) => {
    const ts = nowIso();
    const newPlanId = createId();
    const sourceDays = inWeekOrder(allPlanDays.filter((d) => !d.isDeleted && d.planId === sourcePlan.id));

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
  };

  const handleRemoveDay = (day: PlanDay) =>
    saveDays(
      async () => void (await db.planDays.update(day.id, { isDeleted: true, updatedAt: nowIso() })),
      -1,
      `${day.name} gelöscht`,
      async () => void (await db.planDays.update(day.id, { isDeleted: false, updatedAt: nowIso() }))
    );

  const handleRenameDay = async (day: PlanDay, draft: string) => {
    const name = draft.trim();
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

  const handleReorder = async (day: PlanDay, ids: string[]) => {
    // Something else may have changed the day meanwhile: what is not in the new order stays behind it
    const place = (pe: PlanDayExercise) => (ids.includes(pe.id) ? ids.indexOf(pe.id) : ids.length);
    const exercises = [...day.exercises].sort((a, b) => place(a) - place(b)).map((pe, i) => ({ ...pe, orderIndex: i }));
    await db.planDays.update(day.id, { exercises, updatedAt: nowIso() });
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

    onShowUndo(`${removedName} entfernt`, () => {
      void db.planDays.update(day.id, {
        exercises: previousExercises,
        updatedAt: nowIso(),
      });
    });
  };

  const handleAddExerciseToDay = async (day: PlanDay, ex: Exercise) => {
    await db.planDays.update(day.id, {
      exercises: [...day.exercises, newPlanExercise(ex, day.exercises.length)],
      updatedAt: nowIso(),
    });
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

  const openDay = planDays.find((d) => d.id === openPde?.dayId);
  const openPlanned = openDay?.exercises.find((pe) => pe.id === openPde?.id);
  const openExercise = openPlanned && exercisesById.get(openPlanned.exerciseId);
  const editDay = planDays.find((d) => d.id === editDayId);
  const hasWeekdays = planDays.some(hasWeekday);

  return (
    <div className="flex flex-col pb-5">
      {showLibrary ? (
        <>
          <PageHead title="Alle Übungen" onBack={() => setShowLibrary(false)} />
          <div className="px-4 pt-3">
            <ExerciseLibraryView exercises={exercises} />
          </div>
        </>
      ) : (
        <>
          <PageHead title="Plan" sub={plans.length > 1 ? activePlan?.name : undefined} />
          <div className="px-4 pt-3 grid grid-cols-1 gap-2.5">
            {planDays.map((day) => {
              const isExpanded = expandedDayId === day.id;
              const names = shortNames(day.exercises.flatMap((pe) => exercisesById.get(pe.exerciseId)?.name ?? []));
              return (
                <section key={day.id} aria-label={day.name} className="tile">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => setExpandedDayId(isExpanded ? null : day.id)}
                    className="w-full min-h-[62px] px-4 py-3.5 flex flex-wrap items-baseline gap-x-3 text-left"
                  >
                    <PlanWeekday day={day} isColumn={hasWeekdays} />
                    {/* With large type below the weekday instead of beside it */}
                    <span className="min-w-0 flex-[1_1_10.5em]">
                      <span className="flex items-baseline justify-between gap-3">
                        <h2 className="cast min-w-0 text-[min(1.3rem,6.4vw)] leading-tight break-words hyphens-auto">{day.name}</h2>
                        {!hasWeekday(day) && <span className="shrink-0 text-ink-2">flexibel</span>}
                      </span>
                      {!isExpanded && (
                        <span className="mt-1 block leading-snug text-ink-2 break-words">
                          {names.length === 0 ? 'Noch keine Übungen' : names.join(', ')}
                        </span>
                      )}
                    </span>
                  </button>
                  {isExpanded && (
                    <div className="px-4 pb-3.5">
                      <DayExercises
                        day={day}
                        exercisesById={exercisesById}
                        onOpen={(id) => setOpenPde({ dayId: day.id, id })}
                        onReorder={(ids) => void handleReorder(day, ids)}
                        onRemove={(id) => void handleRemovePlanDayExercise(day, id)}
                      />
                      <div className="acts mt-2">
                        <button type="button" onClick={() => setPickerDay(day)} aria-label="Übung hinzufügen">
                          <Glyph name="plus" weight={2.6} />
                          Übung
                        </button>
                        <button type="button" onClick={() => setEditDayId(day.id)} aria-label={`Tag ändern: ${day.name}`}>
                          <Glyph name="pen" />
                          Tag ändern
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              );
            })}

            <div className="rows mt-2.5 [--row-inset:49px]">
              {activePlan && (
                <PlanRow glyph="plus" label="Tag hinzufügen" onDo={() => void handleAddDay()} />
              )}
              {/* Does the plan give every muscle enough? */}
              {mainVolumeItems.length > 0 && (
                <PlanRow glyph="chart" label="Sätze pro Muskel" onDo={() => setShowPlanCheck(true)} leads />
              )}
              <PlanRow glyph="list" label="Alle Übungen" onDo={() => setShowLibrary(true)} leads />
              {activePlan && (
                <PlanRow
                  glyph="swap"
                  label="Plan wechseln"
                  onDo={() => {
                    setRenamingPlanId(null);
                    setMorePlanId(null);
                    setShowPlanSheet(true);
                  }}
                  leads
                />
              )}
            </div>
          </div>
        </>
      )}

      {showPlanCheck && (
        <Sheet title="Sätze pro Muskel" onClose={() => setShowPlanCheck(false)}>
          <div className="px-4 pt-1 pb-5">
            <p className="mb-4 leading-snug text-ink-2">{volumeSummary}.</p>
            {planCheck.sessionWarnings.map((w, idx) => (
              <p key={`${w.planDayId}-${w.muscle}-${idx}`} className="mb-4 font-bold leading-snug">
                {w.message}
              </p>
            ))}
            <VolumeCorridorList
              items={planCheck.weeklyVolume}
              leftOut={musclesLeftOut(planCheck.weeklyVolume)}
              emptyText="Noch keine Sätze im Plan."
            />
            <p className="mt-5 text-[0.9375rem] leading-snug text-ink-2">
              10 bis 16 Sätze pro Woche passen für die meisten, auch weniger baut Muskeln auf.
            </p>
          </div>
        </Sheet>
      )}

      {openDay && openPlanned && openExercise && !replacing && (
        <PlanExerciseSheet
          key={openPlanned.id}
          pe={openPlanned}
          exercise={openExercise}
          warmups={warmupsOf(openPlanned, openExercise, openDay.exercises.slice(0, openDay.exercises.indexOf(openPlanned)), exercisesById).warmups.length}
          onChange={(patch) => void handleUpdatePlanDayExercise(openDay, openPlanned.id, patch)}
          onReplace={() => setReplacing(true)}
          onRemove={() => {
            setOpenPde(null);
            void handleRemovePlanDayExercise(openDay, openPlanned.id);
          }}
          onClose={() => setOpenPde(null)}
        />
      )}
      {openDay && openPlanned && openExercise && replacing && (
        <ExercisePickerSheet
          title={`${openExercise.name} ersetzen`}
          exercises={exercises.filter((ex) => ex.id !== openExercise.id)}
          onSelectExercise={(ex) => {
            const before = openDay.exercises;
            onReplaceExercise(openDay, openPlanned, ex);
            onShowUndo(`${ex.name} statt ${openExercise.name}`, () => {
              void db.planDays.update(openDay.id, { exercises: before, updatedAt: nowIso() });
            });
          }}
          onClose={() => setReplacing(false)}
        />
      )}

      {editDay && (
        <DaySheet
          key={editDay.id}
          day={editDay}
          others={planDays.filter((d) => d.id !== editDay.id)}
          onRename={(name) => void handleRenameDay(editDay, name)}
          onWeekday={(weekday) => void handleUpdatePlanDayWeekday(editDay, weekday)}
          onRemove={
            planDays.length > 1
              ? () => {
                  setEditDayId(null);
                  void handleRemoveDay(editDay);
                }
              : undefined
          }
          onClose={() => setEditDayId(null)}
        />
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
              className="btn-primary mb-1 w-full min-h-[60px] px-4 text-[1.0625rem]"
            >
              Neuen Plan erstellen
            </button>
          }
        >
          <ul className="rows mx-4 mb-4 [--row-inset:56px]">
            {plans.map((p) => {
              const isActive = p.id === activePlan?.id;
              const days = dayCountByPlanId.get(p.id) ?? 0;
              if (renamingPlanId === p.id) {
                return (
                  <li key={p.id} className="p-3">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleRenamePlan(p.id);
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        autoFocus
                        aria-label="Name des Plans"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        className="field"
                      />
                      <button type="submit" className="btn-secondary min-h-[48px] px-4">
                        Speichern
                      </button>
                    </form>
                  </li>
                );
              }
              const more = morePlanId === p.id;
              return (
                <li key={p.id}>
                  <div className="flex items-center">
                    <button
                      type="button"
                      aria-current={isActive ? 'true' : undefined}
                      onClick={() => {
                        if (!isActive) {
                          onSelectPlan(p.id);
                          setExpandedDayId(null);
                        }
                        setShowPlanSheet(false);
                      }}
                      className="flex-1 min-w-0 min-h-[66px] pl-4 py-2 flex items-center gap-3 text-left"
                    >
                      <Tick on={isActive} />
                      <span className="min-w-0">
                        <span className="block font-bold text-[1.0625rem] leading-snug break-words hyphens-auto">{p.name}</span>
                        <span className="block text-[0.9375rem] text-ink-2">
                          {days} {days === 1 ? 'Trainingstag' : 'Trainingstage'}
                          {isActive && <span className="sr-only">, aktiv</span>}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-expanded={more}
                      aria-label={`Mehr: ${p.name}`}
                      onClick={() => setMorePlanId(more ? null : p.id)}
                      className="w-13 h-13 mr-1 shrink-0 grid place-items-center"
                    >
                      <Glyph name="more" />
                    </button>
                  </div>
                  {more && (
                    <div className="acts px-3 pb-3">
                      <button
                        type="button"
                        aria-label={`Umbenennen: ${p.name}`}
                        onClick={() => {
                          setRenamingPlanId(p.id);
                          setRenameDraft(p.name);
                        }}
                      >
                        <Glyph name="pen" size={21} />
                        Umbenennen
                      </button>
                      <button type="button" aria-label={`Kopieren: ${p.name}`} onClick={() => void handleDuplicatePlan(p)}>
                        <Glyph name="copy" size={21} />
                        Kopieren
                      </button>
                      {plans.length > 1 && (
                        <button type="button" aria-label={`Löschen: ${p.name}`} onClick={() => void handleArchivePlan(p)}>
                          Löschen
                        </button>
                      )}
                    </div>
                  )}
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

function PlanRow({ glyph, label, onDo, leads = false }: { glyph: GlyphName; label: string; onDo: () => void; leads?: boolean }) {
  return (
    <button type="button" onClick={onDo} className="row font-bold">
      <Glyph name={glyph} size={21} className="text-ink-2" />
      <span className="flex-1 min-w-0">{label}</span>
      {leads && <Glyph name="open" size={18} weight={2.6} className="text-steel" />}
    </button>
  );
}

/** The weekdays stand below each other on the left, so the week can be read from top to bottom */
function PlanWeekday({ day, isColumn }: { day: PlanDay; isColumn: boolean }) {
  if (!isColumn) return null;
  return <span className="w-[1.75em] shrink-0 text-[1.0625rem] font-bold text-ink-2">{hasWeekday(day) && DAY_OF_WEEK_LABELS[day.defaultWeekday!]}</span>;
}

/** Which exercises, in which order, and how much of each. */
function DayExercises({
  day,
  exercisesById,
  onOpen,
  onReorder,
  onRemove,
}: {
  day: PlanDay;
  exercisesById: Map<string, Exercise>;
  onOpen: (id: string) => void;
  onReorder: (ids: string[]) => void;
  onRemove: (id: string) => void;
}) {
  const rows = day.exercises.filter((pe) => exercisesById.has(pe.exerciseId));
  const [said, setSaid] = useState('');
  const nameOf = (pe: PlanDayExercise) => exercisesById.get(pe.exerciseId)!.name;
  const { listRef, isMoving, heldIndex, rowStyle, grip } = useDragOrder<HTMLUListElement>(
    rows.map((pe) => pe.id),
    (ids, from, to) => {
      onReorder(ids);
      setSaid(`${nameOf(rows[from])}, Platz ${to + 1} von ${rows.length}`);
    }
  );
  if (rows.length === 0) return null;
  return (
    <>
      <ul
        ref={listRef}
        className={`hub ${isMoving ? 'is-moving' : ''}`}
      >
        {rows.map((pe, index) => (
          <li key={pe.id} style={rowStyle(index)} className={heldIndex === index ? 'is-held-row' : ''}>
            <div data-row-head="">
              <Swipe label="Entfernen" onSwipe={() => onRemove(pe.id)}>
                <button
                  type="button"
                  onClick={() => onOpen(pe.id)}
                  aria-label={`${nameOf(pe)}, ${
                    pe.targetSets === 0
                      ? 'Aufwärmen'
                      : `${pe.targetSets} ${pe.targetSets === 1 ? 'Satz' : 'Sätze'} mit ${pe.repMin} bis ${pe.repMax} Wiederholungen`
                  }`}
                  className="flex-1 min-w-0 min-h-[54px] py-1.5 flex flex-wrap items-center justify-between gap-x-3 text-left leading-tight"
                >
                  <span className="flex-[1_1_7em] min-w-0">
                    <ExerciseName name={nameOf(pe)} />
                  </span>
                  {pe.targetSets === 0 ? (
                    <span className="ml-auto text-ink-2">Aufwärmen</span>
                  ) : (
                    <span className="ml-auto whitespace-nowrap">
                      <b>{pe.targetSets}</b>
                      <span className="text-ink-2"> × </span>
                      <b className="text-reps">
                        {pe.repMin === pe.repMax ? pe.repMin : `${pe.repMin} bis ${pe.repMax}`}
                      </b>
                    </span>
                  )}
                </button>
                {rows.length > 1 && (
                  <Grip label={`${nameOf(pe)} verschieben, Platz ${index + 1} von ${rows.length}`} {...grip(index)} />
                )}
              </Swipe>
            </div>
          </li>
        ))}
      </ul>
      <p className="sr-only" role="status">
        {said}
      </p>
    </>
  );
}

const NAMES = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

/** Name and weekday of one training day. Both count at once. */
function DaySheet({
  day,
  others,
  onRename,
  onWeekday,
  onRemove,
  onClose,
}: {
  day: PlanDay;
  others: PlanDay[];
  onRename: (name: string) => void;
  onWeekday: (weekday: number | null) => void;
  onRemove?: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(day.name);
  const close = () => {
    onRename(name);
    onClose();
  };
  return (
    <Sheet
      title="Tag ändern"
      onClose={close}
      footer={
        <button type="button" onClick={close} className="btn-primary mb-1 w-full min-h-[60px] text-[1.0625rem]">
          Fertig
        </button>
      }
    >
      <div className="px-4 pt-2 pb-4">
        <label className="block">
          <span className="mb-1.5 block font-bold">Name</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => onRename(name)}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            className="field"
          />
        </label>
        <h3 className="mt-4 mb-1.5 font-bold">Wochentag</h3>
        <Choice
          label="Wochentag"
          value={day.defaultWeekday ?? -1}
          options={[
            ...WEEKDAYS_MON_TO_SUN.map((wd) => {
              const taken = others.find((d) => d.defaultWeekday === wd);
              return {
                value: wd as number,
                label: DAY_OF_WEEK_LABELS[wd],
                name: `${NAMES[wd]}${taken ? `, tauscht mit ${taken.name}` : ''}`,
              };
            }),
            { value: -1, label: 'flexibel' },
          ]}
          perRow={4}
          onChange={(wd) => onWeekday(wd === -1 ? null : wd)}
        />
        {others.some(hasWeekday) && (
          <p className="mt-1.5 text-[0.9375rem] leading-snug text-ink-2">Ist der Tag belegt, tauschen beide.</p>
        )}
        {onRemove && (
          <button type="button" onClick={onRemove} className="btn-secondary mt-4 w-full min-h-[52px]">
            Tag löschen
          </button>
        )}
      </div>
    </Sheet>
  );
}
