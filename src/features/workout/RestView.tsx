import { useRef } from 'react';
import { Gain } from '../../components/Gain';
import { Glyph } from '../../design/Glyph';
import { splitName } from '../../design/rim';
import { enteredValues } from '../../engine/entry';
import { formatKgDe } from '../../engine/progression';
import type { RestTimerState } from '../../hooks/useRestTimer';
import { useBottomBar } from '../../hooks/useBottomBar';
import type { ActiveWorkoutExerciseDraft, ActiveWorkoutSetDraft } from '../../types/domain';
import { setName, setState, setValue, weightStep } from './labels';
import { ListButton, ReserveLine, SetLine, type SetMark } from './parts';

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

/** The rest, readable from two metres away. Above all the time, then what was entered, then what to set up next */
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
  const footRef = useRef<HTMLElement | null>(null);
  useBottomBar(footRef);
  const isOther = !last || last.draft.planDayExerciseId !== next.draft.planDayExerciseId;
  const left = timer.totalSec > 0 ? Math.max(0, Math.min(1, timer.remainingSec / timer.totalSec)) : 0;
  const lastName = last && setName(last.set, last.draft.sets);
  const { weightKg, reps } = enteredValues(next.set);
  const nextName = setName(next.set, next.draft.sets);
  // Only where something has to be changed at the machine
  const step = isOther || !last || enteredValues(last.set).weightKg !== weightKg ? weightStep(next.set) : 0;
  const { name, device } = splitName(next.name);

  return (
    <>
      <div className="wo-main">
        <div className="wo-rest">
          <div aria-hidden="true" className="wo-level" style={{ transform: `scaleY(${left})` }} />
          <div className="wo-time">
            <p>Pause</p>
            <b role="timer" aria-label="Restzeit der Pause">
              {clockText(timer.remainingSec)}
            </b>
          </div>
          <div className="wo-adjust">
            <button type="button" onClick={() => onAdjust(15)} aria-label="15 Sekunden mehr">
              +15
            </button>
            <button type="button" onClick={() => onAdjust(-15)} aria-label="15 Sekunden weniger">
              −15
            </button>
          </div>
        </div>
        {last && lastName && (
          <section aria-label="Zuletzt eingetragen">
            <SetLine
              label={lastName}
              set={last.set}
              exercise={last.name}
              isHelp={last.isHelp}
              mark={mark}
              onEdit={() => onEditSet(last.draft.planDayExerciseId, last.set.id)}
            />
            {last.set.setType === 'work' && (
              <ReserveLine label={`${last.name}, ${lastName}`} value={last.set.rir} onChange={onReserve} />
            )}
            {promise && (
              <p className="wo-promise">
                Nächstes Mal <b>{promise.replace(/^Nächstes Mal /, '')}</b>
              </p>
            )}
          </section>
        )}
        <button
          type="button"
          onClick={() => onEditSet(next.draft.planDayExerciseId, next.set.id)}
          aria-label={`Danach ${next.name}, ${nextName}, ${setValue({ weightKg, reps }, true, next.isHelp)}, ${setState(next.set)}. Ändern`}
          className="wo-next"
        >
          <span>
            {isOther ? (
              <strong>
                {name}
                {device && <small className="text-[0.62em] font-normal tracking-normal text-ink-2"> {device}</small>}
              </strong>
            ) : (
              <span>{nextName}</span>
            )}
            {isOther && next.set.setType === 'warmup' && (
              <span className="flex items-center gap-1 text-ink-2">
                <Glyph name="flame" size={16} />
                Aufwärmen
              </span>
            )}
          </span>
          {weightKg > 0 && (
            <span className="is-kg">
              <b>{formatKgDe(weightKg)}</b> kg{next.isHelp && ' Hilfe'}
              {step > 0 && <Gain text={`+${formatKgDe(step)}`} />}
            </span>
          )}
          <span className={`is-reps ${weightKg > 0 ? '' : 'is-alone'}`}>
            <b>{reps}</b> Wdh.
          </span>
        </button>
      </div>
      <footer ref={footRef} data-bottom-bar="" className="wo-foot">
        <ListButton onOpen={onOpenList} />
        <button
          type="button"
          onClick={onEnd}
          aria-disabled={held || undefined}
          aria-label="Weiter, Pause beenden"
          className="btn-primary wo-go is-rest"
        >
          <Glyph name="skip" size="1.25em" />
          Weiter
        </button>
      </footer>
    </>
  );
}
