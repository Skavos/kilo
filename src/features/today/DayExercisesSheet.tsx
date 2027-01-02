import { useState } from 'react';
import { SetValue } from '../../components/SetValue';
import { Sheet } from '../../components/Sheet';
import { Glyph } from '../../design/Glyph';
import { splitName } from '../../design/rim';
import { enteredValues } from '../../engine/entry';
import type { ActiveWorkoutExerciseDraft } from '../../types/domain';
import { loadText, setName, weightStep } from '../workout/labels';

export interface DayExerciseRow {
  draft: ActiveWorkoutExerciseDraft;
  name: string;
  /** With assistance more kilos are more help, no arrow */
  isHelp: boolean;
  note?: string;
}

/**
 * The workout of this day before it begins, with the very numbers it starts with: how much weight, and an arrow where
 * it is more than last time. A tap shows the sets.
 */
export function DayExercisesSheet({ title, rows, onClose }: { title: string; rows: DayExerciseRow[]; onClose: () => void }) {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <Sheet title="Übungen" subtitle={title} onClose={onClose}>
      <ul className="grid grid-cols-1 gap-2 px-3.5 pb-5">
        {rows.map(({ draft, name, isHelp, note }) => {
          const id = draft.planDayExerciseId;
          const isOpen = openId === id;
          const { name: short, device } = splitName(name);
          const work = draft.sets.filter((s) => s.setType === 'work');
          const load = loadText(draft);
          const isMore = !isHelp && work.some((s) => weightStep(s) > 0);
          return (
            <li key={id} className="tile">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-label={`${name}, ${work.length} ${work.length === 1 ? 'Satz' : 'Sätze'}${load ? `, ${load}${isMore ? ', mehr als letztes Mal' : ''}` : ''}`}
                onClick={() => setOpenId(isOpen ? null : id)}
                className="w-full min-h-[62px] px-4 py-2 flex flex-wrap items-center gap-x-3 text-left leading-tight"
              >
                <span className="flex-[1_1_6.5em] min-w-0">
                  <b className="block text-[1.0625rem] break-words hyphens-auto">{short}</b>
                  <span className="text-[max(13px,0.875rem)] text-ink-2">
                    {[device, `${work.length} ${work.length === 1 ? 'Satz' : 'Sätze'}`].filter(Boolean).join(', ')}
                  </span>
                </span>
                <span className={`ml-auto flex items-center gap-1 font-bold ${load.includes('Wdh.') ? 'text-reps' : 'text-kg'}`}>
                  {isMore && <Glyph name="up" size="0.95em" weight={3.2} />}
                  {load}
                </span>
              </button>
              {isOpen && (
                <div className="px-4 pb-3">
                  <ol>
                    {draft.sets.map((set) => (
                      <li key={set.id} className="min-h-[36px] flex items-center justify-between gap-3">
                        <span className="text-ink-2">{setName(set, draft.sets)}</span>
                        <SetValue {...enteredValues(set)} isHelp={isHelp} className="text-[1.125rem]" />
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
      </ul>
    </Sheet>
  );
}
