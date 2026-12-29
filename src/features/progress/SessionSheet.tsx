import { Sheet } from '../../components/Sheet';
import { formatKgDe } from '../../engine/progression';
import { gymName, gymOfSession } from '../../engine/lastSession';
import type { Exercise, GymProfile, SetLog, WorkoutSession } from '../../types/domain';

interface SessionSheetProps {
  session: WorkoutSession;
  logs: SetLog[];
  exercisesById: Map<string, Exercise>;
  externalLabel: string;
  gymProfiles: GymProfile[];
  onChangeGym: (gymProfileId: string) => void;
  onDelete: () => void;
  onClose: () => void;
}

export function SessionSheet({
  session,
  logs,
  exercisesById,
  externalLabel,
  gymProfiles,
  onChangeGym,
  onDelete,
  onClose,
}: SessionSheetProps) {
  const date = new Date(session.dateUtc);
  const isGym = session.type === 'gym';
  const gymId = gymOfSession(session);
  const minutes = session.completedAt
    ? Math.round((new Date(session.completedAt).getTime() - date.getTime()) / 60000)
    : 0;
  const byExercise = new Map<string, SetLog[]>();
  for (const l of logs) byExercise.set(l.exerciseId, [...(byExercise.get(l.exerciseId) ?? []), l]);

  const setText = (l: SetLog, ex?: Exercise) => {
    const load = ex?.isBodyweight && l.weightKg === 0 ? `${l.reps} Wdh.` : `${formatKgDe(l.weightKg)} kg × ${l.reps}`;
    return l.rir === undefined ? load : `${load}, ${l.rir === 3 ? '3+' : l.rir} in Reserve`;
  };

  return (
    <Sheet
      title={isGym ? session.planDayName ?? 'Training' : externalLabel}
      subtitle={`${new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date)}${
        isGym && minutes > 0 && minutes < 300 ? `, ${minutes} Minuten` : ''
      }${session.isDeload ? ', Entlastung' : ''}`}
      onClose={onClose}
    >
      <div className="px-4 pb-6">
        {isGym ? (
          <ul className="divide-y divide-line">
            {Array.from(byExercise.entries()).map(([exerciseId, sets]) => {
              const ex = exercisesById.get(exerciseId);
              const ordered = [...sets].sort(
                (a, b) =>
                  Number(a.setType === 'work') - Number(b.setType === 'work') || a.setIndex - b.setIndex
              );
              return (
                <li key={exerciseId} className="py-3">
                  <p className="font-semibold leading-snug">{ex?.name ?? 'Gelöschte Übung'}</p>
                  <ul className="mt-1.5 space-y-1 tabular-nums">
                    {ordered.map((l) => (
                      <li key={l.id} className="flex flex-wrap gap-x-3 leading-snug">
                        <span className="w-[5.25rem] text-ink-2">
                          {l.setType === 'warmup' ? 'Aufwärmen' : `Satz ${l.setIndex}`}
                        </span>
                        <span>{setText(l, ex)}</span>
                        {l.sessionNote && <span className="basis-full text-ink-2">{l.sessionNote}</span>}
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
            {byExercise.size === 0 && <li className="py-4 text-ink-2">Keine Sätze gespeichert.</li>}
          </ul>
        ) : (
          <p className="py-4">
            {session.externalIntensity === 'hard_sparring' ? 'Hartes Sparring' : 'Technik, eher locker'}
          </p>
        )}
        {/* The wrong gym mixes up the numbers of two machines, so it can be put right later */}
        {isGym && gymProfiles.length > 1 && (
          <label className="mt-2 min-h-[52px] flex items-center justify-between gap-3 border-t border-line">
            <span className="font-medium">Studio</span>
            <select
              value={gymId}
              onChange={(e) => onChangeGym(e.target.value)}
              className="bg-surface min-h-[48px] min-w-0 max-w-[60%] text-right"
            >
              {gymProfiles.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
              {!gymProfiles.some((g) => g.id === gymId) && <option value={gymId}>{gymName(gymId, gymProfiles)}</option>}
            </select>
          </label>
        )}
        <button
          type="button"
          onClick={onDelete}
          className="btn-text min-h-[48px] mt-2 text-[0.9375rem]"
        >
          {isGym ? 'Training löschen' : 'Eintrag löschen'}
        </button>
      </div>
    </Sheet>
  );
}
