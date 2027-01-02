import { useState, type CSSProperties, type ReactNode } from 'react';
import { SetValue } from '../../components/SetValue';
import { Tick } from '../../components/Tick';
import { Disc } from '../../design/Disc';
import { Glyph } from '../../design/Glyph';
import { SetRing } from '../../design/SetDisc';
import { shortNames, splitName } from '../../design/rim';
import { enteredValues } from '../../engine/entry';
import type { CompletedDayExerciseRow } from '../../engine/weekSchedule';
import type { ActiveWorkoutExerciseDraft } from '../../types/domain';
import { loadText, setName, weightStep } from '../workout/labels';

/**
 * What „Heute“ shows of a day: its exercises, the same rows before and after the workout and the same as in the list
 * of the workout. A thin ring has one piece for every set, a tick is done.
 */

export interface DayExerciseRow {
  draft: ActiveWorkoutExerciseDraft;
  name: string;
  /** With assistance more kilos are more help, no arrow */
  isHelp: boolean;
  note?: string;
}

/** The rows share the room that is there, so an ordinary day needs no scrolling (`.day-row` in index.css) */
const Rows = ({ label, count, children }: { label: string; count: number; children: ReactNode }) => (
  <ul aria-label={label} className="rows [--row-inset:58px]" style={{ '--rows': count } as CSSProperties}>
    {children}
  </ul>
);

function Name({ name }: { name: string }) {
  const { name: short, device } = splitName(name);
  return (
    <span className="flex-[1_1_6.5em] min-w-0">
      <b className="text-[1.0625rem] break-words hyphens-auto">{short}</b>
      {device && <span className="ml-1.5 text-[max(13px,0.8125rem)] text-ink-2">{device}</span>}
    </span>
  );
}

const setCount = (n: number) => `${n} ${n === 1 ? 'Satz' : 'Sätze'}`;

/**
 * Before the workout, with the very numbers it starts with: how much weight, and an arrow where it is more than last
 * time. A tap shows the sets.
 */
export function DayList({ rows }: { rows: DayExerciseRow[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <Rows label="Übungen" count={rows.length}>
      {rows.map(({ draft, name, isHelp, note }) => {
        const id = draft.planDayExerciseId;
        const isOpen = openId === id;
        const work = draft.sets.filter((s) => s.setType === 'work');
        const load = loadText(draft);
        const isMore = !isHelp && work.some((s) => weightStep(s) > 0);
        return (
          <li key={id}>
            <button
              type="button"
              aria-expanded={isOpen}
              aria-label={`${name}, ${setCount(work.length)}${load ? `, ${load}${isMore ? ', mehr als letztes Mal' : ''}` : ''}`}
              onClick={() => setOpenId(isOpen ? null : id)}
              className="day-row"
            >
              <SetRing size={30} sets={work.map(() => 'open' as const)} />
              <Name name={name} />
              <span className={`ml-auto flex items-center gap-1 font-bold ${load.includes('Wdh.') ? 'text-reps' : 'text-kg'}`}>
                {isMore && <Glyph name="up" size="0.95em" weight={3.2} />}
                {load}
              </span>
            </button>
            {isOpen && (
              <div className="pl-[58px] pr-4 pb-3">
                <ol>
                  {draft.sets.map((set) => (
                    <li key={set.id} className="min-h-[36px] flex flex-wrap items-center gap-x-3">
                      <span className="text-ink-2">{setName(set, draft.sets)}</span>
                      <SetValue {...enteredValues(set)} isHelp={isHelp} className="ml-auto text-[1.125rem]" />
                    </li>
                  ))}
                </ol>
                {(draft.hasReason || draft.startIsGuess) && <p className="pt-1.5 leading-snug text-ink-2">{draft.progressionExplanation}</p>}
                {note && (
                  <p className="pt-1.5 flex gap-2 leading-snug">
                    <Glyph name="note" size="1.15em" className="text-ink-2" />
                    {note}
                  </p>
                )}
              </div>
            )}
          </li>
        );
      })}
    </Rows>
  );
}

/** After the workout: what was done, with the best set of each. A tap leads to all of them (SessionSheet) */
export function DoneList({ rows, onOpen }: { rows: CompletedDayExerciseRow[]; onOpen: () => void }) {
  return (
    <Rows label="Geschafft" count={rows.length}>
      {rows.map((r) => (
        <li key={r.exerciseId}>
          <button type="button" onClick={onOpen} aria-label={`${r.name}, ${setCount(r.setsCount)}, bester Satz ${r.topSetLabel}`} className="day-row">
            <Tick on size={30} />
            <Name name={r.name} />
            <SetValue weightKg={r.top.weightKg} reps={r.top.reps} isHelp={r.top.isHelp} className="ml-auto text-[1.0625rem]" />
          </button>
        </li>
      ))}
    </Rows>
  );
}

/** A day without a workout: what comes next, small, as the days stand under „Plan“ */
export function NextDay({ line, name, exercises }: { line: string; name: string; exercises: string[] }) {
  return (
    <div>
      <p className="min-h-[46px] flex items-center leading-snug text-ink-2">{line}</p>
      <div className="tile px-4 py-3 flex items-start gap-3.5">
        <Disc size={38} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <h2 className="cast text-[min(1.3rem,6.4vw)] leading-tight break-words hyphens-auto">{name}</h2>
          <p className="mt-1 leading-snug text-ink-2 break-words hyphens-auto">{exercises.length === 0 ? 'Noch keine Übungen' : shortNames(exercises).join(', ')}</p>
        </div>
      </div>
    </div>
  );
}
