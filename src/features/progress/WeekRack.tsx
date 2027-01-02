import { useState } from 'react';
import { Glyph } from '../../design/Glyph';
import { pastDayDe } from '../../engine/dateLabel';
import { formatDayLabelDe } from '../../engine/externalLoad';
import type { WeekHistoryRow } from '../../engine/weekHistory';
import type { WorkoutSession } from '../../types/domain';
import { YearBar } from './YearBar';

const PAGE = 8;

interface WeekRackProps {
  rows: WeekHistoryRow[];
  externalLabel: string;
  onOpenSession: (session: WorkoutSession) => void;
}

function weekLabel(row: WeekHistoryRow, index: number): string {
  if (row.isCurrent) return 'Diese Woche';
  if (index === 1) return 'Letzte Woche';
  return pastDayDe(row.monday);
}

/** All past weeks below each other, Monday to Sunday, full where there was a workout: patterns are visible without a single percentage. */
export function WeekRack({ rows, externalLabel, onOpenSession }: WeekRackProps) {
  const [visible, setVisible] = useState(PAGE);
  const [openWeek, setOpenWeek] = useState<string | null>(null);

  if (rows.length === 0) {
    return <p className="tile px-4 py-4 text-ink-2">Nach deinem ersten Training steht hier deine erste Woche.</p>;
  }

  return (
    <div>
      <YearBar rows={rows} />
      <ul className="rows">
        {rows.slice(0, visible).map((row, index) => {
          const open = openWeek === row.weekStartKey;
          const empty = row.entries.length === 0;
          return (
            <li key={row.weekStartKey}>
              <button
                type="button"
                disabled={empty}
                aria-expanded={empty ? undefined : open}
                aria-label={`${weekLabel(row, index)}, ${
                  row.gymCount === 0 ? 'kein Krafttraining' : `${row.gymCount} ${row.gymCount === 1 ? 'Training' : 'Trainings'}`
                }`}
                onClick={() => setOpenWeek(open ? null : row.weekStartKey)}
                className="row min-h-[60px] flex-wrap justify-between gap-y-1"
              >
                <span className={`min-w-[7em] ${index === 0 ? 'font-bold' : 'text-ink-2'}`}>{weekLabel(row, index)}</span>
                <span aria-hidden="true" className="ml-auto grid grid-cols-7 gap-[7px]">
                  {Array.from({ length: 7 }, (_, col) => {
                    const here = row.entries.filter((e) => e.column === col);
                    // Two on one day lie on top of each other, the strength training in front
                    const main = here.find((e) => e.session.type === 'gym') ?? here[0];
                    return <i key={col} className={`w-[17px] h-[17px] rounded-full ${!main ? 'bg-raised' : main.session.type === 'gym' ? 'bg-wine' : 'bg-ink'}`} />;
                  })}
                </span>
              </button>
              {open && (
                <ul className="px-2 pb-2">
                  {row.entries.map((e) => (
                    <li key={e.session.id}>
                      <button
                        type="button"
                        onClick={() => onOpenSession(e.session)}
                        className="w-full min-h-[50px] px-2 py-1.5 flex items-center gap-2 text-left rounded-lg"
                      >
                        <span className="min-w-0 flex-1 flex flex-wrap justify-between gap-x-3 leading-snug">
                          <b className="min-w-0 break-words">{e.session.type === 'gym' ? e.session.planDayName ?? 'Training' : externalLabel}</b>
                          <span className="text-ink-2">{formatDayLabelDe(new Date(e.session.dateUtc))}</span>
                        </span>
                        <Glyph name="open" size={18} weight={2.6} className="text-steel" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      {rows.length > visible && (
        <button type="button" onClick={() => setVisible((v) => v + PAGE)} className="btn-secondary mt-2 w-full min-h-[52px]">
          Ältere Wochen
        </button>
      )}
    </div>
  );
}
