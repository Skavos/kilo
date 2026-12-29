import { useMemo, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { APP_CONFIG } from '../../config/appConfig';
import { savePlan } from '../../db/planRepo';
import { restoreDatabaseFromJson } from '../../engine/fitnotesImport';
import { buildEmptyPlan, buildGuidedPlan } from '../../engine/planBuilder';
import { useBack } from '../../hooks/useBack';
import type { EquipmentPreference, Exercise, GymProfile, Plan, PlanDay } from '../../types/domain';
import { PlanPreview } from '../plans/PlanPreview';
import { EquipmentChoice, MinutesChoice } from '../plans/planChoices';
import { WeekdayPicker } from './WeekdayPicker';

interface StartViewProps {
  exercises: Exercise[];
  exercisesById: Map<string, Exercise>;
  gymProfile?: GymProfile;
  /** The chosen days wait for their exercises */
  onOwnPlan: (firstDayId: string) => void;
}

const HEAD = 'cast text-[min(1.875rem,8.6vw)] leading-[1.1]';

/** First page on a new phone, gone for good as soon as there is a plan */
export function StartView({ exercises, exercisesById, gymProfile, onOwnPlan }: StartViewProps) {
  const [weekdays, setWeekdays] = useState([1, 4]);
  const [showPlan, setShowPlan] = useState(false);
  const [minutes, setMinutes] = useState(45);
  const [equipment, setEquipment] = useState<EquipmentPreference>('maschinen_kabel');
  const [problem, setProblem] = useState<string | null>(null);
  const saving = useRef(false);
  useBack(showPlan, () => setShowPlan(false));

  const suggestion = useMemo(
    () =>
      buildGuidedPlan({
        name: 'Mein Plan',
        daysPerWeek: weekdays.length,
        weekdays,
        minutes,
        equipmentPreference: equipment,
        availableExercises: exercises,
        gymProfile,
      }),
    [weekdays, minutes, equipment, exercises, gymProfile]
  );

  const save = async (plan: Plan, days: PlanDay[]) => {
    if (saving.current) return;
    saving.current = true;
    setProblem(null);
    try {
      await savePlan(plan, days);
    } catch {
      saving.current = false;
      setProblem('Der Plan konnte nicht gespeichert werden. Ist der Speicher voll?');
      throw new Error('not saved');
    }
  };

  const load = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    try {
      await restoreDatabaseFromJson(await file.text());
    } catch {
      setProblem('Das hat nicht geklappt. Ist es eine Sicherung aus Kilo?');
    }
  };

  const alert = problem && (
    <p role="alert" className="mt-4 leading-snug">
      {problem}
    </p>
  );

  if (showPlan) {
    return (
      <div className="px-4 pt-safe pb-6 flex-1 flex flex-col">
        <button type="button" onClick={() => setShowPlan(false)} className="btn-text self-start min-h-[48px]">
          Zurück
        </button>
        <h1 className={`mt-2 ${HEAD}`}>Dein Plan</h1>
        <div className="mt-6 space-y-5">
          <MinutesChoice value={minutes} onChange={setMinutes} />
          <EquipmentChoice value={equipment} onChange={setEquipment} />
        </div>
        <div className="mt-6">
          <PlanPreview result={suggestion} exercisesById={exercisesById} />
        </div>
        <div className="sticky bottom-0 mt-6 -mx-4 px-4 pt-3 pb-safe bg-ground border-t border-line">
          {alert}
          <button
            type="button"
            onClick={() => void save(suggestion.plan, suggestion.days).catch(() => undefined)}
            className="btn-primary w-full min-h-[60px] px-4 rounded-[3px] text-[1.1875rem] text-left flex items-center justify-between gap-3"
          >
            <span>Plan nutzen</span>
            <ArrowRight aria-hidden="true" className="w-6 h-6 shrink-0" />
          </button>
        </div>
      </div>
    );
  }

  const count = weekdays.length;
  const line =
    count === 0
      ? 'Tippe auf deine Tage.'
      : count === 7
        ? 'Einen Tag Pause brauchen deine Muskeln.'
        : count === 1
          ? '1 Training pro Woche'
          : `${count} Trainings pro Woche`;

  return (
    <div className="px-4 pt-safe pb-6 flex-1 flex flex-col">
      <header className="cast text-[min(1.625rem,8.6vw)] leading-none min-h-[48px] flex items-center">{APP_CONFIG.name}</header>
      <h1 className={`mt-8 ${HEAD}`}>An welchen Tagen willst du trainieren?</h1>
      <div className="mt-8">
        <WeekdayPicker value={weekdays} onChange={setWeekdays} />
      </div>
      <p role="status" className="mt-3 text-ink-2 tabular-nums">
        {line}
      </p>

      <div className="mt-auto pt-8">
        <button
          type="button"
          disabled={count === 0 || count === 7}
          onClick={() => {
            setProblem(null);
            setShowPlan(true);
            window.scrollTo(0, 0);
          }}
          className="btn-primary w-full min-h-[60px] px-4 rounded-[3px] text-[1.1875rem] text-left flex items-center justify-between gap-3 disabled:opacity-40"
        >
          <span>Plan vorschlagen</span>
          <ArrowRight aria-hidden="true" className="w-6 h-6 shrink-0" />
        </button>
        <button
          type="button"
          disabled={count === 0}
          onClick={() => {
            const { plan, days } = buildEmptyPlan('Mein Plan', weekdays);
            void save(plan, days).then(
              () => onOwnPlan(days[0].id),
              () => undefined
            );
          }}
          className="btn-secondary mt-2 w-full min-h-[52px] px-4 rounded-[3px] font-semibold text-left disabled:opacity-40"
        >
          Eigenen Plan eintragen
        </button>
        <label className="btn-text mt-1 min-h-[48px] inline-flex items-center text-[0.9375rem] cursor-pointer focus-within:outline-3 focus-within:outline-ink">
          Sicherung laden
          <input
            type="file"
            accept="application/json,.json,text/plain,.txt"
            onChange={(e) => {
              void load(e.target.files?.[0]);
              e.target.value = '';
            }}
            className="sr-only"
          />
        </label>
        {alert}
      </div>
    </div>
  );
}
