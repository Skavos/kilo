import { useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { buildGuidedPlan } from '../../engine/planBuilder';
import type {
  AppSettings,
  EquipmentPreference,
  Exercise,
  Plan,
  PlanDay,
} from '../../types/domain';
import { DAY_OF_WEEK_LABELS } from '../../types/domain';

interface PlanWizardModalProps {
  exercises: Exercise[];
  settings: AppSettings;
  onSaveGeneratedPlan: (plan: Plan, days: PlanDay[]) => Promise<void>;
  onClose: () => void;
}

export function PlanWizardModal({
  exercises,
  settings,
  onSaveGeneratedPlan,
  onClose,
}: PlanWizardModalProps) {
  const [name, setName] = useState('Mein stabiler Kraftplan');
  const [daysPerWeek, setDaysPerWeek] = useState<number>(settings.weeklyGymTarget || 4);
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
      equipmentPreference: equipment,
      availableExercises: exercises,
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
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Plan-Assistent"
      className="fixed inset-0 z-50 bg-[#0D0D0F]/85 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[464px] max-h-[88dvh] overflow-y-auto rounded-xl bg-[#1A1A1E] border border-[#26262B] p-4 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#F5F5F7]" />
            <h2 className="text-[18px] font-semibold text-[#F5F5F7]">
              Plan-Assistent
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#A1A1AA] hover:text-[#F5F5F7]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!preview ? (
          <div className="space-y-4">
            <p className="text-[14px] leading-relaxed text-[#A1A1AA]">
              Erstellt einen neuen Plan. Bestehende Pläne bleiben erhalten.{' '}
              {excludedCount > 0 && (
                <span className="tabular-nums">
                  {excludedCount === 1
                    ? 'Deine gesperrte Übung wird nie eingeplant.'
                    : `Deine ${excludedCount} gesperrten Übungen werden nie eingeplant.`}
                </span>
              )}
            </p>

            <div className="space-y-1.5">
              <label className="block text-[13px] text-[#A1A1AA]">Planname</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-lg bg-[#242429] border border-transparent focus:border-[#F5F5F7] text-[15px] text-[#F5F5F7] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-[13px] text-[#A1A1AA]">
                Trainingstage pro Woche
              </span>
              <div className="grid grid-cols-5 gap-2">
                {[2, 3, 4, 5, 6].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDaysPerWeek(d)}
                    aria-pressed={daysPerWeek === d}
                    className={`min-h-[46px] rounded-lg text-[16px] font-semibold tabular-nums transition-colors ${
                      daysPerWeek === d ? 'seg-on' : 'bg-[#242429] text-[#F5F5F7]'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[13px] text-[#A1A1AA]">
                Geräte
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'maschinen_kabel', label: 'Maschinen & Kabel' },
                    { id: 'gemischt', label: 'Gemischt' },
                    { id: 'freihantel', label: 'Freihantel' },
                  ] as { id: EquipmentPreference; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEquipment(opt.id)}
                    aria-pressed={equipment === opt.id}
                    className={`min-h-[48px] px-2 rounded-lg text-[13px] font-medium transition-colors ${
                      equipment === opt.id ? 'seg-on' : 'bg-[#242429] text-[#A1A1AA] hover:text-[#F5F5F7]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {settings.enableExternalLoad && (
              <label className="flex items-start gap-3 p-3.5 rounded-lg bg-[#242429] cursor-pointer">
                <input
                  type="checkbox"
                  checked={considerExternal}
                  onChange={(e) => setConsiderExternal(e.target.checked)}
                  className="mt-0.5 accent-[#22C55E] w-5 h-5 shrink-0"
                />
                <span className="text-[14px] text-[#F5F5F7] leading-relaxed">
                  {settings.externalLoadLabel}-Termine berücksichtigen (griffschonende Übungen & passende Tagesfolge)
                </span>
              </label>
            )}

            <button
              type="button"
              onClick={handleGeneratePreview}
              className="w-full min-h-[52px] rounded-xl btn-primary text-[16px] transition-colors"
            >
              Vorschau erzeugen
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {preview.schedulingNote && (
              <div className="p-3 rounded-lg bg-[#0D0D0F] text-[13px] text-[#A1A1AA]">
                {preview.schedulingNote}
              </div>
            )}

            <div className="space-y-3">
              {preview.days.map((day) => (
                <div
                  key={day.id}
                  className="rounded-lg bg-[#0D0D0F] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[15px] font-semibold text-[#F5F5F7]">{day.name}</div>
                    <span className="text-[13px] font-medium text-[#A1A1AA]">
                      {day.defaultWeekday !== undefined && day.defaultWeekday !== null
                        ? DAY_OF_WEEK_LABELS[day.defaultWeekday]
                        : 'Flexibel'}
                    </span>
                  </div>
                  <ul className="space-y-1.5">
                    {day.exercises.map((pe) => {
                      const ex = exercisesById.get(pe.exerciseId);
                      return (
                        <li
                          key={pe.id}
                          className="flex items-center justify-between text-[14px] text-[#A1A1AA]"
                        >
                          <span className="truncate">{ex?.name ?? pe.exerciseId}</span>
                          <span className="tabular-nums shrink-0 ml-2">
                            {pe.targetSets}× {pe.repMin}–{pe.repMax}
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
                className="min-h-[48px] rounded-xl bg-[#242429] text-[15px] font-medium text-[#F5F5F7]"
              >
                Anpassen
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="min-h-[48px] rounded-xl btn-primary text-[15px] transition-colors"
              >
                Plan aktivieren
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
