import type { WeekHistoryRow } from '../../engine/weekHistory';

const MOST = 52;
/** So many places at first: the bar shows how much still fits on it */
const LEAST = 12;
const month = (d: Date) => new Intl.DateTimeFormat('de-DE', { month: 'short' }).format(d).replace('.', '');

/** Which weeks carry the name of their month: the first of each, as long as the names do not touch */
function monthNames(weeks: readonly WeekHistoryRow[], places: number): (string | undefined)[] {
  let free = 0;
  return weeks.map((w, i) => {
    const isFirst = i === 0 || weeks[i - 1].monday.getMonth() !== w.monday.getMonth();
    // A name takes about a ninth of the width
    if (!isFirst || i < free || i > places - places / 11) return undefined;
    free = i + places / 9;
    return month(w.monday);
  });
}

/**
 * Up to a year of training on one bar: a plate for every week, the more workouts the taller. A week without
 * any is simply bar. Nothing is counted down and nothing breaks: it only ever gets more.
 */
export function YearBar({ rows }: { rows: readonly WeekHistoryRow[] }) {
  const total = rows.reduce((n, r) => n + r.gymCount, 0);
  const first = rows.filter((r) => r.gymCount > 0).at(-1);
  if (!first) return null;
  const weeks = rows.slice(0, MOST).reverse();
  const places = Math.max(LEAST, weeks.length);
  const names = monthNames(weeks, places);
  const since = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' }).format(
    new Date(first.entries.find((e) => e.session.type === 'gym')!.session.dateUtc)
  );
  const columns = { gridTemplateColumns: `repeat(${places}, minmax(0, 1fr))` };
  return (
    <section aria-label={`${total} ${total === 1 ? 'Training' : 'Trainings'} seit ${since}`} className="mb-6">
      <p aria-hidden="true" className="flex flex-wrap items-baseline gap-x-[0.5em]">
        <b className="digits -ml-[0.03em] text-[min(5rem,23vw)] leading-[0.95]">{total}</b>
        <span className="text-ink-2">
          {total === 1 ? 'Training' : 'Trainings'} seit {since}
        </span>
      </p>
      <div aria-hidden="true" className="relative -mx-4 px-4 mt-3">
        <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[5px] bg-rod" />
        <div className="relative grid items-center h-[60px]" style={columns}>
          {weeks.map((w) => (
            <span
              key={w.weekStartKey}
              className={w.gymCount > 0 ? 'bg-wine' : ''}
              style={{
                height: `${Math.min(100, 28 + 12 * w.gymCount)}%`,
                marginInline: places > 30 ? 0.75 : 1.5,
                borderRadius: places > 30 ? 2 : 4,
              }}
            />
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="mt-1.5 grid text-[0.875rem] text-ink-2 leading-tight" style={columns}>
        {names.map((name, i) => (
          <span key={weeks[i].weekStartKey} className="w-0 whitespace-nowrap">
            {name}
          </span>
        ))}
      </div>
    </section>
  );
}
