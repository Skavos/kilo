import { useRef } from 'react';
import type { RestTimerState } from '../../hooks/useRestTimer';
import { useBottomBar } from '../../hooks/useBottomBar';
import type { ActiveWorkoutExerciseDraft, ActiveWorkoutSetDraft } from '../../types/domain';
import { setName } from './labels';
import { NameButton, ReserveLine, SetLine, type SetMark } from './parts';

export interface SetInHand {
  draft: ActiveWorkoutExerciseDraft;
  set: ActiveWorkoutSetDraft;
  name: string;
  /** Assisted: the kilos are help, not load */
  isHelp: boolean;
}

interface RestViewProps {
  timer: RestTimerState;
  /** The set entered last */
  last?: SetInHand;
  /** What was better about it than last time */
  mark?: SetMark;
  /** What comes after the rest */
  next: SetInHand;
  /** „Nächstes Mal 60 kg“, once the exercise is finished */
  promise?: string;
  held: boolean;
  onOpenList: () => void;
  onEditSet: (exerciseId: string, setId: string) => void;
  onReserve: (value: number | undefined) => void;
  onAdjust: (deltaSec: number) => void;
  onEnd: () => void;
}

function clockText(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

/** The rest, readable from two metres away. Above the clock what was, below it what comes. */
export function RestView({
  timer,
  last,
  mark,
  next,
  promise,
  held,
  onOpenList,
  onEditSet,
  onReserve,
  onAdjust,
  onEnd,
}: RestViewProps) {
  // „Rückgängig“ lies above what comes next, where the clock leaves room
  const lowRef = useRef<HTMLDivElement | null>(null);
  useBottomBar(lowRef);
  const isOther = !last || last.draft.planDayExerciseId !== next.draft.planDayExerciseId;
  const left = timer.totalSec > 0 ? Math.max(0, Math.min(1, timer.remainingSec / timer.totalSec)) : 0;

  return (
    <>
      <div aria-hidden="true" className="wo-level" style={{ transform: `scaleY(${left})` }} />
      <div className="wo-main">
        {last && (
          <section aria-label="Zuletzt eingetragen">
            <NameButton name={last.name} onOpen={onOpenList} />
            <SetLine
              label={setName(last.set, last.draft.sets)}
              set={last.set}
              exercise={last.name}
              isHelp={last.isHelp}
              mark={mark}
              onEdit={() => onEditSet(last.draft.planDayExerciseId, last.set.id)}
            />
            {last.set.setType === 'work' && (
              <ReserveLine
                label={`${last.name}, ${setName(last.set, last.draft.sets)}`}
                value={last.set.rir}
                onChange={onReserve}
              />
            )}
            {promise && <p className="mt-[0.5em] font-semibold tabular-nums">{promise}</p>}
          </section>
        )}
        <div className="wo-clock">
          <p className="cast">Pause</p>
          <b role="timer" aria-label="Restzeit der Pause" className="digits">
            {clockText(timer.remainingSec)}
          </b>
        </div>
        <div className="wo-slot" />
      </div>
      <div ref={lowRef} data-bottom-bar="" className="shrink-0">
        <section aria-label="Danach" className="wo-then px-[16px]">
          <p>Danach</p>
          {isOther && <NameButton name={next.name} onOpen={onOpenList} />}
          <SetLine
            label={setName(next.set, next.draft.sets)}
            set={next.set}
            exercise={next.name}
            isHelp={next.isHelp}
            onEdit={() => onEditSet(next.draft.planDayExerciseId, next.set.id)}
          />
        </section>
        <footer className="wo-foot">
          <div className="wo-trio">
            <button type="button" onClick={() => onAdjust(-15)} aria-label="15 Sekunden weniger" className="btn-secondary">
              −15
            </button>
            <button type="button" onClick={() => onAdjust(15)} aria-label="15 Sekunden mehr" className="btn-secondary">
              +15
            </button>
            <button type="button" onClick={onEnd} aria-disabled={held || undefined} className="btn-secondary wo-go">
              Pause beenden
            </button>
          </div>
        </footer>
      </div>
    </>
  );
}
