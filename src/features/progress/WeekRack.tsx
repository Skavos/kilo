import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { BarPlate, BarSteel } from '../../design/BarPlate';
import { plateHeight } from '../../design/bar';
import { formatDayLabelDe } from '../../engine/externalLoad';
import { buildWeekHistory, type WeekHistoryRow } from '../../engine/weekHistory';
import type { SetLog, WorkoutSession } from '../../types/domain';
import { YearBar } from './YearBar';

const PAGE = 8;
const FULL = 40;

interface WeekRackProps {
  sessions: WorkoutSession[];
  setLogs: SetLog[];
  externalLabel: string;
  onOpenSession: (session: WorkoutSession) => void;
}

function weekLabel(row: WeekHistoryRow, index: number): string {
  if (row.isCurrent) return 'Diese Woche';
  if (index === 1) return 'Letzte Woche';
  return new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long' }).format(row.monday);
}

/** All past weeks as loaded bars in a rack: patterns are visible without a single percentage. */
export function WeekRack({ sessions, setLogs, externalLabel, onOpenSession }: WeekRackProps) {
  const rows = useMemo(() => buildWeekHistory(sessions, setLogs), [sessions, setLogs]);
  const [visible, setVisible] = useState(PAGE);
  const [openWeek, setOpenWeek] = useState<string | null>(null);

  if (rows.length === 0) {
    return <p className="text-ink-2">Nach deinem ersten Training liegt hier die erste Scheibe.</p>;
  }

  return (
    <div>
      <YearBar rows={rows} />
      <ul>
        {rows.slice(0, visible).map((row, index) => {
          const open = openWeek === row.weekStartKey;
          const empty = row.entries.length === 0;
          return (
            <li key={row.weekStartKey} className="py-1">
              <button
                type="button"
                disabled={empty}
                aria-expanded={empty ? undefined : open}
                aria-label={`${weekLabel(row, index)}, ${
                  row.gymCount === 0 ? 'kein Krafttraining' : `${row.gymCount} ${row.gymCount === 1 ? 'Training' : 'Trainings'}`
                }`}
                onClick={() => setOpenWeek(open ? null : row.weekStartKey)}
                className="plain w-full py-2 text-left"
              >
                <span className="flex items-center justify-between gap-3">
                  <span className={index === 0 ? 'font-bold' : 'text-ink-2'}>{weekLabel(row, index)}</span>
                  {!empty && (
                    <ChevronDown aria-hidden="true" className={`w-5 h-5 text-steel ${open ? 'rotate-180' : ''}`} strokeWidth={2.6} />
                  )}
                </span>
                <span aria-hidden="true" className="relative -mx-4 px-4 mt-1.5 grid grid-cols-7" style={{ height: FULL }}>
                  <BarSteel />
                  {Array.from({ length: 7 }, (_, col) => (
                    <span key={col} className="relative flex items-center justify-center gap-[3px]">
                      {row.entries
                        .filter((e) => e.column === col)
                        .map((e) =>
                          e.session.type === 'gym' ? (
                            <BarPlate key={e.session.id} width={18} height={Math.round(FULL * plateHeight(e.workSets))} state="done" />
                          ) : (
                            <BarPlate key={e.session.id} quiet width={8} height={18} state="done" />
                          )
                        )}
                    </span>
                  ))}
                </span>
              </button>
              {open && (
                <ul className="pb-2">
                  {row.entries.map((e) => (
                    <li key={e.session.id}>
                      <button
                        type="button"
                        onClick={() => onOpenSession(e.session)}
                        className="w-full min-h-[50px] py-1.5 flex items-center justify-between gap-3 text-left"
                      >
                        <span className="min-w-0 font-semibold leading-snug">
                          {e.session.type === 'gym' ? e.session.planDayName ?? 'Training' : externalLabel}
                        </span>
                        <span className="text-ink-2 shrink-0">{formatDayLabelDe(new Date(e.session.dateUtc))}</span>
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
        <button type="button" onClick={() => setVisible((v) => v + PAGE)} className="btn-text mt-2 w-full min-h-[52px]">
          Ältere Wochen
        </button>
      )}
    </div>
  );
}
