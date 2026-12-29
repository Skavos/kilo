import { useState } from 'react';
import { Sheet } from '../../components/Sheet';
import { tagFor } from '../../design/tags';
import { provenExercises } from '../../engine/exerciseChoice';
import { buildGuidedPlan, estimateMinutes } from '../../engine/planBuilder';
import type {
  AppSettings,
  EquipmentPreference,
  Exercise,
  GymProfile,
  Plan,
  PlanDay,
  SetLog,
} from '../../types/domain';
import { DAY_OF_WEEK_LABELS } from '../../types/domain';

interface PlanWizardModalProps {
  exercises: Exercise[];
  settings: AppSettings;
  gymProfile?: GymProfile;
  setLogs: SetLog[];
  onSaveGeneratedPlan: (plan: Plan, days: PlanDay[]) => Promise<void>;
  onClose: () => void;
}

const listDe = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}`;

export function PlanWizardModal({
  exercises,
  settings,
  gymProfile,
  setLogs,
  onSaveGeneratedPlan,
  onClose,
}: PlanWizardModalProps) {
  const [name, setName] = useState('Mein Plan');
  const [daysPerWeek, setDaysPerWeek] = useState<number>(settings.weeklyGymTarget || 4);
  const [minutes, setMinutes] = useState(60);
  const [equipment, setEquipment] = useState<EquipmentPreference>('maschinen_kabel');
  const [considerExternal, setConsiderExternal] = useState<boolean>(
    settings.enableExternalLoad && settings.plannedExternalSchedule.length > 0
  );
  const [preview, setPreview] = useState<ReturnType<typeof buildGuidedPlan> | null>(null);

  const excludedCount = exercises.filter((e) => e.isExcluded).length;

  const handleGeneratePreview = () => {
    const result = buildGuidedPlan({
      name,
      daysPerWeek,
      minutes,
      equipmentPreference: equipment,
      availableExercises: exercises,
      gymProfile,
      proven: provenExercises(setLogs),
      externalSchedule: considerExternal ? settings.plannedExternalSchedule : [],
    });
    setPreview(result);
  };

  const handleConfirm = async () => {
    if (!preview) return;
    await onSaveGeneratedPlan(preview.plan, preview.days);
    onClose();
  };

  const exercisesById = new Map(exercises.map((e) => [e.id, e]));

  return (
    <Sheet title="Neuer Plan" onClose={onClose}>
      <div className="p-4 space-y-5">
        {!preview ? (
          <div className="space-y-4">
            <p className="text-[0.9375rem] leading-relaxed text-ink-2">
              Deine bisherigen Pläne bleiben erhalten.{' '}
              {excludedCount > 0 && (
                <span className="tabular-nums">
                  {excludedCount === 1
                    ? 'Deine gesperrte Übung wird nie eingeplant.'
                    : `Deine ${excludedCount} gesperrten Übungen werden nie eingeplant.`}
                </span>
              )}
            </p>

            <div className="space-y-1.5">
              <label htmlFor="new-plan-name" className="block text-[0.875rem] text-ink-2">Name</label>
              <input
                id="new-plan-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="field placeholder:text-ink-3"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-[0.875rem] text-ink-2">
                Trainingstage pro Woche, auch dein Wochenziel
              </span>
              <div className="grid grid-cols-5 gap-2">
                {[2, 3, 4, 5, 6].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDaysPerWeek(d)}
                    aria-pressed={daysPerWeek === d}
                    className={`min-h-[48px] rounded-[3px] text-[1.0625rem] font-semibold tabular-nums ${
                      daysPerWeek === d ? 'seg-on' : 'seg-off'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[0.875rem] text-ink-2">Minuten je Training, höchstens</span>
              <div className="grid grid-cols-3 gap-2">
                {[45, 60, 75].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMinutes(m)}
                    aria-pressed={minutes === m}
                    className={`min-h-[48px] rounded-[3px] text-[1.0625rem] font-semibold tabular-nums ${
                      minutes === m ? 'seg-on' : 'seg-off'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[0.875rem] text-ink-2">Am liebsten mit</span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'maschinen_kabel', label: 'Maschinen, Kabel' },
                    { id: 'gemischt', label: 'Beidem' },
                    { id: 'freihantel', label: 'Freien Hanteln' },
                  ] as { id: EquipmentPreference; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEquipment(opt.id)}
                    aria-pressed={equipment === opt.id}
                    className={`min-h-[48px] px-1 rounded-[3px] text-[min(0.9375rem,4.2vw)] font-medium ${
                      equipment === opt.id ? 'seg-on' : 'seg-off'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {settings.enableExternalLoad && (
              <label className="flex items-start gap-3 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={considerExternal}
                  onChange={(e) => setConsiderExternal(e.target.checked)}
                  className="mt-0.5 accent-ink w-5 h-5 shrink-0"
                />
                <span className="text-[0.9375rem] text-ink leading-relaxed">
                  {settings.externalLoadLabel}-Termine beachten: kein Beintag davor, weniger Griffkraft
                </span>
              </label>
            )}

            <button
              type="button"
              onClick={handleGeneratePreview}
              className="w-full min-h-[56px] px-4 rounded-[3px] btn-primary text-[1.0625rem] text-left"
            >
              Plan ansehen
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {preview.schedulingNote && (
              <div className="pl-3 border-l-[3px] border-ink leading-snug">
                {preview.schedulingNote}
              </div>
            )}

            {preview.missing.length > 0 && (
              <p className="leading-snug">
                Für {listDe(preview.missing)} ist keine passende Übung dabei. Du kannst im Plan selbst eine hinzufügen.
              </p>
            )}

            <div className="space-y-3">
              {preview.days.map((day, index) => (
                <div
                  key={day.id}
                  className="pt-3 border-t border-line space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 text-[1.0625rem] font-bold">
                      <span aria-hidden="true" className="w-[9px] h-6 rounded-[2px]" style={{ background: tagFor(index).fill }} />
                      {day.name}
                    </div>
                    <span className="text-[0.875rem] font-medium text-ink-2 text-right">
                      {day.defaultWeekday !== undefined && day.defaultWeekday !== null
                        ? DAY_OF_WEEK_LABELS[day.defaultWeekday]
                        : 'flexibel'}
                      , etwa {estimateMinutes(day)} Minuten
                    </span>
                  </div>
                  <ul className="space-y-1.5">
                    {day.exercises.map((pe) => {
                      const ex = exercisesById.get(pe.exerciseId);
                      return (
                        <li
                          key={pe.id}
                          className="flex items-center justify-between text-[0.9375rem] text-ink-2"
                        >
                          <span className="min-w-0">{ex?.name ?? pe.exerciseId}</span>
                          <span className="tabular-nums shrink-0 ml-2">
                            {pe.targetSets} × {pe.repMin}–{pe.repMax}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="min-h-[48px] rounded-[3px] btn-secondary text-[1rem] font-semibold"
              >
                Zurück
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="min-h-[48px] rounded-[3px] btn-primary text-[1rem]"
              >
                Plan nutzen
              </button>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}
