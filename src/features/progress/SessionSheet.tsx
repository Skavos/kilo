import { useState } from 'react';
import { Sheet } from '../../components/Sheet';
import { db, nowIso } from '../../db/database';
import { correctSet, deleteSession, deleteSet } from '../../db/sessionRepo';
import { changeSet, enteredValues, type EntryField, type SetChange } from '../../engine/entry';
import { isAssisted } from '../../engine/progression';
import { doneSetText } from '../../engine/setText';
import { gymName, gymOfSession } from '../../engine/lastSession';
import { setsByExercise } from '../../engine/weekSchedule';
import { finishedSets } from '../../engine/workoutDraft';
import type { Exercise, GymProfile, PlanDay, SetLog, WorkoutSession } from '../../types/domain';
import { SetSheet } from '../workout/SetSheet';

interface SessionSheetProps {
  session: WorkoutSession;
  setLogs: SetLog[];
  exercisesById: Map<string, Exercise>;
  planDays: PlanDay[];
  externalLabel: string;
  gymProfiles: GymProfile[];
  onShowUndo: (message: string, onUndo: () => void) => void;
  onClose: () => void;
}

/** Deleted since then, but its sets still stand here and can be put right */
const goneExercise = (id: string, logs: readonly SetLog[]): Exercise => ({
  id, name: 'Gelöschte Übung', movementPattern: 'core', isCompound: false, isBodyweight: logs.every((l) => l.weightKg === 0),
  primaryMuscle: 'Rumpf', secondaryMuscles: [], sfrTier: 'medium', gripDemand: 'low', defaultRestSec: 90, minIncrementKg: 2.5,
  isCustom: true, isExcluded: false, updatedAt: '', isDeleted: true,
});

/** One finished workout with everything in it, from „Heute“ and from the weeks. Here it can be put right */
export function SessionSheet({
  session,
  setLogs,
  exercisesById,
  planDays,
  externalLabel,
  gymProfiles,
  onShowUndo,
  onClose,
}: SessionSheetProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const logs = setLogs.filter((l) => !l.isDeleted && l.sessionId === session.id);
  const date = new Date(session.dateUtc);
  const isGym = session.type === 'gym';
  const gymId = gymOfSession(session);
  const minutes = session.completedAt
    ? Math.round((new Date(session.completedAt).getTime() - date.getTime()) / 60000)
    : 0;
  const byExercise = setsByExercise(logs, planDays.find((d) => d.id === session.planDayId), exercisesById, true);

  const edited = byExercise.find((e) => e.logs.some((l) => l.id === openId));
  const drafts = edited ? finishedSets(edited.logs) : [];
  const editedSet = drafts.find((s) => s.id === openId);

  const change = async (logId: string, to: SetChange, confirmed: EntryField[]): Promise<boolean> => {
    const set = changeSet(drafts, logId, to, confirmed).find((s) => s.id === logId)!;
    try {
      const undo = await correctSet(logId, { ...enteredValues(set), rir: set.rir });
      onShowUndo('Satz geändert', () => void undo());
      return true;
    } catch {
      return false;
    }
  };
  const removeSet = async (log: Pick<SetLog, 'id'>) => {
    const { withSession, undo } = await deleteSet(session.id, log.id);
    setOpenId(null);
    if (withSession) onClose();
    onShowUndo(withSession ? 'Letzter Satz gelöscht, das Training damit auch' : 'Satz gelöscht', () => void undo());
  };
  const removeSession = async () => {
    const undo = await deleteSession(session.id);
    onClose();
    onShowUndo(isGym ? 'Training gelöscht' : 'Eintrag gelöscht', () => void undo());
  };

  return (
    <>
    <Sheet
      title={isGym ? session.planDayName ?? 'Training' : externalLabel}
      subtitle={`${new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date)}${
        isGym && minutes > 0 && minutes < 300 ? `, ${minutes} Minuten` : ''
      }${session.isDeload ? ', Entlastung' : ''}`}
      onClose={onClose}
    >
      <div className="px-4 pb-6">
        {isGym ? (
          <ul>
            {byExercise.map(({ exerciseId, logs: sets }) => {
              const ex = exercisesById.get(exerciseId);
              const ordered = [...sets].sort(
                (a, b) =>
                  Number(a.setType === 'work') - Number(b.setType === 'work') || a.setIndex - b.setIndex
              );
              return (
                <li key={exerciseId} className="py-3">
                  <p className="font-semibold leading-snug">{ex?.name ?? 'Gelöschte Übung'}</p>
                  <ul className="mt-0.5 tabular-nums">
                    {ordered.map((l) => (
                      <li key={l.id}>
                        <button
                          type="button"
                          onClick={() => setOpenId(l.id)}
                          className="plain w-full min-h-[44px] py-1 flex flex-wrap items-center content-center gap-x-3 text-left leading-snug"
                        >
                          <span className="min-w-[5.25rem] text-ink-2">
                            {l.setType === 'warmup' ? 'Aufwärmen' : `Satz ${l.setIndex}`}
                          </span>
                          <span>{doneSetText(l, ex?.isBodyweight, ex && isAssisted(ex))}</span>
                          {l.sessionNote && <span className="basis-full text-ink-2">{l.sessionNote}</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
            {byExercise.length === 0 && <li className="py-4 text-ink-2">Keine Sätze gespeichert.</li>}
          </ul>
        ) : (
          <p className="py-4">
            {session.externalIntensity === 'hard_sparring' ? 'Hartes Sparring' : 'Technik, eher locker'}
          </p>
        )}
        {/* The wrong gym mixes up the numbers of two machines, so it can be put right later */}
        {isGym && gymProfiles.length > 1 && (
          <label className="mt-2 min-h-[52px] flex items-center justify-between gap-3 ">
            <span className="font-medium">Studio</span>
            <select
              value={gymId}
              onChange={(e) => void db.workoutSessions.update(session.id, { gymProfileId: e.target.value, updatedAt: nowIso() })}
              className="field max-w-[60%]"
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
          onClick={() => void removeSession()}
          className="btn-text mt-4 w-full min-h-[52px]"
        >
          {isGym ? 'Training löschen' : 'Eintrag löschen'}
        </button>
      </div>
    </Sheet>
    {edited && editedSet && (
      <SetSheet
        key={editedSet.id}
        draft={{ sets: drafts, progressionExplanation: '' }}
        set={editedSet}
        exercise={exercisesById.get(edited.exerciseId) ?? goneExercise(edited.exerciseId, edited.logs)}
        gymProfile={gymProfiles.find((g) => g.id === gymId)}
        onChange={(to, confirmed) => change(editedSet.id, to, confirmed)}
        onRemove={() => void removeSet(editedSet)}
        onClose={() => setOpenId(null)}
      />
    )}
    </>
  );
}
