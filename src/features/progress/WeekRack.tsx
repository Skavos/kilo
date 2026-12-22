import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { BarPlate, BarSteel } from '../../design/BarPlate';
import { plateHeight } from '../../design/bar';
import { tagStyle } from '../../design/tags';
import { formatDayLabelDe } from '../../engine/externalLoad';
import { buildWeekHistory, type WeekHistoryRow } from '../../engine/weekHistory';
import type { SetLog, WorkoutSession } from '../../types/domain';

const PAGE = 8;
const FULL = 38;

interface WeekRackProps {
  sessions: WorkoutSession[];
  setLogs: SetLog[];
  dayOrder: Map<string, number>;
  weeklyTarget: number;
  externalLabel: string;
  onOpenSession: (session: WorkoutSession) => void;
}

function weekLabel(row: WeekHistoryRow, index: number): string {
  if (row.isCurrent) return 'Diese Woche';
  if (index === 1) return 'Letzte Woche';
  return `ab ${new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long' }).format(row.monday)}`;
}

/** All past weeks as loaded bars in a rack: patterns are visible without a single percentage. */
export function WeekRack({ sessions, setLogs, dayOrder, weeklyTarget, externalLabel, onOpenSession }: WeekRackProps) {
  const rows = useMemo(() => buildWeekHistory(sessions, setLogs), [sessions, setLogs]);
  const [visible, setVisible] = useState(PAGE);
  const [openWeek, setOpenWeek] = useState<string | null>(null);

  if (rows.length === 0) {
    return <p className="text-ink-2">Nach deinem ersten Training liegt hier die erste Scheibe.</p>;
  }

  return (
    <div>
      <ul className="border-t border-line divide-y divide-line">
        {rows.slice(0, visible).map((row, index) => {
          const open = openWeek === row.weekStartKey;
          const empty = row.entries.length === 0;
          const count =
            row.gymCount === 0
              ? 'kein Krafttraining'
              : row.isCurrent
                ? `${row.gymCount} von ${weeklyTarget} Trainings`
                : `${row.gymCount} ${row.gymCount === 1 ? 'Training' : 'Trainings'}`;
          return (
            <li key={row.weekStartKey}>
              <button
                type="button"
                disabled={empty}
                aria-expanded={empty ? undefined : open}
                onClick={() => setOpenWeek(open ? null : row.weekStartKey)}
                className="w-full pt-3 pb-3 text-left"
              >
                <span className="flex items-center justify-between gap-3">
                  <span className="font-medium">{weekLabel(row, index)}</span>
                  <span className="flex items-center gap-1 text-[0.9375rem] text-ink-2 tabular-nums">
                    {count}
                    {!empty &&
                      (open ? (
                        <ChevronUp aria-hidden="true" className="w-5 h-5" />
                      ) : (
                        <ChevronDown aria-hidden="true" className="w-5 h-5" />
                      ))}
                  </span>
                </span>
                <span aria-hidden="true" className="relative mt-2 grid grid-cols-7" style={{ height: FULL }}>
                  <BarSteel thickness={5} />
                  {Array.from({ length: 7 }, (_, col) => (
                    <span key={col} className="relative flex items-center justify-center gap-[3px]">
                      {row.entries
                        .filter((e) => e.column === col)
                        .map((e) =>
                          e.session.type === 'gym' ? (
                            <span
                              key={e.session.id}
                              style={tagStyle(e.session.planDayId ? dayOrder.get(e.session.planDayId) : undefined)}
                            >
                              <BarPlate width={16} height={Math.round(FULL * plateHeight(e.workSets))} state="done" />
                            </span>
                          ) : (
                            <span key={e.session.id} style={{ '--tag': 'var(--color-ink)' } as React.CSSProperties}>
                              <BarPlate width={7} height={16} state="done" />
                            </span>
                          )
                        )}
                    </span>
                  ))}
                </span>
              </button>
              {open && (
                <ul className="mb-3 border-l-[3px] border-steel">
                  {row.entries.map((e) => (
                    <li key={e.session.id}>
                      <button
                        type="button"
                        onClick={() => onOpenSession(e.session)}
                        className="w-full min-h-[52px] pl-3 py-1.5 flex items-center gap-3 text-left"
                      >
                        <span
                          aria-hidden="true"
                          className="w-[9px] h-7 rounded-[2px] shrink-0"
                          style={
                            e.session.type === 'gym'
                              ? {
                                  ...tagStyle(e.session.planDayId ? dayOrder.get(e.session.planDayId) : undefined),
                                  background: 'var(--tag)',
                                }
                              : { background: 'var(--color-ink)', height: 16 }
                          }
                        />
                        <span className="flex-1 min-w-0 leading-snug">
                          {e.session.type === 'gym' ? e.session.planDayName ?? 'Training' : externalLabel}
                        </span>
                        <span className="text-[0.9375rem] text-ink-2 tabular-nums shrink-0">
                          {formatDayLabelDe(new Date(e.session.dateUtc))}
                        </span>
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
        <button
          type="button"
          onClick={() => setVisible((v) => v + PAGE)}
          className="btn-text min-h-[48px] mt-2 text-[0.9375rem]"
        >
          Ältere Wochen
        </button>
      )}
    </div>
  );
}
