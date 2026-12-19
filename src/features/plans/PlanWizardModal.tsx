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
      aria-label="Geführter Plan-Assistent"
      className="fixed inset-0 z-50 bg-[#111113]/85 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[464px] max-h-[88dvh] overflow-y-auto rounded-lg bg-[#18181B] border border-[#27272A] p-4 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#F4F4F5]" />
            <h2 className="text-base font-bold text-[#F4F4F5]">
              Plan-Assistent
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#A1A1AA]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!preview ? (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-[#A1A1AA]">
              Erzeugt einen neuen, zusätzlichen Dauerplan — dein bestehender Plan bleibt gespeichert.{' '}
              {excludedCount > 0 && (
                <span>
                  Deine {excludedCount} ausgeschlossene{excludedCount === 1 ? ' Übung wird' : 'n Übungen werden'} strikt ignoriert.
                </span>
              )}
            </p>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#A1A1AA]">
                Planname
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-md bg-[#111113] border border-[#27272A] text-sm text-[#F4F4F5] focus:outline-none focus:border-[#F4F4F5]"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#A1A1AA]">
                Trainingstage pro Woche
              </span>
              <div className="grid grid-cols-5 gap-2">
                {[2, 3, 4, 5, 6].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDaysPerWeek(d)}
                    className={`min-h-[44px] rounded-md border text-sm font-semibold tabular-nums ${
                      daysPerWeek === d
                        ? 'bg-[#F4F4F5] border-[#F4F4F5] text-[#111113]'
                        : 'bg-[#111113] border-[#27272A] text-[#F4F4F5]'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#A1A1AA]">
                Equipment-Präferenz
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
                    className={`min-h-[48px] px-2 rounded-md border text-xs font-medium ${
                      equipment === opt.id
                        ? 'bg-[#F4F4F5] border-[#F4F4F5] text-[#111113] font-semibold'
                        : 'bg-[#111113] border-[#27272A] text-[#A1A1AA]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {settings.enableExternalLoad && (
              <label className="flex items-start gap-3 p-3 rounded-md bg-[#111113] border border-[#27272A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={considerExternal}
                  onChange={(e) => setConsiderExternal(e.target.checked)}
                  className="mt-0.5 accent-[#F4F4F5] w-4 h-4"
                />
                <span className="text-xs text-[#F4F4F5] leading-relaxed">
                  {settings.externalLoadLabel}-Termine berücksichtigen (griffschonende Varianten & kluge OK/UK-Abfolge)
                </span>
              </label>
            )}

            <button
              type="button"
              onClick={handleGeneratePreview}
              className="w-full min-h-[52px] rounded-md bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#111113] text-sm font-bold transition-colors"
            >
              Vorschau erzeugen
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {preview.schedulingNote && (
              <div className="p-3 rounded-md bg-[#111113] border border-[#27272A] text-xs text-[#A1A1AA]">
                {preview.schedulingNote}
              </div>
            )}

            <div className="space-y-3">
              {preview.days.map((day) => (
                <div
                  key={day.id}
                  className="rounded-md bg-[#111113] border border-[#27272A] p-3 space-y-1.5"
                >
                  <div className="text-sm font-semibold text-[#F4F4F5]">{day.name}</div>
                  <ul className="space-y-1">
                    {day.exercises.map((pe) => {
                      const ex = exercisesById.get(pe.exerciseId);
                      return (
                        <li
                          key={pe.id}
                          className="flex items-center justify-between text-xs text-[#A1A1AA]"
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
                className="min-h-[48px] rounded-md bg-[#111113] border border-[#27272A] text-sm font-medium text-[#F4F4F5]"
              >
                Anpassen
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="min-h-[48px] rounded-md bg-[#F4F4F5] hover:bg-[#E4E4E7] text-sm font-bold text-[#111113] transition-colors"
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
