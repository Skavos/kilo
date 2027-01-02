import { Gain } from '../../components/Gain';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { ExerciseName } from '../../components/ExerciseName';
import { SetValue } from '../../components/SetValue';
import { Tick } from '../../components/Tick';
import { Glyph } from '../../design/Glyph';
import { TICK_MS } from '../../design/landing';
import { shortNames } from '../../design/rim';
import { enteredValues } from '../../engine/entry';
import type { CompletedDayExerciseRow } from '../../engine/weekSchedule';
import type { ActiveWorkoutExerciseDraft } from '../../types/domain';
import { loadText, setName, weightStep } from '../workout/labels';

/**
 * What „Heute“ shows of a day: its exercises, the same rows before and after the workout. Nothing stands before a name
 * until there is something to say about it: a tick once it is done.
 */

export interface DayExerciseRow {
  draft: ActiveWorkoutExerciseDraft;
  name: string;
  /** With assistance more kilos are more help, no arrow */
  isHelp: boolean;
  note?: string;
}

/** The rows share the room that is there, so an ordinary day needs no scrolling (`.day-row` in index.css) */
const Rows = ({ label, count, className = '', children }: { label: string; count: number; className?: string; children: ReactNode }) => (
  <ul aria-label={label} className={`rows ${className}`} style={{ '--rows': count } as CSSProperties}>
    {children}
  </ul>
);

const Name = ({ name }: { name: string }) => (
  <span className="flex-[1_1_6.5em] min-w-0">
    <ExerciseName name={name} />
  </span>
);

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
              <Name name={name} />
              <span className={`ml-auto flex items-center gap-1 font-bold ${load.includes('Wdh.') ? 'text-reps' : 'text-kg'}`}>
                {isMore && <Glyph name="up" size="0.95em" weight={3.2} />}
                {load}
              </span>
            </button>
            {isOpen && (
              <div className="px-4 pb-3">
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

/**
 * After the workout: the same list, ticked off, with the best set of each and what got better. A tap leads to all sets
 * (SessionSheet). `ticks`: right at the end of a workout they are ticked one after the other, at these moments.
 */
export function DoneList({ rows, onOpen, ticks }: { rows: CompletedDayExerciseRow[]; onOpen?: () => void; ticks?: number[] }) {
  return (
    <Rows label="Geschafft" count={rows.length} className={`[--row-inset:58px] ${ticks ? '[--besides:28rem]' : ''}`}>
      {rows.map((r, i) => {
        const gain = [r.isRecord && 'Rekord', !r.isRecord && r.gain && `${r.gain} seit dem letzten Mal`].filter(Boolean).join('');
        const label = `${r.name}, ${setCount(r.setsCount)}, bester Satz ${r.topSetLabel}${gain ? `, ${gain}` : ''}`;
        const inner = (
          <>
            {ticks ? (
              <span className="grid [&>*]:[grid-area:1/1]">
                <Tick on={false} size={30} />
                <span className="tick-in" style={{ animationDelay: `${ticks[i] - TICK_MS}ms` }}>
                  <Tick on size={30} />
                </span>
              </span>
            ) : (
              <Tick on size={30} />
            )}
            <Name name={r.name} />
            <span className="ml-auto grid justify-items-end leading-tight">
              <SetValue weightKg={r.top.weightKg} reps={r.top.reps} isHelp={r.top.isHelp} className="text-[1.0625rem]" />
              {/* The weight of a record stands right above it */}
              <Gain text={r.isRecord ? undefined : r.gain} isRecord={r.isRecord} className="text-[max(13px,0.875rem)]" />
            </span>
          </>
        );
        return (
          <li key={r.exerciseId}>
            {onOpen ? (
              <button type="button" onClick={onOpen} aria-label={label} className="day-row">
                {inner}
              </button>
            ) : (
              <div className="day-row">
                <span className="sr-only">{label}</span>
                <span aria-hidden="true" className="contents">
                  {inner}
                </span>
              </div>
            )}
          </li>
        );
      })}
    </Rows>
  );
}

/** A day without a workout: what comes next, small, as the days stand under „Plan“ */
export function NextDay({ line, name, exercises }: { line: string; name: string; exercises: string[] }) {
  return (
    <div>
      <p className="min-h-[46px] flex items-center leading-snug text-ink-2">{line}</p>
      <div className="tile px-4 py-3.5">
        <h2 className="cast text-[min(1.3rem,6.4vw)] leading-tight break-words hyphens-auto">{name}</h2>
        <p className="mt-1 leading-snug text-ink-2 break-words">{exercises.length === 0 ? 'Noch keine Übungen' : shortNames(exercises).join(', ')}</p>
      </div>
    </div>
  );
}
